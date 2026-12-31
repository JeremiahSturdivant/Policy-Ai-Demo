import { useRef, useState, useEffect } from "react";
import type { PointerEvent } from "react";
import { ChartNoAxesCombined, ChevronDown, Download, ExternalLink, Table2 } from "lucide-react";
import { describe, historyRows, regions, stateCodes } from "./engine";
import { historicalId, seriesMap } from "./evidence";
import { byId } from "./catalog";
import { axis } from "./Charts";
import { display, difference, pretty } from "./format";
import { csv } from "./exports";
import type { Unit } from "./catalog";
import type { Datum } from "./evidence";

type Point = { time: number; label: string; value: number; source: Datum };
type Group = {
  id: string;
  source: string;
  label: string;
  unit: Unit;
  area?: "national" | "state" | "both";
  monthly?: boolean;
  points: (index: number) => Point[];
};

function annual(
  id: string,
  label: string,
  unit: Unit = "count",
  area: Group["area"] = "national",
): Group {
  return {
    id,
    source: id + "-2025",
    label,
    unit,
    area,
    points: (index) => {
      const slug = regions[index].toLowerCase().replaceAll(" ", "-");
      const full = index === 0 ? id : id + "-" + (id === "hud-pit" ? stateCodes[index] : slug);
      const result: Point[] = [];
      for (let y = 1947; y <= 2025; y++) {
        const source = seriesMap.get(full + "-" + y);
        if (source) result.push({ time: y, label: String(y), value: source.value, source });
      }
      return result;
    },
  };
}
function monthly(id: string, label: string, unit: Unit): Group {
  return {
    id,
    source: "988-" + id,
    label,
    unit,
    area: "state",
    monthly: true,
    points: (index) => {
      const data: Point[] = [];
      for (let m = 1; m <= 12; m++) {
        const source = seriesMap.get(
          "988-" + stateCodes[index] + "-2025-" + String(m).padStart(2, "0") + "-" + id,
        );
        if (source)
          data.push({ time: m, label: source.year.slice(0, 3), value: source.value, source });
      }
      return data;
    },
  };
}
function snap(
  id: "people" | "paid" | "population" | "households",
  label: string,
  unit: Unit,
): Group {
  const key = {
    population: "census-us",
    paid: "snap-benefits",
    people: "snap-cases",
    households: "snap-households",
  }[id];
  return {
    id,
    source: key,
    label,
    unit,
    area: "both",
    points: (region) =>
      historyRows(region).map((row) => ({
        time: row.year,
        label: String(row.year),
        value: row[id],
        source: seriesMap.get(historicalId(key, region, row.year))!,
      })),
  };
}
export const groups: Group[] = [
  snap("people", "SNAP participants", "people"),
  snap("households", "SNAP households", "count"),
  snap("paid", "SNAP benefit payments", "usd"),
  snap("population", "Resident population", "people"),
  annual("apt-snap", "Timely SNAP applications", "pct", "state"),
  annual("snap-error", "SNAP payment error rate", "pct", "both"),
  annual("cbo-outlays", "Federal outlays", "usd"),
  annual("cbo-revenues", "Federal revenues", "usd"),
  annual("cbo-mandatory", "Mandatory outlays", "usd"),
  annual("cbo-discretionary", "Discretionary outlays", "usd"),
  annual("cbo-debt", "Federal debt held by the public", "usd"),
  annual("cbo-social-security", "Social Security spending", "usd"),
  annual("cbo-medicaid", "Medicaid spending", "usd"),
  annual("cbo-interest", "Net interest spending", "usd"),
  annual("bills", "Bills introduced in Congress"),
  annual("bills-senate", "Senate bills introduced"),
  annual("bills-house", "House bills introduced"),
  annual("foia-received", "FOIA requests received"),
  annual("foia-processed", "FOIA requests processed"),
  annual("foia-backlog", "FOIA backlog"),
  annual("foia-time", "Simple FOIA processing time", "days"),
  annual("ccrb", "NYC civilian complaints"),
  annual("hud-pit", "Homelessness count", "people", "state"),
  annual("wire", "Wiretap authorizations"),
  monthly("routed", "988 calls routed in state", "count"),
  monthly("answered", "988 calls answered in state", "count"),
  monthly("rate", "988 in-state answer rate", "pct"),
  annual("epoch-all", "Notable AI models"),
  annual("epoch-industry", "AI models with industry involvement"),
  annual("epoch-government", "AI models with government involvement"),
  annual("epoch-academia", "AI models with academic involvement"),
  annual("bls-093", "Labor productivity index"),
  annual("bls-153", "Real hourly compensation index"),
  annual("bls-173", "Labor share index"),
];
// Match only series containing the model input or its monthly components.
const historyBySource = new Map(groups.map((g) => [g.source, g.id]));

export function History({
  topic,
  area,
  setArea,
}: {
  topic: number;
  area: number;
  setArea: (region: number) => void;
}) {
  const model = byId.get(topic);
  const preset = model
    ? (model.sources.map((key) => historyBySource.get(key)).find(Boolean) ?? "")
    : "cbo-outlays";
  const [id, setId] = useState(preset);
  const [table, toggle] = useState(false);
  const [period, setPeriod] = useState(0);
  const group = groups.find((g) => g.id === id);
  const index = group?.area === "national" ? 0 : area;
  const location =
    group?.id === "ccrb"
      ? "New York City"
      : group?.id.startsWith("epoch-")
        ? "All locations in the Epoch AI dataset"
        : regions[index];
  const needsArea = index === 0 && group?.area === "state";
  const full = group && !needsArea ? group.points(index) : [];
  const stop = full.at(-1)?.time ?? 0;
  const points = period ? full.filter((x) => x.time > stop - period) : full;
  const periods = (group?.monthly ? [3, 6] : [5, 10, 20]).filter((n) => full.length > n);
  return (
    <section className="card sheet past">
      <div className="chart-head">
        <h2>Historical trends</h2>
        <div className="chart-actions">
          <label className="choice">
            <select
              aria-label="Historical indicator"
              value={id}
              onChange={(e) => {
                setId(e.target.value);
                setPeriod(0);
              }}
            >
              {!preset && <option value="">Choose an indicator</option>}
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
            <ChevronDown size={16} />
          </label>
          {group && group.area !== "national" && (
            <label className="choice">
              <select
                aria-label="Historical area"
                value={needsArea ? "" : index}
                onChange={(e) => {
                  setArea(+e.target.value);
                  setPeriod(0);
                }}
              >
                {group.area === "state" && <option value="">Choose a location</option>}
                {regions.map((r, i) =>
                  i === 0 && group.area === "state" ? null : (
                    <option key={r} value={i}>
                      {r}
                    </option>
                  ),
                )}
              </select>
              <ChevronDown size={16} />
            </label>
          )}
          {group && periods.length > 0 && (
            <label className="choice period">
              <select
                aria-label="Historical period"
                value={period}
                onChange={(e) => setPeriod(+e.target.value)}
              >
                <option value="0">All {group.monthly ? "months" : "years"}</option>
                {periods.map((n) => (
                  <option key={n} value={n}>
                    Last {n} {group.monthly ? "months" : "years"}
                  </option>
                ))}
              </select>
              <ChevronDown size={16} />
            </label>
          )}
          {group && points.length >= 2 && (
            <>
              <button
                className="icon-btn"
                aria-label={table ? "Show historical chart" : "Show historical table"}
                title={table ? "Show chart" : "Show table"}
                onClick={() => toggle(!table)}
              >
                {table ? <ChartNoAxesCombined size={16} /> : <Table2 size={16} />}
              </button>
              <button
                className="icon-btn"
                title="Download historical series"
                aria-label="Download historical series"
                onClick={() =>
                  csv(
                    [
                      ["indicator", "area", "period", "value", "unit", "publisher", "source"],
                      ...points.map((p) => [
                        group.label,
                        location,
                        p.source.year,
                        p.value,
                        p.source.unit,
                        p.source.publisher,
                        p.source.url,
                      ]),
                    ],
                    "civiclens-" + id + "-" + index,
                  )
                }
              >
                <Download size={16} />
              </button>
            </>
          )}
        </div>
      </div>
      {!group ? (
        <p className="history-scope">
          No matching historical series for {model?.name}. See the model inputs below or choose an
          indicator for context.
        </p>
      ) : needsArea ? (
        <p className="history-scope">Choose a state or D.C. to view {group.label.toLowerCase()}.</p>
      ) : points.length >= 2 ? (
        <>
          <p className="history-scope">
            <b>{group.label}</b> · {location} · {points[0].source.year} to{" "}
            {points.at(-1)!.source.year}
            {model &&
              !model.sources.includes(group.source) &&
              " · Browsing the full collection for context"}
          </p>
          <Trend
            key={id + "-" + index + "-" + period}
            group={group}
            points={points}
            table={table}
          />
        </>
      ) : (
        <p className="empty">Insufficient observations for this location. Choose another area.</p>
      )}
    </section>
  );
}
function Trend({ group, points, table }: { group: Group; points: Point[]; table: boolean }) {
  const { unit } = group;
  const { first, last, change, rate, max } = describe(points);
  const start = points[0],
    end = points.at(-1)!;
  const [focus, hover] = useState<number>();
  const [width, setWidth] = useState(790);
  const plot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!plot.current) return;
    const element = plot.current;
    const obs = new ResizeObserver(() => setWidth(element.clientWidth));
    obs.observe(element);
    return () => obs.disconnect();
  }, [table]);
  const peak = points[max].value;
  const isIndex = group.id.startsWith("bls");
  const discrete = unit === "count" && !isIndex;
  const scale = axis(0, peak);
  const step = discrete ? Math.ceil(scale.ticks[1]) : scale.ticks[1];
  const ticks = Array.from({ length: 1 + Math.max(1, Math.ceil(peak / step)) }, (_, i) => i * step);
  const labels = ticks.map((v) => (isIndex ? pretty(v, 3) : display(v, unit, "axis")));
  const yMax = ticks.at(-1)!,
    top = 14,
    bottom = 190,
    left = Math.max(...labels.map((s) => s.length)) * 7.4 + 18,
    right = 22;
  const x = (i: number) =>
    left + ((points[i].time - start.time) * (width - left - right)) / (end.time - start.time);
  const y = (v: number) => bottom - ((bottom - top) * v) / yMax;
  const coords = points.map((pt, i) => [x(i), y(pt.value)]);
  const breaks = points.map((p, i) => i > 0 && p.time - points[i - 1].time > 1);
  const observed = coords
    .map(([a, b], i) => (i === 0 || breaks[i] ? "M" : "L") + a + "," + b)
    .join(" ");
  const current = points[focus ?? points.length - 1];
  const inspect = (e: PointerEvent<HTMLDivElement>) => {
    const rel = e.clientX - e.currentTarget.getBoundingClientRect().left;
    let near = 0;
    points.forEach((_, i) => {
      if (Math.abs(x(i) - rel) < Math.abs(x(near) - rel)) near = i;
    });
    hover(near);
  };
  const skip = Math.max(1, Math.ceil(points.length / Math.max(3, Math.floor(width / 75))));
  const period = group.monthly
    ? "months in 2025"
    : group.id.startsWith("cbo-") ||
        group.id.startsWith("foia-") ||
        ["people", "households", "paid", "apt-snap", "snap-error"].includes(group.id)
      ? "fiscal years"
      : "years";
  // Source rates and durations retain the digits used to calculate the change.
  const show = (v: number, exact = false) => {
    if (unit === "pct") return pretty(v, 3) + "%";
    if (unit === "days") return pretty(v, 3) + " days";
    if (isIndex || (exact && unit !== "usd")) return pretty(v, 3);
    return display(v, unit, exact ? "exact" : "compact");
  };
  const note =
    group.id === "people" || group.id === "households"
      ? "Monthly averages by fiscal year."
      : group.id === "hud-pit"
        ? "Single-night counts. Dashed segments span missing years."
        : isIndex
          ? "Annual index, 2017 = 100."
          : group.id.startsWith("epoch")
            ? "Model counts by publication year. Sector participation overlaps."
            : unit === "usd"
              ? "Nominal dollars, without inflation adjustment."
              : "";
  const label = group.monthly ? "Month" : period === "fiscal years" ? "Fiscal year" : "Year";
  return (
    <>
      <div className="past-grid">
        <div className="past-values">
          <div>
            <span>
              {current.label}
              {group.monthly ? " 2025" : ""}
            </span>
            <strong>{show(current.value)}</strong>
          </div>
          <div>
            <span>
              Change, {start.label} to {end.label}
            </span>
            <b>
              {isIndex || unit === "days"
                ? (change > 0 ? "+" : "") + show(change)
                : difference(last, first, unit)}
            </b>
          </div>
          <div>
            <span>
              {Number.isFinite(rate) && unit !== "pct" && !group.monthly
                ? "Annualized growth"
                : "Peak value"}
            </span>
            <b>
              {Number.isFinite(rate) && unit !== "pct" && !group.monthly
                ? pretty(rate, 2) + "%"
                : show(peak)}
            </b>
          </div>
        </div>
        {table ? (
          <div className="table-wrap trend-table" tabIndex={0}>
            <table>
              <caption className="sr-only">
                {group.label} by {label.toLowerCase()}
              </caption>
              <thead>
                <tr>
                  <th>{label}</th>
                  <th>{group.label}</th>
                  <th>Source</th>
                </tr>
              </thead>
              <tbody>
                {points.map((pt) => (
                  <tr key={pt.time}>
                    <th scope="row">{pt.label}</th>
                    <td>{show(pt.value, true)}</td>
                    <td>
                      <a
                        href={pt.source.url}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Open ${pt.source.publisher} source for ${pt.source.year}`}
                      >
                        <span>{pt.source.publisher}</span>
                        <span>Open</span>
                        <ExternalLink size={12} />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div
            ref={plot}
            className="plot trend"
            role="slider"
            aria-label={group.label + " history"}
            aria-valuemin={start.time}
            aria-valuemax={end.time}
            aria-valuenow={current.time}
            aria-valuetext={current.source.year + " " + show(current.value, true)}
            tabIndex={0}
            onKeyDown={(e) => {
              if (
                [
                  "ArrowLeft",
                  "ArrowRight",
                  "ArrowUp",
                  "ArrowDown",
                  "Home",
                  "End",
                  "Escape",
                ].includes(e.key)
              ) {
                e.preventDefault();
                hover(
                  e.key === "Home"
                    ? 0
                    : e.key === "End" || e.key === "Escape"
                      ? points.length - 1
                      : Math.min(
                          points.length - 1,
                          Math.max(
                            0,
                            (focus ?? points.length - 1) +
                              (e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 1),
                          ),
                        ),
                );
              }
            }}
            onPointerMove={inspect}
            onPointerDown={inspect}
            onPointerLeave={(e) => {
              if (e.pointerType !== "touch") hover(undefined);
            }}
            onBlur={() => hover(undefined)}
          >
            <svg width="100%" height="224" viewBox={"0 0 " + width + " 224"} aria-hidden="true">
              {ticks.map((k, i) => (
                <g key={k}>
                  <line
                    x1={left}
                    x2={width - right}
                    y1={y(k)}
                    y2={y(k)}
                    className={k === 0 ? "axis-line" : "grid-line"}
                  />
                  <text x={left - 10} y={y(k) + 4} textAnchor="end">
                    {labels[i]}
                  </text>
                </g>
              ))}
              {breaks.map(
                (gap, i) =>
                  gap && (
                    <line
                      key={i}
                      x1={x(i - 1)}
                      x2={x(i)}
                      y1={coords[i - 1][1]}
                      y2={coords[i][1]}
                      className="series-gap"
                    />
                  ),
              )}
              <path d={observed} className="series-policy" />
              {points.map((pt, i) => (
                <g key={pt.time}>
                  {points.length <= 16 && (
                    <circle cx={x(i)} cy={y(pt.value)} r="3" className="mark-observed" />
                  )}
                  {(i === points.length - 1 || (i % skip === 0 && x(i) < width - 65)) && (
                    <text x={x(i)} y={bottom + 24} textAnchor="middle">
                      {pt.label}
                    </text>
                  )}
                </g>
              ))}
              <line
                x1={x(focus ?? points.length - 1)}
                x2={x(focus ?? points.length - 1)}
                y1={y(current.value)}
                y2={bottom}
                className="cursor-line"
              />
              <circle
                cx={x(focus ?? points.length - 1)}
                cy={y(current.value)}
                r="4.5"
                className="mark-policy"
              />
            </svg>
          </div>
        )}
      </div>
      <div className="trend-note">
        <span>
          {points.length} {period}. {note} {table ? "" : "Select the table to see source values."}
        </span>
        <a href={current.source.url} target="_blank" rel="noreferrer">
          {current.source.publisher}
          <ExternalLink size={13} />
        </a>
      </div>
    </>
  );
}
