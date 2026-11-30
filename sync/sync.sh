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
# -qq hides peeringdb-py's own "Syncing to <url>" line, which reads as if data were being sent.
# This step only downloads.
echo "Downloading PeeringDB into data/peeringdb.sqlite3 ..."
uv run --project sync --locked peeringdb sync -qq
echo "Exporting the site data to web/public/data ..."
uv run --project sync --locked python -I sync/export.py --db data/peeringdb.sqlite3 --out web/public/data
