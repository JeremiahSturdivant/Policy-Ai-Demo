import { regions, stateCodes, contactCount, historyRows, participation } from "./engine";
import inputs from "../data/inputs.json";
import gzipUrl from "../target/evidence.bin?url";
import { pretty } from "./format";
import type { Policy } from "./catalog";
export type Datum = {
  id: string;
  label: string;
  value: number;
  unit: string;
  year: string;
  publisher: string;
  title: string;
  url: string;
  note: string;
  topics: number[];
};
export const evidence: Datum[] = [...inputs];
export const seriesMap = new Map(evidence.map((row) => [row.id, row]));
export async function loadEvidence() {
  const bytes = await (await fetch(gzipUrl)).arrayBuffer();
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  const data: Datum[] = await new Response(stream).json();
  for (const d of data) {
    evidence.push(d);
    seriesMap.set(d.id, d);
  }
}
export function regionalId(key: string, i: number) {
  if (!i) return key;
  if (key === "calls-911-2021")
    return "calls-911-" + regions[i].toLowerCase().replaceAll(" ", "-") + "-2021";
  return ["census-us", "snap-cases", "snap-rate", "snap-benefits", "988-answered"].includes(key)
    ? key + "-" + stateCodes[i]
    : key;
}
export function references(p: Policy, i = 0) {
  return [...new Set([...p.sources, "census-us"])].map((k) => seriesMap.get(regionalId(k, i))!);
}
export function addRegionalData() {
  const append = (row: Datum) => {
    if (seriesMap.has(row.id)) throw Error("Duplicate indicator " + row.id);
    seriesMap.set(row.id, row);
    evidence.push(row);
  };
  regions.forEach((name, index) => {
    const code = stateCodes[index];
    append({
      id: regionalId("988-answered", index),
      label: name + " · 988 in-state calls answered",
      value: contactCount(15, index),
      year: "2025",
      unit: "calls",
      publisher: "988 Suicide & Crisis Lifeline",
      url: seriesMap.get("988-al-2025-12-answered")!.url,
      title: "In-state performance · 2025 monthly reports",
      note: "Sum of January through December local-subnetwork answers. The U.S. value covers the 50 states and D.C. The link opens the December report. Each monthly source is available under Historical trends.",
      topics: [12, 15],
    });
    if (index) {
      const interval = participation(index);
      append({
        ...seriesMap.get("snap-rate")!,
        id: regionalId("snap-rate", index),
        label: name + " · SNAP participation rate",
        value: interval[1],
        note:
          "Page 2, all eligible people. Published 90% interval of " +
          pretty(interval[0], 1) +
          "–" +
          pretty(interval[2], 1) +
          "%.",
      });
    }
    for (const row of historyRows(index)) {
      const cells: [string, string, number][] = [
        ["snap-cases", "monthly SNAP participants", row.people],
        ["snap-benefits", "annual SNAP benefits", row.paid],
        ["census-us", "resident population", row.population],
        ["snap-households", "monthly SNAP households", row.households],
      ];
      for (const [key, label, value] of cells) {
        const household = key === "snap-households";
        if (!index && row.year === 2025 && !household) continue;
        const census = key === "census-us",
          d = seriesMap.get(household ? "snap-cases" : key)!;
        append({
          ...d,
          id:
            row.year === 2025
              ? regionalId(key, index) + (household ? "-" + code : "")
              : key + "-" + code + "-" + row.year,
          label: name + " · " + label,
          value,
          unit: household ? "households" : d.unit,
          year: (census ? "" : "FY ") + row.year,
          note: census
            ? "July 1 population estimate, Vintage 2025. The scenario uses 2020–25 compound growth as a starting assumption."
            : "Calculated from the published state and national SNAP workbooks. Fiscal years start in October. Participation is a monthly average. Benefits are annual sums.",
        });
      }
    }
  });
}

export function amount(d: Datum) {
  const v = pretty(d.value, 3);
  return d.unit === "USD" ? "$" + v : d.unit === "%" ? v + "%" : v + " " + d.unit;
}
