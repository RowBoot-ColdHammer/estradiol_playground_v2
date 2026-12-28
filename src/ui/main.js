/*
 * Estradiol Playground v2 Unified — browser entry point.
 * Imports the application modules, installs the public compatibility globals
 * and starts the main and reference-panel controllers after DOM parsing.
 */

import { Engine } from "../pk/api.js";
import * as context from "./context.js";
import * as controls from "./controls.js";
import * as tables from "./tables.js";
import * as results from "./results.js";
import * as chart from "./chart.js";
import { init } from "./bootstrap.js";
import { initReferenceMode, referenceModeApi } from "../reference/panel.js";

globalThis.EstradiolEngine = Engine;
globalThis.EstradiolApp = { ...context, ...controls, ...tables, ...results, ...chart };
globalThis.EstradiolReferenceMode = referenceModeApi;

function start() {
  init();
  initReferenceMode();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", start);
} else {
  start();
}
