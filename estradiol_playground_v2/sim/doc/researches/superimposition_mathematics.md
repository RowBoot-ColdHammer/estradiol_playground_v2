# Superimposition: additive calculation and display report

**Report date:** 2026-12-27<br>
**Checkout:** branch `work/estradiol-sim-layout-20261227`, `HEAD` `83d4a43b00573a139d311e52891fad585cf6de70`<br>
**Covered view:** the **Superimposition** tab (internal tab id `legacy`) and the `scheduleCurve` additive path<br>
**Status:** educational/research calculation view only. This is not a fifth pharmacokinetic model, not medical advice, not a dosing tool, and not evidence of combined-route safety, efficacy, interaction or individual prediction.<br>
**Accuracy gate:** internal implementation pass on 2026-12-27 at this snapshot (0 unresolved critical/major findings); the temporary verification log was deleted after acceptance.

## 1. What the Superimposition view is — and what it is not

`Superimposition` is the user-facing name of the tab whose internal id remains `legacy` (`src/assets/preset-library.js`; `src/app.js:25, src/app.js:41-43, src/app.js:123-126`). It is a **display and schedule view over the existing route models**, not a new kinetic model:
it has no state variables, parameters, dose-response or clearance term of its own. The view offers repeated-dose rows, finite custom rows, legacy preset cards and one-click examples; all calculations are delegated to the same route evaluators described in the four route reports.

The word "superimposition" is used in two distinct senses, and the implementation keeps them separate:

1. **Overlay display of repeated rows.** A repeated-dose row becomes one model series with its own parameters, band and metrics. The chart puts several such series on one shared time axis. For the documented `superimposition-four-routes` preset this means **five separate curves** — injectable EV, gel, `tw` patch, oral and exploratory sublingual — not one summed total curve. `buildResult` pushes one object per repeated row (`src/app-results.js:19-44`), and `renderChart` emits separate line and band datasets for every series (`src/app-chart.js:121-150`); no aggregate/total series is created.
2. **Arithmetic event superposition.** A **custom** course is evaluated by `scheduleCurve`, which adds the concentration contribution of every event at each requested time (`src/engine-schedule.js:150-217`). `buildResult` creates one summed custom series (`src/app-results.js:45-78`). The UI hint "all custom rows are summed" refers to this path (`index.html:239`).

Thus a faithfully worded statement of the app's additive convention is:

- for repeated steady-state rows, the route outputs are **superimposed visually on a common x-axis but are not numerically added**;
- for the finite custom table, route- or model-specific event contributions **are summed pointwise** to the single custom series;
- in a mixed custom table, the **dosing phases run sequentially in table order**, while the concentration contributions of earlier events remain in the sum after later phases begin, because that is what linear superposition does.

This distinction is central to avoiding a reading of the tab name as a literal combined-route total.

The mathematical basis for any addition is the linear time-invariant superposition assumption of the route models: for fixed stored parameters and a fixed dose, a summed exogenous increment is the sum of the individual dose increments. Injection, gel, patch and exploratory sublingual evaluations are linear in their dose-event inputs. The production oral model is saturable in the single-dose exposure scale $AUC_\infty(D)=AD/(K+D)$, but for each given event dose its single-dose shape is linearly superposed with other events; changing the dose changes the scale, so the total is not globally linear in oral dose. Across routes the app performs only an algebraic sum of exogenous E2 increments above zero; it models no shared clearance, binding, receptor, enzyme or formulation interaction, and no endogenous baseline. The sum is therefore a calculation convention, not a claim that combined-route exposure is additive in humans.

## 2. Additive mathematics

### 2.1 Route contributions

Let $C_r(t;D_r,t_r;\theta_r)$ be the exogenous E2 increment contributed by a single dose $D_r$ at time $t_r$ from route/model $r$ with its stored parameters $\theta_r$. The common route-independent quantity is concentration in pg/mL evaluated at the same time coordinate $t$ in days. The superposition expression for a finite set of events $\mathcal E$ is

$$
C_{\mathrm{sum}}(t)=\sum_{e\in\mathcal E} C_{r(e)}\!\left(t;D_e,t_e;\theta_{r(e)}\right)\mathbf 1_{t>t_e}.
\tag{1}
$$

This is what `scheduleCurve` computes with `renderForSample(-1)` for the point curves (`src/engine-schedule.js:150-217`). Per-event formulas are:

- **injection** $r=\mathrm{inj}$: $C=D_e s\,k_1k_2\,\operatorname{dd2}(t-t_e)$ for $t>t_e$; the code uses `makeExpDD2` and a loop over grid points after the event (`engine.js:1052-1061`).
- **oral**: $C=\mathrm{AUC}_\infty(D_e)\,\phi(t-t_e)$, where $\phi$ is the normalized Bateman shape (`engine.js:1062-1068`).
- **sublingual**: $C=D_e S(e^{-k_e\Delta}-e^{-k_a\Delta})$ for $\Delta=(t-t_e)\cdot24$ h (`engine.js:1069-1076`).
- **gel**: $C=D_e d k_1k_2\,\operatorname{dd2}(24(t-t_e))$, with hourly rates (`engine.js:1077-1081`).
- **patch `tw`/`ow`**: a bolus at $t_e$ with depot removal at $t_e+W$ on the supplied grid step; this contribution is added separately for each event by `addPatchEventContribution` (`engine.js:997-1012`). It clears only the patch depot $x_1$ at removal and retains $x_2,x_3$.

The injection, oral and sublingual single-event branches use the condition `age > 0`; a grid point exactly at the event time receives no contribution from that event. The patch branch uses the discrete transition described in the transdermal report and its own add/removal indices.

### 2.2 Repeated steady-state rows are not summed

`repeatedCurve` (`engine.js:975-996`) maps each repeated row to its route-specific steady-state evaluator: injection closed form, gel analytic periodic chain, patch pre-roll periodic state, oral periodic expression or exploratory sublingual periodic expression. `buildResult` stores each result as a separate `series` element, with its own `x`, `y`, `band`, `metrics` and label (`src/app-results.js:24-44`). The chart renders each element as its own dataset. There is **no** final `Σ` series, no composite `C_total(t)`, no summed band and no combined metric card. A caller who wants a numeric combination of repeated rows must compute it outside this view.

For each repeated row, the steady-state mathematical object is the infinite-dose sum for that model alone (the derivations are in the route reports). In this view the same time origin and the same global horizon are used for every row, but the periodic phases of different rows are not aligned to one another by any shared dosing history; each model's phase is its own. That is harmless for a visual overlay, but it means that there is no single periodic cycle defined for a hypothetical combined steady state.

### 2.3 Custom event sums

The custom series is built by `scheduleCurve(options)` from an event list. It:

1. validates a non-empty event array, a positive finite horizon (≤3000 days), each dose $0<D\le500$ and each finite, non-negative event time (`engine.js:1041-1059`);
2. sorts events by `timeDays` (`engine.js:1058`);
3. creates the common grid $x_i=i\Delta t$ with `stepDays` supplied by the caller (default 0.125 d) and $n=\operatorname{round}(H/\Delta t)+1$;
4. adds each event contribution at every grid point with age $>0$ (patch events use the discrete recursion with stepHours = stepDays×24);
5. derives the band by repeating step 4 for draw index `si`, using the same `si` for every event and model, then taking pointwise quantiles (`engine.js:1040-1107`).

A cross-route custom schedule therefore **does** have one numeric total series and one summed band per draw index. The band is not a posterior for a combined-route model; it is the pointwise quantile of the artificial sum of each event's same-index stored draw. There is no cross-route covariance model.

## 3. All schedule types and their exact semantics

### 3.1 Repeated rows

A repeated row is `{model, dose, every, everyUnit, showCurve, showBand}`. `repeatedCurve` converts `every` to days (`intervalDaysFrom`: hours ÷ 24; days unchanged), validates the fixed patch interval (3.5 or 7 days) and sends the row to the appropriate steady-state evaluator. The global window is `state.windowMode` (30, 56, 112 or auto); not per-row. Preset `windowDays` sets that global value when the preset is applied (`src/app-controls.js:36-50`). The four-route preset uses 56 days.

The route-specific metrics scopes returned by the evaluators differ: injection and transdermal repeated curves return `metricsScope: "last cycle"`, while oral and sublingual return `"steady state"`; the UI label in `metricCards` reflects this (`src/app-results.js:192-219`). For a custom series the scope is `"window"`. The internal `peakTimeDays`/`troughTimeDays` fields are not displayed in the metric cards. For injection/transdermal they are absolute grid times in the final cycle; for oral and sublingual cycle-relative times are returned by their dedicated metric helpers. Do not compare those time fields across routes as if they had one convention.

### 3.2 Custom rows — all-injection path

If **every** custom row is an injection model, `buildCustomSchedule` preserves the historical all-injection convention (`src/app-controls.js:114-129`):

- `customTimes(rows)` (`src/app-controls.js:104-113`) uses **interval mode** to put the first row at day 0, ignore the first row's time, and add each later row's `time` (converted hours→days) cumulatively; **absolute mode** uses each row's converted time from day 0;
- one event is created per row; there is no duration loop;
- `state.customMode` is the only mode switch applied in this branch.

This path is why the legacy injection-only presets and all-injection custom tables keep their old timing semantics.

### 3.3 Custom rows — mixed / non-injection path

If **any** custom row uses oral, gel, patch or sublingual, `buildCustomSchedule` takes the sequential-phase branch (`src/app-controls.js:131-154`):

- start with `cursorDays=0`; rows retain table order;
- an injection row contributes **one** event at the cursor and then advances the cursor by its entered repeat interval (converted hours→days; negative values become no advance because `max(0,...)` is used);
- a non-injection row repeats for its entered `days`: with interval $I$ days, it creates

$$
N=\max\!\left(1,\left\lceil\frac{\mathrm{days}-10^{-9}}{I}\right\rceil\right)
\tag{2}
$$

events at `cursorDays + k I`, $k=0,\ldots,N-1$, then advances the cursor by `days`;
- rows do not begin before the previous row's duration/interval has elapsed; this is an app scheduling rule, not a model cutoff. Earlier event contributions remain in `scheduleCurve` after the next phase starts (the event loop sums all events at every later time);
- `customMode` (intervals/absolute) is not applied in this branch; for non-injection row, `time` is the repeat interval and `days` is its duration.

A table with only oral/gel/patch/sublingual rows is also "mixed" in this code path because the test is `rows.some(row => !isInjectionModel(row.model))`. Thus transdermal-only custom rows are sequential phases too.

### 3.4 Legacy presets

The legacy tab's preset groups are `estrannaise` (29 records, two of them hidden helpers `empty` and `default`), `old-washout` (3) and `superimposition` (1). After hidden records are removed, the tab shows 31 cards, 30 enabled and one disabled (`peak-eb-brainworms`). The default heading preset for the tab is `ester-monotherapies` (`ROUTE_DEFAULT.legacy`, `src/app.js:31`), which has six repeated injection rows (`EV`, `EEn` at two intervals, `EC`, `EUn`, `EUn casubq`). Other legacy groups include:

- `patch-monotherapy`: two repeated patch rows (`tw` and `ow`) with bands; among the visible legacy presets it is the only one with non-injection repeated rows;
- the three `old-washout` presets: finite injection-only custom courses in absolute-day mode, with `followupDays: 240`; their auto horizon includes the last event time plus 240 days (`src/app-controls.js:158-174`);
- `superimposition-four-routes`: five repeated rows over 56 days, the documented four-route/five-curve example (Section 7);
- the remaining visible `estrannaise` presets are injection-only custom or repeated tables (including missed-dose, loading-dose and menstrual-timing comparison examples); their entry-level `customDoses.timeMode` is `intervals` except the two menstrual-timing presets, which are `absolute` (preset library data).

Legacy presets are simply preset records: `applyPreset` copies their `repeatedDoses` and `customDoses` into the normal tables and sets `windowMode`, `customMode`, `showMenstrual` and `followupDays` (`src/app-controls.js:36-50`). They do not invoke a second calculation path.

### 3.5 The documented four-route example

`superimposition-four-routes` (`src/assets/preset-library.js:3727` onwards) has `windowDays: 56`, `customDoses.entries: []`, and these five `repeatedDoses`:

| Row | Model | Dose | Interval | Band draws |
|---|---:|---:|---:|---:|
| 1 | `EV` | 6 mg ester | 7 days | 96 of 313 |
| 2 | `gel` | 0.75 mg E2 | 24 hours | 96 of 2,000 |
| 3 | `tw` | 50 mcg/day | 3.5 days | 96 of 2,000 |
| 4 | `oral` | 2 mg E2 | 12 hours | 96 of 2,000 |
| 5 | `sublingual` | 1 mg E2 | 12 hours | 52 anchor sets |

The controls set `windowDays=56` and no custom rows. Each row is evaluated by `repeatedCurve` on its own grid; each has its own band. There is no composite row. The fifth curve is the exploratory sublingual model; its repeated-dose view is an experimental assumption-only superposition, not an evidence-supported steady state. The preset label is a simulation example, not a recommended combined regimen.

## 4. Grids, resampling, and band aggregation

### 4.1 Native grids and the common chart grid

For the four-route example at 56 days the native grids are:

| Row | Steady-state grid step | Samples | Band samples |
|---|---:|---:|---:|
| `EV` | 1 h (1/24 d) | 1345 | 96 |
| `gel` | 0.75 h (0.03125 d) | 1793 | 96 |
| `tw` | 0.25 h | 5377 | 96 |
| `oral` | 1.5 h (0.0625 d) | 897 | 96 |
| `sublingual` | 0.25 h | 5377 | 52 |

The app never compares series by array index. `renderChart` builds

$$
\Delta x_{\rm common}=\min_s\Delta x_s,\qquad
x_i^{\rm common}=i\Delta x_{\rm common},\qquad
N_{\rm common}=\operatorname{round}(x_{\max}/\Delta x_{\rm common})+1,
\tag{3}
$$

then linearly resamples every visible series' `y`, `p05` and `p95` onto that grid (`src/app-chart.js:13-34, src/app-chart.js:99-115`). For the example $\Delta x=0.25$ h, $N_{\rm common}=5377$. Values beyond a source endpoint are clamped to the endpoint. The resampling is display alignment, not a new dose calculation.

The common grid is **not** an arithmetic sum. Each series' resampled line/band is added to Chart.js as a separate dataset; `renderChart` pushes separate entries for every series (`src/app-chart.js:121-150`). CSV export does not even resample to the common grid: it uses the first visible series' x-array and per-series index arrays (`src/app-chart.js:259-286`), a known mixed-grid caveat.

### 4.2 Band construction

For a repeated row, the band belongs to that row's model draws only: injection uses a deterministic `pickEvenly` subset of 313 draws (96 in the UI), gel/patch use 96 of 2,000 wide draws, oral uses 96 of 2,000 wide draws, and sublingual uses all 52 anchor sets (the dedicated sublingual evaluator ignores the requested sample count). Each band is computed pointwise from sorted draws using the linear-interpolation quantile formula

$$
Q(p)=v_{\lfloor j\rfloor}+(v_{\lceil j\rceil}-v_{\lfloor j\rfloor})(j-\lfloor j\rfloor),
\quad j=(n-1)p,
\quad p\in\{0.05,0.50,0.95\}.
\tag{4}
$$

Repeated-row bands are never combined across rows; the chart draws each `p05`/`p95` envelope separately. They are model parameter or anchor-assumption envelopes, not calibrated confidence intervals.

For a **custom** column, `scheduleCurve` builds bands differently: for each draw index `si` it evaluates the entire summed event list using the same `si` for every event/model (`modelCurveParams`, `engine.js:1014-1038`), then `bandFromCurves` takes the pointwise 5/50/95 quantile across `si`. With the app's `bandSamples: 96`, an oral/gel/patch/injection custom band uses the first 96 stored draw indices via `% n` (`si = 0..95`), while a schedule containing sublingual is capped at 52 by

$$
n_{\rm band}=\min(96,\ 52)=52
\tag{5}
$$

because `scheduleCurve` sets `Math.min(options.bandSamples || 96, usesSublingual ? 52 : 313)`. This is not the same subsampling as the repeated-row `pickEvenly` path. Pairing the same index across different models is an implementation convention; no joint parameter correlation, shared residual or cross-route covariance model exists. There is no statistical justification for treating the resulting band as a confidence band for a combined-route quantity.

### 4.3 Metrics and scope

Each visible series gets its own metric group (`src/app-results.js:192-219`). For repeated rows:

- injection/transdermal: `metricsFromCurve` over the **last cycle** of the global window with cycle length equal to the row interval (or fixed wear interval);
- oral: `oralMetrics` on a 1,600-point scan of one interval with analytic average $AUC_\infty/(24T)$;
- sublingual: `sublingualMetrics` on a 0.25 h scan of one interval with trapezoidal average;
- custom: `scheduleCurve` whole-window metrics with peak/trough overwritten by whole-series extrema.

The metric cards show peak, trough, average and end per series with one decimal place (`fmt(value,1)`); they do not show a combined-series metric and do not show peak/trough time. The crosshair tooltip reads the exact (piecewise-linear) tooltip interpolation from each series' raw resampled arrays and displays one value per line dataset; it is not a sum. Chart.js uses `pointRadius: 0`, `tension: 0.08` (a small visual spline), no animation, and linear/logarithmic y options.

### 4.4 Units, dose bases and range restrictions

All route evaluators return the internal concentration unit pg/mL. The global unit selector multiplies every visible series' `y`, `p05`, `p95` and metric values by the same `unitFactor`: 1 for pg/mL and ng/L (ng/L is numerically identical) and 3.6713 for pmol/L (`engine.js:22, 1109-1112`; `src/app.js:118-119, src/app-chart.js:113-118, src/app-results.js:192-206`). The sum or overlay does not change these factors. The x-axis is days since the schedule origin; there is no per-route x conversion.

Dose bases remain those of the contributing route model: injection is **mg ester**, gel is **mg E2 per application**, oral is **mg E2 base**, sublingual is **mg E2**, and a patch is **mcg/day nominal release**. The Superimposition view does not convert dose bases; it adds concentrations only. The UI hint that "gel, oral, patches and injections can be mixed" refers to model choice, not to equating their dose units.

Per-route guards still apply through `repeatedCurve` and the route-specific evaluators (for example injection steady dose ≤120 mg ester, gel ≤6 mg E2, patch ≤400 mcg/day, oral/sublingual ≤15 mg E2, and route-specific horizon caps of 180/500/2000 days). The generic `scheduleCurve` path validates each event only against its shared dose cap of 500 and horizon cap of 3000 days; the app supplies 96 band samples for a custom schedule and 0.25 h, 3 h or 6 h grids depending on sublingual presence and horizon. The cross-route view does not add an extra global dose cap beyond those paths.

## 5. Worked four-route example

The following values are point-curve steady-state outputs for the documented preset, computed by the current `engine.js` on the same 56-day window. They are illustrative simulation outputs, not a combined-route recommendation or safety calculation.

| Row | Peak (pg/mL) | Trough (pg/mL) | Average (pg/mL) | End of window (pg/mL) | Metric scope |
|---|---:|---:|---:|---:|---|
| `EV` 6 mg q7d | 476.944278 | 167.871996 | 330.414734 | 167.871996 | last cycle |
| gel 0.75 mg q24h | 34.346667 | 27.235409 | 31.456204 | 27.235409 | last cycle |
| tw 50 mcg/day q3.5d | 45.910146 | 23.114493 | 35.068449 | 23.138858 | last cycle |
| oral 2 mg q12h | 155.354933 | 106.062035 | 133.882784 | 106.062035 | steady state |
| sublingual 1 mg q12h | 144.275171 | 0.480057 | 37.440739 | 0.480057 | steady state |

The native grid lengths are 1,345 (`EV`), 1,793 (gel), 5,377 (`tw`), 897 (oral), 5,377 (sublingual). The chart resamples all five to the 5,377-point 0.25 h common grid; no series is summed. The bands are separate: 96 draws each for `EV`/gel/`tw`/oral and 52 anchor sets for sublingual. The sublingual row remains explicitly exploratory even though its displayed curve looks numerically comparable.

For an arithmetic illustration only, if a reader externally sums those five resampled point curves, the sum at the shared cycle-boundary times 0, 7, 28, 49 and 56 days is 324.788355 pg/mL and its maximum on the common grid is 833.238870 pg/mL at 1.552083 d. These numbers are **not computed or displayed by the app**; they show why "superimposition" must not be read as a hidden sum. The only numeric addition the app performs is the event sum of a custom course. In the engine test's five-event, one-day example (`EV`, gel, `tw`, oral, sublingual all at day 0), `mix.y` equals the sum of the five component `scheduleCurve` outputs at the tested indices to within `1e-9` (`tests/engine.test.mjs:252-267`).

## 6. Code-to-claim map

| Claim | Implementation |
|---|---|
| Tab id is `legacy`; displayed label is `Superimposition` | `src/app.js:25, src/app.js:41-43, src/app.js:123-126`; `index.html:63` |
| Per-row repeated curves are separate series; no aggregate | `src/app-results.js:19-44, src/app-chart.js:113-150`; `engine.js:975-996` |
| Custom course sums event contributions | `engine.js:1040-1107`; `src/app-results.js:45-78` |
| Mixed custom rows run sequentially in table order | `src/app-controls.js:114-154`; `src/app-results.js:69-72`; `index.html:252` |
| `count = max(1, ceil((days-1e-9)/intervalDays))` | `src/app-controls.js:144-151` |
| Interval/absolute mode only for all-injection branch | `src/app-controls.js:104-129`; `engine.js:1040-1107` (event times already built) |
| Auto horizon: 14.1 d base, 28.2 d menstrual, 5×interval repeated, event+terminal, follow-up | `src/app-controls.js:158-177`; route terminal functions `engine.js:952-969` |
| Common chart grid uses minimum step and linear interpolation | `src/app-chart.js:13-34, src/app-chart.js:99-115` |
| Per-series metrics; no combined metrics | `src/app-results.js:192-219`; route metric functions |
| Units factor 3.6713 for pmol/L; ng/L identity | `engine.js:22, 1109-1112`; `src/app.js:118-119` |
| Per-draw cross-route band pairing | `engine.js:1014-1038, 1040-1107`; `engine.js:50-65` |
| Preset `superimposition-four-routes` rows/56 d | `src/assets/preset-library.js:3727`; `applyPreset` `src/app-controls.js:36-50` |
| Legacy groups counts and disabled card | `src/assets/preset-library.js`; `src/app.js:36-43, src/app-controls.js:17-34` |
| Test of five-route custom additivity | `tests/engine.test.mjs:252-267` |

## 7. Validation and limitations

### 7.1 Checks run

From the simulator package root:

- `node --test tests/engine.test.mjs` — **PASS**, 1 test file passed, 0 failed. Its final block builds a five-event `scheduleCurve` (`EV`, gel, `tw`, oral, sublingual at day 0, 7-day horizon, 0.125-day step, 48 band samples) and checks `mix.y` equals the sum of five single-event `scheduleCurve` outputs at indices 0, 1, 10, 30 and 56 within `1e-9`; it also checks `mix.bandSamples === 48`. Our direct probe reproduced zero maximum difference at those indices.
- `node tests/four_route_suite_parity.mjs` — **PASS**, 27/27 production scenarios with max central and band differences 0.0004999 pg/mL. The parity scenarios are **single-route** production scenarios; they do not contain a mixed-route total and therefore do not validate cross-route summation.
- Direct Node probes produced the 56-day example metrics, native grid lengths, the 0.25 h/5,377-point common grid, and the illustrative external sums in Section 5. The probe read the current data and engine only.

The report passed its internal implementation accuracy gate on 2026-12-27 at this snapshot (0 unresolved critical/major findings); the temporary verification log was deleted after acceptance. All checks are internal implementation checks, not independent or clinical validation.

### 7.2 Limitations

- **Not a fifth model.** The view has no independently parameterised combined-route model. It does not establish that real-world co-administration behaves additively. The warning that all outputs are low-confidence/exogenous applies to every route and to any combination.
- **Overlay versus sum.** The `Superimposition` tab's repeated-row preset contains five separate curves; no `C_total` or combined band/metrics is computed. Using the tab name as evidence for a combined-route exposure is incorrect.
- **Sequential phases are not non-overlapping pharmacokinetics.** The app starts later custom rows after the previous duration, but earlier drug remains in the superposed concentration after later phases begin; phase scheduling is not a clearance cutoff.
- **No cross-route covariance.** A custom band pairs the same draw index across routes and models; no correlation matrix or joint posterior is documented. The band is a pointwise envelope of an artificial draw-wise sum, not a confidence interval for the sum.
- **Sample-count mismatch and deterministic selection.** Repeated bands use `pickEvenly` subsets with route-specific counts (96/313, 96/2000, 52 anchors); custom bands use the first 96 (or 52 with sublingual) indices. Sublingual is assumption-grid, not a posterior.
- **Metric-scope heterogeneity.** Injection/transdermal metrics are last-cycle grid metrics; oral/sublingual use dedicated steady-state scans; custom uses whole-window metrics. Only the displayed peak/trough/average/end values are per-series; there is no common combined metric.
- **Units/dose bases.** Addition is in pg/mL concentration only. Dose units are route-specific (mg ester versus mg E2 versus mcg/day) and are not converted by this view. pmol/L conversion is a common multiplicate factor; ng/L is numeric identity.
- **Guards and grids.** The custom path uses the shared 500-dose/3000-day guards and app-chosen 3 h/6 h/0.25 h step; route-specific caps and default grids still matter when a row is a repeated row. A custom patch event can therefore be evaluated on a coarser transition grid than a repeated patch row.
- **No clinical use.** `Superimposition` is an educational/research display. It does not claim combined-route safety, efficacy, interactions, target attainment or individual prediction.

## 8. Resources

### 8.1 External sources

- [estrannaise.js — "ingredients" documentation](https://estrannai.se/docs/ingredients/) — the linear-superposition and periodic-chain background for the route models; not a source of a combined-route model.
- [estrannaise.js upstream repository](https://github.com/WHSAH/estrannaise.js) — inherited injectable/patch model provenance; third-party MIT notice in [`THIRD_PARTY_NOTICES.md`](../../THIRD_PARTY_NOTICES.md).
- [Chart.js 4.4.1 documentation](https://www.chartjs.org/docs/4.4.1/) — the separate-dataset line-chart rendering used for the overlay; presentation only.

### 8.2 Project artifacts consulted

| Artifact | SHA-256 | What it supports |
|---|---|---|
| `src/engine.js` | `a05f810b04ad1dd5e843feeb007dc8d8abca27ca98715c090c751bd1557e08e1` | Shared engine core: data reference, constants and numerical helpers |
| `src/engine-injection.js` | `75a681e2301b15d3ee6213dbcb76f7152c6ffabc0c4852adf6aaf17d5aae47a8` | Injectable esters: makeExpDD2, point/steady/schedule/curve evaluators and bands |
| `src/engine-oral.js` | `9d8e5c964417b61903117d83c9ca6d1813af1d2caa3030ee73a6fd4ebfe7974d` | Oral route: auc scale, Bateman shape, finite/repeated/steady evaluation and metrics |
| `src/engine-sublingual.js` | `2e06f080cefd649e3a8fa0f863773dcf5547d74dbb615e0bde32dae1c17e650b` | Exploratory sublingual route: anchor curves, steady state, metrics, band and warnings |
| `src/engine-transdermal.js` | `d367e1aa27c49020d1e04fc558746bdd9d0e5348a6ac0e9f209d469976b8f62b` | Transdermal gel/patch engine: transition, events, periodic DD2, finite and steady curves |
| `src/engine-schedule.js` | `275152286a935bc99466f5b9e55af0ee7b5bfc9ae847b7f2e4755a9682a4ce60` | Route dispatch, repeatedCurve, scheduleCurve, unit conversion and frozen public API |
| `src/app.js` | `932e0668c9b62cf2d73025e85a3189c9ef8954987c4c284ed354b74f4cc0e82a` | Shared UI state, constants, data references and helper functions |
| `src/app-controls.js` | `e5006ba34d7f97bb80bdc8146fa7f85062c35e4a93c5295253db1ef622fed1eb` | Preset selection, control synchronization, custom schedules and auto-horizon helpers |
| `src/app-tables.js` | `739be812af40cdc13d1786fec44be1beef377e62860c6c2235998cf464617a4a` | Repeated/custom dose-table DOM editing |
| `src/app-results.js` | `acbf02e4355dcf3b3e7ff230e92d3783f09699d6f7dfd190e63315b07040b19c` | Result assembly (`buildResult` 19-112), metrics, notice, schedule and method rendering |
| `src/app-chart.js` | `fe155cdfa8977d077a7dfff7d4964213a2b7c268a5ea820f822184097ac45079` | Resampling (13-34), tooltip/chart rendering (99-257), CSV export (259-286), theme and share URL |
| `src/app-init.js` | `5ef5cc95c7d239756e72f3dfd92b3e4c4c9f36f879a8c53b1e140fa978a9d1fc` | Event wiring (16-57) and startup (59-78) |
| `src/assets/model-data.js` | `981295c7b8231cd375827380f5d1dd115dfacffcf71ac08d120dc868c2a79966` | Route point/wide arrays and sublingual anchors used by every component |
| `src/assets/preset-library.js` | `04c47fe5da87ae568b3af49c8ce8a63f2a44958df4e4a52c920ee12e95203393` | `ester-monotherapies` (93), `superimposition-four-routes` (3727), group/count data |
| `index.html` | `43d9d8d4435f823fe2170345590c8ebbd6f88af92a71e88419035c872d9b372b` | Tab label and custom-table "all custom rows are summed" hint (63, 239, 252); scripts at 9–23 |
| `tests/engine.test.mjs` | `d9d844a1290c7f3f24e0036a5dd0143069d24130e6868dbe69c6b5a8680e3717` | Five-route custom-additivity test (252-267) and route checks |
| `tests/four_route_suite_parity.mjs` | `22527fcda156e83b2657c22023e425acf4de107d5ec561514588412b82534314` | 27/27 single-route parity |
| `tests/data/four_route/` | matrix `5588d920a84164cbb84d67e4c10cbc6e9f7da5a1f4fd583e853568daeb6babc1` | Local scenario inputs and outputs |
| Route reports in this directory | — | Injection, transdermal, oral and sublingual derivations and their internal accuracy logs |
| Workspace calculator README and integration/evidence records (not included in this package) | — | Preset provenance and historical integration context |

No old narrative report iterations were used as a source of numbers; all numerical claims above were checked against the current engine, data, preset library, app and tests.
