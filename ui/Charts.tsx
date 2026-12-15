import { useId, useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChartNoAxesCombined,
  ChevronDown,
  CircleDollarSign,
  Clock3,
  Gauge,
  Landmark,
  Maximize2,
  Percent,
  Table2,
  Users,
  FileText,
} from "lucide-react";
import { change, difference, display } from "./format";
import type { Metric, Unit } from "./catalog";
import type { Output, Frame, Settings } from "./engine";
import { Dialog, Help } from "./primitives";

export type Comparison = { label: string; result: Output; settings: Settings };
type Coord = [number, number];
function line(points: Coord[]) {
  if (!points.length) return "";
  // Monotone cubic Hermite interpolation. Prevent overshooting a local
  // extremum or dipping below a zero-valued queue.
  const slope = (i: number) => points[i + 1][1] - points[i][1];
  const tangent = (i: number) => {
    if (i === 0) return slope(i);
    if (i === points.length - 1) return slope(i - 1);
    const l = slope(i - 1),
      r = slope(i);
    return r * l <= 0 ? 0 : (2 * r * l) / (r + l);
  };
  let result = "M" + points[0].join(",");
  for (let i = 1; i < points.length; i++) {
    const [a, b] = points[i - 1],
      [x, y] = points[i],
      d = (x - a) / 3;
    result += " C" + [a + d, b + tangent(i - 1) / 3, x - d, y - tangent(i) / 3, x, y].join(",");
  }
  return result;
}

export function Spark({ values }: { values: number[] }) {
  const gradient = useId(),
    lo = Math.min(...values),
    hi = Math.max(...values);
  const points: Coord[] = values.map((v, i) => [
    2 + (88 * i) / (values.length - 1),
    Math.abs(hi - lo) < 1e-7 ? 20 : 34 - ((v - lo) * 29) / (hi - lo),
  ]);
  const path = line(points);
  return (
    <svg className="sparkline" aria-hidden="true" viewBox="0 0 92 44" preserveAspectRatio="none">
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity=".22" />
          <stop offset="100%" stopColor="currentColor" stopOpacity=".01" />
        </linearGradient>
      </defs>
      <path d={path + " L90 44 L2 44Z"} fill={"url(#" + gradient + ")"} />
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
function metricIcon(unit: Unit, i: number) {
  if (unit === "people") return Users;
  if (unit === "pct" || unit === "pp") return Percent;
  if (unit === "usd") return [Landmark, CircleDollarSign, CircleDollarSign][i];
  if (unit === "days" || unit === "hours") return Clock3;
  return [FileText, ChartNoAxesCombined, Gauge][i];
}
export function Kpis({
  result,
  metrics,
  select,
  compare,
}: {
  result: Output;
  metrics: Metric[];
  select: (m: number) => void;
  compare?: Comparison;
}) {
  return (
    <div className="kpis">
      {metrics.slice(0, 3).map((m, i) => {
        const value = result.end.policy[i];
        const base = compare ? compare.result.end.policy[i] : result.end.baseline[i];
        const diff = change(value, base, m);
        const Icon = metricIcon(m.unit, i);
        const Arrow = diff.sign > 0 ? ArrowUpRight : ArrowDownRight;
        return (
          <div className={"card kpi kpi-" + i} key={m.label}>
            <div className="kpi-label">
              <span className="tile">
                <Icon size={17} />
              </span>
              {m.label}
              <Help label={m.label} text={m.note} />
            </div>
            <button
              type="button"
              className="stat"
              onClick={() => select(i)}
              title={"Plot " + m.label}
              aria-label={m.label + " " + display(value, m.unit) + ". Show in chart"}
            >
              {display(value, m.unit)}
            </button>
            <div className="delta">
              <span className={diff.tone}>
                {diff.sign !== 0 && <Arrow strokeWidth={2.5} size={15} />}
                {diff.text}
              </span>{" "}
              vs {compare ? "comparison" : "baseline"}
            </div>
            <Spark values={result.series.map((t) => t.policy[i])} />
          </div>
        );
      })}
    </div>
  );
}

export function axis(min: number, max: number) {
  if (max - min <= Math.max(1e-8, Math.abs(max) * 1e-8)) {
    if (max === 0) return { start: 0, stop: 1, ticks: [0, 0.25, 0.5, 0.75, 1] };
    min = max * 0.85;
    max *= 1.15;
  }
  const unrounded = (max - min) / 4;
  const power = Math.pow(10, Math.floor(Math.log10(unrounded)));
  const inc =
    ([1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10].find((n) => n >= unrounded / power) ?? 10) *
    power;
  const start = Math.floor(min / inc) * inc,
    stop = Math.ceil(max / inc) * inc;
  return {
    start,
    stop,
    ticks: Array.from({ length: 1 + Math.round((stop - start) / inc) }, (_, i) => start + inc * i),
  };
}

type ChartProps = {
  result: Output;
  metrics: Metric[];
  index: number;
  select: (i: number) => void;
  compare?: Comparison;
  expanded?: boolean;
  open?: () => void;
};
export function LineChart({
  result,
  index,
  metrics,
  compare,
  expanded = false,
  band,
}: { band: boolean } & Omit<ChartProps, "select">) {
  const holder = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<null | number>(null);
  const id = useId();
  const [width, setWidth] = useState(680);
  useEffect(() => {
    const node = holder.current!;
    const resize = () => setWidth(Math.max(190, node.clientWidth));
    resize();
    const obs = new ResizeObserver(resize);
    obs.observe(node);
    return () => obs.disconnect();
  }, []);
  const series = result.series;
  const last = series.length - 1;
  const m = metrics[index];
  const unit = m.unit;
  const height = expanded
    ? Math.max(230, Math.min(490, window.innerHeight - 260))
    : width < 520
      ? 235
      : 250;
  const other = compare?.result.series;
  const { start, stop, ticks } = axis(...range(series, index, band, other));
  const labels = ticks.map((t) => display(t, unit, "axis"));
  const left = Math.max(
    40,
    Math.max(...labels.map((t) => t.length)) * (width < 500 ? 6.4 : 7.1) + 14,
  );
  const right = 20,
    bottom = 35,
    top = 14;
  const x = (i: number) => left + ((width - left - right) * i) / last;
  const y = (val: number) =>
    height - bottom - ((height - bottom - top) * (val - start)) / (stop - start);
  const coords = (k: keyof Omit<Frame, "year">, s = series): Coord[] =>
    s.map((d, i) => [x(i), y(d[k][index])]);
  const points = coords("policy");
  const focus = hover !== null && hover <= last ? hover : null;
  const current = focus !== null ? series[focus] : null;
  const setAt = (pixel: number) => {
    const offset = pixel - holder.current!.getBoundingClientRect().left;
    setHover(
      Math.max(0, Math.min(last, Math.round(((offset - left) * last) / (width - left - right)))),
    );
  };
  const onKey = (e: KeyboardEvent) => {
    if (["ArrowRight", "ArrowLeft", "Home", "End", "Escape"].includes(e.key)) {
      e.preventDefault();
      setHover(
        e.key === "Escape"
          ? null
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? last
              : Math.max(0, Math.min(last, (focus ?? 0) + (e.key === "ArrowRight" ? 1 : -1))),
      );
    }
  };
  const skip =
    last <= 5 ? (width < 300 ? 2 : 1) : width < 640 ? (last === 10 ? 2 : 5) : last === 20 ? 2 : 1;
  const bandPath =
    line(coords("high")) + " " + line(coords("low").reverse()).replace(/^M/, "L") + "Z";
  return (
    <div
      className="plot"
      ref={holder}
      role="slider"
      aria-label={m.label + " projection by year"}
      aria-valuemin={series[0].year}
      aria-valuemax={series[last].year}
      aria-valuenow={(current ?? series[last]).year}
      aria-valuetext={describe(current ?? series[last], m, index, band, compare, focus ?? last)}
      tabIndex={0}
      onKeyDown={onKey}
      onBlur={() => setHover(null)}
      onFocus={(e) => {
        if (e.target.matches(":focus-visible")) setHover(last);
      }}
      onPointerMove={(e) => setAt(e.clientX)}
      onPointerDown={(e) => setAt(e.clientX)}
      onPointerLeave={(e) => {
        if (e.pointerType !== "touch") setHover(null);
      }}
    >
      <svg width="100%" height={height} viewBox={"0 0 " + width + " " + height} aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#427eff" stopOpacity=".15" />
            <stop offset="1" stopColor="#427eff" stopOpacity=".008" />
          </linearGradient>
        </defs>
        {ticks.map((v, i) => (
          <g key={i}>
            <line
              x1={left}
              x2={width - right}
              y1={y(v)}
              y2={y(v)}
              stroke="#dce3f0"
              strokeDasharray={i === 0 ? undefined : "4 4"}
            />
            <text x={left - 12} y={y(v) + 4} textAnchor="end">
              {labels[i]}
            </text>
          </g>
        ))}
        {series.map(
          ({ year }, i) =>
            (i % skip === 0 || i === last) && (
              <text key={i} textAnchor="middle" x={x(i)} y={height - 8}>
                {year}
              </text>
            ),
        )}
        <path
          fill={"url(#" + id + ")"}
          d={
            line(points) +
            " L" +
            x(last) +
            " " +
            (height - bottom) +
            " L" +
            left +
            " " +
            (height - bottom) +
            "Z"
          }
        />
        {band && <path d={bandPath} fill="#4079ff" opacity=".15" />}
        <path
          d={line(coords("baseline"))}
          fill="none"
          stroke="#92a0b7"
          strokeWidth="2.3"
          strokeDasharray="6 6"
          strokeLinecap="round"
        />
        {other && (
          <path
            d={line(coords("policy", other))}
            stroke="#9250d8"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray="9 3"
            fill="none"
          />
        )}
        <path d={line(points)} stroke="#285df0" strokeWidth="3" strokeLinecap="round" fill="none" />
        {points.map(
          ([px, py], i) =>
            (i % skip === 0 || i === last) && (
              <circle
                key={i}
                cx={px}
                cy={py}
                r={i === last ? 4.5 : 3.5}
                fill={i === last ? "#285df0" : "white"}
                stroke="#285df0"
                strokeWidth={2.2}
              />
            ),
        )}
        {focus !== null && current && (
          <g>
            <path
              d={"M" + x(focus) + " " + top + "V" + (height - bottom)}
              stroke="#7e91b9"
              strokeDasharray="3 4"
            />
            <circle
              cx={x(focus)}
              cy={y(current.baseline[index])}
              r={4.5}
              stroke="white"
              strokeWidth="2"
              fill="#8ca0bc"
            />
            <circle
              cx={x(focus)}
              cy={y(current.policy[index])}
              r={6}
              stroke="white"
              strokeWidth="2"
              fill="#275af2"
            />
          </g>
        )}
      </svg>
      {focus !== null && current && (
        <div
          className="plot-tip"
          style={{
            left: Math.max(0, Math.min(width - 208, x(focus) + (x(focus) > width / 2 ? -222 : 14))),
            top: 10,
          }}
        >
          <strong>
            {current.year} · {m.label}
          </strong>
          <p>
            With policy <b>{display(current.policy[index], unit)}</b>
          </p>
          <p>
            Baseline <b>{display(current.baseline[index], unit)}</b>
          </p>
          {other && (
            <p>
              Comparison <b>{display(other[focus].policy[index], unit)}</b>
            </p>
          )}
          {band && (
            <p>
              10th–90th{" "}
              <b>
                {display(current.low[index], unit)} – {display(current.high[index], unit)}
              </b>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
function range(series: Frame[], index: number, band: boolean, other?: Frame[]): [number, number] {
  const vs = series.flatMap((v) => [
    v.policy[index],
    v.baseline[index],
    ...(band ? [v.low[index], v.high[index]] : []),
  ]);
  if (other) vs.push(...other.map((v) => v.policy[index]));
  return [Math.min(...vs), Math.max(...vs)];
}
function describe(
  row: Frame,
  m: Metric,
  i: number,
  band: boolean,
  c: Comparison | undefined,
  k: number,
) {
  return [
    row.year,
    "Policy " + display(row.policy[i], m.unit),
    "baseline " + display(row.baseline[i], m.unit),
    band ? "range " + display(row.low[i], m.unit) + " to " + display(row.high[i], m.unit) : "",
    c ? "comparison " + display(c.result.series[k].policy[i], m.unit) : "",
  ]
    .filter(Boolean)
    .join(", ");
}

export function DataTable({
  series,
  index,
  m,
  compare,
}: {
  series: Frame[];
  index: number;
  m: Metric;
  compare?: Comparison;
}) {
  const fmt = (v: number) => display(v, m.unit, "exact");
  return (
    <div className="table-wrap projection-table" tabIndex={0}>
      <table>
        <caption className="sr-only">Yearly {m.label} projections</caption>
        <thead>
          <tr>
            <th>Year</th>
            <th>With policy</th>
            <th>Baseline</th>
            <th>Difference</th>
            {compare && <th>Comparison</th>}
            <th>10th pct.</th>
            <th>90th pct.</th>
          </tr>
        </thead>
        <tbody>
          {series.map((p, k) => (
            <tr key={k}>
              <th scope="row">{p.year}</th>
              <td>{fmt(p.policy[index])}</td>
              <td>{fmt(p.baseline[index])}</td>
              <td>{difference(p.policy[index], p.baseline[index], m.unit, true)}</td>
              {compare && <td>{fmt(compare.result.series[k].policy[index])}</td>}
              <td>{fmt(p.low[index])}</td>
              <td>{fmt(p.high[index])}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Chart(props: ChartProps) {
  const { index, metrics, select, compare, result, expanded } = props;
  const [band, setBand] = useState(true);
  const [table, setTable] = useState(false);
  const [large, setLarge] = useState(false);
  const Switch = table ? ChartNoAxesCombined : Table2;
  const selectLabel = table ? "Show chart" : "Show data table";
  const content = (
    <>
      <div className="chart-head">
        {!expanded && <h3>Impact over time</h3>}
        <div className="chart-actions">
          <label className="choice">
            <select
              aria-label="Chart metric"
              value={index}
              onChange={(e) => select(+e.target.value)}
            >
              {metrics.map((v, i) => (
                <option key={i} value={i}>
                  {v.label}
                </option>
              ))}
            </select>
            <ChevronDown size={16} />
          </label>
          <button
            className="icon-btn"
            title={selectLabel}
            aria-label={selectLabel}
            onClick={() => setTable(!table)}
          >
            <Switch size={17} />
          </button>
          {!expanded && (
            <button
              className="icon-btn expand-btn"
              title="Expand chart"
              aria-label="Expand chart"
              onClick={() => setLarge(true)}
            >
              <Maximize2 size={16} />
            </button>
          )}
        </div>
      </div>
      {!table && (
        <div className="legend">
          <span>
            <i className="key blue" />
            With policy
          </span>
          <span>
            <i className="key dashed" />
            Baseline
          </span>
          {compare && (
            <span title={compare.label}>
              <i className="key violet" />
              Comparison
            </span>
          )}
          <button
            type="button"
            aria-pressed={band}
            onClick={() => setBand(!band)}
            className={!band ? "off" : ""}
          >
            <i className="key band" />
            Uncertainty range
          </button>
          <Help
            label="Uncertainty range"
            text="10th to 90th percentiles from 512 runs varying workload growth and rollout timing. This shows assumption sensitivity, not statistical confidence. Select to hide or show."
          />
        </div>
      )}
      {table ? (
        <DataTable series={result.series} index={index} m={metrics[index]} compare={compare} />
      ) : (
        <LineChart {...props} band={band} />
      )}
    </>
  );
  return (
    <section className="card chart">
      {content}
      {large && (
        <Dialog title="Impact over time" close={() => setLarge(false)} wide>
          <Chart {...props} expanded />
        </Dialog>
      )}
    </section>
  );
}
