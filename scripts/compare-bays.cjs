// Two bay configurations operate the same cooperative for three farm days.
"use strict";
const assert = require("node:assert/strict");
const S = require("../dist/sim.js");
const I = require("../dist/industry.js");
const D = S.dock;
const report = (s) => S.crew.geo.report(s, 600);
const round = (x) => Math.round(x * 100) / 100;
function verify(s, label) {
  assert.ok(D.verify(s), "dock " + label + " " + s.elapsed);
  assert.ok(S.crew.verify(s.crew), "crew " + label + " " + s.elapsed);
  assert.ok(S.orders.verify(s), "orders " + label + " " + s.elapsed);
  assert.ok(S.costing.verify(s), "costing " + label + " " + s.elapsed);
  assert.ok(I.verify(s.industry), "industry " + label + " " + s.elapsed);
  assert.ok(
    S.total(s.stock) + S.inbound(s) <= S.capacity(s),
    "inventory cap " + s.elapsed,
  );
}
const dt = 0.1,
  steps = 5400;
function operate(s, n) {
  if (!(n % 100)) {
    if (!s.contract.accepted) S.action(s, "accept");
    S.action(s, "orderPolicy", "", "available");
    if (n % 1800 >= 800) {
      for (const item of S.keys) {
        const surplus = s.stock[item] - 3 - S.needed(s, item);
        if (surplus > 0 && s.waiting.length < 20)
          S.action(s, "sell", item, Math.min(8, surplus));
      }
    }
    if (!s.mill.active && s.stock.wheat >= S.needed(s, "wheat") + 8)
      S.action(s, "mill");
  }
  S.tick(s, dt);
  I.tick(s, dt);
}
function game() {
  const s = I.established();
  S.action(s, "room");
  for (const role of ["reaper", "hand", "carrier", "grower"])
    S.action(s, "hire", "", role);
  for (let p = 0; p < 4; p++) {
    S.action(s, "plot", "", p);
    S.action(s, "expandPlot");
  }
  assert.equal(s.crew.workers.length, 8);
  assert.equal(S.fleet(s), 3);
  assert.equal(S.capacity(s), 180);
  verify(s, "setup");
  return s;
}
const seed = game();
function trial(bays) {
  const s = structuredClone(seed);
  if (bays === 2) S.action(s, "dockBay");
  let maxQ = 0,
    fullTicks = 0,
    occupiedTicks = 0,
    resumed = null,
    resumedAt = null,
    clip = null;
  for (let n = 0; n < steps; n++) {
    operate(s, n);
    if (resumed) operate(resumed, n);
    verify(s, "live");
    if (resumed && n % 100 === 0) verify(resumed, "restored");
    const q = s.dock.queue.length;
    if (q > maxQ) maxQ = q;
    const positions = s.dock.slots.concat(s.dock.queue).filter(Boolean);
    const allReady = positions.every(
      (e) => e.actor !== "worker" || s.crew.workers[e.id].state !== "blocked",
    );
    const free = S.capacity(s) - S.total(s.stock) - S.inbound(s);
    if (
      bays === 1 &&
      q >= 2 &&
      positions.some((e) => e.actor === "cart") &&
      allReady &&
      free >=
        positions.reduce(
          (total, e) =>
            total + (e.actor === "worker" ? s.crew.workers[e.id].cargo : 0),
          0,
        ) +
          35 &&
      (!clip || positions.length > clip.num)
    )
      clip = { state: structuredClone(s), n, num: positions.length };
    if (!resumed && q >= 2 && s.dock.slots.some(Boolean)) {
      resumed = JSON.parse(JSON.stringify(s));
      resumedAt = round(s.elapsed);
      verify(resumed, "snapshot");
    }
    if (S.total(s.stock) + S.inbound(s) === S.capacity(s)) fullTicks++;
    if (s.trips.length === 3) occupiedTicks++;
  }
  assert.ok(resumed, "Never reached congestion");
  assert.deepEqual(resumed, s);
  const r = report(s);
  console.log({
    bays,
    workers: s.crew.workers.length,
    fleet: S.fleet(s),
    elapsed: round(s.elapsed),
    received: r.received,
    shipped: r.shipped,
    loads: r.dockLoads,
    maxQ,
    waitActorSec: round(r.dockWait),
    blockedWorkerSec: round(r.blocked),
    fullWarehouse_s: round(fullTicks * dt),
    allThreeCartsInUse_s: round(occupiedTicks * dt),
    resumedAt,
    completed: s.completed,
  });
  return clip;
}
const clip = trial(1);
trial(2);
const actor = (e) => e.actor + ":" + e.id + ":" + e.queuedAt;
const start = clip.state,
  cohort = new Set(
    start.dock.slots.concat(start.dock.queue).filter(Boolean).map(actor),
  );
for (const bays of [1, 2]) {
  const s = structuredClone(start);
  if (bays === 2) S.action(s, "dockBay");
  const before = report(s);
  let n = clip.n + 1;
  while (
    s.dock.slots.concat(s.dock.queue).some((e) => e && cohort.has(actor(e)))
  ) {
    assert.ok(n - clip.n < 10000);
    operate(s, n++);
    verify(s, "cohort");
  }
  const after = report(s);
  console.log({
    cohortSize: cohort.size,
    at: round(start.elapsed),
    bays,
    timeToClear_s: round(s.elapsed - start.elapsed),
    allWaitSecondsInInterval: round(after.dockWait - before.dockWait),
    allLoadsCleared: after.dockLoads - before.dockLoads,
  });
}
