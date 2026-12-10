"""Exercise the shipped itch player in a separate site's fixed iframe.

Build with python scripts/package.py and run python tests/embed_smoke.py.
Use --source while developing to read the same resources directly from dist/.
Requires Playwright for Python and Chromium.
"""
import argparse
import html
import json
import mimetypes
import os
from pathlib import Path
import shutil
from urllib.parse import urlsplit
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://growers.example.test"
GAME = "https://fieldwork.example.net"
SIZES = [(640, 360), (800, 450), (960, 540), (1100, 650), (390, 600)]


def host_page(width, height):
    return f"""<!doctype html><html lang="en"><meta name="viewport" content="width=device-width">
    <title>Game collection</title><style>
    body {{ margin:0; font:16px system-ui; }} main {{ margin: 24px auto; width: min(1180px,98%); }}
    h1 {{ font-size: 24px; margin: 8px 0; }} iframe {{display:block;border:0;}}
    </style><main><a href="#games">Back to games</a><h1>Fieldwork</h1>
    <iframe title="Play Fieldwork" sandbox="allow-scripts allow-same-origin allow-downloads"
      src="{html.escape(GAME)}/index.html" width="{width}" height="{height}"></iframe>
    <section id="games"><h2>More from this creator</h2><p>Browse the rest of the collection.</p></section>
    <section><h2>Developer notes</h2>
    {"".join(f"<article><h3>Farm journal · {i}</h3><p>A new dispatch from the farm.</p></article>" for i in range(1, 12))}
    </section></main></html>"""


def dimensions(frame, width, height):
    data = frame.evaluate("""() => {
        const rect = e => { const {x,y,width,height} = e.getBoundingClientRect();
          return {x,y,width,height}; };
        const box = document.querySelector('#workspace-dock');
        const map = document.querySelector('#world');
        const r = rect(map), dock = rect(box);
        const onscreen = b => b.x >= -1 && b.y >= -1 &&
          b.x + b.width <= innerWidth + 1 && b.y + b.height <= innerHeight + 1;
        const point = (el,fx,fy) => {
          const b=rect(el), hit=document.elementFromPoint(b.x + b.width*fx,b.y + b.height*fy);
          return !!hit && (el === hit || el.contains(hit));
        };
        return {width:innerWidth,height:innerHeight,map:r,dock,
          box:onscreen(dock) && onscreen(r), mapHits:[[.22,.37],[.5,.5],[.78,.69]].filter(([a,b]) => point(map.closest('#mapscene'),a,b)).length,
          dockHit:point(box,.5,.48),full:!!document.fullscreenElement,
          scroll:[scrollX,scrollY,document.documentElement.scrollWidth,document.documentElement.scrollHeight]};
    }""")
    assert (data["width"], data["height"]) == (width, height), data
    assert data["box"] and data["mapHits"] >= 2 and data["dockHit"], data
    assert data["map"]["height"] >= 130 and data["map"]["width"] >= 180, data
    assert data["dock"]["height"] >= 120 and data["dock"]["width"] >= 180, data
    assert data["scroll"][:2] == [0, 0] and not data["full"], data
    assert data["scroll"][2] <= width + 1 and data["scroll"][3] <= height + 1, data
    return data


def framing(frame, tile_counts):
    frame.wait_for_function("""() => {
      const c=document.querySelector('#world'), f=window.FarmWorld?.framing?.(c);
      const anchors=window.FarmWorld?.anchors?.(c), rect=c.getBoundingClientRect();
      if(!f?.bounds || !f.project || !anchors?.hq || !anchors.field ||
          Math.abs(rect.width-f.w)>1 || Math.abs(rect.height-f.h)>1) return false;
      const {left,top,right,bottom}=f.bounds;
      const a=f.project(left,top),b=f.project(right,bottom);
      return f.scale>0 && a.x>=-1 && a.y>=-1 && b.x<=f.w+1 && b.y<=f.h+1;
    }""", timeout=4000)
    assert frame.locator("#zoom").inner_text().strip() == "100%"
    return frame.evaluate("""tiles => {
      const c=document.querySelector('#world'), f=FarmWorld.framing(c);
      const a=FarmWorld.anchors(c);
      const parcels=tiles.map((count,index) => Array.from({length:count}).every((_,i) => {
        const [x,y]=FarmSim.crew.geo.tile(index,i);
        return [[0,-4],[8,0],[0,4],[-8,0]].every(([dx,dy]) => {
          const p=f.project(x+dx,y+dy);
          return p.x>=-1 && p.y>=-1 && p.x<=f.w+1 && p.y<=f.h+1;
        });
      }));
      return {scale:f.scale,parcels,owned:[...Object.entries(a)].filter(([key])=>
        key==='hq'||key==='field'||/^plot-/.test(key)).map(([key,p])=>[key,p.x,p.y]),
        width:f.w,height:f.h};
    }""", tile_counts)


def assert_anchors(frame, tile_counts, *, reset=False):
    if reset:
        frame.get_by_role("button", name="Fit farm", exact=True).click()
    result = framing(frame, tile_counts)
    assert result["parcels"] and all(result["parcels"]), result
    keys = {row[0] for row in result["owned"]}
    assert {"hq", "field"}.issubset(keys), result
    for key, x, y in result["owned"]:
        assert -1 <= x <= result["width"] + 1 and -1 <= y <= result["height"] + 1, (key, result)
    return result


def navigate(frame, route):
    mobile = frame.locator("#workspace-view-controls [data-workspace-select]")
    if mobile.is_visible():
        mobile.select_option(route)
    else:
        frame.locator(f'#workspace-nav [data-workspace-route="{route}"]').click()


def exported_plots(frame):
    # Some third-party iframe policies deny localStorage. Exercise the supported
    # download path to verify the saved estate and its actual parcel sizes.
    frame.get_by_role("button", name="Game settings", exact=True).click()
    with frame.page.expect_download() as download:
        frame.get_by_role("button", name="Export save", exact=True).click()
    saved = json.loads(download.value.path().read_text())
    frame.get_by_role("button", name="Close dialog", exact=True).click()
    assert saved["estate"]["status"] == "founded" and saved["estate"]["name"] == "County Frame Farm"
    return [len(plot["tiles"]) for plot in saved["crew"]["plots"]]


def play_game(frame, width, height):
    frame.wait_for_selector("html.embedded-game #estate-desk", state="visible")
    dimensions(frame, width, height)
    frame.locator("#estate-desk [data-estate-name]").fill("County Frame Farm")
    frame.locator('#estate-desk [data-estate-action="found"]').click(timeout=6000)
    frame.wait_for_function("""() => document.body.dataset.estateStatus === 'founded' &&
      document.querySelector('#page-title').textContent === 'County Frame Farm'""", timeout=6000)
    tile_counts = exported_plots(frame)
    before = assert_anchors(frame, tile_counts)
    frame.locator('[data-do="zoomin"]').click()
    frame.wait_for_function(
        "(n) => FarmWorld.framing(document.querySelector('#world')).scale > n",
        arg=before["scale"],
    )
    frame.get_by_role("button", name="Fit farm", exact=True).click()
    frame.wait_for_function(
        "(n) => Math.abs(FarmWorld.framing(document.querySelector('#world')).scale - n) < 0.01",
        arg=before["scale"], timeout=4000,
    )
    assert_anchors(frame, tile_counts)
    navigate(frame, "ledger")
    frame.locator("[data-cost-report=stock]").click()
    dimensions(frame, width, height)


def check(pw, game_bytes):
    browser = pw.chromium.launch(
        executable_path=os.environ.get("FIELDWORK_CHROMIUM") or shutil.which("chromium"),
        args=["--disable-dev-shm-usage"],
    )
    for width, height in SIZES:
        context = browser.new_context(
            viewport={"width": 1440, "height": 960}, device_scale_factor=1.5,
        )
        errors = []

        def serve(route):
            url = urlsplit(route.request.url)
            if url.netloc == urlsplit(SITE).netloc:
                route.fulfill(content_type="text/html", body=host_page(width, height))
                return
            if url.netloc != urlsplit(GAME).netloc:
                errors.append(route.request.url)
                route.abort()
                return
            name = url.path.lstrip("/") or "index.html"
            try:
                data = game_bytes(name)
            except (KeyError, FileNotFoundError):
                errors.append("Missing " + name)
                route.fulfill(status=404, body="")
                return
            mime = mimetypes.guess_type(name)[0] or "application/octet-stream"
            route.fulfill(content_type=mime, body=data)

        context.route("https://**/*", serve)
        page = context.new_page()
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.goto(SITE + "/games/fieldwork")
        iframe = page.locator("iframe")
        frame = iframe.element_handle().content_frame()
        assert frame is not None
        play_game(frame, width, height)

        if (width, height) == (1100, 650):
            navigate(frame, "estate")
            frame.locator('#estate-desk [data-estate-tab="land"]').first.click()
            frame.locator('#estate-desk [data-estate-pick="funding"]').select_option("loan")
            frame.locator('#estate-desk [data-estate-action="expand"]').click()
            frame.wait_for_function("() => !!FarmWorld.anchors(document.querySelector('#world'))['plot-1']")
            tile_counts = exported_plots(frame)
            assert len(tile_counts) == 2
            navigate(frame, "ledger")
            for w, h in [(640, 360), (390, 600), (width, height)]:
                iframe.evaluate("(el,[w,h]) => {el.width=w; el.height=h}", [w, h])
                frame.wait_for_function("([w,h]) => innerWidth === w && innerHeight === h", arg=[w, h])
                dimensions(frame, w, h)
                assert_anchors(frame, tile_counts, reset=True)
        parent = page.evaluate("""() => [scrollX, scrollY, innerWidth, innerHeight,
            document.fullscreenElement === null, document.documentElement.scrollHeight > innerHeight]""")
        assert parent == [0, 0, 1440, 960, True, True], parent
        assert not errors, errors
        print(f"{width} × {height} embedded founding, ledger, fit and zoom passed", flush=True)
        context.close()
    browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", action="store_true", help="Read dist rather than the itch archive")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        if args.source:
            check(playwright, lambda name: (ROOT / "dist" / name).read_bytes())
        else:
            with ZipFile(ROOT / "release" / "Fieldwork-itch.zip") as archive:
                check(playwright, archive.read)
