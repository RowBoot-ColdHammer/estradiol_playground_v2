/*
 * Estradiol Playground v2 Unified — chart rendering, resampling, export,
 * theme and share-URL helpers.
 */

import {
  DATA,
  $,
  state,
  runtime,
  fmt,
  trimNumber,
  cssVar,
  hexToRgba,
  unitFactor,
  unitLabel,
  normalizeCustomRow,
  TABS_OK,
  PRESET_BY_ID,
  tabForPreset,
  visibleSeries,
} from "./context.js";

function resampleSeriesArrays(series, commonX) {
  const sample = (sourceX, values) => {
    const out = new Array(commonX.length);
    let j = 0;
    for (let i = 0; i < commonX.length; i++) {
      const x = commonX[i];
      if (x <= sourceX[0]) {
        out[i] = values[0];
        continue;
      }
      if (x >= sourceX[sourceX.length - 1]) {
        out[i] = values[values.length - 1];
        continue;
      }
      while (j < sourceX.length - 2 && sourceX[j + 1] < x) {
        j++;
      }
      while (j > 0 && sourceX[j] > x) {
        j--;
      }
      const span = sourceX[j + 1] - sourceX[j];
      const f = span > 0 ? (x - sourceX[j]) / span : 0;
      out[i] = values[j] + (values[j + 1] - values[j]) * f;
    }
    return out;
  };
  return {
    y: sample(series.x, series.y),
    p05: series.band ? sample(series.x, series.band.p05) : null,
    p95: series.band ? sample(series.x, series.band.p95) : null,
  };
}

function interpolateAt(xs, values, x) {
  if (!values || !values.length) {
    return NaN;
  }
  if (x <= xs[0]) {
    return values[0];
  }
  if (x >= xs[xs.length - 1]) {
    return values[values.length - 1];
  }
  const step = xs[1] - xs[0];
  const pos = (x - xs[0]) / step;
  const i = Math.max(0, Math.min(values.length - 2, Math.floor(pos)));
  const f = pos - i;
  return values[i] + (values[i + 1] - values[i]) * f;
}

const verticalCrosshairPlugin = {
  id: "verticalCrosshair",
  afterDatasetsDraw(canvasChart) {
    const xPixel = canvasChart.$crosshairX;
    const xValue = canvasChart.$crosshairValue;
    canvasChart.$crosshairPoints = [];
    if (!Number.isFinite(xPixel) || !Number.isFinite(xValue)) {
      return;
    }
    const area = canvasChart.chartArea;
    if (xPixel < area.left || xPixel > area.right) {
      return;
    }
    const ctx = canvasChart.ctx;
    const yScale = canvasChart.scales.y;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(xPixel, area.top);
    ctx.lineTo(xPixel, area.bottom);
    ctx.lineWidth = 1;
    ctx.strokeStyle = hexToRgba(cssVar("--muted"), 0.8);
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const ds of canvasChart.data.datasets) {
      if (ds.role !== "line" && ds.role !== "menstrualLine") {
        continue;
      }
      if (!ds._rawY) {
        continue;
      }
      const raw = interpolateAt(ds._commonX, ds._rawY, xValue);
      if (
        !Number.isFinite(raw) ||
        (canvasChart.options.scales.y.type === "logarithmic" && raw <= 0)
      ) {
        continue;
      }
      const yPixel = yScale.getPixelForValue(raw);
      if (!Number.isFinite(yPixel) || yPixel < area.top - 1 || yPixel > area.bottom + 1) {
        continue;
      }
      canvasChart.$crosshairPoints.push({
        datasetIndex: canvasChart.data.datasets.indexOf(ds),
        label: ds.label,
        xPixel,
        yPixel,
        raw,
        color: ds.borderColor,
      });
    }
    ctx.restore();
  },
  afterDraw(canvasChart) {
    const points = canvasChart.$crosshairPoints || [];
    if (!points.length) {
      return;
    }
    const ctx = canvasChart.ctx;
    ctx.save();
    for (const point of points) {
      ctx.beginPath();
      ctx.arc(point.xPixel, point.yPixel, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = point.color;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = cssVar("--surface");
      ctx.stroke();
    }
    ctx.restore();
  },
};

function buildChartDatasets(drawn, factor, muted) {
  const datasets = [];
  // Every visible series is resampled to the densest common x-grid. This
  // removes the old index-mismatch bug when a repeated steady curve and a
  // finite custom schedule have different numbers of points.
  const commonStep = Math.min(...drawn.map((s) => s.x[1] - s.x[0]));
  const xMax = Math.max(...drawn.map((s) => s.x[s.x.length - 1]));
  const commonN = Math.round(xMax / commonStep) + 1;
  const commonX = Array.from({ length: commonN }, (_, i) => i * commonStep);
  const resampled = drawn.map((s) => resampleSeriesArrays(s, commonX));
  const toPoints = (values) =>
    values.map((raw, i) => {
      const value = raw * factor;
      return { x: commonX[i], y: state.logY && !(value > 0) ? null : value };
    });

  drawn.forEach((series, si) => {
    const color = cssVar(series.colorVar);
    const bandColor = hexToRgba(color, 0.18);
    const gridData = resampled[si];
    if (state.showBand && series.allowBand && series.band) {
      datasets.push({
        label: "_" + series.label + "_band",
        role: "bandLow",
        seriesIndex: si,
        data: toPoints(gridData.p05),
        borderWidth: 0,
        pointRadius: 0,
        borderColor: "transparent",
        backgroundColor: bandColor,
        fill: "+1",
        order: 3,
        _commonX: commonX,
        _rawBand: gridData.p05.map((v) => v * factor),
      });
      datasets.push({
        label: "_" + series.label + "_upper",
        role: "bandHigh",
        seriesIndex: si,
        data: toPoints(gridData.p95),
        borderWidth: 0,
        pointRadius: 0,
        borderColor: "transparent",
        backgroundColor: bandColor,
        fill: false,
        order: 3,
      });
    }
    if (series.showCurve !== false) {
      const rawY = gridData.y.map((v) => v * factor);
      datasets.push({
        label: series.label,
        role: "line",
        seriesIndex: si,
        data: toPoints(gridData.y),
        borderColor: color,
        backgroundColor: color,
        borderWidth: 2,
        pointRadius: 0,
        pointHoverRadius: 0,
        pointHoverBorderWidth: 0,
        fill: false,
        tension: 0.08,
        order: 0,
        _commonX: commonX,
        _rawY: rawY,
        _rawBand05: gridData.p05 ? gridData.p05.map((v) => v * factor) : null,
        _rawBand95: gridData.p95 ? gridData.p95.map((v) => v * factor) : null,
      });
    }
  });

  if (state.showMenstrual && DATA.injectable.menstrualCycle) {
    const ref = DATA.injectable.menstrualCycle;
    const sample = (key, phase) => {
      const a = ref.t.indexOf(Math.floor(phase)),
        b = ref.t.indexOf(Math.ceil(phase));
      const xa = ref.t[a],
        xb = ref.t[b];
      return xa === xb
        ? ref[key][a]
        : ref[key][a] + ((ref[key][b] - ref[key][a]) * (phase - xa)) / (xb - xa);
    };
    const rawPoints = (key) => commonX.map((t) => sample(key, ((t % 28) + 28) % 28) * factor);
    const p5 = rawPoints("E2p5"),
      p95 = rawPoints("E2p95"),
      median = rawPoints("E2");
    const refColor = muted;
    datasets.push({
      label: "_menstrual_reference_band",
      role: "menstrualBandLow",
      seriesIndex: -1,
      data: toPoints(p5),
      borderWidth: 0,
      pointRadius: 0,
      borderColor: "transparent",
      backgroundColor: hexToRgba(refColor, 0.12),
      fill: "+1",
      order: 4,
    });
    datasets.push({
      label: "_menstrual_reference_upper",
      role: "menstrualBandHigh",
      seriesIndex: -1,
      data: toPoints(p95),
      borderWidth: 0,
      pointRadius: 0,
      borderColor: "transparent",
      backgroundColor: hexToRgba(refColor, 0.12),
      fill: false,
      order: 4,
    });
    datasets.push({
      label: "menstrual reference (median)",
      role: "menstrualLine",
      seriesIndex: -1,
      data: toPoints(median),
      borderColor: refColor,
      backgroundColor: refColor,
      borderWidth: 1.5,
      borderDash: [4, 4],
      pointRadius: 0,
      fill: false,
      order: 2,
      _commonX: commonX,
      _rawY: median,
    });
  }
  return { commonX, datasets };
}

function renderChart(result) {
  if (runtime.chart) {
    runtime.chart.destroy();
    runtime.chart = null;
  }
  const ctx = $("chart-canvas").getContext("2d");
  const factor = unitFactor();
  const unit = unitLabel();
  const muted = cssVar("--muted");
  const grid = cssVar("--grid");
  const drawn = visibleSeries(result);
  const { commonX, datasets } = buildChartDatasets(drawn, factor, muted);

  runtime.chart = new Chart(ctx, {
    type: "line",
    data: { datasets },
    plugins: [verticalCrosshairPlugin],
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      normalized: true,
      spanGaps: false,
      interaction: { mode: "index", intersect: false },
      elements: { line: { capBezierPoints: false } },
      onHover: (event, activeElements, canvasChart) => {
        const area = canvasChart.chartArea;
        const x = event && event.x,
          y = event && event.y;
        if (
          Number.isFinite(x) &&
          Number.isFinite(y) &&
          x >= area.left &&
          x <= area.right &&
          y >= area.top &&
          y <= area.bottom
        ) {
          canvasChart.$crosshairX = x;
          canvasChart.$crosshairValue = canvasChart.scales.x.getValueForPixel(x);
        } else {
          canvasChart.$crosshairX = null;
          canvasChart.$crosshairValue = null;
        }
        canvasChart.draw();
      },
      plugins: {
        legend: {
          position: "top",
          align: "end",
          labels: {
            usePointStyle: true,
            pointStyle: "line",
            boxWidth: 20,
            boxHeight: 4,
            color: muted,
            font: { size: 11 },
            filter: (item, data) => {
              const role = data.datasets[item.datasetIndex].role;
              return role === "line" || role === "menstrualLine";
            },
          },
        },
        tooltip: {
          filter: (item) => item.dataset.role === "line" || item.dataset.role === "menstrualLine",
          callbacks: {
            title: (items) => {
              if (!items.length) {
                return "";
              }
              const xValue =
                runtime.chart && Number.isFinite(runtime.chart.$crosshairValue)
                  ? runtime.chart.$crosshairValue
                  : items[0].parsed.x;
              return "Day " + fmt(xValue, 2);
            },
            label: (item) => {
              const xValue =
                runtime.chart && Number.isFinite(runtime.chart.$crosshairValue)
                  ? runtime.chart.$crosshairValue
                  : item.parsed.x;
              const exact = interpolateAt(item.dataset._commonX, item.dataset._rawY, xValue);
              if (item.dataset.role === "menstrualLine") {
                return ["menstrual reference (median): " + fmt(exact, 1) + " " + unit];
              }
              const series = drawn[item.dataset.seriesIndex];
              const lines = [series.label + ": " + fmt(exact, 1) + " " + unit];
              if (state.showBand && series.allowBand && series.band && item.dataset._rawBand05) {
                const lo = interpolateAt(item.dataset._commonX, item.dataset._rawBand05, xValue);
                const hi = interpolateAt(item.dataset._commonX, item.dataset._rawBand95, xValue);
                lines.push("5–95% band: " + fmt(lo, 1) + "–" + fmt(hi, 1) + " " + unit);
              }
              return lines;
            },
          },
        },
      },
      scales: {
        x: {
          type: "linear",
          min: commonX[0],
          max: commonX[commonX.length - 1],
          title: {
            display: true,
            text: "time since first dose (days) →",
            color: muted,
            font: { size: 11 },
          },
          ticks: { color: muted, maxTicksLimit: 12, font: { size: 10 } },
          grid: { color: grid },
        },
        y: {
          type: state.logY ? "logarithmic" : "linear",
          beginAtZero: !state.logY,
          title: {
            display: true,
            text: "serum estradiol (" + unit + ")",
            color: muted,
            font: { size: 11 },
          },
          ticks: { color: muted, font: { size: 10 } },
          grid: { color: grid },
        },
      },
    },
  });
  runtime.chart.canvas.onmouseleave = () => {
    if (!runtime.chart) {
      return;
    }
    runtime.chart.$crosshairX = null;
    runtime.chart.$crosshairValue = null;
    runtime.chart.draw();
  };
}

function exportCsv() {
  if (!runtime.currentResult) {
    return;
  }
  const factor = unitFactor();
  const unit = unitLabel();
  const drawn = visibleSeries(runtime.currentResult);
  if (!drawn.length) {
    return;
  }
  const header = ["day"];
  for (const s of drawn) {
    const safe = s.label
      .replace(/[^a-z0-9]+/gi, "_")
      .replace(/^_|_$/g, "")
      .toLowerCase();
    header.push("estimate_" + safe + "_" + unit);
    if (state.showBand && s.allowBand && s.band) {
      header.push("p05_" + safe + "_" + unit, "p95_" + safe + "_" + unit);
    }
  }
  const rows = [header.join(",")];
  for (let i = 0; i < drawn[0].x.length; i++) {
    const row = [trimNumber(drawn[0].x[i])];
    for (const s of drawn) {
      row.push(trimNumber(s.y[i] * factor));
      if (state.showBand && s.allowBand && s.band) {
        row.push(trimNumber(s.band.p05[i] * factor), trimNumber(s.band.p95[i] * factor));
      }
    }
    rows.push(row.join(","));
  }
  const blob = new Blob([rows.join("\n") + "\n"], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download =
    "estradiol-playground-" + (state.presetId || "custom").replace(/[^a-z0-9_-]/gi, "_") + ".csv";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function saveTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem("estradiol-playground-v2.theme", theme);
  } catch {
    /* ignore */
  }
  const btn = $("theme-toggle");
  btn.textContent = theme === "dark" ? "☀" : "☾";
  btn.setAttribute("aria-label", "Switch to " + (theme === "dark" ? "light" : "dark") + " theme");
  btn.title = btn.getAttribute("aria-label");
  if (runtime.currentResult) {
    renderChart(runtime.currentResult);
  }
}
function initTheme() {
  let theme = null;
  try {
    theme = localStorage.getItem("estradiol-playground-v2.theme");
  } catch {
    /* ignore */
  }
  if (theme !== "light" && theme !== "dark") {
    theme =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
  }
  saveTheme(theme);
}

function shareUrl() {
  const url = new URL(window.location.href);
  url.hash = "";
  url.search = "";
  url.searchParams.set("state", encodeURIComponent(JSON.stringify(state)));
  return url.toString();
}
function readSharedState() {
  let raw = null;
  try {
    raw = new URL(window.location.href).searchParams.get("state");
  } catch {
    /* ignore */
  }
  if (!raw) {
    return false;
  }
  try {
    const parsed = JSON.parse(decodeURIComponent(raw));
    if (!parsed || !Array.isArray(parsed.repeatedRows) || !Array.isArray(parsed.customRows)) {
      return false;
    }
    for (const key of [
      "activeGroup",
      "presetId",
      "units",
      "showBand",
      "logY",
      "showMenstrual",
      "windowMode",
      "customMode",
      "customShowCurve",
      "customShowBand",
    ]) {
      if (parsed[key] !== undefined) {
        state[key] = parsed[key];
      }
    }
    state.followupDays = Number.isFinite(parsed.followupDays) ? parsed.followupDays : null;
    state.repeatedRows = parsed.repeatedRows;
    state.customRows = parsed.customRows.map((row) => normalizeCustomRow(row));
    if (
      state.presetId &&
      (!PRESET_BY_ID.has(state.presetId) || PRESET_BY_ID.get(state.presetId).disabled)
    ) {
      state.presetId = "";
    }
    if (state.presetId) {
      state.activeGroup = tabForPreset(PRESET_BY_ID.get(state.presetId));
    }
    if (!TABS_OK.includes(state.activeGroup)) {
      state.activeGroup = "injection";
    }
    return true;
  } catch {
    return false;
  }
}
export {
  resampleSeriesArrays,
  interpolateAt,
  renderChart,
  exportCsv,
  saveTheme,
  initTheme,
  shareUrl,
  readSharedState,
};
