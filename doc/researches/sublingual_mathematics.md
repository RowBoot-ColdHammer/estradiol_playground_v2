# Sublingual estradiol in `estradiol-workspace`: an exploratory anchor-model mathematics report

**Report date:** 2026-12-28<br>
**Checkout:** branch `work/estradiol-sim-layout-20261227`, `HEAD` `3981f115ee1ba79bb8a2644f464ff2329e57f232`<br>
**Route covered:** `sublingual` — `SL-BATEMAN-X0` v0.1-exploratory<br>
**Status:** **EXPLORATORY / LOW CONFIDENCE.** Only the 1 mg single-dose curve is an anchor-based exploratory model. Repeated-dose and steady-state views are experimental, assumption-only linear superpositions, not an evidence-supported steady state. This is educational/research material: not medical advice, not a dosing tool, not a prediction of an individual blood test, and not clinically or externally validated.
**Accuracy gate:** internal implementation pass on 2026-12-28 at this snapshot (0 unresolved critical/major findings); the temporary verification log was deleted after acceptance.

All repository paths below are relative to the simulator package root (`calculator/`). Line references refer to the files at this checkout, whose hashes are listed in Section 1.4 and Section 9.2.

## 1. Scope and status

### 1.1 What the route computes

The sublingual route implements an exploratory one-compartment, first-order-absorption **Bateman anchor model** with a single composite scale constant. It has three stored point parameters $(S,k_a,k_e)$ and 52 stored anchor-assumption parameter sets. The runtime evaluates:

- a **single-dose** curve $C_1(t)=D\,S(e^{-k_e t}-e^{-k_a t})$, with $t$ in hours, $D$ in mg E2 base, and $C$ in pg/mL;
- the same formula at 0.5 mg and 2 mg as **linear dose-scaling assumptions** (only 1 mg is anchored);
- an **experimental periodic steady-state** expression for repeated equal doses at 8, 12 or 24 h intervals (and other positive intervals accepted by the engine up to 2 days);
- **finite custom schedules** formed by summing single-dose contributions at arbitrary event times;
- a **52-point anchor-assumption sensitivity envelope** labelled `p05`, `p50`, `p95` and described as a 5–95% envelope;
- point-estimate summary metrics (peak, trough, trapezoidal average, end-of-window value), the 0.25 h time grid used for the standalone sublingual evaluators, and the browser display/export behaviour.

The main browser tab, **Sublingual**, exposes four presets (`sl_1mg_single`, `sl_1mg_q24`, `sl_1mg_q12`, `sl_0_5mg_single`) and the route appears once more as the fifth curve of the `superimposition-four-routes` preset. The four sublingual presets and their exact numeric inputs are listed in Section 5.7.

### 1.2 Model identity, evidence basis and status

The generated payload identifies the route as:

| Field | Stored value |
|---|---|
| `meta.model_id` | `SL-BATEMAN-X0` |
| `meta.model_version` | `v0.1-exploratory` |
| `meta.confidence` | `LOW CONFIDENCE — EXPLORATORY` |
| `meta.band.kind` | `anchor_assumption_sensitivity_envelope_5_95` |
| `meta.band.n_points` | `52` |

(`src/assets/model-data.js:71668-71692`.) The model is anchored to the accepted summary evidence from **Doll et al. 2022** (PMID 34781041, DOI 10.1016/j.eprac.2021.11.081), a small single-dose crossover study in $n=10$ transgender women. The project's accepted rows are **abstract-only**. They report a sublingual 1 mg mean $C_{\max}$ of 144 pg/mL at $t_{\max}=1$ h and an $AUC_{0-8}$ 1.8-fold higher than the oral comparator. The runtime uses that ratio multiplied by the **v2 oral model's predicted** 1 mg $AUC_{0-8}$ (246.35380829061933 pg·h/mL), not a published absolute sublingual AUC. The full-text/SAP evidence is not recorded as available.

The model has no dense concentration–time data, no repeated-dose/steady-state sublingual evidence, no identified absolute bioavailability, volume or clearance, and no posterior sample set. The 52 stored sets are a deterministic anchor grid, not a posterior sample. A registry absolute $AUC_{0-8}$ of **74.0883 mg·h/L** (identifier `W3-SL-003`) is explicitly flagged as implausible and unusable; it is preserved only as a flag/warning and is not used, converted, corrected or pooled anywhere. The string occurs only in warning/metadata text (`src/pk/sublingual.js:107`; `src/assets/model-data.js:71691,72172`).

The separate **reference/test mode** does not contain this model: the older structural placeholder `SL-M0` remains unavailable there (`index.html:115`), while `SL-BATEMAN-X0` is the exploratory production-tab model described in this report.

### 1.3 What the route does not claim

The report and the implementation make no claim that:

- the 5–95% envelope is a confidence interval, a posterior interval, a prediction interval, a tolerance interval or between-person variability;
- repeated-dose/steady-state sublingual levels are observed, estimated, validated or evidence-supported;
- $S$ is a bioavailability, a volume, a clearance, or a separately identifiable physiological constant;
- the 0.5 mg, 2 mg, 8 h or custom-schedule results are measured or independently anchored;
- the curve is clinically useful for dosing, monitoring, target attainment, or individual prediction;
- the model is externally validated by tests, parity checks or this report.

### 1.4 Snapshot and hashes

The hashes below were recomputed from the files at the recorded checkout using `shasum -a 256`; all matched the snapshot used for this report.

| Artifact | SHA-256 |
|---|---|
| `src/pk/core.js` | `f3d4f87c2f1de8f364219f72ff0548cb218652bc5c5669b5cd6c23ced96014fc` |
| `src/pk/injection.js` | `81e034e714c1968e77fc1a2c5ac4212e710099b35249faeb8478736b24b08ed7` |
| `src/pk/oral.js` | `3499a9794499c220c6d340b33f44c62c6499b65f365ebf95437e71cdb4fc8ea9` |
| `src/pk/sublingual.js` | `c9f25b68734f7f5ad1265028891642a72585442e38a1972cd461026b4d307a3c` |
| `src/pk/transdermal.js` | `0b714ce53356dcff7ec83f8c2911b2dafa28559fa205c5dceaa5b2f2bea6744b` |
| `src/pk/api.js` | `ea1e145d8815d67a734a3f730898c7f694a19a8476d1843bc21ba9c865f7dae4` |
| `src/ui/main.js` | `ef7a7abd4dbdd9a7ff5b30c40ad739b5be74ed198530ac5511f2ff6fa2f9d0e3` |
| `src/ui/context.js` | `b7a115738e6d6f5961ad634f1712caf4fe22f498e5e8998fff72e0b745d11bdc` |
| `src/ui/controls.js` | `2fb799c720e9430eb08574828ff535e629ec89b766e58f2452f7841d37d8b3eb` |
| `src/ui/tables.js` | `79193d8c52e1fc46763d28692798b2451105eb8ae08bf1e27f25dea312235d08` |
| `src/ui/results.js` | `d4ae7473fcc8b8d12f7a7e3031b66d317438f4b5ea26f7263ba47908cfac9ac7` |
| `src/ui/chart.js` | `e7125b91b8c1e3f5572dc1f1309b73031795d5576f4f1b155c43e26ca3cdc166` |
| `src/ui/bootstrap.js` | `67ec1c6a4f4e66d00e957e7cf77e328ea6f1bec3e50bab62474f0da8f87f5b09` |
| `src/reference/panel.js` | `959e2e7e8b4cb839ab4cb3408c53ffc0e2626b4ab2f25486f5c1230061c081c6` |
| `src/vendor/chart.umd.min.js` | `81ffafe13c37e1b25793b020d446f4d9739b949dadb7f9f79d709a0cad781c2f` |
| `src/assets/model-data.js` | `981295c7b8231cd375827380f5d1dd115dfacffcf71ac08d120dc868c2a79966` |
| `src/assets/preset-library.js` | `e0b62ee69484c61b044c8626125c4449e13ccae02b09563af4454871a3cacf9e` |
| `tests/engine.test.mjs` | `1e8468bdb5547e38be1abdac170d6efee0769be6a4a9f781262b666799da4183` |
| `tests/four_route_suite_parity.mjs` | `58e91b2381753bd69f987c1679af1a6aeb75ed3192b8710b4c814279d4d2456a` |
| `index.html` | `719ba1170440417c5c5c44c8aac64478ee8318366b0df26b89e4eb75ee9b9d65` |

Parity-test input hashes are listed in Section 9.2.

## 2. Model structure and assumptions

### 2.1 The implemented model

For one dose $D>0$ at $t=0$, the implemented sublingual concentration is

$$
C_1(t;D)=D\,S\left(e^{-k_e t}-e^{-k_a t}\right),\qquad t\ge 0,
\tag{1}
$$

with $t$ in hours, $D$ in mg E2 base, $S$ in pg/mL per mg E2, and $k_a,k_e$ in h$^{-1}$. The engine accepts time in days and converts internally with $t_{\text{hours}}=24\,t_{\text{days}}$ (`src/pk/sublingual.js:25-32`). The formula is not integrated by a numerical ODE solver; every evaluator calls the closed form.

Equation (1) is the solution of the one-compartment first-order-absorption system

$$
\frac{dC}{dt}+k_e C=D\,S\,(k_a-k_e)e^{-k_a t},
\qquad C(0^+)=0,
\qquad k_a\ne k_e.
\tag{2}
$$

Equivalently, writing $\mathcal L$ for the Laplace transform,

$$
\mathcal L\{C_1\}(p)
=D\,S\left(\frac{1}{p+k_e}-\frac{1}{p+k_a}\right)
=D\,S\,\frac{k_a-k_e}{(p+k_e)(p+k_a)}.
\tag{3}
$$

In a conventional Bateman parameterisation with absolute bioavailability $F$, apparent volume $V$ and first-order absorption, the amplitude would be $S=F k_a/[V(k_a-k_e)]$. The runtime stores only $S$: $F$, $V$, clearance and $k_a-k_e$ are not separately identified. Nor does the code store an ingestion/absorption compartment; the two exponentials are evaluated directly. The model is linear and time-invariant in $D$ for fixed $(S,k_a,k_e)$.

### 2.2 Symbols, units and domains

| Symbol | Code name | Meaning | Unit / domain |
|---|---|---|---|
| $D$ | `doseMgE2` (or `dose` in the single-dose helper) | Sublingual estradiol dose, expressed as E2 base | mg E2; positive. Dedicated single/steady evaluators cap at 15 mg (Section 5.2) |
| $S$ | `S` | Composite concentration amplitude | pg/mL per mg E2; positive |
| $k_a$ | `ka` | Apparent absorption rate constant | h$^{-1}$; positive |
| $k_e$ | `ke` | Terminal disposition rate constant | h$^{-1}$; positive |
| $t$ | `tDays` / internal `t` | Time since the first dose (or phase within a cycle for the periodic form) | days in the API; hours inside the equations |
| $C$ | `y` | Exogenous serum E2 increment above zero baseline | pg/mL |
| $\tau$ | `intervalDays` | Dosing interval; internally $\tau_h=24\tau$ | days in the API; hours in the formula |
| $N$ | loop counter | Number of finite doses in a train | positive integer |
| $p_{05},p_{50},p_{95}$ | `band.p05`, `band.p50`, `band.p95` | Per-time percentiles over the 52 stored anchor sets | pg/mL; see Section 5.3 |

`src/pk/sublingual.js:18-62` implements the conversions and formulas; `src/assets/model-data.js:71693-71697` stores the point vector. The code comment labels the route units "mg E2" and the profile is explicitly an **exogenous** increment: there is no endogenous baseline.

### 2.3 Model assumptions and limits

The implementation's assumptions are:

1. **One disposition phase.** There is a single terminal exponential $e^{-k_e t}$. No biphasic absorption, no second peripheral compartment and no glass/absorption-site compartment is represented.
2. **First-order absorption with a fixed shape.** The absorption term is exactly $e^{-k_a t}$ for $t\ge0$; there is no absorption lag, no zero-order or saturable absorption, and no dose-dependent $k_a$.
3. **Linear, time-invariant dose scaling.** Multiplying $D$ multiplies the whole curve by the same factor for fixed parameters. This is the basis of the 0.5 mg and 2 mg linear-scaling assumptions and of all finite superposition.
4. **An impulse at $t=0$ with zero initial concentration.** The single-dose evaluator returns 0 for $t<0$ and has $C(0^+)=0$; no endogenous production or carry-in is included.
5. **Fixed parameters across time and dose.** The three point parameters are shared by the single-dose, repeated and custom views. No covariate, circadian, food, formulation, application-site, assay, body-composition or between-person term exists.
6. **Dose measured as E2 base.** The input is mg E2, not mg estradiol valerate and not an ester mass. No mass-conversion factor is applied in this route.
7. **The anchor is a summary-statistic calibration, not an individual fit.** $S,k_a,k_e$ were derived to match the reported 1 mg $C_{\max}$, $t_{\max}$ and AUC ratio. There is one small accepted study; the accepted rows are abstract-only.
8. **The 52 sets are assumption alternatives.** They vary anchor choices; they are not a probability distribution over the truth and carry no sampling or assay-error model. See Section 5.3.
9. **Repeated and steady-state views are extrapolations.** They superpose the single-dose shape and do not add evidence. The accepted evidence contains no dense repeated-dose sublingual PK.

The evidence record identifies the gaps `W3-GAP-05` and `D3-GAP-006` as "no evidence found" for repeated-dose/steady-state sublingual PK; the runtime warning text also cites them (`src/pk/sublingual.js:104`). The absence of a stable steady-state dataset is therefore a property of the evidence base, not a numerical convenience of the code.

### 2.4 Degenerate and limiting cases

- **$k_a=k_e$.** The sublingual evaluator has no equal-rate special branch. With $S$ held fixed, (1) returns $0$ at every $t$ when $k_a=k_e$; a coalescent Bateman limit such as $D S k t e^{-kt}$ would require reparameterising $S$ to diverge as $1/(k_a-k_e)$ and is not what the code computes. All 52 stored sets have $k_a>k_e$: the minimum $k_a-k_e$ is $0.24001390701368663$ h$^{-1}$ and the minimum ratio $k_a/k_e$ is $1.3401830208604517$. No stored set is near the numerically dangerous equal-rate limit. This restriction should be kept in mind if the exported constructor were reused with arbitrary parameters.
- **$t=0$.** $C_1(0)=0$; for the periodic form $C_{\mathrm{ss}}(0)$ is the positive cycle trough (for example $0.0006032025574061341$ pg/mL at 1 mg q24 using the point vector), because infinitely many prior doses contribute.
- **$t<0$.** The single-dose helper returns 0. The periodic helper reduces time modulo $\tau_h$ and maps a negative residue back into $[0,\tau_h)$, so it represents the same phase in the assumed infinite periodic train rather than a calendar-time statement.
- **$D\le0$ or $\tau\le0$.** The low-level sublingual helpers return 0 for non-positive dose or interval; the public curve builders reject non-positive or non-finite values through `finitePositive` (`src/pk/core.js:16-24`). Public dose/horizon maxima are listed in Section 5.2.
- **Very large $t$.** Both exponentials underflow toward zero; the point single-dose return at 24 h is about $6.03\times10^{-4}$ pg/mL and the 180-day values are negligibly small but finite. There is no overflow for the stored positive rates and tested horizons.

## 3. Single-dose mathematics

### 3.1 Closed form and derivation

Starting from (2) with zero initial condition, multiply by the integrating factor $e^{k_e t}$:

$$
\frac{d}{dt}\left(e^{k_e t}C\right)
=D\,S\,(k_a-k_e)e^{-(k_a-k_e)t}.
$$

Integrating from 0 to $t$ gives

$$
e^{k_e t}C(t)=D\,S\left(1-e^{-(k_a-k_e)t}\right),
$$

and hence (1). The same result follows term by term from the Laplace transform (3). Because $k_a>k_e$ for every stored set, both terms are positive for all $t>0$, and $C_1(t)>0$ for all $t>0$.

The peak follows from $dC_1/dt=0$:

$$
\left.\frac{dC_1}{dt}\right|_{t=t_{\max}}=0
\quad\Longrightarrow\quad
e^{-(k_a-k_e)t_{\max}}=\frac{k_e}{k_a},
$$

so, for $k_a\ne k_e$,

$$
t_{\max}=\frac{\ln(k_a/k_e)}{k_a-k_e}.
\tag{4}
$$

At the point parameters this is $0.9999999999999998$ h, and

$$
C_{\max}=D\,S\left(e^{-k_e t_{\max}}-e^{-k_a t_{\max}}\right)=143.99999999999994\ \text{pg/mL}
\tag{5}
$$

for $D=1$ mg. For all horizons the implementation samples this peak on its grid; the 1-day single-dose grid contains $t=1$ h exactly (index 4 at a 0.25 h step).

The apparent terminal half-life is

$$
t_{1/2}=\frac{\ln 2}{k_e}=1.245519229877773\ \text{h},
\tag{6}
$$

and the partial and total exposures are

$$
AUC_{0,T}=D\,S\left[\frac{1-e^{-k_e T}}{k_e}-\frac{1-e^{-k_a T}}{k_a}\right],
\tag{7}
$$

$$
AUC_{0,\infty}=D\,S\left(\frac{1}{k_e}-\frac{1}{k_a}\right)
=451.41691853376494\ \text{pg}\cdot\text{h/mL}\quad(D=1\ \text{mg}).
\tag{8}
$$

No absorption lag or baseline is added. These are the properties of the fitted amplitude form, not independently measured human values.

### 3.2 How the point parameters were calibrated

The point vector was chosen to reproduce three anchor equations simultaneously:

$$
\begin{aligned}
t_{\max}^\star &= \frac{\ln(k_a/k_e)}{k_a-k_e}=1.000\ \text{h},\\
C_{\max}^\star &= S\left(e^{-k_e t_{\max}^\star}-e^{-k_a t_{\max}^\star}\right)=144.0\ \text{pg/mL},\\
AUC_{0,8}^\star &= S\left[\frac{1-e^{-8k_e}}{k_e}-\frac{1-e^{-8k_a}}{k_a}\right]
=1.8\times 246.35380829061933\ \text{pg}\cdot\text{h/mL}.
\end{aligned}
\tag{9}
$$

The stored solution is

| Parameter | Stored value | Unit |
|---|---:|---|
| $S$ | $381.09321402497324$ | pg/mL per mg E2 |
| $k_a$ | $1.6329918948970792$ | h$^{-1}$ |
| $k_e$ | $0.5565126285749648$ | h$^{-1}$ |

(`src/assets/model-data.js:71693-71697`). With these values, the three equations (9) reproduce their targets to machine precision: $t_{\max}=10^{-15}$-level from 1 h and $C_{\max}=144$ pg/mL. The exact $AUC_{0,8}$ implied by the closed form is $443.4368549231143$ pg·h/mL.

Two details are important for reading the anchors:

- The 1.8 ratio is an **accepted study ratio**. The absolute comparator is the model-predicted v2 oral $AUC_{0-8}$ at 1 mg, $246.35380829061933$ pg·h/mL. That number is not a published absolute sublingual AUC. The current v2 oral point vector gives an analytic $AUC_{0-8}$ of $246.35381163683255$ pg·h/mL, a difference of $3.346\times10^{-6}$ pg·h/mL or $1.358\times10^{-8}$ relative; the stored comparator is the value used to build the sublingual target. This tiny offset is recorded here for reproducibility and does not change the reported anchors at their stated precision.
- The closed-form $AUC_{0,8}$ target is not equal to a naive 0.25 h trapezoid of the sampled curve over the first 8 h, which is $441.2959434124955$ pg·h/mL (0.4828% lower). The anchor matching uses the integral in (9); the sampled trapezoid is a grid approximation and should not be quoted as the anchor.

The anchor values are **derived calibration constants**, not directly measured $S,k_a,k_e$. The runtime contains no fitting routine; it evaluates the stored vectors. Changing those vectors would require a separate, explicitly authorized model change.

### 3.3 Edge-case evaluation

The point vector satisfies

$$
e^{-k_e}=0.5732045595106829,\qquad
e^{-k_a}=0.19534424948542073,
$$

so at $t=1$ h

$$
C_1(1\ \text{h})
=1\times381.09321402497324\,(0.5732045595106829-0.19534424948542073)
=144.0\ \text{pg/mL}.
$$

The engine returns exactly $0$ at $t=0$ and for $t<0$ (its guard returns zero), and the direct function returns zero for non-positive dose. It has no special series expansion, no `expm1`, and no equal-rate branch; the direct difference of two exponentials is the whole numerical procedure. For the stored positive rates and finite horizons this direct evaluation is stable. The 0.25 h sample at 1 h is exactly the peak for the point single-dose curve because $t_{\max}=1$ h is a grid point.

## 4. Repeated dosing, schedules, and steady state

### 4.1 Finite repeated-dose superposition

For a finite train of equal doses $D$ at times $0,\tau,\ldots,(N-1)\tau$ the model defines

$$
C_N(t)=D\,S\sum_{j=0}^{N-1}
\left[e^{-k_e(t-j\tau)}-e^{-k_a(t-j\tau)}\right]\mathbf 1_{t>j\tau},
\tag{10}
$$

with $C_1(0)=0$ so a dose time contributes no instantaneous concentration. This is linear superposition of the single-dose expression (1), not a new fit. Because the model is linear, coefficients such as $e^{-k_e t}-e^{-k_a t}$ can be summed; the code's helper `sublingualRepeated` performs exactly this loop (`src/pk/sublingual.js:52-62`) using `maxDose = floor(tDays/intervalDays + 1e-12)` and calls `sublingualSingleDose(t - j*tau)` for $j=0,\ldots,\text{maxDose}$.

There are two finite paths worth distinguishing:

1. `sublingualRepeated` is exported from the engine and is called by the engine tests but **not by the browser app**. It is a pure helper for the finite sum (10).
2. The app's custom finite schedules use `scheduleCurve`, which adds `sublingualSingleDose(age, dose, p)` for every event with age $>0$ (`src/pk/api.js:310-316`). This is algebraically the same superposition. When a custom table contains a sublingual row, the app uses a 0.25 h step (`src/ui/results.js:91-92`); the generic finite course otherwise uses a coarser default.

The app's single-dose sublingual presets are **custom finite rows**, not the steady-state helper: `sl_1mg_single` has one custom entry with `time = 24 h` and `days = 1`. In the mixed/sequential branch this produces `count = ceil((days - 1e-9)/intervalDays) = 1` event at day 0 (`src/ui/controls.js:190-232`), so the displayed curve is a zero-baseline single dose of 1 mg over a 1-day window. `sl_0_5mg_single` is the same construction at 0.5 mg.

### 4.2 Periodic steady state

For an infinite train of equal doses at interval $\tau$ (hours), summing the past contributions gives the periodic closed form

$$
\begin{aligned}
C_{\mathrm{ss}}(t)
&=D\,S\left[
\frac{e^{-k_e \tilde t}}{1-e^{-k_e\tau_h}}
-\frac{e^{-k_a \tilde t}}{1-e^{-k_a\tau_h}}
\right],\\
\tilde t &= (24t)\bmod \tau_h,\qquad \tau_h=24\tau,
\end{aligned}
\tag{11}
$$

for $k_a\ne k_e$. This is the limit of the finite sum (10) after the infinite past is included; the geometric series denominators are $1/(1-e^{-k\tau_h})$. `sublingualSteadyState` implements (11) after a modulo and a negative-residue correction (`src/pk/sublingual.js:34-50`). It is **not** a fit to repeated-dose data.

The cycle boundary values coincide, and the continuous cycle mean is exactly

$$
\frac1{\tau_h}\int_0^{\tau_h} C_{\mathrm{ss}}(t)\,dt
=D\,S\left(\frac1{k_e}-\frac1{k_a}\right)\frac1{\tau_h}
=\frac{AUC_{0,\infty}}{\tau_h}.
\tag{12}
$$

The peak within the cycle, if needed in continuous time, is at

$$
t_{\mathrm{ss}}^\star
=\frac{\ln\!\left(\dfrac{k_a}{k_e}\,
\dfrac{1-e^{-k_e\tau_h}}{1-e^{-k_a\tau_h}}\right)}
{k_a-k_e},
\qquad\text{for }k_a\ne k_e,
\tag{13}
$$

and approaches the single-dose $t_{\max}$ of (4) as $\tau_h$ grows. For q24 the continuous peak is at $0.99999853$ h; for q12 at $0.99883055$ h; for q8 at $0.98911231$ h. Those times are not necessarily the sampled peak time: see Section 5.4.

### 4.3 Convergence from finite to periodic

Writing a time after $N$ doses as $\varphi+(N-1)\tau_h$ with $0\le\varphi<\tau_h$, the finite sum in (10) can be summed geometrically:

$$
C_{\mathrm{ss}}(\varphi)-C_N(\varphi+(N-1)\tau_h)
=D\,S\left[
\frac{e^{-k_e\varphi}e^{-Nk_e\tau_h}}{1-e^{-k_e\tau_h}}
-\frac{e^{-k_a\varphi}e^{-Nk_a\tau_h}}{1-e^{-k_a\tau_h}}
\right].
\tag{14}
$$

As an implementation check, with the point vector, $N=50$, $\varphi=1.25$ h and $\tau_h=24$ h, the engine's `sublingualRepeated` and `sublingualSteadyState` values differ in absolute value by $1.4495\times10^{-12}$ pg/mL. The corresponding q12 absolute difference is $6.537\times10^{-13}$ pg/mL. The formal residual (14) at these settings is about $10^{-288}$ pg/mL (q24) and $10^{-143}$ pg/mL (q12), so the observed difference is floating-point round-off in the two evaluation paths, not a truncation of the finite train. It is a numerical check of the implemented formula, not evidence for a physiological steady state.

### 4.4 What "steady state" means here

The periodic expression (11) represents the mathematical infinite-dose superposition of the same single-dose curve. It is **an experimental assumption-only view**. The accepted evidence has no dense repeated-dose sublingual PK and the runtime itself says so:

> "Repeated-dose/steady-state sublingual views are experimental linear superpositions; no dense repeated-dose sublingual PK exists (W3-GAP-05, D3-GAP-006)."

(`src/pk/sublingual.js:104`.) Consequently:

- the q24/q12/q8 views must not be read as measured steady-state levels, an observed accumulation ratio, or a clinical target;
- the same 52-point anchor grid is propagated through (11); that propagation is still an assumption sensitivity, not a confidence statement about steady state;
- the engine reports `metricsScope: "steady state"` and the app labels the series "· steady-state", but that is a display tag, not an evidence classification.

## 5. From mathematics to chart

### 5.1 Entry points and data flow

The relevant engine functions are shown below; all are exported from the engine object except `sublingualBandCurves`, which is an internal helper:

| Function | Role |
|---|---|
| `sublingualSingleDose(tDays,doseMgE2,params)` | Evaluate (1) at days; low-level helper |
| `sublingualSteadyState(tDays,doseMgE2,intervalDays,params)` | Evaluate (11) |
| `sublingualRepeated(tDays,doseMgE2,intervalDays,params)` | Finite sum (10); exported and tested, not called by the app |
| `sublingualMetrics(doseMgE2,intervalDays,params)` | Cycle grid metrics for (11) |
| `sublingualCurve(options)` | Single-dose curve, all 52 band curves, metrics |
| `sublingualSteadyCurve(options)` | Periodic steady-state curve, all 52 band curves, cycle metrics |
| `repeatedCurve({modelId:"sublingual",...})` | Dispatches to `sublingualSteadyCurve` |
| `scheduleCurve({events,...})` | Finite event-by-event superposition, including sublingual events |
| `sublingualBandCurves(x,evaluate)` | Evaluate all 52 scenario vectors at every $x$ |

(`src/pk/sublingual.js:18-184, src/pk/api.js:175-206, src/pk/api.js:269-361`.) `getModelInfo("sublingual")` returns `{doseUnit:"mg E2", intervalUnits:["hours","days"], fixedEveryDays:null}` (`src/pk/api.js:94-148`). `modelRoute("sublingual")` returns `"sublingual"` (`src/pk/api.js:78-92`). The general `terminalTimeForModel("sublingual")` is

$$
5\ln 2/k_e/24=0.25948317289120276\ \text{days}
=6.227596149388866\ \text{h}.
\tag{15}
$$

In the app, a **repeated** sublingual row (with q12/q24 presets or a repeated-table row) calls `repeatedCurve`, which for this route calls `sublingualSteadyCurve`; a **custom** sublingual row (the two single-dose presets and any custom course) calls `scheduleCurve`. `sublingualCurve` is used by the app only as a tiny probe in `engineWarningForModel` to fetch warning text, not for a displayed series (`src/ui/context.js:279-318`). For the single 1-day preset, `sublingualCurve` and the app's `scheduleCurve` path produce identical point and band arrays on the same 97-point grid (maximum difference 0).

### 5.2 Time grids, horizons, guards and automatic windows

The dedicated evaluators use

$$
n=\operatorname{round}(H/\Delta t)+1,\qquad
x_i=i\,\Delta t,\quad i=0,\ldots,n-1,
\tag{16}
$$

where $H$ is in days and the default is $\Delta t=0.25/24$ day $=0.25$ h for `sublingualCurve` and `sublingualSteadyCurve` (`src/pk/sublingual.js:131-132, src/pk/sublingual.js:164-166`). The app's custom path chooses $\Delta t=0.25/24$ day whenever any custom row is sublingual; otherwise it uses $0.125$ day, or $0.25$ day when the horizon exceeds 240 days (`src/ui/results.js:91-92`). The 0.25 h sublingual grid was introduced because a 3 h custom grid missed the Bateman peak near 1 h; the code comment records that history. The 1-day preset gives $n=97$, the 2-day steady-state preset gives $n=193$.

A requested horizon need not be a multiple of the step. The formula (16) rounds $n$ and sets the last sample at $(n-1)\Delta t$, which can differ from $H$ by at most half a step. For the preset horizons 1 and 2 days at 0.25 h, the endpoints are exact.

Horizon and dose guards are enforced by `finitePositive`:

| Evaluator | Dose | Interval | Horizon | Notes |
|---|---:|---:|---:|---|
| `sublingualCurve` | $\le 15$ mg E2 | — | $\le 180$ days | `stepDays` optional; default 0.25 h |
| `sublingualSteadyCurve` | $\le 15$ mg E2 | $\le 2$ days | $\le 180$ days | `intervalDays` positive |
| `repeatedCurve` (generic) | delegated | `every` $\le 24\times365$ in the supplied unit | passed through | sublingual interval is then re-checked to $\le2$ days |
| `scheduleCurve` | event dose $\le500$ mg (common cap) | event time finite, $\ge0$ | $\le3000$ days | no sublingual-specific 15 mg cap here |

A read-only check confirmed the dedicated error messages: "sublingual dose must be ≤ 15", "window must be ≤ 180", "sublingual interval must be ≤ 2". It also confirmed that a custom sublingual event with dose 20 mg is **accepted** by `scheduleCurve` because that evaluator uses the common 500 mg event cap. This differs from the dedicated sublingual cap and is recorded as a guard-surface caveat, not a claim about a recommended dose.

Automatic windows are computed in `computeAutoHorizon` (`src/ui/controls.js:236-258`). It starts with a floor of 14.1 days (28.2 if the menstrual overlay is on), raises the value to at least $5\times$ the interval for each visible repeated row, and for custom events raises it to `event.timeDays + terminalTimeForModel(modelId)`. For a single sublingual custom event, the sublingual terminal term (15) is only about $0.26$ days, so the floor $14.1$ days dominates. The preset records set explicit window lengths instead: 1 day for the single-dose presets, 2 days for q24 and q12.

**UI window note.** `WINDOW_OPTIONS` in the app is `["30","56","112"]`, and `syncWindowSelect` rebuilds the selector with only `auto` plus those three values (`src/ui/context.js:39, src/ui/controls.js:281-290`). Applying a sublingual preset sets `state.windowMode` to `"1"` or `"2"` (`src/ui/controls.js:72-73`), and `effectiveHorizon` still uses that numeric value (`src/ui/controls.js:259-261`). The rebuilt selector therefore has no 1- or 2-day option to display, even though the calculation uses the preset's 1- or 2-day window. This is a UI-selection display caveat; it does not change the numeric horizon used for the sublingual presets.

### 5.3 The point curve, the 52-point envelope, and the quantile definition

For a single-dose call, the point curve is

$$
y_i=D\,S(e^{-k_e t_i}-e^{-k_a t_i})
\quad\text{at each }x_i,
\tag{17}
$$

and the band curves are the same expression evaluated with each of the 52 stored $(S,k_a,k_e)$ sets (all 52, in stored order). For the steady-state call the point and each band curve use (11) instead. `sublingualBandCurves` evaluates every scenario and `bandFromCurves` computes, separately at each time point, the three order-statistic quantiles (`src/pk/sublingual.js:110-122, src/pk/core.js:60-81`). The quantile function (`src/pk/core.js:26-34`) uses

$$
q_p(z_{(0)},\ldots,z_{(n-1)})
=z_{\lfloor i\rfloor}+(i-\lfloor i\rfloor)(z_{\lceil i\rceil}-z_{\lfloor i\rfloor}),
\qquad i=(n-1)p.
\tag{18}
$$

For $n=52$: the 5% index is $2.55$ (a blend of the 3rd and 4th sorted values), the 50% index is $25.5$ (a blend of the 26th and 27th), and the 95% index is $48.45$ (a blend of the 49th and 50th). These are descriptive sample quantiles of the 52 stored sets, not estimated confidence bounds. At 1 h for the 1 mg single dose, for example, the point is $144.000$ pg/mL while $p_{05}=109.45655088766217$, $p_{50}=133.18578500107452$, and $p_{95}=170.24006085264196$ pg/mL. The point curve lies within the band at every grid point in the checked single-dose and steady-state curves. The $p_{50}$ curve is **not** the point curve: the point is the stored `point` vector, while $p_{50}$ is an interpolated median across all 52 sets at each time.

The 52 sets include the central point once, as the last stored scenario with `"central": true`; its $(S,k_a,k_e)$ values are field-for-field equal to `point`. `sublingualCurve` and `sublingualSteadyCurve` always use all 52 sets for the band and return `bandSamples: 52`; their `bandSamples` option is not used to subsample the 52 (the option is ignored on those two sublingual paths). `scheduleCurve` computes `bandSamples = min(options.bandSamples || 96, 52)` for a sublingual-containing schedule and uses the first that many stored scenario indices (`src/pk/api.js:337-340`). The app passes `bandSamples: 96`, so its sublingual custom view also uses all 52; a direct engine call with a lower value (for example 48) uses the first 48 stored sets, not an evenly spaced subset. This is an option-dependent detail, not a claim that all callers always see 52.

**Why this is not a confidence interval.** The envelope:

- is a deterministic set of 52 anchor choices, not a sample from a sampling distribution;
- has no coverage guarantee: it does not state a probability that the true curve lies inside;
- reflects only variation of the three anchor levels $C_{\max}$, $t_{\max}$ and AUC ratio and the implied $(S,k_a,k_e)$; it omits study sampling error (the study has $n=10$), assay error, unknown bioavailability/volume, structural misspecification, formulation/absorption variability, between-person and within-person variability, and residual/observation error;
- has no joint probability structure: the 52 sets come from a sparse grid, not random draws from a distribution; the $p_{05}/p_{95}$ values are evaluated independently at each time;
- can change if the anchor ranges or the grid are changed; the range and spacing are analyst choices rather than estimated features;
- includes the central set, so the point curve is one member of the collection, but that does not make the collection a sampling distribution;
- is labelled in the UI as a "5–95% model envelope" and the runtime warnings explicitly call it an "anchor assumption-sensitivity envelope, not a confidence interval or a posterior range" (`src/pk/sublingual.js:105`).

### 5.4 Metrics and their grid dependence

Two metric routines are relevant.

**Single and custom windows.** `metricsFromCurve(x,y,cycleDays,horizonDays)` (`src/pk/core.js:83-118`) sets

$$
t_0=\max(0,H-\min(L,H)),
\tag{19}
$$

where $L$ is the cycle-length argument (`cycleDays`), finds the first grid index $i_0$ with $x_{i_0}\ge t_0-10^{-9}$, then takes the peak and trough over $x_{i_0},\ldots,x_{n-1}$, the trapezoidal average

$$
\bar C_{\text{trap}}
=\frac{1}{x_{n-1}-x_{i_0}}
\sum_{i=i_0+1}^{n-1}\frac{y_i+y_{i-1}}{2}(x_i-x_{i-1}),
\tag{20}
$$

the end value $y_{n-1}$, and the grid times of the sampled peak and trough. For `sublingualCurve` the call is `metricsFromCurve(x,y,H,H)`, so $t_0=0$ and all samples in the window are used. `scheduleCurve` also uses `metricsFromCurve(...,H,H)` but then overrides the peak and trough with `Math.max(...y)` and `Math.min(...y)`; for a single event these are the same extrema. The single-day preset's metrics are therefore over 0–1 day, not the infinite tail.

**Steady-state cycles.** `sublingualMetrics` (`src/pk/sublingual.js:64-100`) is separate. It sets

$$
n=\max\left(1,\operatorname{round}\left(\frac{\tau_h}{0.25}\right)\right),\qquad
t_{h,i}=\frac{i\,\tau_h}{n},\quad i=0,\ldots,n,
\tag{21}
$$

evaluates (11) at those points, takes the sampled peak and trough, and computes the trapezoidal mean over the cycle. The nominal step is 0.25 h; if $\tau_h$ is not an integer multiple of 0.25 h the actual spacing is $\tau_h/n$. It returns `end = C_ss(0)`, sets `peakTimeDays = peakH/24`, hard-codes `troughTimeDays: 0`, and retains `cycleDays = intervalDays`. The peak time and trough time are therefore sampled/grid values, not analytic extrema. For q12 and q8 the point-vector peak is sampled at 1.0 h, while the continuous peak (13) is at 0.99883055 h and 0.98911231 h respectively; the continuous q8 maximum is 146.5834564588034 pg/mL versus the sampled 146.57562328551617 pg/mL, a difference of $7.833\times10^{-3}$ pg/mL (relative $5.34\times10^{-5}$). The report's tables must be read as sampled values.

The steady-state cycle mean is **not** exactly the analytic identity (12). For the point vector at q24, the 0.25 h trapezoid gives 18.720369545318203 pg/mL while $AUC_{0,\infty}/24=18.809038272240205$ pg/mL: the sampled mean is $0.0886687$ pg/mL lower, about 0.4714% relative. For q12 the sampled mean is 37.440739090636434 versus 37.61807654448041, and for q8 it is 56.16110863595462 versus 56.42711481672062; both are also 0.4714% low at 0.25 h. Refining the q24 cycle grid to 0.03125 h reduces the relative error to $7.4\times10^{-5}$, showing that this is trapezoid discretisation. The single-dose 1-day window average is 18.7203243101748 pg/mL, versus $AUC_{0,\infty}/24=18.809038272240205$: it is 0.47166% low relative to the infinite-horizon mean and 0.47142% low relative to the exact 0–24 h integral (18.808993109922557). The additional tail truncation at 24 h is only about $4.5\times10^{-5}$ pg/mL of the mean.

The UI converts and displays these metrics with one decimal place. Peak branches by `metricsScope`: "steady state" for repeated q12/q24 sublingual rows, "window" for finite custom rows, and "last cycle" only for routes/metrics that use that scope; for a single-dose sublingual preset the scope is "window". The point-curve summaries are model summaries, not target ranges or prediction intervals.

### 5.5 Units, display conversion, resampling and export

- Internally concentrations are **pg/mL** and time is **days**; inside (1) time is multiplied by 24 to hours. Doses are **mg E2 base**.
- `PMOL_PER_PG=3.6713` (`src/pk/core.js:13`), and `convert(value,"pmol/L")` returns $3.6713\times$value (`src/pk/api.js:363-368`). Thus 144 pg/mL becomes 528.6672 pmol/L. The UI's `ng/L` option is 1:1 with pg/mL numerically (1 pg/mL = 1 ng/L); the code leaves the factor at 1 and changes only the label (`src/ui/context.js:184-189`). The factor is applied to curves, bands, metrics and CSV values.
- The chart builds a common time axis from the finest visible step: `commonStep = min_s((x[1]-x[0])_s)`, `xMax = max_s(x[last]_s)`, `commonN = round(xMax/commonStep)+1`, `commonX[i] = i*commonStep` (`src/ui/chart.js:152-156`). Each series is linearly resampled to that grid with endpoint clamping (`src/ui/chart.js:24-55`). For a sublingual-only view the common grid equals the source 0.25 h grid (floating-point arithmetic aside).
- Tooltips interpolate linearly on the stored common arrays; the line is drawn by Chart.js with `tension: 0.08`, so the visual stroke between samples is mildly smoothed, while the stored model values are the samples (`src/ui/chart.js:278-411`).
- CSV export uses the first visible series' x-array length and indexes every other series at the same row index without resampling (`src/ui/chart.js:413-454`). In a mixed sublingual/other-route view with different grids this can misalign columns; a sublingual-only export is aligned because there is one grid. Export headers contain the chosen unit, values are multiplied by the unit factor, and numbers are rounded to six decimals.

### 5.6 Warning surface

The five strings returned by `sublingualCurve` are (`src/pk/sublingual.js:102-108`):

1. "LOW CONFIDENCE · EXPLORATORY: sublingual model anchored to one small single-dose study (Doll 2022; accepted rows are abstract-only; n=10)."
2. "Repeated-dose/steady-state sublingual views are experimental linear superpositions; no dense repeated-dose sublingual PK exists (W3-GAP-05, D3-GAP-006)."
3. "The sublingual 5–95% band is a 52-point anchor assumption-sensitivity envelope, not a confidence interval or a posterior range."
4. "No absolute bioavailability, volume or clearance is identified. Output is exogenous E2 above zero. Not medical advice or a dosing tool."
5. "The flagged registry AUC 74.0883 mg*h/L (W3-SL-003) is unusable and is not used."

`sublingualSteadyCurve` does not attach warning strings itself; the app obtains the warning text by a tiny `sublingualCurve` probe (`src/ui/context.js:306-307`) for display. The route notice repeats the exploratory warning, and `buildResult` adds a general warning when any sublingual row is present: "SUBLINGUAL IS EXPLORATORY LOW CONFIDENCE: anchored to one small single-dose study (Doll 2022); repeated-dose/steady-state sublingual rows are experimental linear superpositions, not an evidence-supported steady state. Its band is a 52-point anchor assumption-sensitivity envelope, not a confidence interval." (`src/ui/results.js:153-156`). The always-visible data warnings in `src/assets/model-data.js:72168-72173` repeat the same restrictions.

### 5.7 Dosing and preset surface (simulation inputs, not advice)

The generated preset library contains 49 records in total; four are in the `sublingual` group and one `superimposition-four-routes` record includes a sublingual row (`src/assets/preset-library.js:3617-3786`). The sublingual records are:

| Preset id | Label | Input shape | Dose | Interval | Window | Row path |
|---|---|---|---:|---|---:|---|
| `sl_1mg_single` | Sublingual 1 mg single dose (exploratory) | custom finite row, `time=24 h`, `days=1` | 1 mg E2 | one event at day 0 | 1 day | `scheduleCurve` |
| `sl_1mg_q24` | Sublingual 1 mg every 24 h (experimental) | repeated row | 1 mg E2 | 24 h | 2 days | `sublingualSteadyCurve` |
| `sl_1mg_q12` | Sublingual 1 mg every 12 h (experimental) | repeated row | 1 mg E2 | 12 h | 2 days | `sublingualSteadyCurve` |
| `sl_0_5mg_single` | Sublingual 0.5 mg single dose (assumption) | custom finite row, `time=24 h`, `days=1` | 0.5 mg E2 | one event at day 0 | 1 day | `scheduleCurve` |
| `superimposition-four-routes` (sublingual component) | Four routes on one axis | repeated row within a five-curve example | 1 mg E2 | 12 h | 56 days | `sublingualSteadyCurve` |

The route default is `sl_1mg_single` (`src/ui/context.js:31-37`). The sublingual model choice is `sublingual — exploratory Bateman model`; a new repeated row in the tab defaults to 1 mg E2 every 24 h, and a new custom row to 1 mg E2 every 12 h for 2 days (`src/ui/context.js:112-119, src/ui/tables.js:253-292`). These are editor inputs in an educational simulator, not recommended doses. The `sl_1mg_single` and `sl_0_5mg_single` records are single-event custom courses, not steady-state rows; only the two repeated presets use the periodic formula. The UI's band and warning captions use "5–95% model envelope" and explicitly deny confidence-interval semantics.

## 6. Parameters and provenance

### 6.1 Stored point vector and anchor grid

The point vector and the range of stored grid values are:

| Quantity | Value / range | Unit |
|---|---:|---|
| $S$ (point) | $381.09321402497324$ | pg/mL per mg E2 |
| $k_a$ (point) | $1.6329918948970792$ | h$^{-1}$ |
| $k_e$ (point) | $0.5565126285749648$ | h$^{-1}$ |
| $S$ across 52 sets | $132.93099766850648$–$1455.1011419364334$ | pg/mL per mg E2 |
| $k_a$ across 52 sets | $0.9259986660405465$–$4.502083968280298$ | h$^{-1}$ |
| $k_e$ across 52 sets | $0.17544315002143035$–$0.9325743378993323$ | h$^{-1}$ |
| $t_{1/2}=\ln2/k_e$ across sets | $0.7432621211959274$–$3.9508363847507155$ | h |
| $AUC_{0,\infty}=S(1/k_e-1/k_a)$ across sets | $345.2990939260577$–$728.1604730114444$ | pg·h/mL |

The 52 sets are stored in `src/assets/model-data.js:71698-72167`. The central set is the final entry (lines 72159-72166) and equals the point vector exactly. The nominal anchor ranges define a $5\times3\times5$ grid of 75 candidate combinations, of which 52 sets are stored. The label counts are $C_{\max}$ 112 (14), 128 (12), 144 (11), 160 (9), 176 (6); $t_{\max}$ 0.75 (24), 1.0 (18), 1.25 (10); AUC ratio 1.4 (5), 1.6 (9), 1.8 (11), 2.0 (13), 2.2 (14). The research record describes "52 feasible (S,ka,ke) sets retained including the central point". The runtime contains no selection/solving code, so the exact omitted-triple rule cannot be reproduced from the shipped package. All 52 stored sets were checked directly: each reproduces its label's $C_{\max}$ (max absolute difference $5.684\times10^{-14}$ pg/mL), $t_{\max}$ (max absolute difference $4.108\times10^{-15}$ h) and AUC ratio (max relative difference $3.464\times10^{-14}$ against the stored comparator).

### 6.2 Anchor provenance

| Anchor / context | Value | Provenance and limits |
|---|---|---|
| Study | Doll E, Gunsolus I, Thorgerson A, et al. "Pharmacokinetics of Sublingual Versus Oral Estradiol in Transgender Women." *Endocr Pract.* 2022;28(3):237–242. PMID 34781041; DOI 10.1016/j.eprac.2021.11.081 | Accepted project rows are **abstract-only**. This report did not retrieve or inspect the full text. |
| Population | $n=10$ transgender women, oestrogen-naive | Small study; the band does not quantify this sampling uncertainty |
| Design / dose | Open-label, sequential single-dose crossover; single oral E2 1 mg, then after 7 days single sublingual E2 1 mg | Non-randomised order; no repeated dosing |
| Assay / sampling | LC-MS/MS and immunoassay; blood at 0, 1, 2, 3, 4, 6, 8 h | Sampling stops at 8 h; no dense post-8 h profile |
| Sublingual $C_{\max}$ | 144 pg/mL at 1 h | Abstract-level accepted summary; used as calibration anchor |
| Sublingual $AUC_{0-8}$ | 1.8-fold higher than oral | Ratio anchor; absolute oral comparator is the **model-predicted** v2 oral AUC, not a reported absolute sublingual AUC |
| Oral comparator | $246.35380829061933$ pg·h/mL predicted at 1 mg | v2 oral point model; target = $1.8\times$ this = $443.4368549231143$ pg·h/mL |
| Same-study registry Cmax SD | 90 pg/mL | Same study context only; not independent; not used to build a confidence interval |
| Registry absolute AUC | $74.0883$ mg·h/L (SD 17.18), `W3-SL-003` | **Flagged implausible/unusable**; preserved as a warning/flag only; not used, converted, corrected or pooled |
| Other context | TREAT titrated troughs 95.3 and 79.4 pg/mL; E2/E1 ratio context | Combination-therapy, titrated, sparse context; not used to fit or validate this model |

The model's own values are derived: the exact calibration equations are (9); the stored values satisfy them. The payload records `meta.source` as "frozen Stage 4 four-route simulation package (sublingual model)" and a `source_sha256` of `bd021f497240c58b0e8d9b4725f296a7d76175ec86a0b94d337cc3a18503cdf2` (`src/assets/model-data.js:71689-71690`). That provenance string records where the packaged values came from; it is not a primary human-data validation. No independent local fit, posterior sample file or dense individual concentration-time data are present in this package for the sublingual route.

### 6.3 Parameter identifiability and the meaning of $S$

Only one output, $C(t)$, is observed. In the conventional parameterisation the amplitude is $F k_a/[V(k_a-k_e)]$; with only a single-dose profile of this shape, $F$, $V$, $k_a-k_e$ and the absorption time constant are not separately recoverable. The implementation therefore stores a single composite $S$, and a scenario's $(S,k_a,k_e)$ is a reparameterised anchor match, not a set of three measured physiological constants. The same lack of identifiability is the reason the report says "no absolute bioavailability, volume or clearance" in the warning. The 52 grid sets are alternative numerical calibrations, not evidence of biological variability.

## 7. Validation and limitations

### 7.1 Checks run for this report

From the simulator package root at the recorded checkout:

```text
$ npm test
# tests 1
# pass 1
# fail 0
PASS: integrated calculator matches the frozen Stage 4 suite for 27/27 production scenarios (max central diff 0.0004999 pg/mL, max band diff 0.0004999 pg/mL; ORAL-M0 v0.2 reference excluded as a separate accepted simulator)
```

The engine test includes the sublingual block at `tests/engine.test.mjs:277-353`: it asserts 52 scenarios, 52 band samples, $C(1\ \text{h})=144$ within $10^{-6}$ pg/mL, a 97-point single-dose grid, peak 144 within 0.01 pg/mL, sampled peak time 1 h within $10^{-6}$, the q24/q12/q8 average anchors within 0.005 pg/mL and peak anchors within 0.02 pg/mL, $p_{05}\le p_{95}$ at every sample, and finite custom-schedule / four-route superposition. The parity script compares the integrated engine against the frozen Stage 4 suite for all 27 production scenarios using tolerances of 0.02 pg/mL for central and band values and 0.01 for derived metrics (`tests/four_route_suite_parity.mjs:119-141`). For the seven sublingual scenarios alone the maximum central difference recomputed here is $4.891659965551298\times10^{-4}$ pg/mL and the maximum band difference is $4.935561801460153\times10^{-4}$ pg/mL; the script's overall printed maxima are 0.0004999 pg/mL for both. These are implementation parity checks, not independent validation.

Further read-only Node probes of the anchor equations, the 52 scenario labels, the band quantile positions, the finite/periodic relationship, the guard surface and the edge cases reproduced the report's numbers to the precision shown.

### 7.2 What the checks establish and what they do not

The tests and recomputations establish that the current JavaScript formulas are finite and internally consistent for the stored vectors, that the point vector reproduces the stored anchor equations to machine precision, that the 52 stored sets reproduce their own anchor labels, that the sampled band quantiles are computed as described, and that the different single-dose paths and finite/periodic algebra agree with their formulas. They do **not** establish:

- that the Doll 2022 summary values were extracted correctly from the full text (the accepted rows are abstract-only);
- that the Bateman structure is the true human sublingual profile;
- that the oral comparator is a valid biological benchmark beyond being an assumed relative-AUC reference;
- that the 52-point grid spans all relevant uncertainty or that its endpoints are plausible bounds;
- external, clinical, predictive or individual validity.

### 7.3 Limitations and unresolved items

1. **Evidence base.** One small ($n=10$) single-dose crossover study; accepted records abstract-only; no dense concentration–time data; no repeated-dose sublingual PK; no $F$/$V$/$CL$ identification; no paired assay/matrix evidence in this package. These are evidence limits, not numerical bugs.
2. **Anchor grid is not uncertainty inference.** The 52 sets are a deterministic, sparse grid of selected anchor levels; no probability distribution, coverage statement, sampling error, assay error, between-person variability or model-form uncertainty is encoded. The $p_{50}$ curve is not the point estimate; the point is one member of the grid.
3. **Structure.** A single-phase Bateman shape may miss biphasic absorption or formulation effects. The code does not attempt to identify or compensate for that. The equal-rate limit is not specially handled (stored sets are safely away from it).
4. **Dose scaling and extrapolation.** Only the 1 mg summary anchors are accepted. The 0.5 mg and 2 mg curves are linear-scaling assumptions; the 8 h and q12/q24 repeated views are assumption-only. The custom route accepts a 20 mg sublingual event through its generic 500 mg event cap even though the dedicated evaluators reject above 15 mg (Section 5.2); this is an implementation guard inconsistency, not evidence that 20 mg is modelled.
5. **Grid and metric approximations.** The sampled peaks and trapezoidal averages are grid approximations: the q8 sampled peak is $146.575623$ pg/mL versus the continuous maximum $146.583456$ pg/mL; the q24/q12/q8 0.25 h cycle averages are each 0.4714% below the exact $AUC_{0,\infty}/\tau$; the 0–8 h 0.25 h trapezoid is 0.4828% below the closed-form anchor. The report labels these as approximations and does not call them exact.
6. **UI presentation.** The window selector's option list lacks the 1-day and 2-day sublingual preset windows (the state still uses the correct numeric horizon); mixed-route CSV export does not resample; the chart line is mildly spline-smoothed visually.
7. **Status.** This is an exploratory, low-confidence educational model. It is not a validated steady-state model, not a clinical predictor, not a dosing tool and not medical advice.

### 7.4 Accuracy gate

**PASS — internal implementation accuracy check only.** The report passed its internal accuracy gate at the recorded snapshot: critical findings 0, major accuracy findings 0. The gate confirms internal consistency with the current implementation and data at the recorded snapshot; it is not independent, external, clinical or regulatory validation, and it does not validate the anchor study or the model structurally.

## 8. Worked example: the `sl_1mg_single` preset

This is an illustrative model calculation, not dosing guidance. The preset uses the single-dose 1 mg point vector of Section 3.2, is a custom finite row with one event at day 0, has a 1-day window, and is evaluated at a 0.25 h step (97 samples).

### 8.1 Intermediate values at 1 h

With $t=1$ h,

$$
C_1(1\ \text{h})
=1\cdot381.09321402497324
\left(e^{-0.5565126285749648}-e^{-1.6329918948970792}\right)
=144.000000\ \text{pg/mL},
$$

because $e^{-k_e}=0.5732045595106829$ and $e^{-k_a}=0.19534424948542073$. The same calculation gives $t_{\max}=1$ h, so this is also the exact peak of the point curve and it falls on the 0.25 h grid. The derived half-life is $1.245519$ h and the infinite-horizon exposure is $451.416919$ pg·h/mL per mg.

### 8.2 Sampled point curve and envelope

The engine's single-dose call at 1 mg and 1 day returns the following values (rounded for display). The band columns are the stored 52-point assumption envelope from `bandFromCurves`.

| Time (h) | Point $C$ (pg/mL) | $p_{05}$ (pg/mL) | $p_{95}$ (pg/mL) |
|---:|---:|---:|---:|
| 0 | 0 | 0 | 0 |
| 0.25 | 78.239393 | 55.012055 | 116.810226 |
| 0.5 | 120.092031 | 86.193106 | 164.643676 |
| 1 | 144.000000 | 109.456551 | 170.240061 |
| 2 | 110.671028 | 82.110776 | 129.647526 |
| 4 | 40.585594 | 23.732448 | 66.082602 |
| 8 | 4.440474 | 1.254370 | 26.384592 |
| 12 | 0.479453 | 0.057828 | 10.978890 |
| 24 | 0.000603 | 0.000003 | 0.798177 |

At 1 h the 50th percentile of the stored sets is $133.185785$ pg/mL; it is not the point curve. The point curve lies inside $[p_{05},p_{95}]$ at every one of the 97 grid points of this example (checked directly).

The metrics returned through the app's custom path (and the identical `sublingualCurve` result) are:

| Metric | Value | Scope / note |
|---|---:|---|
| Peak | $144.000$ pg/mL | 1 h sample; also the analytic single-dose peak |
| Trough | $0$ pg/mL | at $t=0$; the window trough |
| Trapezoidal average | $18.720324$ pg/mL | 0–24 h window (Eq. 20); 0.47166% below the infinite-horizon mean |
| End of window | $0.000603$ pg/mL | at 24 h |
| Peak time | $0.0416667$ day $=1$ h | sampled grid time |
| Trough time | $0$ day | stored as 0 |
| Cycle length used | $1$ day | window metrics for this custom path |

For comparison, the exact closed-form means are $AUC_{0,\infty}/24=18.809038$ pg/mL and $AUC_{0,24}/24=18.808993$ pg/mL. The difference is a trapezoidal-grid approximation (and, for the infinite-horizon comparison, a small truncation tail), not evidence of a lower true exposure.

### 8.3 Experimental repeated views at the point vector

The following table reports the engine's sampled metrics for the periodic steady-state formula (11) at the point vector with 1 mg E2. q8 is not one of the four UI presets; it is one of the frozen Stage 4 scenarios and is computed by the same exported evaluator. These are experimental assumption-only superpositions, not evidence-supported steady states.

| Interval | Sampled peak (pg/mL) | Sampled trough (pg/mL) | 0.25 h trapezoid average (pg/mL) | Exact $AUC_{0,\infty}/\tau_h$ (pg/mL) | Sampled peak time |
|---:|---:|---:|---:|---:|---:|
| 24 h | 144.000346 | 0.000603 | 18.720370 | 18.809038 | 1 h |
| 12 h | 144.275171 | 0.480057 | 37.440739 | 37.618077 | 1 h |
| 8 h | 146.575623 | 4.492843 | 56.161109 | 56.427115 | 1 h |

The q24/q12/q8 cycle averages are all 0.4714% below the continuous identity (12) because of the 0.25 h trapezoid; the q8 sampled peak is $7.833\times10^{-3}$ pg/mL below the continuous maximum (13). The compatibility of the periodic endpoint with the starting phase was checked: $C_{\mathrm{ss}}(t+\tau_h)-C_{\mathrm{ss}}(t)$ over the 51-phase set $t_i=i/50$ days ($i=0,\ldots,50$) is at most $1.14\times10^{-13}$ pg/mL for q24, $1.56\times10^{-13}$ pg/mL for q12 and $1.99\times10^{-13}$ pg/mL for q8 (floating-point-level, not a bitwise identity).

No dose in this example is a recommendation. The example exists to make the implemented mathematics reproducible.

## 9. Resources

### 9.1 External sources and documentation

- **Doll E, Gunsolus I, Thorgerson A, et al.** "Pharmacokinetics of Sublingual Versus Oral Estradiol in Transgender Women." *Endocrine Practice* 2022;28(3):237–242. PMID [34781041](https://pubmed.ncbi.nlm.nih.gov/34781041/); DOI [10.1016/j.eprac.2021.11.081](https://doi.org/10.1016/j.eprac.2021.11.081). This is the anchor study and summary evidence basis. **The accepted project rows are abstract-only; this report did not inspect the full text or supplement.** The study reports 1 mg sublingual vs 1 mg oral estradiol in $n=10$ transgender women, LC-MS/MS with immunoassay, sampling through 8 h.
- **Chart.js 4.4.1** (vendored in the package) is the presentation library; it is not part of the pharmacokinetic equations.

No other external publication was used as a numerical authority for this sublingual report. The old `this_mathematics.md` style example and earlier report drafts were not used as numerical sources.

### 9.2 Project artifacts consulted

Line ranges are from the recorded snapshot; hashes were recomputed at verification time.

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
| `src/assets/model-data.js` | `981295c7b8231cd375827380f5d1dd115dfacffcf71ac08d120dc868c2a79966` | Sublingual metadata, point vector, 52 stored scenarios and warnings; oral point vector used for the comparator |
| `src/assets/preset-library.js` | `e0b62ee69484c61b044c8626125c4449e13ccae02b09563af4454871a3cacf9e` | Four sublingual presets and the four-route example including sublingual |
| `tests/engine.test.mjs` | `1e8468bdb5547e38be1abdac170d6efee0769be6a4a9f781262b666799da4183` | Sublingual engine assertions and general band/helper assertions |
| `tests/four_route_suite_parity.mjs` | `58e91b2381753bd69f987c1679af1a6aeb75ed3192b8710b4c814279d4d2456a` | Parity method, tolerances and comparisons |
| `index.html` | `719ba1170440417c5c5c44c8aac64478ee8318366b0df26b89e4eb75ee9b9d65` | Sublingual tab label/notice, SL-M0 boundary, evidence-status text and script load order |
| `tests/data/four_route/scenarios/scenario_matrix.json` | `5588d920a84164cbb84d67e4c10cbc6e9f7da5a1f4fd583e853568daeb6babc1` | Frozen Stage 4 scenario definitions used by the parity check |
| `tests/data/four_route/outputs/sublingual_scenarios.csv` | `3731b5c32e249cc9e7b62fa1aabe0bd565d98aa48795741ed01a7f8b22400818` | Sublingual central/band reference values used by parity |
| `tests/data/four_route/outputs/sublingual_summary.json` | `49579ddaa9260a578f95ee99163053968ad98b281efd2f5c62a5ed5761a4c906` | Sublingual reference metrics/support labels used by parity |
| Simulator README (`README.md`) | `a5ce3aecd05513e8796b3e5904f3f05caa205c55674f4586cc4d8374227095fd` | Route status, preset behavior, numeric anchors and provenance limits |
| Workspace lineage table `PARAMETERS.csv` (not included in this package) | `69924fc96e79f0a99ebc61d171bd7c1a4cf6fe75545cda743fd1ccd2b1548714` | Sublingual parameter status, units, source thread and missing fields |
| Workspace evidence/lineage record `LINEAGE.md` (not included in this package) | `9509c6d70dda279bb34380d76e6135ee19511dbf7512f7f1dc22e7b8f9eae053` | Sublingual provenance chain and evidence limits |
| Workspace `OPEN_QUESTIONS.md` (not included in this package) | `3ea8fe33c403d5c60008079b50f9708bf1cf7f9fa0a52fe589d980484b3daa90` | Current unresolved questions and sublingual low-confidence limits |
| Workspace Doll 2022 accepted evidence review record (not included in this package) | — (read for provenance context) | Anchor study summary, abstract-only status and abstract-level values |

The parity script also reads the injection, transdermal and oral summary/CSV inputs; their hashes are:
`injection_scenarios.csv` `873e2f61e95590847d714a21cec1ebe98dcaca73ac12ecdf050f79f7e83dd26c`,
`injection_summary.json` `97374f821f462ea011482c697bc1bcf10166fca2de1dccd13482f73957417d2a`,
`transdermal_scenarios.csv` `1ad9b3821d100f8fc89470d9d6b060230fc841c3700e71341378e4d3e40cd98b`,
`transdermal_summary.json` `93c5b8e00d7c6acbdb1971add83e8d46f2440894921634bcb479db326884b7d2`,
`oral_scenarios.csv` `19e5e20f8c5f713d3df6bf85755614cc2d57eef413e4b62fbddaeb6c49041de6`,
`oral_summary.json` `5bdae96d69371396d1667761d95cf3122cddcb4a384092cb2327985615779beb`.
These three routes are not the subject of this report; they are listed only to make the parity input set auditable.

**Accuracy gate:** the sublingual report passed its internal implementation accuracy gate (0 critical / 0 major findings). That gate is an internal same-system implementation check, not external scientific validation. This is an educational evidence review and not medical advice, not a dosing tool and not clinically or externally validated.
