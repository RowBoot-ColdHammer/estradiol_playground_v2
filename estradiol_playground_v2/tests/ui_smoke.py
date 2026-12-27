#!/usr/bin/env python3
"""Browser smoke test for the unified v2 playground with old input tables.

Requires Python Playwright and local Chrome/Chromium. No network is used.
Run: .venv/bin/python tests/ui_smoke.py
"""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = (ROOT / "src" / "index.html").resolve().as_uri()
SINGLE = (ROOT / "build" / "estradiol_playground_v2_unified.html").resolve().as_uri()


def wait_ready(page):
    page.wait_for_selector('body[data-ready="true"]', timeout=20000)


def wait_calc(page):
    page.wait_for_function("!document.querySelector('#chart-note').textContent.includes('Calculating')", timeout=30000)


def main():
    executable = os.environ.get("CHROME_PATH") or "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, executable_path=executable, args=["--no-sandbox"])
        page = browser.new_page(viewport={"width": 1280, "height": 1000})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.goto(URL, wait_until="load")
        wait_ready(page)
        assert page.evaluate("[...document.querySelectorAll('.route-tab')].map(b => b.textContent.trim())") == [
            "Injections", "Transdermal", "Oral", "Sublingual", "Superimposition"
        ]

        # Default new preset, old repeated-dose table, Chart.js renderer.
        assert page.inner_text("#chart-title") == "EV 6 mg weekly"
        assert page.inner_text("#metric-peak") == "476.9 pg/mL"
        assert page.inner_text("#metric-trough") == "167.9 pg/mL"
        assert page.input_value("#repeated-body [data-field='model']") == "EV"
        assert page.input_value("#repeated-body [data-field='every']") == "7"
        assert page.input_value("#repeated-body [data-field='everyUnit']") == "days"
        assert page.locator("#custom-body .empty-table-message").count() == 1
        assert page.evaluate("Chart.version").startswith("4.")
        assert page.evaluate("Chart.getChart('chart-canvas').data.datasets.map(d => d.role)") == ["bandLow", "bandHigh", "line"]

        page.select_option("#units-select", "pmol/L")
        assert page.inner_text("#metric-peak") == "1,751.0 pmol/L"
        page.select_option("#units-select", "pg/mL")
        page.check("#log-toggle")
        page.uncheck("#log-toggle")
        page.uncheck("#band-toggle")
        assert page.evaluate("Chart.getChart('chart-canvas').data.datasets.length") == 1
        page.check("#band-toggle")

        # Old v2 transdermal presets as repeated table rows; gel uses everyday hours.
        page.click("#tab-transdermal")
        page.wait_for_function("document.querySelector('#chart-title').textContent.includes('Gel 1 pump daily')")
        wait_calc(page)
        assert page.input_value("#repeated-body [data-field='model']") == "gel"
        assert page.input_value("#repeated-body [data-field='every']") == "24"
        assert page.input_value("#repeated-body [data-field='everyUnit']") == "hours"
        assert page.inner_text("#metric-peak") == "34.3 pg/mL"
        assert page.inner_text("#metric-average") == "31.5 pg/mL"
        # Customize the everyday repeat interval directly in the old table.
        page.fill("#repeated-body [data-field='every']", "12")
        wait_calc(page)
        assert page.inner_text("#chart-title") == "Custom schedule"
        assert page.inner_text("#metric-average") == "62.9 pg/mL"
        # Patch presets load fixed wear/change intervals.
        page.select_option("#preset-select", "patch_tw_50")
        page.wait_for_function("document.querySelector('#chart-title').textContent.includes('Patch twice weekly')")
        wait_calc(page)
        assert page.input_value("#repeated-body [data-field='model']") == "tw"
        assert page.input_value("#repeated-body [data-field='every']") == "3.5"
        assert page.is_disabled("#repeated-body [data-field='every']") is True
        assert page.inner_text("#metric-peak") == "45.9 pg/mL"
        assert page.inner_text("#metric-trough") == "23.1 pg/mL"
        assert page.inner_text("#metric-average") == "35.1 pg/mL"
        # Changing the model in a repeated row to gel re-enables hour/day inputs.
        page.select_option("#repeated-body [data-field='model']", "gel")
        wait_calc(page)
        assert page.input_value("#repeated-body [data-field='every']") == "24"
        assert page.input_value("#repeated-body [data-field='everyUnit']") == "hours"
        assert page.is_disabled("#repeated-body [data-field='every']") is False

        # Oral presets: everyday repeat units hours; 6 mg/day uses 8-hour spacing.
        page.click("#tab-oral")
        page.wait_for_function("document.querySelector('#chart-title').textContent.includes('Oral 4 mg/day')")
        wait_calc(page)
        assert page.input_value("#repeated-body [data-field='model']") == "oral"
        assert page.input_value("#repeated-body [data-field='every']") == "12"
        assert page.input_value("#repeated-body [data-field='everyUnit']") == "hours"
        assert page.inner_text("#metric-peak") == "155.4 pg/mL"
        assert page.inner_text("#metric-average") == "133.9 pg/mL"
        page.select_option("#preset-select", "6mg_3x2")
        page.wait_for_function("document.querySelector('#chart-title').textContent.includes('Oral 6 mg/day')")
        wait_calc(page)
        assert page.input_value("#repeated-body [data-field='every']") == "8"
        assert page.input_value("#repeated-body [data-field='everyUnit']") == "hours"
        assert page.inner_text("#metric-average") == "200.8 pg/mL"

        # Add a second repeated oral row: two independent steady-state curves.
        page.click("#add-repeated-button")
        assert page.locator("#repeated-body tr[data-index]").count() == 2
        wait_calc(page)
        assert page.locator(".metric-series").count() == 2
        assert page.inner_text("#chart-title") == "Custom schedule"
        # Delete first row; one remains.
        page.locator("#repeated-body [data-action='delete']").first.click()
        assert page.locator("#repeated-body tr[data-index]").count() == 1
        wait_calc(page)

        # Custom table accepts oral/gel with hour units and absolute/interval bases.
        page.click("#clear-repeated-button")
        wait_calc(page)
        # clearing all rows may show an error until a custom row exists
        page.click("#add-custom-button")
        wait_calc(page)
        assert page.locator("#custom-body tr[data-index]").count() == 1
        assert page.locator("#custom-body tr[data-index]").first.locator("td").count() == 5
        assert page.locator("#custom-table thead th").count() == 5
        assert page.input_value("#custom-body [data-field='model']") == "oral"
        assert page.input_value("#custom-body [data-field='timeUnit']") == "hours"
        assert page.input_value("#custom-body [data-field='time']") == "12"
        assert page.input_value("#custom-body [data-field='days']") == "7"
        assert page.locator("#custom-body .custom-days-row").count() == 1
        assert page.inner_text("#custom-body .frequency-reading") == "Twice every 12 hours"
        assert page.inner_text("#custom-body .dose-count-reading") == "= 14 doses total"
        assert "14 custom doses" in page.inner_text("#chart-subtitle")
        assert page.evaluate("""() => {
          const main = document.querySelector('#custom-body .custom-entry.is-repeat > td');
          const detail = document.querySelector('#custom-body .custom-days-row > td');
          return parseFloat(getComputedStyle(main).borderTopWidth) > 0 &&
            parseFloat(getComputedStyle(detail).borderBottomWidth) > 0;
        }""")
        assert page.locator(".metric-series").count() == 1
        assert "Custom course · oral E2" in page.locator(".metric-series-title").inner_text()
        # Switch custom row to gel: dose/time defaults follow the model.
        page.select_option("#custom-body [data-field='model']", "gel")
        wait_calc(page)
        assert page.input_value("#custom-body [data-field='dose']") == "0.75"
        assert page.input_value("#custom-body [data-field='timeUnit']") == "hours"
        assert page.input_value("#custom-body [data-field='days']") == "7"
        assert "Custom course · gel E2" in page.locator(".metric-series-title").inner_text()
        # Frequency text and total after editing the repeat time/duration.
        page.fill("#custom-body [data-field='time']", "8")
        wait_calc(page)
        assert page.inner_text("#custom-body .frequency-reading") == "Three times a day (every 8 hours)"
        assert page.inner_text("#custom-body .dose-count-reading") == "= 21 doses total"
        page.fill("#custom-body [data-field='time']", "12")
        page.fill("#custom-body [data-field='days']", "8")
        wait_calc(page)
        assert page.inner_text("#custom-body .frequency-reading") == "Twice every 12 hours"
        assert page.inner_text("#custom-body .dose-count-reading") == "= 16 doses total"
        assert "16 custom doses" in page.inner_text("#chart-subtitle")
        # absolute mode: 12 h = day 0.5, so after a short window a single gel dose decays
        page.select_option("#custom-mode", "absolute")
        wait_calc(page)
        assert page.input_value("#custom-mode") == "absolute"
        roles = page.evaluate("Chart.getChart('chart-canvas').data.datasets.map(d => d.role)")
        assert "line" in roles
        # + Add custom dose copies the previous row exactly; copying a gel row
        # keeps gel / 0.75 mg / 12 hours unchanged (no time increment).
        page.click("#add-custom-button")
        assert page.locator("#custom-body tr[data-index]").count() == 2
        wait_calc(page)
        assert page.locator("#custom-body tr[data-index]").nth(1).locator("td").count() == 5
        assert page.locator("#custom-body [data-field='model']").nth(1).input_value() == "gel"
        assert page.locator("#custom-body [data-field='dose']").nth(1).input_value() == "0.75"
        assert page.locator("#custom-body [data-field='time']").nth(1).input_value() == "12"
        assert page.locator("#custom-body [data-field='timeUnit']").nth(1).input_value() == "hours"
        assert page.locator("#custom-body [data-field='days']").nth(1).input_value() == "8"
        assert page.locator("#custom-body .custom-days-row").count() == 2
        assert page.locator(".metric-series").count() == 1  # all custom rows form one summed course
        # Copied day-based injection row also keeps its time unchanged.
        page.click("#clear-custom-button")
        wait_calc(page)
        page.click("#add-custom-button")
        wait_calc(page)
        page.select_option("#custom-body [data-field='model']", "EV")
        wait_calc(page)
        assert page.input_value("#custom-body [data-field='timeUnit']") == "days"
        assert page.input_value("#custom-body [data-field='time']") == "4"
        assert page.locator("#custom-body .custom-days-row").count() == 0
        page.click("#add-custom-button")
        wait_calc(page)
        assert page.locator("#custom-body tr[data-index]").count() == 2
        assert page.locator("#custom-body [data-field='model']").nth(0).input_value() == "EV"
        assert page.locator("#custom-body [data-field='time']").nth(0).input_value() == "4"
        assert page.locator("#custom-body [data-field='timeUnit']").nth(0).input_value() == "days"
        assert page.locator("#custom-body [data-field='model']").nth(1).input_value() == "EV"
        assert page.locator("#custom-body [data-field='dose']").nth(1).input_value() == "4"
        assert page.locator("#custom-body [data-field='time']").nth(1).input_value() == "4"
        assert page.locator("#custom-body [data-field='timeUnit']").nth(1).input_value() == "days"
        assert page.locator("#custom-body .custom-days-row").count() == 0

        # Sequential mixed phases: two EEn injections every 7 days, followed by
        # 10 days of oral q12h. Injection doses are days 0 and 7; tablets must
        # start on day 14 (not day 0), yielding 20 tablet doses / 22 total.
        page.click("#clear-custom-button")
        wait_calc(page)
        page.click("#add-custom-button")
        wait_calc(page)
        page.locator("#custom-body [data-field='model']").nth(0).select_option("EEn")
        wait_calc(page)
        page.click("#add-custom-button")
        wait_calc(page)
        page.click("#add-custom-button")
        wait_calc(page)
        page.locator("#custom-body [data-field='model']").nth(2).select_option("oral")
        wait_calc(page)
        page.locator("#custom-body [data-field='days']").fill("10")
        wait_calc(page)
        page.select_option("#window-select", "auto")
        wait_calc(page)
        assert page.locator("#custom-body [data-field='model']").evaluate_all("els => els.map(e => e.value)") == ["EEn", "EEn", "oral"]
        assert page.locator("#custom-body [data-field='time']").evaluate_all("els => els.map(e => e.value)") == ["7", "7", "12"]
        assert page.locator("#custom-body .start-reading").all_text_contents() == ["starts day 14"]
        assert page.inner_text("#custom-body .frequency-reading") == "Twice every 12 hours"
        assert page.inner_text("#custom-body .dose-count-reading") == "= 20 doses total"
        assert "22 custom doses" in page.inner_text("#chart-subtitle")
        assert "0–50.5 days" in page.inner_text("#chart-subtitle")
        assert "22 scheduled doses" in page.locator("#regimen-table tbody tr").inner_text()

        # Sublingual route: exploratory low-confidence single-dose anchor plus
        # experimental repeated views; route notice and custom-row support.
        page.click("#tab-sublingual")
        page.wait_for_function("document.querySelector('#chart-title').textContent.includes('Sublingual 1 mg single dose')")
        wait_calc(page)
        assert page.get_attribute("body", "data-active-tab") == "sublingual"
        assert page.locator("#repeated-body tr[data-index]").count() == 0
        assert page.input_value("#custom-body [data-field='model']") == "sublingual"
        assert page.input_value("#custom-body [data-field='timeUnit']") == "hours"
        assert page.inner_text("#metric-peak") == "144.0 pg/mL"
        assert page.inner_text("#metric-average") == "18.7 pg/mL"
        assert page.locator('#route-notice [data-route-notice="sublingual"]').is_visible()
        assert "LOW CONFIDENCE" in page.inner_text('#route-notice [data-route-notice="sublingual"]')
        page.select_option("#preset-select", "sl_1mg_q24")
        page.wait_for_function("document.querySelector('#chart-title').textContent.includes('Sublingual 1 mg every 24 h')")
        wait_calc(page)
        assert page.input_value("#repeated-body [data-field='model']") == "sublingual"
        assert page.input_value("#repeated-body [data-field='every']") == "24"
        assert page.input_value("#repeated-body [data-field='everyUnit']") == "hours"
        assert page.inner_text("#metric-peak") == "144.0 pg/mL"
        assert page.inner_text("#metric-average") == "18.7 pg/mL"
        assert "SUBLINGUAL IS EXPLORATORY LOW CONFIDENCE" in (page.text_content("#method-warnings") or "")
        # Custom sublingual rows work like other non-injection rows.
        page.click("#add-custom-button")
        wait_calc(page)
        assert page.input_value("#custom-body [data-field='model']") == "sublingual"
        assert page.input_value("#custom-body [data-field='timeUnit']") == "hours"

        # Original old preset collection is normalized from the old formats.
        page.click("#tab-legacy")
        page.wait_for_function("document.querySelector('#chart-title').textContent.includes('Ester monotherapies comparison')")
        wait_calc(page)
        assert page.get_attribute("body", "data-active-tab") == "legacy"
        assert "is-split" in page.get_attribute("#dose-editors", "class")
        assert page.evaluate("getComputedStyle(document.getElementById('preset-panel')).display") == "none"
        left = page.locator("#repeated-heading").bounding_box()
        right = page.locator("#custom-heading").bounding_box()
        assert right["x"] > left["x"] and abs(right["y"] - left["y"]) < 2
        assert page.evaluate("[...document.querySelectorAll('.dose-editors .table-scroll')].every(e => e.scrollWidth <= e.clientWidth)")
        assert page.input_value("#preset-select") == "ester-monotherapies"
        assert page.locator(".metric-series").count() == 6
        assert page.input_value("#repeated-body [data-field='model']") == "EV"
        assert page.locator("#preset-select option").count() == 48
        assert page.locator("#preset-select option:disabled").count() == 1
        # old v2 patch monotherapy -> two steady patch curves with wide bands
        page.select_option("#preset-select", "patch-monotherapy")
        page.wait_for_function("document.querySelector('#chart-title').textContent.includes('Patch monotherapies')")
        wait_calc(page)
        assert page.locator(".metric-series").count() == 2
        assert page.evaluate("Chart.getChart('chart-canvas').data.datasets.filter(d => d.role === 'line').length") == 2
        # old loading schedule -> steady-state baseline + finite custom curve
        page.select_option("#preset-select", "een-monotherapy-loadingdose")
        page.wait_for_function("document.querySelector('#chart-title').textContent.includes('EEn mono with 8mg')")
        wait_calc(page)
        assert page.locator(".metric-series").count() == 2
        assert page.locator("#custom-body tr[data-index]").count() == 6
        # old menstrual-cycle timed schedule shows the Chart.js overlay
        page.select_option("#preset-select", "mimic-menstrual-cycle-eveen")
        page.wait_for_function("document.querySelector('#chart-title').textContent.includes('Mimic menstrual cycle (EV/EEn)')")
        wait_calc(page)
        assert page.is_checked("#menstrual-toggle") is True
        assert "menstrualLine" in page.evaluate("Chart.getChart('chart-canvas').data.datasets.map(d => d.role)")
        # old washout preset is normalized into the same absolute-day custom table
        page.select_option("#preset-select", "washout-switch-ec")
        page.wait_for_function("document.querySelector('#chart-title').textContent.includes('EV → EC switch')")
        wait_calc(page)
        assert page.locator(".metric-series").count() == 1
        assert page.input_value("#custom-mode") == "absolute"
        assert "345.0 days" in page.inner_text("#chart-subtitle")
        # every enabled legacy preset loads and computes through the v2 engine
        ids = page.locator("#preset-buttons [data-preset]:not([disabled])").evaluate_all("els => els.map(b => b.dataset.preset)")
        assert len(ids) == 30, len(ids)
        for preset_id in ids:
            page.select_option("#preset-select", preset_id)
            wait_calc(page)
            assert page.input_value("#preset-select") == preset_id
            assert page.locator(".metric-series").count() >= 1, preset_id
        # Four-route Superimposition: all four routes on one shared time axis.
        page.select_option("#preset-select", "superimposition-four-routes")
        page.wait_for_function("document.querySelector('#chart-title').textContent.includes('Four routes on one axis')")
        wait_calc(page)
        assert page.locator("#repeated-body tr[data-index]").count() == 5
        assert page.locator(".metric-series").count() == 5
        assert page.evaluate("Chart.getChart('chart-canvas').data.datasets.filter(d => d.role === 'line').length") == 5
        notice_routes = page.locator("#route-notice [data-route-notice]").evaluate_all("els => els.map(e => e.dataset.routeNotice)")
        assert {"injection", "gel", "patch", "oral", "sublingual"}.issubset(set(notice_routes))
        assert "EXPLORATORY LOW CONFIDENCE" in page.inner_text('#route-notice [data-route-notice="sublingual"]')
        # disabled original joke is preserved as disabled option/card
        assert page.locator("#preset-select option:disabled").count() == 1
        assert page.locator("#preset-buttons [data-preset]:disabled").count() == 1

        # Mixed steady-state + finite schedule previously had different grid
        # lengths. All plotted datasets must now share one grid, and hovering
        # must draw a cursor line + aligned intersection markers with exact
        # interpolated tooltip values for every visible line.
        page.select_option("#preset-select", "ev-monotherapy-4")
        wait_calc(page)
        geom = page.evaluate("""() => {
          const c = Chart.getChart('chart-canvas');
          const box = c.canvas.getBoundingClientRect();
          const lines = c.data.datasets.filter(d => d.role === 'line');
          return {
            box: {x: box.x, y: box.y, w: box.width, h: box.height},
            area: c.chartArea,
            xPixel: c.scales.x.getPixelForValue(20),
            lengths: lines.map(d => d.data.length),
            xs: lines.map(d => [d.data[0].x, d.data[d.data.length - 1].x]),
            roles: c.data.datasets.map(d => d.role),
          };
        }""")
        assert len(geom["lengths"]) == 2
        assert len(set(geom["lengths"])) == 1, geom["lengths"]
        assert len(set(tuple(x) for x in geom["xs"])) == 1
        assert geom["roles"].count("line") == 2
        page.mouse.move(
            geom["box"]["x"] + geom["xPixel"],
            geom["box"]["y"] + geom["area"]["top"] + 100,
        )
        page.wait_for_timeout(250)
        hover = page.evaluate("""() => {
          const c = Chart.getChart('chart-canvas');
          return {
            x: c.$crosshairX, value: c.$crosshairValue,
            points: c.$crosshairPoints,
            title: c.tooltip.title,
            body: c.tooltip.body ? c.tooltip.body.map(b => b.lines) : [],
            yScale: raw => c.scales.y.getPixelForValue(raw),
          };
        }""")
        assert abs(hover["x"] - geom["xPixel"]) < 2
        assert abs(hover["value"] - 20) < 0.1
        assert len(hover["points"]) == 2
        for point in hover["points"]:
            assert abs(point["xPixel"] - hover["x"]) < 0.01
            assert abs(point["yPixel"] - page.evaluate("raw => Chart.getChart('chart-canvas').scales.y.getPixelForValue(raw)", point["raw"])) < 0.01
        assert hover["title"] and hover["title"][0].startswith("Day 20.0")
        flat_body = " | ".join(" ".join(lines) for lines in hover["body"])
        assert "EV im 3 mg q4 d: 222.4 pg/mL" in flat_body
        assert "custom course · 6 doses: 220.5 pg/mL" in flat_body
        assert "---" not in flat_body
        page.mouse.move(4, 4)
        page.wait_for_timeout(120)
        assert page.evaluate("Chart.getChart('chart-canvas').$crosshairX") is None
        assert page.evaluate("Chart.getChart('chart-canvas').$crosshairPoints.length") == 0

        page.click("#theme-toggle")
        assert page.evaluate("document.documentElement.dataset.theme") == "dark"
        page.click("#theme-toggle")
        page.click("#tab-injection")
        page.wait_for_function("document.querySelector('#chart-title').textContent.includes('EV 6 mg weekly')")
        wait_calc(page)
        assert page.get_attribute("body", "data-active-tab") == "injection"
        assert "is-split" not in page.get_attribute("#dose-editors", "class")
        assert page.evaluate("getComputedStyle(document.getElementById('preset-panel')).display") != "none"
        page.click("#reset-button")
        wait_calc(page)
        assert page.input_value("#preset-select") == "ev-6-weekly"

        page.set_viewport_size({"width": 390, "height": 844})
        page.wait_for_timeout(250)
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
        assert not errors, errors
        page.close()

        # Portable build contains everything and keeps the old table interface.
        single = browser.new_page(viewport={"width": 1280, "height": 1000})
        errs = []
        single.on("pageerror", lambda e: errs.append(str(e)))
        single.goto(SINGLE, wait_until="load")
        wait_ready(single)
        notice_text = " ".join(single.inner_text(".notice").split())
        assert "No output here has been independently or externally validated. Not a dosing tool and not a prediction of an individual's blood test." in notice_text
        assert "Sublingual estradiol is an exploratory low-confidence model anchored to one small single-dose study" in notice_text
        assert "Sublingual estradiol is not modelled" not in notice_text
        assert "Old presets" not in " ".join(single.inner_text(".route-tabs").split())
        assert "Superimposition" in single.inner_text("#tab-legacy")
        assert single.locator("script[src]").count() == 0
        assert single.locator('link[rel="stylesheet"]').count() == 0
        assert single.inner_text("#metric-peak") == "476.9 pg/mL"
        assert single.locator("#preset-select option").count() == 48
        assert single.locator("#repeated-body tr[data-index]").count() == 1
        single.click("#tab-oral")
        single.wait_for_function("document.querySelector('#chart-title').textContent.includes('Oral 4 mg/day')")
        wait_calc(single)
        assert single.locator("#repeated-body [data-field='everyUnit']").input_value() == "hours"
        single.click("#tab-legacy")
        single.wait_for_function("document.querySelector('#chart-title').textContent.includes('Ester monotherapies comparison')")
        wait_calc(single)
        assert single.locator(".metric-series").count() == 6

        # New UI provenance / validation notice assertions.
        legacy_cards = single.locator("#preset-buttons .preset-card")
        assert legacy_cards.count() == 31
        for i in range(legacy_cards.count()):
            assert "third-party model" in legacy_cards.nth(i).inner_text()
        assert single.locator("#route-notice [data-route-notice]").count() >= 1

        single.click("#tab-injection")
        single.wait_for_function("document.querySelector('#chart-title').textContent.includes('EV 6 mg weekly')")
        wait_calc(single)
        assert single.locator('#route-notice [data-route-notice="injection"]').is_visible()
        injection_notice = single.inner_text('#route-notice [data-route-notice="injection"]')
        assert "Third-party model (estrannaise.js snapshot), not refit in this project. Provenance unverified, low confidence." in injection_notice
        assert "PROVENANCE UNVERIFIED" in injection_notice
        injection_cards = single.locator("#preset-buttons .preset-card")
        assert injection_cards.count() == 3
        for i in range(injection_cards.count()):
            assert "third-party model" in injection_cards.nth(i).inner_text()

        single.click("#tab-transdermal")
        single.wait_for_function("document.querySelector('#chart-title').textContent.includes('Gel 1 pump daily')")
        wait_calc(single)
        assert single.locator('#route-notice [data-route-notice="gel"]').is_visible()
        gel_notice = single.inner_text('#route-notice [data-route-notice="gel"]')
        assert "Fitted in this project to published summary statistics. Low confidence." in gel_notice
        assert "LOW CONFIDENCE: gel is an exploratory 3-compartment fit" in gel_notice
        transdermal_cards = single.locator("#preset-buttons .preset-card")
        assert transdermal_cards.count() == 6
        gel_count = 0
        for i in range(transdermal_cards.count()):
            card = transdermal_cards.nth(i)
            card_text = card.inner_text()
            if card.get_attribute("data-preset").startswith("gel_"):
                gel_count += 1
                assert "fitted here" in card_text
                assert "third-party model" not in card_text
            else:
                assert "third-party model" in card_text
                assert "fitted here" not in card_text
        assert gel_count == 2

        single.select_option("#preset-select", "patch_tw_50")
        single.wait_for_function("document.querySelector('#chart-title').textContent.includes('Patch twice weekly')")
        wait_calc(single)
        assert single.locator('#route-notice [data-route-notice="patch"]').is_visible()
        patch_notice = single.inner_text('#route-notice [data-route-notice="patch"]')
        assert "Third-party model (estrannaise.js snapshot), not refit in this project. Provenance incomplete; post-removal behaviour is unvalidated." in patch_notice
        assert "patch models are the estrannaise.js fits" in patch_notice

        single.click("#tab-oral")
        single.wait_for_function("document.querySelector('#chart-title').textContent.includes('Oral 4 mg/day')")
        wait_calc(single)
        assert single.locator('#route-notice [data-route-notice="oral"]').is_visible()
        oral_notice = single.inner_text('#route-notice [data-route-notice="oral"]')
        assert "Fitted in this project to 33 published summary observations. Bands reflect uncertainty of that fit, not between-person variability." in oral_notice
        assert "fitted to published summary statistics (33 observations)" in oral_notice
        oral_cards = single.locator("#preset-buttons .preset-card")
        assert oral_cards.count() == 3
        for i in range(oral_cards.count()):
            assert "fitted here" in oral_cards.nth(i).inner_text()
            assert "third-party model" not in oral_cards.nth(i).inner_text()

        assert not errs, errs
        browser.close()
    print("PASS: table UI, everyday hours, mixed custom rows, sublingual route, all 30 enabled Superimposition-group presets, four-route superimposition, standalone build")


if __name__ == "__main__":
    main()
