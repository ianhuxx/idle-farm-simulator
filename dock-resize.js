/* Desktop tool panes remember their widths independently of a farm save. */
(() => {
  const floor = document.querySelector(".play-layout.control-floor");
  if (!floor) return;

  const desktop = matchMedia("(min-width: 901px)");
  const storageKey = "fieldwork.workspace.widths.v1";
  const panes = [
    { key: "browser", element: floor.querySelector(".control-wing"), min: 160, max: 360 },
    { key: "inspector", element: floor.querySelector("#workspace-dock"), min: 235, max: 680 },
  ];
  if (panes.some(pane => !pane.element)) return;

  let saved = {};
  try {
    const value = JSON.parse(localStorage.getItem(storageKey));
    if (value && typeof value === "object") saved = value;
  } catch { /* The offline file also works with storage disabled. */ }
  const clamp = (value, low, high) => Math.max(low, Math.min(value, high));
  const property = pane => "--fw-" + pane.key + "-width";
  const width = pane => pane.element.getBoundingClientRect().width;

  function remember() {
    try { localStorage.setItem(storageKey, JSON.stringify(saved)); } catch {}
  }
  function limits(pane) {
    const other = panes.find(item => item !== pane);
    const total = floor.clientWidth;
    const mapMinimum = clamp(total * .34, 320, 445);
    const maximum = Math.floor(total - width(other) - mapMinimum - 8);
    return { low: pane.min, high: clamp(maximum, pane.min, pane.max) };
  }
  function describe(pane) {
    const size = Math.round(width(pane));
    const { low, high } = limits(pane);
    pane.handle.setAttribute("aria-valuemin", Math.min(low, size));
    pane.handle.setAttribute("aria-valuemax", Math.max(high, size));
    pane.handle.setAttribute("aria-valuenow", size);
    pane.handle.setAttribute("aria-valuetext", size + " pixels wide");
  }
  function fit() {
    // Measure the normal CSS layout first, so a width saved on a big monitor
    // cannot squeeze the farm off a smaller screen when the game reopens.
    for (const pane of panes) floor.style.removeProperty(property(pane));
    if (!desktop.matches) return;
    for (const pane of panes) {
      if (!Number.isFinite(saved[pane.key]) || !width(pane)) continue;
      const { low, high } = limits(pane);
      floor.style.setProperty(property(pane), clamp(saved[pane.key], low, high) + "px");
    }
    panes.forEach(describe);
  }
  function setWidth(pane, requested) {
    const { low, high } = limits(pane);
    saved[pane.key] = Math.round(clamp(requested, low, high));
    floor.style.setProperty(property(pane), saved[pane.key] + "px");
    panes.forEach(describe);
  }
  function reset(pane) {
    delete saved[pane.key];
    fit();
    remember();
  }

  for (const pane of panes) {
    const handle = document.createElement("div");
    pane.handle = handle;
    handle.className = "workspace-splitter splitter-" + pane.key;
    const label = pane.key === "browser" ? "tool browser" : "inspector";
    handle.tabIndex = 0;
    handle.setAttribute("role", "separator");
    handle.setAttribute("aria-orientation", "vertical");
    handle.setAttribute("aria-controls", pane.element.id || "workspace-nav");
    handle.setAttribute("aria-label", "Resize " + label);
    handle.title = "Resize " + label + " · Arrow keys to adjust · Double-click or Home to reset";
    floor.append(handle);

    const direction = pane.key === "browser" ? 1 : -1;
    let drag = null;
    handle.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0) return;
      drag = { id: event.pointerId, start: event.clientX, width: width(pane) };
      handle.setPointerCapture(event.pointerId);
      handle.classList.add("dragging");
    });
    handle.addEventListener("pointermove", event => {
      if (event.pointerId !== drag?.id) return;
      setWidth(pane, drag.width + direction * (event.clientX - drag.start));
    });
    handle.addEventListener("lostpointercapture", () => {
      drag = null;
      handle.classList.remove("dragging");
      remember();
    });
    handle.addEventListener("dblclick", () => reset(pane));
    handle.addEventListener("keydown", event => {
      if (event.key === "Home") reset(pane);
      else if (event.key === "End") setWidth(pane, limits(pane).high);
      else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        const step = event.shiftKey ? 40 : 12;
        setWidth(pane, width(pane) + direction * (event.key === "ArrowRight" ? step : -step));
      } else return;
      event.preventDefault();
      event.stopPropagation();
      remember();
    });
  }
  new ResizeObserver(fit).observe(floor);
  new MutationObserver(fit).observe(floor, { attributes: true, attributeFilter: ["class"] });
  desktop.addEventListener("change", fit);
  fit();
})();
