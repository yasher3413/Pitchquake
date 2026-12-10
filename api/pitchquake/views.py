"""Shape engine objects into API responses."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from pitchquake import engine
from pitchquake.clock import t_to_label
from pitchquake.engine import Fixture, Odds, State, Team
from pitchquake.leagues import League
from pitchquake.model import ModelParams, live_rates, outcome_probs
from pitchquake.teams import meta as team_meta


def team_json(t: Team) -> dict[str, Any]:
    m = team_meta(t.id, t.name, t.short, t.tla)
    return {
        "id": t.id,
        "code": t.tla,
        "name": t.short,
        "full_name": t.name,
        "color": m.color,
        "elo": round(t.elo),
        "coefficient": t.coefficient,
    }


def tiers_json(league: League) -> list[dict[str, Any]]:
    return [
        {"key": t.key, "label": t.label, "short": t.short, "from": t.first, "to": t.last}
        for t in league.tiers
    ]


def columns_json(league: League) -> list[dict[str, Any]]:
    """Cumulative outcomes for display; each spans whole tiers, so the client
    sums tier odds to get them."""
    return [
        {"key": c.key, "label": c.label, "short": c.short, "from": c.first, "to": c.last}
        for c in league.columns
    ]


def table_json(state: State, odds: Odds | None) -> list[dict[str, Any]]:
    rows = engine.current_table(state)
    out = []
    for r in rows:
        o = odds.teams.get(r.team) if odds else None
        out.append(
            {
                "team": r.team,
                "rank": r.rank,
                "played": r.played,
                "won": r.won,
                "drawn": r.drawn,
                "lost": r.lost,
                "gf": r.gf,
                "ga": r.ga,
                "gd": r.gf - r.ga,
                "points": r.points,
                "odds": {k: round(v, 4) for k, v in o.tiers.items()} if o else None,
                "mean_points": round(o.mean_points, 2) if o else None,
            }
        )
    return out


def match_probs(state: State, f: Fixture, params: ModelParams) -> list[float] | None:
    if f.status == "FINISHED":
        return None
    elo = {t.id: t.elo for t in state.teams}
    t = f.t if f.status == "LIVE" else 0.0
    lh, la = live_rates(params, elo[f.home], elo[f.away], t, state.league.neutral)
    return [round(p, 4) for p in outcome_probs(lh, la, f.hg, f.ag)]


def stakes(odds: Odds | None, fixture_id: int, top: int = 6) -> list[dict[str, Any]]:
    """Teams whose odds depend most on this match's result: for each, the
    tier odds given a home win, a draw, and an away win."""
    if odds is None or fixture_id not in odds.fixtures:
        return []
    fo = odds.fixtures[fixture_id]
    outcomes = [o for o in ("home", "draw", "away") if o in fo.given]
    if len(outcomes) < 2:
        return []
    scored = []
    for tid in fo.given[outcomes[0]]:
        spread = 0.0
        for k in fo.given[outcomes[0]][tid]:
            vals = [fo.given[o][tid][k] for o in outcomes]
            spread = max(spread, max(vals) - min(vals))
        scored.append((spread, tid))
    scored.sort(reverse=True)
    return [
        {
            "team": tid,
            "spread": round(sp, 4),
            "given": {o: {k: round(v, 4) for k, v in fo.given[o][tid].items()} for o in outcomes},
        }
        for sp, tid in scored[:top]
        if sp >= 0.005
    ]


def display_status(f: Fixture, now: datetime | None = None) -> str:
    """SCHEDULED, LIVE, FINISHED, or PENDING: kickoff has passed but the data
    feed has no result yet (it is simulated as unplayed until it does)."""
    if f.status != "SCHEDULED" or not f.utc:
        return f.status
    now = now or datetime.now(UTC)
    ko = datetime.fromisoformat(f.utc.replace("Z", "+00:00"))
    return "PENDING" if now >= ko else "SCHEDULED"


def fixture_json(
    state: State, f: Fixture, params: ModelParams, odds: Odds | None, with_stakes: bool = False
) -> dict[str, Any]:
    d: dict[str, Any] = {
        "id": f.id,
        "matchday": f.matchday,
        "utc": f.utc,
        "home": f.home,
        "away": f.away,
        "status": display_status(f),
        "score": [f.hg, f.ag] if f.status != "SCHEDULED" else None,
        "clock": t_to_label(f.t) if f.status == "LIVE" else None,
        "t": f.t if f.status == "LIVE" else None,
        "probs": match_probs(state, f, params),
    }
    if with_stakes:
        d["stakes"] = stakes(odds, f.id)
    return d


def current_matchday(state: State) -> int:
    """The matchday on now, else the next one to start, else the last one."""
    live = [f.matchday for f in state.fixtures if f.status == "LIVE"]
    if live:
        return min(live)
    upcoming = [f.matchday for f in state.fixtures if f.status == "SCHEDULED"]
    if upcoming:
        return min(upcoming)
    return max((f.matchday for f in state.fixtures), default=0)
