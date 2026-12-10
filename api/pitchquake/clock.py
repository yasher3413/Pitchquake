"""The match timeline shared by live mode, replays, and the match model.

Time ``t`` counts minutes of play from kickoff, stoppage time included and
the half-time break excluded. The first half is given three minutes of
stoppage, so the second half starts at ``t = 48`` and its minute 90 is
``t = 93``. A goal listed as "45+2" sits at 47, "46" at 49, "90+4" at 97.
That keeps goals from different matches, all kicking off together, in
the order they really happened, give or take a minute of stoppage.
"""

from __future__ import annotations

import re

FIRST_HALF_STOPPAGE = 3
SECOND_HALF_START = 45 + FIRST_HALF_STOPPAGE
FULL_TIME = SECOND_HALF_START + 45 + 4  # typical second half stoppage
HALF_TIME_BREAK = 15


def label_to_t(label: str) -> float:
    """'45+2' -> 47, '46' -> 49, '90+4' -> 97."""
    m = re.match(r"^\s*(\d+)(?:\s*\+\s*(\d+))?", label)
    if not m:
        raise ValueError(f"bad minute {label!r}")
    base, extra = int(m.group(1)), int(m.group(2) or 0)
    if base <= 45:
        return float(base + extra)
    return float(SECOND_HALF_START + (base - 45) + extra)


def t_to_label(t: float) -> str:
    """A clock reading for timeline time ``t``: 12', 45+2', HT, 67', 90+3'."""
    if t <= 0:
        return "0'"
    if t <= 45:
        return f"{int(t)}'"
    if t < SECOND_HALF_START:
        return f"45+{int(t - 45)}'"
    m = 45 + (t - SECOND_HALF_START)
    if m <= 90:
        return f"{int(m)}'"
    return f"90+{int(m - 90)}'"


def is_first_half(label: str) -> bool:
    m = re.match(r"^\s*(\d+)", label)
    return bool(m) and int(m.group(1)) <= 45


def live_t(elapsed_min: float, status: str) -> float:
    """Estimate ``t`` from wall-clock minutes since kickoff (the free API tier
    gives scores but no match minute). Half time holds the clock at the
    break; afterwards the 15 minute interval is taken out."""
    if status == "PAUSED":
        return float(SECOND_HALF_START)
    if elapsed_min <= SECOND_HALF_START:
        return max(0.0, elapsed_min)
    return float(min(max(SECOND_HALF_START, elapsed_min - HALF_TIME_BREAK), FULL_TIME + 6))
