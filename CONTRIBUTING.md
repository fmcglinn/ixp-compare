# Contributing

Pull requests are welcome. For anything larger than a fix, open an issue first so the direction
can be agreed before you write the code.

## Setup

You need [uv](https://docs.astral.sh/uv/) and Node 24. No API key or secret is needed for anything
below.

```sh
sync/sync.sh                 # pulls PeeringDB into data/ and writes web/public/data
cd web && npm ci && npm run dev
```

## Before you open a pull request

```sh
uv run --project sync --locked --group dev pytest -q sync/tests
cd web && npm test && npx tsc -b && npx oxlint && npm run build
```

CI runs the same checks. On a first contribution, a maintainer has to approve the CI run before
it starts.

## Data rules

These are the point of the project, so changes have to keep them:

- Values are shown as PeeringDB states them. An empty field is "Not stated", never a guess.
- Networks are matched across IXs by ASN only. Nothing is matched by name or by similarity.
- Nothing is merged, derived or classified beyond counting what PeeringDB records.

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
