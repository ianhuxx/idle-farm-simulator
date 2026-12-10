const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../dist/sim.js");
const P = S.shiftPlan;
const view = (s) => P.view(s, S);
const act = (s, verb, k, v) => S.action(s, verb, String(k), v);
function until(s, condition, limit = 950) {
  for (let n = 0; n < limit * 4 && !condition(); n++) S.tick(s, 0.25);
  assert.ok(condition(), `Timed out at ${s.elapsed}s`);
}
function tick(s) {
  S.tick(s, 0.25);
}

test("a day-one hand repeats three dry plantings without further input then pauses across a saved copy", () => {
  const s = S.fresh();
  act(s, "planRoutine", 0, "wheat");
  until(s, () => view(s).plots[0].routine.cycles === 3);
  assert.equal(s.levels.field, 1);
  assert.equal(s.crew.workers.length, 1);
  assert.ok(s.stock.wheat >= 44);
  act(s, "planRoutineState", 0, "pause");
  until(s, () => !s.crew.plots[0].order);
  tick(s);
  const saved = JSON.parse(JSON.stringify(s));
  assert.ok(P.verify(saved));
  for (let n = 0; n < 500; n++) {
    tick(s);
    tick(saved);
  }
  assert.deepEqual(saved, s);
  assert.equal(view(s).plots[0].routine.status, "paused");
  assert.equal(view(s).plots[0].routine.cycles, 3);
  act(s, "planRoutineState", 0, "resume");
  until(s, () => view(s).plots[0].routine.cycles === 4, 300);
});

test("routine plows, applies purchased nutrients and preserves its cash reserve before sowing", () => {
  const s = S.fresh();
  s.cash = 36;
  s.compost = 0;
  act(s, "buyFertilizer", "", 1);
  act(s, "planRoutine", 0, "oats");
  act(s, "planRoutineWater", 0, "on");
  act(s, "planRoutineFertilize", 0, "on");
  act(s, "planRoutineReserve", 0, "20");
  until(
    s,
    () => view(s).plots[0].routine.next === "sow" && !s.crew.plots[0].order,
  );
  const blocked = view(s).plots[0].routine;
  assert.match(blocked.reason, /[Ss]eed/);
  assert.equal(s.cash, 24);
  assert.equal(s.agronomy.fertilizerDoses, 0);
  assert.equal(s.crew.plots[0].order, null);
  S.ledger(s, 3, "Capital added", "finance");
  until(s, () => view(s).plots[0].routine.cycles === 1);
  assert.equal(s.cash, 20);
  const history = view(s).history.filter((h) => h.origin === "routine");
  for (const t of ["plow", "sow", "harvest", "fertilize", "water"])
    assert.ok(history.some((h) => h.task === t && h.done > 0));
  assert.ok(P.verify(s));
});

test("one-off work can be edited, reordered and cancelled without interrupting an issued crew order", () => {
  const s = S.fresh();
  act(s, "planAdd", 0, "harvest");
  act(s, "planAdd", 0, "sow:wheat");
  act(s, "planAdd", 0, "water");
  let jobs = view(s).plots[0].jobs;
  assert.match(jobs[0].reason, /standing crop/);
  const sow = jobs[1].id;
  const water = jobs[2].id;
  act(s, "planCrop", sow, "peas");
  act(s, "planMove", sow, "up");
  act(s, "planCancel", water);
  tick(s);
  assert.equal(s.crew.plots[0].order.task, "plow");
  assert.equal(s.crew.plots[0].order.sowAfter.length, 12);
  assert.equal(s.crew.plots[0].order.crop, "peas");
  const cash = s.cash;
  assert.match(act(s, "planCancel", sow), /started/);
  const restored = structuredClone(s);
  assert.ok(P.verify(restored));
  for (let n = 0; n < 700; n++) {
    tick(s);
    tick(restored);
  }
  assert.deepEqual(restored, s);
  assert.equal(s.cash, cash);
  assert.ok(s.stock.peas > 0);
  const history = view(s).history;
  assert.equal(history.find((h) => h.id === water).status, "cancelled");
  assert.equal(history.find((h) => h.id === sow).done, 12);
  assert.ok(
    history
      .filter((h) => h.status === "completed")
      .every((h) => h.endedAt > h.startedAt),
  );
});

test("repeated harvest and watering instructions never consume a later or previously cleared planting", () => {
  const s = S.fresh();
  for (const v of [
    "sow:corn",
    "harvest",
    "harvest",
    "water",
    "sow:peas",
    "harvest",
  ])
    act(s, "planAdd", 0, v);
  until(s, () => view(s).plots[0].jobs.length === 0);
  const ordered = [...view(s).history].reverse();
  assert.deepEqual(
    ordered.map((h) => h.status),
    ["completed", "completed", "missed", "missed", "completed", "completed"],
  );
  assert.deepEqual(
    ordered
      .filter((h) => h.task === "harvest" && h.status === "completed")
      .map((h) => h.crop),
    ["corn", "peas"],
  );
  assert.ok(P.verify(s));
});

test("prioritized acres win actual crew claims and limited seed funds; selected acre stays unchanged", () => {
  const s = S.fresh();
  act(s, "land", 0); // selection is now acre 1.
  act(s, "planPriority", 1, "high");
  act(s, "planAdd", 0, "sow:potatoes");
  act(s, "planAdd", 1, "sow:potatoes");
  const poor = structuredClone(s);
  poor.cash = 38;
  tick(poor);
  assert.equal(poor.crew.plots[1].order.task, "plow");
  assert.equal(poor.crew.plots[1].order.sowAfter.length, 12);
  assert.equal(poor.crew.plots[0].order, null);
  assert.match(view(poor).plots[0].jobs[0].reason, /Seed needs/);
  tick(s);
  assert.ok(
    s.crew.plots.every(
      (l) => l.order?.task === "plow" && l.order.sowAfter.length === 12,
    ),
  );
  assert.equal(s.crew.workers[0].claim[0], 1);
  assert.equal(s.crew.selected, 1);
});

test("legacy automation resumes only when the paused routine is explicitly cleared; queue state is bounded and validated", () => {
  const s = S.fresh();
  delete s.shiftPlan;
  P.init(s);
  assert.ok(P.verify(s));
  s.levels.field = 3;
  act(s, "planRoutine", 0, "oats");
  act(s, "planRoutineState", 0, "pause");
  for (let n = 0; n < 20; n++) tick(s);
  assert.equal(s.crew.plots[0].order, null);
  act(s, "planRoutineState", 0, "clear");
  tick(s);
  assert.equal(s.crew.plots[0].order.task, "plow");
  assert.equal(s.crew.plots[0].order.sowAfter.length, 12);
  for (let n = 0; n < 13; n++) act(s, "planAdd", 0, "harvest");
  assert.equal(view(s).plots[0].jobs.length, 12);
  for (let n = 0; n < 65; n++) {
    act(s, "planCancel", view(s).plots[0].jobs[0].id);
    act(s, "planAdd", 0, "water");
  }
  assert.equal(view(s).history.length, 48);
  assert.ok(P.verify(s));
  const bad = structuredClone(s);
  bad.shiftPlan.plots[0].jobs[0].id = bad.shiftPlan.plots[0].jobs[1].id;
  assert.equal(P.verify(bad), false);
  const malformed = structuredClone(s);
  malformed.shiftPlan.plots[0].jobs[0].queuedAt = s.elapsed + 1;
  assert.equal(P.verify(malformed), false);
});

test("a pending sow keeps its seed and cash untouched until a standing crop clears, on a migrated working farm", () => {
  const s = S.fresh();
  S.action(s, "sow");
  until(s, () => s.crew.plots[0].tiles.every((t) => t.phase === "ready"));
  delete s.shiftPlan;
  const cash = s.cash;
  P.init(s);
  act(s, "planAdd", 0, "sow:barley");
  for (let n = 0; n < 10; n++) tick(s);
  assert.match(view(s).plots[0].jobs[0].reason, /standing crop/);
  assert.equal(s.cash, cash);
  S.action(s, "harvest");
  until(s, () => s.crew.plots[0].order?.crop === "barley");
  assert.equal(s.cash, cash - S.crops.barley.seed);
  assert.ok(
    s.crew.plots[0].tiles.every(
      (t) => t.phase === "empty" || t.crop === "barley",
    ),
  );
  assert.ok(P.verify(s));
});

test("a full barn blocks repeat harvest visibly and the same job resumes when the farmer ships stock", () => {
  const s = S.fresh();
  s.stock.corn = S.capacity(s);
  act(s, "planRoutine", 0, "wheat");
  until(s, () => view(s).plots[0].routine.reason.includes("barn is full"));
  const job = view(s).plots[0].jobs[0].id;
  S.action(s, "sell", "corn", 24);
  until(s, () => view(s).history.some((h) => h.id === job));
  assert.equal(view(s).history.find((h) => h.id === job).done, 12);
  assert.ok(P.verify(s));
});

test("opted-in day-one overflow pays real deliveries and keeps the hand working beyond two barn capacities", () => {
  const s = S.fresh();
  act(s, "planRoutine", 0, "wheat");
  act(s, "planRoutineOverflow", 0, "on");
  until(s, () => s.harvested >= S.capacity(s) * 2 + 16, 2300);
  assert.ok(s.shipped >= 80);
  assert.ok(s.stock.wheat >= S.needed(s, "wheat") + 4);
  assert.ok(view(s).plots[0].routine.cycles >= 8);
  const moving = [...s.trips, ...s.waiting]
    .filter((t) => t.purpose === "sale")
    .reduce((n, t) => n + t.qty, 0);
  const baskets = s.crew.workers.reduce((n, w) => n + w.cargo, 0);
  assert.equal(s.harvested, s.shipped + s.stock.wheat + moving + baskets);
  assert.equal(s.cash, 1250 + s.sales);
  assert.equal(S.costing.report(s).revenue, s.sales);
  assert.ok(P.verify(s) && S.costing.verify(s) && S.economy.verify(s));
  const saved = JSON.parse(JSON.stringify(s));
  for (let n = 0; n < 240; n++) {
    tick(s);
    tick(saved);
  }
  assert.deepEqual(saved, s);
});

test("overflow protects county units globally across duplicate crop routines, rotates eligible crops and yields to depot trading", () => {
  const s = S.fresh();
  act(s, "land", 0);
  act(s, "land", 0);
  s.stock.wheat = 19;
  s.stock.oats = 41;
  s.stock.clover = 4;
  for (const [p, crop] of ["wheat", "oats", "wheat"].entries()) {
    act(s, "planRoutine", p, crop);
    act(s, "planRoutineOverflow", p, "on");
  }
  tick(s);
  assert.equal(s.stock.wheat, 16); // 12 still requested and 4 retained.
  tick(s);
  assert.equal(s.stock.oats, 37);
  tick(s);
  assert.equal(s.stock.wheat, 16);
  assert.equal(s.stock.oats, 37);
  const outbound = [...s.trips, ...s.waiting].filter(
    (t) => t.purpose === "sale",
  );
  assert.equal(
    outbound.reduce((n, t) => n + t.qty, 0),
    7,
  );
  assert.equal(s.sales, 0);
  const store = S.fresh();
  store.stock.wheat = 64;
  act(store, "planRoutine", 0, "wheat");
  tick(store);
  assert.equal(store.stock.wheat, 64);
  act(store, "planRoutineOverflow", 0, "on");
  act(store, "planRoutineState", 0, "pause");
  tick(store);
  assert.equal(store.stock.wheat, 64);
  act(store, "planRoutineState", 0, "resume");
  store.levels.market = 3;
  store.tradeAuto = true;
  tick(store);
  assert.equal(store.stock.wheat, 24); // v5 depot sells all above twelve plus county demand.
});
