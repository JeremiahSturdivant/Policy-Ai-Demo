import { decode, decodeError, encode, isValid, snapRateFor } from "./engine";
import type { Saved, Settings } from "./engine";

export type RecordEntry = Saved & { metric?: number; legacy?: boolean };
export type ScenarioView = {
  settings: Settings;
  metric: number;
  comparison?: RecordEntry;
  legacy?: boolean;
};

const version = "2";
export const revisedNotice =
  "This scenario uses an older format. The revised models can give different results. Review the starting assumptions.";

// Only the two sets of numerical inputs and the plotted outcome travel in a link.
// Saved names, local record identifiers and timestamps stay in this browser.
export function viewCode(view: {
  settings: Settings;
  metric: number;
  comparison?: { settings: Settings };
}) {
  const { settings, metric, comparison } = view;
  return (
    encode(settings) +
    "?v=" +
    version +
    "&metric=" +
    metric +
    (comparison ? "&compare=" + encode(comparison.settings) : "")
  );
}

type ParsedView = { view: ScenarioView; error?: never } | { view?: never; error: string };

export function parseView(code: string): ParsedView {
  const [raw, query, extra] = code.split("?");
  const settings = decode(raw);
  if (!settings) return { error: decodeError(raw) || "Check the scenario settings." };
  if (query === undefined) return { view: { settings, metric: 0, legacy: true } };
  const options = new URLSearchParams(query);
  if (options.get("v") !== version)
    return { error: "This scenario version is unsupported. Ask for a new link." };
  if (settings.id === 7 && settings.snapRate === undefined)
    return { error: "This SNAP scenario is missing its starting participation assumption." };
  const index = options.get("metric");
  if (
    extra !== undefined ||
    !index ||
    !/^[0-3]$/.test(index) ||
    [...options.keys()].some(
      (k) => !["v", "metric", "compare"].includes(k) || options.getAll(k).length > 1,
    )
  )
    return { error: "Check the selected outcome and the scenario link format." };
  const view: ScenarioView = { settings, metric: Number(index) };
  const reference = options.get("compare");
  if (reference !== null) {
    const other = decode(reference);
    if (!other) return { error: decodeError(reference) || "Check the comparison settings." };
    if (other.id === 7 && other.snapRate === undefined)
      return { error: "The comparison is missing its starting participation assumption." };
    if (other.id !== settings.id || other.region !== settings.region)
      return { error: "Both scenarios must use the same policy and location." };
    view.comparison = { key: "", created: 0, name: "Shared scenario", settings: other };
  }
  return { view };
}

const legacyKey = "civiclens.scenarios.v1";
const prefix = "civiclens.scenarios.v2.";
const recordKey = (key: string) => prefix + "record." + key;
const nameKey = (key: string) => prefix + "name." + key;
export const storageUnavailable =
  "Browser storage is unavailable. Export a report or copy a scenario code to keep your settings.";

function validEntry(row: RecordEntry, legacy = false) {
  return (
    row &&
    isValid(row.settings) &&
    typeof row.name === "string" &&
    typeof row.key === "string" &&
    !!row.key &&
    Number.isFinite(row.created) &&
    (legacy || row.settings.id !== 7 || row.settings.snapRate !== undefined) &&
    ((legacy && row.metric === undefined) ||
      (row.metric !== undefined &&
        Number.isInteger(row.metric) &&
        row.metric >= 0 &&
        row.metric < 4))
  );
}

// The v1 array stays read-only. A per-key deletion marker shadows an old entry.
// Independent record keys keep a stale tab from replacing another tab's saves.
export function loadSaved() {
  const items: RecordEntry[] = [];
  let warning = "";
  const parse = (raw: string) => {
    try {
      return JSON.parse(raw);
    } catch {
      warning = "Some saved data could not be read. Existing records have been left in place.";
      return null;
    }
  };
  try {
    const accept = (item: RecordEntry) => {
      items.push({ ...item, name: localStorage.getItem(nameKey(item.key)) ?? item.name });
    };
    const old = parse(localStorage.getItem(legacyKey) ?? "[]");
    if (Array.isArray(old)) {
      for (const row of old) {
        if (!validEntry(row, true))
          warning = "Some older settings are incompatible with this model.";
        else if (!localStorage.getItem(recordKey(row.key))) accept({ ...row, legacy: true });
      }
    } else if (!warning) warning = "Older saved data could not be read.";
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(recordKey(""))) continue;
      const raw = localStorage.getItem(key);
      if (raw === null || raw === "deleted") continue;
      const row = parse(raw);
      if (validEntry(row) && key === recordKey(row.key)) accept(row);
      else warning = "Some saved settings are incompatible with this model.";
    }
  } catch {
    warning = storageUnavailable;
  }
  return { items: items.sort((a, b) => b.created - a.created), warning };
}

export function watchSaved(refresh: () => void) {
  const sync = ({ key }: StorageEvent) => {
    if (key === null || key === legacyKey || key.startsWith(prefix)) refresh();
  };
  window.addEventListener("storage", sync);
  refresh();
  return () => window.removeEventListener("storage", sync);
}

export function saveRecord(name: string, settings: Settings, metric: number) {
  if (settings.id === 7) settings = { ...settings, snapRate: snapRateFor(settings) };
  const key = Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) =>
    n.toString(16).padStart(8, "0"),
  ).join("");
  localStorage.setItem(
    recordKey(key),
    JSON.stringify({ key, created: Date.now(), settings, metric, name }),
  );
}

export function changeRecord(item: RecordEntry, name?: string) {
  const current = loadSaved().items.find((other) => item.key === other.key);
  if (!current || current.name !== item.name) return false;
  // Separating names from settings means even a racing rename cannot recreate
  // an entry removed in another tab.
  if (name !== undefined) localStorage.setItem(nameKey(item.key), name);
  else {
    if (item.legacy) localStorage.setItem(recordKey(item.key), "deleted");
    else localStorage.removeItem(recordKey(item.key));
    localStorage.removeItem(nameKey(item.key));
  }
  return true;
}
