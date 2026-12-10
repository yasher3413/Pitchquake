# Design

Pitchquake is the night-match sibling of Puckquake. Puckquake stands at the glass of a lit rink; Pitchquake stands
in the stand at a floodlit night match: the turf nearly black-green, the markings chalk, and the only warm light the
floodlights. All of the visual boldness goes to the goal moment. Everything else is disciplined.

**Audience:** fans following the qualification race, from "my team, tonight" to "how is this computed".
**Primary job:** show, at a glance, how every goal moves every team's odds.

## Tokens (web/src/index.css)

| Token | Value | Role |
|---|---|---|
| `--night` | `#0E1714` | page: turf at night (low-chroma green-black, not tinted black) |
| `--turf`, `--turf-2` | `#15221D`, `#1A2923` | panel wells, hover |
| `--chalk`, `--chalk-bright` | `#2A3A33`, `#3D5148` | hairlines, borders, pitch markings |
| `--ink`, `--ink-soft` | `#E9EFEA`, `#8FA39A` | text, secondary text (6.8:1 on night; every text and paint token passes AA, lowest 5.4:1) |
| `--amber` | `#F2C14E` | floodlight: the brand accent, the clock, magnitudes of 5 and up, focus |
| `--up`, `--down` | `#5BD69A`, `#FF5C52` | good news and bad news, always with a drawn triangle and a sign |
| `--tier-0..2` | amber, sage, dark | outcome bands; brightness runs best to worst so bars read in grayscale |

Five-band leagues (the Premier League) add a pale sage for 2nd to 4th and a muted red-card tint for relegation.

## Type

Archivo (Omnibus-Type, OFL) as one variable family: at its narrowest width and weight 800 (`.display`) for numbers,
team codes, headings, and the wordmark, the matchday scoreboard; at normal width for text. Tabular figures
everywhere. Puckquake pairs two signage faces; Pitchquake uses one family at two widths, so the products share a
structure without sharing a face.

## Principles (shared with Puckquake)

1. **One loud thing.** The goal: its match tile flares, the table re-sorts with a FLIP slide, the swings rise and fade
   beside the rows. Nothing else animates on its own.
2. **Paint means something.** Green is good news, red is bad news, amber is the floodlight. A rise in elimination
   odds is red, whatever its sign.
3. **Signs and shapes, not just color.** Every change has a sign and a drawn triangle.
4. **Replay is never mistaken for live.** A Replay badge and "Recorded ..., not live" sit under every replay title.
5. **Numbers are the texture.** Whole percentages in tables, never a flat 0 or 100 for something merely unlikely
   (`<0.5%`, `>99.5%`).

## Structure

- Table cut lines are drawn as chalk lines where an outcome band ends (after 8 and 24 in the Champions League).
- Teams are a flat color chip and a three-letter code. No crests, no competition marks.
- Matchday Chaos: matches, live table, quake feed side by side on wide screens; tabs with a docked timeline on
  phones (one layout is mounted at a time, so there are no duplicate landmarks or sliders).
- The replay scrubber is a seismograph: one spike per goal, height by magnitude, amber from magnitude 5.
- No eyebrow labels above headings; context follows the title.

## Share cards

Drawn server side with Pillow in the same tokens and type: mowing stripes, a faint centre circle, a floodlight haze,
the minute in amber, the magnitude as the one big number, and the biggest swings. Sizes: 1200x630, 1080x1350,
1080x1920.
