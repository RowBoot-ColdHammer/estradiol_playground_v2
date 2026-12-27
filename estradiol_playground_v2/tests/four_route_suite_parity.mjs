/**
 * Stage 5 validation: the integrated production calculator engine against the
 * frozen Stage 4 four-route simulation suite.
 *
 * Compares central curves, 5-95% envelopes, grids and derived metrics for the
 * 27 production scenarios (injection, transdermal, oral production and
 * sublingual). ORAL-M0 v0.2 reference scenarios are a separate accepted
 * simulator and are intentionally not routed through the production engine.
 *
 * Usage: node tests/four_route_suite_parity.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, "..");
const sourceRoot = path.join(projectRoot, "sim", "src");
const repoRoot = path.resolve(projectRoot, "../..");
const suite = path.join(repoRoot, "researches/common/model_program/four_route_simulation_20261224");

const context = { console };
context.globalThis = context;
context.window = context;
vm.createContext(context);
for (const file of ["assets/model-data.js", "assets/engine.js"]) {
  vm.runInContext(fs.readFileSync(path.join(sourceRoot, file), "utf8"), context, { filename: file });
}
const E = context.EstradiolEngine;
const matrix = JSON.parse(fs.readFileSync(path.join(suite, "scenarios/scenario_matrix.json"), "utf8"));
const summaryById = {};
for (const route of ["injection", "transdermal", "oral", "sublingual"]) {
  const summary = JSON.parse(fs.readFileSync(path.join(suite, `outputs/${route}_summary.json`), "utf8"));
  for (const item of summary.scenarios) summaryById[item.scenario_id] = item;
}

function csvRows(route) {
  const text = fs.readFileSync(path.join(suite, `outputs/${route}_scenarios.csv`), "utf8").trim().split("\n");
  const header = text.shift().split(",");
  return text.map((line) => {
    const cells = line.split(",");
    const row = {};
    header.forEach((name, i) => { row[name] = cells[i]; });
    return row;
  });
}
const rowsByScenario = {};
for (const route of ["injection", "transdermal", "oral", "sublingual"]) {
  for (const row of csvRows(route)) {
    (rowsByScenario[row.scenario_id] ||= []).push(row);
  }
}

function engineResult(sc) {
  const horizonDays = sc.time.horizon_h / 24;
  if (sc.calculation_kind === "steady_state") {
    return E.repeatedCurve({
      modelId: sc.model_key, dose: sc.dose.value, every: sc.dose.interval_h,
      everyUnit: "hours", horizonDays, bandSamples: 96, allowBand: true,
    });
  }
  const events = (sc.dose.events || [{ time_h: 0, dose: sc.dose.value }]).map((e) => ({
    modelId: sc.model_key, dose: e.dose, timeDays: e.time_h / 24,
  }));
  return E.scheduleCurve({
    events, horizonDays, stepDays: sc.time.step_h / 24, bandSamples: 96, allowBand: true,
  });
}

function maxAbs(a, b) {
  assert.equal(a.length, b.length, "array length mismatch");
  let m = 0;
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i]));
  return m;
}

let compared = 0;
let maxCentral = 0;
let maxBand = 0;
const failures = [];
for (const sc of matrix.scenarios) {
  if (sc.model_id === "ORAL-M0-v0.2") continue; // separate accepted simulator, not a production-engine model
  const rows = rowsByScenario[sc.scenario_id];
  const got = engineResult(sc);
  if (rows.length !== got.x.length) {
    failures.push(`${sc.scenario_id}: row count ${rows.length} vs engine ${got.x.length}`);
    continue;
  }
  const central = rows.map((r) => Number(r.central_pg_ml));
  const p05 = rows.map((r) => Number(r.band_p05_pg_ml));
  const p95 = rows.map((r) => Number(r.band_p95_pg_ml));
  const centralDiff = maxAbs(central, got.y);
  const bandDiff = Math.max(maxAbs(p05, got.band.p05), maxAbs(p95, got.band.p95));
  maxCentral = Math.max(maxCentral, centralDiff);
  maxBand = Math.max(maxBand, bandDiff);
  if (centralDiff > 0.02 || bandDiff > 0.02) {
    failures.push(`${sc.scenario_id}: central diff ${centralDiff}, band diff ${bandDiff}`);
  }
  // Derived-metric comparison for the steady-state and window metrics.
  const summary = summaryById[sc.scenario_id].central_metrics;
  const em = got.metrics;
  if (summary.window_metrics) {
    // Sublingual single-dose summary carries the anchor metrics + window metrics.
    assert.ok(Math.abs(em.peak - summary.window_metrics.peak) < 0.01, `${sc.scenario_id} peak`);
    assert.ok(Math.abs(em.average - summary.window_metrics.average) < 0.01, `${sc.scenario_id} average`);
  } else if (summary.cmax !== undefined && summary.cavg !== undefined) {
    assert.ok(Math.abs(em.peak - summary.cmax) < 0.01, `${sc.scenario_id} cmax`);
    assert.ok(Math.abs(em.trough - summary.cmin) < 0.01, `${sc.scenario_id} cmin`);
    assert.ok(Math.abs(em.average - summary.cavg) < 0.01, `${sc.scenario_id} cavg`);
  } else {
    assert.ok(Math.abs(em.peak - summary.peak) < 0.01, `${sc.scenario_id} peak`);
    assert.ok(Math.abs(em.trough - summary.trough) < 0.01, `${sc.scenario_id} trough`);
    assert.ok(Math.abs(em.average - summary.average) < 0.01, `${sc.scenario_id} average`);
    assert.ok(Math.abs(em.end - summary.end) < 0.01, `${sc.scenario_id} end`);
  }
  compared++;
}

if (failures.length) {
  console.error("FAIL: Stage 4 parity differences:\n" + failures.join("\n"));
  process.exit(1);
}
console.log(`PASS: integrated calculator matches the frozen Stage 4 suite for ${compared}/27 production scenarios ` +
  `(max central diff ${maxCentral.toPrecision(4)} pg/mL, max band diff ${maxBand.toPrecision(4)} pg/mL; ` +
  "ORAL-M0 v0.2 reference excluded as a separate accepted simulator)");
