"""Re-extract public table cells and check layouts. No simulation code is run here."""

import csv
import re
import subprocess
from collections import Counter

from lxml import html
from openpyxl import load_workbook
from pyxlsb import open_workbook


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def extract(cache, data):
    observations = {}

    def add(key, value):
        if key in observations:
            raise ValueError(f"Duplicate observation {key}")
        observations[key] = value

    def pdf(key):
        return subprocess.check_output(
            ["pdftotext", "-layout", str(cache / (key + ".pdf")), "-"], text=True
        )

    def document(key):
        return html.fromstring((cache / (key + ".html")).read_bytes())

    def rows(table):
        return [
            [cell.text_content().strip() for cell in row.xpath("./th|./td")]
            for row in table.xpath(".//tr")
        ]

    # House and Senate columns remain separate for measures that can pass both.
    for y in range(2014, 2026):
        text = pdf(f"leg{y}").replace(",", "").replace("*", "")
        assert str(y) in text[:1500]
        for k, heading in {
            "bills": "Bills",
            "sess": "Days in session",
            "passed": "Measures passed total",
            "reported": "Measures reported total",
            "introduced": "Measures introduced total",
            "enacted": "Public bills enacted into law",
        }.items():
            match = re.search(
                r"(?m)^\s*" + heading + r"\s*\.{2,}\s*(\d+)\s+(\d+)", text
            )
            assert match, (y, heading)
            senate, house = map(int, match.groups())
            add(f"{k}-senate-{y}", senate)
            add(f"{k}-house-{y}", house)
            if k == "bills":
                add(f"bills-{y}", senate + house)

    # The OMB summary covers more agencies than the associated raw CSV.
    inventory = next(
        t
        for t in document("inventory").xpath("//table")
        if "Agency Name" in t.text_content()
    )
    agencies = rows(inventory)
    assert agencies[-1][0] == "Total" and len(agencies) == 43
    add("omb-agencies-2024", len(agencies) - 2)
    add("omb-ai-2024", int(agencies[-1][1].replace(",", "")))
    add("omb-impact-2024", int(agencies[-1][2].replace(",", "")))
    for agency, total, impact in agencies[1:-1]:
        name = slug(agency)
        add(f"omb-public-{name}-2024", int(total))
        add(f"omb-high-{name}-2024", int(impact))

    # Only organization categories and publication years enter this aggregate.
    categories = ("Industry", "Academia", "Government", "Research collective")
    counts = Counter()
    with (cache / "epochdb.csv").open(encoding="utf-8-sig") as f:
        for item in csv.DictReader(f):
            year = item["Publication date"][:4]
            if not year.isdigit() or not 2010 <= int(year) <= 2025:
                continue
            counts[year, "all"] += 1
            for group in {
                g.strip() for g in item["Organization categorization"].split(",")
            }:
                if group:
                    assert group in categories, group
                    counts[year, group] += 1
    for y in range(2010, 2026):
        for group in (*categories, "all"):
            add(f"epoch-{slug(group)}-{y}", counts[str(y), group])

    # Each wiretap annual report states these totals together.
    for year in range(2019, 2026):
        text = document("wire" + str(year % 100)).text_content()
        match = re.search(
            r"A total of ([0-9,]+) wiretaps were reported as authorized in (\d{4}), "
            r"with ([0-9,]+) authorized by federal judges and ([0-9,]+) authorized by state judges",
            text,
        )
        assert match, year
        total, y, federal, state = [int(s.replace(",", "")) for s in match.groups()]
        assert y == year and total == federal + state
        add(f"wire-{y}", total)
        add(f"wire-fed-{y}", federal)
        add(f"wire-state-{y}", state)

    # Preserve the release's nominal dollar values, published in billions and thousands respectively.
    book = load_workbook(cache / "fiscal.xlsx", read_only=True, data_only=True)
    for key, columns in {
        "1.": {1: "revenues", 2: "outlays", 6: "balance", 7: "debt"},
        "1a.": {2: "outlays-share", 7: "debt-share"},
        "3.": {1: "discretionary", 4: "interest"},
        "5.": {
            1: "social-security",
            3: "medicaid",
            4: "income-security",
            9: "mandatory",
        },
    }.items():
        sheet = next(s for s in book.worksheets if s.title.startswith(key))
        sample = [r for r in sheet.values if type(r[0]) is int]
        assert [row[0] for row in sample] == list(range(1962, 2026))
        for row in sample:
            for col, k in columns.items():
                value = row[col] if key == "1a." else round(row[col] * 1_000_000_000)
                add(f"cbo-{k}-{row[0]}", value)
    book.close()
    book = load_workbook(cache / "finance.xlsx", read_only=True, data_only=True)
    finance = {row[0]: row for row in book.worksheets[0].values if type(row[0]) is int}
    for code, name in {
        100: "education",
        103: "higher-ed",
        106: "schools",
        113: "libraries",
        116: "welfare",
        119: "hospitals",
        122: "health",
        125: "social-admin",
        143: "police",
        149: "correction",
        161: "housing",
        170: "financial-admin",
        173: "judicial",
        179: "other-admin",
    }.items():
        for offset, component in enumerate(("direct", "current", "capital")):
            row = finance[code + offset]
            if offset:
                assert row[1].strip().lower() == (
                    "current operations" if offset == 1 else "capital outlay"
                )
            for col, suffix in [(2, ""), (4, "-state"), (6, "-local")]:
                if row[col] != ".":
                    add(f"{name}-{component}{suffix}-2024", row[col] * 1000)
    book.close()

    # BLS annual period Q05 is the published annual average. Keep the original 2017 index base.
    with (cache / "bls-id.txt").open() as f:
        for row in csv.reader(f, delimiter="\t"):
            if len(row) < 4:
                continue
            series, y, quarter, n = [c.strip() for c in row[:4]]
            if series not in ("PRS85006093", "PRS85006153", "PRS85006173"):
                continue
            if quarter == "Q05" and 1947 <= int(y) <= 2025:
                add(f"bls-{series[-3:]}-{y}", float(n))
            if (y, quarter) == ("2025", "Q04"):
                add(f"bls-{series[-3:]}-2025q4", float(n))
    for i, table in enumerate(document("work").xpath("//table")):
        for row in rows(table)[1:]:
            if len(row) != 6 or (i and row[1] == "00-0000"):
                continue
            assert re.fullmatch(r"\d\d-\d{4}", row[1])
            add(f"jobs-{row[1]}-2023", round(float(row[2].replace(",", "")) * 1000))

    # Same geography order as the simulator, plus the five territories reporting 988 data.
    region_codes = [
        "AL",
        "AK",
        "AZ",
        "AR",
        "CA",
        "CO",
        "CT",
        "DE",
        "DC",
        "FL",
        "GA",
        "HI",
        "ID",
        "IL",
        "IN",
        "IA",
        "KS",
        "KY",
        "LA",
        "ME",
        "MD",
        "MA",
        "MI",
        "MN",
        "MS",
        "MO",
        "MT",
        "NE",
        "NV",
        "NH",
        "NJ",
        "NM",
        "NY",
        "NC",
        "ND",
        "OH",
        "OK",
        "OR",
        "PA",
        "RI",
        "SC",
        "SD",
        "TN",
        "TX",
        "UT",
        "VT",
        "VA",
        "WA",
        "WV",
        "WI",
        "WY",
    ]
    state_names = [
        line.split(",")[0]
        for line in (data / "population.csv").read_text().splitlines()[2:]
    ]
    assert len(state_names) == len(region_codes) == 51 and state_names == sorted(
        state_names
    )
    region = dict(zip(region_codes, state_names))
    region.update(
        {
            "AS": "American Samoa",
            "GU": "Guam",
            "MP": "Northern Mariana Islands",
            "PR": "Puerto Rico",
            "VI": "U.S. Virgin Islands",
        }
    )
    apt_areas = set(state_names) | {"Guam", "U.S. Virgin Islands"}
    for y in range(2022, 2026):
        for kind in ("snap", "rpt"):
            if kind == "rpt" and y < 2024:
                continue
            rates = {}
            table = document(kind + str(y)).xpath("//table")[0]
            for state, n in rows(table)[1:]:
                if state == "Virgin Islands":
                    state = "U.S. Virgin Islands"
                # Five identical state/rate pairs are repeated in the FY24 recertification table.
                assert state not in rates or rates[state] == float(n)
                rates[state] = float(n)
            assert rates.keys() == apt_areas
            for state, rate in rates.items():
                add(f"apt-{kind}-{slug(state)}-{y}", rate)
        area_names = {n.upper().replace("U.S. VIRGIN", "VIRGIN"): n for n in apt_areas}
        vals = re.findall(
            r"(?m)^[ ]*([A-Z .\-]+?)\s+([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)\s*$",
            pdf(f"per{y}"),
        )
        assert len(vals) == 54
        for state, over, under, total in vals:
            suffix = (
                ""
                if state in ("NATIONAL", "UNITED STATES")
                else slug(area_names[state.strip()]) + "-"
            )
            for k, v in (("over", over), ("under", under), ("error", total)):
                add(f"snap-{k}-{suffix}{y}", float(v))

    calls_page = next(
        page
        for page in pdf("calls").split("\f")
        if "4,503,055" in page and "213,652,929" in page
    )
    for line in calls_page.split("State Response Summary")[0].splitlines():
        cells = re.split(r"\s{2,}", line.strip())
        if len(cells) == 4:
            for name, value in zip(cells[::2], cells[1::2]):
                if re.fullmatch("[0-9,]+", value):
                    assert name in region.values()
                    add(f"calls-911-{slug(name)}-2021", int(value.replace(",", "")))
    add(
        "calls-911-2021",
        int(re.search(r"(?m)^Calls\s+([\d,]+)", calls_page)[1].replace(",", "")),
    )

    for j, month in enumerate(
        [
            "Jan",
            "Feb",
            "Mar",
            "Apr",
            "May",
            "Jun",
            "Jul",
            "Aug",
            "Sep",
            "Oct",
            "Nov",
            "Dec",
        ],
        1,
    ):
        text = pdf(f"lifeline{month}2025")
        assert month in text.splitlines()[0] and "2025" in text.splitlines()[0]
        block = re.findall(
            r"(?m)^\s*([A-Z]{2})\s+([0-9,]+)\s+([0-9,]+)\s+([0-9]+)%", text
        )
        assert len(block) == 56 and {a for a, *_ in block} == region.keys()
        for area, routed, answered, rate in block:
            for k, v in [("routed", routed), ("answered", answered), ("rate", rate)]:
                add(f"988-{area.lower()}-2025-{j:02}-{k}", int(v.replace(",", "")))

    with open_workbook(str(cache / "hudstate.xlsb")) as book:
        for y in range(2007, 2025):
            if y == 2021:
                continue  # disrupted count
            with book.get_sheet(str(y)) as sheet:
                it = sheet.rows()
                assert next(it)[2].v == "Overall Homeless"
                for row in it:
                    name, value = row[0].v, row[2].v
                    if type(value) is not float:
                        continue
                    assert (
                        value.is_integer()
                        and value >= 0
                        and (name in region or name == "Total")
                    )
                    code = "" if name == "Total" else name.lower() + "-"
                    add(f"hud-pit-{code}{y}", int(value))
    return observations
