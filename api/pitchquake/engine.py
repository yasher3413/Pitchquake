"""Odds engine: league state in, qualification odds and quakes out.

A *quake* is one goal's effect on the whole league. The rest of the league is
simulated twice at the moment of the goal, once without it and once with it,
on identical random numbers (the simulator keys every draw by fixture), so
the difference is the goal's effect and not Monte Carlo noise.
"""

from __future__ import annotations

import hashlib
import json
import math
import time
from dataclasses import dataclass, field, replace
from typing import Any, Literal

from pitchquake import model, simwrap
from pitchquake.clock import t_to_label
from pitchquake.leagues import League, get_league
from pitchquake.model import ModelParams

Status = Literal["SCHEDULED", "LIVE", "FINISHED"]


@dataclass
class Team:
    id: int
    name: str
    short: str
    tla: str
    elo: float
    coefficient: float = 0.0
    disciplinary: int = 0


@dataclass
class Fixture:
    id: int
    matchday: int
    utc: str
    home: int  # team id
    away: int
    status: Status = "SCHEDULED"
    hg: int = 0
    ag: int = 0
    t: float = 0.0  # timeline minute while live (see clock)
    # The feed's lastUpdated stamp (ISO 8601), so an older copy of a match
    # served by a lagging feed node never overwrites a newer one.
    updated: str = ""


@dataclass
class State:
    league: League
    teams: list[Team]
    fixtures: list[Fixture]

    def team(self, tid: int) -> Team:
        return self._by_id()[tid]

    def _by_id(self) -> dict[int, Team]:
        return {t.id: t for t in self.teams}

    def fixture(self, fid: int) -> Fixture:
        for f in self.fixtures:
            if f.id == fid:
                return f
        raise KeyError(fid)

    def copy(self) -> State:
        return State(self.league, self.teams, [replace(f) for f in self.fixtures])

    def complete(self) -> bool:
        return all(f.status == "FINISHED" for f in self.fixtures)

    def fingerprint(self) -> str:
        key = [(f.id, f.status, f.hg, f.ag, round(f.t, 1)) for f in self.fixtures]
        key2 = [(t.id, round(t.elo, 1)) for t in self.teams]
        return hashlib.sha1(json.dumps([key, key2]).encode()).hexdigest()[:16]


@dataclass
class TeamOdds:
    tiers: dict[str, float]
    positions: list[float]
    mean_points: float


@dataclass
class FixtureOdds:
    home: float
    draw: float
    away: float
    # outcome ("home", "draw", "away") -> team id -> tier key -> probability
    given: dict[str, dict[int, dict[str, float]]] = field(default_factory=dict)


@dataclass
class Odds:
    teams: dict[int, TeamOdds]
    fixtures: dict[int, FixtureOdds]
    sims: int
    ms: float


def payload(
    state: State, params: ModelParams, sims: int, seed: int, conditional: bool
) -> dict[str, Any]:
    lg = state.league
    index = {t.id: i for i, t in enumerate(state.teams)}
    elo = {t.id: t.elo for t in state.teams}
    fixtures = []
    for f in state.fixtures:
        row: dict[str, Any] = {
            "key": f.id,
            "home": index[f.home],
            "away": index[f.away],
            "hg": f.hg,
            "ag": f.ag,
        }
        if f.status == "FINISHED":
            row["finished"] = True
        else:
            minute = f.t if f.status == "LIVE" else 0.0
            lh, la = model.live_rates(params, elo[f.home], elo[f.away], minute, lg.neutral)
            row.update(finished=False, lam_h=lh, lam_a=la)
        fixtures.append(row)
    return {
        "teams": [
            {"code": t.tla or t.short, "coefficient": t.coefficient, "disciplinary": t.disciplinary}
            for t in state.teams
        ],
        "fixtures": fixtures,
        "criteria": list(lg.final_criteria),
        "buckets": lg.buckets(),
        "sims": sims,
        "seed": seed,
        "conditional": conditional,
        "points_win": lg.points_win,
        "points_draw": lg.points_draw,
    }


def run_odds(
    state: State, params: ModelParams, sims: int, seed: int, conditional: bool = False
) -> Odds:
    t0 = time.perf_counter()
    out = simwrap.simulate(payload(state, params, sims, seed, conditional))
    n = out["sims"]
    tiers = [t.key for t in state.league.tiers]
    teams: dict[int, TeamOdds] = {}
    for i, t in enumerate(state.teams):
        teams[t.id] = TeamOdds(
            tiers={k: out["buckets"][i][b] / n for b, k in enumerate(tiers)},
            positions=[c / n for c in out["positions"][i]],
            mean_points=out["mean_points"][i],
        )
    fx: dict[int, FixtureOdds] = {}
    for c in out["conditional"]:
        oc = c["outcomes"]
        fo = FixtureOdds(home=oc[0] / n, draw=oc[1] / n, away=oc[2] / n)
        for o, name in enumerate(("home", "draw", "away")):
            if oc[o] == 0:
                continue
            fo.given[name] = {
                t.id: {k: c["buckets"][o][i][b] / oc[o] for b, k in enumerate(tiers)}
                for i, t in enumerate(state.teams)
            }
        fx[c["key"]] = fo
    return Odds(teams=teams, fixtures=fx, sims=n, ms=(time.perf_counter() - t0) * 1000)


@dataclass
class TableRow:
    team: int
    rank: int
    played: int
    won: int
    drawn: int
    lost: int
    gf: int
    ga: int
    points: int
    away_gf: int
    away_won: int


def current_table(state: State, live_as_final: bool = True) -> list[TableRow]:
    """The table as it stands. Live scores count as if final (the live table
    fans watch on a final matchday). Uses UEFA's interim criteria until every
    match is played, then the full Article 18.01 list."""
    s = state.copy()
    for f in s.fixtures:
        if f.status == "LIVE" and live_as_final:
            f.status = "FINISHED"
    lg = s.league
    crit = lg.final_criteria if s.complete() else lg.interim_criteria
    index = {t.id: i for i, t in enumerate(s.teams)}
    rows = simwrap.table(
        {
            "teams": [
                {
                    "code": t.tla or t.short,
                    "coefficient": t.coefficient,
                    "disciplinary": t.disciplinary,
                }
                for t in s.teams
            ],
            "fixtures": [
                {
                    "key": f.id,
                    "home": index[f.home],
                    "away": index[f.away],
                    "hg": f.hg,
                    "ag": f.ag,
                    "finished": f.status == "FINISHED",
                }
                for f in s.fixtures
            ],
            "criteria": [c for c in crit if c != "lots"],
            "points_win": lg.points_win,
            "points_draw": lg.points_draw,
        }
    )
    out = []
    for r in rows:
        st = r["stats"]
        out.append(
            TableRow(
                team=s.teams[r["team"]].id,
                rank=r["rank"],
                played=st["played"],
                won=st["won"],
                drawn=st["drawn"],
                lost=st["lost"],
                gf=st["gf"],
                ga=st["ga"],
                points=st["points"],
                away_gf=st["away_gf"],
                away_won=st["away_won"],
            )
        )
    return out


# --- quakes ------------------------------------------------------------------


@dataclass
class Delta:
    team: int
    before: dict[str, float]
    after: dict[str, float]

    @property
    def change(self) -> dict[str, float]:
        return {k: self.after[k] - self.before[k] for k in self.after}

    @property
    def shift(self) -> float:
        """Total probability that moved between tiers for this team."""
        return sum(abs(v) for v in self.change.values()) / 2


@dataclass
class Quake:
    id: str
    fixture: int
    team: int  # the team credited with the goal
    t: float
    label: str
    scorer: str | None
    own_goal: bool
    penalty: bool
    score: tuple[int, int]  # after the goal
    magnitude: float
    total_shift: float  # percentage points summed over all teams
    deltas: list[Delta]  # every team, largest shift first
    win_before: tuple[float, float, float]
    win_after: tuple[float, float, float]


MAG_SCALE = 1.25
MAG_REF_PP = 1.5


def magnitude(total_shift_pp: float) -> float:
    """Quake magnitude on a 0 to 10 scale from the total shift: percentage
    points of tier probability that moved, summed over every team.
    Logarithmic like its seismic namesake: ``1.25 * log2(1 + shift / 1.5)``.
    A 1 pp nudge is about 0.9, 10 pp is 3.7, 44 pp (the median goal of the
    2025-26 final matchday) is 6.2, and 200 pp (a goal that moves a team
    between tiers for certain, as Sporting's 90+4 winner did to Real Madrid)
    is 8.8. Capped at 10."""
    if total_shift_pp <= 0:
        return 0.0
    return round(min(10.0, MAG_SCALE * math.log2(1 + total_shift_pp / MAG_REF_PP)), 1)


def make_quake(
    before: State,
    fixture_id: int,
    team_id: int,
    t: float,
    params: ModelParams,
    sims: int,
    seed: int,
    *,
    scorer: str | None = None,
    own_goal: bool = False,
    penalty: bool = False,
    label: str | None = None,
    quake_id: str | None = None,
    odds_before: Odds | None = None,
) -> tuple[Quake, State, Odds, Odds]:
    """The goal's effect. Returns the quake, the state after the goal, and the
    odds before and after it (same random numbers)."""
    b = before.copy()
    for f in b.fixtures:
        if f.status == "LIVE":
            f.t = max(f.t, t)
    fx = b.fixture(fixture_id)
    fx.status = "LIVE"
    fx.t = t
    a = b.copy()
    fa = a.fixture(fixture_id)
    if team_id == fa.home:
        fa.hg += 1
    elif team_id == fa.away:
        fa.ag += 1
    else:
        raise ValueError(f"team {team_id} is not in fixture {fixture_id}")
    ob = odds_before or run_odds(b, params, sims, seed)
    oa = run_odds(a, params, sims, seed)
    deltas = [Delta(tid, ob.teams[tid].tiers, oa.teams[tid].tiers) for tid in oa.teams]
    deltas.sort(key=lambda d: -d.shift)
    total = sum(d.shift for d in deltas) * 100
    elo = {tm.id: tm.elo for tm in b.teams}
    lb = model.live_rates(params, elo[fx.home], elo[fx.away], t, b.league.neutral)
    win_before = model.outcome_probs(lb[0], lb[1], fx.hg, fx.ag)
    win_after = model.outcome_probs(lb[0], lb[1], fa.hg, fa.ag)
    q = Quake(
        id=quake_id or f"{fixture_id}-{int(t)}-{fa.hg}-{fa.ag}",
        fixture=fixture_id,
        team=team_id,
        t=t,
        label=label or t_to_label(t),
        scorer=scorer,
        own_goal=own_goal,
        penalty=penalty,
        score=(fa.hg, fa.ag),
        magnitude=magnitude(total),
        total_shift=round(total, 2),
        deltas=deltas,
        win_before=win_before,
        win_after=win_after,
    )
    return q, a, ob, oa


def advance(state: State, t: float) -> State:
    """Move every live match's clock to ``t`` (no goals)."""
    s = state.copy()
    for f in s.fixtures:
        if f.status == "LIVE":
            f.t = max(f.t, t)
    return s


def for_league(key: str) -> League:
    return get_league(key)
