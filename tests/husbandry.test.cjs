const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const S = require("../dist/sim.js");
const I = require("../dist/industry.js");
const H = S.husbandry;
const K = S.costing;
const until = (s, condition, limit = 240) => {
  for (let i = 0; i < limit * 4 && !condition(); i++) S.tick(s, 0.25);
  assert.ok(
    condition(),
    "Timed out waiting for a husbandry or transport event",
  );
};
const advance = (s, seconds) => {
  for (let i = 0; i < seconds * 4; i++) S.tick(s, 0.25);
};
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + " vs " + b);
function receiveCrop(s, item, qty, basis) {
  if (basis) S.ledger(s, -basis, "Test crop purchase", "materials");
  K.put(s, "farm", item, qty, basis);
  s.stock[item] += qty;
}
function start(s, yard, key) {
  if (!s.crew.built[yard]) S.action(s, "build", yard);
  if (key !== yard) S.action(s, "stockAnimal", key);
  assert.equal(s.animals[key].count, 1);
}
function row(s, key) {
  return H.view(s, H.species[key].yard).species.find((a) => a.key === key);
}

test("both yards expose map and stock-book data on fresh Homestead and Cooperative starts", () => {
  for (const [s, built] of [
    [S.fresh(), false],
    [I.openShift(), true],
  ]) {
    for (const yard of ["dairy", "coop"]) {
      const v = H.view(s, yard);
      assert.equal(v.built, built);
      assert.equal(v.occupied, built ? 1 : 0);
      assert.deepEqual(
        v.species.map((a) => a.key),
        H.yards[yard],
      );
      assert.ok(
        v.species.every(
          (a) => Number.isFinite(a.cycleSeconds) && a.rations.length > 0,
        ),
      );
      assert.equal(
        v.species[0].heads,
        built ? H.species[yard].headsPerGroup : 0,
      );
    }
  }
});
test("sheep, goats and ducks produce distinct goods that physically pass through their own yard, cart and bay", () => {
  for (const [key, yard, item, count] of [
    ["sheep", "dairy", "wool", 2],
    ["goats", "dairy", "goatMilk", 2],
    ["ducks", "coop", "duckEggs", 3],
  ]) {
    const s = S.fresh();
    start(s, yard, key);
    assert.equal(row(s, key).status, "Needs feed");
    const startingCash = s.cash;
    S.action(s, "feed", key);
    assert.equal(s.cash, startingCash - 6);
    until(s, () => s.animals[key].ready === count);
    close(s.animals[key].feedBasis, 4);
    close(s.costing.stock.farm[item].basis, 2);
    assert.equal(s.stock[item], 0);
    S.action(s, "collect", key);
    assert.equal(s.queued[yard][item], count);
    assert.equal(s.animals[key].ready, 0);
    until(s, () =>
      s.trips.some((t) => t.item === item && t.purpose === "pickup"),
    );
    assert.equal(s.stock[item], 0);
    until(s, () =>
      s.dock.queue
        .concat(s.dock.slots)
        .some((e) => e?.actor === "cart" && e.mode === "receive"),
    );
    assert.equal(s.stock[item], 0);
    until(s, () => s.stock[item] === count);
    S.action(s, "sell", item, count);
    until(s, () => s.shipped === count);
    assert.ok(K.verify(s));
    assert.ok(H.verify(s));
  }
});
test("ration selection changes future feed quality, consumes the named crops with their cost, and never substitutes a missing ingredient", () => {
  const s = S.fresh();
  start(s, "dairy", "sheep");
  S.action(s, "ration", "sheep", "protein");
  const empty = s.cash;
  S.action(s, "feed", "sheep");
  assert.equal(s.cash, empty);
  assert.equal(s.animals.sheep.feed, 0);
  receiveCrop(s, "peas", 1, 5);
  receiveCrop(s, "barley", 1, 3);
  S.action(s, "feed", "sheep");
  assert.equal(s.stock.peas, 0);
  assert.equal(s.stock.barley, 0);
  assert.equal(s.animals.sheep.feed, 6);
  close(s.animals.sheep.feedBasis, 8);
  close(s.animals.sheep.feedQuality, 1.3);
  const quicker = row(s, "sheep").cycleSeconds;
  S.action(s, "ration", "sheep", "forage");
  close(row(s, "sheep").cycleSeconds, quicker);
  assert.ok(!row(s, "sheep").canFeed);
  const plain = S.fresh();
  start(plain, "dairy", "sheep");
  S.action(plain, "feed", "sheep");
  assert.ok(quicker < row(plain, "sheep").cycleSeconds);
  until(s, () => s.animals.sheep.ready === 2);
  close(s.costing.stock.farm.wool.basis, 8 / 6);
  assert.ok(K.verify(s));
});
test("housing is shared by species and an added group consumes more feed for a larger physical batch", () => {
  const s = S.fresh();
  S.action(s, "stockAnimal", "ducks");
  assert.equal(s.animals.ducks.count, 0);
  start(s, "dairy", "sheep");
  start(s, "dairy", "goats");
  const cash = s.cash;
  S.action(s, "stockAnimal", "goats");
  assert.equal(s.cash, cash);
  assert.equal(H.view(s, "dairy").occupied, 3);
  S.action(s, "livestockSpace", "dairy");
  S.action(s, "stockAnimal", "goats");
  assert.equal(H.view(s, "dairy").capacity, 5);
  assert.equal(row(s, "goats").heads, 4);
  assert.equal(row(s, "goats").yield, 4);
  S.action(s, "feed", "goats");
  until(s, () => s.animals.goats.ready === 4);
  assert.equal(s.animals.goats.feed, 1);
  close(s.animals.goats.feedBasis, 2);
  assert.equal(row(s, "goats").status, "Needs feed");
  close(s.costing.stock.farm.goatMilk.basis, 4);
  assert.equal(H.view(s, "coop").occupied, 0);
  assert.ok(H.verify(s));
  assert.ok(K.verify(s));
});
test("automatic collection can stop for full yard crates, resume after a real pickup, and be paused", () => {
  const s = S.fresh();
  start(s, "coop", "ducks");
  S.action(s, "feed", "ducks");
  S.action(s, "upgrade", "coop");
  receiveCrop(s, "corn", S.capacity(s), 0);
  // A full output crate and a full warehouse form independent bottlenecks.
  K.put(s, "farm", "eggs", 48, 0);
  s.queued.coop.eggs = 48;
  until(s, () => s.animals.ducks.ready === 3);
  assert.equal(s.queued.coop.duckEggs, 0);
  assert.equal(S.total(s.queued.coop), 48);
  assert.equal(s.stock.duckEggs, 0);
  const saved = JSON.parse(JSON.stringify(s));
  for (const f of [s, saved]) {
    S.action(f, "sell", "corn", 40);
    until(f, () => f.queued.coop.duckEggs > 0);
    S.action(f, "animalAutomation", "ducks", "collect");
    assert.equal(row(f, "ducks").autoCollect, false);
    advance(f, 55);
  }
  assert.deepEqual(saved, s);
  assert.ok(s.animals.ducks.ready > 0);
  assert.ok(K.verify(s));
});
test("tier-three feed and the paid stockkeeper act only on stocked animals and retain automation preferences", () => {
  const s = I.established();
  start(s, "dairy", "goats");
  S.action(s, "yardSteward", "dairy");
  s.animals.goats.care = 55;
  const before = s.cash;
  S.tick(s, 0.1);
  assert.equal(s.animals.goats.care, 100);
  assert.ok(s.animals.goats.feed > 0);
  assert.ok(s.cash <= before - 2);
  S.action(s, "animalAutomation", "goats", "feed");
  const t = JSON.parse(JSON.stringify(s));
  assert.equal(row(t, "goats").autoFeed, false);
  assert.equal(t.animals.sheep.feed, 0);
  assert.ok(K.verify(t));
  assert.ok(H.verify(t));
  const bad = structuredClone(t);
  bad.animals.goats.count = 8;
  assert.equal(H.verify(bad), false);
  bad.animals.goats.count = 1;
  bad.animals.goats.ration = "other";
  assert.equal(H.verify(bad), false);
});
test("the released v4 cooperative migrates its active cow/hen cycles in place and adds no specialty inventory or capital", () => {
  const old = JSON.parse(
    fs.readFileSync(
      path.join(__dirname, "fixtures/cooperative-v4.json"),
      "utf8",
    ),
  );
  const prior = structuredClone(old.animals),
    cash = old.cash,
    history = old.costing.flows.capital;
  S.agriculture.migrate(old);
  H.migrate(old);
  assert.equal(old.cash, cash);
  assert.equal(old.costing.flows.capital, history);
  assert.equal(old.animals.goats.count, 0);
  for (const key of ["dairy", "coop"]) {
    for (const field of ["feed", "feedBasis", "ready", "progress", "care"])
      assert.equal(old.animals[key][field], prior[key][field]);
  }
  assert.ok(H.verify(old));
  const snapshot = structuredClone(old);
  H.migrate(old);
  assert.deepEqual(snapshot, old);
  S.tick(old, 0.25);
  assert.ok(H.verify(old));
  assert.ok(K.verify(old));
});

test("frequent milk pickups leave transport turns for wool and goat milk in the same yard", () => {
  const s = S.fresh(),
    items = [];
  start(s, "dairy", "sheep");
  start(s, "dairy", "goats");
  S.action(s, "priority", "dairy");
  for (const [item, qty] of [
    ["milk", 28],
    ["wool", 4],
    ["goatMilk", 4],
  ]) {
    K.put(s, "farm", item, qty, 0);
    s.queued.dairy[item] += qty;
  }
  const seen = new Set();
  until(s, () => {
    for (const t of s.trips)
      if (t.purpose === "pickup" && !seen.has(t.id)) {
        seen.add(t.id);
        items.push(t.item);
      }
    return items.length === 3;
  });
  assert.deepEqual(items, ["milk", "wool", "goatMilk"]);
  assert.ok(s.queued.dairy.milk > 0);
  assert.ok(H.verify(s));
  assert.ok(K.verify(s));
});
