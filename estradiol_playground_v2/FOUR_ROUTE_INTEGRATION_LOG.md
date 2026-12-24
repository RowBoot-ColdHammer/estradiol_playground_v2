# Four-route integration log — Stages 5 validation

**Date:** 2026-12-24 · **Branch:** `work/estradiol-four-route-simulations` ·
**Task:** `CALC-ESTRA-009` (OPEN) · **Frozen input:** the Stage 4 package
`researches/common/model_program/four_route_simulation_20261224/`.
Educational/research only; not medical advice, not a dosing tool, not an
individual prediction, not clinically or externally validated.

## Automated checks run

| Check | Result |
|---|---|
| `node tests/engine.test.mjs` (existing baseline + sublingual and four-route additions) | PASS |
| `node tests/four_route_suite_parity.mjs` (integrated calculator vs frozen Stage 4 suite; 27 production scenarios; ORAL-M0 v0.2 reference scenarios excluded as a separate accepted simulator) | PASS, 27/27; max central diff 0.000499948 pg/mL, max band diff 0.000499935 pg/mL (6-significant-digit CSV rounding floor) |
| `node tests/reference_models.test.mjs` (after pinning the four-route asset hashes) | PASS 6/6 |
| `python3 build_model_data.py` / `node build_legacy_presets.mjs` / `python3 build_single.py` | ran successfully; old 44 preset objects byte-equal in parsed form; injectable/oral/transdermal model payload equal before/after |
| DSH browser-control smoke on the served source page and portable single file | PASS (5 tabs; all 46 enabled preset options rendered ≥1 series; sublingual default 144.0 pg/mL peak and 18.7 pg/mL 24 h average; q24 steady average 18.7; 4-route example 5 lines with all four route notices; portable has 0 external `script[src]` / stylesheet links) |
| Playwright `tests/ui_smoke.py`, `tests/reference_mode_smoke.py` | NOT RUN — Playwright / expected system Chrome executable absent in this environment |
| `tools/check_workspace.py` | NOT RUN — checker absent; manual scope check used |

## Integration differences found and resolved

1. **Sublingual custom-row grid was too coarse (fixed).** The generic custom
   schedule used `stepDays = 0.125` (3 h). The sublingual Bateman peak is at
   ~1 h, so the initial integrated custom single dose reported a 68.9 pg/mL peak
   instead of the Stage 4 144.0 pg/mL (and a 10.7 instead of 18.7 pg/mL 24 h
   average). Fixed in `app.js`: any custom course containing a sublingual row
   now uses the standalone sublingual step `0.25 / 24` days (0.25 h). The
   Stage 4 parity check then passed for all sublingual scenarios. Recorded as a
   Stage 5 integration issue.
2. **Preset/notice expectations updated (fixed).** The old UI smoke assertions
   for "Sublingual estradiol is not modelled", preset-option count 43 and
   legacy-card count 30 were superseded by the new route: 49 presets (48 select
   options + blank), 31 legacy-group cards, 30 enabled legacy-group presets,
   and the new accurate sublingual wording. Assertions were updated; the
   Playwright suite was not run here (environment lacks Playwright/Chrome).
3. **Reference-mode pinned hashes updated (fixed).** `tests/reference_models.test.mjs`
   pins production asset SHA-256 values. They were updated to the
   four-route-integration values with a comment; the ORAL-M0 / TRANS-PATCH-M0
   reference non-equivalence checks are unchanged and still pass.
4. **ORAL-M0 v0.2 reference scenarios are not routed through the production
   engine (by design).** They remain the separately accepted Python simulator
   and spec. The Stage 4 CSV rows for `ORL-R1`…`ORL-R4` are unchanged; the
   integrated calculator's `Oral` tab shows the production saturable oral model
   as before.
5. **Sublingual band semantics differ from posterior bands (documented).** The
   calculator labels the sublingual band as the 52-point anchor
   assumption-sensitivity envelope, not a confidence interval; the chart note
   now says that the shaded areas are model envelopes (parameter draws or the
   sublingual anchor grid) and are not confidence intervals.

No unresolved critical or major integration difference remains. The package
`MANIFEST.sha256` and the root manifest record the frozen file hashes; this log
is part of the calculator documentation, not a validation certificate.

## Post-integration Stage 4 verification compatibility

After Stage 5 added the `sublingual` block to `assets/model-data.js`, the
frozen Stage 4 `tools/verify.py`'s "summary input hashes match current files"
check flagged one expected metadata difference: the Stage 4 summaries had
recorded the pre-integration model-data SHA-256. The package verify script was
made additive-evolution aware: removing the `sublingual` block from the current
model-data and reserialising reproduces the recorded Stage 4 baseline
byte-for-byte (`7fa2e3d3…f365`), so the check accepts the current integrated
file and reports the additive difference explicitly. No numeric scenario value,
report number or evidence-map item changed. After this check-only update the
Stage 4 package reports **79/79 checks passed** again; its
`outputs/verification_results.json` and `MANIFEST.sha256` were regenerated for
the check-only update, and the root/artifacts manifests were re-hashed. This is
an integration compatibility record, not a new validation claim.
