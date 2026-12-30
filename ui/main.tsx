import { loadEvidence, addRegionalData } from "./evidence";
import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { Bookmark, Check, CircleHelp, X } from "lucide-react";
import mark from "./assets/mark.svg";
import { Controls, RegionSelect } from "./Controls";
import { Chart, Kpis } from "./Charts";
import { Explorer, Library, Methodology } from "./Explore";
import { Analysis } from "./Analysis";
import {
  CompareBar,
  ExportMenu,
  loadSaved,
  SaveDialog,
  SavedDialog,
  storeSaved,
} from "./Scenarios";
import { loadEngine, hasRegions, decode, defaults, encode, policyFor, simulate } from "./engine";
import type { Settings, Saved } from "./engine";
import type { Policy } from "./catalog";
import "./style.css";

const screens = {
  simulator: {
    label: "Simulator",
    title: "Policy Impact Simulator",
    description:
      "Explore how AI-driven policies could shape public services, spending, and equity.",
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
function getScreen(): Screen {
  const first = location.hash.slice(1).split("/")[0];
  return first === "data" || first === "library" ? first : "simulator";
}
const fromUrl = () => decode(location.hash.split("/")[1] || "");

function App() {
  const [page, setPage] = useState<Screen>(getScreen);
  const [s, update] = useState<Settings>(() => fromUrl() ?? defaults());
  const [metric, select] = useState(0);
  const [topic, filter] = useState(0);
  const [message, notify] = useState("");
  const [modal, show] = useState<Modal>(null);
  const [saved, setSaved] = useState(loadSaved);
  const [rename, edit] = useState<Saved>();
  const [comparison, compare] = useState<Saved>();
  const p = policyFor(s);
  const details = screens[page];
  const result = useMemo(() => simulate(s), [s]);
  const overlay = useMemo(
    () =>
      comparison && s.id === comparison.settings.id && s.region === comparison.settings.region
        ? {
            label: comparison.name,
            settings: { ...comparison.settings, years: s.years },
            result: simulate({ ...comparison.settings, years: s.years }),
          }
        : undefined,
    [s.id, s.region, s.years, comparison],
  );
  useEffect(() => {
    const onHash = () => {
      setPage(getScreen());
      const parsed = fromUrl();
      if (parsed) {
        update(parsed);
        select(0);
        compare(undefined);
      }
      show(null);
      filter(0);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(() => notify(""), 3400);
    return () => clearTimeout(id);
  }, [message]);
  useEffect(() => {
    document.title = "CivicLens: " + details.title;
  }, [details]);
  function go(dest: Screen, settings = s, category = 0) {
    setPage(dest);
    show(null);
    filter(category);
    if (dest !== "simulator") window.history.pushState(null, "", "#" + dest);
    else window.history.pushState(null, "", "#simulator/" + encode(settings));
    window.scrollTo(0, 0);
  }
  function set(settings: Settings) {
    if (settings.id !== s.id || settings.region !== s.region) compare(undefined);
    update(settings);
    window.history.replaceState(null, "", "#simulator/" + encode(settings));
  }
  function useScenario(sc: Settings) {
    select(0);
    compare(undefined);
    update(sc);
    go("simulator", sc);
  }
  function choose(policy: Policy) {
    useScenario(defaults(policy));
  }
  function saveAll(list: Saved[]) {
    if (storeSaved(list)) {
      setSaved(list);
      return true;
    }
    notify("Browser storage unavailable. Export your scenario instead.");
    return false;
  }
  function save(name: string) {
    const entry = { key: Date.now().toString(36), created: Date.now(), name, settings: s };
    const list = rename
      ? saved.map((x) => (x.key === rename.key ? { ...x, name } : x))
      : [entry, ...saved];
    const ok = saveAll(list);
    if (rename?.key === comparison?.key && comparison && ok) compare({ ...comparison, name });
    show(rename ? "saved" : null);
    edit(undefined);
    if (ok) notify(rename ? "Scenario renamed" : "Scenario saved in this browser");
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
        {page === "simulator" ? (
          <div className="shell workspace">
            <Controls
              s={s}
              set={set}
              choose={choose}
              reset={() => {
                set(defaults(p));
                select(0);
                compare(undefined);
                notify("Default settings restored");
              }}
            />
            <div className="results">
              <div className="result-head">
                <div className="result-title">
                  <h2>Projected impact</h2>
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
                    s={s}
                    result={result}
                    index={metric}
                    compare={overlay}
                    notify={notify}
                  />
                </div>
              </div>
              {comparison && overlay && (
                <CompareBar saved={comparison} clear={() => compare(undefined)} />
              )}
              <div className="sheet projection">
                <Kpis
                  result={result}
                  metrics={p.metrics}
                  index={metric}
                  select={select}
                  compare={overlay}
                />
                <Chart
                  result={result}
                  metrics={p.metrics}
                  index={metric}
                  select={select}
                  compare={overlay}
                />
              </div>
              <Analysis
                s={s}
                apply={(next) => {
                  set(next);
                  notify("Target setting applied");
                  document.querySelector(".results")?.scrollIntoView({ block: "start" });
                }}
                index={metric}
                result={result}
                compare={overlay}
                select={select}
                method={() => show("method")}
                openData={() => go("data", s, s.id)}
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
          s={s}
          saved={saved}
          close={() => show(null)}
          create={() => show("save")}
          load={(item) => useScenario(item.settings)}
          edit={(item) => {
            edit(item);
            show("save");
          }}
          compare={(item) => {
            compare(item);
            go("simulator");
          }}
          remove={(item) => {
            if (saveAll(saved.filter((x) => item.key !== x.key))) {
              if (item.key === comparison?.key) compare(undefined);
              notify("Scenario deleted");
            }
          }}
        />
      )}
      {modal === "save" && (
        <SaveDialog
          s={rename?.settings ?? s}
          existing={rename}
          close={() => {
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

Promise.all([loadEngine(), loadEvidence()])
  .then(() => {
    addRegionalData();
    createRoot(document.getElementById("root")!).render(<App />);
  })
  .catch((error) => {
    console.error(error);
    const root = document.getElementById("root")!;
    root.className = "loading";
    root.innerText =
      "The simulation engine could not load. Refresh this page in a browser with WebAssembly enabled.";
  });
