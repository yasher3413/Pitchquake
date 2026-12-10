//! Tiebreaker tests against the UEFA Champions League 2026/27 regulations,
//! Article 18.01 (final league phase table), and UEFA's published rule for the
//! interim table shown between matchdays 1 and 7 (criteria a to e, then equal
//! ranking ordered alphabetically by abbreviated name).

use pitchquake_core::table::{
    compute_stats, Criterion as C, MatchResult, PointsRule, Ranker, Stats, TeamInfo,
};
use pitchquake_core::{table, Fixture, TableInput};

const UEFA_FINAL: &[C] = &[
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
];

const UEFA_INTERIM: &[C] = &[
    C::Points,
    C::GoalDifference,
    C::GoalsFor,
    C::AwayGoalsFor,
    C::Wins,
    C::AwayWins,
    C::Alphabetical,
];

fn teams(codes: &[&str]) -> Vec<TeamInfo> {
    codes
        .iter()
        .map(|c| TeamInfo {
            code: c.to_string(),
            coefficient: 0.0,
            disciplinary: 0,
        })
        .collect()
}

/// Two teams identical on every statistic.
fn level() -> Stats {
    Stats {
        played: 8,
        won: 4,
        drawn: 2,
        lost: 2,
        gf: 14,
        ga: 10,
        away_gf: 6,
        away_won: 2,
        points: 14,
        opp_points: 90,
        opp_gd: 0,
        opp_gf: 100,
    }
}

fn order(t: &[TeamInfo], criteria: &[C], stats: &[Stats]) -> Vec<String> {
    let r = Ranker::new(t, criteria, PointsRule::default());
    r.rank(stats, &[], None)
        .into_iter()
        .map(|i| t[i].code.clone())
        .collect()
}

/// Team "AAA" (index 0) is worse than "ZZZ" (index 1) on exactly one field,
/// so ZZZ must rank first even though AAA wins every later criterion and the
/// alphabet.
fn decided_by(mutate: impl Fn(&mut Stats, &mut Stats)) -> Vec<String> {
    let t = teams(&["AAA", "ZZZ"]);
    let (mut a, mut z) = (level(), level());
    mutate(&mut a, &mut z);
    order(&t, UEFA_FINAL, &[a, z])
}

#[test]
fn a_goal_difference() {
    let o = decided_by(|a, _z| {
        a.ga += 1;
        a.gf += 5; // more goals scored cannot save a worse goal difference
        a.ga += 5;
    });
    assert_eq!(o, ["ZZZ", "AAA"]);
}

#[test]
fn b_goals_scored() {
    // Same difference, fewer goals for AAA.
    let o = decided_by(|a, _z| {
        a.gf -= 1;
        a.ga -= 1;
        a.away_gf += 3;
        a.won += 1;
    });
    assert_eq!(o, ["ZZZ", "AAA"]);
}

#[test]
fn c_away_goals_scored() {
    let o = decided_by(|a, _z| {
        a.away_gf -= 1;
        a.won += 1;
        a.away_won += 1;
    });
    assert_eq!(o, ["ZZZ", "AAA"]);
}

#[test]
fn d_wins() {
    // 4 wins + 2 draws = 14 points; 3 wins + 5 draws = 14 points.
    let o = decided_by(|a, _z| {
        a.won = 3;
        a.drawn = 5;
        a.lost = 0;
        a.away_won = 3;
        a.opp_points += 10;
    });
    assert_eq!(o, ["ZZZ", "AAA"]);
}

#[test]
fn e_away_wins() {
    let o = decided_by(|a, _z| {
        a.away_won -= 1;
        a.opp_points += 10;
    });
    assert_eq!(o, ["ZZZ", "AAA"]);
}

#[test]
fn f_opponents_points() {
    let o = decided_by(|a, _z| {
        a.opp_points -= 1;
        a.opp_gd += 20;
        a.opp_gf += 20;
    });
    assert_eq!(o, ["ZZZ", "AAA"]);
}

#[test]
fn g_opponents_goal_difference() {
    let o = decided_by(|a, _z| {
        a.opp_gd -= 1;
        a.opp_gf += 20;
    });
    assert_eq!(o, ["ZZZ", "AAA"]);
}

#[test]
fn h_opponents_goals_scored() {
    let t = teams(&["AAA", "ZZZ"]);
    let (mut a, z) = (level(), level());
    a.opp_gf -= 1;
    let mut info = t.clone();
    info[0].coefficient = 120.0; // a higher coefficient comes later and cannot help
    assert_eq!(order(&info, UEFA_FINAL, &[a, z]), ["ZZZ", "AAA"]);
}

#[test]
fn i_disciplinary_points_lower_is_better() {
    let mut t = teams(&["AAA", "ZZZ"]);
    t[0].disciplinary = 13; // e.g. 10 yellows and one red
    t[1].disciplinary = 12;
    t[0].coefficient = 120.0;
    assert_eq!(order(&t, UEFA_FINAL, &[level(), level()]), ["ZZZ", "AAA"]);
}

#[test]
fn j_club_coefficient() {
    let mut t = teams(&["AAA", "ZZZ"]);
    t[0].coefficient = 71.000;
    t[1].coefficient = 71.250;
    assert_eq!(order(&t, UEFA_FINAL, &[level(), level()]), ["ZZZ", "AAA"]);
}

#[test]
fn points_beat_everything() {
    let o = decided_by(|a, _z| {
        a.points -= 1;
        a.gf += 10;
    });
    assert_eq!(o, ["ZZZ", "AAA"]);
}

#[test]
fn lots_decide_a_complete_tie_both_ways() {
    use pitchquake_core::rng::SimKey;
    let t = teams(&["AAA", "ZZZ"]);
    let r = Ranker::new(&t, UEFA_FINAL, PointsRule::default());
    let stats = [level(), level()];
    let mut first = [0u32; 2];
    for s in 0..2000 {
        first[r.rank(&stats, &[], Some(SimKey::new(1, s)))[0]] += 1;
    }
    assert!(
        first[0] > 800 && first[1] > 800,
        "lots should be a fair draw: {first:?}"
    );
}

#[test]
fn three_way_tie_split_in_stages() {
    // All on 13 points. CCC has the best goal difference; AAA and BBB share
    // the next, and BBB scored more.
    let t = teams(&["AAA", "BBB", "CCC"]);
    let mut a = level();
    let mut b = level();
    let mut c = level();
    for s in [&mut a, &mut b, &mut c] {
        s.points = 13;
    }
    a.gf = 12;
    a.ga = 9;
    b.gf = 15;
    b.ga = 12;
    c.gf = 10;
    c.ga = 5;
    assert_eq!(order(&t, UEFA_FINAL, &[a, b, c]), ["CCC", "BBB", "AAA"]);
}

/// The league phase has no head-to-head criterion: beating a rival does not
/// rank you above them if they have the better goal difference.
#[test]
fn no_head_to_head_in_league_phase() {
    let t = teams(&["BEA", "LOS", "XXX", "YYY"]);
    let results = [
        // BEA beats LOS 1-0, but LOS wins its other games big.
        MatchResult {
            home: 0,
            away: 1,
            hg: 1,
            ag: 0,
        },
        MatchResult {
            home: 1,
            away: 2,
            hg: 5,
            ag: 0,
        },
        MatchResult {
            home: 1,
            away: 3,
            hg: 5,
            ag: 0,
        },
        MatchResult {
            home: 0,
            away: 2,
            hg: 0,
            ag: 1,
        },
        MatchResult {
            home: 0,
            away: 3,
            hg: 1,
            ag: 0,
        },
    ];
    let stats = compute_stats(4, &results, PointsRule::default());
    assert_eq!(stats[0].points, 6);
    assert_eq!(stats[1].points, 6);
    let o = order(&t, UEFA_FINAL, &stats);
    assert_eq!(&o[..2], ["LOS", "BEA"]);
}

#[test]
fn stats_count_away_goals_away_wins_and_opponents() {
    let results = [
        MatchResult {
            home: 0,
            away: 1,
            hg: 2,
            ag: 3,
        }, // team 1 away win
        MatchResult {
            home: 2,
            away: 0,
            hg: 1,
            ag: 1,
        },
        MatchResult {
            home: 1,
            away: 2,
            hg: 0,
            ag: 4,
        }, // team 2 away win
    ];
    let s = compute_stats(3, &results, PointsRule::default());
    // Team 0: L 2-3, D 1-1 (away) -> 1 point, GF 3, GA 4, away goals 1.
    assert_eq!(
        (s[0].points, s[0].gf, s[0].ga, s[0].away_gf, s[0].away_won),
        (1, 3, 4, 1, 0)
    );
    // Team 1: W 3-2 away, L 0-4 -> 3 points, away goals 3, one away win.
    assert_eq!(
        (s[1].points, s[1].gf, s[1].ga, s[1].away_gf, s[1].away_won),
        (3, 3, 6, 3, 1)
    );
    // Team 2: D 1-1, W 4-0 away -> 4 points.
    assert_eq!((s[2].points, s[2].away_gf, s[2].away_won), (4, 4, 1));
    // Opponents of team 0 are teams 1 and 2: 3 + 4 points, GD -3 + 4, GF 3 + 5.
    assert_eq!((s[0].opp_points, s[0].opp_gd, s[0].opp_gf), (7, 1, 8));
    // Opponents of team 1 are teams 0 and 2.
    assert_eq!((s[1].opp_points, s[1].opp_gd, s[1].opp_gf), (5, 3, 8));
}

/// Opponent criteria count an opponent once per match against them.
#[test]
fn opponent_totals_use_final_records() {
    // Four teams, round robin of six matches.
    let r = [
        MatchResult {
            home: 0,
            away: 1,
            hg: 1,
            ag: 0,
        },
        MatchResult {
            home: 2,
            away: 3,
            hg: 2,
            ag: 2,
        },
        MatchResult {
            home: 0,
            away: 2,
            hg: 0,
            ag: 0,
        },
        MatchResult {
            home: 1,
            away: 3,
            hg: 3,
            ag: 1,
        },
        MatchResult {
            home: 3,
            away: 0,
            hg: 0,
            ag: 2,
        },
        MatchResult {
            home: 1,
            away: 2,
            hg: 1,
            ag: 1,
        },
    ];
    let s = compute_stats(4, &r, PointsRule::default());
    let total_points: u32 = s.iter().map(|t| t.points as u32).sum();
    for (t, team) in s.iter().enumerate() {
        // In a round robin, opponents' points are everyone's points minus your own.
        assert_eq!(
            team.opp_points,
            total_points - team.points as u32,
            "team {t}"
        );
    }
}

#[test]
fn interim_table_shares_rank_and_orders_alphabetically() {
    let t = teams(&["PSG", "ARS", "BAY", "INT"]);
    // Week one: ARS and PSG both win 2-0 at home, BAY and INT lose 0-2 away.
    let f = |key, home, away, hg, ag| Fixture {
        key,
        home,
        away,
        hg,
        ag,
        finished: true,
        lam_h: 0.0,
        lam_a: 0.0,
    };
    let input = TableInput {
        teams: t.clone(),
        fixtures: vec![f(1, 0, 2, 2, 0), f(2, 1, 3, 2, 0)],
        criteria: UEFA_INTERIM.to_vec(),
        points_win: 3,
        points_draw: 1,
    };
    let rows = table(&input).unwrap();
    let codes: Vec<&str> = rows.iter().map(|r| t[r.team].code.as_str()).collect();
    let ranks: Vec<usize> = rows.iter().map(|r| r.rank).collect();
    assert_eq!(codes, ["ARS", "PSG", "BAY", "INT"]);
    assert_eq!(ranks, [1, 1, 3, 3]);
}

#[test]
fn complete_tie_shares_rank_until_lots() {
    let t = teams(&["PSG", "ARS"]);
    // A 1-1 draw would not do: the away side wins on away goals (criterion c).
    let f = Fixture {
        key: 1,
        home: 0,
        away: 1,
        hg: 0,
        ag: 0,
        finished: true,
        lam_h: 0.0,
        lam_a: 0.0,
    };
    let rows = table(&TableInput {
        teams: t,
        fixtures: vec![f],
        criteria: UEFA_FINAL.to_vec(),
        points_win: 3,
        points_draw: 1,
    })
    .unwrap();
    // Equal on every sporting criterion, so the rank is shared and lots
    // (not the alphabet) would be needed to separate them.
    assert_eq!(rows[0].rank, rows[1].rank);
}

/// Premier League style: points, goal difference, goals scored, then
/// head to head among the teams still level.
#[test]
fn head_to_head_among_tied_teams_only() {
    let crit = [
        C::Points,
        C::GoalDifference,
        C::GoalsFor,
        C::HeadToHeadPoints,
        C::HeadToHeadAwayGoalsFor,
        C::Lots,
    ];
    let t = teams(&["AAA", "BBB", "CCC"]);
    let r = [
        MatchResult {
            home: 0,
            away: 1,
            hg: 0,
            ag: 1,
        }, // BBB beats AAA
        MatchResult {
            home: 1,
            away: 0,
            hg: 1,
            ag: 2,
        }, // AAA beats BBB away
        MatchResult {
            home: 0,
            away: 2,
            hg: 2,
            ag: 0,
        },
        MatchResult {
            home: 1,
            away: 2,
            hg: 2,
            ag: 0,
        },
    ];
    let s = compute_stats(3, &r, PointsRule::default());
    // AAA: L 0-1, W 2-1, W 2-0 = 6 pts, GF 4, GA 2. BBB: W 1-0, L 1-2, W 2-0 = 6 pts, GF 4, GA 2.
    assert_eq!(
        (s[0].points, s[0].gd(), s[0].gf),
        (s[1].points, s[1].gd(), s[1].gf)
    );
    let ranker = Ranker::new(&t, &crit, PointsRule::default());
    let o = ranker.rank(&s, &r, None);
    // Head to head points are 3 each; AAA scored 2 away to BBB's 1.
    assert_eq!(o, vec![0, 1, 2]);
}
