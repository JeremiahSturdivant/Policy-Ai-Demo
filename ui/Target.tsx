import { useState } from "react";
import { ChevronDown, ArrowRight } from "lucide-react";
import { policyFor, seek } from "./engine";
import type { Settings, Output } from "./engine";
import { display, units, leverValue, pretty } from "./format";

export function Target({
  s,
  result,
  initial,
  apply,
}: {
  s: Settings;
  result: Output;
  initial: number;
  apply: (s: Settings) => void;
}) {
  const p = policyFor(s);
  const [metric, select] = useState(initial);
  const [control, choose] = useState(0);
  const [text, setText] = useState("");
  const [mode, changeMode] = useState(p.metrics[initial].better === "down" ? "max" : "min");
  const l = p.levers[control],
    m = p.metrics[metric],
    current = result.end.policy[metric];
  const [solution, solve] = useState<ReturnType<typeof seek>>();
  const plain = text.trim().replaceAll(",", "");
  const value = Number(plain);
  const valid = !!plain && /^\d*\.?\d+$/.test(plain) && Number.isFinite(value) && value <= 1e16;
  const run = () => {
    if (valid) solve(seek(s, metric, control, value, mode === "min"));
  };
  const proposed = solution?.selected;
  const unchanged = proposed === s.levers[control];
  return (
    <div className="analysis-body">
      <h3>Find a setting for {result.end.year}</h3>
      <p>
        Choose an outcome and one control to adjust. The model checks every step on that slider for
        the smallest change that reaches your target.
      </p>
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
              {p.levers.map((k, i) => (
                <option key={i} value={i}>
                  {k.label}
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
            placeholder={pretty(current, 2)}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              solve(undefined);
            }}
          />
        </label>
        <div>
          <span className="minor">
            {text && !valid
              ? "Enter a nonnegative number in full units."
              : "Current result · " + display(current, m.unit, "exact")}
          </span>
          <button className="btn primary" disabled={!valid}>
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
                ? "Your current settings already meet this target."
                : l.label +
                  " at " +
                  leverValue(l, proposed) +
                  " gives " +
                  display(solution.outcome, m.unit, "exact") +
                  "."}
          </b>
          <p>
            Across this slider, {m.label.toLowerCase()} ranges from{" "}
            {display(solution.lower, m.unit, "exact")} to {display(solution.upper, m.unit, "exact")}
            . Other assumptions stay fixed. The target uses the central estimate.
          </p>
          {proposed !== undefined && !unchanged && (
            <button
              className="link"
              onClick={() =>
                apply({ ...s, levers: s.levers.map((n, i) => (i === control ? proposed : n)) })
              }
            >
              Apply setting <ArrowRight size={15} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
