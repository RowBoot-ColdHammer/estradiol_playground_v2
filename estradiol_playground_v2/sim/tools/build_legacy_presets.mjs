#!/usr/bin/env node
/**
 * Convert every old preset definition to the unified v2 preset format.
 *
 * - Estrannaise.js presets: copied from its MIT-licensed src/presets.js.
 * - Old washout presets: ported from estradiol_v2_2026 washout template.
 * - New v2 route presets are included in the same normalized library.
 *
 * ONLY old inputs are converted. No old outputs/PK code are used at runtime.
 * The original old-format JSON remains in ./src/assets/legacy/estrannaise.js/src/presets.js;
 * it is not embedded in the generated file.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const tools = path.dirname(fileURLToPath(import.meta.url));
const source =
  process.argv[2] || path.resolve(tools, "../src/assets/legacy/estrannaise.js/src/presets.js");
const { Presets } = await import(pathToFileURL(source));
const destination = path.resolve(tools, "../src/assets/preset-library.js");

const MODEL_MAP = {
  "EB im": "EB",
  "EV im": "EV",
  "EEn im": "EEn",
  "EC im": "EC",
  "EUn im": "EUn",
  "EUn casubq": "EUn casubq",
  "patch tw": "tw",
  "patch ow": "ow",
};
const model = (name) => {
  if (!MODEL_MAP[name]) {
    throw new Error("Unmapped old model: " + name);
  }
  return MODEL_MAP[name];
};

const library = [];

// Estrannaise.js presets → new table-oriented format.
for (const [id, p] of Object.entries(Presets)) {
  if (id.startsWith("_")) {
    continue;
  }
  library.push({
    id,
    group: "estrannaise",
    source: "estrannaise.js src/presets.js (MIT; Copyright (c) 2025 alix)",
    label: p.label || id,
    detail: null,
    hidden: p.hidden === true,
    disabled: p.disabled === true,
    showMenstrual: p.menstrualCycle === true,
    showTargetRange: p.targetRange === true,
    units: p.units || null,
    fudgeFactor: p.fudgeFactor === undefined ? null : p.fudgeFactor,
    windowDays: null,
    repeatedDoses: (p.steadystates?.entries || []).map((e) => ({
      model: model(e.model),
      dose: Number(e.dose),
      every: Number(e.time),
      everyUnit: "days",
      showCurve: e.curveVisible === true,
      showBand: e.uncertaintyVisible === true,
    })),
    customDoses: {
      showCurve: p.customdoses?.curveVisible === true,
      showBand: p.customdoses?.uncertaintyVisible === true,
      timeMode: p.customdoses?.daysAsIntervals === true ? "intervals" : "absolute",
      entries: (p.customdoses?.entries || []).map((e) => {
        const mapped = model(e.model);
        const row = {
          model: mapped,
          dose: Number(e.dose),
          time: Number(e.time),
          timeUnit: "days",
        };
        // Non-injection custom rows repeat for a stated duration. The one
        // historical hidden-default patch row gets the default 7-day duration;
        // all visible old custom presets use injections only.
        if (!["EB", "EV", "EEn", "EC", "EUn", "EUn casubq"].includes(mapped)) {
          row.days = 7;
        }
        return row;
      }),
    },
  });
}

// Old washout presets → normalized finite absolute-day custom schedule.
for (const [id, label, segments] of [
  ["washout-single", "EV: one course", [{ id: "EV", dose: 6, interval: 7, start: 0, end: 49 }]],
  [
    "washout-switch-ec",
    "EV → EC switch",
    [
      { id: "EV", dose: 6, interval: 7, start: 0, end: 49 },
      { id: "EC", dose: 6, interval: 7, start: 56, end: 105 },
    ],
  ],
  [
    "washout-switch-een",
    "EV → EEn switch",
    [
      { id: "EV", dose: 6, interval: 7, start: 0, end: 49 },
      { id: "EEn", dose: 6, interval: 7, start: 56, end: 105 },
    ],
  ],
]) {
  const entries = [];
  for (const seg of segments) {
    for (let day = seg.start; day <= seg.end + 1e-9; day += seg.interval) {
      entries.push({ model: seg.id, dose: seg.dose, time: day, timeUnit: "days" });
    }
  }
  library.push({
    id,
    group: "old-washout",
    source: "old washout calculator template",
    label,
    detail: "Old washout preset · finite course · +240-day follow-up",
    disabled: false,
    hidden: false,
    showMenstrual: false,
    windowDays: null,
    followupDays: 240,
    repeatedDoses: [],
    customDoses: { showCurve: true, showBand: true, timeMode: "absolute", entries },
  });
}

// New v2 route presets, expressed in the same table-oriented format.
const repeated = (modelId, dose, every, everyUnit, showBand = true, showCurve = true) => ({
  model: modelId,
  dose,
  every,
  everyUnit,
  showCurve,
  showBand,
});

const custom = { showCurve: true, showBand: true, timeMode: "absolute", entries: [] };
const appended = [
  {
    id: "ev-4-weekly",
    group: "injection",
    label: "EV 4 mg weekly",
    detail: "Estradiol valerate · 4 mg every 7 days",
    windowDays: 112,
    repeatedDoses: [repeated("EV", 4, 7, "days")],
    customDoses: custom,
  },
  {
    id: "ev-6-weekly",
    group: "injection",
    label: "EV 6 mg weekly",
    detail: "Estradiol valerate · 6 mg every 7 days",
    windowDays: 112,
    repeatedDoses: [repeated("EV", 6, 7, "days")],
    customDoses: custom,
  },
  {
    id: "ev-8-weekly",
    group: "injection",
    label: "EV 8 mg weekly",
    detail: "Estradiol valerate · 8 mg every 7 days",
    windowDays: 112,
    repeatedDoses: [repeated("EV", 8, 7, "days")],
    customDoses: custom,
  },
  {
    id: "gel_1pump_midday",
    group: "transdermal",
    label: "Gel 1 pump daily",
    detail: "0.75 mg E2 per application · once daily (every 24 h)",
    windowDays: 56,
    repeatedDoses: [repeated("gel", 0.75, 24, "hours")],
    customDoses: custom,
  },
  {
    id: "gel_2pump_morning_night",
    group: "transdermal",
    label: "Gel 2 pumps daily",
    detail: "0.75 mg E2 per application · twice daily (every 12 h)",
    windowDays: 56,
    repeatedDoses: [repeated("gel", 0.75, 12, "hours")],
    customDoses: custom,
  },
  {
    id: "patch_tw_50",
    group: "transdermal",
    label: "Patch twice weekly · 50",
    detail: "50 mcg/day · wear/change every 3.5 days",
    windowDays: 56,
    repeatedDoses: [repeated("tw", 50, 3.5, "days")],
    customDoses: custom,
  },
  {
    id: "patch_ow_50",
    group: "transdermal",
    label: "Patch once weekly · 50",
    detail: "50 mcg/day · wear/change every 7 days",
    windowDays: 56,
    repeatedDoses: [repeated("ow", 50, 7, "days")],
    customDoses: custom,
  },
  {
    id: "patch_tw_100",
    group: "transdermal",
    label: "Patch twice weekly · 100",
    detail: "100 mcg/day total · wear/change every 3.5 days",
    windowDays: 56,
    repeatedDoses: [repeated("tw", 100, 3.5, "days")],
    customDoses: custom,
  },
  {
    id: "patch_ow_100",
    group: "transdermal",
    label: "Patch once weekly · 100",
    detail: "100 mcg/day total · wear/change every 7 days",
    windowDays: 56,
    repeatedDoses: [repeated("ow", 100, 7, "days")],
    customDoses: custom,
  },
  {
    id: "4mg_2x2",
    group: "oral",
    label: "Oral 4 mg/day",
    detail: "2 mg E2 every 12 h · 4 mg/day",
    windowDays: 30,
    repeatedDoses: [repeated("oral", 2, 12, "hours")],
    customDoses: custom,
  },
  {
    id: "6mg_3x2",
    group: "oral",
    label: "Oral 6 mg/day",
    detail: "2 mg E2 every 8 h · 6 mg/day (evenly spaced)",
    windowDays: 30,
    repeatedDoses: [repeated("oral", 2, 8, "hours")],
    customDoses: custom,
  },
  {
    id: "8mg_2x4",
    group: "oral",
    label: "Oral 8 mg/day",
    detail: "4 mg E2 every 12 h · 8 mg/day",
    windowDays: 30,
    repeatedDoses: [repeated("oral", 4, 12, "hours")],
    customDoses: custom,
  },
  // Exploratory sublingual route (frozen Stage 4 four-route package). Only the
  // 1 mg single-dose scenario is an evidence-anchored exploratory curve; all
  // repeated-dose views are labelled experimental assumptions.
  {
    id: "sl_1mg_single",
    group: "sublingual",
    label: "Sublingual 1 mg single dose (exploratory)",
    detail: "1 mg E2 single dose · Doll 2022 Cmax/Tmax/AUC-ratio anchor · LOW CONFIDENCE",
    windowDays: 1,
    repeatedDoses: [],
    customDoses: {
      showCurve: true,
      showBand: true,
      timeMode: "absolute",
      entries: [{ model: "sublingual", dose: 1, time: 24, timeUnit: "hours", days: 1 }],
    },
  },
  {
    id: "sl_1mg_q24",
    group: "sublingual",
    label: "Sublingual 1 mg every 24 h (experimental)",
    detail: "Experimental repeated-dose superposition · not a validated steady state",
    windowDays: 2,
    repeatedDoses: [repeated("sublingual", 1, 24, "hours")],
    customDoses: custom,
  },
  {
    id: "sl_1mg_q12",
    group: "sublingual",
    label: "Sublingual 1 mg every 12 h (experimental)",
    detail: "Experimental repeated-dose superposition · not a validated steady state",
    windowDays: 2,
    repeatedDoses: [repeated("sublingual", 1, 12, "hours")],
    customDoses: custom,
  },
  {
    id: "sl_0_5mg_single",
    group: "sublingual",
    label: "Sublingual 0.5 mg single dose (assumption)",
    detail: "Linear 0.5x scaling of the 1 mg exploratory anchor · not measured",
    windowDays: 1,
    repeatedDoses: [],
    customDoses: {
      showCurve: true,
      showBand: true,
      timeMode: "absolute",
      entries: [{ model: "sublingual", dose: 0.5, time: 24, timeUnit: "hours", days: 1 }],
    },
  },
  // One-click four-route example for the Superimposition tab. Simulation
  // example only; not a recommended combined regimen.
  {
    id: "superimposition-four-routes",
    group: "superimposition",
    label: "Four routes on one axis (simulation example)",
    detail:
      "EV 6 mg weekly · gel 0.75 mg daily · patch tw 50 mcg/day · oral 2 mg q12h · sublingual 1 mg q12h (experimental)",
    windowDays: 56,
    repeatedDoses: [
      repeated("EV", 6, 7, "days"),
      repeated("gel", 0.75, 24, "hours"),
      repeated("tw", 50, 3.5, "days"),
      repeated("oral", 2, 12, "hours"),
      repeated("sublingual", 1, 12, "hours"),
    ],
    customDoses: custom,
  },
];
for (const p of appended) {
  library.push({
    ...p,
    source: p.source || "new v2 route preset",
    disabled: false,
    hidden: false,
    showMenstrual: false,
    showTargetRange: false,
  });
}

const output = [
  "/*",
  " * Normalized preset library generated by sim/tools/build_legacy_presets.mjs.",
  " * Source: estrannaise.js src/presets.js (MIT; Copyright (c) 2025 alix).",
  " * Stored at sim/src/assets/legacy/estrannaise.js/src/presets.js.",
  " */",
  "",
  "/* New normalized preset format:",
  " * { model, dose, every/everyUnit, showCurve, showBand } for repeated rows;",
  " * { model, dose, time, timeUnit } for custom rows under one shared timeMode.",
  " * Model ids are unified v2 ids (EV/EB/.../gel/tw/ow/oral).",
  " */",
  "window.ESTRADIOL_PRESET_LIBRARY_V2 = " + JSON.stringify(library, null, 2) + ";",
  "",
].join("\n");
fs.writeFileSync(destination, output, "utf8");
console.log("wrote", destination, "bytes", Buffer.byteLength(output), "presets", library.length);
