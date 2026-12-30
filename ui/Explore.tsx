import { History } from "./History";
import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Download, ExternalLink, Play } from "lucide-react";
import { byId, catalog, categories } from "./catalog";
import type { Policy } from "./catalog";
import { SearchBox, searchPolicies } from "./Controls";
import { amount, evidence } from "./evidence";
import { csv } from "./exports";
import { pretty } from "./format";
import { Dialog, Figure } from "./primitives";

export function Library({ choose }: { choose: (p: Policy) => void }) {
  const [category, pick] = useState("All policies");
  const [term, setTerm] = useState("");
  const list = catalog.filter(
    (p) => (category === "All policies" || category === p.category) && searchPolicies(p, term),
  );
  return (
    <section className="library shell">
      <div className="browse-head">
        <h2>
          {list.length} {list.length === 1 ? "model" : "models"}
        </h2>
        <SearchBox placeholder="Search policy models" change={setTerm} value={term} />
      </div>
      <div className="tags">
        {["All policies", ...categories].map((c) => (
          <button key={c} aria-pressed={c === category} onClick={() => pick(c)}>
            {c}
          </button>
        ))}
      </div>
      <div className="library-grid sheet">
        {list.map((p) => (
          <button type="button" className="card library-card" key={p.id} onClick={() => choose(p)}>
            <h3>
              <p.icon size={18} aria-hidden="true" />
              {p.name}
            </h3>
            <p>{p.description}</p>
            <span className="category">{p.category}</span>
            <span className="action">Simulate policy</span>
          </button>
        ))}
      </div>
      {!list.length && (
        <div className="empty">
          No matching policies.{" "}
          <button
            className="link"
            onClick={() => {
              setTerm("");
              pick("All policies");
            }}
          >
            Clear filters
          </button>
        </div>
      )}
    </section>
  );
}

export function Explorer({
  choose,
  initial,
  region,
}: {
  choose: (p: Policy) => void;
  initial: number;
  region: number;
}) {
  const [term, setTerm] = useState("");
  const [topic, setTopic] = useState(initial);
  const publishers = useMemo(() => [...new Set(evidence.map((d) => d.publisher))].sort(), []);
  const [publisher, setPublisher] = useState("");
  const [page, setPage] = useState(0);
  const [expanded, expand] = useState("");
  const list = useMemo(() => {
    const words = term.trim().toLowerCase().split(/\s+/);
    return evidence.filter(
      (d) =>
        (!topic || d.topics.includes(topic) || byId.get(topic)?.sources.includes(d.id)) &&
        (!publisher || d.publisher === publisher) &&
        words.every((w) =>
          [d.label, d.year, d.title, d.note, d.publisher, d.unit]
            .join(" ")
            .toLowerCase()
            .includes(w),
        ),
    );
  }, [topic, publisher, term]);
  useEffect(() => {
    setPage(0);
    expand("");
  }, [topic, publisher, term]);
  const size = 15;
  const navigate = (target: number) => {
    setPage(target);
    expand("");
    document.querySelector(".library .filters")?.scrollIntoView({ block: "start" });
  };
  const download = () =>
    csv(
      [
        ["id", "label", "value", "unit", "year", "source", "document", "url", "notes"],
        ...list.map((d) => [
          d.id,
          d.label,
          d.value,
          d.unit,
          d.year,
          d.publisher,
          d.title,
          d.url,
          d.note,
        ]),
      ],
      "civiclens-sources",
    );
  const clear = () => {
    setTopic(0);
    setPublisher("");
    setTerm("");
  };
  return (
    <section className="shell library">
      <History topic={initial} region={region} />
      <div className="browse-head">
        <h2>Source data</h2>
        <button className="btn" onClick={download} disabled={!list.length}>
          <Download size={16} />
          Download CSV
        </button>
      </div>
      <div className="filters">
        <SearchBox value={term} change={setTerm} placeholder="Search by subject, place or year" />
        <label className="choice">
          <select
            aria-label="Filter by policy"
            value={topic}
            onChange={(e) => setTopic(+e.target.value)}
          >
            <option value="0">All policies</option>
            {catalog.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <ChevronDown size={16} />
        </label>
        <label className="choice">
          <select
            aria-label="Filter by publisher"
            value={publisher}
            onChange={(e) => setPublisher(e.target.value)}
          >
            <option value="">All publishers</option>
            {publishers.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <ChevronDown size={16} />
        </label>
      </div>
      <div className="browse-head">
        <p className="minor">
          {pretty(list.length)} observations, {publishers.length} publishers in the collection
        </p>
        <button className="link" onClick={clear}>
          Clear filters
        </button>
      </div>
      <div className="card sheet data-list">
        {list.length > 0 && (
          <div className="data-head" aria-hidden="true">
            <span>Record</span>
            <span>Publisher</span>
            <span>Period</span>
            <span>Value</span>
          </div>
        )}
        {list.slice(page * size, (page + 1) * size).map((d) => (
          <div className="source" key={d.id}>
            <button
              className="data-row"
              aria-expanded={expanded === d.id}
              onClick={() => expand(expanded === d.id ? "" : d.id)}
            >
              <strong>{d.label}</strong>
              <small>{d.publisher}</small>
              <small className="when">{d.year}</small>
              <b>
                <Figure text={amount(d)} />
              </b>
              <ChevronDown size={17} />
            </button>
            {expanded === d.id && (
              <div className="row-more">
                <p>{d.note}</p>
                <a href={d.url} rel="noreferrer" target="_blank">
                  {d.title}
                  <ExternalLink size={14} />
                </a>
                <div>
                  {catalog
                    .filter((p) => p.sources.includes(d.id) || d.topics.includes(p.id))
                    .map((p) => (
                      <button className="btn small" key={p.id} onClick={() => choose(p)}>
                        <Play size={13} />
                        {p.name}
                        {p.sources.includes(d.id) ? " (model input)" : " (related)"}
                      </button>
                    ))}
                </div>
              </div>
            )}
          </div>
        ))}
        {!list.length && (
          <div className="empty">
            No results.{" "}
            <button className="link" onClick={clear}>
              Show all data
            </button>
          </div>
        )}
        {list.length > size && (
          <div className="pagination">
            <button className="btn small" disabled={!page} onClick={() => navigate(page - 1)}>
              <ChevronLeft size={15} />
              Previous
            </button>
            <span>
              Page{" "}
              <select
                aria-label="Results page"
                value={page}
                onChange={(e) => navigate(+e.target.value)}
              >
                {Array.from({ length: Math.ceil(list.length / size) }, (_, i) => (
                  <option key={i} value={i}>
                    {i + 1}
                  </option>
                ))}
              </select>{" "}
              of {Math.ceil(list.length / size)}
            </span>
            <button
              className="btn small"
              disabled={page * size + size >= list.length}
              onClick={() => navigate(page + 1)}
            >
              Next
              <ChevronRight size={15} />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

export function Methodology({ close, openData }: { close: () => void; openData: () => void }) {
  return (
    <Dialog title="Methodology" close={close} className="method">
      <div className="dialog-body">
        <div className="notice">
          <div>
            CivicLens is a scenario calculator. Its results show what follows from the settings you
            choose. They do not predict the effects of an enacted policy.
          </div>
        </div>
        <h3>Where the numbers start</h3>
        <p>
          Each policy uses public figures for scale. Open <b>Model &amp; sources</b> below the chart
          for the calculation and source dates. Slider defaults illustrate a scenario. They are
          assumptions, not measured effects of AI.
        </p>
        <h3>Baseline and rollout</h3>
        <p>
          Year 2025 is a common reference point. Some inputs are from other years. They retain their
          original values, without inflation adjustment. A 10-year horizon ends in 2035. Each point
          shows an annual result or a stock at that time, not a cumulative total.
        </p>
        <p>
          Both paths use the same workload growth. Its initial value is the compound annual change
          in Census population estimates from 2020 to 2025. Adjust it in Advanced assumptions to
          reflect program demand instead.
        </p>
        <p>
          The baseline has no added intervention. The policy phases in gradually. After <i>t</i>{" "}
          years, rollout is <b>t² / (t² + m²)</b>, where <i>m</i> is the time to half rollout. Some
          controls specify the starting workload and affect both lines.
        </p>
        <h3>Reading the results</h3>
        <p>
          Card arrows show change from the same-year baseline, or from your chosen comparison. Rates
          use percentage points (pp). A zero baseline uses absolute change. Green indicates progress
          toward the metric’s stated objective. Amber flags movement away from it. Neutral metrics
          involve competing goals.
        </p>
        <p>
          The range covers the 10th to 90th percentiles of 512 repeatable simulations. Each varies
          annual growth by up to 1.2 percentage points and rollout timing by up to 55% using
          independent triangular distributions. It measures sensitivity to those two inputs, not
          statistical confidence or all sources of uncertainty.
        </p>
        <h3>Privacy and scope</h3>
        <p>
          Rust runs the calculations locally using WebAssembly. No personal records, AI services or
          API keys are needed. Saved scenarios stay in this browser. Source links open the original
          publishers’ sites.
        </p>
        <button className="link" onClick={openData}>
          Browse source data
        </button>
      </div>
    </Dialog>
  );
}
