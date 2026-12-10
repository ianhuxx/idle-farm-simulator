"""Open a named business, finance a deed and follow the first hands-off sale.

Build with python3 scripts/package.py. Runs the offline edition without a network.
"""
import json
import os
from pathlib import Path
import shutil

from playwright.sync_api import expect, sync_playwright

from workspace_browser import remember_map, visible_world


ROOT = Path(__file__).resolve().parents[1]
URL = "https://fieldwork.test/business"
SAVE = "fieldwork-clover-creek-v1"


def saved(page):
    return json.loads(page.evaluate("(slot) => localStorage.getItem(slot)", SAVE))


def resume_v8_order(page):
    # Unedited v8.0.0 export (5366c670): financed oats with Robin walking to
    # her second tile. The saved sow order has already paid for all twelve.
    fixture = ROOT / "tests/fixtures/financed-sowing-v8.json"
    original = json.loads(fixture.read_text())
    page.get_by_role("button", name="Game settings", exact=True).click()
    page.locator("#save-import").set_input_files(fixture)
    page.get_by_text("Save imported. Welcome back to your farm.", exact=True).wait_for()
    page.get_by_role("button", name="Close dialog", exact=True).click()

    state = saved(page)
    old_plot = original["crew"]["plots"][0]
    old_order = old_plot["order"]
    plot = state["crew"]["plots"][0]
    for key in ("task", "crop", "done", "total", "targets", "planId", "estateBuyer"):
        assert plot["order"][key] == old_order[key], key
    assert old_order["done"] == 1 and old_order["total"] == 12
    assert state["crew"]["workers"][0]["claim"] == original["crew"]["workers"][0]["claim"]
    assert state["shiftPlan"]["plots"][0]["routine"]["id"] == original["shiftPlan"]["plots"][0]["routine"]["id"]
    assert state["cash"] == original["cash"] and state["transactions"] == original["transactions"]
    assert state["estate"]["debt"] == 325 and state["estate"]["name"] == "Marshgate Farm"
    assert state["settings"]["paused"] and state["elapsed"] == original["elapsed"]
    assert [tile["phase"] for tile in plot["tiles"]] == [tile["phase"] for tile in old_plot["tiles"]]
    assert all(tile["plowed"] and not tile["fertilized"] for tile in plot["tiles"])
    assert state["agronomy"]["fertilizerDoses"] == state["agronomy"]["looseCompost"] == 0
    assert state["compost"] == original["compost"]

    # Advance normal UI frames until this exact order finishes. The active
    # v8 order must complete once, with the existing crop, payment, and buyer.
    page.clock.install()
    page.locator('#shift-strip [data-speed="4"]').click()
    saw_completion = False
    for _ in range(60):
        page.clock.run_for(1000)
        page.evaluate("window.dispatchEvent(new Event('pagehide'))")
        state = saved(page)
        for job in state["shiftPlan"]["history"]:
            if job["id"] == old_order["planId"] and not saw_completion:
                assert job["task"] == "sow" and job["done"] == 12 and job["total"] == 12
                assert state["cash"] == original["cash"]
                assert sum(row["amount"] for row in state["transactions"] if row["why"] == "oats seed") == -7
                saw_completion = True
        if state["estate"]["sold"].get("oats", {}).get("qty", 0) > 0:
            break
    assert saw_completion and state["estate"]["sold"]["oats"]["revenue"] > 0
    assert state["shiftPlan"]["plots"][0]["routine"]["id"] == original["shiftPlan"]["plots"][0]["routine"]["id"]
    print("Resumed the paid v8 sow order at tile two, finished all twelve, and received payment from its standing buyer.")


def run(browser):
    context = browser.new_context(viewport={"width": 1100, "height": 650}, offline=True)
    document = (ROOT / "release/Fieldwork-offline.html").read_bytes()
    failures = []

    def local_game(route):
        if route.request.url == URL:
            route.fulfill(content_type="text/html; charset=utf-8", body=document)
        else:
            failures.append(route.request.url)
            route.abort()

    context.route("http{,s}://**/*", local_game)
    page = context.new_page()
    page.on("pageerror", lambda error: failures.append(str(error)))
    page.goto(URL + "#ledger")
    remember_map(page)
    visible_world(page)
    hq = page.locator("#estate-desk")
    sign = hq.locator('[data-estate-action="found"]')
    expect(sign).to_be_disabled()
    blank = saved(page)
    assert blank["estate"]["status"] == "pending"
    assert not blank["crew"]["plots"] and not blank["crew"]["workers"]
    assert blank["elapsed"] == 0 and blank["cash"] == 1250

    hq.get_by_label("Farm name").fill("River Birch Farm")
    hq.locator('[data-estate-pick="crop"]').select_option("oats")
    hq.locator('[data-estate-pick="package"]').select_option("medium")
    hq.locator('[data-estate-pick="funding"]').select_option("loan")
    assert page.evaluate("document.querySelector('[data-estate-name]').value") == "River Birch Farm"
    sign.click()
    state = saved(page)
    assert state["estate"]["name"] == "River Birch Farm" and state["estate"]["debt"] == 490
    assert len(state["crew"]["plots"][0]["tiles"]) == 20
    expect(page.locator("#page-title")).to_contain_text("River Birch Farm")
    page.locator('#shift-strip [data-speed="4"]').click()
    # Leave every seed, tile, basket and outbound cart to the single farmhand.
    page.wait_for_function(
        "(k) => JSON.parse(localStorage.getItem(k)).estate.sold.oats?.qty >= 4",
        arg=SAVE, timeout=120000,
    )
    page.locator('#shift-strip [data-do="pause"]').click()
    state = saved(page)
    paid = state["estate"]["sold"]["oats"]
    assert paid["revenue"] > 0 and state["harvested"] >= paid["qty"]
    hq.locator('[data-estate-tab="capital"]').click()
    current = state["cash"]
    hq.locator('[data-act="estateRepay"][data-val="100"]').click()
    assert saved(page)["estate"]["debt"] == 390 and saved(page)["cash"] == current - 100
    hq.locator('[data-estate-tab="research"]').click()
    hq.locator('[data-act="estateUpgrade"][data-key="lights"]').click()
    assert saved(page)["estate"]["upgrades"]["lights"]
    hq.locator('[data-estate-tab="land"]').click()
    hq.locator('[data-estate-pick="package"]').select_option("small")
    hq.locator('[data-estate-pick="crop"]').select_option("peas")
    hq.locator('[data-estate-pick="funding"]').select_option("loan")
    hq.locator('[data-estate-action="expand"]').click()
    state = saved(page)
    assert len(state["crew"]["plots"]) == 2 and state["crew"]["roads"]["links"]["cut"]
    hq.locator('[data-estate-assign="crop"][data-field="1"]').select_option("barley")
    assert saved(page)["estate"]["assignments"]["1"]["crop"] == "barley"
    checkpoint = saved(page)
    page.reload()
    assert saved(page)["estate"] == checkpoint["estate"] and saved(page)["cash"] == checkpoint["cash"]
    resume_v8_order(page)
    assert not failures, failures
    print("Named financed holding, automatic oats harvest and payment, climate technology, loan repayment, adjoining parcel with access, crop reassignment and save recovery passed.")
    context.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.environ.get("FIELDWORK_CHROMIUM") or shutil.which("chromium"),
            args=["--disable-dev-shm-usage"],
        )
        run(browser)
        browser.close()
