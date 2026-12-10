"""Read sourced facts from English Wikipedia league phase pages.

Used for two things football-data.org's free tier does not provide: goal
minutes and scorers for a replayed matchday (each match on the page cites
UEFA's official full-time summary), and each club's UEFA club coefficient
from the league phase pot tables (tiebreak criterion j).

Pages are fetched through the MediaWiki API with their revision id, which is
stored with the data so every number can be traced to an exact page version.
Text is released under CC BY-SA 4.0; see the README's data section.
"""

from __future__ import annotations

import json
import re
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import httpx

API = "https://en.wikipedia.org/w/api.php"
UA = "Pitchquake/0.1 (open source league odds project)"


@dataclass
class Page:
    title: str
    revid: int
    text: str

    @property
    def url(self) -> str:
        title = self.title.replace(" ", "_")
        return f"https://en.wikipedia.org/w/index.php?title={title}&oldid={self.revid}"


async def fetch_page(title: str, cache_dir: Path) -> Page:
    cache_dir.mkdir(parents=True, exist_ok=True)
    path = cache_dir / (re.sub(r"[^A-Za-z0-9]+", "_", title) + ".json")
    if path.exists():
        raw = json.loads(path.read_text())
        return Page(raw["title"], raw["revid"], raw["text"])
    params = {
        "action": "query",
        "prop": "revisions",
        "rvprop": "ids|content",
        "rvslots": "main",
        "titles": title,
        "format": "json",
        "formatversion": "2",
    }
    async with httpx.AsyncClient(headers={"User-Agent": UA}, timeout=30) as client:
        resp = await client.get(API, params=params)
        resp.raise_for_status()
    page = resp.json()["query"]["pages"][0]
    rev = page["revisions"][0]
    out = Page(page["title"], rev["revid"], rev["slots"]["main"]["content"])
    path.write_text(json.dumps({"title": out.title, "revid": out.revid, "text": out.text}))
    return out


# --- names -----------------------------------------------------------------

_NOISE = {
    "fc",
    "cf",
    "afc",
    "sc",
    "ssc",
    "ac",
    "as",
    "fk",
    "sk",
    "bk",
    "if",
    "sv",
    "vfb",
    "vfl",
    "rc",
    "rcd",
    "cd",
    "ud",
    "sl",
    "osc",
    "club",
    "de",
    "the",
    "calcio",
    "sfp",
    "kv",
    "nk",
    "gnk",
    "pfc",
    "cp",
    "1",
    "04",
    "09",
    "1899",
    "1909",
}
_ALIASES = {
    "inter milan": "internazionale",
    "inter": "internazionale",
    "atletico madrid": "atletico",
    "atleti": "atletico",
    "paris saint germain": "psg",
    "bayern munich": "bayern",
    "bayern munchen": "bayern",
    "olympiacos": "olympiakos",
    "bodo glimt": "bodo",
    "sporting cp": "sporting",
    "sporting clube portugal": "sporting",
    "kairat": "kairat",
    "copenhagen": "kobenhavn",
    "union saint gilloise": "union",
    "royale union saint gilloise": "union",
    "athletic bilbao": "athletic",
    "athletic club": "athletic",
    "slavia prague": "slavia",
    "slavia praha": "slavia",
    "red star belgrade": "crvena zvezda",
    "sparta prague": "sparta praha",
}


_TRANSLIT = str.maketrans(
    {
        "ø": "o",
        "Ø": "O",
        "æ": "ae",
        "Æ": "AE",
        "ð": "d",
        "Ð": "D",
        "ł": "l",
        "Ł": "L",
        "ß": "ss",
        "đ": "d",
        "ı": "i",
        "þ": "th",
    }
)


def norm(name: str) -> str:
    name = name.translate(_TRANSLIT)
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    s = " ".join(s.split())
    return _ALIASES.get(s, s)


_TOKEN_ALIASES = {
    "copenhagen": "kobenhavn",
    "pafos": "paphos",
    "munich": "bayern",
    "munchen": "bayern",
}


def tokens(name: str) -> set[str]:
    n = norm(name)
    words = [_TOKEN_ALIASES.get(w, w) for w in n.split()]
    return {w for w in words if w not in _NOISE and len(w) > 1} or set(words)


def best_team(name: str, candidates: dict[int, list[str]]) -> tuple[int, float]:
    """The candidate team id whose names best match ``name`` (Jaccard on tokens)."""
    want = tokens(name)
    best, score = -1, 0.0
    for tid, names in candidates.items():
        for c in names:
            have = tokens(c)
            j = len(want & have) / len(want | have) if want | have else 0.0
            if norm(c) == norm(name):
                j = 1.0
            if j > score:
                best, score = tid, j
    return best, score


# --- wikitext ----------------------------------------------------------------

_LINK = re.compile(r"\[\[([^\]|]+)(?:\|([^\]]+))?\]\]")


def link_text(s: str) -> tuple[str, str] | None:
    """(target, display) of the first wiki link in ``s``."""
    m = _LINK.search(s)
    if not m:
        return None
    return m.group(1).strip(), (m.group(2) or m.group(1)).strip()


def parse_coefficients(text: str) -> list[tuple[str, str, float]]:
    """(link target, display name, coefficient) from the league phase pot tables."""
    out: list[tuple[str, str, float]] = []
    lines = text.splitlines()
    for i, line in enumerate(lines):
        if not line.startswith("|{{#invoke:flag|fbaicon"):
            continue
        lt = link_text(line)
        if not lt:
            continue
        for nxt in lines[i + 1 : i + 3]:
            m = re.match(r"^\|\s*(\d+\.\d+)\s*$", nxt)
            if m:
                out.append((lt[0], lt[1], float(m.group(1))))
                break
    return out


@dataclass
class WikiGoal:
    label: str
    scorer: str
    penalty: bool = False
    own_goal: bool = False


@dataclass
class WikiMatch:
    home: tuple[str, str]
    away: tuple[str, str]
    score: tuple[int, int]
    goals_home: list[WikiGoal] = field(default_factory=list)
    goals_away: list[WikiGoal] = field(default_factory=list)
    uefa_report: str | None = None


_MINUTE = re.compile(r"^\d+(\+\d+)?$")


def parse_goal_line(line: str) -> list[WikiGoal]:
    """One bullet such as ``*[[Kai Havertz|Havertz]] {{goal|15|pen.|90+2}}``."""
    lt = link_text(line)
    scorer = lt[1] if lt else re.sub(r"\{\{.*", "", line.lstrip("*")).strip()
    out: list[WikiGoal] = []
    for tmpl in re.findall(r"\{\{goal\|([^}]*)\}\}", line):
        parts = [p.strip() for p in tmpl.split("|")]
        for p in parts:
            if _MINUTE.match(p):
                out.append(WikiGoal(label=p, scorer=scorer))
            elif out and p:
                low = p.lower()
                if "pen" in low:
                    out[-1].penalty = True
                if "o.g" in low:
                    out[-1].own_goal = True
    return out


def _field(box: str, name: str) -> str:
    m = re.search(rf"^\|\s*{name}\s*=(.*?)(?=^\|\s*\w+\s*=|\Z)", box, re.S | re.M)
    return m.group(1).strip() if m else ""


def parse_matchday(text: str, matchday: int) -> list[WikiMatch]:
    sec = re.search(rf"===\s*Matchday {matchday}\s*===(.*?)(?:\n===[^=]|\n==[^=]|\Z)", text, re.S)
    if not sec:
        raise ValueError(f"no Matchday {matchday} section")
    out: list[WikiMatch] = []
    for box in re.findall(r"\{\{#invoke:Football box\|main(.*?)\n\}\}", sec.group(1), re.S):
        t1 = link_text(_field(box, "team1"))
        t2 = link_text(_field(box, "team2"))
        sc = re.search(r"(\d+)\s*[–-]\s*(\d+)", _field(box, "score"))
        if not (t1 and t2 and sc):
            raise ValueError(f"could not parse box: {box[:120]}")
        m = WikiMatch(home=t1, away=t2, score=(int(sc.group(1)), int(sc.group(2))))
        for line in _field(box, "goals1").splitlines():
            if line.startswith("*"):
                m.goals_home.extend(parse_goal_line(line))
        for line in _field(box, "goals2").splitlines():
            if line.startswith("*"):
                m.goals_away.extend(parse_goal_line(line))
        rep = re.search(r"https://www\.uefa\.com/uefachampionsleague/match/\d+/?", box)
        m.uefa_report = rep.group(0) if rep else None
        out.append(m)
    return out


def as_jsonable(m: WikiMatch) -> dict[str, Any]:
    return {
        "home": m.home,
        "away": m.away,
        "score": m.score,
        "goals_home": [g.__dict__ for g in m.goals_home],
        "goals_away": [g.__dict__ for g in m.goals_away],
    }
