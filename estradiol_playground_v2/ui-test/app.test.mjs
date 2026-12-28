import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "sim", "src");
const plain = (value) => JSON.parse(JSON.stringify(value));

globalThis.window = globalThis;
for (const file of ["assets/model-data.js", "assets/preset-library.js"]) {
  vm.runInThisContext(fs.readFileSync(path.join(root, file), "utf8"), { filename: file });
}
const context = await import("../sim/src/ui/context.js");
const controls = await import("../sim/src/ui/controls.js");
const tables = await import("../sim/src/ui/tables.js");
const results = await import("../sim/src/ui/results.js");
const chart = await import("../sim/src/ui/chart.js");
const { init } = await import("../sim/src/ui/bootstrap.js");
const app = { ...context, ...controls, ...tables, ...results, ...chart };

function makeElement() {
  const attributes = {};
  return {
    innerHTML: "",
    textContent: "",
    value: "",
    checked: false,
    hidden: false,
    tabIndex: 0,
    dataset: {},
    label: "",
    disabled: false,
    classList: { toggle() {}, add() {}, remove() {} },
    setAttribute(name, value) {
      attributes[name] = value;
    },
    getAttribute(name) {
      return attributes[name] ?? null;
    },
    addEventListener() {},
    querySelectorAll() {
      return [];
    },
    querySelector() {
      return null;
    },
    append() {},
    appendChild() {},
    remove() {},
  };
}

function installDom() {
  const elements = new Map();
  const getElementById = (id) => {
    if (!elements.has(id)) {
      elements.set(id, makeElement());
    }
    return elements.get(id);
  };
  globalThis.document = {
    readyState: "complete",
    body: { dataset: {} },
    documentElement: { dataset: {} },
    getElementById,
    createElement: makeElement,
    querySelectorAll() {
      return [];
    },
    addEventListener() {},
  };
  globalThis.location = { href: "file:///tmp/index.html", hash: "" };
  globalThis.matchMedia = () => ({ matches: false });
  globalThis.addEventListener = () => {};
  return elements;
}

function captureScheduledCalls() {
  const calls = [];
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  globalThis.setTimeout = (callback, delay) => {
    calls.push({ callback, delay });
    return calls.length;
  };
  globalThis.clearTimeout = () => {};
  return {
    calls,
    restore() {
      globalThis.setTimeout = originalSetTimeout;
      globalThis.clearTimeout = originalClearTimeout;
    },
  };
}

function setPresetState(app, presetId, overrides = {}) {
  const rec = app.PRESET_BY_ID.get(presetId);
  assert.ok(rec, "missing preset " + presetId);
  Object.assign(app.state, {
    activeGroup: "injection",
    presetId: rec.id,
    units: "pg/mL",
    showBand: true,
    logY: false,
    showMenstrual: rec.showMenstrual === true,
    windowMode: "7",
    followupDays: rec.followupDays ?? null,
    repeatedRows: (rec.repeatedDoses || []).map((row) => ({ ...row })),
    customRows: (rec.customDoses?.entries || []).map((row) => app.normalizeCustomRow({ ...row })),
    customMode: rec.customDoses?.timeMode || "absolute",
    customShowCurve: rec.customDoses?.showCurve !== false,
    customShowBand: rec.customDoses?.showBand !== false,
    ...overrides,
  });
}

test("custom schedule rules retain their established behavior", () => {
  const injectionRows = [
    { model: "EV", dose: 4, time: 3, timeUnit: "days" },
    { model: "EEn", dose: 5, time: 7, timeUnit: "days" },
  ];

  app.state.customMode = "intervals";
  assert.deepEqual(plain(app.buildCustomSchedule(injectionRows)), {
    events: [
      { modelId: "EV", dose: 4, timeDays: 0 },
      { modelId: "EEn", dose: 5, timeDays: 7 },
    ],
    starts: [0, 7],
    sequential: false,
  });

  app.state.customMode = "absolute";
  assert.deepEqual(plain(app.buildCustomSchedule(injectionRows)), {
    events: [
      { modelId: "EV", dose: 4, timeDays: 3 },
      { modelId: "EEn", dose: 5, timeDays: 7 },
    ],
    starts: [3, 7],
    sequential: false,
  });

  assert.deepEqual(
    plain(
      app.buildCustomSchedule([
        { model: "EV", dose: 4, time: 7, timeUnit: "days" },
        { model: "oral", dose: 2, time: 12, timeUnit: "hours", days: 2 },
        { model: "gel", dose: 0.75, time: 24, timeUnit: "hours", days: 2 },
      ]),
    ),
    {
      events: [
        { modelId: "EV", dose: 4, timeDays: 0 },
        { modelId: "oral", dose: 2, timeDays: 7 },
        { modelId: "oral", dose: 2, timeDays: 7.5 },
        { modelId: "oral", dose: 2, timeDays: 8 },
        { modelId: "oral", dose: 2, timeDays: 8.5 },
        { modelId: "gel", dose: 0.75, timeDays: 9 },
        { modelId: "gel", dose: 0.75, timeDays: 10 },
      ],
      starts: [0, 7, 9],
      sequential: true,
    },
  );
});

test("row normalization and frequency text remain stable", () => {
  assert.deepEqual(
    plain(
      app.normalizeCustomRow({
        model: "EV",
        dose: 4,
        time: 1,
        timeUnit: "days",
        days: 7,
      }),
    ),
    { model: "EV", dose: 4, time: 1, timeUnit: "days" },
  );
  assert.deepEqual(
    plain(
      app.normalizeCustomRow({
        model: "oral",
        dose: 2,
        time: 12,
        timeUnit: "hours",
      }),
    ),
    { model: "oral", dose: 2, time: 12, timeUnit: "hours", days: 7 },
  );
  assert.deepEqual(
    plain(
      app.normalizeCustomRow({
        model: "oral",
        dose: 2,
        time: 12,
        timeUnit: "hours",
        days: 0,
      }),
    ),
    { model: "oral", dose: 2, time: 12, timeUnit: "hours", days: 7 },
  );
  assert.equal(app.frequencyText({ time: 12, timeUnit: "hours" }), "Twice every 12 hours");
  assert.equal(app.frequencyText({ time: 12, timeUnit: "days" }), "Every 12 days");
  assert.equal(app.frequencyText({ time: 6, timeUnit: "hours" }), "4 times a day (every 6 hours)");
  assert.equal(app.frequencyText({ time: 36, timeUnit: "hours" }), "Every 36 hours");
  assert.equal(app.customRepeatCount({ time: 12, timeUnit: "hours", days: 7 }), 14);
});

test("model labels and low-confidence warning lookup remain stable", () => {
  assert.equal(app.displayModel("EV"), "EV im");
  assert.equal(app.displayModel("EUn casubq"), "EUn casubq");
  assert.equal(app.displayModel("tw"), "patch tw");
  assert.equal(app.displayModel("gel"), "gel E2");
  assert.equal(app.displayModel("oral"), "oral E2");
  assert.equal(app.displayModel("sublingual"), "sublingual E2 (exploratory)");
  assert.equal(app.noticeRouteForModel("tw"), "patch");
  assert.equal(app.noticeRouteForModel("gel"), "gel");
  assert.equal(app.noticeRouteForModel("EV"), "injection");
  for (const modelId of ["EV", "EEn", "EUn casubq", "tw", "ow", "gel", "oral", "sublingual"]) {
    assert.match(app.engineWarningForModel(modelId), /^LOW CONFIDENCE/, modelId);
  }
});

test("applyPreset populates state from a preset and schedules one recalculation", () => {
  const elements = installDom();
  const scheduler = captureScheduledCalls();
  try {
    setPresetState(app, "ev-6-weekly");
    app.applyPreset("washout-single");
    const state = plain(app.state);
    assert.equal(state.activeGroup, "legacy");
    assert.equal(state.presetId, "washout-single");
    assert.equal(state.windowMode, "auto");
    assert.equal(state.followupDays, 240);
    assert.equal(state.customMode, "absolute");
    assert.equal(state.repeatedRows.length, 0);
    assert.equal(state.customRows.length, 8);
    assert.deepEqual(
      scheduler.calls.map((call) => call.delay),
      [0],
    );
    assert.equal(elements.get("preset-select").value, "washout-single");

    scheduler.calls.length = 0;
    app.applyPreset("missing-preset");
    assert.deepEqual(scheduler.calls, []);
  } finally {
    scheduler.restore();
  }
});

test("init starts with the default injection preset and one immediate calculation", () => {
  installDom();
  const scheduler = captureScheduledCalls();
  try {
    setPresetState(app, "ev-6-weekly");
    app.runtime.currentResult = null;
    app.runtime.chart = null;
    init();
    const state = plain(app.state);
    assert.equal(state.activeGroup, "injection");
    assert.equal(state.presetId, "ev-6-weekly");
    assert.equal(state.units, "pg/mL");
    assert.equal(state.windowMode, "112");
    assert.equal(state.followupDays, null);
    assert.equal(state.customMode, "absolute");
    assert.deepEqual(state.repeatedRows, [
      {
        model: "EV",
        dose: 6,
        every: 7,
        everyUnit: "days",
        showCurve: true,
        showBand: true,
      },
    ]);
    assert.deepEqual(state.customRows, []);
    assert.deepEqual(
      scheduler.calls.map((call) => call.delay),
      [0],
    );
  } finally {
    scheduler.restore();
  }
});

test("buildResult assembles the repeated-dose result and disclaimers", () => {
  setPresetState(app, "ev-6-weekly");
  const result = app.buildResult();
  assert.equal(result.title, "EV 6 mg weekly");
  assert.equal(
    result.subtitle,
    "v2 preset · 1 visible curve · 1 steady-state row + 0 custom doses · window 0–7.0 days",
  );
  assert.equal(result.horizonDays, 7);
  assert.equal(result.isOld, false);
  assert.equal(result.series.length, 1);
  const series = result.series[0];
  assert.equal(series.kind, "steady-injection");
  assert.equal(series.label, "EV im 6 mg q7 d");
  assert.equal(series.metricTitle, "EV im 6 mg q7 d · steady-state");
  assert.equal(series.modelLabel, "EV im");
  assert.equal(series.doseText, "6 mg ester");
  assert.equal(series.scheduleText, "every 7 days · steady state");
  assert.equal(series.windowText, "day 0–7.0");
  assert.deepEqual(plain(series.noticeRoutes), ["injection"]);
  assert.match(series.noticeEngineWarning, /^LOW CONFIDENCE · PROVENANCE UNVERIFIED/);
  assert.ok(Math.abs(series.metrics.peak - 476.9443) < 0.001);
  assert.ok(Math.abs(series.metrics.trough - 167.872) < 0.001);
  assert.ok(Math.abs(series.metrics.average - 330.4147) < 0.001);
  assert.equal(series.bandSamples, 96);
  assert.match(result.warnings.join("\n"), /not medical advice, not a dosing tool/);
  assert.match(result.warnings.join("\n"), /not calibrated confidence intervals/);
});

test("buildResult keeps mixed custom-course sequencing and warnings", () => {
  setPresetState(app, "ev-6-weekly", {
    presetId: "",
    repeatedRows: [],
    customRows: [
      { model: "EV", dose: 3, time: 0, timeUnit: "days" },
      { model: "oral", dose: 2, time: 12, timeUnit: "hours", days: 1 },
      { model: "sublingual", dose: 1, time: 24, timeUnit: "hours", days: 1 },
    ],
    customMode: "absolute",
    windowMode: "2",
  });
  const result = app.buildResult();
  assert.equal(result.title, "Custom schedule");
  assert.equal(
    result.subtitle,
    "Edited table · 1 visible curve · 0 steady-state rows + 4 custom doses · window 0–2.0 days",
  );
  const series = result.series[0];
  assert.equal(series.kind, "custom-schedule");
  assert.equal(series.label, "custom course · 4 doses");
  assert.equal(series.doseText, "4 scheduled doses");
  assert.equal(series.modelLabel, "EV im, oral E2, sublingual E2 (exploratory)");
  assert.deepEqual(plain(series.noticeRoutes), ["injection", "oral", "sublingual"]);
  assert.equal(series.bandSamples, 52);
  assert.match(series.scheduleText, /sequential phases in table order/);
  assert.match(result.warnings.join("\n"), /SUBLINGUAL IS EXPLORATORY LOW CONFIDENCE/);
  assert.ok(Math.abs(series.metrics.peak - 364.2558) < 0.001);
  assert.equal(series.metrics.trough, 0);
});

test("renderChart builds the same series markers, band and menstrual datasets", () => {
  const colors = {
    "--muted": "#777777",
    "--grid": "#cccccc",
    "--ev": "#123456",
    "--eb": "#234567",
    "--ec": "#345678",
    "--een": "#456789",
    "--sublingual": "#56789a",
    "--surface": "#ffffff",
  };
  globalThis.getComputedStyle = () => ({ getPropertyValue: (name) => colors[name] || "#000000" });
  const canvas = {
    getContext() {
      return { canvas };
    },
  };
  globalThis.document = {
    getElementById(id) {
      return id === "chart-canvas" ? canvas : null;
    },
  };
  const charts = [];
  globalThis.Chart = class {
    constructor(ctx, config) {
      this.ctx = ctx;
      this.ctx.canvas = this;
      this.data = config.data;
      this.options = config.options;
      this.$crosshairX = null;
      this.$crosshairValue = null;
      this.canvas = {};
      charts.push(this);
    }
    destroy() {}
    draw() {}
  };

  setPresetState(app, "ev-6-weekly");
  app.runtime.chart = null;
  let result = app.buildResult();
  app.renderChart(result);
  let chart = charts.at(-1);
  assert.deepEqual(plain(chart.data.datasets.map((dataset) => dataset.role)), [
    "bandLow",
    "bandHigh",
    "line",
  ]);
  assert.deepEqual(plain(chart.data.datasets.map((dataset) => dataset.label)), [
    "_EV im 6 mg q7 d_band",
    "_EV im 6 mg q7 d_upper",
    "EV im 6 mg q7 d",
  ]);
  assert.deepEqual(plain(chart.data.datasets.map((dataset) => dataset.seriesIndex)), [0, 0, 0]);
  assert.equal(chart.data.datasets[0].data.length, 169);
  assert.equal(chart.options.scales.x.min, 0);
  assert.equal(chart.options.scales.x.max, 7);
  assert.equal(chart.options.scales.y.type, "linear");
  assert.match(chart.options.scales.y.title.text, /serum estradiol \(pg\/mL\)/);
  assert.equal(chart.options.plugins.legend.labels.filter({ datasetIndex: 0 }, chart.data), false);
  assert.equal(chart.options.plugins.legend.labels.filter({ datasetIndex: 1 }, chart.data), false);
  assert.equal(chart.options.plugins.legend.labels.filter({ datasetIndex: 2 }, chart.data), true);
  assert.equal(chart.options.plugins.tooltip.filter({ dataset: { role: "line" } }), true);
  assert.equal(chart.options.plugins.tooltip.filter({ dataset: { role: "bandLow" } }), false);
  assert.equal(
    chart.options.plugins.tooltip.callbacks.title([{ parsed: { x: 1.25 } }]),
    "Day 1.25",
  );

  app.state.showBand = false;
  app.state.logY = true;
  result = app.buildResult();
  app.renderChart(result);
  chart = charts.at(-1);
  assert.deepEqual(plain(chart.data.datasets.map((dataset) => dataset.role)), ["line"]);
  assert.equal(chart.options.scales.y.type, "logarithmic");

  app.state.showBand = true;
  app.state.logY = false;
  app.state.showMenstrual = true;
  result = app.buildResult();
  app.renderChart(result);
  chart = charts.at(-1);
  assert.deepEqual(plain(chart.data.datasets.map((dataset) => dataset.role)), [
    "bandLow",
    "bandHigh",
    "line",
    "menstrualBandLow",
    "menstrualBandHigh",
    "menstrualLine",
  ]);
  assert.equal(chart.data.datasets.at(-1).label, "menstrual reference (median)");
  assert.equal(chart.data.datasets.at(-1)._rawY.length, 169);
});

test("browser entry exposes the compatibility globals and starts once", async () => {
  installDom();
  const scheduler = captureScheduledCalls();
  try {
    await import("../sim/src/ui/main.js");
    assert.equal(globalThis.EstradiolApp.state.presetId, "ev-6-weekly");
    assert.equal(globalThis.EstradiolApp.state.windowMode, "112");
    assert.equal(typeof globalThis.EstradiolEngine.repeatedCurve, "function");
    assert.equal(typeof globalThis.EstradiolReferenceMode.open, "function");
    for (const name of [
      "E",
      "DATA",
      "visibleSeries",
      "loadPresetState",
      "renderChart",
      "engineWarningForModel",
    ]) {
      assert.ok(name in globalThis.EstradiolApp, name);
    }
    assert.deepEqual(
      scheduler.calls.map((call) => call.delay),
      [0],
    );
  } finally {
    scheduler.restore();
  }
});

console.log("PASS: app characterization checks");
