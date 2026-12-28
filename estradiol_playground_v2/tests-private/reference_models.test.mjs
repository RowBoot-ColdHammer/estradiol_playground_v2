// Contract, provenance and non-substitution checks for the opt-in reference module.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "sim", "src");
const repoRoot = path.resolve(here, "..", "..", "..");
const require = createRequire(import.meta.url);
await import("../sim/src/assets/reference-models.js");
const R = globalThis.EstradiolReferenceModels;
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

test("production assets match their current hashes and remain demonstrably non-equivalent", async () => {
  // Pinned hashes updated after the 2026-12-28 PK/UI module split;
  // the pk modules hold the calculation code unchanged and the ui modules
  // hold the browser responsibilities.
  const pinned = {
    "pk/core.js": "f3d4f87c2f1de8f364219f72ff0548cb218652bc5c5669b5cd6c23ced96014fc",
    "pk/injection.js": "81e034e714c1968e77fc1a2c5ac4212e710099b35249faeb8478736b24b08ed7",
    "pk/oral.js": "3499a9794499c220c6d340b33f44c62c6499b65f365ebf95437e71cdb4fc8ea9",
    "pk/sublingual.js": "c9f25b68734f7f5ad1265028891642a72585442e38a1972cd461026b4d307a3c",
    "pk/transdermal.js": "0b714ce53356dcff7ec83f8c2911b2dafa28559fa205c5dceaa5b2f2bea6744b",
    "pk/api.js": "ea1e145d8815d67a734a3f730898c7f694a19a8476d1843bc21ba9c865f7dae4",
    "assets/model-data.js": "981295c7b8231cd375827380f5d1dd115dfacffcf71ac08d120dc868c2a79966",
    "assets/preset-library.js": "04c47fe5da87ae568b3af49c8ce8a63f2a44958df4e4a52c920ee12e95203393",
    "ui/context.js": "b7a115738e6d6f5961ad634f1712caf4fe22f498e5e8998fff72e0b745d11bdc",
    "ui/controls.js": "2fb799c720e9430eb08574828ff535e629ec89b766e58f2452f7841d37d8b3eb",
    "ui/tables.js": "79193d8c52e1fc46763d28692798b2451105eb8ae08bf1e27f25dea312235d08",
    "ui/results.js": "d4ae7473fcc8b8d12f7a7e3031b66d317438f4b5ea26f7263ba47908cfac9ac7",
    "ui/chart.js": "e7125b91b8c1e3f5572dc1f1309b73031795d5576f4f1b155c43e26ca3cdc166",
    "ui/bootstrap.js": "67ec1c6a4f4e66d00e957e7cf77e328ea6f1bec3e50bab62474f0da8f87f5b09",
    "ui/main.js": "ef7a7abd4dbdd9a7ff5b30c40ad739b5be74ed198530ac5511f2ff6fa2f9d0e3",
    "reference/panel.js": "959e2e7e8b4cb839ab4cb3408c53ffc0e2626b4ab2f25486f5c1230061c081c6",
    "vendor/chart.umd.min.js": "81ffafe13c37e1b25793b020d446f4d9739b949dadb7f9f79d709a0cad781c2f",
  };
  for (const [relative, digest] of Object.entries(pinned)) {
    assert.equal(sha256(path.join(root, relative)), digest, relative);
  }

  globalThis.window = globalThis;
  vm.runInThisContext(fs.readFileSync(path.join(root, "assets/model-data.js"), "utf8"), {
    filename: "assets/model-data.js",
  });
  const { Engine: E } = await import("../sim/src/pk/api.js");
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
