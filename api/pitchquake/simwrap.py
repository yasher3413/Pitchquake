"""Call the Rust simulator: the PyO3 extension if built, else the pqsim binary."""

from __future__ import annotations

import json
import os
import shutil
import subprocess
from functools import lru_cache
from pathlib import Path
from typing import Any

from pitchquake.config import ROOT

# The simulator caps its own pool at half the cores; default to that cap.
os.environ.setdefault("PQ_SIM_THREADS", str(max(1, (os.cpu_count() or 2) // 2)))


class SimulatorUnavailable(RuntimeError):
    pass


@lru_cache(maxsize=1)
def _backend() -> tuple[str, Any]:
    try:
        import pitchquake_sim  # type: ignore[import-not-found]

        return "pyo3", pitchquake_sim
    except ImportError:
        pass
    candidates = [
        os.environ.get("PQ_SIM_BIN"),
        str(ROOT / "sim" / "target" / "release" / "pqsim"),
        shutil.which("pqsim"),
    ]
    for c in candidates:
        if c and Path(c).is_file() and os.access(c, os.X_OK):
            return "cli", c
    raise SimulatorUnavailable(
        "Simulator not built. Run `make native` (or `cargo build --release` in sim/)."
    )


def backend_name() -> str:
    return _backend()[0]


def _call(op: str, payload: dict[str, Any]) -> Any:
    kind, impl = _backend()
    raw = json.dumps(payload, separators=(",", ":"))
    if kind == "pyo3":
        try:
            out = getattr(impl, op)(raw)
        except ValueError as exc:
            raise ValueError(f"simulator rejected input: {exc}") from exc
    else:
        proc = subprocess.run([impl, op], input=raw, capture_output=True, text=True, timeout=120)
        if proc.returncode != 0:
            raise ValueError(f"simulator rejected input: {proc.stderr.strip()}")
        out = proc.stdout
    return json.loads(out)


def simulate(payload: dict[str, Any]) -> dict[str, Any]:
    return _call("simulate", payload)


def table(payload: dict[str, Any]) -> list[dict[str, Any]]:
    return _call("table", payload)
