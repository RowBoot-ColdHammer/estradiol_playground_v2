/*
 * Estradiol Playground v2 Unified — event wiring and startup.
 * Loaded last.
 */
(function (root) {
  "use strict";

  const App = root.EstradiolApp;
  const { $, DATA, E, LIBRARY, PRESET_BY_ID, ROUTE_DEFAULT, state, runtime,
    normalizeCustomRow, tabForPreset, populatePresetSelect, applyPreset,
    markEdited, syncWindowSelect, syncControls, addRepeatedRow, addCustomRow,
    renderRepeatedTable, renderCustomTable, renderAll, renderChart,
    scheduleCompute, showError, exportCsv, saveTheme, shareUrl,
    readSharedState, initTheme } = App;

  function bindEvents() {
    for (const btn of document.querySelectorAll(".route-tab")) {
      btn.addEventListener("click", () => applyPreset(ROUTE_DEFAULT[btn.dataset.route]));
    }
    $("preset-select").addEventListener("change", (e) => { if (e.target.value) applyPreset(e.target.value); });
    $("window-select").addEventListener("change", (e) => { state.windowMode = e.target.value; markEdited(); syncWindowSelect(); });
    $("units-select").addEventListener("change", (e) => { state.units = e.target.value; if (runtime.currentResult) renderAll(runtime.currentResult); });
    $("band-toggle").addEventListener("change", (e) => { state.showBand = e.target.checked; if (runtime.currentResult) renderAll(runtime.currentResult); });
    $("log-toggle").addEventListener("change", (e) => { state.logY = e.target.checked; if (runtime.currentResult) renderChart(runtime.currentResult); });
    $("menstrual-toggle").addEventListener("change", (e) => {
      state.showMenstrual = e.target.checked; syncWindowSelect(); if (runtime.currentResult) renderAll(runtime.currentResult);
    });
    $("add-repeated-button").addEventListener("click", addRepeatedRow);
    $("clear-repeated-button").addEventListener("click", () => { state.repeatedRows = []; renderRepeatedTable(); markEdited(); });
    $("add-custom-button").addEventListener("click", addCustomRow);
    $("clear-custom-button").addEventListener("click", () => { state.customRows = []; renderCustomTable(); markEdited(); });
    $("custom-mode").addEventListener("change", (e) => {
      state.customMode = e.target.value;
      renderCustomTable();
      markEdited();
    });
    $("custom-show-curve").addEventListener("change", (e) => {
      state.customShowCurve = e.target.checked; renderCustomTable(); markEdited();
    });
    $("custom-show-band").addEventListener("change", (e) => {
      state.customShowBand = e.target.checked; renderCustomTable(); markEdited();
    });
    $("reset-button").addEventListener("click", () => applyPreset(ROUTE_DEFAULT[state.activeGroup]));
    $("export-button").addEventListener("click", exportCsv);
    $("share-button").addEventListener("click", async (e) => {
      const btn = e.currentTarget, original = btn.textContent;
      try { await navigator.clipboard.writeText(shareUrl()); btn.textContent = "copied!"; }
      catch { btn.textContent = "copy failed"; }
      setTimeout(() => { btn.textContent = original; }, 1200);
    });
    $("theme-toggle").addEventListener("click", () => saveTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));
    $("toggle-controls-button").addEventListener("click", (e) => {
      const body = $("controls-body"), hidden = !body.hidden;
      body.hidden = hidden; e.currentTarget.textContent = hidden ? "show" : "hide";
      e.currentTarget.setAttribute("aria-expanded", String(!hidden));
    });
  }

  function init() {
    if (!DATA || !E || !LIBRARY.length) { showError("Model or preset data failed to load."); return; }
    initTheme();
    populatePresetSelect();
    bindEvents();
    if (!readSharedState()) {
      const rec = PRESET_BY_ID.get(ROUTE_DEFAULT.injection);
      state.activeGroup = tabForPreset(rec);
      state.presetId = rec.id;
      state.repeatedRows = rec.repeatedDoses.map((x) => ({ ...x }));
      state.customRows = rec.customDoses.entries.map((x) => normalizeCustomRow({ ...x }));
      state.customMode = rec.customDoses.timeMode;
      state.customShowCurve = rec.customDoses.showCurve;
      state.customShowBand = rec.customDoses.showBand;
      state.showMenstrual = rec.showMenstrual;
      state.windowMode = rec.windowDays == null ? "auto" : String(rec.windowDays);
    }
    syncControls();
    scheduleCompute(0);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})(typeof globalThis !== "undefined" ? globalThis : window);
