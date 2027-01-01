import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { encode, policyFor, seek } from "./engine";
import type { Settings, Output } from "./engine";
import { targetValue, units, leverValue, pretty } from "./format";

export function Target({
  s,
  result,
  initial,
  apply,
}: {
  s: Settings;
  result: Output;
  initial: number;
  apply: (s: Settings, metric: number) => void;
}) {
  const p = policyFor(s);
  const [metric, select] = useState(initial);
  const [control, choose] = useState(p.targets[initial][0]);
  const hint = useId();
  const allowed = p.targets[metric];
  const [text, setText] = useState("");
  const [mode, changeMode] = useState(p.metrics[initial].better === "down" ? "max" : "min");
  const l = p.levers[control],
    m = p.metrics[metric],
    current = result.end.policy[metric];
  const [search, solve] = useState<{ code: string; answer: ReturnType<typeof seek> }>();
  const code = encode(s);
  const solution = search?.code === code ? search.answer : undefined;
  const input = text.trim();
  const value = Number(input.replaceAll(",", ""));
  const valid =
    /^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,6})?|\.\d{1,6})$/.test(input) &&
    Number.isFinite(value) &&
    value <= Number.MAX_SAFE_INTEGER;
  const fmt = (n: number) => targetValue(n, m.unit, valid ? value : undefined);
  const noTests = s.id === 3 && metric >= 2 && s.levers[0] === 0;
  const noHours = s.id === 25 && metric < 2 && s.levers[3] === 0;
  const disabled = !valid || noTests || noHours;
  const run = () => {
    if (!disabled) solve({ code, answer: seek(s, metric, control, value, mode === "min") });
  };
  const proposed = solution?.selected;
  const unchanged = proposed === s.levers[control];
  const guidance = noTests
    ? "Choose positive test coverage before setting a revision target."
    : noHours
      ? "Provide instruction hours before setting a training target."
      : s.id === 16
        ? `The starting sample of ${pretty(s.levers[0])} cases and ${pretty(s.growth, 2)}% annual growth stay fixed.`
        : s.id === 3 && metric === 3
          ? `The model holds testing at about ${pretty(result.end.policy[1])} checks in ${result.end.year}. Only better revisions can reduce open issues.`
          : "Only settings that can affect this outcome are offered. Workload and measurement assumptions stay fixed.";
  return (
    <div className="analysis-body">
      <h3>Find a setting for {result.end.year}</h3>
      <p>{guidance} The solver checks every step for the smallest change that meets your goal.</p>
      <form
        className="target-form"
        onSubmit={(e) => {
          e.preventDefault();
          run();
        }}
      >
        <label>
          Outcome
          <span className="choice">
            <select
              value={metric}
              onChange={(e) => {
                const i = +e.target.value;
                select(i);
                choose(p.targets[i][0]);
                setText("");
                changeMode(p.metrics[i].better === "down" ? "max" : "min");
                solve(undefined);
              }}
            >
              {p.metrics.map((k, i) => (
                <option key={i} value={i}>
                  {k.label}
                </option>
              ))}
            </select>
            <ChevronDown size={15} />
          </span>
        </label>
        <label>
          Adjust only
          <span className="choice">
            <select
              value={control}
              onChange={(e) => {
                choose(+e.target.value);
                solve(undefined);
              }}
            >
              {allowed.map((i) => (
                <option key={i} value={i}>
                  {p.levers[i].label}
                </option>
              ))}
            </select>
            <ChevronDown size={15} />
          </span>
        </label>
        <label>
          Condition
          <span className="choice">
            <select
              value={mode}
              onChange={(e) => {
                changeMode(e.target.value);
                solve(undefined);
              }}
            >
              <option value="min">At least</option>
              <option value="max">At most</option>
            </select>
            <ChevronDown size={15} />
          </span>
        </label>
        <label>
          Target ({units[m.unit]})
          <input
            className="text-field"
            autoComplete="off"
            inputMode="decimal"
            aria-invalid={!!text && !valid}
            aria-describedby={hint}
            placeholder={pretty(current, 2)}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              solve(undefined);
            }}
          />
        </label>
        <div>
          <span id={hint} className={text && !valid ? "input-error" : "minor"} aria-live="polite">
            {text && !valid
              ? "Use a nonnegative number with up to six decimal places. For example, 1000 or 1,000.5."
              : "Current result " + fmt(current)}
          </span>
          <button className="btn" disabled={disabled}>
            Find setting
          </button>
        </div>
      </form>
      {solution && (
        <div className="target-result" role="status">
          <b>
            {proposed === undefined
              ? "No setting on this slider reaches the target."
              : unchanged
                ? `Goal met at ${fmt(current)} (${mode === "min" ? "at least" : "at most"} ${fmt(value)}).`
                : l.label +
                  " at " +
                  leverValue(l, proposed) +
                  " gives " +
                  fmt(solution.outcome) +
                  "."}
          </b>
          <p>
            {solution.lower === solution.upper
              ? `All settings give ${fmt(solution.lower)} for this outcome.`
              : `The range is ${fmt(solution.lower)} to ${fmt(solution.upper)}.`}{" "}
            The target uses the unrounded central estimate.
            {["count", "people"].includes(m.unit) &&
              " Fractional counts represent expected values."}
          </p>
          {proposed !== undefined && !unchanged && (
            <button
              className="link"
              onClick={() => {
                const next = {
                  ...s,
                  levers: s.levers.map((n, i) => (i === control ? proposed : n)),
                };
                solve({ code: encode(next), answer: solution });
                apply(next, metric);
              }}
            >
              Apply setting
            </button>
          )}
        </div>
      )}
    </div>
  );
}
