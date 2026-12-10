"""Runtime settings, read from the environment (and the repo's .env)."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(ROOT / ".env", ".env"), env_file_encoding="utf-8", extra="ignore"
    )

    # football-data.org key, sent as the X-Auth-Token header.
    football_data_api_key: str = ""
    football_data_base: str = "https://api.football-data.org/v4"
    # Free tier: 10 requests a minute. Requests are spaced to stay under it.
    football_data_per_minute: int = 10

    # Simulations per odds update. The floor is 10,000.
    pq_sims: int = 50_000
    pq_seed: int = 20260
    # Seconds between live polls while a match is on, and when nothing is.
    pq_poll_live: int = 30
    pq_poll_idle: int = 600
    # Set to 0 to run without the background poller (tests, replay-only demo).
    pq_live: bool = True

    pq_data_dir: Path = ROOT / "data"
    pq_config_dir: Path = ROOT / "config"
    pq_cache_dir: Path = ROOT / ".cache"
    pq_web_dist: Path = ROOT / "web" / "dist"
    # Public origin used in share links and Open Graph tags.
    pq_public_url: str = "http://localhost:5173"


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
