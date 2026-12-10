"""FastAPI application: JSON under /api, share pages under /q, and the built
web app (web/dist) at every other path in production."""

from __future__ import annotations

import asyncio
import contextlib
import html
import logging
from collections import OrderedDict
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response

from pitchquake import simwrap, views
from pitchquake.config import Settings, get_settings
from pitchquake.footballdata import FootballData
from pitchquake.leagues import leagues
from pitchquake.live import LiveService
from pitchquake.model import ModelParams
from pitchquake.replay import ReplayStore, list_replays

log = logging.getLogger("pitchquake")
DEFAULT_REPLAY = "ucl-2025-26-md8"


class AppState:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.params = ModelParams.load(settings.pq_data_dir / "ratings" / "model.json")
        self.fd = FootballData(settings)
        # One service per league, sharing one rate-limited API client.
        self.lives = {key: LiveService.create(key, self.fd) for key in leagues()}
        self.live = self.lives["ucl"]
        self.replays = ReplayStore(self.params, settings.pq_sims, settings.pq_seed)
        self.tasks: list[asyncio.Task[Any]] = []
        # Rendered share cards, most recent last. A popular quake is drawn once.
        self.cards: OrderedDict[tuple[str, str, float], bytes] = OrderedDict()


def _state(request: Request) -> AppState:
    return request.app.state.pq  # type: ignore[no-any-return]


def _league(key: str) -> None:
    if key not in leagues():
        raise HTTPException(404, f"unknown league {key!r}")


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    logging.basicConfig(
        level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s"
    )

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        st = AppState(settings)
        app.state.pq = st
        # Warm the replay in the background so the first visitor does not wait.
        st.tasks.append(asyncio.create_task(asyncio.to_thread(st.replays.get, DEFAULT_REPLAY)))
        if settings.pq_live:
            for svc in st.lives.values():
                st.tasks.append(asyncio.create_task(svc.run()))
        yield
        for t in st.tasks:
            t.cancel()
        for t in st.tasks:
            with contextlib.suppress(asyncio.CancelledError, Exception):
                await t
        await st.fd.aclose()

    app = FastAPI(title="Pitchquake API", version="0.1.0", lifespan=lifespan)
    app.add_middleware(GZipMiddleware, minimum_size=1024)

    @app.exception_handler(Exception)
    async def unhandled(request: Request, exc: Exception) -> JSONResponse:
        log.exception("unhandled error on %s", request.url.path)
        return JSONResponse({"detail": "Something went wrong on our side."}, status_code=500)

    # --- meta ----------------------------------------------------------------

    @app.get("/api/health")
    async def health(request: Request) -> dict[str, Any]:
        st = _state(request)
        try:
            backend = simwrap.backend_name()
        except simwrap.SimulatorUnavailable:
            backend = "missing"
        s = st.live.status
        return {
            "ok": backend != "missing",
            "simulator": backend,
            "sims": settings.pq_sims,
            "live": {
                "enabled": settings.pq_live,
                "has_key": s.has_key,
                "source_ok": s.ok,
                "stale": s.stale,
                "last_poll": s.last_poll,
                "last_success": s.last_success,
                "error": s.error,
            },
        }

    @app.get("/api/leagues")
    async def list_leagues() -> list[dict[str, Any]]:
        return [
            {
                "key": lg.key,
                "name": lg.name,
                "short": lg.short,
                "tiers": views.tiers_json(lg),
                "columns": views.columns_json(lg),
            }
            for lg in leagues().values()
        ]

    # --- current season ----------------------------------------------------

    def _live_or_503(st: AppState, league: str = "ucl") -> LiveService:
        svc = st.lives[league]
        if svc.state is None:
            detail = "The live season has not loaded yet."
            if not svc.status.has_key and svc.status.last_poll:
                detail = (
                    "No football-data.org key is set, and nothing is cached. Replays still work."
                )
            elif svc.status.error:
                detail = f"The live feed is unavailable ({svc.status.error}). Replays still work."
            raise HTTPException(503, detail)
        return svc

    @app.get("/api/{league}/overview")
    async def overview(league: str, request: Request) -> dict[str, Any]:
        _league(league)
        st = _state(request)
        live = _live_or_503(st, league)
        state = live.state
        assert state is not None
        md = views.current_matchday(state)
        played_mds = sorted(
            {f.matchday for f in state.fixtures}
            - {f.matchday for f in state.fixtures if f.status != "FINISHED"}
        )
        return {
            "league": {"key": state.league.key, "name": state.league.name, "season": "2026-27"},
            "tiers": views.tiers_json(state.league),
            "columns": views.columns_json(state.league),
            "teams": [views.team_json(t) for t in state.teams],
            "table": views.table_json(state, live.odds),
            "matchday": md,
            "matchdays_played": len(played_mds),
            "matchdays_total": max((f.matchday for f in state.fixtures), default=0),
            "any_live": live.any_live(),
            "next_kickoff": live.next_kickoff().isoformat() if live.next_kickoff() else None,
            "awaiting_results": live.awaiting_result()
            or any(views.display_status(f) == "PENDING" for f in state.fixtures),
            "fixtures": [
                views.fixture_json(state, f, st.params, live.odds, with_stakes=True)
                for f in state.fixtures
                if f.matchday == md
            ],
            "updated_at": live.odds_at,
            "sims": live.odds.sims if live.odds else 0,
            "stale": live.status.stale,
            "complete": state.complete(),
        }

    @app.get("/api/{league}/teams/{code}")
    async def team(league: str, code: str, request: Request) -> dict[str, Any]:
        _league(league)
        st = _state(request)
        live = _live_or_503(st, league)
        state = live.state
        assert state is not None
        tm = next((t for t in state.teams if t.tla.lower() == code.lower()), None)
        if tm is None:
            raise HTTPException(404, f"no team {code!r} in this league phase")
        rows = views.table_json(state, live.odds)
        row = next(r for r in rows if r["team"] == tm.id)
        fixtures = []
        for f in state.fixtures:
            if tm.id not in (f.home, f.away):
                continue
            fj = views.fixture_json(state, f, st.params, live.odds)
            fo = live.odds.fixtures.get(f.id) if live.odds else None
            if fo:
                fj["given"] = {
                    o: {k: round(v, 4) for k, v in fo.given[o][tm.id].items()} for o in fo.given
                }
            fixtures.append(fj)
        # Other matches this matchday: this team's odds after each result, so a
        # fan can see who to root for.
        md = views.current_matchday(state)
        elsewhere = []
        for f in state.fixtures:
            if f.matchday != md or tm.id in (f.home, f.away) or f.status == "FINISHED":
                continue
            fo = live.odds.fixtures.get(f.id) if live.odds else None
            if not fo:
                continue
            fj = views.fixture_json(state, f, st.params, live.odds)
            fj["given"] = {
                o: {k: round(v, 4) for k, v in fo.given[o][tm.id].items()} for o in fo.given
            }
            elsewhere.append(fj)
        tid = str(tm.id)
        history = [
            {"label": h["label"], "matchday": h["matchday"], "odds": h["odds"].get(tid)}
            for h in live.season_history
        ]
        quakes = [q for q in live.quakes if any(d["team"] == tm.id for d in q["deltas"][:8])]
        return {
            "team": views.team_json(tm),
            "tiers": views.tiers_json(state.league),
            "columns": views.columns_json(state.league),
            "row": row,
            "positions": [round(p, 4) for p in live.odds.teams[tm.id].positions]
            if live.odds
            else [],
            "fixtures": fixtures,
            "elsewhere": elsewhere,
            "history": history,
            "quakes": quakes[-20:],
            "teams": [views.team_json(t) for t in state.teams],
        }

    @app.get("/api/{league}/matches")
    async def matches(league: str, request: Request, matchday: int | None = None) -> dict[str, Any]:
        _league(league)
        st = _state(request)
        live = _live_or_503(st, league)
        state = live.state
        assert state is not None
        md = matchday or views.current_matchday(state)
        return {
            "matchday": md,
            "fixtures": [
                views.fixture_json(state, f, st.params, live.odds, with_stakes=True)
                for f in state.fixtures
                if f.matchday == md
            ],
        }

    @app.get("/api/{league}/matches/{match_id}")
    async def match(league: str, match_id: int, request: Request) -> dict[str, Any]:
        _league(league)
        st = _state(request)
        live = _live_or_503(st, league)
        state = live.state
        assert state is not None
        try:
            f = state.fixture(match_id)
        except KeyError as exc:
            raise HTTPException(404, "no such match") from exc
        out = views.fixture_json(state, f, st.params, live.odds, with_stakes=True)
        fo = live.odds.fixtures.get(f.id) if live.odds else None
        out["given"] = (
            {o: {str(t): v for t, v in fo.given[o].items()} for o in fo.given} if fo else {}
        )
        return out

    @app.get("/api/{league}/quakes")
    async def quakes(
        league: str, request: Request, limit: int = Query(50, ge=1, le=500)
    ) -> dict[str, Any]:
        _league(league)
        live = _state(request).lives[league]
        return {"quakes": list(reversed(live.quakes[-limit:]))}

    # --- replays ------------------------------------------------------------

    @app.get("/api/replays")
    async def replays() -> list[dict[str, Any]]:
        return list_replays()

    @app.get("/api/replays/{replay_id}")
    async def replay(replay_id: str, request: Request) -> dict[str, Any]:
        st = _state(request)
        try:
            return await asyncio.to_thread(st.replays.get, replay_id)
        except KeyError as exc:
            raise HTTPException(404, "no such replay") from exc

    @app.get("/api/replays/{replay_id}/state")
    async def replay_state(
        replay_id: str, request: Request, t: float = Query(0.0, ge=0, le=200)
    ) -> dict[str, Any]:
        """The replay as it stood at minute ``t``: the latest frame and the
        quakes so far. The web app plays the whole bundle locally; this is for
        other clients and for checking a moment by hand."""
        st = _state(request)
        try:
            b = await asyncio.to_thread(st.replays.get, replay_id)
        except KeyError as exc:
            raise HTTPException(404, "no such replay") from exc
        frame = b["frames"][0]
        for fr in b["frames"]:
            if fr["t"] <= t:
                frame = fr
        so_far = [q for q in b["quakes"] if q["t"] <= t]
        return {"t": t, "frame": frame, "quakes": list(reversed(so_far))}

    # --- quakes and share cards ---------------------------------------------

    async def _find_quake(st: AppState, quake_id: str) -> tuple[dict[str, Any], dict[str, Any]]:
        """A quake and the context (teams, tiers, matches) to draw it."""
        for svc in st.lives.values():
            for q in svc.quakes:
                if q["id"] != quake_id or svc.state is None:
                    continue
                state = svc.state
                ctx = {
                    "teams": {t.id: views.team_json(t) for t in state.teams},
                    "tiers": views.tiers_json(state.league),
                    "fixture": next(
                        (
                            {"home": f.home, "away": f.away}
                            for f in state.fixtures
                            if f.id == q["fixture"]
                        ),
                        None,
                    ),
                    "title": f"{state.league.name}, matchday {q.get('matchday', '')}",
                    "mode": "live",
                }
                return q, ctx
        for r in list_replays():
            if quake_id.startswith(r["id"] + "-"):
                b = await asyncio.to_thread(st.replays.get, r["id"])
                q = next((x for x in b["quakes"] if x["id"] == quake_id), None)
                if q:
                    m = next(m for m in b["matches"] if m["id"] == q["fixture"])
                    ctx = {
                        "teams": {t["id"]: t for t in b["teams"]},
                        "tiers": b["tiers"],
                        "fixture": {"home": m["home"], "away": m["away"]},
                        "title": f"{b['title']} (replay)",
                        "mode": "replay",
                        "replay": r["id"],
                    }
                    return q, ctx
        raise HTTPException(404, "no such quake")

    @app.get("/api/quakes/{quake_id}")
    async def quake(quake_id: str, request: Request) -> dict[str, Any]:
        q, ctx = await _find_quake(_state(request), quake_id)
        return {
            "quake": q,
            "context": {k: v for k, v in ctx.items() if k != "teams"},
            "teams": list(ctx["teams"].values()),
        }

    @app.get("/api/cards/{quake_id}.png")
    async def card(
        quake_id: str, request: Request, format: str = Query("og", pattern="^(og|square|story)$")
    ) -> Response:
        from pitchquake import cards

        st = _state(request)
        q, ctx = await _find_quake(st, quake_id)
        key = (quake_id, format, float(q["magnitude"]))
        png = st.cards.get(key)
        if png is None:
            png = await asyncio.to_thread(cards.render, q, ctx, format)
            st.cards[key] = png
            while len(st.cards) > 300:
                st.cards.popitem(last=False)
        else:
            st.cards.move_to_end(key)
        return Response(
            png,
            media_type="image/png",
            headers={"Cache-Control": "public, max-age=86400"},
        )

    @app.get("/q/{quake_id}", response_class=HTMLResponse)
    async def share_page(quake_id: str, request: Request) -> HTMLResponse:
        """A tiny page for link previews (X, iMessage, Slack...) that sends
        people on to the app."""
        q, ctx = await _find_quake(_state(request), quake_id)
        from pitchquake.cards import headline

        title, desc = headline(q, ctx)
        base = settings.pq_public_url.rstrip("/")
        api_base = str(request.base_url).rstrip("/")
        img = f"{api_base}/api/cards/{quake_id}.png?format=og"
        target = f"{base}/quake/{quake_id}"
        e = html.escape
        body = f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>{e(title)} | Pitchquake</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="{e(desc)}">
<meta property="og:type" content="article"><meta property="og:site_name" content="Pitchquake">
<meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}">
<meta property="og:image" content="{e(img)}"><meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630"><meta property="og:url" content="{e(target)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{e(title)}">
<meta name="twitter:description" content="{e(desc)}"><meta name="twitter:image" content="{e(img)}">
<meta http-equiv="refresh" content="0; url={e(target)}">
</head><body><p><a href="{e(target)}">{e(title)}</a></p></body></html>"""
        return HTMLResponse(body)

    # --- the web app ---------------------------------------------------------

    dist = settings.pq_web_dist

    @app.get("/{path:path}", include_in_schema=False)
    async def spa(path: str) -> Response:
        if path.startswith("api/"):
            raise HTTPException(404, "not found")
        if not dist.exists():
            return JSONResponse(
                {"detail": "Web app not built. Run `make build`, or use the dev server on :5173."},
                status_code=404,
            )
        candidate = (dist / path).resolve()
        if path and candidate.is_file() and dist.resolve() in candidate.parents:
            cache = (
                "public, max-age=31536000, immutable" if "/assets/" in f"/{path}" else "no-cache"
            )
            return FileResponse(candidate, headers={"Cache-Control": cache})
        return FileResponse(dist / "index.html", headers={"Cache-Control": "no-cache"})

    return app
