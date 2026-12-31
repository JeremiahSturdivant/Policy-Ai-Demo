//! CivicLens computation core. The native tests and the WebAssembly module use
//! exactly the same simulation; the UI only selects, formats and plots outputs.
mod anchors;
mod models;
mod targets;
mod trends;
use models::Ledger;
use std::cell::RefCell;

include!(concat!(env!("OUT_DIR"), "/regions.rs"));

type Metrics = [f64; 4];
const DRAWS: usize = 512;
const MAX_YEARS: usize = 20;
pub const MODELS: [u32; 24] = [
    1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 23, 24, 25, 26,
];

/// 911 total covers the reporting jurisdictions, while the 988 roll-up is
/// 50 states plus DC. An absence in a state 911 row is not a measured zero.
#[no_mangle]
pub extern "C" fn contact_count(id: u32, region: usize) -> f64 {
    if region >= 52 {
        return f64::NAN;
    }
    match (id, region) {
        (12, 0) => anchors::CALLS,
        (12, _) if RESPONSE[region][0] > 0. => RESPONSE[region][0],
        (15, _) => RESPONSE[region][1],
        _ => f64::NAN,
    }
}

#[derive(Clone, Copy, Debug)]
pub struct Scenario {
    pub id: u32,
    pub region: usize,
    pub levers: Metrics,
    pub growth: f64,    // annual change as a fraction
    pub snap_rate: f64, // assumed starting participation for the whole caseload
    pub midpoint: f64,  // years to reach half of target adoption
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Projection {
    pub baseline: Metrics,
    pub policy: Metrics,
    pub low: Metrics,
    pub high: Metrics,
    pub change_low: Metrics,
    pub change_high: Metrics,
}

impl Scenario {
    fn valid(self, years: usize) -> bool {
        MODELS.contains(&self.id)
            && self.region < REGIONS.len()
            && (self.region == 0 || matches!(self.id, 4 | 7 | 10 | 12 | 15))
            && (!matches!(self.id, 12 | 15) || contact_count(self.id, self.region).is_finite())
            && (1..=MAX_YEARS).contains(&years)
            && (-0.1..=0.1).contains(&self.growth)
            && (1.0..=10.0).contains(&self.midpoint)
            && (self.id != 7 || (0.5..=1.0).contains(&self.snap_rate))
            && self.levers.iter().all(|x| x.is_finite() && *x >= 0.)
    }
    fn path(self, years: usize, intervention: bool) -> Vec<Metrics> {
        self.annual(years, intervention).collect()
    }
    fn endpoint(self, years: usize) -> Metrics {
        self.annual(years, true).last().unwrap()
    }
    fn annual(self, years: usize, intervention: bool) -> impl Iterator<Item = Metrics> {
        let mut ledger = Ledger::default();
        let mut workload = 1.;
        (0..=years).map(move |year| {
            let t = year as f64;
            let ramp = if intervention {
                t * t / (t * t + self.midpoint * self.midpoint)
            } else {
                0.
            };
            let result = ledger.apply(
                self.id,
                self.region,
                self.levers,
                workload,
                ramp,
                self.snap_rate,
            );
            workload *= 1. + self.growth;
            result
        })
    }

    /// Reuse the same draws across edits: movement of a line should only
    /// reflect the user's change, never a new shuffle of uncertain inputs.
    pub fn forecast(self, years: usize) -> Vec<Projection> {
        let base = self.path(years, false);
        let target = self.path(years, true);
        let mut samples: Vec<[Vec<f64>; 8]> = (0..=years)
            .map(|_| std::array::from_fn(|_| Vec::with_capacity(DRAWS)))
            .collect();
        let mut seed: u32 = 0x86d1_ce39;
        let mut uniform = || {
            seed ^= seed << 13;
            seed ^= seed >> 17;
            seed ^= seed << 5;
            seed as f64 / u32::MAX as f64
        };
        for _ in 0..DRAWS {
            // Triangular perturbations, centered on the selected scenario.
            let scenario = Scenario {
                growth: self.growth + (uniform() - uniform()) * 0.012,
                midpoint: self.midpoint * (1. + (uniform() - uniform()) * 0.55),
                ..self
            };
            // Compare within each draw, keeping the same growth path for both
            // ledgers. Subtracting two independent percentiles would change the question.
            let paired = scenario
                .annual(years, true)
                .zip(scenario.annual(years, false));
            for (columns, (with, without)) in samples.iter_mut().zip(paired) {
                for m in 0..4 {
                    columns[m].push(with[m]);
                    columns[m + 4].push(with[m] - without[m]);
                }
            }
        }
        samples
            .into_iter()
            .enumerate()
            .map(|(year, mut cols)| {
                let mut result = Projection {
                    baseline: base[year],
                    policy: target[year],
                    ..Projection::default()
                };
                for m in 0..4 {
                    (result.low[m], result.high[m]) = percentiles(&mut cols[m]);
                    (result.change_low[m], result.change_high[m]) = percentiles(&mut cols[m + 4]);
                }
                result
            })
            .collect()
    }
}

fn percentiles(values: &mut [f64]) -> (f64, f64) {
    let lo = DRAWS / 10;
    let (_, lower, tail) = values.select_nth_unstable_by(lo, f64::total_cmp);
    let (_, upper, _) = tail.select_nth_unstable_by(tail.len() - 1 - lo, f64::total_cmp);
    (*lower, *upper)
}

#[no_mangle]
pub extern "C" fn default_growth(region: usize) -> f64 {
    let p = &REGIONS[region.min(REGIONS.len() - 1)];
    (p[5][0] / p[0][0]).powf(0.2) - 1.
}

#[no_mangle]
pub extern "C" fn history() -> *const f64 {
    REGIONS.as_ptr().cast()
}
#[no_mangle]
pub extern "C" fn rates() -> *const f64 {
    RATES.as_ptr().cast()
}

// The WASM client copies this instance-local scratch space on each synchronous
// call. No JS pointers, heap ownership transfer or allocator exports required.
thread_local! { static BUFFER: RefCell<Vec<f64>> = const { RefCell::new(Vec::new()) }; }

#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn simulate(
    id: u32,
    region: usize,
    years: usize,
    growth: f64,
    midpoint: f64,
    a: f64,
    b: f64,
    c: f64,
    d: f64,
    snap_rate: f64,
) -> *const f64 {
    let scenario = Scenario {
        id,
        region,
        growth,
        midpoint,
        snap_rate,
        levers: [a, b, c, d],
    };
    if !scenario.valid(years) {
        return std::ptr::null();
    }
    BUFFER.with(|buffer| {
        let mut out = buffer.borrow_mut();
        out.clear();
        for row in scenario.forecast(years) {
            out.extend(row.baseline);
            out.extend(row.policy);
            out.extend(row.low);
            out.extend(row.high);
            out.extend(row.change_low);
            out.extend(row.change_high);
        }
        out.as_ptr()
    })
}

#[cfg(test)]
mod tests;
