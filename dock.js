/* One receiving court serves field baskets, inbound wagons and outbound loads.
   A blocked basket keeps its position in the FIFO but never occupies a bay. */
(function (root) {
  "use strict";
  const N = root.FarmNetwork || require("./network.js");
  const points = [
    [278, 147],
    [261, 139],
    [244, 131],
  ];
  const workerTicks = new WeakMap();
  const metrics = [
    "dockWait",
    "crewDockWait",
    "cartLoaded",
    "cartEmpty",
    "dockBusy",
    "dockSlots",
    "dockLoads",
  ];
  const fresh = () => ({ bays: 1, slots: [null], queue: [] });
  const price = (s) => [0, 150, 285, 0][s.dock.bays];
  const service = (actor, qty) =>
    actor === "worker" ? 0.4 + 0.1 * qty : 0.5 + 0.1 * qty;
  const worker = (s, id) => s.crew.workers.find((w) => w.id === id);
  const cart = (s, id) => s.trips.find((t) => t.cartId === id);
  function ticket(s, actor, id, mode, units) {
    const duration = service(actor, units);
    return {
      actor,
      id,
      mode,
      units,
      duration,
      remaining: duration,
      wait: 0,
      queuedAt: s.elapsed,
    };
  }
  const match = (e, actor, id) => e && e.actor === actor && e.id === id;
  function existing(s, actor, id) {
    return (
      s.dock.slots.find((e) => match(e, actor, id)) ||
      s.dock.queue.find((e) => match(e, actor, id))
    );
  }
  function migrate(s) {
    if (!s.dock) {
      s.dock = fresh();
      // Existing dispatched carts have already left the old barn.
      for (const t of Array.isArray(s.trips) ? s.trips : []) {
        if (t?.from === "barn" && ["sale", "contract"].includes(t.purpose))
          t.dockCleared = "load";
      }
      for (const w of Array.isArray(s.crew?.workers) ? s.crew.workers : []) {
        if (w.cargo > 0 && ["unload", "blocked"].includes(w.state)) {
          const e = ticket(s, "worker", w.id, "receive", w.cargo);
          if (w.state === "unload") e.remaining = e.duration * (1 - w.progress);
          s.dock.queue.push(e);
          if (w.state !== "blocked") w.state = "dockWait";
        }
      }
    }
    for (const b of Array.isArray(s.crew?.history) ? s.crew.history : []) {
      if (!b || typeof b !== "object") continue;
      for (const k of metrics) if (!(k in b)) b[k] = 0;
    }
  }
  function requestWorker(s, w) {
    if (!s.dock) migrate(s);
    if (!w.cargo || existing(s, "worker", w.id)) return;
    s.dock.queue.push(ticket(s, "worker", w.id, "receive", w.cargo));
    w.state = "dockWait";
    w.progress = 0;
    w.duration = service("worker", w.cargo);
  }
  function holdCart(s, t, mode) {
    if (!s.dock) migrate(s);
    if (t.dockCleared === mode) return false;
    if (!existing(s, "cart", t.cartId)) {
      s.dock.queue.push(ticket(s, "cart", t.cartId, mode, t.qty));
    }
    return true;
  }
  const room = (s, S) =>
    Math.max(0, S.capacity(s) - S.total(s.stock) - S.inbound(s));
  function available(s, S) {
    const promised = s.dock.slots.reduce(
      (n, e) => n + (e?.actor === "worker" ? e.units : 0),
      0,
    );
    return Math.max(0, room(s, S) - promised);
  }
  function admit(s, S) {
    const d = s.dock;
    for (let slot = 0; slot < d.bays; slot++) {
      if (d.slots[slot]) continue;
      const space = available(s, S);
      const next = d.queue.findIndex((e) => e.actor === "cart" || space > 0);
      if (next < 0) break;
      const [e] = d.queue.splice(next, 1);
      if (e.actor === "worker") {
        const w = worker(s, e.id);
        e.units = Math.min(space, w.cargo);
        e.duration = service(e.actor, e.units);
        e.remaining = Math.min(e.duration, e.remaining);
        w.state = "unload";
        w.duration = e.duration;
      }
      d.slots[slot] = e;
    }
  }
  function finish(s, S, e, sample) {
    if (e.actor === "cart") {
      cart(s, e.id).dockCleared = e.mode;
    } else {
      const w = worker(s, e.id),
        qty = Math.min(e.units, w.cargo, room(s, S));
      if (qty) {
        S.orders.source(s, "unload", w.item, qty, { workerId: w.id });
        s.stock[w.item] += qty;
        S.estate.received(s, w, qty);
        w.cargo -= qty;
        sample.received += qty;
        s.flow.push({ at: s.elapsed, from: "field", to: "barn", qty });
      }
      w.progress = 0;
      if (w.cargo) {
        // Keep FIFO seniority if only part of this basket could fit.
        const remaining = ticket(s, "worker", e.id, "receive", w.cargo);
        remaining.queuedAt = e.queuedAt;
        remaining.wait = e.wait;
        const later = s.dock.queue.findIndex((q) => q.queuedAt > e.queuedAt);
        s.dock.queue.splice(
          later < 0 ? s.dock.queue.length : later,
          0,
          remaining,
        );
        w.state = "blocked";
      } else {
        w.state = "idle";
        w.task = "";
        w.item = "";
      }
    }
    sample.dockLoads++;
  }
  function tick(s, dt, S) {
    if (!s.dock) migrate(s);
    const d = s.dock,
      sample = N.sample(s),
      handled = new Map();
    for (const e of [...d.slots, ...d.queue]) {
      if (e?.actor === "worker") handled.set(e.id, 0);
    }
    workerTicks.set(s, handled);
    sample.dockSlots += d.bays * dt;
    let left = dt;
    // Advance to the next service completion, so two short jobs can share
    // a long clock tick without losing the spare service time.
    while (left > 1e-9) {
      admit(s, S);
      const active = d.slots.filter(Boolean);
      const step = Math.min(left, ...active.map((e) => e.remaining));
      const space = available(s, S);
      for (const e of d.queue) {
        if (e.actor === "worker") {
          worker(s, e.id).state = space ? "dockWait" : "blocked";
          handled.set(e.id, handled.get(e.id) + step);
          sample[space ? "crewDockWait" : "blocked"] += step;
          if (!space) continue;
        }
        e.wait += step;
        sample.dockWait += step;
      }
      for (let i = 0; i < d.slots.length; i++) {
        const e = d.slots[i];
        if (!e) continue;
        e.remaining = Math.max(0, e.remaining - step);
        sample.dockBusy += step;
        if (e.actor === "worker") {
          worker(s, e.id).progress = 1 - e.remaining / e.duration;
          handled.set(e.id, handled.get(e.id) + step);
          sample.unload += step;
        }
        if (e.remaining <= 1e-9) {
          d.slots[i] = null;
          finish(s, S, e, sample);
        }
      }
      left -= step;
    }
    for (const used of handled.values()) sample.idle += Math.max(0, dt - used);
  }
  const handled = (s, w) => workerTicks.get(s)?.has(w.id) || false;
  function action(s, verb, S) {
    if (verb !== "dockBay") return null;
    if (!s.dock) migrate(s);
    const cost = price(s);
    if (!cost) return "All three loading bays are installed.";
    if (s.cash < cost)
      return "Need $" + (cost - s.cash) + " more for the loading bay.";
    S.ledger(s, -cost, "Loading bay " + (s.dock.bays + 1), "capital");
    s.dock.bays++;
    s.dock.slots.push(null);
    return "Loading bay " + s.dock.bays + " opened.";
  }
  function view(s) {
    const d = s.dock || fresh();
    return {
      bays: d.bays,
      bayPoints: points.slice(0, d.bays),
      slots: d.slots.map(
        (e, i) => e && { ...e, state: "service", point: points[i] },
      ),
      queue: d.queue.map((e, i) => ({
        ...e,
        state:
          e.actor === "worker" && worker(s, e.id)?.state === "blocked"
            ? "blocked"
            : "queued",
        point: [
          290 + 13 * (i % 4) - Math.floor(i / 4) * 8,
          156 + 6.5 * (i % 4) + Math.floor(i / 4) * 6,
        ],
      })),
    };
  }
  function verify(s) {
    const d = s.dock;
    if (
      !d ||
      !Number.isInteger(d.bays) ||
      d.bays < 1 ||
      d.bays > 3 ||
      !Array.isArray(d.slots) ||
      d.slots.length !== d.bays ||
      !Array.isArray(d.queue) ||
      d.queue.length > 11 ||
      !Array.isArray(s.crew?.workers) ||
      !Array.isArray(s.trips)
    )
      return false;
    const seen = new Set();
    for (const e of d.slots.filter((x) => x !== null).concat(d.queue)) {
      if (
        !e ||
        !["worker", "cart"].includes(e.actor) ||
        !Number.isInteger(e.id) ||
        !["load", "receive"].includes(e.mode) ||
        !Number.isInteger(e.units) ||
        e.units < 1 ||
        e.units > 24 ||
        ![e.queuedAt, e.duration, e.remaining, e.wait].every(
          (n) => Number.isFinite(n) && n >= 0,
        ) ||
        e.queuedAt > s.elapsed + 1e-6 ||
        e.duration <= 0 ||
        e.duration > 6 ||
        e.remaining > e.duration + 1e-6
      )
        return false;
      const key = e.actor + ":" + e.id;
      if (seen.has(key)) return false;
      seen.add(key);
      if (e.actor === "worker") {
        const w = worker(s, e.id);
        if (
          e.mode !== "receive" ||
          !w ||
          !w.cargo ||
          w.cargo < e.units ||
          !["unload", "dockWait", "blocked"].includes(w.state)
        )
          return false;
      } else {
        const t = cart(s, e.id);
        if (
          !t ||
          t.qty !== e.units ||
          t.dockCleared === e.mode ||
          (e.mode === "load"
            ? t.from !== "barn" || !["sale", "contract"].includes(t.purpose)
            : t.to !== "barn" || t.purpose !== "pickup")
        )
          return false;
      }
    }
    for (const w of s.crew.workers) {
      if (
        ["unload", "dockWait", "blocked"].includes(w.state) &&
        !seen.has("worker:" + w.id)
      )
        return false;
    }
    return s.trips.every(
      (t) =>
        t.dockCleared === undefined ||
        ["load", "receive"].includes(t.dockCleared),
    );
  }
  const api = {
    fresh,
    migrate,
    verify,
    holdCart,
    requestWorker,
    handled,
    tick,
    action,
    price,
    view,
    points,
  };
  root.FarmDock = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
