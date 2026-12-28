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
  assert.equal(oral.provenance.route_spec_file, "oral model_spec_v0.1.json (external research record; not included in this package)");
  assert.equal(oral.provenance.unified_spec_file, "unified model_spec_v0.1.json (external research record; not included in this package)");
  const patch = R.simulate({ model_id: "TRANS-PATCH-M0" });
  assert.equal(patch.provenance.route_spec_file, "transdermal model_spec_v0.1.json (external research record; not included in this package)");
  assert.equal(patch.provenance.unified_spec_file, "unified model_spec_v0.1.json (external research record; not included in this package)");
});

test("production assets match their current hashes and remain demonstrably non-equivalent", () => {
  // Pinned hashes updated after the 2026-12-28 app/engine module splits;
  // shared app state stays in app.js, UI responsibilities move to app-*.js,
  // and engine.js plus its route modules keep the calculation code unchanged.
  const pinned = {
    "engine.js": "a05f810b04ad1dd5e843feeb007dc8d8abca27ca98715c090c751bd1557e08e1",
    "engine-injection.js": "75a681e2301b15d3ee6213dbcb76f7152c6ffabc0c4852adf6aaf17d5aae47a8",
    "engine-oral.js": "9d8e5c964417b61903117d83c9ca6d1813af1d2caa3030ee73a6fd4ebfe7974d",
    "engine-sublingual.js": "2e06f080cefd649e3a8fa0f863773dcf5547d74dbb615e0bde32dae1c17e650b",
    "engine-transdermal.js": "d367e1aa27c49020d1e04fc558746bdd9d0e5348a6ac0e9f209d469976b8f62b",
    "engine-schedule.js": "275152286a935bc99466f5b9e55af0ee7b5bfc9ae847b7f2e4755a9682a4ce60",
    "assets/model-data.js": "981295c7b8231cd375827380f5d1dd115dfacffcf71ac08d120dc868c2a79966",
    "assets/preset-library.js": "04c47fe5da87ae568b3af49c8ce8a63f2a44958df4e4a52c920ee12e95203393",
    "app.js": "932e0668c9b62cf2d73025e85a3189c9ef8954987c4c284ed354b74f4cc0e82a",
    "app-controls.js": "e5006ba34d7f97bb80bdc8146fa7f85062c35e4a93c5295253db1ef622fed1eb",
    "app-tables.js": "739be812af40cdc13d1786fec44be1beef377e62860c6c2235998cf464617a4a",
    "app-results.js": "acbf02e4355dcf3b3e7ff230e92d3783f09699d6f7dfd190e63315b07040b19c",
    "app-chart.js": "fe155cdfa8977d077a7dfff7d4964213a2b7c268a5ea820f822184097ac45079",
    "app-init.js": "5ef5cc95c7d239756e72f3dfd92b3e4c4c9f36f879a8c53b1e140fa978a9d1fc",
  };
  for (const [relative, digest] of Object.entries(pinned)) {
    assert.equal(sha256(path.join(root, relative)), digest, relative);
  }

  const context = { console };
  context.window = context;
  context.globalThis = context;
  const vm = require("node:vm");
  vm.createContext(context);
  for (const relative of [
    "assets/model-data.js",
    "engine.js",
    "engine-injection.js",
    "engine-oral.js",
    "engine-sublingual.js",
    "engine-transdermal.js",
    "engine-schedule.js",
  ]) {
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
