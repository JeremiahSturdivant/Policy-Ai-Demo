import { useId, useRef, useState, useEffect } from "react";
import {
  ChartNoAxesCombined,
  ChevronDown,
  Download,
  ExternalLink,
  Table2,
  ChartLine,
} from "lucide-react";
import { describe, historyRows, regions, stateCodes } from "./engine";
import { seriesMap } from "./evidence";
import { display, difference, pretty } from "./format";
import { csv } from "./exports";
import type { Unit } from "./catalog";
import type { Datum } from "./evidence";

type Point = { time: number; label: string; value: number; source: Datum };
type Group = {
  id: string;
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
  const source = seriesMap.get(
    id === "population" ? "census-us" : id === "paid" ? "snap-benefits" : "snap-cases",
  )!;
  return {
    id,
    label,
    unit,
    area: "both",
    points: (region) =>
      historyRows(region).map((row) => ({
        time: row.year,
        label: String(row.year),
        value: row[id],
        source,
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
const related: Record<number, string> = {
  1: "cbo-outlays",
  2: "bills-house",
  3: "bills-senate",
  4: "people",
  5: "foia-backlog",
  6: "foia-received",
  7: "people",
  8: "apt-snap",
  9: "cbo-discretionary",
  10: "population",
  11: "ccrb",
  12: "routed",
  13: "ccrb",
  14: "hud-pit",
  15: "answered",
  16: "snap-error",
  17: "epoch-all",
  18: "epoch-government",
  19: "epoch-government",
  20: "epoch-industry",
  23: "wire",
  24: "epoch-all",
  25: "epoch-academia",
  26: "bls-093",
};

export function History({ topic, region }: { topic: number; region: number }) {
  const [id, setId] = useState(related[topic] || "cbo-outlays");
  const [area, setArea] = useState(region);
  const [table, toggle] = useState(false);
  const [period, setPeriod] = useState(0);
  const group = groups.find((g) => g.id === id)!;
  const index = group.area === "national" ? 0 : area === 0 && group.area === "state" ? 1 : area;
  const full = group.points(index);
  const stop = full.at(-1)?.time ?? 0;
  const points = period ? full.filter((x) => x.time > stop - period) : full;
  const periods = (group.monthly ? [3, 6] : [5, 10, 20]).filter((n) => full.length > n);
  return (
    <section className="card past">
      <div className="chart-head">
        <h2>
          <ChartLine size={19} />
          Historical trends
        </h2>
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
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
            <ChevronDown size={16} />
          </label>
          {group.area !== "national" && (
            <label className="choice">
              <select
                aria-label="Historical area"
                value={index}
                onChange={(e) => setArea(+e.target.value)}
              >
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
          {periods.length > 0 && (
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
                    group.area === "national" ? "As published" : regions[index],
                    group.monthly ? p.source.year : p.label,
                    p.value,
                    group.unit === "usd" ? "USD" : p.source.unit === "index" ? "index" : group.unit,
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
        </div>
      </div>
      {points.length >= 2 ? (
        <Trend key={id + "-" + index + "-" + period} group={group} points={points} table={table} />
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
  const gradient = useId();
  useEffect(() => {
    if (!plot.current) return;
    const element = plot.current;
    const obs = new ResizeObserver(() => setWidth(element.clientWidth));
    obs.observe(element);
    return () => obs.disconnect();
  }, [table]);
  const yMax = points[max].value || 1,
    top = 14,
    bottom = 190,
    left = 65,
    right = 22;
  const x = (i: number) =>
    left + ((points[i].time - start.time) * (width - left - right)) / (end.time - start.time);
  const y = (v: number) => bottom - ((bottom - top) * v) / yMax;
  const coords = points.map((pt, i) => [x(i), y(pt.value)]);
  const line = "M" + coords.map(([a, b]) => a + "," + b).join(" L");
  const breaks = points.map((p, i) => i > 0 && p.time - points[i - 1].time > 1);
  const observed = coords
    .map(([a, b], i) => (i === 0 || breaks[i] ? "M" : "L") + a + "," + b)
    .join(" ");
  const current = points[focus ?? points.length - 1];
  const skip = Math.max(1, Math.ceil(points.length / Math.max(3, Math.floor(width / 75))));
  const period = group.monthly
    ? "months in 2025"
    : group.id.startsWith("cbo-") ||
        group.id.startsWith("foia-") ||
        ["people", "households", "paid", "apt-snap", "snap-error"].includes(group.id)
      ? "fiscal years"
      : "years";
  const isIndex = group.id.startsWith("bls");
  const show = (v: number) => (isIndex ? pretty(v, 3) : display(v, unit));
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
              Change · {start.label}–{end.label}
            </span>
            <b>
              {isIndex
                ? (change > 0 ? "+" : "") + pretty(change, 3)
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
                : show(yMax)}
            </b>
          </div>
        </div>
        {table ? (
          <div className="table-wrap trend-table">
            <table>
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
                    <td>{isIndex ? pretty(pt.value, 3) : display(pt.value, unit, "exact")}</td>
                    <td>
                      <a href={pt.source.url} target="_blank" rel="noreferrer">
                        {pt.source.publisher}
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
            aria-valuetext={current.label + " " + show(current.value)}
            tabIndex={0}
            onKeyDown={(e) => {
              if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
                e.preventDefault();
                hover(
                  e.key === "Home"
                    ? 0
                    : e.key === "End"
                      ? points.length - 1
                      : Math.min(
                          points.length - 1,
                          Math.max(
                            0,
                            (focus ?? points.length - 1) + (e.key === "ArrowLeft" ? -1 : 1),
                          ),
                        ),
                );
              }
            }}
            onPointerMove={(e) => {
              const rel = e.clientX - e.currentTarget.getBoundingClientRect().left;
              let near = 0;
              points.forEach((_, i) => {
                if (Math.abs(x(i) - rel) < Math.abs(x(near) - rel)) near = i;
              });
              hover(near);
            }}
            onPointerLeave={() => hover(undefined)}
            onBlur={() => hover(undefined)}
          >
            <svg width="100%" height="224" viewBox={"0 0 " + width + " 224"} aria-hidden="true">
              <defs>
                <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#487aff" stopOpacity=".2" />
                  <stop offset="1" stopColor="#487aff" stopOpacity=".015" />
                </linearGradient>
              </defs>
              {[0, 0.25, 0.5, 0.75, 1].map((k) => (
                <g key={k}>
                  <line
                    x1={left}
                    x2={width - right}
                    y1={y(k * yMax)}
                    y2={y(k * yMax)}
                    stroke="#dce5f4"
                    strokeDasharray="4 4"
                  />
                  <text x={left - 10} y={y(k * yMax) + 4} textAnchor="end">
                    {show(k * yMax)}
                  </text>
                </g>
              ))}
              <path
                d={line + " L" + (width - right) + " " + bottom + " L" + left + " " + bottom + "Z"}
                fill={"url(#" + gradient + ")"}
              />
              {breaks.map(
                (gap, i) =>
                  gap && (
                    <line
                      key={i}
                      x1={x(i - 1)}
                      x2={x(i)}
                      y1={coords[i - 1][1]}
                      y2={coords[i][1]}
                      stroke="#668ee8"
                      strokeWidth="2"
                      strokeDasharray="4 4"
                    />
                  ),
              )}
              <path
                d={observed}
                stroke="#285df0"
                fill="none"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              {points.map((pt, i) => (
                <g key={pt.time}>
                  {points.length <= 16 && (
                    <circle
                      cx={x(i)}
                      cy={y(pt.value)}
                      r="3"
                      strokeWidth="2"
                      stroke="#285df0"
                      fill="white"
                    />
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
                stroke="#789bf4"
                strokeDasharray="3 3"
              />
              <circle
                cx={x(focus ?? points.length - 1)}
                cy={y(current.value)}
                r="5"
                fill="#285df0"
                stroke="white"
                strokeWidth="2"
              />
            </svg>
          </div>
        )}
      </div>
      <div className="trend-note">
        <span>
          {points.length} {period} · {note} {table ? "" : "Select the table to see source values."}
        </span>
        <a href={current.source.url} target="_blank" rel="noreferrer">
          {current.source.publisher}
          <ExternalLink size={13} />
        </a>
      </div>
    </>
  );
}
