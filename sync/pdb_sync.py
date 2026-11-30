"""Download PeeringDB into the local SQLite, and exit non-zero if the download fails.

Does what `peeringdb sync` does, through peeringdb-py's Client, because the CLI catches any
error from the download, logs it at INFO and exits 0 (peeringdb/commands.py, Sync.handle).
Configuration is the client's own, from the same environment variables: PDB_ORM_DB_NAME,
PDB_SYNC_CACHE_DIR, FAILED_ENTRIES_FILE, PDB_SYNC_URL, ...

The sync is always anonymous. With an API key or a login, PeeringDB also returns contacts and
IX-F member list URLs that it shows only to logged-in users, and the database must hold public
data only. Any key or login in the environment or the config file is ignored, with a notice, and
so is a user:password@ written into a sync URL. A login for the host in ~/.netrc is not read.

A row that fails validation does not fail the run: the client records it in the failed-entries
file and retries it on the next run, as the CLI does. This prints how many are recorded.

Usage: uv run --project sync --locked python sync/pdb_sync.py [-q]
"""

import argparse
import os
import sys
from urllib.parse import urlsplit, urlunsplit

from peeringdb import config
from peeringdb.client import Client
from peeringdb.commands import Sync
from peeringdb.util import load_failed_entries, save_failed_entries

# The sync settings peeringdb-py turns into an Authorization header (peeringdb/fetch.py).
CREDENTIALS = ("api_key", "user", "password")
# The sync settings that hold a URL. requests, which the client uses, sends a user:password@
# written into a URL as Basic auth.
URLS = ("url", "cache_url")


def without_login(url):
    """The URL with any user:password@ removed from its host part."""
    parts = urlsplit(url)
    if "@" not in parts.netloc:
        return url
    return urlunsplit(parts._replace(netloc=parts.netloc.rpartition("@")[2]))


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("-q", "--quiet", action="store_true", help="log warnings and errors only")
    args = parser.parse_args(argv)

    # The CLI reads its config directory the same way. Neither this repo nor CI uses one.
    cfg = config.load_config(os.environ.get("PEERINGDB_HOME", config.DEFAULT_CONFIG_DIR))
    if args.quiet:
        cfg["log"]["level"] = "WARNING"
    login_in_url = any(without_login(cfg["sync"][k]) != cfg["sync"][k] for k in URLS)
    if login_in_url or any(cfg["sync"].get(k) for k in CREDENTIALS):
        print("Ignoring the PeeringDB API key or login that is configured: this sync is anonymous.",
              file=sys.stderr)
    for k in CREDENTIALS:
        cfg["sync"][k] = ""
    for k in URLS:
        cfg["sync"][k] = without_login(cfg["sync"][k])
    # Given no login, requests looks one up for the host in the file NETRC names, or in ~/.netrc.
    # Point it at an empty file so it finds none.
    os.environ["NETRC"] = os.devnull

    db = cfg["orm"]["database"]
    new_database = db["engine"] == "sqlite3" and not os.path.exists(db["name"])

    try:
        client = Client(cfg)
        # Retry rows that failed on an earlier run. Per-row errors stay in the file.
        failed = load_failed_entries(cfg)
        if failed and new_database:
            # The list was written for a database that is gone. Retrying a row now would put it,
            # and the organisation it belongs to, into empty tables. The client takes a table
            # with any row as already loaded, so it would skip the public dump for those tables
            # and fetch tens of thousands of rows from the API one at a time. The download below
            # covers every row, and records again any that fail.
            save_failed_entries(cfg, [])
        elif failed:
            Sync.retry_failed_entries(client, failed)
        # Incremental from the newest row in the database; the public dump if it is empty.
        client.update_all()
    except Exception as e:
        print(f"PeeringDB sync failed: {type(e).__name__}: {e}", file=sys.stderr)
        return 1

    failed = load_failed_entries(cfg)
    if failed:
        print(f"{len(failed)} PeeringDB rows failed validation and were skipped, "
              f"listed in {cfg['sync']['failed_entries']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
