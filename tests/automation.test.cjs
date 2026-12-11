const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../dist/sim.js");
const I = require("../dist/industry.js");
const K = require("../dist/costing.js");
const load = (
  kind,
  item,
  qty,
  to,
  active = false,
  time = 0,
  duration = 16,
) => ({ kind, item, qty, to, active, time, duration, unit: 0 });
function factory(order = 2) {
  const s = I.established(),
    d = s.industry.regions[0];
  d.orders = order;
  d.delivered = {};
  d.freight = [];
  d.booked = true;
  for (const k of I.goods) d.stock[k] = 0;
  for (const k of S.keys) s.stock[k] = 0;
  for (const k of Object.keys(s.industry.offices)) s.industry.offices[k] = 0;
  s.industry.offices.planning = 2;
  return [s, d];
}
function tick(s, seconds) {
  for (let t = 0; t < seconds; t += 0.25) {
    S.tick(s, 0.25);
    I.tick(s, 0.25);
  }
}
test("a biscuit order nets reserved output and running butter before asking for milk", () => {
  const [s, d] = factory();
  d.stock.cheese = 4;
  d.stock.flour = 4;
  d.stock.eggs = 4;
  d.freight.push(
    { ...load("contract", "biscuits", 1, -1, true), bookingId: d.production.primaryId },
    load("supplier", "milk", 2, 0, true),
  );
  d.plants.creamery.job = { recipe: "butter", runs: 1, progress: 0.5 };
  let rows = I.coverage(s, 0);
  assert.deepEqual(
    [rows.biscuits.total, rows.biscuits.outbound, rows.biscuits.shortage],
    [4, 1, 3],
  );
  assert.equal(rows.butter.wip, 2);
  assert.deepEqual(rows.butter.parents, { biscuits: 2 });
  assert.equal(rows.milk, undefined);
  d.plants.creamery.job = null;
  rows = I.coverage(s, 0);
  assert.deepEqual(rows.butter.inputs, { milk: 4 });
  assert.deepEqual([rows.milk.inbound, rows.milk.shortage], [2, 2]);
  s.industry.offices.supply = 1;
  s.cash = I.supplier(s, 0, "milk") + 50;
  I.action(s, 0, "cashFloor", "", 50);
  K.open(s, true);
  tick(s, 4);
  const shipments = d.freight.filter(
    (t) => t.kind === "supplier" && t.item === "milk",
  );
  assert.equal(
    shipments.reduce((n, t) => n + t.qty, 0),
    3,
  );
  assert.equal(s.cash, 50);
  assert.match(
    d.decisions.find((e) => e.policy === "supply").msg,
    /Milk.*\$50/,
  );
  const msg = d.decisions.find((e) => e.policy === "planning");
  assert.match(msg.msg, /Milk/);
  assert.ok(msg.eta.at > s.elapsed);
  assert.equal(msg.good, "milk");
  assert.equal(I.verify(s.industry), true);
});
test("coverage allocates each delivered, outbound, stored, processing and inbound unit once", () => {
  const [s, d] = factory(4);
  d.delivered.bread = 1;
  d.stock.bread = 1;
  d.plants.bakery.job = { recipe: "bread", runs: 1, progress: 0.5 };
  d.freight = [{ ...load("contract", "bread", 1, -1, true), bookingId: d.production.primaryId }];
  s.industry.regions[1].freight.push(load("transfer", "bread", 1, 0, true));
  const row = I.coverage(s, 0).bread;
  assert.equal(row.ordered, 6);
  assert.deepEqual(row.parents, { hamper: 2 });
  assert.deepEqual(
    [
      row.total,
      row.delivered,
      row.outbound,
      row.stock,
      row.wip,
      row.inbound,
      row.shortage,
    ],
    [8, 1, 1, 1, 2, 1, 2],
  );
  assert.equal(row.shortage, I.plan(s, 0).bread);
});
test("freight and processing estimates agree with the current queue and power rate", () => {
  const [s, d] = factory(0);
  d.plants.depot.level = 1;
  d.freight = [
    load("supplier", "milk", 1, 0, true, 3, 8),
    load("supplier", "eggs", 1, 0),
    load("supplier", "wheat", 1, 0),
  ];
  assert.equal(I.nextMaterial(s, 0, "wheat").seconds, 37);
  d.plants.mill.job = { recipe: "flour", runs: 1, progress: 0.5 };
  const before = I.nextMaterial(s, 0, "flour").seconds;
  tick(s, 0.5);
  assert.ok(
    Math.abs(before - I.nextMaterial(s, 0, "flour").seconds - 0.5) < 1e-8,
  );
});
test("policy decisions persist, suppress unchanged reviews and migrate legacy districts", () => {
  const [s, d] = factory(0);
  for (const key of Object.keys(s.industry.offices))
    s.industry.offices[key] = 0;
  K.open(s, true);
  tick(s, 2);
  const steady = structuredClone(d.decisions);
  tick(s, 12);
  assert.deepEqual(d.decisions, steady);
  for (let n = 0; n < 60; n++) {
    d.policies.planning = !d.policies.planning;
    s.industry.offices.planning = 1;
    tick(s, 2);
  }
  assert.equal(d.decisions.length, 24);
  const restored = JSON.parse(JSON.stringify(s));
  assert.ok(I.verify(restored.industry));
  tick(s, 2);
  tick(restored, 2);
  assert.deepEqual(restored.industry, s.industry);
  delete restored.industry.regions[0].decisions;
  delete restored.industry.regions[0].cashFloor;
  assert.ok(I.verify(restored.industry));
  I.init(restored);
  assert.deepEqual(restored.industry.regions[0].decisions, []);
  assert.equal(restored.industry.regions[0].cashFloor, 0);
  restored.industry.regions[0].decisions = [{ policy: "<script>" }];
  assert.equal(I.verify(restored.industry), false);
});
test("a cooperative shift opens with verifiable farm orders, freight and cost basis", () => {
  const s = I.openShift();
  assert.equal(s.orderBook.active.index, s.contract.index);
  assert.equal(s.costing.openingCash, 3200);
  assert.ok(I.verify(s.industry));
  assert.ok(S.orders.verify(s));
  assert.ok(K.verify(s));
  const copy = JSON.parse(JSON.stringify(s));
  tick(s, 30);
  tick(copy, 30);
  assert.deepEqual(copy, s);
  assert.ok(K.verify(copy));
});
