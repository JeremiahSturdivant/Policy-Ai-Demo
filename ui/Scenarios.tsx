import {
  Bookmark,
  ArrowRightLeft,
  Check,
  ChevronDown,
  Copy,
  Download,
  FileText,
  FolderOpen,
  Pencil,
  Plus,
  Sheet,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";
import { Dialog, Figure, useOutside } from "./primitives";
import { snapRateFor, policyFor, regions, regionName, hasRegions, origin } from "./engine";
import type { Output, Settings } from "./engine";
import type { RecordEntry, ScenarioView } from "./scenarioState";
import { parseView } from "./scenarioState";
import type { Comparison } from "./Charts";
import { exportResults, report } from "./exports";
import { leverValue } from "./format";

export function SaveDialog({
  s,
  save,
  close,
  existing,
  error,
}: {
  s: Settings;
  save: (name: string) => void;
  close: () => void;
  existing?: RecordEntry;
  error: string;
}) {
  const p = policyFor(s);
  const [name, setName] = useState(
    existing?.name ??
      p.name + ", " + (origin + s.years) + (s.region ? ", " + regions[s.region] : ""),
  );
  return (
    <Dialog title={existing ? "Rename scenario" : "Save scenario"} close={close}>
      <form
        className="dialog-body"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) save(name.trim());
        }}
      >
        <label className="field-name" htmlFor="scenario-name">
          Scenario name
        </label>
        <input
          data-autofocus
          id="scenario-name"
          className="text-field"
          value={name}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setName(e.target.value)}
          maxLength={64}
          required
        />
        <div className="summary-block">
          <h3>{p.name}</h3>
          {hasRegions(s.id) && (
            <p>
              Location <strong>{regionName(s.id, s.region)}</strong>
            </p>
          )}
          <p>
            Time horizon{" "}
            <strong>
              <Figure text={s.years + " years"} />
            </strong>
          </p>
          <details>
            <summary>Scenario assumptions</summary>
            {p.levers.map((l, i) => (
              <p key={i}>
                {l.label} <strong>{leverValue(l, s.levers[i])}</strong>
              </p>
            ))}
            {s.id === 7 && (
              <p>
                Starting participation <strong>{snapRateFor(s)}%</strong>
              </p>
            )}
            <p>
              Annual growth <strong>{s.growth}%</strong>
            </p>
            <p>
              Half rollout{" "}
              <strong>
                {s.midpoint} {s.midpoint === 1 ? "year" : "years"}
              </strong>
            </p>
          </details>
        </div>
        <p className="minor">
          Scenarios are stored in this browser. Export a report to keep a copy of these results.
        </p>
        {error && <p role="alert">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn" onClick={close}>
            Cancel
          </button>
          <button className="btn primary" disabled={!name.trim()}>
            <Bookmark size={16} />
            {existing ? "Rename" : "Save scenario"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
export function SavedDialog({
  s,
  saved,
  edit,
  load,
  remove,
  compare,
  close,
  create,
  error,
}: {
  s?: Settings;
  saved: RecordEntry[];
  error: string;
  edit: (r: RecordEntry) => void;
  load: (r: ScenarioView) => void;
  remove: (r: RecordEntry) => void;
  compare: (r: RecordEntry) => void;
  close: () => void;
  create: () => void;
}) {
  const [confirm, ask] = useState("");
  const [code, paste] = useState("");
  const imported = code.trim()
    ? parseView(code.trim().replace(/^[^#]*#simulator\//, ""))
    : undefined;
  return (
    <Dialog title="Saved scenarios" close={close}>
      <div className="dialog-body">
        {error && <p role="alert">{error}</p>}
        {!saved.length ? (
          <div className="blank">
            <FolderOpen size={38} />
            <h3>No saved scenarios yet</h3>
            {s && (
              <>
                <p>Save your current settings, then change a slider to compare two approaches.</p>
                <button className="btn primary" onClick={create}>
                  <Plus size={17} />
                  Save current scenario
                </button>
              </>
            )}
          </div>
        ) : (
          <>
            <p className="minor">
              Open any saved scenario or compare one with the same policy and location. Comparisons
              use your current horizon.
            </p>
            {saved.map((item) => {
              const sc = item.settings,
                p = policyFor(sc);
              const eligible = s && sc.id === s.id && sc.region === s.region;
              return (
                <div key={item.key} className="saved-item">
                  <div>
                    <h3>{item.name}</h3>
                    <button
                      aria-label={"Rename " + item.name}
                      title="Rename"
                      className="icon-btn"
                      onClick={() => edit(item)}
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      aria-label={"Delete " + item.name}
                      className="icon-btn"
                      title="Delete"
                      onClick={() => ask(item.key)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  <small>
                    {p.name}
                    {hasRegions(p.id) ? ", " + regionName(p.id, sc.region) : ""}, {sc.years} years
                    {item.legacy && " · Older model"}
                  </small>
                  <div className="saved-actions">
                    {confirm === item.key ? (
                      <>
                        <span>Delete this scenario?</span>
                        <button className="btn small" onClick={() => ask("")}>
                          Cancel
                        </button>
                        <button
                          className="btn small danger"
                          onClick={() => {
                            remove(item);
                            ask("");
                          }}
                        >
                          Delete
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          className="btn small"
                          onClick={() =>
                            load({ settings: sc, metric: item.metric ?? 0, legacy: item.legacy })
                          }
                        >
                          Open
                        </button>
                        {eligible && (
                          <button className="btn small" onClick={() => compare(item)}>
                            <ArrowRightLeft size={15} />
                            Compare
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </>
        )}
        <details className="paste">
          <summary>Open a scenario link or code</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (imported?.view) load(imported.view);
            }}
          >
            <input
              className="text-field"
              aria-label="Scenario link or code"
              aria-invalid={!!imported?.error}
              aria-describedby={imported?.error ? "paste-error" : undefined}
              value={code}
              placeholder="Paste a link or code"
              onChange={(e) => paste(e.target.value)}
              maxLength={4096}
            />
            <button className="btn" disabled={!imported?.view}>
              Open scenario
            </button>
          </form>
          {imported?.error && (
            <p role="status" id="paste-error">
              {imported.error}
            </p>
          )}
        </details>
      </div>
    </Dialog>
  );
}
export function CompareBar({
  saved,
  years,
  clear,
}: {
  saved: RecordEntry;
  years: number;
  clear: () => void;
}) {
  const s = saved.settings,
    p = policyFor(s);
  return (
    <div className="comparing">
      <div>
        <b>Comparing with {saved.name}</b>
        {s.years !== years && (
          <p>
            <strong>
              Saved for {origin + s.years}, evaluated for {origin + years}.
            </strong>
          </p>
        )}
        <p>
          {p.levers.map((l, i) => l.label + " " + leverValue(l, s.levers[i])).join(", ")}, growth{" "}
          {s.growth}%, half rollout in {s.midpoint} {s.midpoint === 1 ? "year" : "years"}
          {s.id === 7 && ", starting participation " + snapRateFor(s) + "%"}
        </p>
      </div>
      <button className="icon-btn" aria-label="Stop comparing" onClick={clear}>
        <X size={18} />
      </button>
    </div>
  );
}

export function ExportMenu({
  s,
  result,
  index,
  code,
  compare,
  notify,
}: {
  s: Settings;
  result: Output;
  index: number;
  code: string;
  compare?: Comparison;
  notify: (msg: string) => void;
}) {
  const [open, toggle] = useState(false);
  const [link, setLink] = useState("");
  const ref = useOutside<HTMLDivElement>(open, () => toggle(false));
  const [copied, setCopied] = useState(false);
  const standalone = location.protocol === "file:";
  const copy = async () => {
    toggle(false);
    const url = location.href.split("#")[0] + "#simulator/" + code;
    const text = standalone ? code : url;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
      notify(standalone ? "Scenario code copied" : "Scenario link copied");
    } catch {
      setLink(text);
    }
  };
  return (
    <div className="export" ref={ref}>
      <button
        type="button"
        className="btn primary"
        onClick={() => toggle(!open)}
        aria-expanded={open}
      >
        <Download size={16} />
        Export
        <ChevronDown size={15} />
      </button>
      {open && (
        <div className="menu card">
          <button
            onClick={() => {
              report(s, result, index, compare);
              toggle(false);
            }}
          >
            <FileText size={17} />
            Download report <small>HTML</small>
          </button>
          <button
            onClick={() => {
              exportResults(s, result, index, compare);
              toggle(false);
            }}
          >
            <Sheet size={17} />
            Projection data <small>CSV</small>
          </button>
          <button onClick={copy}>
            {copied ? <Check size={17} /> : <Copy size={17} />}Copy scenario{" "}
            {standalone ? "code" : "link"}
            {compare && <small>Both</small>}
          </button>
        </div>
      )}
      {link && (
        <Dialog close={() => setLink("")} title={standalone ? "Scenario code" : "Scenario link"}>
          <div className="dialog-body">
            <label htmlFor="share-link">
              Copy the {standalone ? "code" : "link"} to share{" "}
              {compare ? "both scenarios" : "your scenario"} and the selected outcome.
            </label>
            <input
              id="share-link"
              className="text-field"
              data-autofocus
              readOnly
              onFocus={(e) => e.target.select()}
              value={link}
            />
          </div>
        </Dialog>
      )}
    </div>
  );
}
