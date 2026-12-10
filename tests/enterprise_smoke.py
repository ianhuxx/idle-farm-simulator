"""Exercise the packaged seed-to-market and livestock UI with networking disabled.

Run scripts/package.py first. Requires Playwright for Python and Chromium.
Set FIELDWORK_CHROMIUM to use a Chromium executable outside PATH.
"""
import os
import re
import shutil
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from workspace_browser import load_v7_starter, navigate, remember_map, visible_world


RELEASE = Path(__file__).resolve().parents[1] / "release" / "Fieldwork-offline.html"


def check_farmstead(page):
    desk = page.locator("#agriculture-desk")
    clock = page.locator("#shift-strip")
    clock.get_by_role("button", name="Pause simulation").click()
    crop = desk.get_by_role("button", name="Oats, inspect seed", exact=True)
    crop.click()
    expect(desk.get_by_role("heading", name="Oats", exact=True)).to_be_visible()
    expect(desk.get_by_text("Willow Grain Exchange", exact=True)).to_be_visible()
    expect(desk.locator("[data-ag=seed] img")).to_have_count(8)
    desk.get_by_role("button", name="Use oats on Home Acre").click()
    desk.get_by_role("button", name="Sow oats · $7").click()
    cash = page.locator("#cash")
    expect(cash).to_have_text("$1,243")
    desk.get_by_role("button", name="Clover, inspect seed").click()
    desk.get_by_role("button", name="Use clover on Home Acre").click()
    expect(desk.get_by_text("Clover seed selected")).to_be_visible()
    # The paid oats order prepares the ground before sowing. Selecting
    # clover applies to the next planting, so the existing order keeps oats.
    expect(desk.get_by_text("Plowing", exact=False).first).to_be_visible()
    clock.locator('[data-speed="4"]').click()
    expect(desk.get_by_text("Sowing oats", exact=False)).to_be_visible(timeout=30000)
    clock.get_by_role("button", name="Pause simulation").click()

    desk.get_by_role("button", name="Livestock yards").click()
    desk.get_by_role("button", name=re.compile(r"^Build dairy pasture")).click()
    desk.get_by_role("button", name="Sheep, inspect livestock").click()
    desk.get_by_role("button", name="Stock 2 sheep · $150").click()
    expect(desk.get_by_text("2 sheep in yard")).to_be_visible()
    ration = desk.get_by_label("Next feeder fill")
    ration.select_option("forage")
    expect(desk.locator("[data-act=feed]")).to_be_disabled()
    ration.select_option("balanced")
    desk.get_by_role("button", name="Buy feed · $6").click()
    expect(cash).to_have_text("$922")

    for width, height in [(320, 740), (390, 844), (852, 393), (1280, 820)]:
        page.set_viewport_size({"width": width, "height": height})
        for name in ("Seed catalog", "Livestock yards"):
            desk.get_by_role("button", name=name, exact=True).click()
            visible_world(page)
        expect(desk.get_by_role("heading", name="Sheep", exact=True)).to_be_visible()

    # Use the player clock and real dock/fleet. The buyer only enables the booking
    # after the player collects the wool and a cart finishes unloading at the barn.
    clock.locator('[data-speed="4"]').click()
    desk.get_by_role("button", name="Collect 2 wool").click(timeout=25_000)
    desk.get_by_role("button", name="Open market").click()
    buyer = page.locator(".buyer-card").filter(has_text="Willow Spinners")
    book = buyer.get_by_role("button", name=re.compile(r"^Book 2"))
    expect(book).to_be_enabled(timeout=20_000)
    proceeds = int(book.inner_text().split("$")[-1].replace(",", ""))
    book.click()
    expect(cash).to_have_text(f"${922 + proceeds:,}", timeout=20_000)
    navigate(page, "agriculture")
    desk.get_by_role("button", name="Seed catalog", exact=True).click()
    expect(desk.get_by_role("button", name="No bare tiles")).to_be_disabled(timeout=20_000)


def main():
    errors, external = [], []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.environ.get("FIELDWORK_CHROMIUM") or shutil.which("chromium"),
            args=["--disable-dev-shm-usage"],
        )
        page = browser.new_context(offline=True).new_page()
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.on("request", lambda req: external.append(req.url) if req.url.startswith(("http:", "https:")) else None)
        page.set_content(RELEASE.read_text(encoding="utf-8"), wait_until="load")
        load_v7_starter(page)
        remember_map(page)
        navigate(page, "agriculture")
        check_farmstead(page)
        assert not errors, errors
        assert not external, external
        browser.close()
    print("Offline crop selection, seed cost, stocking, feed, collection, buyer payment, and responsive layout passed.")


if __name__ == "__main__":
    main()
