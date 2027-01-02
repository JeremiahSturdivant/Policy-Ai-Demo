import { loadEvidence, addRegionalData } from "./evidence";
import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { Bookmark, Check, CircleHelp, X } from "lucide-react";
import mark from "./assets/mark.svg";
import { cancelAddress, pushAddress, replaceAddress } from "./address";
import { Controls, RegionSelect } from "./Controls";
import { Chart, Kpis } from "./Charts";
import { Explorer, Library, Methodology } from "./Explore";
import { Analysis, ScenarioContext } from "./Analysis";
import { CompareBar, ExportMenu, SaveDialog, SavedDialog } from "./Scenarios";
import { loadEngine, hasRegions, defaults, encode, policyFor, simulate } from "./engine";
import {
  changeRecord,
  loadSaved,
  parseView,
  revisedNotice,
  saveRecord,
  storageUnavailable,
  viewCode,
  watchSaved,
} from "./scenarioState";
import type { RecordEntry, ScenarioView } from "./scenarioState";
import type { Settings } from "./engine";
import type { Policy } from "./catalog";
import "./style.css";

const screens = {
  simulator: {
    label: "Simulator",
    title: "Policy Impact Simulator",
    description: "Test assumptions about AI, public services, spending and equity.",
  },
  library: {
    label: "Policy library",
    title: "Policy Library",
    description: "Choose a policy to explore its assumptions and measure potential trade-offs.",
  },
  data: {
    label: "Data explorer",
    title: "Data Explorer",
    description: "Browse public records, historical trends, and the figures behind the models.",
  },
};
type Screen = keyof typeof screens;
type Modal = "save" | "saved" | "method" | null;
type Route = {
  page: Screen;
  view: ScenarioView;
  topic?: number;
  error?: string;
};

function readRoute(): Route {
  const hash = location.hash.slice(1);
  const initial: Route = { page: "simulator", view: { settings: defaults(), metric: 0 } };
  if (!hash || hash === "simulator") return initial;
  const state = history.state;
  const page = hash === "data" || hash === "library" ? hash : "simulator";
  if (page === "simulator" && !hash.startsWith("simulator/"))
    return { ...initial, error: "The page address is incomplete or unsupported." };
  // A library or explorer entry can remember the scenario the user came from.
  const code = page === "simulator" ? hash.slice("simulator/".length) : state?.view;
  if (typeof code !== "string") return { ...initial, page };
  const parsed = parseView(code);
  if (!parsed.view) return { ...initial, error: parsed.error };
  if (parsed.view.comparison && state?.comparisonKey)
    parsed.view.comparison.key = state.comparisonKey;
  return { page, view: parsed.view, topic: state?.topic };
}

function App() {
  const [route, setRoute] = useState(readRoute);
  const { page, view, error, topic = 0 } = route;
  const { settings: s, metric } = view;
  const [message, notify] = useState("");
  const [modal, show] = useState<Modal>(null);
  const [storage, setStorage] = useState(loadSaved);
  const [storageError, setStorageError] = useState("");
  const [rename, edit] = useState<RecordEntry>();
  const saved = storage.items;
  const comparison = useMemo(() => {
    const snapshot = view.comparison;
    if (!snapshot?.key) return snapshot;
    const match = saved.find((x) => x.key === snapshot.key);
    return match && encode(match.settings) === encode(snapshot.settings)
      ? match
      : { ...snapshot, name: "Comparison snapshot" };
  }, [saved, view.comparison]);
  const p = policyFor(s);
  const details = screens[page];
  const result = useMemo(() => (error ? undefined : simulate(s)), [s, error]);
  const overlay = useMemo(
    () =>
      comparison
        ? {
            label: comparison.name,
            savedYears: comparison.settings.years,
            settings: { ...comparison.settings, years: s.years },
            result: simulate({ ...comparison.settings, years: s.years }),
          }
        : undefined,
    [s.years, comparison],
  );

  function closeDialogs() {
    show(null);
    edit(undefined);
    setStorageError("");
  }
  useEffect(() => watchSaved(() => setStorage(loadSaved())), []);
  useEffect(() => {
    const restore = () => {
      cancelAddress();
      setRoute(readRoute());
      closeDialogs();
      notify("");
      window.scrollTo(0, 0);
    };
    window.addEventListener("popstate", restore);
    window.addEventListener("hashchange", restore);
    return () => {
      window.removeEventListener("popstate", restore);
      window.removeEventListener("hashchange", restore);
    };
  }, []);
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(() => notify(""), 3400);
    return () => clearTimeout(id);
  }, [message]);
  useEffect(() => {
    document.title = error ? "CivicLens: Invalid scenario" : "CivicLens: " + details.title;
  }, [details, error]);

  function navigate(next: Route, replace = false) {
    const active = next.page === "simulator";
    const code = viewCode(next.view);
    const hash = active ? "#simulator/" + code : "#" + next.page;
    const state = {
      view: active ? undefined : code,
      topic: next.topic,
      comparisonKey: next.view.comparison?.key,
    };
    if (replace) replaceAddress(state, hash);
    else pushAddress(state, hash);
    setRoute(next);
    if (!replace) {
      closeDialogs();
      notify("");
      window.scrollTo(0, 0);
    }
  }
  function go(dest: Screen, category = 0) {
    navigate({ page: dest, view, topic: category });
  }
  function update(next: ScenarioView) {
    navigate({ page: "simulator", view: next }, true);
  }
  function select(metric: number) {
    update({ ...view, metric });
  }
  function set(settings: Settings, index = metric) {
    update({
      settings,
      metric: index,
      comparison: settings.id === s.id && settings.region === s.region ? comparison : undefined,
    });
  }
  function useScenario(next: ScenarioView) {
    navigate({ page: "simulator", view: next });
  }
  function choose(policy: Policy, region = 0) {
    useScenario({ settings: defaults(policy, region), metric: 0 });
  }

  function write(operation: () => boolean | void) {
    try {
      const ok = operation() !== false;
      setStorage(loadSaved());
      setStorageError(
        ok ? "" : "This scenario was changed or removed in another tab. Check the saved list.",
      );
      return ok;
    } catch {
      setStorageError(storageUnavailable);
      return false;
    }
  }
  function save(name: string) {
    if (!write(() => (rename ? changeRecord(rename, name) : saveRecord(name, s, metric)))) return;
    show(rename ? "saved" : null);
    edit(undefined);
    notify(rename ? "Scenario renamed" : "Scenario saved in this browser");
  }
  return (
    <>
      <header className="topbar">
        <div className="shell nav">
          <button className="brand" onClick={() => go("simulator")}>
            <img src={mark} alt="" />
            CivicLens
          </button>
          <nav aria-label="Main">
            {(Object.keys(screens) as Screen[]).map((key) => {
              const item = screens[key];
              return (
                <button
                  key={key}
                  aria-current={page === key ? "page" : undefined}
                  onClick={() => go(key)}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
          <div className="right-nav">
            <button onClick={() => show("saved")}>
              <Bookmark size={17} />
              <span>
                Saved<span className="full"> scenarios</span>
              </span>
              {saved.length > 0 && <b>{saved.length}</b>}
            </button>
            <button onClick={() => show("method")} aria-label="Methodology">
              <CircleHelp size={18} />
              <span className="full">Methodology</span>
            </button>
          </div>
        </div>
      </header>
      <main>
        <div className="hero shell">
          <div className="hero-text">
            <h1>{details.title}</h1>
            <p>{details.description}</p>
          </div>
          <div className="scenery" aria-hidden="true" />
        </div>
        {error ? (
          <section className="shell" aria-labelledby="scenario-error">
            <div className="notice" role="alert">
              <h2 id="scenario-error">Scenario could not be opened</h2>
              <p>{error}</p>
              <p>Check the link or open a saved scenario. No projections have been loaded.</p>
              <div className="saved-actions">
                <button
                  className="btn primary"
                  onClick={() => useScenario({ settings: defaults(), metric: 0 })}
                >
                  Open default scenario
                </button>
                <button className="btn" onClick={() => go("library")}>
                  Choose a policy
                </button>
              </div>
            </div>
          </section>
        ) : page === "simulator" && result ? (
          <div className="shell workspace">
            <Controls
              s={s}
              set={set}
              choose={choose}
              reset={() => {
                update({ settings: defaults(p), metric: 0 });
                notify("Default settings restored");
              }}
            />
            <div className="results">
              <div className="result-head">
                <div className="result-title">
                  <h2>Scenario results</h2>
                  {hasRegions(p.id) ? (
                    <RegionSelect s={s} set={set} />
                  ) : (
                    <span className="year-label">{result.end.year}</span>
                  )}
                </div>
                <div className="actions">
                  <button
                    aria-label="Save scenario"
                    className="btn save-btn"
                    onClick={() => show("save")}
                  >
                    <Bookmark size={16} />
                    <span>
                      Save<span className="full"> scenario</span>
                    </span>
                  </button>
                  <ExportMenu
                    code={viewCode(view)}
                    s={s}
                    result={result}
                    index={metric}
                    compare={overlay}
                    notify={notify}
                  />
                </div>
              </div>
              {comparison && overlay && (
                <CompareBar
                  saved={comparison}
                  years={s.years}
                  clear={() => update({ ...view, comparison: undefined })}
                />
              )}
              {(view.legacy || comparison?.legacy) && (
                <p className="notice" role="status">
                  {revisedNotice}
                </p>
              )}
              <ScenarioContext s={s} result={result} />
              <div className="sheet projection">
                <Kpis
                  result={result}
                  metrics={p.metrics}
                  index={metric}
                  select={select}
                  compare={overlay}
                />
                <Chart
                  s={s}
                  result={result}
                  metrics={p.metrics}
                  index={metric}
                  select={select}
                  compare={overlay}
                />
              </div>
              <Analysis
                s={s}
                apply={(next, index) => {
                  set(next, index);
                  notify("Target setting applied");
                  document.querySelector(".results")?.scrollIntoView({ block: "start" });
                }}
                index={metric}
                result={result}
                compare={overlay}
                select={select}
                method={() => show("method")}
                openData={() => go("data", s.id)}
              />
            </div>
          </div>
        ) : page === "library" ? (
          <Library choose={choose} />
        ) : (
          <Explorer choose={choose} initial={topic} region={s.region} />
        )}
      </main>
      <footer className="shell">
        <span>
          Illustrative scenarios based on public data. Outcomes depend on your assumptions.
        </span>
        <button onClick={() => show("method")}>Methodology</button>
      </footer>
      {modal === "saved" && (
        <SavedDialog
          s={error ? undefined : s}
          saved={saved}
          error={storageError || storage.warning}
          close={closeDialogs}
          create={() => show("save")}
          load={useScenario}
          edit={(item) => {
            edit(item);
            show("save");
          }}
          compare={(item) => useScenario({ ...view, comparison: item })}
          remove={(item) => {
            if (write(() => changeRecord(item))) {
              if (item.key === comparison?.key)
                navigate({ ...route, view: { ...view, comparison: undefined } }, true);
              notify("Scenario deleted");
            }
          }}
        />
      )}
      {modal === "save" && (
        <SaveDialog
          s={rename?.settings ?? s}
          existing={rename}
          error={storageError || storage.warning}
          close={() => {
            setStorageError("");
            show(rename ? "saved" : null);
            edit(undefined);
          }}
          save={save}
        />
      )}
      {modal === "method" && <Methodology close={() => show(null)} openData={() => go("data")} />}
      {message && (
        <div className="toast" role="status">
          <Check size={17} />
          {message}
          <button aria-label="Dismiss" onClick={() => notify("")}>
            <X size={15} />
          </button>
        </div>
      )}
    </>
  );
}

async function start() {
  const root = document.getElementById("root")!;
  const loading = document.createElement("div");
  loading.className = "loading";
  loading.textContent = "Loading CivicLens…";
  root.replaceChildren(loading);
  let failure = "CivicLens requires WebAssembly. Use a current browser with WebAssembly enabled.";
  try {
    if (typeof WebAssembly === "undefined") throw new Error("Missing WebAssembly");
    failure =
      "This browser cannot decompress the source data. Open CivicLens in a current browser with DecompressionStream support.";
    if (typeof DecompressionStream !== "function") throw new Error("Missing DecompressionStream");
    failure =
      "The simulation engine could not load. Reload the page or open the portable CivicLens.html file.";
    await loadEngine();
    failure =
      "The source data could not load. Reload the page or use a fresh copy of CivicLens.html.";
    await loadEvidence();
    addRegionalData();
    createRoot(root).render(<App />);
  } catch (error) {
    console.error(error);
    root.className = "loading";
    root.setAttribute("role", "alert");
    root.innerText = failure;
  }
}

void start();
