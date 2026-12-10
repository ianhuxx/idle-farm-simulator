const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../dist/sim.js");
const V = (s) => S.orders.view(s);
const tick = (s) => S.tick(s, 0.1);
const change = (s, policy) => S.action(s, "orderPolicy", "", policy);
function until(s, fn, limit = 300) {
  for (let i = 0; i < limit * 10; i++) {
    if (fn()) return;
    tick(s);
  }
  assert.ok(fn(), "Timed out awaiting simulated event");
}
function setOrder(index) {
  const s = S.fresh();
  s.contract = { index, accepted: true, started: 0, delivered: {} };
  s.completed = index;
  S.orders.init(s);
  return s;
}

test("order coverage uses disjoint quantities and keeps real source events separate from reservations", () => {
  const s = S.fresh(),
    t = s.crew.plots[0].tiles[0],
    w = s.crew.workers[0];
  Object.assign(t, { phase: "ready", growth: 1 });
  w.item = "wheat";
  w.cargo = 3;
  s.stock.wheat = 5;
  const totals = V(s).totals;
  assert.equal(totals.barn, 5);
  assert.equal(totals.carry, 3);
  assert.equal(totals.field, S.crew.amount(s, t, 0));
  assert.equal(totals.delivered, 0);
  assert.equal(
    totals.barn + totals.carry + totals.field + totals.missing,
    totals.required,
  );
  S.action(s, "dispatch");
  const r = V(s);
  assert.equal(r.totals.reserved, 5);
  assert.equal(r.totals.barn, 0);
  assert.equal(r.totals.transit, 0);
  assert.deepEqual(
    r.loads.map((l) => l.qty),
    [4, 1],
  );
  assert.ok(S.orders.verify(s));
});

test("actual tile, basket, dispatch and settlement events follow a playable harvest", () => {
  const s = S.fresh();
  S.action(s, "sow");
  until(s, () => s.crew.plots[0].tiles.every((t) => t.phase === "ready"));
  S.action(s, "harvest");
  until(s, () => s.stock.wheat >= 12);
  const activity = V(s).events.filter((e) => e.supply);
  assert.ok(
    activity.some(
      (e) => e.type === "harvest" && e.qty > 0 && Number.isInteger(e.tile),
    ),
  );
  assert.ok(
    activity.some((e) => e.type === "unload" && e.qty > 0 && e.workerId === 0),
  );
  S.action(s, "dispatch");
  const ids = V(s).loads.map((l) => l.id);
  const originalCash = s.cash;
  until(s, () => V(s).loads.some((l) => l.stage === "transit"));
  const live = V(s).loads.find((l) => l.stage === "transit");
  assert.ok(live.etaAt > s.elapsed);
  assert.equal(live.tripId, live.id);
  assert.equal(s.cash, originalCash);
  const saved = JSON.parse(JSON.stringify(s));
  assert.ok(S.orders.verify(saved));
  until(saved, () => saved.completed === 1);
  const past = V(saved).history[0];
  assert.equal(past.id, "F-0001");
  assert.deepEqual(
    past.loads.map((l) => l.id),
    ids,
  );
  assert.ok(past.loads.every((l) => l.stage === "delivered"));
  assert.equal(past.delivered.wheat, 12);
  assert.equal(saved.cash, originalCash + past.paid);
  assert.equal(past.events.filter((e) => e.type === "paid").length, 1);
  assert.ok(past.events.some((e) => e.type === "unload"));
  assert.ok(S.orders.verify(saved));
});

test("available, minimum and full-cart rules reserve only eligible lots and allow final item remainder", () => {
  const available = S.fresh();
  change(available, "available");
  available.stock.wheat = 1;
  tick(available);
  assert.deepEqual(
    V(available).loads.map((l) => l.qty),
    [1],
  );
  const s = setOrder(3);
  s.levels.barn = 2;
  change(s, "full-cart");
  s.stock.corn = 7;
  s.stock.milk = 5;
  tick(s);
  assert.equal(V(s).loads.length, 0);
  s.stock.corn = 10;
  s.stock.milk = 6;
  tick(s);
  assert.deepEqual(
    V(s).loads.map((l) => [l.item, l.qty]),
    [
      ["corn", 8],
      ["milk", 6],
    ],
  );
  assert.equal(s.stock.corn, 2);
  s.stock.corn += 2;
  tick(s);
  assert.deepEqual(
    V(s).loads.map((l) => l.qty),
    [8, 6, 4],
  );
  until(s, () => s.completed === 4);
  const m = S.fresh();
  change(m, "minimum");
  S.action(m, "orderMinimum", "", 3);
  m.stock.wheat = 6;
  tick(m);
  assert.deepEqual(
    V(m).loads.map((l) => l.qty),
    [4],
  );
  m.stock.wheat += 1;
  tick(m);
  assert.deepEqual(
    V(m).loads.map((l) => l.qty),
    [4, 3],
  );
  m.stock.wheat = 5;
  tick(m);
  assert.deepEqual(
    V(m).loads.map((l) => l.qty),
    [4, 3, 4, 1],
  );
});

test("full-order staging releases an order larger than the barn, and manual override releases a partial booking", () => {
  const s = setOrder(5);
  change(s, "full-order");
  const qa = Object.entries(S.order(s).goods);
  assert.ok(qa.reduce((a, [k, n]) => a + n, 0) > S.capacity(s));
  for (const [k, n] of qa) {
    s.stock[k] = n;
    tick(s);
    if (k !== qa.at(-1)[0]) {
      assert.equal(V(s).totals.transit, 0);
      assert.equal(s.trips.length, 0);
    }
  }
  until(s, () => s.completed === 6, 600);
  assert.ok(S.orders.verify(s));
  const o = S.fresh();
  change(o, "full-order");
  o.stock.wheat = 2;
  tick(o);
  assert.equal(o.trips.length, 0);
  S.action(o, "dispatch");
  tick(o);
  assert.equal(o.trips[0].qty, 2);
  assert.equal(o.trips[0].purpose, "contract");
  until(o, () => o.contract.delivered.wheat === 2);
  assert.ok(S.orders.verify(o));
});

test("old loaded and waiting consignments migrate without new charges or a second dock stop", () => {
  const s = S.fresh();
  delete s.orderBook;
  delete s.dock;
  s.elapsed = 50;
  s.contract.delivered.wheat = 2;
  const trip = {
    from: "barn",
    to: "market",
    time: 3,
    duration: 7,
    item: "wheat",
    qty: 4,
    purpose: "contract",
  };
  s.trips = [trip];
  s.waiting = [
    { from: "barn", to: "market", item: "wheat", qty: 6, purpose: "contract" },
  ];
  S.orders.init(s);
  S.dock.migrate(s);
  const v = V(s);
  assert.deepEqual(
    v.loads.map((l) => l.qty),
    [4, 4, 2],
  );
  assert.deepEqual(v.totals, {
    required: 12,
    delivered: 2,
    transit: 4,
    reserved: 6,
    barn: 0,
    carry: 0,
    field: 0,
    missing: 0,
  });
  assert.equal(trip.dockCleared, "load");
  assert.equal(trip.cartId, 0);
  assert.ok(S.orders.verify(s));
  const invalid = JSON.parse(JSON.stringify(s));
  invalid.waiting[0].qty = 3;
  assert.equal(S.orders.verify(invalid), false);
  until(s, () => s.completed === 1);
  assert.ok(S.orders.verify(s));
  assert.equal(s.sales, V(s).history[0].paid);
  assert.ok(s.elapsed <= S.contracts[0].due);
  assert.equal(s.sales, 185 + 28); // The staged delivery earns the on-time bakery bonus.
});
