const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../dist/sim.js");
const run = (s, seconds) => {
  for (let n = 0; n < seconds * 4; n++) S.tick(s, 0.25);
};

test("a hand harvest becomes finite cart loads before it can be sold", () => {
  const s = S.fresh();
  const yieldSize = S.yieldSize(s);
  S.action(s, "harvest");
  assert.equal(s.queued.field.wheat, yieldSize);
  assert.equal(s.field.phase, "empty");
  assert.equal(s.stock.wheat, 4);
  run(s, 1);
  assert.equal(s.trips.length, 1);
  assert.equal(s.trips[0].qty, 4);
  run(s, 30);
  assert.equal(s.stock.wheat, 4 + yieldSize);
  assert.equal(s.queued.field.wheat, 0);
});

test("an order reserves stock, prevents double dispatch and pays on final arrival", () => {
  const s = S.fresh();
  S.action(s, "harvest");
  run(s, 30);
  S.action(s, "dispatch");
  S.action(s, "dispatch");
  assert.equal(S.committed(s, "wheat"), 12);
  assert.equal(s.cash, 1250);
  run(s, 17);
  assert.equal(s.completed, 0);
  run(s, 10);
  assert.equal(s.completed, 1);
  assert.equal(s.cash, 1250 + 185 + 28);
  assert.equal(s.contract.accepted, false);
  assert.equal(s.shipped, 12);
  assert.equal(s.transactions.length, 1);
});

test("market prices lock on dispatch across a day boundary", () => {
  const s = S.fresh();
  s.elapsed = 179;
  const quote = S.price(s, "milk");
  S.action(s, "sell", "milk", 2);
  assert.equal(s.cash, 1250);
  run(s, 12);
  assert.equal(s.cash, 1250 + 2 * quote);
  assert.equal(s.stock.milk, 0);
  assert.equal(s.shipped, 2);
});

test("an occupied barn never accepts more goods than it can store", () => {
  const s = S.fresh();
  s.stock.wheat = 59;
  s.queued.field.wheat = 40;
  s.levels.barn = 1;
  run(s, 35);
  assert.equal(S.total(s.stock), S.capacity(s));
  assert.equal(s.queued.field.wheat, 39);
  S.action(s, "sell", "wheat", 9);
  run(s, 65);
  assert.equal(S.total(s.stock), 64);
  assert.equal(s.queued.field.wheat, 30);
});

test("watering, compost and crop rotation change actual growth and yield", () => {
  const s = S.fresh();
  S.action(s, "harvest");
  const prior = s.field.soil;
  S.action(s, "crop", "field", "clover");
  S.action(s, "sow");
  assert.equal(s.cash, 1245);
  S.action(s, "water");
  S.action(s, "fertilize");
  assert.equal(s.compost, 1);
  assert.equal(s.field.soil, prior + 20);
  run(s, 25);
  assert.equal(s.field.phase, "ready");
  S.action(s, "harvest");
  assert.equal(s.field.soil, 100);
  assert.ok(s.queued.field.clover > 0);
});

test("livestock use feed and care, make compost and can automate collection", () => {
  const s = S.fresh();
  run(s, 40);
  assert.ok(s.animals.dairy.ready > 0);
  assert.ok(s.animals.coop.ready > 0);
  S.action(s, "collect", "dairy");
  assert.ok(s.queued.dairy.milk > 0);
  assert.equal(s.compost, 3);
  s.stock.clover = 1;
  s.animals.coop.feed = 0;
  S.action(s, "feed", "coop");
  assert.equal(s.stock.clover, 0);
  assert.equal(s.animals.coop.feed, 3);
  S.action(s, "care", "coop");
  assert.equal(s.animals.coop.care, 100);
  S.action(s, "upgrade", "coop");
  run(s, 55);
  assert.equal(s.animals.coop.ready, 0);
  assert.ok(s.stock.eggs > 2);
});

test("the automatic mill respects its wheat reserve", () => {
  const s = S.fresh();
  s.stock.wheat = 20;
  S.action(s, "upgrade", "mill");
  S.action(s, "reserve", "mill", 8);
  run(s, 80);
  assert.equal(s.stock.wheat, 8);
  assert.equal(s.stock.flour, 6);
  assert.ok(s.wear.mill < 100);
  S.action(s, "repair", "mill");
  assert.equal(s.wear.mill, 100);
});

test("field upgrades change labor, capacity and the autonomous work cycle", () => {
  const s = S.fresh();
  S.action(s, "upgrade", "field");
  assert.equal(s.levels.field, 1);
  S.action(s, "harvest");
  S.action(s, "upgrade", "field");
  assert.equal(s.levels.field, 2);
  assert.equal(s.field.phase, "growing");
  run(s, 50);
  assert.equal(s.field.phase, "ready");
  const output = s.harvested;
  S.action(s, "upgrade", "field");
  assert.equal(s.levels.field, 2);
  s.completed = 3;
  S.action(s, "upgrade", "field");
  assert.equal(s.levels.field, 3);
  run(s, 50);
  assert.ok(s.harvested > output);
  assert.equal(s.field.phase, "growing");
});

test("late orders pay base price and progress survives a save during transit", () => {
  const s = S.fresh();
  S.action(s, "harvest");
  run(s, 190);
  S.action(s, "dispatch");
  run(s, 3);
  const restored = JSON.parse(JSON.stringify(s));
  run(s, 36);
  run(restored, 36);
  assert.deepEqual(restored, s);
  assert.equal(s.cash, 1435);
  assert.equal(s.completed, 1);
});

test("all six campaign contracts are achievable using only player actions", (t) => {
  const s = S.fresh();
  const act = (verb, k, val) => S.action(s, verb, k, val);
  act("harvest");
  act("upgrade", "field");
  act("upgrade", "barn");
  act("upgrade", "coop");
  for (let time = 0; time < 3600 && !s.won; time++) {
    if (!s.contract.accepted) act("accept");
    const target = S.order(s).goods;
    const onFarm = (k) =>
      s.stock[k] +
      S.producers.reduce((n, p) => n + s.queued[p][k], 0) +
      s.trips
        .filter((t) => t.to === "barn" && t.item === k)
        .reduce((n, t) => n + t.qty, 0);
    const nextCrop =
      ["corn", "clover"].find(
        (k) =>
          (target[k] || 0) >
          onFarm(k) + S.committed(s, k) + (s.contract.delivered[k] || 0),
      ) || "wheat";
    act("crop", "field", nextCrop);
    if (s.field.phase === "ready") act("harvest");
    if (s.field.phase === "empty") act("sow");
    if (s.field.phase === "growing" && !s.field.watered) act("water");
    if (s.field.soil < 75) act("fertilize");
    for (const k of ["coop", "dairy"]) {
      if (s.animals[k].ready) act("collect", k);
      if (s.animals[k].feed === 0) act("feed", k);
      if (s.animals[k].care < 80) act("care", k);
    }
    if (S.possible(s)) act("dispatch");
    if (
      target.flour &&
      S.needed(s, "flour") > onFarm("flour") &&
      !s.mill.active &&
      s.stock.wheat >= 2
    )
      act("mill");
    for (const k of S.keys) {
      const reserve = Math.max(target[k] || 0, k === "wheat" ? 16 : 6);
      if (s.stock[k] > reserve + 6) act("sell", k, s.stock[k] - reserve);
    }
    run(s, 1);
    assert.ok(s.cash >= 0);
    assert.ok(S.total(s.stock) + S.inbound(s) <= S.capacity(s));
    assert.ok(s.trips.length <= S.fleet(s));
  }
  assert.equal(s.won, true);
  assert.equal(s.completed, 6);
  assert.equal(s.cash, 1250 + s.sales - s.costs);
  t.diagnostic(
    "Earned the county ribbon in " +
      Math.round(s.elapsed) +
      " simulation seconds, with " +
      s.shipped +
      " units shipped.",
  );
  act("accept");
  assert.equal(S.order(s).name, "Village bakery");
  assert.equal(s.contract.accepted, true);
});
