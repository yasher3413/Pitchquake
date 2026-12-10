"""Command line: ``python -m pitchquake.cli <command>``.

ratings        rebuild Elo snapshots and refit the match model
build-replay   rebuild the sourced replay dataset
bench          time the simulator on the current season
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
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

    # Ratings as of each replay's matchday. Part of the committed replay data:
    # written when missing, rebuilt only with PQ_REBUILD_REPLAY_RATINGS=1.
    from pitchquake.replay_build import REPLAYS

    rebuild = os.environ.get("PQ_REBUILD_REPLAY_RATINGS") == "1"
    for spec in REPLAYS.values():
        raw_path = s.pq_data_dir / "replay" / f"{spec.id}.json"
        if not raw_path.exists():
            continue
        day = json.loads(raw_path.read_text())["kickoff_utc"][:10]
        cutoff = datetime.fromisoformat(day).replace(tzinfo=UTC)
        path = out / f"elo-{day}.json"
        if not path.exists() or rebuild:
            snap_b = ratings.EloBuilder()
            snap_b.feed(history, until=cutoff)
            ratings.save(snap_b.snapshot(cutoff), path)
    rb = ratings.EloBuilder()
    rb.feed(history, until=REPLAY_CUTOFF)

    # Fit only on European matches played before the replayed matchday, so the
    # replay is an honest out-of-sample demo.
    europe = [m for m in rb.rated if m.competition == "CL"]
    params = model.fit(europe)
    if not (out / "model.json").exists() or os.environ.get("PQ_REBUILD_REPLAY_RATINGS") == "1":
        params.save(out / "model.json")
    print(f"  model: c={params.c} h={params.h} beta={params.beta} on {params.fitted_on} CL matches")
    print(f"  Elo Brier (all matches, home win=1 draw=0.5): {ratings.brier(b.rated):.4f}")
    top = sorted(b.r.items(), key=lambda kv: -kv[1])[:10]
    for tid, elo in top:
        print(f"    {b.meta[tid]['short']:<20} {elo:7.1f}")


async def cmd_build_replay() -> None:
    from pitchquake.replay_build import REPLAYS, build_replay

    for rid in REPLAYS:
        path = await build_replay(rid)
        print(f"Wrote {path}")


async def cmd_coefficients() -> None:
    """Club coefficients for the current season's 36 teams (tiebreak criterion j)."""
    from pitchquake import wiki
    from pitchquake.replay_build import match_coefficients

    s = get_settings()
    fd = FootballData()
    try:
        data = (await fd.matches("CL", 2026, ttl=3600)).data
    finally:
        await fd.aclose()
    names: dict[int, list[str]] = {}
    for m in data["matches"]:
        if m.get("stage") == "LEAGUE_STAGE":
            for side in ("homeTeam", "awayTeam"):
                t = m[side]
                names[t["id"]] = [t["name"], t["shortName"], t["tla"]]
    page = await wiki.fetch_page(
        "2026–27 UEFA Champions League league phase", s.pq_cache_dir / "wikipedia"
    )
    coeffs = match_coefficients(page.text, names)
    out = s.pq_data_dir / "coefficients" / "ucl-2026-27.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "season": "2026-27",
        "source": page.url,
        "note": "2026 UEFA club coefficients from the league phase pot tables (CC BY-SA 4.0)",
        "coefficients": {str(k): v for k, v in sorted(coeffs.items())},
    }
    out.write_text(json.dumps(payload, indent=1, ensure_ascii=False) + "\n")
    print(f"Wrote {len(coeffs)} coefficients to {out}")


async def cmd_bench() -> None:
    """Time odds runs on two real states: the 2025-26 league phase before
    Matchday 7 (two matchdays, 36 fixtures left) and at kickoff of Matchday 8."""
    from pitchquake import engine, replay, simwrap
    from pitchquake.model import ModelParams

    s = get_settings()
    params = ModelParams.load(s.pq_data_dir / "ratings" / "model.json")
    raw = replay.load_source("ucl-2025-26-md8")
    md8 = replay.initial_state(raw, replay.ratings_for(raw))
    md7 = md8.copy()
    for f in md7.fixtures:
        if f.matchday >= 7:
            f.status, f.hg, f.ag, f.t = "SCHEDULED", 0, 0, 0.0
    print(f"simulator: {simwrap.backend_name()}, threads capped at PQ_SIM_THREADS")
    for label, st in (("2 matchdays left", md7), ("final matchday", md8)):
        for sims in (10_000, 50_000, 100_000):
            t0 = time.perf_counter()
            engine.run_odds(st, params, sims, 1, conditional=True)
            print(f"  {label:<17} {sims:>7} sims: {time.perf_counter() - t0:.3f}s")


def main() -> None:
    p = argparse.ArgumentParser(prog="pitchquake")
    p.add_argument("command", choices=["ratings", "build-replay", "coefficients", "bench"])
    args = p.parse_args()
    cmd = {
        "ratings": cmd_ratings,
        "build-replay": cmd_build_replay,
        "coefficients": cmd_coefficients,
        "bench": cmd_bench,
    }[args.command]
    asyncio.run(cmd())


if __name__ == "__main__":
    main()
