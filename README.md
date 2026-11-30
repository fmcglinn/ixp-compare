# ixp-compare

[![CI](https://github.com/fmcglinn/ixp-compare/actions/workflows/ci.yml/badge.svg)](https://github.com/fmcglinn/ixp-compare/actions/workflows/ci.yml)
[![Licence: AGPL-3.0](https://img.shields.io/badge/licence-AGPL--3.0-blue.svg)](LICENSE)

Compare Internet Exchange Points side by side: which networks are at each one, which are at
several, and where your own network could peer. The data comes from
[PeeringDB](https://www.peeringdb.com/), refreshed daily. This project isn't affiliated with
PeeringDB.

**Try it: [ixp.showroute.dev](https://ixp.showroute.dev)**

## What it shows

Pick any number of IXs, then switch between these tabs:

- **Overview**: members, ports, capacity, IPv6 and route-server figures, side by side.
- **Overlap**: which networks are at which IXs (N-way, by ASN).
- **Composition**: members broken down by what they state about themselves, such as port speed,
  traffic and network type.
- **Facilities**: the facilities each IX lists, by operator.
- **My ASN**: enter your ASN to see the networks you'd newly reach at each IX.

The URL holds the state, so a link shares the exact view
(`?ix=26,31,171&tab=overlap&asn=AS64496`). Every table exports to CSV.

## Data rules

- Values are shown as PeeringDB states them. An empty field shows as "Not stated", never a guess.
- Networks are matched across IXs **by ASN only**, never by name or by similarity.
- "Same metro" suggestions use only an exact PeeringDB `city` + `country` match or a shared `campus`.
- Composition and traffic figures are what networks report about themselves in PeeringDB.
- Nothing is merged, derived or classified. The site only counts what PeeringDB records.

## Run locally

You need [uv](https://docs.astral.sh/uv/), Node and make. Use the Node version set in
[`.github/workflows/ci.yml`](.github/workflows/ci.yml). uv installs the Python version set in
`sync/.python-version`.

```sh
make setup    # Python environment and web packages, from their lockfiles
make sync     # pull PeeringDB: ~4 min the first time, ~20 s after that
make dev      # dev server with hot reload
make check    # everything CI runs: tests, lint, type-check, build
make serve    # the built site as deployed, with its response headers
```

`make help` lists every target.

You don't need a PeeringDB API key. With `PEERINGDB_API_KEY=...` in `.env` (gitignored) you get
higher rate limits, but the sync also stores contacts that PeeringDB shows only to logged-in
users. **Never publish a `data/peeringdb.sqlite3` built with a key.**

## Self-hosting

`make build` writes a static site to `web/dist`, which any static host can serve. This repo
deploys it to Cloudflare Workers static assets each day through
[`.github/workflows/sync-deploy.yml`](.github/workflows/sync-deploy.yml).

## Contributing

Pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). To report a vulnerability, see
[SECURITY.md](SECURITY.md). Please don't open a public issue for it.

## Licence

Copyright (C) 2026 Fraser McGlinn. Licensed under the
[GNU Affero General Public License v3.0](LICENSE).

If you run a modified version as a public site, you must offer its source to the people who use
it. The site's footer has a "Source" link for this.

The licence covers the code only. The data stays under PeeringDB's
[acceptable use policy](https://www.peeringdb.com/aup).
