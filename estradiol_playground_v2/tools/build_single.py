#!/usr/bin/env python3
"""Inline CSS/JS/Chart.js into one portable HTML file (works from file://)."""
from __future__ import annotations
import re
from pathlib import Path

TOOLS = Path(__file__).resolve().parent
PROJECT = TOOLS.parent
SRC = PROJECT / "src"
OUT = PROJECT / "build" / "estradiol_playground_v2_unified.html"


def inline(path: Path) -> str:
    text = path.read_text(encoding="utf-8")
    # Prevent an inlined script from closing the host <script> element.
    return text.replace("</script", "<\\/script")


def main() -> None:
    html = (SRC / "index.html").read_text(encoding="utf-8")
    html = re.sub(
        r'\s*<link rel="stylesheet" href="\./styles\.css">',
        "\n  <style>\n" + inline(SRC / "styles.css") + "\n  </style>",
        html,
        count=1,
    )
    for src, path in (
        ("./assets/chart.umd.min.js", SRC / "assets/chart.umd.min.js"),
        ("./assets/model-data.js", SRC / "assets/model-data.js"),
        ("./assets/preset-library.js", SRC / "assets/preset-library.js"),
        ("./assets/engine.js", SRC / "assets/engine.js"),
        ("./app.js", SRC / "app.js"),
        ("./assets/reference-models.js", SRC / "assets/reference-models.js"),
        ("./reference-mode.js", SRC / "reference-mode.js"),
    ):
        html = html.replace(
            f'  <script src="{src}" defer></script>',
            "  <script>\n" + inline(path) + "\n  </script>",
            1,
        )
    if re.search(r'<script src=|href="\./styles\.css"', html):
        missing = re.findall(r'(?:<script src=|href="\./styles\.css")[^>]*', html)
        raise RuntimeError("Not all external assets were inlined: " + repr(missing))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(html, encoding="utf-8")
    print("wrote", OUT, OUT.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
