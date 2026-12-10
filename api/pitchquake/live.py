"""Live mode: poll the current season, turn score changes into quakes.

The free football-data.org tier reports scores but not goal events, so a goal
is detected as a score that went up between two polls. Each one becomes a
quake: the league simulated at that moment without and with the goal.
Polls run every 30 seconds while a match is on (2 of the 10 requests a minute
the tier allows) and every 10 minutes otherwise. If the API fails, the last
good state stays up and the status says it is stale.
"""

from __future__ import annotations

import asyncio
import json
import logging
import time
from dataclasses import asdict, dataclass, field, replace
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

from pitchquake import engine
from pitchquake.clock import live_t, t_to_label
from pitchquake.config import Settings, get_settings
from pitchquake.engine import Fixture, Odds, State, Team
from pitchquake.footballdata import FootballData, FootballDataError
from pitchquake.leagues import League, get_league
from pitchquake.model import ModelParams
from pitchquake.ratings import EUROPE_ONLY_PRIOR, Snapshot
from pitchquake.ratings import load as load_ratings
from pitchquake.replay import quake_json
from pitchquake.teams import meta as team_meta

log = logging.getLogger(__name__)

LIVE_STATUSES = {"IN_PLAY", "PAUSED", "LIVE", "EXTRA_TIME", "PENALTY_SHOOTOUT"}
DONE_STATUSES = {"FINISHED", "AWARDED"}
CURRENT_SEASON = 2026
HISTORY_SIMS = 20_000


def parse_time(s: str) -> datetime:
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


def state_from_matches(
    league: League,
    data: dict[str, Any],
    ratings: Snapshot | None,
    coefficients: dict[int, float],
    now: datetime,
) -> State:
    matches = [
        m for m in data.get("matches", []) if not league.stage or m.get("stage") == league.stage
    ]
    teams: dict[int, Team] = {}
    fixtures: list[Fixture] = []
    for m in matches:
        for side in ("homeTeam", "awayTeam"):
            t = m[side]
            if t.get("id") and t["id"] not in teams:
                tm = team_meta(t["id"], t.get("name", ""), t.get("shortName", ""), t.get("tla", ""))
                teams[t["id"]] = Team(
                    id=t["id"],
                    name=t.get("name") or tm.name,
                    short=tm.name,
                    tla=tm.code,
                    elo=ratings.elo(t["id"]) if ratings else EUROPE_ONLY_PRIOR,
                    coefficient=coefficients.get(t["id"], 0.0),
                )
        if not (m["homeTeam"].get("id") and m["awayTeam"].get("id")):
            continue
        ft = (m.get("score") or {}).get("fullTime") or {}
        hg, ag = ft.get("home") or 0, ft.get("away") or 0
        st = m.get("status", "SCHEDULED")
        if st in DONE_STATUSES:
            status, t = "FINISHED", 0.0
        elif st in LIVE_STATUSES:
            elapsed = (now - parse_time(m["utcDate"])).total_seconds() / 60
            status, t = "LIVE", live_t(elapsed, st)
        else:
            status, t, hg, ag = "SCHEDULED", 0.0, 0, 0
        fixtures.append(
            Fixture(
                id=m["id"],
                matchday=m.get("matchday") or 0,
                utc=m["utcDate"],
                home=m["homeTeam"]["id"],
                away=m["awayTeam"]["id"],
                status=status,  # type: ignore[arg-type]
                hg=hg,
                ag=ag,
                t=t,
                updated=m.get("lastUpdated") or "",
            )
        )
    fixtures.sort(key=lambda f: (f.utc, f.id))
    return State(league, sorted(teams.values(), key=lambda t: t.id), fixtures)


@dataclass
class GoalEvent:
    fixture: int
    team: int


@dataclass
class Correction:
    fixture: int
    before: tuple[int, int]
    after: tuple[int, int]


def diff_goals(prev: State, new: State) -> tuple[list[GoalEvent], list[Correction]]:
    """Goals implied by score changes between two polls, and any scores that
    went down (a goal ruled out, or a data correction)."""
    before = {f.id: f for f in prev.fixtures}
    goals: list[GoalEvent] = []
    fixes: list[Correction] = []
    for f in new.fixtures:
        p = before.get(f.id)
        if p is None or f.status == "SCHEDULED":
            continue
        if f.hg < p.hg or f.ag < p.ag:
            fixes.append(Correction(f.id, (p.hg, p.ag), (f.hg, f.ag)))
            continue
        goals += [GoalEvent(f.id, f.home)] * (f.hg - p.hg)
        goals += [GoalEvent(f.id, f.away)] * (f.ag - p.ag)
    return goals, fixes


@dataclass
class SourceStatus:
    ok: bool = False
    stale: bool = False
    has_key: bool = False
    last_poll: str | None = None
    last_success: str | None = None
    error: str | None = None
    requests: int = 0


@dataclass
class LiveService:
    league: League
    settings: Settings
    params: ModelParams
    ratings: Snapshot | None
    coefficients: dict[int, float]
    fd: FootballData | None = None
    state: State | None = None
    odds: Odds | None = None
    odds_at: str | None = None
    quakes: list[dict[str, Any]] = field(default_factory=list)
    timeline: list[dict[str, Any]] = field(default_factory=list)
    season_history: list[dict[str, Any]] = field(default_factory=list)
    status: SourceStatus = field(default_factory=SourceStatus)
    _history_key: str = ""
    # The newest version of every match seen so far, by the feed's lastUpdated.
    _known: dict[int, Fixture] = field(default_factory=dict)
    _ratings_at: float = 0.0
    _lock: asyncio.Lock = field(default_factory=asyncio.Lock)

    @classmethod
    def create(cls, league_key: str = "ucl", fd: FootballData | None = None) -> LiveService:
        s = get_settings()
        rp = s.pq_data_dir / "ratings" / "elo-latest.json"
        live_rp = s.pq_cache_dir / "ratings" / "elo-live.json"
        if live_rp.exists() and (not rp.exists() or live_rp.stat().st_mtime > rp.stat().st_mtime):
            rp = live_rp
        cp = s.pq_data_dir / "coefficients" / f"{league_key}-2026-27.json"
        coeffs = (
            {int(k): float(v) for k, v in json.loads(cp.read_text())["coefficients"].items()}
            if cp.exists()
            else {}
        )
        svc = cls(
            league=get_league(league_key),
            settings=s,
            params=ModelParams.load(s.pq_data_dir / "ratings" / "model.json"),
            ratings=load_ratings(rp) if rp.exists() else None,
            coefficients=coeffs,
            fd=fd,
        )
        svc._load_persisted()
        return svc

    # --- persistence -------------------------------------------------------

    @property
    def _dir(self) -> Path:
        d = self.settings.pq_cache_dir / "live" / f"{self.league.key}-{CURRENT_SEASON}"
        d.mkdir(parents=True, exist_ok=True)
        return d

    def _load_persisted(self) -> None:
        for name, attr in (("quakes.json", "quakes"), ("timeline.json", "timeline")):
            p = self._dir / name
            if p.exists():
                try:
                    setattr(self, attr, json.loads(p.read_text()))
                except ValueError:
                    log.warning("ignoring unreadable %s", p)
        for q in self.quakes:
            # Quakes recorded before this field existed all came from results
            # that arrived after full time, so their minutes are unknown.
            q.setdefault("minute_known", False)
        p = self._dir / "fixtures.json"
        if p.exists():
            try:
                self._known = {f["id"]: Fixture(**f) for f in json.loads(p.read_text())}
            except (ValueError, TypeError):
                log.warning("ignoring unreadable %s", p)

    def _persist(self) -> None:
        known = [asdict(f) for f in self._known.values()]
        for name, value in (
            ("quakes.json", self.quakes),
            ("timeline.json", self.timeline[-2000:]),
            ("fixtures.json", known),
        ):
            p = self._dir / name
            tmp = p.with_suffix(".tmp")
            tmp.write_text(json.dumps(value, separators=(",", ":")))
            tmp.replace(p)

    # --- polling -----------------------------------------------------------

    def any_live(self) -> bool:
        return bool(self.state and any(f.status == "LIVE" for f in self.state.fixtures))

    def next_kickoff(self, now: datetime | None = None) -> datetime | None:
        """The next kickoff still to come."""
        if not self.state:
            return None
        now = now or datetime.now(UTC)
        upcoming = [
            parse_time(f.utc)
            for f in self.state.fixtures
            if f.status == "SCHEDULED" and f.utc and parse_time(f.utc) > now
        ]
        return min(upcoming) if upcoming else None

    def awaiting_result(self, now: datetime | None = None) -> bool:
        """A kickoff in the last three hours with no result in the feed yet:
        the match is on (or just ended) even if the feed has not caught up."""
        if not self.state:
            return False
        now = now or datetime.now(UTC)
        return any(
            f.status == "SCHEDULED"
            and f.utc
            and timedelta(0) <= now - parse_time(f.utc) <= timedelta(hours=3)
            for f in self.state.fixtures
        )

    def poll_interval(self, now: datetime | None = None) -> float:
        now = now or datetime.now(UTC)
        live = float(self.settings.pq_poll_live)
        if self.any_live() or self.awaiting_result(now):
            return live
        ko = self.next_kickoff(now)
        if ko is None:
            return float(self.settings.pq_poll_idle)
        until = (ko - now).total_seconds()
        if until <= 600:
            return live
        # Sleep until about ten minutes before the next kickoff, at most the idle interval.
        return max(live, min(float(self.settings.pq_poll_idle), until - 600))

    async def refresh(self, now: datetime | None = None) -> None:
        if self.fd is None:
            return
        now = now or datetime.now(UTC)
        self.status.last_poll = now.isoformat()
        self.status.has_key = self.fd.has_key
        ttl = 20.0 if self.any_live() else 120.0
        try:
            got = await self.fd.matches(self.league.competition, CURRENT_SEASON, ttl=ttl)
        except FootballDataError as exc:
            self.status.ok = False
            self.status.error = str(exc)
            log.warning("live refresh failed: %s", exc)
            return
        self.status.requests = self.fd.requests_made
        self.status.stale = got.stale
        self.status.ok = True
        self.status.error = None
        if not got.stale:
            self.status.last_success = datetime.fromtimestamp(got.fetched_at, UTC).isoformat()
        new = state_from_matches(self.league, got.data, self.ratings, self.coefficients, now)
        if len(new.teams) < 2:
            self.status.error = "no league phase matches in the feed"
            return
        await self.apply(new, now)

    def _newest(self, new: State) -> State:
        """Keep, for every match, the newest version the feed has ever served.

        football-data.org sometimes answers from a node that lags behind: a
        match reported finished can come back as not yet played. A copy whose
        lastUpdated is older than one already seen is ignored."""
        for f in new.fixtures:
            k = self._known.get(f.id)
            if k and k.updated and f.updated and k.updated > f.updated:
                log.info("ignoring an older copy of match %s (%s < %s)", f.id, f.updated, k.updated)
                f.status, f.hg, f.ag, f.t, f.updated = k.status, k.hg, k.ag, k.t, k.updated
            else:
                self._known[f.id] = replace(f)
        return new

    async def apply(self, new: State, now: datetime) -> None:
        """Take a new state: emit quakes for new goals, then refresh odds."""
        async with self._lock:
            new = self._newest(new)
            prev = self.state
            sims, seed = self.settings.pq_sims, self.settings.pq_seed
            if prev is not None and {t.id for t in prev.teams} == {t.id for t in new.teams}:
                goals, fixes = diff_goals(prev, new)
                if goals:
                    await asyncio.to_thread(self._quakes_for, prev, new, goals, now, sims, seed)
                for c in fixes:
                    log.info("score correction in %s: %s -> %s", c.fixture, c.before, c.after)
            if prev is None or prev.fingerprint() != new.fingerprint() or self.odds is None:
                odds = await asyncio.to_thread(engine.run_odds, new, self.params, sims, seed, True)
                self.odds, self.odds_at = odds, now.isoformat()
                self.timeline.append(
                    {
                        "at": now.isoformat(),
                        "kind": "update",
                        "odds": {str(k): v.tiers for k, v in odds.teams.items()},
                    }
                )
            self.state = new
            self._persist()

    def _quakes_for(
        self,
        prev: State,
        new: State,
        goals: list[GoalEvent],
        now: datetime,
        sims: int,
        seed: int,
    ) -> None:
        cur = prev.copy()
        new_by_id = {f.id: f for f in new.fixtures}
        # Bring every match to its current status and clock, keeping old scores.
        # A goal's minute is only known (roughly) when the match was seen live;
        # a result that arrives after full time gives no minute at all.
        seen_live = {f.id for f in new.fixtures if f.status == "LIVE"}
        for f in cur.fixtures:
            nf = new_by_id.get(f.id)
            if nf and nf.status != "SCHEDULED" and f.status != "FINISHED":
                f.status = "LIVE"
                f.t = nf.t if nf.status == "LIVE" else max(f.t, 93.0)
        seen = {(q["fixture"], tuple(q["score"])) for q in self.quakes}
        for g in goals:
            t = cur.fixture(g.fixture).t
            q, cur, _, _ = engine.make_quake(cur, g.fixture, g.team, t, self.params, sims, seed)
            if (g.fixture, tuple(q.score)) in seen:
                # Already recorded (the feed served this goal before, then lagged).
                continue
            rec = quake_json(q)
            rec.update(
                created_at=now.isoformat(),
                matchday=cur.fixture(g.fixture).matchday,
                mode="live",
                label=t_to_label(t),
                minute_known=g.fixture in seen_live,
                id=f"{g.fixture}-{int(time.time())}-{q.score[0]}-{q.score[1]}",
            )
            self.quakes.append(rec)
            self.timeline.append(
                {
                    "at": now.isoformat(),
                    "kind": "quake",
                    "quake": rec["id"],
                    "odds": {str(d["team"]): d["after"] for d in rec["deltas"]},
                }
            )

    async def run(self) -> None:
        """Poll forever. Cancelled on shutdown."""
        while True:
            try:
                await self.refresh()
                await self.ensure_season_history()
                await self.maybe_refresh_ratings()
            except asyncio.CancelledError:
                raise
            except Exception:
                log.exception("live loop error")
            await asyncio.sleep(self.poll_interval())

    # --- ratings -------------------------------------------------------------

    RATINGS_EVERY = 24 * 3600.0

    async def maybe_refresh_ratings(self, now: datetime | None = None) -> bool:
        """Rebuild Elo from results once a day, only while nothing is on, so the
        extra requests never delay a live poll. Past seasons come from the
        cache; only current seasons are fetched again."""
        now = now or datetime.now(UTC)
        if self.fd is None or not self.fd.has_key:
            return False
        if self.any_live() or self.awaiting_result(now):
            return False
        ko = self.next_kickoff(now)
        if ko and ko - now < timedelta(hours=1):
            return False
        if time.time() - self._ratings_at < self.RATINGS_EVERY:
            return False
        from pitchquake import ratings as R

        self._ratings_at = time.time()
        try:
            history = await R.fetch_history(self.fd, last_season=CURRENT_SEASON)
        except Exception:
            log.exception("ratings refresh failed; keeping the current ratings")
            return False
        b = R.EloBuilder()
        b.feed(history, until=now)
        if len(b.r) < 36:
            return False
        snap = b.snapshot(now)
        R.save(snap, self.settings.pq_cache_dir / "ratings" / "elo-live.json")
        self.ratings = snap
        if self.state is not None:
            async with self._lock:
                for t in self.state.teams:
                    t.elo = snap.elo(t.id)
                st, sims, seed = self.state, self.settings.pq_sims, self.settings.pq_seed
                run = engine.run_odds
                self.odds = await asyncio.to_thread(run, st, self.params, sims, seed, True)
                self.odds_at = now.isoformat()
            self._history_key = ""  # season chart follows the new ratings
        log.info("ratings refreshed from %d matches", len(b.rated))
        return True

    # --- season history ----------------------------------------------------

    async def ensure_season_history(self) -> None:
        """Odds after each completed matchday, for the team pages' charts."""
        st = self.state
        if st is None:
            return
        done = sorted(
            {f.matchday for f in st.fixtures if f.status == "FINISHED"}
            - {f.matchday for f in st.fixtures if f.status != "FINISHED"}
        )
        # Only finished results and ratings shape the history; live scores do not.
        finished = [(f.id, f.hg, f.ag) for f in st.fixtures if f.status == "FINISHED"]
        elos = [round(t.elo, 1) for t in st.teams]
        key = f"{hash((tuple(finished), tuple(elos)))}:{done}"
        if key == self._history_key:
            return
        self.season_history = await asyncio.to_thread(self._season_history, st, done)
        self._history_key = key

    def _season_history(self, st: State, done: list[int]) -> list[dict[str, Any]]:
        out = []
        for md in [0, *done]:
            s = st.copy()
            for f in s.fixtures:
                if f.matchday > md:
                    f.status, f.hg, f.ag, f.t = "SCHEDULED", 0, 0, 0.0
                elif f.status != "FINISHED":
                    # Played on a later day, or postponed: not part of this point.
                    f.status, f.hg, f.ag, f.t = "SCHEDULED", 0, 0, 0.0
            o = engine.run_odds(s, self.params, HISTORY_SIMS, self.settings.pq_seed)
            out.append(
                {
                    "matchday": md,
                    "label": "Before matchday 1" if md == 0 else f"After matchday {md}",
                    "odds": {str(k): v.tiers for k, v in o.teams.items()},
                }
            )
        return out
