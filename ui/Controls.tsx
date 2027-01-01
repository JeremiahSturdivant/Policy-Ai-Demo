import { useState, useId, useEffect } from "react";
import type { CSSProperties } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Globe2,
  RotateCcw,
  Search,
  Settings2,
  X,
} from "lucide-react";
import type { Lever, Policy } from "./catalog";
import { catalog } from "./catalog";
import {
  defaults,
  growthFor,
  entryError,
  snapRateFor,
  startingRate,
  policyFor,
  regions,
  years,
  regionSupported,
  regionName,
} from "./engine";
import type { Settings } from "./engine";
import { leverValue, pretty } from "./format";
import { Help, Dialog } from "./primitives";

const aliases: Record<number, string> = {
  1: "congressional bargaining federal budgeting",
  2: "bill text legislation amendments statute",
  3: "legislation simulation pre law consequences",
  4: "rule simulation unintended consequences public policy benefits",
  5: "bureaucratic agency implementation delays backlogs records",
  6: "red tape duplicate bureaucracy forms",
  7: "welfare administration food stamps public assistance benefits access",
  8: "college financial aid welfare public assistance forms",
  9: "effectiveness performance accountability government monitoring",
  10: "citizens free access policy analysis",
  11: "defunding police demilitarization spending",
  12: "dispatch 911 civilian crisis response",
  13: "independent oversight police complaints",
  14: "defunding redistribution reinvestment police social services",
  15: "prevention preventive social investment hotline mental health",
  16: "institutional bias discrimination fairness equality algorithmic",
  17: "democratic transparency democracy",
  18: "regulation publicly funded independent authority",
  19: "separating ai systems branches of government",
  20: "corporate ownership public private generative ai",
  23: "mass surveillance predictive policing",
  24: "child exploitation content moderation graphic",
  25: "reform policy education generative ai schools",
  26: "equitable economic benefits productivity distribution automation income",
};
export function searchPolicies(p: Policy, term: string) {
  const text = [
    aliases[p.id],
    p.name,
    p.description,
    p.category,
    p.calculation,
    p.limit,
    ...p.metrics.map((m) => m.label),
    ...p.levers.map((l) => l.label),
  ]
    .join(" ")
    .toLowerCase();
  return term
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
}
export function SearchBox({
  value,
  change,
  placeholder,
  focus = false,
}: {
  value: string;
  change: (v: string) => void;
  placeholder: string;
  focus?: boolean;
}) {
  return (
    <div className="search-field">
      <Search size={18} />
      <input
        type="search"
        placeholder={placeholder}
        value={value}
        data-autofocus={focus ? "yes" : undefined}
        onChange={(e) => change(e.target.value)}
        aria-label={placeholder}
      />
      {value && (
        <button className="icon-btn" aria-label="Clear search" onClick={() => change("")}>
          <X size={16} />
        </button>
      )}
    </div>
  );
}

function PolicyChooser({
  current,
  choose,
  close,
}: {
  current: number;
  choose: (p: Policy) => void;
  close: () => void;
}) {
  const [search, setSearch] = useState("");
  const options = catalog.filter((p) => searchPolicies(p, search));
  return (
    <Dialog title="Select a policy" close={close} className="chooser">
      <div className="chooser-search">
        <SearchBox
          focus
          placeholder={"Search " + catalog.length + " policy models"}
          value={search}
          change={setSearch}
        />
      </div>
      <div className="chooser-list">
        {options.map((p) => (
          <button
            className={p.id === current ? "option active" : "option"}
            key={p.id}
            onClick={() => {
              choose(p);
              close();
            }}
          >
            <p.icon size={18} />
            <span>
              <strong>{p.name}</strong>
              <small>{p.category}</small>
            </span>
            {current === p.id ? <Check size={18} /> : <ChevronRight size={16} />}
          </button>
        ))}
        {!options.length && <p className="empty">No matching policies. Try a different term.</p>}
      </div>
    </Dialog>
  );
}
function Slider({ lever: l, n, update }: { lever: Lever; n: number; update: (v: number) => void }) {
  const [draft, setDraft] = useState<string>();
  const id = useId();
  const val = leverValue(l, n);
  const [error, showError] = useState("");
  const onCommit = () => {
    if (draft === undefined) return;
    const next = draft.trim() === "" ? NaN : Number(draft);
    const invalid = entryError(l, next);
    showError(invalid ? invalid + " Kept " + val + "." : "");
    if (!invalid && next !== n) update(next);
    setDraft(undefined);
  };
  return (
    <div className="slider">
      <div className="slider-label">
        <label htmlFor={id}>{l.label}</label>
        <Help label={l.label} text={l.note} />
        {draft === undefined ? (
          <button
            className="slide-value"
            type="button"
            title="Enter a value"
            aria-label={"Edit " + l.label + " value, " + val}
            onClick={() => {
              showError("");
              setDraft(String(n));
            }}
          >
            {val}
          </button>
        ) : (
          <input
            className="slide-value"
            type="number"
            aria-label={"Exact " + l.label}
            autoFocus
            aria-invalid={!!error}
            aria-describedby={error ? id + "-error" : undefined}
            min={l.min}
            max={l.max}
            step={l.step}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              showError("");
              setDraft(e.target.value);
            }}
            value={draft}
            onBlur={onCommit}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                const invalid = entryError(l, e.currentTarget.valueAsNumber);
                if (invalid) showError(invalid);
                else e.currentTarget.blur();
              } else if (e.key === "Escape") {
                showError("");
                setDraft(undefined);
              }
            }}
          />
        )}
      </div>
      <input
        id={id}
        type="range"
        value={n}
        step={l.step}
        min={l.min}
        max={l.max}
        aria-valuetext={val}
        style={{ "--progress": ((n - l.min) / (l.max - l.min)) * 100 + "%" } as CSSProperties}
        onChange={(e) => {
          showError("");
          update(+e.target.value);
        }}
      />
      {error && (
        <p id={id + "-error"} className="input-error" role="alert">
          {error}
        </p>
      )}
      <div className="ends">
        <span>{leverValue(l, l.min)}</span>
        <span>{leverValue(l, l.max)}</span>
      </div>
    </div>
  );
}
export function Controls({
  s,
  set,
  choose,
  reset,
}: {
  s: Settings;
  set: (s: Settings) => void;
  choose: (p: Policy) => void;
  reset: () => void;
}) {
  const [picker, showPicker] = useState(false);
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState(false);
  const p = policyFor(s);
  useEffect(() => setMore(false), [s.id]);
  return (
    <aside className={"card controls" + (open ? " mobile-open" : "")}>
      <div className="panel-head">
        <h2>Scenario controls</h2>
        <button className="reset" onClick={reset}>
          <RotateCcw size={14} />
          Reset
        </button>
      </div>
      <div className="settings">
        <div className="policy-field">
          <div className="field-name">
            Policy model <Help label={p.name} text={p.description} />
          </div>
          <button
            type="button"
            aria-label={"Select policy model, " + p.name}
            aria-haspopup="dialog"
            className="model-select"
            onClick={() => showPicker(true)}
          >
            <p.icon size={18} />
            <span>{p.name}</span>
            <ChevronDown size={17} />
          </button>
        </div>
        <button
          className="mobile-toggle"
          aria-label={open ? "Hide scenario parameters" : "Adjust scenario parameters"}
          onClick={() => setOpen(!open)}
          aria-expanded={open}
        >
          <Settings2 size={16} />
          <span>
            {open ? "Hide" : "Adjust"}
            <span className="mobile-extra"> parameters</span>
          </span>
          <ChevronDown size={16} />
        </button>
        <div className="collapsible">
          <div className="time-field">
            <div className="field-name">Time horizon</div>
            <div className="segments" role="group" aria-label="Time horizon">
              {years.map((y) => (
                <button
                  key={y}
                  aria-pressed={s.years === y}
                  onClick={() => set({ ...s, years: y })}
                >
                  {y} years
                </button>
              ))}
            </div>
          </div>
          <div className="sliders">
            {p.levers.map((l, i) => (
              <Slider
                key={p.id + "-" + i}
                lever={l}
                n={s.levers[i]}
                update={(v) => set({ ...s, levers: s.levers.map((x, j) => (i === j ? v : x)) })}
              />
            ))}
          </div>
          <button
            type="button"
            className="advanced"
            aria-expanded={more}
            onClick={() => setMore(!more)}
          >
            Advanced assumptions
            <ChevronDown size={16} />
          </button>
          {more && (
            <div className="advanced-content">
              {p.id === 7 && (
                <Slider
                  lever={startingRate}
                  n={snapRateFor(s)}
                  update={(snapRate) => set({ ...s, snapRate })}
                />
              )}

              <Slider
                lever={{
                  label: "Annual growth",
                  note: "Yearly change in the reference population, caseload or budget. Applied to both paths. Default is 2020 to 2025 population growth in the selected region.",
                  min: -3,
                  max: 5,
                  step: 0.01,
                  unit: "%",
                  value: growthFor(s.region),
                }}
                n={s.growth}
                update={(growth) => set({ ...s, growth })}
              />
              <Slider
                lever={{
                  label: "Years to half rollout",
                  note: "Years until implementation reaches half the selected coverage. The model approaches full uptake over time.",
                  min: 1,
                  max: 10,
                  unit: "",
                  step: 1,
                  value: 4,
                }}
                n={s.midpoint}
                update={(midpoint) => set({ ...s, midpoint })}
              />
              <p>
                The {pretty(growthFor(s.region), 2)}% default uses{" "}
                {s.region ? regions[s.region] : "U.S."} population growth from 2020 to 2025 as a
                proxy. Adjust it for your program’s demand.
              </p>
              <button
                className="link"
                onClick={() => set({ ...defaults(p, s.region), years: s.years, levers: s.levers })}
              >
                Restore assumptions
              </button>
            </div>
          )}
        </div>
      </div>
      {picker && <PolicyChooser current={p.id} choose={choose} close={() => showPicker(false)} />}
    </aside>
  );
}
export function RegionSelect({ s, set }: { s: Settings; set: (s: Settings) => void }) {
  return (
    <label className="region choice">
      <Globe2 size={16} />
      <select
        name="region"
        aria-label="Location"
        value={s.region}
        onChange={(e) => {
          const region = +e.target.value;
          const initial = defaults(policyFor(s), region);
          const levers = [...s.levers];
          if (s.id === 12) levers[2] = initial.levers[2];
          set({ ...s, region, growth: initial.growth, levers });
        }}
      >
        {regions.map((_, i) =>
          regionSupported(s.id, i) ? (
            <option key={i} value={i}>
              {regionName(s.id, i)}
            </option>
          ) : null,
        )}
      </select>
      <ChevronDown size={15} />
    </label>
  );
}
