//! Monte Carlo properties: conservation, determinism, common random numbers,
//! live score handling, and input validation.

use std::io::Write;
use std::process::{Command, Stdio};

use pitchquake_core::table::{Criterion as C, TeamInfo};
use pitchquake_core::{simulate, Fixture, SimInput};

fn criteria() -> Vec<C> {
    vec![
        C::Points,
        C::GoalDifference,
        C::GoalsFor,
        C::AwayGoalsFor,
        C::Wins,
        C::AwayWins,
        C::OpponentPoints,
        C::OpponentGoalDifference,
        C::OpponentGoalsFor,
        C::DisciplinaryPoints,
        C::Coefficient,
        C::Lots,
    ]
}

/// Six teams, a double round robin (30 fixtures), the first `played` finished.
fn league(played: usize, sims: u32) -> SimInput {
    let n = 6;
    let teams = (0..n)
        .map(|i| TeamInfo {
            code: format!("T{i}"),
            coefficient: i as f64,
            disciplinary: 0,
        })
        .collect();
    let mut fixtures = Vec::new();
    let mut key = 100;
    for h in 0..n {
        for a in 0..n {
            if h != a {
                // Team 0 is strongest, team 5 weakest.
                let lam_h = 1.6 - 0.15 * h as f64 + 0.1 * a as f64;
                let lam_a = 1.1 - 0.15 * a as f64 + 0.1 * h as f64;
                fixtures.push(Fixture {
                    key,
                    home: h,
                    away: a,
                    hg: 0,
                    ag: 0,
                    finished: false,
                    lam_h,
                    lam_a,
                });
                key += 1;
            }
        }
    }
    for (i, f) in fixtures.iter_mut().take(played).enumerate() {
        f.finished = true;
        f.hg = (i % 3) as u8;
        f.ag = (i % 2) as u8;
    }
    SimInput {
        teams,
        fixtures,
        criteria: criteria(),
        buckets: vec![0, 0, 1, 1, 2, 2],
        sims,
        seed: 42,
        conditional: true,
        points_win: 3,
        points_draw: 1,
    }
}

#[test]
fn every_team_and_position_sums_to_sims() {
    let out = simulate(&league(10, 5000)).unwrap();
    for t in 0..6 {
        assert_eq!(out.positions[t].iter().sum::<u32>(), 5000);
        assert_eq!(out.buckets[t].iter().sum::<u32>(), 5000);
    }
    for p in 0..6 {
        assert_eq!(out.positions.iter().map(|r| r[p]).sum::<u32>(), 5000);
    }
    // Two positions per bucket, so each bucket holds 2 x sims.
    for b in 0..3 {
        assert_eq!(out.buckets.iter().map(|r| r[b]).sum::<u32>(), 10_000);
    }
    for c in &out.conditional {
        assert_eq!(c.outcomes.iter().sum::<u32>(), 5000);
    }
}

#[test]
fn stronger_teams_finish_higher() {
    let out = simulate(&league(0, 20_000)).unwrap();
    let mean_pos = |t: usize| -> f64 {
        out.positions[t]
            .iter()
            .enumerate()
            .map(|(p, &c)| (p + 1) as f64 * c as f64)
            .sum::<f64>()
            / 20_000.0
    };
    for t in 0..5 {
        assert!(
            mean_pos(t) < mean_pos(t + 1),
            "team {t} should outrank team {}",
            t + 1
        );
    }
}

#[test]
fn finished_league_is_certain() {
    let input = league(30, 1000);
    let out = simulate(&input).unwrap();
    for t in 0..6 {
        let certain = out.positions[t].iter().filter(|&&c| c == 1000).count();
        assert_eq!(certain, 1, "team {t} must have one certain position");
    }
    assert!(out.conditional.is_empty());
}

#[test]
fn deterministic_for_a_seed_and_different_across_seeds() {
    let a = simulate(&league(5, 3000)).unwrap();
    let b = simulate(&league(5, 3000)).unwrap();
    assert_eq!(a, b);
    let mut other = league(5, 3000);
    other.seed = 43;
    assert_ne!(simulate(&other).unwrap().positions, a.positions);
}

/// Common random numbers: changing one fixture's scoring rate leaves every
/// other fixture's simulated results exactly as they were.
#[test]
fn one_fixture_change_leaves_other_draws_untouched() {
    let base = league(20, 4000);
    let mut changed = base.clone();
    let target = changed.fixtures.iter().position(|f| !f.finished).unwrap();
    changed.fixtures[target].lam_h += 0.8;
    let a = simulate(&base).unwrap();
    let b = simulate(&changed).unwrap();
    for (ca, cb) in a.conditional.iter().zip(&b.conditional) {
        if ca.key == base.fixtures[target].key {
            assert!(cb.outcomes[0] > ca.outcomes[0], "home win count must rise");
        } else {
            assert_eq!(ca.outcomes, cb.outcomes, "fixture {} moved", ca.key);
        }
    }
}

/// A live fixture keeps its current score; with nothing left to play, the
/// leader wins every simulation.
#[test]
fn live_fixture_starts_from_current_score() {
    let mut input = league(29, 2000);
    let last = input.fixtures.len() - 1;
    let f = &mut input.fixtures[last];
    f.hg = 2;
    f.ag = 0;
    f.lam_h = 0.0;
    f.lam_a = 0.0;
    let out = simulate(&input).unwrap();
    assert_eq!(out.conditional[0].outcomes, [2000, 0, 0]);
    // With a small rate left, the trailing side sometimes comes back.
    input.fixtures[last].lam_a = 1.5;
    let out = simulate(&input).unwrap();
    assert!(out.conditional[0].outcomes[1] > 0);
    assert!(out.conditional[0].outcomes[0] > out.conditional[0].outcomes[2]);
}

#[test]
fn rejects_bad_input() {
    let mut bad = league(0, 100);
    bad.buckets.pop();
    assert!(simulate(&bad).is_err());
    let mut bad = league(0, 100);
    bad.fixtures[0].away = bad.fixtures[0].home;
    assert!(simulate(&bad).is_err());
    let mut bad = league(0, 100);
    bad.fixtures[0].lam_h = f64::NAN;
    assert!(simulate(&bad).is_err());
    let mut bad = league(0, 100);
    bad.sims = 0;
    assert!(simulate(&bad).is_err());
}

fn as_json(input: &SimInput) -> String {
    let fixtures: Vec<String> = input
        .fixtures
        .iter()
        .map(|f| serde_json::to_string(f).unwrap())
        .collect();
    format!(
        r#"{{"teams":{},"fixtures":[{}],"criteria":{},"buckets":{:?},"sims":{},"seed":{},"conditional":true}}"#,
        serde_json::to_string(&input.teams).unwrap(),
        fixtures.join(","),
        serde_json::to_string(&input.criteria).unwrap(),
        input.buckets,
        input.sims,
        input.seed
    )
}

fn run_cli(json: &str, threads: &str) -> serde_json::Value {
    let mut child = Command::new(env!("CARGO_BIN_EXE_pqsim"))
        .arg("simulate")
        .env("PQ_SIM_THREADS", threads)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    child
        .stdin
        .take()
        .unwrap()
        .write_all(json.as_bytes())
        .unwrap();
    let out = child.wait_with_output().unwrap();
    assert!(out.status.success());
    serde_json::from_slice(&out.stdout).unwrap()
}

/// Results are identical whatever the thread count, and the pool never
/// exceeds half the machine's cores.
#[test]
fn identical_across_thread_counts_and_capped() {
    let json = as_json(&league(8, 6000));
    let one = run_cli(&json, "1");
    let many = run_cli(&json, "64");
    assert_eq!(one["positions"], many["positions"]);
    assert_eq!(one["conditional"], many["conditional"]);
    assert_eq!(one["threads"], 1);
    let cores = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(2);
    assert!(many["threads"].as_u64().unwrap() as usize <= (cores / 2).max(1));
}
