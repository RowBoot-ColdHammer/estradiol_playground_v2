/*
 * Estradiol Playground v2 Unified — result assembly and metric/schedule rendering.
 * Loaded after app-controls.js and app-tables.js.
 */
(function (root) {
  "use strict";

  const App = root.EstradiolApp;
  const { E, PRESET_BY_ID, STEADY_COLORS, ROUTE_NOTICE_ORDER, ROUTE_NOTICE_FALLBACK,
    $, state, runtime, fmt, trimNumber, esc, cssVar, displayModel,
    isLegacyProjectGroup, isInjectionModel, noticeRouteForModel,
    engineWarningForModel, tabForPreset, unitFactor, unitLabel,
    readRepeatedRows, readCustomRows, effectiveHorizon, expandCustomEvents } = App;

  /* ------------------------------------------------------------------ */
  /* Calculation and rendering                                          */
  /* ------------------------------------------------------------------ */

  function buildResult() {
    const horizon = effectiveHorizon();
    const repeated = readRepeatedRows().filter((r) => r.showCurve || r.showBand);
    const custom = readCustomRows();
    const series = [];
    for (const row of repeated) {
      const colorVar = STEADY_COLORS[row.index % STEADY_COLORS.length];
      const everyText = trimNumber(row.every) + (row.everyUnit === "hours" ? " h" : " d");
      const raw = E.repeatedCurve({
        modelId: row.model, dose: row.dose, every: row.every, everyUnit: row.everyUnit,
        horizonDays: horizon, bandSamples: 96, colorVar, allowBand: row.showBand === true,
        label: displayModel(row.model) + " " + trimNumber(row.dose) + " " + shortDoseUnit(row.model) + " q" + everyText,
      });
      const doseText = trimNumber(row.dose) + " " + E.getModelInfo(row.model).doseUnit;
      series.push({
        ...raw,
        noticeRoutes: [noticeRouteForModel(row.model)],
        noticeEngineWarning: engineWarningForModel(row.model),
        showCurve: row.showCurve !== false,
        metricTitle: raw.label + " · steady-state",
        modelLabel: displayModel(row.model),
        doseText,
        scheduleText: "every " + trimNumber(row.every) + " " + row.everyUnit + " · steady state",
        windowText: "day 0–" + fmt(horizon, 1),
      });
    }
    if (custom.length && (state.customShowCurve || state.customShowBand)) {
      const events = expandCustomEvents(custom);
      if (!events.length) throw new Error("Custom rows need a positive dose, repeat time and (for non-injections) duration in days.");
      const hasNonInjection = custom.some((row) => !isInjectionModel(row.model));
      const hasInjection = custom.some((row) => isInjectionModel(row.model));
      const mixed = hasInjection && hasNonInjection;
      const modelNames = [...new Set(custom.map((row) => displayModel(row.model)))].join(", ");
      // The sublingual Bateman peak is around 1 h; a 3 h custom-row grid would
      // miss it (documented Stage 5 integration issue). Use the standalone
      // sublingual step (0.25 h) whenever a custom course contains sublingual.
      const hasSublingualCustom = custom.some((row) => row.model === "sublingual");
      const customStepDays = hasSublingualCustom ? 0.25 / 24 : (horizon > 240 ? 0.25 : 0.125);
      const raw = E.scheduleCurve({
        events, horizonDays: horizon, stepDays: customStepDays,
        bandSamples: 96, colorVar: "--ev", allowBand: state.customShowBand,
        label: "custom course · " + events.length + " dose" + (events.length === 1 ? "" : "s"),
      });
      series.push({
        ...raw,
        noticeRoutes: [...new Set(custom.map((row) => noticeRouteForModel(row.model)))],
        showCurve: state.customShowCurve,
        metricTitle: "Custom course · " + modelNames,
        modelLabel: modelNames,
        doseText: events.length + " scheduled dose" + (events.length === 1 ? "" : "s"),
        scheduleText: mixed
          ? "finite course · sequential phases in table order (each injection consumes its interval; oral/gel/patch/sublingual consumes its stated days)"
          : hasNonInjection
            ? "finite course · oral/gel/patch/sublingual rows repeat sequentially for their stated days"
          : "finite course · " + (state.customMode === "intervals"
            ? "interval mode (first time ignored, later gaps cumulative, hours converted per row)"
            : "absolute day mode (row times from day 0, hours converted)"),
        windowText: "day 0–" + fmt(horizon, 1),
      });
    }
    if (!series.length) throw new Error("Add at least one valid row with dose and time, and keep a curve or band visible.");
    const rec = state.presetId ? PRESET_BY_ID.get(state.presetId) : null;
    const title = rec ? rec.label : "Custom schedule";
    const subtitleKind = rec
      ? (rec.group === "estrannaise" ? "estrannaise.js preset"
        : rec.group === "old-washout" ? "Old washout preset"
        : rec.group === "sublingual" ? "Exploratory low-confidence sublingual preset"
        : rec.group === "superimposition" ? "Four-route simulation preset" : "v2 preset")
      : "Edited table";
    const subtitle = subtitleKind +
      " · " + series.length + " visible curve" + (series.length === 1 ? "" : "s") +
      " · " + repeated.length + " steady-state row" + (repeated.length === 1 ? "" : "s") +
      " + " + (custom.length ? expandCustomEvents(custom).length : 0) + " custom dose" + ((custom.length ? expandCustomEvents(custom).length : 0) === 1 ? "" : "s") +
      " · " + (state.windowMode === "auto" ? "auto " : "") + "window 0–" + fmt(horizon, 1) + " days";
    const warnings = [
      "Repeated-dose rows use periodic steady-state solutions from the corrected v2 models; custom rows use finite linear superposition with the same v2 models.",
      "When a custom table contains oral/gel/patch/sublingual rows, rows are applied as sequential non-overlapping phases in table order: an injection row consumes its interval and a non-injection row repeats through its entered days before the next row starts. Non-injection dose count = ceil(duration / interval).",
      "LOW CONFIDENCE / exploratory educational models only: not medical advice, not a dosing tool, and not a validated individual prediction.",
      "Bands are 5–95% model envelopes over stored parameter draws or the sublingual 52-point anchor assumption grid; they are not calibrated confidence intervals.",
    ];
    const modelsUsed = new Set([...repeated.map((r) => r.model), ...custom.map((r) => r.model)]);
    if (modelsUsed.has("EUn casubq")) warnings.push("EUn casubq is the v2 castor-oil subcutaneous ester model (313 draws), not interchangeable with IM EUn.");
    if (modelsUsed.has("sublingual")) warnings.push("SUBLINGUAL IS EXPLORATORY LOW CONFIDENCE: anchored to one small single-dose study (Doll 2022); repeated-dose/steady-state sublingual rows are experimental linear superpositions, not an evidence-supported steady state. Its band is a 52-point anchor assumption-sensitivity envelope, not a confidence interval.");
    if (state.showMenstrual) warnings.push("Menstrual-cycle reference: dashed median and 5–95% band are linearly interpolated from stored daily reference values and repeated every 28 days.");
    if (rec && rec.group === "old-washout") warnings.push("Old washout preset: horizontal axis is time since first dose; the original 240-day follow-up after the last scheduled dose is included.");
    if (rec && rec.showMenstrual) warnings.push("Old menstrual-cycle timed preset retained as a historical comparison example, not a recommended regimen.");
    return {
      title, subtitle, series, horizonDays: horizon, isOld: Boolean(rec && isLegacyProjectGroup(rec.group)),
      methodTitle: "Calculation: " + title,
      methodText: "Repeated rows are evaluated with the v2 periodic steady-state models (injection closed form, gel analytic 3-compartment, patch bolus/removal after a long periodic pre-roll, oral periodic solution). The exploratory sublingual repeated view is an experimental linear superposition, not an evidence-supported steady state. Custom rows are finite schedules summed linearly event-by-event; patches use their bolus-then-removal curve. Mixed custom tables run in table order as sequential phases, so oral/gel/patch/sublingual repetition starts after the preceding row's interval/duration and does not overlap the earlier regimen window.",
      warnings,
      metricNote: "Point-estimate summaries: steady-state rows use the final plotted cycle; the finite custom course uses the whole window. These are model summaries, not target ranges or prediction intervals.",
    };
  }
  function shortDoseUnit(modelId) {
    const route = E.getModelInfo(modelId).route;
    if (route === "injection") return "mg";
    if (modelId === "tw" || modelId === "ow") return "mcg/d";
    return "mg E2";
  }

  function computeCurrent() {
    try {
      const result = buildResult();
      runtime.currentResult = result;
      renderAll(result);
      document.body.dataset.ready = "true";
    } catch (err) {
      runtime.currentResult = null;
      showError(err instanceof Error ? err.message : String(err));
    }
  }
  function scheduleCompute(delay) {
    window.clearTimeout(runtime.computeTimer);
    $("chart-note").textContent = "Calculating model curves…";
    runtime.computeTimer = window.setTimeout(computeCurrent, delay === undefined ? 140 : delay);
  }
  function showError(message) {
    window.clearTimeout(runtime.computeTimer);
    $("chart-note").textContent = message;
    $("control-note").textContent = message;
    $("control-note").classList.add("error-text");
  }

  function visibleSeries(result) {
    return result.series.filter((s) => s.showCurve !== false || (state.showBand && s.allowBand && s.band));
  }
  function engineNoticeWarning(series) {
    return series.noticeEngineWarning || "";
  }
  function renderRouteNotice(result) {
    const drawn = visibleSeries(result);
    const routes = new Set();
    for (const series of drawn) for (const route of series.noticeRoutes || []) routes.add(route);
    $("route-notice").innerHTML = ROUTE_NOTICE_ORDER.filter((route) => routes.has(route)).map((route) => {
      let engineWarning = "";
      for (const series of drawn) {
        if (!(series.noticeRoutes || []).includes(route)) continue;
        engineWarning = engineNoticeWarning(series);
        if (engineWarning) break;
      }
      return '<span class="route-notice-item" data-route-notice="' + route + '">' +
        '<span class="route-notice-copy">' + esc(ROUTE_NOTICE_FALLBACK[route]) + "</span>" +
        (engineWarning ? '<span class="route-notice-engine">' + esc(engineWarning) + "</span>" : "") +
        "</span>";
    }).join("");
  }
  function renderAll(result) {
    $("chart-title").textContent = result.title;
    $("chart-subtitle").textContent = result.subtitle;
    const drawn = visibleSeries(result);
    renderRouteNotice(result);
    if (!drawn.length) {
      if (runtime.chart) { runtime.chart.destroy(); runtime.chart = null; }
      $("chart-note").textContent = "No visible curves. Enable a curve or uncertainty band in the dose tables.";
      document.querySelector("#regimen-table tbody").innerHTML = "";
      $("metrics-grid").innerHTML = "";
      return;
    }
    const banded = drawn.filter((s) => s.allowBand && s.band);
    $("chart-note").textContent = !state.showBand
      ? "Solid lines = point estimates · uncertainty bands hidden. Hover or tap to inspect."
      : banded.length
        ? "Solid lines = model estimates · shaded areas = 5–95% model envelopes (parameter draws; sublingual uses its 52-point anchor grid; not confidence intervals) · draws (" + banded.map((s) => s.bandSamples).join(", ") + "). Hover or tap to inspect."
        : "Solid lines = point estimates · no uncertainty band is enabled for the visible rows. Hover or tap to inspect.";
    $("chart-meta").textContent = "v2 engine · old-style dose tables · exogenous E₂ above zero";
    $("result-line").textContent = result.subtitle;
    renderMetrics(result);
    renderSchedule(result);
    renderMethod(result);
    App.renderChart(result);
  }

  function metricCards(series, seriesIndex) {
    const factor = unitFactor();
    const unit = unitLabel();
    const scope = series.metricsScope === "steady state" ? "steady state" : (series.metricsScope === "window" ? "window" : "last cycle");
    const m = series.metrics;
    const idAttr = (name) => seriesIndex === 0 ? ' id="metric-' + name + '"' : "";
    return [
      ["peak", "Peak · " + scope, m.peak * factor],
      ["trough", "Trough · " + scope, m.trough * factor],
      ["average", "Average · " + scope, m.average * factor],
      ["end", "End of window", m.end * factor],
    ].map(([key, label, value]) =>
      '<div class="metric"><span>' + esc(label) + '</span><strong' + idAttr(key) + ">" +
      fmt(value, 1) + " " + unit + "</strong></div>"
    ).join("");
  }
  function renderMetrics(result) {
    const wrap = $("metrics-grid");
    const drawn = visibleSeries(result);
    $("metric-window-label").textContent = drawn.length + " curves · window 0–" + fmt(result.horizonDays, 1) + " days";
    wrap.innerHTML = drawn.map((series, i) =>
      '<section class="metric-series" data-series-index="' + i + '">' +
      '<h3 class="metric-series-title"><span class="legend-swatch" style="background:' + cssVar(series.colorVar) +
      '"></span>' + esc(series.metricTitle || series.label) + "</h3>" +
      '<div class="metrics-grid">' + metricCards(series, i) + "</div></section>"
    ).join("");
    $("metric-note").textContent = result.metricNote;
  }

  function renderSchedule(result) {
    const drawn = visibleSeries(result);
    const rec = state.presetId ? PRESET_BY_ID.get(state.presetId) : null;
    const routeLabel = rec && tabForPreset(rec) === "legacy" ? "Old / table"
      : (rec ? (rec.group[0].toUpperCase() + rec.group.slice(1)) : "Table");
    $("schedule-count").textContent = drawn.length + " plotted curve" + (drawn.length === 1 ? "" : "s");
    document.querySelector("#regimen-table tbody").innerHTML = drawn.map((s) =>
      "<tr><td>" + esc(routeLabel) +
      "</td><td>" + esc(s.modelLabel) + "</td><td>" + esc(s.doseText) + "</td><td>" + esc(s.scheduleText) +
      "</td><td>" + esc(s.windowText) + "</td></tr>"
    ).join("");
  }
  function renderMethod(result) {
    $("method-title").textContent = "Calculation: " + result.title;
    $("method-text").textContent = result.methodText;
    $("method-warnings").innerHTML = result.warnings.map((w) => "<li>" + esc(w) + "</li>").join("");
  }
  Object.assign(App, {
    buildResult, shortDoseUnit, computeCurrent, scheduleCompute, showError,
    visibleSeries, engineNoticeWarning, renderRouteNotice, renderAll, metricCards,
    renderMetrics, renderSchedule, renderMethod,
  });
})(typeof globalThis !== "undefined" ? globalThis : window);
