const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../dist/sim.js");
const I = require("../dist/industry.js");
const K = require("../dist/costing.js");

test("two buyers receiving the same goods retain their own delivery cost and receipt", () => {
  const s = S.fresh();
  I.init(s);
  K.open(s);
  const d = s.industry.regions[0];
  d.booked = true;
  d.delivered = { flour: 2 };
  d.production = {
    ...d.production,
    primaryId: 1,
    bookings: [{ id: 2, name: "Village bakery", delivered: { flour: 2 } }],
  };
  // These equal-size consignments cost different amounts to produce.
  S.ledger(s, -26, "Ingredients used", "materials");
  K.deliver(s, 0, "flour", 2, 6, 1);
  K.deliver(s, 0, "flour", 2, 20, 2);
  assert.equal(K.report(s).deliveredBasis, 26);
  assert.equal(K.verify(s), true);
  const clone = JSON.parse(JSON.stringify(s));
  clone.costing.bookingPending["0:2"].flour.qty++;
  assert.equal(K.verify(clone), false);

  s.elapsed += 1;
  const second = K.settle(s, 0, 44, { flour: 20 }, 2);
  d.production.bookings = [];
  d.orders++;
  S.ledger(s, 44, "Village bakery", "sales");
  assert.equal(second.label, "Village bakery");
  assert.equal(second.bookingId, 2);
  assert.equal(second.cogs, 20);
  assert.equal(second.contribution, 24);
  assert.equal(K.report(s).deliveredBasis, 6);
  assert.equal(K.verify(s), true);
  assert.equal(K.settle(s, 0, 44, { flour: 20 }, 2), undefined);

  const first = K.settle(s, 0, 30, { flour: 20 }, 1, s.elapsed - 0.125);
  assert.deepEqual(
    s.costing.settlements.map((r) => r.bookingId),
    [2, 1],
  );
  d.booked = false;
  d.delivered = {};
  d.orders++;
  S.ledger(s, 30, "Primary buyer", "sales");
  assert.equal(first.cogs, 6);
  assert.equal(first.contribution, 24);
  assert.equal(K.report(s).deliveredBasis, 0);
  assert.equal(K.verify(s), true);
});

test("v9 partially delivered cost follows the migrated regional booking", () => {
  const s = S.fresh();
  I.init(s);
  K.open(s);
  const d = s.industry.regions[0];
  d.booked = true;
  d.delivered = { butter: 1 };
  S.ledger(s, -7, "Butter inputs", "materials");
  delete s.costing.bookingPending;
  s.costing.pending[0] = { butter: { qty: 1, basis: 7 } };
  d.production = { ...d.production, primaryId: 1, bookings: [] };
  assert.equal(K.verify(s), true);
  assert.deepEqual(s.costing.pending[0], {});
  assert.deepEqual(s.costing.bookingPending["0:1"].butter, {
    qty: 1,
    basis: 7,
  });
  assert.equal(K.report(s).deliveredBasis, 7);
  assert.equal(K.verify(JSON.parse(JSON.stringify(s))), true);
});
