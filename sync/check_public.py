#!/usr/bin/env python3
"""Check that a local PeeringDB SQLite holds only data PeeringDB publishes to everyone.

PeeringDB marks two things with a visibility: a network contact, and an IX LAN's IX-F member
list URL. An anonymous sync stores only the 'Public' ones. A sync made with an API key or a
login also stores the ones shown only to logged-in users, and such a database must not be
shared or cached anywhere public.

Fails if the database holds any of that data. It also fails if the schema has a visibility
column this check does not know, so a new restricted field cannot go unchecked.

Usage: python3 -I check_public.py --db peeringdb.sqlite3
"""

from __future__ import annotations

import argparse
import sqlite3
import sys
from pathlib import Path

# Every (table, column) in the django_peeringdb schema that states a visibility.
VISIBILITY_COLUMNS = {
    ("peeringdb_ixlan", "ixf_ixp_member_list_url_visible"),
    ("peeringdb_network_contact", "visible"),
}

CHECKS = (
    (
        "network contacts not marked Public",
        "SELECT count(*) FROM peeringdb_network_contact WHERE visible IS NOT 'Public'",
    ),
    (
        "IX-F member list URLs not marked Public",
        "SELECT count(*) FROM peeringdb_ixlan"
        " WHERE ixf_ixp_member_list_url_visible IS NOT 'Public'"
        " AND coalesce(ixf_ixp_member_list_url, '') <> ''",
    ),
)


def visibility_columns(conn: sqlite3.Connection) -> set[tuple[str, str]]:
    tables = [
        r[0]
        for r in conn.execute(
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'peeringdb\\_%' ESCAPE '\\'"
        )
    ]
    return {
        (t, r[1])
        for t in tables
        for r in conn.execute(f'PRAGMA table_info("{t}")')
        if "visible" in r[1].lower()
    }


def problems(conn: sqlite3.Connection) -> list[str]:
    """Return one line per finding. An empty list means the database is public-only."""
    found = visibility_columns(conn)
    out = [f"visibility column missing: {t}.{c}" for t, c in sorted(VISIBILITY_COLUMNS - found)]
    out += [f"visibility column not covered by this check: {t}.{c}" for t, c in sorted(found - VISIBILITY_COLUMNS)]
    if VISIBILITY_COLUMNS - found:
        return out  # the counts below need those columns
    for label, sql in CHECKS:
        n = conn.execute(sql).fetchone()[0]
        if n:
            out.append(f"{label}: {n}")
    return out


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--db", required=True, type=Path)
    a = ap.parse_args(argv)
    if not a.db.is_file():
        print(f"{a.db}: no such database", file=sys.stderr)
        return 1
    # as_uri() percent-encodes the path. Written in as it is, a ? or # in it would be read as the
    # start of the options or the end of the path: another file would be opened, not read-only.
    conn = sqlite3.connect(f"{a.db.resolve().as_uri()}?mode=ro", uri=True)
    try:
        out = problems(conn)
    finally:
        conn.close()
    if not out:
        print(f"{a.db}: public data only")
        return 0
    print(f"{a.db}: not safe to share", file=sys.stderr)
    for line in out:
        print(f"  {line}", file=sys.stderr)
    print("Delete the database and sync again without an API key or login.", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
