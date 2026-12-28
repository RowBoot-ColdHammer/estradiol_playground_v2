# Superimposition: additive calculation and display report

**Report date:** 2026-12-28<br>
**Checkout:** branch `work/estradiol-sim-layout-20261227`, `HEAD` `3981f115ee1ba79bb8a2644f464ff2329e57f232`<br>
**Covered view:** the **Superimposition** tab (internal tab id `legacy`) and the `scheduleCurve` additive path<br>
**Status:** educational/research calculation view only. This is not a fifth pharmacokinetic model, not medical advice, not a dosing tool, and not evidence of combined-route safety, efficacy, interaction or individual prediction.<br>
**Accuracy gate:** internal implementation pass on 2026-12-28 at this snapshot (0 unresolved critical/major findings); the temporary verification log was deleted after acceptance.

## 1. What the Superimposition view is — and what it is not

`Superimposition` is the user-facing name of the tab whose internal id remains `legacy` (`src/assets/preset-library.js`; `src/ui/context.js:24-30, src/ui/context.js:41-58, src/ui/context.js:193-195`). It is a **display and schedule view over the existing route models**, not a new kinetic model:
it has no state variables, parameters, dose-response or clearance term of its own. The view offers repeated-dose rows, finite custom rows, legacy preset cards and one-click examples; all calculations are delegated to the same route evaluators described in the four route reports.

The word "superimposition" is used in two distinct senses, and the implementation keeps them separate:

1. **Overlay display of repeated rows.** A repeated-dose row becomes one model series with its own parameters, band and metrics. The chart puts several such series on one shared time axis. For the documented `superimposition-four-routes` preset this means **five separate curves** — injectable EV, gel, `tw` patch, oral and exploratory sublingual — not one summed total curve. `buildResult` pushes one object per repeated row (`src/ui/results.js:41-76`), and `renderChart` emits separate line and band datasets for every series (`src/ui/chart.js:163-217`); no aggregate/total series is created.
2. **Arithmetic event superposition.** A **custom** course is evaluated by `scheduleCurve`, which adds the concentration contribution of every event at each requested time (`src/pk/api.js:269-361`). `buildResult` creates one summed custom series (`src/ui/results.js:78-119`). The UI hint "all custom rows are summed" refers to this path (`index.html:227`).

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

This is what `scheduleCurve` computes with `renderForSample(-1)` for the point curves (`src/pk/api.js:269-361`). Per-event formulas are:

- **injection** $r=\mathrm{inj}$: $C=D_e s\,k_1k_2\,\operatorname{dd2}(t-t_e)$ for $t>t_e$; the code uses `makeExpDD2` and a loop over grid points after the event (`src/pk/api.js:294-302`).
- **oral**: $C=\mathrm{AUC}_\infty(D_e)\,\phi(t-t_e)$, where $\phi$ is the normalized Bateman shape (`src/pk/api.js:303-309`).
- **sublingual**: $C=D_e S(e^{-k_e\Delta}-e^{-k_a\Delta})$ for $\Delta=(t-t_e)\cdot24$ h (`src/pk/api.js:310-316`).
- **gel**: $C=D_e d k_1k_2\,\operatorname{dd2}(24(t-t_e))$, with hourly rates (`src/pk/api.js:317-323`).
- **patch `tw`/`ow`**: a bolus at $t_e$ with depot removal at $t_e+W$ on the supplied grid step; this contribution is added separately for each event by `addPatchEventContribution` (`src/pk/api.js:208-231`). It clears only the patch depot $x_1$ at removal and retains $x_2,x_3$.

The injection, oral and sublingual single-event branches use the condition `age > 0`; a grid point exactly at the event time receives no contribution from that event. The patch branch uses the discrete transition described in the transdermal report and its own add/removal indices.

### 2.2 Repeated steady-state rows are not summed

`repeatedCurve` (`src/pk/api.js:175-206`) maps each repeated row to its route-specific steady-state evaluator: injection closed form, gel analytic periodic chain, patch pre-roll periodic state, oral periodic expression or exploratory sublingual periodic expression. `buildResult` stores each result as a separate `series` element, with its own `x`, `y`, `band`, `metrics` and label (`src/ui/results.js:41-76`). The chart renders each element as its own dataset. There is **no** final `Σ` series, no composite `C_total(t)`, no summed band and no combined metric card. A caller who wants a numeric combination of repeated rows must compute it outside this view.

For each repeated row, the steady-state mathematical object is the infinite-dose sum for that model alone (the derivations are in the route reports). In this view the same time origin and the same global horizon are used for every row, but the periodic phases of different rows are not aligned to one another by any shared dosing history; each model's phase is its own. That is harmless for a visual overlay, but it means that there is no single periodic cycle defined for a hypothetical combined steady state.

### 2.3 Custom event sums

The custom series is built by `scheduleCurve(options)` from an event list. It:

1. validates a non-empty event array, a positive finite horizon (≤3000 days), each dose $0<D\le500$ and each finite, non-negative event time (`src/pk/api.js:269-288`);
2. sorts events by `timeDays` (`src/pk/api.js:288`);
3. creates the common grid $x_i=i\Delta t$ with `stepDays` supplied by the caller (default 0.125 d) and $n=\operatorname{round}(H/\Delta t)+1$;
4. adds each event contribution at every grid point with age $>0$ (patch events use the discrete recursion with stepHours = stepDays×24);
5. derives the band by repeating step 4 for draw index `si`, using the same `si` for every event and model, then taking pointwise quantiles (`src/pk/api.js:269-361`).

A cross-route custom schedule therefore **does** have one numeric total series and one summed band per draw index. The band is not a posterior for a combined-route model; it is the pointwise quantile of the artificial sum of each event's same-index stored draw. There is no cross-route covariance model.

## 3. All schedule types and their exact semantics

### 3.1 Repeated rows

A repeated row is `{model, dose, every, everyUnit, showCurve, showBand}`. `repeatedCurve` converts `every` to days (`intervalDaysFrom`: hours ÷ 24; days unchanged), validates the fixed patch interval (3.5 or 7 days) and sends the row to the appropriate steady-state evaluator. The global window is `state.windowMode` (30, 56, 112 or auto); not per-row. Preset `windowDays` sets that global value when the preset is applied (`src/ui/controls.js:51-74`). The four-route preset uses 56 days.

The route-specific metrics scopes returned by the evaluators differ: injection and transdermal repeated curves return `metricsScope: "last cycle"`, while oral and sublingual return `"steady state"`; the UI label in `metricCards` reflects this (`src/ui/results.js:331-384`). For a custom series the scope is `"window"`. The internal `peakTimeDays`/`troughTimeDays` fields are not displayed in the metric cards. For injection/transdermal they are absolute grid times in the final cycle; for oral and sublingual cycle-relative times are returned by their dedicated metric helpers. Do not compare those time fields across routes as if they had one convention.

### 3.2 Custom rows — all-injection path

If **every** custom row is an injection model, `buildCustomSchedule` preserves the historical all-injection convention (`src/ui/controls.js:190-205`):

- `customTimes(rows)` (`src/ui/controls.js:176-188`) uses **interval mode** to put the first row at day 0, ignore the first row's time, and add each later row's `time` (converted hours→days) cumulatively; **absolute mode** uses each row's converted time from day 0;
- one event is created per row; there is no duration loop;
- `state.customMode` is the only mode switch applied in this branch.

This path is why the legacy injection-only presets and all-injection custom tables keep their old timing semantics.

### 3.3 Custom rows — mixed / non-injection path

If **any** custom row uses oral, gel, patch or sublingual, `buildCustomSchedule` takes the sequential-phase branch (`src/ui/controls.js:207-231`):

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

The legacy tab's preset groups are `estrannaise` (29 records, two of them hidden helpers `empty` and `default`), `old-washout` (3) and `superimposition` (1). After hidden records are removed, the tab shows 31 cards, 30 enabled and one disabled (`peak-eb-brainworms`). The default heading preset for the tab is `ester-monotherapies` (`ROUTE_DEFAULT.legacy`, `src/ui/context.js:31-37`), which has six repeated injection rows (`EV`, `EEn` at two intervals, `EC`, `EUn`, `EUn casubq`). Other legacy groups include:

- `patch-monotherapy`: two repeated patch rows (`tw` and `ow`) with bands; it is the only estrannaise-group legacy preset with non-injection repeated rows (the four-route example also has non-injection repeated rows);
- the three `old-washout` presets: finite injection-only custom courses in absolute-day mode, with `followupDays: 240`; their auto horizon includes the last event time plus 240 days (`src/ui/controls.js:236-258`);
- `superimposition-four-routes`: five repeated rows over 56 days, the documented four-route/five-curve example (Section 7);
- the remaining visible `estrannaise` presets are injection-only custom or repeated tables (including missed-dose, loading-dose and menstrual-timing comparison examples); their entry-level `customDoses.timeMode` is `intervals` except the two menstrual-timing presets, which are `absolute` (preset library data).

Legacy presets are simply preset records: `applyPreset` copies their `repeatedDoses` and `customDoses` into the normal tables and sets `windowMode`, `customMode`, `showMenstrual` and `followupDays` (`src/ui/controls.js:51-74`). They do not invoke a second calculation path.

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

then linearly resamples every visible series' `y`, `p05` and `p95` onto that grid (`src/ui/chart.js:24-55, src/ui/chart.js:147-156`). For the example $\Delta x=0.25$ h, $N_{\rm common}=5377$. Values beyond a source endpoint are clamped to the endpoint. The resampling is display alignment, not a new dose calculation.

The common grid is **not** an arithmetic sum. Each series' resampled line/band is added to Chart.js as a separate dataset; `renderChart` pushes separate entries for every series (`src/ui/chart.js:163-217`). CSV export does not even resample to the common grid: it uses the first visible series' x-array and per-series index arrays (`src/ui/chart.js:413-454`), a known mixed-grid caveat.

### 4.2 Band construction

For a repeated row, the band belongs to that row's model draws only: injection uses a deterministic `pickEvenly` subset of 313 draws (96 in the UI), gel/patch use 96 of 2,000 wide draws, oral uses 96 of 2,000 wide draws, and sublingual uses all 52 anchor sets (the dedicated sublingual evaluator ignores the requested sample count). Each band is computed pointwise from sorted draws using the linear-interpolation quantile formula

$$
Q(p)=v_{\lfloor j\rfloor}+(v_{\lceil j\rceil}-v_{\lfloor j\rfloor})(j-\lfloor j\rfloor),
\quad j=(n-1)p,
\quad p\in\{0.05,0.50,0.95\}.
\tag{4}
$$

Repeated-row bands are never combined across rows; the chart draws each `p05`/`p95` envelope separately. They are model parameter or anchor-assumption envelopes, not calibrated confidence intervals.

For a **custom** column, `scheduleCurve` builds bands differently: for each draw index `si` it evaluates the entire summed event list using the same `si` for every event/model (`modelCurveParams`, `src/pk/api.js:233-262`), then `bandFromCurves` takes the pointwise 5/50/95 quantile across `si`. With the app's `bandSamples: 96`, an oral/gel/patch/injection custom band uses the first 96 stored draw indices via `% n` (`si = 0..95`), while a schedule containing sublingual is capped at 52 by

$$
n_{\rm band}=\min(96,\ 52)=52
\tag{5}
$$

because `scheduleCurve` sets `Math.min(options.bandSamples || 96, usesSublingual ? 52 : 313)`. This is not the same subsampling as the repeated-row `pickEvenly` path. Pairing the same index across different models is an implementation convention; no joint parameter correlation, shared residual or cross-route covariance model exists. There is no statistical justification for treating the resulting band as a confidence band for a combined-route quantity.

### 4.3 Metrics and scope

Each visible series gets its own metric group (`src/ui/results.js:331-384`). For repeated rows:

- injection/transdermal: `metricsFromCurve` over the **last cycle** of the global window with cycle length equal to the row interval (or fixed wear interval);
- oral: `oralMetrics` on a 1,600-point scan of one interval with analytic average $AUC_\infty/(24T)$;
- sublingual: `sublingualMetrics` on a 0.25 h scan of one interval with trapezoidal average;
- custom: `scheduleCurve` whole-window metrics with peak/trough overwritten by whole-series extrema.

The metric cards show peak, trough, average and end per series with one decimal place (`fmt(value,1)`); they do not show a combined-series metric and do not show peak/trough time. The crosshair tooltip reads the exact (piecewise-linear) tooltip interpolation from each series' raw resampled arrays and displays one value per line dataset; it is not a sum. Chart.js uses `pointRadius: 0`, `tension: 0.08` (a small visual spline), no animation, and linear/logarithmic y options.

### 4.4 Units, dose bases and range restrictions

All route evaluators return the internal concentration unit pg/mL. The global unit selector multiplies every visible series' `y`, `p05`, `p95` and metric values by the same `unitFactor`: 1 for pg/mL and ng/L (ng/L is numerically identical) and 3.6713 for pmol/L (`src/pk/core.js:13, src/pk/api.js:363-368`; `src/ui/context.js:184-189, src/ui/chart.js:152-161, src/ui/results.js:331-360`). The sum or overlay does not change these factors. The x-axis is days since the schedule origin; there is no per-route x conversion.

Dose bases remain those of the contributing route model: injection is **mg ester**, gel is **mg E2 per application**, oral is **mg E2 base**, sublingual is **mg E2**, and a patch is **mcg/day nominal release**. The Superimposition view does not convert dose bases; it adds concentrations only. The UI hint that "gel, oral, patches and injections can be mixed" refers to model choice, not to equating their dose units.

Per-route guards still apply through `repeatedCurve` and the route-specific evaluators (for example injection steady dose ≤120 mg ester, gel ≤6 mg E2, patch ≤400 mcg/day, oral/sublingual ≤15 mg E2, and route-specific horizon caps of 180/500/2000 days). The generic `scheduleCurve` path validates each event only against its shared dose cap of 500 and horizon cap of 3000 days; the app supplies 96 band samples for a custom schedule and 0.25 h, 3 h or 6 h grids depending on sublingual presence and horizon. The cross-route view does not add an extra global dose cap beyond those paths.

## 5. Worked four-route example

The following values are point-curve steady-state outputs for the documented preset, computed by the current `src/pk/` implementation on the same 56-day window. They are illustrative simulation outputs, not a combined-route recommendation or safety calculation.

| Row | Peak (pg/mL) | Trough (pg/mL) | Average (pg/mL) | End of window (pg/mL) | Metric scope |
|---|---:|---:|---:|---:|---|
| `EV` 6 mg q7d | 476.944278 | 167.871996 | 330.414734 | 167.871996 | last cycle |
| gel 0.75 mg q24h | 34.346667 | 27.235409 | 31.456204 | 27.235409 | last cycle |
| tw 50 mcg/day q3.5d | 45.910146 | 23.114493 | 35.068449 | 23.138858 | last cycle |
| oral 2 mg q12h | 155.354933 | 106.062035 | 133.882784 | 106.062035 | steady state |
| sublingual 1 mg q12h | 144.275171 | 0.480057 | 37.440739 | 0.480057 | steady state |

The native grid lengths are 1,345 (`EV`), 1,793 (gel), 5,377 (`tw`), 897 (oral), 5,377 (sublingual). The chart resamples all five to the 5,377-point 0.25 h common grid; no series is summed. The bands are separate: 96 draws each for `EV`/gel/`tw`/oral and 52 anchor sets for sublingual. The sublingual row remains explicitly exploratory even though its displayed curve looks numerically comparable.

For an arithmetic illustration only, if a reader externally sums those five resampled point curves, the sum at the shared cycle-boundary times 0, 7, 28, 49 and 56 days is 324.788355 pg/mL and its maximum on the common grid is 833.238870 pg/mL at 1.552083 d. These numbers are **not computed or displayed by the app**; they show why "superimposition" must not be read as a hidden sum. The only numeric addition the app performs is the event sum of a custom course. In the engine test's five-event, one-day example (`EV`, gel, `tw`, oral, sublingual all at day 0), `mix.y` equals the sum of the five component `scheduleCurve` outputs at the tested indices to within `1e-9` (`tests/engine.test.mjs:330-352`).

## 6. Code-to-claim map

| Claim | Implementation |
|---|---|
| Tab id is `legacy`; displayed label is `Superimposition` | `src/ui/context.js:24-30, src/ui/context.js:41-58, src/ui/context.js:193-195`; `index.html:50-51` |
| Per-row repeated curves are separate series; no aggregate | `src/ui/results.js:41-76, src/ui/chart.js:152-217`; `src/pk/api.js:175-206` |
| Custom course sums event contributions | `src/pk/api.js:269-361`; `src/ui/results.js:78-119` |
| Mixed custom rows run sequentially in table order | `src/ui/controls.js:190-232`; `src/ui/results.js:109-112`; `index.html:240` |
| `count = max(1, ceil((days-1e-9)/intervalDays))` | `src/ui/controls.js:225-229` |
| Interval/absolute mode only for all-injection branch | `src/ui/controls.js:176-205`; `src/pk/api.js:269-361` (event times already built) |
| Auto horizon: 14.1 d base, 28.2 d menstrual, 5×interval repeated, event+terminal, follow-up | `src/ui/controls.js:236-261`; route terminal functions `src/pk/api.js:150-168` |
| Common chart grid uses minimum step and linear interpolation | `src/ui/chart.js:24-55, src/ui/chart.js:147-156` |
| Per-series metrics; no combined metrics | `src/ui/results.js:331-384`; route metric functions |
| Units factor 3.6713 for pmol/L; ng/L identity | `src/pk/core.js:13, src/pk/api.js:363-368`; `src/ui/context.js:184-189` |
| Per-draw cross-route band pairing | `src/pk/api.js:233-262, src/pk/api.js:269-361`; `src/pk/core.js:60-81` |
| Preset `superimposition-four-routes` rows/56 d | `src/assets/preset-library.js:3727`; `applyPreset` `src/ui/controls.js:51-74` |
| Legacy groups counts and disabled card | `src/assets/preset-library.js`; `src/ui/context.js:40-58, src/ui/controls.js:30-49` |
| Test of five-route custom additivity | `tests/engine.test.mjs:330-352` |

## 7. Validation and limitations

### 7.1 Checks run

From the simulator package root:

- `node --test tests/engine.test.mjs` — **PASS**, 1 test file passed, 0 failed. Its final block builds a five-event `scheduleCurve` (`EV`, gel, `tw`, oral, sublingual at day 0, 7-day horizon, 0.125-day step, 48 band samples) and checks `mix.y` equals the sum of five single-event `scheduleCurve` outputs at indices 0, 1, 10, 30 and 56 within `1e-9`; it also checks `mix.bandSamples === 48`. Our direct probe reproduced zero maximum difference at those indices.
- `node tests/four_route_suite_parity.mjs` — **PASS**, 27/27 production scenarios with max central and band differences 0.0004999 pg/mL. The parity scenarios are **single-route** production scenarios; they do not contain a mixed-route total and therefore do not validate cross-route summation.
- Direct Node probes produced the 56-day example metrics, native grid lengths, the 0.25 h/5,377-point common grid, and the illustrative external sums in Section 5. The probe read the current data and engine only.

The report passed its internal implementation accuracy gate on 2026-12-28 at this snapshot (0 unresolved critical/major findings); the temporary verification log was deleted after acceptance. All checks are internal implementation checks, not independent or clinical validation.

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
| `src/pk/core.js` | `f3d4f87c2f1de8f364219f72ff0548cb218652bc5c5669b5cd6c23ced96014fc` | Shared PK core: model-data reference, units constant, input guards, time grid, quantile/band and metric helpers |
| `src/pk/injection.js` | `81e034e714c1968e77fc1a2c5ac4212e710099b35249faeb8478736b24b08ed7` | Injectable route and shared limit-safe divided-difference builder |
| `src/pk/oral.js` | `3499a9794499c220c6d340b33f44c62c6499b65f365ebf95437e71cdb4fc8ea9` | Oral route: saturable AUC scale, Bateman shape, finite/repeated/steady evaluation and metrics |
| `src/pk/sublingual.js` | `c9f25b68734f7f5ad1265028891642a72585442e38a1972cd461026b4d307a3c` | Exploratory sublingual route: anchor curves, steady state, metrics, band and warnings |
| `src/pk/transdermal.js` | `0b714ce53356dcff7ec83f8c2911b2dafa28559fa205c5dceaa5b2f2bea6744b` | Transdermal gel/patch route: transition, events, periodic DD2, finite and steady curves |
| `src/pk/api.js` | `ea1e145d8815d67a734a3f730898c7f694a19a8476d1843bc21ba9c865f7dae4` | Route dispatch, repeatedCurve, scheduleCurve, unit conversion and frozen public API |
| `src/ui/main.js` | `ef7a7abd4dbdd9a7ff5b30c40ad739b5be74ed198530ac5511f2ff6fa2f9d0e3` | Browser ES-module entry point |
| `src/ui/context.js` | `b7a115738e6d6f5961ad634f1712caf4fe22f498e5e8998fff72e0b745d11bdc` | Shared UI state, constants, data references and helper functions |
| `src/ui/controls.js` | `2fb799c720e9430eb08574828ff535e629ec89b766e58f2452f7841d37d8b3eb` | Preset/control synchronization, custom schedule construction and auto-horizon helpers |
| `src/ui/tables.js` | `79193d8c52e1fc46763d28692798b2451105eb8ae08bf1e27f25dea312235d08` | Repeated/custom dose-table DOM editing |
| `src/ui/results.js` | `d4ae7473fcc8b8d12f7a7e3031b66d317438f4b5ea26f7263ba47908cfac9ac7` | Result assembly, metric cards, warnings and schedule/method rendering |
| `src/ui/chart.js` | `e7125b91b8c1e3f5572dc1f1309b73031795d5576f4f1b155c43e26ca3cdc166` | Resampling, Chart.js rendering, CSV export, theme and share URL |
| `src/ui/bootstrap.js` | `67ec1c6a4f4e66d00e957e7cf77e328ea6f1bec3e50bab62474f0da8f87f5b09` | Event wiring and startup |
| `src/reference/panel.js` | `959e2e7e8b4cb839ab4cb3408c53ffc0e2626b4ab2f25486f5c1230061c081c6` | Opt-in reference/test panel controller; not part of the production route math |
| `src/vendor/chart.umd.min.js` | `81ffafe13c37e1b25793b020d446f4d9739b949dadb7f9f79d709a0cad781c2f` | Vendored Chart.js 4.4.1 bundle; rendering only |
| `src/assets/model-data.js` | `981295c7b8231cd375827380f5d1dd115dfacffcf71ac08d120dc868c2a79966` | Route point/wide arrays and sublingual anchors used by every component |
| `src/assets/preset-library.js` | `e0b62ee69484c61b044c8626125c4449e13ccae02b09563af4454871a3cacf9e` | `ester-monotherapies`, `superimposition-four-routes`, group/count data |
| `tests/engine.test.mjs` | `1e8468bdb5547e38be1abdac170d6efee0769be6a4a9f781262b666799da4183` | Five-event additivity check and route checks |
| `tests/four_route_suite_parity.mjs` | `58e91b2381753bd69f987c1679af1a6aeb75ed3192b8710b4c814279d4d2456a` | 27/27 single-route parity |
| `index.html` | `78e4fdc3f033d72d1456794bfbabb0d615acfeaaf66367c7a37ebab43368981e` | Tab label, custom-table hint and script order |
| `tests/data/four_route/` | matrix `5588d920a84164cbb84d67e4c10cbc6e9f7da5a1f4fd583e853568daeb6babc1` | Local scenario inputs and outputs |
| `tests/data/four_route/outputs/sublingual_scenarios.csv` | `3731b5c32e249cc9e7b62fa1aabe0bd565d98aa48795741ed01a7f8b22400818` | Sublingual reference curves used by parity |
| `tests/data/four_route/outputs/sublingual_summary.json` | `49579ddaa9260a578f95ee99163053968ad98b281efd2f5c62a5ed5761a4c906` | Sublingual reference metrics used by parity |
| Simulator README (`README.md`) | `a5ce3aecd05513e8796b3e5904f3f05caa205c55674f4586cc4d8374227095fd` | Preset provenance, route status and numeric anchors |
| Workspace lineage table `PARAMETERS.csv` (not included in this package) | `69924fc96e79f0a99ebc61d171bd7c1a4cf6fe75545cda743fd1ccd2b1548714` | Per-parameter provenance and units |
| Route reports in this directory | — | Injection, transdermal, oral and sublingual derivations and their internal accuracy gates |
| Workspace integration/evidence records (not included in this package) | — | Preset provenance and historical integration context |

No old narrative report iterations were used as a source of numbers; all numerical claims above were checked against the current `src/pk/`, `src/ui/`, `model-data.js`, `preset-library.js` and test files.
