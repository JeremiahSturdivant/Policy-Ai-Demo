import type { Unit, Lever, Metric } from "./catalog";
export const pretty = (v: number, precision = 0) =>
  v.toLocaleString("en-US", { maximumFractionDigits: precision });
export function leverValue(l: Lever, n: number) {
  const v = pretty(n, 2);
  return l.unit === "$"
    ? "$" + v
    : l.unit === "$M"
      ? "$" + v + "M"
      : l.unit === "min"
        ? v + " min"
        : v + l.unit;
}
const suffix: Record<Unit, string> = {
  usd: "",
  hours: " h",
  people: "",
  count: "",
  days: " days",
  pct: "%",
  pp: " pp",
  staff: " FTE",
};
export const units: Record<Unit, string> = {
  usd: "USD",
  hours: "hours",
  people: "people",
  count: "count",
  days: "days",
  pct: "%",
  pp: "pp",
  staff: "FTE",
};
export function display(
  value: number,
  unit: Unit,
  precision: "axis" | "compact" | "exact" = "compact",
) {
  const v = Math.abs(value) < 1e-7 ? 0 : value;
  const prefix = (v < 0 ? "−" : "") + (unit === "usd" ? "$" : "");
  const a = Math.abs(v);
  const divider =
    precision === "exact"
      ? 1
      : a >= 1e12
        ? 1e12
        : a >= 1e9
          ? 1e9
          : a >= 1e6
            ? 1e6
            : a >= (precision === "axis" ? 1000 : 10000)
              ? 1000
              : 1;
  const number = a / divider;
  const abbr =
    divider === 1e12
      ? "T"
      : divider === 1e9
        ? "B"
        : divider === 1e6
          ? "M"
          : divider === 1000
            ? "K"
            : "";
  let digits =
    divider > 1
      ? number < 10
        ? 2
        : 1
      : unit === "pct" || unit === "days" || unit === "staff"
        ? 1
        : unit === "pp" || unit === "usd"
          ? 2
          : 0;
  if (precision === "axis") digits = 4;
  if (a > 0 && a < 1) digits = Math.max(digits, 2);
  if (precision === "exact") {
    if (["hours", "count", "people"].includes(unit)) digits = 0;
    else if (unit === "pct" || unit === "days" || unit === "staff") digits = 2;
  }
  return prefix + pretty(number, digits) + abbr + suffix[unit];
}
export const tiny = (x: number) => Math.abs(x) < 1e-7;
export function change(actual: number, base: number, m: Metric) {
  const diff = actual - base;
  const sign = tiny(diff) ? 0 : Math.sign(diff);
  const direction = m.better === "up" ? 1 : m.better === "down" ? -1 : 0;
  const pct = m.unit === "pct" || m.unit === "pp";
  const v = Math.abs(diff);
  const relative = base > 0 && !pct;
  const delta = relative ? (v / base) * 100 : v;
  const text =
    sign === 0
      ? "No change"
      : pct || relative
        ? (delta < 0.1 ? "<0.1" : pretty(delta, 1)) + (pct ? " pp" : "%")
        : display(delta, m.unit);
  return {
    sign,
    text,
    tone: direction * sign === 1 ? "good" : direction * sign === -1 ? "caution" : "neutral",
  };
}
export function difference(value: number, ref: number, unit: Unit, exact = false) {
  const delta = value - ref;
  return (
    (delta > 1e-7 ? "+" : "") +
    display(delta, unit === "pct" ? "pp" : unit, exact ? "exact" : "compact")
  );
}

// A rounded maximum must never look like an attainable threshold when the
// unrounded value falls short. Increase precision only near a cut-off.
export function targetValue(value: number, unit: Unit, threshold?: number) {
  let precision = unit === "pct" || unit === "pp" ? 4 : 2;
  if (value === threshold) precision = 6;
  else if (
    threshold !== undefined &&
    Number(value.toFixed(precision)) === Number(threshold.toFixed(precision))
  ) {
    precision = Math.min(
      15,
      Math.max(precision, 1 - Math.floor(Math.log10(Math.abs(value - threshold)))),
    );
  }
  return (unit === "usd" ? "$" : "") + pretty(value, precision) + suffix[unit];
}
