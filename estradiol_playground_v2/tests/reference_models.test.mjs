// Contract, provenance and non-substitution checks for the opt-in reference module.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "sim", "src");
const repoRoot = path.resolve(here, "..", "..", "..");
const require = createRequire(import.meta.url);
const R = require(path.join(root, "assets", "reference-models.js"));
const fixtures = JSON.parse(fs.readFileSync(path.join(here, "fixtures", "reference_python_fixtures.json"), "utf8"));
const sha256 = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

function approxEqual(actual, expected, where = "", eps = 1e-8) {
  if (typeof expected === "number") {
    assert.ok(Number.isFinite(actual), `${where}: actual not finite (${actual})`);
    assert.ok(
      Math.abs(actual - expected) <= eps * Math.max(1, Math.abs(expected)),
      `${where}: actual ${actual} vs expected ${expected}`,
    );
  } else if (Array.isArray(expected)) {
    assert.ok(Array.isArray(actual), `${where}: expected array`);
    assert.equal(actual.length, expected.length, `${where} length`);
    for (let i = 0; i < expected.length; i++) approxEqual(actual[i], expected[i], `${where}[${i}]`, eps);
  } else if (expected && typeof expected === "object") {
    assert.ok(actual && typeof actual === "object", `${where}: expected object`);
    assert.deepEqual(Object.keys(actual).sort(), Object.keys(expected).sort(), `${where} keys`);
    for (const key of Object.keys(expected)) approxEqual(actual[key], expected[key], `${where}.${key}`, eps);
  } else {
    assert.equal(actual, expected, `${where}`);
  }
}

test("JS reference module matches all five Python reference fixtures", () => {
  assert.equal(fixtures.cases.length, 5);
  for (const { request, expected } of fixtures.cases) {
    const actual = R.simulate(request);
    approxEqual(actual, expected, `${request.model_id}${JSON.stringify(request)}`);
  }
});

test("unsupported INJ-EV-M0 and SL-M0 are explicitly blocked", () => {
  for (const modelId of ["INJ-EV-M0", "SL-M0"]) {
    assert.throws(() => R.simulate({ model_id: modelId }), /unresolved|not permitted|no numerical prediction|structural/i);
  }
});

test("oral adapter rejects fed, test and non-ORAL-S1 scenarios", () => {
  assert.throws(() => R.simulate({ model_id: "ORAL-M0", food_state: "fed" }));
  assert.throws(() => R.simulate({ model_id: "ORAL-M0", scenario: "ORAL-S2" }));
  assert.throws(() => R.simulate({ model_id: "ORAL-M0", formulation: "test" }));
  assert.throws(() => R.simulate({ model_id: "ORAL-M0", dose_ev_mg: -1 }));
  const zero = R.simulate({ model_id: "ORAL-M0", dose_ev_mg: 0 });
  assert.ok(zero.c_drug_pg_per_mL.every((value) => value === 0));
});

test("patch half-life is constrained to the label range and endpoints remain explicit inputs", () => {
  for (const tHalf of [5.9, 7.7]) {
    const result = R.simulate({ model_id: "TRANS-PATCH-M0", t_half_h: tHalf, t_end_h: 24, step_h: 1 });
    assert.equal(result.metrics.t_half_h, tHalf);
    assert.equal(result.metrics.Cavg_ss_total_pg_per_mL, 57.0);
  }
  for (const tHalf of [0, 5, 8]) {
    assert.throws(() => R.simulate({ model_id: "TRANS-PATCH-M0", t_half_h: tHalf }));
  }
  const result = R.simulate({ model_id: "TRANS-PATCH-M0" });
  assert.equal(result.metrics.cmax_pg_per_mL, null);
  assert.equal(result.metrics.tmax_h, null);
  assert.equal(result.metrics.cmax_or_cmin_patch_fluctuation, null);
});

test("provenance paths resolve in the repository and all pinned hashes match real files", () => {
  const specs = [
    ["oral", "researches/common/model_program/specs/oral/model_spec_v0.1.json", R.SPEC_HASHES.oral],
    ["transdermal", "researches/common/model_program/specs/transdermal/model_spec_v0.1.json", R.SPEC_HASHES.transdermal],
    ["unified", "researches/common/model_program/specs/unified/model_spec_v0.1.json", R.SPEC_HASHES.unified],
  ];
  for (const [label, relative, expected] of specs) {
    const absolute = path.join(repoRoot, relative);
    assert.ok(fs.existsSync(absolute), `${label} spec exists`);
    assert.equal(sha256(absolute), expected, `${label} spec digest`);
    assert.ok(!path.isAbsolute(relative), `${label} provenance must be repository-relative`);
  }
  const v4 = path.join(repoRoot, "researches/common/model_program/source_snapshots/05_evidence_dataset_v4_FROZEN.json");
  assert.equal(sha256(v4), R.V4_SOURCE_SHA);
  const oral = R.simulate({ model_id: "ORAL-M0" });
  assert.equal(oral.provenance.route_spec_file, "researches/common/model_program/specs/oral/model_spec_v0.1.json");
  assert.equal(oral.provenance.unified_spec_file, "researches/common/model_program/specs/unified/model_spec_v0.1.json");
  const patch = R.simulate({ model_id: "TRANS-PATCH-M0" });
  assert.equal(patch.provenance.route_spec_file, "researches/common/model_program/specs/transdermal/model_spec_v0.1.json");
  assert.equal(patch.provenance.unified_spec_file, "researches/common/model_program/specs/unified/model_spec_v0.1.json");
});

test("production assets match their current hashes and remain demonstrably non-equivalent", () => {
  // Pinned hashes updated for the owner-approved 2026-12-27 snapshot
  // retirement: attribution metadata and legacy group logic changed, while
  // the 49-record semantic payload stayed byte-for-byte equivalent.
  const pinned = {
    "assets/engine.js": "8943c6cf43830829e16a03d3c881392d35a485d3157db5e0da56bea54a51e9b2",
    "assets/model-data.js": "d0b7662e8c262c1bb9136508f1c24f0ff83a7df7f6ddb1f2620c2d44b52647db",
    "assets/preset-library.js": "197f88aedd93108e85e60abbe06d01eefaf7efac6198e6fe8aa98a6661bdeb0b",
    "app.js": "514bee62bdda6edebfae95e320bca828d366c167d904bf699b50a75c7541aaaf",
  };
  for (const [relative, digest] of Object.entries(pinned)) {
    assert.equal(sha256(path.join(root, relative)), digest, relative);
  }

  const context = { console };
  context.window = context;
  context.globalThis = context;
  const vm = require("node:vm");
  vm.createContext(context);
  for (const relative of ["assets/model-data.js", "assets/engine.js"]) {
    vm.runInContext(fs.readFileSync(path.join(root, relative), "utf8"), context, { filename: relative });
  }
  const E = context.EstradiolEngine;
  const oralDoseEq = 272.4 / 356.5;
  const currentOral = Array.from({ length: 289 }, (_, i) =>
    i === 0 ? 0 : E.oralSingleDose((i * 0.25) / 24, oralDoseEq, E._DATA.oral.point));
  const referenceOral = R.simulate({ model_id: "ORAL-M0" });
  const currentOralPeak = Math.max(...currentOral);
  const currentOralTmax = currentOral.indexOf(currentOralPeak) * 0.25;
  assert.ok(currentOralPeak > referenceOral.metrics.cmax_pg_per_mL * 1.4);
  assert.ok(currentOralTmax < referenceOral.metrics.tmax_h * 0.5);

  const currentPatch = Array.from(E.scheduleCurve({
    events: [{ modelId: "tw", dose: 50, timeDays: 0 }],
    horizonDays: 5,
    stepDays: 0.25 / 24,
    bandSamples: 1,
  }).y);
  const referencePatch = R.simulate({ model_id: "TRANS-PATCH-M0" });
  const currentPatchPeak = Math.max(...currentPatch);
  const currentPatchTmax = currentPatch.indexOf(currentPatchPeak) * 0.25;
  const referencePatchPeak = Math.max(...referencePatch.c_drug_pg_per_mL);
  const referencePatchTmax = referencePatch.x_h[referencePatch.c_drug_pg_per_mL.indexOf(referencePatchPeak)];
  assert.ok(Math.abs(currentPatchPeak - referencePatchPeak) / referencePatchPeak < 0.05);
  assert.ok(Math.abs(currentPatchTmax - referencePatchTmax) > 50);
  assert.equal(referencePatch.metrics.cmax_pg_per_mL, null);
  assert.ok(currentPatchPeak !== referencePatchPeak);
});

test("estrannaise.js preset provenance retains the 49-record semantic baseline", () => {
  const sourceText = fs.readFileSync(path.join(root, "assets/preset-library.js"), "utf8");
  const context = { window: {} };
  const vm = require("node:vm");
  vm.runInNewContext(sourceText, context, { filename: "assets/preset-library.js" });
  const library = context.window.ESTRADIOL_PRESET_LIBRARY_V2;
  const expectedSource = "estrannaise.js src/presets.js (MIT; Copyright (c) 2025 alix)";

  assert.equal(library.length, 49);
  assert.equal(library.filter((record) => record.group === "estrannaise").length, 29);
  for (const record of library.filter((item) => item.group === "estrannaise")) {
    assert.equal(record.source, expectedSource, record.id);
  }
  assert.match(sourceText, /Source: estrannaise\.js src\/presets\.js \(MIT; Copyright \(c\) 2025 alix\)\./);
  assert.ok(!sourceText.includes("old-playground"));
  assert.ok(!sourceText.includes("original playground presets.js"));

  const semantic = library.map(({ group, source, ...record }) => record);
  const semanticHash = crypto.createHash("sha256").update(JSON.stringify(semantic)).digest("hex");
  assert.equal(semanticHash, "705aba46ec4f84524847ba6cacf422a0a1e5647280ad604708800041f0df50df");
});
