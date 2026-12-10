//! Pitchquake simulator core.
//!
//! `table` ranks a league from finished results with a competition's
//! tiebreakers; `sim` plays out the rest of the league many times. Both are
//! exposed as JSON in, JSON out (`simulate_json`, `table_json`) so the Python
//! bindings and the `pqsim` command line tool share one interface.

pub mod poisson;
pub mod rng;
pub mod sim;
pub mod table;

use serde::{Deserialize, Serialize};

pub use sim::{simulate, Fixture, SimInput, SimOutput};
pub use table::{compute_stats, Criterion, MatchResult, PointsRule, Ranker, Stats, TeamInfo};

/// Input for ranking the current table.
#[derive(Clone, Debug, Deserialize)]
pub struct TableInput {
    pub teams: Vec<TeamInfo>,
    /// Only finished fixtures count; live and future ones are ignored.
    pub fixtures: Vec<Fixture>,
    pub criteria: Vec<Criterion>,
    #[serde(default = "three")]
    pub points_win: u16,
    #[serde(default = "one")]
    pub points_draw: u16,
}

fn three() -> u16 {
    3
}
fn one() -> u16 {
    1
}

#[derive(Clone, Debug, Serialize)]
pub struct TableRow {
    pub team: usize,
    /// 1-based rank. Teams that share a rank (equal on every sporting
    /// criterion) carry the same number.
    pub rank: usize,
    pub stats: Stats,
}

pub fn table(input: &TableInput) -> Result<Vec<TableRow>, String> {
    let n = input.teams.len();
    let results: Vec<MatchResult> = input
        .fixtures
        .iter()
        .filter(|f| f.finished)
        .map(|f| {
            if f.home >= n || f.away >= n || f.home == f.away {
                Err(format!("fixture {} has bad team indices", f.key))
            } else {
                Ok(MatchResult {
                    home: f.home,
                    away: f.away,
                    hg: f.hg,
                    ag: f.ag,
                })
            }
        })
        .collect::<Result<_, _>>()?;
    let pts = PointsRule {
        win: input.points_win,
        draw: input.points_draw,
    };
    let stats = compute_stats(n, &results, pts);
    let ranker = Ranker::new(&input.teams, &input.criteria, pts);
    let order = ranker.rank(&stats, &results, None);
    let shared = ranker.shared_with_previous(&order, &stats);
    let mut rows = Vec::with_capacity(n);
    let mut rank = 0;
    for (i, &t) in order.iter().enumerate() {
        if !shared[i] {
            rank = i + 1;
        }
        rows.push(TableRow {
            team: t,
            rank,
            stats: stats[t],
        });
    }
    Ok(rows)
}

pub fn simulate_json(input: &str) -> Result<String, String> {
    let parsed: SimInput = serde_json::from_str(input).map_err(|e| format!("bad input: {e}"))?;
    let out = simulate(&parsed).map_err(|e| e.to_string())?;
    serde_json::to_string(&out).map_err(|e| e.to_string())
}

pub fn table_json(input: &str) -> Result<String, String> {
    let parsed: TableInput = serde_json::from_str(input).map_err(|e| format!("bad input: {e}"))?;
    serde_json::to_string(&table(&parsed)?).map_err(|e| e.to_string())
}
