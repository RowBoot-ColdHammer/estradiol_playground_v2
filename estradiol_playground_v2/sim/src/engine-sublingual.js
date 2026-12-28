/*
 * Estradiol Playground v2 Unified — exploratory sublingual route engine.
 */
(function (root) {
  "use strict";

  const E = root.EstradiolEngine;
  const { DATA, CONFIDENCE, finitePositive, bandFromCurves, metricsFromCurve } = E;

  /* ------------------------------------------------------------------ */
  /* Sublingual — exploratory Bateman anchor model (LOW CONFIDENCE)      */
  /* ------------------------------------------------------------------ */

  function sublingualParams(params) {
    if (Array.isArray(params)) return { S: params[0], ka: params[1], ke: params[2] };
    return params;
  }

  function sublingualSingleDose(tDays, doseMgE2, params) {
    if (!(doseMgE2 > 0) || tDays < 0) return 0;
    const p = sublingualParams(params);
    const t = tDays * 24;
    return doseMgE2 * p.S * (Math.exp(-p.ke * t) - Math.exp(-p.ka * t));
  }

  function sublingualSteadyState(tDays, doseMgE2, intervalDays, params) {
    if (!(doseMgE2 > 0) || !(intervalDays > 0)) return 0;
    const p = sublingualParams(params);
    const tauH = intervalDays * 24;
    let t = (tDays * 24) % tauH;
    if (t < 0) t += tauH;
    return doseMgE2 * p.S * (
      Math.exp(-p.ke * t) / (1 - Math.exp(-p.ke * tauH))
      - Math.exp(-p.ka * t) / (1 - Math.exp(-p.ka * tauH))
    );
  }

  function sublingualRepeated(tDays, doseMgE2, intervalDays, params) {
    if (!(doseMgE2 > 0) || !(intervalDays > 0) || tDays < 0) return 0;
    const maxDose = Math.floor(tDays / intervalDays + 1e-12);
    let sum = 0;
    for (let j = 0; j <= maxDose; j++) sum += sublingualSingleDose(tDays - j * intervalDays, doseMgE2, params);
    return sum;
  }

  function sublingualMetrics(doseMgE2, intervalDays, params) {
    const p = sublingualParams(params);
    const tauH = intervalDays * 24;
    const stepH = 0.25;
    const n = Math.max(1, Math.round(tauH / stepH));
    let peak = -Infinity, trough = Infinity, peakH = 0, area = 0;
    let prev = sublingualSteadyState(0, doseMgE2, intervalDays, p);
    const first = prev;
    for (let i = 0; i <= n; i++) {
      const tH = (i * tauH) / n;
      const v = sublingualSteadyState(tH / 24, doseMgE2, intervalDays, p);
      if (v > peak) { peak = v; peakH = tH; }
      if (v < trough) trough = v;
      if (i > 0) area += 0.5 * (prev + v) * (tauH / n);
      prev = v;
    }
    return {
      peak, trough, average: area / tauH, end: first,
      peakTimeDays: peakH / 24, troughTimeDays: 0,
      cycleStartDays: 0, cycleDays: intervalDays,
    };
  }

  const SUBLINGUAL_WARNINGS = [
    "LOW CONFIDENCE · EXPLORATORY: sublingual model anchored to one small single-dose study (Doll 2022; accepted rows are abstract-only; n=10).",
    "Repeated-dose/steady-state sublingual views are experimental linear superpositions; no dense repeated-dose sublingual PK exists (W3-GAP-05, D3-GAP-006).",
    "The sublingual 5–95% band is a 52-point anchor assumption-sensitivity envelope, not a confidence interval or a posterior range.",
    "No absolute bioavailability, volume or clearance is identified. Output is exogenous E2 above zero. Not medical advice or a dosing tool.",
    "The flagged registry AUC 74.0883 mg*h/L (W3-SL-003) is unusable and is not used.",
  ];

  function sublingualBandCurves(x, evaluate) {
    const scenarios = DATA.sublingual.scenarios;
    const curves = new Array(scenarios.length);
    for (let s = 0; s < scenarios.length; s++) {
      const p = scenarios[s];
      const y = new Float64Array(x.length);
      for (let i = 0; i < x.length; i++) y[i] = evaluate(x[i], p);
      curves[s] = y;
    }
    return curves;
  }

  function sublingualCurve(options) {
    const dose = finitePositive("sublingual dose", options.doseMgE2 === undefined ? options.dose : options.doseMgE2, 15);
    const horizonDays = finitePositive("window", options.horizonDays, 180);
    const stepDays = options.stepDays || (0.25 / 24);
    const n = Math.round(horizonDays / stepDays) + 1;
    const x = new Array(n);
    for (let i = 0; i < n; i++) x[i] = i * stepDays;
    const point = DATA.sublingual.point;
    const y = x.map((t) => sublingualSingleDose(t, dose, point));
    const curves = sublingualBandCurves(x, (t, p) => sublingualSingleDose(t, dose, p));
    const band = bandFromCurves(curves);
    return {
      route: "sublingual",
      title: "Sublingual estradiol — exploratory Bateman anchor model",
      subtitle: dose + " mg E2 single dose · " + horizonDays + "-day window · LOW CONFIDENCE",
      x, y,
      band: { p05: Array.from(band.p05), p50: Array.from(band.p50), p95: Array.from(band.p95) },
      metrics: metricsFromCurve(x, y, horizonDays, horizonDays),
      metricUnit: "pg/mL",
      lineColorVar: "--sublingual",
      bandSamples: curves.length,
      modelNote: "Exploratory one-compartment Bateman model C(t)=D*S*(exp(-ke t)-exp(-ka t)); S anchored to Doll 2022 Cmax 144 pg/mL at Tmax 1 h and AUC0-8 ratio 1.8 vs the v2 oral prediction. Repeated-dose views are experimental superpositions.",
      warnings: SUBLINGUAL_WARNINGS.slice(),
      meta: {
        confidence: CONFIDENCE, doseMgE2: dose, horizonDays,
        regimenKind: "sublingual", regimenKey: "sublingual exploratory [LOW CONFIDENCE]",
      },
    };
  }

  function sublingualSteadyCurve(options) {
    const dose = finitePositive("sublingual dose", options.doseMgE2, 15);
    const intervalDays = finitePositive("sublingual interval", options.intervalDays, 2);
    const horizonDays = finitePositive("window", options.horizonDays, 180);
    const stepDays = options.stepDays || (0.25 / 24);
    const n = Math.round(horizonDays / stepDays) + 1;
    const x = new Array(n);
    for (let i = 0; i < n; i++) x[i] = i * stepDays;
    const point = DATA.sublingual.point;
    const y = x.map((t) => sublingualSteadyState(t, dose, intervalDays, point));
    const curves = sublingualBandCurves(x, (t, p) => sublingualSteadyState(t, dose, intervalDays, p));
    const band = bandFromCurves(curves);
    return {
      x, y,
      band: { p05: Array.from(band.p05), p50: Array.from(band.p50), p95: Array.from(band.p95) },
      allowBand: options.allowBand !== false,
      bandSamples: curves.length,
      colorVar: options.colorVar || "--sublingual",
      label: options.label || ("sublingual " + dose + " mg E2 q" + (intervalDays * 24) + " h (experimental)"),
      metrics: sublingualMetrics(dose, intervalDays, point),
      metricsScope: "steady state",
      kind: "steady-sublingual",
    };
  }

  Object.assign(E, {
    sublingualParams, sublingualSingleDose, sublingualSteadyState, sublingualRepeated,
    sublingualMetrics, SUBLINGUAL_WARNINGS, sublingualBandCurves, sublingualCurve,
    sublingualSteadyCurve,
  });
})(typeof globalThis !== "undefined" ? globalThis : window);
