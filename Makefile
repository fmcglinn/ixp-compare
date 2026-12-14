.PHONY: usage help setup setup-web test test-sync test-web lint build check sync sizes sizes-diff dev serve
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

build:           ## type-check and build the site into web/dist
	cd web && npm run build

check:           ## everything CI runs on a pull request: tests, lint, build
check: test lint build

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
