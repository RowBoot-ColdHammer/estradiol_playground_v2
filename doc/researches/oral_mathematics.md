# Oral estradiol: saturable Bateman-shape mathematical report

**Report date:** 2026-12-28<br>
**Checkout:** branch `work/estradiol-sim-layout-20261227`, `HEAD` `3981f115ee1ba79bb8a2644f464ff2329e57f232`<br>
**Route covered:** `oral` — the production `ORAL-SAT-M0` saturable oral E2 model<br>
**Status:** educational/research model only; **LOW CONFIDENCE**. The production oral model is a project-local summary-statistic fit, not an individual-level or population PK model. This is not medical advice, not a dosing tool, and not a validated individual prediction.<br>
**Accuracy gate:** internal implementation pass on 2026-12-28 at this snapshot (0 unresolved critical/major findings); the temporary verification log was deleted after acceptance.

## 1. Scope and status

The `oral` route is a one-compartment Bateman-shape model with a saturable single-dose exposure scale. It is exposed in the **Oral** tab through three presets: `4mg_2x2` (2 mg E2 every 12 h, 4 mg/day), `6mg_3x2` (2 mg E2 every 8 h, 6 mg/day) and `8mg_2x4` (4 mg E2 every 12 h, 8 mg/day), each with a 30-day window. A repeated-dose row is evaluated as a **periodic steady-state** curve (`repeatedCurve` → `oralSteadyCurve`); a finite custom course uses `scheduleCurve` and superposes finite single-dose curves.

Dose is **mg E2 base**, not mg estradiol valerate. The oral model's point estimate is

$$
(A,K,k_a,k_e)=(6240.883342462801\ \text{pg}\cdot\text{h/mL},\ 5.769088715288177\ \text{mg},\ 0.9348311638979763\ \text{h}^{-1},\ 0.045026686733979235\ \text{h}^{-1}),
$$

with 2,000 stored wide draws. The model and its bands are labelled **LOW CONFIDENCE**: the fit is to published summary statistics, not individual concentration-time data; the wide band includes deliberate inflation and is not a calibrated confidence interval. The model contains no food, formulation, enterohepatic-recycling, multiple-peak, interaction, assay or between-person effect. The output is an exogenous plasma E2 increment above a zero baseline.

The interpreter reports this model as fitted locally to 33 published summary observations (the earlier v1 used 48); the fit includes mixed populations and assays. That provenance is stated here as context and is not an independent validation.

## 2. Model structure and assumptions

### 2.1 Saturable exposure scale

For a single oral dose $D$ (mg E2 base), the model defines the total single-dose area

$$
\mathrm{AUC}_\infty(D)=\frac{A\,D}{K+D}\quad\text{(pg}\cdot\text{h/mL)},\qquad A>0,\ K>0.
\tag{1}
$$

$A$ is the limiting exposure as $D\to\infty$ (pg·h/mL), $K$ is the dose giving half of that limit (mg), and $A/K$ is the low-dose slope. Equation (1) is a phenomenological saturation law, not a mechanistically fitted Michaelis–Menten elimination model. The empirical fit is usually described as "saturable" in this restricted sense: the total exposure per dose is sublinear because the model uses $AUC_\infty(D)$ directly.

### 2.2 One-compartment Bateman shape

Let $G(t)$ be the amount available for absorption, $k_a$ the first-order absorption rate, $k_e$ the elimination rate, $V$ the apparent volume, and $F$ bioavailability. A standard one-compartment first-order absorption model is

$$
\frac{dG}{dt}=-k_aG,\qquad
\frac{dC}{dt}=\frac{k_a}{V}G-k_e C,
\qquad G(0)=F D,\quad C(0)=0.
\tag{2}
$$

For $k_a\ne k_e$ this gives

$$
C(t)=\frac{F D\,k_a}{V(k_a-k_e)}
\left(e^{-k_e t}-e^{-k_a t}\right).
\tag{3}
$$

The total area is $\int_0^\infty C(t)\,dt=FD/(Vk_e)$. Writing that area as the model's $AUC_\infty(D)$ gives the normalised shape used by the implementation:

$$
C(t)=AUC_\infty(D)\,
\frac{k_a k_e}{k_a-k_e}
\left(e^{-k_e t}-e^{-k_a t}\right),
\qquad t\ge0,
\tag{4}
$$

with $C(0)=0$ and $\int_0^\infty C(t)\,dt=AUC_\infty(D)$. The factor $F/V$ is not separately identifiable; it is absorbed into the fitted $AUC_\infty(D)$. In the equal-rate limit $k_a=k_e=k$, (4) becomes

$$
C(t)=AUC_\infty(D)\,k^2 t\,e^{-kt}.
\tag{5}
$$

The implementation evaluates (4) in the numerically stable form

$$
\frac{k_a k_e}{k_a-k_e}(e^{-k_e t}-e^{-k_a t})
=
k_a k_e\,t\,e^{-k_e t}\,
\frac{1-e^{-(k_a-k_e)t}}{(k_a-k_e)t},
\tag{6}
$$

using `-Math.expm1(-(k_a-k_e)t)` for the last factor. When $|k_a-k_e|\le 10^{-8}\max(|k_a|,|k_e|,10^{-300})$, it switches to (5) with $k=(k_a+k_e)/2$. All time-dependent functions convert the argument from days to hours (`t = tDays * 24`).

The symbols are:

| Symbol | Code | Meaning | Unit |
|---|---|---|---|
| $D$ | `doseMgE2` | oral E2 dose | mg E2 base |
| $A$ | `params[0]` | limiting AUC for large dose | pg·h/mL |
| $K$ | `params[1]` | dose at half-saturation | mg E2 |
| $k_a$ | `params[2]` | absorption rate | h$^{-1}$ |
| $k_e$ | `params[3]` | elimination rate | h$^{-1}$ |
| $\mathrm{AUC}_\infty(D)$ | `oralAUCInf` | total single-dose area | pg·h/mL |
| $\tau$ | `intervalDays * 24` | dosing interval | h |
| $C(t)$ | `y` | plasma E2 increment | pg/mL |

The model assumptions are:

- $\mathrm{AUC}_\infty(D)$ is the only dose-dependent quantity; $k_a$ and $k_e$ are assumed dose-independent.
- Absorption is a single first-order phase; there is no second absorption phase, swallowing/first-pass kinetic model, food or formulation term.
- Successive doses are superposed linearly through the fixed-dose single-dose shape; changing $D$ changes $AUC_\infty(D)$, so the total response is not globally linear in dose.
- The model is a summary-statistic fit and includes mixed populations, assays and feeding states in its fitting data; those effects are not separately modelled.
- The output is exogenous plasma E2 above zero; no endogenous baseline or assay calibration is added.

## 3. Single-dose mathematics

### 3.1 Solution of the one-compartment system

Eliminating $G$ from (2) gives $C$ the standard convolution of a first-order input with first-order elimination. For $k_a\ne k_e$,

$$
C(t)=\frac{F D k_a}{V(k_a-k_e)}
\left(e^{-k_e t}-e^{-k_a t}\right),\qquad t\ge0,
\tag{7}
$$

which is (3). The Laplace transform is

$$
\widehat C(p)=\frac{F D k_a/V}{(p+k_a)(p+k_e)}.
\tag{8}
$$

The area follows by setting $p=0$: $\widehat C(0)=FD/(Vk_e)=AUC_\infty(D)$. Replacing that area by (1) gives the implementation's single-dose function

$$
C_{\rm single}(t;D)=AUC_\infty(D)\,
\frac{k_a k_e}{k_a-k_e}
\left(e^{-k_e t}-e^{-k_a t}\right).
\tag{9}
$$

The peak time for $k_a\ne k_e$ is the usual

$$
t_{\max}=\frac{\ln(k_a/k_e)}{k_a-k_e},
\tag{10}
$$

and the peak is $C_{\rm single}(t_{\max};D)$. These closed forms are useful for clarity; the engine itself evaluates (9) and scans for metrics.

### 3.2 Equal-rate limit

Write the shape (4) as

$$
\phi(t)=\frac{k_a k_e}{k_a-k_e}(e^{-k_e t}-e^{-k_a t}).
$$

As $k_a\to k_e=k$, l'Hôpital gives $\phi(t)=k^2 t e^{-kt}$, which is the code branch (5). The branch threshold is

$$
|k_a-k_e|\le 10^{-8}\max(|k_a|,|k_e|,10^{-300}).
\tag{11}
$$

The code uses $k=(k_a+k_e)/2$ in that branch. The exact equality and the near-equality case are continuous for positive $t$; at $t=0$ both shapes are zero. A direct check at $k_a=k_e=0.5$ h$^{-1}$, $D=2$ mg, $t=1$ h gave 43.3236185509 pg/mL from both (5) and the implementation; the equal-rate value and the near-equal value with $k_a=0.5+10^{-12}$ differed by $6.5\times10^{-11}$ pg/mL.

## 4. Repeated dosing and periodic steady state

### 4.1 Finite repeated doses

For a fixed dose $D$ every $\tau$ hours, ordinary superposition of the single-dose shape gives

$$
C_{\rm fin}(t)
=
AUC_\infty(D)\sum_{\substack{j\ge0\\t-jT>0}}
\phi\!\left(24(t-jT)\right),
\tag{12}
$$

where $T=\tau/24$ days and $\phi$ is the unit-area shape. The implementation `oralRepeated(tDays, dose, intervalDays, params)` takes

$$
J(t)=\left\lfloor\frac{t}{T}+10^{-12}\right\rfloor
$$

and sums `oralSingleDose(tDays - j*intervalDays, dose, params)` for $j=0,\ldots,J(t)$; `oralSingleDose` returns zero for a non-positive age, so the half-open convention at $t=jT$ adds no contribution. Changing the dose changes $AUC_\infty(D)$ in every term; the model is not globally linear across doses.

### 4.2 Periodic steady state

For an infinite train of equal doses every $\tau$ hours, set the phase $t_h=((24t\bmod \tau)+\tau)\bmod\tau$. For distinct $k_a,k_e$ the geometric series gives

$$
C_{\rm ss}(t)=\frac{AUC_\infty(D)\,k_a k_e}{k_a-k_e}
\left[
\frac{e^{-k_e t_h}}{1-e^{-k_e\tau}}
-\frac{e^{-k_a t_h}}{1-e^{-k_a\tau}}
\right].
\tag{13}
$$

This is `oralSteadyState`. When $|k_a-k_e|\le$ (11), the equal-rate periodic formula is

$$
C_{\rm ss}(t)=AUC_\infty(D)\,k^2 e^{-kt_h}
\left[\frac{t_h}{1-e^{-k\tau}}
+\frac{\tau e^{-k\tau}}{(1-e^{-k\tau})^2}\right],
\qquad k=\frac{k_a+k_e}{2}.
\tag{14}
$$

Equation (14) follows from summing (5): $\sum_{n\ge0}e^{-k(t_h+n\tau)}=\frac{e^{-kt_h}}{1-q}$ and $\sum_{n\ge0}n e^{-kn\tau}=\frac{q}{(1-q)^2}$ with $q=e^{-k\tau}$. Both branches return zero for non-positive dose or interval; wave wrapping uses JavaScript's remainder and adds $\tau$ if negative.

The cycle average has the analytic identity

$$
\int_0^\tau C_{\rm ss}(t)\,dt=AUC_\infty(D),
\qquad
\overline C_{\rm ss}=\frac{AUC_\infty(D)}{\tau}
=\frac{AUC_\infty(D)}{24\,T}.
\tag{15}
$$

Here $\tau$ is in hours and $T$ in days. The implementation's `oralMetrics` uses exactly this expression for `average`; the metrics peak and trough are obtained from a separate 1,600-point scan of one interval, not from the plotted curve's grid. Therefore the displayed point curve and the metric peak can have slightly different sampling locations.

## 5. From mathematics to the chart

### 5.1 Evaluators and display paths

| Entry point | What it computes | Default grid | Band draws | Where used |
|---|---|---|---|---|
| `oralAUCInf(dose, params)` | $A D/(K+D)$ | none | none | Every oral evaluation |
| `oralSingleDose(tDays, dose, params)` | Single-dose shape (9) | none | none | `oralRepeated`, `scheduleCurve` |
| `oralRepeated(tDays, dose, intervalDays, params)` | Finite superposition (12) | none | none | `oralCurve` and custom finite oral events |
| `oralSteadyState(tDays, dose, intervalDays, params)` | Periodic steady state (13)/(14) | none | none | `oralMetrics`, `oralSteadyCurve` |
| `oralMetrics(dose, intervalDays, params)` | 1,600-point scan of peak/trough plus analytic average/end | 1,600 samples per interval | none | Metrics for `oralCurve` and `oralSteadyCurve` |
| `oralCurve(options)` | Finite repeated-dose grid from day 0 | `stepDays=0.125` day (3 h) | `pickEvenly(wide, min(2000, bandSamples or 160))` | Direct finite API/tests/warning probe; not the main displayed repeated-row path |
| `oralSteadyCurve(options)` | Periodic steady-state grid | `stepDays=0.0625` day (1.5 h) | `min(400, bandSamples or 200, wide.length)`; UI passes 96 | `repeatedCurve` for displayed repeated oral rows |
| `scheduleCurve(options)` | Finite event sum with `oralSingleDose` | app: 0.125 day normally; 0.25/24 day if sublingual present | `min(bandSamples or 96, 313)` (`52` when any event is sublingual); first draw indices via `sampleIndex % n` | Displayed custom tables |

`repeatedCurve` maps an oral repeated row to `oralSteadyCurve`; the UI repeated-row path supplies `bandSamples: 96`. `oralCurve` returns the `oralMetrics` object even though its `y` is a finite repeated-dose curve; `oralCurve` is used by the app only to read a warning string, not for the displayed repeated-row curve. A finite custom oral course is shown via `scheduleCurve` with whole-window metrics.

### 5.2 Grids, guards, and horizon rules

Both oral curve functions construct

$$
x_i=i\Delta t,\quad i=0,\ldots,n-1,\quad
n=\operatorname{round}(H/\Delta t)+1.
$$

The default finite grid is 3 h and the default steady grid is 1.5 h. The guards are:

| Function | Dose | Interval | Horizon |
|---|---:|---:|---:|
| `oralCurve` | $0<D\le15$ mg E2 | $0<T\le2$ days | $0<H\le180$ days |
| `oralSteadyCurve` | $0<D\le15$ mg E2 | $0<T\le2$ days | $0<H\le180$ days |
| `scheduleCurve` oral event | $0<D\le500$ | event time non-negative, finite | $0<H\le3000$ days |

The UI presets request 30 days; the selector also offers 30, 56 and 112 days and an `auto` mode. In `auto`, the app starts at 14.1 d, raises to 28.2 d for the menstrual overlay, to 5× the interval for every visible repeated row, and to event time plus the model's terminal-time heuristic for custom events. For oral,

$$
t_{\rm terminal}^{\rm oral}=\frac{5\ln2}{24\,k_e}
\quad\text{days},
\tag{16}
$$

which is about 3.21 days for the stored point $k_e$. This is a horizon heuristic, not a formal terminal half-life of the model.

In a custom table containing any non-injection row, rows become sequential phases in table order: an oral row repeats for its entered `days` with `count=max(1,ceil((days-1e-9)/intervalDays))` doses and advances the cursor by `days`; the next row does not start until that phase ends. This is the app's display convention for mixed custom tables, not a simultaneous additive superposition of the rows.

### 5.3 Bands, metrics, units and display

The band for a repeated oral row is computed from 2,000 stored wide draws. `pickEvenly` selects deterministic indices

$$
\ell_i=\left\lfloor\frac{iN_{\rm stored}}{n_{\rm draw}}\right\rfloor,
\qquad i=0,\ldots,n_{\rm draw}-1,
\tag{17}
$$

for $n_{\rm draw}=96$ in the UI repeated path (the default for `oralSteadyCurve` is 200, capped at 400; the finite `oralCurve` default is 160). A `scheduleCurve` band uses draw index `si` directly (first 96 stored indices for the app's 96-draw custom call), not an evenly spread selection. At each grid point the draw values are sorted and linearly interpolated at $p=0.05,0.5,0.95$:

$$
Q(p)=v_{\lfloor j\rfloor}+(v_{\lceil j\rceil}-v_{\lfloor j\rfloor})(j-\lfloor j\rfloor),
\quad j=(n_{\rm draw}-1)p.
\tag{18}
$$

The band is a **parameter/setting envelope**, deliberately inflated by the fit; it is not a calibrated confidence interval, a posterior predictive interval, or between-person variability. The 2,000 wide draws are not a population sample from a validated random-effects model.

`oralMetrics` scans 1,600 equally spaced times from 0 to $T$ (not including $T$), evaluates `oralSteadyState`, and records peak and trough values. Its `peakTimeDays` is the grid time of the sampled peak; `troughTimeDays` is assigned 0 by construction (the scan does not record a trough-time variable). Its `end` is `oralSteadyState(0,...)` and its `average` is the analytic expression (15). These metrics are computed from the point vector, not from the band and not from the plotted grid. `metricsScope` for `oralSteadyCurve` is `"steady state"`.

The internal concentration is pg/mL. Display/export uses

$$
C_{\rm pmol/L}=3.6713\,C_{\rm pg/mL},\qquad
C_{\rm ng/L}=C_{\rm pg/mL}\text{ numerically};
\tag{19}
$$

the conversion is applied only at render/export. The x-axis is days from the schedule origin. Chart series are linearly resampled to the densest common grid before drawing (endpoint clamping; no new dose calculation); Chart.js uses point radius zero, `tension: 0.08`, no animation, and linear/log y modes. CSV export uses the first visible series' x-grid and array indices rather than the chart's common grid, so mixed-grid exports should be checked against source grids.

### 5.4 Code-to-claim map

Line ranges below are current at this snapshot and relative to the simulator package root.

| Claim or formula | Implementation |
|---|---|
| Saturable AUC scale (1) | `src/pk/oral.js:18-24` |
| Bateman shape (4)-(6) with equal-rate branch (5), (11) | `src/pk/oral.js:26-41` |
| Single-dose value (9) | `src/pk/oral.js:43-48` |
| Finite repeated sum (12) | `src/pk/oral.js:50-60` |
| Periodic steady state (13)-(15), including equal-rate branch (14) | `src/pk/oral.js:66-92` |
| 1,600-point metric scan and analytic average (15) | `src/pk/oral.js:94-120` |
| `oralCurve` defaults, guards, draw selection, band and warnings | `src/pk/oral.js:122-182` |
| Uniform grid, deterministic draw selection, quantiles and last-cycle metrics | `src/pk/core.js:36-118` |
| Periodic oral curve used by repeated rows and UI band defaults | `src/pk/api.js:51-76` |
| Repeated-row dispatch and generic finite-event schedule (oral branch) | `src/pk/api.js:175-206`, `src/pk/api.js:269-360` |
| Oral terminal-time heuristic (16) | `src/pk/api.js:150-168` |
| UI repeated-row/custom-series assembly and auto-horizon rules | `src/ui/results.js:41-119`, `src/ui/controls.js:176-260` |
| Common chart-grid resampling and CSV export caveat | `src/ui/chart.js:24-55`, `src/ui/chart.js:147-276`, `src/ui/chart.js:413-454` |

## 6. Parameters and provenance

### 6.1 Point and wide parameters

| Parameter | Value | Unit | Point / draw |
|---|---:|---|---|
| $A$ | 6240.883342462801 | pg·h/mL | point; 2000 wide draws |
| $K$ | 5.769088715288177 | mg E2 | point; 2000 wide draws |
| $k_a$ | 0.9348311638979763 | h$^{-1}$ | point; 2000 wide draws |
| $k_e$ | 0.045026686733979235 | h$^{-1}$ | point; 2000 wide draws |

The wide store has 2,000 four-element vectors; its first draw is `[4480.4, 6.5631, 1.43445, 0.06523]`. The payload metadata records `nSamples: 2000`, `betweenPersonLogSd: 0.55`, `evToE2: 0.764039270687237`, and the date 2026-12-16. The production `oral` calculation uses the point/wide arrays only; the `evToE2` metadata field is not read by the production oral calculation, and the production dose input is mg E2 base rather than mg estradiol valerate. The `evToE2` field belongs to the separate accepted oral-valerate reference record and must not be applied silently to production oral results.

### 6.2 Provenance and confidence

- The production oral model is a **project-local summary-statistic fit**. The v2 fit uses 33 published summary observations (the earlier v1 used 48); the project evidence review describes mixed postmenopausal/transgender/adolescent populations, LC-MS/MS and immunoassay data, and different feeding states. It is not a population PK model and has no individual-level likelihood.
- The wide band is deliberately inflated: reported between-person SDs were treated as uncertainty of the summary, a model discrepancy and study/setting factor were added, and the log-space posterior was inflated (1.5×) before the wide store was written. This does not make it a calibrated confidence interval.
- `ORAL-M0 v0.2` is a separate accepted single-dose 1 mg estradiol-valerate reference model, not part of the production `oral` route; it is not used by this report's formulas. Its `D_E2eq = D_EV × 272.4/356.5 = 0.764095` conversion is documented in the wider evidence record and must not be confused with the production `evToE2` metadata field.
- The point parameters are not a local fit made for this report; they are the stored v2 values. No parameter, formula or numeric output was changed by this report.

## 7. Validation and limitations

### 7.1 Checks run for this report

From the simulator package root:

- `node --test tests/engine.test.mjs` — **PASS**, 1 test file passed, 0 failed. Its oral block checks `oralAUCInf(2)` near 1606.5934 (tolerance 1), the saturation inequality $AUC(4)/AUC(2)<2$, a numeric 24,000-sample single-dose AUC integral against `oralAUCInf(2)` (relative tolerance 1e-3), `oralMetrics(2,0.5)` average near 133.8828 (tolerance 0.2), and `oralCurve` average agreement (tolerance 0.01).
- `node tests/four_route_suite_parity.mjs` — **PASS**, 27/27 production scenarios; maximum central and band differences 0.0004999 pg/mL.
- Direct read-only Node probes confirmed the point values, AUC saturation, the equal-rate limit, the 2 mg q12h steady metrics, the analytic average identity, the 96-draw grid length and band ordering, and the terminal-time value.

The report passed its internal implementation accuracy gate on 2026-12-28 at this snapshot (0 unresolved critical/major findings); the temporary verification log was deleted after acceptance. These are internal implementation checks only, not external clinical or scientific validation.

### 7.2 Limitations

- **Summary-statistic fit.** The fit is to 33 published summary observations with mixed populations and assays; it is not a population PK model and has no individual concentration-time likelihood. Reported SDs were treated as summary uncertainty and widened further; the wide band is not calibrated.
- **Saturable scale is empirical.** $A D/(K+D)$ is a phenomenological exposure law. It does not identify a mechanism, and the model does not claim that $k_a$ or $k_e$ are dose-independent in real physiology; that is an assumption.
- **Dose basis.** The production input is mg E2 base, not mg estradiol valerate. The separate `evToE2` metadata is not applied to the production oral model; do not silently substitute it.
- **Food, formulation and interactions.** The model has no food, formulation, enterohepatic-recycling, multiple-peak, enzyme-interaction or co-medication term. The project evidence review notes that the 33-observation fit includes combination-therapy cohorts; no co-medication effect is modelled.
- **Metrics sampling.** Peak/trough come from a 1,600-point scan; `troughTimeDays` is set to 0 rather than measured; average is analytic; the plotted grid can differ from the metric scan. `oralCurve`'s returned metrics are the steady-state `oralMetrics` object even though its curve is finite; that function is used only for warnings and tests.
- **Bands.** Wide draws are deliberately inflated parameter/setting envelopes; they are not confidence intervals or between-person variability. The finite custom path uses the first 96 stored draw indices rather than an evenly spread selection.
- **Guards.** Route functions cap dose at 15 mg E2, interval at 2 days, and horizon at 180 days; the generic custom path allows a larger generic dose guard (500) and does not enforce the oral-specific cap.
- **No clinical use.** This is an educational/research calculation with no independent validation, no individual prediction and no target-range inference. The numbers below are model outputs at illustrative presets, not recommended doses or expected patient levels.

## 8. Worked examples

### 8.1 Oral 2 mg E2 every 12 h, 30-day steady state

With $D=2$ mg, $T=0.5$ day ($\tau=12$ h):

$$
AUC_\infty(2)=\frac{6240.883342462801\times2}
{5.769088715288177+2}=1606.593403981051\ \text{pg}\cdot\text{h/mL},
$$

and (15) gives

$$
\overline C_{\rm ss}=\frac{1606.593403981051}{12}
=133.8827836650876\ \text{pg/mL}.
$$

The current engine's 1.5 h grid (481 points over 30 d, 96 band draws) returns peak 155.3549333, trough 106.0620348, average 133.8827837, end 106.0620348 pg/mL; peak time is reported as 0.10125 day (2.43 h) from the 1,600-point metric scan. At phase 0 the 96-draw band is p05 51.1562, p50 99.8959, p95 229.7334 pg/mL; the point value is 106.0620. The scheme is periodic: phase 0 and phase 0.5 day give the same point value.

As a single-dose check, `oralSingleDose` at 1 h gives 42.8124 pg/mL for 2 mg E2; the 2 mg single-dose AUC is 1606.5934 pg·h/mL. At 0.25, 0.5, 1, 2, 3.5 and 7 days the single-dose values are 57.7292, 44.2738, 25.7928, 8.75351, 1.73064 and 0.0394095 pg/mL.

### 8.2 Comparison of steady-state presets

| Preset | Dose/interval | Peak (pg/mL) | Trough (pg/mL) | Average (pg/mL) | End (pg/mL) |
|---|---|---:|---:|---:|---:|
| 4 mg/day | 2 mg every 12 h | 155.3549 | 106.0620 | 133.8828 | 106.0620 |
| 6 mg/day | 2 mg every 8 h | 217.9209 | 175.2198 | 200.8242 | 175.2198 |
| 8 mg/day | 4 mg every 12 h | 247.0990 | 168.6965 | 212.9466 | 168.6965 |
| 1 mg/day comparison | 1 mg every 24 h | 55.0410 | 22.4055 | 38.4153 | 22.4055 |

These are model outputs at example presets (30-day steady-state grid; 96-draw bands), not dosing guidance.

## 9. Resources

### 9.1 External sources and documentation

- [estrannaise.js — "ingredients" documentation](https://estrannai.se/docs/ingredients/) — the project's style reference for making a route's equations and assumptions self-contained; oral is a local model and is not an estrannaise.js parameter set.
- [Chart.js 4.4.1 documentation](https://www.chartjs.org/docs/4.4.1/) — rendering library used by the browser interface; presentation only.
- The workspace oral evidence review records the 33-observation summary-statistic fit and cites study sources including DOI `10.2147/DDDT.S460681` and DOI `10.1016/j.eprac.2021.11.081` in its lineage table. The fit is context, not an independent validation; the underlying studies were not re-fetched for this report.

### 9.2 Project artifacts consulted

| Project artifact | SHA-256 | What it supports |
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
| `src/assets/model-data.js` | `981295c7b8231cd375827380f5d1dd115dfacffcf71ac08d120dc868c2a79966` | Oral point/wide arrays and metadata |
| `src/assets/preset-library.js` | `e0b62ee69484c61b044c8626125c4449e13ccae02b09563af4454871a3cacf9e` | Oral presets `4mg_2x2`, `6mg_3x2`, `8mg_2x4` |
| `tests/engine.test.mjs` | `1e8468bdb5547e38be1abdac170d6efee0769be6a4a9f781262b666799da4183` | Oral AUC, integral, average and tolerance checks |
| `tests/four_route_suite_parity.mjs` | `58e91b2381753bd69f987c1679af1a6aeb75ed3192b8710b4c814279d4d2456a` | 27/27 parity of the integrated simulator against the local four-route dataset |
| `index.html` | `719ba1170440417c5c5c44c8aac64478ee8318366b0df26b89e4eb75ee9b9d65` | Browser entry page and classic-script/module loading order |
| `tests/data/four_route/` | scenario matrix `5588d920a84164cbb84d67e4c10cbc6e9f7da5a1f4fd583e853568daeb6babc1` | Local reference scenario inputs/outputs |
| Simulator README (`README.md`) | `a5ce3aecd05513e8796b3e5904f3f05caa205c55674f4586cc4d8374227095fd` | Route status, preset behavior, numeric anchors and provenance limits |
| Workspace lineage table `PARAMETERS.csv` (not included in this package) | `69924fc96e79f0a99ebc61d171bd7c1a4cf6fe75545cda743fd1ccd2b1548714` | Oral parameter values, units, local-fit status and source list |
| Workspace frozen v2 oral model report/data (not included in this package) | — (read for provenance context) | 33-observation fit, deliberate widening and model gaps |

No old narrative report iterations were used as a source of numbers; every numerical claim above was checked against the current `src/pk/`, `src/ui/`, `model-data.js`, `preset-library.js` and test files.
