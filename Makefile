.PHONY: usage help setup setup-web test test-sync test-web lint build check sync dev serve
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

dev:             ## Vite dev server with hot reload (needs `make sync` once for data)
	cd web && npm run dev

serve:           ## build, then serve web/dist as deployed, with the _headers rules applied
serve: build
	npx --prefix web wrangler dev
