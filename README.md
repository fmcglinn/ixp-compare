# ixp-compare

Compare any number of Internet Exchange Points side by side using a local copy of PeeringDB.
The site is fully static, built from that copy, and hosted on Cloudflare Pages.

Tabs: **Overview** · **Overlap** (N-way, by ASN) · **Composition** · **Facilities** · **My ASN**.
State lives in the URL (`?ix=26,31,171&tab=overlap&asn=AS64496`), and every table exports to CSV.

## Data rules

- Values are shown as PeeringDB states them. Empty fields render as "Not stated".
- Networks are matched across IXs **by ASN only**.
- "Same metro" suggestions use only an exact PeeringDB `city`+`country` match or a shared `campus`.
- Composition and traffic figures are self-reported by networks in PeeringDB.

## Layout

| Path | What |
|---|---|
| `sync/sync.sh` | Local incremental PeeringDB sync, then export |
| `sync/export.py` | SQLite (django_peeringdb schema) → `web/public/data/*.json` |
| `sync/tests/` | Exporter tests (pytest) |
| `web/` | Vite + React + TS app; contract in `web/src/data/types.ts` |
| `.github/workflows/sync-deploy.yml` | Daily sync → test → build → `wrangler pages deploy` |

## Local setup

```sh
uv venv .venv --python 3.12
uv pip install --python .venv/bin/python -r sync/requirements.txt pytest
sync/sync.sh                 # first run pulls the public dump (~4 min), then ~20 s incremental
cd web && npm ci && npm run dev
```

Optional: put `PEERINGDB_API_KEY=...` in `.env` (gitignored) for higher API rate limits.
Anonymous sync works.

## Tests

```sh
.venv/bin/pytest -q sync/tests
cd web && npm test && npx tsc -b && npx oxlint
```

## Deploy (GitHub Actions → Cloudflare Pages)

Repo secrets:

- `CLOUDFLARE_API_TOKEN`: Pages edit permission
- `CLOUDFLARE_ACCOUNT_ID`
- `PEERINGDB_API_KEY`: optional

Create a Pages project named `ixp-compare` (Direct Upload). The workflow caches the SQLite between runs,
so daily syncs are incremental.
