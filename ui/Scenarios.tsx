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
import {
  decode,
  policyFor,
  regions,
  regionName,
  hasRegions,
  origin,
  isValid,
  encode,
} from "./engine";
import type { Output, Saved, Settings } from "./engine";
import type { Comparison } from "./Charts";
import { exportResults, report } from "./exports";
import { leverValue } from "./format";

const key = "civiclens.scenarios.v1";
export function loadSaved(): Saved[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(v)
      ? v.filter(
          (x) =>
            x &&
            isValid(x.settings) &&
            typeof x.name === "string" &&
            typeof x.key === "string" &&
            Number.isFinite(x.created),
        )
      : [];
  } catch {
    return [];
  }
}
export function storeSaved(value: Saved[]) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
export function SaveDialog({
  s,
  save,
  close,
  existing,
}: {
  s: Settings;
  save: (name: string) => void;
  close: () => void;
  existing?: Saved;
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
          <h4>{p.name}</h4>
          {p.levers.map((l, i) => (
            <p key={i}>
              {l.label} <strong>{leverValue(l, s.levers[i])}</strong>
            </p>
          ))}
          <p>
            Time horizon{" "}
            <strong>
              <Figure text={s.years + " years"} />
            </strong>
          </p>
        </div>
        <p className="minor">
          Scenarios are stored in this browser. Use a scenario link to share your settings.
        </p>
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
}: {
  s: Settings;
  saved: Saved[];
  edit: (r: Saved) => void;
  load: (r: Saved) => void;
  remove: (r: Saved) => void;
  compare: (r: Saved) => void;
  close: () => void;
  create: () => void;
}) {
  const [confirm, ask] = useState("");
  const [code, paste] = useState("");
  const imported = decode(code.trim().split("#simulator/").at(-1) ?? "");
  const openImported = () => {
    if (imported)
      load({ name: "Shared scenario", key: "import", settings: imported, created: Date.now() });
  };
  return (
    <Dialog title="Saved scenarios" close={close}>
      <div className="dialog-body">
        {!saved.length ? (
          <div className="blank">
            <FolderOpen size={38} />
            <h3>No saved scenarios yet</h3>
            <p>Save your current settings, then change a slider to compare two approaches.</p>
            <button className="btn primary" onClick={create}>
              <Plus size={17} />
              Save current scenario
            </button>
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
              const eligible = sc.id === s.id && sc.region === s.region;
              return (
                <div key={item.key} className="saved-item">
                  <div>
                    <h4>{item.name}</h4>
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
                        <button className="btn small" onClick={() => load(item)}>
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
              openImported();
            }}
          >
            <input
              className="text-field"
              aria-label="Scenario link or code"
              value={code}
              placeholder="Paste a link or code"
              onChange={(e) => paste(e.target.value)}
              maxLength={4096}
            />
            <button className="btn" disabled={!imported}>
              Open scenario
            </button>
          </form>
          {code && !imported && (
            <p role="status">
              Check the link or code. Some settings are outside the model’s limits.
            </p>
          )}
        </details>
      </div>
    </Dialog>
  );
}
export function CompareBar({ saved, clear }: { saved: Saved; clear: () => void }) {
  const s = saved.settings,
    p = policyFor(s);
  return (
    <div className="comparing">
      <div>
        <b>Comparing with {saved.name}</b>
        <p>
          {p.levers.map((l, i) => l.label + " " + leverValue(l, s.levers[i])).join(", ")}, growth{" "}
          {s.growth}%, half rollout in {s.midpoint} years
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
  compare,
  notify,
}: {
  s: Settings;
  result: Output;
  index: number;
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
    const code = encode(s);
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
              exportResults(s, result, compare);
              toggle(false);
            }}
          >
            <Sheet size={17} />
            Projection data <small>CSV</small>
          </button>
          <button onClick={copy}>
            {copied ? <Check size={17} /> : <Copy size={17} />}Copy scenario{" "}
            {standalone ? "code" : "link"}
          </button>
        </div>
      )}
      {link && (
        <Dialog close={() => setLink("")} title={standalone ? "Scenario code" : "Scenario link"}>
          <div className="dialog-body">
            <label htmlFor="share-link">Copy these settings to share your scenario.</label>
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
