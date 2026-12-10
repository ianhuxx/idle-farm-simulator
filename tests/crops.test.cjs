const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../dist/sim.js");
const A = S.agriculture;
const quarter = (s) => S.tick(s, 0.25);
function until(s, condition, limit = 220) {
  for (let i = 0; i < limit * 4 && !condition(); i++) quarter(s);
  assert.ok(condition(), `Farm did not reach its target by ${s.elapsed}s`);
}

test("each crop can be sown, ripened, harvested into finite baskets and sold at its accepted quote", () => {
  for (const [key, crop] of Object.entries(A.crops)) {
    const s = S.fresh(),
      tiles = s.crew.plots[0].tiles,
      preview = A.profile(s, key);
    assert.equal(preview.baseYield, crop.yield);
    const initialCash = s.cash;
    S.action(s, "crop", "field", key);
    S.action(s, "sow");
    assert.equal(s.cash, initialCash - crop.seed);
    until(s, () => tiles.every((t) => t.phase === "ready"));
    assert.equal(S.yieldSize(s), preview.baseYield);
    S.action(s, "harvest");
    until(s, () => {
      assert.ok(s.crew.workers[0].cargo <= S.crew.bag(s, s.crew.workers[0]));
      return s.stock[key] === crop.yield;
    });
    assert.ok(
      tiles.every((t) => t.lastCrop === key && t.soil === 80 + crop.soil),
    );
    assert.equal(s.costing.enterprise.rows[key].output, crop.yield);
    const quote = S.price(s, key);
    S.action(s, "sell", key, 4);
    until(s, () => s.cash > initialCash - crop.seed);
    assert.equal(s.cash, initialCash - crop.seed + 4 * quote);
    assert.ok(S.crew.verify(s.crew));
    assert.ok(S.costing.verify(s));
  }
});

test("season and observed last harvest affect real growth; opening spring wheat remains 38 seconds", () => {
  const grow = (key, day, lastCrop) => {
    const s = S.fresh(),
      t = s.crew.plots[0].tiles[0];
    s.elapsed = (day - 1) * 180;
    Object.assign(t, { crop: key, growth: 0, phase: "growing", lastCrop });
    const expected = A.growthRate(s, t);
    S.tick(s, 1);
    assert.ok(Math.abs(t.growth - expected / S.crops[key].seconds) < 1e-12);
    return t.growth;
  };
  assert.equal(grow("wheat", 1), 1 / 38);
  assert.ok(grow("sunflower", 8) > 2 * grow("sunflower", 22));
  assert.ok(grow("barley", 22) > grow("barley", 8));
  assert.ok(grow("corn", 1, "clover") > grow("corn", 1, "corn"));
  assert.ok(grow("corn", 1, "potatoes") > grow("corn", 1, "wheat"));
  const s = S.fresh(),
    tiles = s.crew.plots[0].tiles;
  assert.ok(
    A.growthRate(s, { ...tiles[0], soil: 25 }) < A.growthRate(s, tiles[0]),
  );
  tiles[0].lastCrop = "peas";
  tiles[1].lastCrop = "corn";
  Object.assign(tiles[2], { phase: "ready", crop: "wheat", growth: 1 });
  const plan = A.profile(s, "oats");
  assert.equal(plan.breaks, 1);
  assert.equal(plan.repeat, 2);
  assert.equal(plan.season, "Spring");
  assert.equal(plan.meanSoil, 80);
  assert.ok(plan.seconds < A.crops.oats.seconds);
});

test("expanded and partial plantings charge and capitalize seed by the actual number of empty tiles", () => {
  const s = S.fresh();
  S.action(s, "expandPlot");
  S.action(s, "crop", "field", "potatoes");
  const before = s.cash,
    tiles = s.crew.plots[0].tiles;
  assert.equal(tiles.length, 20);
  S.action(s, "sow");
  assert.equal(before - s.cash, 64);
  until(s, () => !s.crew.plots[0].order);
  Object.assign(tiles[1], { phase: "empty", growth: 0, costBasis: 0 });
  const beforePartial = s.cash;
  S.action(s, "sow");
  assert.equal(beforePartial - s.cash, 4);
  assert.equal(tiles[1].costBasis, 4);
  assert.equal(A.seedCost("wheat", 30), 0);
});

test("catalog migration extends a v4 inventory without overwriting originals or inventing a past rotation", () => {
  const s = S.fresh();
  const originalGoods = ["wheat", "corn", "clover", "flour", "milk", "eggs"];
  for (const store of [s.stock, ...Object.values(s.queued)])
    for (const key of Object.keys(store))
      if (!originalGoods.includes(key)) delete store[key];
  s.stock.corn = 7;
  delete s.queued.mill.eggs;
  A.migrate(s);
  assert.deepEqual(Object.keys(s.stock).slice(0, 6), originalGoods);
  assert.equal(s.stock.corn, 7);
  assert.equal(s.stock.potatoes, 0);
  assert.equal(s.queued.mill.goatMilk, 0);
  assert.ok(!Object.hasOwn(s.queued.mill, "eggs"));
  s.stock.potatoes = 3;
  A.migrate(s);
  assert.equal(s.stock.potatoes, 3);
  assert.equal(A.profile(s, "wheat").rotation, 1);
  assert.equal(A.profile(s, "wheat").baseYield, 16);
  assert.ok(S.crew.verify(s.crew));
  s.crew.plots[0].tiles[0].lastCrop = "unknown";
  assert.equal(S.crew.verify(s.crew), false);
});

test("eight workers finish two consecutive rotations on four 30-tile fields with starter baskets", () => {
  const s = S.fresh();
  s.cash = 30000;
  for (let n = 0; n < 3; n++) S.action(s, "land");
  while (s.crew.rooms < 4) S.action(s, "room");
  while (s.crew.workers.length < 8) S.action(s, "hire", "", "hand");
  const plots = s.crew.plots;
  function eachPlot(task) {
    plots.forEach((lot, p) => {
      S.action(s, "plot", "", p);
      task(lot, p);
    });
  }
  eachPlot(() => {
    S.action(s, "expandPlot");
    S.action(s, "expandPlot");
  });
  assert.ok(plots.every((p) => p.tiles.length === 30));
  function pump(untilDone) {
    until(
      s,
      () => {
        for (const w of s.crew.workers) assert.ok(w.cargo <= S.crew.bag(s, w));
        for (const item of Object.keys(A.crops))
          if (s.stock[item] >= 8) S.action(s, "sell", item, s.stock[item]);
        return untilDone();
      },
      1300,
    );
  }
  const rotations = [
    ["clover", "potatoes", "sunflower", "oats"],
    ["barley", "peas", "potatoes", "corn"],
  ];
  for (const [cycle, seeds] of rotations.entries()) {
    eachPlot((p, i) => {
      S.action(s, "crop", "", seeds[i]);
      if (cycle) {
        const forecast = A.profile(s, seeds[i]);
        const sameFamily =
          A.crops[rotations[0][i]].family === A.crops[seeds[i]].family;
        assert.equal(sameFamily ? forecast.repeat : forecast.breaks, 30);
      }
      S.action(s, "fertilize");
    });
    pump(() => plots.every((p) => !p.order));
    eachPlot(() => S.action(s, "sow"));
    pump(() => plots.every((p) => !p.order));
    eachPlot(() => S.action(s, "water"));
    pump(() =>
      plots.every((p) => !p.order && p.tiles.every((t) => t.phase === "ready")),
    );
    const expected = plots.reduce(
      (sum, p) => sum + p.tiles.reduce((n, t, i) => n + A.amount(s, t, i), 0),
      0,
    );
    const before = s.harvested;
    eachPlot(() => S.action(s, "harvest"));
    pump(
      () =>
        plots.every((p) => !p.order) && s.crew.workers.every((w) => !w.cargo),
    );
    assert.equal(s.harvested - before, expected);
    assert.ok(
      plots.every((p, i) =>
        p.tiles.every((t) => t.phase === "empty" && t.lastCrop === seeds[i]),
      ),
    );
    assert.ok(S.crew.verify(s.crew) && S.dock.verify(s) && S.costing.verify(s));
  }
});

test("a v4 cooperative keeps its existing crops and cart balances while growing specialty plants across seasons", () => {
  const I = require("../dist/industry.js");
  const s = structuredClone(require("./fixtures/cooperative-v4.json"));
  const before = s.harvested,
    previousTrips = structuredClone(s.trips);
  A.migrate(s);
  S.husbandry.migrate(s);
  s.marketTrade = S.economy.fresh();
  S.dock.migrate(s);
  I.init(s);
  S.costing.open(s);
  assert.deepEqual(s.trips, previousTrips);
  assert.ok(S.costing.verify(s));
  const seeds = ["sunflower", "potatoes", "peas", "barley"];
  seeds.forEach((key, p) => {
    S.action(s, "plot", "", p);
    S.action(s, "crop", "", key);
  });
  const start = s.elapsed;
  for (let n = 0; s.elapsed - start < 1300; n++) {
    if (n % 20 === 0) {
      for (const key of S.keys)
        if (s.stock[key] >= 10) S.action(s, "sell", key, s.stock[key] - 2);
      assert.ok(
        S.crew.verify(s.crew) &&
          S.dock.verify(s) &&
          S.orders.verify(s) &&
          S.costing.verify(s),
      );
    }
    for (const w of s.crew.workers) assert.ok(w.cargo <= S.crew.bag(s, w));
    quarter(s);
    I.tick(s, 0.25);
  }
  assert.equal(S.season(s), "Summer");
  assert.ok(s.harvested > before);
  for (const key of seeds) assert.ok(s.costing.enterprise.rows[key].output > 0);
  assert.ok(
    S.crew.verify(s.crew) &&
      S.dock.verify(s) &&
      S.orders.verify(s) &&
      S.costing.verify(s),
  );
});

test("order sourcing resolves each livestock product to its actual shared yard", () => {
  const s = S.fresh();
  s.crew.built.dairy = true;
  for (const [key, a] of Object.entries(s.animals))
    a.ready = key === "sheep" ? 6 : 3;
  const sources = S.orders.livestockSources(s);
  assert.equal(sources.find((x) => x.item === "wool").ready, 6);
  assert.equal(sources.find((x) => x.item === "goatMilk").facility, "dairy");
  assert.equal(sources.find((x) => x.item === "duckEggs").ready, 0);
  s.crew.built.coop = true;
  const ducks = S.orders.livestockSources(s).find((x) => x.item === "duckEggs");
  assert.equal(ducks.facility, "coop");
  assert.equal(ducks.ready, 3);
});
