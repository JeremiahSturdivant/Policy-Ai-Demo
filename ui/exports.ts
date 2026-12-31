import type { Output, Settings } from "./engine";
import { axis, type Comparison } from "./Charts";
import { policyFor, regionName, hasRegions, origin, snapRateFor } from "./engine";
import { difference, display, leverValue, units } from "./format";
import { viewCode } from "./scenarioState";
import { amount, references, sourceRole } from "./evidence";
import { regionalNote, summary, findings, scenarioScope, pairedRange } from "./Analysis";

const evidenceVersion = "2026-12";

export function saveAs(text: string, name: string, mime: string) {
  const href = URL.createObjectURL(new Blob([text], { type: mime + ";charset=utf-8" }));
  const a = document.createElement("a");
  a.download = name;
  a.href = href;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 5000);
}
export function csv(rows: (number | string)[][], name: string) {
  saveAs(
    rows
      .map((row) =>
        row
          .map((x) => {
            if (typeof x === "number") return String(Number(x.toFixed(6)));
            const v = /^\s*[=+@-]/.test(x) ? "'" + x : x;
            return '"' + v.replaceAll('"', '""') + '"';
          })
          .join(","),
      )
      .join("\r\n") + "\r\n",
    name + ".csv",
    "text/csv",
  );
}

// Comparisons are evaluated at the active horizon. Keep their original
// horizon in the replay code even if the user changed the chart duration.
function replayCodes(s: Settings, metric: number, compare?: Comparison) {
  const other = compare && { ...compare.settings, years: compare.savedYears ?? s.years };
  return {
    main: viewCode({ settings: s, metric, comparison: other && { settings: other } }),
    other: other ? viewCode({ settings: other, metric }) : "",
  };
}

export function exportResults(s: Settings, result: Output, index: number, compare?: Comparison) {
  const p = policyFor(s);
  const codes = replayCodes(s, index, compare);
  csv(
    [
      [
        "policy",
        "scope",
        "evidence_snapshot",
        "year",
        "metric",
        "unit",
        "with_policy",
        "baseline",
        "change_unit",
        "difference_vs_baseline",
        "policy_p10",
        "policy_p90",
        "paired_change_p10",
        "paired_change_p90",
        "annual_growth_pct",
        "rollout_midpoint_years",
        ...p.levers.map((l) => l.label + " (" + (l.unit || "count") + ")"),
        ...(s.id === 7
          ? ["starting_participation_pct", "annual_benefits_and_support_change_usd"]
          : []),
        "scenario_code",
        "evaluated_end_year",
        ...(compare
          ? [
              "comparison_name",
              "comparison_value",
              "difference_vs_comparison",
              "comparison_saved_end_year",
              "comparison_code",
            ]
          : []),
      ],
      ...result.series.flatMap((frame, k) =>
        p.metrics.map((m, i) => [
          p.name,
          scenarioScope(s),
          evidenceVersion,
          frame.year,
          m.label,
          units[m.unit],
          frame.policy[i],
          frame.baseline[i],
          m.unit === "pct" ? "pp" : units[m.unit],
          frame.policy[i] - frame.baseline[i],
          frame.low[i],
          frame.high[i],
          frame.changeLow[i],
          frame.changeHigh[i],
          s.growth,
          s.midpoint,
          ...s.levers,
          ...(s.id === 7
            ? [
                snapRateFor(s),
                frame.policy[1] + frame.policy[3] - (frame.baseline[1] + frame.baseline[3]),
              ]
            : []),
          codes.main,
          result.end.year,
          ...(compare
            ? [
                compare.label,
                compare.result.series[k].policy[i],
                frame.policy[i] - compare.result.series[k].policy[i],
                origin + (compare.savedYears ?? s.years),
                codes.other,
              ]
            : []),
        ]),
      ),
    ],
    "civiclens-" + p.id + "-" + result.end.year,
  );
}
const esc = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
// Keep exports self-contained, legible in print and usable without scripts.
function figure(s: Settings, result: Output, i: number, comparison?: Comparison) {
  const m = policyFor(s).metrics[i];
  const series = result.series,
    second = comparison?.result.series;
  const vs = series.flatMap((f, k) => [
    f.policy[i],
    f.baseline[i],
    f.low[i],
    f.high[i],
    ...(second ? [second[k].policy[i]] : []),
  ]);
  const { start, stop, ticks } = axis(Math.min(...vs), Math.max(...vs));
  const x = (k: number) => 105 + (k * 760) / s.years,
    y = (v: number) => 235 - (204 * (v - start)) / (stop - start);
  const coords = (key: "policy" | "baseline" | "high" | "low", data = series) =>
    data.map((f, k) => x(k) + "," + y(f[key][i]));
  const line = (path: string[], color: string, pattern = "none") =>
    `<polyline points="${path.join(" ")}" fill="none" stroke="${color}" stroke-width="3" stroke-dasharray="${pattern}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const grid = ticks
    .map(
      (v) =>
        `<line x1="105" x2="865" y1="${y(v)}" y2="${y(v)}" stroke="#d0d8e3"/><text text-anchor="end" x="94" y="${y(v) + 4}">${display(v, m.unit, "axis")}</text>`,
    )
    .join("");
  const years = series
    .map((point, k) =>
      k % (s.years === 20 ? 2 : 1)
        ? ""
        : `<text x="${x(k)}" y="258" text-anchor="middle">${point.year}</text>`,
    )
    .join("");
  const area = coords("high").concat(coords("low").reverse()).join(" ");
  return `<figure><figcaption><b>${m.label}</b> &nbsp; <span style="color:#1f50c4">With policy</span> &nbsp; · &nbsp; Baseline (dashed) &nbsp; · &nbsp; Growth and rollout range (10th–90th percentiles, shaded) ${second ? ' &nbsp; · &nbsp; <span style="color:#10244c">Comparison</span>' : ""}</figcaption>
 <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 275" width="100%" fill="#3c4a63" font-size="14" role="img" aria-label="${m.label} projection. See the yearly data table for full values.">
 ${grid}${years}<polygon points="${area}" fill="#cfe0fb" opacity=".8"/>
 ${line(coords("baseline"), "#5c6b84", "7 7")}${second ? line(coords("policy", second), "#10244c", "10 4") : ""}${line(coords("policy"), "#1f50c4")}</svg></figure>`;
}

export function report(s: Settings, result: Output, index: number, compare?: Comparison) {
  const p = policyFor(s),
    end = result.end;
  const codes = replayCodes(s, index, compare);
  const legend = compare ? "<th>" + esc(compare.label) + "</th>" : "";
  const region = hasRegions(s.id) ? " · " + regionName(s.id, s.region) : "";
  const documentText = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>CivicLens | ${p.name}</title>
 <style>body{overflow-wrap:anywhere;margin:40px auto;padding:0 20px;max-width:940px;color:#10244c;font:15px/1.6 system-ui}a,header{color:#10244c}header{border-bottom:2px solid;font-weight:bold}h1{letter-spacing:-1px;margin-bottom:0}h2{margin-top:32px}small{color:#3c4a63;overflow-wrap:anywhere}figure{margin:20px 0;break-inside:avoid}figcaption{font-size:13px}figcaption b{margin-right:12px}section{overflow:auto}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:14px}td,th{text-align:right;padding:8px;border-bottom:1px solid #d0d8e3;white-space:nowrap}th{background:#eef3fa;white-space:normal;overflow-wrap:anywhere;max-width:160px}td:first-child,th:first-child{text-align:left}aside{background:#eef3fa;padding:1em;margin:1em 0}strong{color:#10244c}@media print{body{font-size:10pt;margin:0;padding:0}table{font-size:8pt}td,th{padding:4px;white-space:normal}h2,h3{break-after:avoid}section{overflow:visible}tr,li{break-inside:avoid}}</style></head>
 <body><header>CivicLens &nbsp; / &nbsp; Policy scenario report</header>
 <h1>${p.name}${region}</h1><small>2025–${end.year} · ${s.years}-year scenario · Conditional simulation · Evidence snapshot ${evidenceVersion}</small>
 <p>${p.description} ${scenarioScope(s)}. The baseline assumes ${p.baseline}.</p><aside>${findings(s, result)}</aside><p>${summary(s, result, index)} ${pairedRange(s, result, index)}</p>
 ${figure(s, result, index, compare)}
 <section><table><thead><tr><th>${end.year} outcome</th><th>With policy</th><th>Baseline</th><th>vs baseline</th>${legend}${compare ? "<th>vs comparison</th>" : ""}</tr></thead><tbody>
 ${p.metrics.map((m, i) => `<tr><td>${m.label}</td><td>${display(end.policy[i], m.unit, "exact")}</td><td>${display(end.baseline[i], m.unit, "exact")}</td><td>${difference(end.policy[i], end.baseline[i], m.unit, true)}</td>${compare ? "<td>" + display(compare.result.end.policy[i], m.unit, "exact") + "</td><td>" + difference(end.policy[i], compare.result.end.policy[i], m.unit, true) + "</td>" : ""}</tr>`).join("")}</tbody></table></section>
 <h2>Scenario assumptions</h2>
 <ul>${p.levers.map((l, i) => "<li><b>" + l.label + " · " + leverValue(l, s.levers[i]) + "</b> — " + l.note + "</li>").join("")}</ul>
 <p>Annual growth ${s.growth}% · Half of target rollout in ${s.midpoint} years.</p>
 ${compare ? "<p><b>Comparison · " + esc(compare.label) + "</b> · Saved for " + (origin + (compare.savedYears ?? s.years)) + ", evaluated for " + end.year + ".<br>" + p.levers.map((l, i) => l.label + " " + leverValue(l, compare.settings.levers[i])).join(" · ") + " · Growth " + compare.settings.growth + "% · Half rollout in " + compare.settings.midpoint + " years" + (s.id === 7 ? " · Starting participation " + snapRateFor(compare.settings) + "%" : "") + "<br><small>Comparison code " + esc(codes.other) + "</small></p>" : ""}
 <p>${p.calculation} ${s.id === 7 ? regionalNote(s) : ""}</p>
 <p>The 2025 starting point uses sources from different years at their published scales, without a common inflation or date adjustment. Annual workload growth defaults to the 2020–25 population trend. The rollout share in year t is t² / (t² + midpoint²). The 10th and 90th percentiles use 512 reproducible runs with independent triangular variations of ±1.2 percentage points in annual growth and ±55% in midpoint. Each change is calculated against the baseline in the same run before taking percentiles. These ranges exclude uncertainty in effectiveness and other fixed assumptions.</p>
 <aside><strong>Limitations</strong> · ${p.limit}</aside>
 ${p.metrics
   .map(
     (m, i) => `<h2>${m.label}</h2><p>${m.note} ${pairedRange(s, result, i)}</p>
 <section><table><thead><tr><th>Year</th><th>With policy</th><th>Baseline</th><th>Policy p10</th><th>Policy p90</th>${legend}</tr></thead><tbody>${result.series.map((y, k) => "<tr><td>" + y.year + "</td>" + [y.policy, y.baseline, y.low, y.high, ...(compare ? [compare.result.series[k].policy] : [])].map((v) => "<td>" + display(v[i], m.unit, "exact") + "</td>").join("") + "</tr>").join("")}</tbody></table></section>`,
   )
   .join("")}
 <h2>Source notes</h2>${references(p, s.region)
   .map(
     (d) =>
       '<p><a href="' +
       esc(d.url) +
       '">' +
       esc(d.publisher) +
       " · " +
       esc(d.title) +
       "</a><br>" +
       (sourceRole(p, d) ?? "Context") +
       " · " +
       esc(d.year) +
       " · " +
       esc(d.label) +
       " · " +
       amount(d) +
       "<br>" +
       esc(d.note) +
       "</p>",
   )
   .join("")}
 <small>CivicLens · Scenario code ${esc(codes.main)}</small></body></html>`;
  saveAs(documentText, "civiclens-" + s.id + "-" + end.year + ".html", "text/html");
}
