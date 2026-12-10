// Run with node scripts/compare-crops.cjs. Times are elapsed simulation seconds.
const assert = require("node:assert/strict");
const S = require("../dist/sim.js");
const I = require("../dist/industry.js");

function until(s, done) {
  while (!done() && s.elapsed < 600) {
    S.tick(s, 0.25);
    I.tick(s, 0.25);
  }
  assert.ok(done(), "Timed out before the crop or its payment arrived");
}

function compare(crop, useBuyer = false) {
  const s = S.fresh(),
    name = S.items[crop].name,
    lot = s.crew.plots[0];
  I.init(s);
  const openingCash = s.cash;
  S.action(s, "crop", "field", crop);
  S.action(s, "sow");
  const seed = openingCash - s.cash;
  until(s, () => lot.tiles.every((tile) => tile.phase === "ready"));
  S.action(s, "harvest");
  const units = S.yieldSize(s);
  until(s, () => s.stock[crop] === units);
  const storedAt = s.elapsed;
  const offer = useBuyer && S.economy.offers(s).find((o) => o.item === crop);
  assert.ok(!useBuyer || offer?.remaining > 0);
  if (offer) S.action(s, "buyerOffer", "", offer.id);
  if (s.stock[crop]) S.action(s, "sell", crop, s.stock[crop]);
  assert.equal(s.stock[crop], 0);
  until(s, () => s.shipped === units);
  const accounts = S.costing.report(s),
    proceeds = s.sales;
  assert.equal(accounts.revenue, proceeds);
  assert.ok(Math.abs(accounts.cogs - seed) < 1e-8);
  assert.equal(s.cash - openingCash, proceeds - seed);
  return {
    crop: name,
    outlet: offer ? "Buyer + spot" : "Spot",
    seed,
    units,
    storedAt,
    buyerUnits: offer ? Math.min(offer.remaining, units) : 0,
    buyerPrice: offer ? offer.unit : 0,
    proceeds,
    paidAt: s.elapsed,
    afterSeed: proceeds - seed,
    closingCash: s.cash,
  };
}

const table = () => [
  ...Object.keys(S.crops).map((c) => compare(c)),
  compare("oats", true),
];
const rows = table();
assert.deepEqual(table(), rows, "The repeated runs must match");
console.log(
  "Spring, 12 dry tiles, one hand, starter basket and handcart, $1,250 opening cash.",
);
console.log(
  "Harvest starts when all tiles are ripe. Sell when all units reach the barn.",
);
console.log(
  "storedAt and paidAt are seconds from sowing. afterSeed is receipts less seed.",
);
console.table(rows);
