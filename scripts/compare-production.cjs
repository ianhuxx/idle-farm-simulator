// Replay promised deliveries from the same playable cooperative save.
const assert = require("node:assert/strict");
const S = require("../dist/sim.js");
const I = require("../dist/industry.js");
const F = require("../dist/order-forecast.js");
const K = require("../dist/costing.js");

const district = 0;
const opening = I.openShift();
const copy = () => structuredClone(opening);
const board = (s) => I.production.view(s, district);
const buy = (s, offer) => I.action(s, district, "acceptOffer", offer);
const near = (a, b) =>
  assert.ok(Math.abs(a - b) <= 0.251, `${a} differs from ${b}`);

function advance(s, seconds) {
  for (let step = 0; step < seconds * 4; step++) {
    S.tick(s, 0.25);
    I.tick(s, 0.25);
  }
}

function deliver(s, orderId) {
  const start = s.elapsed;
  while (s.elapsed < start + 900) {
    const receipt = board(s).receipts.find((r) => r.id === orderId);
    if (receipt) return receipt;
    S.tick(s, 0.25);
    I.tick(s, 0.25);
  }
  throw new Error("Unfulfilled booking " + orderId);
}

function competing(bakeryFirst) {
  const s = copy();
  advance(s, 20);
  const decisionAt = s.elapsed;
  buy(s, "mill-rush");
  buy(s, "bakers-cart");
  const baker = board(s).active.find((b) => b.offerId === "bakers-cart");
  if (bakeryFirst)
    I.action(s, district, "orderPriority", String(baker.id), "first");
  const expected = board(s).active.map((b) => ({
    name: b.name,
    id: b.id,
    forecast: F.run(s, district, { orderId: b.id }),
  }));
  return expected.map(({ name, id, forecast }) => {
    const receipt = deliver(s, id);
    near(forecast.finishAt, receipt.settledAt);
    const ledger = K.report(s).settlements.find(
      (r) => r.id.startsWith("R1-") && r.bookingId === id,
    );
    near(forecast.margin, ledger.contribution);
    assert.equal(ledger.at, receipt.settledAt);
    assert.ok(K.verify(s));
    return {
      "Priority choice": bakeryFirst ? "Baker first" : "Booking order",
      Buyer: name,
      "Estimated arrival (s)": +(forecast.finishAt - decisionAt).toFixed(2),
      "Actual arrival (s)": +(receipt.settledAt - decisionAt).toFixed(2),
      "Deadline slack (s)": +(receipt.dueAt - receipt.settledAt).toFixed(2),
      "Paid contribution ($)": +ledger.contribution.toFixed(2),
    };
  });
}

function sourcing(source) {
  const s = copy(),
    offerId = "mill-rush";
  const decisionAt = s.elapsed;
  const f = F.run(s, district, { offerId, source });
  I.action(s, district, "procurement", "", source);
  buy(s, offerId);
  const order = board(s).active.find((b) => b.offerId === offerId);
  const receipt = deliver(s, order.id);
  near(f.finishAt, receipt.settledAt);
  near(f.margin, receipt.paid - receipt.basis);
  return {
    Source: source,
    "Elapsed to last delivery (s)": +(receipt.settledAt - decisionAt).toFixed(
      2,
    ),
    "Receipts ($)": receipt.paid,
    "Carried cost ($)": +receipt.basis.toFixed(2),
    "Contribution ($)": +f.margin.toFixed(2),
  };
}

console.table([...competing(false), ...competing(true)]);
console.table(["grow", "buy"].map(sourcing));
