import json

import pytest

from pitchquake import clock, wiki
from pitchquake.config import get_settings


def test_goal_line_with_several_minutes_and_notes():
    goals = wiki.parse_goal_line("*[[Kai Havertz|Havertz]] {{goal|15|pen.|90+2}}")
    assert [(g.label, g.scorer, g.penalty) for g in goals] == [
        ("15", "Havertz", True),
        ("90+2", "Havertz", False),
    ]


def test_own_goal_flag():
    (g,) = wiki.parse_goal_line("*[[Some Defender|Defender]] {{goal|33|o.g.}}")
    assert g.own_goal and g.label == "33"


def test_parse_matchday_box():
    text = """===Matchday 8===
{{#invoke:Football box|main
|team1      = [[Arsenal F.C.|Arsenal]] {{#invoke:flag|fbaicon|ENG}}
|score      = 3–2
|team2      = {{#invoke:flag|fbaicon|KAZ}} [[FC Kairat|Kairat]]
|goals1     =
*[[Viktor Gyökeres|Gyökeres]] {{goal|3}}
*[[Kai Havertz|Havertz]] {{goal|15}}
*[[Gabriel Martinelli|Martinelli]] {{goal|36}}
|goals2     =
*[[Jorginho (footballer, born 1997)|Jorginho]] {{goal|7|pen.}}
*[[Ricardinho (footballer, born 2001)|Ricardinho]] {{goal|90+4}}
|stadium    = [[Emirates Stadium]]
}}
==Next==
"""
    (m,) = wiki.parse_matchday(text, 8)
    assert m.home[1] == "Arsenal" and m.away[1] == "Kairat"
    assert m.score == (3, 2)
    assert [g.label for g in m.goals_away] == ["7", "90+4"]
    assert m.goals_away[0].penalty


def test_team_name_matching_handles_aliases_and_letters():
    names = {
        1: ["FC København", "København"],
        2: ["FC Bayern München", "Bayern"],
        3: ["PSV", "PSV"],
    }
    assert wiki.best_team("F.C. Copenhagen", names)[0] == 1
    assert wiki.best_team("Bayern Munich", names)[0] == 2
    assert wiki.best_team("PSV Eindhoven", names)[0] == 3


def _replay(replay_id="ucl-2025-26-md8"):
    return json.loads((get_settings().pq_data_dir / "replay" / f"{replay_id}.json").read_text())


@pytest.mark.parametrize(("replay_id", "goals"), [("ucl-2025-26-md8", 61), ("ucl-2024-25-md8", 64)])
def test_committed_replay_reconciles(replay_id, goals):
    r = _replay(replay_id)
    assert len(r["teams"]) == 36
    assert len(r["matches"]) == 18
    assert len(r["prior_results"]) == 126  # matchdays 1 to 7
    assert all(t.get("coefficient", 0) > 0 for t in r["teams"])
    total = 0
    for m in r["matches"]:
        home = [g for g in m["goals"] if g["team"] == m["home"]]
        away = [g for g in m["goals"] if g["team"] == m["away"]]
        assert [len(home), len(away)] == m["final"]
        first = [
            sum(1 for g in home if clock.is_first_half(g["label"])),
            sum(1 for g in away if clock.is_first_half(g["label"])),
        ]
        assert first == m["half_time"]
        assert [g["t"] for g in m["goals"]] == sorted(g["t"] for g in m["goals"])
        total += len(m["goals"])
    assert total == r["checks"]["goals"] == goals
