from datetime import UTC, datetime, timedelta

from pitchquake.engine import Fixture, State, Team
from pitchquake.leagues import get_league
from pitchquake.live import LiveService, diff_goals, state_from_matches


def _m(mid, md, utc, h, a, status, hg=None, ag=None):
    return {
        "id": mid,
        "matchday": md,
        "stage": "LEAGUE_STAGE",
        "utcDate": utc,
        "status": status,
        "homeTeam": {"id": h, "name": f"Team {h}", "shortName": f"T{h}", "tla": f"T{h}"},
        "awayTeam": {"id": a, "name": f"Team {a}", "shortName": f"T{a}", "tla": f"T{a}"},
        "score": {"fullTime": {"home": hg, "away": ag}},
    }


def test_state_maps_statuses_and_live_minute():
    now = datetime(2027, 1, 27, 21, 10, tzinfo=UTC)
    data = {
        "matches": [
            _m(1, 7, "2027-01-20T20:00:00Z", 1, 2, "FINISHED", 2, 1),
            _m(2, 8, "2027-01-27T20:00:00Z", 3, 4, "IN_PLAY", 0, 1),
            _m(3, 8, "2027-01-27T20:00:00Z", 5, 6, "TIMED"),
            {**_m(4, 0, "2027-02-10T20:00:00Z", 1, 3, "TIMED"), "stage": "PLAYOFFS"},
        ]
    }
    st = state_from_matches(get_league("ucl"), data, None, {}, now)
    by = {f.id: f for f in st.fixtures}
    assert 4 not in by, "knockout matches are not part of the league phase"
    assert by[1].status == "FINISHED" and (by[1].hg, by[1].ag) == (2, 1)
    assert by[2].status == "LIVE" and by[2].ag == 1
    assert 50 < by[2].t < 60  # 70 minutes after kickoff, less the break
    assert by[3].status == "SCHEDULED"


def _two(hg, ag, status="LIVE"):
    teams = [Team(i, f"T{i}", f"T{i}", f"T{i}", 1500) for i in (1, 2, 3, 4)]
    fx = [
        Fixture(10, 8, "2027-01-27T20:00:00Z", 1, 2, status, hg, ag, 50),
        Fixture(11, 8, "2027-01-27T20:00:00Z", 3, 4, "LIVE", 0, 0, 50),
    ]
    return State(get_league("ucl"), teams, fx)


def test_diff_finds_each_new_goal_and_corrections():
    goals, fixes = diff_goals(_two(0, 0), _two(2, 1))
    assert sorted((g.fixture, g.team) for g in goals) == [(10, 1), (10, 1), (10, 2)]
    assert not fixes
    goals, fixes = diff_goals(_two(1, 0), _two(0, 0))
    assert not goals and fixes[0].before == (1, 0)


def test_poll_interval_follows_the_schedule(tmp_settings):
    svc = LiveService.create("ucl")
    now = datetime(2027, 1, 27, 12, 0, tzinfo=UTC)
    st = _two(0, 0, "SCHEDULED")
    for f in st.fixtures:
        f.status = "SCHEDULED"
    st.fixtures[0].utc = (now + timedelta(hours=8)).isoformat()
    st.fixtures[1].utc = (now + timedelta(hours=8)).isoformat()
    svc.state = st
    assert svc.poll_interval(now) == svc.settings.pq_poll_idle
    assert svc.poll_interval(now + timedelta(hours=7, minutes=55)) == svc.settings.pq_poll_live
    # A kickoff two hours ago with no result yet: keep polling fast.
    assert svc.poll_interval(now + timedelta(hours=10)) == svc.settings.pq_poll_live
    # Long after, with the feed still silent: back to idle.
    assert svc.poll_interval(now + timedelta(hours=14)) == svc.settings.pq_poll_idle


async def test_apply_turns_a_new_goal_into_a_quake(tmp_settings):
    """Two polls of the real 2025-26 final matchday: a goal in between becomes
    a quake with deltas for all 36 teams, and odds refresh."""
    from pitchquake import replay

    tmp_settings.pq_sims = 4000
    svc = LiveService.create("ucl")
    svc.settings = tmp_settings
    raw = replay.load_source("ucl-2025-26-md8")
    before = replay.initial_state(raw, replay.ratings_for(raw))
    for f in before.fixtures:
        if f.status == "LIVE":
            f.t = 30.0
    now = datetime(2026, 1, 28, 20, 45, tzinfo=UTC)
    await svc.apply(before, now)
    assert svc.odds is not None and not svc.quakes

    after = before.copy()
    target = next(f for f in after.fixtures if f.status == "LIVE")
    target.hg += 1
    for f in after.fixtures:
        if f.status == "LIVE":
            f.t = 31.0
    await svc.apply(after, now + timedelta(minutes=1))
    assert len(svc.quakes) == 1
    q = svc.quakes[0]
    assert q["fixture"] == target.id and q["team"] == target.home
    assert q["score"] == [1, 0]
    assert q["minute_known"], "seen live, so its minute is known"
    assert len(q["deltas"]) == 36
    # Persisted for restarts.
    assert (svc._dir / "quakes.json").exists()
    # A repeat poll with no change adds nothing.
    await svc.apply(after.copy(), now + timedelta(minutes=2))
    assert len(svc.quakes) == 1


async def test_ratings_refresh_never_runs_during_a_match(tmp_settings):
    class FakeFD:
        has_key = True

    svc = LiveService.create("ucl", FakeFD())  # type: ignore[arg-type]
    svc.state = _two(1, 0)  # both fixtures live
    assert await svc.maybe_refresh_ratings() is False
    svc.fd = None
    assert await svc.maybe_refresh_ratings() is False


async def test_a_lagging_feed_copy_never_undoes_a_result(tmp_settings):
    """football-data.org can serve an older copy of a match after a newer one
    (seen on 10 December 2026: results, then 'TIMED' again). The newer copy
    wins, across restarts, and the goals are not recorded twice when the feed
    serves the result again."""
    from pitchquake import replay

    tmp_settings.pq_sims = 2000
    svc = LiveService.create("ucl")
    svc.settings = tmp_settings
    raw = replay.load_source("ucl-2025-26-md8")
    base = replay.initial_state(raw, replay.ratings_for(raw))
    target = next(f for f in base.fixtures if f.status == "LIVE")

    def poll(status, hg, ag, updated):
        s = base.copy()
        for f in s.fixtures:
            if f.status == "LIVE":
                f.status, f.hg, f.ag, f.t = "SCHEDULED", 0, 0, 0.0
                f.updated = "2026-01-28T01:00:00Z"
        f = s.fixture(target.id)
        f.status, f.hg, f.ag, f.updated = status, hg, ag, updated
        return s

    now = datetime(2026, 1, 28, 23, 0, tzinfo=UTC)
    await svc.apply(poll("SCHEDULED", 0, 0, "2026-01-28T01:00:00Z"), now)
    await svc.apply(poll("FINISHED", 2, 1, "2026-01-28T22:00:00Z"), now)
    assert len(svc.quakes) == 3
    assert not any(q["minute_known"] for q in svc.quakes), "a result after full time has no minutes"
    # A lagging node: the match is back to unplayed, with an older stamp.
    await svc.apply(poll("SCHEDULED", 0, 0, "2026-01-28T01:00:00Z"), now)
    f = svc.state.fixture(target.id)
    assert (f.status, f.hg, f.ag) == ("FINISHED", 2, 1)

    # After a restart the newest copy is still known.
    again = LiveService.create("ucl")
    again.settings = tmp_settings
    await again.apply(poll("SCHEDULED", 0, 0, "2026-01-28T01:00:00Z"), now)
    assert again.state.fixture(target.id).status == "FINISHED"
    assert len(again.quakes) == 3

    # A restart that first sees the stale copy, then the result, adds no duplicates.
    third = LiveService.create("ucl")
    third.settings = tmp_settings
    third._known = {}
    await third.apply(poll("SCHEDULED", 0, 0, "2026-01-28T01:00:00Z"), now)
    await third.apply(poll("FINISHED", 2, 1, "2026-01-28T22:00:00Z"), now)
    assert len(third.quakes) == 3
