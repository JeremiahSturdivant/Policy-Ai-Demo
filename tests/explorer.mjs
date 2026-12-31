import { strict as assert } from "node:assert";

export async function testExplorer(browser, url) {
  const page = await browser.newPage({
    viewport: { width: 320, height: 780 },
    hasTouch: true,
    isMobile: true,
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name) => page.getByRole("button", { name, exact: typeof name === "string" });
  const indicator = page.getByLabel("Historical indicator");
  const area = page.getByLabel("Historical area");
  const policy = page.getByLabel("Filter by policy");
  const chart = page.locator(".trend");
  const search = page.getByRole("searchbox");
  try {
    await page.goto(url + "#data");
    await chart.waitFor();
    await page.evaluate(() => document.fonts.ready);
    await button("Show historical table").click();
    assert(await page.locator(".trend-table").evaluate((el) => el.scrollWidth <= el.clientWidth));
    await button("Show historical chart").click();
    await indicator.selectOption("apt-snap");
    assert.equal(await area.inputValue(), "");
    assert.equal(await chart.count(), 0);
    await area.selectOption({ label: "Wyoming" });
    await button("Show historical table").click();
    const series = await page.locator(".trend-table tbody td:first-of-type").allTextContents();
    assert.equal(series[0], "94.68%");
    assert.equal(series.at(-1), "94.74%");
    assert.match(await page.locator(".past-values").innerText(), /\+0.06 pp/);
    await button("Show historical chart").click();
    await indicator.selectOption("epoch-government");
    assert.deepEqual(await chart.locator("text[text-anchor='end']").allTextContents(), [
      "0",
      "1",
      "2",
      "3",
    ]);
    await indicator.selectOption("rate");
    await area.selectOption({ label: "California" });
    assert.match(
      await page.locator(".history-scope").innerText(),
      /California.*Jan 2025.*Dec 2025/,
    );
    assert(await area.evaluate((e) => e.clientWidth > 160));
    assert(await page.getByLabel("Historical period").evaluate((e) => e.clientWidth > 120));
    await chart.tap({ position: { x: 10, y: 90 } });
    assert.equal(await chart.getAttribute("aria-valuenow"), "1");
    await chart.press("ArrowRight");
    assert.equal(await chart.getAttribute("aria-valuenow"), "2");
    await chart.press("End");
    assert.equal(await chart.getAttribute("aria-valuenow"), "12");

    await policy.selectOption("2");
    assert.equal(await indicator.inputValue(), "bills");
    assert.equal(await chart.getAttribute("aria-valuetext"), "2025 10,488");
    await policy.selectOption("8");
    assert.equal(await indicator.inputValue(), "");
    assert.match(await page.locator(".history-scope").innerText(), /No matching.*FAFSA/);
    assert.deepEqual(
      await page
        .locator(".source-role")
        .allTextContents()
        .then((x) => x.slice(0, 4)),
      ["Model input", "Model input", "Default growth", "Default growth"],
    );
    await policy.selectOption("12");
    assert.equal(await indicator.inputValue(), "");
    await search.fill("California incoming 911 calls");
    const row = page.locator(".data-row").first();
    assert.match(await row.innerText(), /Model input/);
    await row.click();
    await button(/Civilian crisis response \(model input\).*California/).click();
    assert.equal(await page.getByLabel("Location", { exact: true }).inputValue(), "5");
    await button("Data explorer").click();
    await policy.selectOption("7");
    await search.fill("Texas SNAP participation rate FY 2022");
    assert.match(await row.innerText(), /Context/);
    await search.fill("Texas monthly SNAP participants FY 2025");
    assert.match(await row.innerText(), /Model input/);
    await row.click();
    await button(/SNAP automation \(model input\).*Texas/).click();
    const location = page.getByLabel("Location", { exact: true });
    assert.equal(await location.locator("option:checked").innerText(), "Texas");
    await button("Model & sources").click();
    await button("Explore the source data").click();
    assert.equal(await area.locator("option:checked").innerText(), "Texas");
    assert.equal(await indicator.inputValue(), "people");
    assert.match(await page.locator(".source-scope").innerText(), /Texas/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    assert.deepEqual(errors, []);
    console.log(
      "Passed regional input links, source filters, historical precision, chart labels and touch controls",
    );
  } finally {
    await page.close();
  }
}
