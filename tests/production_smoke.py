"""Play through the production board in the packaged offline game.

Run python3 scripts/package.py, then python3 tests/production_smoke.py.
The v9 fixture was exported from the unmodified browser game in tag v9.0.0
(2abdd89b8). Its Railhead already has two trucks carrying costed county goods.
"""
import json
import os
import shutil
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from workspace_browser import remember_map, visible_world

ROOT = Path(__file__).resolve().parents[1]
GAME = "https://fieldwork.test/offline?scenario=cooperative"
BOARD = "#industry/0/schedule"
SLOT = "fieldwork-clover-creek-v1-cooperative"
LEGACY = ROOT / "tests" / "fixtures" / "district-freight-v9.json"


def saved(page):
    return page.evaluate("(slot) => JSON.parse(localStorage.getItem(slot))", SLOT)


def region(state):
    return state["industry"]["regions"][0]


def report(page):
    # Ask the read-only domain view to label the JSON saved by actual controls.
    return page.evaluate("""slot => {
        const s=JSON.parse(localStorage.getItem(slot));
        return FactorySim.production.view(s, 0);
    }""", SLOT)


def export(frame):
    frame.get_by_role("button", name="Game settings", exact=True).click()
    page = frame.page if hasattr(frame, "page") else frame
    with page.expect_download() as downloaded:
        frame.get_by_role("button", name="Export save", exact=True).click()
    payload = downloaded.value.path().read_bytes()
    frame.get_by_role("button", name="Close dialog", exact=True).click()
    return payload


def restore(frame, payload, filename):
    frame.get_by_role("button", name="Game settings", exact=True).click()
    frame.locator("#save-import").set_input_files({
        "name": filename, "mimeType": "application/json", "buffer": payload,
    })
    frame.get_by_text("Save imported. Welcome back to your farm.", exact=True).wait_for()
    frame.get_by_role("button", name="Close dialog", exact=True).click()


def section(frame, key):
    frame.locator(f'#industry-page [data-board-section="{key}"]').click()


def switch_clock(page, running):
    if running:
        page.locator('#shift-strip [data-speed="4"]').click()
    elif not saved(page)["settings"]["paused"]:
        page.locator('#shift-strip [data-do="pause"]').click()


def booking_id(view, offer):
    matches = [row["id"] for row in view["active"] if row["offerId"] == offer]
    assert len(matches) == 1, (offer, view["active"])
    return matches[0]


def stamp(state):
    # The procurement forecast can read from any part of the simulation.
    # Saving a UI panel can update its wall time without changing the campaign.
    return {key: value for key, value in state.items() if key != "saveTime"}


def credits_for(page, receipt):
    return [t for t in saved(page)["transactions"]
            if t["amount"] == receipt["paid"] and receipt["name"] in t["why"]
            and abs(t["at"] - receipt["settledAt"]) < 2]


def wait_receipt(page, booking, limit=600):
    switch_clock(page, True)
    for _ in range(limit // 8):
        page.clock.run_for(2000)
        paid = [r for r in region(saved(page))["production"]["receipts"] if r["id"] == booking]
        if paid:
            switch_clock(page, False)
            assert len(paid) == 1 and paid[0]["paid"] > 0
            receipt = paid[0]
            credits = credits_for(page, receipt)
            assert len(credits) == 1, (receipt, credits)
            return receipt
    raise AssertionError(f"Railhead did not pay booking {booking} after {limit} simulation seconds: {report(page)}")


def campaign(page):
    page.goto(GAME + BOARD)
    remember_map(page)
    switch_clock(page, False)
    section(page, "orders")
    initial = stamp(saved(page))
    page.locator('[data-board-offer="mill-rush"]').click()
    estimate = page.locator("[data-board-forecast]")
    expect(estimate).to_have_attribute("aria-busy", "false", timeout=30000)
    picker = estimate.get_by_role("combobox", name="Forecast sourcing", exact=True)
    picker.focus()
    for key, value in [("ArrowDown", "grow"), ("ArrowDown", "buy"), ("ArrowUp", "grow"), ("ArrowUp", "balanced")]:
        page.keyboard.press(key)
        expect(picker).to_be_focused()
        expect(picker).to_have_value(value)
    page.locator("[data-board-compare]").click()
    expect(estimate).to_have_attribute("aria-busy", "false", timeout=30000)
    sources = estimate.locator("[data-source-plan]")
    assert set(sources.evaluate_all("rows => rows.map(e=>e.dataset.sourcePlan)")) == {"grow", "buy", "balanced"}
    assert all("margin" in text and "Calculating" not in text for text in sources.all_inner_texts())
    assert {s.get_attribute("data-stage") for s in estimate.locator("[data-stage]").all()} == {
        "field", "supply", "production", "dock", "delivery",
    }
    assert stamp(saved(page)) == initial, "A what-if estimate changed the paused operating farm"

    for offer in ["mill-rush", "bakers-cart"]:
        page.locator(f'[data-board-offer="{offer}"]').click()
        page.locator("[data-board-book]").click()
    view = report(page)
    rush, bread = (booking_id(view, key) for key in ("mill-rush", "bakers-cart"))
    assert len({r["id"] for r in view["active"]}) == 3
    page.locator(f'[data-board-order="{rush}"]').click()
    unpromoted = stamp(saved(page))
    page.locator("[data-board-compare]").click()
    expect(estimate).to_have_attribute("aria-busy", "false", timeout=30000)
    comparison = estimate.locator("[data-board-impact]")
    assert set(comparison.evaluate_all("rows => rows.map(e=>Number(e.dataset.boardImpact))")) == {
        row["id"] for row in view["active"]
    }
    assert all("Calculating" not in text for text in comparison.all_inner_texts())
    assert stamp(saved(page)) == unpromoted, "Comparing priority reordered live work"
    page.locator(f'[data-board-promote="{rush}"]').click()
    assert region(saved(page))["production"]["priority"][0] == rush

    section(page, "lines")
    recipe = page.locator('[data-board-batch-recipe="mill"]')
    add = page.locator('[data-board-batch-add="mill"]')
    recipe.select_option("flour")
    add.click()
    recipe.select_option("oatmeal")
    add.click()
    jobs = region(saved(page))["production"]["queues"]["mill"]
    flour, oats = jobs[-2:]
    assert (flour["recipe"], oats["recipe"]) == ("flour", "oatmeal")
    page.locator(f'[data-board-batch-move="{oats["id"]}"][data-direction="up"]').click()
    assert region(saved(page))["production"]["queues"]["mill"][-2]["id"] == oats["id"]
    page.locator(f'[data-board-batch-cancel="{oats["id"]}"]').click()
    assert all(j["id"] != oats["id"] for j in region(saved(page))["production"]["queues"]["mill"])
    section(page, "yard")
    pre = saved(page)
    page.locator('#industry-page [data-work=yardUpgrade][data-k=bay]').click()
    post = saved(page)
    assert post["cash"] == pre["cash"] - 180 and region(post)["yard"]["bays"] == region(pre)["yard"]["bays"] + 1
    bay = page.locator('[data-board-bay="2"]')
    bay.click()
    expect(bay).to_have_attribute("aria-pressed", "true")
    truck = page.locator("[data-board-truck]").first
    # Trucks appear as the real dispatcher prepares or receives freight.
    switch_clock(page, True)
    for _ in range(20):
        page.clock.run_for(500)
        if truck.count():
            break
    switch_clock(page, False)
    assert truck.count(), "No dispatch reached the loading yard during 40 simulation seconds"
    movement_id = truck.get_attribute("data-board-truck")
    truck.click()
    expect(truck).to_have_attribute("aria-pressed", "true")
    expect(page.get_by_text("Selected movement", exact=True).locator("..").locator("dd")).to_have_text(movement_id)
    visible_world(page)

    export_data = export(page)
    paused = json.loads(export_data)
    assert paused["settings"]["paused"]
    page.reload()
    assert region(saved(page))["production"] == region(paused)["production"]
    assert region(saved(page))["yard"] == region(paused)["yard"]
    page.evaluate("location.hash='ledger'")
    receipt = wait_receipt(page, rush)
    assert receipt["delivered"] == receipt["goods"]
    assert receipt["paid"] > 0 and receipt["settledAt"] >= paused["elapsed"]
    second = wait_receipt(page, bread)
    assert second["delivered"] == second["goods"] == {"bread": 4, "flour": 2}
    assert second["settledAt"] >= receipt["settledAt"]
    page.evaluate("location.hash='industry/0/schedule'")
    section(page, "history")
    expect(page.locator(f'[data-board-history] [data-settlement-id="{rush}"]')).to_be_visible()
    expect(page.locator(f'[data-board-history] [data-settlement-id="{bread}"]')).to_be_visible()
    return export_data


def migration(page):
    source = json.loads(LEGACY.read_bytes())
    assert "production" not in region(source) and "yard" not in region(source)
    restore(page, LEGACY.read_bytes(), LEGACY.name)
    imported = saved(page)
    old = region(source)
    district = region(imported)
    assert imported["cash"] == source["cash"] and imported["elapsed"] == source["elapsed"]
    assert old["delivered"] == district["delivered"] and old["orders"] == district["orders"]
    booking = district["production"]["primaryId"]
    original_loads = [t for t in old["freight"] if t["active"] and t["kind"] == "contract"]
    migrated_loads = [t for t in district["freight"] if t["kind"] == "contract"]
    keys = ("item", "qty", "time", "duration", "costBasis")
    manifest = lambda rows: sorted(tuple(t[k] for k in keys) for t in rows)
    assert len(original_loads) == 2 and manifest(original_loads) == manifest(migrated_loads)
    assert all(t["bookingId"] == booking for t in migrated_loads)
    page.reload()
    assert manifest(region(saved(page))["freight"]) == manifest(migrated_loads)
    page.evaluate("location.hash='ledger'")
    receipt = wait_receipt(page, booking)
    assert receipt["delivered"] == {"biscuits": 4, "cheese": 4}, receipt
    assert receipt["paid"] >= 1098, receipt
    page.reload()
    switch_clock(page, True)
    page.clock.run_for(4000)
    switch_clock(page, False)
    assert len(credits_for(page, receipt)) == 1
    duplicate_check = [r for r in region(saved(page))["production"]["receipts"] if r["id"] == booking]
    assert len(duplicate_check) == 1


def embedded(browser, document, payload):
    outer_url = "https://catalog.example.org/fieldwork"
    host = f"""<!doctype html><title>County games</title><h1>Fieldwork</h1>
        <iframe title="Fieldwork" width="640" height="360" src="{GAME}{BOARD}"
            sandbox="allow-scripts allow-same-origin allow-downloads"></iframe>
        <section style="height:1300px">More games</section>"""
    context = browser.new_context(viewport={"width": 1280, "height": 900}, accept_downloads=True)
    errors = []
    def serve(route):
        if route.request.url == outer_url:
            route.fulfill(content_type="text/html", body=host)
        elif route.request.url == GAME:
            route.fulfill(content_type="text/html", body=document)
        else:
            errors.append(route.request.url)
            route.abort()

    context.route("https://**/*", serve)
    page = context.new_page()
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.goto(outer_url)
    iframe = page.locator("iframe")
    frame = iframe.element_handle().content_frame()
    restore(frame, payload, "production-checkpoint.json")
    frame.evaluate("location.hash='industry/0/schedule'")
    remember_map(frame)
    for width, height in [(640, 360), (390, 600)]:
        iframe.evaluate("(el,[w,h]) => {el.width=w;el.height=h}", [width, height])
        frame.wait_for_function("([w,h])=>innerWidth===w && innerHeight===h", arg=[width, height])
        for tab in ["orders", "lines", "yard", "history"]:
            section(frame, tab)
            visible_world(frame)
        assert page.evaluate("scrollY") == 0
    data = json.loads(export(frame))
    original = json.loads(payload)
    assert region(data)["production"] == region(original)["production"]
    assert region(data)["yard"] == region(original)["yard"]
    assert not errors, errors
    context.close()


def main():
    document = (ROOT / "release" / "Fieldwork-offline.html").read_bytes()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=os.environ.get("FIELDWORK_CHROMIUM") or shutil.which("chromium"),
            args=["--disable-dev-shm-usage"],
        )
        context = browser.new_context(viewport={"width": 1280, "height": 800}, accept_downloads=True)
        errors = []
        def serve(route):
            if route.request.url == GAME:
                route.fulfill(content_type="text/html", body=document)
            else:
                errors.append(route.request.url)
                route.abort()
        context.route("https://**/*", serve)
        page = context.new_page()
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.clock.install()
        payload = campaign(page)
        migration(page)
        assert not errors, errors
        context.close()
        embedded(browser, document, payload)
        browser.close()
        print("Production forecasts, two new bookings, job priority, yard expansion, settlement, v9 freight migration and two embedded layouts passed.")


if __name__ == "__main__":
    main()
