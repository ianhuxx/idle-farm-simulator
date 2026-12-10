const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../dist/sim.js");
const run = (s, seconds) => {
  for (let n = 0; n < seconds * 4; n++) S.tick(s, 0.25);
};

const until = (s, condition, limit = 240) => {
  for (let t = 0; t < limit * 4 && !condition(); t++) S.tick(s, 0.25);
  assert.ok(condition(), "Timed out waiting for a farm event");
};
function grow(s, crop = "wheat") {
  S.action(s, "crop", "field", crop);
  S.action(s, "sow");
  until(s, () => s.crew.plots[0].tiles.every((t) => t.phase === "ready"));
}
function reap(s) {
  S.action(s, "harvest");
  until(
    s,
    () => !s.crew.plots[0].order && s.crew.workers.every((w) => w.cargo === 0),
  );
}
test("workers sow individual tiles and unload finite harvests only at the barn", () => {
  const s = S.fresh(),
    c = s.crew,
    w = c.workers[0];
  assert.deepEqual(
    [c.plots.length, c.workers.length, S.total(s.stock)],
    [1, 1, 0],
  );
  assert.ok(c.plots[0].tiles.every((t) => t.phase === "empty"));
  S.action(s, "sow");
  until(
    s,
    () => c.plots[0].order?.task === "plow" && c.plots[0].order.done === 1,
  );
  assert.equal(c.plots[0].tiles.filter((t) => t.plowed).length, 1);
  until(
    s,
    () => c.plots[0].order?.task === "sow" && c.plots[0].order.done === 1,
  );
  assert.equal(c.plots[0].tiles.filter((t) => t.phase === "growing").length, 1);
  until(s, () => c.plots[0].tiles.every((t) => t.phase === "ready"));
  const yieldSize = S.yieldSize(s);
  S.action(s, "harvest");
  until(s, () => w.state === "haul");
  assert.equal(s.stock.wheat, 0);
  assert.equal(s.harvested, w.cargo);
  assert.ok(w.cargo <= S.crew.bag(s, w));
  assert.ok(S.crew.verify(c));
  const restored = structuredClone(s);
  run(s, 100);
  run(restored, 100);
  assert.deepEqual(s, restored);
  assert.equal(s.stock.wheat, yieldSize);
  assert.equal(s.harvested, yieldSize);
  assert.equal(
    s.flow.filter((f) => f.from === "field").reduce((n, f) => n + f.qty, 0) <=
      yieldSize,
    true,
  );
  assert.equal(w.state, "idle");
  const pos = [w.x, w.y];
  run(s, 10);
  assert.deepEqual([w.x, w.y], pos);
});
test("specialists claim separate tiles and housing, tools and baskets affect output", () => {
  const s = S.fresh(),
    c = s.crew;
  S.action(s, "hire", "", "grower");
  S.action(s, "hire", "", "reaper");
  assert.equal(c.workers.length, 2);
  S.action(s, "room");
  S.action(s, "hire", "", "reaper");
  assert.equal(c.workers.length, 3);
  S.action(s, "tools");
  S.action(s, "basket");
  S.action(s, "land");
  assert.equal(c.selected, 1);
  assert.equal(S.crew.bag(s, c.workers[1]), 7);
  S.action(s, "sow");
  S.action(s, "plot", "", "0");
  S.action(s, "fertilize");
  const claimsSeen = new Set();
  for (let n = 0; n < 300; n++) {
    S.tick(s, 0.25);
    assert.ok(S.crew.verify(c));
    const claims = c.workers
      .filter((w) => w.claim)
      .map((w) => w.claim.join(","));
    assert.equal(claims.length, new Set(claims).size);
    if (claims.length === 3) claimsSeen.add(3);
  }
  assert.ok(claimsSeen.has(3));
  assert.ok(c.plots[0].tiles.every((t) => t.soil === 100));
  assert.ok(c.plots[1].tiles.every((t) => t.phase === "ready"));
  const start = S.fresh(),
    fast = S.fresh();
  S.action(fast, "tools");
  for (const farm of [start, fast]) {
    S.action(farm, "sow");
    until(farm, () => !farm.crew.plots[0].order);
  }
  assert.ok(fast.elapsed < start.elapsed);
});
test("a full barn keeps a real basket at the door until space is released", () => {
  const s = S.fresh();
  grow(s);
  s.stock.corn = S.capacity(s);
  S.action(s, "harvest");
  until(s, () => s.crew.workers[0].state === "blocked");
  const w = s.crew.workers[0],
    held = w.cargo;
  run(s, 4);
  assert.equal(w.cargo, held);
  assert.equal(s.stock.wheat, 0);
  assert.equal(S.total(s.stock), 64);
  S.action(s, "sell", "corn", held);
  run(s, 1);
  assert.equal(s.stock.wheat, held);
  assert.equal(w.cargo, 0);
});
test("legacy fields retain standing crops, stock and developed facilities", () => {
  const s = S.fresh();
  delete s.crew;
  s.field.phase = "ready";
  s.field.growth = 1;
  s.field.crop = "corn";
  s.stock.wheat = 17;
  S.crew.migrate(s);
  assert.ok(S.crew.verify(s.crew));
  assert.ok(
    s.crew.plots[0].tiles.every(
      (t) => t.crop === "corn" && t.phase === "ready",
    ),
  );
  assert.ok(s.crew.built.dairy);
  assert.equal(s.stock.wheat, 17);
});
test("an order reserves stock, prevents double dispatch and pays on final arrival", () => {
  const s = S.fresh();
  grow(s);
  reap(s);
  S.action(s, "dispatch");
  S.action(s, "dispatch");
  assert.equal(S.committed(s, "wheat"), 12);
  assert.equal(s.cash, 1250);
  run(s, 17);
  assert.equal(s.completed, 0);
  run(s, 22);
  assert.equal(s.completed, 1);
  // One hand plowing the raw parcel reaches the bakery after its bonus deadline.
  assert.ok(s.transactions[0].at > S.contracts[0].due);
  assert.equal(s.cash, 1250 + S.contracts[0].reward);
  assert.equal(s.contract.accepted, false);
  assert.equal(s.shipped, 12);
  assert.equal(s.transactions.length, 1);
});

test("market prices lock on dispatch across a day boundary", () => {
  const s = S.fresh();
  s.stock.milk = 2;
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
  s.stock.wheat = 63;
  s.queued.field.wheat = 40;
  s.levels.barn = 1;
  run(s, 35);
  assert.equal(S.total(s.stock), S.capacity(s));
  assert.equal(s.queued.field.wheat, 39);
  S.action(s, "sell", "wheat", 9);
  until(s, () => S.total(s.stock) === 64);
  assert.equal(S.total(s.stock), 64);
  assert.equal(s.queued.field.wheat, 30);
});

test("watering, compost and crop rotation change actual growth and yield", () => {
  const s = S.fresh();
  S.action(s, "crop", "field", "clover");
  S.action(s, "fertilize");
  assert.equal(s.compost, 1);
  until(s, () => !s.crew.plots[0].order);
  assert.ok(
    s.crew.plots[0].tiles.every(
      (t) => t.soil === 100 && t.fertilized === "compost",
    ),
  );
  S.action(s, "sow");
  assert.equal(s.cash, 1245);
  until(s, () => !s.crew.plots[0].order);
  S.action(s, "water");
  until(s, () => !s.crew.plots[0].order);
  assert.ok(s.crew.plots[0].tiles.some((t) => t.watered));
  reap(s);
  assert.ok(s.stock.clover > 18);
  assert.equal(s.field.soil, 100);
});

test("livestock use feed and care, make compost and can automate collection", () => {
  const s = S.fresh();
  run(s, 40);
  assert.equal(s.animals.coop.ready, 0);
  assert.equal(s.animals.dairy.ready, 0);
  S.action(s, "build", "coop");
  S.action(s, "build", "dairy");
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
  S.action(s, "build", "mill");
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
  grow(s);
  reap(s);
  S.action(s, "upgrade", "field");
  assert.equal(s.levels.field, 2);
  until(s, () => s.crew.plots[0].tiles.every((t) => t.phase === "ready"));
  const output = s.harvested;
  S.action(s, "upgrade", "field");
  assert.equal(s.levels.field, 2);
  s.completed = 3;
  S.action(s, "upgrade", "field");
  assert.equal(s.levels.field, 3);
  until(s, () => s.harvested > output);
  until(s, () => s.crew.plots[0].tiles.some((t) => t.phase === "growing"));
});

test("late orders pay base price and progress survives a save during transit", () => {
  const s = S.fresh();
  grow(s);
  reap(s);
  run(s, 190);
  S.action(s, "dispatch");
  run(s, 3);
  const restored = JSON.parse(JSON.stringify(s));
  run(s, 45);
  run(restored, 45);
  assert.deepEqual(restored, s);
  assert.equal(s.cash, 1435);
  assert.equal(s.completed, 1);
});

test("all six campaign contracts are achievable using only player actions", (t) => {
  const s = S.fresh();
  const act = (verb, k, val) => S.action(s, verb, k, val);
  for (const facility of ["coop", "dairy", "mill"]) act("build", facility);
  grow(s);
  reap(s);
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

test("an acre extends to 30 individually reachable tiles without moving old crops", () => {
  const s = S.fresh(),
    lot = s.crew.plots[0],
    N = S.crew.geo;
  grow(s);
  const positions = lot.tiles.map((_, i) => N.tile(0, i));
  S.action(s, "expandPlot");
  assert.equal(lot.tiles.length, 20);
  S.action(s, "expandPlot");
  assert.equal(lot.tiles.length, 30);
  assert.deepEqual(
    positions,
    lot.tiles.slice(0, 12).map((_, i) => N.tile(0, i)),
  );
  assert.equal(lot.tiles.filter((t) => t.phase === "ready").length, 12);
  S.action(s, "sow");
  assert.equal(lot.order.total, 18);
  until(s, () => lot.tiles.every((t) => t.phase === "ready"));
  reap(s);
  assert.equal(lot.tiles.filter((t) => t.phase === "empty").length, 30);
  assert.ok(N.report(s, 600).tiles >= 60);
  assert.ok(S.crew.verify(s.crew));
});
test("roads change real journey time, can be closed and preserve active cart routes", () => {
  const s = S.fresh(),
    N = S.crew.geo,
    baseline = N.fieldRoute(s.crew, 0, 5);
  S.action(s, "link", "cut");
  const cut = N.fieldRoute(s.crew, 0, 5);
  assert.ok(cut.cost < baseline.cost);
  S.action(s, "linkToggle", "cut");
  assert.equal(N.fieldRoute(s.crew, 0, 5).cost, baseline.cost);
  S.action(s, "linkToggle", "cut");
  S.action(s, "pave", "cut");
  assert.ok(N.fieldRoute(s.crew, 0, 5).cost < cut.cost);
  S.action(s, "gate", "", "south");
  assert.equal(N.fieldRoute(s.crew, 0, 5).side, "south");
  const timed = (c) => {
    S.action(c, "sow");
    until(c, () => c.crew.workers[0].state === "work");
    return c.elapsed;
  };
  const slow = S.fresh(),
    fast = S.fresh();
  S.action(fast, "link", "cut");
  S.action(fast, "surface");
  assert.ok(timed(fast) < timed(slow));
  s.stock.wheat = 20;
  S.action(s, "sell", "wheat", 4);
  run(s, 1);
  const path = structuredClone(s.trips[0].path),
    duration = s.trips[0].duration;
  S.action(s, "link", "bypass");
  assert.deepEqual(path, s.trips[0].path);
  until(s, () => s.trips.length === 0);
  S.action(s, "sell", "wheat", 4);
  run(s, 1);
  assert.ok(s.trips[0].duration < duration);
  assert.notDeepEqual(s.trips[0].path, path);
  assert.ok(N.report(s, 60).shipped === 4);
  assert.ok(S.crew.verify(s.crew));
});
test("flow metrics reconcile actual work, cargo, traffic and paid deliveries", () => {
  const s = S.fresh();
  grow(s);
  reap(s);
  S.action(s, "dispatch");
  run(s, 55);
  const r = S.crew.geo.report(s, 600);
  const workedTiles = 12 * 3; // Plowing, sowing and harvesting each cover the parcel.
  assert.equal(r.tiles, workedTiles);
  assert.equal(r.plots[0], workedTiles);
  assert.equal(r.harvest, s.harvested);
  assert.equal(r.received, s.stock.wheat + s.shipped);
  assert.equal(r.shipped, s.shipped);
  assert.equal(r.income, s.sales);
  assert.equal(r.deliveries, 3);
  assert.ok(r.work > 0 && r.haul > 0 && r.fleet > 0 && r.cycle > 0);
  assert.ok(Object.keys(r.roads).length > 2);
  assert.ok(
    Math.abs(
      r.span - (r.work + r.walk + r.haul + r.idle + r.blocked + r.unload),
    ) < 0.001,
  );
  run(s, 900);
  assert.ok(s.crew.history.length <= 121);
  assert.equal(S.crew.geo.report(s, 600).harvest, 0);
  assert.ok(S.crew.verify(s.crew));
});

test("an automated mixed parcel keeps harvesting and planting after expansion", () => {
  const s = S.fresh();
  grow(s);
  s.levels.field = 3;
  S.action(s, "expandPlot");
  assert.equal(s.crew.plots[0].tiles.length, 20);
  until(s, () => s.harvested > 0);
  until(s, () =>
    s.crew.plots[0].tiles.slice(12).some((t) => t.phase === "growing"),
  );
  S.action(s, "baseline", "", "60");
  assert.equal(s.crew.baseline.window, 60);
  assert.ok(s.crew.baseline.harvest > 0);
  assert.ok(S.crew.verify(s.crew));
});
