#!/usr/bin/env bash
# Local sync + export. Usage: sync/sync.sh
# Uses data/ for the SQLite and dump cache, and uv's locked environment (sync/uv.lock) for peeringdb-py.
# The sync is anonymous: pdb_sync.py ignores any PeeringDB API key or login, so the SQLite holds
# only what PeeringDB publishes to everyone. check_public.py confirms that before the export.
# validate.py then checks every exported file against the schema in sync/schema/.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
export PDB_ORM_DB_NAME="$root/data/peeringdb.sqlite3"
export PDB_SYNC_CACHE_DIR="$root/data/cache"
export FAILED_ENTRIES_FILE="$root/data/failed_entries.json"
mkdir -p data
# Not `peeringdb sync`: that exits 0 when the download fails. pdb_sync.py exits non-zero,
# so set -e stops here and the export never runs on stale data.
echo "Downloading PeeringDB into data/peeringdb.sqlite3 ..."
uv run --project sync --locked python -I sync/pdb_sync.py -q
uv run --project sync --locked python -I sync/check_public.py --db data/peeringdb.sqlite3
echo "Exporting the site data to web/public/data ..."
uv run --project sync --locked python -I sync/export.py --db data/peeringdb.sqlite3 --out web/public/data
uv run --project sync --locked --group dev python -I sync/validate.py --dir web/public/data
