"""League configs: one TOML file per competition in config/leagues/.

A league defines its provider, how points are awarded, its outcome tiers
(final positions mapped to what they mean), and its tiebreaker lists. The
simulator and the API are generic over these, so adding a league is a config
file plus, if needed, a new tiebreak criterion in the Rust core.
"""

from __future__ import annotations

import tomllib
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from pitchquake.config import get_settings


@dataclass(frozen=True)
class Tier:
    key: str
    label: str
    short: str
    first: int  # 1-based position, inclusive
    last: int


@dataclass(frozen=True)
class League:
    key: str
    name: str
    short: str
    provider: str
    competition: str
    stage: str | None
    teams: int
    points_win: int
    points_draw: int
    neutral: bool
    tiers: tuple[Tier, ...]
    final_criteria: tuple[str, ...]
    interim_criteria: tuple[str, ...]
    # Cumulative outcomes the table shows (e.g. "top 4"); defaults to the tiers.
    columns: tuple[Tier, ...] = ()

    def buckets(self) -> list[int]:
        """Tier index for each final position (0-based), as the simulator wants."""
        out = [0] * self.teams
        for i, t in enumerate(self.tiers):
            for pos in range(t.first, t.last + 1):
                out[pos - 1] = i
        return out

    def tier_of(self, position: int) -> Tier:
        for t in self.tiers:
            if t.first <= position <= t.last:
                return t
        raise ValueError(f"position {position} is outside the table")


def _load(path: Path) -> League:
    raw = tomllib.loads(path.read_text())
    tiers = tuple(
        Tier(t["key"], t["label"], t.get("short", t["label"]), int(t["from"]), int(t["to"]))
        for t in raw["tiers"]
    )
    covered = sorted(p for t in tiers for p in range(t.first, t.last + 1))
    if covered != list(range(1, raw["teams"] + 1)):
        raise ValueError(f"{path.name}: tiers must cover positions 1 to {raw['teams']} once")
    return League(
        key=raw["key"],
        name=raw["name"],
        short=raw.get("short", raw["name"]),
        provider=raw["provider"],
        competition=raw["competition"],
        stage=raw.get("stage"),
        teams=int(raw["teams"]),
        points_win=int(raw.get("points_win", 3)),
        points_draw=int(raw.get("points_draw", 1)),
        neutral=bool(raw.get("neutral", False)),
        tiers=tiers,
        final_criteria=tuple(raw["tiebreak"]["final"]),
        interim_criteria=tuple(raw["tiebreak"].get("interim", raw["tiebreak"]["final"])),
        columns=tuple(
            Tier(c["key"], c["label"], c.get("short", c["label"]), int(c["from"]), int(c["to"]))
            for c in raw.get("columns", [])
        )
        or tiers,
    )


@lru_cache(maxsize=1)
def leagues() -> dict[str, League]:
    folder = get_settings().pq_config_dir / "leagues"
    return {lg.key: lg for lg in (_load(p) for p in sorted(folder.glob("*.toml")))}


def get_league(key: str) -> League:
    try:
        return leagues()[key]
    except KeyError as exc:
        raise KeyError(f"unknown league {key!r}") from exc
