//! Poisson goal draws by inverse CDF.
//!
//! Inverse CDF sampling is monotone in the uniform draw: with the same random
//! number, a higher scoring rate never produces fewer goals. Combined with the
//! counter-based generator, that keeps before and after runs tightly coupled.

/// Hard cap on goals one team scores in one simulated match. The tail above
/// this has probability far below anything the output can show.
pub const MAX_GOALS: u8 = 15;

/// Number of goals for rate `lambda` given a uniform `u` in `[0, 1)`.
#[inline]
pub fn sample(lambda: f64, u: f64) -> u8 {
    if lambda <= 0.0 || !lambda.is_finite() {
        return 0;
    }
    let mut p = (-lambda).exp();
    let mut cdf = p;
    let mut k: u8 = 0;
    while u >= cdf && k < MAX_GOALS {
        k += 1;
        p *= lambda / k as f64;
        cdf += p;
    }
    k
}

/// Probability mass of `k` goals at rate `lambda`.
pub fn pmf(lambda: f64, k: u32) -> f64 {
    if lambda <= 0.0 {
        return if k == 0 { 1.0 } else { 0.0 };
    }
    let mut p = (-lambda).exp();
    for i in 1..=k {
        p *= lambda / i as f64;
    }
    p
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::rng::{SimKey, Stream};

    #[test]
    fn zero_rate_scores_nothing() {
        assert_eq!(sample(0.0, 0.999), 0);
        assert_eq!(sample(-1.0, 0.5), 0);
        assert_eq!(sample(f64::NAN, 0.5), 0);
    }

    #[test]
    fn mean_and_variance_match_lambda() {
        for &lam in &[0.3, 1.1, 2.7] {
            let n = 200_000u64;
            let (mut s, mut s2) = (0.0, 0.0);
            for i in 0..n {
                let k = sample(lam, SimKey::new(3, i).uniform(1, Stream::HomeGoals)) as f64;
                s += k;
                s2 += k * k;
            }
            let mean = s / n as f64;
            let var = s2 / n as f64 - mean * mean;
            assert!((mean - lam).abs() < 0.02, "mean {mean} vs {lam}");
            assert!((var - lam).abs() < 0.04, "var {var} vs {lam}");
        }
    }

    #[test]
    fn monotone_in_lambda() {
        for i in 0..10_000u64 {
            let u = SimKey::new(9, i).uniform(2, Stream::AwayGoals);
            assert!(sample(1.0, u) <= sample(1.5, u));
        }
    }

    #[test]
    fn pmf_sums_to_one() {
        let total: f64 = (0..40).map(|k| pmf(1.7, k)).sum();
        assert!((total - 1.0).abs() < 1e-12);
    }
}
