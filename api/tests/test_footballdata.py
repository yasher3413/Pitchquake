import json

import httpx
import pytest

from pitchquake.footballdata import FootballData, FootballDataError


class Script:
    """A fake API that answers from a list of (status, headers, body)."""

    def __init__(self, replies):
        self.replies = list(replies)
        self.calls = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.calls.append(request)
        status, headers, body = self.replies.pop(0)
        return httpx.Response(status, headers=headers, json=body)


async def _sleep(_s):  # never actually wait in tests
    return None


@pytest.fixture
def keyed(tmp_settings, monkeypatch):
    tmp_settings.football_data_api_key = "test-key-123"
    return tmp_settings


async def test_sends_key_header_and_caches(keyed):
    api = Script([(200, {"X-Requests-Available-Minute": "9"}, {"matches": [1]})])
    fd = FootballData(keyed, transport=httpx.MockTransport(api), sleep=_sleep)
    a = await fd.matches("CL", 2026, ttl=600)
    b = await fd.matches("CL", 2026, ttl=600)
    await fd.aclose()
    assert a.data == b.data == {"matches": [1]}
    assert len(api.calls) == 1, "second call must come from the cache"
    assert api.calls[0].headers["X-Auth-Token"] == "test-key-123"
    # The key is never written to disk.
    for p in (keyed.pq_cache_dir / "football-data").glob("*.json"):
        assert "test-key-123" not in p.read_text()


async def test_backs_off_on_429_then_succeeds(keyed):
    waits = []

    async def sleep(s):
        waits.append(s)

    api = Script(
        [
            (429, {"X-RequestCounter-Reset": "7"}, {"message": "slow down"}),
            (200, {}, {"ok": True}),
        ]
    )
    fd = FootballData(keyed, transport=httpx.MockTransport(api), sleep=sleep)
    got = await fd.get("/competitions/CL", ttl=0)
    await fd.aclose()
    assert got.data == {"ok": True}
    assert 8.0 in waits, "waits for the counter reset (7 s) plus a second"


async def test_serves_stale_cache_when_api_fails(keyed):
    ok = Script([(200, {}, {"v": 1})])
    fd = FootballData(keyed, transport=httpx.MockTransport(ok), sleep=_sleep)
    await fd.get("/x", ttl=0)
    await fd.aclose()
    down = Script([(500, {}, {})] * 5)
    fd = FootballData(keyed, transport=httpx.MockTransport(down), sleep=_sleep)
    got = await fd.get("/x", ttl=0)
    await fd.aclose()
    assert got.stale and got.data == {"v": 1}


async def test_error_without_cache(keyed):
    api = Script([(403, {}, {"message": "restricted"})])
    fd = FootballData(keyed, transport=httpx.MockTransport(api), sleep=_sleep)
    with pytest.raises(FootballDataError):
        await fd.get("/restricted", ttl=0)
    await fd.aclose()


async def test_no_key_uses_cache_only(tmp_settings):
    tmp_settings.football_data_api_key = ""
    path = tmp_settings.pq_cache_dir / "football-data"
    fd = FootballData(tmp_settings, transport=httpx.MockTransport(Script([])), sleep=_sleep)
    with pytest.raises(FootballDataError):
        await fd.get("/nothing", ttl=0)
    fd._write_cache("/cached", {"a": 1})
    got = await fd.get("/cached", ttl=0)
    await fd.aclose()
    assert got.stale and got.data == {"a": 1}
    assert path.exists()
    json.loads(next(path.glob("*.json")).read_text())
