"""Play against the packaged offline game with a live farm behind each operation.

Run python scripts/package.py, then python tests/workspace_smoke.py.
"""
import json
import os
from pathlib import Path
import shutil

from playwright.sync_api import expect, sync_playwright
from workspace_browser import load_v7_starter, navigate, remember_map, visible_world


RELEASE = Path(__file__).resolve().parents[1] / 'release' / 'Fieldwork-offline.html'
SLOT = 'fieldwork-clover-creek-v1'


def saved(page):
    return json.loads(page.evaluate('(key) => localStorage.getItem(key)', SLOT))


def verify_shift_progress(page, before):
    # Require real map paints and an advancing autosave with work underway.
    page.evaluate('''() => {
      const ctx = window.__originalFarmCanvas.getContext('2d');
      if (!ctx.__paintProbe) {
        const original = ctx.drawImage;
        ctx.__paintProbe = { count: 0 };
        ctx.drawImage = function (...args) {
          ctx.__paintProbe.count++;
          return original.apply(this, args);
        };
      }
      ctx.__paintProbe.count = 0;
    }''')
    page.wait_for_function('''([key, elapsed]) => {
      const s = JSON.parse(localStorage.getItem(key));
      return window.__originalFarmCanvas.getContext('2d').__paintProbe.count >= 2 &&
        !s.settings.paused && s.elapsed > elapsed + 1 &&
        (s.crew.plots[0].tiles.some(t => t.phase !== 'empty') || s.harvested > 0);
    }''', arg=[SLOT, before], timeout=15000)
    visible_world(page)


def exercise(browser, width, height):
    context = browser.new_context(offline=True, viewport={'width': width, 'height': height})
    page = context.new_page()
    errors, network = [], []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    url = 'https://fieldwork.test/offline'
    contents = RELEASE.read_bytes()

    def serve_package(route):
        if route.request.url == url and route.request.is_navigation_request():
            route.fulfill(content_type='text/html; charset=utf-8', body=contents)
        else:
            network.append(route.request.url)
            route.abort()

    context.route('http{,s}://**/*', serve_package)
    page.goto(url + '#farm')
    load_v7_starter(page)
    remember_map(page)
    visible_world(page)
    splitter = page.get_by_role('separator', name='Resize inspector', exact=True)
    if width > 900:
        initial = int(splitter.get_attribute('aria-valuenow'))
        high = int(splitter.get_attribute('aria-valuemax'))
        splitter.press('ArrowLeft' if initial < high else 'ArrowRight')
        assert int(splitter.get_attribute('aria-valuenow')) != initial
        visible_world(page)
        splitter.press('Home')
        left = page.locator('[data-ws-layout="left"]')
        left.click()
        page.keyboard.press('f')
        expect(page.locator('#workspace-dock')).to_be_hidden()
        expect(page.locator('.control-wing')).to_be_hidden()
        visible_world(page)
        page.keyboard.press('Escape')
        expect(page.locator('#workspace-dock')).to_be_visible()
        expect(page.locator('.control-wing')).to_be_hidden()
        assert page.evaluate('location.hash') == '#farm'
        left.click()
    else:
        expect(splitter).not_to_be_visible()
    page.locator('#control-content').get_by_role('button', name='Start field routine', exact=True).click()
    page.locator('#shift-strip [data-speed="4"]').click()
    navigate(page, 'equipment')
    dock = page.locator('#workspace-dock')
    tools = dock.locator('[data-act="tools"]')
    expect(tools).to_be_enabled()
    visible_world(page)
    tools.click()
    after_upgrade = saved(page)
    assert after_upgrade['crew']['tools'] == 2 and after_upgrade['cash'] == 1155, after_upgrade['cash']
    verify_shift_progress(page, after_upgrade['elapsed'])
    navigate(page, 'roads')
    dock.get_by_role('button', name='Build Barn cut-through · $130').click()
    dock.get_by_role('button', name='Close this road').click()
    roads = saved(page)['crew']['roads']
    assert roads['links']['cut'] and not roads['enabled']['cut'], roads
    visible_world(page)
    dock.get_by_role('button', name='Reopen this road').click()
    assert saved(page)['crew']['roads']['enabled']['cut']
    navigate(page, 'flow')
    dock.get_by_role('heading', name='Material flow', exact=True).wait_for()
    dock.get_by_role('button', name='3 min', exact=True).click()
    for section, heading in [
        ('dispatch', 'Dispatch & storage'),
        ('crew', 'Crew time'),
        ('roads', 'Busiest roads'),
        ('compare', 'Shift comparison'),
    ]:
        dock.locator(f'[data-plan=flowTab][data-v="{section}"]').click()
        expect(dock.get_by_role('heading', name=heading, exact=True)).to_be_visible()
        expect(dock.get_by_role('heading', name='Material flow')).to_have_count(0)
        visible_world(page)
    verify_shift_progress(page, saved(page)['elapsed'])
    page.locator('#dock-back').click()
    page.wait_for_function("location.hash==='#roads'")
    visible_world(page)
    navigate(page, 'ledger')
    expect(dock.get_by_role('heading', name='Income statement')).to_be_visible()
    visible_world(page)
    page.go_back()
    page.wait_for_function("location.hash==='#roads'")
    visible_world(page)
    page.go_forward()
    page.wait_for_function("location.hash==='#ledger'")
    visible_world(page)
    # A direct address also initializes the inspector after a fresh document load.
    page.goto(url + '#facility/field')
    page.reload()
    remember_map(page)
    visible_world(page)
    expect(page.locator('#management-panel')).to_be_visible()
    expect(page.locator('#dock-title')).to_have_text('Crop field')
    navigate(page, 'market')
    expect(dock.get_by_role('heading', name='Local buyers', exact=True)).to_be_visible()
    dock.locator('[data-market-view="spot"]').click()
    page.wait_for_function("location.hash === '#market/spot'")
    expect(dock.get_by_role('heading', name='Local buyers', exact=True)).to_have_count(0)
    visible_world(page)
    dock.locator('[data-market-view="outgoing"]').click()
    page.wait_for_function("location.hash === '#market/outgoing'")
    expect(dock.get_by_role('heading', name='Outgoing loads', exact=True)).to_be_visible()
    visible_world(page)
    navigate(page, 'industry')
    dock.get_by_role('button', name='Play industrial scenario', exact=True).click()
    expect(dock.locator('#factory-world')).to_be_visible()
    visible_world(page)
    dock.get_by_role('button', name='Flow report', exact=True).click()
    expect(dock.get_by_role('heading', name='Line diagnostics')).to_be_visible()
    dock.locator('[data-work-section=coverage]').click()
    expect(dock.get_by_role('heading', name='Order coverage', exact=True)).to_be_visible()
    expect(dock.get_by_role('heading', name='Line diagnostics')).to_have_count(0)
    visible_world(page)
    dock.get_by_role('button', name='Head office', exact=True).click()
    expect(dock.get_by_role('heading', name='Company headquarters')).to_be_visible()
    visible_world(page)
    # Settings is a deliberate dialog. Closing it should reveal the same dock.
    page.get_by_role('button', name='Game settings', exact=True).click()
    expect(page.locator('dialog[open]')).to_have_count(1)
    page.get_by_role('button', name='Close dialog', exact=True).click()
    expect(dock.get_by_role('heading', name='Company headquarters')).to_be_visible()
    visible_world(page)
    assert not errors, errors
    assert not network, network
    print(f'{width}×{height} passed map identity, physical visibility, live work, purchases, road changes, financial and industrial reports, deep link and Back/Forward.')
    context.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=os.environ.get('FIELDWORK_CHROMIUM') or shutil.which('chromium'),
            args=['--disable-dev-shm-usage'],
        )
        for size in [(1100, 650), (390, 844)]:
            exercise(browser, *size)
        browser.close()
