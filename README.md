# ixp-compare

Compare any number of Internet Exchange Points side by side using a local copy of PeeringDB.
The site is fully static, built from that copy, and can be served from Cloudflare Workers static assets
or any static host.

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
| `wrangler.jsonc` | Cloudflare config: static assets from `web/dist`, no Worker script |
| `.github/workflows/sync-deploy.yml` | Daily sync → test → build → `wrangler deploy` |

## Local setup

```sh
sync/sync.sh                 # first run pulls the public dump (~4 min), then ~20 s incremental
cd web && npm ci && npm run dev
```

`sync/sync.sh` needs [uv](https://docs.astral.sh/uv/). It builds the Python environment from
`sync/uv.lock`, which pins every direct and indirect package.

Optional: put `PEERINGDB_API_KEY=...` in `.env` (gitignored) for higher API rate limits.
Anonymous sync works.

## Tests

```sh
uv run --project sync --locked --group dev pytest -q sync/tests
cd web && npm test && npx tsc -b && npx oxlint
```

## Deploy (GitHub Actions → Cloudflare Workers static assets)

Repo secrets:

- `CLOUDFLARE_API_TOKEN`: account-scoped token with **Workers Scripts: Edit**
- `CLOUDFLARE_ACCOUNT_ID`
- `PEERINGDB_API_KEY`: optional

Manual deploy (needs `CLOUDFLARE_ACCOUNT_ID` in `.env`):
`npm --prefix web run build && npx --prefix web wrangler deploy`.
The workflow caches the PeeringDB SQLite between runs, so daily syncs are incremental.
