/*
 * Estradiol Reference Models v0.1 — standalone reference/test track.
 * PLACEHOLDER-ONLY, NOT VALIDATED, NOT MEDICAL ADVICE.
 * This file is a candidate for a separate reference mode; it does NOT replace
 * or alter EstradiolEngine / model-data.js / presets. It has no UI side effects.
 */
(function (root) {
  "use strict";

  const VERSION = "e2-unified-reference-kernel-0.1";
  const SPEC_VERSION = "e2-route-model-spec-0.1";
  const V4_SOURCE_SHA = "7c1cd2cf3d8ba097fb7b68753a8e690230fdff012504552baa3cf3ccf688893c";
  const SPEC_HASHES = {
    oral: "898eb34b5f2b03855efada85d62cb305f3dba0ec29304d0b1726933e07fcb168",
    transdermal: "e85145b75ead6b02dec22de17c5a7d1f813ab5a809945b87bc9d81c2b1f1eb29",
    unified: "e503cb9a5a34471a72c9e671d5c904f6b354a5d6b830f55326effad947c4c00b"
  };

  function positive(name, v) {
    if (!Number.isFinite(v) || v <= 0) throw new Error(name + " must be a positive finite number");
    return v;
  }
  function nonnegative(name, v) {
    if (!Number.isFinite(v) || v < 0) throw new Error(name + " must be a non-negative finite number");
    return v;
  }

  const ORAL = Object.freeze({
    dEqFactor: 0.7640953716690041,       // 272.4 / 356.5; complete hydrolysis assumption
    kE: 0.04786928042541058,              // ln2 / 14.48 h
    vApp: 27712.50129045682,              // derived apparent V/F
    clApp: 1326.5774955624302,            // derived apparent CL/F
    kAPlaceholder: 0.18071276944710146,   // exploratory from median Tmax=10h; NOT a reported constant
    tHalf: 14.48,
    aucInf: 575.99
  });

  const PATCH = Object.freeze({
    doseDayMg: 0.05,
    wearH: 84.0,
    Rnom: 0.05 / 24.0,
    B0: 11.7,
    clEff: 45.989698307579104,
    tHalfRange: [5.9, 7.7],
    tHalfMidpoint: 6.740178039191547
  });

  function oralConcentration(tHours, doseEvMg, ka, ke, vApp) {
    const t = nonnegative("t", tHours);
    const dose = nonnegative("dose_ev_mg", doseEvMg);
    positive("k_a", ka); positive("k_e", ke); positive("V_app", vApp);
    if (t === 0 || dose === 0) return 0;
    const D = dose * ORAL.dEqFactor;
    let cMgL;
    if (Math.abs(ka - ke) < 1e-12) {
      cMgL = D * ka / vApp * t * Math.exp(-ka * t);
    } else {
      cMgL = D * ka / (vApp * (ka - ke)) * (Math.exp(-ke * t) - Math.exp(-ka * t));
    }
    return Math.max(0, cMgL) * 1e6;
  }

  function oralMetrics(doseEvMg, ka, ke, vApp, tEnd) {
    const D = doseEvMg * ORAL.dEqFactor;
    const tmax = Math.abs(ka - ke) < 1e-12 ? 1 / ka : Math.log(ka / ke) / (ka - ke);
    const cmax = oralConcentration(tmax, doseEvMg, ka, ke, vApp);
    const cSec = ka - ke;
    let aucMgLh;
    if (Math.abs(cSec) < 1e-12) {
      aucMgLh = D * ka / vApp * (1 - Math.exp(-ke * tEnd) * (1 + ke * tEnd)) / (ke * ke);
    } else {
      const coeff = D * ka / (vApp * (ka - ke));
      aucMgLh = coeff * ((1 - Math.exp(-ke * tEnd)) / ke - (1 - Math.exp(-ka * tEnd)) / ka);
    }
    return {
      cmax_pg_per_mL: cmax, tmax_h: tmax,
      auc0_t_h_pg_per_mL: Math.max(0, aucMgLh) * 1e6,
      auc0_inf_h_pg_per_mL: ORAL.aucInf,
      t_half_h: ORAL.tHalf, CL_app_l_per_h: ORAL.clApp, V_app_l: ORAL.vApp,
      Cavg_ss_pg_per_mL: null, cmax_or_cmin_patch_fluctuation: null
    };
  }

  function simulateOral(request) {
    const r = request || {};
    if ((r.scenario || "ORAL-S1") !== "ORAL-S1") throw new Error("ORAL-M0 reference adapter supports only scenario ORAL-S1 (fasting reference); fed/test/multi-dose not parameterized");
    if ((r.food_state || "fasting") !== "fasting" || (r.formulation || "reference") !== "reference") throw new Error("ORAL-M0 reference adapter supports only fasting reference formulation; not fed/test");
    const dose = r.dose_ev_mg === undefined ? 1.0 : nonnegative("dose_ev_mg", Number(r.dose_ev_mg));
    const tEnd = positive("t_end_h", r.t_end_h === undefined ? 72.0 : Number(r.t_end_h));
    const step = positive("step_h", r.step_h === undefined ? 0.25 : Number(r.step_h));
    const ka = r.ka_h === undefined ? ORAL.kAPlaceholder : positive("k_a", Number(r.ka_h));
    const n = Math.round(tEnd / step);
    const x = [], c = [];
    for (let i = 0; i <= n; i++) { const t = i * step; x.push(t); c.push(oralConcentration(t, dose, ka, ORAL.kE, ORAL.vApp)); }
    const metrics = oralMetrics(dose, ka, ORAL.kE, ORAL.vApp, tEnd);
    return {
      model_id: "ORAL-M0", route: "oral", spec_version: SPEC_VERSION,
      implementation_status: "prototype_placeholder", scenario_id: "ORAL-S1",
      x_h: x, c_drug_pg_per_mL: c, baseline_pg_per_mL: 0.0, c_total_pg_per_mL: c.slice(),
      metrics,
      parameter_status: {
        "k_a_h-1": { value: ka, status: "exploratory_placeholder", evidence_refs: [], note: "derived from median Tmax; not evidence-reported" },
        "k_e_h-1": { value: ORAL.kE, status: "derived", evidence_refs: ["E2L-182"] },
        "V_app_l": { value: ORAL.vApp, status: "derived_apparent", evidence_refs: ["E2L-181", "E2L-182"] },
        "CL_app_l_per_h": { value: ORAL.clApp, status: "derived_apparent", evidence_refs: ["E2L-181"] }
      },
      warnings: [
        "PLACEHOLDER ONLY — NOT VALIDATED; low-confidence single-study derived parameters; not medical advice or dosing guidance",
        "ORAL-M0 uses linear apparent clearance derived from one study; k_a is exploratory from median Tmax; do not call it a validated constant",
        "Only ORAL-S1 fasting reference1mg EV is supported; no fed/test/multi-dose/steady state, no absolute bioavailability, no uncertainty bands",
        "This reference adapter is not equivalent to or wired into the current production calculator engine"
      ],
      provenance: {
        model_id: "ORAL-M0", route_spec_file: "oral model_spec_v0.1.json (external research record; not included in this package)",
        route_spec_sha256: SPEC_HASHES.oral, unified_spec_file: "unified model_spec_v0.1.json (external research record; not included in this package)",
        unified_spec_sha256: SPEC_HASHES.unified, v4_source_sha256: V4_SOURCE_SHA,
        placeholder_only: true, not_validated: true, same_model_internal_check_only: true,
        note: "Reference/test track only; current production engine is not modified or equivalent."
      }
    };
  }

  function patchConcentration(tHours, doseDayMg, tHalf, wearH, clEff, b0) {
    const t = nonnegative("t", tHours); const dose = nonnegative("dose_day_mg", doseDayMg);
    positive("t_half_h", tHalf); positive("wear_h", wearH); positive("CL_eff", clEff);
    if (tHalf < PATCH.tHalfRange[0] - 1e-12 || tHalf > PATCH.tHalfRange[1] + 1e-12) throw new Error("TRANS-PATCH-M0 t_half outside the label range5.9–7.7h is not supported by this reference adapter");
    const ke = Math.log(2) / tHalf; const r = dose / 24.0; const cssMgL = r / clEff;
    let drugMgL;
    if (t <= wearH) drugMgL = cssMgL * (1 - Math.exp(-ke * t));
    else drugMgL = cssMgL * (1 - Math.exp(-ke * wearH)) * Math.exp(-ke * (t - wearH));
    return {drug: Math.max(0, drugMgL) * 1e6, total: b0 + Math.max(0, drugMgL) * 1e6};
  }

  function simulateTransdermalPatch(request) {
    const r = request || {};
    if ((r.scenario || "TRANS-PATCH-S1") !== "TRANS-PATCH-S1") throw new Error("TRANS-PATCH-M0 supports only scenario TRANS-PATCH-S1 (original VIVELLE0.05 label mean); gel/spray/reservoir/Taboada not supported");
    const doseDay = r.dose_day_mg === undefined ? PATCH.doseDayMg : nonnegative("dose_day_mg", Number(r.dose_day_mg));
    const tEnd = positive("t_end_h", r.t_end_h === undefined ? 120.0 : Number(r.t_end_h));
    const step = positive("step_h", r.step_h === undefined ? 0.25 : Number(r.step_h));
    const wear = positive("wear_h", r.wear_h === undefined ? PATCH.wearH : Number(r.wear_h));
    const tHalf = r.t_half_h === undefined || r.t_half_h === null ? PATCH.tHalfMidpoint : positive("t_half_h", Number(r.t_half_h));
    if (tHalf < PATCH.tHalfRange[0] - 1e-12 || tHalf > PATCH.tHalfRange[1] + 1e-12) throw new Error("TRANS-PATCH-M0 t_half outside the label range5.9–7.7h is not supported by this reference adapter");
    const n = Math.round(tEnd / step); const x = [], cd = [], ct = [];
    for (let i = 0; i <= n; i++) { const t = i * step; const z = patchConcentration(t, doseDay, tHalf, wear, PATCH.clEff, PATCH.B0); x.push(t); cd.push(z.drug); ct.push(z.total); }
    const ke = Math.log(2) / tHalf; const cl = PATCH.clEff; const v = cl / ke;
    const cssDrug = (doseDay / 24.0) / cl * 1e6;
    const endObj = patchConcentration(wear, doseDay, tHalf, wear, cl, PATCH.B0);
    const tEndObj = patchConcentration(tEnd, doseDay, tHalf, wear, cl, PATCH.B0);
    return {
      model_id: "TRANS-PATCH-M0", route: "transdermal_patch", spec_version: SPEC_VERSION,
      implementation_status: "prototype_placeholder", scenario_id: "TRANS-PATCH-S1",
      x_h: x, c_drug_pg_per_mL: cd, baseline_pg_per_mL: PATCH.B0, c_total_pg_per_mL: ct,
      metrics: {
        cmax_pg_per_mL: null, tmax_h: null, cmax_or_cmin_patch_fluctuation: null,
        Cavg_ss_total_pg_per_mL: PATCH.B0 + cssDrug, C_drug_ss_pg_per_mL: cssDrug,
        C_total_at_wear_end_pg_per_mL: endObj.total, C_total_at_t_end_pg_per_mL: tEndObj.total,
        t_half_h: tHalf, "k_e_h-1": ke, CL_eff_l_per_h: cl, V_app_l: v
      },
      parameter_status: {
        R_nom_mg_per_h: { value: doseDay / 24.0, status: "derived_from_label_strength" },
        B0_pg_per_mL: { value: PATCH.B0, status: "reported_label_footnote", evidence_refs: ["E2L-281"] },
        CL_eff_l_per_h: { value: cl, status: "derived_apparent", evidence_refs: ["E2L-281"] },
        t_half_h: { value: tHalf, status: r.t_half_h === undefined || r.t_half_h === null ? "geometric_midpoint_placeholder" : "explicit_input", label_range: [5.9, 7.7], evidence_refs: ["E2L-295"] },
        V_app_l: { value: v, status: "derived_apparent" }
      },
      warnings: [
        "PLACEHOLDER ONLY — NOT VALIDATED; regulatory-label tier low-confidence test scenario; not medical advice or dosing guidance",
        "Constant-input one-compartment model predicts flat steady-state mean57pg/mL and CANNOT reproduce label Cmax83/Cmin41 fluctuation",
        "Cmax/Cmin/Tmax are intentionally null/not predicted; no primary wear/removal/accumulation PK; no residual-depot model",
        "Only original VIVELLE0.05mg/day matrix patch abdomen label scenario; no gel/spray/emulsion/reservoir/combination patch, no Taboada Turner-syndrome calibration",
        "Model still slightly above baseline24h after removal; does not quantitatively reproduce qualitative label return statement",
        "This reference adapter is not equivalent to or wired into the current production calculator engine"
      ],
      provenance: {
        model_id: "TRANS-PATCH-M0", route_spec_file: "transdermal model_spec_v0.1.json (external research record; not included in this package)",
        route_spec_sha256: SPEC_HASHES.transdermal, unified_spec_file: "unified model_spec_v0.1.json (external research record; not included in this package)",
        unified_spec_sha256: SPEC_HASHES.unified, v4_source_sha256: V4_SOURCE_SHA,
        placeholder_only: true, not_validated: true, same_model_internal_check_only: true,
        note: "Reference/test track only; current production engine is not modified or equivalent."
      }
    };
  }

  function simulate(request) {
    const r = request || {};
    if (r.model_id === "ORAL-M0") return simulateOral(r);
    if (r.model_id === "TRANS-PATCH-M0") return simulateTransdermalPatch(r);
    if (r.model_id === "INJ-EV-M0") throw new Error("INJ-EV-M0: structural spec only; k_rel, k_e, V_app unresolved; no numerical prediction permitted");
    if (r.model_id === "SL-M0") throw new Error("SL-M0: structural placeholder only; all kinetic parameters unresolved. The exploratory low-confidence SL-BATEMAN-X0 model is exposed only in the main Sublingual tab, not in this reference adapter");
    throw new Error("Unknown model_id: " + String(r.model_id) + "; supported: ORAL-M0, TRANS-PATCH-M0");
  }

  const api = Object.freeze({
    VERSION,
    SPEC_VERSION,
    V4_SOURCE_SHA,
    SPEC_HASHES,
    simulate,
    simulateOral,
    simulateTransdermalPatch,
    constants: Object.freeze({ ORAL, PATCH })
  });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.EstradiolReferenceModels = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
