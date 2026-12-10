const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../dist/sim.js");
const I = require("../dist/industry.js");
const E = S.estate;
function found(
  crop = "oats",
  buyer = "cooperative",
  pkg = "small",
  funding = "cash",
) {
  const s = S.fresh("homestead");
  S.action(s, "estateFound", "", {
    name: "Willow Hill",
    package: pkg,
    crop,
    buyer,
    funding,
  });
  assert.equal(s.estate.status, "founded");
  return s;
}
function run(s, until, seconds = 750) {
  for (let i = 0; i < seconds * 4 && !until(); i++) S.tick(s, 0.25);
  assert.ok(until(), `Timed out after ${s.elapsed}s`);
}
function verify(s) {
  assert.ok(E.verify(s));
  assert.ok(S.orders.verify(s));
  assert.ok(S.costing.verify(s));
  assert.ok(S.crew.verify(s.crew));
  assert.ok(S.dock.verify(s));
  assert.ok(S.shiftPlan.verify(s));
}

test("unsigned farm has no workable land, cash movements or running clock; deed charges and its single operator are atomic", () => {
  const s = S.fresh("homestead");
  assert.equal(E.view(s).fields.length, 0);
  for (const verb of ["land", "sow", "buyerOffer", "upgrade", "estateRepay"])
    S.action(s, verb, "field", 100);
  S.tick(s, 300);
  assert.equal(s.elapsed, 0);
  assert.deepEqual(s.crew.plots, []);
  assert.deepEqual(s.crew.workers, []);
  assert.equal(s.cash, 1250);
  verify(s);
  const deed = {
    name: "  River Acre  ",
    package: "large",
    crop: "potatoes",
    buyer: "cooperative",
    funding: "cash",
  };
  assert.equal(
    E.quote(s, "large", "potatoes", "cooperative", "cash").canAfford,
    false,
  );
  S.action(s, "estateFound", "", deed);
  assert.equal(s.crew.plots.length, 0);
  deed.funding = "loan";
  const q = E.quote(s, "large", "potatoes", "cooperative", "loan");
  S.action(s, "estateFound", "", { ...deed, name: "   " });
  assert.equal(s.cash, 1250);
  S.action(s, "estateFound", "", deed);
  assert.equal(s.cash, q.remaining);
  assert.equal(s.estate.debt, q.borrowed);
  assert.equal(s.estate.name, "River Acre");
  assert.equal(s.crew.plots[0].tiles.length, 30);
  assert.equal(s.crew.workers.length, 1);
  assert.equal(s.sales, 0);
  const after = s.cash;
  S.action(s, "estateFound", "", deed);
  assert.equal(s.cash, after);
  S.tick(s, 0.25);
  assert.equal(s.crew.plots[0].order.task, "plow");
  assert.equal(s.cash, after);
  run(s, () => s.crew.plots[0].order?.task === "sow");
  assert.equal(s.cash, after - q.seed);
  verify(s);
});

test("all eight starter crops grow, get collected and make two real paid direct deliveries without accepting the bakery order", () => {
  for (const crop of Object.keys(S.crops)) {
    const s = found(crop),
      q = E.quote(s, "small", crop);
    I.init(s);
    run(s, () =>
      s.trips.some(
        (t) => t.estateOutlet === "cooperative" && t.purpose === "sale",
      ),
    );
    assert.equal(s.sales, 0);
    assert.equal(s.contract.accepted, false);
    verify(s);
    const copy = JSON.parse(JSON.stringify(s));
    for (let i = 0; i < 1600; i++) {
      S.tick(s, 0.25);
      S.tick(copy, 0.25);
    }
    assert.deepEqual(copy, s);
    assert.ok(s.estate.sold[crop].qty > q.units, crop);
    assert.equal(s.sales, s.estate.sold[crop].qty * q.unit);
    assert.equal(s.completed, 0);
    assert.ok(E.tradeRank(s) >= 1);
    assert.equal(
      s.costing.enterprise.rows[crop].outlets.buyer.revenue,
      s.sales,
    );
    assert.equal(s.marketTrade.days.length, 0);
    verify(s);
  }
});

test("spot buyers follow the real price ladder and farm stores support feed and milling with no sale booked", () => {
  const s = found("peas", "spot");
  run(s, () => s.sales > 0);
  assert.ok(s.marketTrade.days.some((d) => d.spot.peas > 0));
  assert.ok(s.costing.enterprise.rows.peas.outlets.spot.revenue > 0);
  verify(s);
  const stored = found("wheat", "store"),
    quote = E.quote(stored, "small", "wheat", "store");
  assert.equal(quote.gross, 0);
  assert.equal(quote.net, 0);
  assert.ok(quote.stockValue > 0);
  run(stored, () => stored.stock.wheat >= 12);
  assert.equal(stored.sales, 0);
  assert.equal(Object.keys(stored.estate.claims).length, 0);
  S.action(stored, "build", "mill");
  S.action(stored, "mill");
  run(stored, () => stored.stock.flour > 0);
  assert.equal(stored.sales, 0);
  verify(stored);
});

test("operator preserves standing procurement agreements when crop and outlet change mid-sow", () => {
  const s = found("oats", "cooperative");
  run(
    s,
    () =>
      s.crew.plots[0].order?.task === "sow" && s.crew.plots[0].order.done >= 1,
  );
  S.action(s, "estateAssign", "0", { crop: "potatoes", buyer: "store" });
  assert.equal(s.crew.plots[0].order.crop, "oats");
  run(s, () => s.stock.potatoes >= 8);
  assert.ok(s.estate.sold.oats.qty >= S.crops.oats.yield);
  assert.equal(s.estate.sold.potatoes, undefined);
  verify(s);
});

test("bundled financed land provisions the next lane and a second autonomous planting without moving existing tiles", () => {
  const s = found("sunflower");
  const first = s.crew.plots[0];
  const cash = s.cash;
  S.action(s, "land");
  assert.equal(s.crew.plots.length, 1);
  const q = E.quote(s, "small", "clover", "spot", "loan");
  S.action(s, "estateExpand", "", {
    package: "small",
    crop: "clover",
    buyer: "spot",
    funding: "loan",
  });
  assert.equal(s.cash, cash - q.price + q.borrowed);
  assert.equal(s.crew.plots[0], first);
  assert.ok(s.crew.roads.links.cut && s.crew.roads.enabled.cut);
  assert.equal(s.crew.plots[1].tiles.length, 12);
  assert.ok(S.crew.geo.fieldRoute(s.crew, 1, 0).path.length > 1);
  run(
    s,
    () => s.estate.sold.sunflower?.qty > 0 && s.estate.sold.clover?.qty > 0,
    1000,
  );
  verify(s);
});

test("estate operating credit is distinct from industrial borrowing, bills once daily, and repayment of capitalized interest never charges profit twice", () => {
  const s = found("wheat", "store");
  I.init(s);
  const cash = s.cash;
  S.action(s, "estateBorrow", "", 250);
  assert.equal(s.cash, cash + 250);
  assert.equal(s.sales, 0);
  const profit = S.costing.report(s).profit;
  S.action(s, "planRoutineState", "0", "pause");
  S.tick(s, 180);
  I.tick(s, 0);
  assert.equal(s.costing.flows.interest, -5);
  assert.equal(s.industry.debt, 0);
  const re = JSON.parse(JSON.stringify(s));
  S.tick(re, 0.25);
  assert.equal(re.costing.flows.interest, -5);
  assert.equal(S.costing.report(s).profit, profit - 5);
  S.ledger(s, -s.cash, "Operating bill", "expense");
  S.tick(s, 180);
  assert.equal(s.estate.debt, 255);
  assert.equal(s.estate.accrued, 5);
  S.action(s, "estateBorrow", "", 500);
  const beforeRepay = S.costing.report(s).profit;
  S.action(s, "estateRepay", "", 100);
  assert.equal(s.estate.debt, 655);
  assert.equal(s.estate.accrued, 0);
  assert.equal(S.costing.report(s).profit, beforeRepay);
  verify(s);
});

test("weather protection, lighting, irrigation and forecasts reflect real simulation behavior and recorded expense", () => {
  const hot = found(),
    plants = hot.crew.plots[0].tiles;
  hot.elapsed = 7 * 180 + 60; // Sunny summer day becomes a heatwave.
  const v = E.view(hot);
  assert.equal(v.climate.weather, "Heatwave");
  assert.equal(
    v.climate.forecast[1].weather,
    E.climate(hot, hot.elapsed + 180).weather,
  );
  const baseline = E.climate(hot).growth;
  S.action(hot, "estateUpgrade", "irrigation");
  assert.ok(E.climate(hot).growth > baseline);
  assert.equal(hot.costing.flows.capital, -235);
  S.action(hot, "estateUpgrade", "irrigation");
  assert.equal(hot.costing.flows.capital, -235);
  run(hot, () => plants.some((t) => t.watered));
  assert.ok(plants.some((t) => t.phase === "growing" && t.watered));
  const cold = found();
  cold.elapsed = 21 * 180 + 150;
  assert.equal(E.climate(cold).phase, "Night");
  assert.equal(E.climate(cold).weather, "Frost");
  const before = E.climate(cold);
  S.action(cold, "estateUpgrade", "frost");
  S.action(cold, "estateUpgrade", "lights");
  assert.ok(
    E.climate(cold).growth > before.growth &&
      E.climate(cold).work > before.work,
  );
  const rainy = found();
  rainy.elapsed = 5 * 180 + 15;
  assert.equal(E.climate(rainy).weather, "Heavy rain");
  const muddy = E.climate(rainy);
  S.action(rainy, "estateUpgrade", "drainage");
  assert.ok(E.climate(rainy).work > muddy.work);
  assert.ok(E.climate(rainy).growth > muddy.growth);
});

test("legacy farms keep original crops, paid balances, manual market and worker pace on migration", () => {
  const s = structuredClone(require("./fixtures/unworked-v7.json")),
    before = structuredClone(s);
  E.migrate(s);
  assert.equal(s.estate.status, "legacy");
  assert.equal(E.view(s).fields[0].managed, false);
  assert.equal(E.climate(s).work, 1);
  assert.equal(s.cash, before.cash);
  assert.deepEqual(s.shiftPlan, before.shiftPlan);
  assert.ok(E.verify(s));
  E.migrate(s);
  assert.deepEqual(s.crew, before.crew);
  const coop = I.openShift();
  assert.equal(coop.estate.status, "legacy");
  assert.ok(E.verify(coop));
  const corrupted = structuredClone(coop);
  corrupted.estate.claims.wheat = { cooperative: -1, spot: 0 };
  assert.ok(!E.verify(corrupted));
});

test("financed boundary extension keeps a working hand, paid seed, and old tile claims intact over a reload", () => {
  const s = found("corn", "cooperative");
  run(
    s,
    () =>
      s.crew.plots[0].order?.task === "sow" &&
      s.crew.plots[0].order.done === 2 &&
      s.crew.workers[0].claim,
  );
  const lot = s.crew.plots[0],
    beforeTiles = lot.tiles.slice(),
    beforeWork = structuredClone(lot.order),
    beforeWorker = structuredClone(s.crew.workers[0]);
  const before = s.cash,
    credit = E.extendQuote(s, 0, "loan");
  assert.equal(credit.price, 330);
  assert.equal(credit.borrowed, 165);
  S.action(s, "estateExtend", 0, "loan");
  assert.equal(lot.tiles.length, 20);
  assert.deepEqual(lot.order, beforeWork);
  assert.deepEqual(s.crew.workers[0], beforeWorker);
  assert.ok(beforeTiles.every((t, i) => t === lot.tiles[i]));
  assert.ok(
    lot.tiles.slice(12).every((t) => t.phase === "empty" && t.costBasis === 0),
  );
  assert.equal(s.cash, before - 165);
  assert.equal(s.estate.debt, 165);
  verify(s);
  const restore = JSON.parse(JSON.stringify(s));
  run(
    s,
    () =>
      s.crew.plots[0].order?.task === "sow" &&
      s.crew.plots[0].order.total === 20,
  );
  while (restore.elapsed < s.elapsed) S.tick(restore, 0.25);
  assert.deepEqual(restore, s);
  assert.equal(s.costing.flows.land, -980);
  const q = E.extendQuote(s, 0, "loan");
  assert.equal(q.price, 570);
  S.action(s, "estateExtend", 0, "loan");
  assert.equal(lot.tiles.length, 30);
  assert.equal(-s.costing.flows.land, 1550);
  assert.equal(E.extendQuote(s, 0, "cash"), null);
  verify(s);
});

test("sale of a retained crop earns railhead eligibility only on physical arrival", () => {
  const s = found("oats", "store");
  run(s, () => s.stock.oats >= 12);
  S.action(s, "sell", "oats", 12);
  assert.equal(E.tradeRank(s), 0);
  run(s, () => s.shipped === 12);
  assert.equal(E.tradeRank(s), 1);
  verify(s);
  S.action(s, "planRoutine", "0", "barley");
  assert.equal(E.view(s).fields[0].crop, "barley");
  S.action(s, "crop", "field", "peas");
  assert.equal(E.view(s).fields[0].crop, "peas");
  assert.equal(s.shiftPlan.plots[0].routine.crop, "peas");
});

test("yard lighting shortens real nighttime work and irrigation mitigates heat on planted tiles", () => {
  const dusk = found("corn", "store");
  dusk.elapsed = (16 * 180) / 24; // 22:00.
  const lit = structuredClone(dusk);
  S.action(lit, "estateUpgrade", "lights");
  for (const s of [dusk, lit]) run(s, () => s.crew.workers[0].state === "work");
  assert.ok(lit.crew.workers[0].duration < dusk.crew.workers[0].duration);
  const dry = found("corn", "store");
  dry.elapsed = 7 * 180 + 60;
  S.action(dry, "planRoutineState", "0", "pause");
  S.action(dry, "sow");
  run(dry, () => dry.crew.plots[0].tiles[0].phase === "growing");
  const wet = structuredClone(dry);
  S.action(wet, "estateUpgrade", "irrigation");
  const before = dry.crew.plots[0].tiles[0].growth;
  S.tick(wet, 0.25);
  S.tick(dry, 0.25);
  assert.ok(
    wet.crew.plots[0].tiles[0].growth - before >
      dry.crew.plots[0].tiles[0].growth - before,
  );
  verify(wet);
  verify(dry);
});
