# Injectable estradiol: a self-contained mathematical report

**Report date:** 2026-12-28<br>
**Checkout:** branch `work/estradiol-sim-layout-20261227`, `HEAD` `3981f115ee1ba79bb8a2644f464ff2329e57f232`<br>
**Route covered:** `injection` — `EB`, `EV`, `EEn`, `EC`, `EUn`, and `EUn casubq`<br>
**Status:** educational/research model only; **LOW CONFIDENCE / PROVENANCE UNVERIFIED** for the fitted injectable parameters. This is not medical advice, not a dosing tool, and not a validated individual prediction.<br>
**Accuracy gate:** internal implementation pass on 2026-12-28 at this snapshot (0 unresolved critical/major findings); the temporary verification log was deleted after acceptance.

## 1. Scope and status

This report explains how the simulator turns an injectable estradiol-ester dose into the concentration curves drawn for the `injection` route. It covers the compartment equations, their closed-form solution, finite repeated-dose superposition, periodic steady-state accumulation, custom finite schedules, parameter provenance, uncertainty bands, summary metrics, units, time grids, and the chart data flow.

The runtime model contains six injectable parameter sets:

- five intramuscular ester models: estradiol benzoate (`EB`), valerate (`EV`), enanthate (`EEn`), cypionate (`EC`), and undecylate (`EUn`);
- one subcutaneous castor-oil undecylate model, `EUn casubq`. The project warns that this model is not interchangeable with intramuscular `EUn`.

The dedicated **Injections** tab exposes three enabled presets: `EV 4 mg weekly`, `EV 6 mg weekly`, and `EV 8 mg weekly`, each with a 112-day window. Each preset supplies one repeated-dose row, and the runtime evaluates that row as the **periodic steady-state** solution, not as a finite accumulation curve starting from zero on day 0. Other inherited injection regimens in the **Superimposition** tab use the same engine functions.

The parameters and formulas are inherited from the third-party estrannaise.js source; they were not refitted in this repository. The current project documentation labels these fits **PROVENANCE UNVERIFIED / LOW CONFIDENCE**. The model output is an exogenous serum estradiol concentration above a zero baseline. It contains no endogenous baseline, no between-person variability, no assay calibration, and no clinical target-range claim.

## 2. Model structure and assumptions

### 2.1 Three-compartment chain

The injection model is a unidirectional, linear, first-order three-compartment chain. Let $x_1(t)$ be the amount of ester in the depot, $x_2(t)$ the amount in the intermediate ester compartment, and $x_3(t)$ the amount represented by the systemic estradiol compartment. Let $D_i$ be the dose of estradiol ester, in **mg ester**, delivered at time $t_i$. For multiple doses,

$$
\begin{aligned}
\frac{dx_1(t)}{dt} &= -k_1 x_1(t) + \sum_i D_i\,\delta(t-t_i),\\
\frac{dx_2(t)}{dt} &= k_1 x_1(t) - k_2 x_2(t),\\
\frac{dx_3(t)}{dt} &= k_2 x_2(t) - k_3 x_3(t),
\end{aligned}
\tag{1}
$$

with $x_1=x_2=x_3=0$ before the first dose. The reported serum estradiol concentration is

$$
C(t)=s\,x_3(t)\quad\text{(pg/mL)},
\tag{2}
$$

where $s$ is the scale parameter stored as `params[0]`, in **pg/mL per mg ester**. This is the estrannaise.js parameterisation: its ingredients documentation writes the cascade with state variables $(D,E_s,E_2)$ and a dose coefficient $d$; the simulator data store a scale $s$ separately, so the code multiplies the dose by `params[0]`. To avoid overloading the letter used for dose, this report writes the dose as $D$ and the scale as $s$.

The symbols and units are:

| Symbol | Code name | Meaning | Unit |
|---|---|---|---|
| $D_i$ or $D$ | `doseMg` | Ester dose administered at $t_i$ | mg ester |
| $s$ | `params[0]` (code also calls it `d`) | Concentration scaling per mg ester | pg/mL per mg ester |
| $k_1$ | `params[1]` | Depot-to-intermediate transfer rate | day$^{-1}$ |
| $k_2$ | `params[2]` | Intermediate-to-estradiol transfer rate | day$^{-1}$ |
| $k_3$ | `params[3]` | Estradiol elimination rate | day$^{-1}$ |
| $T$ | `intervalDays` | Time between scheduled injections | day |
| $t$ | time argument | Time since the schedule origin | day |
| $t_m$ | `tm` | Phase within a period, $0\le t_m<T$ | day |
| $x_1,x_2,x_3$ | internal states | Amounts in the three compartments | mg-equivalent |
| $C(t)$ | `y` | Serum estradiol concentration | pg/mL |
| $\operatorname{dd2}(t)$ | `makeExpDD2(...)(t)` | Second divided difference of $e^{-kt}$ | day$^2$ |

### 2.2 Assumptions and boundaries

The model assumes:

1. **Linear first-order kinetics.** Every transfer is proportional to the amount in its source compartment, so the response to a sum of doses is the sum of individual dose responses.
2. **An impulsive dose into the depot.** A scheduled dose is added as a Dirac impulse to $x_1$ at $t_i$. The injected ester is not itself reported as estradiol; it must traverse the cascade.
3. **A single unidirectional chain.** There is no back-transfer, no parallel depot, no saturable binding, and no concentration-dependent clearance.
4. **Route/ester-specific parameters.** Each of the six stored parameter vectors is evaluated separately. Parameters are not pooled across esters.
5. **Zero finite-time baseline.** For finite schedules, $x_1=x_2=x_3=0$ before the first dose and $C(0)=0$ at a dose time. The periodic steady-state path instead assumes an infinite train of past and future doses, so its value at day 0 is generally nonzero.
6. **No endogenous or individual-level component.** Output is exogenous E2 above zero; there is no baseline E2, no between-person random effect, no assay conversion, and no individual prediction.
7. **Linear dose scaling.** For fixed parameters and timing, multiplying the dose multiplies the entire curve by the same factor. The engine test suite checks this for a 6 mg versus 12 mg EV example.

Only one output, $x_3$, is observed. A three-rate linear chain inferred from only this output has permutation symmetry under interchange of its rate constants, which is the $D_3$/$S_3$ symmetry discussed in the estrannaise.js documentation. This repository does not optimise or refit the rates; it evaluates stored parameter vectors. The symmetry still matters for interpreting the stored fits: the three rates are model roles, and the fitted rates cannot be treated as separately identified physical processes from the output alone.

## 3. Single-dose mathematics

### 3.1 Laplace-transform derivation

Take the one-sided Laplace transform of (1) for a single dose $D$ at $t=0$ with zero initial conditions, and let $p$ be the Laplace variable:

$$
\begin{aligned}
(p+k_1)X_1(p) &= D,\\
(p+k_2)X_2(p) &= k_1 X_1(p),\\
(p+k_3)X_3(p) &= k_2 X_2(p).
\end{aligned}
$$

Forward substitution gives

$$
X_3(p)=\frac{D\,k_1 k_2}{(p+k_1)(p+k_2)(p+k_3)},\qquad
\widehat{C}(p)=\frac{D\,s\,k_1 k_2}{(p+k_1)(p+k_2)(p+k_3)}.
\tag{3}
$$

For distinct rates, partial fractions give

$$
\frac{k_1 k_2}{(p+k_1)(p+k_2)(p+k_3)}
=
\frac{k_1 k_2}{(k_1-k_2)(k_1-k_3)}\frac{1}{p+k_1}
-\frac{k_1 k_2}{(k_1-k_2)(k_2-k_3)}\frac{1}{p+k_2}
+\frac{k_1 k_2}{(k_1-k_3)(k_2-k_3)}\frac{1}{p+k_3}.
$$

Inverting each exponential term yields the single-dose closed form

$$
C_{\mathrm{sd}}(t)
=
D\,s\,k_1 k_2\,H(t)
\left[
\frac{e^{-k_1 t}}{(k_1-k_2)(k_1-k_3)}
-\frac{e^{-k_2 t}}{(k_1-k_2)(k_2-k_3)}
+\frac{e^{-k_3 t}}{(k_1-k_3)(k_2-k_3)}
\right],
\tag{4}
$$

where $H(t)=0$ for $t<0$ and $H(t)=1$ for $t\ge0$. Because the bracket is zero at $t=0$, the concentration starts continuously from $0$ at the dose time; the cascade delays the appearance of estradiol.

### 3.2 Divided-difference form

Define the symmetric second divided difference

$$
\operatorname{dd2}(t)
=
\sum_{m=1}^{3}
\frac{e^{-k_m t}}{\displaystyle\prod_{\substack{n=1\\n\ne m}}^{3}(k_m-k_n)}.
\tag{5}
$$

Then (4) is compactly

$$
C_{\mathrm{sd}}(t)=D\,s\,k_1 k_2\,H(t)\,\operatorname{dd2}(t).
\tag{6}
$$

The implementation's `makeExpDD2(k1, k2, k3)` returns a function evaluating (5), and `injectionValue` evaluates

$$
C(t)=s\,D\,k_1 k_2\sum_j \operatorname{dd2}(t-t_j)
\tag{7}
$$

over dose times $t_j<t$, using `doseMg * p[0] * p[1] * p[2] * dd2(age)` in the `j` loop. The code sorts the three rates before constructing the divided difference, which makes the evaluation manifestly permutation-invariant.

### 3.3 Equal-rate and near-equal-rate limits

The naive distinct-rate expression has removable singularities when rates coincide. `makeExpDD2` sorts the rates as $a\le b\le c$ and uses

$$
\tau=10^{-8}\max(|a|,|b|,|c|,10^{-300}).
\tag{8}
$$

The branches are:

1. If $c-a\le\tau$ (all three coalesce), let $m=(a+b+c)/3$:

$$
\operatorname{dd2}(t)=\tfrac{1}{2}t^2 e^{-mt}.
\tag{9}
$$

This is the confluent divided difference for the repeated node $m$.

2. Otherwise, if $b-a\le\tau$ (the lower pair coalesces), let $m=(a+b)/2$ and $f_m=e^{-mt}$, $f_c=e^{-ct}$, $f'_m=-t e^{-mt}$:

$$
\operatorname{dd2}(t)
=
\frac{f'_m-\dfrac{f_m-f_c}{m-c}}{m-c}.
\tag{10}
$$

3. Otherwise, if $c-b\le\tau$ (the upper pair coalesces), let $m=(b+c)/2$ and $f_a=e^{-at}$:

$$
\operatorname{dd2}(t)
=
\frac{f'_m-\dfrac{f_m-f_a}{m-a}}{m-a}.
\tag{11}
$$

4. Otherwise, evaluate the distinct-rate sum (5).

The derivative terms in (10) and (11) are the confluent limits obtained by replacing two nearly equal exponential nodes with their coalesced node and derivative. They return a finite value where the unregularised denominators would approach zero.

## 4. Repeated dosing, schedules, and steady state

### 4.1 Finite repeated doses

For a regular train of equal doses $D$ at $t_j=jT$, $j=0,1,2,\ldots$, linear superposition gives the finite-horizon value

$$
C_{\mathrm{fin}}(t)
=
D\,s\,k_1 k_2
\sum_{\substack{j\ge0\\t-jT>0}}
\operatorname{dd2}(t-jT).
\tag{12}
$$

In `injectionValue`, the upper index is

$$
J(t)=\left\lfloor \frac{t}{T}+10^{-12}\right\rfloor,
\tag{13}
$$

and the loop includes $j=0,\ldots,J(t)$, adding only terms with $z=t-jT>0$. At $t=jT$ the corresponding impulse contributes zero because $\operatorname{dd2}(0)=0$. `injectionCurve` builds this result on a grid starting at day 0.

For an arbitrary finite schedule of events $(D_i,t_i,\text{ester}_i)$, `injectionScheduleCurve` and the injection branch of `scheduleCurve` use the same sum, with each event's own parameter vector:

$$
C(t)=\sum_i D_i\,s_i\,k_{1,i}k_{2,i}\,\operatorname{dd2}_i(t-t_i)\,
\mathbf 1_{t-t_i>0}.
\tag{14}
$$

For all-injection custom tables, the UI uses the finite schedule evaluator; for mixed custom tables containing oral, gel, patch, or sublingual rows, the current UI builds sequential phases in table order before calling the generic schedule evaluator. In the mixed convention an injection row contributes one dose at the current cursor and consumes its entered repeat interval; a non-injection row repeats for its entered duration and consumes that duration. The all-injection legacy convention retains the old interval/absolute time modes: in interval mode the first row's time is ignored and later intervals are cumulative; in absolute mode row times are measured from day 0.

### 4.2 Periodic steady state

For an infinite, equally spaced train of equal doses $D$ every $T$ days, the periodic steady-state concentration is the causal sum over all past doses:

$$
C_{\mathrm{ss}}(t)
=
D\,s\,k_1 k_2
\sum_{n=-\infty}^{\infty}
H(t-nT)\,\operatorname{dd2}(t-nT).
\tag{15}
$$

Set the phase

$$
t_m=((t\bmod T)+T)\bmod T,
\qquad 0\le t_m<T.
\tag{16}
$$

For distinct rates, substitute (5) into (15) and use the geometric series for each exponential term:

$$
\sum_{n=-\infty}^{\infty}H(t-nT)e^{-k(t-nT)}
=
\sum_{j=0}^{\infty} e^{-k(t_m+jT)}
=
\frac{e^{-k t_m}}{1-e^{-kT}},
\qquad k>0,\ T>0.
\tag{17}
$$

Therefore

$$
\begin{aligned}
C_{\mathrm{ss}}(t)
=
D\,s\,k_1 k_2\Bigg[
&\frac{e^{-k_1 t_m}}{(1-e^{-k_1T})(k_1-k_2)(k_1-k_3)}\\
&-\frac{e^{-k_2 t_m}}{(1-e^{-k_2T})(k_1-k_2)(k_2-k_3)}
+\frac{e^{-k_3 t_m}}{(1-e^{-k_3T})(k_1-k_3)(k_2-k_3)}
\Bigg].
\end{aligned}
\tag{18}
$$

This is the closed form evaluated by `injectionSteadyValue` in its ordinary-rate branch. It is the same periodic solution documented in the estrannaise.js ingredients page, apart from the explicit scale $s$ and the different naming of dose and scale.

The steady-state curve is periodic, $C_{\mathrm{ss}}(t+T)=C_{\mathrm{ss}}(t)$, and the code maps every time to $t_m$ before evaluating (18). Day 0 on a steady-state plot is a phase boundary, not the first injection in a finite course.

### 4.3 Exposure and average level

Integrating the single-dose response (3) at $p=0$ gives

$$
\int_0^\infty C_{\mathrm{sd}}(t)\,dt
=
\left.\widehat{C}(p)\right|_{p=0}
=
\frac{D\,s\,k_1 k_2}{k_1 k_2 k_3}
=
\frac{D\,s}{k_3}.
\tag{19}
$$

For the periodic steady state, the area under one period is the same single-dose exposure, so

$$
\mathrm{AUC}_{T}=\int_0^T C_{\mathrm{ss}}(t)\,dt=\frac{D\,s}{k_3},
\qquad
\overline{C}_{\mathrm{ss}}=\frac{\mathrm{AUC}_T}{T}=\frac{D\,s}{k_3T}.
\tag{20}
$$

The average level is independent of $k_1$ and $k_2$; it depends on the ester only through its stored $k_3$, scale $s$, dose, and interval. The current tests check this identity numerically by trapezoidal integration. The UI's average is calculated from the sampled point curve rather than by substituting into (20) directly.

The trough shown by the calculator is the minimum of the sampled curve over the final cycle. It is not assumed analytically to occur at $t=0$: the code scans the final-cycle grid for both the maximum and minimum, because the true continuous minimum can occur slightly after the injection boundary in this delayed cascade.

### 4.4 Near-equal-rate branch in steady state

`injectionSteadyValue` first tests whether the full three-rate spread satisfies

$$
\max(k_i)-\min(k_i)\le 10^{-8}\max(|k_1|,|k_2|,|k_3|,10^{-300}).
\tag{21}
$$

If true, the code does not evaluate (18) directly. It evaluates the past-dose tail sum with the limit-safe divided difference:

$$
C_{\mathrm{ss}}(t)\approx
D\,s\,k_1 k_2\sum_{n=0}^{N-1}\operatorname{dd2}(t_m+nT),
\tag{22}
$$

with

$$
N=\min\left(5000,\ \left\lceil\frac{35}{\max(k_{\min}T,10^{-12})}\right\rceil\right),
\qquad k_{\min}=\min(k_1,k_2,k_3).
\tag{23}
$$

The $35$ cutoff gives an exponential tail of order $e^{-35}\approx 6.3\times10^{-16}$ when the ceiling is not capped by 5000. If the 5000-term cap binds, the remaining tail is of order $e^{-5000 k_{\min}T}$ rather than $e^{-35}$; that is a regime with very small $k_{\min}T$. All six stored point-parameter vectors have distinct rates and take the ordinary branch.

## 5. From mathematics to the chart

### 5.1 Which evaluator feeds which display path

The runtime exposes several injection-related functions. They share equations (1)-(22) but differ in schedule semantics and defaults:

| Engine entry point | What it evaluates | Default grid | Default draw count | Where it is used |
|---|---|---|---|---|
| `injectionValue(tDays, doseMg, intervalDays, params, dd2)` | One point of the finite regular-dose sum (12) | none | none | Low-level helper |
| `injectionSteadyValue(tDays, doseMg, intervalDays, params)` | One point of the periodic steady state (18) or (22) | none | none | Low-level helper |
| `injectionCurve(options)` | Finite regular-dose train starting at day 0 | `stepDays = 0.125` day (3 h) | all 313 draws unless `bandSamples` is supplied | Direct engine API and tests; not the primary displayed repeated-row path |
| `injectionSteadyCurve(options)` | Periodic steady-state curve at the requested window | `stepDays = 1/24` day (1 h) | 96 draws by default (capped by 313) | `repeatedCurve` for repeated injection rows and the three Injections-tab presets |
| `injectionScheduleCurve(options)` | Arbitrary finite list of ester doses at arbitrary day times | `stepDays = 0.125` day | 96 draws by default | Exported legacy finite-schedule API and tests |
| `scheduleCurve(options)` | Generic finite event schedule; injection events use (14) | `stepDays = 0.125` day unless supplied | 96 draws by default (52 if a sublingual event is present) | Current UI custom tables and mixed schedules |

`repeatedCurve` maps an injection repeated row to `injectionSteadyCurve`. The displayed **Injections** presets, therefore, show the periodic steady state, not a day-0 ramp-up. The finite accumulation view is available from `injectionCurve` or by placing individual doses in a finite custom schedule.

### 5.2 Time grid and horizon

For `injectionCurve` and `injectionSteadyCurve` the grid is

$$
x_i=i\,\Delta t,\qquad i=0,\ldots,n-1,\qquad
n=\operatorname{round}\!\left(\frac{H}{\Delta t}\right)+1,
\tag{24}
$$

with $H$ the requested horizon in days. The last plotted time is $(n-1)\Delta t$; when $H$ is not an exact multiple of $\Delta t$, this may differ from $H$ by up to about half a step. `injectionSteadyCurve` defaults to $\Delta t=1/24$ day (1 h), and `injectionCurve` defaults to $\Delta t=0.125$ day (3 h). `scheduleCurve` uses the step supplied by the caller; the app chooses 0.125 day for a horizon of at most 240 days, 0.25 day above 240 days, and 0.25/24 day when a sublingual event is present.

The input guards in the engine are:

| Entry point | Dose guard (per dose) | Interval guard | Horizon guard |
|---|---:|---:|---:|
| `injectionCurve` | $0<D\le60$ mg ester | $0<T\le60$ days | $0<H\le365$ days |
| `injectionSteadyCurve` | $0<D\le120$ mg ester | $0<T\le180$ days | $0<H\le2000$ days |
| `injectionScheduleCurve` | $0<D\le500$ mg ester | per-event time non-negative and finite | $0<H\le3000$ days |
| `scheduleCurve` | $0<D\le500$ mg ester | per-event time non-negative and finite | $0<H\le3000$ days |

For the UI, the window selector offers `auto`, 30, 56, and 112 days. The `ev-4-weekly`, `ev-6-weekly`, and `ev-8-weekly` presets request 112 days. In automatic mode the app starts from 14.1 days, raises the horizon to 28.2 days when the menstrual overlay is enabled, raises it to $5T$ for each visible repeated row, and for each custom event raises it to event time plus the engine's terminal-time rule, then rounds upward to 0.01 day. For an injection,

$$
t_{\mathrm{terminal}}^{\mathrm{inj}}
=
5\ln(2)\left(\frac{1}{k_1}+\frac{1}{k_2}+\frac{1}{k_3}\right)\ \text{days}.
\tag{25}
$$

This is a horizon heuristic implemented in `terminalTimeDays`, not a formal terminal half-life of a multi-exponential curve. For the EV point parameters it gives about 18.19 days; for `EUn casubq` it gives about 267.19 days.

For custom schedules, events are sorted by `timeDays`. The injection contribution is added at grid points after the event time; a grid point exactly at the event time has age zero and contributes zero. If an event falls between grid points, the first evaluated contribution is at the first grid point after it.

### 5.3 Point curve and uncertainty band

The solid line is always computed from the stored point parameter vector `model.params` using (14), (18), or (22), as appropriate. The band is computed from stored parameter draws `model.samples`:

1. The draw count is selected. `injectionSteadyCurve` uses
   $n_{\rm draw}=\min(313,\text{options.bandSamples}\,\text{or}\,96)$, so the UI default uses 96 draws, not all 313. `injectionCurve` uses all 313 unless a smaller `bandSamples` is supplied. `injectionScheduleCurve` and `scheduleCurve` use 96 by default for an injection-only schedule. The app's repeated-row path explicitly passes `bandSamples: 96`; the custom path also passes `96`.
2. `pickEvenly(items, n)` selects draws deterministically. If $n\ge N_{\rm stored}$ it keeps all; otherwise it selects index

$$
\ell_i=\left\lfloor\frac{i\,N_{\rm stored}}{n}\right\rfloor,\qquad i=0,\ldots,n-1.
\tag{26}
$$

For 313 stored draws and 96 selected draws, the first indices are $0,3,6,\ldots$ and the last selected index is $309$; indices 310-312 are not used in that plotted band. There is no random resampling at chart time.

3. For every draw $\ell$ and every grid time $t_i$, the engine evaluates the same formula with that draw's $(s,k_1,k_2,k_3)$. For a multi-event `scheduleCurve`, the same draw index `si` is used for every event (with modulo indexing if a model has fewer draws).
4. At each $t_i$, the sampled values across draws are sorted and quantiles are computed by linear interpolation on the sorted sample:

$$
Q(p)=v_{\lfloor j\rfloor}+\bigl(v_{\lceil j\rceil}-v_{\lfloor j\rfloor}\bigr)(j-\lfloor j\rfloor),
\quad j=(n_{\rm draw}-1)p,
\tag{27}
$$

for $p=0.05,0.50,0.95$. The stored band arrays are `p05`, `p50`, and `p95`.

The band is a pointwise **parameter-uncertainty envelope** over stored draws. It is not a confidence interval, not a posterior predictive interval, and not a model of between-person variability. The point curve is not required to equal the `p50` curve: in the EV example below they differ. In mixed schedules, pairing draws by the same index across different ester models is an implementation convention, not a documented joint posterior covariance model.

### 5.4 Metrics

For a steady-state row, `metricsFromCurve(x, y, intervalDays, horizonDays)` takes the **last cycle** of the requested window. The scan starts at

$$
t_{\rm cycle}=\max\bigl(0,\ H-\min(T,H)\bigr),
\tag{28}
$$

at the first grid index $i_0$ with $x_{i_0}\ge t_{\rm cycle}-10^{-9}$. The summary values are computed on the point curve only:

$$
\mathrm{peak}=\max_{i\ge i_0} y_i,\qquad
\mathrm{trough}=\min_{i\ge i_0} y_i,\qquad
\mathrm{end}=y_{n-1},
\tag{29}
$$

with their sampled times recorded as `peakTimeDays` and `troughTimeDays`. The average is the trapezoidal integral over the final cycle divided by its sampled duration:

$$
\overline{C}_{\rm grid}
=
\frac{1}{x_{n-1}-x_{i_0}}
\sum_{i=i_0+1}^{n-1}
\frac{y_i+y_{i-1}}{2}(x_i-x_{i-1}).
\tag{30}
$$

For the finite custom paths (`injectionScheduleCurve` and `scheduleCurve`), the metric scope is the **whole window**: peak and trough are the maximum and minimum across all plotted samples, the average is the trapezoidal integral over $[x_0,x_{n-1}]$, and the end value is the last sample. Discrete grid peak and trough can miss a narrow continuous-time extremum; the steady-state and default finite grids are listed in Sections 5.1-5.2.

The UI displays the point-estimate peak, trough, average, and end value with one decimal place and labels non-custom rows with the last-cycle scope. Metrics are not computed from the band and are not prediction intervals or target ranges.

### 5.5 Units, conversion, chart resampling, and export

The internal concentration is pg/mL. Dose is **mg ester**, not mg estradiol base; the scale $s$ carries the ester-to-concentration conversion and mass basis. The UI selector offers pg/mL, pmol/L, and ng/L. Conversion is applied only at the display/export layer:

$$
C_{\rm pmol/L}=3.6713\,C_{\rm pg/mL},\qquad
C_{\rm ng/L}=1\,C_{\rm pg/mL}\quad\text{(numerically)}.
\tag{31}
$$

The engine stores `PMOL_PER_PG = 3.6713`, with no per-ester or per-assay adjustment. The chart multiplies point and band values by this factor; it does not change stored parameters or metrics. The x-axis is always days since the schedule origin (or the phase boundary for a steady-state curve). The chart supports linear and logarithmic y-scales; logarithmic mode omits nonpositive values, and linear mode uses `beginAtZero`.

Chart rendering gathers all visible series and resamples them to a common grid before drawing:

$$
\Delta x_{\rm common}=\min_s \Delta x_s,\qquad
x_i^{\rm common}=i\,\Delta x_{\rm common},
\tag{32}
$$

using linear interpolation and endpoint clamping within each source series. This is a display alignment step, not an extra dose calculation. Chart.js is instantiated as a line chart with point radius zero, `tension: 0.08`, and no animation; hover tooltips use piecewise-linear interpolation on the resampled common-grid arrays (`_commonX`, `_rawY`). Thus the exact model values are the sampled arrays; the plotted stroke between points includes a small visual spline smoothing.

CSV export multiplies values by the same unit factor and writes six-decimal numbers using the first visible series' x-grid and per-series array indices. Unlike the chart, the export does not resample every series onto the common grid. If a mixed schedule has series with different grids or lengths, exported columns should be checked against their source grids. This is an export-path caveat, not a change to the underlying formulas.

### 5.6 Code-to-claim map

All line ranges below are current at this snapshot and are relative to the simulator package root.

| Claim or formula | Implementation |
|---|---|
| Limit-safe second divided difference and equal/near-equal branches (5), (8)-(11) | `src/pk/injection.js:23-56` |
| Finite regular repeated-dose sum (12)-(13) | `src/pk/injection.js:58-72` |
| Model lookup and terminal-time heuristic (25) | `src/pk/injection.js:74-86` |
| Near-equal spread test (21) | `src/pk/injection.js:88-91` |
| Periodic steady-state closed form (18) and tail-sum branch (22)-(23) | `src/pk/injection.js:98-125` |
| Steady-state curve, draw selection and band (26)-(27) | `src/pk/injection.js:131-157` |
| Arbitrary finite injection schedules and draw-wise bands | `src/pk/injection.js:163-243` |
| Finite regular-dose curve, defaults, guards and metrics | `src/pk/injection.js:245-312` |
| Uniform grid, deterministic draw selection, quantiles and last-cycle metrics (24), (28)-(30) | `src/pk/core.js:36-118` |
| Repeated-row dispatch to `injectionSteadyCurve` | `src/pk/api.js:175-206` |
| Generic finite-event schedule (injection branch) | `src/pk/api.js:269-360` |
| UI repeated-row series and custom-series assembly | `src/ui/results.js:41-119` |
| UI custom schedule times and auto-horizon rules | `src/ui/controls.js:176-260` |
| Common chart grid resampling and export caveat | `src/ui/chart.js:24-55`, `src/ui/chart.js:147-276`, `src/ui/chart.js:413-454` |

## 6. Parameters and provenance

### 6.1 Stored point parameters and draws

Every injectable model has one 4-element point vector and 313 stored four-element draws. The point values and units are:

| Model | Route | $s$ (pg/mL per mg ester) | $k_1$ (day$^{-1}$) | $k_2$ (day$^{-1}$) | $k_3$ (day$^{-1}$) | Stored draws |
|---|---|---:|---:|---:|---:|---:|
| `EB` — estradiol benzoate | IM | 1893.1 | 0.67 | 61.5 | 4.34 | 313 |
| `EV` — estradiol valerate | IM | 478 | 0.236 | 4.85 | 1.24 | 313 |
| `EEn` — estradiol enanthate | IM | 191.4 | 0.119 | 0.601 | 0.402 | 313 |
| `EC` — estradiol cypionate | IM | 246 | 0.0825 | 3.57 | 0.669 | 313 |
| `EUn` — estradiol undecylate | IM | 471.5 | 0.01729 | 6.528 | 2.285 | 313 |
| `EUn casubq` — undecylate in castor oil | SC | 16.15 | 0.046 | 0.022 | 0.101 | 313 |

The generated payload states the units explicitly as `d: pg/mL scale per mg ester; k1,k2,k3: 1/day`. The tests assert six injectable models and 313 draws for `EV` and `EUn casubq`; parsing the current payload confirms 313 draws for all six.

The point estimate is not identical to the median of the stored draws. For example, for `EV`:

| Parameter | Point value | Draw 5th percentile | Draw median | Draw 95th percentile |
|---|---:|---:|---:|---:|
| $s$ | 478 | 326.18 | 505.3 | 839.52 |
| $k_1$ | 0.236 | 0.189 | 0.231 | 0.2932 |
| $k_2$ | 4.85 | 2.426 | 5.05 | 22.786 |
| $k_3$ | 1.24 | 0.90 | 1.30 | 2.024 |

These quartile-like summaries are descriptive of the stored sample, not confidence limits on a physical quantity. The sample ranges for EV are $s\in[226.7,975.5]$, $k_1\in[0.173,0.375]$, $k_2\in[1.98,49.43]$, and $k_3\in[0.66,2.40]$.

### 6.2 Provenance and missing links

The provenance chain is:

1. The generated browser data payload is built by the workspace model-data generator `build_model_data.py` (not included in this package) from the frozen v2 source payload `model_data.json`, specifically its `PKParameters` and `mcmcSamplesPK` arrays. The builder's own header states that it packages existing parameters/draws and does not fit or change values.
2. The workspace lineage table `PARAMETERS.csv` (not included in this package) lists all six injectable vectors with `locally_fitted = no` and source thread: **estrannaise.js snapshot, commit `47198c4e0738849e9ac5b51605a477a5a6a1e814`, third party, not refit locally**.
3. The simulator `README.md` records the upstream `https://github.com/WHSAH/estrannaise.js.git` source and upstream commit `47198c4e0738849e9ac5b51605a477a5a6a1e814`; `THIRD_PARTY_NOTICES.md` records that upstream commit and the repository archive commit `099a5cf37722f8f5a2866da39520327055858cf2` where the removed working-tree snapshot remains readable. The later archive location is not evidence of the data's origin.
4. The workspace provenance records `LINEAGE.md`, `OPEN_QUESTIONS.md` (item 5), and `CHANGE_LOG_V2.md` (not included in this package) record that there is **no local injection fit script, no posterior `.npz` for injectables, no traceable raw-to-parameter extraction, and no complete primary-data manifest**. The injectable fits are therefore labelled **PROVENANCE UNVERIFIED / LOW CONFIDENCE**.
5. The migrated parameter table marks assay, population, and studied dose/regimen fields as not reported in the migrated fit file rather than inventing them. The draw-generation design, joint posterior/covariance provenance, and study-level recovery remain incomplete. The stored values are usable here only as the inputs that the current simulator actually evaluates.

## 7. Validation and limitations

### 7.1 Checks run for this report

From this simulator package root in the current checkout:

- `node --test tests/engine.test.mjs` — **PASS**, 1 test file passed, 0 failed. This test covers `makeExpDD2` equal/near-equal limits, the EV 6 mg every-7-days finite/steady anchors, dose linearity, periodic boundary and average identity, the unified repeated interface, and custom injection superposition.
- `node tests/four_route_suite_parity.mjs` — **PASS**: integrated calculator matches the frozen Stage 4 suite for **27/27 production scenarios**; maximum central difference and maximum band difference were both `0.0004999 pg/mL`; the oral reference simulator was excluded as a separately accepted comparator.
- Direct read-only Node evaluations of the current engine confirmed the EV 6 mg weekly numbers in Section 8, the all-six-model draw counts, the 96-draw band values, and the equal-rate edge cases discussed next.

The report passed its internal implementation accuracy gate on 2026-12-28 at this snapshot (0 unresolved critical/major findings); the temporary verification log was deleted after acceptance. These are **internal implementation checks**, not independent external validation, not a clinical validation, and not evidence that the inherited parameters predict a person's estradiol level.

### 7.2 What the checks establish and what they do not

The tests establish that the current JavaScript formulas are finite and internally consistent for the stored parameter sets, that the equal-rate limit (9) returns the analytic coalesced value, that double dose doubles the finite curve, that the periodic evaluator has the expected periodic boundary and average, and that custom schedules equal the sum of their component single-dose expressions. The parity script checks agreement with a previously frozen implementation suite. None of these tests identifies the parameters from primary individual data, calibrates a prediction interval, or establishes external validity.

Important limitations remain:

- **Provenance gap.** The injectable parameter values and 313 draws are inherited from the estrannaise.js snapshot, not fitted or independently reproduced here. Primary-data recovery, assay/population metadata, and joint posterior provenance are missing.
- **Parameter draws are not between-person variability.** The 5-95% band is a marginal envelope over stored parameter vectors; it models neither assay error nor an individual's random effect. The UI uses only 96 of 313 draws for the injection steady-state band, selected deterministically.
- **Point estimate versus band median.** The solid curve uses the stored point vector; `p50` is the median of selected draws. They need not coincide.
- **Single-output identifiability.** Only $x_3$ is observed in this route, so the three rates have permutation-equivalent representations in a fit. The code evaluates given rates and does not attempt to break that symmetry by optimisation.
- **Degenerate steady-state pairs.** `makeExpDD2` protects the finite/unitary divided-difference evaluator for equal and near-equal pairs. In `injectionSteadyValue`, the special limit-safe branch is entered only when the **full three-rate spread** satisfies (21). A hypothetical exact pair equality with the third rate different falls through to (18), whose denominator contains $k_1-k_2$, $k_2-k_3$, or $k_1-k_3$; a direct read-only check returns `NaN` for rates `(1,1,2)` or `(1,2,2)` with a different third rate. Such a pair is not present in the six stored point vectors, but this is an uncovered singular input domain in the steady-state helper.
- **Truncated limit branch.** In the near-equal branch (22), the geometric tail is truncated at $N$ terms. When $k_{\min}T$ is small enough that the 5000 cap binds before the nominal $e^{-35}$ tail, the residual is $e^{-5000k_{\min}T}$ and depends on the small-rate regime. This is a numerical approximation in addition to the tolerance in (8).
- **Grid resolution.** Peak and trough are sampled from the chosen grid. The default steady-state grid is 1 hour; default finite `injectionCurve` is 3 hours; custom schedules use the app's chosen step (3 or 6 hours for injection-only, finer if sublingual is present). Extremes between grid points are not solved analytically. The 112-day steady-state example is well resolved at 1 hour, but coarser user-selected grids can change displayed extrema.
- **Shared draw-index convention.** In `scheduleCurve`, different models use the same draw index for a band curve; no cross-model correlation matrix is documented. Do not read the mixed band as a jointly calibrated posterior.
- **Plot versus export.** Chart series are linearly resampled to a common x-grid, whereas CSV export indexes each series against the first visible series' x array. Mixed grids can therefore make export columns non-aligned.
- **Dose basis and extrapolation.** Injectable inputs are mg ester, not mg E2 base. The model is linear in dose; high-dose regions and regions outside the fitted evidence are extrapolations, as the engine's own warnings state. `EUn casubq` is a separate SC model and is not interchangeable with IM `EUn`.
- **No clinical use.** This is an educational/research calculation with no independent validation, no individual prediction, and no target-range inference. The numbers below are model outputs at an example preset, not recommended doses or expected patient levels.

## 8. Worked example: the `EV 6 mg weekly` preset

Take the default Injections-tab preset `ev-6-weekly`: estradiol valerate, $D=6$ mg ester every $T=7$ days, point parameters

$$
(s,k_1,k_2,k_3)=(478,\ 0.236,\ 4.85,\ 1.24),
$$

with rates per day and a requested window of 112 days. This is a mathematical example from the preset, not a dosing recommendation.

### 8.1 Average identity

From (20),

$$
\overline{C}_{\rm ss}
=
\frac{D\,s}{k_3T}
=
\frac{6\times478}{1.24\times7}
=
330.414747\ \text{pg/mL}.
\tag{33}
$$

The analytic value is $330.4147465437788$ pg/mL. The engine's sampled last-cycle
trapezoidal average is `330.4147341377754 pg/mL`, a difference of
$1.24\times10^{-5}$ pg/mL (relative difference $3.8\times10^{-8}$), which is the
finite-grid residual of the 1-hour trapezoidal average. The test suite checks
the same steady-state average identity on an EEn example with a relative
tolerance of $2\times10^{-4}$, not as an exact floating-point equality.

### 8.2 Geometric accumulation factors

For the three rates at $T=7$ days,

$$
\begin{aligned}
e^{-k_1T}&=e^{-0.236\times7}=0.1916661926,\\
e^{-k_2T}&=e^{-4.85\times7}=1.8018\times10^{-15},\\
e^{-k_3T}&=e^{-1.24\times7}=0.0001699511.
\end{aligned}
$$

The factors $1/(1-e^{-kT})$ in (18) are therefore approximately $1.2371127$, $1.0000000$, and $1.0001700$. The $k_2$ contribution is effectively instantaneous on the weekly scale; the $k_1$ term is the slow depot term that produces the large accumulation factor; the $k_3$ factor adds about 0.017% accumulation relative to a single pass. History before day 0 is exactly what makes the steady-state trough at day 0 nonzero.

### 8.3 Phase values from the implementation

Evaluating (18) on the 1-hour grid and extracting the default 96-draw band (rounded to three decimals) gives:

| Phase $t_m$ (days) | Point curve $C_{\rm ss}$ (pg/mL) | `p05` (pg/mL) | `p50` (pg/mL) | `p95` (pg/mL) |
|---:|---:|---:|---:|---:|
| 0.000 | 167.872 | 141.760 | 172.847 | 210.228 |
| 0.500 | 309.214 | 278.717 | 320.270 | 369.288 |
| 1.000 | 431.767 | 391.470 | 437.500 | 482.314 |
| 1.667 (peak sample) | 476.944 | 440.909 | 480.283 | 520.748 |
| 2.000 | 470.971 | 432.933 | 473.844 | 512.156 |
| 7.000 | 167.872 | 141.760 | 172.847 | 210.228 |

For comparison, the single-dose formula (4) at $t=1$ day gives

$$
\operatorname{dd2}(1)=0.09111606784\ \text{day}^2,
\qquad
C_{\rm sd}(1)=6\times478\times0.236\times4.85\times0.09111606784
=299.108\ \text{pg/mL},
$$

whereas the periodic curve at phase 1 day is 431.767 pg/mL because earlier doses are still contributing.

### 8.4 Summary metrics

On the 112-day window at 1-hour resolution, the last cycle is days 105-112. The point-curve metrics returned by `injectionSteadyCurve` are:

| Metric | Value | Note |
|---|---:|---|
| Peak | 476.9442779 pg/mL | at day 106.6667 (phase 1.6667 d) |
| Trough | 167.8719961 pg/mL | at day 105.0000 (phase 0) |
| Average | 330.4147341 pg/mL | trapezoidal last-cycle average; matches (20) |
| End of window | 167.8720 pg/mL | at day 112; equals trough for periodic alignment |
| Peak phase | 1.6667 d after cycle boundary | 1-hour sampled value |
| Trough phase | 0.0000 d | 1-hour sampled value |

The finite 112-day `injectionCurve` and the periodic `injectionSteadyCurve` answer different questions during the early window: at day 0 the finite curve is 0 pg/mL, whereas the steady-state curve already has a trough of 167.872 pg/mL from the assumed infinite dosing history. When both are evaluated on the same 1-hour grid, their last-cycle metrics agree to better than $10^{-8}$ pg/mL at this horizon (peak difference about $1.96\times10^{-9}$ pg/mL); the test suite asserts the rounded anchors 476.94, 167.87, and 330.42 pg/mL. A single 6 mg EV dose evaluated through `injectionScheduleCurve` on a 1-hour grid peaks at 366.705 pg/mL at 1.917 days and has returned to about 4.99 pg/mL by day 21; that single-dose comparison illustrates accumulation and is not a therapeutic target.

## 9. Resources

### 9.1 External sources and documentation

- [estrannaise.js — "ingredients" documentation](https://estrannai.se/docs/ingredients/) — explanatory reference for the three-compartment ester model, Laplace/closed-form derivation, periodic steady state, geometric accumulation, average-level identity, battery of rate symmetries, and the estrannaise.js parameterisation that this route adapts.
- [estrannaise.js upstream repository](https://github.com/WHSAH/estrannaise.js) — recorded upstream source `https://github.com/WHSAH/estrannaise.js.git`, upstream commit `47198c4e0738849e9ac5b51605a477a5a6a1e814`; the removed snapshot is archived at repository commit `099a5cf37722f8f5a2866da39520327055858cf2` (see `README.md` and `THIRD_PARTY_NOTICES.md`). The inherited parameters, samples, and formulas retain third-party MIT attribution.
- [Chart.js 4.4.1 documentation](https://www.chartjs.org/docs/4.4.1/) — rendering library used by the browser interface; presentation only, not part of the pharmacokinetic equations.

### 9.2 Project artifacts consulted

Paths are relative to the simulator package root for artifacts included in this package. Workspace-only provenance records are labelled explicitly and are not included in this package; their SHA-256 values are for the corresponding workspace files and were checked for this revision. SHA-256 values are for the final files of this package revision.

| Project artifact | SHA-256 | What it supports |
|---|---|---|
| `src/pk/core.js` | `f3d4f87c2f1de8f364219f72ff0548cb218652bc5c5669b5cd6c23ced96014fc` | Shared PK core: model-data reference, units constant, input guards, time grid, quantile/band and metric helpers |
| `src/pk/injection.js` | `81e034e714c1968e77fc1a2c5ac4212e710099b35249faeb8478736b24b08ed7` | Injection route: limit-safe divided differences, finite/periodic/steady/schedule evaluators and bands |
| `src/pk/oral.js` | `3499a9794499c220c6d340b33f44c62c6499b65f365ebf95437e71cdb4fc8ea9` | Oral route: saturable AUC scale, Bateman shape, finite/repeated/steady evaluation and metrics |
| `src/pk/sublingual.js` | `c9f25b68734f7f5ad1265028891642a72585442e38a1972cd461026b4d307a3c` | Exploratory sublingual route: anchor curves, steady state, metrics, band and warnings |
| `src/pk/transdermal.js` | `0b714ce53356dcff7ec83f8c2911b2dafa28559fa205c5dceaa5b2f2bea6744b` | Transdermal gel/patch route: transition, events, periodic DD2, finite and steady curves |
| `src/pk/api.js` | `ea1e145d8815d67a734a3f730898c7f694a19a8476d1843bc21ba9c865f7dae4` | Route dispatch, repeatedCurve, scheduleCurve, unit conversion and frozen public API |
| `src/ui/main.js` | `ef7a7abd4dbdd9a7ff5b30c40ad739b5be74ed198530ac5511f2ff6fa2f9d0e3` | Browser ES-module entry point; installs compatibility globals and starts the UI and reference panel |
| `src/ui/context.js` | `b7a115738e6d6f5961ad634f1712caf4fe22f498e5e8998fff72e0b745d11bdc` | Shared UI state, constants, data references and helper functions |
| `src/ui/controls.js` | `2fb799c720e9430eb08574828ff535e629ec89b766e58f2452f7841d37d8b3eb` | Preset/control synchronization, custom schedule construction and auto-horizon helpers |
| `src/ui/tables.js` | `79193d8c52e1fc46763d28692798b2451105eb8ae08bf1e27f25dea312235d08` | Repeated/custom dose-table DOM editing |
| `src/ui/results.js` | `d4ae7473fcc8b8d12f7a7e3031b66d317438f4b5ea26f7263ba47908cfac9ac7` | Result assembly, metric cards, warnings and schedule/method rendering |
| `src/ui/chart.js` | `e7125b91b8c1e3f5572dc1f1309b73031795d5576f4f1b155c43e26ca3cdc166` | Resampling, Chart.js rendering, CSV export, theme and share URL |
| `src/ui/bootstrap.js` | `67ec1c6a4f4e66d00e957e7cf77e328ea6f1bec3e50bab62474f0da8f87f5b09` | Event wiring and startup |
| `src/reference/panel.js` | `959e2e7e8b4cb839ab4cb3408c53ffc0e2626b4ab2f25486f5c1230061c081c6` | Opt-in reference/test panel controller; not part of the production route math |
| `src/vendor/chart.umd.min.js` | `81ffafe13c37e1b25793b020d446f4d9739b949dadb7f9f79d709a0cad781c2f` | Vendored Chart.js 4.4.1 bundle; rendering only |
| `src/assets/model-data.js` | `981295c7b8231cd375827380f5d1dd115dfacffcf71ac08d120dc868c2a79966` | Point parameters, all 313 stored draws per injectable, units declaration |
| `src/assets/preset-library.js` | `e0b62ee69484c61b044c8626125c4449e13ccae02b09563af4454871a3cacf9e` | `ev-4-weekly`, `ev-6-weekly`, `ev-8-weekly` definitions (112-day windows, repeated rows) |
| `tests/engine.test.mjs` | `1e8468bdb5547e38be1abdac170d6efee0769be6a4a9f781262b666799da4183` | Numerical anchors, equal-rate checks, dose linearity, steady-state identities, schedule superposition |
| `tests/four_route_suite_parity.mjs` | `58e91b2381753bd69f987c1679af1a6aeb75ed3192b8710b4c814279d4d2456a` | 27/27 parity of the integrated simulator against the local four-route dataset |
| `index.html` | `78e4fdc3f033d72d1456794bfbabb0d615acfeaaf66367c7a37ebab43368981e` | Browser entry page and classic-script/module loading order |
| `tests/data/four_route/` | scenario matrix `5588d920a84164cbb84d67e4c10cbc6e9f7da5a1f4fd583e853568daeb6babc1` | Local known scenario inputs and reference outputs used by the parity check |
| Simulator README (`README.md`) | `a5ce3aecd05513e8796b3e5904f3f05caa205c55674f4586cc4d8374227095fd` | Route status, preset behavior, numeric anchors, provenance limits |
| Workspace frozen v2 source payload `model_data.json` (not included in this package) | `9118556916c91324cc022ffb6b168a77906fab38c350db47d9956f8981371c56` | Frozen source payload copied into `model-data.js` (`PKParameters`, `mcmcSamplesPK`) |
| Workspace model-data generator `build_inputs/tools/build_model_data.py` (not included in this package) | `edf56d7c84d1c5f7ef244e32990053fc6724f0d0a893dffbaab8c7071df81126` | Packaging path; confirms values/draws are copied, not fitted |
| Workspace lineage table `PARAMETERS.csv` (not included in this package) | `69924fc96e79f0a99ebc61d171bd7c1a4cf6fe75545cda743fd1ccd2b1548714` | Per-parameter source thread, units, `locally_fitted = no`, missing fields |
| Workspace lineage record `LINEAGE.md` (not included in this package) | `9509c6d70dda279bb34380d76e6135ee19511dbf7512f7f1dc22e7b8f9eae053` | Injection provenance chain and missing fit/posterior links |
| Workspace provenance record `CHANGE_LOG_V2.md` (not included in this package) | `72557363b910c3f65d6ff658ba55b866a21ac3b88038f78538498661a013a396` | v2 equal-rate remediation and retained provenance caveats |
| Workspace provenance record `VALIDATION_V2.md` (not included in this package) | `aba6a76210425dc8ca01fa9e3534d6928283ea611d5d458ad1536408001b6ca4` | Recorded v2 validation scope and remaining gaps |
| Workspace evidence review record for injection (not included in this package) | — (evidence review, read for scope/status context) | Route evidence-review scope, stated provenance limits, and the warning that illustrative outputs are not measured blood levels |

Workspace documentation consulted but not used as a numerical source (not included in this package): `OPEN_QUESTIONS.md` (item 5 on missing injectable fit provenance). The parity runner consulted is `tests/four_route_suite_parity.mjs`; the third-party attribution record is `THIRD_PARTY_NOTICES.md`. No old narrative report iterations were read or used.
