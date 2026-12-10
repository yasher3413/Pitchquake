# Pitchquake

**Every goal in the Champions League league phase moves all 36 teams. Pitchquake shows how far.**

A sibling of [Puckquake](https://puckquake.com). When a goal goes in anywhere, Pitchquake re-simulates the rest of
the league phase and shows how every team's odds moved: straight to the round of 16 (1st to 8th), into the knockout
play-off (9th to 24th), or out (25th to 36th). It is built for the final matchday, when all 18 matches kick off at
once and every goal reshuffles the table.

| Your club first (light theme) | Dark theme | A match, on the pitch |
|---|---|---|
| ![Home page following Arsenal: chances in a sentence, next match, who to root for](docs/screenshots/desktop-home.png) | ![The same page in the dark theme](docs/screenshots/desktop-home-dark.png) | ![A replayed match: each goal in the net it went into, win chances, and every goal's ripple](docs/screenshots/desktop-replay-match.png) |

| Matchday Chaos (replay of 28 January 2026) | A club | A quake, ready to share |
|---|---|---|
| ![18 scores, the table right now, and goals newest first](docs/screenshots/desktop-replay-late.png) | ![Team page: outlook, chances by matchday, finishing positions, every match](docs/screenshots/desktop-team.png) | ![Quake page with share card](docs/screenshots/desktop-quake.png) |

## What is in it

- **Your club first.** The first visit asks which club you follow (or skip it). The home page then leads with its
  chances in a sentence, its next match with what a win, draw, or loss would do, and who to root for in the other
  matches. Your club is highlighted everywhere.
- **The table** with every club's chances of each outcome, and this matchday's matches.
- **Match pages** for every match, live, upcoming, finished, or replayed: a pitch with each goal in the net it went
  into (minute and scorer), the win, draw, and loss chances, what the match decides for every club with something
  riding on it, and every goal's ripple.
- **Matchday Chaos**: all scores, the table right now, and each goal with the clubs it moved. Live when matches are on.
- **Replays**: the real final matchdays of 2025-26 (28 January 2026, 61 goals) and 2024-25 (29 January 2025, 64
  goals) on a timeline with a speed control, a seismograph scrubber, and next and previous goal. Works with no live
  matches and no API key.
- **Team pages**: the club's outlook, its chances after each matchday, the chance of every finishing position, and every
  match.
- **Quake cards**: a shareable image for every goal in three sizes (1200x630 for X and link previews, 1080x1350 for an
  Instagram post, 1080x1920 for a story), a share button, and `/q/<id>` links with Open Graph tags.
- **Light and dark themes** that follow the device, with a switch to override it. European dates and 24-hour times.

## How it works

**Odds.** After every goal (and every five minutes of play) the rest of the league phase is played out 50,000 times.
Each match draws goals for both sides from Poisson distributions. A match in progress starts from its current score
and simulates only the minutes left, weighted toward the end of the match, where more goals come. Each simulated
league is ranked with UEFA's tiebreakers and each team's odds are the share of simulations ending in each band.

**Quakes.** A goal's quake is the league simulated twice at that moment, without and with the goal, on identical
random numbers: every draw is keyed by `(seed, simulation, fixture, stream)`, so the two runs differ only in the
match where the goal happened. Magnitude is `1.25 * log2(1 + shift / 1.5)`, where shift is the percentage points of
odds that moved across all teams (capped at 10). On the 2025-26 final matchday the median goal was a 6.2; the biggest
were Alisson's 90+4 for Sporting that took Real Madrid out of the top 8 (8.7), João Pedro's 82nd-minute winner for
Chelsea at Napoli (8.5), and Trubin's 90+8 header for Benfica that put Marseille out (8.3).

**Team strength.** An Elo rating built from about 10,000 football-data.org results since 2023-24: the Champions
League plus the Premier League, LaLiga, Bundesliga, Serie A, Ligue 1, Eredivisie and Primeira Liga. Home advantage 65
points, K = 20 domestic and 30 in Europe (European results are what link one league's scale to another), a
goal-difference multiplier, and 20 percent regression to a league prior each summer. Ratings refresh daily from
results, only while no match is on.

**Why not Club Elo.** Club Elo was the first choice (a free public rating), but `api.clubelo.com` timed out from the
build machine, and a model that needs only the football-data.org key the project already uses is easier to run and
deploy anywhere. Swapping in Club Elo later is a change to `api/pitchquake/ratings.py` only.

**Match model.** `log lambda_home = c + h + beta * d`, `log lambda_away = c - beta * d`, with `d` the Elo gap over
400. Fitted by maximum likelihood on 440 Champions League matches, each with both teams' ratings before kickoff
(`c = 0.272`, `h = 0.276`, `beta = 0.816`: evenly matched sides score 1.73 at home and 1.31 away). On the 108 matches of
2026-27 it never saw, its log loss is 0.925 against 1.012 for base rates, and its favourite won 62 percent of the
time. This season is scoring more than the model expects (3.69 goals a match against 3.27).

**Tiebreakers.** Implemented from the source, the Regulations of the UEFA Champions League 2026/27,
[Article 18.01](https://documents.uefa.com/r/Regulations-of-the-UEFA-Champions-League-2026/27/Article-18-Equality-of-points-league-phase-Online)
(positions and outcomes from Article 17.04). Teams level on points are separated by:

1. goal difference, 2. goals scored, 3. away goals scored, 4. wins, 5. away wins, 6. points obtained collectively by
league phase opponents, 7. opponents' collective goal difference, 8. opponents' collective goals scored, 9. lower
disciplinary points (yellow 1, red 3, two yellows 3), 10. higher club coefficient.

None of these is head to head, so the ranking is an exact lexicographic sort. The table shown between matchdays 1 and
7 uses only criteria 1 to 5, and teams still level share a rank, ordered alphabetically by abbreviated name (UEFA,
[league phase standings explainer](https://www.uefa.com/uefachampionsleague/news/0291-1bd88ae04870-e1e038c319e3-1000--champions-league-league-phase-standings-how-teams-level-on-/),
9 December 2026). Disciplinary points are not in the free data feed, so every team is treated as level on them; club
coefficients come from the league phase pot tables. Check: applied to all 144 results of each of 2024-25 and
2025-26, the engine reproduces UEFA's final tables in all 36 positions (`api/tests/test_engine.py`). For 2024-25 it
is football-data.org's own table that is wrong: it has Bayern 11th and Real Madrid 12th, but the two were level on
everything up to wins and Real Madrid had more away wins (2 to 1), criterion (e), as UEFA's table shows.

## Run it

Needs Rust, [uv](https://docs.astral.sh/uv/), Node 22+ with pnpm, and a football-data.org key (free tier is enough).

```sh
cp .env.example .env          # set FOOTBALL_DATA_API_KEY
make setup                    # Python deps, the Rust extension, web deps
make dev                      # API on http://localhost:8000, app on http://localhost:5173
```

Without a key the replay still works; the live pages explain that the feed is unavailable. The committed data
(`data/`) means nothing needs downloading to start.

| Command | What it does |
|---|---|
| `make dev` | API and web app with hot reload |
| `make test` | Rust, Python, and web unit tests |
| `make e2e` | Playwright QA at phone and desktop sizes (with `make dev` running) |
| `make lint` | rustfmt, clippy, ruff, eslint, tsc, and the no em dash check |
| `make bench` | simulator timings on real league states |
| `make ratings` | rebuild Elo and refit the match model from football-data.org |
| `make replay-data` | rebuild the replay dataset from its sources, reconciling every score |
| `make build` | production web build |
| `make docker-build`, `make docker-up` | the production image on :8080 |

## Architecture

```
football-data.org --poll--> LiveService (Python) --JSON--> pitchquake-core (Rust, PyO3)
                                 |                               |
                                 v                               v
                          quakes, odds, history          odds, positions, per-result odds
                                 |
                                 v
                       FastAPI /api + /q share pages + built web app
                                 |
                                 v
                     React (Vite): table, Matchday Chaos, replay, teams, quakes
```

- One process: the poller runs inside the API, so there is no database or queue. State and quake history persist to
  `.cache/` (a volume in production). A league phase is small; this keeps hosting to one cheap machine.
- Polling: every 30 seconds while a match is on (or a kickoff has passed without a result in the feed), otherwise it
  sleeps until shortly before the next kickoff, at most 10 minutes. Responses are cached on disk, requests are spaced
  for the 10 a minute tier, and a 429 waits for the counter reset the API reports. If the API fails, the last good
  data stays up and is marked stale.
- The free tier reports scores, not goal events. A goal is a score that went up between two polls; its minute is
  estimated from the kickoff time and the scorer is not named live.
- Simulator threads: a dedicated pool of `PQ_SIM_THREADS` threads, never more than half the cores. Results are
  identical for any thread count. 50,000 simulations take 0.11 to 0.16 seconds on a laptop with 4 threads.

```
sim/core        rules, tiebreakers, Monte Carlo (Rust), with tests
sim/py          Python bindings (PyO3 + maturin); sim/core also builds the pqsim CLI fallback
api/pitchquake  football-data client, ratings, model, live service, replay, cards, FastAPI app
web/            React + TypeScript (Vite, Tailwind)
config/         one TOML file per league, team display codes and colors
data/           committed: replay dataset, rating snapshots, model parameters, club coefficients
deploy/         Dockerfile, Compose, Fly.io example
```

## Adding a league

Leagues are config. `config/leagues/ucl.toml` sets the provider competition, points, outcome tiers (final positions
and what they mean), and the tiebreak list, all of which the simulator and API read. A domestic league is a new file
with, for example, tiers for the title, the Champions League places, and relegation, and a tiebreak list that can use
the head-to-head criteria the Rust core already implements and tests. See REPORT.md for the Premier League status.

## Deploy

Not deployed. The image is one container that serves everything on port 8080:

```sh
docker build -t pitchquake -f deploy/Dockerfile .
docker run -p 8080:8080 --env-file .env -v pitchquake-cache:/app/.cache pitchquake
```

On Fly.io (example config in `deploy/fly.toml`): `fly launch --copy-config --no-deploy`, then
`fly volumes create pitchquake_cache --size 1`, `fly secrets set FOOTBALL_DATA_API_KEY=...`, and
`fly deploy --dockerfile deploy/Dockerfile`. Run exactly one machine: the poller and quake history live in one
process. Set `PQ_PUBLIC_URL` to the public origin so share links point at it. Any host that runs a container with a
small persistent volume works the same way (Render, Railway, a VPS).

| Variable | Default | Meaning |
|---|---|---|
| `FOOTBALL_DATA_API_KEY` | (none) | football-data.org key, sent as `X-Auth-Token` |
| `PQ_SIMS` | 50000 | simulations per odds update (minimum sensible: 10000) |
| `PQ_SIM_THREADS` | half the cores | simulator threads, capped at half the cores |
| `PQ_LIVE` | 1 | set 0 to disable polling (replay only) |
| `PQ_POLL_LIVE`, `PQ_POLL_IDLE` | 30, 600 | seconds between polls |
| `PQ_PUBLIC_URL` | http://localhost:5173 | public origin for share links |

## Data and credits

- Fixtures, scores, and results: [football-data.org](https://www.football-data.org/).
- Replay goal minutes and scorers, and club coefficients: English Wikipedia, "2025-26 UEFA Champions League league
  phase" and "2026-27 UEFA Champions League league phase" (each match citing UEFA's official full-time summary),
  stored with the exact revision used. Text available under CC BY-SA 4.0.
- Typeface: [Archivo](https://github.com/Omnibus-Type/Archivo) by Omnibus-Type, SIL Open Font License.

Pitchquake is an independent project. It is not affiliated with, endorsed by, or sponsored by UEFA or any club, and it
uses no crests, competition marks, or logos: teams are a flat color chip and a three-letter code.
