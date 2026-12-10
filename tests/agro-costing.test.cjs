const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../dist/sim.js");
const I = require("../dist/industry.js");
const K = require("../dist/costing.js");
const UI = require("../dist/costing-ui.js");
const near = (actual, expected) =>
  assert.ok(
    Math.abs(actual - expected) < 1e-6,
    `${actual} should equal ${expected}`,
  );
function farm() {
  const s = S.fresh();
  I.init(s);
  return s;
}
function until(s, predicate, limit = 250) {
  for (let at = 0; at < limit * 4 && !predicate(); at++) {
    S.tick(s, 0.25);
    I.tick(s, 0.25);
    assert.ok(K.verify(s), `carried value must reconcile at ${s.elapsed}s`);
  }
  assert.ok(predicate(), `did not reach target by ${s.elapsed}s`);
}
function restore(s) {
  const copy = JSON.parse(JSON.stringify(s));
  assert.ok(K.verify(copy));
  assert.deepEqual(K.report(copy), K.report(s));
  return copy;
}
const enterprise = (s, key) =>
  K.report(s).enterprises.find((row) => row.key === key);

test("existing accounts preserve quantities, cash and realized history when the new comparison period opens", () => {
  const s = farm();
  s.stock.wheat = 3;
  S.action(s, "sell", "wheat", 3);
  until(s, () => s.sales > 0);
  const lifetime = K.report(s).revenue;
  const older = JSON.parse(JSON.stringify(s));
  delete older.costing.enterprise;
  assert.ok(K.verify(older));
  const r = K.report(older);
  near(r.revenue, lifetime);
  near(r.enterprisesSince, s.elapsed);
  assert.deepEqual(r.enterprises, []);
  // Compare sales and output only from the common starting point after migration.
  S.action(older, "sow");
  until(older, () =>
    older.crew.plots[0].tiles.every((t) => t.phase === "ready"),
  );
  S.action(older, "harvest");
  until(
    older,
    () =>
      older.harvested > 0 &&
      !older.crew.plots[0].order &&
      older.stock.wheat === older.harvested,
  );
  assert.equal(enterprise(older, "wheat").output, older.harvested);
  assert.equal(enterprise(older, "wheat").sold, 0);
  S.action(older, "sell", "wheat", 2);
  until(older, () => enterprise(older, "wheat").sold === 2);
  restore(older);
  assert.match(UI.render(older), /Margin \/ unit sold/);
});

test("oat cultivation carries seed and fertilizer into harvest; sales compare against actual unit cost", () => {
  let s = farm();
  S.action(s, "crop", "", "oats");
  S.action(s, "sow");
  const seed = -s.costing.flows.materials;
  assert.ok(seed > 0);
  until(s, () => !s.crew.plots[0].order);
  s.compost = 0;
  S.action(s, "buyFertilizer", "", "1");
  assert.equal(s.agronomy.fertilizerDoses, 12);
  S.action(s, "fertilize");
  near(-s.costing.flows.materials, seed + 12);
  s = restore(s);
  until(
    s,
    () =>
      !s.crew.plots[0].order &&
      s.crew.plots[0].tiles.every((t) => t.phase === "ready"),
  );
  const applied = s.crew.plots[0].tiles.filter(
    (t) => t.fertilized === "fertilizer",
  ).length;
  assert.ok(applied > 0);
  assert.equal(applied + s.agronomy.fertilizerDoses, 12);
  const growingCost =
    seed + (applied * S.agriculture.bagPrice) / S.agriculture.dosesPerBag;
  S.action(s, "harvest");
  until(
    s,
    () =>
      s.harvested > 0 && !s.crew.plots[0].order && s.stock.oats === s.harvested,
  );
  const n = s.harvested,
    r = enterprise(s, "oats");
  near(r.output, n);
  near(r.productionUnitCost, growingCost / n);
  near(r.unitsHeld, n);
  near(r.contribution, 0);
  const unit = S.price(s, "oats");
  S.action(s, "sell", "oats", 4);
  until(s, () => enterprise(s, "oats").sold === 4);
  const sold = enterprise(s, "oats");
  near(sold.marginPerSoldUnit, unit - growingCost / n);
  near(sold.revenue, 4 * unit);
  near(sold.unitsHeld, n - 4);
  restore(s);
});

test("multiple animal yards keep ready inventory and stored ration basis through reload and wool deliveries", () => {
  let s = farm();
  S.action(s, "build", "dairy");
  S.action(s, "stockAnimal", "sheep");
  S.action(s, "feed", "sheep");
  const feed = -s.costing.flows.materials;
  assert.ok(feed > 0);
  near(s.animals.sheep.feedBasis, feed);
  until(s, () => s.animals.sheep.ready > 0);
  const ready = s.animals.sheep.ready,
    before = enterprise(s, "wool");
  assert.equal(before.output, ready);
  assert.equal(before.unitsHeld, ready);
  assert.ok(before.outputBasis > 0);
  near(s.animals.sheep.feedBasis + before.outputBasis, feed);
  s = restore(s);
  const bad = structuredClone(s);
  bad.animals.sheep.ready++;
  assert.equal(K.verify(bad), false);
  S.action(s, "collect", "sheep");
  until(s, () => s.stock.wool >= ready);
  const unit = S.price(s, "wool");
  S.action(s, "sell", "wool", ready);
  until(s, () => enterprise(s, "wool").sold === ready);
  const sold = enterprise(s, "wool");
  near(sold.contribution, unit * ready - before.outputBasis);
  near(sold.marginPerSoldUnit, unit - before.productionUnitCost);
  restore(s);
});

test("specialty grower purchases and district transfers stay separate from recorded oatmeal production", () => {
  let s = farm();
  for (const d of s.industry.regions.slice(0, 2)) {
    d.owned = true;
    d.plants.depot.level = 1;
    d.plants.power.level = 1;
    d.plants.mill.level = 1;
    d.depotDay = 1;
  }
  K.open(s);
  const recipe = Object.entries(I.recipes).find(([, v]) => v.out === "oatmeal");
  assert.ok(recipe);
  const [id, r] = recipe,
    qty = r.input.oats;
  I.action(s, 0, "supplier", "oats", qty);
  const purchase = -s.costing.flows.materials;
  assert.ok(purchase > 0);
  until(s, () => s.industry.regions[0].stock.oats === qty);
  assert.equal(enterprise(s, "oats"), undefined);
  I.action(s, 0, "recipe", "mill", id);
  I.action(s, 0, "start", "mill");
  assert.ok(s.industry.regions[0].plants.mill.job);
  s = restore(s);
  const basis = purchase - s.costing.flows.conversion;
  until(s, () => s.industry.regions[0].stock.oatmeal === r.qty);
  let row = enterprise(s, "oatmeal");
  near(row.output, r.qty);
  near(row.outputBasis, basis);
  near(row.unitsHeld, r.qty);
  I.action(s, 0, "transfer", "oatmeal", 1);
  until(s, () => s.industry.regions[1].stock.oatmeal === r.qty);
  row = enterprise(s, "oatmeal");
  near(row.output, r.qty);
  near(row.unitsHeld, r.qty);
  near(row.contribution, 0);
  near(K.report(s).transferredBasis, basis);
  const quote = I.gross(s, 1, "oatmeal");
  I.action(s, 1, "sale", "oatmeal", r.qty);
  until(s, () => enterprise(s, "oatmeal").sold === r.qty);
  near(enterprise(s, "oatmeal").marginPerSoldUnit, quote - basis / r.qty);
  restore(s);
});

test("three paid outlets report distinct prices and costs; 40 farm units use the whole market depth", () => {
  const s = farm();
  s.elapsed = 540;
  S.ledger(s, -80, "Wheat purchase", "materials");
  K.put(s, "farm", "wheat", 40, 80);
  s.stock.wheat = 40;
  const lot = S.economy.quote(s, "wheat", 40),
    cashFormat = (n) =>
      new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
      }).format(n);
  assert.ok(lot.lots.length > 1);
  assert.ok(lot.total < 40 * S.price(s, "wheat"));
  const row = UI.render(s).split("Whole lot value")[1].split("</tbody>")[0];
  assert.ok(row.includes(`<td>${cashFormat(lot.total)}</td>`));
  assert.ok(row.includes(`<td>${cashFormat(lot.total - 80)}</td>`));
  const fixed = S.economy.offers(s).find((o) => o.item === "wheat");
  assert.ok(fixed);
  const small = S.economy.quote(s, "wheat", 4);
  S.action(s, "sell", "wheat", 4);
  S.action(s, "buyerOffer", "", fixed.id);
  S.action(s, "dispatch");
  assert.equal(K.report(s).outletRows.length, 0);
  until(
    s,
    () =>
      s.completed === 1 &&
      !s.waiting.length &&
      !s.trips.some((t) => ["sale", "contract"].includes(t.purpose)),
  );
  const r = K.report(s),
    channels = Object.fromEntries(r.outletRows.map((o) => [o.channel, o]));
  near(channels.spot.qty, 4);
  near(channels.spot.revenue, small.total);
  near(channels.buyer.qty, fixed.limit);
  near(channels.buyer.revenue, fixed.limit * fixed.unit);
  near(channels.contract.qty, 12);
  near(channels.contract.revenue, r.settlements[0].revenue);
  for (const v of Object.values(channels)) near(v.cogs, 2 * v.qty);
  near(
    r.revenue,
    Object.values(channels).reduce((total, c) => total + c.revenue, 0),
  );
  near(r.saleRows[0].buyerQty, fixed.limit);
  assert.match(UI.render(s), /Commodity spot/);
  assert.match(UI.render(s), /Local buyer/);
  restore(s);
});
