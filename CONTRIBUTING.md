# Contributing

Pull requests are welcome. For anything larger than a fix, open an issue first so the direction
can be agreed before you write the code.

## Setup

Follow [Run locally](README.md#run-locally) in the README. Nothing in this guide needs an API key
or a secret.

## Layout

| Path | What |
|---|---|
| `sync/sync.sh` | Incremental PeeringDB sync, public-data check, then export |
| `sync/pdb_sync.py` | The PeeringDB download: anonymous, and fails when the download fails |
| `sync/check_public.py` | Fails if the SQLite holds data PeeringDB shows only to logged-in users |
| `sync/export.py` | SQLite (django_peeringdb schema) → `web/public/data/v1/` |
| `sync/schema/v1/` | The data contract: one JSON Schema per kind of exported file, copied into the export |
| `sync/validate.py` | Fails if an exported file does not match its schema; runs after every export |
| `sync/sizes.py` | Size of an export by kind of file, raw and gzipped; `make sizes-diff REF=<git ref>` compares two exporters |
| `sync/tests/` | Tests for the scripts above (pytest) |
| `sync/pyproject.toml`, `sync/uv.lock` | Python environment, every package pinned |
| `web/` | Vite + React + TypeScript app; `web/src/data/types.ts` mirrors the schema by hand |
| `web/public/_headers` | Response headers for the deployed site, including the Content-Security-Policy |
| `Makefile` | Setup, tests and checks; CI runs the same targets |
| `ci/` | Pinned tools for the workflows, with file hashes: uv, and the JSON syntax check (`make lint-json`) |
| `.pre-commit-config.yaml` | Optional local hook that runs `make lint-json` before a commit |
| `wrangler.jsonc` | Cloudflare config: static assets from `web/dist`, no Worker script |
| `.github/workflows/` | `ci.yml` on pull requests; `sync-deploy.yml` daily sync, build and deploy |

## Before you open a pull request

```sh
make check
```

CI runs the same targets. On a first contribution, a maintainer has to approve the CI run before
it starts.

## Data rules

The [data rules](README.md#data-rules) are the point of the project. A change has to keep them.

## Dependencies

- Dependabot opens the version bump pull requests. Please don't bump versions in an unrelated change.
- A new dependency needs a reason in the pull request description. Prefer the standard library
  or what is already here.
- Workflow actions are pinned by commit SHA with the version in a comment. Keep that form.

## Changes to workflows and deploy config

Changes under `.github/` and to `wrangler.jsonc` get a closer review, because they decide what
runs with access to the deploy secrets. Keep them in their own pull request where you can.

## Security issues

Don't open a pull request or issue for a vulnerability. See [SECURITY.md](SECURITY.md).

## Licence

The project is licensed under the GNU Affero General Public License, version 3
([LICENSE](LICENSE)). By submitting a contribution you agree to license it under the same terms.
