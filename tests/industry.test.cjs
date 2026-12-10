const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../dist/sim.js");
const I = require("../dist/industry.js");
const run = (s, seconds) => {
  for (let t = 0; t < seconds; t += 0.25) {
    S.tick(s, 0.25);
    I.tick(s, 0.25);
  }
};
function starter() {
  const s = S.fresh();
  I.init(s);
  S.action(s, "sow");
  run(s, 75);
  S.action(s, "harvest");
  run(s, 85);
  S.action(s, "dispatch");
  run(s, 40);
  I.action(s, 0, "commission");
  return s;
}
test("the original hand-run farm can commission a mill and dispatch its first freight order", () => {
  const s = starter(),
    d = s.industry.regions[0];
  assert.equal(s.completed, 1);
  assert.equal(d.owned, true);
  assert.equal(d.stock.wheat, 8);
  assert.equal(d.plants.mill.level, 1);
  I.action(s, 0, "start", "mill");
  run(s, 14);
  I.action(s, 0, "start", "mill");
  run(s, 14);
  assert.equal(d.stock.flour, 6);
  const cash = s.cash;
  I.action(s, 0, "dispatch");
  I.action(s, 0, "dispatch");
  assert.equal(d.freight.length, 1);
  assert.equal(d.stock.flour, 0);
  assert.equal(s.cash, cash);
  run(s, 20);
  assert.equal(s.industry.freightOrders, 1);
  assert.ok(s.cash > cash);
});
test("production reserves output and freight reserves destination space exactly once", () => {
  const s = starter(),
    d = s.industry.regions[0];
  d.stock.wheat = 74;
  I.action(s, 0, "start", "mill");
  assert.equal(I.space(s, 0), 7);
  const before = s.stock.wheat;
  I.action(s, 0, "farm", "wheat", 8);
  const q = d.freight[0].qty;
  assert.equal(q, Math.min(7, before));
  assert.equal(s.stock.wheat, before - q);
  const restored = JSON.parse(JSON.stringify(s));
  run(restored, 25);
  run(s, 25);
  assert.deepEqual(s, restored);
  assert.ok(S.total(d.stock) <= I.capacity(d));
  assert.ok(I.verify(s.industry));
});
test("power priority changes the actual speeds of competing lines", () => {
  const s = I.established(),
    d = s.industry.regions[0];
  d.policies.planning = false;
  d.plants.power.level = 1;
  d.plants.mill.level = 2;
  d.plants.bakery.level = 2;
  Object.assign(d.stock, { wheat: 12, flour: 12 });
  I.action(s, 0, "start", "mill");
  I.action(s, 0, "start", "bakery");
  assert.ok(I.demand(d) > I.capacityPower(s, d));
  const shared = I.powerFactor(s, d, "mill");
  I.action(s, 0, "priority", "", "mill");
  assert.ok(I.powerFactor(s, d, "mill") > shared);
  assert.ok(I.powerFactor(s, d, "bakery") < shared);
  run(s, 5);
  assert.ok(d.plants.mill.job.progress > d.plants.bakery.job.progress);
});
test("cold rooms prevent losses, and contracted grower rates hold across farm days", () => {
  const s = I.established(),
    d = s.industry.regions[0];
  d.policies = {
    supply: false,
    planning: false,
    dispatch: false,
    engineering: false,
    sales: false,
  };
  Object.assign(d.stock, { milk: 32, butter: 0, cheese: 0 });
  I.action(s, 0, "grower");
  const quote = I.supplier(s, 0, "milk");
  s.elapsed = 181;
  I.tick(s, 0.25);
  assert.equal(I.supplier(s, 0, "milk"), quote);
  assert.equal(d.spoiled, 2);
  I.action(s, 0, "cold");
  s.elapsed = 361;
  I.tick(s, 0.25);
  assert.equal(d.spoiled, 2);
});
test("staff compete for desks and financing is reconciled separately from income", () => {
  const s = starter(),
    g = s.industry;
  for (const k of ["sales", "finance", "dispatch", "people"])
    I.action(s, 0, "office", k);
  assert.equal(S.total(g.offices), 4);
  I.action(s, 0, "office", "supply");
  assert.equal(g.offices.supply, 0);
  const revenue = s.sales;
  I.action(s, 0, "borrow");
  assert.equal(s.sales, revenue);
  assert.equal(g.debt, 400);
  I.action(s, 0, "floor");
  assert.equal(I.desks(g), 8);
  I.action(s, 0, "office", "supply");
  assert.equal(g.offices.supply, 1);
  s.elapsed = 181;
  I.tick(s, 0.25);
  assert.equal(s.cash, g.capital + s.sales - s.costs + g.debt);
  I.action(s, 0, "repay");
  assert.equal(s.cash, g.capital + s.sales - s.costs + g.debt);
});
test("regional transfers spend inventory once and deliver it to a separate warehouse", () => {
  const s = I.established();
  s.industry.freightOrders = 2;
  I.action(s, 1, "commission");
  for (const d of s.industry.regions)
    for (const key in d.policies) d.policies[key] = false;
  const a = s.industry.regions[0],
    b = s.industry.regions[1];
  a.stock.cheese = 5;
  I.action(s, 0, "transfer", "cheese", 1);
  assert.equal(a.stock.cheese, 0);
  assert.equal(b.stock.cheese, 0);
  run(s, 26);
  assert.equal(b.stock.cheese, 5);
  assert.equal(I.verify(s.industry), true);
});
test("the autonomous cooperative earns a three-district national charter", (t) => {
  const s = I.established(),
    g = s.industry;
  for (let n = 0; n < 5600 && !g.champion; n++) {
    for (const i of [1, 2])
      if (
        !g.regions[i].owned &&
        g.freightOrders >= I.regions[i].orders &&
        s.cash > I.regions[i].cost + 1600
      )
        I.action(s, i, "commission");
    for (const [i, d] of g.regions.entries()) {
      if (!d.owned) continue;
      for (const k of ["creamery", "bakery", "packing"]) {
        if (!d.plants[k].level && s.cash > I.quote(d, k) + 450)
          I.action(s, i, "build", k);
      }
      if (d.plants.depot.level < 2 && s.cash > 900)
        I.action(s, i, "build", "depot");
      if (!d.cold && s.cash > 500) I.action(s, i, "cold");
      assert.ok(I.space(s, i) >= 0);
      assert.ok(S.total(d.stock) <= I.capacity(d));
    }
    run(s, 1);
    assert.ok(s.cash >= 0);
  }
  assert.equal(
    g.champion,
    true,
    JSON.stringify(g.regions.map((d) => [d.owned, d.orders, d.stock])),
  );
  assert.ok(g.regions.every((d) => d.orders >= 2));
  assert.ok(g.freightOrders >= 12);
  assert.ok(I.verify(g));
  assert.equal(s.cash, g.capital + s.sales - s.costs + g.debt);
  t.diagnostic(
    "National charter earned at " +
      Math.round(s.elapsed) +
      "s, with " +
      g.freightOrders +
      " freight orders and " +
      g.regions.reduce((n, d) => n + d.output, 0) +
      " factory units produced.",
  );
});

test("the cooperative opens with a measured minute of operating history", () => {
  const s = I.openShift(),
    r = S.crew.geo.report(s, 60);
  assert.equal(s.elapsed, 60);
  assert.equal(r.span, 60);
  assert.ok(r.harvest > 0 && r.received > 0 && r.tiles > 0);
  assert.equal(r.harvest, s.harvested - 120);
  assert.ok(S.crew.verify(s.crew) && I.verify(s.industry));
});
