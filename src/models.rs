//! Each function is a resource ledger, not a learned causal model.
//! A..D use fractions for percentages and natural units for other sliders.
//! Source identifiers and complete slider definitions live in ui/catalog.ts.
use crate::{Metrics, REGIONS};

use crate::anchors::*;

pub struct Ledger {
    waiting: f64,
    first: bool,
}

impl Default for Ledger {
    fn default() -> Self {
        Self {
            waiting: PENDING,
            first: true,
        }
    }
}

impl Ledger {
    /// n is the workload index. r is the fraction of selected interventions
    /// deployed. The no-change comparator runs this same code with r = 0.
    pub fn apply(
        &mut self,
        id: u32,
        state: usize,
        [a, b, c, d]: Metrics,
        n: f64,
        r: f64,
        snap_rate: f64,
    ) -> Metrics {
        let cases = USE_CASES * n;
        let population = REGIONS[state][5][0] * n;
        let bills = BILLS * n;
        let assisted = a * r;
        let outputs = match id {
            1 => {
                let screened = OUTLAYS * n * assisted;
                let disputed = screened * b;
                let settled = disputed * c;
                let cut = settled * d;
                [OUTLAYS * n - cut, settled, cut, disputed - settled]
            }
            2 => {
                let texts = bills * (1. + b);
                let edited = texts * assisted;
                let review = edited * d;
                // One 40-hour staff week per text is a scenario convention.
                let saved = edited * 40. * c;
                [texts * 40. - saved + review, edited, review, saved]
            }
            3 => {
                let tested = bills * assisted;
                let simulations = tested * b;
                let issues = simulations * c;
                [tested, simulations, issues * d, issues * (1. - d)]
            }
            4 => {
                let exposed = REGIONS[state][5][2] * n * a;
                let losses = exposed * b;
                let protected = losses * c * r * d;
                let lost = losses - protected;
                [
                    lost,
                    protected,
                    lost * REGIONS[state][5][3] / REGIONS[state][5][2],
                    exposed - losses + protected,
                ]
            }
            5 => {
                // A hypothetical work queue seeded at the overdue count.
                // There are no request ages to estimate a statutory backlog.
                let capacity = FOIA_OUT * n * (1. + assisted * (b - c * d));
                let available = self.waiting + FOIA_IN * n;
                let done = if self.first {
                    FOIA_OUT
                } else {
                    capacity.min(available)
                };
                if !self.first {
                    self.waiting = available - done;
                }
                [
                    self.waiting,
                    done,
                    365. * self.waiting / capacity,
                    FOIA_COST * n / done,
                ]
            }
            6 => {
                let requests = FOIA_IN * n;
                let duplicate = requests * a;
                let removed = duplicate * b * r * (1. - c);
                let hours = removed * d / 60.;
                [
                    duplicate - removed,
                    hours,
                    removed,
                    (duplicate - removed) * d / 60.,
                ]
            }
            7 => {
                let [_, _, people, benefits] = REGIONS[state][5];
                // Model participation for the entire caseload. The historical USDA
                // rate covers a different population and is context only.
                let eligible = people * n / snap_rate;
                // Outreach closes a chosen share of the unserved pool. Savings
                // apply only to the automatable half of the support budget.
                let reached = people * n + (eligible - people * n) * assisted * c;
                let other = SNAP_OTHER * (reached / REGIONS[0][5][2]);
                let savings = 0.5 * assisted * (b - 0.20 * d);
                [
                    reached,
                    other * (1. - savings),
                    100. * (snap_rate + (1. - snap_rate) * assisted * c),
                    benefits * reached / people,
                ]
            }
            8 => {
                // A historical stress test using GAO's 9% submission drop for
                // first-time filers, applied only to the specified cohort.
                let pool = FAFSA * n * a;
                let stalled = pool * FAFSA_DROP / 100.;
                let coverage = b * r;
                let recovered = stalled * coverage * c;
                let unaffected = FAFSA * n - stalled;
                // Recovered filers have already been selected for assistance.
                let assisted_forms = unaffected * coverage + recovered;
                [
                    unaffected + recovered,
                    stalled - recovered,
                    recovered,
                    assisted_forms * d / 60.,
                ]
            }
            9 => {
                let audited = OUTLAYS * n * assisted;
                let flagged = audited * b;
                let verified = flagged * c;
                [audited, verified, verified * d, flagged - verified]
            }
            10 => {
                let users = population * assisted;
                let answers = users * b;
                [users, answers * c, answers * d, answers * (1. - d)]
            }
            11 => {
                // Use reported capital outlays. It includes buildings
                // and other capital. Only the user-selected subset is in scope.
                let capital = CAPITAL * n;
                let reviewed = capital * assisted;
                let redirected = reviewed * b * c;
                [
                    capital - redirected,
                    redirected * d,
                    redirected * (1. - d),
                    reviewed,
                ]
            }
            12 => {
                let eligible = crate::contact_count(id, state) * n * a;
                let referred = eligible * b * r;
                let accepted = referred.min(c * 365.);
                let resolved = accepted * (1. - d);
                [
                    resolved,
                    eligible - resolved,
                    accepted * d,
                    referred - accepted,
                ]
            }
            13 => {
                let filings = COMPLAINTS * n; // NYC CCRB, 2025, within jurisdiction
                let files = filings * assisted;
                let reviewed = files.min(c * 12. * (1. + b * r));
                [reviewed, filings - reviewed, reviewed * d, files - reviewed]
            }
            14 => {
                // Split sequentially. No dollar can be allocated twice.
                let transfer = POLICE * n * assisted * d;
                let housing = transfer * b;
                let care = (transfer - housing) * c;
                let other = transfer - housing - care;
                [POLICE * n - transfer, housing, care, other]
            }
            15 => {
                let eligible = crate::contact_count(id, state) * n * a;
                let enrolled = eligible * b * r;
                [enrolled, enrolled * c, enrolled * d, eligible - enrolled]
            }
            16 => {
                // Replay a published historical benchmark in four equal groups.
                // The two corrections act sequentially so they never count a
                // single error twice. DF and LM are the observed extremes.
                let size = a * n;
                let errors = size * (DF + DM + LF + LM) / 400.;
                let unresolved = (1. - b * r * c) * (1. - d * r);
                [
                    (DF - LM) * unresolved,
                    errors * unresolved,
                    errors * (1. - unresolved),
                    size * b * r,
                ]
            }
            17 => {
                let disclosed = cases * assisted;
                let consulted = disclosed * b;
                let comments = consulted * c;
                [disclosed, consulted, comments * d, comments * (1. - d)]
            }
            18 => {
                let budget = a * 1_000_000. * r;
                let staff = budget * b / c;
                let reviews = cases.min(staff * 1600. / d);
                [reviews, cases - reviews, staff, budget]
            }
            19 => {
                let shared = cases * a;
                let separated = shared * b * r;
                let copies = separated * c;
                [shared - separated, separated, copies, copies * d]
            }
            20 => {
                // Compare ownership for a specified portfolio of generative AI
                // deployments. No observed ownership mix is presumed.
                let portfolio = GENERATIVE * n;
                let public = portfolio * assisted;
                let private = portfolio - public;
                [public, private, public * c + private * b, public * d]
            }
            23 => {
                // This is an aggregate data minimization calculation only.
                let retained = CONTACTS * n * a;
                let removed = retained * b * r;
                let remaining = retained - removed;
                let predictions = remaining * c;
                [
                    remaining,
                    removed,
                    predictions * (1. - d * r),
                    predictions * d * r,
                ]
            }
            24 => {
                // Aggregate queue volumes only. Nothing in this program reads
                // content, makes a classification, or sends a referral.
                let volume = REPORTS * n;
                let sorted = volume * assisted;
                let priority = sorted * b;
                let sampled = (sorted - priority) * c;
                let manual = volume - sorted + priority + sampled;
                [manual, priority, manual * d / 60., volume - manual]
            }
            25 => {
                // Pew's teen survey is translated to a transparent reference
                // cohort, not extrapolated to all grades or the whole country.
                let teens = 100_000. * n;
                let users = teens * TEENS / 100.;
                let supported = users * assisted;
                // Zero hours means no instruction. Offering a place can still cost money.
                let trained = if d > 0. { supported * b } else { 0. };
                [trained, users - trained, supported * c, supported * d]
            }
            26 => {
                let value = WORKERS * n * assisted * b;
                let returned = value * c;
                [
                    returned,
                    returned * d / (WORKERS * n * 0.5),
                    returned * (1. - d) / (WORKERS * n * 0.5),
                    value - returned,
                ]
            }
            _ => unreachable!(),
        };
        self.first = false;
        outputs
    }
}
