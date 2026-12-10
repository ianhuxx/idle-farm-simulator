// Replay each dispatch rule from the same mature harvest. Units of time are simulation seconds.
"use strict";
const assert = require("node:assert/strict");
const farm = require("../dist/sim.js");
const net = farm.crew.geo;
const dt = 1 / 30;
const round = (n) => +n.toFixed(2);
const start = farm.fresh();
farm.action(start, "sow");
function advance(s, done) {
  for (let ticks = 0; ticks < 18000; ticks++) {
    if (done()) return;
    farm.tick(s, dt);
  }
  throw Error("The scenario did not finish in ten simulated minutes");
}
advance(
  start,
  () =>
    start.crew.plots[0].tiles.every((t) => t.phase === "ready") &&
    start.crew.workers.every((w) => w.state === "idle"),
);
function compare(rule) {
  const s = structuredClone(start);
  farm.action(s, "orderPolicy", "", rule);
  if (rule === "minimum") farm.action(s, "orderMinimum", "", 3);
  farm.action(s, "harvest");
  advance(s, () => {
    if (rule === "manual" && s.stock.wheat >= 12 && !s.completed)
      farm.action(s, "dispatch");
    return s.completed === 1;
  });
  const paid = s.orderBook.history[0];
  assert.equal(s.shipped, 12);
  assert.equal(paid.paid, 213);
  assert.equal(
    paid.loads.reduce((n, l) => n + l.qty, 0),
    12,
  );
  const flow = net.report(s, 600);
  return {
    policy: rule === "minimum" ? "minimum (3)" : rule,
    firstDepartureSeconds: round(
      Math.min(
        ...paid.events.filter((e) => e.type === "departed").map((e) => e.at),
      ) - start.elapsed,
    ),
    payoutSeconds: round(s.elapsed - start.elapsed),
    loads: paid.loads.length,
    harvestedByPayout: s.harvested,
    dockWaitActorSeconds: round(flow.dockWait),
    paid: paid.paid,
  };
}
const runs = ["manual", "available", "minimum", "full-cart", "full-order"].map(
  compare,
);
console.log(
  JSON.stringify(
    { step: dt, sowToMatureSeconds: round(start.elapsed), runs },
    null,
    2,
  ),
);
