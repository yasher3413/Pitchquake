"""football-data.org v4 client: cached, paced, and polite about rate limits.

- The key comes from FOOTBALL_DATA_API_KEY and is sent as the X-Auth-Token
  header. It is never logged and never written to the cache.
- Requests are spaced to stay under the tier's per-minute allowance, and the
  client also honours the X-Requests-Available-Minute and
  X-RequestCounter-Reset headers the API returns.
- A 429 waits for the counter reset (or backs off exponentially) and retries.
- Every response is cached on disk. A finished past season is cached for good;
  current data expires after a short TTL. When the API is unreachable, the
  last cached copy is served (marked stale) instead of failing.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import httpx

from pitchquake.config import Settings, get_settings

log = logging.getLogger(__name__)

FOREVER = float("inf")


class FootballDataError(RuntimeError):
    """The API failed and no cached copy exists."""


@dataclass
class Fetched:
    data: dict[str, Any]
    fetched_at: float
    stale: bool = False
    from_cache: bool = False


class FootballData:
    def __init__(
        self,
        settings: Settings | None = None,
        transport: httpx.AsyncBaseTransport | None = None,
        sleep: Any = asyncio.sleep,
    ) -> None:
        self.s = settings or get_settings()
        self.cache_dir = self.s.pq_cache_dir / "football-data"
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self._client = httpx.AsyncClient(
            base_url=self.s.football_data_base,
            headers={"User-Agent": "Pitchquake/0.1 (league odds; cached, rate limited)"},
            timeout=httpx.Timeout(20.0, connect=10.0),
            transport=transport,
        )
        self._lock = asyncio.Lock()
        self._sleep = sleep
        self._next_ok = 0.0
        self._min_gap = 60.0 / max(1, self.s.football_data_per_minute) + 0.2
        self.requests_made = 0

    async def aclose(self) -> None:
        await self._client.aclose()

    @property
    def has_key(self) -> bool:
        return bool(self.s.football_data_api_key)

    def _path(self, url: str) -> Path:
        return self.cache_dir / (hashlib.sha256(url.encode()).hexdigest()[:24] + ".json")

    def _read_cache(self, url: str) -> Fetched | None:
        p = self._path(url)
        if not p.exists():
            return None
        try:
            raw = json.loads(p.read_text())
            return Fetched(raw["data"], raw["fetched_at"], from_cache=True)
        except (OSError, ValueError, KeyError):
            return None

    def _write_cache(self, url: str, data: dict[str, Any]) -> None:
        p = self._path(url)
        tmp = p.with_suffix(".tmp")
        tmp.write_text(json.dumps({"url": url, "fetched_at": time.time(), "data": data}))
        tmp.replace(p)

    async def get(self, url: str, ttl: float = 300.0, retries: int = 4) -> Fetched:
        """GET a path such as ``/competitions/CL/matches?season=2025``."""
        cached = self._read_cache(url)
        if cached and time.time() - cached.fetched_at < ttl:
            return cached
        if not self.has_key:
            if cached:
                cached.stale = True
                return cached
            raise FootballDataError("FOOTBALL_DATA_API_KEY is not set and nothing is cached")
        try:
            data = await self._fetch(url, retries)
        except (httpx.HTTPError, FootballDataError) as exc:
            if cached:
                log.warning("football-data %s failed (%s); serving cached copy", url, exc)
                cached.stale = True
                return cached
            raise FootballDataError(f"{url}: {exc}") from exc
        self._write_cache(url, data)
        return Fetched(data, time.time())

    async def _fetch(self, url: str, retries: int) -> dict[str, Any]:
        backoff = 10.0
        async with self._lock:
            for attempt in range(retries + 1):
                wait = self._next_ok - time.monotonic()
                if wait > 0:
                    await self._sleep(wait)
                headers = {"X-Auth-Token": self.s.football_data_api_key}
                resp = await self._client.get(url, headers=headers)
                self.requests_made += 1
                self._next_ok = time.monotonic() + self._min_gap
                available = resp.headers.get("X-Requests-Available-Minute")
                reset = _int(resp.headers.get("X-RequestCounter-Reset"))
                if available is not None and _int(available) == 0 and reset:
                    # Out of allowance: hold every request until the counter resets.
                    self._next_ok = time.monotonic() + reset + 1
                if resp.status_code == 429:
                    delay = float(reset + 1) if reset else backoff
                    backoff = min(backoff * 2, 120.0)
                    log.warning("football-data 429 on %s; retrying in %.0fs", url, delay)
                    if attempt == retries:
                        break
                    await self._sleep(delay)
                    continue
                if resp.status_code >= 500 and attempt < retries:
                    await self._sleep(backoff)
                    backoff = min(backoff * 2, 120.0)
                    continue
                if resp.status_code != 200:
                    # The body can echo the request; never include headers.
                    raise FootballDataError(f"HTTP {resp.status_code}")
                return resp.json()
        raise FootballDataError("rate limited after retries")

    # Convenience endpoints -------------------------------------------------

    async def matches(
        self, competition: str, season: int | None = None, ttl: float = 300.0
    ) -> Fetched:
        q = f"?season={season}" if season else ""
        return await self.get(f"/competitions/{competition}/matches{q}", ttl=ttl)

    async def competition(self, competition: str, ttl: float = 3600.0) -> Fetched:
        return await self.get(f"/competitions/{competition}", ttl=ttl)


def _int(v: str | None) -> int:
    try:
        return int(v) if v is not None else 0
    except ValueError:
        return 0
