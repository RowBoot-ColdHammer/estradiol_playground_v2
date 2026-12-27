/*
 * Estradiol Playground v2 Unified — table-driven UI controller.
 *
 * The input model is the old dose-table interface from the earlier local
 * estradiol-playground project, extended with transdermal gel, patches and
 * oral estradiol and with hour/day repeat units. Only those UI conventions
 * came from the earlier project; no source code or preset data did.
 * All old presets are loaded from the normalized preset-library (original old
 * format remains there only as a comment). All calculations come from
 * assets/engine.js — corrected v2 models only. Charts use Chart.js 4.4.1.
 */
(function () {
  "use strict";

  const DATA = window.ESTRADIOL_MODEL_DATA;
  const E = window.EstradiolEngine;
  const LIBRARY = window.ESTRADIOL_PRESET_LIBRARY_V2 || [];
  const $ = (id) => document.getElementById(id);
  const PRESET_BY_ID = new Map(LIBRARY.map((p) => [p.id, p]));

  const TAB_LABELS = { injection: "Injections", transdermal: "Transdermal", oral: "Oral", sublingual: "Sublingual", legacy: "Superimposition" };
  const ROUTE_DEFAULT = {
    injection: "ev-6-weekly",
    transdermal: "gel_1pump_midday",
    oral: "4mg_2x2",
    sublingual: "sl_1mg_single",
    legacy: "ester-monotherapies",
  };
  const STEADY_COLORS = ["--eb", "--ec", "--een", "--eun", "--casubq", "--ev"];
  const WINDOW_OPTIONS = ["30", "56", "112"];
  const GROUPS = {
    injection: { label: "Injections — new v2 dose presets", tabs: ["injection"] },
    transdermal: { label: "Transdermal — old v2 presets + dose variants", tabs: ["transdermal"] },
    oral: { label: "Oral — old v2 presets", tabs: ["oral"] },
    sublingual: { label: "Sublingual — exploratory single-dose anchor + experimental repeated views", tabs: ["sublingual"] },
    superimposition: { label: "Four-route superimposition examples", tabs: ["legacy"] },
    estrannaise: { label: "estrannaise.js presets — normalized format, v2 calculation", tabs: ["legacy"] },
    "old-washout": { label: "Old washout presets — normalized format, v2 calculation", tabs: ["legacy"] },
  };
  const MODEL_SHORT = {
    EB: "EB — benzoate", EV: "EV — valerate", EEn: "EEn — enanthate",
    EC: "EC — cypionate", EUn: "EUn — undecylate", "EUn casubq": "EUn casubq — castor SC",
    tw: "tw — patch twice/wk", ow: "ow — patch once/wk", gel: "gel — gel E2", oral: "oral — oral E2",
    sublingual: "sublingual — exploratory Bateman model",
  };
  const MODEL_CHOICES = [
    ...DATA.injectable.models.map((m) => ({ id: m.id, label: MODEL_SHORT[m.id] })),
    { id: "tw", label: MODEL_SHORT.tw },
    { id: "ow", label: MODEL_SHORT.ow },
    { id: "gel", label: MODEL_SHORT.gel },
    { id: "oral", label: MODEL_SHORT.oral },
    { id: "sublingual", label: MODEL_SHORT.sublingual },
  ];
  const MODEL_DEFAULTS = {
    EB: { dose: 4, every: 7, everyUnit: "days", customTime: 4, customUnit: "days" },
    EV: { dose: 4, every: 7, everyUnit: "days", customTime: 4, customUnit: "days" },
    EEn: { dose: 4, every: 7, everyUnit: "days", customTime: 7, customUnit: "days" },
    EC: { dose: 5, every: 7, everyUnit: "days", customTime: 7, customUnit: "days" },
    EUn: { dose: 15, every: 14, everyUnit: "days", customTime: 14, customUnit: "days" },
    "EUn casubq": { dose: 40, every: 30, everyUnit: "days", customTime: 30, customUnit: "days" },
    tw: { dose: 50, every: 3.5, everyUnit: "days", customTime: 3.5, customUnit: "days", customDays: 7 },
    ow: { dose: 50, every: 7, everyUnit: "days", customTime: 7, customUnit: "days", customDays: 7 },
    gel: { dose: 0.75, every: 24, everyUnit: "hours", customTime: 12, customUnit: "hours", customDays: 7 },
    oral: { dose: 2, every: 12, everyUnit: "hours", customTime: 12, customUnit: "hours", customDays: 7 },
    sublingual: { dose: 1, every: 24, everyUnit: "hours", customTime: 12, customUnit: "hours", customDays: 2 },
  };
  const ROUTE_NOTICE_ORDER = ["injection", "patch", "gel", "oral", "sublingual"];
  const ROUTE_NOTICE_FALLBACK = {
    injection: "Third-party model (estrannaise.js snapshot), not refit in this project. Provenance unverified, low confidence.",
    patch: "Third-party model (estrannaise.js snapshot), not refit in this project. Provenance incomplete; post-removal behaviour is unvalidated.",
    gel: "Fitted in this project to published summary statistics. Low confidence.",
    oral: "Fitted in this project to 33 published summary observations. Bands reflect uncertainty of that fit, not between-person variability.",
    sublingual: "EXPLORATORY LOW CONFIDENCE: anchored to one small single-dose study (Doll 2022). Repeated-dose sublingual views are experimental, assumption-only superpositions, not validated steady state.",
  };
  const NOTICE_WARNING_CACHE = new Map();

  const state = {
    activeGroup: "injection",
    presetId: "ev-6-weekly",
    units: "pg/mL",
    showBand: true,
    logY: false,
    showMenstrual: false,
    windowMode: "112",
    followupDays: null,
    repeatedRows: [],
    customRows: [],
    customMode: "intervals",
    customShowCurve: true,
    customShowBand: true,
  };

  let chart = null;
  let currentResult = null;
  let computeTimer = 0;

  function fmt(value, digits) {
    if (!Number.isFinite(value)) return "—";
    return Number(value).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }
  function trimNumber(value) {
    if (!Number.isFinite(value)) return "";
    return String(Number(value.toFixed(6)));
  }
  function esc(value) {
    return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function cssVar(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  function hexToRgba(hex, alpha) {
    let h = hex.replace("#", "");
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + alpha + ")";
  }
  function unitFactor() { return state.units === "pmol/L" ? E.PMOL_PER_PG : 1; }
  function unitLabel() { return state.units === "ng/L" ? "ng/L" : state.units; }
  function isLegacyProjectGroup(group) {
    return group === "estrannaise" || group === "old-washout";
  }
  function tabForPreset(rec) {
    return isLegacyProjectGroup(rec.group) || rec.group === "superimposition"
      ? "legacy" : rec.group;
  }
  function toDays(value, unit) { return unit === "hours" ? value / 24 : value; }
  function displayModel(modelId) {
    const info = E.getModelInfo(modelId);
    if (info.route === "injection" && modelId !== "EUn casubq") return modelId + " im";
    if (modelId === "tw" || modelId === "ow") return "patch " + modelId;
    if (modelId === "gel") return "gel E2";
    if (modelId === "oral") return "oral E2";
    if (modelId === "sublingual") return "sublingual E2 (exploratory)";
    return modelId;
  }
  function modelOptions(selected) {
    return MODEL_CHOICES.map((m) => '<option value="' + esc(m.id) + '"' + (m.id === selected ? " selected" : "") + ">" + esc(m.label) + "</option>").join("");
  }
  function isInjectionModel(modelId) { return E.getModelInfo(modelId).route === "injection"; }
  function noticeRouteForModel(modelId) {
    const route = E.getModelInfo(modelId).route;
    if (route === "transdermal") return modelId === "gel" ? "gel" : "patch";
    return route;
  }
  function presetModels(rec) {
    const models = new Set();
    for (const row of rec.repeatedDoses || []) if (row.model) models.add(row.model);
    for (const row of rec.customDoses?.entries || []) if (row.model) models.add(row.model);
    return [...models];
  }
  function presetOriginTags(rec) {
    const routes = new Set(presetModels(rec).map(noticeRouteForModel));
    const tags = [];
    if (routes.has("oral") || routes.has("gel")) tags.push("fitted here");
    if (routes.has("injection") || routes.has("patch")) tags.push("third-party model");
    if (routes.has("sublingual")) tags.push("exploratory low-confidence model");
    return tags;
  }
  function presetTagsHtml(rec) {
    const tags = presetOriginTags(rec);
    return tags.length
      ? '<span class="preset-tags">' + tags.map((tag) => '<span class="preset-tag">' + esc(tag) + "</span>").join("") + "</span>"
      : "";
  }
  // The steady-state series APIs do not return the existing route warnings;
  // the exported one-shot curve functions do. Read only their warning text,
  // using tiny cached probe curves, and never use those curves for display.
  function engineWarningForModel(modelId) {
    if (NOTICE_WARNING_CACHE.has(modelId)) return NOTICE_WARNING_CACHE.get(modelId);
    let warning = "";
    try {
      const info = E.getModelInfo(modelId);
      let curve;
      if (info.route === "injection") {
        curve = E.injectionCurve({ esterId: info.id, doseMg: 1, intervalDays: 7, horizonDays: 1, bandSamples: 1 });
      } else if (info.route === "transdermal") {
        const kind = modelId === "gel" ? "gel" : modelId;
        curve = E.transdermalCurve({
          kind, dose: kind === "gel" ? 0.75 : 50,
          intervalDays: kind === "tw" ? 3.5 : (kind === "ow" ? 7 : 1), horizonDays: 1, bandSamples: 1,
        });
      } else if (info.route === "oral") {
        curve = E.oralCurve({ doseMgE2: 2, intervalDays: 0.5, horizonDays: 1, bandSamples: 1 });
      } else if (info.route === "sublingual") {
        curve = E.sublingualCurve({ doseMgE2: 1, horizonDays: 1 });
      }
      warning = Array.isArray(curve && curve.warnings)
        ? (curve.warnings.find((item) => typeof item === "string" && item.startsWith("LOW CONFIDENCE")) || "")
        : "";
    } catch (err) { warning = ""; }
    NOTICE_WARNING_CACHE.set(modelId, warning);
    return warning;
  }
  function normalizeCustomRow(row) {
    if (isInjectionModel(row.model)) {
      const copy = { ...row };
      delete copy.days;
      return copy;
    }
    const days = Number(row.days);
    return {
      ...row,
      days: Number.isFinite(days) && days > 0 ? days : (MODEL_DEFAULTS[row.model]?.customDays || 7),
    };
  }
  function frequencyText(row) {
    const hours = row.timeUnit === "hours" ? Number(row.time) : Number(row.time) * 24;
    if (!Number.isFinite(hours) || hours <= 0) return "";
    if (Math.abs(hours - 12) < 1e-9) return "Twice every 12 hours";
    if (Math.abs(hours - 8) < 1e-9) return "Three times a day (every 8 hours)";
    if (Math.abs(hours - 24) < 1e-9) return "Once a day (every 24 hours)";
    if (row.timeUnit === "days" && Number(row.time) >= 1) {
      return "Every " + trimNumber(Number(row.time)) + " days";
    }
    if (hours < 24) {
      const perDay = Number((24 / hours).toFixed(2));
      return perDay + " times a day (every " + trimNumber(hours) + " hours)";
    }
    if (Math.abs(hours % 24) < 1e-9) {
      const everyDays = hours / 24;
      return everyDays === 1 ? "Once a day (every 24 hours)" : "Every " + trimNumber(everyDays) + " days";
    }
    return "Every " + trimNumber(hours) + " hours";
  }
  function customRepeatCount(row) {
    const intervalDays = toDays(Number(row.time), row.timeUnit || "days");
    const days = Number(row.days);
    if (!(intervalDays > 0) || !(days > 0)) return 0;
    return Math.max(1, Math.ceil((days - 1e-9) / intervalDays));
  }

  /* ------------------------------------------------------------------ */
  /* Preset library and controls                                        */
  /* ------------------------------------------------------------------ */

  function populatePresetSelect() {
    const sel = $("preset-select");
    sel.innerHTML = '<option value="">Custom settings</option>';
    for (const [group, groupInfo] of Object.entries(GROUPS)) {
      const records = LIBRARY.filter((p) => p.group === group && !p.hidden);
      if (!records.length) continue;
      const optgroup = document.createElement("optgroup");
      optgroup.label = groupInfo.label;
      for (const rec of records) {
        const opt = document.createElement("option");
        opt.value = rec.id;
        opt.disabled = rec.disabled === true;
        opt.textContent = rec.label + (rec.disabled ? " (disabled in original)" : "");
        optgroup.append(opt);
      }
      sel.append(optgroup);
    }
  }

  function applyPreset(id) {
    const rec = PRESET_BY_ID.get(id);
    if (!rec || rec.disabled || rec.hidden) return;
    state.activeGroup = tabForPreset(rec);
    state.presetId = rec.id;
    state.repeatedRows = (rec.repeatedDoses || []).map((r) => ({ ...r }));
    state.customRows = (rec.customDoses?.entries || []).map((r) => normalizeCustomRow({ ...r }));
    state.customMode = rec.customDoses?.timeMode || "absolute";
    state.customShowCurve = rec.customDoses?.showCurve !== false;
    state.customShowBand = rec.customDoses?.showBand !== false;
    state.showMenstrual = rec.showMenstrual === true;
    state.followupDays = rec.followupDays ?? null;
    state.windowMode = rec.windowDays !== null && rec.windowDays !== undefined ? String(rec.windowDays) : "auto";
    syncControls();
    scheduleCompute(0);
  }

  function markEdited() {
    state.presetId = "";
    $("preset-select").value = "";
    renderPresetCards();
    syncWindowSelect();
    updateControlSummary();
    scheduleCompute();
  }

  function presetDetail(rec) {
    if (rec.detail) return rec.detail;
    const nRepeated = (rec.repeatedDoses || []).length;
    const nCustom = (rec.customDoses?.entries || []).length;
    const bits = [];
    if (nRepeated) bits.push(nRepeated + " steady-state row" + (nRepeated === 1 ? "" : "s"));
    if (nCustom) bits.push(nCustom + " custom dose" + (nCustom === 1 ? "" : "s"));
    if (rec.showMenstrual) bits.push("menstrual overlay");
    return (rec.group === "estrannaise" ? "estrannaise.js" : "Old project") + " input · " + bits.join(" + ");
  }

  function renderPresetCards() {
    const wrap = $("preset-buttons");
    const records = LIBRARY.filter((p) => !p.hidden && GROUPS[p.group].tabs.includes(state.activeGroup));
    wrap.innerHTML = records.map((rec) =>
      '<button type="button" class="preset-card" data-preset="' + esc(rec.id) + '"' +
      (rec.disabled ? ' disabled aria-disabled="true"' : ' aria-pressed="' + (rec.id === state.presetId ? "true" : "false") + '"') + ">" +
      '<span class="preset-title">' + esc(rec.label) + (rec.disabled ? " (disabled)" : "") + "</span>" +
      '<span class="preset-detail">' + esc(presetDetail(rec)) + "</span>" + presetTagsHtml(rec) + "</button>"
    ).join("");
    wrap.querySelectorAll("[data-preset]").forEach((btn) => {
      if (btn.disabled) return;
      btn.addEventListener("click", () => applyPreset(btn.dataset.preset));
    });
    $("preset-hint").textContent = state.activeGroup === "legacy"
      ? "legacy presets converted to the new table format · v2 calculation"
      : state.activeGroup === "sublingual"
        ? "exploratory low-confidence examples · repeated views are experimental, not validated steady state"
      : "student examples from the corrected v2 models";
  }

  function readRepeatedRows() {
    return state.repeatedRows.map((row, index) => ({ ...row, index })).filter((r) =>
      Number.isFinite(r.dose) && r.dose > 0 && Number.isFinite(r.every) && r.every > 0 && MODEL_DEFAULTS[r.model]
    );
  }
  function readCustomRows() {
    return state.customRows.map((row, index) => ({ ...row, index })).filter((r) => {
      if (!(Number.isFinite(r.dose) && r.dose > 0 && Number.isFinite(r.time) && r.time >= 0 && MODEL_DEFAULTS[r.model])) return false;
      return isInjectionModel(r.model) || (Number.isFinite(Number(r.days)) && Number(r.days) > 0);
    });
  }
  function customTimes(rows) {
    let running = 0;
    return rows.map((row, i) => {
      const t = toDays(row.time, row.timeUnit || "days");
      if (state.customMode === "absolute") return t;
      if (i === 0) return 0;
      running += t;
      return running;
    });
  }
  function buildCustomSchedule(rows) {
    const mixed = rows.some((row) => !isInjectionModel(row.model));
    const events = [];
    const starts = new Array(rows.length).fill(0);

    if (!mixed) {
      // Preserve the historical old-interface schedule exactly when every
      // custom row is an injection: first row's time is ignored in interval
      // mode and later intervals are cumulative; absolute mode uses row times.
      const times = customTimes(rows);
      rows.forEach((row, i) => {
        starts[i] = times[i];
        events.push({ modelId: row.model, dose: row.dose, timeDays: times[i] });
      });
      return { events, starts, sequential: false };
    }

    // Mixed custom tables are sequential phases in table order. An injection
    // row contributes one dose at the cursor and consumes its repeat interval;
    // an oral/gel/patch row repeats through its treatment days and consumes
    // that whole duration. This prevents a following row from starting while
    // an earlier regimen is still running.
    let cursorDays = 0;
    rows.forEach((row, i) => {
      starts[i] = cursorDays;
      if (isInjectionModel(row.model)) {
        events.push({ modelId: row.model, dose: row.dose, timeDays: cursorDays });
        cursorDays += Math.max(0, toDays(Number(row.time), row.timeUnit || "days"));
        return;
      }
      const intervalDays = toDays(Number(row.time), row.timeUnit || "days");
      const days = Number(row.days);
      if (!(intervalDays > 0) || !(days > 0)) return;
      const count = Math.max(1, Math.ceil((days - 1e-9) / intervalDays));
      for (let k = 0; k < count; k++) {
        events.push({ modelId: row.model, dose: row.dose, timeDays: cursorDays + k * intervalDays });
      }
      cursorDays += days;
    });
    return { events, starts, sequential: true };
  }
  function expandCustomEvents(rows) {
    return buildCustomSchedule(rows).events;
  }
  function computeAutoHorizon() {
    let h = 14.1;
    if (state.showMenstrual) h = Math.max(h, 28.2);
    for (const row of readRepeatedRows()) {
      if (!row.showCurve && !row.showBand) continue;
      h = Math.max(h, 5 * toDays(row.every, row.everyUnit || "days"));
    }
    const custom = readCustomRows();
    if (custom.length) {
      const events = expandCustomEvents(custom);
      events.forEach((event) => { h = Math.max(h, event.timeDays + E.terminalTimeForModel(event.modelId)); });
      if (Number.isFinite(state.followupDays) && events.length) {
        h = Math.max(h, events[events.length - 1].timeDays + state.followupDays);
      }
    }
    return Math.ceil(h * 100) / 100;
  }
  function effectiveHorizon() {
    return state.windowMode === "auto" ? computeAutoHorizon() : Number(state.windowMode);
  }

  function updateControlSummary() {
    const nR = state.repeatedRows.length;
    const nC = state.customRows.length;
    $("control-note").textContent = "Repeated doses: " + nR + " row" + (nR === 1 ? "" : "s") +
      " · Custom doses: " + nC + " row" + (nC === 1 ? "" : "s") +
      " · Window: " + (state.windowMode === "auto" ? "auto (" + fmt(computeAutoHorizon(), 1) + " days)" : state.windowMode + " days") +
      " · values are simulation inputs, not recommended doses.";
  }
  function syncWindowSelect() {
    const sel = $("window-select");
    const auto = computeAutoHorizon();
    sel.innerHTML = '<option value="auto">auto · ' + fmt(auto, 1) + " days</option>" +
      WINDOW_OPTIONS.map((v) => '<option value="' + v + '">' + v + " days</option>").join("");
    sel.value = state.windowMode;
  }
  function syncControls() {
    document.body.dataset.activeTab = state.activeGroup;
    $("dose-editors").classList.toggle("is-split", state.activeGroup === "legacy");
    for (const btn of document.querySelectorAll(".route-tab")) {
      const selected = btn.dataset.route === state.activeGroup;
      btn.setAttribute("aria-selected", String(selected));
      btn.tabIndex = selected ? 0 : -1;
    }
    $("chart-panel").setAttribute("aria-labelledby", "tab-" + state.activeGroup);
    $("preset-select").value = state.presetId || "";
    $("units-select").value = state.units;
    $("band-toggle").checked = state.showBand;
    $("log-toggle").checked = state.logY;
    $("menstrual-toggle").checked = state.showMenstrual;
    $("custom-mode").value = state.customMode;
    $("custom-show-curve").checked = state.customShowCurve;
    $("custom-show-band").checked = state.customShowBand;
    $("reset-button").textContent = "Reset preset";
    syncWindowSelect();
    renderPresetCards();
    renderRepeatedTable();
    renderCustomTable();
    updateControlSummary();
  }

  /* ------------------------------------------------------------------ */
  /* Old interface tables                                               */
  /* ------------------------------------------------------------------ */

  function bindRowNumber(input, row, field) {
    input.addEventListener("input", () => {
      row[field] = input.value === "" ? NaN : Number(input.value);
      markEdited();
    });
  }
  function renderRepeatedTable() {
    const tbody = $("repeated-body");
    if (!state.repeatedRows.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-table-message">No repeated doses. Use “+ Add repeated dose” or choose a preset.</td></tr>';
      return;
    }
    tbody.innerHTML = state.repeatedRows.map((row, index) => {
      const info = E.getModelInfo(row.model);
      const fixed = info.fixedEveryDays !== null;
      const units = info.intervalUnits.map((u) => '<option value="' + u + '"' + (u === row.everyUnit ? " selected" : "") + ">" + u + "</option>").join("");
      return '<tr data-index="' + index + '">' +
        '<td class="visibility-col"><input type="checkbox" data-field="showCurve" aria-label="Show curve"' + (row.showCurve ? " checked" : "") + "></td>" +
        '<td class="visibility-col"><input type="checkbox" data-field="showBand" aria-label="Show uncertainty band"' + (row.showBand ? " checked" : "") + "></td>" +
        '<td><div class="cell-line"><input type="number" data-field="dose" inputmode="decimal" min="0.01" step="any" value="' + trimNumber(row.dose) + '" aria-label="Dose"><span class="dose-unit">' + esc(info.doseUnit) + "</span></div></td>" +
        '<td><div class="cell-line"><input type="number" data-field="every" inputmode="decimal" min="0.01" step="any" value="' + trimNumber(row.every) + '"' + (fixed ? " disabled" : "") + ' aria-label="Repeat every"><select class="unit-select" data-field="everyUnit"' + (fixed || info.intervalUnits.length < 2 ? " disabled" : "") + ' aria-label="Repeat unit">' + units + "</select></div></td>" +
        '<td><select class="model-select" data-field="model" aria-label="Model">' + modelOptions(row.model) + "</select></td>" +
        '<td><button type="button" class="delete-row" data-action="delete" title="Delete row" aria-label="Delete repeated dose">×</button></td>' +
        "</tr>";
    }).join("");
    tbody.querySelectorAll("tr[data-index]").forEach((tr) => {
      const row = state.repeatedRows[Number(tr.dataset.index)];
      const dose = tr.querySelector('[data-field="dose"]');
      const every = tr.querySelector('[data-field="every"]');
      bindRowNumber(dose, row, "dose");
      bindRowNumber(every, row, "every");
      tr.querySelector('[data-field="showCurve"]').addEventListener("change", (e) => { row.showCurve = e.target.checked; markEdited(); });
      tr.querySelector('[data-field="showBand"]').addEventListener("change", (e) => { row.showBand = e.target.checked; markEdited(); });
      tr.querySelector('[data-field="everyUnit"]').addEventListener("change", (e) => { row.everyUnit = e.target.value; markEdited(); });
      tr.querySelector('[data-field="model"]').addEventListener("change", (e) => {
        const modelId = e.target.value;
        const defaults = MODEL_DEFAULTS[modelId];
        row.model = modelId;
        row.dose = defaults.dose;
        row.every = defaults.every;
        row.everyUnit = defaults.everyUnit;
        renderRepeatedTable();
        markEdited();
      });
      tr.querySelector('[data-action="delete"]').addEventListener("click", () => {
        state.repeatedRows.splice(Number(tr.dataset.index), 1);
        renderRepeatedTable();
        markEdited();
      });
    });
  }

  function renderCustomTable() {
    const tbody = $("custom-body");
    if (!state.customRows.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="empty-table-message">No custom doses. Use “+ Add custom dose” for a finite schedule.</td></tr>';
      return;
    }
    const initialValid = readCustomRows();
    const initialSchedule = buildCustomSchedule(initialValid);
    const initialStarts = new Map(initialValid.map((row, i) => [row.index, initialSchedule.starts[i]]));
    tbody.innerHTML = state.customRows.map((row, index) => {
      const info = E.getModelInfo(row.model);
      const repeated = info.route !== "injection";
      const count = repeated ? customRepeatCount(row) : 0;
      const main = '<tr data-index="' + index + '" class="' + (repeated ? "custom-entry is-repeat" : "custom-entry") + '">' +
        '<td><div class="cell-line"><input type="number" data-field="dose" inputmode="decimal" min="0.01" step="any" value="' + trimNumber(row.dose) + '" aria-label="Custom dose"><span class="dose-unit">' + esc(info.doseUnit) + "</span></div></td>" +
        '<td><div class="cell-line"><input type="number" data-field="time" inputmode="decimal" min="0" step="any" value="' + trimNumber(row.time) + '" aria-label="Dose time"></div></td>' +
        '<td><div class="cell-line"><select class="unit-select" data-field="timeUnit" aria-label="Time unit"><option value="days"' + ((row.timeUnit || "days") === "days" ? " selected" : "") + '>days</option><option value="hours"' + (row.timeUnit === "hours" ? " selected" : "") + ">hours</option></select></div></td>" +
        '<td><select class="model-select" data-field="model" aria-label="Model">' + modelOptions(row.model) + "</select></td>" +
        '<td><button type="button" class="delete-row" data-action="delete" title="Delete row" aria-label="Delete custom dose">×</button></td>' +
        "</tr>";
      const detail = repeated
        ? '<tr class="custom-days-row" data-entry-index="' + index + '"><td colspan="5">' +
          '<div class="custom-days-line">' +
          '<span class="frequency-reading">' + esc(frequencyText(row)) + "</span>" +
          '<span class="start-reading">starts day ' + esc(trimNumber(Number((initialStarts.get(index) ?? 0).toFixed(3)))) + "</span>" +
          '<label class="days-field">use for <input type="number" data-field="days" inputmode="numeric" min="1" max="3650" step="1" value="' + trimNumber(Number(row.days)) + '" aria-label="How many days to use this medicine"> days</label>' +
          '<span class="dose-count-reading">= ' + count + " dose" + (count === 1 ? "" : "s") + " total</span>" +
          "</div></td></tr>"
        : "";
      return main + detail;
    }).join("");
    const refreshCustomReadouts = () => {
      const valid = readCustomRows();
      const schedule = buildCustomSchedule(valid);
      const starts = new Map(valid.map((row, i) => [row.index, schedule.starts[i]]));
      state.customRows.forEach((row, index) => {
        const detail = tbody.querySelector('.custom-days-row[data-entry-index="' + index + '"]');
        if (!detail) return;
        detail.querySelector(".frequency-reading").textContent = frequencyText(row);
        const count = customRepeatCount(row);
        detail.querySelector(".dose-count-reading").textContent = "= " + count + " dose" + (count === 1 ? "" : "s") + " total";
        const start = starts.get(index);
        detail.querySelector(".start-reading").textContent = Number.isFinite(start)
          ? "starts day " + trimNumber(Number(start.toFixed(3))) : "starts —";
      });
    };
    tbody.querySelectorAll("tr[data-index]").forEach((tr) => {
      const row = state.customRows[Number(tr.dataset.index)];
      bindRowNumber(tr.querySelector('[data-field="dose"]'), row, "dose");
      const timeInput = tr.querySelector('[data-field="time"]');
      bindRowNumber(timeInput, row, "time");
      if (!isInjectionModel(row.model)) timeInput.addEventListener("input", refreshCustomReadouts);
      tr.querySelector('[data-field="timeUnit"]').addEventListener("change", (e) => {
        row.timeUnit = e.target.value;
        renderCustomTable();
        markEdited();
      });
      tr.querySelector('[data-field="model"]').addEventListener("change", (e) => {
        const modelId = e.target.value;
        const defaults = MODEL_DEFAULTS[modelId];
        row.model = modelId;
        row.dose = defaults.dose;
        row.time = defaults.customTime;
        row.timeUnit = defaults.customUnit;
        if (isInjectionModel(modelId)) delete row.days;
        else if (!(Number(row.days) > 0)) row.days = defaults.customDays || 7;
        renderCustomTable();
        markEdited();
      });
      tr.querySelector('[data-action="delete"]').addEventListener("click", () => {
        state.customRows.splice(Number(tr.dataset.index), 1);
        renderCustomTable();
        markEdited();
      });
    });
    tbody.querySelectorAll(".custom-days-row").forEach((tr) => {
      const row = state.customRows[Number(tr.dataset.entryIndex)];
      const daysInput = tr.querySelector('[data-field="days"]');
      daysInput.addEventListener("input", () => {
        row.days = daysInput.value === "" ? NaN : Number(daysInput.value);
        // Update only the calculated count and frequency without rebuilding
        // the row, so the cursor stays inside the input while typing.
        refreshCustomReadouts();
        markEdited();
      });
    });
  }

  function defaultModelForTab() {
    if (state.activeGroup === "transdermal") return "gel";
    if (state.activeGroup === "oral") return "oral";
    if (state.activeGroup === "sublingual") return "sublingual";
    return "EV";
  }
  function addRepeatedRow() {
    const model = defaultModelForTab();
    const d = MODEL_DEFAULTS[model];
    state.repeatedRows.push({ model, dose: d.dose, every: d.every, everyUnit: d.everyUnit, showCurve: true, showBand: true });
    renderRepeatedTable();
    markEdited();
  }
  function addCustomRow() {
    const previous = state.customRows.length ? state.customRows[state.customRows.length - 1] : null;
    if (previous && MODEL_DEFAULTS[previous.model]) {
      state.customRows.push(normalizeCustomRow({ ...previous }));
    } else {
      const model = defaultModelForTab();
      const d = MODEL_DEFAULTS[model];
      state.customRows.push(normalizeCustomRow({ model, dose: d.dose, time: d.customTime, timeUnit: d.customUnit }));
    }
    renderCustomTable();
    markEdited();
  }

  /* ------------------------------------------------------------------ */
  /* Calculation and rendering                                          */
  /* ------------------------------------------------------------------ */

  function buildResult() {
    const horizon = effectiveHorizon();
    const repeated = readRepeatedRows().filter((r) => r.showCurve || r.showBand);
    const custom = readCustomRows();
    const series = [];
    for (const row of repeated) {
      const colorVar = STEADY_COLORS[row.index % STEADY_COLORS.length];
      const everyText = trimNumber(row.every) + (row.everyUnit === "hours" ? " h" : " d");
      const raw = E.repeatedCurve({
        modelId: row.model, dose: row.dose, every: row.every, everyUnit: row.everyUnit,
        horizonDays: horizon, bandSamples: 96, colorVar, allowBand: row.showBand === true,
        label: displayModel(row.model) + " " + trimNumber(row.dose) + " " + shortDoseUnit(row.model) + " q" + everyText,
      });
      const doseText = trimNumber(row.dose) + " " + E.getModelInfo(row.model).doseUnit;
      series.push({
        ...raw,
        noticeRoutes: [noticeRouteForModel(row.model)],
        noticeEngineWarning: engineWarningForModel(row.model),
        showCurve: row.showCurve !== false,
        metricTitle: raw.label + " · steady-state",
        modelLabel: displayModel(row.model),
        doseText,
        scheduleText: "every " + trimNumber(row.every) + " " + row.everyUnit + " · steady state",
        windowText: "day 0–" + fmt(horizon, 1),
      });
    }
    if (custom.length && (state.customShowCurve || state.customShowBand)) {
      const events = expandCustomEvents(custom);
      if (!events.length) throw new Error("Custom rows need a positive dose, repeat time and (for non-injections) duration in days.");
      const hasNonInjection = custom.some((row) => !isInjectionModel(row.model));
      const hasInjection = custom.some((row) => isInjectionModel(row.model));
      const mixed = hasInjection && hasNonInjection;
      const modelNames = [...new Set(custom.map((row) => displayModel(row.model)))].join(", ");
      // The sublingual Bateman peak is around 1 h; a 3 h custom-row grid would
      // miss it (documented Stage 5 integration issue). Use the standalone
      // sublingual step (0.25 h) whenever a custom course contains sublingual.
      const hasSublingualCustom = custom.some((row) => row.model === "sublingual");
      const customStepDays = hasSublingualCustom ? 0.25 / 24 : (horizon > 240 ? 0.25 : 0.125);
      const raw = E.scheduleCurve({
        events, horizonDays: horizon, stepDays: customStepDays,
        bandSamples: 96, colorVar: "--ev", allowBand: state.customShowBand,
        label: "custom course · " + events.length + " dose" + (events.length === 1 ? "" : "s"),
      });
      series.push({
        ...raw,
        noticeRoutes: [...new Set(custom.map((row) => noticeRouteForModel(row.model)))],
        showCurve: state.customShowCurve,
        metricTitle: "Custom course · " + modelNames,
        modelLabel: modelNames,
        doseText: events.length + " scheduled dose" + (events.length === 1 ? "" : "s"),
        scheduleText: mixed
          ? "finite course · sequential phases in table order (each injection consumes its interval; oral/gel/patch/sublingual consumes its stated days)"
          : hasNonInjection
            ? "finite course · oral/gel/patch/sublingual rows repeat sequentially for their stated days"
          : "finite course · " + (state.customMode === "intervals"
            ? "interval mode (first time ignored, later gaps cumulative, hours converted per row)"
            : "absolute day mode (row times from day 0, hours converted)"),
        windowText: "day 0–" + fmt(horizon, 1),
      });
    }
    if (!series.length) throw new Error("Add at least one valid row with dose and time, and keep a curve or band visible.");
    const rec = state.presetId ? PRESET_BY_ID.get(state.presetId) : null;
    const title = rec ? rec.label : "Custom schedule";
    const subtitleKind = rec
      ? (rec.group === "estrannaise" ? "estrannaise.js preset"
        : rec.group === "old-washout" ? "Old washout preset"
        : rec.group === "sublingual" ? "Exploratory low-confidence sublingual preset"
        : rec.group === "superimposition" ? "Four-route simulation preset" : "v2 preset")
      : "Edited table";
    const subtitle = subtitleKind +
      " · " + series.length + " visible curve" + (series.length === 1 ? "" : "s") +
      " · " + repeated.length + " steady-state row" + (repeated.length === 1 ? "" : "s") +
      " + " + (custom.length ? expandCustomEvents(custom).length : 0) + " custom dose" + ((custom.length ? expandCustomEvents(custom).length : 0) === 1 ? "" : "s") +
      " · " + (state.windowMode === "auto" ? "auto " : "") + "window 0–" + fmt(horizon, 1) + " days";
    const warnings = [
      "Repeated-dose rows use periodic steady-state solutions from the corrected v2 models; custom rows use finite linear superposition with the same v2 models.",
      "When a custom table contains oral/gel/patch/sublingual rows, rows are applied as sequential non-overlapping phases in table order: an injection row consumes its interval and a non-injection row repeats through its entered days before the next row starts. Non-injection dose count = ceil(duration / interval).",
      "LOW CONFIDENCE / exploratory educational models only: not medical advice, not a dosing tool, and not a validated individual prediction.",
      "Bands are 5–95% model envelopes over stored parameter draws or the sublingual 52-point anchor assumption grid; they are not calibrated confidence intervals.",
    ];
    const modelsUsed = new Set([...repeated.map((r) => r.model), ...custom.map((r) => r.model)]);
    if (modelsUsed.has("EUn casubq")) warnings.push("EUn casubq is the v2 castor-oil subcutaneous ester model (313 draws), not interchangeable with IM EUn.");
    if (modelsUsed.has("sublingual")) warnings.push("SUBLINGUAL IS EXPLORATORY LOW CONFIDENCE: anchored to one small single-dose study (Doll 2022); repeated-dose/steady-state sublingual rows are experimental linear superpositions, not an evidence-supported steady state. Its band is a 52-point anchor assumption-sensitivity envelope, not a confidence interval.");
    if (state.showMenstrual) warnings.push("Menstrual-cycle reference: dashed median and 5–95% band are linearly interpolated from stored daily reference values and repeated every 28 days.");
    if (rec && rec.group === "old-washout") warnings.push("Old washout preset: horizontal axis is time since first dose; the original 240-day follow-up after the last scheduled dose is included.");
    if (rec && rec.showMenstrual) warnings.push("Old menstrual-cycle timed preset retained as a historical comparison example, not a recommended regimen.");
    return {
      title, subtitle, series, horizonDays: horizon, isOld: Boolean(rec && isLegacyProjectGroup(rec.group)),
      methodTitle: "Calculation: " + title,
      methodText: "Repeated rows are evaluated with the v2 periodic steady-state models (injection closed form, gel analytic 3-compartment, patch bolus/removal after a long periodic pre-roll, oral periodic solution). The exploratory sublingual repeated view is an experimental linear superposition, not an evidence-supported steady state. Custom rows are finite schedules summed linearly event-by-event; patches use their bolus-then-removal curve. Mixed custom tables run in table order as sequential phases, so oral/gel/patch/sublingual repetition starts after the preceding row's interval/duration and does not overlap the earlier regimen window.",
      warnings,
      metricNote: "Point-estimate summaries: steady-state rows use the final plotted cycle; the finite custom course uses the whole window. These are model summaries, not target ranges or prediction intervals.",
    };
  }
  function shortDoseUnit(modelId) {
    const route = E.getModelInfo(modelId).route;
    if (route === "injection") return "mg";
    if (modelId === "tw" || modelId === "ow") return "mcg/d";
    return "mg E2";
  }

  function computeCurrent() {
    try {
      const result = buildResult();
      currentResult = result;
      renderAll(result);
      document.body.dataset.ready = "true";
    } catch (err) {
      currentResult = null;
      showError(err instanceof Error ? err.message : String(err));
    }
  }
  function scheduleCompute(delay) {
    window.clearTimeout(computeTimer);
    $("chart-note").textContent = "Calculating model curves…";
    computeTimer = window.setTimeout(computeCurrent, delay === undefined ? 140 : delay);
  }
  function showError(message) {
    window.clearTimeout(computeTimer);
    $("chart-note").textContent = message;
    $("control-note").textContent = message;
    $("control-note").classList.add("error-text");
  }

  function visibleSeries(result) {
    return result.series.filter((s) => s.showCurve !== false || (state.showBand && s.allowBand && s.band));
  }
  function engineNoticeWarning(series) {
    return series.noticeEngineWarning || "";
  }
  function renderRouteNotice(result) {
    const drawn = visibleSeries(result);
    const routes = new Set();
    for (const series of drawn) for (const route of series.noticeRoutes || []) routes.add(route);
    $("route-notice").innerHTML = ROUTE_NOTICE_ORDER.filter((route) => routes.has(route)).map((route) => {
      let engineWarning = "";
      for (const series of drawn) {
        if (!(series.noticeRoutes || []).includes(route)) continue;
        engineWarning = engineNoticeWarning(series);
        if (engineWarning) break;
      }
      return '<span class="route-notice-item" data-route-notice="' + route + '">' +
        '<span class="route-notice-copy">' + esc(ROUTE_NOTICE_FALLBACK[route]) + "</span>" +
        (engineWarning ? '<span class="route-notice-engine">' + esc(engineWarning) + "</span>" : "") +
        "</span>";
    }).join("");
  }
  function renderAll(result) {
    $("chart-title").textContent = result.title;
    $("chart-subtitle").textContent = result.subtitle;
    const drawn = visibleSeries(result);
    renderRouteNotice(result);
    if (!drawn.length) {
      if (chart) { chart.destroy(); chart = null; }
      $("chart-note").textContent = "No visible curves. Enable a curve or uncertainty band in the dose tables.";
      document.querySelector("#regimen-table tbody").innerHTML = "";
      $("metrics-grid").innerHTML = "";
      return;
    }
    const banded = drawn.filter((s) => s.allowBand && s.band);
    $("chart-note").textContent = !state.showBand
      ? "Solid lines = point estimates · uncertainty bands hidden. Hover or tap to inspect."
      : banded.length
        ? "Solid lines = model estimates · shaded areas = 5–95% model envelopes (parameter draws; sublingual uses its 52-point anchor grid; not confidence intervals) · draws (" + banded.map((s) => s.bandSamples).join(", ") + "). Hover or tap to inspect."
        : "Solid lines = point estimates · no uncertainty band is enabled for the visible rows. Hover or tap to inspect.";
    $("chart-meta").textContent = "v2 engine · old-style dose tables · exogenous E₂ above zero";
    $("result-line").textContent = result.subtitle;
    renderMetrics(result);
    renderSchedule(result);
    renderMethod(result);
    renderChart(result);
  }

  function metricCards(series, seriesIndex) {
    const factor = unitFactor();
    const unit = unitLabel();
    const scope = series.metricsScope === "steady state" ? "steady state" : (series.metricsScope === "window" ? "window" : "last cycle");
    const m = series.metrics;
    const idAttr = (name) => seriesIndex === 0 ? ' id="metric-' + name + '"' : "";
    return [
      ["peak", "Peak · " + scope, m.peak * factor],
      ["trough", "Trough · " + scope, m.trough * factor],
      ["average", "Average · " + scope, m.average * factor],
      ["end", "End of window", m.end * factor],
    ].map(([key, label, value]) =>
      '<div class="metric"><span>' + esc(label) + '</span><strong' + idAttr(key) + ">" +
      fmt(value, 1) + " " + unit + "</strong></div>"
    ).join("");
  }
  function renderMetrics(result) {
    const wrap = $("metrics-grid");
    const drawn = visibleSeries(result);
    $("metric-window-label").textContent = drawn.length + " curves · window 0–" + fmt(result.horizonDays, 1) + " days";
    wrap.innerHTML = drawn.map((series, i) =>
      '<section class="metric-series" data-series-index="' + i + '">' +
      '<h3 class="metric-series-title"><span class="legend-swatch" style="background:' + cssVar(series.colorVar) +
      '"></span>' + esc(series.metricTitle || series.label) + "</h3>" +
      '<div class="metrics-grid">' + metricCards(series, i) + "</div></section>"
    ).join("");
    $("metric-note").textContent = result.metricNote;
  }

  function renderSchedule(result) {
    const drawn = visibleSeries(result);
    const rec = state.presetId ? PRESET_BY_ID.get(state.presetId) : null;
    const routeLabel = rec && tabForPreset(rec) === "legacy" ? "Old / table"
      : (rec ? (rec.group[0].toUpperCase() + rec.group.slice(1)) : "Table");
    $("schedule-count").textContent = drawn.length + " plotted curve" + (drawn.length === 1 ? "" : "s");
    document.querySelector("#regimen-table tbody").innerHTML = drawn.map((s) =>
      "<tr><td>" + esc(routeLabel) +
      "</td><td>" + esc(s.modelLabel) + "</td><td>" + esc(s.doseText) + "</td><td>" + esc(s.scheduleText) +
      "</td><td>" + esc(s.windowText) + "</td></tr>"
    ).join("");
  }
  function renderMethod(result) {
    $("method-title").textContent = "Calculation: " + result.title;
    $("method-text").textContent = result.methodText;
    $("method-warnings").innerHTML = result.warnings.map((w) => "<li>" + esc(w) + "</li>").join("");
  }

  function resampleSeriesArrays(series, commonX) {
    const sample = (sourceX, values) => {
      const out = new Array(commonX.length);
      let j = 0;
      for (let i = 0; i < commonX.length; i++) {
        const x = commonX[i];
        if (x <= sourceX[0]) { out[i] = values[0]; continue; }
        if (x >= sourceX[sourceX.length - 1]) { out[i] = values[values.length - 1]; continue; }
        while (j < sourceX.length - 2 && sourceX[j + 1] < x) j++;
        while (j > 0 && sourceX[j] > x) j--;
        const span = sourceX[j + 1] - sourceX[j];
        const f = span > 0 ? (x - sourceX[j]) / span : 0;
        out[i] = values[j] + (values[j + 1] - values[j]) * f;
      }
      return out;
    };
    return {
      y: sample(series.x, series.y),
      p05: series.band ? sample(series.x, series.band.p05) : null,
      p95: series.band ? sample(series.x, series.band.p95) : null,
    };
  }

  function interpolateAt(xs, values, x) {
    if (!values || !values.length) return NaN;
    if (x <= xs[0]) return values[0];
    if (x >= xs[xs.length - 1]) return values[values.length - 1];
    const step = xs[1] - xs[0];
    const pos = (x - xs[0]) / step;
    const i = Math.max(0, Math.min(values.length - 2, Math.floor(pos)));
    const f = pos - i;
    return values[i] + (values[i + 1] - values[i]) * f;
  }

  const verticalCrosshairPlugin = {
    id: "verticalCrosshair",
    afterDatasetsDraw(canvasChart) {
      const xPixel = canvasChart.$crosshairX;
      const xValue = canvasChart.$crosshairValue;
      canvasChart.$crosshairPoints = [];
      if (!Number.isFinite(xPixel) || !Number.isFinite(xValue)) return;
      const area = canvasChart.chartArea;
      if (xPixel < area.left || xPixel > area.right) return;
      const ctx = canvasChart.ctx;
      const yScale = canvasChart.scales.y;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(xPixel, area.top);
      ctx.lineTo(xPixel, area.bottom);
      ctx.lineWidth = 1;
      ctx.strokeStyle = hexToRgba(cssVar("--muted"), 0.8);
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const ds of canvasChart.data.datasets) {
        if (ds.role !== "line" && ds.role !== "menstrualLine") continue;
        if (!ds._rawY) continue;
        const raw = interpolateAt(ds._commonX, ds._rawY, xValue);
        if (!Number.isFinite(raw) || (canvasChart.options.scales.y.type === "logarithmic" && raw <= 0)) continue;
        const yPixel = yScale.getPixelForValue(raw);
        if (!Number.isFinite(yPixel) || yPixel < area.top - 1 || yPixel > area.bottom + 1) continue;
        canvasChart.$crosshairPoints.push({
          datasetIndex: canvasChart.data.datasets.indexOf(ds),
          label: ds.label, xPixel, yPixel, raw, color: ds.borderColor,
        });
      }
      ctx.restore();
    },
    afterDraw(canvasChart) {
      const points = canvasChart.$crosshairPoints || [];
      if (!points.length) return;
      const ctx = canvasChart.ctx;
      ctx.save();
      for (const point of points) {
        ctx.beginPath();
        ctx.arc(point.xPixel, point.yPixel, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = point.color;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = cssVar("--surface");
        ctx.stroke();
      }
      ctx.restore();
    },
  };

  function renderChart(result) {
    if (chart) { chart.destroy(); chart = null; }
    const ctx = $("chart-canvas").getContext("2d");
    const factor = unitFactor();
    const unit = unitLabel();
    const muted = cssVar("--muted");
    const grid = cssVar("--grid");
    const datasets = [];
    const drawn = visibleSeries(result);
    // Every visible series is resampled to the densest common x-grid. This
    // removes the old index-mismatch bug when a repeated steady curve and a
    // finite custom schedule have different numbers of points.
    const commonStep = Math.min(...drawn.map((s) => s.x[1] - s.x[0]));
    const xMax = Math.max(...drawn.map((s) => s.x[s.x.length - 1]));
    const commonN = Math.round(xMax / commonStep) + 1;
    const commonX = Array.from({ length: commonN }, (_, i) => i * commonStep);
    const resampled = drawn.map((s) => resampleSeriesArrays(s, commonX));
    const toPoints = (values) => values.map((raw, i) => {
      const value = raw * factor;
      return { x: commonX[i], y: state.logY && !(value > 0) ? null : value };
    });

    drawn.forEach((series, si) => {
      const color = cssVar(series.colorVar);
      const bandColor = hexToRgba(color, 0.18);
      const gridData = resampled[si];
      if (state.showBand && series.allowBand && series.band) {
        datasets.push({
          label: "_" + series.label + "_band", role: "bandLow", seriesIndex: si,
          data: toPoints(gridData.p05), borderWidth: 0, pointRadius: 0,
          borderColor: "transparent", backgroundColor: bandColor, fill: "+1", order: 3,
          _commonX: commonX, _rawBand: gridData.p05.map((v) => v * factor),
        });
        datasets.push({
          label: "_" + series.label + "_upper", role: "bandHigh", seriesIndex: si,
          data: toPoints(gridData.p95), borderWidth: 0, pointRadius: 0,
          borderColor: "transparent", backgroundColor: bandColor, fill: false, order: 3,
        });
      }
      if (series.showCurve !== false) {
        const rawY = gridData.y.map((v) => v * factor);
        datasets.push({
          label: series.label, role: "line", seriesIndex: si, data: toPoints(gridData.y),
          borderColor: color, backgroundColor: color, borderWidth: 2,
          pointRadius: 0, pointHoverRadius: 0, pointHoverBorderWidth: 0,
          fill: false, tension: 0.08, order: 0,
          _commonX: commonX, _rawY: rawY,
          _rawBand05: gridData.p05 ? gridData.p05.map((v) => v * factor) : null,
          _rawBand95: gridData.p95 ? gridData.p95.map((v) => v * factor) : null,
        });
      }
    });

    if (state.showMenstrual && DATA.injectable.menstrualCycle) {
      const ref = DATA.injectable.menstrualCycle;
      const sample = (key, phase) => {
        const a = ref.t.indexOf(Math.floor(phase)), b = ref.t.indexOf(Math.ceil(phase));
        const xa = ref.t[a], xb = ref.t[b];
        return xa === xb ? ref[key][a] : ref[key][a] + (ref[key][b] - ref[key][a]) * (phase - xa) / (xb - xa);
      };
      const rawPoints = (key) => commonX.map((t) => sample(key, ((t % 28) + 28) % 28) * factor);
      const p5 = rawPoints("E2p5"), p95 = rawPoints("E2p95"), median = rawPoints("E2");
      const refColor = muted;
      datasets.push({
        label: "_menstrual_reference_band", role: "menstrualBandLow", seriesIndex: -1,
        data: toPoints(p5), borderWidth: 0, pointRadius: 0, borderColor: "transparent",
        backgroundColor: hexToRgba(refColor, 0.12), fill: "+1", order: 4,
      });
      datasets.push({
        label: "_menstrual_reference_upper", role: "menstrualBandHigh", seriesIndex: -1,
        data: toPoints(p95), borderWidth: 0, pointRadius: 0, borderColor: "transparent",
        backgroundColor: hexToRgba(refColor, 0.12), fill: false, order: 4,
      });
      datasets.push({
        label: "menstrual reference (median)", role: "menstrualLine", seriesIndex: -1,
        data: toPoints(median), borderColor: refColor, backgroundColor: refColor,
        borderWidth: 1.5, borderDash: [4, 4], pointRadius: 0, fill: false, order: 2,
        _commonX: commonX, _rawY: median,
      });
    }

    chart = new Chart(ctx, {
      type: "line",
      data: { datasets },
      plugins: [verticalCrosshairPlugin],
      options: {
        responsive: true, maintainAspectRatio: false, animation: false, normalized: true, spanGaps: false,
        interaction: { mode: "index", intersect: false },
        elements: { line: { capBezierPoints: false } },
        onHover: (event, activeElements, canvasChart) => {
          const area = canvasChart.chartArea;
          const x = event && event.x, y = event && event.y;
          if (Number.isFinite(x) && Number.isFinite(y) && x >= area.left && x <= area.right && y >= area.top && y <= area.bottom) {
            canvasChart.$crosshairX = x;
            canvasChart.$crosshairValue = canvasChart.scales.x.getValueForPixel(x);
          } else {
            canvasChart.$crosshairX = null;
            canvasChart.$crosshairValue = null;
          }
          canvasChart.draw();
        },
        plugins: {
          legend: {
            position: "top", align: "end",
            labels: {
              usePointStyle: true, pointStyle: "line", boxWidth: 20, boxHeight: 4, color: muted, font: { size: 11 },
              filter: (item, data) => {
                const role = data.datasets[item.datasetIndex].role;
                return role === "line" || role === "menstrualLine";
              },
            },
          },
          tooltip: {
            filter: (item) => item.dataset.role === "line" || item.dataset.role === "menstrualLine",
            callbacks: {
              title: (items) => {
                if (!items.length) return "";
                const xValue = chart && Number.isFinite(chart.$crosshairValue) ? chart.$crosshairValue : items[0].parsed.x;
                return "Day " + fmt(xValue, 2);
              },
              label: (item) => {
                const xValue = chart && Number.isFinite(chart.$crosshairValue) ? chart.$crosshairValue : item.parsed.x;
                const exact = interpolateAt(item.dataset._commonX, item.dataset._rawY, xValue);
                if (item.dataset.role === "menstrualLine") {
                  return ["menstrual reference (median): " + fmt(exact, 1) + " " + unit];
                }
                const series = drawn[item.dataset.seriesIndex];
                const lines = [series.label + ": " + fmt(exact, 1) + " " + unit];
                if (state.showBand && series.allowBand && series.band && item.dataset._rawBand05) {
                  const lo = interpolateAt(item.dataset._commonX, item.dataset._rawBand05, xValue);
                  const hi = interpolateAt(item.dataset._commonX, item.dataset._rawBand95, xValue);
                  lines.push("5–95% band: " + fmt(lo, 1) + "–" + fmt(hi, 1) + " " + unit);
                }
                return lines;
              },
            },
          },
        },
        scales: {
          x: {
            type: "linear", min: commonX[0], max: commonX[commonX.length - 1],
            title: { display: true, text: "time since first dose (days) →", color: muted, font: { size: 11 } },
            ticks: { color: muted, maxTicksLimit: 12, font: { size: 10 } }, grid: { color: grid },
          },
          y: {
            type: state.logY ? "logarithmic" : "linear", beginAtZero: !state.logY,
            title: { display: true, text: "serum estradiol (" + unit + ")", color: muted, font: { size: 11 } },
            ticks: { color: muted, font: { size: 10 } }, grid: { color: grid },
          },
        },
      },
    });
    chart.canvas.onmouseleave = () => {
      if (!chart) return;
      chart.$crosshairX = null;
      chart.$crosshairValue = null;
      chart.draw();
    };
  }

  function exportCsv() {
    if (!currentResult) return;
    const factor = unitFactor();
    const unit = unitLabel();
    const drawn = visibleSeries(currentResult);
    if (!drawn.length) return;
    const header = ["day"];
    for (const s of drawn) {
      const safe = s.label.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "").toLowerCase();
      header.push("estimate_" + safe + "_" + unit);
      if (state.showBand && s.allowBand && s.band) header.push("p05_" + safe + "_" + unit, "p95_" + safe + "_" + unit);
    }
    const rows = [header.join(",")];
    for (let i = 0; i < drawn[0].x.length; i++) {
      const row = [trimNumber(drawn[0].x[i])];
      for (const s of drawn) {
        row.push(trimNumber(s.y[i] * factor));
        if (state.showBand && s.allowBand && s.band) row.push(trimNumber(s.band.p05[i] * factor), trimNumber(s.band.p95[i] * factor));
      }
      rows.push(row.join(","));
    }
    const blob = new Blob([rows.join("\n") + "\n"], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "estradiol-playground-" + (state.presetId || "custom").replace(/[^a-z0-9_-]/gi, "_") + ".csv";
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function saveTheme(theme) {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("estradiol-playground-v2.theme", theme); } catch { /* ignore */ }
    const btn = $("theme-toggle");
    btn.textContent = theme === "dark" ? "☀" : "☾";
    btn.setAttribute("aria-label", "Switch to " + (theme === "dark" ? "light" : "dark") + " theme");
    btn.title = btn.getAttribute("aria-label");
    if (currentResult) renderChart(currentResult);
  }
  function initTheme() {
    let theme = null;
    try { theme = localStorage.getItem("estradiol-playground-v2.theme"); } catch { /* ignore */ }
    if (theme !== "light" && theme !== "dark") {
      theme = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    saveTheme(theme);
  }

  function shareUrl() {
    const url = new URL(window.location.href);
    url.hash = ""; url.search = "";
    url.searchParams.set("state", encodeURIComponent(JSON.stringify(state)));
    return url.toString();
  }
  function readSharedState() {
    let raw = null;
    try { raw = new URL(window.location.href).searchParams.get("state"); } catch { /* ignore */ }
    if (!raw) return false;
    try {
      const parsed = JSON.parse(decodeURIComponent(raw));
      if (!parsed || !Array.isArray(parsed.repeatedRows) || !Array.isArray(parsed.customRows)) return false;
      for (const key of ["activeGroup", "presetId", "units", "showBand", "logY", "showMenstrual", "windowMode",
        "customMode", "customShowCurve", "customShowBand"]) {
        if (parsed[key] !== undefined) state[key] = parsed[key];
      }
      state.followupDays = Number.isFinite(parsed.followupDays) ? parsed.followupDays : null;
      state.repeatedRows = parsed.repeatedRows;
      state.customRows = parsed.customRows.map((row) => normalizeCustomRow(row));
      if (state.presetId && (!PRESET_BY_ID.has(state.presetId) || PRESET_BY_ID.get(state.presetId).disabled)) state.presetId = "";
      if (state.presetId) state.activeGroup = tabForPreset(PRESET_BY_ID.get(state.presetId));
      if (!TABS_OK.includes(state.activeGroup)) state.activeGroup = "injection";
      return true;
    } catch { return false; }
  }
  const TABS_OK = ["injection", "transdermal", "oral", "sublingual", "legacy"];

  function bindEvents() {
    for (const btn of document.querySelectorAll(".route-tab")) {
      btn.addEventListener("click", () => applyPreset(ROUTE_DEFAULT[btn.dataset.route]));
    }
    $("preset-select").addEventListener("change", (e) => { if (e.target.value) applyPreset(e.target.value); });
    $("window-select").addEventListener("change", (e) => { state.windowMode = e.target.value; markEdited(); syncWindowSelect(); });
    $("units-select").addEventListener("change", (e) => { state.units = e.target.value; if (currentResult) renderAll(currentResult); });
    $("band-toggle").addEventListener("change", (e) => { state.showBand = e.target.checked; if (currentResult) renderAll(currentResult); });
    $("log-toggle").addEventListener("change", (e) => { state.logY = e.target.checked; if (currentResult) renderChart(currentResult); });
    $("menstrual-toggle").addEventListener("change", (e) => {
      state.showMenstrual = e.target.checked; syncWindowSelect(); if (currentResult) renderAll(currentResult);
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
})();
