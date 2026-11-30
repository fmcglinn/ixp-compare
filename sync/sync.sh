#!/usr/bin/env bash
# Local sync + export. Usage: sync/sync.sh
# Uses data/ for the SQLite and dump cache, and uv's locked environment (sync/uv.lock) for peeringdb-py.
# Reads PEERINGDB_API_KEY from .env if present (optional; anonymous sync works).
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
if [[ -f .env ]]; then set -a; . ./.env; set +a; fi
export PDB_SYNC_API_KEY="${PDB_SYNC_API_KEY:-${PEERINGDB_API_KEY:-}}"
export PDB_ORM_DB_NAME="$root/data/peeringdb.sqlite3"
export PDB_SYNC_CACHE_DIR="$root/data/cache"
export FAILED_ENTRIES_FILE="$root/data/failed_entries.json"
mkdir -p data
if [[ -n $PDB_SYNC_API_KEY ]]; then
  echo "PeeringDB API key: set"
else
  echo "PeeringDB API key: none (anonymous, which is fine)"
fi
# Not `peeringdb sync`: that exits 0 when the download fails. pdb_sync.py exits non-zero,
# so set -e stops here and the export never runs on stale data.
echo "Downloading PeeringDB into data/peeringdb.sqlite3 ..."
uv run --project sync --locked python -I sync/pdb_sync.py -q
echo "Exporting the site data to web/public/data ..."
uv run --project sync --locked python -I sync/export.py --db data/peeringdb.sqlite3 --out web/public/data
