const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../dist/sim.js");
const I = require("../dist/industry.js");
const Y = require("../dist/freight-yard.js");
const K = require("../dist/costing.js");
const near = (a, b) =>
  assert.ok(Math.abs(a - b) < 1e-7, `${a} must equal ${b}`);
const district = (vehicles) => ({
  owned: true,
  plants: { depot: { level: vehicles } },
  freight: [],
});
const load = (kind, qty, duration, to, item = "wheat") => ({
  kind,
  qty,
  duration,
  to,
  item,
  time: 0,
  active: false,
  unit: 4,
  costBasis: qty * 2,
});

test("an assigned lift stays with its truck when another bay finishes and an extra operator joins", () => {
  const rs = [district(2)];
  Y.book(rs, 0, load("sale", 1, 5, -1));
  const large = Y.book(rs, 0, load("sale", 8, 5, -1));
  for (const upgrade of ["bay", "forklift"])
    Y.upgrade(rs, 0, upgrade, 500, () => true);
  Y.advance(rs, 0.45);
  const id = "0:" + large.yard.id;
  assert.deepEqual(Y.view(rs, 0).loads.find((r) => r.id === id).forklifts, [2]);
  Y.advance(rs, 0.25);
  assert.deepEqual(
    Y.view(rs, 0).loads.find((r) => r.id === id).forklifts,
    [2, 1],
  );
  const live = structuredClone(rs);
  assert.deepEqual(Y.view(live, 0).forkSlots, Y.view(rs, 0).forkSlots);
  assert.equal(Y.verify(live), true);
  live[0].freight[1].yard.lifts = [1, 1];
  assert.equal(Y.verify(live), false);
});
const freezeOffices = (s) => {
  for (const d of s.industry.regions)
    for (const k of Object.keys(d.policies)) d.policies[k] = false;
};
function step(s, t) {
  s.elapsed += t;
  I.tick(s, t);
}

test("real bay and forklift contention depends on cargo size, positioning and the bought equipment", () => {
  function run(bay, forklift) {
    const regions = [district(3)];
    const a = Y.book(regions, 0, load("sale", 8, 4, -1));
    const b = Y.book(regions, 0, load("sale", 8, 4, -1));
    let paid = 0;
    const debit = (n) => {
      paid += n;
      return true;
    };
    if (bay) Y.upgrade(regions, 0, "bay", 1000, debit);
    if (forklift) Y.upgrade(regions, 0, "forklift", 1000, debit);
    Y.advance(regions, 0.4);
    const d = Y.view(regions, 0),
      first = d.loads.find((row) => row.id === "0:" + a.yard.id);
    assert.equal(d.baySlots.filter((slot) => slot.loadId).length, bay ? 2 : 1);
    assert.equal(
      d.forkSlots.filter((slot) => slot.loadId).length,
      forklift ? 2 : 1,
    );
    assert.equal(first.forklifts.length, forklift && !bay ? 2 : 1);
    if (!bay) {
      assert.equal(d.loads[1].blockedBy, "bay");
      assert.equal(d.loads[1].queuePosition, 1);
    } else if (!forklift) assert.equal(d.loads[1].blockedBy, "forklift");
    assert.equal(paid, 180 * bay + 140 * forklift);
    const schedule = Y.schedule(regions);
    assert.deepEqual(
      schedule.map((s) => s.t),
      [a, b],
    );
    const arrivals = Y.advance(regions, 100);
    arrivals.forEach((s, i) => near(s.after, schedule[i].eta));
    assert.equal(Y.view(regions, 0).moves, 2);
    assert.deepEqual(Y.advance(regions, 100), []);
    return arrivals.map((s) => s.after + 0.4);
  }
  const base = run(false, false),
    secondLift = run(false, true),
    twoBays = run(true, false),
    both = run(true, true);
  near(base[0], 6.35);
  near(base[1], 8.7);
  near(secondLift[0], 5.35);
  near(twoBays[1], 8.35);
  near(both[0], 6.35);
  near(both[1], 6.35);
});

test("a transferred load waits behind local receiving freight and its owner retains the truck until final unload", () => {
  const regions = [district(1), district(1)];
  const transfer = Y.book(regions, 0, load("transfer", 8, 4, 1));
  const sale = Y.book(regions, 0, load("sale", 4, 3, -1));
  const supplier = Y.book(regions, 1, load("supplier", 8, 5.5, 1, "corn"));
  const before = JSON.stringify(regions);
  const plan = Y.schedule(regions);
  assert.equal(JSON.stringify(regions), before);
  near(plan.find((s) => s.t === supplier).eta, 7.85);
  near(plan.find((s) => s.t === transfer).eta, 10.2);
  near(plan.find((s) => s.t === sale).eta, 14.55);
  Y.advance(regions, 6.6);
  const view = Y.view(regions, 1),
    here = view.loads.find((r) => r.id === "0:" + transfer.yard.id);
  assert.equal(here.phase, "wait-unload");
  assert.equal(here.truck, 1);
  assert.equal(here.queuePosition, 1);
  assert.equal(here.blockedBy, "bay");
  assert.equal(view.reservedInbound, 16);
  assert.equal(
    Y.view(regions, 0).loads.find((r) => r.id === "0:" + sale.yard.id)
      .blockedBy,
    "fleet",
  );
  assert.equal(Y.verify(regions), true);
  const saved = JSON.parse(JSON.stringify(regions));
  const schedule = Y.schedule(saved);
  const finished = Y.advance(saved, 50);
  assert.deepEqual(
    finished.map((r) => r.t.kind),
    ["supplier", "transfer", "sale"],
  );
  finished.forEach((r, i) => near(r.after, schedule[i].eta));
  near(saved[1].yard.waitSeconds, 1.5);
  assert.deepEqual(Y.advance(saved, 50), []);
});

test("yard quotes invalidate on progress or capacity changes and preserve current reservation identities", () => {
  const rs = [district(2)];
  const a = Y.book(rs, 0, load("sale", 8, 5, -1)),
    b = Y.book(rs, 0, load("sale", 8, 5, -1));
  const initial = Y.schedule(rs);
  const original = initial[1].eta;
  initial[1].eta = -99;
  assert.equal(Y.schedule(rs)[1].eta, original);
  assert.match(
    Y.upgrade(rs, 0, "forklift", 139, () => assert.fail()),
    /Need \$1/,
  );
  assert.match(
    Y.upgrade(rs, 0, "constructor", 500, () => assert.fail()),
    /Choose/,
  );
  let charges = 0;
  const debit = () => {
    charges++;
    return true;
  };
  Y.upgrade(rs, 0, "forklift", 500, debit);
  const quicker = Y.schedule(rs);
  assert.ok(quicker[1].eta < original);
  rs[0].freight[1] = { ...b, yard: { ...b.yard } };
  assert.strictEqual(Y.schedule(rs)[1].t, rs[0].freight[1]);
  Y.advance(rs, 0.6);
  const changed = Y.schedule(rs);
  near(
    changed.find((r) => r.t === a).eta,
    quicker.find((r) => r.t === a).eta - 0.6,
  );
  Y.upgrade(rs, 0, "forklift", 500, debit);
  assert.equal(
    Y.view(rs, 0).upgrades.find((u) => u.key === "forklift").cost,
    null,
  );
  assert.match(Y.upgrade(rs, 0, "forklift", 500, debit), /already/);
  assert.equal(charges, 2);
});

test("freight evolution is independent of tick size and rejects impossible duplicated bay or truck occupancy", () => {
  const regions = [district(3), district(2)];
  for (const [kind, qty, seconds, to] of [
    ["supplier", 6, 4, 0],
    ["transfer", 8, 4, 1],
    ["sale", 4, 6, -1],
  ])
    Y.book(regions, 0, load(kind, qty, seconds, to));
  Y.book(regions, 1, load("transfer", 8, 2, 0));
  Y.book(regions, 1, load("sale", 8, 4, -1));
  const once = structuredClone(regions),
    pieces = structuredClone(regions);
  const big = Y.advance(once, 50);
  const small = [];
  for (let i = 0; i < 200; i++)
    for (const r of Y.advance(pieces, 0.25))
      small.push({ ...r, after: i * 0.25 + r.after });
  assert.deepEqual(
    big.map((r) => [r.i, r.t.kind]),
    small.map((r) => [r.i, r.t.kind]),
  );
  big.forEach((r, i) => near(r.after, small[i].after));
  once.forEach((d, i) => near(d.yard.waitSeconds, pieces[i].yard.waitSeconds));
  assert.equal(Y.verify(once), true);
  Y.advance(regions, 0.2);
  const stale = structuredClone(regions);
  stale[0].freight[0].yard.truck = stale[0].freight[1].yard.truck;
  assert.equal(Y.verify(stale), false);
  const duplicate = structuredClone(regions);
  duplicate[0].freight[2].yard = {
    ...duplicate[0].freight[1].yard,
    id: duplicate[0].freight[2].yard.id,
    truck: 3,
    left: 4,
  };
  assert.equal(Y.verify(duplicate), false);
});

test("normal industry bookings reserve real stock and capacity, release sale cash once and book paid yard improvements", () => {
  const s = I.established();
  freezeOffices(s);
  const d = s.industry.regions[0];
  const initial = s.cash;
  I.action(s, 0, "yardUpgrade", "bay");
  I.action(s, 0, "yardUpgrade", "forklift");
  assert.equal(s.cash, initial - 320);
  assert.equal(d.yard.bays, 2);
  assert.equal(d.yard.forklifts, 2);
  const before = d.stock.wheat,
    ship = d.shipped,
    cash = s.cash;
  I.action(s, 0, "sale", "wheat", 8);
  const [trip] = d.freight;
  assert.equal(trip.qty, 8);
  assert.equal(d.stock.wheat, before - 8);
  assert.equal(s.cash, cash);
  const eta = Y.schedule(s.industry.regions)[0].eta;
  step(s, 0.4);
  assert.equal(trip.yard.phase, "loading");
  const reload = JSON.parse(JSON.stringify(s));
  I.init(reload);
  assert.equal(I.verify(reload.industry), true);
  step(reload, eta - 0.401);
  assert.equal(reload.cash, cash);
  step(reload, 0.002);
  assert.equal(reload.industry.regions[0].shipped, ship + 8);
  near(reload.cash, cash + 8 * trip.unit);
  step(reload, 25);
  near(reload.cash, cash + 8 * trip.unit);
  assert.ok(K.verify(reload));

  const stockBefore = s.stock.wheat,
    localBefore = d.stock.wheat,
    space = I.space(s, 0);
  I.action(s, 0, "farm", "wheat", 4);
  const pickup = d.freight.find((t) => t.kind === "farm");
  assert.equal(s.stock.wheat, stockBefore - 4);
  assert.equal(d.stock.wheat, localBefore);
  assert.equal(I.space(s, 0), space - 4);
  const arrival = Y.schedule(s.industry.regions).find(
    (r) => r.t === pickup,
  ).eta;
  step(s, arrival - 0.01);
  assert.equal(d.stock.wheat, localBefore);
  assert.equal(pickup.yard.phase, "unloading");
  step(s, 0.02);
  assert.equal(d.stock.wheat, localBefore + 4);
  assert.equal(Y.view(s.industry.regions, 0).reservedInbound, 0);
});

test("an authentic v9 in-flight contract save keeps remaining travel, cost basis and single settlement", () => {
  const s = structuredClone(require("./fixtures/district-freight-v9.json"));
  const d = s.industry.regions[0],
    before = d.shipped;
  const old = d.freight
    .filter((t) => t.active)
    .map((t) => ({ qty: t.qty, basis: t.costBasis, eta: t.duration - t.time }));
  assert.equal(old.length, 2);
  assert.equal(Y.verify(s.industry.regions), true);
  I.init(s);
  freezeOffices(s);
  const booked = Y.schedule(s.industry.regions).filter((r) => r.i === 0);
  for (const [i, t] of d.freight.entries()) {
    assert.equal(t.yard.phase, "legacy-travel");
    assert.equal(t.costBasis, old[i].basis);
    near(booked.find((r) => r.t === t).eta, old[i].eta);
  }
  step(s, Math.max(...old.map((t) => t.eta)) + 0.01);
  const units = old.reduce((sum, t) => sum + t.qty, 0);
  assert.equal(d.shipped, before + units);
  assert.equal(d.yard.moves, 0);
  step(s, 15);
  assert.equal(d.shipped, before + units);
  assert.ok(K.verify(s));
  assert.equal(I.verify(s.industry), true);
});
