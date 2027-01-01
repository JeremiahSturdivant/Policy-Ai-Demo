import moduleUrl from "../target/wasm32-unknown-unknown/release/civiclens.wasm?url";
import population from "../data/population.csv?raw";
import { byId, catalog } from "./catalog";
import type { Lever, Policy } from "./catalog";

export const years = [5, 10, 20];
export const origin = 2025;
export const regions = population
  .trim()
  .split("\n")
  .slice(1)
  .map((row) => row.split(",")[0]);
export type Settings = {
  id: number;
  levers: number[];
  years: number;
  region: number;
  growth: number; // display percent
  midpoint: number;
  snapRate?: number; // whole-caseload participation assumption in percent, SNAP only
};
export type Saved = { settings: Settings; name: string; key: string; created: number };
export type Frame = {
  year: number;
  policy: number[];
  baseline: number[];
  low: number[];
  high: number[];
  changeLow: number[];
  changeHigh: number[];
};
export type Output = { series: Frame[]; end: Frame };
type Module = {
  memory: WebAssembly.Memory;
  observations: () => number;
  describe: (length: number) => number;
  simulate: (...args: number[]) => number;
  seek: (...args: number[]) => number;
  history: () => number;
  rates: () => number;
  default_growth: (region: number) => number;
  contact_count: (id: number, region: number) => number;
};
let rust: Module;
export async function loadEngine() {
  const bytes = moduleUrl.startsWith("data:")
    ? Uint8Array.from(atob(moduleUrl.split(",")[1]), (x) => x.charCodeAt(0))
    : new Uint8Array(await (await fetch(moduleUrl)).arrayBuffer());
  const { instance } = await WebAssembly.instantiate(bytes);
  rust = instance.exports as Module;
}

export const stateCodes =
  "us al ak az ar ca co ct de dc fl ga hi id il in ia ks ky la me md ma mi mn ms mo mt ne nv nh nj nm ny nc nd oh ok or pa ri sc sd tn tx ut vt va wa wv wi wy".split(
    " ",
  );
export function hasRegions(id: number) {
  return [4, 7, 10, 12, 15].includes(id);
}
export function contactCount(id: number, region: number) {
  return rust.contact_count(id, region);
}
export function regionSupported(id: number, region: number) {
  return (
    region === 0 || (hasRegions(id) && (id !== 12 || Number.isFinite(contactCount(12, region))))
  );
}
export function regionName(id: number, region: number) {
  return id === 12 && region === 0 ? "45 jurisdictions" : regions[region];
}
export function historyRows(region: number) {
  const ptr = rust.history() + region * 6 * 4 * 8;
  const data = new Float64Array(rust.memory.buffer, ptr, 6 * 4);
  return Array.from({ length: 6 }, (_, i) => {
    const [population, households, people, paid] = data.slice(i * 4, i * 4 + 4);
    return { year: 2020 + i, population, households, people, paid };
  });
}
export function participation(region: number) {
  return Array.from(
    new Float64Array(rust.memory.buffer, rust.rates() + region * 24, 3),
    (v) => v * 100,
  );
}
export function growthFor(region: number) {
  return Number((rust.default_growth(region) * 100).toFixed(2));
}
export const startingRate: Lever = {
  label: "Starting participation",
  value: 90,
  min: 50,
  max: 100,
  step: 1,
  unit: "%",
  note: "Assumed share of all eligible people enrolled before the new process. The same illustrative 90% starts every location. The federal study covers a different population.",
};
export const snapRateFor = (s: Settings) => s.snapRate ?? startingRate.value;
export function defaults(p: Policy = catalog[0], region = 0): Settings {
  const levers = p.levers.map((l) => l.value);
  if (p.id === 12 && region) {
    levers[2] = Math.round((levers[2] * contactCount(12, region)) / contactCount(12, 0));
  }
  return {
    id: p.id,
    years: 10,
    region,
    growth: growthFor(region),
    midpoint: 4,
    levers,
    ...(p.id === 7 ? { snapRate: startingRate.value } : {}),
  };
}
export function policyFor(s: Settings) {
  return byId.get(s.id)!;
}
function normalize(l: Lever, v: number) {
  return l.unit === "%" ? v / 100 : v;
}
export function entryError(l: Lever, value: number) {
  if (!Number.isFinite(value) || value < l.min || value > l.max)
    return `${l.label} must be between ${l.min} and ${l.max}.`;
  const tick = Math.round((value - l.min) / l.step);
  if (Number((l.min + tick * l.step).toFixed(6)) !== value)
    return `${l.label} must use increments of ${l.step} from ${l.min}.`;
}

export function validationError(s: unknown): string | undefined {
  if (!s || typeof s !== "object") return "Missing scenario settings.";
  const { id, region, years: y, growth, midpoint, levers, snapRate } = s as Settings;
  const p = byId.get(id);
  if (!p) return "Unknown policy model.";
  if (
    !Number.isInteger(region) ||
    region < 0 ||
    region >= regions.length ||
    !regionSupported(id, region)
  )
    return "This location is unavailable for the selected policy.";
  if (!years.includes(y)) return "Choose a horizon of 5, 10 or 20 years.";
  if (!Number.isFinite(growth) || growth < -3 || growth > 5 || growth !== Number(growth.toFixed(2)))
    return "Annual growth must be between −3% and 5%, in steps of 0.01%.";
  if (!Number.isInteger(midpoint) || midpoint < 1 || midpoint > 10)
    return "Half rollout must be between 1 and 10 whole years.";
  if (!Array.isArray(levers) || levers.length !== p.levers.length)
    return "Expected four policy values.";
  for (const [i, l] of p.levers.entries()) {
    const error = entryError(l, levers[i]);
    if (error) return error;
  }
  if (snapRate !== undefined) {
    if (id !== 7) return "Only SNAP automation takes a participation assumption.";
    return entryError(startingRate, snapRate);
  }
}
export function isValid(s: unknown): s is Settings {
  return !validationError(s);
}
export function simulate(s: Settings): Output {
  if (!isValid(s)) throw new Error("Invalid policy parameters");
  const { levers } = policyFor(s);
  const ptr = rust.simulate(
    s.id,
    s.region,
    s.years,
    s.growth / 100,
    s.midpoint,
    ...levers.map((l, i) => normalize(l, s.levers[i])),
    snapRateFor(s) / 100,
  );
  if (!ptr) throw new Error("The simulation could not run");
  const cells = new Float64Array(rust.memory.buffer, ptr, (s.years + 1) * 24);
  let offset = 0;
  const read = () => {
    const row = Array.from(cells.subarray(offset, offset + 4));
    offset += 4;
    return row;
  };
  const series = Array.from({ length: s.years + 1 }, (_, i) => ({
    year: origin + i,
    baseline: read(),
    policy: read(),
    low: read(),
    high: read(),
    changeLow: read(),
    changeHigh: read(),
  }));
  return { series, end: series.at(-1)! };
}

export function encode(s: Settings) {
  const values = [s.id, s.years, s.region, s.growth, s.midpoint, ...s.levers];
  if (s.id === 7) values.push(snapRateFor(s));
  return values.join(",");
}
function parseCode(code: string): Settings | undefined {
  if (!/^[\d.,-]{1,120}$/.test(code)) return;
  const [id, years, region, growth, midpoint, ...levers] = code
    .split(",")
    .map((v) => (v === "" ? NaN : Number(v)));
  // Nine fields are legacy settings. SNAP now records its independent assumption.
  const snapRate = id === 7 && levers.length === 5 ? levers.pop() : undefined;
  return {
    id,
    years,
    region,
    growth,
    midpoint,
    levers,
    ...(snapRate !== undefined ? { snapRate } : {}),
  };
}
export function decode(code: string): Settings | undefined {
  const s = parseCode(code);
  if (isValid(s)) return s;
}
export function decodeError(code: string) {
  return validationError(parseCode(code));
}

export function describe(data: { time: number; value: number }[]) {
  if (data.length > 128 || data.length < 2) throw new Error("Invalid series length");
  const input = new Float64Array(rust.memory.buffer, rust.observations(), data.length * 2);
  data.forEach(({ time, value }, i) => {
    input[i * 2] = time;
    input[i * 2 + 1] = value;
  });
  const ptr = rust.describe(data.length);
  if (!ptr) throw new Error("Check historical dates");
  const [first, last, change, rate, min, max, mean] = new Float64Array(rust.memory.buffer, ptr, 7);
  return { first, last, change, rate, min, max, mean };
}

export function seek(s: Settings, index: number, lever: number, goal: number, atLeast: boolean) {
  const { levers } = policyFor(s);
  const l = levers[lever];
  const ptr = rust.seek(
    s.id,
    s.region,
    s.years,
    s.growth / 100,
    s.midpoint,
    ...levers.map((item, i) => normalize(item, s.levers[i])),
    index,
    lever,
    normalize(l, l.min),
    normalize(l, l.step),
    Math.round((l.max - l.min) / l.step),
    goal,
    Number(atLeast),
    snapRateFor(s) / 100,
  );
  if (!ptr) throw Error("Invalid target");
  const [lower, upper, step, outcome, minAt, maxAt] = new Float64Array(rust.memory.buffer, ptr, 6);
  const valueAt = (i: number) => Number((l.min + i * l.step).toFixed(6));
  const selected = step < 0 ? undefined : valueAt(step);
  return { lower, upper, selected, outcome, minAt: valueAt(minAt), maxAt: valueAt(maxAt) };
}
