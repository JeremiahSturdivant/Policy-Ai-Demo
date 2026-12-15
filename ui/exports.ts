import type { Output, Settings } from "./engine";
import { axis, type Comparison } from "./Charts";
import { policyFor, regionName, hasRegions, encode } from "./engine";
import { difference, display, leverValue, units } from "./format";
import { amount, references } from "./evidence";
import { regionalNote, summary, findings } from "./Analysis";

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

export function exportResults(s: Settings, result: Output, compare?: Comparison) {
  const p = policyFor(s);
  csv(
    [
      [
        "policy",
        "region",
        "year",
        "metric",
        "unit",
        "with_policy",
        "baseline",
        "difference",
        "p10",
        "p90",
        "annual_growth_pct",
        "rollout_midpoint_years",
        ...p.levers.map((l) => l.label + " (" + (l.unit || "count") + ")"),
        ...(compare ? ["comparison_name", "comparison_value", "comparison_code"] : []),
      ],
      ...result.series.flatMap((frame, k) =>
        p.metrics.map((m, i) => [
          p.name,
          hasRegions(p.id) ? regionName(p.id, s.region) : "Reference portfolio",
          frame.year,
          m.label,
          units[m.unit],
          frame.policy[i],
          frame.baseline[i],
          frame.policy[i] - frame.baseline[i],
          frame.low[i],
          frame.high[i],
          s.growth,
          s.midpoint,
          ...s.levers,
          ...(compare
            ? [compare.label, compare.result.series[k].policy[i], encode(compare.settings)]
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
        `<line x1="105" x2="865" y1="${y(v)}" y2="${y(v)}" stroke="#d9e2f1"/><text text-anchor="end" x="94" y="${y(v) + 4}">${display(v, m.unit, "axis")}</text>`,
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
  return `<figure><figcaption><b>${m.label}</b> &nbsp; <span style="color:#2154dc">With policy</span> &nbsp; · &nbsp; Baseline (dashed) &nbsp; · &nbsp; 10th–90th percentile (shaded) ${second ? ' &nbsp; · &nbsp; <span style="color:#7e3bb8">Comparison</span>' : ""}</figcaption>
 <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 275" width="100%" fill="#3f5371" font-size="14" role="img" aria-label="${m.label} projection. See the yearly data table for full values.">
 ${grid}${years}<polygon points="${area}" fill="#dce9ff" opacity=".8"/>
 ${line(coords("baseline"), "#7e8fae", "7 7")}${second ? line(coords("policy", second), "#9358ce", "10 4") : ""}${line(coords("policy"), "#285cf0")}</svg></figure>`;
}

export function report(s: Settings, result: Output, index: number, compare?: Comparison) {
  const p = policyFor(s),
    end = result.end;
  const legend = compare ? "<th>" + esc(compare.label) + "</th>" : "";
  const region = hasRegions(s.id) ? " · " + regionName(s.id, s.region) : "";
  const documentText = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>CivicLens | ${p.name}</title>
 <style>body{margin:40px auto;padding:0 20px;max-width:940px;color:#172842;font:15px/1.6 system-ui}a,header{color:#2356db}header{border-bottom:2px solid;font-weight:bold}h1{letter-spacing:-1px;margin-bottom:0}h2{margin-top:32px}small{color:#4d6282;overflow-wrap:anywhere}figure{margin:20px 0;break-inside:avoid}figcaption{font-size:13px}figcaption b{margin-right:12px}section{overflow:auto}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:14px}td,th{text-align:right;padding:8px;border-bottom:1px solid #d5ddeb;white-space:nowrap}th{background:#f0f5ff;white-space:normal;overflow-wrap:anywhere;max-width:160px}td:first-child,th:first-child{text-align:left}aside{background:#f0f5ff;padding:1em;margin:1em 0}strong{color:#0f346c}@media print{body{font-size:10pt;margin:0;padding:0}table{font-size:8pt}h2,h3{break-after:avoid}section{overflow:visible}tr,li{break-inside:avoid}}</style></head>
 <body><header>CivicLens &nbsp; / &nbsp; Policy scenario report</header>
 <h1>${p.name}${region}</h1><small>2025–${end.year} · ${s.years}-year scenario · Conditional simulation</small>
 <p>${p.description}</p><aside>${findings(s, result)}</aside><p>${summary(s, result, index)}</p>
 ${figure(s, result, index, compare)}
 <section><table><thead><tr><th>${end.year} outcome</th><th>With policy</th><th>Baseline</th><th>Change</th>${legend}</tr></thead><tbody>
 ${p.metrics.map((m, i) => `<tr><td>${m.label}</td><td>${display(end.policy[i], m.unit, "exact")}</td><td>${display(end.baseline[i], m.unit, "exact")}</td><td>${difference(end.policy[i], end.baseline[i], m.unit, true)}</td>${compare ? "<td>" + display(compare.result.end.policy[i], m.unit, "exact") + "</td>" : ""}</tr>`).join("")}</tbody></table></section>
 <h2>Scenario assumptions</h2>
 <ul>${p.levers.map((l, i) => "<li><b>" + l.label + " · " + leverValue(l, s.levers[i]) + "</b> — " + l.note + "</li>").join("")}</ul>
 <p>Annual growth ${s.growth}% · Half of target rollout in ${s.midpoint} years.</p>
 ${compare ? "<p><b>Comparison · " + esc(compare.label) + "</b><br>" + p.levers.map((l, i) => l.label + " " + leverValue(l, compare.settings.levers[i])).join(" · ") + " · Growth " + compare.settings.growth + "% · Half rollout in " + compare.settings.midpoint + " years<br><small>Comparison code " + encode(compare.settings) + "</small></p>" : ""}
 <p>${p.calculation} ${s.id === 7 ? regionalNote(s) : ""}</p>
 <p>The baseline uses the same workload as the main scenario with no added intervention. All data are scaled to a common starting year, preserving their original nominal dollar values. The rollout share in year t is t² / (t² + midpoint²). The 10th and 90th percentiles use 512 reproducible runs with independent triangular variations of ±1.2 percentage points in annual growth and ±55% in midpoint. These are sensitivity bounds.</p>
 <aside><strong>Limitations</strong> · ${p.limit}</aside>
 ${p.metrics
   .map(
     (m, i) => `<h2>${m.label}</h2><p>${m.note}</p>
 <section><table><thead><tr><th>Year</th><th>With policy</th><th>Baseline</th><th>10th pct.</th><th>90th pct.</th>${legend}</tr></thead><tbody>${result.series.map((y, k) => "<tr><td>" + y.year + "</td>" + [y.policy, y.baseline, y.low, y.high, ...(compare ? [compare.result.series[k].policy] : [])].map((v) => "<td>" + display(v[i], m.unit, "exact") + "</td>").join("") + "</tr>").join("")}</tbody></table></section>`,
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
       d.year +
       " · " +
       esc(d.label) +
       " · " +
       amount(d) +
       "<br>" +
       esc(d.note) +
       "</p>",
   )
   .join("")}
 <small>CivicLens v1 · Scenario ${encode(s)}</small></body></html>`;
  saveAs(documentText, "civiclens-" + s.id + "-" + end.year + ".html", "text/html");
}
