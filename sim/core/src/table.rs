//! League tables: per-team statistics and ranking with configurable tiebreakers.
//!
//! The UEFA league phase (Regulations of the UEFA Champions League 2026/27,
//! Article 18.01) ranks teams level on points by goal difference, goals
//! scored, away goals scored, wins, away wins, opponents' collective points,
//! goal difference and goals scored, disciplinary points (lower is better),
//! and club coefficient. None of those criteria is head to head, so the
//! ranking is a lexicographic sort. Head-to-head criteria (used by domestic
//! leagues such as the Premier League) are evaluated among the teams still
//! tied when the criterion is reached, which the recursive grouping below
//! handles in general.

use serde::{Deserialize, Serialize};

use crate::rng::{SimKey, Stream};

/// One tiebreaking criterion. For every criterion, a higher key ranks higher.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Criterion {
    Points,
    GoalDifference,
    GoalsFor,
    AwayGoalsFor,
    Wins,
    AwayWins,
    /// Points obtained collectively by a team's opponents.
    OpponentPoints,
    /// Collective goal difference of a team's opponents.
    OpponentGoalDifference,
    /// Goals scored collectively by a team's opponents.
    OpponentGoalsFor,
    /// Fewer disciplinary points ranks higher.
    DisciplinaryPoints,
    /// Higher club coefficient ranks higher.
    Coefficient,
    /// Points in matches among the teams still tied.
    HeadToHeadPoints,
    HeadToHeadGoalDifference,
    HeadToHeadGoalsFor,
    HeadToHeadAwayGoalsFor,
    /// Alphabetical by team code (A ranks above B). UEFA uses this, with equal
    /// ranking, for the standings shown between matchdays 1 and 7.
    Alphabetical,
    /// Drawing of lots, simulated with a keyed random draw.
    Lots,
}

impl Criterion {
    fn is_head_to_head(self) -> bool {
        matches!(
            self,
            Criterion::HeadToHeadPoints
                | Criterion::HeadToHeadGoalDifference
                | Criterion::HeadToHeadGoalsFor
                | Criterion::HeadToHeadAwayGoalsFor
        )
    }

    /// Criteria that separate teams on sporting merit. Teams equal on all of
    /// these share a rank in an interim table.
    pub fn is_sporting(self) -> bool {
        !matches!(self, Criterion::Alphabetical | Criterion::Lots)
    }
}

/// Static facts about a team that tiebreakers can use.
#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct TeamInfo {
    pub code: String,
    #[serde(default)]
    pub coefficient: f64,
    #[serde(default)]
    pub disciplinary: i32,
}

/// A completed match.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct MatchResult {
    pub home: usize,
    pub away: usize,
    pub hg: u8,
    pub ag: u8,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
pub struct Stats {
    pub played: u16,
    pub won: u16,
    pub drawn: u16,
    pub lost: u16,
    pub gf: u16,
    pub ga: u16,
    pub away_gf: u16,
    pub away_won: u16,
    pub points: u16,
    pub opp_points: u32,
    pub opp_gd: i32,
    pub opp_gf: u32,
}

impl Stats {
    pub fn gd(&self) -> i32 {
        self.gf as i32 - self.ga as i32
    }
}

/// Points for a win and a draw (3 and 1 in every competition we model).
#[derive(Clone, Copy, Debug)]
pub struct PointsRule {
    pub win: u16,
    pub draw: u16,
}

impl Default for PointsRule {
    fn default() -> Self {
        PointsRule { win: 3, draw: 1 }
    }
}

/// Accumulate per-team statistics, including opponents' collective totals.
pub fn compute_stats(n: usize, results: &[MatchResult], pts: PointsRule) -> Vec<Stats> {
    let mut s = vec![Stats::default(); n];
    for r in results {
        let (h, a) = (r.home, r.away);
        let (hg, ag) = (r.hg as u16, r.ag as u16);
        s[h].played += 1;
        s[a].played += 1;
        s[h].gf += hg;
        s[h].ga += ag;
        s[a].gf += ag;
        s[a].ga += hg;
        s[a].away_gf += ag;
        match hg.cmp(&ag) {
            std::cmp::Ordering::Greater => {
                s[h].won += 1;
                s[h].points += pts.win;
                s[a].lost += 1;
            }
            std::cmp::Ordering::Less => {
                s[a].won += 1;
                s[a].away_won += 1;
                s[a].points += pts.win;
                s[h].lost += 1;
            }
            std::cmp::Ordering::Equal => {
                s[h].drawn += 1;
                s[a].drawn += 1;
                s[h].points += pts.draw;
                s[a].points += pts.draw;
            }
        }
    }
    // Opponents' collective record: summed once per match played against them.
    let base: Vec<(u16, i32, u16)> = s.iter().map(|t| (t.points, t.gd(), t.gf)).collect();
    for r in results {
        let (hp, hgd, hgf) = base[r.home];
        let (ap, agd, agf) = base[r.away];
        s[r.home].opp_points += ap as u32;
        s[r.home].opp_gd += agd;
        s[r.home].opp_gf += agf as u32;
        s[r.away].opp_points += hp as u32;
        s[r.away].opp_gd += hgd;
        s[r.away].opp_gf += hgf as u32;
    }
    s
}

/// Everything a ranking needs.
pub struct Ranker<'a> {
    pub teams: &'a [TeamInfo],
    pub criteria: &'a [Criterion],
    pub points: PointsRule,
    /// Rank of each team's code in alphabetical order (0 is first).
    alpha: Vec<u32>,
}

impl<'a> Ranker<'a> {
    pub fn new(teams: &'a [TeamInfo], criteria: &'a [Criterion], points: PointsRule) -> Self {
        let mut idx: Vec<usize> = (0..teams.len()).collect();
        idx.sort_by(|&a, &b| teams[a].code.cmp(&teams[b].code));
        let mut alpha = vec![0u32; teams.len()];
        for (rank, &t) in idx.iter().enumerate() {
            alpha[t] = rank as u32;
        }
        Ranker {
            teams,
            criteria,
            points,
            alpha,
        }
    }

    /// Order every team, best first. `lots` supplies the random key for a
    /// drawing of lots; without it, lots fall back to team index order.
    pub fn rank(
        &self,
        stats: &[Stats],
        results: &[MatchResult],
        lots: Option<SimKey>,
    ) -> Vec<usize> {
        let all: Vec<usize> = (0..self.teams.len()).collect();
        let mut out = Vec::with_capacity(all.len());
        self.rank_group(all, 0, stats, results, lots, &mut out);
        out
    }

    fn rank_group(
        &self,
        mut group: Vec<usize>,
        ci: usize,
        stats: &[Stats],
        results: &[MatchResult],
        lots: Option<SimKey>,
        out: &mut Vec<usize>,
    ) {
        if group.len() <= 1 || ci >= self.criteria.len() {
            // Fully tied after every criterion: keep a stable order.
            group.sort_unstable();
            out.extend(group);
            return;
        }
        // Consecutive global criteria are applied as one lexicographic key, so
        // the common case (no head to head) recurses once per tied run only.
        let mut end = ci;
        while end < self.criteria.len() && !self.criteria[end].is_head_to_head() {
            end += 1;
        }
        if end > ci {
            let crit = &self.criteria[ci..end];
            let key = |t: usize| -> Vec<i64> {
                crit.iter()
                    .map(|&c| self.global_key(t, c, stats, lots))
                    .collect()
            };
            let mut keyed: Vec<(Vec<i64>, usize)> = group.iter().map(|&t| (key(t), t)).collect();
            keyed.sort_by(|a, b| b.0.cmp(&a.0).then(a.1.cmp(&b.1)));
            let mut i = 0;
            while i < keyed.len() {
                let mut j = i + 1;
                while j < keyed.len() && keyed[j].0 == keyed[i].0 {
                    j += 1;
                }
                let run: Vec<usize> = keyed[i..j].iter().map(|k| k.1).collect();
                self.rank_group(run, end, stats, results, lots, out);
                i = j;
            }
            return;
        }
        // A head-to-head criterion: a mini table among exactly these teams.
        let c = self.criteria[ci];
        let h2h = self.head_to_head(&group, results);
        let mut keyed: Vec<(i64, usize)> = group
            .iter()
            .enumerate()
            .map(|(gi, &t)| {
                let s = &h2h[gi];
                let k = match c {
                    Criterion::HeadToHeadPoints => s.points as i64,
                    Criterion::HeadToHeadGoalDifference => s.gd() as i64,
                    Criterion::HeadToHeadGoalsFor => s.gf as i64,
                    _ => s.away_gf as i64,
                };
                (k, t)
            })
            .collect();
        keyed.sort_by(|a, b| b.0.cmp(&a.0).then(a.1.cmp(&b.1)));
        let mut i = 0;
        while i < keyed.len() {
            let mut j = i + 1;
            while j < keyed.len() && keyed[j].0 == keyed[i].0 {
                j += 1;
            }
            let run: Vec<usize> = keyed[i..j].iter().map(|k| k.1).collect();
            group = run;
            self.rank_group(group, ci + 1, stats, results, lots, out);
            i = j;
        }
    }

    fn head_to_head(&self, group: &[usize], results: &[MatchResult]) -> Vec<Stats> {
        let pos = |t: usize| group.iter().position(|&g| g == t);
        let mini: Vec<MatchResult> = results
            .iter()
            .filter_map(|r| match (pos(r.home), pos(r.away)) {
                (Some(h), Some(a)) => Some(MatchResult {
                    home: h,
                    away: a,
                    hg: r.hg,
                    ag: r.ag,
                }),
                _ => None,
            })
            .collect();
        compute_stats(group.len(), &mini, self.points)
    }

    /// Key for a criterion computed over all matches (not head to head).
    pub fn global_key(&self, t: usize, c: Criterion, stats: &[Stats], lots: Option<SimKey>) -> i64 {
        let s = &stats[t];
        match c {
            Criterion::Points => s.points as i64,
            Criterion::GoalDifference => s.gd() as i64,
            Criterion::GoalsFor => s.gf as i64,
            Criterion::AwayGoalsFor => s.away_gf as i64,
            Criterion::Wins => s.won as i64,
            Criterion::AwayWins => s.away_won as i64,
            Criterion::OpponentPoints => s.opp_points as i64,
            Criterion::OpponentGoalDifference => s.opp_gd as i64,
            Criterion::OpponentGoalsFor => s.opp_gf as i64,
            Criterion::DisciplinaryPoints => -(self.teams[t].disciplinary as i64),
            // Coefficients carry three decimals in UEFA's published lists.
            Criterion::Coefficient => (self.teams[t].coefficient * 1000.0).round() as i64,
            Criterion::Alphabetical => -(self.alpha[t] as i64),
            Criterion::Lots => match lots {
                Some(k) => (k.bits(t as u64, Stream::Lots) >> 1) as i64,
                None => -(t as i64),
            },
            _ => 0,
        }
    }

    /// For an ordered table, whether each team shares its rank with the team
    /// above it: equal on every sporting criterion that is not head to head.
    pub fn shared_with_previous(&self, order: &[usize], stats: &[Stats]) -> Vec<bool> {
        let sporting: Vec<Criterion> = self
            .criteria
            .iter()
            .copied()
            .filter(|c| c.is_sporting() && !c.is_head_to_head())
            .collect();
        let has_h2h = self.criteria.iter().any(|c| c.is_head_to_head());
        let mut out = vec![false; order.len()];
        for i in 1..order.len() {
            let (a, b) = (order[i - 1], order[i]);
            out[i] = !has_h2h
                && sporting.iter().all(|&c| {
                    self.global_key(a, c, stats, None) == self.global_key(b, c, stats, None)
                });
        }
        out
    }
}
