from pitchquake import clock, model
from pitchquake.ratings import RatedMatch


def test_minute_labels_round_trip():
    assert clock.label_to_t("3") == 3
    assert clock.label_to_t("45+2") == 47
    assert clock.label_to_t("46") == 49  # after three minutes of first half stoppage
    assert clock.label_to_t("90+4") == 97
    assert clock.t_to_label(47) == "45+2'"
    assert clock.t_to_label(49) == "46'"
    assert clock.t_to_label(97) == "90+4'"


def test_first_half_stoppage_goal_comes_before_second_half_goal():
    assert clock.label_to_t("45+3") < clock.label_to_t("46")


def test_live_minute_estimate_skips_half_time():
    assert clock.live_t(20, "IN_PLAY") == 20
    assert clock.live_t(55, "PAUSED") == clock.SECOND_HALF_START
    assert clock.live_t(80, "IN_PLAY") == 65


def test_remaining_share_is_monotone_and_back_loaded():
    shares = [model.remaining_share(t) for t in range(0, 100, 5)]
    assert shares == sorted(shares, reverse=True)
    assert model.remaining_share(0) == 1.0
    assert model.remaining_share(clock.FULL_TIME) == 0.0
    # More than half of the goals come after half time.
    assert 0.53 < model.remaining_share(clock.SECOND_HALF_START) < 0.57


def test_outcome_probs_sum_to_one_and_respect_score():
    p = model.outcome_probs(1.4, 1.1)
    assert abs(sum(p) - 1) < 1e-9 and p[0] > p[2]
    # Two up with almost nothing left: a near-certain home win.
    late = model.outcome_probs(0.02, 0.02, 2, 0)
    assert late[0] > 0.999


def test_home_advantage_and_rating_gap():
    m = model.ModelParams()
    h, a = m.rates(1700, 1700)
    assert h > a
    h2, a2 = m.rates(1900, 1700)
    assert h2 > h and a2 < a
    nh, na = m.rates(1700, 1700, neutral=True)
    assert abs(nh - na) < 1e-12


def test_fit_recovers_known_parameters():
    import math
    import random

    rng = random.Random(4)
    true = model.ModelParams(c=0.2, h=0.25, beta=0.7)

    def poisson(lam):
        k, p, u = 0, math.exp(-lam), rng.random()
        c = p
        while u > c:
            k += 1
            p *= lam / k
            c += p
        return k

    rows = []
    for i in range(6000):
        rh, ra = rng.uniform(1400, 1900), rng.uniform(1400, 1900)
        lh, la = true.rates(rh, ra)
        rows.append(RatedMatch(i, "", "CL", "LEAGUE_STAGE", 1, 2, poisson(lh), poisson(la), rh, ra))
    fit = model.fit(rows)
    assert abs(fit.c - 0.2) < 0.05
    assert abs(fit.h - 0.25) < 0.05
    assert abs(fit.beta - 0.7) < 0.07


def test_live_match_always_has_time_left():
    m = model.ModelParams()
    lh, la = model.live_rates(m, 1700, 1700, 110.0)
    assert lh > 0 and la > 0
    # Two minutes' worth at most once the nominal clock has run out.
    assert model.live_rates(m, 1700, 1700, 200.0) == (lh, la)
