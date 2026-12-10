# Design

Pitchquake is a matchday programme for the qualification race: cream paper inked in pitch green-black, read in daylight,
and the same programme under floodlights in the dark theme. Puckquake's sibling in structure (plain words under every
chart, your team first, blue rises and red falls), with its own world: the football pitch.

**Audience:** fans following one club, mostly on phones, often during or right after matches. Second: people following
the whole final matchday. European conventions throughout: 28 January 2026, 21:00, club names as fans say them.
**Primary job:** show, at a glance, where your club stands and how every goal moves every club's chances.

## Themes

The theme follows the device (`prefers-color-scheme`). A switch in the header (device, light, dark) and the footer
overrides it; the choice is stored on the device and applied before first paint, so there is no flash.

## Tokens (web/src/index.css)

| Token | Light | Dark | Role |
|---|---|---|---|
| `--bg` | `#f5efe3` cream | `#0f1512` | page |
| `--surface`, `--surface-2` | `#fbf8f1`, `#ede5d5` | `#161e1a`, `#1e2823` | cards, wells, hover |
| `--line`, `--line-strong` | `#e0d6c3`, `#c4b79e` | `#29342e`, `#3b4942` | hairlines, borders |
| `--ink`, `--ink-soft` | `#18221d`, `#545f58` | `#edf0ea`, `#a0aca5` | text (soft text 5.3:1 or more everywhere) |
| `--brand` | `#1c5a3d` | `#12301f` | the header band: pitch green, in both themes |
| `--accent` | `#1c6b45` | `#5cc08a` | buttons, links, focus |
| `--good`, `--bad` | `#1d5bb8`, `#be3328` | `#7fb2ff`, `#ff7466` | good and bad news, always with a sign and a drawn triangle |
| `--live` | `#b82a20` | `#ff7a6c` | a match in play |
| `--tier-0..2` | dark green, gold, stone | green, gold, slate | outcome bands: top 8, 9th to 24th, out |
| `--band-*` | five bands | five bands | domestic leagues: title, Europe, fifth, mid-table, relegation |
| `--pitch`, `--pitch-2` | `#3d7a52`, `#43835a` | `#24513a`, `#295a40` | the pitch and its mowing stripes |
| `--highlight` | `#fbe7b0` | `#3a3218` | your club's row, a goal's flare |

Every text and paint pair passes WCAG AA in both themes; the e2e suite runs axe on every page in each theme.

## Type

Archivo (Omnibus-Type, OFL), one variable family. `.display` (84% width, weight 750) for headings. `.score` (70% width,
weight 800) for scores, magnitudes, and the big chances. Normal width for everything else, 16px base, tabular figures.
Sentence case everywhere, no tracked capitals, no eyebrow labels.

## Principles

1. **Plain words before numbers.** Every chart and table has a sentence that says what it shows. A club's chances are
   also written as a sentence ("Arsenal have a 65% chance of a top-8 finish...").
2. **Your club first.** The first visit asks which club you follow (or skip). Your club's row, matches, and swings are
   highlighted everywhere.
3. **Paint means something.** Green, gold, and stone are outcomes; blue and red are good and bad news for that club;
   team colors appear only as small swatches and kit shirts. When two clubs' colors clash in one match, the away side
   goes neutral.
4. **Never mistake a replay for live, or an estimate for a fact.** A Replay badge on replay pages; live goals without a
   scorer say "about 63'".
5. **One loud thing.** A goal: its match lights up, the table re-sorts with a slide, and its swings appear beside the
   clubs it moved. Nothing else moves on its own.

## The pitch (signature)

Match pages draw a FIFA-proportioned pitch with mowing stripes. Each club's name is painted in the half it defends, the
score sits in the centre circle, and every goal is a ball in the net it went into, labeled with the minute and scorer.
No shot positions are recorded, so nothing is placed where a shot came from, and the page says so. On phones the pitch
stands upright (home at the bottom) so the labels stay readable.

## Structure

- Header: the pitch-green band with the wordmark, five sections, and the theme switch.
- Home: where the competition stands in one sentence, your club (chances, next match, who to root for), then the table
  and this matchday's matches. Each match row opens its match page.
- Team pages: the same outlook, chances after each matchday, where they could finish, and every match with what a win,
  draw, or loss does.
- Match pages: pitch, chances, what the match decides for every club with something riding on it, every goal's ripple.
- Matchday Chaos (live and replay): matches, the table right now, and goals newest first; tabs and a docked timeline on
  phones.
- Share cards (Pillow) use the dark theme's palette.
