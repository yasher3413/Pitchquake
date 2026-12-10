"""Team display metadata: code, short name, and a flat color chip.

Curated in config/teams.json by football-data.org team id. A club missing
from the file falls back to the provider's names and a color derived from its
id, so a new club never breaks the app.
"""

from __future__ import annotations

import colorsys
import json
from dataclasses import dataclass
from functools import lru_cache

from pitchquake.config import get_settings


@dataclass(frozen=True)
class TeamMeta:
    code: str
    name: str
    color: str


@lru_cache(maxsize=1)
def _curated() -> dict[int, TeamMeta]:
    path = get_settings().pq_config_dir / "teams.json"
    if not path.exists():
        return {}
    raw = json.loads(path.read_text())["teams"]
    return {int(k): TeamMeta(v["code"], v["name"], v["color"]) for k, v in raw.items()}


def _fallback_color(team_id: int) -> str:
    h = (team_id * 0.61803398875) % 1.0
    r, g, b = colorsys.hls_to_rgb(h, 0.55, 0.55)
    return f"#{int(r * 255):02X}{int(g * 255):02X}{int(b * 255):02X}"


def meta(team_id: int, name: str = "", short: str = "", tla: str = "") -> TeamMeta:
    m = _curated().get(team_id)
    if m:
        return m
    code = (tla or short or name or "???")[:3].upper()
    return TeamMeta(code, short or name or code, _fallback_color(team_id))
