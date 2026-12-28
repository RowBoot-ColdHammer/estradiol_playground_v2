/*
 * Estradiol Playground v2 Unified — shared application scope and helpers.
 *
 * The browser controller is split into ES modules by responsibility:
 *   ui/context.js    shared data references, state, constants and helpers
 *   ui/controls.js   presets, control synchronization and custom schedules
 *   ui/tables.js     repeated/custom dose-table DOM editing
 *   ui/results.js    result assembly and metric/schedule/method rendering
 *   ui/chart.js      resampling, Chart.js rendering, CSV, theme and share URL
 *   ui/bootstrap.js  event wiring and startup
 * Modules import the helpers they need; the entry module exposes the public
 * window.EstradiolApp compatibility object.
 * Runtime calculations live in the pk modules (core.js plus the route models
 * and api.js).
 */

import { DATA } from "../pk/core.js";
import { Engine as E } from "../pk/api.js";

const LIBRARY = globalThis.ESTRADIOL_PRESET_LIBRARY_V2 || [];
const $ = (id) => document.getElementById(id);
const PRESET_BY_ID = new Map(LIBRARY.map((p) => [p.id, p]));

const TAB_LABELS = {
  injection: "Injections",
  transdermal: "Transdermal",
  oral: "Oral",
  sublingual: "Sublingual",
  legacy: "Superimposition",
};
const ROUTE_DEFAULT = {
  injection: "ev-6-weekly",
  transdermal: "gel_1pump_midday",
  oral: "4mg_2x2",
  sublingual: "sl_1mg_single",
  legacy: "ester-monotherapies",
};
const STEADY_COLORS = ["--eb", "--ec", "--een", "--eun", "--casubq", "--ev"];
const WINDOW_OPTIONS = ["30", "56", "112"];
const TABS_OK = ["injection", "transdermal", "oral", "sublingual", "legacy"];
const GROUPS = {
  injection: { label: "Injections — new v2 dose presets", tabs: ["injection"] },
  transdermal: { label: "Transdermal — old v2 presets + dose variants", tabs: ["transdermal"] },
  oral: { label: "Oral — old v2 presets", tabs: ["oral"] },
  sublingual: {
    label: "Sublingual — exploratory single-dose anchor + experimental repeated views",
    tabs: ["sublingual"],
  },
  superimposition: { label: "Four-route superimposition examples", tabs: ["legacy"] },
  estrannaise: {
    label: "estrannaise.js presets — normalized format, v2 calculation",
    tabs: ["legacy"],
  },
  "old-washout": {
    label: "Old washout presets — normalized format, v2 calculation",
    tabs: ["legacy"],
  },
};
const MODEL_SHORT = {
  EB: "EB — benzoate",
  EV: "EV — valerate",
  EEn: "EEn — enanthate",
  EC: "EC — cypionate",
  EUn: "EUn — undecylate",
  "EUn casubq": "EUn casubq — castor SC",
  tw: "tw — patch twice/wk",
  ow: "ow — patch once/wk",
  gel: "gel — gel E2",
  oral: "oral — oral E2",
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
  tw: {
    dose: 50,
    every: 3.5,
    everyUnit: "days",
    customTime: 3.5,
    customUnit: "days",
    customDays: 7,
  },
  ow: { dose: 50, every: 7, everyUnit: "days", customTime: 7, customUnit: "days", customDays: 7 },
  gel: {
    dose: 0.75,
    every: 24,
    everyUnit: "hours",
    customTime: 12,
    customUnit: "hours",
    customDays: 7,
  },
  oral: {
    dose: 2,
    every: 12,
    everyUnit: "hours",
    customTime: 12,
    customUnit: "hours",
    customDays: 7,
  },
  sublingual: {
    dose: 1,
    every: 24,
    everyUnit: "hours",
    customTime: 12,
    customUnit: "hours",
    customDays: 2,
  },
};
const ROUTE_NOTICE_ORDER = ["injection", "patch", "gel", "oral", "sublingual"];
const ROUTE_NOTICE_FALLBACK = {
  injection:
    "Third-party model (estrannaise.js snapshot), not refit in this project. Provenance unverified, low confidence.",
  patch:
    "Third-party model (estrannaise.js snapshot), not refit in this project. Provenance incomplete; post-removal behaviour is unvalidated.",
  gel: "Fitted in this project to published summary statistics. Low confidence.",
  oral: "Fitted in this project to 33 published summary observations. Bands reflect uncertainty of that fit, not between-person variability.",
  sublingual:
    "EXPLORATORY LOW CONFIDENCE: anchored to one small single-dose study (Doll 2022). Repeated-dose sublingual views are experimental, assumption-only superpositions, not validated steady state.",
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

const runtime = { chart: null, currentResult: null, computeTimer: 0 };

function fmt(value, digits) {
  if (!Number.isFinite(value)) {
    return "—";
  }
  return Number(value).toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}
function trimNumber(value) {
  if (!Number.isFinite(value)) {
    return "";
  }
  return String(Number(value.toFixed(6)));
}
function esc(value) {
  return String(value).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
}
function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
function hexToRgba(hex, alpha) {
  let h = hex.replace("#", "");
  if (h.length === 3) {
    h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  }
  const n = parseInt(h, 16);
  return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + alpha + ")";
}
function unitFactor() {
  return state.units === "pmol/L" ? E.PMOL_PER_PG : 1;
}
function unitLabel() {
  return state.units === "ng/L" ? "ng/L" : state.units;
}
function isLegacyProjectGroup(group) {
  return group === "estrannaise" || group === "old-washout";
}
function tabForPreset(rec) {
  return isLegacyProjectGroup(rec.group) || rec.group === "superimposition" ? "legacy" : rec.group;
}
function toDays(value, unit) {
  return unit === "hours" ? value / 24 : value;
}
function displayModel(modelId) {
  const info = E.getModelInfo(modelId);
  if (info.route === "injection" && modelId !== "EUn casubq") {
    return modelId + " im";
  }
  if (modelId === "tw" || modelId === "ow") {
    return "patch " + modelId;
  }
  if (modelId === "gel") {
    return "gel E2";
  }
  if (modelId === "oral") {
    return "oral E2";
  }
  if (modelId === "sublingual") {
    return "sublingual E2 (exploratory)";
  }
  return modelId;
}
function modelOptions(selected) {
  return MODEL_CHOICES.map(
    (m) =>
      '<option value="' +
      esc(m.id) +
      '"' +
      (m.id === selected ? " selected" : "") +
      ">" +
      esc(m.label) +
      "</option>",
  ).join("");
}
function isInjectionModel(modelId) {
  return E.getModelInfo(modelId).route === "injection";
}
function noticeRouteForModel(modelId) {
  const route = E.getModelInfo(modelId).route;
  if (route === "transdermal") {
    return modelId === "gel" ? "gel" : "patch";
  }
  return route;
}
function presetModels(rec) {
  const models = new Set();
  for (const row of rec.repeatedDoses || []) {
    if (row.model) {
      models.add(row.model);
    }
  }
  for (const row of rec.customDoses?.entries || []) {
    if (row.model) {
      models.add(row.model);
    }
  }
  return [...models];
}
function presetOriginTags(rec) {
  const routes = new Set(presetModels(rec).map(noticeRouteForModel));
  const tags = [];
  if (routes.has("oral") || routes.has("gel")) {
    tags.push("fitted here");
  }
  if (routes.has("injection") || routes.has("patch")) {
    tags.push("third-party model");
  }
  if (routes.has("sublingual")) {
    tags.push("exploratory low-confidence model");
  }
  return tags;
}
function presetTagsHtml(rec) {
  const tags = presetOriginTags(rec);
  return tags.length
    ? '<span class="preset-tags">' +
        tags.map((tag) => '<span class="preset-tag">' + esc(tag) + "</span>").join("") +
        "</span>"
    : "";
}
// The steady-state series APIs do not return the existing route warnings;
// the exported one-shot curve functions do. Read only their warning text,
// using tiny cached probe curves, and never use those curves for display.
function engineWarningForModel(modelId) {
  if (NOTICE_WARNING_CACHE.has(modelId)) {
    return NOTICE_WARNING_CACHE.get(modelId);
  }
  let warning;
  try {
    const info = E.getModelInfo(modelId);
    let curve;
    if (info.route === "injection") {
      curve = E.injectionCurve({
        esterId: info.id,
        doseMg: 1,
        intervalDays: 7,
        horizonDays: 1,
        bandSamples: 1,
      });
    } else if (info.route === "transdermal") {
      const kind = modelId === "gel" ? "gel" : modelId;
      curve = E.transdermalCurve({
        kind,
        dose: kind === "gel" ? 0.75 : 50,
        intervalDays: kind === "tw" ? 3.5 : kind === "ow" ? 7 : 1,
        horizonDays: 1,
        bandSamples: 1,
      });
    } else if (info.route === "oral") {
      curve = E.oralCurve({ doseMgE2: 2, intervalDays: 0.5, horizonDays: 1, bandSamples: 1 });
    } else if (info.route === "sublingual") {
      curve = E.sublingualCurve({ doseMgE2: 1, horizonDays: 1 });
    }
    warning = Array.isArray(curve && curve.warnings)
      ? curve.warnings.find(
          (item) => typeof item === "string" && item.startsWith("LOW CONFIDENCE"),
        ) || ""
      : "";
  } catch {
    warning = "";
  }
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
    days: Number.isFinite(days) && days > 0 ? days : MODEL_DEFAULTS[row.model]?.customDays || 7,
  };
}
function frequencyText(row) {
  const hours = row.timeUnit === "hours" ? Number(row.time) : Number(row.time) * 24;
  if (!Number.isFinite(hours) || hours <= 0) {
    return "";
  }
  if (Math.abs(hours - 12) < 1e-9) {
    return "Twice every 12 hours";
  }
  if (Math.abs(hours - 8) < 1e-9) {
    return "Three times a day (every 8 hours)";
  }
  if (Math.abs(hours - 24) < 1e-9) {
    return "Once a day (every 24 hours)";
  }
  if (row.timeUnit === "days" && Number(row.time) >= 1) {
    return "Every " + trimNumber(Number(row.time)) + " days";
  }
  if (hours < 24) {
    const perDay = Number((24 / hours).toFixed(2));
    return perDay + " times a day (every " + trimNumber(hours) + " hours)";
  }
  if (Math.abs(hours % 24) < 1e-9) {
    const everyDays = hours / 24;
    return everyDays === 1
      ? "Once a day (every 24 hours)"
      : "Every " + trimNumber(everyDays) + " days";
  }
  return "Every " + trimNumber(hours) + " hours";
}
function customRepeatCount(row) {
  const intervalDays = toDays(Number(row.time), row.timeUnit || "days");
  const days = Number(row.days);
  if (!(intervalDays > 0) || !(days > 0)) {
    return 0;
  }
  return Math.max(1, Math.ceil((days - 1e-9) / intervalDays));
}
function visibleSeries(result) {
  return result.series.filter(
    (s) => s.showCurve !== false || (state.showBand && s.allowBand && s.band),
  );
}

export {
  DATA,
  E,
  LIBRARY,
  $,
  PRESET_BY_ID,
  TAB_LABELS,
  ROUTE_DEFAULT,
  STEADY_COLORS,
  WINDOW_OPTIONS,
  TABS_OK,
  GROUPS,
  MODEL_SHORT,
  MODEL_CHOICES,
  MODEL_DEFAULTS,
  ROUTE_NOTICE_ORDER,
  ROUTE_NOTICE_FALLBACK,
  NOTICE_WARNING_CACHE,
  state,
  runtime,
  fmt,
  trimNumber,
  esc,
  cssVar,
  hexToRgba,
  unitFactor,
  unitLabel,
  isLegacyProjectGroup,
  tabForPreset,
  toDays,
  displayModel,
  modelOptions,
  isInjectionModel,
  noticeRouteForModel,
  presetModels,
  presetOriginTags,
  presetTagsHtml,
  engineWarningForModel,
  normalizeCustomRow,
  frequencyText,
  customRepeatCount,
  visibleSeries,
};
