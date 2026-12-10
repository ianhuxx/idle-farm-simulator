const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../dist/sim.js");
const D = S.dock;
const report = (s) => S.crew.geo.report(s, 60);
function advance(s, seconds) {
  for (let n = 0; n < Math.round(seconds * 20); n++) S.tick(s, 0.05);
}
function until(s, condition, limit = 60) {
  for (let n = 0; n < limit * 20 && !condition(); n++) S.tick(s, 0.05);
  assert.ok(condition(), "Dock event timed out");
}
function basket(s, id, units = 4) {
  const w = s.crew.workers[id];
  w.cargo = units;
  w.item = "wheat";
  D.requestWorker(s, w);
}
function arrivals() {
  const s = S.fresh();
  S.action(s, "hire", "", "hand");
  s.stock.corn = 4;
  basket(s, 0);
  S.action(s, "sell", "corn", 4);
  S.tick(s, 0.05);
  basket(s, 1);
  return s;
}

test("workers and carts share a FIFO; an outbound cart waits in place before departure", () => {
  const s = arrivals();
  assert.equal(s.dock.slots[0].id, 0);
  assert.deepEqual(
    s.dock.queue.map((e) => e.actor),
    ["cart", "worker"],
  );
  assert.equal(s.trips[0].time, 0);
  advance(s, 0.25);
  assert.equal(s.trips[0].time, 0);
  assert.equal(report(s).cartLoaded, 0);
  assert.equal(report(s).cartEmpty, 0);
  assert.ok(D.verify(s));
  assert.ok(report(s).dockWait >= 0.45);
  assert.equal(Object.keys(report(s).roads).length, 0);
  const v = D.view(s);
  assert.equal(
    new Set([v.slots[0], ...v.queue].map((e) => e.point.join(","))).size,
    3,
  );
  const restored = JSON.parse(JSON.stringify(s));
  until(s, () => s.dock.slots[0]?.actor === "cart");
  assert.equal(s.stock.wheat, 4);
  assert.equal(s.dock.queue[0].id, 1);
  advance(s, 14);
  until(restored, () => restored.elapsed >= s.elapsed - 0.001);
  assert.deepEqual(restored, s);
  assert.equal(s.stock.wheat, 8);
  assert.equal(s.shipped, 4);
  assert.ok(report(s).cartLoaded > 0);
  assert.ok(report(s).cartEmpty > 0);
});

test("an added loading bay increases simultaneous service and reduces measured queue time", () => {
  const single = arrivals(),
    doubled = structuredClone(single);
  const cash = doubled.cash;
  S.action(doubled, "dockBay");
  assert.equal(cash - doubled.cash, 150);
  advance(doubled, 0.2);
  assert.deepEqual(
    doubled.dock.slots.map((e) => e.actor),
    ["worker", "cart"],
  );
  for (const s of [single, doubled])
    until(s, () => s.stock.wheat === 8 && s.trips[0].time > 0);
  assert.ok(doubled.elapsed < single.elapsed - 0.7);
  assert.ok(report(doubled).dockWait < report(single).dockWait);
  assert.equal(report(single).dockLoads, 3);
  assert.equal(report(doubled).dockLoads, 3);
  assert.ok(report(doubled).dockBusy <= report(doubled).dockSlots);
  S.action(doubled, "dockBay");
  assert.equal(doubled.dock.bays, 3);
  const maxCash = doubled.cash;
  S.action(doubled, "dockBay");
  assert.equal(doubled.cash, maxCash);
});

test("a storage-blocked basket retains its remainder and leaves the bay open for outbound loads", () => {
  const s = S.fresh();
  s.stock.corn = S.capacity(s);
  basket(s, 0);
  advance(s, 1);
  assert.equal(s.crew.workers[0].state, "blocked");
  assert.equal(s.dock.slots[0], null);
  assert.equal(report(s).dockWait, 0);
  assert.ok(report(s).blocked >= 0.95);
  S.action(s, "sell", "corn", 1);
  until(s, () => s.trips.some((t) => t.dockCleared === "load"));
  assert.equal(s.stock.wheat, 1);
  assert.equal(s.crew.workers[0].cargo, 3);
  assert.equal(S.total(s.stock), S.capacity(s));
  assert.equal(s.crew.workers[0].state, "blocked");
  S.action(s, "sell", "corn", 3);
  until(s, () => !s.crew.workers[0].cargo);
  assert.equal(s.stock.wheat, 4);
  assert.equal(S.total(s.stock), S.capacity(s));
});

test("inbound farm freight retains its reserved space until receiving service completes", () => {
  const s = S.fresh();
  s.queued.mill.flour = 4;
  until(s, () =>
    D.view(s).queue.some((e) => e.actor === "cart" && e.mode === "receive"),
  );
  assert.equal(s.stock.flour, 0);
  assert.equal(S.inbound(s), 4);
  advance(s, 0.2);
  assert.equal(s.stock.flour, 0);
  assert.equal(s.dock.slots[0].mode, "receive");
  const saved = structuredClone(s);
  advance(s, 2);
  advance(saved, 2);
  assert.deepEqual(saved, s);
  assert.equal(s.stock.flour, 4);
  assert.equal(S.inbound(s), 0);
  assert.equal(report(s).received, 4);
});

test("legacy mid-unload baskets and moving carts resume without duplicate cargo or loading", () => {
  const s = S.fresh(),
    w = s.crew.workers[0];
  s.stock.corn = 2;
  S.action(s, "sell", "corn", 2);
  until(s, () => s.trips.some((t) => t.time > 1));
  delete s.dock;
  delete s.trips[0].dockCleared;
  for (const b of s.crew.history)
    for (const k of [
      "dockWait",
      "crewDockWait",
      "cartLoaded",
      "cartEmpty",
      "dockBusy",
      "dockSlots",
      "dockLoads",
    ])
      delete b[k];
  Object.assign(w, { state: "unload", item: "wheat", cargo: 2, progress: 0.5 });
  D.migrate(s);
  assert.ok(D.verify(s));
  assert.ok(S.crew.verify(s.crew));
  assert.equal(s.trips[0].dockCleared, "load");
  const duplicate = structuredClone(s);
  duplicate.dock.queue.push(structuredClone(duplicate.dock.queue[0]));
  assert.equal(D.verify(duplicate), false);
  advance(s, 0.4);
  assert.equal(s.stock.wheat, 2);
  assert.equal(w.cargo, 0);
  assert.ok(D.verify(s));
});
