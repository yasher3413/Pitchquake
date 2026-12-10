"""Match model: independent Poisson goals from Elo ratings, with home advantage.

    log lambda_home = c + h + beta * d
    log lambda_away = c     - beta * d,      d = (elo_home - elo_away) / 400

The three parameters are fitted by maximum likelihood (Newton's method) on
Champions League matches, each paired with both sides' Elo ratings just
before kickoff, so the fit never sees the result it is predicting. At a
neutral venue the home term is split evenly.

In-game, only the minutes still to play are simulated. Goals are not spread
evenly over a match: more come late. Scoring intensity is modelled as rising
linearly through the match, ``w(t) = 1 + t / 222`` over the 97 minutes of the
shared timeline (see ``clock``: stoppage included, half-time break excluded),
which puts about 55 percent of goals in the second half, in line with
published top-league splits. A live match's remaining
expected goals are its full-match rate times the share of intensity left.
"""

from __future__ import annotations

import json
import math
from dataclasses import asdict, dataclass
from pathlib import Path

from pitchquake.clock import FULL_TIME
from pitchquake.ratings import RatedMatch

MATCH_MINUTES = float(FULL_TIME)


@dataclass(frozen=True)
class ModelParams:
    c: float = 0.18
    h: float = 0.24
    beta: float = 0.62
    fitted_on: int = 0
    note: str = "defaults"

    def rates(self, elo_home: float, elo_away: float, neutral: bool = False) -> tuple[float, float]:
        d = (elo_home - elo_away) / 400.0
        hh = self.h / 2 if neutral else self.h
        ha = self.h / 2 if neutral else 0.0
        return math.exp(self.c + hh + self.beta * d), math.exp(self.c + ha - self.beta * d)

    def save(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(asdict(self), indent=1) + "\n")

    @classmethod
    def load(cls, path: Path) -> ModelParams:
        if not path.exists():
            return cls()
        return cls(**json.loads(path.read_text()))


def _cum_intensity(t: float) -> float:
    t = min(max(t, 0.0), MATCH_MINUTES)
    return t + t * t / 444.0


def remaining_share(minute: float) -> float:
    """Share of a match's expected goals still to come after ``minute`` of play."""
    total = _cum_intensity(MATCH_MINUTES)
    return max(0.0, (total - _cum_intensity(minute)) / total)


# A live match always has a little left: after a goal there is a restart, and
# stoppage time runs past the timeline's nominal 97 minutes (Benfica scored at
# 90+8 on the replayed night). Only a finished match has none.
MIN_REMAINING_MINUTES = 2.0


def live_rates(
    params: ModelParams, elo_home: float, elo_away: float, minute: float, neutral: bool = False
) -> tuple[float, float]:
    lh, la = params.rates(elo_home, elo_away, neutral)
    share = remaining_share(min(minute, MATCH_MINUTES - MIN_REMAINING_MINUTES))
    return lh * share, la * share


def outcome_probs(
    lam_h: float, lam_a: float, hg: int = 0, ag: int = 0, cap: int = 12
) -> tuple[float, float, float]:
    """Home win, draw, away win from the current score and remaining rates."""
    ph = [_pmf(lam_h, k) for k in range(cap + 1)]
    pa = [_pmf(lam_a, k) for k in range(cap + 1)]
    win = draw = loss = 0.0
    for i, p in enumerate(ph):
        for j, q in enumerate(pa):
            diff = (hg + i) - (ag + j)
            if diff > 0:
                win += p * q
            elif diff == 0:
                draw += p * q
            else:
                loss += p * q
    s = win + draw + loss
    return win / s, draw / s, loss / s


def _pmf(lam: float, k: int) -> float:
    if lam <= 0:
        return 1.0 if k == 0 else 0.0
    return math.exp(-lam + k * math.log(lam) - math.lgamma(k + 1))


def fit(matches: list[RatedMatch], iters: int = 50) -> ModelParams:
    """Maximum likelihood fit of (c, h, beta) by Newton's method."""
    rows: list[tuple[int, float, float, float]] = []  # (goals, home flag, sign, d)
    for m in matches:
        d = (m.r_home - m.r_away) / 400.0
        home = 0.5 if m.stage == "FINAL" else 1.0
        away = 0.5 if m.stage == "FINAL" else 0.0
        rows.append((m.hg, home, 1.0, d))
        rows.append((m.ag, away, -1.0, d))
    if len(rows) < 50:
        return ModelParams(note="too few matches to fit; defaults")
    theta = [0.2, 0.2, 0.6]
    for _ in range(iters):
        g = [0.0, 0.0, 0.0]
        hess = [[0.0] * 3 for _ in range(3)]
        for y, hf, sg, d in rows:
            x = (1.0, hf, sg * d)
            lam = math.exp(theta[0] * x[0] + theta[1] * x[1] + theta[2] * x[2])
            for i in range(3):
                g[i] += (y - lam) * x[i]
                for j in range(3):
                    hess[i][j] -= lam * x[i] * x[j]
        step = _solve(hess, g)
        theta = [theta[i] - step[i] for i in range(3)]
        if max(abs(s) for s in step) < 1e-9:
            break
    return ModelParams(
        c=round(theta[0], 5),
        h=round(theta[1], 5),
        beta=round(theta[2], 5),
        fitted_on=len(matches),
        note="maximum likelihood on Champions League matches with pre-match Elo",
    )


def _solve(a: list[list[float]], b: list[float]) -> list[float]:
    """Solve a 3x3 system by Gaussian elimination with partial pivoting."""
    n = len(b)
    m = [[*row, b[i]] for i, row in enumerate(a)]
    for col in range(n):
        piv = max(range(col, n), key=lambda r: abs(m[r][col]))
        m[col], m[piv] = m[piv], m[col]
        if abs(m[col][col]) < 1e-12:
            raise ValueError("singular system")
        for r in range(n):
            if r != col:
                f = m[r][col] / m[col][col]
                for c in range(col, n + 1):
                    m[r][c] -= f * m[col][c]
    return [m[i][n] / m[i][i] for i in range(n)]
