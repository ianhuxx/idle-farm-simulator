/* Per-acre instructions are issued through the same crew orders as hand work. */
(function (root) {
  "use strict";
  const limit = 12;
  const historyLimit = 48;
  const priorities = { low: 0, normal: 1, high: 2 };
  const tasks = ["plow", "sow", "water", "fertilize", "harvest"];
  const newPlot = () => ({
    priority: "normal",
    jobs: [],
    active: null,
    routine: null,
  });
  const whole = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
  const number = (v) =>
    typeof v === "number" || (typeof v === "string" && /^\d+$/.test(v))
      ? Number(v)
      : NaN;
  function init(s) {
    if (s.shiftPlan === undefined)
      s.shiftPlan = { version: 1, nextId: 1, plots: [], history: [] };
    const plan = s.shiftPlan;
    while (plan.plots.length < s.crew.plots.length) plan.plots.push(newPlot());
    return plan;
  }
  function hasWork(s, p) {
    const row = s.shiftPlan?.plots[p];
    return !!(row && (row.active || row.jobs.length || row.routine));
  }
  function priority(s, p) {
    return priorities[s.shiftPlan?.plots[p]?.priority || "normal"];
  }
  const job = (s, task, crop = null) => ({
    id: s.shiftPlan.nextId++,
    task,
    crop,
    queuedAt: s.elapsed,
    observed: false,
  });
  function remember(s, p, j, status, reason, done = 0) {
    s.shiftPlan.history.unshift({
      id: j.id,
      plot: p,
      task: j.task,
      crop: j.crop,
      origin: j.routineId ? "routine" : "queue",
      status,
      reason,
      queuedAt: j.queuedAt,
      startedAt: j.startedAt ?? null,
      endedAt: s.elapsed,
      done,
      total: j.targets?.length || 0,
    });
    if (s.shiftPlan.history.length > historyLimit)
      s.shiftPlan.history.length = historyLimit;
  }
  const waiting = (reason) => ({ status: "waiting", reason });
  const ready = { status: "queued", reason: "Ready for the crew." };
  function assess(s, p, j, S, floor = 0) {
    const lot = s.crew.plots[p],
      tiles = lot.tiles;
    if (lot.order) return waiting("Waiting for the current field order.");
    const standing = tiles.some((t) => t.phase !== "empty");
    if (j.task === "sow") {
      if (standing)
        return waiting("Clear the standing crop before sowing this acre.");
      const cost = S.agriculture.seedCost(j.crop, tiles.length);
      return cost && s.cash - cost < floor
        ? waiting("Seed needs $" + cost + " with $" + floor + " kept in cash.")
        : ready;
    }
    if (j.task === "plow") {
      if (tiles.some((t) => S.crew.eligible(t, "plow"))) return ready;
      if (standing) return waiting("Waiting for bare ground after harvest.");
      return {
        status: "completed",
        reason: "All bare tiles already have a prepared seedbed.",
      };
    }
    if (j.task === "fertilize") {
      const input = S.agriculture.inputs(s, p);
      if (!input.eligibleTiles)
        return {
          status: "completed",
          reason: "No undressed, unripe tiles remain on this acre.",
        };
      return input.available
        ? ready
        : waiting(
            "No usable dressing in stock. Buy fertilizer or collect compost.",
          );
    }
    if (!standing)
      return j.observed
        ? {
            status: "missed",
            reason: "The observed crop has already left this acre.",
          }
        : waiting("Waiting for a standing crop.");
    if (j.task === "harvest")
      return tiles.some((t) => t.phase === "ready")
        ? ready
        : waiting("Waiting for the crop to ripen.");
    if (tiles.some((t) => S.crew.eligible(t, "water"))) return ready;
    if (tiles.every((t) => t.phase === "empty" || t.watered))
      return {
        status: "completed",
        reason: "All standing tiles are already watered.",
      };
    return {
      status: "missed",
      reason: "The watering window closed as the crop ripened.",
    };
  }
  function progress(s, p, S) {
    const lot = s.crew.plots[p],
      order = lot.order;
    if (!order)
      return { status: "running", reason: "Finishing the field order." };
    if (order.sowAfter && s.crew.workers.some((w) => w.claim?.[0] === p))
      return {
        status: "running",
        reason: "Plowing the seedbed for the prepaid sowing order.",
      };
    if (s.crew.workers.some((w) => w.claim?.[0] === p))
      return {
        status: "running",
        reason: "A farmhand is walking to or working on an assigned tile.",
      };
    if (
      order.task === "harvest" &&
      order.targets.every((i) => lot.tiles[i].phase === "growing")
    )
      return waiting("The remaining tiles are still ripening.");
    if (
      s.crew.workers.every((w) => w.cargo > 0) &&
      S.total(s.stock) + S.inbound(s) >= S.capacity(s)
    )
      return waiting(
        "The barn is full. Ship stock so the crew can unload their baskets.",
      );
    if (s.crew.workers.some((w) => w.cargo > 0))
      return waiting(
        "Waiting for a farmhand to return from the barn with an empty basket.",
      );
    return waiting("Waiting for an available farmhand.");
  }
  function routineStep(s, p, S) {
    const row = s.shiftPlan.plots[p],
      r = row.routine,
      lot = s.crew.plots[p];
    if (!r) return null;
    if (!r.enabled)
      return {
        status: "paused",
        reason:
          row.active?.routineId === r.id
            ? "Paused after the current field order finishes."
            : "Paused. Resume to start the next job.",
        next: null,
      };
    if (row.active?.routineId === r.id && lot.order?.planId === row.active.id)
      return { ...progress(s, p, S), next: row.active.task };
    if (row.jobs.length || row.active)
      return {
        status: "waiting",
        reason: "One-off jobs and work already started finish first.",
        next: null,
      };
    if (lot.order)
      return {
        status: "waiting",
        reason: "Waiting for the current field order.",
        next: null,
      };
    const standing = lot.tiles.filter((t) => t.phase !== "empty");
    let next = "sow";
    const floor = r.reserve;
    const needsPlow = !standing.length && lot.tiles.some((t) => !t.plowed);
    const supplies = S.agriculture.inputs(s, p);
    if (needsPlow) next = "plow";
    else if (
      r.fertilize &&
      lot.nutrientPolicy !== "off" &&
      supplies.available &&
      supplies.eligibleTiles
    ) {
      next = "fertilize";
    } else if (standing.length) {
      next =
        r.water && standing.some((t) => S.crew.eligible(t, "water"))
          ? "water"
          : "harvest";
    }
    return { ...assess(s, p, { task: next, crop: r.crop }, S, floor), next };
  }
  function start(s, p, j, S) {
    const lot = s.crew.plots[p],
      row = s.shiftPlan.plots[p];
    const previous = lot.next;
    if (j.task === "sow") lot.next = j.crop;
    const result = S.crew.order(s, p, j.task, S);
    if (!lot.order) {
      lot.next = previous;
      return result;
    }
    if (p === s.crew.selected && j.task === "sow") s.field.next = j.crop;
    lot.order.planId = j.id;
    j.targets = [...(lot.order.sowAfter || lot.order.targets)];
    j.startedAt = s.elapsed;
    if (!j.crop && (j.task === "water" || j.task === "harvest")) {
      const types = new Set(j.targets.map((i) => lot.tiles[i].crop));
      if (types.size === 1) j.crop = [...types][0];
    }
    row.active = j;
    return null;
  }
  function finished(s, p) {
    const row = s.shiftPlan.plots[p],
      j = row.active,
      lot = s.crew.plots[p];
    if (!j || lot.order?.planId === j.id) return;
    const done =
      j.task === "water"
        ? j.targets.filter((i) => lot.tiles[i].watered).length
        : j.task === "fertilize"
          ? j.targets.filter((i) => lot.tiles[i].fertilized).length
          : j.targets.length;
    const partial = done < j.targets.length;
    remember(
      s,
      p,
      j,
      partial ? "missed" : "completed",
      partial
        ? "Some tiles ripened before the crew could finish this pass."
        : "Field order completed.",
      done,
    );
    if (row.routine) {
      if (j.task === "sow") row.routine.sown = j.routineId === row.routine.id;
      if (j.task === "fertilize") row.routine.treated = true;
      if (j.task === "harvest") {
        if (j.routineId === row.routine.id && row.routine.sown)
          row.routine.cycles++;
        row.routine.treated = false;
        row.routine.sown = false;
      }
    }
    row.active = null;
  }
  function sellOverflow(s, S, plan) {
    if (s.levels.market === 3 && s.tradeAuto) return;
    const crops = [
      ...new Set(
        plan.plots
          .filter((p) => p.routine?.enabled && p.routine.overflow)
          .map((p) => p.routine.crop),
      ),
    ];
    if (!crops.length || S.total(s.stock) * 5 < S.capacity(s) * 4) return;
    const last = crops.indexOf(plan.lastOverflow);
    const freight = [...s.trips, ...s.waiting];
    for (let i = 1; i <= crops.length; i++) {
      const crop = crops[(last + i) % crops.length];
      if (freight.some((t) => t.purpose === "sale" && t.item === crop))
        continue;
      const demand = s.contract.accepted ? S.needed(s, crop) : 0;
      const qty = Math.min(S.load(s), s.stock[crop] - demand - 4);
      if (qty <= 0) continue;
      S.action(s, "sell", crop, qty);
      plan.lastOverflow = crop;
      return;
    }
  }
  function tick(s, S) {
    const plan = init(s);
    sellOverflow(s, S, plan);
    const order = plan.plots
      .map((_, p) => p)
      .sort((a, b) => priority(s, b) - priority(s, a) || a - b);
    for (const p of order) {
      const row = plan.plots[p],
        lot = s.crew.plots[p];
      if (!hasWork(s, p)) continue;
      finished(s, p);
      if (lot.tiles.some((t) => t.phase !== "empty")) {
        for (const j of row.jobs) {
          if (j.task === "sow") break;
          if (j.task === "harvest" || j.task === "water") j.observed = true;
        }
      }
      if (row.active || lot.order) continue;
      const j = row.jobs[0];
      if (j) {
        const state = assess(s, p, j, S);
        if (state.status === "waiting") continue;
        if (state.status === "queued") {
          if (start(s, p, j, S) === null) row.jobs.shift();
        } else {
          row.jobs.shift();
          remember(s, p, j, state.status, state.reason);
        }
      } else if (row.routine?.enabled) {
        const state = routineStep(s, p, S);
        if (state?.status === "queued") {
          const next = job(
            s,
            state.next,
            state.next === "sow" ? row.routine.crop : null,
          );
          next.routineId = row.routine.id;
          start(s, p, next, S);
        }
      }
    }
  }
  function action(s, verb, key, value, S) {
    if (
      ![
        "planAdd",
        "planMove",
        "planCrop",
        "planCancel",
        "planPriority",
        "planRoutine",
        "planRoutineWater",
        "planRoutineFertilize",
        "planRoutineOverflow",
        "planRoutineState",
        "planRoutineReserve",
      ].includes(verb)
    )
      return null;
    const plan = init(s),
      keyNum = number(key);
    if (["planMove", "planCrop", "planCancel"].includes(verb)) {
      for (const [p, row] of plan.plots.entries()) {
        if (row.active?.id === keyNum)
          return "This job has started. The crew will finish the issued order.";
        const i = row.jobs.findIndex((j) => j.id === keyNum);
        if (i < 0) continue;
        const j = row.jobs[i];
        if (verb === "planCancel") {
          row.jobs.splice(i, 1);
          remember(s, p, j, "cancelled", "Removed by the farmer.");
          return "Queued job cancelled.";
        }
        if (verb === "planCrop") {
          if (j.task !== "sow" || !Object.hasOwn(S.crops, value))
            return "Choose a valid crop for a queued sowing.";
          j.crop = value;
          return "Queued seed choice updated.";
        }
        const dest = value === "up" ? i - 1 : value === "down" ? i + 1 : -1;
        if (dest < 0 || dest >= row.jobs.length)
          return "This job cannot move farther in that direction.";
        [row.jobs[i], row.jobs[dest]] = [row.jobs[dest], row.jobs[i]];
        return "Field queue reordered.";
      }
      return "That job is no longer in the queue.";
    }
    const row = plan.plots[keyNum];
    if (!row) return "Choose an owned acre.";
    if (verb === "planAdd") {
      if (
        row.jobs.length + (row.active?.routineId ? 0 : Number(!!row.active)) >=
        limit
      )
        return "This acre already has twelve one-off jobs.";
      const [task, seed, ...extra] = String(value).split(":");
      const crop = task === "sow" ? seed || s.crew.plots[keyNum].next : null;
      if (
        !tasks.includes(task) ||
        extra.length ||
        (task === "sow" ? !Object.hasOwn(S.crops, crop) : seed !== undefined)
      )
        return "Choose an available field job and seed.";
      row.jobs.push(job(s, task, crop));
      return "Job queued on " + S.crew.names[keyNum] + ".";
    }
    if (verb === "planPriority") {
      if (!Object.hasOwn(priorities, value)) return "Choose an acre priority.";
      row.priority = value;
      return "Acre priority updated.";
    }
    if (verb === "planRoutine") {
      if (!Object.hasOwn(S.crops, value))
        return "Choose a crop for this routine.";
      row.routine ??= {
        id: plan.nextId++,
        enabled: true,
        crop: value,
        water: false,
        fertilize: s.crew.plots[keyNum].nutrientPolicy !== "off",
        overflow: false,
        reserve: 0,
        cycles: 0,
        treated: false,
        sown: false,
      };
      row.routine.enabled = true;
      row.routine.crop = value;
      if (s.estate?.assignments[keyNum]) {
        s.estate.assignments[keyNum].crop = value;
        s.crew.plots[keyNum].next = value;
        if (s.crew.selected === keyNum) s.field.next = value;
      }
      return (
        "Field routine started with " + S.items[value].name.toLowerCase() + "."
      );
    }
    const r = row.routine;
    if (!r) return "Start a field routine on this acre first.";
    if (verb === "planRoutineState") {
      if (value === "clear") {
        row.routine = null;
        return "Routine removed. Standard field controls restored.";
      }
      if (!["pause", "resume"].includes(value))
        return "Choose pause, resume or clear.";
      r.enabled = value === "resume";
      return r.enabled
        ? "Field routine resumed."
        : "Routine paused after any current order.";
    }
    if (verb === "planRoutineReserve") {
      const dollars = number(value);
      if (!whole(dollars, 0, 1000000))
        return "Enter a whole-dollar reserve of $0 to $1,000,000.";
      r.reserve = dollars;
      return "Routine cash reserve updated.";
    }
    if (!["on", "off"].includes(value)) return "Choose on or off.";
    if (verb === "planRoutineOverflow") {
      r.overflow = value === "on";
      return r.overflow
        ? "Surplus crop may ship at 80% barn capacity."
        : "Surplus crop will stay in the barn.";
    }
    if (verb === "planRoutineFertilize")
      return S.agriculture.inputAction(
        s,
        "fieldFertilizer",
        keyNum,
        value === "off"
          ? "off"
          : s.crew.plots[keyNum].nutrientPolicy === "off"
            ? "either"
            : s.crew.plots[keyNum].nutrientPolicy,
        S,
      );
    r.water = value === "on";
    return "Routine care updated.";
  }
  function view(s, S) {
    const plan = init(s);
    const plots = plan.plots.map((row, p) => {
      const active = row.active,
        o = s.crew.plots[p].order;
      const jobs = row.jobs.map((j, i) => ({
        id: j.id,
        task: j.task,
        crop: j.crop,
        origin: "queue",
        queuedAt: j.queuedAt,
        startedAt: null,
        done: 0,
        total: 0,
        ...(i || active
          ? { status: "queued", reason: "Behind earlier work on this acre." }
          : assess(s, p, j, S)),
      }));
      if (active)
        jobs.unshift({
          id: active.id,
          task: active.task,
          crop: active.crop,
          origin: active.routineId ? "routine" : "queue",
          status: "working",
          reason: progress(s, p, S).reason,
          queuedAt: active.queuedAt,
          startedAt: active.startedAt,
          stage: o?.planId === active.id ? o.task : active.task,
          done:
            o?.planId === active.id
              ? o.sowAfter
                ? 0
                : o.done
              : active.targets.length,
          total: active.targets.length,
        });
      return {
        index: p,
        name: S.crew.names[p],
        priority: row.priority,
        capacity: limit,
        jobs,
        routine: row.routine
          ? { overflow: false, ...row.routine, ...routineStep(s, p, S) }
          : null,
      };
    });
    return { plots, history: plan.history.map((h) => ({ ...h })), limit };
  }
  function verify(s) {
    const plan = s.shiftPlan,
      plots = s.crew?.plots;
    if (
      !plan ||
      plan.version !== 1 ||
      !Array.isArray(plots) ||
      !Array.isArray(plan.plots) ||
      plan.plots.length > plots.length ||
      !Array.isArray(plan.history) ||
      plan.history.length > historyLimit ||
      !whole(plan.nextId, 1, Number.MAX_SAFE_INTEGER - 1)
    )
      return false;
    const S =
      root.FarmSim ||
      (typeof require === "function" ? require("./sim.js") : null);
    const knownCrop = (c) => typeof c === "string" && Object.hasOwn(S.crops, c);
    if (plan.lastOverflow !== undefined && !knownCrop(plan.lastOverflow))
      return false;
    const time = (t) => Number.isFinite(t) && t >= 0 && t <= s.elapsed;
    const seen = new Set();
    const validId = (id) => whole(id, 1, plan.nextId - 1);
    function takeId(id) {
      if (!validId(id) || seen.has(id)) return false;
      seen.add(id);
      return true;
    }
    const validJob = (j) =>
      j &&
      tasks.includes(j.task) &&
      (j.task === "sow"
        ? knownCrop(j.crop)
        : j.crop === null || knownCrop(j.crop)) &&
      time(j.queuedAt);
    for (const [p, row] of plan.plots.entries()) {
      if (
        !row ||
        !Object.hasOwn(priorities, row.priority) ||
        !Array.isArray(row.jobs) ||
        row.jobs.length + (row.active && !row.active.routineId ? 1 : 0) > limit
      )
        return false;
      const { routine: r, active: a } = row;
      if (
        r !== null &&
        (!r ||
          !knownCrop(r.crop) ||
          !takeId(r.id) ||
          !["enabled", "water", "fertilize", "sown", "treated"].every(
            (k) => typeof r[k] === "boolean",
          ) ||
          (r.overflow !== undefined && typeof r.overflow !== "boolean") ||
          !whole(r.reserve, 0, 1000000) ||
          !whole(r.cycles, 0, Number.MAX_SAFE_INTEGER))
      )
        return false;
      for (const j of row.jobs)
        if (
          !validJob(j) ||
          !takeId(j.id) ||
          typeof j.observed !== "boolean" ||
          j.startedAt !== undefined ||
          j.routineId !== undefined ||
          j.targets !== undefined
        )
          return false;
      const lot = plots[p];
      if (a !== null) {
        if (
          !validJob(a) ||
          !takeId(a.id) ||
          typeof a.observed !== "boolean" ||
          !time(a.startedAt) ||
          a.startedAt < a.queuedAt ||
          !Array.isArray(a.targets) ||
          !a.targets.length ||
          a.targets.length > lot.tiles.length ||
          new Set(a.targets).size !== a.targets.length ||
          !a.targets.every((i) => whole(i, 0, lot.tiles.length - 1)) ||
          (a.routineId !== undefined &&
            (!validId(a.routineId) || a.routineId >= a.id))
        )
          return false;
      }
      if (
        lot.order?.planId !== undefined &&
        (!a ||
          lot.order.planId !== a.id ||
          (lot.order.task !== a.task &&
            !(
              a.task === "sow" &&
              lot.order.task === "plow" &&
              lot.order.sowAfter
            )) ||
          !(lot.order.sowAfter || lot.order.targets).every((i) =>
            a.targets.includes(i),
          ))
      )
        return false;
    }
    for (const l of plots.slice(plan.plots.length))
      if (l.order?.planId !== undefined) return false;
    for (const h of plan.history) {
      if (
        !validJob(h) ||
        !takeId(h.id) ||
        !whole(h.plot, 0, plots.length - 1) ||
        !["queue", "routine"].includes(h.origin) ||
        !["completed", "missed", "cancelled"].includes(h.status) ||
        typeof h.reason !== "string" ||
        h.reason.length > 200 ||
        !time(h.endedAt) ||
        h.endedAt < h.queuedAt ||
        (h.startedAt !== null &&
          (!time(h.startedAt) ||
            h.startedAt < h.queuedAt ||
            h.startedAt > h.endedAt)) ||
        !whole(h.total, 0, 30) ||
        !whole(h.done, 0, h.total)
      )
        return false;
    }
    return true;
  }
  const api = { init, verify, view, action, tick, hasWork, priority };
  root.FarmShiftPlan = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
