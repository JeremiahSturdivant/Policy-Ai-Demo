use super::*;
use crate::anchors::*;

fn near(a: f64, b: f64) {
    assert!((a - b).abs() <= 1.0e-10 * b.abs().max(1.), "{a} != {b}");
}
fn case(id: u32, levers: Metrics) -> Scenario {
    Scenario {
        id,
        levers,
        region: 0,
        growth: 0.,
        midpoint: 4.,
    }
}

#[test]
fn published_cells_and_census_growth() {
    let [pop, households, people, benefits] = REGIONS[0][5];
    assert_eq!(pop, 341_784_857.);
    near(households, 22_580_311.333_333_332);
    near(people, 42_142_183.75);
    near(benefits, 95_757_193_976.);
    near(
        (1. + default_growth(0)).powi(5),
        341_784_857. / 331_578_104.,
    );
    assert_eq!(REGIONS[5][5][0], REGIONS[5][5][0].round());
    for (i, data) in REGIONS.iter().enumerate() {
        assert!(default_growth(i) > -0.03 && default_growth(i) < 0.05);
        for &[p, hh, n, b] in data {
            assert!(n >= hh && n < p && b > n);
        }
    }
}

#[test]
fn benefits_apply_to_take_up_gap_and_support_only() {
    let mut s = case(7, [1., 0.8, 1., 0.5]);
    for i in 0..52 {
        s.region = i;
        let rows = s.path(4, true);
        let [_, _, people, benefits] = REGIONS[i][5];
        let share = RATES[i][1];
        near(rows[0][0], people);
        near(rows[0][3], benefits);
        near(rows[4][0], 0.5 * (people + people / share));
        near(
            rows[4][1],
            SNAP_OTHER * rows[4][0] / REGIONS[0][5][2] * (1. - 0.25 * 0.7),
        );
        near(rows[4][2], 50. * (share + 1.));
        near(rows[4][3], benefits * rows[4][0] / people);
    }
}
#[test]
fn queue_rolls_over_and_cannot_close_more_than_available() {
    let s = case(5, [1., 0.8, 0., 0.]);
    let base = s.path(10, false);
    let projected = s.path(10, true);
    near(base[10][0], PENDING + 10. * (FOIA_IN - FOIA_OUT));
    for i in 1..11 {
        let before = projected[i - 1][0];
        let [pending, closed, days, cost] = projected[i];
        near(before + FOIA_IN, closed + pending);
        near(FOIA_COST, closed * cost);
        assert!(pending >= 0. && days >= 0.);
    }
    assert_eq!(projected[10][0], 0.);
}

#[test]
fn appropriation_is_conserved() {
    let budget = case(1, [1., 0.2, 0.5, 0.4]).path(4, true)[4];
    near(budget[0] + budget[2], OUTLAYS);
    near(budget[1] + budget[3], OUTLAYS * 0.1);
    near(budget[2], OUTLAYS * 0.02);
    for values in [[0.15, 0.4, 0.55, 0.9], [0.6, 1., 1., 1.], [0.6, 0., 0., 1.]] {
        for row in case(14, values).path(20, true) {
            near(row.iter().sum(), POLICE);
        }
    }
    for row in case(11, [0.9, 0.3, 0.8, 0.7]).path(20, true) {
        near(row[..3].iter().sum(), CAPITAL);
    }
}
#[test]
fn capacity_limits_are_binding() {
    let r = case(12, [0.2, 1., 10., 0.15]).path(10, true)[10];
    near(r[0] + r[2], 3650.);
    near(r[0] + r[1], CALLS * 0.2);
    assert!(r[3] > 0.);
    let oversight = case(13, [1., 0., 10., 0.5]).path(8, true)[8];
    near(oversight[0], 120.);
    near(oversight[2], 60.);
    near(oversight[0] + oversight[1], COMPLAINTS);
    let authority = case(18, [200., 1., 80_000., 50.]).path(20, true)[20];
    near(authority[0], USE_CASES);
    near(authority[1], 0.);
}
#[test]
fn dividends_use_both_halves_once() {
    let [returned, lower, upper, other] = case(26, [1., 4000., 0.4, 0.6]).path(4, true)[4];
    near(returned + other, WORKERS * 2000.);
    near(returned, WORKERS * (lower + upper) * 0.5);
    near(lower / upper, 1.5);
}
#[test]
fn scenario_runs_are_repeatable_ordered_and_prefix_stable() {
    let s = case(7, [0.65, 0.55, 0.6, 0.35]);
    let short = s.forecast(5);
    let long = s.forecast(20);
    assert_eq!(short, &long[..6]);
    assert_eq!(long[0].policy, long[0].baseline);
    assert_eq!(long[0].high, long[0].low);
    for row in long.iter().skip(1) {
        for m in 0..4 {
            assert!(row.high[m] >= row.low[m]);
        }
        assert!(row.high[0] > row.low[0]);
    }
}
#[test]
fn one_factor_at_a_time_does_not_mutate_settings() {
    let s = case(7, [0.7, 0.5, 0.6, 0.2]);
    let ends = s.bounds(10, [[0.; 4], [1.; 4]]);
    assert_eq!(ends[0][0], s.path(10, false)[10]);
    assert!(ends[2][0][0] < ends[2][1][0]);
    assert_eq!(ends[3][0][0], ends[3][1][0]);
    assert!(ends[3][0][1] < ends[3][1][1]);
    assert_eq!(s.levers, [0.7, 0.5, 0.6, 0.2]);
}
#[test]
fn added_quality_control_can_offset_drafting_savings() {
    let heavy = case(2, [1., 2., 0.2, 20.]).path(4, true)[4];
    let light = case(2, [1., 2., 0.2, 1.]).path(4, true)[4];
    let baseline = BILLS * 3. * 40.;
    assert!(heavy[0] > baseline && light[0] < baseline);
}

#[test]
fn reported_area_coverage_and_civilian_call_accounting() {
    let known = (1..52)
        .filter(|i| contact_count(12, *i).is_finite())
        .count();
    assert_eq!(known, 43);
    assert!(!contact_count(12, 2).is_finite()); // Alaska is missing, not zero.
    let mut total = 0.;
    for i in 1..52 {
        let count = contact_count(15, i);
        assert!(count > 0.);
        total += count;
        let mut s = case(15, [0.1, 0.5, 200., 0.9]);
        s.region = i;
        let [enrolled, cost, completed, unserved] = s.endpoint(5);
        near(enrolled + unserved, count * 0.1);
        near(cost, enrolled * 200.);
        near(completed, enrolled * 0.9);
    }
    near(contact_count(15, 0), total);
}

#[test]
fn audit_and_appeal_only_correct_existing_errors() {
    let s = case(16, [100000., 1., 1., 1.]);
    let pre = s.path(4, false)[4];
    let post = s.endpoint(4);
    near(pre[0], 34.4);
    near(pre[1], 13525.);
    near(post[1] + post[2], pre[1]);
    near(post[0], 8.6);
}

#[test]
fn target_crosses_at_the_expected_slider_increment() {
    let mut s = case(7, [0.70, 0.55, 0.60, 0.35]);
    s.growth = 0.0061;
    assert!(s.endpoint(10)[0] < 47_000_000.);
    s.levers[0] = 0.71;
    assert!(s.endpoint(10)[0] >= 47_000_000.);
}
