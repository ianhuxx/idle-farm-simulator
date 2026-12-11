const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../dist/sim.js");
const I = require("../dist/industry.js");
const K = require("../dist/costing.js");

function district() {
  const s = I.established(),
    d = s.industry.regions[0];
  d.booked = false;
  for (const key of I.goods) d.stock[key] = 0;
  for (const key of S.keys) s.stock[key] = 0;
  for (const key of Object.keys(d.policies)) d.policies[key] = false;
  K.open(s, true);
  return [s, d];
}
function run(s, seconds, districtOnly = false) {
  for (let t = 0; t < seconds; t += 0.25) {
    // Isolate regional cash flows in the two invoice reconciliation tests.
    if (districtOnly) s.elapsed += 0.25;
    else S.tick(s, 0.25);
    I.tick(s, 0.25);
  }
}

test("specialty offers leave the seed campaign and active buyer untouched across saves", () => {
  const [s, d] = district();
  d.orders = 8;
  const original = I.info(s, 0);
  I.action(s, 0, "book");
  I.action(s, 0, "outlet", "", "arable");
  assert.deepEqual(I.info(s, 0), original);
  const old = JSON.parse(JSON.stringify(s));
  for (const r of old.industry.regions) {
    delete r.outlet;
    delete r.bookedOutlet;
    delete r.outletFills;
    r.stock = Object.fromEntries(Object.entries(r.stock).filter(([, n]) => n));
  }
  assert.ok(I.verify(old.industry));
  I.init(old);
  assert.deepEqual(I.info(old, 0), original);
  assert.equal(old.industry.regions[0].stock.oatcakes, 0);
  assert.ok(K.verify(old));
  old.industry.regions[0].stock.unregistered = 1;
  assert.equal(I.verify(old.industry), false);

  const d2 = JSON.parse(JSON.stringify(s));
  I.init(d2);
  assert.deepEqual(I.info(d2, 0), original);
  assert.equal(d2.industry.regions[0].outlet, "arable");
  assert.equal(I.info(d2, 0, "arable").name, "Breakfast grain pallets");
  d2.industry.regions[0].outletFills.arable = 9;
  assert.equal(I.verify(d2.industry), false);
});

test("grower grain travels through a real mill and wholesale sale at its actual booked margin", () => {
  const [s, d] = district(),
    before = s.cash;
  for (const key of [
    "oats",
    "barley",
    "peas",
    "potatoes",
    "sunflower",
    "wool",
    "goatMilk",
    "duckEggs",
  ])
    assert.ok(I.raw.includes(key) && I.supplier(s, 0, key) > 0);
  const unit = I.supplier(s, 0, "oats");
  assert.match(I.action(s, 0, "supplier", "oats", 4), /Booked 4/);
  assert.equal(d.stock.oats, 0);
  run(s, 16, true);
  assert.equal(d.stock.oats, 4);
  I.action(s, 0, "recipe", "mill", "oatmeal");
  I.action(s, 0, "start", "mill");
  const job = d.plants.mill.job,
    cost = 4 * unit + 2;
  assert.equal(job.costBasis, cost);
  assert.equal(d.stock.oats, 0);
  assert.equal(I.recipeCost(s, 0, "oatmeal"), cost / 3);
  run(s, 13, true);
  assert.equal(d.stock.oatmeal, 3);
  const price = I.gross(s, 0, "oatmeal");
  I.action(s, 0, "sale", "oatmeal", 3);
  assert.equal(d.stock.oatmeal, 0);
  run(s, 19, true);
  const sold = K.report(s).saleRows.find((r) => r.key === "oatmeal");
  assert.equal(sold.qty, 3);
  assert.equal(sold.basis, cost);
  assert.equal(sold.contribution, 3 * price - cost);
  assert.ok(sold.contribution > 0);
  assert.equal(s.cash - before, sold.contribution);
  assert.ok(K.verify(s));
});

test("a pasture contract pays only upon arrival, tracks both cargo bases, then advances its own buyer", () => {
  const [s, d] = district();
  const staple = I.info(s, 0);
  I.action(s, 0, "outlet", "", "pasture");
  I.action(s, 0, "book");
  const tender = I.info(s, 0);
  assert.deepEqual(tender.goods, { yarn: 3, chevre: 2 });
  assert.deepEqual(I.coverage(s, 0).wool.parents, { yarn: 6 });
  assert.deepEqual(I.coverage(s, 0).goatMilk.parents, { chevre: 6 });
  const costs =
    6 * (I.supplier(s, 0, "wool") + I.supplier(s, 0, "goatMilk")) + 10;
  const before = s.cash;
  I.action(s, 0, "supplier", "wool", 6);
  I.action(s, 0, "supplier", "goatMilk", 6);
  // Ingredients enter production stock after both trucks clear receiving.
  for (let t = 0; t < 40 && (d.stock.wool < 6 || d.stock.goatMilk < 6); t++)
    run(s, 1, true);
  assert.deepEqual([d.stock.wool, d.stock.goatMilk], [6, 6]);
  I.action(s, 0, "recipe", "packing", "yarn");
  I.action(s, 0, "recipe", "creamery", "chevre");
  for (let n = 0; n < 3; n++) {
    I.action(s, 0, "start", "packing");
    if (n < 2) I.action(s, 0, "start", "creamery");
    run(s, 22, true);
  }
  assert.deepEqual([d.stock.yarn, d.stock.chevre], [3, 2]);
  assert.equal(s.cash, before - costs);
  I.action(s, 0, "dispatch");
  I.action(s, 0, "outlet", "", "larder");
  assert.deepEqual(I.info(s, 0), tender);
  const restored = JSON.parse(JSON.stringify(s));
  I.init(restored);
  run(restored, 20, true);
  const r = restored.industry.regions[0],
    receipts = K.report(restored).saleRows;
  const reward = tender.reward + Math.round(tender.reward * 0.12);
  assert.equal(
    receipts.reduce((a, v) => a + v.contractRevenue, 0),
    reward,
  );
  assert.equal(
    receipts.reduce((a, v) => a + v.basis, 0),
    costs,
  );
  assert.equal(restored.cash - before, reward - costs);
  assert.ok(K.verify(restored));
  assert.equal(r.outletFills.pasture, 1);
  assert.equal(I.info(restored, 0).outlet, "larder");
  assert.equal(
    I.info(restored, 0, "pasture").name,
    "Fleece and yarn consignment",
  );
  assert.deepEqual(I.info(restored, 0, "standard"), staple);
});

test("mixed poultry recipes reserve available eggs once, share intermediate demand, and dispatch the finished biscuits", () => {
  const [s, d] = district();
  d.orders = 2;
  d.booked = true;
  Object.assign(d.stock, {
    flour: 4,
    butter: 2,
    eggs: 2,
    duckEggs: 1,
    cheese: 4,
  });
  K.open(s, true);
  const plan = I.coverage(s, 0);
  assert.deepEqual(plan.biscuits.batches, { biscuits: 1, duckBiscuits: 1 });
  assert.deepEqual(plan.biscuits.inputs, {
    flour: 4,
    butter: 2,
    eggs: 2,
    duckEggs: 1,
  });
  d.policies.planning = true;
  run(s, 45);
  assert.equal(d.stock.biscuits, 4);
  assert.equal(d.stock.eggs + d.stock.duckEggs, 0);
  assert.deepEqual(I.coverage(s, 0).biscuits.batches, {});
  I.action(s, 0, "dispatch");
  run(s, 20);
  assert.equal(d.orders, 3);
  assert.ok(K.verify(s));
});
test("larder freight plans the oil, grain and livestock input shared between finished goods", () => {
  const [s, d] = district();
  I.action(s, 0, "outlet", "", "larder");
  I.action(s, 0, "book");
  const rows = I.coverage(s, 0);
  assert.deepEqual(rows.larderBox.inputs, {
    vegBox: 2,
    pearledBarley: 2,
    chevre: 2,
  });
  assert.deepEqual(rows.sunflowerOil.parents, { vegBox: 1, oatcakes: 1 });
  assert.equal(rows.sunflower.total, 3);
  assert.equal(rows.oats.total, 4);
  assert.equal(rows.goatMilk.total, 6);
  assert.equal(rows.duckEggs.total, 2);
  assert.equal(rows.barley.total, 4);
  assert.equal(rows.peas.total, 2);
  assert.equal(rows.potatoes.total, 3);
  for (const k of ["supply", "planning", "dispatch", "engineering"])
    d.policies[k] = true;
  for (let n = 0; n < 600 && !d.outletFills.larder; n++) run(s, 1);
  assert.equal(d.outletFills.larder, 1);
  assert.ok(K.verify(s));
});
test("home-farm wool and sunflower travel to regional works under their own item identities", () => {
  const [s, d] = district(),
    initial = s.cash;
  Object.assign(s.stock, { wool: 2, sunflower: 3 });
  K.open(s, true);
  I.action(s, 0, "farm", "wool", 2);
  I.action(s, 0, "farm", "sunflower", 3);
  assert.equal(s.stock.wool + s.stock.sunflower, 0);
  assert.equal(d.stock.wool + d.stock.sunflower, 0);
  run(s, 12, true);
  assert.deepEqual([d.stock.wool, d.stock.sunflower], [2, 3]);
  I.action(s, 0, "recipe", "packing", "yarn");
  I.action(s, 0, "start", "packing");
  I.action(s, 0, "recipe", "mill", "sunflowerOil");
  I.action(s, 0, "start", "mill");
  run(s, 19, true);
  assert.deepEqual([d.stock.yarn, d.stock.sunflowerOil], [1, 2]);
  assert.equal(s.cash, initial - 4);
  assert.ok(K.verify(s));
});
