# Morning report

All 11 steps are done, including the Premier League start. Everything is committed and pushed to
`github.com/yasher3413/Pitchquake` (main), in 18 focused commits. No secrets are committed: `.env` was gitignored
before the first commit, and `.env.example` holds only the variable name.

## Start here (2 minutes)

```sh
cd ~/Pitchquake
make dev                      # API :8000 + app :5173 (setup already done on this Mac)
open http://localhost:5173/replay
```

Press **Next goal** a few times, or drag the seismograph strip. Then open the table (`/`), a team (`/team/ARS`), a
quake (`/quake/ucl-2025-26-md8-60`), and `/premier-league`.

On a fresh machine: `cp .env.example .env` (add the key), `make setup`, `make dev`.

## What was built

| Piece | Status |
|---|---|
| Rust simulator (`sim/`): Poisson Monte Carlo, UEFA Article 18.01 tiebreakers, common random numbers, thread cap | Done, 33 tests |
| Python data layer: football-data client (cache, pacing, 429 backoff, stale fallback), Elo, match model, live poller | Done |
| Replays: the real 2025-26 and 2024-25 final matchdays (61 and 64 goals), sourced and reconciled | Done |
| API: table and odds, team, matches with per-result stakes, quakes, replays, cards, share pages | Done |
| Web: table, Matchday Chaos (live and replay), team pages, quake pages, How it works | Done |
| Quake cards (1200x630, 1080x1350, 1080x1920) and the share bar | Done |
| Polish (frontend-design + Impeccable), Playwright visual QA and axe accessibility scan at phone and desktop sizes | Done, 33 e2e checks |
| Hardening, deploy prep (Dockerfile, Compose, Fly.io example) | Done, not deployed |
| Premier League: title, top 4, top 5, relegation on the same engine | Working early build |

Tests: `make test` runs 33 Rust, 39 Python, and 5 web unit tests, all passing. `make e2e` runs 33 Playwright checks (including an axe WCAG 2.1 AA scan of every page, no serious violations)
at 1440x900 and 390x844, all passing, both on the dev server and on the production build served by the API on :8080.
`make lint` is clean (rustfmt, clippy, ruff, eslint, tsc, and the em dash check).
GitHub Actions CI (`.github/workflows/ci.yml`) runs all of the above except the browser e2e on every push, and
is green on a clean Linux machine.

## Things worth knowing

- **The tiebreakers are proven on real data.** Applied to all 144 results of 2025-26 and of 2024-25, the engine
  reproduces UEFA's final tables in all 36 positions (tests). It even caught a data-provider error: football-data.org
  lists Bayern 11th and Real Madrid 12th for 2024-25, but they were level on everything through wins and Real Madrid
  had more away wins (2 to 1), criterion (e). UEFA's table agrees with the engine. Rules from the
  [UEFA 2026/27 regulations, Article 18](https://documents.uefa.com/r/Regulations-of-the-UEFA-Champions-League-2026/27/Article-18-Equality-of-points-league-phase-Online)
  and UEFA's [standings explainer](https://www.uefa.com/uefachampionsleague/news/0291-1bd88ae04870-e1e038c319e3-1000--champions-league-league-phase-standings-how-teams-level-on-/)
  for the matchday 1 to 7 table (criteria a to e, then shared rank, alphabetical).
- **Two replays, both real, not synthetic:** 2025-26 (61 goals) and 2024-25 (64 goals; the biggest is Pjaca's
  60th-minute goal for Dinamo Zagreb, Milan's top-8 chance 72% to 35%). For the 2025-26 one: Goal minutes and scorers come from Wikipedia (each match cites UEFA's
  official full-time summary, pinned to revision 1390420923). Every match was checked against football-data.org's
  half-time and full-time scores, and the build refuses to write anything that does not reconcile. The night's
  biggest quakes: Alisson 90+4 for Sporting (Real Madrid's top-8 chance 100% to 0%, magnitude 8.7), João Pedro 82'
  for Chelsea at Napoli (8.5), Trubin's 90+8 header for Benfica (Marseille out, 8.3).
- **Fast.** 50,000 simulations take 0.11 to 0.16 s on 4 threads (`make bench`), so a goal's paired runs cost about
  0.3 s. Every update uses 50,000 sims (5x the 10,000 floor). Memory is under 10 MB for the simulator.
- **Live data today.** The free feed was about 8 hours late with last night's (9 December) results. The app shows
  those matches as "Result pending", simulates them as unplayed, and keeps polling fast within 3 hours of kickoff.
  By about 06:00 UTC they had arrived and the table updated by itself.

## Redesign (10 December, afternoon)

You said the app was hard to read and follow and looked generic. I went through every page of puckquake.com and
every page of Pitchquake with Playwright, at phone and desktop sizes, then rebuilt the front end with Impeccable and
frontend-design. You chose: theme follows the device, a cream light theme, and a first visit that serves a fan of one
club with an easy skip.

- **New look.** Cream paper and green-black ink, a pitch-green header in both themes, a matching dark theme, larger
  text, club names instead of three-letter codes, plain column titles ("Top 8", "9 to 24", "Out"), European dates
  and 24-hour times. Outcome colors are green, gold, and stone; good and bad news are blue and red, as on Puckquake.
  Notes in `docs/DESIGN.md`, product facts in `PRODUCT.md`.
- **Your club first.** The first visit asks which club you follow. The home page then leads with its chances in a
  sentence, its next match with what a win, draw, or loss does, and **who to root for** in the other matches (new API
  data: every other match's effect on that club).
- **Match pages with a pitch** (the Puckquake rink idea): every match, live, upcoming, finished, or replayed, has a
  page with a pitch showing each goal as a ball in the net it went into, labeled with minute and scorer, the win
  chances (minute by minute for replays), what the match decides for every club, and every goal's ripple. Positions
  on the pitch are not recorded, so nothing is placed where a shot came from, and the page says so.
- **Plain words everywhere.** Every chart has a sentence saying what it shows; the table has a "How to read this
  table" note; live goals without a scorer say "about 63'".

**A real bug found on the way.** football-data.org served the 9 December results, then minutes later an older copy
with those matches unplayed again. The app took the older copy, so finished matches showed as "awaiting result"
while their goals were already in the feed. Each match now keeps its newest version by the feed's own lastUpdated
stamp (kept across restarts), and a goal is never recorded twice when the feed serves it again. There is a test for
exactly this.

**Checks.** 55 Playwright checks pass at both sizes, including axe scans of every page in both themes (no serious
violations), plus 40 Python, 33 Rust, and 5 web unit tests. Main bundle 124 kB gzipped.

## Decisions I made on my own

1. **Own Elo instead of Club Elo.** `api.clubelo.com` timed out from this Mac (the website loads, the API host does
   not). I built Elo from about 12,000 football-data.org results (CL, top 5, Eredivisie, Primeira Liga, Championship),
   with European matches linking the leagues. Out of sample on 108 matches of 2026-27: log loss 0.925 against 1.012
   for base rates, and the favourite won 62%. Swapping to Club Elo later is one module.
2. **Match model fitted, not assumed.** Maximum likelihood on 440 CL matches with pre-match ratings. Caveat: 2026-27
   is scoring 3.69 goals a match against the model's 3.27.
3. **No database or Redis** (Puckquake has both). It's one process with on-disk caches. A league phase is small, and
   this keeps hosting to one cheap machine. It's easy to add if needed.
4. **Quake magnitude** = `1.25 * log2(1 + shift / 1.5)`, where shift is the percentage points of odds moved across
   all teams. Calibrated so a 1-point nudge is about 1 and the biggest final-night goals land around 8.5 to 9.
5. **A live match always has 2 minutes left in the model.** Without this, a 90+4 winner showed as "0% before",
   although Benfica scored at 90+8 that same night.
6. **Goal detection from score changes.** The free tier gives scores but no goal events, so live quakes have an
   estimated minute and no scorer name. Replays have both.
7. **Coefficient source:** the league phase pot tables on Wikipedia (UEFA's list). **Disciplinary points** (criterion
   i) are not in the feed, so all teams are treated as level on them.
8. **Identity:** Archivo (one variable family, extra-condensed for scoreboard numbers), turf-at-night palette with a
   floodlight amber, chalk lines at qualification cuts, own three-letter codes (football-data's collide: Barcelona
   and Bayern are both "FCB"). No crests or marks anywhere. Notes in `docs/DESIGN.md`.
9. **Dropped `motion`** for a 30-line FLIP hook and lazy-loaded routes: main bundle 164 kB to 119 kB gzipped.
10. **Playwright uses your installed Google Chrome** (`channel: "chrome"`) instead of downloading another browser
    build. Set `PW_CHANNEL=""` in CI.
11. **Premier League rules** come from the Handbook rules C.4 to C.7 and C.17 as quoted by the Premier League
    ([explainer](https://www.premierleague.com/en/news/4183163), 2024/25 wording). I could not open the 2026/27 PDF,
    so please confirm nothing changed. In season: points, GD, goals, then a shared place. Odds: plus head-to-head
    points, head-to-head away goals, then a play-off (simulated as a coin flip).

## What broke, and the fix

- **The em dash checker flagged itself** (the shell expanded the escape). Fixed with `chr(0x2014)`.
- **Team-name matching** between Wikipedia and football-data missed "PSV", "F.C. Copenhagen", and "Pafos" (Paphos).
  Fixed with token aliases and transliteration for letters like ø, which do not decompose.
- **A dev proxy bug:** the `/q` share-page rule also captured `/quake/...` app routes. It's now anchored to `^/q/`.
- **"Next goal" re-landed on the same goal** when pressed repeatedly. Fixed.
- **Replay controls scrolled away on phones.** They now sit in a fixed bottom dock.
- **Duplicate layouts:** phone and desktop versions were both mounted (one hidden), which duplicated IDs and the
  scrubber slider for screen readers. Only one layout is mounted now.
- **The ratings refresh cleared odds until the next poll** (found by running e2e against the production build). It
  now recomputes at once.
- **Season history would have recomputed on every live poll** (its key included live scores). It's now keyed on
  finished results only.

## What does not work yet, or is limited

- **Live mode has not seen a real live match.** Nothing is on until 19 January. The live pipeline is covered by a
  test that feeds two polls with a goal between them, and the live Chaos view by an e2e run on real Matchday 8 data
  through a mocked feed. Watch the first real night.
- **Live quakes have no scorer names**, and the minute is estimated (free tier limits).
- **Docker image not built locally**, to avoid a multi-GB base-image download. The production layout (API serving the
  built app on :8080) was verified natively with the full e2e suite.
- **Premier League is an early build:** table and team pages only (no Matchday Chaos, no replay), and it uses the
  Champions League goal model.

## Plugins and skills used

| Tool | How |
|---|---|
| frontend-design | Design plan (palette, type, layout, principles), reviewed against generic defaults before building |
| Impeccable | Critique and polish pass: removed eyebrow labels, replaced font-fallback arrow glyphs with drawn triangles, replaced the hero-metric boxes on team pages with a segmented odds bar, contrast fixes. Its design hook ran on every UI file write |
| 21st.dev Magic | Searched scrubber and standings references; fetched the [Timeline Playback Scrubber](https://21st.dev/@paceui/components/tanstack-charts-timeline-playback-scrubber) and adapted its interaction model (controlled frame, play loop, draggable playhead, keyboard) into the seismograph scrubber in our own tokens, without its chart dependency. Also considered the [vizcn Leaderboard Table](https://21st.dev/@eugeneshilow/components/leaderboard-table) for inline odds bars |
| Playwright (MCP + @playwright/test) | Every page at 1440x900 and 390x844, replay controls, keyboard scrubbing, share cards, error pages, live view; 4 rounds of fix and re-check |
| Web search + web-fetch agent | UEFA 2026/27 Article 18 and 17.04, UEFA's interim-table explainer, Premier League tiebreak rules |
| Context7 | Signed in after the build. Checked the riskiest version-specific APIs against current docs: PyO3's `py.detach` (the 0.26+ replacement for `allow_threads`, closures must be `Send`) and React Router's route-object `lazy` returning `{ Component }`. Both match the code |
| superpowers | Its brainstorming and question steps were skipped because you asked for no questions; worked from your brief |

## Screenshots (Playwright QA pass, `docs/screenshots/`)

| | Desktop | Phone |
|---|---|---|
| First visit: pick a club | ![](docs/screenshots/desktop-pick.png) | ![](docs/screenshots/phone-pick.png) |
| Home, following Arsenal | ![](docs/screenshots/desktop-home.png) | ![](docs/screenshots/phone-home.png) |
| Home, dark theme | ![](docs/screenshots/desktop-home-dark.png) | ![](docs/screenshots/phone-home-dark.png) |
| A match (upcoming) | ![](docs/screenshots/desktop-match.png) | ![](docs/screenshots/phone-match.png) |
| A replayed match | ![](docs/screenshots/desktop-replay-match.png) | ![](docs/screenshots/phone-replay-match.png) |
| Replay, final minutes | ![](docs/screenshots/desktop-replay-late.png) | ![](docs/screenshots/phone-replay-late.png) |
| Live Matchday (real data, mocked feed) | ![](docs/screenshots/desktop-live.png) | ![](docs/screenshots/phone-live.png) |
| Team | ![](docs/screenshots/desktop-team.png) | ![](docs/screenshots/phone-team.png) |
| Quake and share card | ![](docs/screenshots/desktop-quake.png) | ![](docs/screenshots/phone-quake.png) |
| Matchday preview | ![](docs/screenshots/desktop-matchday.png) | ![](docs/screenshots/phone-matchday.png) |
| Premier League | ![](docs/screenshots/desktop-premier-league.png) | ![](docs/screenshots/phone-premier-league.png) |

## Recommended next steps

1. **Watch Matchday 7 (19 January) live** with `make dev` running, and check the quakes land as expected.
2. **Deploy** (`deploy/fly.toml` has the steps: one machine plus a 1 GB volume), set `PQ_PUBLIC_URL`, then test a share
   link in X's card validator.
3. **Goal events and scorers:** a paid football-data tier (or another feed) would give real minutes and names live.
4. **Re-fit the goal model** on 2026-27 as the season goes (it under-predicts goals this year), and fit domestic
   leagues separately for the Premier League.
5. **Premier League Matchday view and a replay** (for example the final day of 2025-26), using the same Chaos layout.
6. **More replays:** any matchday can be added as one `ReplaySpec` in `api/pitchquake/replay_build.py`, then
   `make replay-data` (the 2024-25 final matchday was added this way).
7. Update Impeccable (v4.13.2 is out) with `npx impeccable update`.
