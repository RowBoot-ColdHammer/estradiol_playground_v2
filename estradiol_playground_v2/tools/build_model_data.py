#!/usr/bin/env python3
"""Build the browser model-data payload from the corrected estradiol v2 project.

The app uses the already-audited v2 models. This script only packages their
existing parameters/posterior draws; it does not fit or change any values.
"""
from __future__ import annotations
import hashlib
import json
import re
from pathlib import Path

TOOLS = Path(__file__).resolve().parent
PROJECT = TOOLS.parent
V2 = PROJECT.parent / "build_inputs" / "estradiol_v2_2026"
SUBLINGUAL_MODELS = (
    PROJECT.parent.parent
    / "researches/common/model_program/four_route_simulation_20261224/models/models.json"
)
OUT = PROJECT / "sim/src/assets/model-data.js"


def embedded_json(html_path: Path, name: str) -> dict:
    text = html_path.read_text(encoding="utf-8", errors="replace")
    scripts = re.findall(r"<script[^>]*>(.*?)</script>", text, flags=re.S)
    for body in scripts:
        prefix = f"window.{name} = "
        if prefix in body:
            start = body.index(prefix) + len(prefix)
            # These payloads contain no unescaped '};' inside string values;
            # the final JSON object ends before the statement terminator.
            end = body.rindex(";")
            return json.loads(body[start:end].strip())
    raise RuntimeError(f"Could not locate window.{name} in {html_path}")


def exported_json(js_path: Path, const: str):
    text = js_path.read_text(encoding="utf-8")
    m = re.search(rf"export const {re.escape(const)} = (.*?);\n", text, flags=re.S)
    if not m:
        raise RuntimeError(f"Could not find {const} in {js_path}")
    return json.loads(m.group(1))


def main():
    injection_src = json.loads(
        (V2 / "estradiol_ester_weekly_6mg_8mg/source/model_data.json").read_text()
    )
    oral = embedded_json(
        V2 / "oral_estradiol_model/oral_estradiol_calculator.html", "ORAL_CALC_DATA"
    )
    trans = embedded_json(
        V2 / "transdermal_estradiol_discontinuation_calculator.html", "TRANS_CALC_DATA"
    )
    gel_point = exported_json(V2 / "transdermal_model/modeldata_transdermal.js", "gelPKParameters")
    patch_point = exported_json(V2 / "transdermal_model/modeldata_transdermal.js", "patchPKParameters")
    # Exploratory sublingual route: frozen Stage 4 package (no new fit here).
    sub_source = json.loads(SUBLINGUAL_MODELS.read_text(encoding="utf-8"))
    sub = sub_source["models"]["sublingual"]
    sub_payload = {
        "meta": {
            "model_id": sub["model_id"],
            "model_version": sub["model_version"],
            "confidence": "LOW CONFIDENCE — EXPLORATORY",
            "warning": (
                "Anchored to one small single-dose sublingual study (Doll 2022; accepted "
                "evidence abstract-only). Repeated-dose views are experimental, "
                "assumption-only linear superpositions, not validated steady state. "
                "Not medical advice, not a dosing tool, not an individual prediction."
            ),
            "anchor": {
                **sub["anchor"],
                "auc0_8_target_pg_h_ml": sub["anchor_auc0_8_target_pg_h_ml"],
                "oral_comparator_auc0_8_pg_h_ml": sub["oral_comparator_auc0_8_pg_h_ml"],
            },
            "band": {
                "kind": "anchor_assumption_sensitivity_envelope_5_95",
                "semantics": "5th-95th percentile across all 52 anchor-grid parameter sets; not a confidence or posterior interval",
                "n_points": len(sub["scenarios"]),
            },
            "source": "researches/common/model_program/four_route_simulation_20261224/models/models.json (frozen Stage 4 package)",
            "source_sha256": hashlib.sha256(SUBLINGUAL_MODELS.read_bytes()).hexdigest(),
            "unusable_flag": "W3-SL-003 registry AUC 74.0883 mg*h/L is flagged implausible and is not used",
        },
        "point": sub["point"],
        "scenarios": sub["scenarios"],
        "warnings": sub["warnings"],
    }

    order = [
        ("EB", "EB im", "Estradiol benzoate", "benzoate"),
        ("EV", "EV im", "Estradiol valerate", "valerate"),
        ("EEn", "EEn im", "Estradiol enanthate", "enanthate"),
        ("EC", "EC im", "Estradiol cypionate", "cypionate"),
        ("EUn", "EUn im", "Estradiol undecylate", "undecylate"),
        ("EUn casubq", "EUn casubq", "Estradiol undecylate in castor oil", "subcutaneous"),
    ]
    colors = {
        "EB": "--eb", "EV": "--ev", "EEn": "--een", "EC": "--ec",
        "EUn": "--eun", "EUn casubq": "--casubq",
    }
    injectables = []
    for short, key, name, slug in order:
        injectables.append({
            "id": short,
            "modelKey": key,
            "name": name,
            "slug": slug,
            "colorVar": colors[short],
            "params": injection_src["PKParameters"][key],
            "samples": injection_src["mcmcSamplesPK"][key],
        })

    payload = {
        "meta": {
            "app": "Estradiol Playground — v2 Unified",
            "version": "1.0.0",
            "date": "2026-12-19",
            "source_models": "estradiol_v2_2026 corrected model packages",
            "confidence": "LOW CONFIDENCE",
            "warning": "Educational/research estimate only. Not medical advice and not a dosing tool.",
        },
        "injectable": {
            "order": [x["id"] for x in injectables],
            "models": injectables,
            "parametersD": "d: pg/mL scale per mg ester; k1,k2,k3: 1/day",
            "menstrualCycle": injection_src["menstrualCycleData"],
        },
        "oral": {
            "point": oral["point"],
            "wide": oral["wide"],
            "core": oral["core"],
            "presets": oral["presets"],
            "meta": oral["meta"],
        },
        "transdermal": {
            "presets": trans["presets"],
            "wide": {
                "gel": trans["gel"],
                "tw": trans["tw"],
                "ow": trans["ow"],
            },
            "point": {
                "gel": gel_point["gel E2 3-comp [LOW CONFIDENCE]"],
                "tw": patch_point["patch tw"],
                "ow": patch_point["patch ow"],
            },
            "meta": trans["meta"],
        },
        "sublingual": sub_payload,
    }
    OUT.write_text(
        "/* Generated by build_model_data.py from the frozen v2 model packages. */\n"
        "window.ESTRADIOL_MODEL_DATA = "
        + json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
        + ";\n",
        encoding="utf-8",
    )
    print(json.dumps({
        "output": str(OUT), "bytes": OUT.stat().st_size,
        "injectables": {x["id"]: len(x["samples"]) for x in injectables},
        "oralWide": len(oral["wide"]),
        "transdermalWide": {k: len(v) for k, v in trans.items() if k in ("gel", "tw", "ow")},
        "transdermalPresets": [p["id"] for p in trans["presets"]],
        "sublingualScenarios": len(sub_payload["scenarios"]),
    }, indent=2))


if __name__ == "__main__":
    main()
