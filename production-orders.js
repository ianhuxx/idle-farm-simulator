/* District bookings own their promised cargo; production queues own future work.
   Only regional freight arrivals recognize a delivery or payment. */
(function (root) {
  "use strict";
  const limit = 3;
  const queueLimit = 8;
  const offers = [
    {
      offerId: "mill-rush",
      buyer: "Willow bakehouse",
      name: "Rush flour sacks",
      goods: { flour: 4 },
      reward: 174,
      due: 86,
    },
    {
      offerId: "bakers-cart",
      buyer: "Station sandwich counter",
      name: "Morning baker’s cart",
      goods: { bread: 4, flour: 2 },
      reward: 326,
      due: 145,
    },
    {
      offerId: "oat-club",
      buyer: "North Valley breakfast club",
      name: "Rolled oat delivery",
      goods: { oatmeal: 6 },
      reward: 272,
      due: 125,
    },
  ];
  const modes = ["balanced", "grow", "buy"];
  const I = () => root.FactorySim;
  const indexMap = (keys, fn) =>
    Object.fromEntries(keys.map((key) => [key, fn(key)]));
  function init(s, i) {
    const d = s.industry.regions[i];
    if (d.production === undefined) {
      d.production = {
        version: 1,
        nextId: 1,
        nextBatchId: 1,
        primaryId: null,
        primaryBasis: 0,
        sideFills: 0,
        priority: [],
        bookings: [],
        receipts: [],
        queues: indexMap(I().lines, () => []),
        procurement: "balanced",
      };
    }
    const p = d.production;
    if (!d.booked && p.primaryId !== null) {
      p.priority = p.priority.filter((id) => id !== p.primaryId);
      p.primaryId = null;
      p.primaryBasis = 0;
    }
    if (d.booked && p.primaryId === null) {
      p.primaryId = p.nextId++;
      p.primaryBasis = Object.values(s.costing?.pending?.[i] || {}).reduce(
        (sum, v) => sum + (v.basis || 0),
        0,
      );
      p.priority.push(p.primaryId);
    }
    if (d.booked)
      for (const load of d.freight)
        if (load.kind === "contract" && load.bookingId === undefined)
          load.bookingId = p.primaryId;
    return p;
  }
  function active(s, i) {
    const d = s.industry.regions[i],
      p = init(s, i);
    const records = new Map(p.bookings.map((b) => [b.id, b]));
    if (d.booked) {
      const b = I().info(s, i);
      records.set(p.primaryId, {
        ...b,
        id: p.primaryId,
        offerId: "county",
        primary: true,
        started: d.started,
        dueAt: d.started + b.due,
        delivered: d.delivered,
        basis: p.primaryBasis,
      });
    }
    return p.priority.map((id) => records.get(id)).filter(Boolean);
  }
  function outbound(d, b) {
    const amounts = {};
    for (const t of d.freight)
      if (t.kind === "contract" && t.bookingId === b.id)
        amounts[t.item] = (amounts[t.item] || 0) + t.qty;
    return amounts;
  }
  function need(s, i, id, k) {
    const b = active(s, i).find((b) => b.id === id);
    if (!b) return 0;
    return Math.max(
      0,
      (b.goods[k] || 0) -
        (b.delivered[k] || 0) -
        (outbound(s.industry.regions[i], b)[k] || 0),
    );
  }
  function terms(s, i, o) {
    const d = s.industry.regions[i];
    const reason = !d.owned
      ? "Commission the district first."
      : active(s, i).length >= limit
        ? "Three buyers are already booked."
        : d.production.bookings.some((b) => b.offerId === o.offerId)
          ? "Already booked."
          : "";
    return {
      ...o,
      goods: { ...o.goods },
      reward: Math.round(o.reward * (i === 2 ? 1.18 : 1)),
      available: !reason,
      reason,
    };
  }
  function view(s, i) {
    const d = s.industry.regions[i],
      p = init(s, i);
    return {
      limit,
      procurement: p.procurement,
      active: active(s, i).map((b, index) => ({
        ...b,
        primary: !!b.primary,
        priority: index + 1,
        outbound: outbound(d, b),
      })),
      offers: offers.map((o) => terms(s, i, o)),
      receipts: p.receipts,
      lines: indexMap(I().lines, (k) => ({
        queue: p.queues[k],
        active: d.plants[k].job,
        limit: queueLimit,
      })),
    };
  }
  function action(s, i, verb, k, value) {
    const d = s.industry.regions[i],
      p = init(s, i);
    if (verb === "acceptOffer") {
      const template = offers.find((o) => o.offerId === k);
      if (!template) return "Choose a current offer.";
      const o = terms(s, i, template);
      if (!o.available) return o.reason;
      const id = p.nextId++;
      p.bookings.push({
        id,
        offerId: k,
        buyer: o.buyer,
        name: o.name,
        goods: o.goods,
        reward: o.reward,
        started: s.elapsed,
        dueAt: s.elapsed + o.due,
        delivered: {},
        basis: 0,
      });
      p.priority.push(id);
      return "Booked " + o.name + ".";
    }
    if (verb === "orderPriority") {
      const id = Number(k),
        at = p.priority.indexOf(id);
      if (at < 0) return "Choose an active buyer.";
      const to =
        value === "up"
          ? at - 1
          : value === "down"
            ? at + 1
            : value === "first"
              ? 0
              : -1;
      if (to < 0 || to >= p.priority.length)
        return "No further change in priority.";
      p.priority.splice(at, 1);
      p.priority.splice(to, 0, id);
      return "Buyer priority updated.";
    }
    if (verb === "procurement") {
      if (!modes.includes(value)) return "Choose a procurement policy.";
      p.procurement = value;
      return "Procurement policy updated.";
    }
    if (!["batchAdd", "batchMove", "batchCancel"].includes(verb)) return null;
    if (!I().lines.includes(k) || !d.plants[k].level)
      return "Build this line before scheduling batches.";
    const q = p.queues[k];
    if (verb === "batchAdd") {
      if (I().recipes[value]?.plant !== k)
        return "Choose a recipe for this line.";
      if (q.length >= queueLimit)
        return "Eight batches already await this line.";
      q.push({
        id: p.nextBatchId++,
        recipe: value,
        runs: 1,
        source: "manual",
        bookingId: null,
      });
      return "Batch added to the line queue.";
    }
    const at = q.findIndex(
      (b) => b.id === Number(verb === "batchCancel" ? value : value?.id),
    );
    if (at < 0) return "That batch is no longer queued.";
    if (verb === "batchCancel") {
      q.splice(at, 1);
      return "Queued batch removed.";
    }
    const to =
      value.direction === "up"
        ? at - 1
        : value.direction === "down"
          ? at + 1
          : -1;
    if (to < 0 || to >= q.length) return "The batch cannot move farther.";
    [q[at], q[to]] = [q[to], q[at]];
    // An explicit sequence takes precedence over the office's next replan.
    for (const row of q.slice(0, Math.max(at, to) + 1)) row.source = "manual";
    return "Batch priority updated.";
  }
  function finish(s, i, b, paid, at = s.elapsed) {
    const p = s.industry.regions[i].production;
    p.receipts.unshift({
      ...b,
      goods: { ...b.goods },
      delivered: { ...b.delivered },
      paid,
      settledAt: at,
    });
    if (p.receipts.length > 30) p.receipts.pop();
    p.priority = p.priority.filter((id) => id !== b.id);
    if (b.primary) {
      p.primaryId = null;
      p.primaryBasis = 0;
    } else {
      p.sideFills++;
      p.bookings = p.bookings.filter((row) => row.id !== b.id);
    }
    for (const q of Object.values(p.queues)) {
      for (let j = q.length - 1; j >= 0; j--)
        if (q[j].bookingId === b.id) {
          if (q[j].source === "planner") q.splice(j, 1);
          else q[j].bookingId = null;
        }
    }
  }
  function planQueues(s, i, rowsByBooking) {
    const d = s.industry.regions[i],
      p = d.production;
    for (const k of I().lines) {
      const prev = p.queues[k],
        next = prev.filter((q) => q.source === "manual"),
        old = prev.filter((q) => q.source === "planner");
      // A manually queued recipe already contributes future output to matching demand.
      const prepaid = {};
      for (const job of next)
        prepaid[job.recipe] = (prepaid[job.recipe] || 0) + job.runs;
      if (d.plants[k].level && d.plants[k].auto)
        for (const { id, rows } of rowsByBooking) {
          // Top-level orders are expanded down to ingredients in coverage. Reverse
          // that order so one packing line can make vegetable boxes before using
          // them in a larder box, even when its queue has only eight places.
          const dependenciesFirst = Object.values(rows).reverse();
          for (const row of dependenciesFirst)
            for (const [recipe, runs] of Object.entries(row.batches)) {
              if (I().recipes[recipe].plant !== k) continue;
              const supplied = Math.min(prepaid[recipe] || 0, runs);
              prepaid[recipe] = (prepaid[recipe] || 0) - supplied;
              let count = runs - supplied;
              while (count > 0 && next.length < queueLimit) {
                const n = Math.min(count, d.plants[k].level);
                const index = old.findIndex(
                  (q) => q.recipe === recipe && q.bookingId === id,
                );
                const entry =
                  index >= 0
                    ? old.splice(index, 1)[0]
                    : {
                        id: p.nextBatchId++,
                        recipe,
                        source: "planner",
                        bookingId: id,
                      };
                entry.runs = n;
                next.push(entry);
                count -= n;
              }
            }
        }
      p.queues[k] = next;
    }
  }
  function runQueue(s, i, k, start) {
    const d = s.industry.regions[i],
      p = d.plants[k],
      q = d.production.queues[k],
      next = q[0];
    if (!next || p.job || p.service) return false;
    if (
      next.source === "planner" &&
      (!p.auto || !s.industry.offices.planning || !d.policies.planning)
    )
      return false;
    p.recipe = next.recipe;
    start(s, i, k, next.runs, next.bookingId);
    if (!p.job) return false;
    p.job.queueId = next.id;
    p.job.bookingId = next.bookingId;
    // A line may start a smaller run when only part of its inputs are available.
    next.runs -= p.job.runs;
    if (!next.runs) q.shift();
    return true;
  }
  function verify(d, lib, i) {
    const p = d.production;
    if (p === undefined) return true;
    const nat = (n) => Number.isSafeInteger(n) && n >= 0,
      positive = (n) => nat(n) && n > 0,
      money = (n) => Number.isFinite(n) && n >= 0;
    const dict = (o) => o && typeof o === "object" && !Array.isArray(o);
    const quantities = (o) =>
      dict(o) &&
      Object.entries(o).every(([k, v]) => lib.goods.includes(k) && nat(v));
    const booking = (b, closed = false) =>
      dict(b) &&
      positive(b.id) &&
      b.id < p.nextId &&
      typeof b.name === "string" &&
      b.name.length <= 100 &&
      typeof b.buyer === "string" &&
      b.buyer.length <= 100 &&
      quantities(b.goods) &&
      Object.values(b.goods).some((n) => n > 0) &&
      quantities(b.delivered) &&
      Object.entries(b.delivered).every(([k, v]) => v <= (b.goods[k] || 0)) &&
      money(b.reward) &&
      money(b.started) &&
      money(b.dueAt) &&
      b.dueAt >= b.started &&
      money(b.basis) &&
      (!closed ||
        (money(b.paid) && money(b.settledAt) && b.settledAt >= b.started));
    if (
      !dict(p) ||
      p.version !== 1 ||
      !positive(p.nextId) ||
      !positive(p.nextBatchId) ||
      !money(p.primaryBasis) ||
      !nat(d.orders) ||
      !nat(p.sideFills) ||
      p.sideFills +
        Object.values(d.outletFills || {}).reduce((a, b) => a + b, 0) >
        d.orders ||
      !modes.includes(p.procurement) ||
      !Array.isArray(p.bookings) ||
      !Array.isArray(p.priority) ||
      !Array.isArray(p.receipts) ||
      p.receipts.length > 30 ||
      !dict(p.queues)
    )
      return false;
    if (
      d.booked
        ? !positive(p.primaryId) || p.primaryId >= p.nextId
        : p.primaryId !== null
    )
      return false;
    if (
      !p.bookings.every((b) => {
        if (!booking(b) || b.primary) return false;
        const template = offers.find((o) => o.offerId === b.offerId);
        return (
          template &&
          b.reward === Math.round(template.reward * (i === 2 ? 1.18 : 1)) &&
          Math.abs(b.dueAt - b.started - template.due) < 1e-7 &&
          Object.keys(b.goods).length === Object.keys(template.goods).length &&
          Object.entries(template.goods).every(
            ([key, qty]) => b.goods[key] === qty,
          )
        );
      }) ||
      !p.receipts.every((b) => booking(b, true))
    )
      return false;
    if (new Set(p.bookings.map((b) => b.offerId)).size !== p.bookings.length)
      return false;
    const ids = p.bookings.map((b) => b.id);
    if (d.booked) ids.push(p.primaryId);
    if (
      ids.length > limit ||
      p.priority.length !== ids.length ||
      new Set(p.priority).size !== ids.length ||
      !ids.every((id) => p.priority.includes(id)) ||
      new Set([...ids, ...p.receipts.map((b) => b.id)]).size !==
        ids.length + p.receipts.length
    )
      return false;
    const jobs = new Set();
    if (
      !lib.lines.every(
        (k) =>
          Array.isArray(p.queues[k]) &&
          p.queues[k].length <= queueLimit &&
          p.queues[k].every((q) => {
            if (
              !q ||
              !positive(q.id) ||
              q.id >= p.nextBatchId ||
              jobs.has(q.id) ||
              lib.recipes[q.recipe]?.plant !== k ||
              !positive(q.runs) ||
              q.runs > 4 ||
              !["manual", "planner"].includes(q.source) ||
              (q.bookingId !== null && !ids.includes(q.bookingId))
            )
              return false;
            jobs.add(q.id);
            return true;
          }),
      )
    )
      return false;
    if (!Array.isArray(d.freight)) return false;
    for (const k of lib.lines) {
      const j = d.plants[k]?.job;
      if (
        j?.queueId !== undefined &&
        (!positive(j.queueId) || j.queueId >= p.nextBatchId)
      )
        return false;
      if (
        j?.bookingId != null &&
        (!positive(j.bookingId) || j.bookingId >= p.nextId)
      )
        return false;
    }
    if (
      !d.freight.every(
        (t) => t && (t.kind !== "contract" || ids.includes(t.bookingId)),
      )
    )
      return false;
    // Reject overpromises on import: a missing or duplicated load must never
    // pay twice, or reassign an already reserved crate to another customer.
    const agreements = [...p.bookings];
    if (d.booked) {
      if (
        d.bookedOutlet !== undefined &&
        !Object.hasOwn(lib.outlets, d.bookedOutlet)
      )
        return false;
      agreements.push({
        id: p.primaryId,
        goods: lib.buyerTerms(d, i).goods,
        delivered: d.delivered,
      });
    }
    return agreements.every((b) => {
      if (!quantities(b.delivered)) return false;
      const committed = { ...b.delivered };
      for (const t of d.freight)
        if (t.kind === "contract" && t.bookingId === b.id)
          committed[t.item] = (committed[t.item] || 0) + t.qty;
      return Object.entries(committed).every(
        ([key, qty]) => qty <= (b.goods[key] || 0),
      );
    });
  }
  const api = {
    limit,
    init,
    view,
    active,
    need,
    action,
    finish,
    planQueues,
    runQueue,
    verify,
  };
  root.FarmProductionOrders = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
