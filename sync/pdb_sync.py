"""Download PeeringDB into the local SQLite, and exit non-zero if the download fails.

Does what `peeringdb sync` does, through peeringdb-py's Client, because the CLI catches any
error from the download, logs it at INFO and exits 0 (peeringdb/commands.py, Sync.handle).
Configuration is the client's own, from the same environment variables: PDB_ORM_DB_NAME,
PDB_SYNC_CACHE_DIR, PDB_SYNC_API_KEY (optional), FAILED_ENTRIES_FILE, PDB_SYNC_URL, ...

A row that fails validation does not fail the run: the client records it in the failed-entries
file and retries it on the next run, as the CLI does. This prints how many are recorded.

Usage: uv run --project sync --locked python sync/pdb_sync.py [-q]
"""

import argparse
import os
import sys

from peeringdb import config
from peeringdb.client import Client
from peeringdb.commands import Sync
from peeringdb.util import load_failed_entries


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("-q", "--quiet", action="store_true", help="log warnings and errors only")
    args = parser.parse_args(argv)

    # The CLI reads its config directory the same way. Neither this repo nor CI uses one.
    cfg = config.load_config(os.environ.get("PEERINGDB_HOME", config.DEFAULT_CONFIG_DIR))
    if args.quiet:
        cfg["log"]["level"] = "WARNING"

    try:
        client = Client(cfg)
        # Retry rows that failed on an earlier run. Per-row errors stay in the file.
        failed = load_failed_entries(cfg)
        if failed:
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
