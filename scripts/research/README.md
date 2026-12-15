# Public evidence audit

The December 2026 snapshot in [research.json](../../data/research.json) contains 5,608 observations from 22 publishers and 68 distinct cited URLs. Every row has a stable ID, label, value, unit, observation period, publisher, document title, URL, scope note and topic numbers. The [model inputs](../../data/inputs.json), population, participation and monthly SNAP extracts are separate. The simulator's [catalog](../../ui/catalog.ts) identifies the specific observations used in each calculation. The remaining evidence provides context. These measurements do not establish the effects of adopting AI.

## Verify the snapshot

Run the following command in the repository root. It uses the Python 3 standard library and works offline.

```sh
python3 scripts/research/check.py
```

The checks cover unique IDs across both JSON files, URLs, valid units and topic numbers, completeness, fiscal balances, House and Senate bill totals, agency and HUD sums, reported 911 volume, monthly 988 percentages, SNAP component rounding and police capital versus current spending.

## Recheck the original tables

The optional collection tools require Python 3.11 or newer, curl, and Poppler's `pdftotext`. The commands use a disposable directory and leave the app's data unchanged.

```sh
cache=$(mktemp -d)
python3 -m venv "$cache/venv"
"$cache/venv/bin/python" -m pip install lxml==6.1.1 openpyxl==3.1.5 pyxlsb==1.0.10
python3 scripts/research/collect.py "$cache"
"$cache/venv/bin/python" -B scripts/research/check.py --cache "$cache"
```

[collect.py](collect.py) visits only the public URLs in [sources.json](sources.json). It respects source crawl delays, skips existing files, caps response size, stops on HTTP 429 and checks SHA-256 hashes against the original retrieval. Annual reports can be replaced and some web pages change metadata frequently. Review hash differences before using fresh readings. The hashes identify a retrieval, and a hash change alone cannot establish a change to a published value. To check an individual source use, for example, `python3 scripts/research/collect.py "$cache" --only leg2025.pdf`.

Firecrawl Search helped locate public reports. Firecrawl's keyless v2 Scrape endpoint retrieved Markdown for GAO's AI inventory findings, the Urban Institute police budget backgrounder, Federal Student Aid's application totals, the Senate session index and the National 911 Annual Report. To repeat those five requests separately, run the following command. It submits only the five published URLs and a Markdown format request. No account or API key is needed within the free quota.

```sh
python3 scripts/research/collect.py "$cache" --firecrawl
```

Direct retrieval and source parsing continued after the Firecrawl keyless quota was reached. The app itself makes no Firecrawl requests. Markdown hashes refer to the returned text. Direct source hashes refer to the downloaded files. The manifest includes source files used for verification, such as BLS series definitions and the Epoch data CSV, along with the cited pages.

[tables.py](tables.py) extracts 5,466 observations for comparison. It reads HTML tables with lxml, PDFs with Poppler, XLSX workbooks with openpyxl, a binary XLSB workbook with pyxlsb, and delimited BLS and Epoch data with Python's CSV reader. The remaining 142 observations were read from the cited publications, including the Justice Department's FOIA charts, the NYC Civilian Complaint Review Board's Figure 1, and narrative survey findings. Check these by following the row's URL and scope note. The numerical simulation runs in Rust. Collection scripts perform data preparation and source checks only.

## Interpretation and coverage

- Congress covers the 2014–25 sessions, with separate chamber counts. An introduced bill and a passed measure describe different events. A bill enacted in one session may have been introduced in an earlier one.
- CBO tables cover fiscal years 1962–2025. Dollar values use nominal dollars converted from billions. Negative balances indicate deficits. The February 2026 CBO series differs slightly from Treasury's September 2024 statement. Each release keeps its own published values.
- The Census Bureau's 2024 First Look estimates use thousands of dollars, converted here to dollars. Local spending is sample-based. Capital outlays include facilities. Neither capital outlays nor the complement of current spending measures militarization directly.
- OMB's 41-agency summary covers 2,133 publicly reported AI uses. The raw inventory CSV from the same repository omitted several agencies, so the audit uses the published summary. GAO's 11-agency figures have narrower coverage.
- USDA payment error rates cover FY 2022–25. Overpayments and underpayments can include unintentional errors. Published rounded components can differ from totals. FY 2024 recertification repeats five identical state/rate pairs. Each pair appears once in the extract.
- The 2021 National 911 Annual Report includes 45 reporting jurisdictions for incoming calls. Unknown or missing responses stay absent. The 2025 988 data cover 56 reporting jurisdictions, with one row per metric and month. Only local-subnetwork routed calls, answered calls and published answer rates appear. Neither series identifies crisis eligibility or the effect of alternate routing.
- HUD counts reflect a single night per year from 2007 to 2024. The extract omits 2021 because of disrupted unsheltered counts and preserves missing geographic reports. These are point-in-time totals and cannot measure annual inflows or prevention effects.
- BLS nonfarm business annual indexes use period Q05 and 2017 = 100. Labor share is an index. The three Q4 2025 observations are distinct from annual averages. Employment figures from BLS occupational case studies are base-year observations. Broad and detailed occupations overlap.
- Child safety observations cover aggregate CyberTipline volumes only. No user-submitted content, individuals, or individual case records appear in the dataset.
- Epoch AI, [Data on AI models](https://epoch.ai/data/ai-models), December 2026 snapshot. Used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We grouped the notable models CSV by publication year for 2010–25 and counted each sector once per model. Sectors can overlap and participation does not imply ownership. Selection criteria and subsequent updates can affect these counts.
