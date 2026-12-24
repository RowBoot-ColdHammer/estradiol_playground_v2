/*
 * Estradiol Playground v2 Unified — calculation engine
 *
 * These are the corrected estradiol_v2_2026 models, packaged behind one
 * interface. Educational/research only; LOW CONFIDENCE; not a dosing tool.
 *
 * Units by route:
 *   injection  dose mg ester, interval days, rates per DAY
 *   transdermal gel: dose mg E2 per application, interval days, rates per HOUR
 *   transdermal patch: dose mcg/day nominal release, wear/interval from model,
 *                      rates per HOUR
 *   oral       dose mg E2 per dose, interval days, rates per HOUR
 */
(function (root) {
  "use strict";

  const DATA = root.ESTRADIOL_MODEL_DATA;
  if (!DATA) {
    throw new Error("ESTRADIOL_MODEL_DATA is missing");
  }

  const PMOL_PER_PG = 3.6713;
  const CONFIDENCE = "LOW CONFIDENCE";

  function finitePositive(name, value, upper) {
    if (!Number.isFinite(value) || value <= 0) {
      throw new Error(name + " must be a positive finite number");
    }
    if (upper !== undefined && value > upper) {
      throw new Error(name + " must be ≤ " + upper);
    }
    return value;
  }

  function quantileSorted(sorted, p) {
    if (!sorted.length) return NaN;
    const i = (sorted.length - 1) * p;
    const lo = Math.floor(i);
    const hi = Math.ceil(i);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
  }

  function pickEvenly(items, n) {
    if (n >= items.length) return Array.from(items);
    const out = new Array(n);
    for (let i = 0; i < n; i++) out[i] = items[Math.floor(i * items.length / n)];
    return out;
  }

  function bandFromCurves(curves) {
    const n = curves[0].length;
    const ns = curves.length;
    const p05 = new Float64Array(n);
    const p50 = new Float64Array(n);
    const p95 = new Float64Array(n);
    const col = new Float64Array(ns);
    for (let i = 0; i < n; i++) {
      for (let s = 0; s < ns; s++) col[s] = curves[s][i];
      col.sort();
      p05[i] = quantileSorted(col, 0.05);
      p50[i] = quantileSorted(col, 0.50);
      p95[i] = quantileSorted(col, 0.95);
    }
    return { p05, p50, p95 };
  }

  function metricsFromCurve(x, y, cycleDays, horizonDays) {
    const cycleStart = Math.max(0, horizonDays - Math.min(cycleDays, horizonDays));
    let i0 = 0;
    while (i0 + 1 < x.length && x[i0] < cycleStart - 1e-9) i0++;
    let peak = -Infinity;
    let trough = Infinity;
    let peakTime = cycleStart;
    let troughTime = cycleStart;
    for (let i = i0; i < y.length; i++) {
      if (y[i] > peak) { peak = y[i]; peakTime = x[i]; }
      if (y[i] < trough) { trough = y[i]; troughTime = x[i]; }
    }
    let auc = 0;
    for (let i = i0 + 1; i < y.length; i++) {
      auc += 0.5 * (y[i] + y[i - 1]) * (x[i] - x[i - 1]);
    }
    const duration = x[x.length - 1] - x[i0];
    return {
      peak,
      trough,
      average: duration > 0 ? auc / duration : NaN,
      end: y[y.length - 1],
      peakTimeDays: peakTime,
      troughTimeDays: troughTime,
      cycleStartDays: cycleStart,
      cycleDays: Math.min(cycleDays, horizonDays),
    };
  }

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

  /* ------------------------------------------------------------------ */
  /* Transdermal — gel 3-compartment + patch bolus-then-removal          */
  /* ------------------------------------------------------------------ */

  const TRANS_STEP_HOURS = 0.25;

  function expDD2Using(rates, t) {
    return makeExpDD2(rates[0], rates[1], rates[2])(t);
  }

  function firstExpDiff(a, b, s) {
    const diff = b - a;
    const scale = Math.max(Math.abs(a), Math.abs(b), 1e-300);
    if (Math.abs(diff) <= 1e-8 * scale) return s * Math.exp(-a * s);
    return Math.exp(-a * s) * (-Math.expm1(-diff * s)) / diff;
  }

  function makeTransition(paramsHourly, stepHours) {
    const d = paramsHourly[0], k1 = paramsHourly[1], k2 = paramsHourly[2], k3 = paramsHourly[3];
    const e1 = Math.exp(-k1 * stepHours), e2 = Math.exp(-k2 * stepHours), e3 = Math.exp(-k3 * stepHours);
    return {
      d, k1, k2, k3, e1, e2, e3,
      A12: k1 * firstExpDiff(k1, k2, stepHours),
      A23: k2 * firstExpDiff(k2, k3, stepHours),
      A13: k1 * k2 * makeExpDD2(k1, k2, k3)(stepHours),
    };
  }

  function fillScheduleCurve(transition, ev, n) {
    const y = new Float64Array(n);
    let x1 = 0, x2 = 0, x3 = 0;
    const tr = transition;
    for (let i = 0; i < n; i++) {
      if (ev.rems[i]) x1 = 0;
      if (ev.adds[i]) x1 += ev.adds[i];
      y[i] = tr.d * x3;
      const n3 = x3 * tr.e3 + x2 * tr.A23 + x1 * tr.A13;
      const n2 = x2 * tr.e2 + x1 * tr.A12;
      x1 *= tr.e1;
      x2 = n2;
      x3 = n3;
    }
    return y;
  }

  function makeTransdermalEvents(kind, dose, intervalDays, horizonDays) {
    const stepHours = TRANS_STEP_HOURS;
    const n = Math.round(horizonDays * 24 / stepHours) + 1;
    const adds = new Float64Array(n);
    const rems = new Uint8Array(n);
    const doseTimesDays = [];
    if (kind === "gel") {
      for (let t = 0; t <= horizonDays + 1e-9; t += intervalDays) {
        const idx = Math.round(t * 24 / stepHours);
        if (idx >= 0 && idx < n) {
          adds[idx] += dose;
          doseTimesDays.push(t);
        }
      }
    } else {
      const wearDays = kind === "tw" ? 3.5 : 7;
      for (let t = 0; t <= horizonDays + 1e-9; t += wearDays) {
        const idx = Math.round(t * 24 / stepHours);
        if (idx >= 0 && idx < n) {
          adds[idx] += dose;
          doseTimesDays.push(t);
        }
        const removeAt = t + wearDays;
        if (removeAt <= horizonDays + 1e-9) {
          const j = Math.round(removeAt * 24 / stepHours);
          if (j >= 0 && j < n) rems[j] = 1;
        }
      }
    }
    return { n, adds, rems, doseTimesDays };
  }

  function transdermalCurve(options) {
    const kind = options.kind;
    if (!["gel", "tw", "ow"].includes(kind)) throw new Error("Unknown transdermal model: " + kind);
    const dose = finitePositive("transdermal dose", options.dose, kind === "gel" ? 6 : 400);
    const defInterval = kind === "gel" ? 1 : (kind === "tw" ? 3.5 : 7);
    const intervalDays = finitePositive("transdermal interval", options.intervalDays || defInterval, 30);
    if (kind !== "gel" && Math.abs(intervalDays - defInterval) > 1e-9) {
      throw new Error("Patch wear interval is fixed by the model");
    }
    const horizonDays = finitePositive("window", options.horizonDays, 365);
    const ev = makeTransdermalEvents(kind, dose, intervalDays, horizonDays);
    const x = new Array(ev.n);
    for (let i = 0; i < ev.n; i++) x[i] = i * TRANS_STEP_HOURS / 24;

    const pointParams = kind === "gel"
      ? DATA.transdermal.point.gel
      : DATA.transdermal.point[kind].map((v, i) => (i === 0 ? v : v / 24));
    const pointTr = makeTransition(pointParams, TRANS_STEP_HOURS);
    const centerY = fillScheduleCurve(pointTr, ev, ev.n);
    const center = Array.from(centerY);

    const wide = DATA.transdermal.wide[kind];
    const samples = pickEvenly(wide, Math.min(400, wide.length));
    const curves = new Array(samples.length);
    // The wide draws are already hourly rate parameters in the v2 snapshot.
    for (let s = 0; s < samples.length; s++) {
      curves[s] = fillScheduleCurve(makeTransition(samples[s], TRANS_STEP_HOURS), ev, ev.n);
    }
    const band = bandFromCurves(curves);
    const cycleDays = kind === "gel" ? intervalDays : defInterval;
    const title = kind === "gel" ? "Transdermal estradiol gel"
      : (kind === "tw" ? "Twice-weekly transdermal patch" : "Once-weekly transdermal patch");
    const subtitle = kind === "gel"
      ? dose + " mg E2 per application every " + intervalDays + " d · " + horizonDays + "-day window"
      : dose + " mcg/day · wear/change every " + defInterval + " d · " + horizonDays + "-day window";
    const warnings = [
      "LOW CONFIDENCE: gel is an exploratory 3-compartment fit to summary statistics; patch models are the estrannaise.js fits.",
      "Output is exogenous serum E2 above zero; no endogenous baseline, application site, washing, sunscreen, skin temperature, or circadian term is modelled."
    ];
    if (kind === "tw") warnings.push("The twice-weekly patch model runs about 20–40% below the Vivelle-Dot/Alora labels; do not treat it as label-calibrated.");
    if (kind === "ow") warnings.push("The once-weekly patch model is close to Climara Cavg, but its Cmax is lower than the label.");
    if (dose > (kind === "gel" ? 1.5 : 100)) warnings.push("Above the main label-supported range: this is a linear extrapolation, LOW CONFIDENCE.");
    if (kind === "gel" && intervalDays < 0.5) warnings.push("More than two gel applications/day is outside the v2 main comparison; interpret with caution.");

    return {
      route: "transdermal",
      title,
      subtitle,
      x,
      y: center,
      band: { p05: Array.from(band.p05), p50: Array.from(band.p50), p95: Array.from(band.p95) },
      metrics: metricsFromCurve(x, center, cycleDays, horizonDays),
      metricUnit: "pg/mL",
      lineColorVar: kind === "gel" ? "--een" : (kind === "tw" ? "--eb" : "--ec"),
      bandSamples: samples.length,
      modelNote: kind === "gel"
        ? "Gel: 3-compartment linear model with first-order transfer rates; default pump = 0.75 mg E2. Repeated applications superpose linearly."
        : "Patch: bolus-then-removal three-compartment model; the patch is a depot and removal can leave drug in skin/serum. Time is relative to the first application.",
      warnings,
      meta: {
        confidence: CONFIDENCE,
        kind,
        dose,
        intervalDays,
        horizonDays,
        regimenKind: "transdermal",
        regimenKey: kind === "gel" ? "gel E2 3-comp [LOW CONFIDENCE]" : (kind === "tw" ? "patch tw" : "patch ow"),
      },
    };
  }

  /* ------------------------------------------------------------------ */
  /* Unified repeated-dose steady-state models (old repeated-dose UI)   */
  /* ------------------------------------------------------------------ */

  function periodicDD2(k1, k2, k3, tau) {
    const [a, b, c] = [k1, k2, k3].slice().sort((x, y) => x - y);
    const scale = Math.max(Math.abs(a), Math.abs(b), Math.abs(c), 1e-300);
    const tol = 1e-8 * scale;
    const f = (k, t) => {
      const q = Math.exp(-k * tau);
      return Math.exp(-k * t) / (1 - q);
    };
    const df = (k, t) => {
      const u = Math.exp(-k * t), q = Math.exp(-k * tau), v = 1 - q;
      return (-t * u * v - u * tau * q) / (v * v);
    };
    const d2f = (k, t) => {
      const u = Math.exp(-k * t), q = Math.exp(-k * tau), v = 1 - q;
      const u1 = -t * u, v1 = tau * q;
      const u2 = t * t * u, v2 = -tau * tau * q;
      return u2 / v - u * v2 / (v * v) - 2 * u1 * v1 / (v * v) + 2 * u * v1 * v1 / (v * v * v);
    };
    return (t) => {
      if (c - a <= tol) return 0.5 * d2f((a + b + c) / 3, t);
      if (b - a <= tol) {
        const m = (a + b) / 2;
        return (df(m, t) - (f(m, t) - f(c, t)) / (m - c)) / (m - c);
      }
      if (c - b <= tol) {
        const m = (b + c) / 2;
        return (df(m, t) - (f(m, t) - f(a, t)) / (m - a)) / (m - a);
      }
      return f(a, t) / ((a - b) * (a - c))
        + f(b, t) / ((b - a) * (b - c))
        + f(c, t) / ((c - a) * (c - b));
    };
  }

  function gelSingleDoseValue(tDays, doseMgE2, paramsHour) {
    if (!(doseMgE2 > 0) || tDays < 0) return 0;
    const [d, k1, k2, k3] = paramsHour;
    return doseMgE2 * d * k1 * k2 * makeExpDD2(k1, k2, k3)(tDays * 24);
  }

  function gelSteadyValue(tDays, doseMgE2, intervalDays, paramsHour) {
    if (!(doseMgE2 > 0) || !(intervalDays > 0)) return 0;
    const [d, k1, k2, k3] = paramsHour;
    const tau = intervalDays * 24;
    let t = (tDays * 24) % tau;
    if (t < 0) t += tau;
    return doseMgE2 * d * k1 * k2 * periodicDD2(k1, k2, k3, tau)(t);
  }

  function patchHourlyPoint(kind) {
    return DATA.transdermal.point[kind].map((v, i) => (i === 0 ? v : v / 24));
  }

  function patchPeriodicCurveValues(kind, dose, horizonDays, paramsHour, stepHours) {
    const W = kind === "tw" ? 3.5 : 7;
    // Start many terminal windows before zero so the displayed curve is the
    // periodic steady state; align start to a patch-change boundary.
    const warmCycles = Math.ceil(120 / W);
    const startDays = -warmCycles * W;
    const totalDays = horizonDays - startDays;
    const nTotal = Math.round(totalDays * 24 / stepHours) + 1;
    const adds = new Float64Array(nTotal), rems = new Uint8Array(nTotal);
    for (let t = startDays; t <= horizonDays + 1e-9; t += W) {
      const idx = Math.round((t - startDays) * 24 / stepHours);
      if (idx >= 0 && idx < nTotal) adds[idx] += dose;
      const rem = t + W;
      if (rem <= horizonDays + 1e-9) {
        const j = Math.round((rem - startDays) * 24 / stepHours);
        if (j >= 0 && j < nTotal) rems[j] = 1;
      }
    }
    const all = fillScheduleCurve(makeTransition(paramsHour, stepHours), { adds, rems }, nTotal);
    const offset = Math.round(-startDays * 24 / stepHours);
    return all.slice(offset);
  }

  /**
   * Transdermal repeated-dose steady-state curve. Gel uses the v2 linear
   * 3-compartment periodic formula; patches use the v2 bolus-then-removal
   * model after a long periodic pre-roll so wear/removal is at steady state.
   */
  function transdermalSteadyCurve(options) {
    const kind = options.kind;
    if (!["gel", "tw", "ow"].includes(kind)) throw new Error("Unknown transdermal model: " + kind);
    const dose = finitePositive("transdermal dose", options.dose, kind === "gel" ? 6 : 400);
    const defInterval = kind === "gel" ? 1 : (kind === "tw" ? 3.5 : 7);
    const intervalDays = finitePositive("transdermal interval", options.intervalDays || defInterval, 30);
    if (kind !== "gel" && Math.abs(intervalDays - defInterval) > 1e-9) throw new Error("Patch wear interval is fixed by the model");
    const horizonDays = finitePositive("window", options.horizonDays, 500);
    let x, y, curves;
    let bandSamples;
    if (kind === "gel") {
      const step = options.stepDays || 0.03125; // 45 min
      const n = Math.round(horizonDays / step) + 1;
      x = new Array(n);
      for (let i = 0; i < n; i++) x[i] = i * step;
      y = x.map((t) => gelSteadyValue(t, dose, intervalDays, DATA.transdermal.point.gel));
      const wide = DATA.transdermal.wide.gel;
      bandSamples = Math.min(400, options.bandSamples || 400, wide.length);
      const picks = pickEvenly(wide, bandSamples);
      curves = picks.map((p) => Float64Array.from(x, (t) => gelSteadyValue(t, dose, intervalDays, p)));
    } else {
      const stepHours = 0.25; // 15-min steady periodic grid
      const stepDays = stepHours / 24;
      const n = Math.round(horizonDays / stepDays) + 1;
      x = new Array(n);
      for (let i = 0; i < n; i++) x[i] = i * stepDays;
      y = Array.from(patchPeriodicCurveValues(kind, dose, horizonDays, patchHourlyPoint(kind), stepHours));
      const wide = DATA.transdermal.wide[kind];
      bandSamples = Math.min(400, options.bandSamples || 400, wide.length);
      const picks = pickEvenly(wide, bandSamples);
      curves = picks.map((p) => patchPeriodicCurveValues(kind, dose, horizonDays, p, stepHours));
    }
    const band = bandFromCurves(curves);
    return {
      x, y,
      band: { p05: Array.from(band.p05), p50: Array.from(band.p50), p95: Array.from(band.p95) },
      allowBand: options.allowBand !== false,
      bandSamples,
      colorVar: options.colorVar || (kind === "gel" ? "--een" : (kind === "tw" ? "--eb" : "--ec")),
      label: options.label || (kind === "gel" ? "gel " + dose + " mg E2" : kind + " " + dose + " mcg/day"),
      metrics: metricsFromCurve(x, y, intervalDays, horizonDays),
      metricsScope: "last cycle",
      kind: "steady-transdermal",
    };
  }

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

  root.EstradiolEngine = Object.freeze({
    PMOL_PER_PG,
    makeExpDD2,
    getInjectionModel,
    terminalTimeDays,
    injectionValue,
    injectionSteadyValue,
    injectionSteadyCurve,
    injectionScheduleCurve,
    injectionCurve,
    oralAUCInf,
    oralSingleDose,
    oralRepeated,
    oralSteadyState,
    oralMetrics,
    oralCurve,
    oralSteadyCurve,
    sublingualSingleDose,
    sublingualSteadyState,
    sublingualRepeated,
    sublingualMetrics,
    sublingualCurve,
    sublingualSteadyCurve,
    transdermalCurve,
    transdermalSteadyCurve,
    gelSingleDoseValue,
    gelSteadyValue,
    repeatedCurve,
    scheduleCurve,
    modelRoute,
    getModelInfo,
    terminalTimeForModel,
    convert,
    _DATA: DATA,
  });
})(typeof globalThis !== "undefined" ? globalThis : window);
