const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../dist/sim.js");
const A = S.agriculture;
const K = S.costing;

function farm() {
  const s = S.fresh();
  K.open(s);
  return s;
}
function run(s, condition, check = () => {}, limit = 800) {
  for (let step = 0; step < limit * 4 && !condition(); step++) {
    S.tick(s, 0.25);
    check();
  }
  assert.ok(condition(), "Condition not reached at farm second " + s.elapsed);
}
function verify(s) {
  assert.ok(S.crew.verify(s.crew), "invalid field or crew claims");
  assert.ok(S.shiftPlan.verify(s), "invalid planner");
  assert.ok(S.estate.verify(s), "invalid estate");
  assert.ok(K.verify(s), "cash or materials did not reconcile");
}
function ready(s) {
  return s.crew.plots[0].tiles.every((t) => t.phase === "ready");
}
function near(actual, expected) {
  assert.ok(
    Math.abs(actual - expected) < 1e-7,
    actual + " should equal " + expected,
  );
}

test("each hand-plowed tile consumes worker time, sowing follows the paid order and harvest leaves stubble", () => {
  const s = farm(),
    lot = s.crew.plots[0];
  assert.equal(A.inputs(s, 0).uncultivated, 12);
  assert.ok(lot.tiles.every((t) => !S.crew.eligible(t, "sow")));
  S.action(s, "crop", "", "oats");
  const opening = s.cash,
    seed = A.seedCost("oats", 12);
  S.action(s, "sow");
  assert.equal(s.cash, opening - seed);
  assert.equal(lot.order.task, "plow");
  assert.equal(lot.order.sowAfter.length, 12);
  assert.equal(s.crew.workers[0].state, "idle");
  const worked = new Set();
  run(
    s,
    () => lot.order.task === "sow",
    () => {
      const w = s.crew.workers[0];
      if (w.state === "work" && w.task === "plow") worked.add(w.claim[1]);
      assert.ok(lot.tiles.every((t) => t.phase === "empty"));
      verify(s);
    },
  );
  assert.equal(worked.size, 12);
  assert.equal(A.inputs(s, 0).plowed, 12);
  assert.equal(s.cash, opening - seed);
  S.action(s, "crop", "", "barley");
  run(s, () => ready(s));
  assert.ok(lot.tiles.every((t) => t.crop === "oats" && t.plowed));
  S.action(s, "harvest");
  run(s, () => !lot.order && S.total(s.stock) === s.harvested);
  assert.ok(
    lot.tiles.every((t) => t.lastCrop === "oats" && !t.plowed && !t.fertilized),
  );
  assert.equal(s.cash, opening - seed);
  S.action(s, "sow");
  assert.equal(lot.order.task, "plow");
  assert.equal(lot.order.crop, "barley");
  assert.equal(s.cash, opening - seed - A.seedCost("barley", 12));
});

test("new boundary cells never silently enter an already paid sowing; prepaid work restores mid-plow", () => {
  const s = farm(),
    lot = s.crew.plots[0];
  S.action(s, "plow");
  run(s, () => !lot.order);
  S.crew.extendPlot(s, 0, 20);
  S.action(s, "planAdd", "0", "sow:potatoes");
  const before = s.cash;
  run(s, () => lot.order?.done >= 1);
  assert.equal(lot.order.task, "plow");
  assert.equal(lot.order.total, 8);
  assert.equal(lot.order.sowAfter.length, 20);
  assert.equal(s.shiftPlan.plots[0].active.targets.length, 20);
  S.crew.extendPlot(s, 0, 30);
  const copy = structuredClone(s),
    id = lot.order.planId;
  verify(copy);
  run(copy, () => copy.crew.plots[0].order?.task === "sow");
  assert.equal(copy.crew.plots[0].order.planId, id);
  run(copy, () => copy.shiftPlan.history.some((j) => j.id === id));
  assert.equal(copy.cash, before - A.seedCost("potatoes", 20));
  assert.equal(
    copy.crew.plots[0].tiles.filter((t) => t.phase !== "empty").length,
    20,
  );
  assert.equal(A.inputs(copy, 0).uncultivated, 10);
  verify(copy);
});

test("paid fertilizer moves from store to reservations and field basis, then harvest and cash margin", () => {
  const s = farm(),
    lot = s.crew.plots[0];
  s.compost = 0;
  const opening = s.cash,
    forecast = A.profile(s, "wheat", 0);
  assert.ok(forecast.fertilizedYield > forecast.untreatedYield);
  assert.match(S.action(s, "fertilize"), /stock/);
  assert.equal(s.cash, opening);
  S.action(s, "buyFertilizer", "", 1);
  assert.equal(s.cash, opening - 12);
  assert.equal(K.report(s).fertilizerBasis, 12);
  assert.equal(A.inputs(s, 0).fertilizerDoses, 12);
  S.action(s, "fertilize");
  assert.equal(K.report(s).fertilizerBasis, 0);
  assert.equal(K.report(s).wip, 12);
  const validate = () => {
    near(K.report(s).wip, 12);
    verify(s);
  };
  run(s, () => !lot.order, validate);
  assert.ok(
    lot.tiles.every(
      (t) =>
        t.fertilized === "fertilizer" && t.soil === 100 && t.costBasis === 1,
    ),
  );
  assert.equal(
    A.profile(s, "wheat", 0).untreatedYield,
    forecast.untreatedYield,
  );
  assert.equal(A.profile(s, "wheat", 0).baseYield, forecast.fertilizedYield);
  assert.match(S.action(s, "fertilize"), /No eligible/);
  S.action(s, "sow");
  run(s, () => ready(s));
  S.action(s, "harvest");
  run(s, () => !lot.order && s.stock.wheat === s.harvested);
  assert.equal(s.stock.wheat, forecast.fertilizedYield);
  near(K.report(s).stockBasis, 12);
  S.action(s, "sell", "wheat", s.stock.wheat);
  run(s, () => s.sales > 0 && !s.waiting.length && !s.trips.length);
  near(K.report(s).cogs, 12);
  near(K.report(s).contribution, s.sales - 12);
  assert.equal(s.cash, opening - 12 + s.sales);
  verify(s);
});

test("fertility policies isolate stores, handle partial parcels and return unused doses when crops ripen", () => {
  const s = farm(),
    lot = s.crew.plots[0];
  S.crew.extendPlot(s, 0, 20);
  s.compost = 1;
  S.action(s, "buyFertilizer", "", 1);
  const cash = s.cash;
  S.action(s, "fieldFertilizer", "0", "compost");
  S.action(s, "fertilize");
  assert.equal(lot.order.total, 12);
  assert.equal(A.inputs(s, 0).fertilizerDoses, 12);
  run(s, () => !lot.order);
  assert.equal(lot.tiles.filter((t) => t.fertilized === "compost").length, 12);
  assert.match(S.action(s, "fertilize"), /No usable/);
  S.action(s, "fieldFertilizer", "0", "fertilizer");
  S.action(s, "fertilize");
  assert.equal(lot.order.total, 8);
  assert.equal(A.inputs(s, 0).fertilizerDoses, 4);
  const target = lot.order.targets[0];
  Object.assign(lot.tiles[target], {
    phase: "growing",
    plowed: true,
    growth: 0.99999,
  });
  S.tick(s, 0.25);
  assert.equal(lot.tiles[target].phase, "ready");
  assert.equal(A.inputs(s, 0).fertilizerDoses, 5);
  run(s, () => !lot.order);
  assert.equal(
    lot.tiles.filter((t) => t.fertilized === "fertilizer").length,
    7,
  );
  assert.equal(s.cash, cash);
  verify(s);
});

test("optional automatic dressing skips shortages for repeated sales, while an explicitly queued pass waits for supplied inputs", () => {
  const s = S.fresh("homestead");
  S.action(s, "estateFound", "", {
    name: "Cedar",
    package: "small",
    crop: "wheat",
    buyer: "cooperative",
    funding: "cash",
  });
  s.compost = 0;
  S.action(s, "fieldFertilizer", "0", "fertilizer");
  let plows = 0,
    harvests = 0,
    previous;
  run(
    s,
    () => s.shiftPlan.plots[0].routine.cycles >= 2,
    () => {
      const task = s.crew.plots[0].order?.task;
      if (task !== previous) {
        if (task === "plow") plows++;
        if (task === "harvest") harvests++;
      }
      previous = task;
    },
  );
  assert.ok(plows >= 2 && harvests >= 2);
  assert.ok(s.sales > 0);
  assert.equal(s.costing.flows.materials, 0);
  S.action(s, "planRoutineState", "0", "pause");
  S.action(s, "planAdd", "0", "fertilize");
  run(s, () =>
    S.shiftPlan
      .view(s, S)
      .plots[0].jobs.some((j) => /No usable dressing/.test(j.reason)),
  );
  S.action(s, "buyFertilizer", "", 1);
  run(s, () =>
    s.shiftPlan.history.some(
      (j) => j.task === "fertilize" && j.origin === "queue" && j.done === 12,
    ),
  );
  assert.equal(s.shiftPlan.plots[0].routine.enabled, false);
  verify(s);
});

test("migrating a v8 paid in-flight sowing preserves work, money and the buyer and requires new plowing after harvest", () => {
  const source = require("./fixtures/financed-sowing-v8.json");
  const s = structuredClone(source),
    lot = s.crew.plots[0];
  assert.equal(s.agronomy, undefined);
  const order = structuredClone(lot.order),
    before = s.cash,
    materials = s.costing.flows.materials;
  A.migrate(s);
  assert.deepEqual(lot.order, order);
  assert.equal(s.cash, before);
  assert.ok(
    lot.tiles.every(
      (t) =>
        t.phase !== "empty" ||
        !order.targets.includes(lot.tiles.indexOf(t)) ||
        t.plowed,
    ),
  );
  assert.equal(s.costing.flows.materials, materials);
  verify(s);
  run(s, () => s.shiftPlan.history.some((j) => j.id === order.planId));
  assert.equal(s.costing.flows.materials, materials);
  run(s, () => lot.order?.task === "plow");
  assert.ok(s.sales > 0);
  assert.ok(lot.tiles.some((t) => t.lastCrop && !t.plowed));
  verify(s);
});

test("import checks reject impossible stubble sowing, mismatched nutrient manifests and negative product stock", () => {
  const s = farm(),
    lot = s.crew.plots[0];
  S.action(s, "sow");
  lot.order.task = "sow";
  delete lot.order.sowAfter;
  assert.equal(S.crew.verify(s.crew), false);
  lot.order = null;
  S.action(s, "fertilize");
  assert.ok(S.crew.verify(s.crew));
  lot.order.doses[0] = "free";
  assert.equal(S.crew.verify(s.crew), false);
  lot.order = null;
  s.agronomy.fertilizerDoses = -1;
  assert.equal(K.verify(s), false);
});

test("an old prepaid fertilizer job finishes without charging cash or consuming the new bag store", () => {
  const s = farm(),
    lot = s.crew.plots[0];
  // These are the order/ledger entries produced by the v8 twelve-dollar fallback.
  S.ledger(s, -12, "Field fertilizer", "materials");
  const indices = lot.tiles.map((t, i) => {
    t.costBasis = 1;
    delete t.fertilized;
    delete t.plowed;
    return i;
  });
  lot.order = {
    task: "fertilize",
    crop: "wheat",
    targets: indices,
    total: 12,
    done: 0,
  };
  delete lot.nutrientPolicy;
  delete s.agronomy;
  s.compost = 0;
  const prepaidCash = s.cash;
  A.migrate(s);
  assert.equal(lot.order.prepaidDressing, true);
  run(
    s,
    () => !lot.order,
    () => verify(s),
  );
  assert.ok(
    lot.tiles.every((t) => t.fertilized === "prepaid" && t.costBasis === 1),
  );
  assert.equal(A.inputs(s, 0).available, 0);
  assert.equal(s.cash, prepaidCash);
  assert.equal(K.report(s).wip, 12);
});
