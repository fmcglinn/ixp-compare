.PHONY: usage help setup setup-web test test-sync test-web lint lint-json build check sync sizes sizes-diff dev serve
.DEFAULT_GOAL := usage

# The Python side runs in uv's locked environment (sync/uv.lock). --locked fails if the lock is stale.
PY := uv run --project sync --locked

# Bare `make` does nothing but print the targets, and fails: a target is required.
usage:
	@$(MAKE) --no-print-directory help >&2
	@exit 2

help:            ## list targets
	@echo "usage: make <target>   (a target is required)"
	@awk -F':.*## ' '/^[a-z-]+:.*## / { printf "  %-11s %s\n", $$1, $$2 }' $(MAKEFILE_LIST)

setup:           ## install everything: Python environment from sync/uv.lock, web packages from the lockfile
setup: setup-web
	uv sync --project sync --locked --group dev

setup-web:       ## install web packages from web/package-lock.json
	cd web && npm ci

test:            ## all tests (exporter and web)
test: test-sync test-web

test-sync:       ## exporter tests (pytest)
	$(PY) --group dev pytest -q sync/tests

test-web:        ## web tests (vitest)
	cd web && npm test

lint:            ## oxlint on the web app
	cd web && npx oxlint

# check-json runs from its own environment in ci/.venv, built from ci/lint-requirements.txt with
# every file's hash checked and wheels only. Building it again when it is already there costs
# nothing. The two tsconfig files are left out: TypeScript reads them as JSON with comments,
# and they have comments. With no file to check the target fails: a check that ran on nothing
# should not pass.
LINT_ENV := ci/.venv
JSON_FILES := '*.json' ':!web/tsconfig.app.json' ':!web/tsconfig.node.json'
lint-json:       ## syntax check of the tracked JSON files, bar two tsconfig files with comments
	@uv venv --quiet --allow-existing --python "$$(cat sync/.python-version)" $(LINT_ENV)
	@uv pip install --quiet --python $(LINT_ENV) --require-hashes --only-binary :all: -r ci/lint-requirements.txt
	@git ls-files $(JSON_FILES) | grep -q . || { echo "lint-json: found no JSON file to check" >&2; exit 1; }
	git ls-files -z $(JSON_FILES) | xargs -0 -r $(LINT_ENV)/bin/check-json

build:           ## type-check and build the site into web/dist
	cd web && npm run build

check:           ## everything CI runs on a pull request: tests, lint, JSON syntax, build
check: test lint lint-json build

sync:            ## pull PeeringDB into data/ and export web/public/data (first run takes about 4 minutes)
	sync/sync.sh

sizes:           ## size of web/public/data by kind of file, raw and gzipped
	$(PY) python -I sync/sizes.py --dir web/public/data

# Both exports are written fresh from data/peeringdb.sqlite3 into a temporary directory, so the
# difference is the exporter's code and nothing else. REF's exporter is read out of git, not
# checked out, so the working tree is left alone.
sizes-diff:      ## export sizes before and after: REF's exporter against the working tree's (REF=<git ref>)
	@test -n "$(REF)" || { echo "usage: make sizes-diff REF=<git ref>" >&2; exit 2; }
	@git rev-parse --verify --quiet "$(REF)^{commit}" >/dev/null || { echo "not a commit: $(REF)" >&2; exit 2; }
	@set -eu; tmp="$$(mktemp -d)"; trap 'rm -rf "$$tmp"' EXIT; \
	mkdir "$$tmp/ref"; git archive "$(REF)" sync | tar -x -C "$$tmp/ref"; \
	$(PY) python -I "$$tmp/ref/sync/export.py" --db data/peeringdb.sqlite3 --out "$$tmp/before" >/dev/null; \
	$(PY) python -I sync/export.py --db data/peeringdb.sqlite3 --out "$$tmp/after" >/dev/null; \
	$(PY) python -I sync/sizes.py --dir "$$tmp/after" --compare "$$tmp/before"

dev:             ## Vite dev server with hot reload (needs `make sync` once for data)
	cd web && npm run dev

serve:           ## build, then serve web/dist as deployed, with the _headers rules applied
serve: build
	npx --prefix web wrangler dev
