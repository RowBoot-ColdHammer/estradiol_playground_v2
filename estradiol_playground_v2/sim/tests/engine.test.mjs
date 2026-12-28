import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "src");
globalThis.window = globalThis;
vm.runInThisContext(fs.readFileSync(path.join(root, "assets/model-data.js"), "utf8"), {
  filename: "assets/model-data.js",
});
const { Engine: E } = await import("../src/pk/api.js");
const DATA = globalThis.ESTRADIOL_MODEL_DATA;

assert.ok(E && DATA);
assert.equal(DATA.injectable.models.length, 6);
assert.equal(DATA.injectable.models.find((m) => m.id === "EV").samples.length, 313);
assert.equal(DATA.injectable.models.find((m) => m.id === "EUn casubq").samples.length, 313);
assert.equal(DATA.injectable.menstrualCycle.E2.length, 30);
assert.equal(DATA.oral.wide.length, 2000);
assert.equal(DATA.transdermal.wide.gel.length, 2000);
assert.equal(DATA.transdermal.wide.tw.length, 2000);

// Equal-rate stability: the k1=k2=k3 limit must equal 0.5 t^2 exp(-k t).
{
  const k = 0.37,
    t = 2.5;
  const got = E.makeExpDD2(k, k, k)(t);
  const want = 0.5 * t * t * Math.exp(-k * t);
  assert.ok(Math.abs(got - want) < 1e-12);
  for (const rates of [
    [1, 1 + 1e-10, 2],
    [1, 2, 2 + 1e-10],
    [1, 2, 3],
  ]) {
    const v = E.makeExpDD2(...rates)(t);
    assert.ok(Number.isFinite(v));
  }
}

// Corrected injectable model: EV 6 mg every 7 d, common v2 example.
{
  const r = E.injectionCurve({
    esterId: "EV",
    doseMg: 6,
    intervalDays: 7,
    horizonDays: 112,
    stepDays: 1 / 24,
    bandSamples: 64,
  });
  assert.equal(r.route, "injection");
  assert.equal(r.x.length, 112 * 24 + 1);
  assert.ok(Math.abs(r.metrics.peak - 476.94) < 0.1, "EV peak " + r.metrics.peak);
  assert.ok(Math.abs(r.metrics.trough - 167.87) < 0.2, "EV trough " + r.metrics.trough);
  assert.ok(Math.abs(r.metrics.average - 330.42) < 4, "EV average " + r.metrics.average);
  assert.ok(r.y.every(Number.isFinite));
  assert.ok(r.bandSamples === 64);
  for (let i = 0; i < r.x.length; i += 97) {
    assert.ok(r.band.p05[i] <= r.band.p50[i] + 1e-8);
    assert.ok(r.band.p50[i] <= r.band.p95[i] + 1e-8);
  }
  // Dose linearity for this linear model.
  const r2 = E.injectionCurve({
    esterId: "EV",
    doseMg: 12,
    intervalDays: 7,
    horizonDays: 112,
    stepDays: 1 / 24,
    bandSamples: 1,
  });
  const r1 = E.injectionCurve({
    esterId: "EV",
    doseMg: 6,
    intervalDays: 7,
    horizonDays: 112,
    stepDays: 1 / 24,
    bandSamples: 1,
  });
  for (const i of [0, 48, 168, 300, 1000, r1.x.length - 1]) {
    assert.ok(Math.abs(r2.y[i] - 2 * r1.y[i]) < 1e-7);
  }
}

// Corrected oral model: AUC saturation, Bateman integral and steady-state metrics.
{
  const p = DATA.oral.point;
  assert.ok(Math.abs(E.oralAUCInf(2, p) - 1606.5934) < 1);
  assert.ok(E.oralAUCInf(4, p) / E.oralAUCInf(2, p) < 2);
  let sum = 0;
  const N = 24000,
    T = 30;
  for (let i = 0; i <= N; i++) {
    const t = (T * i) / N;
    sum += E.oralSingleDose(t, 2, p) * (i === 0 || i === N ? 0.5 : 1) * (T / N) * 24;
  }
  const auc = E.oralAUCInf(2, p);
  assert.ok(Math.abs(sum - auc) / auc < 1e-3, `oral AUC integral ${sum} vs ${auc}`);
  const m = E.oralMetrics(2, 0.5, p);
  assert.ok(Math.abs(m.average - 133.8828) < 0.2, "oral Cavg " + m.average);
  assert.ok(m.peak > m.trough && m.peak > m.average);
  const r = E.oralCurve({
    doseMgE2: 2,
    intervalDays: 0.5,
    horizonDays: 30,
    stepDays: 0.125,
    bandSamples: 24,
  });
  assert.ok(r.y.length > 200);
  assert.ok(Math.abs(r.metrics.average - m.average) < 0.01);
  assert.ok(Number.isFinite(r.y[r.y.length - 1]));
}

// Corrected transdermal model: gel and both patch schedules. These values are
// the v2 transdermal steady-state summary points (rounded to 4 decimals).
{
  const cases = [
    [{ kind: "gel", dose: 0.75, intervalDays: 1, horizonDays: 56 }, 34.3519, 27.2131, 31.4563],
    [{ kind: "gel", dose: 0.75, intervalDays: 0.5, horizonDays: 56 }, 64.4523, 60.5232, 62.9126],
    [{ kind: "tw", dose: 50, intervalDays: 3.5, horizonDays: 56 }, 45.9101, 23.1145, 35.0684],
    [{ kind: "ow", dose: 50, intervalDays: 7, horizonDays: 56 }, 56.8279, 29.9941, 43.1296],
  ];
  for (const [opt, peak, trough, avg] of cases) {
    const r = E.transdermalCurve(opt);
    assert.ok(Math.abs(r.metrics.peak - peak) < 0.03, opt.kind + " peak " + r.metrics.peak);
    assert.ok(Math.abs(r.metrics.trough - trough) < 0.03, opt.kind + " trough " + r.metrics.trough);
    assert.ok(Math.abs(r.metrics.average - avg) < 0.03, opt.kind + " avg " + r.metrics.average);
    assert.ok(r.x.length > 1000);
    assert.ok(r.band.p05.length === r.x.length);
  }
  assert.throws(() =>
    E.transdermalCurve({ kind: "tw", dose: 50, intervalDays: 7, horizonDays: 56 }),
  );
  const pmol = E.convert(100, "pmol/L");
  assert.ok(Math.abs(pmol - 367.13) < 1e-9);
}

// Legacy steady-state injection evaluator: periodic boundary, average identity,
// and agreement with the corrected v2 finite-superposition engine.
{
  const model = DATA.injectable.models.find((m) => m.modelKey === "EEn im");
  const p = model.params;
  const dose = 4,
    T = 7;
  const a = E.injectionSteadyValue(0, dose, T, p);
  const b = E.injectionSteadyValue(T, dose, T, p);
  assert.ok(Math.abs(a - b) < 1e-10, "periodic boundary");
  let area = 0;
  const N = 12000;
  for (let i = 0; i < N; i++) {
    area += E.injectionSteadyValue((i / N) * T, dose, T, p) * (T / N);
  }
  const expectedAverage = (dose * p[0]) / (p[3] * T);
  assert.ok(
    Math.abs(area / T - expectedAverage) / expectedAverage < 2e-4,
    `steady average ${area / T} vs ${expectedAverage}`,
  );
  const s = E.injectionSteadyCurve({
    modelId: "EEn im",
    doseMg: dose,
    intervalDays: T,
    horizonDays: 35,
    stepDays: 0.125,
    bandSamples: 24,
  });
  assert.equal(s.kind, "steady-injection");
  assert.ok(Math.abs(s.metrics.average - expectedAverage) < 0.3);
  assert.ok(s.band.p05.every((v, i) => v <= s.band.p95[i] + 1e-9));
  // EUn casubq is now available to legacy presets too.
  const sc = E.injectionSteadyCurve({
    modelId: "EUn casubq",
    doseMg: 40,
    intervalDays: 30,
    horizonDays: 200,
    bandSamples: 16,
  });
  assert.ok(sc.metrics.peak > sc.metrics.trough && sc.metrics.average > 0);
}

// Legacy finite custom schedules: mixed-repeat / missed-dose style input and
// linear superposition are calculated with the new v2 engine.
{
  const doses = [
    { modelId: "EV im", doseMg: 3, timeDays: 0 },
    { modelId: "EV im", doseMg: 3, timeDays: 4 },
    { modelId: "EEn im", doseMg: 4, timeDays: 10 },
  ];
  const r = E.injectionScheduleCurve({ doses, horizonDays: 60, stepDays: 0.125, bandSamples: 16 });
  const idx = 50; // 6.25 days: before the EEn dose
  const t = r.x[idx];
  const pv = E.getInjectionModel("EV im").params;
  const dd2 = E.makeExpDD2(pv[1], pv[2], pv[3]);
  const ref = 3 * pv[0] * pv[1] * pv[2] * (dd2(t) + dd2(t - 4));
  assert.ok(Math.abs(r.y[idx] - ref) < 1e-9);
  assert.ok(r.metrics.peak >= r.metrics.average);
  assert.equal(r.kind, "custom-injection");
  assert.ok(
    Math.abs(E.terminalTimeDays("EV im") - 5 * Math.LN2 * (1 / pv[1] + 1 / pv[2] + 1 / pv[3])) <
      1e-12,
  );
}

// Unified repeated-dose interface: injections, gel, patches, and oral all use
// the v2 models; hour/day repeat units and oral/gel everyday schedules.
{
  const cases = [
    ["EV", 6, 7, "days", 112, 476.94, 167.87, 330.41],
    ["gel", 0.75, 24, "hours", 56, 34.34, 27.2, 31.456],
    ["gel", 0.75, 12, "hours", 56, 64.44, 60.6, 62.913],
    ["tw", 50, 3.5, "days", 56, 45.9101, 23.1145, 35.0684],
    ["ow", 50, 7, "days", 56, 56.8279, 29.9941, 43.1296],
    ["oral", 2, 12, "hours", 30, 155.35, 106.06, 133.88],
    ["oral", 2, 8, "hours", 30, 217.92, 175.22, 200.82],
  ];
  for (const [modelId, dose, every, everyUnit, horizonDays, peak, trough, avg] of cases) {
    const r = E.repeatedCurve({
      modelId,
      dose,
      every,
      everyUnit,
      horizonDays,
      bandSamples: 24,
      allowBand: true,
    });
    assert.ok(Math.abs(r.metrics.peak - peak) < 0.3, modelId + " peak " + r.metrics.peak);
    assert.ok(Math.abs(r.metrics.trough - trough) < 0.3, modelId + " trough " + r.metrics.trough);
    assert.ok(Math.abs(r.metrics.average - avg) < 0.2, modelId + " avg " + r.metrics.average);
    assert.ok(r.x.length > 100 && r.band.p05.every((v, i) => v <= r.band.p95[i] + 1e-8));
  }
  // Patch interval is model-fixed.
  assert.throws(() =>
    E.repeatedCurve({ modelId: "tw", dose: 50, every: 7, everyUnit: "days", horizonDays: 14 }),
  );
  assert.equal(E.terminalTimeForModel("gel") > 0, true);
  assert.equal(E.terminalTimeForModel("oral") > 0, true);
}

// Mixed finite custom schedule: injections, oral and gel in one custom table.
// Linear superposition is verified against each single-dose evaluator.
{
  const events = [
    { modelId: "EV", dose: 3, timeDays: 0 },
    { modelId: "oral", dose: 2, timeDays: 1 },
    { modelId: "gel", dose: 0.75, timeDays: 2.5 },
  ];
  const r = E.scheduleCurve({ events, horizonDays: 20, stepDays: 0.125, bandSamples: 16 });
  const idx = 56; // day 7
  const t = r.x[idx];
  const pv = E.getInjectionModel("EV").params;
  const iv = 3 * pv[0] * pv[1] * pv[2] * E.makeExpDD2(pv[1], pv[2], pv[3])(t);
  const ov = E.oralSingleDose(t - 1, 2, DATA.oral.point);
  const gv =
    0.75 *
    DATA.transdermal.point.gel[0] *
    DATA.transdermal.point.gel[1] *
    DATA.transdermal.point.gel[2] *
    E.makeExpDD2(
      DATA.transdermal.point.gel[1],
      DATA.transdermal.point.gel[2],
      DATA.transdermal.point.gel[3],
    )((t - 2.5) * 24);

  assert.ok(Math.abs(r.y[idx] - (iv + ov + gv)) < 1e-7, `${r.y[idx]} vs ${iv + ov + gv}`);
  assert.ok(r.metrics.peak >= r.metrics.average && r.metrics.average > 0);
  const withPatch = E.scheduleCurve({
    events: [
      { modelId: "tw", dose: 50, timeDays: 0 },
      { modelId: "gel", dose: 0.75, timeDays: 1 },
    ],
    horizonDays: 10,
    stepDays: 0.125,
    bandSamples: 8,
  });
  assert.ok(withPatch.y.every(Number.isFinite) && withPatch.metrics.peak > 0);
}

// Exploratory sublingual route — single-dose anchor, experimental repeated
// construction, 52-point assumption envelope and four-route superposition.
{
  const p = DATA.sublingual.point;
  assert.ok(DATA.sublingual && DATA.sublingual.scenarios.length === 52);
  assert.equal(E.modelRoute("sublingual"), "sublingual");
  assert.equal(E.getModelInfo("sublingual").doseUnit, "mg E2");
  assert.ok(E.terminalTimeForModel("sublingual") > 0);
  assert.ok(Math.abs(E.sublingualSingleDose(1 / 24, 1, p) - 144) < 1e-6);
  const single = E.sublingualCurve({ doseMgE2: 1, horizonDays: 1 });
  assert.equal(single.x.length, 97);
  assert.equal(single.bandSamples, 52);
  assert.ok(Math.abs(single.metrics.peak - 144) < 0.01);
  assert.ok(Math.abs(single.metrics.peakTimeDays * 24 - 1) < 1e-6);
  assert.ok(single.y.every(Number.isFinite));
  assert.ok(single.band.p05.every((v, i) => v <= single.band.p95[i] + 1e-8));
  for (const [every, avg, peak] of [
    [24, 18.72037, 144.00035],
    [12, 37.44074, 144.27517],
    [8, 56.16111, 146.57562],
  ]) {
    const r = E.repeatedCurve({
      modelId: "sublingual",
      dose: 1,
      every,
      everyUnit: "hours",
      horizonDays: 48,
      bandSamples: 96,
      allowBand: true,
    });
    assert.ok(
      Math.abs(r.metrics.average - avg) < 0.005,
      "sublingual q" + every + " avg " + r.metrics.average,
    );
    assert.ok(
      Math.abs(r.metrics.peak - peak) < 0.02,
      "sublingual q" + every + " peak " + r.metrics.peak,
    );
    assert.equal(r.bandSamples, 52);
    assert.ok(r.band.p05.every((v, i) => v <= r.band.p95[i] + 1e-8));
  }
  // A custom single sublingual row is capped to the 52 anchor-grid draws.
  const sc = E.scheduleCurve({
    events: [{ modelId: "sublingual", dose: 1, timeDays: 0 }],
    horizonDays: 1,
    stepDays: 0.25 / 24,
    bandSamples: 96,
    allowBand: true,
  });
  assert.equal(sc.bandSamples, 52);
  assert.ok(Math.abs(sc.y[96] - E.sublingualSingleDose(1, 1, p)) < 1e-12);
  assert.ok(sc.band.p05.every((v, i) => v <= sc.band.p95[i] + 1e-8));
  // Four-route linear superposition on one shared time axis.
  const events = [
    { modelId: "EV", dose: 6, timeDays: 0 },
    { modelId: "gel", dose: 0.75, timeDays: 0 },
    { modelId: "tw", dose: 50, timeDays: 0 },
    { modelId: "oral", dose: 2, timeDays: 0 },
    { modelId: "sublingual", dose: 1, timeDays: 0 },
  ];
  const mix = E.scheduleCurve({
    events,
    horizonDays: 7,
    stepDays: 0.125,
    bandSamples: 48,
    allowBand: true,
  });
  assert.equal(mix.bandSamples, 48);
  assert.ok(mix.y.every(Number.isFinite));
  const parts = events.map((e) =>
    E.scheduleCurve({ events: [e], horizonDays: 7, stepDays: 0.125, bandSamples: 8 }),
  );
  for (const i of [0, 1, 10, 30, 56]) {
    const sum = parts.reduce((acc, part) => acc + part.y[i], 0);
    assert.ok(Math.abs(mix.y[i] - sum) < 1e-9, "four-route additivity " + mix.y[i] + " vs " + sum);
  }
}

console.log("PASS: estradiol playground v2 unified engine checks");
