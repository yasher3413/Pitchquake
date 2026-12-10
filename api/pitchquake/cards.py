"""Quake cards: shareable PNGs drawn with Pillow.

Formats: ``og`` 1200x630 (link previews on X, iMessage, Slack), ``square``
1080x1350 (Instagram feed, 4:5), ``story`` 1080x1920 (Instagram stories).
The font is Archivo (SIL Open Font License, bundled in ./fonts), used at an
extra-condensed width for numbers and at normal width for text, matching the
web app. No crests or competition marks: teams are a flat color chip and a
code.
"""

from __future__ import annotations

import io
from functools import lru_cache
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFilter, ImageFont

FONT = Path(__file__).resolve().parent / "fonts" / "Archivo.ttf"

NIGHT = (15, 21, 18)
STRIPE = (21, 33, 27)
CHALK = (233, 239, 234)
LINE = (41, 52, 46)
INK = (237, 240, 234)
SOFT = (160, 172, 165)
AMBER = (227, 181, 82)
UP = (127, 178, 255)
DOWN = (255, 116, 102)

SIZES = {"og": (1200, 630), "square": (1080, 1350), "story": (1080, 1920)}
MINUS = "−"


@lru_cache(maxsize=64)
def font(size: int, weight: int = 400, width: int = 100) -> ImageFont.FreeTypeFont:
    f = ImageFont.truetype(str(FONT), size)
    f.set_variation_by_axes([weight, width])
    return f


def display(size: int, weight: int = 800) -> ImageFont.FreeTypeFont:
    return font(size, weight, 62)


def _hex(c: str) -> tuple[int, int, int]:
    c = c.lstrip("#")
    return int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16)


def _pct(p: float) -> str:
    v = p * 100
    if 0 < v < 0.5:
        return "<1%"
    if 99.5 < v < 100:
        return ">99%"
    return f"{v:.0f}%"


def _pp(d: float) -> str:
    v = d * 100
    if abs(v) < 0.05:
        return "0.0"
    return f"{'+' if v > 0 else MINUS}{abs(v):.1f}"


def key_tier(delta: dict[str, Any], tiers: list[dict[str, Any]]) -> dict[str, Any]:
    """The tier whose odds moved most for this team."""
    return max(tiers, key=lambda t: abs(delta["after"][t["key"]] - delta["before"][t["key"]]))


def headline(q: dict[str, Any], ctx: dict[str, Any]) -> tuple[str, str]:
    teams = ctx["teams"]
    scorer_team = teams[q["team"]]["name"]
    who = q.get("scorer") or "Goal"
    og = " (own goal)" if q.get("own_goal") else ""
    title = f"{who}{og} {q['label']} for {scorer_team}: magnitude {q['magnitude']:.1f}"
    parts = []
    moved = movers(q, 3)
    if not moved:
        side = 0 if q["team"] == (ctx.get("fixture") or {}).get("home") else 2
        wb, wa = q["win_before"][side], q["win_after"][side]
        return title, (
            f"No team's qualification odds moved: {scorer_team}'s chance of winning the match "
            f"went from {_pct(wb)} to {_pct(wa)}."
        )
    for d in moved:
        t = key_tier(d, ctx["tiers"])
        parts.append(
            f"{teams[d['team']]['name']} {t['label']} {_pct(d['before'][t['key']])} to "
            f"{_pct(d['after'][t['key']])}"
        )
    return title, "Biggest swings: " + "; ".join(parts) + "."


def _background(w: int, h: int) -> Image.Image:
    img = Image.new("RGB", (w, h), NIGHT)
    dr = ImageDraw.Draw(img)
    # Mowing stripes.
    band = w // 9
    for i in range(0, 10, 2):
        dr.rectangle([i * band, 0, (i + 1) * band, h], fill=STRIPE)
    # Pitch markings, faint: halfway line and centre circle off the right edge.
    lines = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lines)
    cx, cy, r = int(w * 0.86), int(h * 0.5), int(min(w, h) * 0.42)
    ld.line([(cx, 0), (cx, h)], fill=(*CHALK, 22), width=4)
    ld.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(*CHALK, 22), width=4)
    ld.ellipse([cx - 8, cy - 8, cx + 8, cy + 8], fill=(*CHALK, 30))
    img.paste(lines, (0, 0), lines)
    # Floodlight haze from the top left.
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gr = int(max(w, h) * 0.45)
    gd.ellipse([-gr // 2, -gr // 2, gr, gr], fill=(255, 236, 190, 26))
    glow = glow.filter(ImageFilter.GaussianBlur(gr // 4))
    img.paste(glow, (0, 0), glow)
    return img


def _chip(dr: ImageDraw.ImageDraw, x: int, y: int, size: int, color: str) -> None:
    dr.rounded_rectangle([x, y, x + size, y + size], radius=max(2, size // 6), fill=_hex(color))


def _triangle(
    dr: ImageDraw.ImageDraw, x: float, y: float, size: float, up: bool, fill: Any
) -> None:
    """A filled triangle (the font has no arrow glyphs). (x, y) is the top left."""
    if up:
        pts = [(x, y + size), (x + size, y + size), (x + size / 2, y)]
    else:
        pts = [(x, y), (x + size, y), (x + size / 2, y + size)]
    dr.polygon(pts, fill=fill)


def movers(q: dict[str, Any], n: int) -> list[dict[str, Any]]:
    return [
        d
        for d in q["deltas"]
        if any(abs(d["after"][k] - d["before"][k]) >= 0.0005 for k in d["after"])
    ][:n]


def render(q: dict[str, Any], ctx: dict[str, Any], fmt: str = "og") -> bytes:
    w, h = SIZES[fmt]
    img = _background(w, h)
    dr = ImageDraw.Draw(img)
    teams = ctx["teams"]
    tiers = ctx["tiers"]
    fx = ctx.get("fixture") or {}
    wide = fmt == "og"
    pad = 64 if wide else 84
    s = 1.0 if wide else 1.3

    def px(v: float) -> int:
        return int(v * s)

    # Header: wordmark left, context right.
    dr.text((pad, pad - 10), "Pitchquake", font=display(px(44)), fill=INK)
    ctx_line = ctx.get("title", "")
    cf = font(px(21), 500)
    if wide:
        dr.text((w - pad - dr.textlength(ctx_line, font=cf), pad + 6), ctx_line, font=cf, fill=SOFT)
        y = pad + 96
    else:
        dr.text((pad, pad + px(56)), ctx_line, font=cf, fill=SOFT)
        y = pad + px(120)

    # The goal: minute in amber, scorer, then the score.
    home, away = teams.get(fx.get("home"), {}), teams.get(fx.get("away"), {})
    sc = q["score"]
    who = q.get("scorer") or "Goal"
    if q.get("own_goal"):
        who += " (own goal)"
    elif q.get("penalty"):
        who += " (pen.)"
    mf = display(px(66))
    dr.text((pad, y), q["label"], font=mf, fill=AMBER)
    lw = dr.textlength(q["label"], font=mf)
    sf = font(px(46), 700)
    max_who = (w - pad * 2 - lw - 22) if not wide else (w * 0.58 - pad - lw - 22)
    while dr.textlength(who, font=sf) > max_who and sf.size > 24:
        sf = font(sf.size - 2, 700)
    dr.text((pad + lw + 22, y + px(66) - sf.size - px(4)), who, font=sf, fill=INK)
    y += px(86)
    score_line = f"{home.get('name', '')} {sc[0]}\u2013{sc[1]} {away.get('name', '')}"
    dr.text((pad, y), score_line, font=font(px(30), 500), fill=SOFT)

    # Magnitude: the one loud number.
    mag = f"{q['magnitude']:.1f}"
    shift = f"{q['total_shift']:.0f} pp of odds moved"
    if wide:
        mgf = display(132, 900)
        mw = dr.textlength(mag, font=mgf)
        mx, my = w - pad - mw, pad + 62
        dr.text((mx, my), mag, font=mgf, fill=AMBER)
        lf = font(20, 600)
        dr.text(
            (mx - 16 - dr.textlength("magnitude", font=lf), my + 74),
            "magnitude",
            font=lf,
            fill=SOFT,
        )
        sf2 = font(20, 500)
        dr.text((mx - 16 - dr.textlength(shift, font=sf2), my + 100), shift, font=sf2, fill=SOFT)
        y = pad + 250
    else:
        y += px(64)
        mgf = display(px(170), 900)
        dr.text((pad, y), mag, font=mgf, fill=AMBER)
        mw = dr.textlength(mag, font=mgf)
        dr.text((pad + mw + 28, y + px(78)), "magnitude", font=font(px(26), 600), fill=INK)
        dr.text((pad + mw + 28, y + px(114)), shift, font=font(px(24), 500), fill=SOFT)
        y += px(215)

    # The swings: biggest movers across the whole league.
    cols = 2 if wide else 1
    gap = 48
    col_w = (w - 2 * pad - (gap if wide else 0)) // cols
    row_h = 84 if wide else px(88)
    dr.line([(pad, y), (w - pad, y)], fill=LINE, width=2)
    y += px(26)
    footer_top = h - pad - px(30)
    fit = max(1, (footer_top - y) // row_h) * cols
    rows = movers(q, min(fit, 4 if wide else 12))
    for i, d in enumerate(rows):
        col, row = (i % cols, i // cols)
        x = pad + col * (col_w + gap)
        yy = y + row * row_h
        t = teams[d["team"]]
        tier = key_tier(d, tiers)
        k = tier["key"]
        change = d["after"][k] - d["before"][k]
        # For the bottom tier a rise is bad news: color by what it means.
        good = change > 0 if k != tiers[-1]["key"] else change < 0
        color = UP if good else DOWN
        chip = px(28)
        _chip(dr, x, yy + px(8), chip, t.get("color", "#888888"))
        cdf = display(px(40))
        dr.text((x + chip + 14, yy), t["code"], font=cdf, fill=INK)
        cw = dr.textlength(t["code"], font=cdf)
        if t["name"].upper() != t["code"]:
            dr.text((x + chip + 26 + cw, yy + px(14)), t["name"], font=font(px(21), 500), fill=SOFT)
        detail = f"{tier['label']} {_pct(d['before'][k])} to {_pct(d['after'][k])}"
        dr.text((x + chip + 14, yy + px(46)), detail, font=font(px(20), 500), fill=SOFT)
        nf = display(px(44), 800)
        num = _pp(change)
        nw = dr.textlength(num, font=nf)
        right = x + col_w
        dr.text((right - nw, yy), num, font=nf, fill=color)
        tri = px(18)
        _triangle(dr, right - nw - tri - 10, yy + px(16), tri, change > 0, color)
    if not rows:
        dr.text((pad, y), "No team's odds moved by 0.1 pp.", font=font(px(24), 500), fill=SOFT)

    foot = "Odds from 50,000 simulations of the league phase. Not affiliated with UEFA or any club."
    ff = font(px(17), 400)
    dr.text((pad, h - pad + 6 - px(17)), foot, font=ff, fill=SOFT)

    out = io.BytesIO()
    img.save(out, "PNG", optimize=True)
    return out.getvalue()
