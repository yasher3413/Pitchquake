"""Engine tests on the real 2025-26 league phase."""

import itertools
import json
from pathlib import Path

from pitchquake import engine, replay
from pitchquake.model import ModelParams

HERE = Path(__file__).resolve().parent
PARAMS = ModelParams()


def _final_state(replay_id: str = "ucl-2025-26-md8"):
    raw = replay.load_source(replay_id)
    st = replay.initial_state(raw, replay.ratings_for(raw))
    finals = {m["id"]: m["final"] for m in raw["matches"]}
    for f in st.fixtures:
        if f.id in finals:
            f.status, (f.hg, f.ag) = "FINISHED", finals[f.id]
    return st


def test_final_table_matches_official_2024_25_standings():
    """The first league phase too: all 36 positions, from all 144 results."""
    official = json.loads((HERE / "fixtures_official_2024_25_final.json").read_text())
    rows = engine.current_table(_final_state("ucl-2024-25-md8"))
    assert [r.team for r in rows] == [o["id"] for o in official["order"]]
    # The data provider's own table swaps 11th and 12th; UEFA's does not.
    # Real Madrid and Bayern are level on every criterion up to (d), and
    # Real Madrid win (e), away wins, 2 to 1.
    rma, bay = rows[10], rows[11]
    assert (rma.points, rma.gf - rma.ga, rma.gf, rma.away_gf, rma.won) == (
        bay.points,
        bay.gf - bay.ga,
        bay.gf,
        bay.away_gf,
        bay.won,
    )
    assert (rma.away_won, bay.away_won) == (2, 1)


def test_final_table_matches_official_2025_26_standings():
    """Article 18.01 applied to all 144 results reproduces the official
    final league phase table in every position."""
    official = json.loads((HERE / "fixtures_official_2025_26_final.json").read_text())
    rows = engine.current_table(_final_state())
    assert [r.team for r in rows] == [o["id"] for o in official["order"]]
    assert [r.points for r in rows] == [o["points"] for o in official["order"]]


def test_finished_league_is_certain():
    st = _final_state()
    odds = engine.run_odds(st, PARAMS, 2000, 1)
    for t in odds.teams.values():
        assert max(t.tiers.values()) == 1.0


def test_quake_moves_scorer_up_and_conserves_tiers():
    raw = replay.load_source("ucl-2025-26-md8")
    st = engine.advance(replay.initial_state(raw, replay.ratings_for(raw)), 60.0)
    # Sporting's goal at Athletic: one of the biggest of the night.
    m = next(m for m in raw["matches"] if any(g["scorer"] == "Alisson" for g in m["goals"]))
    q, after, _ob, oa = engine.make_quake(st, m["id"], m["away"], 60.0, PARAMS, 10_000, 7)
    assert after.fixture(m["id"]).ag == 1
    d = next(d for d in q.deltas if d.team == m["away"])
    assert d.after["r16"] + d.after["playoff"] >= d.before["r16"] + d.before["playoff"]
    for t in oa.teams.values():
        assert abs(sum(t.tiers.values()) - 1) < 1e-9
    # Tier probabilities are conserved: what one team gains, others lose.
    for k in ("r16", "playoff", "out"):
        assert abs(sum(dd.after[k] - dd.before[k] for dd in q.deltas)) < 1e-9
    assert q.magnitude > 0


def test_same_seed_gives_identical_odds():
    raw = replay.load_source("ucl-2025-26-md8")
    st = engine.advance(replay.initial_state(raw, replay.ratings_for(raw)), 30.0)
    a = engine.run_odds(st, PARAMS, 5000, 3)
    b = engine.run_odds(st, PARAMS, 5000, 3)
    assert {k: v.tiers for k, v in a.teams.items()} == {k: v.tiers for k, v in b.teams.items()}


def test_magnitude_scale():
    assert engine.magnitude(0) == 0
    vals = [engine.magnitude(x) for x in (1, 10, 44, 200, 1e6)]
    assert vals == sorted(vals)
    assert 0.5 < vals[0] < 1.2
    assert 8 < vals[3] < 9.5
    assert vals[-1] == 10.0


def test_interim_table_uses_alphabetical_order():
    raw = replay.load_source("ucl-2025-26-md8")
    st = replay.initial_state(raw, None)
    for f in st.fixtures:
        if f.matchday == 8:
            f.status = "SCHEDULED"
    rows = engine.current_table(st)
    codes = {t.id: t.tla for t in st.teams}
    for a, b in itertools.pairwise(rows):
        if a.rank == b.rank:
            assert codes[a.team] < codes[b.team]
