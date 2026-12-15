//! Discrete target search over one control. Do not assume monotonicity:
//! capacity limits, queues and implementation costs can create plateaus.
use crate::{Scenario, BUFFER};

struct Goal {
    indicator: usize,
    lever: usize,
    min: f64,
    step: f64,
    steps: usize,
    threshold: f64,
    at_least: bool,
}

#[derive(Debug)]
struct Solution {
    min: f64,
    max: f64,
    selected: Option<(usize, f64)>,
}

impl Goal {
    fn search(&self, scenario: Scenario, years: usize) -> Solution {
        let mut out = Solution {
            min: f64::INFINITY,
            max: f64::NEG_INFINITY,
            selected: None,
        };
        let mut distance = f64::INFINITY;
        let tolerance = 1e-12 * self.threshold.abs().max(1.);
        for index in 0..=self.steps {
            let mut variant = scenario;
            let x = self.min + index as f64 * self.step;
            variant.levers[self.lever] = x;
            let value = variant.endpoint(years)[self.indicator];
            out.min = out.min.min(value);
            out.max = out.max.max(value);
            let valid = if self.at_least {
                value + tolerance >= self.threshold
            } else {
                value - tolerance <= self.threshold
            };
            let diff = (x - scenario.levers[self.lever]).abs();
            if valid && diff < distance {
                out.selected = Some((index, value));
                distance = diff;
            }
        }
        out
    }
}

#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn seek(
    id: u32,
    region: usize,
    years: usize,
    growth: f64,
    midpoint: f64,
    a: f64,
    b: f64,
    c: f64,
    d: f64,
    indicator: usize,
    lever: usize,
    min: f64,
    step: f64,
    steps: usize,
    threshold: f64,
    at_least: bool,
) -> *const f64 {
    let scenario = Scenario {
        id,
        region,
        growth,
        midpoint,
        levers: [a, b, c, d],
    };
    if !scenario.valid(years)
        || indicator >= 4
        || lever >= 4
        || steps > 100_000
        || !threshold.is_finite()
        || !min.is_finite()
        || !step.is_finite()
        || step <= 0.
    {
        return std::ptr::null();
    }
    let goal = Goal {
        indicator,
        lever,
        min,
        step,
        steps,
        threshold,
        at_least,
    };
    let result = goal.search(scenario, years);
    BUFFER.with(|buf| {
        let mut dest = buf.borrow_mut();
        dest.clear();
        dest.extend([result.min, result.max]);
        match result.selected {
            Some((idx, value)) => dest.extend([idx as f64, value]),
            None => dest.extend([-1., 0.]),
        }
        dest.as_ptr()
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn smallest_feasible_edit_including_an_exact_boundary() {
        let scenario = Scenario {
            id: 7,
            region: 0,
            growth: 0.,
            midpoint: 4.,
            levers: [0.2, 0.3, 1., 0.],
        };
        let mut goal = Goal {
            indicator: 2,
            lever: 0,
            min: 0.,
            step: 0.01,
            steps: 100,
            threshold: 91.,
            at_least: true,
        };
        let result = goal.search(scenario, 4);
        assert_eq!(result.selected.unwrap().0, 50);
        assert!((result.min - 88.).abs() < 1e-8);
        assert!((result.max - 94.).abs() < 1e-8);
        goal.at_least = false;
        assert_eq!(goal.search(scenario, 4).selected.unwrap().0, 20);
        goal.threshold = 87.;
        assert!(goal.search(scenario, 4).selected.is_none());
    }
    #[test]
    fn handles_a_binding_ceiling() {
        let scenario = Scenario {
            id: 12,
            region: 0,
            growth: 0.,
            midpoint: 2.,
            levers: [0.2, 1., 50000., 0.],
        };
        let mut goal = Goal {
            indicator: 0,
            lever: 2,
            min: 0.,
            step: 1000.,
            steps: 100,
            threshold: 365000.,
            at_least: false,
        };
        assert_eq!(goal.search(scenario, 10).selected.unwrap().0, 1);
        goal.indicator = 2;
        goal.at_least = true;
        goal.threshold = 1.;
        assert!(goal.search(scenario, 10).selected.is_none());
    }
}
