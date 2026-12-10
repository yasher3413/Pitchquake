import pytest
from fastapi.testclient import TestClient

from pitchquake.app import create_app


@pytest.fixture(scope="module")
def client():
    with TestClient(create_app()) as c:
        yield c


def test_health(client):
    r = client.get("/api/health").json()
    assert r["ok"] and r["simulator"] in ("pyo3", "cli")


def test_leagues(client):
    lg = client.get("/api/leagues").json()
    ucl = next(x for x in lg if x["key"] == "ucl")
    assert [t["key"] for t in ucl["tiers"]] == ["r16", "playoff", "out"]


def test_unknown_league_is_404(client):
    assert client.get("/api/nope/overview").status_code == 404


def test_replay_bundle_and_state(client):
    lst = client.get("/api/replays").json()
    assert lst[0]["id"] == "ucl-2025-26-md8"
    b = client.get("/api/replays/ucl-2025-26-md8").json()
    assert len(b["quakes"]) == 61
    assert b["frames"][0]["kind"] == "kickoff" and b["frames"][-1]["kind"] == "ft"
    assert len(b["teams"]) == 36
    st = client.get("/api/replays/ucl-2025-26-md8/state", params={"t": 50}).json()
    assert st["frame"]["t"] <= 50
    assert all(q["t"] <= 50 for q in st["quakes"])
    assert client.get("/api/replays/missing").status_code == 404


def test_quake_card_and_share_page(client):
    q = client.get("/api/quakes/ucl-2025-26-md8-01").json()
    assert q["quake"]["id"] == "ucl-2025-26-md8-01"
    for fmt in ("og", "square", "story"):
        r = client.get("/api/cards/ucl-2025-26-md8-01.png", params={"format": fmt})
        assert r.status_code == 200 and r.content[:8] == b"\x89PNG\r\n\x1a\n"
    page = client.get("/q/ucl-2025-26-md8-01").text
    assert 'property="og:image"' in page and "twitter:card" in page
    assert client.get("/api/cards/nope.png").status_code == 404


def test_overview_without_live_data_is_a_clear_503(client):
    r = client.get("/api/ucl/overview")
    # With polling off in tests there is no live state yet.
    assert r.status_code == 503
    assert "Replays still work" in r.json()["detail"] or "not loaded" in r.json()["detail"]
