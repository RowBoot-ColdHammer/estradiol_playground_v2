/*
 * Estradiol Playground v2 Unified — calculation engine core.
 *
 * Shared values and helpers imported by the route modules and by pk/api.js,
 * which assembles the frozen public engine object.
 */

const DATA = globalThis.ESTRADIOL_MODEL_DATA;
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
  if (!sorted.length) {
    return NaN;
  }
  const i = (sorted.length - 1) * p;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

function pickEvenly(items, n) {
  if (n >= items.length) {
    return Array.from(items);
  }
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = items[Math.floor((i * items.length) / n)];
  }
  return out;
}

/** Build a uniform inclusive time axis for a curve grid. */
function buildTimeGridFromCount(count, stepDays) {
  const x = new Array(count);
  for (let i = 0; i < count; i++) {
    x[i] = i * stepDays;
  }
  return x;
}

function buildTimeGrid(horizonDays, stepDays) {
  return buildTimeGridFromCount(Math.round(horizonDays / stepDays) + 1, stepDays);
}

function bandFromCurves(curves) {
  const n = curves[0].length;
  const ns = curves.length;
  const p05 = new Float64Array(n);
  const p50 = new Float64Array(n);
  const p95 = new Float64Array(n);
  const col = new Float64Array(ns);
  for (let i = 0; i < n; i++) {
    for (let s = 0; s < ns; s++) {
      col[s] = curves[s][i];
    }
    col.sort();
    p05[i] = quantileSorted(col, 0.05);
    p50[i] = quantileSorted(col, 0.5);
    p95[i] = quantileSorted(col, 0.95);
  }
  return {
    p05: Array.from(p05),
    p50: Array.from(p50),
    p95: Array.from(p95),
  };
}

function metricsFromCurve(x, y, cycleDays, horizonDays) {
  const cycleStart = Math.max(0, horizonDays - Math.min(cycleDays, horizonDays));
  let i0 = 0;
  while (i0 + 1 < x.length && x[i0] < cycleStart - 1e-9) {
    i0++;
  }
  let peak = -Infinity;
  let trough = Infinity;
  let peakTime = cycleStart;
  let troughTime = cycleStart;
  for (let i = i0; i < y.length; i++) {
    if (y[i] > peak) {
      peak = y[i];
      peakTime = x[i];
    }
    if (y[i] < trough) {
      trough = y[i];
      troughTime = x[i];
    }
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
export {
  DATA,
  PMOL_PER_PG,
  CONFIDENCE,
  finitePositive,
  quantileSorted,
  pickEvenly,
  buildTimeGrid,
  bandFromCurves,
  metricsFromCurve,
};
