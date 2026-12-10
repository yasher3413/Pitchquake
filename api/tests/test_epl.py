"""The Premier League config runs on the same engine."""

import random

from pitchquake import engine
from pitchquake.engine import Fixture, State, Team
from pitchquake.leagues import get_league
from pitchquake.model import ModelParams


def test_config_tiers_and_columns():
    lg = get_league("epl")
    assert lg.teams == 20
    assert [t.key for t in lg.tiers] == ["title", "ucl", "fifth", "mid", "down"]
    assert [c.key for c in lg.columns] == ["title", "top4", "top5", "down"]
    # Every display column is a run of whole tiers.
    edges = {t.first for t in lg.tiers} | {t.last + 1 for t in lg.tiers}
    for c in lg.columns:
        assert c.first in edges and c.last + 1 in edges
    assert "head_to_head_points" in lg.final_criteria


def test_season_simulates_with_head_to_head_rules():
    lg = get_league("epl")
    rng = random.Random(3)
    teams = [Team(i, f"Club {i}", f"C{i}", f"C{i:02d}", 1500 + 10 * i) for i in range(1, 21)]
    fixtures, key = [], 1
    for h in range(1, 21):
        for a in range(1, 21):
            if h != a:
                done = key % 2 == 0
                fixtures.append(
                    Fixture(
                        key,
                        1,
                        "",
                        h,
                        a,
                        "FINISHED" if done else "SCHEDULED",
                        rng.randint(0, 3) if done else 0,
                        rng.randint(0, 2) if done else 0,
                    )
                )
                key += 1
    st = State(lg, teams, fixtures)
    odds = engine.run_odds(st, ModelParams(), 3000, 1)
    for t in odds.teams.values():
        assert abs(sum(t.tiers.values()) - 1) < 1e-9
    title = sum(t.tiers["title"] for t in odds.teams.values())
    down = sum(t.tiers["down"] for t in odds.teams.values())
    assert abs(title - 1) < 1e-9 and abs(down - 3) < 1e-9
    rows = engine.current_table(st)
    assert len(rows) == 20 and rows[0].points >= rows[-1].points
