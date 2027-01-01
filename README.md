# CivicLens

CivicLens is a browser-based lab for exploring how assumptions about AI and public programs change projected outcomes. It includes 24 models, 34 historical indicators and 6,969 source and aggregate records. The model library focuses on outcomes such as service access, cost, staff capacity, errors and workload. The two proposed topics about AI sentience and political rights have no defensible empirical input here and are omitted.

## Try it

Open **CivicLens.html** from the release in a modern browser. It contains the application, Rust WebAssembly module, public data, illustration and fonts. It needs no accounts or API keys. Some managed browsers prohibit local HTML or restrict local storage. In that case, serve the static build over HTTP.

1. Choose a model from **Policy library** or the selector in **Scenario controls**. On a phone, choose **Adjust** to reveal the sliders. Select a slider's value to type an exact number.
2. Choose 5, 10 or 20 years. For geographic models, select a location beside **Scenario results**. Changing location restores that area's initial growth assumption. For civilian crisis response, it also scales the default daily capacity to the area's share of reported calls. **Advanced assumptions** controls workload growth, years to half rollout and starting participation for SNAP.
3. Select a result card or choose one of four outcomes above the chart. Hover, touch or use the arrow keys to inspect years. The table provides values at higher precision. **Model & sources** explains each calculation, its inputs and limitations.
4. Try **Targets** with the default U.S. SNAP model. Enter 47000000 people by 2035, select **At least**, and vary AI adoption. With the other defaults unchanged, 87% is the smallest setting on the one-point grid that reaches that level. This demonstrates the model's assumptions and makes no claim about real-world adoption effects.
5. **Save scenario**, change the sliders and open **Saved scenarios** to compare. Comparisons require the same policy and location. The comparison runs at the current horizon and retains its saved end year. Export an HTML report, CSV projections or a shareable scenario. A recipient can paste a link or a scenario code in **Saved scenarios**. A version 2 link includes the selected outcome and comparison settings. Local names and saved records stay in the browser. Downloaded reports and CSVs include the comparison name. Older records open with a notice because revised calculations can change results. Invalid links lead to a recovery screen.
6. **Data explorer** displays observed histories separately from policy projections. Choose a time window, view source tables or download a filtered CSV. Model inputs, initial growth estimates and contextual observations have separate labels. Open a regional input to start the matching local scenario. State-only histories need a location.

## Development

Use Node 24, npm and a stable Rust toolchain with the WebAssembly target. Tested with Node 24.22.3 and Rust 1.100.1. The Rust engine has no third-party crates.

```sh
rustup target add wasm32-unknown-unknown
npm ci
npm run dev
```

The dev server listens on port 3000. It builds the engine first. Rerun `npm run engine` after editing Rust or its data files. The app uses client-side hash routes for the simulator, library and data explorer.

```sh
npm run build
npm run preview
```

A production build creates a standard static site in `dist/` and a separate portable `dist/CivicLens.html`. The preview server uses port 4173. Serve `dist/` with any static host using relative paths. The browser needs WebAssembly and DecompressionStream. No application backend, analytics or third-party network calls are required.

## Validation

```sh
rustup component add clippy rustfmt
npm run check
npm test
npm run test:browser
python3 scripts/research/check.py
```

- `check` runs TypeScript, Rust formatting and Clippy with warnings treated as errors.
- `test` runs native numerical tests, builds production assets and tests the actual WebAssembly module. The boundary sweep covers every policy and all 16 combinations of the four slider endpoints.
- The Playwright suite requires an installed Chromium or Chrome. Set `CHROMIUM_PATH` to the executable when necessary. It starts its own temporary servers, checks both production and dev builds, exercises search, interleaved saves from multiple tabs, invalid and legacy links, targets, comparisons, exports, history and mobile controls, tests 11 viewport widths, runs axe-core checks and asserts the single-file app works without subrequests. These are automated checks, not an accessibility certification.
- The optional Python audit validates the public research snapshot offline. See [data notes](data/README.md) and the [collection and source audit](scripts/research/README.md) for independent verification against publisher files.

## How calculations work

Rust aggregates the historical inputs in [build.rs](build.rs). The Rust runtime calculates annual paths, constrained capacities and backlogs, balances, sensitivity ranges, target searches, historical growth and paired percentiles. The React/TypeScript client handles controls, formatting, charts, persistence and exports.

- The reference year is 2025. Inputs retain their original vintages and nominal dollar amounts. The initial annual growth assumption is the Census 2020–25 population compound growth rate rounded to a hundredth of a percentage point. This proxy scales workloads even for programs with very different demand patterns. Users can replace it with a program-specific assumption.
- Workload scales by `(1 + growth)^t`. The share of the selected intervention deployed in year `t` is `t² / (t² + midpoint²)`. A four-year midpoint reaches 50% of target rollout after four years. A separate baseline keeps that share at zero while preserving the workload and other structural assumptions.
- SNAP estimates the eligible pool from FY 2025 enrollment and an editable participation assumption for that same caseload. The illustrative default is 90% everywhere. The FY 2022 federal eligibility study covers a different population and remains visible as context. Annual spending combines support costs and benefits transferred to households. Human review affects costs while accuracy gains remain unmeasured.
- The FOIA calculation seeds a hypothetical queue at the FY 2025 overdue count and carries work forward as arrivals less completions. The model lacks the request ages needed to estimate the official overdue backlog.
- FAFSA support time counts unaffected filers covered by assistance plus all recovered filings. In the education model, zero instruction hours yield zero training completions. Costs can still apply to offered places.
- The main line uses the settings directly. The shaded range comes from 512 runs with fixed, reproducible random draws. Growth varies by up to 1.2 percentage points and midpoint by up to 55% of its selected value. Each variation is the difference of two independent uniform draws scaled to its range. Each draw is held constant for a whole path. The plotted bounds are the 52nd and 461st sorted results for that year. The Key findings tab uses the same percentiles of the policy change, subtracting the matching baseline within each run. A zero intervention can have a wide range of levels and zero effect. Neither range captures uncertainty about effectiveness.
- Sensitivity checks every step of each policy slider, showing the lowest and highest outcomes and the first setting that gives each. Targets offers a separate set of policy controls for each outcome. For example, the solver holds the sample size fixed in bias audits and keeps the test volume fixed for unresolved bill issues. It checks every legal step and minimizes absolute change while meeting the threshold. A target can be infeasible. Comparisons use full precision before display rounding.
- Projection CSVs include the evidence snapshot, units for levels and differences, annual baseline and policy levels, policy and paired-change percentiles, and a replay code. In a comparison, each difference uses the same year. The two end-year columns identify the evaluation horizon and the original saved horizon.
- The policy calculations are in [src/models.rs](src/models.rs). [ui/catalog.ts](ui/catalog.ts) documents every assumption, unit, intervention, outcome, source and caution. [src/targets.rs](src/targets.rs) implements the discrete search. [src/trends.rs](src/trends.rs) measures growth using elapsed periods, including series with missing years.

## Scope and privacy

The app models AI interventions using public aggregates and editable assumptions. It does not use a live AI service, evaluate people or process individual case records. A modeled result cannot identify a causal effect or substitute for a legal, budgetary, safety or civil rights review. Different models can draw on the same dollars and populations. Avoid adding their outcomes together.

The original Capitol illustration is bundled locally. Third-party software and font notices are included in the built HTML. Epoch AI's notable-model observations are attributed under CC BY 4.0 in the [research notes](scripts/research/README.md).
