"""Exercise real industrial freight selection at compact map sizes."""
import argparse
import json
import os
import shutil
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
SAVE = "fieldwork-clover-creek-v1"


def run(browser, entry):
    context = browser.new_context(
        viewport={"width": 1100, "height": 650}, reduced_motion="reduce"
    )
    errors = []
    page = context.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))

    def serve(route):
        path = urlsplit(route.request.url).path.lstrip("/")
        file = entry.parent / path if path else entry
        if file.is_file():
            route.fulfill(path=file)
        else:
            route.fulfill(status=404)

    context.route("https://yard.test/**", serve)
    page.goto("https://yard.test/")
    page.wait_for_function("window.FactoryWorld && window.FactorySim")
    state = page.evaluate("""() => {
        const I=FactorySim, s=I.established(), d=s.industry.regions[0];
        for (const [key,on] of Object.entries(d.policies))
            if (on) I.action(s,0,"policy",key);
        I.action(s,0,"build","depot");
        I.action(s,0,"sale","wheat",12);
        I.action(s,0,"dispatchOrder",d.production.primaryId);
        for (const [item,qty] of [["milk",8],["eggs",4],["flour",3]])
            I.action(s,0,"sale",item,qty);
        I.tick(s,1.43);
        s.settings.paused=true;
        return s;
    }""")
    page.add_init_script(
        f"localStorage.setItem({json.dumps(SAVE)},{json.dumps(json.dumps(state))})"
    )
    page.goto("https://yard.test/?fixture=yard#industry/0/freight")
    canvas = page.locator("#factory-world")
    canvas.wait_for(state="visible")
    page.evaluate("""() => {
        const draw=FactoryWorld.draw;
        FactoryWorld.draw=(canvas,packet)=>{window.yardPacket=packet;draw(canvas,packet)};
    }""")
    page.wait_for_function("window.yardPacket?.yardFocus")
    packet = page.evaluate("""() => ({
        handling:yardPacket.yard.loads.filter(l=>l.phase==="loading").length,
        handled:yardPacket.yard.loads.find(l=>l.phase==="loading").handledUnits,
        queued:yardPacket.yard.queued,
        orders:yardPacket.yard.loads.filter(l=>l.bookingId!=null).map(l=>l.id),
        staged:yardPacket.yard.loads.filter(l=>l.phase==="staged").length,
    })""")
    assert packet["handling"] == 1 and packet["handled"] > 0, packet
    assert packet["queued"] == 2 and packet["staged"] == 2, packet

    def check_targets():
        return canvas.evaluate("""c => {
            const r=c.getBoundingClientRect(), a=FactoryWorld.yardAnchors(c), hits=[];
            for(const [group,kind] of [["trucks","truck"],["bays","bay"]]){
                for(const [id,p] of Object.entries(a[group])){
                    const hit=FactoryWorld.yardHit(c,r.x+p.x,r.y+p.y);
                    hits.push(!!hit && String(hit.id)===id && hit.kind===kind);
                }
            }
            return hits;
        }""")

    assert check_targets() == [True] * 6
    movement = packet["orders"][0]
    point = canvas.evaluate("(c,id)=>FactoryWorld.yardAnchors(c).trucks[id]", movement)
    canvas.click(position=point)
    page.wait_for_function("id=>window.yardPacket.focusTruck===id", arg=movement)
    page.locator('[data-work="zoomin"]').click()
    page.wait_for_function("yardPacket.zoom>1")
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_function("document.querySelector('#factory-world').clientWidth>300")
    assert check_targets() == [True] * 6
    bay = canvas.evaluate("c=>FactoryWorld.yardAnchors(c).bays[1]")
    canvas.click(position=bay)
    page.wait_for_function("window.yardPacket.focusBay===1")
    assert not errors, errors
    context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("entry", nargs="?", type=Path,
                        default=ROOT / "release/Fieldwork-offline.html")
    entry = parser.parse_args().entry.resolve()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.environ.get("FIELDWORK_CHROMIUM") or shutil.which("chromium"),
            args=["--disable-dev-shm-usage"],
        )
        run(browser, entry)
        browser.close()
    print("Compact yard: all five consignments and the bay select correctly on desktop and phone.")
