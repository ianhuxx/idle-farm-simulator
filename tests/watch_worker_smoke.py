"""Check the voluntary worker camera in the packaged game or a supplied index.html."""
import argparse
import math
import os
from pathlib import Path
import shutil
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def position(page):
    return page.evaluate("""() => {
        window.dispatchEvent(new Event("pagehide"));
        const state = JSON.parse(localStorage.getItem("fieldwork-clover-creek-v1"));
        const worker = state.crew.workers[0];
        const dock = FarmSim.dock.view(state);
        const entry = [...dock.slots, ...dock.queue].find(e => e?.actor === "worker" && e.id === worker.id);
        const [x, y] = entry?.point || [worker.x, worker.y];
        const f = FarmWorld.framing(document.getElementById("world"));
        const actor = f.project(x, y);
        return {x, y, left:f.left, top:f.top, scale:f.scale, u:actor.x/f.w, v:actor.y/f.h};
    }""")


def centered(snapshot):
    assert 0.36 <= snapshot["u"] <= 0.64, snapshot
    assert 0.33 <= snapshot["v"] <= 0.72, snapshot
    assert snapshot["scale"] * 10 >= 28, snapshot


def run(browser, entry, size, motion):
    context = browser.new_context(viewport=size, reduced_motion=motion)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def serve(route):
        requested = urlsplit(route.request.url).path.lstrip("/")
        file = entry if not requested else entry.parent / requested
        if file.is_file():
            route.fulfill(path=file)
        else:
            errors.append(requested)
            route.abort()

    context.route("https://farm.test/**", serve)
    page.goto("https://farm.test/")
    page.locator("[data-estate-name]").fill("Robin Hill")
    page.locator("[data-estate-action=found]").click()
    pause = page.locator("#shift-strip [data-do=pause]")
    pause.click()
    fleet = page.locator('#control-fleet [data-shift-actor=worker][data-shift-id="0"]')
    fleet.click()
    watch = page.locator('#control-inspector [data-watch-worker="0"]')
    expect(watch).to_have_attribute("aria-pressed", "false")
    wide = position(page)

    watch.focus()
    page.keyboard.press("Enter")
    expect(watch).to_have_attribute("aria-pressed", "true")
    stationary = position(page)
    centered(stationary)
    assert stationary["scale"] > wide["scale"], (wide, stationary)
    page.clock.install()
    page.clock.run_for(1000)
    assert stationary == position(page)

    for _ in range(6):
        pause.click()
        page.clock.run_for(1000)
        pause.click()
        moved = position(page)
        centered(moved)
        if math.hypot(moved["x"] - stationary["x"], moved["y"] - stationary["y"]) > 5:
            break
    else:
        raise AssertionError("The field hand did not change position")
    assert abs(moved["left"] - stationary["left"]) + abs(moved["top"] - stationary["top"]) > 4

    page.locator("#mapcard [data-do=fit]").click()
    expect(watch).to_have_attribute("aria-pressed", "false")
    assert math.isclose(position(page)["scale"], wide["scale"], rel_tol=0.02)
    watch.click()
    page.locator("#camera").click()
    expect(watch).to_have_attribute("aria-pressed", "false")
    assert math.isclose(position(page)["scale"], wide["scale"], rel_tol=0.02)
    assert not errors, errors
    print(f'{size["width"]}×{size["height"]}, {motion}: tracked a moving worker and returned to estate framing.')
    context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("entry", nargs="?", type=Path,
                        default=Path(__file__).resolve().parents[1] / "release/Fieldwork-offline.html")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.environ.get("FIELDWORK_CHROMIUM") or shutil.which("chromium"),
            args=["--disable-dev-shm-usage"],
        )
        run(browser, args.entry.resolve(), {"width": 1100, "height": 650}, "no-preference")
        run(browser, args.entry.resolve(), {"width": 390, "height": 844}, "reduce")
        browser.close()
