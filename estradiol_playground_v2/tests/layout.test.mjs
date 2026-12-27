// Guard the canonical Cargo-style project layout for future simulator iterations.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, "..");

const requiredFiles = [
  "src/index.html",
  "src/app.js",
  "src/styles.css",
  "src/reference-mode.js",
  "src/assets/chart.umd.min.js",
  "src/assets/engine.js",
  "src/assets/model-data.js",
  "src/assets/preset-library.js",
  "src/assets/reference-models.js",
  "tools/build_model_data.py",
  "tools/build_legacy_presets.mjs",
  "tools/build_single.py",
  "tests/layout.test.mjs",
  "build/estradiol_playground_v2_unified.html",
  "README.md",
  "FOUR_ROUTE_INTEGRATION_LOG.md",
];

const retiredRootPaths = [
  "app.js",
  "index.html",
  "styles.css",
  "reference-mode.js",
  "assets",
  "build_model_data.py",
  "build_legacy_presets.mjs",
  "build_single.py",
  "estradiol_playground_v2_unified.html",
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
