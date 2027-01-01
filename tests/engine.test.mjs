import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import test from "node:test";
import { catalog } from "../ui/catalog.ts";
const source = (file) => JSON.parse(readFileSync("data/" + file + ".json", "utf8"));
const rows = [...source("inputs"), ...source("research")];
const index = new Map(rows.map((d) => [d.id, d]));
const { instance } = await WebAssembly.instantiate(
  readFileSync("target/wasm32-unknown-unknown/release/civiclens.wasm"),
);
const rust = instance.exports;
const scale = (l, v) => (l.unit === "%" ? v / 100 : v);
const run = (p, options = {}) => {
  const {
    values = p.levers.map((l) => l.value),
    region = 0,
    years = 10,
    midpoint = 4,
    growth = 0.0061,
    snapRate = 90,
  } = options;
  const addr = rust.simulate(
    p.id,
    region,
    years,
    growth,
    midpoint,
    ...p.levers.map((l, i) => scale(l, values[i])),
    snapRate / 100,
  );
  assert(addr, p.name);
  const data = Array.from(new Float64Array(rust.memory.buffer, addr, 24 * (years + 1)));
  assert(
    data.every((v, i) => Number.isFinite(v) && (i % 24 >= 16 || v >= -1e-6)),
    p.name + " has an invalid number: " + data.find((v) => !Number.isFinite(v) || v < 0),
  );
  assert.deepEqual(data.slice(0, 4), data.slice(4, 8));
  assert.deepEqual(data.slice(0, 4), data.slice(8, 12));
  for (let t = 0; t <= years; t++) {
    for (let m = 0; m < 4; m++) {
      const offset = t * 24 + m;
      assert(data[offset + 16] <= data[offset + 20]);
      assert(data[offset + 8] <= data[offset + 12]);
      if (["pct", "pp"].includes(p.metrics[m].unit)) assert(data[offset + 12] <= 100.0000001);
    }
  }
  return data.slice(24 * years, 24 * (years + 1));
};
test("Each measured policy has four controls, four metrics and traceable numeric anchors", () => {
  assert.equal(catalog.length, 24);
  assert.equal(new Set(catalog.map((p) => p.id)).size, 24);
  assert.equal(new Set(catalog.map((p) => p.name)).size, 24);
  assert.equal(index.size, rows.length);
  for (const p of catalog) {
    assert(![21, 22].includes(p.id));
    assert.equal(p.levers.length, 4);
    assert.equal(p.metrics.length, 4);
    assert(p.sources.length > 0);
    for (const l of p.levers) {
      assert(l.value >= l.min && l.value <= l.max && l.step > 0);
      assert(l.note && l.label);
    }
    for (const id of p.sources) {
      if (id === "988-answered") {
        assert.equal(
          rows.filter((d) => d.id.startsWith("988-") && d.id.endsWith("-answered")).length,
          672,
        );
        continue;
      }
      const d = index.get(id);
      assert(d && Number.isFinite(d.value) && d.url.startsWith("https://") && d.note, id);
    }
  }
});
for (const p of catalog) {
  test(p.name + " | minimum, maximum, mixed and default projections", () => {
    const center = run(p);
    assert.notDeepEqual(center.slice(0, 4), center.slice(4, 8), p.name);
    const effects = p.levers.map(() => false);
    for (let k = 0; k < 16; k++) {
      const values = p.levers.map((l, i) => ((k >> i) & 1 ? l.max : l.min));
      run(p, { values, years: 20, midpoint: k % 2 ? 1 : 10, growth: k % 3 ? 0.05 : -0.03 });
    }
    for (let i = 0; i < 4; i++) {
      const outputs = ["min", "max"].map((key) =>
        run(p, { values: p.levers.map((l, j) => (j === i ? l[key] : l.value)) }),
      );
      effects[i] = outputs[0].some((v, k) => Math.abs(v - outputs[1][k]) > 1e-6);
    }
    assert.deepEqual(effects, [true, true, true, true], p.name + " has a disconnected control");
  });
}
test("National, 50-state and DC participation rates & enrollment ceilings", () => {
  const p = catalog.find((p) => p.id === 7);
  const populations = readFileSync("data/population.csv", "utf8").trim().split("\n").slice(1);
  const rates = readFileSync("data/participation.csv", "utf8").trim().split("\n").slice(1);
  assert.equal(rates.length, 52);
  for (const [region, row] of rates.entries()) {
    const y = run(p, { region, growth: rust.default_growth(region) });
    const ptr = rust.rates() + 24 * region;
    const rate = 90;
    assert(
      Math.abs(new Float64Array(rust.memory.buffer, ptr, 3)[1] * 100 - Number(row.split(",")[2])) <
        1e-8,
    );
    const flat = run(p, { region, snapRate: 100 });
    assert.equal(flat[0], flat[4]);
    assert(y[4] > y[0]);
    assert(Math.abs(y[2] - rate) < 1e-5);
    assert(y[4] >= y[0] - 1e-6 && y[6] >= rate - 1e-6 && y[6] <= 100.00001);
    assert(y[5] < y[1] * 1.3);
    const [name, start, , , , , stop] = populations[region].split(",");
    assert.equal(name, row.split(",")[0]);
    assert(Math.abs(rust.default_growth(region) - ((+stop / +start) ** 0.2 - 1)) < 1e-10);
  }
});
test("Reject invalid region, policy and horizon", () => {
  const args = Array(12).fill(0);
  assert.equal(rust.simulate(21, 0, 10, 0, 4, ...args), 0);
  assert.equal(rust.simulate(10, 52, 10, 0, 4, ...args), 0);
  assert.equal(rust.simulate(1, 0, 21, 0, 4, ...args), 0);
  assert.equal(rust.simulate(1, 0, 0, 0, 4, ...args), 0);
  assert.equal(rust.simulate(7, 0, 5, NaN, 4, ...args), 0);
});
test("Regional response and reference ledgers use actual reported cells", () => {
  const regionData = readFileSync("data/response.csv", "utf8").trim().split("\n").slice(1);
  const dispatcher = catalog.find((x) => x.id === 12);
  const service = catalog.find((x) => x.id === 15);
  let coverage = 0;
  for (const [i, line] of regionData.entries()) {
    if (i === 0) continue;
    const [name, code, calls, ...cells] = line.split(",");
    if (calls) {
      coverage++;
      const output = run(dispatcher, { region: i, growth: 0 });
      assert(
        Math.abs(
          output[1] -
            index.get("calls-911-" + name.toLowerCase().replaceAll(" ", "-") + "-2021").value *
              0.08,
        ) < 1e-4,
      );
    } else assert(Number.isNaN(rust.contact_count(12, i)));
    assert.equal(cells.length, 12);
    cells.forEach((value, m) =>
      assert.equal(
        +value,
        index.get("988-" + code + "-2025-" + String(m + 1).padStart(2, "0") + "-answered").value,
      ),
    );
    const value = run(service, { region: i, growth: 0 });
    assert(Math.abs(value[3] - rust.contact_count(15, i) * 0.06) < 1e-6);
  }
  assert.equal(coverage, 43);
});

test("Only paired effects collapse to zero when the policy is disabled", () => {
  const snap = catalog.find((p) => p.id === 7);
  const y = run(snap, { values: [0, 55, 60, 35] });
  assert.deepEqual(y.slice(16), Array(8).fill(0));
  assert(y[12] > y[8]);
  const adjusted = run(snap, { snapRate: 80 });
  assert.equal(adjusted[2], 80);
  assert(adjusted[16] > 0 && adjusted[21] < 0);
});
test("FAFSA coverage and education hours apply to the right students", () => {
  const fafsa = run(
    catalog.find((p) => p.id === 8),
    { years: 5, midpoint: 5, growth: 0, values: [100, 50, 100, 60] },
  );
  assert.equal(fafsa[7], 4425000);
  assert.equal(
    run(
      catalog.find((p) => p.id === 25),
      { values: [75, 85, 0, 0] },
    )[4],
    0,
  );
});

test("Target controls preserve reference populations and reproduce the reported range", () => {
  assert.deepEqual(catalog.find((p) => p.id === 3).targets[3], [3]);
  assert(
    !catalog
      .find((p) => p.id === 16)
      .targets.flat()
      .includes(0),
  );
  for (const p of catalog) {
    assert.equal(p.targets.length, 4);
    const inputs = p.levers.map((l) => scale(l, l.value));
    for (const [metric, choices] of p.targets.entries()) {
      assert(choices.length && new Set(choices).size === choices.length);
      for (const lever of choices) {
        const l = p.levers[lever];
        const label = [p.name, p.metrics[metric].label, l.label].join(" / ");
        const address = rust.seek(
          p.id,
          0,
          10,
          0.0061,
          4,
          ...inputs,
          metric,
          lever,
          scale(l, l.min),
          scale(l, l.step),
          Math.round((l.max - l.min) / l.step),
          0,
          1,
          0.9,
        );
        assert(address, label);
        // simulate reuses the same memory, so copy both extrema before replay.
        const [low, high, , , minAt, maxAt] = new Float64Array(rust.memory.buffer, address, 6);
        assert(high > low, label);
        for (const [step, expected] of [
          [minAt, low],
          [maxAt, high],
        ]) {
          const values = p.levers.map((control, i) =>
            i === lever ? Number((l.min + l.step * step).toFixed(6)) : control.value,
          );
          const actual = run(p, { values })[4 + metric];
          assert(Math.abs(expected - actual) < 1e-6 + Math.abs(expected) * 1e-12, label);
        }
      }
    }
  }
});
