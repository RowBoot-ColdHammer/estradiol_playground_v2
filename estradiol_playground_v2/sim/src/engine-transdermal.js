/*
 * Estradiol Playground v2 Unified — transdermal gel and patch route engine.
 * Loaded after engine-injection.js because it reuses makeExpDD2().
 */
(function (root) {
  "use strict";

  const E = root.EstradiolEngine;
  const { DATA, CONFIDENCE, finitePositive, pickEvenly, bandFromCurves,
    metricsFromCurve, makeExpDD2 } = E;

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

  Object.assign(E, {
    TRANS_STEP_HOURS, expDD2Using, firstExpDiff, makeTransition, fillScheduleCurve,
    makeTransdermalEvents, transdermalCurve, periodicDD2, gelSingleDoseValue,
    gelSteadyValue, patchHourlyPoint, patchPeriodicCurveValues, transdermalSteadyCurve,
  });
})(typeof globalThis !== "undefined" ? globalThis : window);
