// Guard the canonical Cargo-style project layout for future simulator iterations.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, "..");

const requiredFiles = [
  "sim/index.html",
  "sim/src/app.js",
  "sim/src/styles.css",
  "sim/src/reference-mode.js",
  "sim/src/assets/chart.umd.min.js",
  "sim/src/assets/engine.js",
  "sim/src/assets/model-data.js",
  "sim/src/assets/preset-library.js",
  "sim/src/assets/reference-models.js",
  "tools/build_model_data.py",
  "tools/build_legacy_presets.mjs",
  "tools/build_single.py",
  "tests/layout.test.mjs",
  "sim/build/standalone-app.html",
  "README.md",
  "FOUR_ROUTE_INTEGRATION_LOG.md",
];

const retiredRootPaths = [
  "src",
  "build",
  "app.js",
  "index.html",
  "styles.css",
  "reference-mode.js",
  "assets",
  "build_model_data.py",
  "build_legacy_presets.mjs",
  "build_single.py",
  "estradiol_playground_v2_unified.html",
  "sim/app.js",
  "sim/styles.css",
  "sim/reference-mode.js",
  "sim/assets",
  "sim/build/estradiol_playground_v2_unified.html",
];

test("simulator sources, tools, tests and build output use the fixed Cargo-style layout", () => {
  for (const relative of requiredFiles) {
    assert.ok(fs.existsSync(path.join(projectRoot, relative)), relative);
  }
  for (const relative of retiredRootPaths) {
    assert.ok(!fs.existsSync(path.join(projectRoot, relative)), `retired root path exists: ${relative}`);
  }
  assert.ok(!fs.existsSync(path.join(projectRoot, "Cargo.toml")), "this structure-only layout has no Cargo target");
});
