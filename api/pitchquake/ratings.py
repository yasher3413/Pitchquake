"""Team strength: an Elo rating built from match results.

Source: every finished match football-data.org's free tier offers for the
Champions League and the domestic leagues most league phase clubs play in
(Premier League, LaLiga, Bundesliga, Serie A, Ligue 1, Eredivisie, Primeira
Liga, plus the Championship for promoted Premier League clubs), from the
2023-24 season on. Club Elo (clubelo.com) was the first
choice, but its API did not respond from the build machine, and a model that
needs only the one key the project already has is easier to run anywhere.

Rules, in the style of World Football Elo:

- expected score ``E = 1 / (1 + 10 ** (-(R_home + H - R_away) / 400))``,
  home advantage ``H`` = 65 points (none at a neutral venue);
- K = 20 for domestic matches and 30 for European ones, which carry the
  information that links one league's scale to another's;
- a goal-difference multiplier (1, 1.5, then (11 + gd) / 8);
- each summer every rating regresses 20 percent toward its league's prior.

League priors seed the scales (Premier League highest, clubs seen only in
Europe at 1500). European results then move the leagues apart or together.
"""

from __future__ import annotations

import json
import math
from collections.abc import Iterable
from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from pitchquake.footballdata import FOREVER, FootballData

DOMESTIC = ("PL", "PD", "BL1", "SA", "FL1", "DED", "PPL", "ELC")
EUROPE = ("CL",)
PRIOR = {
    "PL": 1650,
    "PD": 1620,
    "BL1": 1610,
    "SA": 1610,
    "FL1": 1570,
    "PPL": 1540,
    "DED": 1530,
    "ELC": 1450,
}
EUROPE_ONLY_PRIOR = 1500.0
HOME_ADV = 65.0
K_DOMESTIC = 20.0
K_EUROPE = 30.0
REGRESS = 0.20
FIRST_SEASON = 2023


@dataclass
class RatedMatch:
    """A finished match with both sides' ratings just before kickoff."""

    id: int
    date: str
    competition: str
    stage: str
    home: int
    away: int
    hg: int
    ag: int
    r_home: float
    r_away: float


@dataclass
class TeamRating:
    id: int
    name: str
    short: str
    tla: str
    elo: float
    league: str | None
    matches: int


@dataclass
class Snapshot:
    as_of: str
    source: str
    teams: dict[int, TeamRating] = field(default_factory=dict)

    def to_json(self) -> dict[str, Any]:
        return {
            "as_of": self.as_of,
            "source": self.source,
            "teams": [asdict(t) for t in sorted(self.teams.values(), key=lambda t: -t.elo)],
        }

    @classmethod
    def from_json(cls, raw: dict[str, Any]) -> Snapshot:
        teams = {int(t["id"]): TeamRating(**t) for t in raw["teams"]}
        return cls(as_of=raw["as_of"], source=raw.get("source", ""), teams=teams)

    def elo(self, team_id: int, default: float = EUROPE_ONLY_PRIOR) -> float:
        t = self.teams.get(team_id)
        return t.elo if t else default


def goal_multiplier(gd: int) -> float:
    gd = abs(gd)
    if gd <= 1:
        return 1.0
    if gd == 2:
        return 1.5
    return (11 + gd) / 8


def expected(r_home: float, r_away: float, neutral: bool = False) -> float:
    h = 0.0 if neutral else HOME_ADV
    return 1.0 / (1.0 + 10 ** (-(r_home + h - r_away) / 400.0))


def score_of(m: dict[str, Any]) -> tuple[int, int] | None:
    """Score after 90 minutes plus stoppage (extra time and penalties excluded)."""
    sc = m.get("score") or {}
    part = sc.get("regularTime") or sc.get("fullTime") or {}
    h, a = part.get("home"), part.get("away")
    if h is None or a is None:
        return None
    return int(h), int(a)


class EloBuilder:
    def __init__(self) -> None:
        self.r: dict[int, float] = {}
        self.league: dict[int, str] = {}
        self.meta: dict[int, dict[str, Any]] = {}
        self.count: dict[int, int] = {}
        self.rated: list[RatedMatch] = []
        self._season_year: int | None = None

    def _prior(self, team: int) -> float:
        lg = self.league.get(team)
        return float(PRIOR[lg]) if lg else EUROPE_ONLY_PRIOR

    def _ensure(self, team: dict[str, Any], comp: str) -> int:
        tid = int(team["id"])
        if comp in DOMESTIC:
            self.league[tid] = comp
        if tid not in self.r:
            self.r[tid] = self._prior(tid)
        self.meta[tid] = {
            "name": team.get("name") or "",
            "short": team.get("shortName") or team.get("name") or "",
            "tla": team.get("tla") or "",
        }
        return tid

    def _maybe_new_season(self, date: datetime) -> None:
        year = date.year if date.month >= 7 else date.year - 1
        if self._season_year is not None and year != self._season_year:
            for tid in self.r:
                self.r[tid] += REGRESS * (self._prior(tid) - self.r[tid])
        self._season_year = year

    def feed(
        self, matches: Iterable[tuple[str, dict[str, Any]]], until: datetime | None = None
    ) -> None:
        """Process ``(competition, match)`` pairs in kickoff order."""
        ordered = sorted(matches, key=lambda cm: cm[1]["utcDate"])
        for comp, m in ordered:
            if m.get("status") != "FINISHED":
                continue
            when = datetime.fromisoformat(m["utcDate"].replace("Z", "+00:00"))
            if until and when >= until:
                break
            sc = score_of(m)
            if sc is None or not m["homeTeam"].get("id") or not m["awayTeam"].get("id"):
                continue
            self._maybe_new_season(when)
            h = self._ensure(m["homeTeam"], comp)
            a = self._ensure(m["awayTeam"], comp)
            hg, ag = sc
            rh, ra = self.r[h], self.r[a]
            neutral = m.get("stage") == "FINAL"
            self.rated.append(
                RatedMatch(m["id"], m["utcDate"], comp, m.get("stage") or "", h, a, hg, ag, rh, ra)
            )
            e = expected(rh, ra, neutral)
            s = 1.0 if hg > ag else 0.5 if hg == ag else 0.0
            k = (K_EUROPE if comp in EUROPE else K_DOMESTIC) * goal_multiplier(hg - ag)
            self.r[h] = rh + k * (s - e)
            self.r[a] = ra - k * (s - e)
            self.count[h] = self.count.get(h, 0) + 1
            self.count[a] = self.count.get(a, 0) + 1

    def snapshot(self, as_of: datetime) -> Snapshot:
        snap = Snapshot(as_of=as_of.isoformat(), source="pitchquake-elo")
        for tid, elo in self.r.items():
            m = self.meta[tid]
            snap.teams[tid] = TeamRating(
                id=tid,
                name=m["name"],
                short=m["short"],
                tla=m["tla"],
                elo=round(elo, 1),
                league=self.league.get(tid),
                matches=self.count.get(tid, 0),
            )
        return snap


async def fetch_history(fd: FootballData, last_season: int) -> list[tuple[str, dict[str, Any]]]:
    """Every match the model learns from. Past seasons are cached for good."""
    out: list[tuple[str, dict[str, Any]]] = []
    for season in range(FIRST_SEASON, last_season + 1):
        for comp in EUROPE + DOMESTIC:
            ttl = FOREVER if season < last_season else 6 * 3600
            try:
                got = await fd.matches(comp, season, ttl=ttl)
            except Exception as exc:  # one league missing should not stop the build
                print(f"  skip {comp} {season}: {exc}")
                continue
            out.extend((comp, m) for m in got.data.get("matches", []))
    return out


async def build(
    fd: FootballData, as_of: datetime | None = None, last_season: int = 2026
) -> tuple[Snapshot, list[RatedMatch]]:
    as_of = as_of or datetime.now(UTC)
    history = await fetch_history(fd, last_season)
    b = EloBuilder()
    b.feed(history, until=as_of)
    return b.snapshot(as_of), b.rated


def save(snap: Snapshot, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(snap.to_json(), indent=1, ensure_ascii=False) + "\n")


def load(path: Path) -> Snapshot:
    return Snapshot.from_json(json.loads(path.read_text()))


def brier(rated: list[RatedMatch]) -> float:
    """Three-way Brier-style check of the Elo expectation (diagnostic only)."""
    if not rated:
        return math.nan
    tot = 0.0
    for m in rated:
        e = expected(m.r_home, m.r_away)
        s = 1.0 if m.hg > m.ag else 0.5 if m.hg == m.ag else 0.0
        tot += (e - s) ** 2
    return tot / len(rated)
