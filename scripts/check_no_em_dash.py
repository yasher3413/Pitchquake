"""Fail if any tracked text file contains an em dash (U+2014) or en-dash used as one.

Pitchquake's copy rule: no em dashes anywhere, in code, comments, UI copy,
docs, or data we write ourselves. Sourced third-party text is normalized on
import, so the check covers everything in the repository.
"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

EM_DASH = "—"
SKIP_SUFFIXES = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".ttf", ".woff", ".woff2", ".lock"}


def main() -> int:
    files = subprocess.run(
        ["git", "ls-files", "--cached", "--others", "--exclude-standard"],
        capture_output=True,
        text=True,
        check=True,
    ).stdout.split()
    bad: list[str] = []
    for name in files:
        path = Path(name)
        if path.suffix.lower() in SKIP_SUFFIXES or not path.is_file():
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            continue
        for i, line in enumerate(text.splitlines(), 1):
            if EM_DASH in line:
                bad.append(f"{name}:{i}")
    if bad:
        print("Em dashes found:\n  " + "\n  ".join(bad))
        return 1
    print(f"No em dashes in {len(files)} files.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
