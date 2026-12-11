const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../dist/sim.js");
const I = require("../dist/industry.js");
const F = require("../dist/order-forecast.js");

// A commissioned mill with the public automation upgrades already installed.
// Removing its opening grant makes the choice of flour source observable.
function commissioned() {
  const s = S.fresh();
  s.completed = 1;
  s.contract.index = 1;
  s.contract.accepted = false;
  I.init(s);
  I.action(s, 0, "commission");
  const d = s.industry.regions[0];
  Object.assign(s.industry.offices, { dispatch: 2, planning: 2, supply: 2 });
  d.policies.sales = false;
  d.reserve = 0;
  S.costing.take(s, 0, "wheat", d.stock.wheat);
  d.stock.wheat = 0;
  S.action(s, "planRoutine", 0, "wheat");
  return s;
}
const active = (s) => I.production.view(s, 0).active;
function shift(s) {
  S.tick(s, 0.25);
  I.tick(s, 0.25);
}
function playToReceipt(s, id, horizon) {
  for (let t = 0; t < horizon; t += 0.25) {
    shift(s);
    const receipt = s.industry.regions[0].production.receipts.find(
      (r) => r.id === id,
    );
    if (receipt) return receipt;
  }
  assert.fail("Expected the buyer to pay during the played shift");
}
function checkReceipt(result, receipt) {
  assert.equal(result.finishAt, receipt.settledAt);
  assert.equal(result.cost, receipt.basis);
  assert.equal(result.revenue, receipt.paid);
  assert.equal(result.margin, receipt.paid - receipt.basis);
  assert.equal(result.slack, receipt.dueAt - receipt.settledAt);
  assert.equal(result.stages.at(-1).endAt, receipt.settledAt);
}
function addFlour(s, qty) {
  s.industry.regions[0].stock.flour += qty;
  S.costing.put(s, 0, "flour", qty, 4 * qty);
}

test("matched farm, grower, and finished-flour sourcing forecasts equal played receipts", () => {
  const s = commissioned();
  const orderId = active(s)[0].id;
  const initial = structuredClone(s);
  const results = {};
  for (const source of ["grow", "balanced", "buy"]) {
    const result = F.run(s, 0, { orderId, source, horizon: 400 });
    results[source] = result;
    const played = structuredClone(initial);
    I.action(played, 0, "procurement", "", source);
    checkReceipt(result, playToReceipt(played, orderId, 400));
    assert.equal(result.status, "on-time");
    assert.deepEqual(result.missing, []);
    assert.ok(result.initialMissing.some((r) => r.item === "flour"));
    for (const stage of result.stages.filter(
      (stage) => stage.startAt !== null,
    )) {
      assert.ok(stage.endAt >= stage.startAt && stage.endAt <= result.finishAt);
      assert.ok(
        stage.activeSeconds >= 0 &&
          stage.activeSeconds <= stage.endAt - stage.startAt + 1e-8,
      );
    }
  }
  const { grow, buy, balanced } = results;
  assert.ok(
    buy.finishAt < balanced.finishAt && balanced.finishAt < grow.finishAt,
  );
  assert.ok(buy.margin < balanced.margin && balanced.margin < grow.margin);
  const phase = (r, k) => r.stages.find((stage) => stage.key === k);
  assert.match(phase(grow, "field").detail, /Harvesting · Wheat/);
  assert.match(phase(grow, "supply").detail, /Farm pickup · Wheat/);
  assert.match(phase(grow, "production").detail, /Roller mill · Flour/);
  assert.match(phase(balanced, "supply").detail, /Supplier · Wheat/);
  assert.equal(phase(balanced, "field").startAt, null);
  assert.equal(phase(buy, "field").startAt, null);
  assert.equal(phase(buy, "production").startAt, null);
  assert.match(phase(buy, "supply").detail, /Supplier · Flour/);
  assert.match(phase(buy, "dock").detail, /Unloading/);
  assert.deepEqual(s, initial);
});

test("prebooking projects a late receipt without accepting the offer or spending live cash", () => {
  const s = commissioned();
  const initial = structuredClone(s);
  const result = F.run(s, 0, {
    offerId: "mill-rush",
    source: "grow",
    priority: "first",
    horizon: 350,
  });
  assert.deepEqual(s, initial);
  assert.equal(result.status, "late");
  assert.ok(result.slack < 0);
  I.action(s, 0, "procurement", "", "grow");
  I.action(s, 0, "acceptOffer", "mill-rush");
  const buyer = active(s).find((b) => b.offerId === "mill-rush");
  assert.equal(buyer.id, result.orderId);
  I.action(s, 0, "orderPriority", String(buyer.id), "first");
  checkReceipt(result, playToReceipt(s, buyer.id, 350));
});

test("promoting a competing buyer changes the arrival times of both actual consignments", () => {
  const s = commissioned();
  I.action(s, 0, "acceptOffer", "mill-rush");
  addFlour(s, 10);
  const [county, rush] = active(s);
  function pair(promoteId) {
    const played = structuredClone(s);
    if (promoteId !== undefined)
      I.action(played, 0, "orderPriority", String(promoteId), "first");
    for (let t = 0; t < 100; t += 0.25) shift(played);
    return [county, rush].map((b) => {
      const result = F.run(s, 0, { orderId: b.id, promoteId, horizon: 100 });
      const receipt = played.industry.regions[0].production.receipts.find(
        (r) => r.id === b.id,
      );
      assert.ok(receipt);
      checkReceipt(result, receipt);
      return result.finishAt;
    });
  }
  const baseline = pair();
  const reprioritized = pair(rush.id);
  assert.ok(baseline[0] < reprioritized[0] && baseline[1] > reprioritized[1]);
  assert.equal(active(s)[0].id, county.id);
});

test("in-flight order replays can be sliced over frames while the visible save changes", () => {
  const s = commissioned();
  const id = active(s)[0].id;
  addFlour(s, 6);
  I.action(s, 0, "dispatchOrder", String(id));
  for (let t = 0; t < 2; t += 0.25) shift(s);
  assert.ok(
    s.industry.regions[0].freight.some((t) => t.bookingId === id && t.yard),
  );
  const snapshot = structuredClone(s);
  const job = F.create(s, 0, { orderId: id });
  assert.equal(job.result(), null);
  assert.equal(job.advance(1), false);
  I.action(s, 0, "procurement", "", "buy");
  shift(s);
  let slices = 1;
  while (!job.advance(1)) slices++;
  assert.ok(slices > 4 && slices < 300 * 4);
  assert.deepEqual(job.result(), F.run(snapshot, 0, { orderId: id }));
  assert.equal(job.result().asOf, snapshot.elapsed);
  assert.deepEqual(job.result().initialMissing, []);
  checkReceipt(job.result(), playToReceipt(snapshot, id, 100));
});

test("an unstaffed district and a bounded replay report missing goods, never unearned margins", () => {
  const s = commissioned();
  const id = active(s)[0].id;
  const cutoff = F.run(s, 0, { orderId: id, source: "grow", horizon: 2 });
  assert.equal(cutoff.status, "horizon");
  assert.equal(cutoff.horizon, 2);
  assert.ok(cutoff.blocker);
  assert.ok(cutoff.missing.some((k) => k.item === "wheat"));
  assert.equal(cutoff.stages.find((x) => x.key === "field").endAt, null);
  s.industry.offices.dispatch = 0;
  const blocked = F.run(s, 0, { orderId: id, source: "buy", horizon: 60 });
  assert.equal(blocked.status, "blocked");
  assert.match(blocked.blocker, /dispatch/i);
  for (const result of [cutoff, blocked]) {
    for (const key of ["cost", "revenue", "margin", "finishAt", "slack"])
      assert.equal(result[key], null);
  }
  const before = structuredClone(s);
  for (const options of [
    { offerId: "unknown" },
    { orderId: 9000 },
    { offerId: "county" },
    { orderId: id, promoteId: 9000 },
  ]) {
    const invalid = F.run(s, 0, options);
    assert.equal(invalid.status, "blocked");
    assert.ok(invalid.blocker);
  }
  assert.deepEqual(s, before);
});

test("a persistent purchasing cash floor remains the causal wait after trace deduplication", () => {
  const s = commissioned();
  const id = active(s)[0].id;
  s.industry.regions[0].cashFloor = 99999;
  const result = F.run(s, 0, { orderId: id, source: "buy", horizon: 30 });
  assert.equal(result.status, "horizon");
  assert.match(result.blocker, /Flour costs.*99999.*cash/);
  assert.ok(result.missing.some((r) => r.item === "flour" && r.qty === 6));
});

test("a partially arrived order carries both earlier and future deliveries in its projected margin", () => {
  const s = commissioned();
  const id = active(s)[0].id;
  I.action(s, 0, "procurement", "", "grow");
  addFlour(s, 3);
  I.action(s, 0, "dispatchOrder", String(id));
  for (let t = 0; t < 22; t += 0.25) shift(s);
  const booked = active(s)[0];
  assert.deepEqual(booked.delivered, { flour: 3 });
  assert.equal(booked.basis, 12);
  const f = F.run(s, 0, { orderId: id, source: "buy", horizon: 100 });
  assert.deepEqual(f.initialMissing, [{ item: "flour", qty: 3 }]);
  assert.equal(f.asOf, s.elapsed);
  const unit = I.supplier(s, 0, "flour");
  assert.equal(f.cost, booked.basis + 3 * unit);
  I.action(s, 0, "procurement", "", "buy");
  checkReceipt(f, playToReceipt(s, id, 100));
});
