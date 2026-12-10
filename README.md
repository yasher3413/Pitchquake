# Pitchquake

**Every goal in the Champions League league phase moves all 36 teams. Pitchquake shows how far.**

A sibling of [Puckquake](https://puckquake.com). Work in progress; see REPORT.md.

## Layout

```
sim/   Rust Monte Carlo simulator (core crate + PyO3 bindings)
api/   Python: football-data.org client, ratings, live engine, FastAPI
web/   React + TypeScript (Vite)
data/  sourced datasets committed to the repo (replay, ratings snapshots)
config/leagues/  one file per competition (Champions League now, Premier League next)
```

## Quickstart

```sh
cp .env.example .env   # then set FOOTBALL_DATA_API_KEY
make setup
make dev               # API on :8000, web on :5173
```
