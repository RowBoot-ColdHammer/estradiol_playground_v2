/*
 * Estradiol Playground v2 Unified — oral route engine.
 */
(function (root) {
  "use strict";

  const E = root.EstradiolEngine;
  const { DATA, CONFIDENCE, finitePositive, pickEvenly, bandFromCurves } = E;

  /* ------------------------------------------------------------------ */
  /* Oral — saturable one-compartment input/elimination model            */
  /* ------------------------------------------------------------------ */

  function oralAUCInf(doseMg, params) {
    const [A, K] = params;
    if (!(doseMg > 0)) return 0;
    return (A * doseMg) / (K + doseMg);
  }

  function oralBatemanShape(tDays, ka, ke) {
    if (tDays < 0) return 0;
    const t = tDays * 24;
    if (t === 0) return 0;
    const d = ka - ke;
    const scale = Math.max(Math.abs(ka), Math.abs(ke), 1e-300);
    if (Math.abs(d) <= 1e-8 * scale) {
      const k = (ka + ke) / 2;
      return k * k * t * Math.exp(-k * t);
    }
    return ka * ke * t * Math.exp(-ke * t) * (-Math.expm1(-d * t)) / (d * t);
  }

  function oralSingleDose(tDays, doseMgE2, params) {
    if (!(doseMgE2 > 0) || tDays < 0) return 0;
    return oralAUCInf(doseMgE2, params) * oralBatemanShape(tDays, params[2], params[3]);
  }

  function oralRepeated(tDays, doseMgE2, intervalDays, params) {
    if (!(doseMgE2 > 0) || !(intervalDays > 0) || tDays < 0) return 0;
    const maxDose = Math.floor(tDays / intervalDays + 1e-12);
    let sum = 0;
    for (let j = 0; j <= maxDose; j++) sum += oralSingleDose(tDays - j * intervalDays, doseMgE2, params);
    return sum;
  }

  /**
   * Periodic steady-state solution used by the corrected oral v2 model.
   * Includes the exact equal-rate limit (the derivative term missing in v1).
   */
  function oralSteadyState(tDays, doseMgE2, intervalDays, params) {
    if (!(doseMgE2 > 0) || !(intervalDays > 0)) return 0;
    const ka = params[2], ke = params[3];
    const tauH = intervalDays * 24;
    let tH = (tDays * 24) % tauH;
    if (tH < 0) tH += tauH;
    const auc = oralAUCInf(doseMgE2, params);
    const diff = ka - ke;
    const scale = Math.max(Math.abs(ka), Math.abs(ke), 1e-300);
    if (Math.abs(diff) <= 1e-8 * scale) {
      const k = (ka + ke) / 2;
      const q = Math.exp(-k * tauH);
      const e = Math.exp(-k * tH);
      const den = 1 - q;
      return auc * k * k * e * (tH / den + tauH * q / (den * den));
    }
    return auc * (ka * ke) / diff * (
      Math.exp(-ke * tH) / (1 - Math.exp(-ke * tauH))
      - Math.exp(-ka * tH) / (1 - Math.exp(-ka * tauH))
    );
  }

  function oralMetrics(doseMgE2, intervalDays, params) {
    let peak = -Infinity, trough = Infinity, peakTime = 0;
    const samples = 1600;
    for (let i = 0; i < samples; i++) {
      const t = (i / samples) * intervalDays;
      const y = oralSteadyState(t, doseMgE2, intervalDays, params);
      if (y > peak) { peak = y; peakTime = t; }
      if (y < trough) trough = y;
    }
    return {
      peak, trough,
      average: oralAUCInf(doseMgE2, params) / (intervalDays * 24),
      end: oralSteadyState(0, doseMgE2, intervalDays, params),
      peakTimeDays: peakTime,
      troughTimeDays: 0,
      cycleStartDays: 0,
      cycleDays: intervalDays,
    };
  }

  function oralCurve(options) {
    const doseMgE2 = finitePositive("oral dose", options.doseMgE2, 15);
    const intervalDays = finitePositive("oral interval", options.intervalDays, 2);
    const horizonDays = finitePositive("window", options.horizonDays, 180);
    const stepDays = options.stepDays || 0.125; // 3 h
    const n = Math.round(horizonDays / stepDays) + 1;
    const x = new Array(n);
    for (let i = 0; i < n; i++) x[i] = i * stepDays;

    const center = new Array(n);
    for (let i = 0; i < n; i++) center[i] = oralRepeated(x[i], doseMgE2, intervalDays, DATA.oral.point);
    const bandSamples = Math.min(DATA.oral.wide.length, options.bandSamples || 160);
    const samples = pickEvenly(DATA.oral.wide, bandSamples);
    const curves = new Array(samples.length);
    for (let s = 0; s < samples.length; s++) {
      const p = samples[s];
      const y = new Float64Array(n);
      for (let i = 0; i < n; i++) y[i] = oralRepeated(x[i], doseMgE2, intervalDays, p);
      curves[s] = y;
    }
    const band = bandFromCurves(curves);
    const totalDaily = doseMgE2 / intervalDays;
    return {
      route: "oral",
      title: "Oral estradiol (E2 base)",
      subtitle: doseMgE2 + " mg E2 every " + (intervalDays * 24).toFixed(1) + " h (" + totalDaily.toFixed(2) + " mg/day) · " + horizonDays + "-day window",
      x,
      y: center,
      band: { p05: Array.from(band.p05), p50: Array.from(band.p50), p95: Array.from(band.p95) },
      metrics: oralMetrics(doseMgE2, intervalDays, DATA.oral.point),
      metricUnit: "pg/mL",
      lineColorVar: "--ev",
      bandSamples: samples.length,
      modelNote: "Saturable oral E2 model: AUC∞(D)=A·D/(K+D), single-dose Bateman shape, repeated doses summed. Dose is mg E2 base, not mg estradiol valerate.",
      warnings: [
        "LOW CONFIDENCE: fitted to published summary statistics (33 observations), not individual concentration-time data.",
        "Do not extrapolate above ~10 mg E2 single dose or ~10 mg/day without checking the wide band; food and formulation effects are not modelled.",
        "The 5–95% band includes deliberately inflated parameter uncertainty plus a study/setting factor: exploratory, not a calibrated confidence interval."
      ],
      meta: {
        confidence: CONFIDENCE,
        doseMgE2,
        intervalDays,
        horizonDays,
        regimenKind: "oral",
        regimenKey: "oral E2 saturable [LOW CONFIDENCE]",
      },
    };
  }

  Object.assign(E, {
    oralAUCInf, oralBatemanShape, oralSingleDose, oralRepeated, oralSteadyState,
    oralMetrics, oralCurve,
  });
})(typeof globalThis !== "undefined" ? globalThis : window);
