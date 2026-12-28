# Transdermal estradiol: gel and patch mathematical report

**Report date:** 2026-12-28<br>
**Checkout:** branch `work/estradiol-sim-layout-20261227`, `HEAD` `3981f115ee1ba79bb8a2644f464ff2329e57f232`<br>
**Route covered:** `transdermal` — gel (`gel`), twice-weekly patch (`tw`), once-weekly patch (`ow`)<br>
**Status:** educational/research model only; **LOW CONFIDENCE**. The gel model is a project-local exploratory summary-statistic fit; the patch models are inherited estrannaise.js fits with incomplete provenance. This is not medical advice, not a dosing tool, and not a validated individual prediction.<br>
**Accuracy gate:** internal implementation pass on 2026-12-28 at this snapshot (0 unresolved critical/major findings); the temporary verification log was deleted after acceptance.

## 1. Scope and status

This report documents the mathematics of the simulator's transdermal route. Three separately stored models are exposed:

- **gel** — a linear three-compartment chain fitted in this project to published summary statistics; dose is mg E2 per application and rates are per hour.
- **twice-weekly patch (`tw`)** — the inherited estrannaise.js patch model; dose is nominal mcg/day and the wear/change interval is 3.5 days.
- **once-weekly patch (`ow`)** — the inherited estrannaise.js patch model for a 7-day wear interval.

The dedicated **Transdermal** tab exposes six presets: gel 1 pump daily, gel 2 pumps daily, patch twice-weekly 50, patch once-weekly 50, patch twice-weekly 100, and patch once-weekly 100. These presets supply a repeated-dose row; the displayed repeated curve is a periodic steady-state solution (gel analytically, patch after a long periodic pre-roll). The same models appear in the Superimposition tab and in custom finite schedules. A direct finite path starting at zero is available in the engine, but the main displayed repeated-row route uses `repeatedCurve` → `transdermalSteadyCurve`.

The gel fit and the inherited patch fits are labelled low confidence. The output is an exogenous E2 increment above zero; no endogenous baseline, application-site effect, washing, sunscreen, skin temperature, circadian term, or between-person covariate is modelled. The patch is represented as a depot that is emptied at the wear/change boundary; drug already in the skin/serum compartments remains and clears through the same first-order chain. That post-removal mechanism is a model assumption, not a directly validated human tail.

## 2. Model structure and assumptions

### 2.1 Gel: three-compartment chain

The gel model is the linear chain already used for injection, but with rates per hour and a different parameter set. Let $x_1(t)$ be the amount in the application depot, $x_2(t)$ an intermediate skin compartment, and $x_3(t)$ the systemic amount that produces the reported concentration. For doses $D_i$ (mg E2 per application) at times $t_i$ (hours),

$$
\begin{aligned}
\frac{dx_1(t)}{dt} &= -k_1 x_1(t) + \sum_i D_i\,\delta(t-t_i),\\
\frac{dx_2(t)}{dt} &= k_1 x_1(t) - k_2 x_2(t),\\
\frac{dx_3(t)}{dt} &= k_2 x_2(t) - k_3 x_3(t),
\end{aligned}
\tag{1}
$$

with $x_1=x_2=x_3=0$ before the first application and

$$
C(t)=d\,x_3(t)\quad\text{(pg/mL)}.
\tag{2}
$$

The symbols are:

| Symbol | Code | Meaning | Unit |
|---|---|---|---|
| $D$ | `dose` | gel dose per application | mg E2 |
| $d$ | `params[0]` | exposure scale | pg/mL per mg E2 |
| $k_1,k_2,k_3$ | `params[1..3]` | chain transfer rates | h$^{-1}$ |
| $t$ | time | time since the schedule origin | h |
| $\tau$ | `intervalDays * 24` | application interval | h |
| $x_1,x_2,x_3$ | internal states | amounts in the three compartments | mg-equivalent |
| $C(t)$ | `y` | exogenous serum E2 increment | pg/mL |
| $\operatorname{dd2}(t)$ | `makeExpDD2(...)` | second divided difference of $e^{-kt}$ | h$^2$ |

The gel is linear in dose: multiplying $D$ multiplies the entire curve. Repeated applications superpose. There is no finite removal step for gel; the depot simply empties through $k_1$.

### 2.2 Patch: bolus followed by removal

For patches the dose is the nominal release rate in **mcg/day**, not a mg E2 bolus. The engine treats each application as a bolus of the numerical dose $D$ entering the same first-order chain, with the same state equations (1); the scale $d$ is the patch exposure scale in pg/mL per mcg/day. The wear interval $W$ is fixed by the model:

$$
W = 3.5\ \text{days for tw}, \qquad W = 7\ \text{days for ow}.
\tag{3}
$$

At an application at time $t_i$, $x_1$ receives $+D$. At $t_i+W$, $x_1$ is set to zero. The second and third compartments are not cleared at removal, so the concentration can persist after the patch is removed; this is the model's representation of residual drug in skin and serum. The patch is not a separate pharmacokinetic structure from the chain in (1); it is the same chain with a finite depot-lifetime event rule.

For both transdermal submodels, the output is exogenous E2 above zero. Application site, formulation at the skin, washing, sunscreen, skin temperature, circadian variation, and between-person variability are not modelled. Patch product identity (matrix versus reservoir) is not asserted by the model.

## 3. Single-dose mathematics

### 3.1 Gel closed form

For a single gel application at $t=0$, the one-sided Laplace transform of (1) gives

$$
X_1(p)=\frac{D}{p+k_1},\quad
X_2(p)=\frac{k_1D}{(p+k_1)(p+k_2)},\quad
X_3(p)=\frac{k_1k_2D}{(p+k_1)(p+k_2)(p+k_3)},
$$

so that

$$
\widehat C(p)=\frac{D\,d\,k_1k_2}{(p+k_1)(p+k_2)(p+k_3)}.
\tag{4}
$$

For distinct rates, partial fractions and inversion give

$$
C_{\mathrm{sd}}(t)
=
D\,d\,k_1k_2\,H(t)
\left[
\frac{e^{-k_1t}}{(k_1-k_2)(k_1-k_3)}
-\frac{e^{-k_2t}}{(k_1-k_2)(k_2-k_3)}
+\frac{e^{-k_3t}}{(k_1-k_3)(k_2-k_3)}
\right],
\tag{5}
$$

where $H(t)=0$ for $t<0$ and $H(t)=1$ for $t\ge0$. The code's `gelSingleDoseValue(tDays, doseMgE2, paramsHour)` evaluates

$$
C(t_{\rm days})=D\,d\,k_1k_2\,\operatorname{dd2}(24t_{\rm days}),
\tag{6}
$$

with

$$
\operatorname{dd2}(t)=\sum_{m=1}^{3}\frac{e^{-k_m t}}
{\prod_{n\ne m}(k_m-k_n)}.
\tag{7}
$$

At $t=0$, $\operatorname{dd2}(0)=0$, so the gel curve starts at zero and rises through the cascade. For a single application, the area is

$$
\int_0^\infty C_{\mathrm{sd}}(t)\,dt=\frac{D\,d}{k_3}\quad\text{(pg}\cdot\text{h/mL)}.
\tag{8}
$$

### 3.2 Equal-rate and near-equal-rate limits for the gel chain

`makeExpDD2(k1,k2,k3)` sorts the three rates as $a\le b\le c$ and sets

$$
\rho=10^{-8}\max(|a|,|b|,|c|,10^{-300}).
\tag{9}
$$

Its branches are:

1. If $c-a\le\rho$, let $m=(a+b+c)/3$:
   $$
   \operatorname{dd2}(t)=\tfrac12 t^2 e^{-mt}.
   \tag{10}
   $$
2. Else if $b-a\le\rho$, let $m=(a+b)/2$, $f_m=e^{-mt}$, $f_c=e^{-ct}$, $f'_m=-te^{-mt}$:
   $$
   \operatorname{dd2}(t)=\frac{f'_m-\dfrac{f_m-f_c}{m-c}}{m-c}.
   \tag{11}
   $$
3. Else if $c-b\le\rho$, let $m=(b+c)/2$ and $f_a=e^{-at}$:
   $$
   \operatorname{dd2}(t)=\frac{f'_m-\dfrac{f_m-f_a}{m-a}}{m-a}.
   \tag{12}
   $$
4. Otherwise use the distinct-rate sum (7).

The sorting makes the evaluated divided difference invariant under permutation of the three rates.

### 3.3 Patch state-transition form

The patch implementation evaluates the same chain in discrete time. For a step $\Delta$ hours, it defines

$$
e_i=e^{-k_i\Delta},\qquad
F(a,b;\Delta)=
\begin{cases}
\dfrac{e^{-a\Delta}-e^{-b\Delta}}{b-a}, & |b-a|>10^{-8}\max(|a|,|b|,10^{-300}),\\[4pt]
\Delta e^{-a\Delta}, & \text{otherwise},
\end{cases}
\tag{13}
$$

and the exact step coefficients

$$
A_{12}=k_1F(k_1,k_2;\Delta),\qquad
A_{23}=k_2F(k_2,k_3;\Delta),\qquad
A_{13}=k_1k_2\,\operatorname{dd2}(\Delta).
\tag{14}
$$

From a state $(x_1,x_2,x_3)$ immediately after the application/removal events at an index, the next state after $\Delta$ hours is

$$
\begin{aligned}
x_1^+ &= e^{-k_1\Delta}x_1,\\
x_2^+ &= e^{-k_2\Delta}x_2 + A_{12}x_1,\\
x_3^+ &= e^{-k_3\Delta}x_3 + A_{23}x_2 + A_{13}x_1.
\end{aligned}
\tag{15}
$$

These coefficients are the exact first-order matrix exponential over a step; the engine does not use an Euler approximation. Before the state advance at each grid index it performs, in this order,

```text
if removal flag: x1 = 0
if application flag: x1 += D
y[i] = d * x3
advance (x1, x2, x3) by (15)
```

Thus the concentration at an application or removal index is the pre-advance $x_3$; the new depot amount first contributes at the following grid point. Removal clears only $x_1$; the $x_2$ and $x_3$ states persist and clear through the chain on later steps. The `transdermalCurve` state-transition evaluator uses $\Delta=0.25$ h.

## 4. Repeated dosing, schedules, and steady state

### 4.1 Gel periodic steady state

For an infinite train of equal gel applications every $\tau=24T$ hours, the causal sum over past doses is

$$
C_{\mathrm{ss}}(t)=D\,d\,k_1k_2\sum_{n=0}^{\infty}\operatorname{dd2}(t_{\rm ph}+n\tau),
\qquad t_{\rm ph}=t\bmod\tau\in[0,\tau).
\tag{16}
$$

For each exponential mode, the geometric series gives

$$
\sum_{n=0}^{\infty}\frac{e^{-k(t_{\rm ph}+n\tau)}}
{\prod_{m\ne k}(k-k_m)}
=
\frac{e^{-kt_{\rm ph}}/(1-e^{-k\tau})}
{\prod_{m\ne k}(k-k_m)}.
\tag{17}
$$

The implementation packages the factor

$$
f(k,t)=\frac{e^{-kt}}{1-e^{-k\tau}}
\tag{18}
$$

and computes the second divided difference of $f$ in the rate variable. With sorted rates $a\le b\le c$, distinct rates give

$$
\operatorname{pdd2}(t)=
\frac{f(a,t)}{(a-b)(a-c)}
+\frac{f(b,t)}{(b-a)(b-c)}
+\frac{f(c,t)}{(c-a)(c-b)}.
\tag{19}
$$

When the full spread satisfies $c-a\le\rho$, the code uses a confluent second derivative $\tfrac12 f''(m,t)$ with $m=(a+b+c)/3$. For a coalescing pair it uses the first derivative $f'$ and the corresponding first divided difference; the exact implementation is:

$$
\begin{aligned}
f'(k,t)&=\frac{-t\,e^{-kt}\,(1-e^{-k\tau})-e^{-kt}\,\tau e^{-k\tau}}{(1-e^{-k\tau})^2},\\
f''(k,t)&=\frac{t^2e^{-kt}}{v}
-\frac{e^{-kt}(-\tau^2e^{-k\tau})}{v^2}
-\frac{2(-te^{-kt})(\tau e^{-k\tau})}{v^2}
+\frac{2e^{-kt}(\tau e^{-k\tau})^2}{v^3},
\qquad v=1-e^{-k\tau}.
\end{aligned}
\tag{20}
$$

The code evaluates the periodic sum at the phase $t_{\rm ph}\in[0,\tau)$ as

$$
C_{\mathrm{gel,ss}}(t)=D\,d\,k_1k_2\,
\operatorname{pdd2}(t_{\rm ph}),
\tag{21}
$$

in `gelSteadyValue`. The periodic cycle average has the analytic identity

$$
\int_0^\tau C_{\mathrm{gel,ss}}(t)\,dt=\frac{D\,d}{k_3},
\qquad
\overline C_{\mathrm{gel,ss}}=\frac{D\,d}{k_3\tau}.
\tag{22}
$$

The engine's displayed average is the trapezoidal average over the final sampled cycle, not a substitution of (22); the finite-grid residual is quantified in Section 8.1.

### 4.2 Patch periodic state

The patch kernel is not a closed-form steady state because the removal reset is a discrete state event. The engine constructs the periodic state by simulation over many past wear cycles:

1. For patch type with wear interval $W$, it sets `warmCycles = ceil(120 / W)` and `startDays = -warmCycles * W`.
2. It builds add flags at every application time from `startDays` through the requested horizon, and removal flags at each application time $+W$ when that removal is no later than the horizon.
3. Starting from $x_1=x_2=x_3=0$ at `startDays`, it advances with the step-$\Delta$ transition (15), using $\Delta=0.25$ h in the steady patch path.
4. It discards the pre-roll samples and returns the section from day 0 to the requested horizon.

The pre-roll lengths are 122.5 days for `tw` ($35$ wear cycles) and 126 days for `ow` ($18$ wear cycles). The resulting window begins at a patch-change boundary (day 0 is a phase boundary, not the first-ever application). This is a periodic-state approximation by finite pre-roll; the implementation does not attempt a formal convergence proof for an arbitrary parameter draw. For the stored point and wide parameters, the pre-roll is documented here as the mechanism actually used, not as an externally validated steady-state claim.

### 4.3 Finite schedules and custom tables

`transdermalCurve(kind, dose, intervalDays, horizonDays, ...)` builds events from day 0 on a 0.25 h grid:

- for gel, an application is added every `intervalDays` (default 1 day) through the horizon;
- for a patch, applications are added every $W$ days and each application is removed $W$ days later if that removal falls inside the window.

It starts from a zero state and uses the transition (15). `transdermalCurve` is an exported finite API and is used by the tests and by the app's warning probe; it is not the primary displayed repeated-row path.

The generic `scheduleCurve` accepts events from any route. A gel event at day $t_i$ contributes `gelSingleDoseValue(age, dose, p)` for `age = t - t_i > 0`; it does not use the transition. A patch event contributes the same transition recursion, but the step is the `stepDays` supplied by the caller (`stepHours = stepDays * 24`). In the app this is 3 h for a custom course with horizon ≤ 240 days (and no sublingual), 6 h above 240 days, or 0.25 h when a sublingual event is present. Thus a custom patch event is not necessarily integrated on the same 0.25 h step as `transdermalCurve` or the steady patch path; this is a grid-resolution limitation of the custom path.

The app's custom-table semantics are:

- When every custom row is an injection, the historical all-injection convention is kept (interval mode ignores the first time and accumulates later intervals; absolute mode uses the row times).
- When any custom row is non-injection (gel, patch, oral or sublingual), rows are sequential phases in table order. An injection row contributes one dose and advances the cursor by its repeat interval; a non-injection row repeats for its entered `days` with `count = max(1, ceil((days - 1e-9)/intervalDays))` applications and advances the cursor by `days`. This is not a simultaneous additive superposition of the table rows. In particular, a transdermal-only custom table also takes the sequential-phase path because any non-injection row sets the mixed flag.

## 5. From mathematics to the chart

### 5.1 Evaluators and display paths

| Entry point | What it evaluates | Default grid | Band draws | Where used |
|---|---|---|---|---|
| `transdermalCurve(options)` | Finite from day 0; gel or patch state transition | 0.25 h; horizon ≤ 365 days | `pickEvenly(wide, min(400, wide.length))`; 400 for 2000 draws | Finite API, tests and warning probe; not the displayed repeated-row path |
| `transdermalSteadyCurve(options)` | Gel analytic pdd2 or patch pre-roll periodic state | gel 0.75 h (`0.03125` d); patch 0.25 h; horizon ≤ 500 days | `min(400, bandSamples or 400, wide.length)`; UI passes 96 | `repeatedCurve` for displayed repeated rows |
| `gelSingleDoseValue(tDays, dose, paramsHour)` | One gel single-dose value | none | none | `scheduleCurve` gel events and direct API |
| `gelSteadyValue(tDays, dose, intervalDays, paramsHour)` | One gel periodic value | none | none | `transdermalSteadyCurve` gel |
| `scheduleCurve(options)` | Finite mixed schedule, per-route event sum | caller-supplied; app 3 h / 6 h / 0.25 h | `min(bandSamples or 96, 52 if sublingual else 313)`; first draw indices via `sampleIndex % n` | Displayed custom tables |

`repeatedCurve` maps a repeated transdermal row to `transdermalSteadyCurve`. For gel, the default interval is 1 day; for patches, `every` must equal 3.5 days (`tw`) or 7 days (`ow`), with a tolerance of `1e-9` days; other values throw “This patch model requires every = 3.5 days” (or 7 days) via `repeatedCurve`; the lower-level patch evaluators throw “Patch wear interval is fixed by the model”. The UI supplies 96 band samples for repeated rows. The patch steady row obtains its warning text from a small `transdermalCurve` probe; that probe is never used as the displayed curve.

### 5.2 Grids, guards, horizons, and terminal-time rule

The grid for a window $H$ days and step $\Delta$ days is

$$
x_i=i\Delta,\qquad i=0,\ldots,n-1,\qquad n=\operatorname{round}(H/\Delta)+1.
$$

Relevant defaults and guards:

| Function | Step | Dose guard | Interval guard | Horizon |
|---|---:|---|---:|---:|
| `transdermalCurve` gel | 0.25 h | $0<D\le6$ mg E2 | $0<T\le30$ d | $0<H\le365$ d |
| `transdermalCurve` patch | 0.25 h | $0<D\le400$ mcg/day | fixed $W$ | $0<H\le365$ d |
| `transdermalSteadyCurve` gel | 0.75 h (default) | $0<D\le6$ mg E2 | $0<T\le30$ d | $0<H\le500$ d |
| `transdermalSteadyCurve` patch | 0.25 h | $0<D\le400$ mcg/day | fixed $W$ | $0<H\le500$ d |
| `scheduleCurve` event | caller step | $0<D\le500$ | event time finite, non-negative | $0<H\le3000$ d |

The generic custom path's per-event dose guard is 500 (not the route-specific 6/400), so the app's custom table is not a substitute for the route-specific validation. The UI window selector offers 30, 56 and 112 days; the transdermal presets use 56 days. In `auto` mode the app starts from 14.1 days, raises to 28.2 days when the menstrual overlay is shown, raises to $5T$ for each visible repeated row, and for custom events uses the terminal-time rule.

For a transdermal model,

$$
t_{\rm terminal}^{\rm gel}
=
\frac{5\ln2}{24}\left(\frac1{k_1}+\frac1{k_2}+\frac1{k_3}\right),
\qquad
t_{\rm terminal}^{\rm patch}
=
5\ln2\left(\frac1{k_1}+\frac1{k_2}+\frac1{k_3}\right),
\tag{23}
$$

where the gel point rates are per hour and the patch point rates are stored per day. This is a horizon heuristic for the auto window, not a formal terminal half-life of the multi-exponential chain. For the stored points it evaluates to about 8.05 days (gel), 13.67 days (tw) and 33.50 days (ow).

### 5.3 Point curve, bands, and metrics

The solid line is the point-parameter vector (`transdermal.point.gel`, or the `tw`/`ow` point vector). For gel, the point rates are already per hour. For patches, the point vector is stored per day and the engine converts $k_1,k_2,k_3$ by dividing by 24 before evaluation (`patchHourlyPoint`); the 2,000 stored wide patch draws are already hourly. The wide gel draws are hourly as well.

The band is a pointwise 5th/95th envelope over stored wide draws, computed by `bandFromCurves` and the linear-interpolation quantile

$$
Q(p)=v_{\lfloor j\rfloor}+(v_{\lceil j\rceil}-v_{\lfloor j\rfloor})(j-\lfloor j\rfloor),
\quad j=(n_{\rm draw}-1)p,
\tag{24}
$$

for $p=0.05,0.50,0.95$. `pickEvenly(items, n)` chooses indices $\lfloor iN/n\rfloor$ when $n<N$. This deterministic subsampling is not random chart-time resampling. The envelope is not a calibrated confidence interval, not a posterior predictive interval, and not between-person variability; the patch uncertainty is likely understated according to the project's evidence review.

For a repeated transdermal row, `metricsFromCurve` evaluates the **last cycle** of the requested window: cycle start $t_{\rm cycle}=\max(0,H-\min(C,H))$, where $C$ is the row interval (gel) or the fixed wear interval (patch). It scans from the first grid index with $x_{i_0}\ge t_{\rm cycle}-10^{-9}$:

$$
\text{peak}=\max_{i\ge i_0}y_i,\qquad
\text{trough}=\min_{i\ge i_0}y_i,\qquad
\text{end}=y_{n-1},
$$
with the trapezoidal average
$$
\overline y_{\rm grid}=\frac{1}{x_{n-1}-x_{i_0}}
\sum_{i=i_0+1}^{n-1}\frac{y_i+y_{i-1}}{2}(x_i-x_{i-1}).
\tag{25}
$$

The point-curve metrics are rounded to one decimal in the UI; they are not computed from the band and are not target ranges. `transdermalCurve` uses the same last-cycle helper; `scheduleCurve` uses the whole window and overwrites peak/trough with the whole-window maximum/minimum. Grid resolution affects the sampled peak and trough; no analytic extremum is solved. The gel steady default 0.75 h grid and the patch 0.25 h grid are listed in Section 5.1; custom schedules can be coarser.

### 5.4 Units, chart resampling, and CSV export

The internal concentration is pg/mL. Display/export converts pmol/L by the constant

$$
C_{\rm pmol/L}=3.6713\,C_{\rm pg/mL},\qquad C_{\rm ng/L}=C_{\rm pg/mL}\text{ numerically}.
\tag{26}
$$

The conversion is applied at the display/export layer and does not change stored parameters or metrics. Gel dose is **mg E2 per application**; patch dose is **mcg/day nominal release**. These dose bases must not be silently converted into one another. The x-axis is days since the schedule origin, or the phase boundary for a steady row.

Before drawing, the chart gathers all visible series and resamples them to the densest common x-grid:

$$
\Delta x_{\rm common}=\min_s\Delta x_s,\qquad
x_i^{\rm common}=i\Delta x_{\rm common},
$$

using linear interpolation with endpoint clamping. Chart.js line rendering uses point radius zero, `tension: 0.08`, no animation, and linear/logarithmic y options; the plotted stroke is a visual spline between stored samples. The tooltip interpolation uses the raw sampled arrays. CSV export multiplies by the same unit factor and writes six-decimal values using the first visible series' x-grid and per-series index arrays, without the chart's common-grid resampling; mixed-grid exports should therefore be checked against source grids.

### 5.5 Code-to-claim map

Line ranges below are current at this snapshot and relative to the simulator package root.

| Claim or formula | Implementation |
|---|---|
| Gel single-dose value (6)-(7) | `src/pk/transdermal.js:273-279` |
| First divided difference, step transition coefficients and state recursion (13)-(15) | `src/pk/transdermal.js:26-78` |
| Finite gel/patch event construction and schedule flags | `src/pk/transdermal.js:80-112` |
| Finite `transdermalCurve` path and guards | `src/pk/transdermal.js:114-225` |
| Periodic gel divided difference (19)-(20) and confluent branches | `src/pk/transdermal.js:231-271` |
| Gel steady value and patch point-rate conversion | `src/pk/transdermal.js:281-296` |
| Patch pre-roll periodic state and the 0.25 h grid | `src/pk/transdermal.js:298-324` |
| `transdermalSteadyCurve` defaults, draw selection and metrics | `src/pk/transdermal.js:331-385` |
| Terminal-time heuristic (23) and route dispatch | `src/pk/api.js:150-206` |
| Generic finite-event schedule (gel and patch branches) | `src/pk/api.js:208-231`, `src/pk/api.js:269-360` |
| Uniform grid, deterministic draw selection, quantiles and last-cycle metrics | `src/pk/core.js:36-118` |
| UI repeated-row series, custom-table schedule and auto-horizon rules | `src/ui/results.js:41-119`, `src/ui/controls.js:176-260` |
| Common chart-grid resampling and CSV export caveat | `src/ui/chart.js:24-55`, `src/ui/chart.js:147-276`, `src/ui/chart.js:413-454` |

## 6. Parameters and provenance

### 6.1 Stored point parameters and draws

| Model | Dose basis | $d$ | $k_1$ | $k_2$ | $k_3$ | Point rate unit | Wide draws |
|---|---|---:|---:|---:|---:|---|---:|
| `gel` | mg E2 per application | 240.2288790479 | 1.0871400459 | 0.0197445967 | 0.2386533989 | h$^{-1}$ | 2000 |
| `tw` | mcg/day | 16.792 | 0.283 | 5.592 | 4.3 | day$^{-1}$ (point only) | 2000 |
| `ow` | mcg/day | 59.481 | 0.107 | 7.842 | 5.193 | day$^{-1}$ (point only) | 2000 |

The gel `d` unit is pg/mL per mg E2; the patch `d` is the exposure scale for the nominal mcg/day input. Patch wide draws are stored per hour: for example the first `tw` draw is `[15.672814, 0.01241, 0.31273, 0.13482]`, i.e. its rates are already hourly. A caller that treated those wide draws as per-day rates would be wrong by a factor 24; the engine does not do so for patches (`modelCurveParams`/`transdermalSteadyCurve` use the wide draws directly). The patch point vector's rates are per day and are divided by 24 in `patchHourlyPoint`/`transdermalCurve`.

### 6.2 Provenance and confidence

- **Gel.** The point vector and 2,000 "wide" draws are from the project-local exploratory fit to published summary statistics (the project evidence review describes 35 observations, including a Divigel 0.1% study series from Sirviö et al. 2026 (the label input is EstroGel)). It is a compromise fit, labelled **LOW CONFIDENCE**; it is not a population PK model and the wide interval is deliberately wide, not a calibrated confidence interval.
- **Patch `tw`/`ow`.** Parameters are inherited from the estrannaise.js snapshot (commit `47198c4e0738849e9ac5b51605a477a5a6a1e814`, third-party MIT, Copyright (c) 2025 alix); they were not refitted here. The 3.5-day and 7-day wear intervals are label context. The project's evidence review records that the twice-weekly patch model runs about 20–40% below Vivelle-Dot/Alora label values and that patch uncertainty is likely understated; the once-weekly model is close to the Climara average but its peak is lower than the label. These are limitations, not calibration adjustments.
- **Missing provenance.** There is no numeric residual estradiol in used patches and no dense post-removal human curve in the accepted evidence. No formal first-versus-steady-state accumulation ratio is available. Matrix-versus-reservoir product identity is not asserted by the generic patch models.
- **Bands.** The 2,000 wide draws are a stored model envelope, not a confidence or posterior predictive interval. The UI's 96 draws for repeated rows are selected deterministically; the finite `transdermalCurve` band uses 400 draws, and a custom `scheduleCurve` band uses the first 96 indices of the stored arrays (modulo their length) rather than an evenly spread selection.

## 7. Validation and limitations

### 7.1 Checks run for this report

From the simulator package root:

- `node --test tests/engine.test.mjs` — **PASS**, 1 test file passed, 0 failed. Its transdermal block checks the finite `transdermalCurve` anchors at rounded tolerances: gel q24 peak/trough/average 34.3519/27.2131/31.4563, gel q12 64.4523/60.5232/62.9126, `tw` 45.9101/23.1145/35.0684, and `ow` 56.8279/29.9941/43.1296 (tolerance 0.03 pg/mL for those rounded anchors), plus patch interval validation.
- `node tests/four_route_suite_parity.mjs` — **PASS**, 27/27 production scenarios; max central and band differences 0.0004999 pg/mL.
- Direct read-only Node probes evaluated `repeatedCurve`, `transdermalCurve`, `gelSingleDoseValue`, `makeExpDD2` and `periodicDD2` for the values in Section 8 and checked the gel analytic average identity.

The report passed its internal implementation accuracy gate on 2026-12-28 at this snapshot (0 unresolved critical/major findings); the temporary verification log was deleted after acceptance. These are internal implementation checks only; they are not external clinical or scientific validation.

### 7.2 What the checks do and do not establish

The tests, probes and source inspection establish that the gel chain is implemented as the stated linear first-order system, that its periodic divided-difference evaluator is finite in the equal/near-equal-rate cases, that gel/skin/serum state transition coefficients are the exact matrix-exponential step, that patch removal empties only the depot and retains the other compartments, that the finite/steady grids and draw selection are deterministic, and that the stored model outputs agree with the engine's own frozen suite. They do not identify the gel parameters from primary individual data, validate the patch fit against labels, calibrate a prediction interval, or prove that the pre-roll has converged for arbitrary draws.

Important limitations include:

- **Gel fit uncertainty.** The gel fit is an exploratory summary-statistic compromise, not an individual-level or population fit; the wide band is not calibrated.
- **Twice-weekly patch bias.** The project evidence review explicitly records that `tw` runs about 20–40% below the relevant label values; the model must not be read as label-calibrated. The `ow` peak is lower than its label context.
- **Removal and residual drug.** The bolus-then-removal mechanism and the absence of a dense post-removal human curve make the post-removal tail an assumption. Removing a patch does not clear $x_2$ or $x_3$.
- **Pre-roll.** Patch steady state is a finite pre-roll approximation, with 122.5 days for `tw` and 126 days for `ow`; the code does not solve a periodic fixed point. Gel has an analytic periodic solution, but its average is computed on a finite grid.
- **Parameter conversion.** Patch point rates are per day, wide patch draws are per hour; patch `d` is an exposure scale for mcg/day. The unit check is recorded in Section 6.1. Misreading the units would change results by orders of magnitude.
- **Grid resolution and custom paths.** The gel steady grid is 0.75 h, patch steady 0.25 h; `transdermalCurve` is 0.25 h; a custom schedule uses the app's 3 h/6 h/0.25 h step. Custom patch events therefore use a coarser discrete transition than the steady path. Peak/trough are sampled from the chosen grid.
- **Band semantics.** The envelopes are stored parameter/assumption draws, not confidence or posterior predictive intervals. The gel wide draws are deliberately inflated; patch uncertainty is likely understated.
- **No clinical use.** These are educational/research calculations only. There is no endogenous baseline, application-site effect, washing/sunscreen/skin-temperature term, circadian term, adherence model or clinical target-range inference.

## 8. Worked examples

All numbers are model outputs at illustrative presets, not dosing recommendations.

### 8.1 Gel 0.75 mg E2 every 24 h, 56-day steady state

The periodic steady-state curve uses $(d,k_1,k_2,k_3)=(240.2288790479,1.0871400459,0.0197445967,0.2386533989)$ and $D=0.75$ mg E2 every $\tau=24$ h. The analytic cycle average (22) is

$$
\overline C_{\rm gel}=\frac{0.75\times240.2288790479}{0.2386533989\times24}
=31.456298\ \text{pg/mL}.
\tag{27}
$$

The engine's 0.75 h grid last-cycle metrics are peak 34.3467, trough 27.2354, average 31.4562, end 27.2354 pg/mL. The average differs from (27) by $9.37\times10^{-5}$ pg/mL (relative $3.0\times10^{-6}$), the finite-grid trapezoid residual. On the 96-draw band at the final-cycle boundary (day 55) the point/p05/p50/p95 values are 27.2354 / 17.6813 / 26.7649 / 44.1564 pg/mL; the same phase values recur at days 0, 1 and 7 because the curve is periodic with the 1-day cycle.

### 8.2 Patch steady-state examples

| Preset | Peak (pg/mL) | Trough (pg/mL) | Last-cycle average (pg/mL) | End of window (pg/mL) | Grid |
|---|---:|---:|---:|---:|---:|
| `tw` 50 mcg/day, 56 d | 45.9101 | 23.1145 | 35.0684 | 23.1389 | 0.25 h, 5,377 points |
| `ow` 50 mcg/day, 56 d | 56.8279 | 29.9941 | 43.1296 | 29.9941 | 0.25 h, 5,377 points |

For `tw` the last cycle starts at day 52.5. Its 96-draw band there is p05 = 16.4576, p50 = 23.1827, p95 = 36.4684 pg/mL, with point value 23.1389 pg/mL; at day 53.5 the point value is 45.2171 pg/mL. For `ow` the last cycle starts at day 49, where the point value is 29.9941 pg/mL with p05/p50/p95 17.9733/29.5485/43.3768; at day 50 the point value is 56.4799 pg/mL. The day-0 value of the 56-day window is the phase-boundary trough because the steady-state construction includes past cycles.

### 8.3 Finite single-application check

For a single gel application, `gelSingleDoseValue(0.5, 0.75, gelPoint)` gives 11.8718 pg/mL and `gelSingleDoseValue(1.0, 0.75, gelPoint)` gives 10.2369 pg/mL on the stored point parameters; these are analytic evaluations of (6), not repeated applications. `transdermalCurve` with its default 1-day interval is a repeated finite gel schedule, not a single-application curve. For custom schedules, a single gel event is represented by one `scheduleCurve` event at day 0.

## 9. Resources

### 9.1 External sources and documentation

- [estrannaise.js — "ingredients" documentation](https://estrannai.se/docs/ingredients/) — explanation of the three-compartment ester chain, divided-difference form and periodic superposition that this route's mathematical structure follows.
- [estrannaise.js upstream repository](https://github.com/WHSAH/estrannaise.js) — inherited patch parameter source (commit `47198c4e0738849e9ac5b51605a477a5a6a1e814`); third-party MIT notice in [`THIRD_PARTY_NOTICES.md`](../../THIRD_PARTY_NOTICES.md).
- [Chart.js 4.4.1 documentation](https://www.chartjs.org/docs/4.4.1/) — rendering library used by the browser interface; presentation only.
- Vivelle/Vivelle-Dot 0.05 mg/day label context, Divigel 0.1% summary data and other evidence context are recorded in the workspace transdermal evidence review; the label context is not re-fetched here and is not an independent validation of the model.

### 9.2 Project artifacts consulted

Package-relative paths below are within the public simulator package. Workspace-only provenance records are explicitly labelled and are not included in this package; their hashes are recorded as provenance for this snapshot.

| Project artifact | SHA-256 | What it supports |
|---|---|---|
| `src/pk/core.js` | `f3d4f87c2f1de8f364219f72ff0548cb218652bc5c5669b5cd6c23ced96014fc` | Shared PK core: model-data reference, units constant, input guards, time grid, quantile/band and metric helpers |
| `src/pk/injection.js` | `81e034e714c1968e77fc1a2c5ac4212e710099b35249faeb8478736b24b08ed7` | Injectable route and the shared limit-safe divided-difference builder used by the gel chain |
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
| `src/assets/model-data.js` | `981295c7b8231cd375827380f5d1dd115dfacffcf71ac08d120dc868c2a79966` | gel/tw/ow point parameters and 2,000 wide draws each; hours-vs-day units |
| `src/assets/preset-library.js` | `e0b62ee69484c61b044c8626125c4449e13ccae02b09563af4454871a3cacf9e` | Transdermal presets and four-route example |
| `tests/engine.test.mjs` | `1e8468bdb5547e38be1abdac170d6efee0769be6a4a9f781262b666799da4183` | Transdermal rounded steady anchors, guard and interval checks |
| `tests/four_route_suite_parity.mjs` | `58e91b2381753bd69f987c1679af1a6aeb75ed3192b8710b4c814279d4d2456a` | 27/27 parity of the integrated simulator against the local four-route dataset |
| `index.html` | `78e4fdc3f033d72d1456794bfbabb0d615acfeaaf66367c7a37ebab43368981e` | Browser entry page and classic-script/module loading order |
| `tests/data/four_route/` | scenario matrix `5588d920a84164cbb84d67e4c10cbc6e9f7da5a1f4fd583e853568daeb6babc1` | Local scenario inputs and reference outputs |
| Simulator README (`README.md`) | `a5ce3aecd05513e8796b3e5904f3f05caa205c55674f4586cc4d8374227095fd` | Route status, preset behavior and provenance limits |
| Workspace lineage table `PARAMETERS.csv` (not included in this package) | `69924fc96e79f0a99ebc61d171bd7c1a4cf6fe75545cda743fd1ccd2b1548714` | Gel/patch point values, units, `locally_fitted` status and source thread |
| Workspace model-data generator `build_inputs/tools/build_model_data.py` (not included in this package) | `edf56d7c84d1c5f7ef244e32990053fc6724f0d0a893dffbaab8c7071df81126` | Packaging path; values/draws copied, not fitted here |
| Workspace transdermal evidence review and model report (not included in this package) | — (read for provenance context) | Gel fit inputs, patch label context, confidence and gap statements |

No old narrative report iterations were used as a source of numbers; all numerical claims above were checked against the current `src/pk/`, `src/ui/`, `model-data.js`, `preset-library.js` and test files.
