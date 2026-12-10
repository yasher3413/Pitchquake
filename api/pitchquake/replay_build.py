"""Build the sourced replay dataset for a past league phase final matchday.

The replay is the 2025-26 league phase Matchday 8 (28 January 2026), when all
18 matches kicked off together. Sources:

- results of Matchdays 1 to 8, and the half-time and full-time score of every
  Matchday 8 match: football-data.org (competition CL, season 2025);
- goal minutes and scorers: the English Wikipedia article "2025-26 UEFA
  Champions League league phase", each match citing UEFA's official
  full-time summary (stored with its revision id);
- club coefficients (tiebreak criterion j): the pot tables in that article.

Every Matchday 8 match is checked: the Wikipedia goals must add up to the
football-data.org final score, and the goals before half time to its
half-time score. The build fails rather than writing anything that does not
reconcile.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from pitchquake import clock, wiki
from pitchquake.config import get_settings
from pitchquake.footballdata import FOREVER, FootballData


@dataclass(frozen=True)
class ReplaySpec:
    id: str
    wiki_title: str
    season: int  # football-data.org season (its start year)
    matchday: int
    title: str
    subtitle: str


REPLAYS = {
    r.id: r
    for r in (
        ReplaySpec(
            "ucl-2025-26-md8",
            "2025–26 UEFA Champions League league phase",
            2025,
            8,
            "Matchday 8, 28 January 2026",
            "The 2025-26 league phase finale: 18 matches, one kickoff",
        ),
        ReplaySpec(
            "ucl-2024-25-md8",
            "2024–25 UEFA Champions League league phase",
            2024,
            8,
            "Matchday 8, 29 January 2025",
            "The first league phase finale, 2024-25: 18 matches, one kickoff",
        ),
    )
}


class ReconcileError(RuntimeError):
    pass


def match_coefficients(text: str, names: dict[int, list[str]]) -> dict[int, float]:
    """Club coefficients from a league phase article, keyed by provider team id.
    Every row must match a different team, or the build fails."""
    coeffs = wiki.parse_coefficients(text)
    if len(coeffs) != len(names):
        raise ReconcileError(f"expected {len(names)} coefficients, got {len(coeffs)}")
    out: dict[int, float] = {}
    for target, display, value in coeffs:
        tid, score = max(
            (wiki.best_team(target, names), wiki.best_team(display, names)), key=lambda x: x[1]
        )
        if score < 0.5 or tid in out:
            raise ReconcileError(f"could not match coefficient row {display!r}")
        out[tid] = value
    return out


async def build_replay(replay_id: str = "ucl-2025-26-md8", out_dir: Path | None = None) -> Path:
    spec = REPLAYS[replay_id]
    s = get_settings()
    fd = FootballData()
    try:
        season = (await fd.matches("CL", spec.season, ttl=FOREVER)).data
    finally:
        await fd.aclose()
    page = await wiki.fetch_page(spec.wiki_title, s.pq_cache_dir / "wikipedia")
    data = assemble(season, page, spec)
    out_dir = out_dir or s.pq_data_dir / "replay"
    out_dir.mkdir(parents=True, exist_ok=True)
    path = out_dir / f"{spec.id}.json"
    path.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n")
    return path


def assemble(
    season: dict[str, Any], page: wiki.Page, spec: ReplaySpec | None = None
) -> dict[str, Any]:
    spec = spec or REPLAYS["ucl-2025-26-md8"]
    MATCHDAY = spec.matchday
    league = [m for m in season["matches"] if m.get("stage") == "LEAGUE_STAGE"]
    if len(league) != 144:
        raise ReconcileError(f"expected 144 league phase matches, got {len(league)}")
    teams: dict[int, dict[str, Any]] = {}
    for m in league:
        for side in ("homeTeam", "awayTeam"):
            t = m[side]
            teams[t["id"]] = {
                "id": t["id"],
                "name": t["name"],
                "short": t["shortName"],
                "tla": t["tla"],
            }
    if len(teams) != 36:
        raise ReconcileError(f"expected 36 teams, got {len(teams)}")
    names = {tid: [t["name"], t["short"], t["tla"]] for tid, t in teams.items()}

    # Coefficients from the pot tables.
    for tid, value in match_coefficients(page.text, names).items():
        teams[tid]["coefficient"] = value

    prior = [
        {
            "id": m["id"],
            "matchday": m["matchday"],
            "home": m["homeTeam"]["id"],
            "away": m["awayTeam"]["id"],
            "hg": m["score"]["fullTime"]["home"],
            "ag": m["score"]["fullTime"]["away"],
        }
        for m in league
        if m["matchday"] < MATCHDAY
    ]
    final_day = [m for m in league if m["matchday"] == MATCHDAY]
    wiki_matches = wiki.parse_matchday(page.text, MATCHDAY)
    if len(final_day) != 18 or len(wiki_matches) != 18:
        raise ReconcileError(f"matchday sizes {len(final_day)} and {len(wiki_matches)}")

    matches: list[dict[str, Any]] = []
    used: set[int] = set()
    for wm in wiki_matches:
        h, hs = max(
            (wiki.best_team(wm.home[0], names), wiki.best_team(wm.home[1], names)),
            key=lambda x: x[1],
        )
        a, as_ = max(
            (wiki.best_team(wm.away[0], names), wiki.best_team(wm.away[1], names)),
            key=lambda x: x[1],
        )
        fm = next(
            (m for m in final_day if m["homeTeam"]["id"] == h and m["awayTeam"]["id"] == a), None
        )
        if fm is None or min(hs, as_) < 0.34 or fm["id"] in used:
            raise ReconcileError(f"no football-data match for {wm.home[1]} v {wm.away[1]}")
        used.add(fm["id"])
        ft = (fm["score"]["fullTime"]["home"], fm["score"]["fullTime"]["away"])
        ht = (fm["score"]["halfTime"]["home"], fm["score"]["halfTime"]["away"])
        if tuple(wm.score) != ft:
            raise ReconcileError(f"{wm.home[1]} v {wm.away[1]}: score {wm.score} != {ft}")
        goals = [(g, h) for g in wm.goals_home] + [(g, a) for g in wm.goals_away]
        if (len(wm.goals_home), len(wm.goals_away)) != ft:
            raise ReconcileError(f"{wm.home[1]} v {wm.away[1]}: goal list does not add up to {ft}")
        first_half = (
            sum(1 for g in wm.goals_home if clock.is_first_half(g.label)),
            sum(1 for g in wm.goals_away if clock.is_first_half(g.label)),
        )
        if first_half != ht:
            raise ReconcileError(f"{wm.home[1]} v {wm.away[1]}: half time {first_half} != {ht}")
        events = sorted(
            (
                {
                    "label": g.label,
                    "t": clock.label_to_t(g.label),
                    "team": team,
                    "scorer": g.scorer,
                    "penalty": g.penalty,
                    "own_goal": g.own_goal,
                }
                for g, team in goals
            ),
            key=lambda e: e["t"],
        )
        matches.append(
            {
                "id": fm["id"],
                "utc": fm["utcDate"],
                "home": h,
                "away": a,
                "final": list(ft),
                "half_time": list(ht),
                "goals": events,
                "uefa_report": wm.uefa_report,
            }
        )

    return {
        "id": spec.id,
        "league": "ucl",
        "season": f"{spec.season}-{(spec.season + 1) % 100:02d}",
        "title": spec.title,
        "subtitle": spec.subtitle,
        "kickoff_utc": min(m["utc"] for m in matches),
        "matchday": MATCHDAY,
        "sources": [
            {
                "what": "Results, half-time and full-time scores",
                "name": "football-data.org",
                "url": "https://www.football-data.org/",
            },
            {
                "what": (
                    "Goal minutes and scorers (each citing UEFA's full-time summary), "
                    "club coefficients"
                ),
                "name": f"Wikipedia: {spec.wiki_title} (revision {page.revid}), CC BY-SA 4.0",
                "url": page.url,
            },
        ],
        "checks": {
            "final_scores_match": True,
            "half_time_scores_match": True,
            "matches": len(matches),
            "goals": sum(len(m["goals"]) for m in matches),
        },
        "teams": sorted(teams.values(), key=lambda t: t["name"]),
        "prior_results": prior,
        "matches": sorted(matches, key=lambda m: m["id"]),
    }
