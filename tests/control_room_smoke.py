"""Play the opening farm using two standing instructions and a single hand.

Build the offline edition with scripts/package.py first. Requires Playwright for
Python and Chromium. This exercises real time, persisted saves and the browser
controls, so allow a few minutes on a slow machine.
"""
import json
import os
from pathlib import Path
import shutil
import tempfile

from playwright.sync_api import sync_playwright
from workspace_browser import load_v7_starter, navigate, remember_map, visible_world


ROOT = Path(__file__).resolve().parents[1]
GAME = (ROOT / "release" / "Fieldwork-offline.html").read_bytes()
URL = "https://fieldwork.test/farm"
SLOT = "fieldwork-clover-creek-v1"


def state(page):
    return json.loads(page.evaluate("(key) => localStorage.getItem(key)", SLOT))


def wait_for_harvest(page, units):
    page.wait_for_function(
        "([key, units]) => { const s = JSON.parse(localStorage.getItem(key));"
        " return s?.completed >= 1 && s.harvested >= units; }",
        arg=[SLOT, units],
        timeout=200000,
    )


with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    browser = pw.chromium.launch(
        executable_path=os.environ.get("FIELDWORK_CHROMIUM") or shutil.which("chromium"),
        args=["--disable-dev-shm-usage"],
    )
    context = browser.new_context(viewport={"width": 1360, "height": 900}, accept_downloads=True)
    external, errors = [], []

    def respond(route):
        if route.request.url == URL:
            route.fulfill(content_type="text/html; charset=utf-8", body=GAME)
        else:
            external.append(route.request.url)
            route.abort()

    context.route("https://**/*", respond)
    page = context.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL)
    load_v7_starter(page)
    remember_map(page)
    desk = page.locator("#control-content")
    desk.get_by_role("button", name="Start field routine", exact=True).click()
    desk.get_by_role("button", name="Enable automatic dispatch", exact=True).click()
    page.locator('#shift-strip [data-speed="4"]').click()
    # 35 units exceeds the maximum first harvest on the unexpanded starter acre.
    # No further field, sales or worker actions are issued.
    wait_for_harvest(page, 35)
    page.locator('#shift-strip [data-do="pause"]').click()
    saved = state(page)
    assert saved["settings"]["paused"] and saved["levels"]["field"] == 1
    assert len(saved["crew"]["workers"]) == 1 and saved["completed"] == 1
    assert saved["shipped"] == 12 and len(saved["orderBook"]["history"]) == 1
    receipt = saved["orderBook"]["history"][0]
    assert receipt["paid"] == saved["sales"] and receipt["paid"] >= 185

    page.get_by_role("button", name="Game settings", exact=True).click()
    with page.expect_download() as transfer:
        page.get_by_role("button", name="Export save", exact=True).click()
    checkpoint = Path(tmp) / "routine.json"
    transfer.value.save_as(checkpoint)
    page.locator("#save-import").set_input_files(checkpoint)
    page.get_by_text("Save imported. Welcome back to your farm.", exact=True).wait_for()
    page.get_by_role("button", name="Close dialog", exact=True).click()
    restored = state(page)
    assert restored["settings"]["paused"] and restored["shiftPlan"] == saved["shiftPlan"]
    assert restored["harvested"] == saved["harvested"] and restored["cash"] == saved["cash"]

    for width, height in [(320, 740), (390, 844), (852, 393), (1100, 650), (1440, 900)]:
        page.set_viewport_size({"width": width, "height": height})
        for tab in ["plan", "supply", "company", "orders"]:
            navigate(page,tab)
            visible_world(page)
        assert page.locator("#world").is_visible()
    page.locator('#shift-strip [data-speed="4"]').click()
    wait_for_harvest(page, saved["harvested"] + 2)
    assert state(page)["sales"] == saved["sales"]
    assert not errors, errors
    assert not external, external
    browser.close()
    print("Hands-off wheat farming, bakery payment, continued harvest, save restore and five control-room layouts passed.")
