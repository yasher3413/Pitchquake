# Pitchquake: single entry point for development.
SHELL := /bin/bash
UV ?= uv
PY := cd api && $(UV) run
# The simulator never takes more than half the machine (see sim/README).
export PQ_SIM_THREADS ?= 4

.PHONY: help setup native test test-rust test-py test-web lint style dev api web build e2e \
	ratings replay-data bench docker-build docker-up docker-down screenshots

help: ## List targets
	@grep -E '^[a-zA-Z0-9_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  %-14s %s\n", $$1, $$2}'

setup: ## Install Python and web dependencies and build the simulator extension
	@test -f .env || cp .env.example .env
	cd api && $(UV) sync
	$(MAKE) native
	cd web && pnpm install

native: ## Build the Rust simulator into the Python environment (PyO3 + maturin)
	cd api && $(UV) run maturin develop --release -m ../sim/py/Cargo.toml

test: test-rust test-py test-web ## Run every test suite

test-rust: ## Simulator unit and property tests
	cd sim && cargo test --workspace -j 4

test-py: ## API and data layer tests
	$(PY) pytest -q

test-web: ## Frontend unit tests
	cd web && pnpm test

lint: style ## Lint everything
	cd sim && cargo fmt --all --check && cargo clippy --workspace -j 4 -- -D warnings
	$(PY) ruff check .
	cd web && pnpm lint && pnpm typecheck

style: ## Fail on em dashes anywhere in tracked files
	python3 scripts/check_no_em_dash.py

dev: ## API on :8000 and web on :5173 with hot reload
	@trap 'kill 0' EXIT; \
	(cd api && $(UV) run uvicorn pitchquake.app:create_app --factory --reload --port 8000) & \
	(cd web && pnpm dev) & \
	wait

api: ## API only, on :8000
	cd api && $(UV) run uvicorn pitchquake.app:create_app --factory --port 8000

web: ## Web only, on :5173
	cd web && pnpm dev

build: ## Production web build
	cd web && pnpm build

ratings: ## Rebuild Elo ratings from football-data.org results (needs the API key)
	$(PY) python -m pitchquake.cli ratings

replay-data: ## Rebuild the sourced replay dataset (Wikipedia + football-data.org cross-check)
	$(PY) python -m pitchquake.cli build-replay

bench: ## Simulator throughput benchmark
	$(PY) python -m pitchquake.cli bench

docker-build: ## Build the production image
	docker build -t pitchquake -f deploy/Dockerfile .

docker-up: ## Run the production image on :8080
	docker run --rm -p 8080:8080 --env-file .env pitchquake

e2e: ## Playwright QA at phone and desktop sizes (needs `make dev` running)
	cd web && pnpm exec playwright test

screenshots: ## Playwright screenshots at phone and desktop sizes
	cd web && pnpm exec playwright test e2e/screens.spec.ts
