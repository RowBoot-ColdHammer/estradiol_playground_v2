/*
 * Estradiol Playground v2 Unified — unified schedule dispatcher and public API.
 * Loaded last; it freezes the complete engine object.
 */
(function (root) {
  "use strict";

  const E = root.EstradiolEngine;
  const { DATA, PMOL_PER_PG, finitePositive, pickEvenly, bandFromCurves,
    metricsFromCurve, makeExpDD2, getInjectionModel, terminalTimeDays,
    injectionSteadyCurve, oralSingleDose, oralSteadyState, oralMetrics,
    sublingualSingleDose, sublingualSteadyCurve, makeTransition,
    gelSingleDoseValue, patchHourlyPoint, transdermalSteadyCurve } = E;

  /** Oral repeated-dose periodic steady-state curve with wide-draw band. */
  function oralSteadyCurve(options) {
    const dose = finitePositive("oral dose", options.doseMgE2, 15);
    const intervalDays = finitePositive("oral interval", options.intervalDays, 2);
    const horizonDays = finitePositive("window", options.horizonDays, 180);
    const stepDays = options.stepDays || 0.0625; // 1.5 h
    const n = Math.round(horizonDays / stepDays) + 1;
    const x = new Array(n);
    for (let i = 0; i < n; i++) x[i] = i * stepDays;
    const y = x.map((t) => oralSteadyState(t, dose, intervalDays, DATA.oral.point));
    const bandSamples = Math.min(400, options.bandSamples || 200, DATA.oral.wide.length);
    const picks = pickEvenly(DATA.oral.wide, bandSamples);
    const curves = picks.map((p) => Float64Array.from(x, (t) => oralSteadyState(t, dose, intervalDays, p)));
    const band = bandFromCurves(curves);
    return {
      x, y,
      band: { p05: Array.from(band.p05), p50: Array.from(band.p50), p95: Array.from(band.p95) },
      allowBand: options.allowBand !== false,
      bandSamples,
      colorVar: options.colorVar || "--ev",
      label: options.label || "oral " + dose + " mg E2",
      metrics: oralMetrics(dose, intervalDays, DATA.oral.point),
      metricsScope: "steady state",
      kind: "steady-oral",
    };
  }

  function modelRoute(modelId) {
    if (DATA.injectable.models.some((m) => m.id === modelId || m.modelKey === modelId)) return "injection";
    if (modelId === "gel" || modelId === "tw" || modelId === "ow") return "transdermal";
    if (modelId === "oral") return "oral";
    if (modelId === "sublingual") return "sublingual";
    throw new Error("Unknown model: " + modelId);
  }

  function getModelInfo(modelId) {
    if (modelRoute(modelId) === "injection") {
      const m = getInjectionModel(modelId);
      return { id: m.id, route: "injection", doseUnit: "mg ester", intervalUnits: ["days", "hours"], fixedEveryDays: null };
    }
    if (modelId === "gel") return { id: "gel", route: "transdermal", doseUnit: "mg E2", intervalUnits: ["hours", "days"], fixedEveryDays: null };
    if (modelId === "tw") return { id: "tw", route: "transdermal", doseUnit: "mcg/day", intervalUnits: ["days"], fixedEveryDays: 3.5 };
    if (modelId === "ow") return { id: "ow", route: "transdermal", doseUnit: "mcg/day", intervalUnits: ["days"], fixedEveryDays: 7 };
    if (modelId === "sublingual") return { id: "sublingual", route: "sublingual", doseUnit: "mg E2", intervalUnits: ["hours", "days"], fixedEveryDays: null };
    return { id: "oral", route: "oral", doseUnit: "mg E2", intervalUnits: ["hours", "days"], fixedEveryDays: null };
  }

  function terminalTimeForModel(modelId) {
    const route = modelRoute(modelId);
    if (route === "injection") return terminalTimeDays(modelId);
    if (modelId === "gel") {
      const p = DATA.transdermal.point.gel;
      return 5 * Math.LN2 * (1 / p[1] + 1 / p[2] + 1 / p[3]) / 24;
    }
    if (modelId === "tw" || modelId === "ow") {
      const p = DATA.transdermal.point[modelId];
      return 5 * Math.LN2 * (1 / p[1] + 1 / p[2] + 1 / p[3]);
    }
    if (modelId === "sublingual") {
      return 5 * Math.LN2 / DATA.sublingual.point.ke / 24;
    }
    const ke = DATA.oral.point[3];
    return 5 * Math.LN2 / ke / 24;
  }

  function intervalDaysFrom(every, unit) {
    return unit === "hours" ? every / 24 : every;
  }

  /** One repeated-dose table row → steady-state series via v2 model. */
  function repeatedCurve(options) {
    const info = getModelInfo(options.modelId);
    const intervalDays = intervalDaysFrom(finitePositive("every", options.every, 24 * 365), options.everyUnit || "days");
    if (info.fixedEveryDays !== null && Math.abs(intervalDays - info.fixedEveryDays) > 1e-9) {
      throw new Error("This patch model requires every = " + info.fixedEveryDays + " days");
    }
    const common = {
      horizonDays: options.horizonDays, bandSamples: options.bandSamples,
      colorVar: options.colorVar, allowBand: options.allowBand !== false, label: options.label,
    };
    if (info.route === "injection") {
      return injectionSteadyCurve({ ...common, modelId: info.id, doseMg: options.dose, intervalDays });
    }
    if (info.route === "transdermal") {
      return transdermalSteadyCurve({ ...common, kind: info.id, dose: options.dose, intervalDays });
    }
    if (info.route === "sublingual") {
      return sublingualSteadyCurve({ ...common, doseMgE2: options.dose, intervalDays });
    }
    return oralSteadyCurve({ ...common, doseMgE2: options.dose, intervalDays });
  }

  function addPatchEventContribution(y, paramsHour, dose, timeDays, stepHours) {
    const W = paramsHour.wearDays;
    const n = y.length;
    const tr = makeTransition(paramsHour.p, stepHours);
    const start = Math.round(timeDays * 24 / stepHours);
    const rem = Math.round((timeDays + W) * 24 / stepHours);
    let x1 = 0, x2 = 0, x3 = 0;
    for (let i = Math.max(0, start); i < n; i++) {
      if (i === rem) x1 = 0;
      if (i === start) x1 += dose;
      y[i] += tr.d * x3;
      const n3 = x3 * tr.e3 + x2 * tr.A23 + x1 * tr.A13;
      const n2 = x2 * tr.e2 + x1 * tr.A12;
      x1 *= tr.e1; x2 = n2; x3 = n3;
    }
  }

  function modelCurveParams(modelId, sampleIndex) {
    const route = modelRoute(modelId);
    if (route === "injection") {
      const m = getInjectionModel(modelId);
      return sampleIndex < 0 ? m.params : m.samples[sampleIndex % m.samples.length];
    }
    if (modelId === "gel") return sampleIndex < 0 ? DATA.transdermal.point.gel : DATA.transdermal.wide.gel[sampleIndex % DATA.transdermal.wide.gel.length];
    if (modelId === "tw" || modelId === "ow") {
      if (sampleIndex < 0) return patchHourlyPoint(modelId);
      const wide = DATA.transdermal.wide[modelId];
      return wide[sampleIndex % wide.length];
    }
    if (modelId === "sublingual") {
      if (sampleIndex < 0) return DATA.sublingual.point;
      const sl = DATA.sublingual.scenarios;
      return sl[sampleIndex % sl.length];
    }
    if (sampleIndex < 0) return DATA.oral.point;
    return DATA.oral.wide[sampleIndex % DATA.oral.wide.length];
  }

  /**
   * A finite custom schedule mixing any supported models. Each event is
   * {modelId, dose, timeDays}. Linear superposition is exact for these models;
   * patches contribute their bolus-then-removal curve individually.
   */
  function scheduleCurve(options) {
    const events = options.events;
    if (!Array.isArray(events) || !events.length) throw new Error("A custom schedule needs at least one dose");
    const horizonDays = finitePositive("window", options.horizonDays, 3000);
    const stepDays = options.stepDays || 0.125;
    const stepHours = stepDays * 24;
    const n = Math.round(horizonDays / stepDays) + 1;
    const x = new Array(n);
    for (let i = 0; i < n; i++) x[i] = i * stepDays;
    const clean = events.map((e) => ({
      modelId: e.modelId, route: modelRoute(e.modelId),
      dose: finitePositive("dose", e.dose, 500), timeDays: Number(e.timeDays),
    }));
    if (clean.some((e) => !Number.isFinite(e.timeDays) || e.timeDays < 0)) throw new Error("Custom dose times must be non-negative finite days");
    clean.sort((a, b) => a.timeDays - b.timeDays);
    const usesSublingual = clean.some((e) => e.route === "sublingual");
    function renderForSample(si) {
      const y = new Float64Array(n);
      for (const ev of clean) {
        const p = modelCurveParams(ev.modelId, si);
        if (ev.route === "injection") {
          const dd2 = makeExpDD2(p[1], p[2], p[3]);
          const start = Math.ceil(ev.timeDays / stepDays - 1e-12);
          for (let i = start; i < n; i++) {
            const age = x[i] - ev.timeDays;
            if (age > 0) y[i] += ev.dose * p[0] * p[1] * p[2] * dd2(age);
          }
        } else if (ev.route === "oral") {
          for (let i = 0; i < n; i++) {
            const age = x[i] - ev.timeDays;
            if (age > 0) y[i] += oralSingleDose(age, ev.dose, p);
          }
        } else if (ev.route === "sublingual") {
          for (let i = 0; i < n; i++) {
            const age = x[i] - ev.timeDays;
            if (age > 0) y[i] += sublingualSingleDose(age, ev.dose, p);
          }
        } else if (ev.modelId === "gel") {
          for (let i = 0; i < n; i++) {
            const age = x[i] - ev.timeDays;
            if (age > 0) y[i] += gelSingleDoseValue(age, ev.dose, p);
          }
        } else {
          addPatchEventContribution(y, { p, wearDays: ev.modelId === "tw" ? 3.5 : 7 }, ev.dose, ev.timeDays, stepHours);
        }
      }
      return y;
    }
    const y = Array.from(renderForSample(-1));
    const bandSamples = Math.min(options.bandSamples || 96, usesSublingual ? DATA.sublingual.scenarios.length : 313);
    const curves = [];
    for (let si = 0; si < bandSamples; si++) curves.push(renderForSample(si));
    const band = bandFromCurves(curves);
    const metrics = metricsFromCurve(x, y, horizonDays, horizonDays);
    metrics.peak = Math.max(...y);
    metrics.trough = Math.min(...y);
    return {
      x, y,
      band: { p05: Array.from(band.p05), p50: Array.from(band.p50), p95: Array.from(band.p95) },
      allowBand: options.allowBand !== false,
      bandSamples,
      colorVar: options.colorVar || "--ev",
      label: options.label || "Custom schedule",
      metrics,
      metricsScope: "window",
      kind: "custom-schedule",
    };
  }

  function convert(value, unit) {
    if (unit === "pmol/L") return value * PMOL_PER_PG;
    return value;
  }
  Object.assign(E, {
    oralSteadyCurve, modelRoute, getModelInfo, terminalTimeForModel, intervalDaysFrom,
    repeatedCurve, addPatchEventContribution, modelCurveParams, scheduleCurve, convert,
  });

  root.EstradiolEngine = Object.freeze({
    PMOL_PER_PG: E.PMOL_PER_PG,
    makeExpDD2: E.makeExpDD2,
    getInjectionModel: E.getInjectionModel,
    terminalTimeDays: E.terminalTimeDays,
    injectionValue: E.injectionValue,
    injectionSteadyValue: E.injectionSteadyValue,
    injectionSteadyCurve: E.injectionSteadyCurve,
    injectionScheduleCurve: E.injectionScheduleCurve,
    injectionCurve: E.injectionCurve,
    oralAUCInf: E.oralAUCInf,
    oralSingleDose: E.oralSingleDose,
    oralRepeated: E.oralRepeated,
    oralSteadyState: E.oralSteadyState,
    oralMetrics: E.oralMetrics,
    oralCurve: E.oralCurve,
    oralSteadyCurve: E.oralSteadyCurve,
    sublingualSingleDose: E.sublingualSingleDose,
    sublingualSteadyState: E.sublingualSteadyState,
    sublingualRepeated: E.sublingualRepeated,
    sublingualMetrics: E.sublingualMetrics,
    sublingualCurve: E.sublingualCurve,
    sublingualSteadyCurve: E.sublingualSteadyCurve,
    transdermalCurve: E.transdermalCurve,
    transdermalSteadyCurve: E.transdermalSteadyCurve,
    gelSingleDoseValue: E.gelSingleDoseValue,
    gelSteadyValue: E.gelSteadyValue,
    repeatedCurve: E.repeatedCurve,
    scheduleCurve: E.scheduleCurve,
    modelRoute: E.modelRoute,
    getModelInfo: E.getModelInfo,
    terminalTimeForModel: E.terminalTimeForModel,
    convert: E.convert,
    _DATA: E.DATA,
  });
})(typeof globalThis !== "undefined" ? globalThis : window);
