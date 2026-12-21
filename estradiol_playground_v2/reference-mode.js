/*
 * Opt-in controller for the separate reference/test-mode panel.
 * No production engine/model-data/preset state is read or changed here.
 * PLACEHOLDER ONLY — NOT VALIDATED — NOT MEDICAL OR DOSING ADVICE.
 */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const SUPPORTED_MODELS = ["ORAL-M0", "TRANS-PATCH-M0"];
  let panelOpen = false;

  function formatNumber(value, digits) {
    return Number.isFinite(value) ? Number(value).toFixed(digits) : "not predicted";
  }

  function clearChildren(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function addMetric(grid, label, value, unit, digits) {
    const card = document.createElement("div");
    card.className = "metric";
    const name = document.createElement("span");
    name.textContent = label;
    const reading = document.createElement("strong");
    reading.textContent = value === null || value === undefined
      ? "not predicted"
      : formatNumber(value, digits === undefined ? 2 : digits) + (unit ? " " + unit : "");
    card.appendChild(name);
    card.appendChild(reading);
    grid.appendChild(card);
  }

  function renderWarnings(output) {
    const list = $("reference-warnings");
    clearChildren(list);
    for (const warning of output.warnings || []) {
      const item = document.createElement("li");
      item.textContent = warning;
      list.appendChild(item);
    }
  }

  function renderSamples(output, isPatch) {
    const head = $("reference-samples-head");
    const body = $("reference-samples-body");
    clearChildren(head);
    clearChildren(body);

    const headerRow = document.createElement("tr");
    const labels = isPatch
      ? ["time (h)", "drug increment (pg/mL)", "total including B0 (pg/mL)"]
      : ["time (h)", "concentration (pg/mL)"];
    for (const label of labels) {
      const th = document.createElement("th");
      th.textContent = label;
      headerRow.appendChild(th);
    }
    head.appendChild(headerRow);

    const sampleTimes = isPatch
      ? [0, 12, 24, 48, 72, 84, 96, 108, 120]
      : [0, 1, 2, 4, 6, 8, 10, 12, 18, 24, 36, 48, 72];
    for (const time of sampleTimes) {
      const index = output.x_h.findIndex((x) => Math.abs(x - time) < 1e-9);
      if (index < 0) continue;
      const row = document.createElement("tr");
      const values = [formatNumber(output.x_h[index], 0), formatNumber(output.c_drug_pg_per_mL[index], 2)];
      if (isPatch) values.push(formatNumber(output.c_total_pg_per_mL[index], 2));
      for (const value of values) {
        const td = document.createElement("td");
        td.textContent = value;
        row.appendChild(td);
      }
      body.appendChild(row);
    }
  }

  function renderOutput(output) {
    const isPatch = output.model_id === "TRANS-PATCH-M0";
    $("reference-output-title").textContent = isPatch
      ? "TRANS-PATCH-M0 · TRANS-PATCH-S1 — label-tier placeholder"
      : "ORAL-M0 · ORAL-S1 — fasting reference placeholder";
    $("reference-output-summary").textContent = isPatch
      ? "Fixed scope: original VIVELLE 0.05 mg/day matrix patch, abdomen, healthy postmenopausal women, wear 84 h, baseline B0 = 11.7 pg/mL. The half-life choice is a labelled placeholder or sensitivity endpoint, not a confidence interval. Values are model outputs, not measurements or dosing guidance."
      : "Fixed scope: single-dose 1 mg oral estradiol-valerate fasting reference tablet, healthy postmenopausal women, zero baseline. k_a is an exploratory placeholder derived from median Tmax; absolute bioavailability is not identifiable. Values are model outputs, not measurements or dosing guidance.";

    const grid = $("reference-metrics");
    clearChildren(grid);
    if (isPatch) {
      addMetric(grid, "C_drug,ss", output.metrics.C_drug_ss_pg_per_mL, "pg/mL");
      addMetric(grid, "Baseline B0", output.baseline_pg_per_mL, "pg/mL");
      addMetric(grid, "C_total,ss", output.metrics.Cavg_ss_total_pg_per_mL, "pg/mL");
      addMetric(grid, "Patch t1/2", output.metrics.t_half_h, "h", 3);
      addMetric(grid, "CL_eff", output.metrics.CL_eff_l_per_h, "L/h", 3);
      addMetric(grid, "V_app", output.metrics.V_app_l, "L");
      addMetric(grid, "Cmax / Cmin fluctuation", null, "");
      addMetric(grid, "Tmax", output.metrics.tmax_h, "h");
    } else {
      addMetric(grid, "Cmax", output.metrics.cmax_pg_per_mL, "pg/mL");
      addMetric(grid, "Tmax", output.metrics.tmax_h, "h");
      addMetric(grid, "AUC 0–72 h", output.metrics.auc0_t_h_pg_per_mL, "h·pg/mL");
      addMetric(grid, "AUC 0–∞", output.metrics.auc0_inf_h_pg_per_mL, "h·pg/mL");
      addMetric(grid, "t1/2", output.metrics.t_half_h, "h");
      addMetric(grid, "CL_app (includes F)", output.metrics.CL_app_l_per_h, "L/h");
      addMetric(grid, "V_app (includes F)", output.metrics.V_app_l, "L");
    }

    renderWarnings(output);
    renderSamples(output, isPatch);
    const p = output.provenance;
    $("reference-provenance").textContent =
      "Provenance only (internal placeholder track): route spec " + p.route_spec_file +
      " SHA-256 " + p.route_spec_sha256 + "; unified spec " + p.unified_spec_file +
      " SHA-256 " + p.unified_spec_sha256 + "; frozen v4 input SHA-256 " + p.v4_source_sha256 +
      ". Not equivalent to or wired into the production engine.";
    $("reference-output").hidden = false;
  }

  function syncScenarioControls() {
    const select = $("reference-model-select");
    const field = $("reference-half-life-field");
    if (!select || !field) return;
    field.hidden = select.value !== "TRANS-PATCH-M0";
  }

  function runSelectedScenario() {
    const error = $("reference-error");
    const output = $("reference-output");
    if (!error || !output) return;
    error.textContent = "";
    const api = window.EstradiolReferenceModels;
    if (!api || typeof api.simulate !== "function") {
      output.hidden = true;
      error.textContent = "Reference/test mode is unavailable because the reference module did not load. Production calculations are unchanged.";
      return;
    }
    const modelId = $("reference-model-select").value;
    if (!SUPPORTED_MODELS.includes(modelId)) {
      output.hidden = true;
      error.textContent = "This reference model is not supported.";
      return;
    }
    try {
      let result;
      if (modelId === "ORAL-M0") {
        result = api.simulate({ model_id: "ORAL-M0" });
      } else {
        const tHalf = Number($("reference-patch-half-life").value);
        result = api.simulate({ model_id: "TRANS-PATCH-M0", t_half_h: tHalf });
      }
      renderOutput(result);
    } catch (err) {
      output.hidden = true;
      error.textContent = "Reference/test scenario unavailable: " + (err && err.message ? err.message : String(err));
    }
  }

  function setOpen(open) {
    const panel = $("reference-mode-panel");
    const toggle = $("reference-mode-toggle");
    if (!panel || !toggle) return;
    panelOpen = Boolean(open);
    panel.hidden = !panelOpen;
    toggle.setAttribute("aria-expanded", String(panelOpen));
    toggle.textContent = panelOpen ? "Hide reference/test mode" : "Open reference/test mode";
    syncScenarioControls();
    if (panelOpen) {
      runSelectedScenario();
      try { panel.scrollIntoView({ block: "nearest" }); } catch (_) { /* non-visual contexts */ }
    }
  }

  function requestedByHash() {
    const raw = (window.location.hash || "").replace(/^#/, "");
    if (raw === "reference-test-mode") return { open: true, model: null };
    const match = /^reference-test-mode=(ORAL-M0|TRANS-PATCH-M0)$/.exec(raw);
    if (match) return { open: true, model: match[1] };
    return { open: false, model: null };
  }

  function applyHashRequest() {
    const request = requestedByHash();
    if (request.model) $("reference-model-select").value = request.model;
    syncScenarioControls();
    if (request.open) setOpen(true);
  }

  function init() {
    const toggle = $("reference-mode-toggle");
    const panel = $("reference-mode-panel");
    if (!toggle || !panel) return;
    $("reference-mode-close").addEventListener("click", () => {
      setOpen(false);
      toggle.focus();
    });
    toggle.addEventListener("click", () => setOpen(!panelOpen));
    $("reference-run-button").addEventListener("click", runSelectedScenario);
    $("reference-model-select").addEventListener("change", () => {
      syncScenarioControls();
      if (panelOpen) runSelectedScenario();
    });
    $("reference-patch-half-life").addEventListener("change", () => {
      if (panelOpen) runSelectedScenario();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && panelOpen) {
        setOpen(false);
        toggle.focus();
      }
    });
    window.addEventListener("hashchange", applyHashRequest);
    $("reference-output").hidden = true;
    syncScenarioControls();
    applyHashRequest();
  }

  window.EstradiolReferenceMode = Object.freeze({
    open: () => setOpen(true),
    close: () => setOpen(false),
    run: () => runSelectedScenario(),
    isOpen: () => panelOpen,
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
