/* A forecast owns a copy of the entire farm. Every projected purchase, batch,
   shipment and receipt takes the same simulation path as a played shift. */
(function (root) {
  "use strict";

  const stepSeconds = 0.25;
  const maxHorizon = 900;
  const sources = ["balanced", "grow", "buy"];
  const stepsPerSlice = 16;
  const maxStepsPerSlice = 64;
  const sliceMs = 5;
  const phases = [
    ["field", "Related fieldwork"],
    ["supply", "Inbound supplies"],
    ["production", "Production"],
    ["dock", "Depot handling"],
    ["delivery", "Buyer deliveries"],
  ];
  const handling = new Set([
    "wait-load",
    "loading",
    "wait-unload",
    "unloading",
  ]);
  const clock = () =>
    typeof performance !== "undefined" ? performance.now() : Date.now();
  const clone = (s) =>
    typeof structuredClone === "function"
      ? structuredClone(s)
      : JSON.parse(JSON.stringify(s));

  function missing(rows) {
    return Object.values(rows)
      .filter((r) => r.shortage > 0)
      .sort(
        (a, b) =>
          Number(!!a.recipe) - Number(!!b.recipe) ||
          b.shortage - a.shortage ||
          a.item.localeCompare(b.item),
      )
      .map((r) => ({ item: r.item, qty: r.shortage }));
  }

  // Timelines describe observed production and supply for the order's bill
  // of materials. Shared field/supply work may also serve another customer.
  function timeline(S, I, sim, district, target, materials) {
    const wanted = new Set([
      ...Object.keys(target.goods),
      ...Object.keys(materials),
    ]);
    const windows = phases.map(([key, label]) => ({
      key,
      label,
      first: null,
      last: null,
      details: new Set(),
      activeSeconds: 0,
    }));
    const fieldSamples = [];
    const farmPicked = Object.create(null);
    const cutoffForCrop = Object.create(null);
    const openingStock = { ...sim.stock };
    const encountered = new WeakSet();
    const started = sim.elapsed;
    let previous = null;
    function mark(index, at, label) {
      const item = windows[index];
      item.first ??= at;
      item.last = at;
      if (label && item.details.size < 6) item.details.add(label);
    }
    function closeInterval(at) {
      if (previous !== null) {
        for (const w of windows)
          if (w.last === previous) w.activeSeconds += at - previous;
      }
      previous = at;
    }
    function observe(at) {
      closeInterval(at);
      const d = sim.industry.regions[district];
      const delivered = target.primary
        ? d.delivered
        : d.production.bookings.find((b) => b.id === target.id)?.delivered;
      const outbound = Object.create(null);
      for (const t of d.freight)
        if (t.kind === "contract" && t.bookingId === target.id) {
          outbound[t.item] = (outbound[t.item] || 0) + t.qty;
        }
      const stillNeedsGoods = Object.entries(target.goods).some(
        ([k, qty]) => qty > (delivered?.[k] || 0) + (outbound[k] || 0),
      );
      if (stillNeedsGoods) {
        const cropsThisStep = new Map();
        for (const plot of sim.crew.plots) {
          const order = plot.order;
          if (order && wanted.has(order.crop))
            cropsThisStep.set(order.crop, S.crew.tasks[order.task]);
          else
            for (const tile of plot.tiles) {
              if (tile.phase === "growing" && wanted.has(tile.crop))
                cropsThisStep.set(tile.crop, "Growing");
            }
        }
        for (const [crop, task] of cropsThisStep)
          fieldSamples.push({ at, crop, task });
        for (const k of I.lines) {
          const job = d.plants[k].job,
            recipe = job && I.recipes[job.recipe];
          if (
            !recipe ||
            !wanted.has(recipe.out) ||
            (job.bookingId != null && job.bookingId !== target.id)
          )
            continue;
          mark(2, at, I.facilities[k].name + " · " + I.names[recipe.out]);
        }
      }
      for (const origin of sim.industry.regions) {
        for (const trip of origin.freight) {
          const buyer =
            origin === d &&
            trip.kind === "contract" &&
            trip.bookingId === target.id;
          const inbound =
            stillNeedsGoods &&
            trip.to === district &&
            wanted.has(trip.item) &&
            ["farm", "supplier", "transfer"].includes(trip.kind);
          if (!buyer && !inbound) continue;
          const item = I.names[trip.item],
            phase = trip.yard?.phase;
          if (inbound) {
            const source = {
              farm: "Farm pickup",
              supplier: "Supplier",
              transfer: "District transfer",
            }[trip.kind];
            mark(1, at, source + " · " + item);
            if (trip.kind === "farm" && !encountered.has(trip)) {
              encountered.add(trip);
              if (at > started) {
                farmPicked[trip.item] = (farmPicked[trip.item] || 0) + trip.qty;
                if (farmPicked[trip.item] > (openingStock[trip.item] || 0))
                  cutoffForCrop[trip.item] = at;
              }
            }
          }
          if (handling.has(phase))
            mark(
              3,
              at,
              (phase.startsWith("wait")
                ? "Waiting for bay"
                : phase === "loading"
                  ? "Loading"
                  : "Unloading") +
                " · " +
                item,
            );
          if (buyer) mark(4, at, "Outbound · " + item);
        }
      }
    }
    function report(cutoff, settled, unfilled = []) {
      closeInterval(cutoff);
      // Only show crop work through a real pickup of newly harvested material.
      // Unfinished farm-sourcing runs can still show the field they are waiting on.
      if (
        !settled &&
        sim.industry.regions[district].production.procurement === "grow"
      ) {
        for (const row of unfilled) cutoffForCrop[row.item] = cutoff;
      }
      let lastFieldSample = null;
      for (const sample of fieldSamples) {
        if (sample.at > (cutoffForCrop[sample.crop] ?? -Infinity)) continue;
        mark(0, sample.at, sample.task + " · " + I.names[sample.crop]);
        if (lastFieldSample !== sample.at) {
          windows[0].activeSeconds += Math.min(stepSeconds, cutoff - sample.at);
          lastFieldSample = sample.at;
        }
      }
      return windows.map((w) => ({
        key: w.key,
        label: w.label,
        startAt: w.first,
        endAt:
          w.first === null || (!settled && w.last === cutoff)
            ? null
            : Math.min(cutoff, w.last + stepSeconds),
        detail: Array.from(w.details).join(", "),
        activeSeconds: w.activeSeconds,
      }));
    }
    return { observe, report };
  }

  function stalled(I, sim, i, booking, rows, source) {
    const d = sim.industry.regions[i],
      office = sim.industry.offices;
    const stillToDispatch = Object.keys(booking.goods).some((k) => {
      const row = rows[k];
      return !row || row.delivered + row.outbound < booking.goods[k];
    });
    if (stillToDispatch && (!d.policies.dispatch || office.dispatch < 2)) {
      return {
        status: "blocked",
        blocker: !d.policies.dispatch
          ? "Buyer dispatch is paused. Enable Dispatch or book the available cargo manually."
          : "Automatic buyer dispatch requires a level-two Dispatch office. Dispatch this order manually or upgrade the office.",
      };
    }
    const shortages = missing(rows);
    // Identical waits are deduplicated in the office log. An old timestamp can
    // still be its current decision; only a newer entry from that office supersedes it.
    const latest = new Map();
    for (const entry of d.decisions || []) {
      if (!latest.has(entry.policy)) latest.set(entry.policy, entry);
    }
    const preferred =
      source === "grow"
        ? ["dispatch", "planning"]
        : ["supply", "planning", "dispatch"];
    const decision = preferred
      .map((policy) => latest.get(policy))
      .find(
        (entry) =>
          entry?.kind === "wait" &&
          shortages.some((row) => row.item === entry.good),
      );
    if (decision) return { status: "horizon", blocker: decision.msg };
    const ingredient = shortages[0];
    if (ingredient) {
      const row = rows[ingredient.item],
        name = I.names[ingredient.item];
      if (row.recipe) {
        const k = I.recipes[row.recipe].plant,
          plant = d.plants[k];
        if (!plant.level)
          return {
            status: "horizon",
            blocker:
              I.facilities[k].name +
              " is unbuilt. " +
              ingredient.qty +
              " " +
              name +
              " remain uncovered.",
          };
        if (!d.policies.planning || !office.planning || !plant.auto) {
          return {
            status: "horizon",
            blocker:
              "Automatic production is inactive for " +
              I.facilities[k].name +
              ". Missing " +
              name +
              ".",
          };
        }
      }
      const prefix =
        source === "grow"
          ? "Farm sourcing could not supply "
          : "Still short of ";
      return {
        status: "horizon",
        blocker:
          prefix + ingredient.qty + " " + name + " by the end of the replay.",
      };
    }
    return {
      status: "horizon",
      blocker:
        "Goods are allocated, but the final delivery has not arrived within the replay window.",
    };
  }

  function create(state, district, options = {}) {
    const S = root.FarmSim || require("./sim.js");
    const I = root.FactorySim || require("./industry.js");
    const sim = clone(state);
    I.init(sim);
    const asOf = sim.elapsed;
    const result = {
      orderId: options.orderId ?? null,
      offerId: options.offerId ?? null,
      name: "",
      source: null,
      asOf,
      horizon: 0,
      deadline: null,
      finishAt: null,
      slack: null,
      revenue: null,
      cost: null,
      margin: null,
      status: null,
      blocker: null,
      stages: [],
      initialMissing: [],
      missing: [],
    };
    let target, stageTracker, startCount, limit, remainingSteps;
    const region = sim.industry.regions[district];

    const finish = (status, blocker) => {
      result.status = status;
      result.blocker = blocker || null;
    };
    function prepare() {
      if (!region?.owned)
        return finish("blocked", "Lease the district before booking freight.");
      if (options.source !== undefined && !sources.includes(options.source))
        return finish("blocked", "Choose a valid sourcing policy.");
      if (options.source)
        I.action(sim, district, "procurement", "", options.source);
      let board = I.production.view(sim, district);
      result.source = board.procurement;
      if (options.offerId != null) {
        const county = options.offerId === "county";
        const offer = county
          ? I.info(sim, district)
          : board.offers.find((o) => o.offerId === options.offerId);
        if (!offer)
          return finish("blocked", "This offer is no longer available.");
        result.name = offer.name;
        if (county && (region.booked || board.active.length >= board.limit)) {
          return finish(
            "blocked",
            region.booked
              ? "The county order is already booked."
              : "The booking board is full.",
          );
        }
        if (!county && !offer.available)
          return finish(
            "blocked",
            offer.reason || "This offer cannot be accepted.",
          );
        const previous = new Set(board.active.map((o) => o.id));
        const message = county
          ? I.action(sim, district, "book")
          : I.action(sim, district, "acceptOffer", offer.offerId);
        board = I.production.view(sim, district);
        target = board.active.find(
          (o) => o.offerId === options.offerId && !previous.has(o.id),
        );
        if (!target)
          return finish(
            "blocked",
            message || "The order could not be accepted.",
          );
      } else {
        target = board.active.find((o) => o.id === options.orderId);
        if (!target)
          return finish("blocked", "This booking is no longer active.");
      }
      result.orderId = target.id;
      result.offerId = target.offerId;
      result.name = target.name;
      result.deadline = target.dueAt;
      const promote =
        options.priority === "first" ? target.id : options.promoteId;
      if (promote != null) {
        if (!board.active.some((o) => o.id === promote))
          return finish(
            "blocked",
            "The booking to prioritize is no longer active.",
          );
        I.action(sim, district, "orderPriority", String(promote), "first");
      }
      const rows = I.coverage(sim, district, target.id);
      result.initialMissing = missing(rows);
      stageTracker = timeline(S, I, sim, district, target, rows);
      startCount = region.orders;
      const requested = Number.isFinite(options.horizon)
        ? options.horizon
        : Math.max(300, target.dueAt - asOf + 180);
      const steps = Math.max(
        1,
        Math.min(maxHorizon / stepSeconds, Math.ceil(requested / stepSeconds)),
      );
      remainingSteps = steps;
      result.horizon = steps * stepSeconds;
      limit = asOf + result.horizon;
      stageTracker.observe(asOf);
    }
    function step() {
      remainingSteps--;
      const dt = Math.min(stepSeconds, limit - sim.elapsed);
      S.tick(sim, dt);
      I.tick(sim, dt);
      if (region.orders !== startCount) {
        startCount = region.orders;
        const receipt = I.production
          .view(sim, district)
          .receipts.find((r) => r.id === target.id);
        if (receipt) {
          result.finishAt = receipt.settledAt;
          result.slack = target.dueAt - receipt.settledAt;
          result.cost = receipt.basis;
          result.revenue = receipt.paid;
          result.margin = receipt.paid - receipt.basis;
          result.stages = stageTracker.report(receipt.settledAt, true);
          const delivery = result.stages.find((s) => s.key === "delivery");
          delivery.startAt ??= receipt.settledAt;
          delivery.endAt = receipt.settledAt;
          finish(result.slack < 0 ? "late" : "on-time");
          return;
        }
      }
      stageTracker.observe(sim.elapsed);
      if (
        remainingSteps === 0 ||
        sim.elapsed + 1e-8 >= limit ||
        sim.estate?.status === "pending"
      ) {
        const rows = I.coverage(sim, district, target.id);
        result.missing = missing(rows);
        result.stages = stageTracker.report(sim.elapsed, false, result.missing);
        const reason = stalled(I, sim, district, target, rows, result.source);
        finish(reason.status, reason.blocker);
      }
    }
    prepare();
    function advance(maxSteps = stepsPerSlice) {
      const budget = Math.min(
        maxStepsPerSlice,
        Math.max(1, Math.floor(maxSteps) || 1),
      );
      const started = clock();
      for (let i = 0; !result.status && i < budget; i++) {
        step();
        if (clock() - started >= sliceMs) break;
      }
      return Boolean(result.status);
    }
    return { advance, result: () => (result.status ? result : null) };
  }

  function run(state, district, options) {
    const job = create(state, district, options);
    while (!job.advance(maxStepsPerSlice)) {
      /* synchronous headless comparison */
    }
    return job.result();
  }

  const api = { create, run };
  root.FarmOrderForecast = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
