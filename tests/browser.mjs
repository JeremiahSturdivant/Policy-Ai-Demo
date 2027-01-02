// Integration suite for the built static site and the offline, single-file app.
import { chromium } from "playwright-core";
import { preview, createServer } from "vite";
import { existsSync, readFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { testScenarios } from "./scenarios.mjs";
import { testExplorer } from "./explorer.mjs";
import { catalog } from "../ui/catalog.ts";
const browserPath =
  process.env.CHROMIUM_PATH ||
  ["/usr/bin/chromium", "/usr/bin/google-chrome", "/opt/google/chrome/chrome"].find(existsSync);
const server = await preview({ preview: { host: "127.0.0.1", port: 0, strictPort: false } });
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ executablePath: browserPath });
const errors = [];
const png = async (p, file) =>
  process.env.SCREENSHOTS &&
  (await p.screenshot({
    path: process.env.SCREENSHOTS + "/" + file + ".png",
    fullPage: true,
    timeout: 30000,
  }));
const pageFor = async (width, height) => {
  const p = await browser.newPage({ viewport: { width, height } });
  p.setDefaultTimeout(5000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text().slice(0, 200));
  });
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url().slice(0, 150) + " HTTP " + r.status());
  });
  return p;
};
const click = (p, name) =>
  p
    .getByRole("button", { name, exact: typeof name === "string" })
    .first()
    .click();
const assertFit = async (p, label) => {
  const overflow = await p.evaluate(() =>
    Array.from(
      document.querySelectorAll(
        "#root,.nav,.hero-text,.card.kpi,.model-select,.sliders,.result-head,.legend,.past-grid,.panel-head,.menu,.library-grid,.stat,.delta,.chart-actions,.slider-label,.analysis-body .table-wrap,.scenario-context",
      ),
    )
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => el.className + " " + el.scrollWidth + " > " + el.clientWidth),
  );
  assert.deepEqual(overflow, [], label);
};
const accessible = async (p, label) => {
  if (!(await p.evaluate(() => !!window.axe))) {
    await p.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
  }
  const violations = await p.evaluate(async () =>
    (await window.axe.run(document)).violations.map((v) => [
      v.id,
      v.nodes.map((n) => n.target).slice(0, 3),
    ]),
  );
  assert.deepEqual(violations, [], label + " accessibility violations");
};
const enabled = async (p) => {
  await p.locator(".plot").first().waitFor();
  await p.evaluate(() => document.fonts.ready);
};
async function download(page, name) {
  const event = page.waitForEvent("download");
  await click(page, name);
  const response = await event;
  return readFileSync(await response.path(), "utf8");
}
try {
  const p = await pageFor(1440, 980);
  await p.goto(url);
  await enabled(p);
  assert.equal(await p.locator(".stat").count(), 4);
  const deltas = await p.locator(".delta").allTextContents();
  assert.match(deltas[0], /^Up /);
  assert.match(deltas[1], /^Down /);
  await p.getByRole("button", { name: "About People served" }).hover();
  await p.getByRole("tooltip").hover();
  await p.waitForTimeout(300);
  assert(await p.getByRole("tooltip").isVisible());
  await p.keyboard.press("Escape");
  assert.equal(await p.getByRole("tooltip").count(), 0);
  const k0 = p.locator(".stat").first();
  assert.equal(await k0.textContent(), "46.5M");
  assert.equal(await p.locator(".legend").count(), 1);
  const original = await p.locator(".stat").allTextContents();
  await assertFit(p, "initial");
  await accessible(p, "simulator");
  await png(p, "default");
  await click(p, "20 years");
  assert.notDeepEqual(await p.locator(".stat").allTextContents(), original);
  assert((await p.locator(".plot").textContent()).includes("2045"));
  await p.getByLabel("Location").selectOption({ label: "Colorado" });
  assert.match(await p.locator(".delta").first().textContent(), /^Up /);
  await click(p, "Advanced assumptions");
  await p.getByRole("slider", { name: "Starting participation" }).press("End");
  assert.equal(await p.locator(".delta").first().textContent(), "No change vs baseline");
  await click(p, "Restore assumptions");
  await click(p, "Advanced assumptions");
  await p.getByLabel("Location").selectOption({ label: "California" });
  assert((await k0.innerText()).endsWith("M"));
  await click(p, "Advanced assumptions");
  await p.getByRole("slider", { name: "Annual growth" }).press("End");
  assert.equal(await p.getByRole("slider", { name: "Annual growth" }).inputValue(), "5");
  await click(p, "Reset");
  assert.deepEqual(await p.locator(".stat").allTextContents(), original);
  await p.getByRole("slider", { name: "AI adoption" }).press("Home");
  assert.equal(await p.locator(".delta").first().textContent(), "No change vs baseline");
  assert.match(await p.locator(".impact-range").innerText(), /matches the baseline throughout/);
  await click(p, /Edit AI adoption/);
  await p.getByLabel("Exact AI adoption").fill("101");
  await p.getByLabel("Exact AI adoption").press("Enter");
  assert.match(await p.locator(".input-error").innerText(), /between 0 and 100/);
  assert.equal(await p.getByRole("slider", { name: "AI adoption" }).inputValue(), "0");
  await p.getByLabel("Exact AI adoption").fill("84");
  await p.getByLabel("Exact AI adoption").press("Enter");
  assert.equal(await p.getByRole("slider", { name: "AI adoption" }).inputValue(), "84");
  await click(p, "5 years");
  const address = p.url();
  await p.reload();
  await enabled(p);
  assert.equal(await p.getByRole("slider", { name: "AI adoption" }).inputValue(), "84");
  await click(p, "Save scenario");
  await p.getByLabel("Scenario name").fill("California & <no-script>");
  await p.getByRole("dialog").getByRole("button", { name: "Save scenario" }).click();
  await p.reload();
  await enabled(p);
  await click(p, "Reset");
  await click(p, /Saved scenarios/);
  await click(p, "Compare");
  assert.equal(await p.locator(".key.violet").count(), 1);
  await p.getByLabel("Chart metric").selectOption("2");
  await p.locator(".plot").press("Home");
  assert.match(await p.locator(".plot-tip").innerText(), /2025/);
  await p.locator(".plot").press("ArrowRight");
  assert.match(await p.locator(".plot-tip").innerText(), /2026/);
  await p.locator(".plot").press("Escape");
  await p.locator(".plot").press("ArrowLeft");
  assert.match(await p.locator(".plot-tip").innerText(), /2034/);
  await click(p, "Growth & rollout range");
  assert.equal(await p.locator(".band-area").count(), 0);
  await click(p, "Show data table");
  assert.equal(await p.locator(".projection-table tbody tr").count(), 11);
  await click(p, "Show chart");
  await click(p, "Expand chart");
  assert.equal(await p.getByRole("dialog").locator(".band-area").count(), 0);
  await p.getByRole("dialog").getByRole("button", { name: "Show data table" }).click();
  await p.keyboard.press("Escape");
  assert.equal(await p.locator(".projection-table tbody tr").count(), 11);
  await click(p, "Show chart");
  await click(p, "Sensitivity");
  await accessible(p, "sensitivity");
  assert.equal(await p.locator(".analysis-body tbody tr").count(), 4);
  await click(p, "Model & sources");
  assert.equal(await p.locator(".citation").count(), 5);
  await click(p, "Export");
  const report = await download(p, /Download report/);
  assert(report.includes("California &amp; &lt;no-script&gt;") && !report.includes("<no-script>"));
  assert.match(report, /Source notes/);
  assert.match(report, /Saved for 2030, evaluated for 2035/);
  assert.match(report, /v=2&amp;metric=2&amp;compare=/);
  assert.match(report, /different years at their published scales/);
  assert.match(report, /90% participation/);
  const reportPage = await pageFor(1400, 1000);
  await reportPage.setContent(report);
  assert.equal(await reportPage.locator("svg polyline").count(), 3);
  assert.equal(await reportPage.locator("table").count(), 5);
  await png(reportPage, "report");
  await reportPage.close();
  await click(p, "Export");
  const data = await download(p, /Projection data/);
  assert.equal(data.trim().split("\n").length, 45);
  assert(!/NaN|undefined|Infinity/.test(data));
  for (const field of [
    "comparison_value",
    "difference_vs_baseline",
    "difference_vs_comparison",
    "comparison_saved_end_year",
    "paired_change_p10",
    "paired_change_p90",
    "starting_participation_pct",
    "annual_benefits_and_support_change_usd",
  ])
    assert(data.includes(field), field);
  assert.match(data, /v=2&metric=2&compare=7,5,/);
  assert.match(data, /"2026-12"/);
  assert.match(data, /,2030,"7,5,/);
  await click(p, "Stop comparing");
  await click(p, /Saved scenarios/);
  await click(p, /Rename California/);
  await p.getByLabel("Scenario name").fill("Saved example");
  await click(p, "Rename");
  await click(p, "Open");
  assert.equal(p.url(), address);
  await click(p, /Saved scenarios/);
  await click(p, "Delete Saved example");
  await click(p, "Delete");
  await click(p, "Close");
  await click(p, /Saved scenarios/);
  await p.locator(".paste summary").click();
  await p.getByLabel("Scenario link or code").fill(address);
  await click(p, "Open scenario");
  assert.equal(p.url(), address);
  await click(p, "Reset");
  await click(p, "Targets");
  await accessible(p, "target controls");
  await p.getByLabel("Target (people)").fill("47,00,000");
  assert(await p.getByRole("button", { name: "Find setting" }).isDisabled());
  await p.getByLabel("Target (people)").fill("47,000,000");
  await click(p, "Find setting");
  assert.match(await p.locator(".target-result").innerText(), /adoption at/);
  await click(p, "Apply setting");
  assert.equal(await p.getByRole("slider", { name: "AI adoption" }).inputValue(), "87");
  await p.getByLabel("Target (people)").fill("999999999");
  await click(p, "Find setting");
  assert.match(await p.locator(".target-result").innerText(), /No setting/);
  await p.getByRole("combobox", { name: "Outcome" }).selectOption("2");
  await click(p, "5 years");
  const participation = p.getByLabel("Target (%)", { exact: true });
  await participation.fill("93.66");
  await click(p, "Find setting");
  assert.match(await p.locator(".target-result").innerText(), /No setting[\s\S]*93\.6585%/);
  await participation.fill("93.5");
  await click(p, "Find setting");
  await click(p, "Apply setting");
  assert.equal(await participation.inputValue(), "93.5");
  assert.equal(await p.getByLabel("Chart metric").inputValue(), "2");
  assert.match(await p.locator(".target-result").innerText(), /Goal met/);
  await click(p, "Key findings");
  await click(p, /Select policy model/);
  await p.getByRole("searchbox").fill("crisis response");
  await click(p, /Civilian crisis response/);
  assert.match(await p.locator(".model-select").textContent(), /Civilian/);
  const capacity = p.getByRole("slider", { name: "Daily team capacity" });
  await p.getByLabel("Location").selectOption({ label: "Alabama" });
  assert.equal(await capacity.inputValue(), String(Math.round((25000 * 4503055) / 213652929)));
  await p.getByLabel("Location").selectOption("0");
  assert.equal(await capacity.inputValue(), "25000");
  await click(p, "Methodology");
  await accessible(p, "methodology");
  await click(p, "Browse source data");
  await p.locator(".trend").waitFor();
  await assertFit(p, "data");
  await accessible(p, "data");
  await png(p, "explorer");
  console.log(
    "Passed simulator controls, precise entry, scenario persistence, comparisons, keyboard charts, analysis and exports",
  );
  const pick = p.getByLabel("Historical indicator");
  const types = await pick.locator("option").evaluateAll((opts) => opts.map((o) => o.value));
  assert.equal(types.length, 34);
  for (const id of types) {
    await pick.selectOption(id);
    const place = p.getByLabel("Historical area");
    if ((await place.count()) && (await place.inputValue()) === "")
      await place.selectOption({ label: "California" });
    if (id.startsWith("epoch-"))
      assert.match(await p.locator(".past").innerText(), /All locations in the Epoch AI dataset/);
    assert.equal(await p.locator(".trend").count(), 1, id);
    assert(!/NaN|Infinity|undefined/.test(await p.locator(".past").innerText()), id);
  }
  await pick.selectOption("cbo-outlays");
  await p.getByLabel("Historical period").selectOption("10");
  assert.match(await p.locator(".trend-note").textContent(), /10 fiscal years/);
  await pick.selectOption("people");
  await p.getByLabel("Historical area").selectOption({ label: "California" });
  await click(p, "Show historical table");
  assert.equal(await p.locator(".trend-table tbody tr").count(), 6);
  await click(p, "Show historical chart");
  const raw = await download(p, "Download historical series");
  assert(raw.includes("California") && raw.includes("2025"));
  await p.getByLabel("Filter by policy").selectOption("8");
  await p.getByRole("searchbox").fill("first-time");
  await p.locator(".data-row").first().click();
  assert(await p.locator(".row-more a").first().getAttribute("href"));
  const filtered = await download(p, "Download CSV");
  assert(filtered.includes("gao-fafsa-drop"));
  await click(p, "Clear filters");
  await click(p, "Next");
  assert.equal(await p.getByLabel("Results page").inputValue(), "1");
  await click(p, "Previous");
  await click(p, "Policy library");
  await accessible(p, "library");
  assert.equal(await p.locator(".library-card").count(), 24);
  await click(p, "Rights & equity");
  assert((await p.locator(".library-card").count()) < 24);
  await click(p, "All policies");
  await p.getByRole("searchbox").fill("Backlog forecasting");
  await p.locator(".library-card").first().click();
  assert.match(await p.locator(".model-select").innerText(), /Backlog forecasting/);
  await png(p, "backlog");
  await p.getByLabel("Chart metric").selectOption("1");
  await click(p, "Sensitivity");
  const peak = p.locator(".analysis-body tbody tr").first().locator('[data-label="Highest"]');
  assert.match(await peak.innerText(), /at 56%/);
  assert.equal(await peak.getAttribute("title"), "1,905,342");
  await click(p, "Key findings");
  console.log(
    "Passed all " +
      types.length +
      " history chart series, source filters, downloads, pagination and policy search",
  );
  for (const width of [320, 360, 390, 480, 612, 768, 805, 940, 1024, 1100, 1440]) {
    await p.setViewportSize({ width, height: 900 });
    for (const item of catalog) {
      const key =
        [
          item.id,
          10,
          0,
          0.61,
          4,
          ...item.levers.map((l) => l.value),
          ...(item.id === 7 ? [90] : []),
        ].join(",") + "?v=2&metric=0";
      await p.evaluate((key) => (location.hash = "simulator/" + key), key);
      await p.waitForFunction(
        (s) => document.querySelector(".model-select span")?.textContent === s,
        item.name,
      );
      const txt = await p.locator("main").textContent();
      assert(!/NaN|Infinity|undefined/.test(txt));
      await assertFit(p, item.name + " at " + width);
    }
  }
  console.log("Passed layout checks for all 24 policies across 11 widths");
  const mobile = await pageFor(390, 844);
  await mobile.goto(url);
  await enabled(mobile);
  await accessible(mobile, "phone");
  await mobile.locator(".mobile-toggle").click();
  await mobile.getByRole("slider", { name: "Outreach effectiveness" }).press("End");
  await mobile.locator(".mobile-toggle").click();
  await png(mobile, "phone");
  await click(mobile, "Show data table");
  const corner = await mobile.locator(".projection-table").evaluate((el) => {
    el.scrollTo(el.scrollWidth, el.scrollHeight);
    const b = el.getBoundingClientRect();
    return document.elementFromPoint(b.x + 8, b.y + 10)?.closest("th")?.textContent;
  });
  assert.equal(corner, "Year");
  await click(mobile, "Show chart");
  await click(mobile, "Sensitivity");
  await assertFit(mobile, "narrow sensitivity table");
  await click(mobile, "Data explorer");
  await assertFit(mobile, "mobile data");
  await click(mobile, "Policy library");
  await assertFit(mobile, "mobile library");
  // Forced colors replace backgrounds, so anything shown by color alone needs its own rule.
  for (const colorScheme of ["light", "dark"]) {
    const contrast = await pageFor(1280, 900);
    await contrast.emulateMedia({ forcedColors: "active", colorScheme });
    await contrast.goto(url);
    await enabled(contrast);
    const missing = await contrast.evaluate(
      (canvas) => {
        const style = (selector) => getComputedStyle(document.querySelector(selector));
        const hidden = (color) =>
          color === canvas || color === "none" || /^rgba\(.*, 0\)$/.test(color);
        const lost = [];
        for (const [selector, property] of [
          [".segments [aria-pressed=true]", "backgroundColor"],
          [".key.band", "backgroundColor"],
          [".plot text", "fill"],
          [".plot .end-value", "fill"],
          [".band-area", "fill"],
          [".series-policy", "stroke"],
          [".series-baseline", "stroke"],
        ])
          if (hidden(style(selector)[property])) lost.push(selector);
        // Box shadows mark these, and the browser drops them by default.
        for (const selector of [
          ".nav nav [aria-current]",
          ".analysis-tabs [aria-pressed=true]",
          ".kpi.plotted",
        ])
          if (style(selector).boxShadow === "none") lost.push(selector);
        if (style(".slider input").forcedColorAdjust !== "none") lost.push("slider");
        return lost;
      },
      colorScheme === "light" ? "rgb(255, 255, 255)" : "rgb(0, 0, 0)",
    );
    assert.deepEqual(missing, [], colorScheme + " high contrast");
    await png(contrast, "high-contrast-" + colorScheme);
    await contrast.close();
  }
  console.log("Passed high-contrast states and chart keys");
  await testExplorer(browser, url);
  await testScenarios(browser, url);
  const dev = await createServer({
    server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false },
  });
  try {
    await dev.listen();
    const app = await pageFor(1280, 850);
    await app.goto(dev.resolvedUrls.local[0]);
    await enabled(app);
    assert.deepEqual(await app.locator(".stat").allTextContents(), original);
    await click(app, "Data explorer");
    await app.locator(".trend").waitFor();
    assert.match(await app.locator(".browse-head").nth(1).innerText(), /6,969/);
    await app.close();
  } finally {
    await dev.close();
  }
  console.log("Passed development server and automated accessibility scans");
  const offline = await pageFor(1280, 900);
  const attempted = [];
  await offline.route("**/*", async (req) => {
    if (req.request().resourceType() === "document") return req.continue();
    attempted.push(req.request().url().slice(0, 150));
    await req.abort();
  });
  await offline.goto(url + "CivicLens.html");
  await enabled(offline);
  assert.deepEqual(await offline.locator(".stat").allTextContents(), original);
  await offline.context().setOffline(true);
  await click(offline, "20 years");
  await click(offline, "Data explorer");
  await offline.locator(".trend").waitFor();
  assert.match(await offline.locator(".browse-head").nth(1).innerText(), /6,969/);
  await click(offline, "Policy library");
  await offline.locator(".library-card").last().click();
  await enabled(offline);
  assert.deepEqual(attempted, []);
  assert.deepEqual(errors, []);
  console.log(
    "Passed mobile interaction and offline single-document checks without external resources or browser errors",
  );
} finally {
  await browser.close();
  await server.close();
}
