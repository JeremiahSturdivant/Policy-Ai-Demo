"""Run checks on the public evidence snapshot. No network or installs required."""

import argparse
import json
import math
import re
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit

HERE = Path(__file__).resolve().parent
DATA = HERE.parents[1] / "data"
TOPICS = set(range(1, 27)) - {21, 22}
# Deliberate release totals. Guard against a deleted row or an upstream layout change.
SNAPSHOT_ROWS = 5_608
EXTRACTED_ROWS = 5_466


def read_snapshot():
    records = json.loads((DATA / "research.json").read_text())
    sources = json.loads((HERE / "sources.json").read_text())
    ids = {r["id"] for r in json.loads((DATA / "inputs.json").read_text())}
    known_urls = set()
    for name, source in sources.items():
        assert re.fullmatch(r"[\w-]+\.\w+", name)
        assert source["method"] in {"direct", "firecrawl"}
        assert re.fullmatch("[a-f0-9]{64}", source["sha256"])
        url = urlsplit(source["url"])
        assert url.scheme == "https" and url.hostname and url.username is None
        known_urls.add(source["url"])
    values = {}
    topics = set()
    for row in records:
        key = row["id"]
        assert re.fullmatch("[a-z0-9-]+", key) and key not in ids, key
        ids.add(key)
        for field in ("unit", "label", "publisher", "title", "year", "note", "url"):
            assert isinstance(row[field], str) and row[field].strip(), (key, field)
        assert row["url"] in known_urls, key
        assert row["topics"] and set(row["topics"]) <= TOPICS, key
        assert len(row["topics"]) == len(set(row["topics"])), key
        topics.update(row["topics"])
        n = row["value"]
        assert type(n) in (int, float) and math.isfinite(n), key
        assert n >= 0 or key.startswith("cbo-balance-"), key
        if row["unit"] == "%":
            assert n <= 100, key
        values[key] = n
    assert len(values) == SNAPSHOT_ROWS, len(values)
    assert topics == TOPICS
    return records, values


def reconcile(v):
    """Test source-specific identities, allowing for original published rounding."""
    for y in range(1962, 2026):
        difference = v[f"cbo-revenues-{y}"] - v[f"cbo-outlays-{y}"]
        assert abs(difference - v[f"cbo-balance-{y}"]) <= 1_000_000, y
    for y in range(2014, 2026):
        assert v[f"bills-{y}"] == v[f"bills-senate-{y}"] + v[f"bills-house-{y}"]
    for y in range(2019, 2026):
        assert v[f"wire-{y}"] == v[f"wire-fed-{y}"] + v[f"wire-state-{y}"]
    for prefix, key in [
        ("omb-high-", "omb-impact-2024"),
        ("omb-public-", "omb-ai-2024"),
    ]:
        rows = [n for i, n in v.items() if i.startswith(prefix)]
        assert len(rows) == v["omb-agencies-2024"] and sum(rows) == v[key]
    for y in range(2007, 2025):
        if y == 2021:
            continue
        count = sum(
            n for i, n in v.items() if re.fullmatch(f"hud-pit-[a-z][a-z]-{y}", i)
        )
        assert count == v[f"hud-pit-{y}"], y
    assert (
        sum(
            n
            for i, n in v.items()
            if i.startswith("calls-911-") and i != "calls-911-2021"
        )
        == v["calls-911-2021"]
    )
    coverage = Counter()
    for k, n in v.items():
        if k.startswith("988-") and k.endswith("-rate"):
            routed = v[k.replace("-rate", "-routed")]
            answered = v[k.replace("-rate", "-answered")]
            assert 0 <= answered <= routed and routed > 0, k
            assert abs(n - 100 * answered / routed) <= 0.501, k
            coverage[k.split("-")[-2]] += 1
        if k.startswith("snap-error-"):
            over = v[k.replace("snap-error-", "snap-over-")]
            under = v[k.replace("snap-error-", "snap-under-")]
            assert abs(n - over - under) < 0.011, k
    assert len(coverage) == 12 and set(coverage.values()) == {56}
    assert (
        abs(
            v["police-direct-2024"]
            - v["police-current-2024"]
            - v["police-capital-2024"]
        )
        <= 1_000
    )
    assert v["gao-all-2025"] == v["gao-open-2025"] + v["gao-closed-2025"]


def main():
    if not __debug__:
        raise SystemExit(
            "Use regular Python without -O to retain the validation checks."
        )
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--cache", type=Path, help="Also compare source tables in this local directory."
    )
    args = parser.parse_args()
    records, values = read_snapshot()
    reconcile(values)
    publishers = {r["publisher"] for r in records}
    urls = {r["url"] for r in records}
    print(
        f"Checked {len(records):,} observations across {len(TOPICS)} topics, {len(publishers)} publishers and {len(urls)} citations."
    )
    if args.cache:
        from tables import extract

        actual = extract(args.cache, DATA)
        assert len(actual) == EXTRACTED_ROWS, (
            f"Expected {EXTRACTED_ROWS} source rows, got {len(actual)}"
        )
        missing = set(actual) - set(values)
        assert not missing, f"Unexpected source rows: {sorted(missing)[:10]}"
        changed = [k for k, n in actual.items() if values[k] != n]
        assert not changed, f"Changed source values: {changed[:10]}"
        print(
            f"Matched {len(actual):,} published table values. The remaining {len(values) - len(actual)} rows require review against the cited source text or charts."
        )


if __name__ == "__main__":
    main()
