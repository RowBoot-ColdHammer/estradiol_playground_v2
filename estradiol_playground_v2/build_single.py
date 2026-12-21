#!/usr/bin/env python3
"""Inline CSS/JS/Chart.js into one portable HTML file (works from file://)."""
from __future__ import annotations
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "estradiol_playground_v2_unified.html"


def inline(path: Path) -> str:
    text = path.read_text(encoding="utf-8")
    # Prevent an inlined script from closing the host <script> element.
    return text.replace("</script", "<\\/script")


def main() -> None:
    html = (HERE / "index.html").read_text(encoding="utf-8")
    html = re.sub(
        r'\s*<link rel="stylesheet" href="\./styles\.css">',
        "\n  <style>\n" + inline(HERE / "styles.css") + "\n  </style>",
        html,
        count=1,
    )
    for src, path in (
        ("./assets/chart.umd.min.js", HERE / "assets/chart.umd.min.js"),
        ("./assets/model-data.js", HERE / "assets/model-data.js"),
        ("./assets/preset-library.js", HERE / "assets/preset-library.js"),
        ("./assets/engine.js", HERE / "assets/engine.js"),
        ("./app.js", HERE / "app.js"),
        ("./assets/reference-models.js", HERE / "assets/reference-models.js"),
        ("./reference-mode.js", HERE / "reference-mode.js"),
    ):
        html = html.replace(
            f'  <script src="{src}" defer></script>',
            "  <script>\n" + inline(path) + "\n  </script>",
            1,
        )
    if re.search(r'<script src=|href="\./styles\.css"', html):
        missing = re.findall(r'(?:<script src=|href="\./styles\.css")[^>]*', html)
        raise RuntimeError("Not all external assets were inlined: " + repr(missing))
    OUT.write_text(html, encoding="utf-8")
    print("wrote", OUT, OUT.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
