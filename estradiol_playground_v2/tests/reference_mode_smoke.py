#!/usr/bin/env python3
"""Headless-Chrome smoke test for the opt-in reference/test mode.

Uses only the Python standard library and a local Chrome/Chromium binary; no
Playwright and no network are needed. The browser gets a temporary profile
outside the repository.
"""
from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "src" / "index.html"
PORTABLE = ROOT / "build" / "estradiol_playground_v2_unified.html"


def find_chrome() -> str:
    candidates = [
        os.environ.get("CHROME_PATH"),
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Chromium.app/Contents/MacOS/Chromium",
        shutil.which("google-chrome"),
        shutil.which("chromium"),
        shutil.which("chromium-browser"),
    ]
    for candidate in candidates:
        if candidate and Path(candidate).is_file():
            return candidate
    raise RuntimeError("Chrome/Chromium not found; set CHROME_PATH to run this smoke test")


def dump_dom(chrome: str, path: Path, fragment: str = "") -> str:
    url = path.resolve().as_uri() + fragment
    with tempfile.TemporaryDirectory(prefix="e2-reference-smoke-") as profile:
        cmd = [
            chrome,
            "--headless=new",
            "--disable-gpu",
            "--no-sandbox",
            "--disable-extensions",
            "--user-data-dir=" + profile,
            "--virtual-time-budget=3500",
            "--dump-dom",
            url,
        ]
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
    if result.returncode != 0:
        raise RuntimeError(f"Chrome exited {result.returncode}: {result.stderr[-800:]}")
    if not result.stdout.strip():
        raise RuntimeError("Chrome returned an empty DOM")
    return result.stdout


def tag_for_id(dom: str, element_id: str) -> str:
    match = re.search(r'<[^>]*\bid="' + re.escape(element_id) + r'"[^>]*>', dom)
    assert match, f"missing element id={element_id}"
    return match.group(0)


def is_hidden(dom: str, element_id: str) -> bool:
    tag = tag_for_id(dom, element_id)
    return re.search(r"\bhidden(?:\s*=|[\s>])", tag) is not None


def require_all(dom: str, needles: list[str], label: str) -> None:
    missing = [needle for needle in needles if needle not in dom]
    assert not missing, f"{label}: missing DOM text {missing}"


def check_default(chrome: str, path: Path, label: str) -> None:
    dom = dump_dom(chrome, path)
    require_all(dom, [
        'data-ready="true"',
        "EV 6 mg weekly",
        "476.9 pg/mL",
        "167.9 pg/mL",
        "reference-mode-panel",
        "reference-output",
        "Sublingual estradiol is an exploratory low-confidence model anchored to one small single-dose study",
    ], label)
    assert is_hidden(dom, "reference-mode-panel"), f"{label}: panel must be closed by default"
    assert is_hidden(dom, "reference-output"), f"{label}: output must be hidden before opt-in"
    print(f"PASS  {label}: default production view unchanged; reference mode closed")


def check_oral(chrome: str, path: Path, label: str) -> None:
    dom = dump_dom(chrome, path, "#reference-test-mode")
    require_all(dom, [
        'data-ready="true"',
        "EV 6 mg weekly",
        "476.9 pg/mL",
        "ORAL-M0 · ORAL-S1 — fasting reference placeholder",
        "17.08 pg/mL",
        "10.00 h",
        "551.03 h·pg/mL",
        "575.99 h·pg/mL",
        "PLACEHOLDER ONLY — NOT VALIDATED",
        "not equivalent to the current production engine",
        "INJ-EV-M0",
        "SL-M0",
        "researches/common/model_program/specs/oral/model_spec_v0.1.json",
        "7c1cd2cf3d8ba097fb7b68753a8e690230fdff012504552baa3cf3ccf688893c",
    ], label)
    assert not is_hidden(dom, "reference-mode-panel"), f"{label}: panel should open from hash opt-in"
    assert not is_hidden(dom, "reference-output"), f"{label}: oral output should render"
    print(f"PASS  {label}: ORAL-M0 render, warnings, blocked routes and provenance present")


def check_patch(chrome: str, path: Path, label: str, portable: bool = False) -> None:
    dom = dump_dom(chrome, path, "#reference-test-mode=TRANS-PATCH-M0")
    require_all(dom, [
        'data-ready="true"',
        "EV 6 mg weekly",
        "476.9 pg/mL",
        "TRANS-PATCH-M0 · TRANS-PATCH-S1 — label-tier placeholder",
        "57.00 pg/mL",
        "45.30 pg/mL",
        "11.70 pg/mL",
        "not predicted",
        "PLACEHOLDER ONLY — NOT VALIDATED",
        "INJ-EV-M0",
        "SL-M0",
        "researches/common/model_program/specs/transdermal/model_spec_v0.1.json",
        "researches/common/model_program/specs/unified/model_spec_v0.1.json",
    ], label)
    assert not is_hidden(dom, "reference-mode-panel"), f"{label}: panel should open from hash opt-in"
    assert not is_hidden(dom, "reference-output"), f"{label}: patch output should render"
    if portable:
        assert "<script src=" not in dom, f"{label}: portable HTML still has an external script"
    print(f"PASS  {label}: TRANS-PATCH-M0 render, null Cmax/Tmax limitation, provenance present")


def main() -> int:
    chrome = find_chrome()
    check_default(chrome, SOURCE, "source default")
    check_oral(chrome, SOURCE, "source reference ORAL")
    check_default(chrome, PORTABLE, "portable default")
    check_patch(chrome, PORTABLE, "portable reference PATCH", portable=True)
    print("SUMMARY  4/4 browser smoke checks passed")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        print(f"FAIL  {exc}", file=sys.stderr)
        sys.exit(1)
