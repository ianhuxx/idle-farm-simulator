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
from workspace_browser import load_v7_starter, navigate, remember_map, visible_world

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
    load_v7_starter(page)
    remember_map(page)
    button = lambda name: page.get_by_role("button", name=name, exact=True)
    dock = page.locator("#workspace-dock")
    button("Field guide").click()
    button("Replay field notes").click()
    assert page.get_by_text("Plant the first acre",exact=True).is_visible()
    button("Next").click()
    button("Skip").click()
    assert not page.locator("#dialog").is_visible()
    page.locator('[data-do="zoomin"]').click()
    button("Fit farm").click()
    assert page.locator("#zoom").inner_text() == "100%"
    camera = page.locator("#camera")
    starting_label = camera.inner_text()
    camera.click()
    assert camera.inner_text() != starting_label
    camera.click()
    navigate(page, "staff")
    page.locator(".purchase").filter(has_text="Hire grower").get_by_role("button").click()
    visible_world(page)
    page.locator("#pins [data-facility=field]").click()
    page.locator("#control-inspector").get_by_role("button",name="Sow wheat",exact=True).click()
    assert page.get_by_role("progressbar",name="Plowing order",exact=True).is_visible()
    page.locator('#shift-strip [data-speed="4"]').click()
    page.wait_for_function("""Number(document.querySelector('[aria-label="Sowing order"]')?.getAttribute('aria-valuenow')) > 0""", timeout=30000)
    button("Pause simulation").click()
    assert "June" in page.locator("#control-fleet").inner_text()
    button("Game settings").click()
    with page.expect_download() as download:
        button("Export save").click()
    save_file = Path(tmp, "farm.json")
    download.value.save_as(save_file)
    saved = json.loads(save_file.read_text())
    assert saved["cash"] == 1065 and len(saved["crew"]["workers"])==2
    assert saved["crew"]["plots"][0]["order"]["done"] in range(1,12)
    assert saved["settings"]["paused"]
    button("Start a new farm").click()
    button("Start new farm").click()
    assert page.locator("#cash").inner_text() == "$1,250"
    button("Game settings").click()
    page.locator("#save-import").set_input_files(save_file)
    page.get_by_text("Save imported. Welcome back to your farm.", exact=True).wait_for()
    button("Close dialog").click()
    assert page.locator("#cash").inner_text() == "$1,065"
    assert button("Resume simulation").is_visible()
    page.locator("#pins [data-facility=field]").click()
    assert page.get_by_role("progressbar",name="Sowing order",exact=True).is_visible()
    assert "June" in page.locator("#control-fleet").inner_text()
    assert not page.locator("#dialog").is_visible()
    for width, height in [(390, 844), (852, 393), (768, 1024), (1024, 768), (1440, 900)]:
        page.set_viewport_size({"width": width, "height": height})
        for route in ["farm", "industry", "market", "ledger"]:
            navigate(page, route)
            visible_world(page)
        navigate(page, "farm")
        map_box=page.locator("#world").bounding_box()
        assert map_box["width"] >= 150 and map_box["height"] >= 100
    navigate(page, "roads")
    page.get_by_role("heading",name="Estate survey").wait_for()
    button("Build Barn cut-through · $130").click()
    button("Close this road").click()
    button("Reopen this road").click()
    page.get_by_label("Road section",exact=True).select_option("cut")
    page.get_by_role("button",name="Lay gravel",exact=False).click()
    dock.locator('[data-plan="surveyTab"][data-v="land"]').click()
    page.get_by_label("Field access",exact=True).select_option("north")
    button("Buy West Acre · $175").click()
    button("Extend to 20 tiles · $95").click()
    page.get_by_text("5 × 4 · 20 tiles",exact=True).wait_for()
    dock.locator('[data-plan="surveyTab"][data-v="roads"]').click()
    button("Traffic").click()
    navigate(page,"flow")
    page.get_by_role("heading",name="Material flow").wait_for()
    button("3 min").click()
    dock.locator('[data-plan="flowTab"][data-v="compare"]').click()
    assert page.get_by_role("heading",name="Shift comparison").is_visible()
    farm_cash=page.locator("#cash").inner_text()
    for width,height in [(390,844),(852,393),(1280,800)]:
        page.set_viewport_size({"width":width,"height":height})
        for route in ["roads","flow"]:
            navigate(page,route)
            visible_world(page)
    navigate(page,"farm")
    navigate(page,"industry")
    button("Play industrial scenario").click()
    page.get_by_role("heading", name="Shift report", exact=True).wait_for()
    assert page.locator("#factory-world").is_visible()
    button("Head office").click()
    page.get_by_role("heading", name="Company headquarters", exact=True).wait_for()
    quality = page.locator(".dept").filter(has=page.get_by_role("heading", name="Quality laboratory", exact=True))
    quality.get_by_role("button", name="Hire · $220", exact=True).click()
    assert quality.get_by_text("STAFF 1 / 2", exact=True).is_visible()
    button("Freight desk").click()
    page.get_by_label("Cargo", exact=True).select_option("milk")
    button("Sign grower agreement · $45").click()
    page.get_by_text("Grower agreement active through", exact=False).wait_for()
    button("Buy grower load").click()
    dock.get_by_role("button",name="Flow report",exact=True).click()
    assert page.get_by_role("heading", name="Line diagnostics").is_visible()
    button("District map").click()
    page.locator("[data-plant=depot].facility-card").click()
    assert page.get_by_role("heading", name="Freight depot", exact=True).is_visible()
    button("Install cold room · $280").click()
    visible_world(page)
    page.locator("#dock-back").click()
    for width in [360, 390, 768, 1024, 1440]:
        page.set_viewport_size({"width": width, "height": 900})
        for view in ["District map", "Freight desk", "Head office", "Flow report"]:
            dock.get_by_role("button",name=view,exact=True).click()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, view)
    button("Game settings").click()
    with page.expect_download() as download:
        button("Export save").click()
    industrial_save = Path(tmp,"cooperative.json")
    download.value.save_as(industrial_save)
    original=json.loads(industrial_save.read_text())
    assert original["industry"]["offices"]["quality"]==1
    page.locator("#save-import").set_input_files(industrial_save)
    page.get_by_text("Save imported. Welcome back to your farm.", exact=True).wait_for()
    button("Switch to homestead").click()
    assert page.locator("#cash").inner_text() == farm_cash
    button("Game settings").click()
    # Saves exported by the tagged releases, including a cart and a partly filled basket.
    for filename in ["hand-tools-v1.json", "cooperative-v2.json", "oat-planting-v5.json", "cooperative-v4.json", "bakery-in-transit-v3.json"]:
        fixture = ROOT / "tests" / "fixtures" / filename
        original = json.loads(fixture.read_text())
        page.locator("#save-import").set_input_files(fixture)
        page.get_by_text("Save imported. Welcome back to your farm.", exact=True).wait_for()
        assert page.locator("#cash").inner_text() == "$" + f"{original['cash']:,}"
        button("Close dialog").click()
        button("Game settings").click()
    button("Close dialog").click()
    navigate(page,"orders")
    page.get_by_role("heading", name="Order journey").wait_for()
    dock.locator('[data-desk="section"][data-ref="dispatch"]').click()
    page.get_by_label("Dispatch policy").select_option("minimum")
    page.get_by_label("Minimum load").select_option("3")
    page.get_by_label("Dispatch policy").select_option("available")
    dock.locator('[data-desk="section"][data-ref="coverage"]').click()
    page.locator('#order-desk [data-desk="stage"][data-ref="transit"]').click()
    follow = page.locator('#order-desk [data-desk="focus-trip"]')
    follow.first.click()
    assert page.locator("#map-follow").is_visible()
    assert "L-" in page.locator("#map-follow").inner_text()
    button("Back to order").click()
    dock.locator('[data-desk="section"][data-ref="dispatch"]').click()
    assert page.get_by_label("Dispatch policy").input_value() == "available"
    button("Game settings").click()
    with page.expect_download() as download:
        button("Export save").click()
    in_transit = Path(tmp, "in-transit.json")
    download.value.save_as(in_transit)
    checkpoint = json.loads(in_transit.read_text())
    assert checkpoint["orderBook"]["active"]["policy"] == "available"
    assert checkpoint["contract"]["delivered"]["wheat"] == 4
    page.locator("#save-import").set_input_files(in_transit)
    page.get_by_text("Save imported. Welcome back to your farm.", exact=True).wait_for()
    button("Close dialog").click()
    for width,height in [(320,740),(390,844),(852,393),(1440,900)]:
        page.set_viewport_size({"width":width,"height":height})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width,"Orders")
    navigate(page,"farm")
    page.locator('#shift-strip [data-speed="4"]').click()
    navigate(page,"orders")
    page.get_by_label("Order book").wait_for(timeout=35000)
    page.get_by_label("Order book").select_option("F-0001")
    page.get_by_role("heading",name="Delivery receipt").wait_for()
    assert page.get_by_text("$213 paid", exact=True).is_visible()
    navigate(page,"ledger")
    page.get_by_role("heading",name="Income statement").wait_for()
    dock.locator('[data-cost-report="products"]').click()
    assert page.get_by_role("heading",name="Realized contribution by product").is_visible()
    button("Game settings").click()
    with page.expect_download() as download:
        button("Export save").click()
    settled = Path(tmp, "settled.json")
    download.value.save_as(settled)
    paid = json.loads(settled.read_text())
    assert paid["completed"] == 1 and paid["sales"] == 213 and paid["cash"] == 1463
    assert paid["shipped"] == 12
    page.locator("#save-import").set_input_files(settled)
    page.get_by_text("Save imported. Welcome back to your farm.", exact=True).wait_for()
    button("Close dialog").click()
    assert page.locator("#cash").inner_text() == "$1,463"
    assert not errors, errors
    assert not external, external
    print("Offline farm and factory actions, isolated scenarios, five real legacy release imports, order tracking, one-time settlement and responsive layouts passed with networking disabled.")
    browser.close()
