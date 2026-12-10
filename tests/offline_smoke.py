"""Optional browser check for the packaged offline document.

Run scripts/package.py first. Requires Playwright for Python and Chromium.
Set FIELDWORK_CHROMIUM to a Chromium executable when it is not on PATH.
"""
import json
import os
from pathlib import Path
import shutil
import tempfile
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
GAME = (ROOT / "release" / "Fieldwork-offline.html").read_text()
with sync_playwright() as playwright, tempfile.TemporaryDirectory() as tmp:
    browser = playwright.chromium.launch(
        executable_path=os.environ.get("FIELDWORK_CHROMIUM") or shutil.which("chromium"),
        args=["--disable-dev-shm-usage"],
    )
    ctx = browser.new_context(offline=True, viewport={"width": 1440, "height": 900}, accept_downloads=True)
    page = ctx.new_page()
    errors = []
    external = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("request", lambda req: external.append(req.url) if req.url.startswith(("https:", "http:")) else None)
    # An isolated document exercises embedded assets and storage-denied fallback.
    page.set_content(GAME, wait_until="load")
    button = lambda name: page.get_by_role("button", name=name, exact=True)
    button("Harvest ready").click()
    button("Hand harvest · 13 wheat").click()
    button("Sow wheat · free seed").click()
    button("Water crop").click()
    button("Use compost · 2").click()
    button("Upgrade · $370").click()
    assert page.get_by_text("Tractor · Level 2", exact=True).is_visible()
    button("Close dialog").click()
    button("Game settings").click()
    with page.expect_download() as download:
        button("Export save").click()
    save_file = Path(tmp, "farm.json")
    download.value.save_as(save_file)
    saved = json.loads(save_file.read_text())
    assert saved["levels"]["field"] == 2 and saved["cash"] == 880
    button("Start a new farm").click()
    button("Start new farm").click()
    assert page.get_by_text("$1,250", exact=True).is_visible()
    button("Game settings").click()
    page.locator("#save-import").set_input_files(save_file)
    page.get_by_text("Save imported. Welcome back to your farm.", exact=True).wait_for()
    button("Close dialog").click()
    assert page.get_by_text("$880", exact=True).is_visible()
    button("LV 2 Crop field Tractor").click()
    assert page.get_by_text("Tractor · Level 2", exact=True).is_visible()
    button("Close dialog").click()
    for width, height in [(390, 844), (768, 1024), (1024, 768), (1440, 900)]:
        page.set_viewport_size({"width": width, "height": height})
        for view in ["Farmstead", "Market", "Ledger"]:
            button(view).click()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, view)
        button("Farmstead").click()
        assert page.locator("#world").bounding_box()["height"] >= 280
    assert not errors, errors
    assert not external, external
    print("Offline harvest, sow, water, compost, upgrade, export/import and four viewport sizes passed with networking disabled.")
    browser.close()
