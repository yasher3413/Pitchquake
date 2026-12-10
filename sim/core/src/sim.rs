//! Monte Carlo simulation of the rest of a league.
//!
//! Each simulation plays every unfinished fixture by drawing home and away
//! goals from Poisson distributions, adds them to the finished results, ranks
//! the final table with the competition's tiebreakers, and records where every
//! team finished. A live fixture is a remaining fixture that starts from its
//! current score with only the remaining minutes' scoring rates.

use std::sync::OnceLock;

use rayon::prelude::*;
use serde::{Deserialize, Serialize};

use crate::poisson;
use crate::rng::{SimKey, Stream};
use crate::table::{compute_stats, Criterion, MatchResult, PointsRule, Ranker, TeamInfo};

/// One fixture of the league, finished or not.
#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Fixture {
    /// Stable identifier (the data provider's match id). Random draws are keyed
    /// by it, so other fixtures' draws never move when this one changes.
    pub key: u64,
    pub home: usize,
    pub away: usize,
    /// Current (or final) score.
    #[serde(default)]
    pub hg: u8,
    #[serde(default)]
    pub ag: u8,
    /// True when the result is final.
    #[serde(default)]
    pub finished: bool,
    /// Expected goals over the time still to play (the full match for a
    /// fixture that has not started). Ignored when finished.
    #[serde(default)]
    pub lam_h: f64,
    #[serde(default)]
    pub lam_a: f64,
}

#[derive(Clone, Debug, Deserialize)]
pub struct SimInput {
    pub teams: Vec<TeamInfo>,
    pub fixtures: Vec<Fixture>,
    pub criteria: Vec<Criterion>,
    /// For each final position (0-based), the outcome bucket it falls in, for
    /// example `[0; 8] ++ [1; 16] ++ [2; 12]` for round of 16, play-off, out.
    pub buckets: Vec<u8>,
    #[serde(default = "default_sims")]
    pub sims: u32,
    #[serde(default)]
    pub seed: u64,
    /// Record each remaining fixture's outcome and every team's bucket under
    /// it, which answers "what does each result do to everyone".
    #[serde(default)]
    pub conditional: bool,
    #[serde(default = "default_win")]
    pub points_win: u16,
    #[serde(default = "default_draw")]
    pub points_draw: u16,
}

fn default_sims() -> u32 {
    10_000
}
fn default_win() -> u16 {
    3
}
fn default_draw() -> u16 {
    1
}

/// Outcome counts for one remaining fixture.
#[derive(Clone, Debug, Serialize, PartialEq)]
pub struct Conditional {
    pub key: u64,
    /// Simulations ending home win, draw, away win.
    pub outcomes: [u32; 3],
    /// `buckets[o][team][bucket]`: count of simulations with outcome `o` in
    /// which `team` finished in `bucket`.
    pub buckets: [Vec<Vec<u32>>; 3],
}

#[derive(Clone, Debug, Serialize, PartialEq)]
pub struct SimOutput {
    pub sims: u32,
    pub threads: usize,
    /// `positions[team][pos]`: simulations in which `team` finished `pos + 1`.
    pub positions: Vec<Vec<u32>>,
    /// `buckets[team][bucket]`.
    pub buckets: Vec<Vec<u32>>,
    pub mean_points: Vec<f64>,
    pub conditional: Vec<Conditional>,
}

/// Size of the simulator's thread pool: `PQ_SIM_THREADS` if set, but never
/// more than half the machine's cores (and at least one).
pub fn thread_count() -> usize {
    let cores = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(2);
    let cap = (cores / 2).max(1);
    let wanted = std::env::var("PQ_SIM_THREADS")
        .ok()
        .and_then(|v| v.parse::<usize>().ok())
        .unwrap_or(cap);
    wanted.clamp(1, cap)
}

fn pool() -> &'static rayon::ThreadPool {
    static POOL: OnceLock<rayon::ThreadPool> = OnceLock::new();
    POOL.get_or_init(|| {
        rayon::ThreadPoolBuilder::new()
            .num_threads(thread_count())
            .thread_name(|i| format!("pqsim-{i}"))
            .build()
            .expect("simulator thread pool")
    })
}

/// Upper bound on simulations per call, to keep one request from pinning the
/// machine or exhausting memory.
pub const MAX_SIMS: u32 = 1_000_000;

#[derive(Debug)]
pub enum SimError {
    Invalid(String),
}

impl std::fmt::Display for SimError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            SimError::Invalid(m) => write!(f, "invalid simulation input: {m}"),
        }
    }
}

impl std::error::Error for SimError {}

fn validate(input: &SimInput) -> Result<(), SimError> {
    let n = input.teams.len();
    if n < 2 {
        return Err(SimError::Invalid("need at least two teams".into()));
    }
    if input.buckets.len() != n {
        return Err(SimError::Invalid(format!(
            "buckets has {} entries for {} teams",
            input.buckets.len(),
            n
        )));
    }
    if input.sims == 0 || input.sims > MAX_SIMS {
        return Err(SimError::Invalid(format!("sims must be 1 to {MAX_SIMS}")));
    }
    for f in &input.fixtures {
        if f.home >= n || f.away >= n || f.home == f.away {
            return Err(SimError::Invalid(format!(
                "fixture {} has bad team indices",
                f.key
            )));
        }
        if !f.finished
            && (!f.lam_h.is_finite() || !f.lam_a.is_finite() || f.lam_h < 0.0 || f.lam_a < 0.0)
        {
            return Err(SimError::Invalid(format!(
                "fixture {} has a bad scoring rate",
                f.key
            )));
        }
    }
    Ok(())
}

struct Acc {
    positions: Vec<Vec<u32>>,
    buckets: Vec<Vec<u32>>,
    points: Vec<u64>,
    cond: Vec<Conditional>,
}

impl Acc {
    fn new(n: usize, nb: usize, remaining: &[u64]) -> Self {
        Acc {
            positions: vec![vec![0; n]; n],
            buckets: vec![vec![0; nb]; n],
            points: vec![0; n],
            cond: remaining
                .iter()
                .map(|&key| Conditional {
                    key,
                    outcomes: [0; 3],
                    buckets: [
                        vec![vec![0; nb]; n],
                        vec![vec![0; nb]; n],
                        vec![vec![0; nb]; n],
                    ],
                })
                .collect(),
        }
    }

    fn merge(mut self, o: Acc) -> Acc {
        for (a, b) in self.positions.iter_mut().zip(o.positions) {
            a.iter_mut().zip(b).for_each(|(x, y)| *x += y);
        }
        for (a, b) in self.buckets.iter_mut().zip(o.buckets) {
            a.iter_mut().zip(b).for_each(|(x, y)| *x += y);
        }
        self.points
            .iter_mut()
            .zip(o.points)
            .for_each(|(x, y)| *x += y);
        for (a, b) in self.cond.iter_mut().zip(o.cond) {
            for k in 0..3 {
                a.outcomes[k] += b.outcomes[k];
                for (x, y) in a.buckets[k].iter_mut().zip(&b.buckets[k]) {
                    x.iter_mut().zip(y).for_each(|(p, q)| *p += q);
                }
            }
        }
        self
    }
}

/// Run the simulation.
pub fn simulate(input: &SimInput) -> Result<SimOutput, SimError> {
    validate(input)?;
    let n = input.teams.len();
    let nb = input
        .buckets
        .iter()
        .map(|&b| b as usize + 1)
        .max()
        .unwrap_or(1);
    let pts = PointsRule {
        win: input.points_win,
        draw: input.points_draw,
    };
    let ranker = Ranker::new(&input.teams, &input.criteria, pts);

    let finished: Vec<MatchResult> = input
        .fixtures
        .iter()
        .filter(|f| f.finished)
        .map(|f| MatchResult {
            home: f.home,
            away: f.away,
            hg: f.hg,
            ag: f.ag,
        })
        .collect();
    let remaining: Vec<&Fixture> = input.fixtures.iter().filter(|f| !f.finished).collect();
    let cond_keys: Vec<u64> = if input.conditional {
        remaining.iter().map(|f| f.key).collect()
    } else {
        Vec::new()
    };

    let threads = thread_count();
    // Fixed-size blocks: the split never depends on the thread count, so the
    // output is identical however many threads run it.
    const BLOCK: u32 = 1024;
    let blocks: Vec<(u32, u32)> = (0..input.sims)
        .step_by(BLOCK as usize)
        .map(|s| (s, (s + BLOCK).min(input.sims)))
        .collect();

    let run_block = |(lo, hi): (u32, u32)| -> Acc {
        let mut acc = Acc::new(n, nb, &cond_keys);
        let mut results = finished.clone();
        let base = results.len();
        let mut outcome = vec![0u8; remaining.len()];
        for sim in lo..hi {
            let key = SimKey::new(input.seed, sim as u64);
            results.truncate(base);
            for (i, f) in remaining.iter().enumerate() {
                let add_h = poisson::sample(f.lam_h, key.uniform(f.key, Stream::HomeGoals));
                let add_a = poisson::sample(f.lam_a, key.uniform(f.key, Stream::AwayGoals));
                let hg = f.hg.saturating_add(add_h);
                let ag = f.ag.saturating_add(add_a);
                outcome[i] = match hg.cmp(&ag) {
                    std::cmp::Ordering::Greater => 0,
                    std::cmp::Ordering::Equal => 1,
                    std::cmp::Ordering::Less => 2,
                };
                results.push(MatchResult {
                    home: f.home,
                    away: f.away,
                    hg,
                    ag,
                });
            }
            let stats = compute_stats(n, &results, pts);
            let order = ranker.rank(&stats, &results, Some(key));
            let mut bucket_of = vec![0u8; n];
            for (pos, &t) in order.iter().enumerate() {
                acc.positions[t][pos] += 1;
                let b = input.buckets[pos];
                acc.buckets[t][b as usize] += 1;
                bucket_of[t] = b;
            }
            for (t, s) in stats.iter().enumerate() {
                acc.points[t] += s.points as u64;
            }
            for (i, c) in acc.cond.iter_mut().enumerate() {
                let o = outcome[i] as usize;
                c.outcomes[o] += 1;
                for (t, &b) in bucket_of.iter().enumerate() {
                    c.buckets[o][t][b as usize] += 1;
                }
            }
        }
        acc
    };

    let acc = pool().install(|| {
        blocks
            .par_iter()
            .map(|&b| run_block(b))
            .reduce(|| Acc::new(n, nb, &cond_keys), Acc::merge)
    });

    Ok(SimOutput {
        sims: input.sims,
        threads,
        positions: acc.positions,
        buckets: acc.buckets,
        mean_points: acc
            .points
            .iter()
            .map(|&p| p as f64 / input.sims as f64)
            .collect(),
        conditional: acc.cond,
    })
}
