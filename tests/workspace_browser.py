"""Player-facing navigation shared by the packaged browser checks."""


def navigate(page, route):
    selector = page.locator('#workspace-view-controls [data-workspace-select]')
    if selector.is_visible():
        selector.select_option(route)
    else:
        page.locator(f'#workspace-nav [data-workspace-route="{route}"]').click()


def remember_map(page):
    page.locator('#world').wait_for(state='visible')
    page.evaluate('window.__originalFarmCanvas = document.getElementById("world")')


def visible_world(page):
    """Check real viewport intersection and hit testing, including dock scrolling."""
    result = page.locator('#world').evaluate('''async (canvas) => {
      const entry = await new Promise(resolve => {
        const observer = new IntersectionObserver(([e]) => { observer.disconnect(); resolve(e); });
        observer.observe(canvas);
      });
      const {x, y, width, height} = entry.intersectionRect;
      const scene = canvas.closest('#mapscene');
      const hits = [[.28,.3],[.5,.5],[.72,.7]].filter(([a,b]) =>
        scene?.contains(document.elementFromPoint(x + width*a, y + height*b))).length;
      return {same: canvas === window.__originalFarmCanvas,
        intersecting: entry.isIntersecting, width, height, hits,
        nodes: document.querySelectorAll('#world').length,
        dialogs: document.querySelectorAll('dialog[open]').length,
        scrollWidth:document.documentElement.scrollWidth, viewport:innerWidth,
        route:location.hash};
    }''')
    assert result['same'] and result['nodes'] == 1, result
    assert result['intersecting'] and result['width'] >= 140 and result['height'] >= 100, result
    assert result['hits'] >= 2 and result['dialogs'] == 0, result
    assert result['scrollWidth'] <= result['viewport'] + 1, result
