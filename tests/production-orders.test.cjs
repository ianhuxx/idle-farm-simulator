const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../dist/sim.js");
const I = require("../dist/industry.js");
const K = S.costing;

const view = (s, i = 0) => I.production.view(s, i);
function run(s, condition, check = () => {}, limit = 600) {
  for (let count = 0; count < limit * 4 && !condition(); count++) {
    S.tick(s, 0.25);
    I.tick(s, 0.25);
    check();
  }
  assert.ok(condition(), "Timed out at " + s.elapsed);
}
function booking(s, key, i = 0) {
  I.action(s, i, "acceptOffer", key);
  const b = view(s, i).active.find((b) => b.offerId === key);
  assert.ok(b, "Missing " + key);
  return b;
}
function startRailhead() {
  const s = S.fresh();
  s.completed = 1;
  s.cash = 2500;
  I.init(s);
  I.action(s, 0, "commission");
  return s;
}
function industrialOnly(s, condition) {
  for (let n = 0; n < 1000 && !condition(); n++) {
    s.elapsed += 0.25;
    I.tick(s, 0.25);
  }
  assert.ok(condition());
}
function valid(s) {
  assert.ok(I.verify(s.industry), "regional save at " + s.elapsed);
  assert.ok(K.verify(s), "regional ledger at " + s.elapsed);
}

test("three signed buyers share finite inventory by priority; protected flour stays with its buyer even when another demands it", () => {
  const s = I.established(),
    d = s.industry.regions[0];
  const county = view(s).active[0],
    rush = booking(s, "mill-rush"),
    baker = booking(s, "bakers-cart");
  assert.equal(view(s).active.length, 3);
  const previous = structuredClone(view(s).active);
  I.action(s, 0, "acceptOffer", "oat-club");
  I.action(s, 0, "acceptOffer", "bakers-cart");
  assert.deepEqual(view(s).active, previous);
  assert.equal(I.coverage(s, 0, county.id).flour.stock, 4);
  assert.equal(I.coverage(s, 0, rush.id).flour.stock, 0);
  I.action(s, 0, "dispatchOrder", rush.id);
  assert.equal(d.freight.length, 0);
  I.action(s, 0, "orderPriority", rush.id, "first");
  assert.equal(I.coverage(s, 0, rush.id).flour.stock, 4);
  I.action(s, 0, "dispatchOrder", rush.id);
  assert.equal(
    d.freight.filter((t) => t.kind === "contract" && t.item === "flour")[0]
      .bookingId,
    rush.id,
  );
  assert.equal(d.stock.flour, 0);
  assert.equal(
    S.total(view(s).active.find((b) => b.id === baker.id).outbound),
    0,
  );
  const c = JSON.parse(JSON.stringify(s)),
    paidBefore = d.orders;
  for (const x of [s, c])
    run(x, () => view(x).receipts.some((b) => b.id === rush.id));
  assert.deepEqual(s, c);
  assert.equal(d.orders, paidBefore + 1);
  valid(s);
});

test("side settlement preserves the primary buyer, partially delivered stock, promise, payout and next county sequence", () => {
  const s = startRailhead(),
    d = s.industry.regions[0];
  const original = I.info(s, 0),
    primary = view(s).active[0];
  const nextExpected = I.buyerTerms({ ...d, orders: 1 }, 0);
  I.action(s, 0, "start", "mill");
  industrialOnly(s, () => d.stock.flour === 3);
  I.action(s, 0, "dispatchOrder", primary.id);
  industrialOnly(s, () => d.delivered.flour === 3);
  const basis = K.report(s).deliveredBasis,
    guaranteed = primary.reward;
  const side = booking(s, "mill-rush");
  I.action(s, 0, "orderPriority", side.id, "first");
  for (let n = 0; n < 2; n++) {
    if (d.stock.wheat < 4) {
      I.action(s, 0, "supplier", "wheat", 4);
      industrialOnly(s, () => d.stock.wheat >= 4);
    }
    I.action(s, 0, "start", "mill");
    industrialOnly(s, () => !d.plants.mill.job);
  }
  I.action(s, 0, "dispatchOrder", side.id);
  industrialOnly(s, () => view(s).receipts.some((b) => b.id === side.id));
  const receipt = view(s).receipts[0];
  assert.equal(receipt.offerId, "mill-rush");
  assert.deepEqual(I.info(s, 0), original);
  const same = view(s).active.find((b) => b.id === primary.id);
  assert.equal(same.reward, guaranteed);
  assert.equal(same.dueAt, primary.dueAt);
  assert.deepEqual(same.delivered, { flour: 3 });
  assert.equal(K.report(s).deliveredBasis, basis);
  I.action(s, 0, "dispatchOrder", primary.id);
  I.action(s, 0, "supplier", "wheat", 4);
  industrialOnly(s, () => d.stock.wheat >= 4);
  I.action(s, 0, "start", "mill");
  industrialOnly(s, () => !d.plants.mill.job);
  I.action(s, 0, "dispatchOrder", primary.id);
  industrialOnly(s, () => view(s).receipts.some((b) => b.id === primary.id));
  assert.deepEqual(I.info(s, 0), nextExpected);
  assert.equal(new Set(view(s).receipts.map((b) => b.id)).size, 2);
  assert.equal(K.report(s).deliveredBasis, 0);
  for (const record of view(s).receipts) {
    const accounting = K.report(s).settlements.find(
      (r) => r.bookingId === record.id,
    );
    assert.equal(accounting.revenue, record.paid);
    assert.ok(Math.abs(accounting.cogs - record.basis) < 1e-8);
  }
  valid(s);
});

test("unfunded and unsupplied manual line batches hold their place; inputs and operating cash enter only the job actually started", () => {
  const s = startRailhead(),
    d = s.industry.regions[0],
    p = d.plants.mill;
  I.action(s, 0, "batchAdd", "mill", "oatmeal");
  I.action(s, 0, "batchAdd", "mill", "flour");
  I.action(s, 0, "batchAdd", "mill", "oatmeal");
  const [one, two, three] = view(s).lines.mill.queue;
  I.action(s, 0, "batchCancel", "mill", three.id);
  const cash = s.cash;
  industrialOnly(s, () => s.elapsed >= 6);
  assert.equal(p.job, null);
  assert.equal(s.cash, cash);
  assert.equal(view(s).lines.mill.queue.length, 2);
  I.action(s, 0, "batchMove", "mill", { id: two.id, direction: "up" });
  industrialOnly(s, () => p.job?.queueId === two.id);
  assert.equal(p.job.recipe, "flour");
  assert.equal(d.stock.wheat, 4);
  assert.ok(s.cash < cash);
  I.action(s, 0, "batchCancel", "mill", two.id);
  const clone = JSON.parse(JSON.stringify(s));
  assert.deepEqual(
    view(s).lines.mill.queue.map((q) => q.id),
    [one.id],
  );
  for (const state of [s, clone]) {
    I.action(state, 0, "supplier", "oats", 4);
    industrialOnly(state, () => state.industry.regions[0].stock.oatmeal >= 3);
    valid(state);
  }
  assert.deepEqual(clone, s);
  assert.equal(d.stock.flour, 3);
  assert.equal(view(s).lines.mill.queue.length, 0);
});

test("planning office programs multiple buyers and priority moves change actual receipts without restarting running work", () => {
  function scenario(first) {
    const s = I.established(),
      d = s.industry.regions[0];
    booking(s, "mill-rush");
    const baker = booking(s, "bakers-cart");
    if (first) I.action(s, 0, "orderPriority", baker.id, "first");
    let queued = false,
      assigned = false;
    run(
      s,
      () => view(s).receipts.length >= 3,
      () => {
        const line = view(s).lines.mill;
        if (
          line.queue.length > 1 &&
          line.queue.some((q) => q.source === "planner" && q.bookingId)
        )
          queued = true;
        if (d.plants.bakery.job?.bookingId === baker.id) assigned = true;
      },
    );
    assert.ok(queued && assigned);
    valid(s);
    return view(s).receipts.find((b) => b.id === baker.id).settledAt;
  }
  assert.ok(scenario(true) < scenario(false));
});

test("receipts use actual deadline crossing, and buy flour places a real paid order while farm-only holds shortages", () => {
  const base = startRailhead(),
    d = base.industry.regions[0];
  const rush = booking(base, "mill-rush");
  I.action(base, 0, "orderPriority", rush.id, "first");
  I.action(base, 0, "procurement", "", "buy");
  const quote = I.supplier(base, 0, "flour"),
    before = base.cash;
  I.action(base, 0, "supplier", "flour", 4);
  assert.equal(base.cash, before - 4 * quote);
  assert.equal(d.stock.flour, 0);
  industrialOnly(base, () => d.stock.flour === 4);
  industrialOnly(base, () => base.elapsed > rush.dueAt + 1);
  I.action(base, 0, "dispatchOrder", rush.id);
  industrialOnly(base, () => view(base).receipts.length === 1);
  assert.equal(view(base).receipts[0].paid, rush.reward);
  assert.ok(view(base).receipts[0].settledAt > rush.dueAt);
  valid(base);
  const s = I.established(),
    r = s.industry.regions[0];
  for (const good of I.goods) r.stock[good] = 0;
  for (const good of S.keys) s.stock[good] = 0;
  K.open(s, true);
  booking(s, "bakers-cart");
  I.action(s, 0, "procurement", "", "grow");
  industrialOnly(s, () => s.elapsed >= 12);
  assert.ok(!r.freight.some((t) => t.kind === "supplier"));
  I.action(s, 0, "procurement", "", "buy");
  industrialOnly(s, () =>
    r.freight.some((t) => t.kind === "supplier" && t.item === "flour"),
  );
  const t = r.freight.find((t) => t.kind === "supplier" && t.item === "flour");
  assert.equal(t.costBasis, t.qty * t.unit);
  assert.equal(r.plants.mill.job, null);
  valid(s);
});

test("stable identifiers are district-scoped, imports reject duplicate allocations, and v9 loaded trucks retain their original buyer", () => {
  const s = I.established(),
    primary = view(s).active[0];
  const fixture = structuredClone(
    require("./fixtures/district-freight-v9.json"),
  );
  I.init(fixture);
  const old = view(fixture).active[0],
    freight = fixture.industry.regions[0].freight;
  assert.equal(old.id, 1);
  assert.ok(
    freight
      .filter((t) => t.kind === "contract")
      .every((t) => t.bookingId === 1),
  );
  assert.ok(I.verify(fixture.industry));
  const oldCash = fixture.cash;
  run(fixture, () => view(fixture).receipts.some((b) => b.id === old.id));
  assert.ok(fixture.cash > oldCash);
  valid(fixture);
  const side = booking(s, "mill-rush");
  I.action(s, 0, "orderPriority", side.id, "first");
  I.action(s, 0, "dispatchOrder", side.id);
  const invalid = structuredClone(s.industry),
    r = invalid.regions[0];
  r.freight[0].qty += 1;
  assert.equal(I.verify(invalid), false);
  assert.equal(view(s).active.find((b) => b.id === primary.id).id, 1);
  s.industry.freightOrders = 2;
  I.action(s, 1, "commission");
  const secondary = booking(s, "mill-rush", 1);
  assert.equal(secondary.id, side.id);
  assert.deepEqual(secondary.delivered, {});
  assert.equal(view(s, 1).active[0].id, 1);
  valid(s);
});

test("a purchasing desk with a tight cash limit buys the highest priority buyer's missing input first", () => {
  function first(preferOats) {
    const s = startRailhead(),
      d = s.industry.regions[0];
    d.stock.wheat = 0;
    s.industry.offices.planning = 2;
    s.industry.offices.supply = 1;
    const oats = booking(s, "oat-club");
    if (preferOats) I.action(s, 0, "orderPriority", oats.id, "first");
    s.cash = I.supplier(s, 0, "oats");
    K.open(s, true);
    industrialOnly(s, () => d.freight.length > 0);
    valid(s);
    return d.freight[0].item;
  }
  assert.equal(first(false), "wheat");
  assert.equal(first(true), "oats");
});
