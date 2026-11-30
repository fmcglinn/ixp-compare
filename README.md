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
| `sync/pyproject.toml`, `sync/uv.lock` | Python environment for the sync and tests, fully pinned |
| `web/` | Vite + React + TS app; contract in `web/src/data/types.ts` |
| `web/public/_headers` | Response headers for the deployed site, including the Content-Security-Policy |
| `Makefile` | Local setup, tests and checks; CI runs the same targets |
| `wrangler.jsonc` | Cloudflare config: static assets from `web/dist`, no Worker script |
| `.github/workflows/ci.yml` | Tests, lint and build on every pull request |
| `.github/workflows/sync-deploy.yml` | Daily sync → test → build, then `wrangler deploy` in a separate job |
| `.github/dependabot.yml` | Weekly dependency update pull requests |

## Local setup

```sh
make setup                   # Python environment and web packages, both from their lockfiles
make sync                    # first run pulls the public dump (~4 min), then ~20 s incremental
make dev
```

You need [uv](https://docs.astral.sh/uv/), Node 24 and make. `make help` lists every target.
The Python environment is built from `sync/uv.lock`, which pins every direct and indirect package.

Optional: put `PEERINGDB_API_KEY=...` in `.env` (gitignored) for higher API rate limits.
Anonymous sync works. A keyed sync also stores contacts that PeeringDB shows only to logged-in
users, so keep a keyed `data/peeringdb.sqlite3` on your own machine.

## Tests

```sh
make check                   # exporter tests, web tests, lint, type-check and build
make test-sync               # or one part at a time: test-sync, test-web, lint, build
make serve                   # serve the built site as deployed, with its response headers
```

Pull requests run the same targets in CI. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Deploy (GitHub Actions → Cloudflare Workers static assets)

The workflow has two jobs. `build` syncs PeeringDB, runs the tests and builds the site, and holds
no secrets. `deploy` publishes the built files and is the only job that sees the Cloudflare
secrets, which live in the `production` environment:

- `CLOUDFLARE_API_TOKEN`: account-scoped token with **Workers Scripts: Edit**
- `CLOUDFLARE_ACCOUNT_ID`

CI syncs PeeringDB without an API key. The SQLite is cached between runs, so daily syncs are
incremental. Pull request workflows can read that cache, so it must only hold public data; the
workflow checks this before saving it.

Manual deploy (needs `CLOUDFLARE_ACCOUNT_ID` in `.env`):
`npm --prefix web run build && npx --prefix web wrangler deploy`.

## Security

To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Licence

Copyright (C) 2026 Fraser McGlinn

This program is free software: you can redistribute it and/or modify it under the terms of the
GNU Affero General Public License as published by the Free Software Foundation, version 3.

This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without
even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See
[LICENSE](LICENSE) for the full text.

If you run a modified version as a public site, the licence requires you to offer its source to
the people who use it. The "Source" link in the footer is where this site does that.

The licence covers the code only. The data comes from [PeeringDB](https://www.peeringdb.com/) and
stays under PeeringDB's [acceptable use policy](https://www.peeringdb.com/aup).
