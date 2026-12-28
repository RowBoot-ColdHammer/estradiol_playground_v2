/*
 * Estradiol Playground v2 Unified — preset, control and schedule helpers.
 * Imports shared state from ui/context.js and schedules view rendering.
 */

import {
  $,
  E,
  LIBRARY,
  PRESET_BY_ID,
  GROUPS,
  MODEL_DEFAULTS,
  WINDOW_OPTIONS,
  state,
  fmt,
  esc,
  toDays,
  isInjectionModel,
  normalizeCustomRow,
  tabForPreset,
  presetTagsHtml,
} from "./context.js";
import { renderRepeatedTable, renderCustomTable } from "./tables.js";
import { scheduleCompute } from "./results.js";

/* ------------------------------------------------------------------ */
/* Preset library and controls                                        */
/* ------------------------------------------------------------------ */

function populatePresetSelect() {
  const sel = $("preset-select");
  sel.innerHTML = '<option value="">Custom settings</option>';
  for (const [group, groupInfo] of Object.entries(GROUPS)) {
    const records = LIBRARY.filter((p) => p.group === group && !p.hidden);
    if (!records.length) {
      continue;
    }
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
  if (!rec || rec.disabled || rec.hidden) {
    return;
  }
  loadPresetState(rec);
  syncControls();
  scheduleCompute(0);
}

/** Replace the preset-controlled state fields from a normalized preset record. */
function loadPresetState(rec) {
  state.activeGroup = tabForPreset(rec);
  state.presetId = rec.id;
  state.repeatedRows = (rec.repeatedDoses || []).map((r) => ({ ...r }));
  state.customRows = (rec.customDoses?.entries || []).map((r) => normalizeCustomRow({ ...r }));
  state.customMode = rec.customDoses?.timeMode || "absolute";
  state.customShowCurve = rec.customDoses?.showCurve !== false;
  state.customShowBand = rec.customDoses?.showBand !== false;
  state.showMenstrual = rec.showMenstrual === true;
  state.followupDays = rec.followupDays ?? null;
  state.windowMode =
    rec.windowDays !== null && rec.windowDays !== undefined ? String(rec.windowDays) : "auto";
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
  if (rec.detail) {
    return rec.detail;
  }
  const nRepeated = (rec.repeatedDoses || []).length;
  const nCustom = (rec.customDoses?.entries || []).length;
  const bits = [];
  if (nRepeated) {
    bits.push(nRepeated + " steady-state row" + (nRepeated === 1 ? "" : "s"));
  }
  if (nCustom) {
    bits.push(nCustom + " custom dose" + (nCustom === 1 ? "" : "s"));
  }
  if (rec.showMenstrual) {
    bits.push("menstrual overlay");
  }
  return (
    (rec.group === "estrannaise" ? "estrannaise.js" : "Old project") +
    " input · " +
    bits.join(" + ")
  );
}

function renderPresetCards() {
  const wrap = $("preset-buttons");
  const records = LIBRARY.filter(
    (p) => !p.hidden && GROUPS[p.group].tabs.includes(state.activeGroup),
  );
  wrap.innerHTML = records
    .map(
      (rec) =>
        '<button type="button" class="preset-card" data-preset="' +
        esc(rec.id) +
        '"' +
        (rec.disabled
          ? ' disabled aria-disabled="true"'
          : ' aria-pressed="' + (rec.id === state.presetId ? "true" : "false") + '"') +
        ">" +
        '<span class="preset-title">' +
        esc(rec.label) +
        (rec.disabled ? " (disabled)" : "") +
        "</span>" +
        '<span class="preset-detail">' +
        esc(presetDetail(rec)) +
        "</span>" +
        presetTagsHtml(rec) +
        "</button>",
    )
    .join("");
  wrap.querySelectorAll("[data-preset]").forEach((btn) => {
    if (btn.disabled) {
      return;
    }
    btn.addEventListener("click", () => applyPreset(btn.dataset.preset));
  });
  $("preset-hint").textContent =
    state.activeGroup === "legacy"
      ? "legacy presets converted to the new table format · v2 calculation"
      : state.activeGroup === "sublingual"
        ? "exploratory low-confidence examples · repeated views are experimental, not validated steady state"
        : "student examples from the corrected v2 models";
}

function readRepeatedRows() {
  return state.repeatedRows
    .map((row, index) => ({ ...row, index }))
    .filter(
      (r) =>
        Number.isFinite(r.dose) &&
        r.dose > 0 &&
        Number.isFinite(r.every) &&
        r.every > 0 &&
        MODEL_DEFAULTS[r.model],
    );
}
function readCustomRows() {
  return state.customRows
    .map((row, index) => ({ ...row, index }))
    .filter((r) => {
      if (!(
        Number.isFinite(r.dose) &&
        r.dose > 0 &&
        Number.isFinite(r.time) &&
        r.time >= 0 &&
        MODEL_DEFAULTS[r.model]
      )) {
        return false;
      }
      return isInjectionModel(r.model) || (Number.isFinite(Number(r.days)) && Number(r.days) > 0);
    });
}
function customTimes(rows) {
  let running = 0;
  return rows.map((row, i) => {
    const t = toDays(row.time, row.timeUnit || "days");
    if (state.customMode === "absolute") {
      return t;
    }
    if (i === 0) {
      return 0;
    }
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
    if (!(intervalDays > 0) || !(days > 0)) {
      return;
    }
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
  if (state.showMenstrual) {
    h = Math.max(h, 28.2);
  }
  for (const row of readRepeatedRows()) {
    if (!row.showCurve && !row.showBand) {
      continue;
    }
    h = Math.max(h, 5 * toDays(row.every, row.everyUnit || "days"));
  }
  const custom = readCustomRows();
  if (custom.length) {
    const events = expandCustomEvents(custom);
    events.forEach((event) => {
      h = Math.max(h, event.timeDays + E.terminalTimeForModel(event.modelId));
    });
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
  $("control-note").textContent =
    "Repeated doses: " +
    nR +
    " row" +
    (nR === 1 ? "" : "s") +
    " · Custom doses: " +
    nC +
    " row" +
    (nC === 1 ? "" : "s") +
    " · Window: " +
    (state.windowMode === "auto"
      ? "auto (" + fmt(computeAutoHorizon(), 1) + " days)"
      : state.windowMode + " days") +
    " · values are simulation inputs, not recommended doses.";
}
function syncWindowSelect() {
  const sel = $("window-select");
  const auto = computeAutoHorizon();
  sel.innerHTML =
    '<option value="auto">auto · ' +
    fmt(auto, 1) +
    " days</option>" +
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
export {
  populatePresetSelect,
  applyPreset,
  loadPresetState,
  markEdited,
  presetDetail,
  renderPresetCards,
  readRepeatedRows,
  readCustomRows,
  customTimes,
  buildCustomSchedule,
  expandCustomEvents,
  computeAutoHorizon,
  effectiveHorizon,
  updateControlSummary,
  syncWindowSelect,
  syncControls,
};
