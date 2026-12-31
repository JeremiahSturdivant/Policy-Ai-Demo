# Public data and provenance

The browser has a fixed snapshot with 6,969 searchable records from 24 publishers. It uses public aggregates only. The simulator and charts work without contacting a provider. Each exported source row includes the publisher, period, unit, source link and coverage notes. Use the newest source appropriate to the question and keep each observation's vintage when comparing results.

| Input | Contents | Main use |
| --- | --- | --- |
| [research.json](research.json) | 5,608 observations on legislation, FOIA, AI, budgets, policing, crisis services, education, work and public programs | Reference figures, contextual evidence and historical charts |
| [inputs.json](inputs.json) | 13 additional source readings | National starting values, benchmark rates and supporting citations |
| [snap.csv](snap.csv) | 3,744 raw monthly rows, 52 geographies × 6 years × 12 months | Caseloads, households, benefit dollars |
| [population.csv](population.csv) | 312 Census population estimates | Starting populations and local growth |
| [participation.csv](participation.csv) | 52 published SNAP participation rates and lower and upper bounds | Historical federal eligibility context |
| [response.csv](response.csv) | State 911 counts and monthly 988 cells selected from the research snapshot | Region-specific response and preventive service scales |

Rust compiles regional aggregates. The data explorer adds 1,348 rows to the 5,621 listed JSON observations. These are 1,245 annual population and SNAP rows after excluding three national duplicates, 51 additional state or district participation rates, and 52 annual 988 aggregates. Aggregate rows overlap underlying data. The count of records should never be interpreted as independent studies. The temporal charts use 34 selected series. Many other observations are context for interpreting the assumptions.

## Primary extracts

- [USDA SNAP monthly archive](https://www.fns.usda.gov/sites/default/files/resource-files/snap-zip-fy69tocurrent-11.zip), workbooks FY20 to FY25. Each workbook covers October through September. The source includes households, people and dollars. Rust checks all twelve months, averages household and person counts, and sums payments. The published negative adjustment for Wyoming in August 2022 is retained. The U.S. summary is its own source row and can include areas outside the 50 states and D.C.
- [USDA SNAP annual summary](https://www.fns.usda.gov/sites/default/files/resource-files/snap-annualsummary-11.pdf), FY 2025, all other costs, in millions. The state support budget is allocated by caseload. The model does not have observed state administrative budgets.
- [USDA Reaching Those in Need](https://www.fns.usda.gov/sites/default/files/resource-files/ear-snap-Reaching-Those-in-Need-2022.pdf), pages 2–4, FY 2022. Federal criteria exclude people eligible solely under state rules. The study caps high estimates at 100%, which can still leave people unserved. Rates and their published 90% intervals appear as context only. SNAP automation uses a separate editable assumption for the whole caseload (default 90%, range 50–100%).
- [Census Vintage 2025](https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/state/totals/NST-EST2025-ALLDATA.csv), national plus 50 states and D.C., July 1 estimates for 2020–25. State and district order is shared across the CSV files.
- [Gender Shades](https://proceedings.mlr.press/v81/buolamwini18a/buolamwini18a.pdf) by Joy Buolamwini and Timnit Gebru, Table 4, IBM error rates for the four intersecting groups. The model applies published aggregate rates to an equal-sized standardized sample per group. This illustrates a historical benchmark under the paper's binary definitions. It makes no claims about today’s classifier performance or government deployment.
- The 911 total covers 45 reporting jurisdictions, including Guam and Puerto Rico. The state selector covers the 43 reported locations with matching state or D.C. population series. Absent states are unavailable. The 988 roll-up totals the local-subnetwork calls answered in the 50 states and D.C. in calendar year 2025. Monthly source records for all 56 reported jurisdictions remain in the explorer. Calls can be repeated contacts.
- Individual citations in the JSON identify Treasury, GAO, FSA, BLS, NCMEC and other publishers. The model uses CBO's FY 2025 annual outlay total. Treasury's FY 2024 release is separate contextual data. Dollar figures retain the source's price year.

## Verification and refresh

See [public evidence audit](../scripts/research/README.md) for the Firecrawl retrieval, direct publisher downloads, table parsing, checksums, coverage and licensing. Checking the supplied snapshot needs only Python 3. Re-extraction is optional and can be performed independently of the application.

The additional workbook extraction requires Python 3 with openpyxl. In a disposable copy, run `python3 scripts/extract_inputs.py` from the repository root to fetch USDA and Census files. To use a local retrieval directory, pass the directory containing `snap.zip` and `us2025.csv` as the first argument. This replaces `snap.csv` and `population.csv` in that copy. Compare with the supplied exports before accepting revised source data. The participation estimates were transcribed from USDA's PDF with the printed table used to check ambiguous text extraction.

`node scripts/inputs.mjs` checks each selected model anchor and response cell against the frozen JSON. `node scripts/inputs.mjs --write` regenerates `src/anchors.rs` and `data/response.csv` after an intentional refresh. Reconcile changed figures with citations, test expectations and scope notes. Update the evidence snapshot in `ui/exports.ts` for a new release. Run `npm test` and `npm run test:browser` before distributing the new build.

## Additional download checksums

These SHA-256 values describe the retrieved versions. Agencies occasionally replace workbooks and move their URLs. If a URL changes, verify the source and vintage using the linked publication index.

| File | SHA-256 |
| --- | --- |
| USDA monthly ZIP | `3feaab40ff04c232351fb5cd4f74378cd071c061f87c5e71e4c2e0b1f601a611` |
| USDA annual PDF | `0a93a93e9edda1d7395f8a19c5b7a4d3657eabe5d92d4a6bca060a8666d5592e` |
| USDA participation PDF | `2aec9d73abbd31d99ba68a68815633340dc8d3b6bbae63613ab4694b5dd7301a` |
| Census CSV | `92188e29cb0a67dcf95afa7d6c47359409782f086478b70ea4128eb70e223ca9` |
| Gender Shades PDF | `e9e6d944715d14b03c383b1e1e2f4f7aa7ffaa9bd610708bd06645f03c64e7fa` |
