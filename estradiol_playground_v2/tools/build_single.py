#!/usr/bin/env python3
"""Inline CSS/JS/Chart.js into one portable HTML file (works from file://)."""
from __future__ import annotations
import re
from pathlib import Path

TOOLS = Path(__file__).resolve().parent
PROJECT = TOOLS.parent
SIM = PROJECT / "sim"
SRC = SIM / "src"
OUT = SIM / "build" / "standalone-app.html"


def inline(path: Path) -> str:
    text = path.read_text(encoding="utf-8")
    # Prevent an inlined script from closing the host <script> element.
    return text.replace("</script", "<\\/script")


def main() -> None:
    html = (SIM / "index.html").read_text(encoding="utf-8")
    html = re.sub(
        r'\s*<link rel="stylesheet" href="\./src/styles\.css">',
        "\n  <style>\n" + inline(SRC / "styles.css") + "\n  </style>",
        html,
        count=1,
    )
    for src, path in (
        ("./src/assets/chart.umd.min.js", SRC / "assets/chart.umd.min.js"),
        ("./src/assets/model-data.js", SRC / "assets/model-data.js"),
        ("./src/assets/preset-library.js", SRC / "assets/preset-library.js"),
        ("./src/assets/engine.js", SRC / "assets/engine.js"),
        ("./src/app.js", SRC / "app.js"),
        ("./src/assets/reference-models.js", SRC / "assets/reference-models.js"),
        ("./src/reference-mode.js", SRC / "reference-mode.js"),
    ):
        html = html.replace(
            f'  <script src="{src}" defer></script>',
            "  <script>\n" + inline(path) + "\n  </script>",
            1,
        )
    if re.search(r'<script src=|href="\./src/styles\.css"', html):
        missing = re.findall(r'(?:<script src=|href="\./src/styles\.css")[^>]*', html)
        raise RuntimeError("Not all external assets were inlined: " + repr(missing))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(html, encoding="utf-8")
    print("wrote", OUT, OUT.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
