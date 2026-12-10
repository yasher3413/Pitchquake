//! Counter-based random numbers.
//!
//! Every draw is a pure function of `(seed, sim, key, stream)`. Results never
//! depend on thread scheduling, and changing one fixture's inputs never shifts
//! the random numbers any other fixture sees. That is what makes a before and
//! after comparison around a single goal nearly free of Monte Carlo noise.

/// Independent streams for draws that share a key.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u64)]
pub enum Stream {
    HomeGoals = 1,
    AwayGoals = 2,
    /// Drawing of lots, keyed by team index.
    Lots = 3,
}

const GOLDEN: u64 = 0x9E37_79B9_7F4A_7C15;

/// SplitMix64 finalizer: a strong bijective 64-bit mixer.
#[inline(always)]
pub fn mix64(mut z: u64) -> u64 {
    z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
    z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
    z ^ (z >> 31)
}

/// The `(seed, sim)` prefix of a draw, computed once per simulation.
#[derive(Clone, Copy, Debug)]
pub struct SimKey(u64);

impl SimKey {
    #[inline(always)]
    pub fn new(seed: u64, sim: u64) -> Self {
        let h = mix64(seed.wrapping_add(GOLDEN));
        SimKey(mix64(
            h ^ sim.wrapping_mul(GOLDEN).wrapping_add(0x632B_E59B_D9B4_E019),
        ))
    }

    /// 64 random bits for `(key, stream)` within this simulation.
    #[inline(always)]
    pub fn bits(self, key: u64, stream: Stream) -> u64 {
        let h = mix64(self.0 ^ key.wrapping_mul(0xD6E8_FEB8_6659_FD93).wrapping_add(GOLDEN));
        mix64(h ^ (stream as u64).wrapping_mul(0xA076_1D64_78BD_642F))
    }

    /// Uniform in `[0, 1)` with 53 bits of precision.
    #[inline(always)]
    pub fn uniform(self, key: u64, stream: Stream) -> f64 {
        to_unit(self.bits(key, stream))
    }
}

/// Map 64 random bits to `[0, 1)`.
#[inline(always)]
pub fn to_unit(bits: u64) -> f64 {
    (bits >> 11) as f64 * (1.0 / (1u64 << 53) as f64)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn deterministic_and_key_sensitive() {
        let a = SimKey::new(7, 3);
        let b = SimKey::new(7, 3);
        assert_eq!(a.bits(10, Stream::HomeGoals), b.bits(10, Stream::HomeGoals));
        assert_ne!(a.bits(10, Stream::HomeGoals), a.bits(11, Stream::HomeGoals));
        assert_ne!(a.bits(10, Stream::HomeGoals), a.bits(10, Stream::AwayGoals));
        assert_ne!(
            a.bits(10, Stream::HomeGoals),
            SimKey::new(7, 4).bits(10, Stream::HomeGoals)
        );
        assert_ne!(
            a.bits(10, Stream::HomeGoals),
            SimKey::new(8, 3).bits(10, Stream::HomeGoals)
        );
    }

    #[test]
    fn uniform_is_roughly_uniform() {
        let n = 200_000;
        let mut buckets = [0u32; 10];
        for s in 0..n {
            let u = SimKey::new(1, s).uniform(5, Stream::HomeGoals);
            assert!((0.0..1.0).contains(&u));
            buckets[(u * 10.0) as usize] += 1;
        }
        for b in buckets {
            let share = b as f64 / n as f64;
            assert!((share - 0.1).abs() < 0.005, "bucket share {share}");
        }
    }
}
