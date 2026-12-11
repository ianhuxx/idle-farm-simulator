(() => {
  "use strict";
  const S = window.FarmSim;
  const $ = (id) => document.getElementById(id);
  const svgPaths = {
    factory: '<path d="M3 21V10l6 3V8l6 4V3h4l2 18H3Zm4-4h2m3 0h2m3 0h1"/>',
    sprout:
      '<path d="M12 21v-8M12 16C5 16 3 11 3 6c6 0 10 3 9 10ZM12 12c0-6 3-9 9-9 0 6-3 10-9 9Z"/>',
    store:
      '<path d="m3 9 2-5h14l2 5M4 11v9h16v-9M3 9c0 4 5 4 6 0 1 4 5 4 6 0 1 4 6 4 6 0H3ZM8 20v-6h6v6"/>',
    ledger: '<path d="M5 3h15v18H5zM8 3v18M11 8h6M11 12h6M11 16h4"/>',
    book: '<path d="M12 6C9 4 5 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1Zm0 0v14"/>',
    mute: '<path d="m11 5-5 4H3v6h3l5 4zM16 9l5 6m0-6-5 6"/>',
    sound:
      '<path d="m11 5-5 4H3v6h3l5 4zM15 8c3 2 3 6 0 8m3-11c5 4 5 10 0 14"/>',
    settings:
      '<path d="m10 3-.5 2-2 1-2-.5-2 3 1.5 1.8v3.2L3.5 15l2 3 2-.5 2 1L10 21h4l.6-2.5 2-1 2 .5 2-3-1.5-1.7v-3l1.5-1.8-2-3-2 .5-2-1L14 3Z"/><circle cx="12" cy="12" r="3"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4.4 4.4l2.2 2.2m10.8 10.8 2.2 2.2M4.4 19.6l2.2-2.2M17.4 6.6l2.2-2.2"/>',
    cloud:
      '<path d="M7 18a5 5 0 1 1 .8-9.9 6.5 6.5 0 0 1 12.3 3.1A3.5 3.5 0 0 1 19 18Z"/>',
    map: '<path d="m2 5 6-2 8 3 6-2v15l-6 2-8-3-6 2ZM8 3v15m8-12v15"/>',
    route:
      '<circle cx="5" cy="6" r="2"/><circle cx="19" cy="18" r="2"/><path d="M8 6h7c5 0 5 6 0 6H9c-5 0-5 6 0 6h7"/>',
    expand: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5"/>',
    pause: '<path d="M8 5v14m8-14v14" stroke-width="3"/>',
    play: '<path d="m7 4 13 8-13 8Z"/>',
    activity: '<path d="M2 12h4l3-7 5 15 3-8h5"/>',
    wheat:
      '<path d="m4 21 14-15M8 17c-2 0-4-2-4-5 3 0 5 2 4 5Zm3-4c-2-1-3-3-3-6 3 1 4 3 3 6Zm3-3c-1-2-1-4 1-7 2 2 2 4-1 7Zm-3 4c2-3 5-3 7-3-1 3-3 5-7 3Zm-4 4c2-2 5-3 8-2-2 3-5 4-8 2Zm10-10c-1-3 1-5 4-6 0 3-1 5-4 6Z"/>',
    animal:
      '<path d="m6 8-4-3 1 6 4 1m11-4 4-3-1 6-4 1M7 7l2-3 1 3h4l2-3 1 4-1 8H8z"/><rect x="7" y="14" width="10" height="6" rx="3"/><path d="M10 11h.1M14 11h.1m-4 6h.1m4 0h.1"/>',
    haul: '<path d="M2 5h3l2 10h11l3-8H6"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>',
    back: '<path d="m14 5-7 7 7 7"/>',
    chev: '<path d="m9 5 7 7-7 7"/>',
    box: '<path d="m3 7 9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10m-5-17 9 5"/>',
    contract: '<path d="M6 3h9l3 3v15H6ZM14 3v5h4M9 11h6m-6 4h6"/>',
    fence:
      '<path d="M3 21V6l2-3 2 3v15m3 0V6l2-3 2 3v15m3 0V6l2-3 2 3v15M2 9h20M2 16h20"/>',
    check: '<path d="m4 12 5 5L20 6"/>',
    x: '<path d="m6 6 12 12M18 6 6 18"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
    tool: '<path d="m14 7 3 3 4-4c1 5-2 8-7 7l-8 8-3-3 8-8c-1-5 2-8 7-7Z"/>',
  };
  function icon(k) {
    return (
      '<i data-icon="' +
      k +
      '" aria-hidden="true"><svg viewBox="0 0 24 24">' +
      (svgPaths[k] || "") +
      "</svg></i>"
    );
  }
  document
    .querySelectorAll("i[data-icon]")
    .forEach((el) => (el.outerHTML = icon(el.dataset.icon)));
  const esc = (value) =>
    String(value).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const fmt = (n) => "$" + Math.round(n).toLocaleString("en-US");
  const pct = (n) => Math.round(n * 100) + "%";
  const timeLeft = (t) =>
    t < 0
      ? "Bonus elapsed"
      : Math.floor(t / 60) + "m " + Math.floor(t % 60) + "s";
  const gauge = (n, label) =>
    '<div class="gauge" role="progressbar" aria-label="' +
    esc(label) +
    '" aria-valuenow="' +
    Math.round(n * 100) +
    '" aria-valuemin="0" aria-valuemax="100"><i style="width:' +
    Math.max(0, Math.min(100, n * 100)) +
    '%"></i></div>';
  const summary = (a, b) =>
    '<div class="summary-line"><span>' +
    a +
    "</span><strong>" +
    b +
    "</strong></div>";
  const sprite = (k, alt = "") =>
    '<img class="pixel" src="' +
    (window.fieldworkAssets?.[k] || "assets/" + k + ".png") +
    '" alt="' +
    esc(alt) +
    '">';
  const btn = (
    verb,
    label,
    k = "",
    value = "",
    style = "secondary",
    disabled = false,
  ) =>
    '<button class="' +
    style +
    '" data-act="' +
    verb +
    '" data-key="' +
    k +
    '" data-val="' +
    value +
    '"' +
    (disabled ? " disabled" : "") +
    ">" +
    label +
    "</button>";
  const button = (verb, label, style = "secondary") =>
    '<button class="' +
    style +
    '" data-do="' +
    verb +
    '">' +
    label +
    "</button>";
  const select = (verb, k, title, options, selected) =>
    '<label class="select-line"><span>' +
    title +
    '</span><select aria-label="' +
    esc(title) +
    '" data-set="' +
    verb +
    '" data-key="' +
    k +
    '">' +
    options
      .map(
        ([v, name]) =>
          '<option value="' +
          v +
          '"' +
          (v == selected ? " selected" : "") +
          ">" +
          name +
          "</option>",
      )
      .join("") +
    "</select></label>";
  const SAVE = "fieldwork-clover-creek-v1";
  const I = window.FactorySim;
  let profile = "homestead";
  const profiles = {};
  const slot = () => (profile === "homestead" ? SAVE : SAVE + "-cooperative");
  function verifySave(v) {
    const { crew, orderBook, dock, costing, shiftPlan, estate, ...base } =
        S.fresh(),
      fkeys = Object.keys(S.facilities),
      goods = S.keys;
    const num = (n, max = Number.MAX_SAFE_INTEGER) =>
      Number.isFinite(n) && n >= 0 && n <= max;
    function shape(a, b) {
      if (Array.isArray(b)) return Array.isArray(a);
      if (b && typeof b === "object")
        return (
          a &&
          typeof a === "object" &&
          Object.keys(b).every((k) => shape(a[k], b[k]))
        );
      if (typeof b === "number") return num(a);
      return typeof a === typeof b;
    }
    if (v && !Object.hasOwn(v, "crew") && v.field && v.version === 1)
      S.crew.migrate(v);
    if (v && v.version === 1) {
      S.agriculture.migrate(v);
      S.husbandry.migrate(v);
      if (!Object.hasOwn(v, "marketTrade")) v.marketTrade = S.economy.fresh();
    }
    const stock = (o) =>
      o &&
      Object.keys(o).every((k) => goods.includes(k)) &&
      Object.values(o).every((n) => num(n) && Number.isInteger(n));
    const trip = (t) =>
      t &&
      (!t.path ||
        (Array.isArray(t.path) &&
          t.path.length >= 2 &&
          t.path.length <= 50 &&
          t.path.every(
            (p) =>
              Array.isArray(p) &&
              p.length === 2 &&
              p.every((n) => Number.isFinite(n) && Math.abs(n) < 1000),
          ) &&
          Array.isArray(t.weights) &&
          t.weights.length === t.path.length - 1 &&
          t.weights.every((n) => num(n, 1000) && n > 0))) &&
      fkeys.includes(t.from) &&
      fkeys.includes(t.to) &&
      goods.includes(t.item) &&
      ["sale", "contract", "pickup", "return"].includes(t.purpose) &&
      num(t.qty, 10000) &&
      (t.purpose === "return" ? t.qty === 0 : t.qty > 0) &&
      Number.isInteger(t.qty) &&
      (t.purpose !== "sale" || num(t.unit, 1000));
    if (
      !v ||
      v.version !== 1 ||
      !shape(v, base) ||
      !Object.values(v.levels).every((n) => [1, 2, 3].includes(n)) ||
      !Object.hasOwn(S.crops, v.field.crop) ||
      !Object.hasOwn(S.crops, v.field.next) ||
      !["empty", "growing", "ready"].includes(v.field.phase) ||
      !stock(v.stock) ||
      !stock(v.contract.delivered) ||
      !Object.values(v.queued).every(stock) ||
      !Number.isInteger(v.contract.index) ||
      v.contract.index !== v.completed ||
      ![1, 2, 4].includes(v.settings.speed) ||
      !["balanced", ...S.producers].includes(v.priority) ||
      v.cursor < 0 ||
      v.cursor >= S.producers.length ||
      !Number.isInteger(v.cursor) ||
      v.trips.length > 3 ||
      v.waiting.length > 2000 ||
      !v.trips.every(
        (t) => trip(t) && num(t.time) && num(t.duration) && t.duration > 0,
      ) ||
      !v.waiting.every(trip) ||
      v.flow.length > 1000 ||
      !v.flow.every(
        (f) =>
          f &&
          num(f.at) &&
          num(f.qty) &&
          fkeys.includes(f.from) &&
          fkeys.includes(f.to),
      ) ||
      v.transactions.length > 60 ||
      !v.transactions.every(
        (t) =>
          t &&
          num(t.at) &&
          typeof t.why === "string" &&
          Number.isFinite(t.amount),
      ) ||
      v.journal.length > 30 ||
      !v.journal.every((j) => j && num(j.at) && typeof j.message === "string")
    )
      throw Error("Invalid save");
    if (!S.husbandry.verify(v) || !S.economy.verify(v))
      throw Error("Invalid farm enterprises");
    if (!Object.hasOwn(v, "estate")) S.estate.migrate(v);
    if (!S.estate.verify(v)) throw Error("Invalid farm headquarters");
    if (!Object.hasOwn(v, "orderBook")) S.orders.init(v);
    if (!S.orders.verify(v)) throw Error("Invalid order book");
    if (v.dock === null) throw Error("Invalid loading bays");
    S.dock.migrate(v);
    if (!S.crew.verify(v.crew) || !S.dock.verify(v))
      throw Error("Invalid farm operations");
    if (v.shiftPlan === undefined) S.shiftPlan.init(v);
    if (!S.shiftPlan.verify(v)) throw Error("Invalid shift plan");
    if (v.industry !== undefined && !I.verify(v.industry))
      throw Error("Invalid industrial save");
    I.init(v);
    if (!window.FarmCosting.verify(v))
      throw Error("Invalid production accounts");
    window.FarmCosting.open(v);
    if (!window.FarmShiftDisplay.verify(v))
      throw Error("Invalid shift readout");
    return v;
  }
  const isFounding = () => state.estate.status === "pending";
  const farmName = () => state.estate.name || "Farm headquarters";
  let state = S.fresh("homestead"),
    saveAvailable = true,
    loadIssue = false,
    unreadSave = null;
  const requestedScenario = new URLSearchParams(location.search).get(
    "scenario",
  );
  try {
    profile = ["homestead", "cooperative"].includes(requestedScenario)
      ? requestedScenario
      : localStorage.getItem(SAVE + "-profile") === "cooperative"
        ? "cooperative"
        : "homestead";
    if (profile === "cooperative") state = I.openShift();
    const raw = localStorage.getItem(slot());
    if (raw) {
      unreadSave = raw;
      state = verifySave(JSON.parse(raw));
      unreadSave = null;
    }
  } catch {
    loadIssue = true;
  }
  I.init(state);
  let modal = null,
    modalKey = null,
    zoom = 1,
    camera = "estate",
    following = null,
    toastTimer,
    feedback = "",
    clock = 0,
    lastTime = performance.now(),
    nextUI = 0,
    lastDraw = 0,
    saveClock = 0,
    audioCtx = null;
  const cache = new WeakMap();
  // Preserve the controls under the pointer when a shipment or a meter updates.
  function patchChildren(parent, source) {
    const wanted = [...source.childNodes];
    for (const [index, next] of wanted.entries()) {
      const current = parent.childNodes[index];
      if (!current) {
        parent.append(next);
        continue;
      }
      if (
        current.nodeName === "CANVAS" &&
        next.nodeName === "CANVAS" &&
        current.id === next.id
      )
        continue;
      if (current.isEqualNode(next)) continue;
      if (current.nodeName !== next.nodeName) {
        current.replaceWith(next);
        continue;
      }
      if (next.nodeType === Node.TEXT_NODE) {
        current.nodeValue = next.nodeValue;
        continue;
      }
      for (const attr of [...current.attributes])
        if (
          !next.hasAttribute(attr.name) &&
          !(current.tagName === "DETAILS" && attr.name === "open")
        )
          current.removeAttribute(attr.name);
      for (const attr of next.attributes)
        if (current.getAttribute(attr.name) !== attr.value)
          current.setAttribute(attr.name, attr.value);
      patchChildren(current, next);
    }
    while (parent.childNodes.length > wanted.length) parent.lastChild.remove();
  }
  function put(el, html) {
    if (cache.get(el) === html) return;
    if (
      el.contains(document.activeElement) &&
      document.activeElement.tagName === "SELECT"
    )
      return;
    const template = document.createElement("template");
    template.innerHTML = html;
    patchChildren(el, template.content);
    cache.set(el, html);
  }
  function toast(msg) {
    $("toast").textContent = msg;
    $("toast").classList.add("toast-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(
      () => $("toast").classList.remove("toast-show"),
      3300,
    );
  }
  function save() {
    try {
      if (unreadSave !== null) {
        localStorage.setItem(slot() + "-recovery", unreadSave);
        unreadSave = null;
      }
      state.saveTime = Date.now();
      localStorage.setItem(slot(), JSON.stringify(state));
      localStorage.setItem(SAVE + "-profile", profile);
      saveAvailable = true;
    } catch {
      saveAvailable = false;
    }
    $("save-status").innerHTML =
      icon(saveAvailable ? "check" : "box") +
      (saveAvailable ? "Saved locally" : "Export to save");
  }
  function changeProfile(next) {
    if (!["cooperative", "homestead"].includes(next) || profile === next)
      return;
    save();
    profiles[profile] = state;
    camera = "estate";
    zoom = 1;
    profile = next;
    try {
      const url = new URL(location.href);
      if (url.searchParams.has("scenario")) {
        url.searchParams.set("scenario", next);
        history.replaceState(null, "", url);
      }
    } catch {}
    let restored = profiles[next];
    let archived = false;
    if (!restored) {
      try {
        const raw = localStorage.getItem(slot());
        if (raw) {
          unreadSave = raw;
          restored = verifySave(JSON.parse(raw));
          unreadSave = null;
        }
      } catch {
        // save() preserves the original bytes before starting this slot again.
        archived = unreadSave !== null;
      }
    }
    state =
      restored ||
      (next === "cooperative" ? I.openShift() : S.fresh("homestead"));
    I.init(state);
    closeModal();
    resetViews();
    clock = state.elapsed;
    save();
    pageTo(homeRoute(), "reset");
    toast(
      archived && saveAvailable
        ? "A recovery copy of this scenario’s unreadable save was kept locally."
        : next === "cooperative"
          ? "Established cooperative loaded."
          : "Homestead loaded.",
    );
  }
  function chime(high = false) {
    if (!state.settings.sound) return;
    try {
      audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
      audioCtx.resume();
      const start = audioCtx.currentTime;
      for (const [i, hz] of (high ? [523, 659, 784] : [392, 494]).entries()) {
        const o = audioCtx.createOscillator(),
          g = audioCtx.createGain();
        o.type = "sine";
        o.frequency.value = hz;
        g.gain.setValueAtTime(0.0001, start + i * 0.075);
        g.gain.exponentialRampToValueAtTime(0.055, start + i * 0.075 + 0.009);
        g.gain.exponentialRampToValueAtTime(0.0001, start + i * 0.075 + 0.16);
        o.connect(g);
        g.connect(audioCtx.destination);
        o.start(start + i * 0.075);
        o.stop(start + i * 0.075 + 0.18);
      }
    } catch {}
  }
  const stations = {
    farm: "orders",
    plan: "plan",
    supply: "supply",
    company: "company",
  };
  const toolsByRoute = {
    farm: ["Farm inspector", "control-inspector"],
    estate: ["Farm headquarters", "estate-desk"],
    plan: ["Field plan", "control-inspector"],
    supply: ["Supplies", "control-inspector"],
    company: ["Company", "control-inspector"],
    orders: ["County orders", "order-desk"],
    agriculture: ["Crops & livestock", "agriculture-desk"],
    roads: ["Road survey", "farm-extra"],
    flow: ["Flow report", "farm-extra"],
    industry: ["Industrial districts", "industry-page"],
    market: ["Farm market", "market-page"],
    ledger: ["Farm ledger", "ledger-page"],
    staff: ["Staff & quarters", "management-panel"],
    equipment: ["Farm equipment", "management-panel"],
    contract: ["County contract", "management-panel"],
    facility: ["Facility management", "management-panel"],
    inspect: ["Farm inspector", "control-inspector"],
  };
  const marketTabs = {
    buyers: "Local buyers",
    spot: "Spot sales",
    outgoing: "Outgoing",
  };
  const dockBodies = [
    ...new Set(Object.values(toolsByRoute).map((t) => t[1])),
    "handheld-station",
  ];
  const narrow = matchMedia("(max-width: 900px)");
  const dockScroll = new Map();
  let route = "",
    dockTrail = [],
    selectedEntity = { kind: "plot", id: 0 };
  const routeKey = () => route.split("/")[0];
  function homeRoute() {
    if (profile === "cooperative") return "industry";
    return state.estate.status === "legacy" ? "farm" : "estate";
  }
  function industryRoute(district, view, plant = null) {
    if (!plant && district === 0 && view === "map") return "industry";
    return (
      "industry/" + district + "/" + view + (plant ? "/plant/" + plant : "")
    );
  }
  function canonicalRoute(value) {
    const [name, ...params] = String(value || "farm")
      .replace(/^#/, "")
      .split("/");
    if (isFounding() || name === "hq") return "estate";
    if (name === "estate") {
      const tab = params[0];
      return ["land", "capital", "research"].includes(tab)
        ? "estate/" + tab
        : "estate";
    }
    if (name === "control" || name === "map") return "farm";
    if (name === "crewshop") return "staff";
    if (name === "market")
      return ["spot", "outgoing"].includes(params[0])
        ? "market/" + params[0]
        : "market";
    if (name === "industry" && params.length) {
      const [district, view, section, plant] = params;
      if (params.length === 1 && district === "schedule")
        return industryRoute(works.location().district, "schedule");
      const knownView = ["map", "office", "freight", "flow", "schedule"].includes(view);
      const validPlant =
        params.length === 4 &&
        section === "plant" &&
        Object.hasOwn(I.facilities, plant);
      if (
        /^[0-2]$/.test(district) &&
        knownView &&
        (params.length === 2 || validPlant)
      )
        return industryRoute(Number(district), view, plant);
      return "industry";
    }
    if (name === "plant" && Object.hasOwn(I.facilities, params[0]))
      return industryRoute(works.location().district, "map", params[0]);
    if (name === "facility")
      return Object.hasOwn(S.facilities, params[0])
        ? "facility/" + params[0]
        : "equipment";
    if (name === "inspect") {
      const [kind, id] = params;
      if (kind === "facility" && Object.hasOwn(S.facilities, id))
        return "inspect/facility/" + id;
      if (["plot", "worker", "cart"].includes(kind) && /^\d{1,3}$/.test(id))
        return "inspect/" + kind + "/" + Number(id);
      if (
        ["trip", "load"].includes(kind) &&
        typeof id === "string" &&
        /^[a-zA-Z0-9_-]{1,44}$/.test(id)
      )
        return "inspect/" + kind + "/" + id;
      return kind === "crew" || kind === "barn" ? "inspect/" + kind : "farm";
    }
    return Object.hasOwn(toolsByRoute, name) ? name : "farm";
  }
  function bodyFor(key) {
    return narrow.matches && Object.hasOwn(stations, key)
      ? "handheld-station"
      : toolsByRoute[key][1];
  }
  function applyRoute() {
    const [key, ...parameters] = route.split("/");
    if (Object.hasOwn(stations, key)) control.showTab(stations[key]);
    if (key === "estate") estateUI.showTab(parameters[0] || "fields");
    if (key === "inspect") {
      const [kind, target] = parameters;
      selectedEntity = {
        kind,
        id: ["plot", "worker", "cart"].includes(kind) ? Number(target) : target,
      };
      shift.inspect(selectedEntity.kind, selectedEntity.id);
    } else if (key === "industry") {
      const [district, view, , plant] = parameters;
      works.go(Number(district || 0), view || "map", plant || null);
    }
    $("control-floor").dataset.workspaceRoute = route;
    $("control-floor").dataset.workspaceView = key;
    $("dock-title").textContent =
      key === "facility"
        ? S.facilities[parameters[0]].name
        : key === "industry" && parameters[1] === "schedule"
          ? "Production schedule"
          : toolsByRoute[key][0];
    $("dock-back").disabled = !dockTrail.length;
    $("dock-home").disabled =
      isFounding() || key === "inspect" || (key === "farm" && !narrow.matches);
    $("workspace-dock").dataset.workspaceView = key;
    update();
    $(bodyFor(key)).scrollTop = dockScroll.get(route) || 0;
    draw();
  }
  function pageTo(value, mode = "push") {
    const next = canonicalRoute(value);
    // Preserve each pane’s own position without scrolling the map or document.
    if (route && route !== next) {
      dockScroll.delete(route);
      dockScroll.set(route, $(bodyFor(routeKey())).scrollTop);
      if (dockScroll.size > 36)
        dockScroll.delete(dockScroll.keys().next().value);
    }
    // Owned browser entries and the local trail both work in the download.
    // Embedded hosts may ignore history writes, so the dock keeps a fallback.
    let previous = dockTrail;
    if (mode === "browser") {
      const stored = history.state?.fieldworkDock;
      previous =
        stored?.route === next && Array.isArray(stored.trail)
          ? stored.trail
              .slice(-24)
              .filter((p) => typeof p === "string" && canonicalRoute(p) === p)
          : next === "farm"
            ? []
            : route
              ? [...dockTrail, route]
              : ["farm"];
    } else if (mode === "reset") previous = next === "farm" ? [] : ["farm"];
    else if (next !== route && route) previous = [...dockTrail, route];
    else if (!route && next !== "farm") previous = ["farm"];
    const old = route;
    route = next;
    dockTrail = isFounding() ? [] : previous.slice(-24);
    if (
      mode !== "browser" ||
      location.hash !== "#" + next ||
      history.state?.fieldworkDock?.route !== next
    ) {
      try {
        const push = mode === "push" && old && old !== route;
        const priorState = history.state?.fieldworkDock;
        const owned =
          !!push ||
          (mode !== "reset" &&
            priorState?.route === next &&
            priorState.owned === true);
        (push
          ? history.pushState.bind(history)
          : history.replaceState.bind(history))(
          { fieldworkDock: { route, trail: dockTrail, owned } },
          "",
          "#" + route,
        );
      } catch {}
    }
    if (old && mode === "push") {
      workspace.reveal("right");
      if (!narrow.matches && Object.hasOwn(stations, routeKey()))
        workspace.reveal("left");
    }
    applyRoute();
  }
  function dockBack() {
    if (!dockTrail.length) return;
    const last = dockTrail[dockTrail.length - 1];
    if (history.state?.fieldworkDock?.owned && location.hash === "#" + route) {
      history.back();
      return;
    }
    dockTrail = dockTrail.slice(0, -1);
    route = canonicalRoute(last);
    try {
      history.replaceState(
        { fieldworkDock: { route, trail: dockTrail, owned: false } },
        "",
        "#" + route,
      );
    } catch {}
    applyRoute();
  }
  function resizeDock() {
    // Move the existing controls so edits and focused inputs share one owner.
    const holder = $(narrow.matches ? "handheld-station" : "station-mount");
    if ($("control-content").parentElement !== holder)
      holder.append($("control-content"));
    if (route) applyRoute();
  }
  const tier = (k) => S.facilities[k].tiers[state.levels[k] - 1];
  function status(k) {
    if (k === "field") return S.stage(state);
    if (k === "barn")
      return state.trips.length
        ? state.trips.length +
            " active haul" +
            (state.trips.length === 1 ? "" : "s")
        : "Carts on standby";
    if (k === "mill")
      return state.mill.active
        ? "Milling · " + pct(state.mill.progress)
        : state.levels.mill >= 2
          ? "Waiting for wheat"
          : "Ready to mill";
    if (k === "market")
      return state.waiting.length ? "Dispatch queued" : "Open for trade";
    const yard = S.husbandry.view(state, k);
    if (!yard.built) return "Surveyed yard";
    const active = yard.species.filter((a) => a.heads);
    const ready = active.filter((a) => a.ready);
    if (ready.length)
      return (
        ready
          .map((a) => a.ready + " " + S.items[a.item].name.toLowerCase())
          .join(" · ") + " to collect"
      );
    if (active.some((a) => a.feed < a.feedPerCycle)) return "Needs feed";
    return active.map((a) => a.heads + " " + a.unitLabel).join(" · ");
  }
  function contractHTML(detailed = false) {
    const c = S.order(state),
      accepted = state.contract.accepted,
      goods = Object.entries(c.goods);
    const amount = goods.reduce((n, [, v]) => n + v, 0),
      done = S.total(state.contract.delivered);
    const lines =
      goods.length <= 2 || detailed
        ? goods
            .map(
              ([k, v]) =>
                '<div class="contract-progress"><span>' +
                S.items[k].name +
                "</span><strong>" +
                (state.contract.delivered[k] || 0) +
                " / " +
                v +
                "</strong></div>" +
                gauge((state.contract.delivered[k] || 0) / v, k + " delivered"),
            )
            .join("")
        : '<div class="contract-progress"><span>' +
          goods.length +
          " goods requested</span><strong>" +
          done +
          " / " +
          amount +
          "</strong></div>" +
          gauge(done / amount, "Order progress");
    return (
      '<div class="contract-top eyebrow"><span>' +
      icon("contract") +
      (accepted ? "Active contract" : "Next contract") +
      "</span><span>" +
      String((state.contract.index % 6) + 1).padStart(2, "0") +
      ' / 06</span></div><div class="between"><h2>' +
      c.name +
      '</h2><span class="reward">' +
      sprite("coin") +
      fmt(c.reward) +
      '</span></div><div class="contract-list">' +
      lines +
      "</div>" +
      (detailed
        ? '<p class="hint">' +
          (accepted
            ? "On-time bonus +15% · " +
              timeLeft(c.due - (state.elapsed - state.contract.started))
            : "Accept to start the bonus timer.") +
          "</p>"
        : "") +
      (detailed
        ? btn(
            accepted ? "dispatch" : "accept",
            icon("haul") +
              (accepted ? "Dispatch available goods" : "Accept contract"),
            "",
            "",
            "contract-action",
            accepted && !S.possible(state),
          )
        : button(
            "orders",
            icon("contract") + (accepted ? "Track order" : "Review order"),
            "contract-action",
          ))
    );
  }
  function isBuilt(k) {
    return !Object.hasOwn(S.crew.buildCosts, k) || state.crew.built[k];
  }
  function resetViews() {
    endWorkerWatch();
    following = null;
    selectedEntity = { kind: "plot", id: 0 };
    dockScroll.clear();
    workspace.reset();
    estateUI.reset();
    window.FarmCostUI.reset();
    desk.reset();
    control.reset();
    shift.reset();
    agriculture.reset();
    works.reset();
  }
  function focusEntity(kind, id, locate = true) {
    closeModal();
    endWorkerWatch();
    if (kind === "trip" && typeof id === "number")
      id = state.trips.find((t) => t.cartId === id)?.id;
    if (kind === "plot") {
      S.action(state, "plot", "", id);
      if (locate) camera = "acre";
      save();
    } else if (locate) {
      camera = "estate";
    }
    following = {
      kind,
      id,
      fromOrders: routeKey() === "orders" || following?.fromOrders,
    };
    if (locate) zoom = 1;
    inspect(kind, id);
  }
  function endWorkerWatch() {
    if (camera === "worker") {
      camera = "estate";
      zoom = 1;
    }
  }
  function watchButton(id) {
    const active =
      camera === "worker" &&
      following?.kind === "worker" &&
      following.id === id;
    return (
      '<button class="secondary compact" data-watch-worker="' +
      id +
      '" aria-pressed="' +
      active +
      '">' +
      (active ? "Stop watching" : "Watch worker") +
      "</button>"
    );
  }
  function watchWorker(id) {
    if (!state.crew.workers.some((worker) => worker.id === id)) return;
    if (camera === "worker" && following?.id === id) {
      command("fit");
      return;
    }
    following = { kind: "worker", id, fromOrders: following?.fromOrders };
    camera = "worker";
    zoom = 1;
    update();
    draw();
  }
  function followPanel() {
    const el = $("map-follow");
    el.hidden = !following;
    if (!following) return;
    const { kind, id } = following;
    let title, detail;
    if (kind === "trip") {
      const trip = state.trips.find((t) => t.id === id);
      const staged = state.waiting.find((t) => t.id === id);
      title = id || "Cart";
      detail = staged
        ? "Staged at the barn · " + staged.qty + " " + S.items[staged.item].name
        : !trip
          ? "Trip complete"
          : trip.purpose === "return"
            ? "Delivered · cart returning empty"
            : S.items[trip.item].name +
              " × " +
              trip.qty +
              " · " +
              S.facilities[trip.from].name +
              " → " +
              S.facilities[trip.to].name;
    } else if (kind === "worker") {
      const w = state.crew.workers.find((w) => w.id === id);
      title = (camera === "worker" ? "Watching " : "") + C.people[id];
      detail = w ? crewStatus(w) : "Off shift";
    } else if (kind === "plot") {
      title = C.names[id];
      detail = state.crew.plots[id]?.order
        ? C.tasks[state.crew.plots[id].order.task]
        : "Field selected";
    } else {
      title = "Hauling barn";
      const dock = S.dock.view(state);
      detail =
        dock.bays +
        (dock.bays === 1 ? " bay" : " bays") +
        " · " +
        dock.queue.length +
        " waiting";
    }
    put(
      el,
      "<div><strong>" +
        esc(title) +
        "</strong><small>" +
        esc(detail) +
        '</small></div><div class="action-group">' +
        (following.fromOrders
          ? button("back-to-order", "Back to order", "secondary compact")
          : "") +
        (kind === "worker" ? watchButton(id) : "") +
        button("unfollow", "Clear selection", "secondary compact") +
        "</div>",
    );
  }
  function allDockHidden() {
    return (
      $("control-floor").classList.contains("workspace-right-closed") ||
      $("control-floor").classList.contains("workspace-focus")
    );
  }
  function draw() {
    if (routeKey() === "industry" && !allDockHidden()) works.draw(clock);
    if (!window.FarmWorld) return;
    const climate = S.estate.climate(state);
    window.FarmWorld.draw($("world"), {
      time: clock,
      elapsed: state.elapsed,
      estate: state.estate,
      weather: climate.weather,
      climate,
      landSurvey: route === "estate/land",
      roadOverlay: planner.overlayForMap(routeKey()),
      zoom,
      routes: state.settings.routes,
      levels: state.levels,
      paused: state.settings.paused,
      crew: state.crew,
      milling: state.mill.active,
      season: S.season(state),
      husbandry: {
        dairy: S.husbandry.view(state, "dairy"),
        coop: S.husbandry.view(state, "coop"),
      },
      dock: S.dock.view(state),
      waiting: state.waiting,
      focusWorker: following?.kind === "worker" ? following.id : null,
      trackWorker:
        camera === "worker" && following?.kind === "worker"
          ? following.id
          : null,
      focusTrip: following?.kind === "trip" ? following.id : null,
      focus: camera === "acre",
      hauls: state.trips.map((t) => ({
        id: t.id,
        cartId: t.cartId,
        orderId: t.orderId,
        phase: t.phase,
        purpose: t.purpose,
        item: t.item,
        qty: t.qty,
        from: t.from,
        to: t.to,
        path: t.path,
        progress: C.geo.legAt(t)?.fraction ?? t.time / t.duration,
        loaded: t.phase !== "collect" && t.purpose !== "return",
      })),
    });
    const pins = window.FarmWorld.anchors($("world"));
    const pin = (point, attributes, symbol, label) =>
      '<button class="pin" ' +
      attributes +
      ' style="left:' +
      point.x.toFixed(1) +
      "px;top:" +
      point.y.toFixed(1) +
      'px">' +
      icon(symbol) +
      esc(label) +
      "</button>";
    const markers = [];
    if (pins.hq)
      markers.push(pin(pins.hq, 'data-tab="estate"', "book", "Farm HQ"));
    const lot = state.crew.plots[state.crew.selected];
    if (pins.field && lot) {
      const job = lot.order ? " · " + C.tasks[lot.order.task] : "";
      markers.push(
        pin(
          pins.field,
          'data-facility="field"',
          "wheat",
          C.names[state.crew.selected] + job,
        ),
      );
    }
    put($("pins"), markers.join(""));
  }
  const upgradeNotes = {
    field: [
      "Robin plows and sows from the tractor. Faster field work and larger harvests keep more crops moving to the barn.",
      "A self-driving tractor plows, sows and harvests continuously. Larger loads keep your carts busy.",
    ],
    barn: [
      "Add a second cart. Each wagon hauls 8 units and the barn holds 110.",
      "Three autonomous carts haul 14 units each. Storage expands to 180.",
    ],
    mill: [
      "Mill up to 8 wheat at once and automatically start batches above your grain reserve.",
      "Mill up to 12 wheat per batch at triple the hand mill’s speed.",
    ],
    dairy: [
      "A milking machine collects milk and compost automatically and speeds production.",
      "The robotic dairy refills feed, collects milk and increases output speed.",
    ],
    coop: [
      "A collection belt gathers eggs and compost automatically and speeds laying.",
      "Automatic feeders keep the flock supplied while the egg belt collects each batch.",
    ],
    market: [
      "A delivery van cuts the travel time of sales and contract shipments by 25%.",
      "The depot delivers faster and can sell surplus while protecting current order stock.",
    ],
  };
  function upgrades(k) {
    const l = state.levels[k],
      fac = S.facilities[k],
      lock = S.upgradeLock(state, k);
    if (l === 3)
      return (
        '<div class="upbox"><span class="eyebrow">Equipment · Level 3</span><h3>' +
        tier(k) +
        '</h3><p class="hint">All equipment upgrades installed.</p></div>'
      );
    return (
      '<div class="upbox"><span class="eyebrow">Next upgrade · Level ' +
      (l + 1) +
      "</span><h3>" +
      fac.tiers[l] +
      '</h3><p class="hint">' +
      upgradeNotes[k][l - 1] +
      "</p>" +
      btn(
        "upgrade",
        "Upgrade · " + fmt(fac.costs[l - 1]),
        k,
        "",
        "primary",
        state.cash < fac.costs[l - 1] || Boolean(lock),
      ) +
      (lock ? '<p class="hint">' + lock + "</p>" : "") +
      "</div>"
    );
  }
  function pickupText(k) {
    const names = Object.entries(state.queued[k])
      .filter(([, n]) => n)
      .map(([i, n]) => n + " " + i);
    return names.length ? names.join(", ") : "Empty";
  }
  function maintenance(k) {
    if (!(k in state.wear)) return "";
    const w = state.wear[k],
      cost = Math.ceil((100 - w) * 0.55);
    return (
      '<div class="dialog-section">' +
      summary("Equipment condition", Math.round(w) + "%") +
      (w < 99
        ? btn(
            "repair",
            "Service · " + fmt(cost),
            k,
            "",
            "secondary compact",
            state.cash < cost,
          )
        : "") +
      "</div>"
    );
  }
  const C = S.crew;
  function fieldPanel() {
    const c = state.crew,
      lot = c.plots[c.selected],
      o = lot.order;
    const read = (phase) => lot.tiles.filter((t) => t.phase === phase).length;
    const bare = read("empty");
    const seedBill = S.agriculture.seedCost(lot.next, bare);
    const inputs = S.agriculture.inputs(state, c.selected);
    const { policyChoices, stockControls, orderLabel } = window.AgricultureUI;
    const dressTiles = Math.min(inputs.eligibleTiles, inputs.available);
    const choices = Object.keys(S.crops).map((k) => {
      const seedCost = S.agriculture.seedCost(k, bare || lot.tiles.length);
      return [
        k,
        S.items[k].name + " · " + (seedCost ? fmt(seedCost) : "free seed"),
      ];
    });
    const act = (v, label, style = "secondary") =>
      btn(
        v,
        label,
        "field",
        "",
        style,
        !!o ||
          (v === "sow" ? !bare : !lot.tiles.some((t) => C.eligible(t, v))) ||
          (v === "sow" && state.cash < seedBill) ||
          (v === "fertilize" && dressTiles === 0),
      );
    const phase = read("ready")
      ? read("ready") + " ripe"
      : read("growing")
        ? read("growing") + " growing"
        : "Bare soil";
    const tabs =
      c.plots.length > 1
        ? '<div class="acre-tabs" aria-label="Select an acre">' +
          c.plots
            .map(
              (_, i) =>
                '<button data-act="plot" data-val="' +
                i +
                '" aria-pressed="' +
                (i === c.selected) +
                '">' +
                C.names[i] +
                "</button>",
            )
            .join("") +
          "</div>"
        : "";
    const progress = o
      ? summary(orderLabel(S, o), o.done + " / " + o.total + " tiles") +
        gauge(o.done / o.total, C.tasks[o.task] + " order")
      : read("growing")
        ? summary("Crop growth", pct(state.field.growth)) +
          gauge(state.field.growth, "Crop growth")
        : summary("Field condition", phase);
    return (
      tabs +
      '<div class="between"><h3>' +
      C.names[c.selected] +
      '</h3><span class="badge">' +
      lot.tiles.length +
      " tiles</span></div>" +
      '<div class="field-numbers"><span><b>' +
      inputs.uncultivated +
      "</b> unplowed</span><span><b>" +
      inputs.plowed +
      "</b> plowed</span><span><b>" +
      read("growing") +
      "</b> growing</span><span><b>" +
      read("ready") +
      "</b> ripe</span></div>" +
      '<div class="order-meter">' +
      progress +
      "</div>" +
      select("crop", "field", "Seed", choices, lot.next) +
      '<div class="field-buttons">' +
      act("plow", "Plow bare soil") +
      act(
        "sow",
        "Sow " +
          S.items[lot.next].name.toLowerCase() +
          (seedBill ? " · " + fmt(seedBill) : ""),
        "primary",
      ) +
      act("harvest", "Harvest", "primary") +
      act("water", "Water") +
      act(
        "fertilize",
        dressTiles
          ? "Dress " + dressTiles + (dressTiles === 1 ? " tile" : " tiles")
          : "Dress field",
      ) +
      "</div>" +
      '<p class="hint">Sow includes plowing any unprepared tiles. ' +
      inputs.fertilized +
      " of " +
      lot.tiles.length +
      " tiles dressed this crop. " +
      (inputs.eligibleTiles && !inputs.available && !o
        ? "The selected material is out of stock."
        : "") +
      "</p>" +
      select(
        "fieldFertilizer",
        c.selected,
        "Automatic dressing",
        policyChoices,
        inputs.policy,
      ) +
      stockControls(state, inputs, { btn, fmt }) +
      '<div class="field-foot"><span>Soil ' +
      state.field.soil +
      "%</span><span>" +
      tier("field") +
      "</span></div>"
    );
  }
  const briefings = [
    [
      "Plant the first acre",
      "Choose Start field routine in Orders. Robin plows, plants wheat and brings ripe grain to the barn. For individual jobs, select the field inspector.",
    ],
    [
      "Watch the return trip",
      "Select Robin on the map to see the current job. A full basket travels to a barn bay before its wheat becomes available for sale.",
    ],
    [
      "Make the first sale",
      "Enable automatic dispatch to send wheat once it is available. The bakery pays on receipt of twelve wheat. Open the detailed order to follow a load or change the shipment size.",
    ],
  ];
  function tour() {
    const n = state.crew.tour;
    if (n >= briefings.length) return "";
    const [title, copy] = briefings[n];
    return (
      '<div class="briefing"><div><span class="eyebrow">Field notes · ' +
      (n + 1) +
      " / 3</span><strong>" +
      title +
      "</strong><p>" +
      copy +
      '</p></div><div class="brief-actions">' +
      button("tour-next", n === 2 ? "Got it" : "Next", "secondary compact") +
      (n < 2 ? button("tour-skip", "Skip", "text-button") : "") +
      "</div></div>"
    );
  }
  function crewStatus(w) {
    if (w.state === "idle") return w.cargo ? "Basket loaded" : "Available";
    if (w.state === "walk")
      return "To " + C.names[w.claim[0]] + " · tile " + (w.claim[1] + 1);
    if (w.state === "work")
      return C.tasks[w.task] + " · tile " + (w.claim[1] + 1);
    return {
      return: "Returning to barn",
      haul: "Carrying " + w.cargo + " " + w.item,
      dockWait: "Waiting for a barn bay",
      unload: "Unloading at barn",
      blocked: "Barn full · awaiting space",
    }[w.state];
  }
  function crewPanel(showHiring = true) {
    const c = state.crew;
    return (
      '<div class="crew-head"><div><span class="eyebrow">Farmstead</span><h2>Field crew</h2></div>' +
      (showHiring
        ? button("crewshop", "Hire & equip", "secondary compact")
        : "") +
      "</div>" +
      '<div class="roster">' +
      c.workers
        .map(
          (w) =>
            '<div class="person-row"><span class="worker-mark">' +
            icon("sprout") +
            '</span><div class="person-name"><button class="worker-link" data-follow-worker="' +
            w.id +
            '" title="Locate on farm map">' +
            C.people[w.id] +
            "</button><small>" +
            C.roles[w.role][0] +
            '</small></div><div class="worker-job"><small>' +
            crewStatus(w) +
            "</small>" +
            gauge(
              w.state === "idle" ? 0 : w.progress,
              C.people[w.id] + " task",
            ) +
            '</div><small class="basket-count">' +
            w.cargo +
            " / " +
            C.bag(state, w) +
            "</small></div>",
        )
        .join("") +
      "</div>" +
      '<div class="field-foot"><span>' +
      c.workers.length +
      " / " +
      C.beds(c) +
      " beds</span><span>Barn " +
      S.total(state.stock) +
      " / " +
      S.capacity(state) +
      "</span></div>"
    );
  }
  function shop(pageName = "staff") {
    const c = state.crew;
    const option = (verb, k, val, title, desc, cost, locked = false) =>
      '<div class="purchase"><div><strong>' +
      title +
      "</strong><p>" +
      desc +
      "</p></div>" +
      btn(
        verb,
        fmt(cost),
        k,
        val,
        "secondary compact",
        locked || state.cash < cost,
      ) +
      "</div>";
    let html =
      '<div class="dialog-section"><h3>Crew quarters · ' +
      c.workers.length +
      " / " +
      C.beds(c) +
      " beds</h3>";
    const descriptions = {
      hand: "Works every type of field order.",
      grower: "Sows, waters and fertilizes 65% faster.",
      reaper: "Harvests tiles 65% faster.",
      carrier: "Walks 30% faster and carries four extra units.",
    };
    for (const [role, [name, cost]] of Object.entries(C.roles))
      html += option(
        "hire",
        "",
        role,
        "Hire " + name.toLowerCase(),
        descriptions[role],
        cost,
        c.workers.length >= C.beds(c),
      );
    if (c.rooms < 4)
      html += option(
        "room",
        "",
        "",
        "Extend quarters",
        "Add two beds beside the hauling barn.",
        C.roomPrice(c),
      );
    if (pageName === "staff") return html + "</div>" + crewPanel(false);
    html = '<div class="dialog-section"><h3>Field equipment</h3>';
    if (c.tools < 3)
      html += option(
        "tools",
        "",
        "",
        C.toolNames[c.tools],
        "Shorten the working time on every tile for the whole crew.",
        C.toolPrice(c),
      );
    if (c.baskets < 3)
      html += option(
        "basket",
        "",
        "",
        c.baskets === 1 ? "Panniers" : "Field wagons",
        "Raise base carrying capacity to " +
          [0, 7, 12][c.baskets] +
          " units per worker.",
        C.basketPrice(c),
      );
    html +=
      summary(
        "Installed",
        C.toolNames[c.tools] +
          " · " +
          [4, 7, 12][c.baskets - 1] +
          " unit base load",
      ) +
      '</div><div class="dialog-section"><h3>Surveyed land · ' +
      c.plots.length +
      " / 4 acres</h3>";
    if (state.estate.status === "founded")
      html +=
        '<button class="secondary" data-tab="estate/land">Review land packages</button>';
    else if (c.plots.length < 4)
      html += option(
        "land",
        "",
        "",
        "Buy " + C.names[c.plots.length],
        "Twelve additional tiles with a road to the barn. Each acre has its own crop and order.",
        C.landPrice(c),
      );
    const sites = Object.entries(S.facilities)
      .map(
        ([k, f]) =>
          '<button class="secondary compact" data-facility="' +
          k +
          '">' +
          esc(f.name) +
          "</button>",
      )
      .join("");
    return (
      html +
      '</div><div class="dialog-section"><h3>Facility upgrades</h3><div class="action-group">' +
      sites +
      "</div></div>"
    );
  }
  function animalPanel(k) {
    const yard = S.husbandry.view(state, k),
      a = yard.species.find((row) => row.key === k),
      item = S.items[a.item].name.toLowerCase();
    return (
      '<div class="dialog-section"><div class="between"><h3>' +
      status(k) +
      '</h3><span class="badge">' +
      a.heads +
      " " +
      a.unitLabel +
      "</span></div>" +
      gauge(a.progress, "Next production cycle") +
      summary("Feeder", a.feed + " / " + a.feedMax) +
      summary("Animal comfort", Math.round(a.care) + "%") +
      summary("Ready to collect", a.ready + " " + item) +
      summary("Waiting for pickup", pickupText(k)) +
      '<div class="action-group">' +
      btn("collect", "Collect " + item, k, "", "primary", !a.canCollect) +
      btn("feed", "Fill feeder", k, "", "secondary", !a.canFeed) +
      btn(
        "care",
        k === "coop" ? "Lay bedding" : "Groom herd",
        k,
        "",
        "secondary",
        !a.canCare,
      ) +
      '</div><p class="hint">Manage feed choices, group size and yard extensions in the livestock yards.</p>' +
      agriculture.facilityLink(k) +
      "</div>"
    );
  }
  function flowRate(to) {
    return state.flow.filter((f) => f.to === to).reduce((n, f) => n + f.qty, 0);
  }
  function barnPanel() {
    const choices = [
      ["balanced", "Round robin"],
      ...S.producers.map((k) => [k, S.facilities[k].name + " first"]),
    ];
    const queued = S.producers
      .map((k) => [S.facilities[k].name, S.total(state.queued[k])])
      .filter(([, n]) => n);
    const trips = state.trips
      .map(
        (t) =>
          '<div class="route-line"><span>' +
          S.facilities[t.from].name +
          " &rsaquo; " +
          S.facilities[t.to].name +
          "</span><b>" +
          (t.purpose === "return"
            ? "Returning empty"
            : t.phase === "collect"
              ? "Picking up " + t.qty + " " + t.item
              : t.qty + " " + t.item) +
          "</b></div>" +
          gauge(t.time / t.duration, "Trip progress"),
      )
      .join("");
    return (
      '<div class="dialog-section"><h3>Cart network</h3>' +
      summary(
        "Carts on the road",
        state.trips.length + " / " + S.fleet(state),
      ) +
      summary("Capacity per cart", S.load(state) + " units") +
      summary(
        "Barn storage",
        S.total(state.stock) + " / " + S.capacity(state),
      ) +
      summary("Goods received in last minute", flowRate("barn") + " units") +
      select("priority", "barn", "Pickup priority", choices, state.priority) +
      (queued.length
        ? '<p class="notice">Waiting for a cart · ' +
          queued.map(([k, n]) => k + " (" + n + ")").join(", ") +
          "</p>"
        : "") +
      (S.total(state.stock) + S.inbound(state) >= S.capacity(state)
        ? '<p class="notice">Storage is full. Dispatch an order, sell stock, or upgrade the barn.</p>'
        : "") +
      (trips ||
        '<p class="hint">Carts start automatically when produce is ready for pickup.</p>') +
      '<p class="hint">Outgoing orders and market sales load first. Your chosen priority applies to farm pickups.</p></div>' +
      desk.dockPanel()
    );
  }
  function millPanel() {
    return (
      '<div class="dialog-section"><h3>' +
      status("mill") +
      "</h3>" +
      gauge(state.mill.progress, "Mill cycle") +
      summary("Wheat in barn", state.stock.wheat) +
      summary("Recipe", "2 wheat = 1 flour") +
      summary("Waiting for pickup", pickupText("mill")) +
      (state.mill.active
        ? summary("Batch output", state.mill.batch + " flour")
        : "") +
      (state.levels.mill >= 2
        ? select(
            "reserve",
            "mill",
            "Wheat kept in reserve",
            [0, 4, 8, 12, 16, 24].map((x) => [x, x + " units"]),
            state.mill.reserve,
          )
        : "") +
      '<div class="action-group">' +
      btn(
        "mill",
        "Start milling",
        "mill",
        "",
        "primary",
        state.mill.active || state.stock.wheat < 2,
      ) +
      "</div></div>"
    );
  }
  function stallPanel() {
    return (
      '<div class="dialog-section"><h3>Trade & dispatch</h3>' +
      summary("Sales and contract revenue", fmt(state.sales)) +
      summary("Shipped in last minute", flowRate("market") + " units") +
      '<div class="action-group">' +
      button("market", "Open market", "primary") +
      button("contract", "Current contract") +
      (state.levels.market === 3
        ? btn(
            "tradeAuto",
            "Surplus sales · " + (state.tradeAuto ? "on" : "off"),
          )
        : "") +
      "</div>" +
      (state.levels.market === 3
        ? '<p class="hint">Surplus trading keeps 12 of each item plus the outstanding demand of your accepted contract.</p>'
        : "") +
      "</div>"
    );
  }
  function facilityPanel(k) {
    if (!isBuilt(k))
      return (
        '<div class="facility-intro">' +
        sprite(k) +
        '<div><span class="eyebrow">Surveyed lot</span><h2>' +
        S.facilities[k].name +
        '</h2></div></div><p class="hint">' +
        {
          mill: "Build a mill on the processing road to grind two wheat into one flour.",
          dairy:
            "Fence the pasture and bring in a herd. Feed and groom the cows to produce milk and compost.",
          coop: "Stock the poultry yard with hens. Feed the flock and collect eggs and compost.",
        }[k] +
        "</p>" +
        btn(
          "build",
          "Build · " + fmt(C.buildCosts[k]),
          k,
          "",
          "primary",
          state.cash < C.buildCosts[k],
        )
      );
    const details =
      k === "field"
        ? fieldPanel()
        : k === "barn"
          ? barnPanel()
          : k === "mill"
            ? millPanel()
            : k === "market"
              ? stallPanel()
              : animalPanel(k);
    return (
      '<div class="facility-intro">' +
      sprite(k) +
      "<div><h2>" +
      S.facilities[k].name +
      '</h2><div class="subtle">' +
      tier(k) +
      " · Level " +
      state.levels[k] +
      "</div></div></div>" +
      details +
      maintenance(k) +
      upgrades(k)
    );
  }
  function guide() {
    const steps = [
      [
        "Found your farm",
        "At the farm headquarters, name your business, choose a land package and a first crop, then compare funding and sales terms. The clock waits while you decide. Opening the farm starts repeating fieldwork. Harvests go to the standing buyer, the spot market or your own barn, according to the choice you sign.",
      ],
      [
        "Your first county delivery",
        "A field routine plants and harvests with the available crew. Enable automatic dispatch to send the wheat to the bakery as it reaches the barn. The receipt pays when all twelve units arrive. Choose Plan for crop, priority, watering and fertilizer settings, or inspect the acre to issue one job at a time.",
      ],
      [
        "Read the ground",
        "Each crop starts with plowing. A sowing instruction sends the crew to prepare the ground first, and harvest leaves it ready for another plow pass. Watering helps crops grow faster and improves yield. Open Flow report → Field conditions to see the prepared, growing and ripe tiles across your holding.",
      ],
      [
        "Choose a dressing",
        "Each field can take compost, purchased fertilizer, either supply or no dressing. Buy fertilizer explicitly or collect compost from livestock. Automatic fieldwork uses the supplies you own and continues planting when they run out. Check standing yield in the field report to see what the plants could produce with their current care.",
      ],
      [
        "Plan a rotation",
        "Open Crops & livestock to compare eight crops on the selected parcel. Check the sowing cost, expected growth, soil effect and current buyer before you choose seed.",
      ],
      [
        "Sell a specialty",
        "The Market posts three daily buyers with a fixed quota and premium. Book what you have in the barn. Carts deliver it at the agreed price, even after the day changes. Today's local market gets cheaper as more of a single good is offered.",
      ],
      [
        "Care for your animals",
        "Fill feeders and groom cows or lay fresh bedding for hens. Comfortable animals produce faster. Collect milk and eggs for your cart, and spread the compost on your fields.",
      ],
      [
        "Track an order",
        "Orders shows what has reached the customer, what is moving, and what still needs growing. Choose a dispatch rule or send available goods yourself. Select a load or farmhand to locate it on the map. Choose Watch worker in a farmhand’s inspector for a close view as they work. Fit farm returns to the estate.",
      ],
      [
        "Read the books",
        "Ledger separates cash purchases from the cost of goods sold. Equipment is depreciated over 28 farm days. Follow product costs through milling, transfers and delivery to see which goods pay for their inputs.",
      ],
      [
        "Find the bottleneck",
        "The hauling barn shows loads in transit, pickups waiting and space left. Prioritize a facility or upgrade carts. If storage fills, sell goods or fulfill an order. The ledger reports your last minute of actual shipments.",
      ],
      [
        "Invest in equipment",
        "Hand tools give way to tractors, then autonomous fieldwork. Each facility has three tiers. Complete your first hand harvest to unlock a tractor. Three fulfilled contracts unlock advanced equipment. Service worn equipment, reserve wheat for food or contracts, and expand storage as production grows.",
      ],
      [
        "Earn the county ribbon",
        "Finish six contracts, ending at the county fair. Deliver on time for a 15% bonus. Late deliveries still earn the base reward. After the fair you can keep improving the farm and taking new orders.",
      ],
      [
        "Time and saves",
        "Space pauses the farm. Use 1, 2 or 4 for simulation speed and Escape to close a panel. A farm day lasts three simulation minutes. Closing the game or hiding its tab pauses the clock. Settings can export saves for another device.",
      ],
    ];
    steps.push(
      [
        "Open a food hub",
        "After twelve units of standing sales or the bakery delivery, commission Clover Railhead in Industry. Its roller mill, depot and powerhouse come with eight wheat. Start two flour batches and dispatch the first freight order. Open Factory facilities to change recipes, build lines and add capacity.",
      ],
      [
        "Promise a factory delivery",
        "Open Production schedule and select a buyer. Compare the projected last delivery, deadline and margin before booking. The forecast follows the current farm, production lines and freight yard. Moving a booking earlier changes which work takes priority. Goods already on vehicles keep their destination.",
      ],
      [
        "Run an automated company",
        "Hire staff in Head office. Purchasing buys inputs, production schedules batches and dispatch arranges farm pickups. Promote Production to plan intermediate goods and Dispatch to fulfill and book orders. Expand headquarters for more desks. Power shortfalls, freight queues, equipment wear, cash and cold storage all affect flow.",
      ],
      [
        "Build a regional network",
        "Two freight orders unlock Milltown Works. Five unlock Harbor Exchange. Each district has its own warehouse and fleet. Transfer goods from the freight desk. Complete twelve orders, including two in each district, to earn a national distributor charter. For an operating industrial start, choose Established cooperative in Settings.",
      ],
    );
    return (
      "<h2>Field guide</h2>" +
      button("tour-replay", "Replay field notes") +
      steps
        .map(
          ([t, d]) =>
            '<div class="guide-step"><h3>' + t + "</h3><p>" + d + "</p></div>",
        )
        .join("")
    );
  }
  function contractDetails() {
    const c = S.order(state);
    const inventory = Object.entries(c.goods)
      .map(([k]) =>
        summary(
          S.items[k].name,
          state.stock[k] +
            " in barn · " +
            S.committed(state, k) +
            " in transit",
        ),
      )
      .join("");
    return (
      contractHTML(true) +
      '<div class="dialog-section"><h3>Dispatch inventory</h3>' +
      inventory +
      '<p class="hint">The cart takes available goods from the barn. Payment arrives after the entire order reaches the market.</p></div>'
    );
  }
  function scenarioSettings() {
    const other = profile === "homestead" ? "cooperative" : "homestead";
    return (
      '<div class="dialog-section"><h3>Farm scenarios</h3><p class="hint">Each scenario has its own save. Homestead opens at the farm office. Choose land, seed, financing and a sales agreement to begin. Established cooperative opens one simulated minute into an automated shift, with a live traffic and production history.</p><button class="secondary" data-profile="' +
      other +
      '">Switch to ' +
      (other === "cooperative" ? "established cooperative" : "homestead") +
      "</button></div>"
    );
  }
  function settingsPanel() {
    return (
      '<h2>Game settings</h2><div class="dialog-section">' +
      summary(
        "Farm clock",
        isFounding() || state.settings.paused
          ? "Paused"
          : "Running at " + state.settings.speed + "×",
      ) +
      '<div class="action-group">' +
      (isFounding()
        ? ""
        : button(
            "pause",
            state.settings.paused ? "Resume farm" : "Pause farm",
          )) +
      button("sound", "Sound · " + (state.settings.sound ? "on" : "off")) +
      '</div></div><div class="dialog-section"><h3>Save your farm</h3><p class="hint">Progress saves in this browser. Export your farm to move between devices or between the hosted and offline game.</p><div class="action-group">' +
      button("export", "Export save", "primary") +
      button("import", "Import save") +
      '</div></div><div class="dialog-section"><h3>New farm</h3><p class="hint">Restart the current scenario.</p>' +
      button("resetcheck", "Start a new farm", "danger") +
      scenarioSettings() +
      "</div>"
    );
  }
  function showModal(name, k = null) {
    if (
      name === "crewshop" ||
      name === "facility" ||
      name === "contract" ||
      name === "plant"
    ) {
      closeModal();
      if (name === "plant") {
        const target = works.location();
        pageTo(industryRoute(target.district, target.view, k));
      } else
        pageTo(
          name === "crewshop"
            ? "staff"
            : name === "facility"
              ? "facility/" + k
              : "contract",
        );
      return;
    }
    modal = name;
    modalKey = k;
    feedback = "";
    renderDialog();
    if (!$("dialog").open) $("dialog").showModal();
    $("dialog").scrollTop = 0;
  }
  function closeModal() {
    if ($("dialog").open) $("dialog").close();
    modal = null;
    modalKey = null;
    feedback = "";
  }
  function renderDialog() {
    if (!modal) return;
    let h = "",
      type = "";
    if (modal === "tour") {
      type = "Field guide";
      h = tour();
    }
    if (modal === "guide") {
      type = farmName();
      h = guide();
    }
    if (modal === "settings") {
      type = "Fieldwork";
      h = settingsPanel();
    }
    if (modal === "resetcheck") {
      type = "Game settings";
      h =
        '<h2>Start a new farm?</h2><p class="hint">This replaces the farm saved in this browser. Export your current save first if you want to keep it.</p><div class="action-group">' +
        button("settings", "Keep current farm") +
        button("reset", "Start new farm", "danger") +
        "</div>";
    }
    if (modal === "win") {
      type = "County fair";
      h =
        sprite("field") +
        '<h2>Blue ribbon farm</h2><p class="hint">Your farm fulfilled all six county contracts. Your farm stays open for more orders.</p>' +
        summary("Units shipped", state.shipped) +
        summary("Farm balance", fmt(state.cash)) +
        '<div class="action-group">' +
        button("close", "Return to farm", "primary") +
        "</div>";
    }
    $("dialog-type").textContent = type;
    $("dialog").setAttribute(
      "aria-label",
      modal === "facility" ? S.facilities[modalKey].name : type,
    );
    put(
      $("dialog-content"),
      h +
        (feedback
          ? '<div class="feedback" role="status">' + esc(feedback) + "</div>"
          : ""),
    );
  }
  function buyerBoard() {
    const today = S.day(state),
      offers = S.economy.offers(state),
      tomorrow = S.economy.offers(state, today + 1);
    const cards = offers
      .map((offer) => {
        const stock = state.stock[offer.item],
          qty = Math.min(offer.remaining, stock);
        const good = S.items[offer.item].name,
          image = window.FarmWorld.itemArt(offer.item);
        return (
          '<article class="buyer-card"><header><img alt="" src="' +
          image +
          '"><div><small>' +
          good +
          "</small><h3>" +
          offer.name +
          "</h3></div></header>" +
          summary("Fixed price", fmt(offer.unit) + " / unit") +
          summary("Booked today", offer.booked + " / " + offer.limit) +
          summary("In your barn", stock + " units") +
          btn(
            "buyerOffer",
            qty
              ? "Book " + qty + " · " + fmt(qty * offer.unit)
              : offer.remaining
                ? "Awaiting " + good.toLowerCase()
                : "Quota filled",
            "",
            offer.id,
            "secondary",
            !qty,
          ) +
          "</article>"
        );
      })
      .join("");
    return (
      '<section class="sheet buyer-board"><div class="sheet-head"><h2>Local buyers</h2><span>Day ' +
      today +
      '</span></div><div class="buyer-grid">' +
      cards +
      "</div>" +
      '<p class="hint">Cart delivery pays the booked price. Tomorrow’s buyers want ' +
      tomorrow
        .map(
          (o) =>
            o.limit +
            " " +
            S.items[o.item].name.toLowerCase() +
            " at " +
            fmt(o.unit),
        )
        .join(" · ") +
      ".</p></section>"
    );
  }
  function marketPage() {
    const selected = route.split("/")[1] || "buyers";
    const tabs = Object.entries(marketTabs)
      .map(
        ([key, label]) =>
          '<button type="button" data-market-view="' +
          key +
          '" aria-pressed="' +
          (selected === key) +
          '">' +
          label +
          "</button>",
      )
      .join("");
    const content =
      selected === "spot"
        ? spotSales()
        : selected === "outgoing"
          ? outgoingLoads()
          : buyerBoard();
    return (
      '<nav class="desk-sections" aria-label="Market views">' +
      tabs +
      "</nav>" +
      content
    );
  }
  function spotSales() {
    const rows = S.keys
      .map((k) => {
        const count = state.stock[k],
          unit = S.price(state, k),
          value = count ? S.economy.quote(state, k, count).total : 0;
        return (
          '<div class="table-row"><strong>' +
          S.items[k].name +
          "</strong><span>" +
          count +
          "</span><span>" +
          fmt(unit) +
          '</span><span class="button-line">' +
          btn("sell", "Sell 1", k, 1, "secondary compact", count < 1) +
          btn(
            "sell",
            count ? "All · " + fmt(value) : "Sell all",
            k,
            count,
            "secondary compact",
            count < 1,
          ) +
          "</span></div>"
        );
      })
      .join("");
    return (
      '<section class="sheet"><div class="sheet-head"><h2>Produce market</h2><span>Day ' +
      S.day(state) +
      ' prices</span></div><div class="table-row header"><span>Produce</span><span>In barn</span><span>Unit price</span><span>Sale</span></div>' +
      rows +
      '<p class="hint">Unit price quotes the next unit. Large spot sales fill progressively lower price tiers. Yesterday’s deliveries count at half weight. The amount shown for selling all locks in when you send the load.</p></section>'
    );
  }
  function outgoingLoads() {
    const queued = [...state.trips, ...state.waiting].filter(
      (t) => t.to === "market",
    );
    return (
      '<div class="stack"><section class="panel contract">' +
      contractHTML() +
      '</section><section class="sheet"><h2>Outgoing loads</h2>' +
      (queued.length
        ? queued
            .slice(0, 6)
            .map((t) =>
              summary(
                (t.estateOutlet === "cooperative"
                  ? "Standing cooperative sale"
                  : t.buyer
                    ? "Local buyer"
                    : t.purpose === "sale"
                      ? "Spot sale"
                      : "Contract") +
                  " · " +
                  S.items[t.item].name,
                t.qty + " units",
              ),
            )
            .join("")
        : '<p class="hint">Your next sale or contract dispatch will appear here.</p>') +
      "</section></div>"
    );
  }
  function dateLabel(at) {
    return "Day " + (1 + Math.floor(at / 180));
  }
  function ledgerPage() {
    const tx = state.transactions
      .slice(0, 12)
      .map(
        (t) =>
          '<div class="log-entry"><time>' +
          dateLabel(t.at) +
          "</time><span>" +
          esc(t.why) +
          '</span><span class="money ' +
          (t.amount < 0 ? "expense" : "") +
          '">' +
          (t.amount >= 0 ? "+" : "−") +
          fmt(Math.abs(t.amount)) +
          "</span></div>",
      )
      .join("");
    const log = state.journal
      .slice(0, 7)
      .map(
        (j) =>
          '<div class="log-entry"><time>' +
          dateLabel(j.at) +
          "</time><span>" +
          esc(j.message) +
          "</span></div>",
      )
      .join("");
    return window.FarmCostUI.render(
      state,
      '<div class="ledger-grid cash-history"><section class="sheet"><div class="sheet-head"><h2>Cash history</h2><span>Lifetime</span></div>' +
        summary("Starting capital", fmt(state.industry.capital)) +
        summary(
          "Credit outstanding",
          fmt(state.estate.debt + state.industry.debt),
        ) +
        summary("Sales & contracts", fmt(state.sales)) +
        summary("Inputs, equipment & service", fmt(state.costs)) +
        summary(
          "Receipts less spending",
          (state.sales - state.costs < 0 ? "−" : "") +
            fmt(Math.abs(state.sales - state.costs)),
        ) +
        summary("Cash on hand", fmt(state.cash)) +
        '<div class="dialog-section"><h3>Transactions</h3><div class="ledger-log">' +
        (tx ||
          '<p class="ledger-empty">Your first purchase or delivery will appear here.</p>') +
        '</div></div></section><div class="stack"><section class="sheet"><h2>Farm throughput</h2>' +
        summary("Received in last minute", flowRate("barn") + " units") +
        summary("Shipped in last minute", flowRate("market") + " units") +
        summary("Lifetime produce shipped", state.shipped + " units") +
        summary("Contracts fulfilled", state.completed) +
        '</section><section class="sheet"><h2>Farm milestones</h2>' +
        (state.won
          ? '<p class="notice">County fair blue ribbon earned</p>'
          : '<p class="hint">' +
            Math.min(6, state.completed) +
            " of 6 county contracts completed</p>" +
            gauge(Math.min(1, state.completed / 6), "County contracts")) +
        (log ||
          '<p class="ledger-empty">Upgrades and completed orders appear here.</p>') +
        "</section></div></div>",
    );
  }
  function update() {
    const title = farmName();
    $("page-title").textContent = title;
    $("farm-sign").textContent = title;
    document.title = "Fieldwork · " + title;
    const climate = S.estate.climate(state);
    const minutes = Math.floor(climate.hour * 60);
    const hourText =
      String(Math.floor(minutes / 60)).padStart(2, "0") +
      ":" +
      String(minutes % 60).padStart(2, "0");
    $("farm-time").textContent = hourText;
    $("farm-time").dateTime = hourText;
    $("farm-time").title = climate.phase + " · local farm time";
    $("weather-readout").textContent = climate.weather;
    $("season").dataset.season = climate.season;
    $("day").textContent = "Day " + String(S.day(state)).padStart(2, "0");
    $("cash").textContent = fmt(state.cash);
    document.body.dataset.estateStatus = state.estate.status;
    $("season").textContent =
      S.season(state) + " · Year " + (1 + Math.floor((S.day(state) - 1) / 28));
    const weather = document.querySelector(".status-ico");
    weather.title = climate.summary;
    weather.setAttribute("aria-label", climate.summary);
    put(
      weather,
      icon(
        ["Rainy", "Heavy rain", "Overcast", "Frost"].includes(climate.weather)
          ? "cloud"
          : "sun",
      ),
    );
    put($("sound"), icon(state.settings.sound ? "sound" : "mute"));
    $("sound").setAttribute(
      "aria-label",
      state.settings.sound ? "Mute sound" : "Enable sound",
    );
    $("sound").title = $("sound").getAttribute("aria-label");
    const key = routeKey(),
      body = bodyFor(key);
    for (const id of dockBodies) $(id).hidden = id !== body;
    const compact = Object.hasOwn(stations, key);
    $("station-mount").hidden = narrow.matches || !compact;
    $("control-content").hidden = !compact;
    workspace.render();
    if (compact) control.render();
    $("control-fleet").hidden = isFounding();
    $("shift-log").hidden = isFounding();
    if (isFounding()) {
      put(
        $("shift-strip"),
        '<div class="shift-clock"><small>Farm day 1</small><strong>0:00</strong></div>' +
          '<div class="shift-kpi"><small>Farm clock</small><strong>Paused at opening</strong></div>',
      );
    } else {
      shift.render();
    }
    followPanel();
    if (key === "estate") estateUI.render();
    else if (key === "agriculture") agriculture.render();
    else if (key === "orders") desk.render();
    else if (key === "roads" || key === "flow")
      planner.render(key === "roads" ? "plan" : "flow");
    else if (key === "industry") works.render();
    else if (key === "market") put($("market-page"), marketPage());
    else if (key === "ledger") put($("ledger-page"), ledgerPage());
    else if (body === "management-panel") {
      const html =
        key === "contract"
          ? contractDetails()
          : key === "facility"
            ? facilityPanel(route.split("/")[1])
            : shop(key);
      put($("management-panel"), html);
    }
    $("routes").setAttribute("aria-pressed", String(state.settings.routes));
    $("camera").disabled = !state.crew.plots.length;
    $("routes").disabled = isFounding();
    $("camera").textContent = camera === "estate" ? "Acre view" : "Estate view";
    $("zoom").textContent = Math.round(zoom * 100) + "%";
    renderDialog();
  }
  function command(v) {
    switch (v) {
      case "dock-back":
        return dockBack();
      case "dock-home":
        if (isFounding()) return pageTo("estate");
        return inspect(selectedEntity.kind, selectedEntity.id);
      case "pause":
        if (isFounding()) return;
        state.settings.paused = !state.settings.paused;
        break;
      case "routes":
        state.settings.routes = !state.settings.routes;
        break;
      case "sound":
        state.settings.sound = !state.settings.sound;
        chime();
        break;
      case "fit":
        camera = "estate";
        zoom = 1;
        break;
      case "camera":
        camera = camera === "estate" ? "acre" : "estate";
        zoom = 1;
        break;
      case "zoomin":
        zoom = Math.min(1.6, +(zoom + 0.15).toFixed(2));
        break;
      case "zoomout":
        zoom = Math.max(0.85, +(zoom - 0.15).toFixed(2));
        break;
      case "expand":
        $("mapcard").classList.toggle("expanded");
        document.body.style.overflow = $("mapcard").classList.contains(
          "expanded",
        )
          ? "hidden"
          : "";
        break;
      case "close":
        closeModal();
        break;
      case "tour-next":
        state.crew.tour = Math.min(3, state.crew.tour + 1);
        if (state.crew.tour === 3) closeModal();
        break;
      case "tour-skip":
        state.crew.tour = 3;
        closeModal();
        break;
      case "tour-replay":
        state.crew.tour = 0;
        showModal("tour");
        break;
      case "crewshop":
      case "guide":
      case "settings":
      case "contract":
      case "resetcheck":
        showModal(v);
        break;
      case "unfollow":
        endWorkerWatch();
        following = null;
        break;
      case "orders":
        desk.openCurrent();
      // The order summary always opens the active county order.
      case "back-to-order":
        endWorkerWatch();
        following = null;
        closeModal();
        pageTo("orders");
        break;
      case "agriculture":
        closeModal();
        pageTo("agriculture");
        break;
      case "market":
        closeModal();
        pageTo("market");
        break;
      case "reset":
        state =
          profile === "cooperative" ? I.openShift() : S.fresh("homestead");
        I.init(state);
        resetViews();
        clock = state.elapsed;
        zoom = 1;
        camera = "estate";
        closeModal();
        pageTo(homeRoute(), "reset");
        toast(
          isFounding()
            ? "Your farm office is ready."
            : "A new cooperative shift is ready.",
        );
        break;
      case "export": {
        const blob = new Blob([JSON.stringify(state, null, 2)], {
            type: "application/json",
          }),
          url = URL.createObjectURL(blob),
          a = document.createElement("a");
        a.href = url;
        a.download = "fieldwork-day-" + S.day(state) + ".json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        feedback = "Farm save exported.";
        break;
      }
      case "import":
        $("save-import").click();
        break;
    }
    update();
    draw();
    save();
  }
  function perform(verb, k, val) {
    const opening = isFounding();
    const msg = S.action(state, verb, k, val);
    if (opening && !isFounding()) {
      zoom = 1;
      camera = "estate";
      clock = state.elapsed;
      pageTo("estate", "reset");
    }
    chime(verb === "upgrade");
    if (modal) feedback = msg;
    else toast(msg);
    update();
    draw();
    save();
  }
  document.addEventListener("click", (e) => {
    const jump = e.target.closest(".control-jumps a");
    if (jump) {
      e.preventDefault();
      const target = $(jump.hash.slice(1));
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "start" });
      return;
    }
    const road = e.target.closest("[data-survey-road]");
    if (road) {
      planner.click("road", road.dataset.surveyRoad);
      update();
      return;
    }
    const b = e.target.closest("button,a.brand");
    if (!b || b.disabled) return;
    if (b.classList.contains("brand")) {
      e.preventDefault();
      pageTo("farm");
      return;
    }
    if (workspace.click(b) || estateUI.click(b)) return;
    if (Object.hasOwn(marketTabs, b.dataset.marketView)) {
      pageTo(
        b.dataset.marketView === "buyers"
          ? "market"
          : "market/" + b.dataset.marketView,
      );
      return;
    }
    if (b.dataset.profile) {
      changeProfile(b.dataset.profile);
      return;
    }
    if (b.dataset.estate) {
      pageTo(
        { map: "farm", plan: "roads" }[b.dataset.estate] || b.dataset.estate,
      );
      return;
    }
    if (b.dataset.plan) {
      planner.click(b.dataset.plan, b.dataset.v);
      update();
      return;
    }
    if (b.dataset.watchWorker !== undefined) {
      watchWorker(Number(b.dataset.watchWorker));
      return;
    }
    if (b.dataset.followWorker !== undefined) {
      focusEntity("worker", Number(b.dataset.followWorker));
      return;
    }
    if (b.dataset.yardLink) {
      closeModal();
      agriculture.showSpecies(b.dataset.yardLink);
      pageTo("agriculture");
      return;
    }
    if (
      b.dataset.shiftAction === "select" ||
      b.dataset.shiftAction === "load"
    ) {
      inspect(
        b.dataset.shiftAction === "load" ? "load" : "facility",
        b.dataset.shiftId,
      );
      return;
    }
    if (
      b.dataset.shiftActor === "cart" &&
      !state.trips.some((t) => t.cartId === Number(b.dataset.shiftId))
    ) {
      inspect("cart", Number(b.dataset.shiftId));
      return;
    }
    if (control.click(b)) {
      if (b.dataset.control === "tab")
        pageTo(b.dataset.ref === "orders" ? "farm" : b.dataset.ref);
      else if (["plot-plan", "fertilizer-plan"].includes(b.dataset.control))
        pageTo("plan");
      return;
    }
    if (shift.click(b) || agriculture.click(b) || desk.click(b)) return;
    if (window.FarmCostUI.click(b)) {
      update();
      return;
    }
    if (works.click(b)) {
      if (routeKey() === "industry") {
        const where = works.location(),
          next = industryRoute(where.district, where.view, where.plant);
        if (next !== route) pageTo(next);
      }
      return;
    }
    if (b.dataset.tab) pageTo(b.dataset.tab);
    else if (b.dataset.facility) {
      if (b.closest("#pins")) inspect("plot", state.crew.selected);
      else showModal("facility", b.dataset.facility);
    } else if (b.dataset.act)
      perform(b.dataset.act, b.dataset.key, b.dataset.val);
    else if (b.dataset.do) command(b.dataset.do);
    else if (b.dataset.speed && !isFounding()) {
      state.settings.speed = Number(b.dataset.speed);
      state.settings.paused = false;
      update();
      save();
    }
  });
  document.addEventListener("input", (e) => estateUI.input(e.target));
  document.addEventListener("change", (e) => {
    const b = e.target;
    if (workspace.change(b) || estateUI.change(b)) return;
    if (planner.change(b.dataset.set, b.value)) {
      b.blur();
      update();
      return;
    }
    if (
      control.change(b) ||
      agriculture.change?.(b) ||
      desk.change(b) ||
      works.change(b)
    )
      return;
    if (b.dataset.set) {
      b.blur();
      perform(b.dataset.set, b.dataset.key, b.value);
    }
  });
  $("industry-page").addEventListener("click", (e) => {
    if (e.target.id === "factory-world")
      works.hit(e.target, e.clientX, e.clientY);
  });
  $("world").addEventListener("click", (e) => {
    const entity = window.FarmWorld?.entityHit(
      $("world"),
      e.clientX,
      e.clientY,
    );
    if (entity) {
      focusEntity(entity.type, entity.id, false);
      return;
    }
    const k = window.FarmWorld?.hit($("world"), e.clientX, e.clientY);
    if (k === "hq") pageTo("estate");
    else if (k?.startsWith("land-")) pageTo("estate/land");
    else if (k?.startsWith("plot-")) inspect("plot", Number(k.slice(5)));
    else if (k) inspect("facility", k);
  });
  $("dialog").addEventListener("close", () => {
    modal = null;
    modalKey = null;
    feedback = "";
  });
  $("dialog").addEventListener("click", (e) => {
    if (e.target === $("dialog")) {
      const b = $("dialog").getBoundingClientRect();
      if (
        e.clientX < b.left ||
        e.clientX > b.right ||
        e.clientY < b.top ||
        e.clientY > b.bottom
      )
        closeModal();
    }
  });
  document.addEventListener("keydown", (e) => {
    if (
      e.key === "Escape" &&
      $("mapcard").classList.contains("expanded") &&
      !modal
    ) {
      command("expand");
      return;
    }
    if (
      e.repeat ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.target.matches("input,select,textarea") ||
      modal
    )
      return;
    if (e.code === "Space" && !e.target.closest("button,a")) {
      e.preventDefault();
      command("pause");
    }
    if (!isFounding() && ["1", "2", "4"].includes(e.key)) {
      state.settings.speed = Number(e.key);
      state.settings.paused = false;
      save();
      update();
    }
  });
  $("save-import").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 5e6) throw Error();
      const imported = verifySave(JSON.parse(await file.text()));
      state = imported;
      resetViews();
      feedback = "Save imported. Welcome back to your farm.";
      clock = state.elapsed;
      save();
      pageTo(route, "reset");
    } catch {
      feedback =
        "This file is not a valid Fieldwork save. Your current farm is safe.";
      renderDialog();
    }
    e.target.value = "";
  });
  window.addEventListener("resize", draw);
  function restoreLocation() {
    const target = location.hash.slice(1) || homeRoute();
    if (canonicalRoute(target) !== route) pageTo(target, "browser");
  }
  window.addEventListener("popstate", restoreLocation);
  window.addEventListener("hashchange", restoreLocation);
  narrow.addEventListener("change", resizeDock);
  document.addEventListener("visibilitychange", () => {
    lastTime = performance.now();
    if (document.hidden) save();
  });
  window.addEventListener("pagehide", save);
  const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
  function frame(now) {
    const dt = Math.min(0.25, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    if (!document.hidden) {
      if (!isFounding() && !state.settings.paused) {
        const step = dt * state.settings.speed;
        const won = state.won,
          completed = state.completed;
        window.FarmShiftDisplay.observe(state);
        S.tick(state, step);
        const champion = state.industry.champion;
        I.tick(state, step);
        window.FarmShiftDisplay.observe(state);
        if (!champion && state.industry.champion) {
          chime(true);
          toast("National distributor charter earned!");
          save();
        }
        clock += step;
        if (!won && state.won) {
          showModal("win");
          chime(true);
          save();
        } else if (state.completed !== completed) {
          chime(true);
          if (modal) feedback = state.journal[0].message;
          else toast(state.journal[0].message);
          save();
        }
      }
      if (now >= nextUI) {
        update();
        nextUI = now + 400;
      }
      // Keep work and cart motion fluid independently of the slower report refresh.
      const drawInterval = motionPreference.matches ? 750
        : isFounding() || state.settings.paused ? 250 : 1000 / 30;
      const sinceDraw = now - lastDraw;
      if (sinceDraw >= drawInterval) {
        lastDraw = now - (sinceDraw % drawInterval);
        draw();
      }
      if ((saveClock += dt) >= 5) {
        save();
        saveClock = 0;
      }
    }
    requestAnimationFrame(frame);
  }
  const works = window.FactoryUI.create({
    goRoute: pageTo,
    state: () => state,
    profile: () => profile,
    put,
    icon,
    sprite,
    gauge,
    summary,
    fmt,
    esc,
    open: showModal,
    closePlant: dockBack,
    after(msg) {
      if (msg) {
        if (modal) feedback = msg;
        else toast(msg);
        chime();
      }
      update();
      draw();
      save();
    },
  });
  const desk = window.OrderDesk.create({
    state: () => state,
    put,
    btn,
    select,
    summary,
    gauge,
    fmt,
    icon,
    esc,
    sprite,
    focus: focusEntity,
    open: showModal,
    perform,
    after: () => {
      update();
      draw();
      save();
    },
  });
  const agriculture = window.AgricultureUI.create({
    state: () => state,
    put,
    btn,
    select,
    summary,
    gauge,
    fmt,
    icon,
    esc,
    sprite,
    perform,
    open: showModal,
  });
  const planner = window.FarmPlanning.create({
    state: () => state,
    put,
    btn,
    select,
    summary,
    gauge,
    fmt,
  });
  function inspect(kind, id) {
    if (kind === "hq" || (kind === "facility" && id === "hq"))
      return pageTo("estate");
    if (kind === "field") {
      kind = "plot";
      id = state.crew.selected;
    }
    if (kind === "barn") {
      kind = "facility";
      id = "barn";
    }
    pageTo("inspect/" + kind + (id === undefined ? "" : "/" + id));
  }
  const control = window.FarmControl.create({
    state: () => state,
    put,
    btn,
    select,
    summary,
    gauge,
    fmt,
    icon,
    esc,
    sprite,
    perform,
    focus: focusEntity,
    inspect,
    open: showModal,
    pageTo,
  });
  const shift = window.FarmShiftDisplay.create({
    state: () => state,
    put,
    btn,
    button,
    icon,
    fmt,
    esc,
    gauge,
    summary,
    fieldPanel,
    facilityPanel,
    crewPanel,
    crewStatus,
    watchButton,
    open: showModal,
    pageTo,
    focus: focusEntity,
    perform,
    openOrder: (id) => {
      desk.selectOrder(id);
      pageTo("orders");
    },
    managePlan: () => pageTo("plan"),
    showTab: (tab) => pageTo(tab === "orders" ? "farm" : tab),
  });
  const estateUI = window.FarmEstateUI.create({
    state: () => state,
    put,
    esc,
    icon,
    fmt,
    btn,
    select,
    gauge,
    perform,
    inspect,
    go: pageTo,
  });
  const workspace = window.FarmWorkspaceNav.create({
    founding: isFounding,
    managed: () => state.estate.status === "founded",
    put,
    esc,
    icon,
    route: () => route,
    go: pageTo,
    onLayout: draw,
  });
  resizeDock();
  clock = state.elapsed;
  pageTo(location.hash.slice(1) || homeRoute(), "browser");
  save();
  if (loadIssue)
    toast("Local save unavailable. You can import a saved farm in Settings.");
  requestAnimationFrame(frame);
})();
