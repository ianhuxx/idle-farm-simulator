"""Exercise field preparation, finite supplies and automatic delivery in Chromium."""
from pathlib import Path
import argparse
import os
import shutil
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from workspace_browser import navigate, remember_map, visible_world

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://fieldwork.test"
SAVE = "fieldwork-clover-creek-v1"


def saved(page):
    return page.evaluate("slot => JSON.parse(localStorage.getItem(slot))", SAVE)


def run(browser, entry):
    context = browser.new_context(viewport={"width": 1100, "height": 650}, offline=True)
    errors = []

    def local_game(route):
        path = urlsplit(route.request.url)
        file = entry if path.path in ("", "/") else entry.parent / path.path.lstrip("/")
        if path.netloc == "fieldwork.test" and file.is_file():
            route.fulfill(path=file)
        else:
            errors.append(route.request.url)
            route.abort()

    context.route("**/*", local_game)
    page = context.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(ORIGIN)
    remember_map(page)
    hq = page.locator("#estate-desk")
    hq.get_by_label("Farm name").fill("Furrow Brook")
    hq.locator("[data-estate-action=found]").click()
    clock = page.locator("#shift-strip")
    clock.locator("[data-do=pause]").click()
    opening = saved(page)
    assert opening["settings"]["paused"]

    # Choosing a recurring material never authorizes purchases.
    policy = hq.get_by_label("Automatic dressing for Home Acre")
    policy.select_option("fertilizer")
    balance = saved(page)["cash"]
    assert balance == opening["cash"]
    expect(hq.get_by_text("0 doses", exact=True).first).to_be_visible()
    buy = hq.get_by_role("button", name="Buy 1 bag · $12", exact=True)
    buy.focus()
    buy.press("Enter")
    current = saved(page)
    assert current["cash"] == balance - 12 and current["agronomy"]["fertilizerDoses"] == 12
    page.reload()
    remember_map(page)
    expect(policy).to_have_value("fertilizer")

    navigate(page, "agriculture")
    catalog = page.locator("#agriculture-desk")
    dry = catalog.get_by_text("Dry harvest without dressing", exact=True).locator("..").locator("dd")
    dressed = catalog.get_by_text("Dry harvest with all tiles dressed", exact=True).locator("..").locator("dd")
    assert int(dressed.inner_text().split()[0]) > int(dry.inner_text().split()[0])
    navigate(page, "estate")
    # The worker completes the preparation and dressing passes. The second
    # harvest must also finish after the purchased 12 doses have run out.
    clock.locator('[data-speed="4"]').click()
    page.wait_for_function(
        "slot => JSON.parse(localStorage.getItem(slot)).crew.plots[0].tiles.some(t=>t.plowed)",
        arg=SAVE, timeout=60_000,
    )
    page.wait_for_function(
        """slot => { const s=JSON.parse(localStorage.getItem(slot));
        return s.crew.plots[0].tiles.some(t=>t.fertilized==='fertilizer'); }""",
        arg=SAVE, timeout=160_000,
    )
    page.wait_for_function(
        """slot => { const s=JSON.parse(localStorage.getItem(slot));
        return s.shiftPlan.plots[0].routine.cycles >= 2 && s.estate.sold.wheat?.qty > 0; }""",
        arg=SAVE, timeout=180_000,
    )
    clock.locator("[data-do=pause]").click()
    current = saved(page)
    assert current["agronomy"]["fertilizerDoses"] == 0
    assert current["estate"]["sold"]["wheat"]["revenue"] > 0
    purchases = [row for row in current["transactions"] if row["why"].startswith("Fertilizer stock")]
    assert len(purchases) == 1 and purchases[0]["amount"] == -12

    # Fields have independent policies and every live tile is represented in Flow.
    hq.locator('[data-estate-tab="land"]').click()
    hq.locator('[data-estate-action="expand"]').click()
    fields = saved(page)["crew"]["plots"]
    assert len(fields) == 2
    expect(hq.get_by_label("Automatic dressing for West Acre")).to_have_value("off")
    hq.get_by_role("button", name="Find West Acre on map").click()
    inspector = page.locator("#control-inspector")
    inspector.get_by_role("button", name="Pause routine", exact=True).click()
    inspector.get_by_role("button", name="Plow bare soil", exact=True).click()
    assert saved(page)["crew"]["plots"][1]["order"]["task"] == "plow"
    expect(inspector.locator('[data-act="sow"]')).to_be_disabled()
    navigate(page, "flow")
    page.get_by_role("button", name="Field conditions", exact=True).click()
    report = page.locator(".field-report")
    for card, lot in zip(report.locator(".field-sample").all(), fields, strict=True):
        counts = [int(label.inner_text()) for label in card.locator(".soil-counts b").all()]
        expected = [
            sum(t["phase"] == "empty" and not t["plowed"] for t in lot["tiles"]),
            sum(t["phase"] == "empty" and t["plowed"] for t in lot["tiles"]),
            sum(t["phase"] == "growing" for t in lot["tiles"]),
            sum(t["phase"] == "ready" for t in lot["tiles"]),
        ]
        assert counts == expected
        expect(card.get_by_text("Standing yield at current care", exact=True)).to_be_visible()
    for width, height in [(640, 360), (390, 844)]:
        page.set_viewport_size({"width": width, "height": height})
        visible_world(page)
        navigate(page, "estate")
        expect(hq.get_by_label("Automatic dressing for Home Acre")).to_have_value("fertilizer")
        visible_world(page)
    assert not errors, errors
    context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", action="store_true", help="Test the editable source instead of the packaged offline HTML.")
    args = parser.parse_args()
    entry = ROOT / ("dist/index.html" if args.source else "release/Fieldwork-offline.html")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=os.environ.get("FIELDWORK_CHROMIUM") or shutil.which("chromium"),
            args=["--disable-dev-shm-usage"],
        )
        run(browser, entry)
        browser.close()
    print("Tillage, fertilizer purchase and use, repeat harvests, field reports and narrow layouts passed.")
