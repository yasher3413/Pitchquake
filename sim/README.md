# Simulator

`core` (crate `pitchquake-core`) ranks league tables and plays out the rest of
a league by Monte Carlo. `py` wraps it for Python with PyO3; the `pqsim`
binary exposes the same JSON interface on stdin and stdout and is the API's
fallback when the extension is not built.

- **Tiebreakers** are a list of criteria from the league config. The UEFA
  league phase list implements Article 18.01 of the Regulations of the UEFA
  Champions League 2026/27 exactly; see `core/tests/tiebreak.rs`.
- **Matches** are Poisson draws by inverse CDF from expected goals supplied by
  the API's match model. A live match adds draws for the remaining minutes to
  its current score.
- **Common random numbers.** Every draw is a pure function of
  `(seed, simulation, fixture id, stream)`, so a run before a goal and a run
  after it differ only in the fixture where the goal happened.
- **Threads.** A dedicated pool of `PQ_SIM_THREADS` threads, never more than
  half the machine's cores. Work is split into fixed blocks, so results are
  identical for any thread count (tested).

```sh
cargo test --workspace -j 4
```

Throughput on an 8-core laptop (4 threads), 36 teams with two matchdays to
play and per-fixture conditional outcomes on: 100,000 simulations in 0.30 s,
7 MB peak memory.
