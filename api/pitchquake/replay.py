"""Replay mode: a past final matchday replayed goal by goal.

The bundle is computed once (and cached on disk): the league as it stood
before kickoff, then a snapshot every five minutes of play (odds drift toward
certainty as the clock runs even without goals), and a quake for every goal,
each from paired runs on the same random numbers. The client plays the
timeline at any speed without asking the server again.
"""

from __future__ import annotations

import hashlib
import json
import logging
import threading
from dataclasses import asdict
from pathlib import Path
from typing import Any

from pitchquake import engine
from pitchquake.clock import FULL_TIME, SECOND_HALF_START, t_to_label
from pitchquake.config import get_settings
from pitchquake.engine import Fixture, Odds, Quake, State, Team
from pitchquake.leagues import get_league
from pitchquake.model import ModelParams, live_rates, outcome_probs
from pitchquake.ratings import EUROPE_ONLY_PRIOR, Snapshot
from pitchquake.ratings import load as load_ratings
from pitchquake.teams import meta as team_meta

log = logging.getLogger(__name__)

TICK = 5.0
BUNDLE_VERSION = 6


def replay_dir() -> Path:
    return get_settings().pq_data_dir / "replay"


def list_replays() -> list[dict[str, Any]]:
    out = []
    for p in sorted(replay_dir().glob("*.json")):
        raw = json.loads(p.read_text())
        out.append(
            {
                "id": raw["id"],
                "league": raw["league"],
                "season": raw["season"],
                "title": raw["title"],
                "subtitle": raw.get("subtitle", ""),
                "kickoff_utc": raw["kickoff_utc"],
                "goals": raw["checks"]["goals"],
                "matches": raw["checks"]["matches"],
            }
        )
    # Newest first: /replay opens the most recent final matchday.
    return sorted(out, key=lambda r: r["kickoff_utc"], reverse=True)


def load_source(replay_id: str) -> dict[str, Any]:
    p = replay_dir() / f"{replay_id}.json"
    if not p.exists() or "/" in replay_id:
        raise KeyError(replay_id)
    return json.loads(p.read_text())


def ratings_path(raw: dict[str, Any]) -> Path:
    """Each replay uses ratings as they stood on its matchday's morning."""
    return get_settings().pq_data_dir / "ratings" / f"elo-{raw['kickoff_utc'][:10]}.json"


def ratings_for(raw: dict[str, Any]) -> Snapshot | None:
    p = ratings_path(raw)
    return load_ratings(p) if p.exists() else None


def initial_state(raw: dict[str, Any], snap: Snapshot | None) -> State:
    league = get_league(raw["league"])
    teams = [
        Team(
            id=t["id"],
            name=t["name"],
            short=team_meta(t["id"], t["name"], t["short"], t["tla"]).name,
            tla=team_meta(t["id"], t["name"], t["short"], t["tla"]).code,
            elo=snap.elo(t["id"]) if snap else EUROPE_ONLY_PRIOR,
            coefficient=t.get("coefficient", 0.0),
        )
        for t in raw["teams"]
    ]
    fixtures = [
        Fixture(r["id"], r["matchday"], "", r["home"], r["away"], "FINISHED", r["hg"], r["ag"])
        for r in raw["prior_results"]
    ]
    for m in raw["matches"]:
        fixtures.append(
            Fixture(m["id"], raw["matchday"], m["utc"], m["home"], m["away"], "LIVE", 0, 0, 0.0)
        )
    return State(league, teams, fixtures)


def _odds_json(o: Odds) -> dict[str, Any]:
    return {str(tid): {k: round(v, 5) for k, v in to.tiers.items()} for tid, to in o.teams.items()}


def _table_json(state: State) -> list[dict[str, Any]]:
    return [asdict(r) for r in engine.current_table(state)]


def _match_odds(state: State, params: ModelParams) -> dict[str, list[float]]:
    elo = {t.id: t.elo for t in state.teams}
    out = {}
    for f in state.fixtures:
        if f.status != "LIVE":
            continue
        lh, la = live_rates(params, elo[f.home], elo[f.away], f.t, state.league.neutral)
        out[str(f.id)] = [round(p, 4) for p in outcome_probs(lh, la, f.hg, f.ag)]
    return out


def quake_json(q: Quake, top: int | None = None) -> dict[str, Any]:
    deltas = q.deltas if top is None else q.deltas[:top]
    return {
        "id": q.id,
        "fixture": q.fixture,
        "team": q.team,
        "t": q.t,
        "label": q.label,
        "scorer": q.scorer,
        "own_goal": q.own_goal,
        "penalty": q.penalty,
        "score": list(q.score),
        "magnitude": q.magnitude,
        "total_shift": q.total_shift,
        "win_before": [round(p, 4) for p in q.win_before],
        "win_after": [round(p, 4) for p in q.win_after],
        "deltas": [
            {
                "team": d.team,
                "before": {k: round(v, 5) for k, v in d.before.items()},
                "after": {k: round(v, 5) for k, v in d.after.items()},
            }
            for d in deltas
        ],
    }


def build_bundle(replay_id: str, params: ModelParams, sims: int, seed: int) -> dict[str, Any]:
    raw = load_source(replay_id)
    snap = ratings_for(raw)
    state = initial_state(raw, snap)
    league = state.league
    goals = sorted(
        ((g["t"], m["id"], g) for m in raw["matches"] for g in m["goals"]),
        key=lambda x: (x[0], x[1]),
    )
    frames: list[dict[str, Any]] = []
    quakes: list[dict[str, Any]] = []

    def frame(kind: str, t: float, st: State, odds: Odds, quake_id: str | None = None) -> None:
        frames.append(
            {
                "kind": kind,
                "t": t,
                "clock": "FT" if kind == "ft" else t_to_label(t),
                "quake": quake_id,
                "scores": {
                    str(f.id): [f.hg, f.ag] for f in st.fixtures if f.matchday == raw["matchday"]
                },
                "odds": _odds_json(odds),
                "table": _table_json(st),
                "match_odds": _match_odds(st, params) if kind != "ft" else {},
            }
        )

    state0 = engine.advance(state, 0.0)
    frame("kickoff", 0.0, state0, engine.run_odds(state0, params, sims, seed))
    # The pre-kickoff odds, without the live framing, for "how it started".
    t = 0.0
    gi = 0
    ticks = [TICK * k for k in range(1, int(FULL_TIME // TICK) + 1)]
    events: list[tuple[float, str, Any]] = [(x, "tick", None) for x in ticks]
    events += [(g[0], "goal", g) for g in goals]
    events.sort(key=lambda e: (e[0], 0 if e[1] == "goal" else 1))
    for et, kind, g in events:
        t = et
        if kind == "tick":
            state = engine.advance(state, t)
            frame("tick", t, state, engine.run_odds(state, params, sims, seed))
            continue
        _, fid, ev = g
        gi += 1
        q, state, _, oa = engine.make_quake(
            state,
            fid,
            ev["team"],
            ev["t"],
            params,
            sims,
            seed,
            scorer=ev["scorer"],
            own_goal=ev["own_goal"],
            penalty=ev["penalty"],
            label=f"{ev['label']}'",
            quake_id=f"{replay_id}-{gi:02d}",
        )
        quakes.append(quake_json(q))
        frame("goal", t, state, oa, q.id)
    end_t = max(FULL_TIME, t) + 1.0
    final = state.copy()
    for f in final.fixtures:
        f.status = "FINISHED"
    frame("ft", end_t, final, engine.run_odds(final, params, 2000, seed))

    return {
        "version": BUNDLE_VERSION,
        "id": raw["id"],
        "league": league.key,
        "season": raw["season"],
        "title": raw["title"],
        "subtitle": raw.get("subtitle", ""),
        "kickoff_utc": raw["kickoff_utc"],
        "sources": raw["sources"],
        "sims": sims,
        "ratings_as_of": snap.as_of if snap else None,
        "duration": end_t,
        "half_time": SECOND_HALF_START,
        "tiers": [
            {"key": tr.key, "label": tr.label, "short": tr.short, "from": tr.first, "to": tr.last}
            for tr in league.tiers
        ],
        "teams": [
            {
                "id": tm.id,
                "name": tm.short,
                "full_name": tm.name,
                "code": tm.tla,
                "color": team_meta(tm.id).color,
                "elo": tm.elo,
                "coefficient": tm.coefficient,
            }
            for tm in state.teams
        ],
        "matches": [
            {
                "id": m["id"],
                "home": m["home"],
                "away": m["away"],
                "final": m["final"],
                "half_time": m["half_time"],
                "uefa_report": m.get("uefa_report"),
            }
            for m in raw["matches"]
        ],
        "quakes": quakes,
        "frames": frames,
    }


class ReplayStore:
    """Builds bundles once per input and keeps them on disk and in memory."""

    def __init__(self, params: ModelParams, sims: int, seed: int) -> None:
        self.params, self.sims, self.seed = params, sims, seed
        self._mem: dict[str, dict[str, Any]] = {}
        self._lock = threading.Lock()

    def _key(self, replay_id: str) -> str:
        src = (replay_dir() / f"{replay_id}.json").read_bytes()
        rp = ratings_path(load_source(replay_id))
        rb = rp.read_bytes() if rp.exists() else b""
        h = hashlib.sha1(
            src
            + rb
            + json.dumps([asdict(self.params), self.sims, self.seed, BUNDLE_VERSION]).encode()
        )
        return h.hexdigest()[:16]

    def get(self, replay_id: str) -> dict[str, Any]:
        with self._lock:
            if replay_id in self._mem:
                return self._mem[replay_id]
            load_source(replay_id)  # raises KeyError for unknown ids
            cache = (
                get_settings().pq_cache_dir / "replay" / f"{replay_id}-{self._key(replay_id)}.json"
            )
            if cache.exists():
                bundle = json.loads(cache.read_text())
            else:
                log.info("building replay %s (%d sims per run)", replay_id, self.sims)
                bundle = build_bundle(replay_id, self.params, self.sims, self.seed)
                cache.parent.mkdir(parents=True, exist_ok=True)
                cache.write_text(json.dumps(bundle, separators=(",", ":")))
            self._mem[replay_id] = bundle
            return bundle
