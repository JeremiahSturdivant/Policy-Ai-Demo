import { strict as assert } from "node:assert";
import { pathToFileURL } from "node:url";

const click = (scope, name) =>
  scope.getByRole("button", { name, exact: typeof name === "string" }).click();
const saved = (p) => click(p, /^Saved scenarios/);
const current = (p, name) => p.locator(".model-select span").filter({ hasText: name }).waitFor();
const dialog = (p) => p.getByRole("dialog");
const submit = async (p, value, button = "Save scenario") => {
  await p.getByLabel("Scenario name").fill(value);
  await click(dialog(p), button);
};
const card = (p, name) => p.locator(".saved-item").filter({ hasText: name });
const legacyCode = "7,10,0,0.61,4,65,55,60,35";
const legacy = {
  key: "legacy",
  name: "Older scenario",
  created: 100,
  settings: { id: 7, region: 0, years: 10, growth: 0.61, midpoint: 4, levers: [65, 55, 60, 35] },
};

async function checkStorage(a, b) {
  // Open both dialogs before the first write. Stale list snapshots used to silently drop saves.
  await click(a, "5 years");
  await Promise.all([a, b].map((p) => click(p, "Save scenario")));
  await submit(a, "Private five year plan");
  await submit(b, "Second");
  await a.reload();
  await saved(a);
  await card(a, "Second").waitFor();
  await card(a, "Private five year plan").waitFor();
  await saved(b);
  await click(b, "Rename Second");
  await click(a, "Delete Second");
  await click(dialog(a), "Delete");
  await submit(b, "Resurrected", "Rename");
  await dialog(b).getByRole("alert").waitFor();
  await click(b, "Cancel");
  assert.equal(await card(b, "Resurrected").count(), 0);
  await click(a, "Rename Private five year plan");
  await submit(a, "Private 2030", "Rename");
  await card(b, "Private 2030").waitFor();
  await click(a, "Close");
  await click(b, "Close");

  // Public links should keep the comparison horizon, but never disclose local names.
  await click(b, "20 years");
  await saved(b);
  await click(card(b, "Private 2030"), "Compare");
  await b.getByLabel("Chart metric").selectOption("3");
  const link = b.url();
  assert(!link.includes("Private"));
  assert.match(link, /metric=3&compare=/);
  await b.reload();
  await b.getByText("Comparing with Private 2030").waitFor();
  await click(b, "Policy library");
  await b.reload();
  await click(b, "Simulator");
  await b.getByText("Comparing with Private 2030").waitFor();
  assert.equal(b.url(), link);
  const receiver = await b.context().browser().newPage();
  try {
    await receiver.goto(link);
    await receiver.getByText("Comparing with Shared scenario").waitFor();
    assert.match(
      await receiver.locator(".comparing").innerText(),
      /Saved for 2030, evaluated for 2045/,
    );
    assert.equal(await receiver.getByLabel("Chart metric").inputValue(), "3");
    await click(receiver, "Stop comparing");
    assert(!receiver.url().includes("compare="));
    await saved(receiver);
    await receiver.locator(".paste summary").click();
    await receiver.getByLabel("Scenario link or code").fill(link);
    await click(receiver, "Open scenario");
    assert.equal(receiver.url(), link);
  } finally {
    await receiver.close();
  }
}

async function checkNavigation(p, url) {
  await p.goto(url);
  await click(p, /Select policy model/);
  await click(p, /Budget negotiations/);
  await saved(p);
  await click(p, "Rename Private 2030");
  await p.goBack();
  await current(p, "SNAP automation");
  assert.equal(p.url(), url);
  await click(p, "Save scenario");
  await dialog(p).getByRole("heading", { name: "Save scenario" }).waitFor();
  await click(p, "Cancel");
  await p.goForward();
  await current(p, "Budget negotiations");

  const invalid = url + "#simulator/8,10,0,0.61,4,101,70,65,15";
  await p.goto(invalid);
  for (const pass of ["hash change", "reload"]) {
    if (pass === "reload") await p.reload();
    await p.getByRole("alert").filter({ hasText: "First-time applicants" }).waitFor();
    assert.equal(await p.locator(".projection,.export,.save-btn").count(), 0, pass);
  }
  await saved(p);
  await p.locator(".paste summary").click();
  await p.getByLabel("Scenario link or code").fill(invalid);
  assert.match(await p.locator("#paste-error").innerText(), /First-time applicants/);
  assert(await p.getByRole("button", { name: "Open scenario" }).isDisabled());
  await click(p, "Close");
  await click(p, "Open default scenario");
  await current(p, "SNAP automation");
  for (const [suffix, message] of [
    [",90?v=3&metric=0", "unsupported"],
    [",90?v=2&metric=4", "selected outcome"],
    ["?v=2&metric=0", "missing its starting participation"],
    [",90?v=2&metric=0&compare=" + legacyCode, "comparison is missing"],
    [",90?v=2&metric=0&compare=7,10,5,0.61,4,65,55,60,35,90", "same policy and location"],
  ]) {
    await p.goto(url + "#simulator/" + legacyCode + suffix);
    await p.getByRole("alert").filter({ hasText: message }).waitFor();
  }
  await p.goto(url + "#simulator/" + legacyCode);
  await current(p, "SNAP automation");
  await p.getByText(/uses an older format/).waitFor();
  await p.evaluate(
    (item) => localStorage.setItem("civiclens.scenarios.v1", JSON.stringify([item])),
    legacy,
  );
  await p.reload();
  await saved(p);
  await click(card(p, "Older scenario"), "Open");
  await p.getByText(/uses an older format/).waitFor();
  await click(p, "Save scenario");
  await submit(p, "Updated settings");
  await saved(p);
  await click(p, "Delete Older scenario");
  await click(dialog(p), "Delete");
  await p.reload();
  await saved(p);
  assert.equal(await card(p, "Older scenario").count(), 0);
  await card(p, "Private 2030").waitFor();
  await click(card(p, "Updated settings"), "Open");
  assert.match(p.url(), /,90\?v=2&metric=0$/);
}

async function checkSliderHistory(browser, url) {
  const p = await browser.newPage();
  try {
    // Safari allows 100 history calls in ten seconds, then throws.
    await p.addInitScript(() => {
      const calls = [];
      for (const name of ["pushState", "replaceState"]) {
        const original = history[name];
        history[name] = (...args) => {
          const now = performance.now();
          while (calls.length && now - calls[0] >= 10_000) calls.shift();
          if (calls.length >= 100) throw new DOMException("Too many calls", "SecurityError");
          calls.push(now);
          return original.apply(history, args);
        };
      }
    });
    await p.goto(url);
    const slider = p.getByRole("slider", { name: "AI adoption" });
    await slider.press("Home");
    for (const key of ["ArrowRight", "ArrowLeft", "ArrowRight"])
      for (let i = 0; i < 60; i++) await slider.press(key);
    assert.equal(await slider.inputValue(), "60");
    await click(p, "5 years");
    await p.waitForFunction(() => location.hash.startsWith("#simulator/7,5,0,0.61,4,60,"));
    // A view change must keep the last slider value in the entry it leaves.
    await slider.press("ArrowRight");
    await slider.press("ArrowRight");
    await click(p, "Policy library");
    await p.goBack();
    await slider.waitFor();
    assert.equal(await slider.inputValue(), "62");
  } finally {
    await p.close();
  }
}

async function checkStartup(browser, url) {
  const plain = await browser.newPage({ javaScriptEnabled: false });
  const missing = await browser.newPage();
  const blocked = await browser.newPage();
  try {
    await plain.goto(url);
    assert.match(await plain.locator("body").innerText(), /Enable JavaScript/);
    await missing.addInitScript(() => {
      window.DecompressionStream = undefined;
    });
    await missing.goto(url);
    assert.match(await missing.getByRole("alert").innerText(), /DecompressionStream/);
    await blocked.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new Error("storage disabled");
      };
    });
    await blocked.goto(url);
    await click(blocked, "Save scenario");
    await submit(blocked, "Keeps draft");
    await dialog(blocked).getByRole("alert").waitFor();
    assert.equal(await blocked.getByLabel("Scenario name").inputValue(), "Keeps draft");
  } finally {
    await Promise.all([plain, missing, blocked].map((p) => p.close()));
  }
}

async function checkPortable(browser) {
  const p = await browser.newPage();
  try {
    await p.addInitScript(() => {
      // Exercise manual copy without touching the user's clipboard.
      Object.defineProperty(navigator, "clipboard", { value: undefined });
    });
    await p.goto(pathToFileURL("dist/CivicLens.html").href);
    await click(p, "5 years");
    await p.getByLabel("Chart metric").selectOption("1");
    await click(p, "Save scenario");
    await submit(p, "Offline");
    await click(p, "Export");
    await click(p, /Copy scenario code/);
    const code = await p.locator("#share-link").inputValue();
    assert.match(code, /^7,5,.*\?v=2&metric=1$/);
    await p.reload();
    await saved(p);
    await card(p, "Offline").waitFor();
    await p.locator(".paste summary").click();
    await p.getByLabel("Scenario link or code").fill(code);
    await click(p, "Open scenario");
    assert.equal(await p.getByLabel("Chart metric").inputValue(), "1");
  } finally {
    await p.close();
  }
}

export async function testScenarios(browser, url) {
  const context = await browser.newContext();
  context.setDefaultTimeout(5000);
  try {
    const a = await context.newPage(),
      b = await context.newPage();
    await Promise.all([a.goto(url), b.goto(url)]);
    await checkStorage(a, b);
    await checkNavigation(a, url);
    await checkSliderHistory(browser, url);
    await checkStartup(browser, url);
    await checkPortable(browser);
    console.log(
      "Passed multi-tab saves, navigation, shared comparisons, legacy links, startup recovery and file-based scenarios",
    );
  } finally {
    await context.close();
  }
}
