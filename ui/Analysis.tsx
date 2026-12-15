import { Target } from "./Target";
import {
  ArrowRight,
  BookOpen,
  ExternalLink,
  Info,
  Lightbulb,
  Shuffle,
  Crosshair,
} from "lucide-react";
import { useState } from "react";
import { encode, policyFor, participation, regions } from "./engine";
import type { Output, Settings } from "./engine";
import type { Comparison } from "./Charts";
import { difference, display, leverValue, pretty, tiny } from "./format";
import { amount, references } from "./evidence";
import type { Datum } from "./evidence";

export function Citation({ d }: { d: Datum }) {
  return (
    <div className="citation">
      <div>
        <h4>{d.label}</h4>
        <strong>{amount(d)}</strong>
      </div>
      <p>{d.note}</p>
      <a href={d.url} target="_blank" rel="noreferrer">
        {d.publisher} · {d.year}
        <ExternalLink size={13} />
      </a>
    </div>
  );
}
export function regionalNote(s: Settings) {
  const [low, rate, high] = participation(s.region);
  return (
    regions[s.region] +
    " had an estimated " +
    pretty(rate, 1) +
    "% participation rate in FY 2022 (90% interval " +
    pretty(low, 1) +
    "–" +
    pretty(high, 1) +
    "%). This estimate sets the starting gap for the FY 2025 caseload."
  );
}
export function summary(s: Settings, result: Output, index: number) {
  const p = policyFor(s),
    m = p.metrics[index],
    end = result.end;
  const val = end.policy[index],
    base = end.baseline[index];
  const diff = val - base;
  const relation = tiny(diff)
    ? "matching the baseline"
    : display(Math.abs(diff), m.unit === "pct" ? "pp" : m.unit) +
      (diff > 0 ? " above" : " below") +
      " the baseline of " +
      display(base, m.unit);
  return (
    "In " +
    end.year +
    ", the projection for " +
    m.label.toLowerCase() +
    " is " +
    display(val, m.unit) +
    ", " +
    relation +
    "."
  );
}
// Translate computed outcomes into consequences in the units of each model.
// No evaluation of policy merit is inferred from the direction of a cost.
export function findings(s: Settings, result: Output) {
  const p = policyFor(s),
    end = result.end;
  const v = (i: number) => display(end.policy[i], p.metrics[i].unit);
  const d = (i: number) => {
    const delta = end.policy[i] - end.baseline[i],
      unit = p.metrics[i].unit;
    if (tiny(delta)) return "unchanged";
    return (
      display(Math.abs(delta), unit === "pct" ? "pp" : unit) + (delta > 0 ? " higher" : " lower")
    );
  };
  const base = (i: number) => display(end.baseline[i], p.metrics[i].unit);
  switch (s.id) {
    case 1:
      return `Negotiators agree on changes to ${v(1)} of the budget, with ${v(3)} still unresolved. Applying the negotiated cut reduces spending by ${v(2)}.`;
    case 2:
      return `Staff save ${v(3)} in drafting and spend ${v(2)} on additional legal review. Total staff time is ${d(0)} relative to the original ${base(0)} estimate.`;
    case 3:
      return `Testing ${v(0)} bills produces ${v(1)} simulated cases. After revisions, ${v(2)} failed checks are resolved and ${v(3)} remain open.`;
    case 4:
      return `Of ${base(0)} participants at risk, ${v(1)} retain access through early corrections. The remaining losses put ${v(2)} in annual benefits at risk.`;
    case 5:
      return `Staff complete ${v(1)} requests during the year. With no new arrivals, the remaining queue would take ${v(2)} to clear, compared with ${base(2)} at baseline capacity.`;
    case 6:
      return `Removing ${v(2)} duplicate steps releases ${v(1)} of staff time. The ${v(0)} remaining checks still take ${v(3)} per year.`;
    case 7:
      return `Compared with the baseline, monthly enrollment is ${d(0)}, annual support costs are ${d(1)}, and benefit payments are ${d(3)}. The two budgets cover different expenses.`;
    case 8:
      return `The disruption would cost ${base(1)} submissions without additional help. The program restores ${v(2)} filings and requires ${v(3)} of staff support.`;
    case 9:
      return `Reviewers confirm performance shortfalls tied to ${v(1)} of spending. Corrective plans cover ${v(2)}, while flags on ${v(3)} remain unconfirmed.`;
    case 10:
      return `Providing free answers for ${v(0)} residents costs ${v(1)} a year before specialist labor. Experts check ${v(2)} responses, leaving ${v(3)} outside the review sample.`;
    case 11:
      return `A review of ${v(3)} in capital spending redirects ${v(1)} to civilian programs and leaves ${v(2)} unallocated. The remaining capital budget is ${v(0)}.`;
    case 12:
      return `Civilian teams complete ${v(0)} responses and transfer ${v(2)} calls. Another ${v(3)} referrals exceed team capacity.`;
    case 13:
      return `The proposed review team completes ${v(0)} cases, with ${v(2)} public summaries. Referrals exceed its annual capacity by ${v(3)} cases.`;
    case 14:
      return `Housing receives ${v(1)}, crisis care receives ${v(2)}, and other services receive ${v(3)}. The police budget is ${v(0)} after these transfers, compared with ${base(0)} before them.`;
    case 15:
      return `Voluntary follow-up costs ${v(1)} for ${v(0)} enrollments. The modeled completion rate yields ${v(2)} completions, while ${v(3)} eligible contacts remain outside the program.`;
    case 16:
      return `The largest observed benchmark gap starts at ${base(0)} and ends at ${v(0)} after review and appeals. The standardized sample still has ${v(1)} errors.`;
    case 17:
      return `Of ${v(0)} new disclosures, ${v(1)} go to public consultation. Agencies respond to ${v(2)} comments and leave ${v(3)} unanswered.`;
    case 18:
      return `An annual budget of ${v(3)} funds ${v(2)} in audit capacity. The authority completes ${v(0)} reviews and leaves ${v(1)} use cases pending.`;
    case 19:
      return `Separating ${v(1)} shared services requires ${v(2)} additional deployments at an annual operating cost of ${v(3)}. Another ${v(0)} services remain shared.`;
    case 20:
      return `The portfolio uses ${v(0)} public deployments and ${v(1)} private licenses. Annual operating costs are ${d(2)} against the licensed baseline, with an additional ${v(3)} in one-time transition costs.`;
    case 23:
      return `Narrower retention removes ${v(1)} records. Secondary-use restrictions protect ${v(3)} of the remaining records and leave ${v(2)} available for predictive use.`;
    case 24:
      return `Reviewers spend ${v(2)} on ${v(0)} reports, including ${v(1)} priority reviews. The proposed sampling policy leaves ${v(3)} reports without a manual check.`;
    case 25:
      return `Offering ${v(3)} of guidance costs schools ${v(2)}. An estimated ${v(0)} users complete training, while ${v(1)} do not.`;
    case 26:
      return `The ${v(0)} dividend pays an average of ${v(1)} per worker in the lower earnings half and ${v(2)} in the upper half. Another ${v(3)} remains outside the worker dividend.`;
    default:
      return "";
  }
}

export function Analysis({
  s,
  result,
  index,
  select,
  compare,
  openData,
  method,
  apply,
}: {
  apply: (s: Settings) => void;
  s: Settings;
  result: Output;
  index: number;
  select: (v: number) => void;
  compare?: Comparison;
  openData: () => void;
  method: () => void;
}) {
  const [page, setPage] = useState(0);
  const p = policyFor(s),
    end = result.end,
    unit = p.metrics[index].unit;
  const rows = result.sensitivity.map((bounds, i) => ({
    l: p.levers[i],
    min: bounds[0][index],
    max: bounds[1][index],
  }));
  return (
    <section className="card analysis">
      <div className="analysis-tabs">
        {["Key findings", "Sensitivity", "Model & sources", "Targets"].map((label, i) => {
          const Icon = [Lightbulb, Shuffle, BookOpen, Crosshair][i];
          return (
            <button key={label} aria-pressed={page === i} onClick={() => setPage(i)}>
              <Icon size={17} />
              {label}
            </button>
          );
        })}
      </div>
      {page === 3 && <Target key={encode(s)} initial={index} result={result} s={s} apply={apply} />}
      {page === 0 && (
        <div className="analysis-body">
          <h3>
            {p.name} in {end.year}
          </h3>
          <p>{findings(s, result)}</p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Outcome</th>
                  <th>With policy</th>
                  <th>Baseline</th>
                  <th>Change</th>
                  {compare && <th>Comparison</th>}
                </tr>
              </thead>
              <tbody>
                {p.metrics.map((m, i) => (
                  <tr key={i}>
                    <th scope="row">
                      <button
                        className="link"
                        onClick={() => {
                          select(i);
                          document.querySelector(".chart")?.scrollIntoView({ block: "center" });
                        }}
                      >
                        {m.label}
                      </button>
                    </th>
                    <td title={display(end.policy[i], m.unit, "exact")}>
                      {display(end.policy[i], m.unit)}
                    </td>
                    <td>{display(end.baseline[i], m.unit)}</td>
                    <td>{difference(end.policy[i], end.baseline[i], m.unit)}</td>
                    {compare && <td>{display(compare.result.end.policy[i], m.unit)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="notice">
            <Info size={16} />
            <div>
              <b>What to consider</b> {p.limit}
            </div>
          </div>
          <button className="link" onClick={method}>
            How the simulation works <ArrowRight size={14} />
          </button>
        </div>
      )}
      {page === 1 && (
        <div className="analysis-body">
          <h3>What changes {p.metrics[index].label.toLowerCase()}?</h3>
          <p>
            Each row moves one slider between its two limits and holds the others fixed. Compare the{" "}
            {result.end.year} outcomes to see which assumption matters most.
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Parameter</th>
                  <th>At minimum</th>
                  <th>At maximum</th>
                  <th>Change</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ l, min, max }) => (
                  <tr key={l.label}>
                    <th scope="row">{l.label}</th>
                    <td>
                      {display(min, unit)} <small>at {leverValue(l, l.min)}</small>
                    </td>
                    <td>
                      {display(max, unit)} <small>at {leverValue(l, l.max)}</small>
                    </td>
                    <td>{difference(max, min, unit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="minor">
            Some controls affect both paths. A flat row means the two endpoints produce the same
            result for this metric at the current settings.
          </p>
        </div>
      )}
      {page === 2 && (
        <div className="analysis-body">
          <h3>{p.name}</h3>
          <p>{p.description}</p>
          <h4>Calculation</h4>
          <p>
            {p.calculation} {p.id === 7 ? regionalNote(s) : ""}
          </p>
          <h4>Inputs and definitions</h4>
          {p.levers.map((l) => (
            <p key={l.label}>
              <b>{l.label}.</b> {l.note}
            </p>
          ))}
          {references(p, s.region).map((d) => (
            <Citation d={d} key={d.id} />
          ))}
          <button className="link" onClick={openData}>
            Explore the source data <ArrowRight size={14} />
          </button>
        </div>
      )}
    </section>
  );
}
