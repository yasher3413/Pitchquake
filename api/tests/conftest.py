from __future__ import annotations

import os
from pathlib import Path

import pytest

# Tests never poll the live API and run fewer simulations.
os.environ.setdefault("PQ_LIVE", "0")
os.environ.setdefault("PQ_SIMS", "10000")
os.environ.setdefault("PQ_SIM_THREADS", "2")

ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture
def tmp_settings(tmp_path, monkeypatch):
    """Settings with a private cache directory."""
    from pitchquake import config

    monkeypatch.setenv("PQ_CACHE_DIR", str(tmp_path / "cache"))
    config.get_settings.cache_clear()
    s = config.get_settings()
    yield s
    config.get_settings.cache_clear()
