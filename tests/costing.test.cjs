const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../dist/sim.js");
const I = require("../dist/industry.js");
const K = require("../dist/costing.js");
const UI = require("../dist/costing-ui.js");
const near = (actual, expected) =>
  assert.ok(
    Math.abs(actual - expected) < 0.00001,
    `${actual} must equal ${expected}`,
  );
function advance(s, until, limit = 240) {
  for (let i = 0; i < limit * 4 && !until(); i++) {
    S.tick(s, 0.25);
    I.tick(s, 0.25);
    assert.equal(
      K.verify(s),
      true,
      `cost reconciliation failed at ${s.elapsed}`,
    );
  }
  assert.ok(until(), `simulation did not reach target by ${s.elapsed}`);
}
function farm() {
  const s = S.fresh();
  I.init(s);
  return s;
}
function receive(s, key, qty, amount) {
  S.ledger(s, -amount, "Test input delivery", "materials");
  K.put(s, "farm", key, qty, amount);
  s.stock[key] += qty;
}
function roundtrip(s) {
  const restored = JSON.parse(JSON.stringify(s));
  assert.ok(K.verify(restored));
  assert.deepEqual(K.report(restored), K.report(s));
  return restored;
}

test("paid corn seed passes through growing plots, workers, storage, freight and a cash sale", () => {
  const s = farm();
  S.action(s, "crop", "", "corn");
  S.action(s, "sow");
  near(K.report(s).wip, 16);
  near(K.report(s).profit, 0);
  near(K.report(s).cashChange, -16);
  advance(s, () => s.crew.plots[0].tiles.every((t) => t.phase === "ready"));
  S.action(s, "harvest");
  advance(
    s,
    () =>
      s.harvested > 0 &&
      s.crew.plots[0].order === null &&
      s.stock.corn === s.harvested,
  );
  const units = s.stock.corn,
    price = S.price(s, "corn");
  near(K.report(s).wip, 0);
  near(K.report(s).stockBasis, 16);
  S.action(s, "sell", "corn", 7);
  near(K.report(s).freight, (7 * 16) / units);
  near(K.report(s).revenue, 0);
  advance(s, () => K.report(s).saleRows[0]?.qty === 7);
  const r = K.report(s);
  near(r.cogs, (7 * 16) / units);
  near(r.revenue, 7 * price);
  near(r.contribution, r.revenue - r.cogs);
  near(r.cashChange, 7 * price - 16);
  roundtrip(s);
});

test("feed and farm milling capitalize only the consumed part of an input", () => {
  const s = farm();
  s.crew.built.dairy = true;
  s.crew.built.mill = true;
  s.animals.dairy.feed = 0;
  S.action(s, "feed", "dairy");
  near(K.report(s).wip, 6);
  advance(s, () => s.animals.dairy.ready === 3, 80);
  near(s.animals.dairy.feedBasis, 4);
  near(K.report(s).stockBasis, 2);
  receive(s, "wheat", 8, 24);
  S.action(s, "mill");
  near(s.mill.costBasis, 12);
  advance(s, () => !s.mill.active, 25);
  near(s.costing.stock.farm.flour.basis, 12);
  near(s.costing.stock.farm.wheat.basis, 12);
  roundtrip(s);
});

test("partial mixed contracts hold carried cost until payment and allocate the exact bundled revenue", () => {
  const s = farm();
  s.contract.index = 1;
  s.completed = 1;
  receive(s, "eggs", 8, 16);
  receive(s, "milk", 4, 12);
  S.action(s, "dispatch");
  advance(s, () => Object.values(s.contract.delivered).some((n) => n > 0));
  near(K.report(s).revenue, 0);
  near(K.report(s).cogs, 0);
  assert.ok(K.report(s).deliveredBasis > 0);
  const restored = roundtrip(s);
  advance(restored, () => restored.completed === 2);
  const r = K.report(restored);
  near(r.cogs, 28);
  near(r.deliveredBasis, 0);
  near(r.revenue, r.flows.sales);
  near(r.cashChange, r.revenue - 28);
  assert.deepEqual(r.saleRows.map((x) => [x.key, x.contractQty]).sort(), [
    ["eggs", 8],
    ["milk", 4],
  ]);
  near(
    r.saleRows.find((x) => x.key === "eggs").revenue,
    (r.revenue * (8 * S.price(restored, "eggs"))) /
      (8 * S.price(restored, "eggs") + 4 * S.price(restored, "milk")),
  );
});

test("industrial purchase, conversion, interdistrict freight, sale and a mid-batch reload conserve cost", () => {
  let s = farm();
  for (const d of s.industry.regions.slice(0, 2)) {
    d.owned = true;
    d.plants.depot.level = 1;
    d.plants.power.level = 1;
    d.plants.mill.level = 1;
    d.depotDay = 1;
  }
  K.open(s);
  I.action(s, 0, "supplier", "wheat", 8);
  const purchase = -s.costing.flows.materials;
  assert.ok(purchase > 0);
  near(K.report(s).freight, purchase);
  advance(s, () => s.industry.regions[0].stock.wheat === 8);
  const basis = purchase / 2 + 2;
  I.action(s, 0, "start", "mill");
  near(K.report(s).wip, basis);
  s = roundtrip(s);
  advance(s, () => s.industry.regions[0].stock.flour === 3);
  I.action(s, 0, "transfer", "flour", 1);
  near(K.report(s).freight, basis);
  near(K.report(s).revenue, 0);
  s = roundtrip(s);
  advance(s, () => s.industry.regions[1].stock.flour === 3);
  near(K.report(s).transferredBasis, basis);
  near(K.report(s).transferredQty, 3);
  const unit = I.gross(s, 1, "flour");
  I.action(s, 1, "sale", "flour", 3);
  advance(s, () => K.report(s).revenue > 0);
  const r = K.report(s);
  near(r.revenue, 3 * unit);
  near(r.cogs, basis);
  near(r.contribution, 3 * unit - basis);
  roundtrip(s);
});

test("land stays at cost, equipment depreciates with elapsed simulation time, and borrowing is financing", () => {
  const s = farm();
  S.action(s, "tools");
  const cap = -s.costing.flows.capital;
  assert.ok(cap > 0);
  S.action(s, "land");
  const land = -s.costing.flows.land;
  assert.ok(land > 0);
  s.industry.offices.finance = 1;
  I.action(s, 0, "borrow");
  const start = K.report(s);
  near(start.profit, 0);
  near(start.flows.finance, 400);
  near(start.cashChange, -cap - land + 400);
  s.elapsed = K.usefulLife / 2;
  const mid = K.report(s);
  near(mid.depreciation, cap / 2);
  near(mid.profit, -cap / 2);
  near(mid.assetBook, land + cap / 2);
  s.elapsed = K.usefulLife * 2;
  near(K.report(s).depreciation, cap);
  near(K.report(s).assetBook, land);
  roundtrip(s);
});

test("old saves open without inventing past margin or capital history; inconsistent carried cost is rejected", () => {
  const s = farm();
  s.elapsed = 180;
  s.cash = 450;
  s.sales = 300;
  s.costs = 1100;
  s.stock.wheat = 6;
  s.contract.delivered.wheat = 2;
  assert.ok(K.verify(s));
  K.open(s);
  const r = K.report(s);
  near(r.openingCash, 450);
  near(r.revenue, 0);
  near(r.stockBasis, 0);
  assert.equal(s.costing.pending.farm.wheat.qty, 2);
  roundtrip(s);
  assert.match(UI.render(s), /zero carrying value/);
  assert.match(UI.render(s), /Unrealized spread/);
  const bad = JSON.parse(JSON.stringify(s));
  bad.costing.stock.farm.wheat.qty++;
  assert.equal(K.verify(bad), false);
  bad.costing.stock.farm.wheat.qty--;
  bad.costing.stock.farm.wheat.basis = 4;
  assert.equal(K.verify(bad), false);
  bad.costing.stock.farm.wheat.basis = 0;
  bad.costing.openingCash++;
  assert.equal(K.verify(bad), false);
});

test("consecutive county settlements retain order COGS and two adjacent shifts reconcile on the exact boundary", () => {
  const s = farm();
  receive(s, "wheat", 12, 24);
  S.action(s, "tools");
  const cap = -s.costing.flows.capital;
  S.action(s, "dispatch");
  advance(s, () => s.completed === 1);
  const first = K.report(s).settlements[0];
  assert.equal(first.id, "F-0001");
  near(first.cogs, 24);
  near(first.contribution, first.revenue - 24);
  advance(s, () => s.elapsed === 180);
  const atBoundary = K.report(s);
  near(atBoundary.shifts[0].depreciation, 0);
  near(atBoundary.shifts[1].depreciation, cap / 28);
  receive(s, "eggs", 8, 24);
  receive(s, "milk", 4, 16);
  S.action(s, "accept");
  S.action(s, "dispatch");
  advance(s, () => s.completed === 2);
  const r = K.report(s),
    [today, yesterday] = r.shifts,
    [second, prior] = r.settlements;
  assert.equal(today.day, 2);
  assert.equal(yesterday.day, 1);
  assert.equal(second.id, "F-0002");
  assert.deepEqual(prior, first);
  near(second.cogs, 40);
  near(second.contribution, second.revenue - 40);
  near(yesterday.operatingCash, first.revenue - 24);
  near(yesterday.investingCash, -cap);
  near(yesterday.profit, first.contribution - cap / 28);
  near(today.operatingCash, second.revenue - 40);
  near(today.investingCash, 0);
  near(today.profit, second.contribution - today.depreciation);
  near(today.cashChange + yesterday.cashChange, r.cashChange);
  near(today.profit + yesterday.profit, r.profit);
  roundtrip(s);
});

test("a regional freight settlement carries the actual costs of both industrial batches", () => {
  const s = farm(),
    d = s.industry.regions[0];
  d.owned = true;
  d.plants.depot.level = 1;
  d.plants.power.level = 1;
  d.plants.mill.level = 1;
  d.depotDay = 1;
  K.open(s);
  I.action(s, 0, "supplier", "wheat", 8);
  const materials = -s.costing.flows.materials;
  advance(s, () => d.stock.wheat === 8);
  I.action(s, 0, "book");
  for (let n = 0; n < 2; n++) {
    I.action(s, 0, "start", "mill");
    advance(s, () => !d.plants.mill.job);
  }
  I.action(s, 0, "dispatch");
  advance(s, () => d.orders === 1);
  const r = K.report(s),
    receipt = r.settlements[0];
  assert.equal(receipt.id, "R1-0001");
  assert.equal(receipt.label, "Flour consignment");
  near(receipt.cogs, materials + 4);
  near(receipt.contribution, receipt.revenue - materials - 4);
  near(r.profit, receipt.contribution);
  roundtrip(s);
});

test("the developed scenario opens at its real start, survives continuous automation, and keeps its handover results", () => {
  const s = I.openShift();
  assert.ok(K.verify(s));
  const opening = K.report(s);
  near(opening.openingCash, 3200);
  assert.ok(
    opening.shifts[0].revenue > 0 || opening.shifts[0].flows.materials < 0,
  );
  advance(s, () => s.elapsed >= 365, 320);
  roundtrip(s);
});

test("spoiled purchased milk is written off at carried cost and unpaid interest reduces profit without using cash", () => {
  const s = farm(),
    d = s.industry.regions[0];
  d.owned = true;
  d.plants.depot.level = 1;
  d.depotDay = 1;
  s.industry.debt = 400;
  K.open(s);
  I.action(s, 0, "supplier", "milk", 8);
  const paid = -s.costing.flows.materials;
  advance(s, () => d.stock.milk === 8);
  S.ledger(s, 4 - s.cash, "Seasonal overhead", "expense");
  advance(s, () => s.elapsed === 180);
  const r = K.report(s);
  assert.equal(d.stock.milk, 7);
  near(r.loss, paid / 8);
  near(r.stockBasis, (7 * paid) / 8);
  near(r.unpaidInterest, 4);
  near(r.flows.interest, -4);
  near(s.industry.debt, 404);
  near(s.cash, 0);
  near(r.shifts[0].cashChange, -4);
  near(r.shifts[0].profit, -8 - paid / 8);
  roundtrip(s);
});
