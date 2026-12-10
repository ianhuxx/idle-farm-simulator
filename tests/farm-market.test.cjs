"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../dist/sim.js");

test("bulk and split bookings lock identical spot receipts across price tiers", () => {
  const make = () => {
    const s = S.fresh();
    s.stock.corn = 40;
    return s;
  };
  const bulk = make(),
    split = make();
  const first = S.price(bulk, "corn"),
    quote = S.economy.quote(bulk, "corn", 40);
  assert.ok(quote.total < first * 40);
  S.action(bulk, "sell", "corn", 40);
  for (const qty of [11, 7, 14, 8]) S.action(split, "sell", "corn", qty);
  const locked = (s) => s.waiting.reduce((n, t) => n + t.qty * t.unit, 0);
  assert.equal(locked(split), quote.total);
  assert.equal(locked(bulk), quote.total);
  assert.equal(bulk.stock.corn, 0);
  assert.ok(S.price(bulk, "corn") < first);
  assert.ok(S.economy.verify(bulk));
  for (let n = 0; n < 8000 && bulk.shipped < 40; n++) S.tick(bulk, 0.1);
  assert.equal(bulk.sales, quote.total);
  assert.equal(
    bulk.marketTrade.days.reduce((n, r) => n + (r.spot.corn || 0), 0),
    40,
  );
  assert.ok(S.costing.verify(bulk));
});

test("daily buyer quotas survive cart splitting, a day change, and save restoration", () => {
  const s = S.fresh();
  s.elapsed = 179;
  s.stock.oats = 15;
  const buyer = S.economy.offers(s)[0],
    other = S.economy.offers(s, 2)[0];
  assert.equal(buyer.item, "oats");
  assert.equal(other.item, "barley");
  S.action(s, "buyerOffer", "", buyer.id);
  assert.equal(s.stock.oats, 3);
  assert.equal(s.sales, 0);
  assert.equal(S.economy.offers(s)[0].remaining, 0);
  S.action(s, "buyerOffer", "", buyer.id);
  assert.equal(s.stock.oats, 3);
  for (let n = 0; n < 20; n++) S.tick(s, 0.1);
  const r = JSON.parse(JSON.stringify(s));
  assert.equal(S.day(r), 2);
  assert.ok(S.economy.verify(r));
  assert.equal(S.economy.offers(r)[0].booked, 0);
  assert.match(S.action(r, "buyerOffer", "", buyer.id), /closed/);
  for (let n = 0; n < 8000 && r.shipped < buyer.limit; n++) S.tick(r, 0.1);
  assert.equal(r.sales, buyer.unit * buyer.limit);
  assert.equal(
    r.marketTrade.days.find((d) => d.day === 2).buyerSales.oats,
    buyer.limit,
  );
  assert.equal(S.economy.loadPressure(r, "oats"), 0);
  assert.ok(S.economy.verify(r));
  assert.ok(S.costing.verify(r));
  const invalid = structuredClone(r);
  invalid.marketTrade.days[0].booked[0] = buyer.limit + 1;
  assert.equal(S.economy.verify(invalid), false);
});
