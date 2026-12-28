/*
 * Estradiol Playground v2 Unified — injection route engine.
 * Loaded after engine.js and before engine-transdermal.js.
 */
(function (root) {
  "use strict";

  const E = root.EstradiolEngine;
  const { DATA, CONFIDENCE, finitePositive, pickEvenly, bandFromCurves, metricsFromCurve } = E;

  /* ------------------------------------------------------------------ */
  /* Injection — three-compartment IM ester model                       */
  /* ------------------------------------------------------------------ */

  /**
   * Limit-safe second divided difference of exp(-k t) at k1,k2,k3.
   * Mirrors the v2 equal-rate fix (no near-equality nudge of parameters).
   */
  function makeExpDD2(k1, k2, k3) {
    const rates = [k1, k2, k3].slice().sort((x, y) => x - y);
    const a = rates[0], b = rates[1], c = rates[2];
    const scale = Math.max(Math.abs(a), Math.abs(b), Math.abs(c), 1e-300);
    const tol = 1e-8 * scale;
    if (c - a <= tol) {
      const m = (a + b + c) / 3;
      return (t) => 0.5 * t * t * Math.exp(-m * t);
    }
    if (b - a <= tol) {
      const m = (a + b) / 2;
      return (t) => {
        const fm = Math.exp(-m * t), fc = Math.exp(-c * t), df = -t * fm;
        return (df - (fm - fc) / (m - c)) / (m - c);
      };
    }
    if (c - b <= tol) {
      const m = (b + c) / 2;
      return (t) => {
        const fm = Math.exp(-m * t), fa = Math.exp(-a * t), df = -t * fm;
        return (df - (fm - fa) / (m - a)) / (m - a);
      };
    }
    const A = 1 / ((a - b) * (a - c));
    const B = 1 / ((b - a) * (b - c));
    const C = 1 / ((c - a) * (c - b));
    return (t) => A * Math.exp(-a * t) + B * Math.exp(-b * t) + C * Math.exp(-c * t);
  }

  function injectionValue(tDays, doseMg, intervalDays, params, dd2) {
    if (tDays < 0) return 0;
    const [d, k1, k2, k3] = params;
    const lastDose = Math.floor(tDays / intervalDays + 1e-12);
    let sum = 0;
    for (let j = 0; j <= lastDose; j++) {
      const z = tDays - j * intervalDays;
      if (z > 0) sum += dd2(z);
    }
    return doseMg * d * k1 * k2 * sum;
  }

  function getInjectionModel(modelId) {
    const model = DATA.injectable.models.find((m) => m.id === modelId || m.modelKey === modelId);
    if (!model) throw new Error("Unknown injectable model: " + modelId);
    return model;
  }

  /** Original three-compartment terminal-time rule used for auto windows. */
  function terminalTimeDays(modelId) {
    const p = getInjectionModel(modelId).params;
    return 5 * Math.log(2) * (1 / p[1] + 1 / p[2] + 1 / p[3]);
  }

  function nearbyRates(rates) {
    const r = rates.slice().sort((a, b) => a - b);
    return r[2] - r[0] <= 1e-8 * Math.max(Math.abs(r[2]), 1e-300);
  }

  /**
   * Closed-form periodic steady state for equal repeated injection doses.
   * Near equal rates use the stable infinite-tail sum instead of unstable
   * divided differences, then the normal form. Same model as v2 injection.
   */
  function injectionSteadyValue(tDays, doseMg, intervalDays, params) {
    const d = params[0], k1 = params[1], k2 = params[2], k3 = params[3];
    const T = intervalDays;
    const tm = ((tDays % T) + T) % T;
    if (nearbyRates([k1, k2, k3])) {
      const dd2 = makeExpDD2(k1, k2, k3);
      const kmin = Math.min(k1, k2, k3);
      const cycles = Math.min(5000, Math.ceil(35 / Math.max(kmin * T, 1e-12)));
      let sum = 0;
      for (let n = 0; n < cycles; n++) sum += dd2(tm + n * T);
      return doseMg * d * k1 * k2 * sum;
    }
    const e1 = Math.exp(-k1 * tm) / (1 - Math.exp(-k1 * T));
    const e2 = Math.exp(-k2 * tm) / (1 - Math.exp(-k2 * T));
    const e3 = Math.exp(-k3 * tm) / (1 - Math.exp(-k3 * T));
    return doseMg * d * k1 * k2 * (
      e1 / ((k1 - k2) * (k1 - k3))
      - e2 / ((k1 - k2) * (k2 - k3))
      + e3 / ((k1 - k3) * (k2 - k3))
    );
  }

  /**
   * Infinite repeated-dose injection curve (legacy steady-state preset) using
   * the corrected v2 model parameters and posterior draws.
   */
  function injectionSteadyCurve(options) {
    const model = getInjectionModel(options.modelId);
    const doseMg = finitePositive("injection dose", options.doseMg, 120);
    const intervalDays = finitePositive("injection interval", options.intervalDays, 180);
    const horizonDays = finitePositive("window", options.horizonDays, 2000);
    const stepDays = options.stepDays || 1 / 24;
    const n = Math.round(horizonDays / stepDays) + 1;
    const x = new Array(n);
    for (let i = 0; i < n; i++) x[i] = i * stepDays;
    const y = x.map((t) => injectionSteadyValue(t, doseMg, intervalDays, model.params));
    const bandSamples = Math.min(model.samples.length, options.bandSamples || 96);
    const picks = pickEvenly(model.samples, bandSamples);
    const curves = picks.map((p) => Float64Array.from(x, (t) => injectionSteadyValue(t, doseMg, intervalDays, p)));
    const band = bandFromCurves(curves);
    return {
      x, y,
      band: { p05: Array.from(band.p05), p50: Array.from(band.p50), p95: Array.from(band.p95) },
      allowBand: options.allowBand !== false,
      bandSamples,
      colorVar: options.colorVar || model.colorVar || "--ev",
      label: options.label || (model.id + " " + doseMg + " mg every " + intervalDays + " d"),
      metrics: metricsFromCurve(x, y, intervalDays, horizonDays),
      metricsScope: "last cycle",
      kind: "steady-injection",
    };
  }

  /**
   * Finite arbitrary injection schedule, summed with the same v2 model as the
   * single-preset injection calculator. doses: [{modelId, doseMg, timeDays}].
   */
  function injectionScheduleCurve(options) {
    const doses = options.doses;
    if (!Array.isArray(doses) || !doses.length) throw new Error("A custom schedule needs at least one dose");
    const horizonDays = finitePositive("window", options.horizonDays, 3000);
    const stepDays = options.stepDays || 0.125;
    const n = Math.round(horizonDays / stepDays) + 1;
    const x = new Array(n);
    for (let i = 0; i < n; i++) x[i] = i * stepDays;
    const clean = doses.map((d) => ({
      model: getInjectionModel(d.modelId),
      doseMg: finitePositive("dose", d.doseMg, 500),
      timeDays: Number(d.timeDays),
    }));
    if (clean.some((d) => !Number.isFinite(d.timeDays) || d.timeDays < 0)) {
      throw new Error("Custom dose times must be finite and non-negative");
    }
    clean.sort((a, b) => a.timeDays - b.timeDays);
    const pointDD = new Map();
    for (const d of clean) {
      if (!pointDD.has(d.model.id)) {
        const p = d.model.params;
        pointDD.set(d.model.id, makeExpDD2(p[1], p[2], p[3]));
      }
    }
    const y = x.map((t) => {
      let total = 0;
      for (const d of clean) {
        const age = t - d.timeDays;
        if (age <= 0) continue;
        const p = d.model.params;
        total += d.doseMg * p[0] * p[1] * p[2] * pointDD.get(d.model.id)(age);
      }
      return total;
    });
    const bandSamples = Math.min(
      Math.min(...clean.map((d) => d.model.samples.length)),
      options.bandSamples || 96,
    );
    const curves = [];
    for (let si = 0; si < bandSamples; si++) {
      const dd = new Map();
      for (const d of clean) {
        if (!dd.has(d.model.id)) {
          const p = d.model.samples[si];
          dd.set(d.model.id, { p, f: makeExpDD2(p[1], p[2], p[3]) });
        }
      }
      const cy = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const t = x[i];
        let total = 0;
        for (const d of clean) {
          const age = t - d.timeDays;
          if (age <= 0) continue;
          const q = dd.get(d.model.id);
          total += d.doseMg * q.p[0] * q.p[1] * q.p[2] * q.f(age);
        }
        cy[i] = total;
      }
      curves.push(cy);
    }
    const band = bandFromCurves(curves);
    const metrics = metricsFromCurve(x, y, horizonDays, horizonDays);
    return {
      x, y,
      band: { p05: Array.from(band.p05), p50: Array.from(band.p50), p95: Array.from(band.p95) },
      allowBand: options.allowBand !== false,
      bandSamples,
      colorVar: options.colorVar || "--ev",
      label: options.label || "Custom injection schedule",
      metrics: { ...metrics, peak: Math.max(...y), trough: Math.min(...y) },
      metricsScope: "window",
      kind: "custom-injection",
    };
  }

  function injectionCurve(options) {
    const esterId = options.esterId;
    const model = DATA.injectable.models.find((m) => m.id === esterId);
    if (!model) throw new Error("Unknown injectable ester: " + esterId);
    const doseMg = finitePositive("injection dose", options.doseMg, 60);
    const intervalDays = finitePositive("injection interval", options.intervalDays, 60);
    const horizonDays = finitePositive("window", options.horizonDays, 365);
    const stepDays = options.stepDays || 0.125; // 3 hours
    const n = Math.round(horizonDays / stepDays) + 1;
    const x = new Array(n);
    for (let i = 0; i < n; i++) x[i] = i * stepDays;

    const center = new Array(n);
    const pointDD = makeExpDD2(model.params[1], model.params[2], model.params[3]);
    for (let i = 0; i < n; i++) {
      center[i] = injectionValue(
        x[i], doseMg, intervalDays,
        [model.params[0], model.params[1], model.params[2], model.params[3]], pointDD,
      );
    }
    const bandCount = Math.min(model.samples.length, options.bandSamples || model.samples.length);
    const samples = pickEvenly(model.samples, bandCount);
    const curves = new Array(samples.length);
    for (let s = 0; s < samples.length; s++) {
      const p = samples[s];
      const dd2 = makeExpDD2(p[1], p[2], p[3]);
      const y = new Float64Array(n);
      for (let i = 0; i < n; i++) y[i] = injectionValue(x[i], doseMg, intervalDays, p, dd2);
      curves[s] = y;
    }
    const band = bandFromCurves(curves);
    return {
      route: "injection",
      title: model.name + " injection",
      subtitle: doseMg + " mg ester every " + intervalDays + " days · " + horizonDays + "-day window",
      x,
      y: center,
      band: { p05: Array.from(band.p05), p50: Array.from(band.p50), p95: Array.from(band.p95) },
      metrics: metricsFromCurve(x, center, intervalDays, horizonDays),
      metricUnit: "pg/mL",
      lineColorVar: model.colorVar || "--" + esterId.toLowerCase(),
      bandSamples: bandCount,
      modelNote: "Three-compartment first-order ester-to-E2 model; each dose contributes a single-dose curve, summed with linear superposition.",
      warnings: [
        "LOW CONFIDENCE · PROVENANCE UNVERIFIED: fitted ester parameters come from the estrannaise.js snapshot; primary human-data recovery is incomplete.",
        "Output is exogenous serum E2 above zero; no endogenous baseline or between-person variability.",
        "The shaded band is parameter uncertainty across " + bandCount + " posterior draws, not a prediction interval. The high-dose/high-ester region is an extrapolation."
      ],
      meta: {
        confidence: CONFIDENCE,
        esterId,
        doseMg,
        intervalDays,
        horizonDays,
        regimenKind: "injection",
        regimenKey: esterId + " im",
      },
    };
  }

  Object.assign(E, {
    makeExpDD2, injectionValue, getInjectionModel, terminalTimeDays, nearbyRates,
    injectionSteadyValue, injectionSteadyCurve, injectionScheduleCurve, injectionCurve,
  });
})(typeof globalThis !== "undefined" ? globalThis : window);
