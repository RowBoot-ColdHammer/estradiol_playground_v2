# Estradiol Playground — v2 Unified (table interface)

Educational estradiol pharmacokinetics playground. Its old dose-table UI
conventions came from the earlier local `estradiol-playground` project; the
inherited estrannaise.js model definitions and corrected `estradiol_v2_2026`
models supply the calculations.

**LOW CONFIDENCE · educational/research only · not medical advice or a dosing
tool.**

## Open

- Source page: [`sim/index.html`](sim/index.html)
- Portable single file: [`sim/build/standalone-app.html`](sim/build/standalone-app.html)
  (inline CSS, Chart.js 4.4.1, model data and preset library; no network calls)

## Project layout

The browser application is a static HTML/JavaScript package under `sim/`; no
Rust target or `Cargo.toml` is part of this layout.

- `sim/index.html` — browser entry page.
- `sim/src/` — ES-module browser runtime and its assets. `src/pk/` holds the
  calculation modules (`core.js`, `injection.js`, `oral.js`, `sublingual.js`,
  `transdermal.js`, `api.js`); `src/ui/` holds the browser layer (`main.js`,
  `context.js`, `controls.js`, `tables.js`, `results.js`, `chart.js`,
  `bootstrap.js`); the opt-in reference panel is `src/reference/panel.js`.
  `src/assets/` holds generated data and preset payloads, `src/vendor/` holds
  the fixed Chart.js bundle, and `styles.css` remains at `src/`.
- `sim/tools/` — Node generators: `build_legacy_presets.mjs` for the preset
  library and `build_single.js` for the portable HTML file.
- `sim/tests/` — self-contained JavaScript math checks: the engine test and
  the four-route parity runner, with the local four-route dataset under
  `sim/tests/data/four_route/`.
- `tests-private/` — workspace-only provenance/contract test and its Python
  fixtures, kept outside the public `sim/` package.
- `sim/src/assets/legacy/estrannaise.js/src/presets.js` — byte-identical estrannaise.js
  preset source used by the preset builder.
- `ui-test/` — workspace-only JS UI characterization and Python browser smoke
  tests, all outside the public `sim/` package.
- `tools/build_model_data.py` — Python generator for
  `sim/src/assets/model-data.js`; it reads `../build_inputs/estradiol_v2_2026/`.
- `sim/build/standalone-app.html` — generated portable single-file deliverable.

From this directory, rebuild the portable interface with
`(cd sim && npm run build)`. Regenerate model data separately with
`python3 tools/build_model_data.py` when its inputs change.

## Provenance of the interface and presets

The owner's provenance statement is that `estradiol-playground` was an earlier
local project that grew into this project. Only the old dose-table UI structure
(layout, style and behaviour conventions) came from it; no source code and no
preset data did. Historical snapshot metadata conflicts with that statement and
is disclosed in `../../docs/THIRD_PARTY_NOTICES/SOURCE.md`.

The 29 normalized presets in the `estrannaise` group instead come from
`sim/src/assets/legacy/estrannaise.js/src/presets.js`, a byte-identical copy of the
estrannaise.js source which remains MIT, Copyright (c) 2025 alix. The
generator records that attribution in the generated source header and in each
record's `source` field.

1. **Calculation:** replaced with the corrected `estradiol_v2_2026` models:
   - injectable EB, EV, EEn, EC, EUn and EUn casubq (`d,k1,k2,k3`
     3-compartment, linear superposition, 313 posterior draws);
   - transdermal twice-weekly/once-weekly patches (bolus-then-removal
     3-compartment model, skin/serum persistence) and gel (3-compartment
     linear fit, 2000 wide draws);
   - saturable oral E2 (Bateman single-dose shape, periodic accumulation,
     2000 wide draws);
   - **exploratory low-confidence sublingual** `SL-BATEMAN-X0` (Bateman anchor
     to one small single-dose study; 52-point anchor assumption grid; not a
     validated steady-state model). Only the 1 mg single-dose curve is an
     evidence-anchored exploratory curve; repeated-dose sublingual views are
     experimental linear superpositions.
2. **Old table interface restored:** the old two-panel input is back:
   in the **Superimposition** tab the two panels sit **side by side** like the
   original screenshot — repeated doses on the left, custom doses on the right
   — while the preset-card library is hidden there so the editor is immediately
   below the chart controls. On narrow screens (<980 px) the panels stack; the
   new-route tabs keep the single-column editor with their preset cards.
   - **Repeated doses** table: per-row curve/band toggles, dose, repeat value,
     repeat unit, model, delete; add/clear controls. Repeated rows compute
     periodic steady-state curves from the v2 engine.
   - **Custom doses** table: global custom curve/band toggles, dose, time,
     time unit, model, delete; add/clear controls; `intervals` / `absolute`
     time-basis selector. Custom entries are finite doses summed together.
     Row data (`tbody#custom-body tr[data-index]`) now has only the five real
     data cells (dose, time, unit, model, delete); the two global visibility
     checkboxes live in the custom-panel toolbar. `+ Add custom dose` copies
     the previous custom row exactly (model, dose, time, time unit); it does
     not increment the time. With no previous row it uses the active route's
     default model, dose, time and unit.
     **Non-injection custom rows** (`gel`, `tw`, `ow`, `oral`) are wrapped in
     a bordered two-line block. The first line is the regular dose/time/unit/
     model editor; the second line reads the interval as a human frequency
     (`Twice every 12 hours`, `Three times a day (every 8 hours)`, etc.), lets
     the user enter **use for N days**, and shows the total count (`14 doses
     total`, `21 doses total`, …) plus the calculated start day. Those rows
     repeat every stated interval for the duration: `doseCount = ceil((days −
     ε) / intervalDays)`. For example 12 h × 7 days = 14 doses; 8 h × 7 days =
     21; 12 h × 8 days = 16. Injection custom rows have no duration block.
   - Interval mode keeps the original rule: first row's time is ignored and
     later values are cumulative. Absolute mode uses times from day 0.
     **Mixed custom tables run as sequential phases in row order** whenever
     an oral/gel/patch row is present: an injection row places one dose and
     consumes its entered interval; a non-injection row starts after the
     preceding phase ends, repeats for its stated days, then consumes that
     whole duration before the next row starts. Injection-only tables retain
     the old interval/absolute cumulative behavior exactly. Example: `EEn 4 mg
     ester every 7 days`, copied again, then `oral 2 mg E2 every 12 h for 10
     days` gives injection doses at day 0 and 7, 20 oral doses starting day
     14, and no overlapping oral/injection start; total 22 scheduled doses.
3. **Transdermal and oral in the tables + everyday timing:**
   - model picker includes `gel`, `tw`, `ow`, `oral` alongside all injectables;
   - repeated rows have an **hours/days** unit selector. Gel and oral rows
     default to **hours** for everyday usage (24 = once daily, 12 = twice daily,
     8 = three times daily); injectables default to days and also accept hours;
   - custom rows also accept doses in **hours** or days per row; oral/gel/patches
     can be mixed with injections;
   - patch rows show their model-fixed wear/change interval (3.5 or 7 days);
   - custom rows are individual doses. Use repeated rows for automatic daily
     repetition of gel/oral.
4. **Graph viewer:** the uploaded custom SVG was replaced by **Chart.js 4.4.1**
   on a canvas. Supports multiple curves, per-curve 5–95% bands, visible-curve
   toggles, index hover tooltips, linear/logarithmic y-axis, and the old
   menstrual reference overlay (dashed median + band, toggled per preset).
   Visible curves are resampled to one shared x-grid before plotting so
   steady-state and finite-schedule curves cannot drift out of index alignment.
   Hovering draws a dashed vertical cursor at the exact pointer x, with
   intersection dots drawn above the tooltip for every visible curve and
   interpolated tooltip values at that cursor position (never `---` from an
   index/band mismatch). Dots clear when the pointer leaves the plot.
5. **Style:** previous v2 palette/typography and dark-mode tokens are used
   (`#1f5fbf`, `#d55e00`, `#0072b2`, `#009e73`, `#b36b92`, `#b78000`, plus
   `#56b4e9` for the newly exposed casubq model). The uploaded page's section
   order is retained: header → notice → routes → chart → controls → preset
   cards → old dose tables → metrics → regimen → method details.
6. **Global controls:** preset library, automatic/fixed plot window
   (`auto`, 30, 56, 112 days), units (`pg/mL`, `pmol/L`, `ng/L`), menstrual
   overlay, band/log toggles, reset, copy share URL, CSV export and theme.

## Presets: normalized legacy and current-route definitions

- **26 enabled visible estrannaise.js presets**, original order and labels,
  are present in the **Superimposition** tab:
  Ester monotherapies comparison; EEn 7/10-day, EV 4-day, EC 7-day,
  EUn 14/30-day; patch monotherapies; EV→EEn; six missed/corrected/preempt
  regimens; four loading-dose monotherapies; EV→EEn loading; four WPATH
  regimens; two menstrual-cycle timed regimens.
- The original **disabled “Peak brainworms”** preset is preserved as a disabled
  card and disabled dropdown option. Hidden helper presets `empty` and
  `default` were not menu presets and are not exposed.
- **All 3 old washout presets** are included: EV: one course, EV→EC switch,
  EV→EEn switch, each retaining the old 240-day follow-up. Their horizontal
  axis is days since first dose.
- The 4 old transdermal v2 presets and 3 old oral v2 dose presets are included
  in their route groups. The oral 6 mg/day preset is explicitly three evenly
  spaced 2 mg doses every 8 h.
- New starter presets: EV 4/6/8 mg weekly, patch 100 mcg/day variants.
- **Sublingual presets (4):** 1 mg single dose (exploratory), 0.5 mg single dose
  (linear scaling assumption), 1 mg every 24 h and 1 mg every 12 h (experimental
  repeated-dose superpositions; not validated steady state). The route tab opens
  on the single-dose exploratory preset.
- **Superimposition example (1):** a five-curve four-route simulation example
  (EV, gel, twice-weekly patch, oral and sublingual) on one shared time axis;
  simulation example only, not a regimen recommendation.

### New normalized preset format

`sim/tools/build_legacy_presets.mjs` converts everything to one table-oriented format:

```js
{
  id, group, source, label, detail, hidden, disabled,
  showMenstrual, windowDays, followupDays,
  repeatedDoses: [
    { model: "EEn", dose: 4, every: 7, everyUnit: "days",
      showCurve: true, showBand: false }
  ],
  customDoses: {
    showCurve: true, showBand: true, timeMode: "intervals",
    entries: [
      { model: "EV", dose: 3, time: 4, timeUnit: "days" },
      { model: "oral", dose: 2, time: 12, timeUnit: "hours", days: 7 }
    ]
  }
}
```

`days` is required for non-injection custom rows (runtime defaults it to 7 if
an older saved entry omitted it) and absent for injection rows.

Model ids are unified (`EB`, `EV`, `EEn`, `EC`, `EUn`, `EUn casubq`, `tw`, `ow`,
`gel`, `oral`, `sublingual`). All **49** library entries (29 estrannaise.js presets incl. disabled +
3 washout + 12 earlier new + 4 sublingual + 1 four-route Superimposition example) are generated into
[`sim/src/assets/preset-library.js`](sim/src/assets/preset-library.js).

**Original input kept outside the generated file:** the complete original
`presets.js` object remains at `sim/src/assets/legacy/estrannaise.js/src/presets.js`. It is
not embedded in `sim/src/assets/preset-library.js` and is not executed at
runtime.

### Recalculation rules for old inputs

- Old steady-state injection rows → closed-form periodic steady state from the
  corrected v2 parameters and posterior draws.
- Old gel/patch rows → v2 steady-state transdermal models. Patches use the v2
  bolus/removal model after a long aligned periodic pre-roll; gel uses the v2
  analytic periodic divided difference with equal-rate limits.
- Old custom rows → finite superposition of v2 single-dose models; gel, oral,
  patch and injection may be mixed. Patch entries each contribute one wear
  interval.
- Old automatic window recipe retained for `auto`: at least 14.1 days, 28.2 if
  menstrual overlay, `5×T` per visible repeated row, and last custom dose plus
  the v2 terminal-time estimate. Old washouts retain +240 days after last dose.
- Old per-row curve/band visibility is respected; old custom curve/band global
  toggles are shown in the custom table header.
- Menstrual reference values are stored in `model-data.js`; the overlay is
  linearly interpolated from the 30 stored daily percentile values and repeats
  on the old 28-day phase mapping.

## Units and numeric anchors

Dose bases: injectable mg ester; patch mcg/day; gel mg E2 per application;
oral mg E2 base per dose. Output is pg/mL (×3.6713 for pmol/L; ng/L == pg/mL).

| Model / repeated row | Peak | Trough | Average |
|---|---:|---:|---:|
| EV 6 mg ester every 7 d, steady state | 476.9 pg/mL | 167.9 | 330.4 |
| Gel 0.75 mg E2 every 24 h, steady state | 34.3 pg/mL | 27.2 | 31.5 |
| Gel 0.75 mg E2 every 12 h, steady state | 64.4 pg/mL | 60.6 | 62.9 |
| Patch twice-weekly 50 mcg/day | 45.9 pg/mL | 23.1 | 35.1 |
| Patch once-weekly 50 mcg/day | 56.8 pg/mL | 30.0 | 43.1 |
| Oral 2 mg E2 every 12 h | 155.4 pg/mL | 106.1 | 133.9 |
| Oral 2 mg E2 every 8 h | 217.9 pg/mL | 175.2 | 200.8 |

These are the values asserted by tests/displayed by the app. The wide bands
use stored v2 posterior draws, reduced to stratified subsets for chart speed
(96/313 injection draws, 96–400 transdermal draws, 96 oral draws depending on
path); the full arrays remain in `model-data.js`.

## Rebuild and test

From this directory:

```bash
python3 tools/build_model_data.py
(cd sim && npm run build)
(cd sim && npm test)
python3 ui-test/reference_mode_smoke.py
.venv/bin/python ui-test/ui_smoke.py
```

`npm run build` runs `sim/tools/build_legacy_presets.mjs` (which reads
`sim/src/assets/legacy/estrannaise.js/src/presets.js` and writes
`sim/src/assets/preset-library.js`) and then `sim/tools/build_single.js` (which
writes `sim/build/standalone-app.html`). The Node builder
`sim/tools/build_single.js` is the only supported HTML builder; the earlier
Python copy has been removed. `npm test` runs only the self-contained
JavaScript math checks in `sim/`: the engine test and the four-route parity
runner. The workspace-only reference-model provenance test lives in
`tests-private/`, and the JS UI characterization test is
`ui-test/app.test.mjs` (`node --test ui-test/app.test.mjs` from this directory);
both are outside the public package.

`ui_smoke.py` (Playwright + system Chrome) checks the old table editing,
hours/days everyday repetition, add/delete/clear, custom oral/gel mixing,
non-injection bordered duration lines (12 h × 7 d = 14 doses; 8 h × 7 d = 21;
12 h × 8 d = 16), sequential mixed phases (EEn q7 d ×2 then oral q12 h ×10 d:
tablets start day 14, 20 tablet doses / 22 total, auto window 50.5 d),
absolute/interval mode, all 30 enabled Superimposition-group presets, disabled original preset,
Chart.js shared-grid datasets and hover crosshair, menstrual overlay, units,
band/log, theme, mobile width and
the standalone single-file build.

## Evidence limits that stay attached

- LOW CONFIDENCE / PROVENANCE UNVERIFIED: v2 model provenance gaps remain; see
  the v2 reports and the literature re-verification records.
- Repeated-dose rows are population periodic steady-state model estimates, not
  individual predictions. Custom curves start at day 0 with zero baseline.
- Oral is a saturable summary-statistic fit; gel is a compromise fit; patch tw
  underestimates some labels. Wide bands are deliberately inflated, not
  calibrated confidence intervals.
- Sublingual is an exploratory low-confidence model anchored to one small
  single-dose study (Doll 2022; accepted rows abstract-only, n=10). Only the
  1 mg single-dose curve is an evidence-anchored exploratory curve; repeated-dose
  and alternate-dose sublingual views are experimental assumptions. Its band is
  a 52-point anchor assumption-sensitivity envelope, not a confidence interval.
- `Superimposition` adds exogenous concentration increments across routes on
  one shared time axis under linear superposition; it models no interaction.
- Output is exogenous serum E2 above zero; no endogenous baseline,
  between-person variance, drug interactions, antiandrogens, food, application
  site, washing, sunscreen or assay effects are modelled.
- Menstrual/old regimens are historical simulation presets, not recommended
  treatment plans. Educational only.

## Opt-in reference/test mode — placeholder only

The calculator also exposes a separate, non-default **Reference/test mode** for the evidence-linked v0.1 prototypes. It is closed by default, does not change the production engine, model data, presets or default results, and is not equivalent to the current production calculations.

- The toggle opens an on-page panel (or use `#reference-test-mode`); only an explicit opt-in runs it.
- Supported scenarios are fixed: **ORAL-M0 / ORAL-S1** (single-dose 1 mg EV fasting reference tablet) and **TRANS-PATCH-M0 / TRANS-PATCH-S1** (original VIVELLE 0.05 mg/day matrix patch, abdomen, 84 h wear, label-tier mean). The only patch choice is the labelled geometric-midpoint placeholder `6.740178 h` or label-range sensitivity endpoints `5.9`/`7.7 h`.
- Every result shows `PLACEHOLDER ONLY — NOT VALIDATED`, low-confidence limits, returned warnings, scoped time-course samples and repository-relative spec/v4 provenance hashes. Patch `Cmax`/`Tmax` fluctuation are shown as not predicted (the constant-input model is flat at steady state).
- **INJ-EV-M0** (unresolved `k_rel`, `k_e`, `V_app`) and **SL-M0** (all kinetic parameters unresolved) are explicitly unavailable. Gel, spray, emulsion, reservoir and combination patches are not covered. There are no uncertainty bands, dosing recommendations or claims of clinical/external validation.
- Implementation: `sim/src/assets/reference-models.js` (standalone namespace `EstradiolReferenceModels`) and `sim/src/reference/panel.js` (opt-in controller). The canonical evidence/spec package is under `researches/common/model_program/`; it links to and does not replace the canonical literature-audit archive.
- Reference mode remains separate and does not alter the production computation. The 2026-12-24 four-route program separately extended the engine formulas (now `sim/src/pk/*.js`), `sim/src/assets/model-data.js`, `sim/src/assets/preset-library.js` and the UI controller (now `sim/src/ui/*.js`) with the exploratory sublingual route and the `Superimposition` label; default injection/transdermal/oral numerical baselines remain unchanged.

## File inventory

| File | Purpose |
|---|---|
| `sim/index.html`, `sim/src/styles.css`, `sim/src/ui/main.js`, `sim/src/ui/context.js`, `sim/src/ui/controls.js`, `sim/src/ui/tables.js`, `sim/src/ui/results.js`, `sim/src/ui/chart.js`, `sim/src/ui/bootstrap.js` | Source page: old table editor + Chart.js; the controller is split into modules loaded from `main.js` |
| `sim/src/pk/core.js`, `sim/src/pk/injection.js`, `sim/src/pk/oral.js`, `sim/src/pk/sublingual.js`, `sim/src/pk/transdermal.js`, `sim/src/pk/api.js` | Pure v2 formulas: single, periodic steady, transdermal, oral, exploratory sublingual, mixed custom |
| `sim/src/assets/model-data.js` | Generated v2 parameters, posterior draws, menstrual reference data, and the exploratory 52-point sublingual anchor grid |
| `sim/src/assets/preset-library.js` | 49 normalized presets generated by `sim/tools/build_legacy_presets.mjs` |
| `sim/src/vendor/chart.umd.min.js` | Vendored Chart.js 4.4.1 |
| `sim/src/assets/reference-models.js` | Separate `EstradiolReferenceModels` placeholder module (ORAL-M0, TRANS-PATCH-M0 only; no production side effects) |
| `sim/src/reference/panel.js` | Opt-in reference/test panel controller; closed by default |
| `sim/README.md`, `sim/LICENSE`, `sim/package.json`, `sim/eslint.config.mjs` | Simulator package overview, MIT license, npm scripts and ESLint configuration |
| `sim/tools/build_legacy_presets.mjs` | Convert estrannaise.js and v2 route presets into `sim/src/assets/preset-library.js` |
| `sim/tools/build_single.js` | Inline CSS/JS/Chart.js into `sim/build/standalone-app.html` |
| `sim/src/assets/legacy/estrannaise.js/src/presets.js` | Original estrannaise.js preset source (MIT) used by the preset builder |
| `tools/build_model_data.py` | Regenerate model data from the frozen v2 package |
| `sim/tests/engine.test.mjs`, `ui-test/ui_smoke.py` | Calculation + full browser regression (existing baseline plus sublingual/Superimposition checks) |
| `sim/tests/four_route_suite_parity.mjs`, `sim/tests/data/four_route/` | Stage 5 parity of integrated calculator against the local copy of the frozen Stage 4 four-route suite (27 production scenarios) |
| `FOUR_ROUTE_INTEGRATION_LOG.md` | Stage 5 integration differences, validation evidence and the 0.25 h sublingual custom-grid fix |
| `tests-private/reference_models.test.mjs`, `tests-private/fixtures/reference_python_fixtures.json` | Workspace-only JS/Python contract, provenance hash, blocking and non-equivalence checks; not part of the public package |
| `ui-test/reference_mode_smoke.py` | Standard-library headless-Chrome smoke for source and portable opt-in mode |
| `ui-test/app.test.mjs` | Workspace-only JS characterization test of the UI controller modules (not part of the public `sim/` test set) |
| `sim/build/standalone-app.html` | Final portable build |
