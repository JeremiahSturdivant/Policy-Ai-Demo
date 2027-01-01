import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChartNoAxesCombined,
  ChevronDown,
  Maximize2,
  Table2,
} from "lucide-react";
import { change, difference, display } from "./format";
import type { Metric } from "./catalog";
import { hasRegions, regionName } from "./engine";
import type { Output, Frame, Settings } from "./engine";
import { Dialog, Figure, Help } from "./primitives";

export type Comparison = { label: string; result: Output; settings: Settings; savedYears?: number };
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
  const lo = Math.min(...values),
    hi = Math.max(...values);
  const points: Coord[] = values.map((v, i) => [
    2 + (88 * i) / (values.length - 1),
    Math.abs(hi - lo) < 1e-7 ? 20 : 34 - ((v - lo) * 29) / (hi - lo),
  ]);
  const path = line(points);
  return (
    <svg className="sparkline" aria-hidden="true" viewBox="0 0 92 44" preserveAspectRatio="none">
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
export function Kpis({
  result,
  metrics,
  index,
  select,
  compare,
}: {
  result: Output;
  metrics: Metric[];
  index: number;
  select: (m: number) => void;
  compare?: Comparison;
}) {
  return (
    <div className="kpis">
      {metrics.map((m, i) => {
        const value = result.end.policy[i];
        const base = compare ? compare.result.end.policy[i] : result.end.baseline[i];
        const diff = change(value, base, m);
        const Arrow = diff.sign > 0 ? ArrowUpRight : ArrowDownRight;
        return (
          <div className={"card kpi" + (i === index ? " plotted" : "")} key={m.label}>
            <div className="kpi-label">
              {m.label}
              <Help label={m.label} text={m.note} />
            </div>
            <button
              type="button"
              className="stat"
              aria-pressed={i === index}
              onClick={() => select(i)}
              title={"Plot " + m.label}
              aria-label={m.label + " " + display(value, m.unit) + ". Show in chart"}
            >
              {display(value, m.unit)}
            </button>
            <div className="delta">
              <span className={diff.tone}>
                {diff.sign !== 0 && (
                  <>
                    <Arrow aria-hidden="true" strokeWidth={2.5} size={15} />
                    <span className="sr-only">{diff.sign > 0 ? "Up " : "Down "}</span>
                  </>
                )}
                <Figure text={diff.text} />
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
  s: Settings;
  result: Output;
  metrics: Metric[];
  index: number;
  select: (i: number) => void;
  compare?: Comparison;
};
export function LineChart({
  result,
  index,
  metrics,
  compare,
  expanded,
  band,
}: { band: boolean; expanded: boolean } & Omit<ChartProps, "select" | "s">) {
  const holder = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<null | number>(null);
  const [width, setWidth] = useState(680);
  const [height, setHeight] = useState(330);
  useEffect(() => {
    const node = holder.current!;
    const resize = () => {
      setWidth(Math.max(190, node.clientWidth));
      setHeight(expanded ? Math.max(230, node.clientHeight) : node.clientWidth < 520 ? 250 : 330);
    };
    resize();
    const obs = new ResizeObserver(resize);
    obs.observe(node);
    return () => obs.disconnect();
  }, [expanded]);
  const series = result.series;
  const last = series.length - 1;
  const m = metrics[index];
  const unit = m.unit;
  const other = compare?.result.series;
  const { start, stop, ticks } = axis(...range(series, index, band, other));
  const labels = ticks.map((t) => display(t, unit, "axis"));
  const left = Math.max(40, Math.max(...labels.map((t) => t.length)) * 7.3 + 14);
  const right = 20,
    bottom = 35,
    top = 14;
  const x = (i: number) => left + ((width - left - right) * i) / last;
  const y = (val: number) =>
    height - bottom - ((height - bottom - top) * (val - start)) / (stop - start);
  const coords = (k: keyof Omit<Frame, "year">, s = series): Coord[] =>
    s.map((d, i) => [x(i), y(d[k][index])]);
  const points = coords("policy");
  const [endX, endY] = points[last];
  const focus = hover !== null && hover <= last ? hover : null;
  const current = focus !== null ? series[focus] : null;
  const setAt = (pixel: number) => {
    const offset = pixel - holder.current!.getBoundingClientRect().left;
    setHover(
      Math.max(0, Math.min(last, Math.round(((offset - left) * last) / (width - left - right)))),
    );
  };
  const onKey = (e: KeyboardEvent) => {
    const step = focus ?? last;
    const keys: Record<string, number | null> = {
      Home: 0,
      End: last,
      ArrowLeft: step - 1,
      ArrowDown: step - 1,
      ArrowRight: step + 1,
      ArrowUp: step + 1,
      Escape: null,
    };
    if (!Object.hasOwn(keys, e.key) || (e.key === "Escape" && focus === null)) return;
    e.preventDefault();
    const next = keys[e.key];
    setHover(next === null ? null : Math.min(last, Math.max(0, next)));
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
        {ticks.map((v, i) => (
          <g key={i}>
            <line
              x1={left}
              x2={width - right}
              y1={y(v)}
              y2={y(v)}
              className={i === 0 ? "axis-line" : "grid-line"}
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
        {band && <path d={bandPath} className="band-area" />}
        <path d={line(coords("baseline"))} className="series-baseline" />
        {other && <path d={line(coords("policy", other))} className="series-comparison" />}
        <path d={line(points)} className="series-policy" />
        <circle cx={endX} cy={endY} r={4.5} className="mark-policy" />
        {focus === null && (
          <text
            x={endX}
            y={endY < top + 22 ? endY + 22 : endY - 12}
            textAnchor="end"
            className="end-value"
          >
            {display(series[last].policy[index], unit)}
          </text>
        )}
        {focus !== null && current && (
          <g>
            <path
              d={"M" + x(focus) + " " + top + "V" + (height - bottom)}
              className="cursor-line"
            />
            <circle cx={x(focus)} cy={y(current.baseline[index])} r={4} className="mark-baseline" />
            <circle cx={x(focus)} cy={y(current.policy[index])} r={5} className="mark-policy" />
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
            {current.year}, {m.label}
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
              10th to 90th{" "}
              <b>
                {display(current.low[index], unit)} to {display(current.high[index], unit)}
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
    <div
      className="table-wrap projection-table"
      role="region"
      aria-label={m.label + " projections, scroll for more columns and years"}
      tabIndex={0}
    >
      <table>
        <caption className="sr-only">Yearly {m.label} projections</caption>
        <thead>
          <tr>
            <th>Year</th>
            <th>With policy</th>
            <th>Baseline</th>
            <th>Change vs baseline</th>
            {compare && (
              <>
                <th>Comparison</th>
                <th>Change vs comparison</th>
              </>
            )}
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
              {compare && (
                <>
                  <td>{fmt(compare.result.series[k].policy[index])}</td>
                  <td>
                    {difference(
                      p.policy[index],
                      compare.result.series[k].policy[index],
                      m.unit,
                      true,
                    )}
                  </td>
                </>
              )}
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
  const { s, index, metrics, select, compare, result } = props;
  const [band, setBand] = useState(true);
  const [table, setTable] = useState(false);
  const [large, setLarge] = useState(false);
  const Switch = table ? ChartNoAxesCombined : Table2;
  const selectLabel = table ? "Show chart" : "Show data table";
  const content = (expanded: boolean) => (
    <section className="card chart">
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
            <i className="key policy" />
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
          <div className="band-control">
            <button
              type="button"
              aria-pressed={band}
              onClick={() => setBand(!band)}
              className={!band ? "off" : ""}
            >
              <i className="key band" />
              Growth &amp; rollout range
            </button>
            <Help
              label="Growth and rollout range"
              text="The shading spans the 10th to 90th percentiles of 512 scenarios. Only annual workload growth and rollout timing vary. No statistical confidence level is implied. Select the range to hide or show it."
            />
          </div>
        </div>
      )}
      {table ? (
        <DataTable series={result.series} index={index} m={metrics[index]} compare={compare} />
      ) : (
        <LineChart {...props} expanded={expanded} band={band} />
      )}
      <p className="chart-note minor">
        {hasRegions(s.id) && <strong>{regionName(s.id, s.region)} · </strong>}
        {result.series[0].year}–{result.end.year}
        {(table || band) &&
          " · The range shows the middle 80% of projected levels as growth and rollout vary. Policy effectiveness stays fixed."}
        {table && " Scroll to see all years and columns."}
      </p>
    </section>
  );
  return (
    <>
      {content(false)}
      {large && (
        <Dialog title="Impact over time" close={() => setLarge(false)} wide>
          {content(true)}
        </Dialog>
      )}
    </>
  );
}
