"""Command line: ``python -m pitchquake.cli <command>``.

ratings        rebuild Elo snapshots and refit the match model
build-replay   rebuild the sourced replay dataset
bench          time the simulator on the current season
"""

from __future__ import annotations

import argparse
import asyncio
import json
import time
from datetime import UTC, datetime

from pitchquake.config import get_settings
from pitchquake.footballdata import FootballData

REPLAY_CUTOFF = datetime(2026, 1, 28, tzinfo=UTC)


async def cmd_ratings() -> None:
    from pitchquake import model, ratings

    s = get_settings()
    fd = FootballData()
    try:
        print("Fetching match history (cached after the first run)...")
        history = await ratings.fetch_history(fd, last_season=2026)
        print(f"  {len(history)} matches, {fd.requests_made} API requests")
    finally:
        await fd.aclose()
    out = s.pq_data_dir / "ratings"

    now = datetime.now(UTC)
    b = ratings.EloBuilder()
    b.feed(history, until=now)
    ratings.save(b.snapshot(now), out / "elo-latest.json")

    rb = ratings.EloBuilder()
    rb.feed(history, until=REPLAY_CUTOFF)
    ratings.save(rb.snapshot(REPLAY_CUTOFF), out / "elo-2026-01-28.json")

    # Fit only on European matches played before the replayed matchday, so the
    # replay is an honest out-of-sample demo.
    europe = [m for m in rb.rated if m.competition == "CL"]
    params = model.fit(europe)
    params.save(out / "model.json")
    print(f"  model: c={params.c} h={params.h} beta={params.beta} on {params.fitted_on} CL matches")
    print(f"  Elo Brier (all matches, home win=1 draw=0.5): {ratings.brier(b.rated):.4f}")
    top = sorted(b.r.items(), key=lambda kv: -kv[1])[:10]
    for tid, elo in top:
        print(f"    {b.meta[tid]['short']:<20} {elo:7.1f}")


async def cmd_build_replay() -> None:
    from pitchquake.replay_build import build_replay

    path = await build_replay()
    print(f"Wrote {path}")


async def cmd_bench() -> None:
    from pitchquake.engine import Engine

    eng = Engine.for_league("ucl")
    await eng.load_season()
    for sims in (10_000, 50_000, 100_000):
        t0 = time.perf_counter()
        eng.odds(sims=sims)
        print(f"  {sims:>7} sims: {time.perf_counter() - t0:.3f}s")


def main() -> None:
    p = argparse.ArgumentParser(prog="pitchquake")
    p.add_argument("command", choices=["ratings", "build-replay", "bench"])
    args = p.parse_args()
    cmd = {"ratings": cmd_ratings, "build-replay": cmd_build_replay, "bench": cmd_bench}[
        args.command
    ]
    asyncio.run(cmd())


if __name__ == "__main__":
    main()
    _ = json  # keep import for subcommands that print JSON
