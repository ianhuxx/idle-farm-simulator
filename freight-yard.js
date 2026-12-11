/* The origin owns each consignment and vehicle until delivery. Transfers use
   the same receiving bays as suppliers at their destination. The industry
   ledger reserves stock when booking and settles only returned arrivals. */
(function (root) {
  "use strict";
  const LIMIT = 3;
  const ALIGN = 0.35; // time to reverse, chock and open a truck
  const RATE = 4; // units moved per simulation second by one forklift
  const EPS = 1e-9;
  const clamp = (n) => Math.max(0, Math.min(1, n));
  const isInbound = (t) => t.kind === "farm" || t.kind === "supplier";
  const receiving = (p) => p === "wait-unload" || p === "unloading";
  const handling = (p) => p === "unloading" || p === "loading";
  const queued = (p) => p === "wait-unload" || p === "wait-load";
  const traveling = (p) => p === "travel" || p === "legacy-travel";
  const staged = (p) => p === "staged" || p === "legacy-staged";
  const place = (r) => (receiving(r.y.phase) ? r.t.to : r.i);
  const identifier = (r) => r.i + ":" + r.y.id;
  const fleet = (d) => (d.owned ? d.plants?.depot?.level || 0 : 0);
  const ordered = (a, b) =>
    a.y.queuedAt - b.y.queuedAt || a.i - b.i || a.y.id - b.y.id;
  const integer = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
  const amount = (n) =>
    Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER;
  const phases = [
    "staged",
    "wait-load",
    "loading",
    "travel",
    "wait-unload",
    "unloading",
    "legacy-staged",
    "legacy-travel",
  ];
  const quoteCache = new WeakMap();
  const equipment = {
    bay: { field: "bays", name: "Loading bay", prices: [180, 310] },
    forklift: { field: "forklifts", name: "Forklift", prices: [140, 250] },
  };
  function yard() {
    return {
      version: 1,
      bays: 1,
      forklifts: 1,
      nextId: 1,
      clock: 0,
      waitSeconds: 0,
      moves: 0,
    };
  }
  function ticket(y, phase, truck = 0) {
    return {
      id: y.nextId++,
      phase,
      truck,
      bay: 0,
      lifts: [],
      queuedAt: y.clock,
      wait: 0,
      align: 0,
      left: 0,
    };
  }
  function freeSlot(used, count) {
    for (let n = 1; n <= count; n++) if (!used.has(n)) return n;
    return 0;
  }
  function init(regions) {
    for (const d of regions) {
      const y = (d.yard ??= yard());
      // Legacy contracts already purchased their original door-to-door transit.
      // Grandfather that one trip, including its queued terms, without revisiting
      // any loading, physical stock or accounting that was already reserved.
      let used;
      for (const t of d.freight)
        if (!t.yard) {
          used ??= new Set(d.freight.map((a) => a.yard?.truck).filter(Boolean));
          const truck = t.active
            ? freeSlot(used, Math.max(fleet(d), d.freight.length))
            : 0;
          if (truck) used.add(truck);
          t.yard = ticket(
            y,
            t.active ? "legacy-travel" : "legacy-staged",
            truck,
          );
        }
    }
  }
  function book(regions, i, t) {
    init(regions);
    const d = regions[i];
    if (t.yard || d.freight.includes(t))
      throw new Error("Freight already booked");
    t.yard = ticket(d.yard, "staged");
    t.active = false;
    t.time = 0;
    d.freight.push(t);
    return t;
  }
  function entries(regions) {
    const rows = [];
    for (const [i, d] of regions.entries())
      for (const t of d.freight) rows.push({ i, t, y: t.yard });
    return rows;
  }
  function assignTrucks(regions, rows, now) {
    for (const [i, d] of regions.entries()) {
      if (!fleet(d)) continue;
      const owned = rows.filter((r) => r.i === i);
      const used = new Set(owned.map((r) => r.y.truck).filter(Boolean));
      for (const r of owned.filter((r) => staged(r.y.phase)).sort(ordered)) {
        const truck = freeSlot(used, fleet(d));
        if (!truck) break;
        r.y.phase =
          r.y.phase === "legacy-staged"
            ? "legacy-travel"
            : isInbound(r.t)
              ? "travel"
              : "wait-load";
        r.y.queuedAt = now;
        r.y.truck = truck;
        r.t.active = true;
        used.add(truck);
      }
    }
  }
  function assignBays(regions, rows) {
    for (const [i, d] of regions.entries()) {
      if (!fleet(d)) continue;
      const local = rows.filter((r) => place(r) === i);
      const used = new Set(local.map((r) => r.y.bay).filter(Boolean));
      for (const r of local.filter((r) => queued(r.y.phase)).sort(ordered)) {
        const bay = freeSlot(used, d.yard.bays);
        if (!bay) break;
        r.y.phase = receiving(r.y.phase) ? "unloading" : "loading";
        r.y.bay = bay;
        r.y.align = ALIGN;
        r.y.left = r.t.qty;
        used.add(bay);
      }
    }
  }
  // First give each workable truck one forklift, oldest first. A second can
  // work the other half of a large load if another bay does not need it.
  function crews(regions, rows, keep = false) {
    const assigned = new Map();
    for (const [i, d] of regions.entries()) {
      const teams = rows
        .filter(
          (r) => handling(r.y.phase) && place(r) === i && r.y.align <= EPS,
        )
        .sort(ordered);
      let free = d.yard.forklifts;
      const wanted = new Map();
      for (let pass = 1; pass <= 2; pass++)
        for (const r of teams) {
          if (!free) break;
          if (pass > Math.ceil(r.t.qty / 4)) continue;
          wanted.set(r, pass);
          free--;
        }
      // A lift already working the rear of a truck keeps its identity while
      // another truck departs or the spare lift joins a larger consignment.
      const used = new Set();
      for (const r of teams) {
        const previous = (r.y.lifts || []).slice(0, wanted.get(r) || 0);
        for (const n of previous) used.add(n);
        if (previous.length) assigned.set(r, previous);
      }
      for (const r of teams) {
        const team = assigned.get(r) || [];
        while (team.length < (wanted.get(r) || 0)) {
          const n = freeSlot(used, d.yard.forklifts);
          if (!n) break;
          team.push(n);
          used.add(n);
        }
        if (team.length) assigned.set(r, team);
        if (keep) r.y.lifts = team;
      }
    }
    return assigned;
  }
  function eventIn(r, lifts) {
    if (traveling(r.y.phase)) return Math.max(0, r.t.duration - r.t.time);
    if (!handling(r.y.phase)) return Infinity;
    if (r.y.align > EPS) return r.y.align;
    return lifts ? Math.max(0, r.y.left) / (lifts * RATE) : Infinity;
  }
  function work(regions, r, dt, lifts) {
    const y = r.y;
    if (traveling(y.phase)) r.t.time = Math.min(r.t.duration, r.t.time + dt);
    else if (handling(y.phase) && y.align > EPS)
      y.align = Math.max(0, y.align - dt);
    else if (handling(y.phase) && lifts)
      y.left = Math.max(0, y.left - dt * lifts * RATE);
    else if (queued(y.phase) || handling(y.phase) || staged(y.phase)) {
      y.wait += dt;
      regions[place(r)].yard.waitSeconds += dt;
    }
  }
  function arriveAtGate(r, phase, now) {
    Object.assign(r.y, {
      phase,
      queuedAt: now,
      bay: 0,
      lifts: [],
      align: 0,
      left: 0,
    });
  }
  function transition(regions, r, now) {
    const p = r.y.phase;
    if (traveling(p) && r.t.time >= r.t.duration - EPS) {
      r.t.time = r.t.duration;
      if (p === "legacy-travel" || r.t.to < 0) return true;
      arriveAtGate(r, "wait-unload", now);
    } else if (handling(p) && r.y.align <= EPS && r.y.left <= EPS) {
      regions[place(r)].yard.moves++;
      if (p === "unloading") return true;
      arriveAtGate(r, "travel", now);
    }
    return false;
  }
  function simulate(regions, horizon) {
    const finished = [];
    let rows = entries(regions).filter((r) => regions[r.i].owned);
    const start = regions.reduce((max, d) => Math.max(max, d.yard.clock), 0);
    let elapsed = 0;
    while (rows.length) {
      assignTrucks(regions, rows, start + elapsed);
      assignBays(regions, rows);
      const teams = crews(regions, rows, true);
      if (elapsed >= horizon - EPS) break;
      let step = horizon - elapsed;
      for (const r of rows)
        step = Math.min(step, eventIn(r, teams.get(r)?.length || 0));
      if (!Number.isFinite(step)) break; // unstaffed, no reachable next event
      for (const r of rows) work(regions, r, step, teams.get(r)?.length || 0);
      elapsed += step;
      rows = rows.filter((r) => {
        if (!transition(regions, r, start + elapsed)) return true;
        const list = regions[r.i].freight;
        list.splice(list.indexOf(r.t), 1);
        finished.push({ i: r.i, t: r.t, after: elapsed });
        return false;
      });
    }
    if (Number.isFinite(horizon))
      for (const d of regions) d.yard.clock = start + horizon;
    return finished;
  }
  function advance(regions, seconds) {
    if (!Number.isFinite(seconds) || seconds < 0)
      throw new RangeError("Invalid freight time step");
    init(regions);
    return simulate(regions, seconds);
  }
  function schedule(regions) {
    // The same event solver runs to exhaustion. Only the live freight, depot
    // levels and yard resources are copied; a forecast cannot touch accounts.
    const refs = [];
    const snapshot = JSON.stringify(
      regions.map((d) => [
        d.owned,
        d.plants.depot.level,
        d.yard?.bays,
        d.yard?.forklifts,
        d.yard?.clock,
        d.freight.map((t) => {
          refs.push(t);
          const a = t.yard;
          return [
            t.kind,
            t.to,
            t.qty,
            t.time,
            t.duration,
            t.active,
            a?.id,
            a?.phase,
            a?.truck,
            a?.bay,
            a?.align,
            a?.left,
            a?.queuedAt,
          ];
        }),
      ]),
    );
    if (!refs.length) return [];
    const cached = quoteCache.get(regions);
    if (
      cached?.snapshot === snapshot &&
      refs.every((t, n) => t === cached.refs[n])
    )
      return cached.quotes.map((entry) => ({ ...entry }));
    const originals = new Map();
    const copies = regions.map((d) => ({
      owned: d.owned,
      plants: { depot: { level: d.plants.depot.level } },
      yard: d.yard ? { ...d.yard } : undefined,
      freight: d.freight.map((t) => {
        const copy = { ...t, yard: t.yard ? { ...t.yard } : undefined };
        originals.set(copy, t);
        return copy;
      }),
    }));
    init(copies);
    const quotes = simulate(copies, Infinity).map(({ i, t, after }) => ({
      i,
      t: originals.get(t),
      eta: after,
    }));
    quoteCache.set(regions, { snapshot, refs, quotes });
    return quotes.map((entry) => ({ ...entry }));
  }
  function upgrade(regions, i, key, cash, debit) {
    const d = regions[i],
      u = Object.hasOwn(equipment, key) ? equipment[key] : null;
    if (!u) return "Choose a loading bay or forklift.";
    if (!d || !fleet(d) || typeof debit !== "function")
      return "Open a freight depot first.";
    init(regions);
    const level = d.yard[u.field],
      price = u.prices[level - 1];
    if (!price) return "The district already has three " + u.field + ".";
    if (cash < price)
      return (
        "Need $" +
        Math.ceil(price - cash) +
        " more for another " +
        u.name.toLowerCase() +
        "."
      );
    if (debit(price, "District " + u.name.toLowerCase()) === false)
      return "The purchase could not be completed.";
    d.yard[u.field]++;
    return u.name + " added to the freight yard.";
  }
  function progress(r) {
    if (traveling(r.y.phase)) return clamp(r.t.time / r.t.duration);
    if (!handling(r.y.phase)) return 0;
    const total = ALIGN + r.t.qty / RATE;
    return clamp(1 - (r.y.align + r.y.left / RATE) / total);
  }
  function view(regions, i) {
    init(regions);
    const d = regions[i],
      y = d.yard,
      rows = entries(regions),
      teams = crews(regions, rows);
    const baySlots = Array.from({ length: y.bays }, (_, j) => ({
      id: j + 1,
      loadId: null,
      mode: null,
      progress: 0,
    }));
    const forkSlots = Array.from({ length: y.forklifts }, (_, j) => ({
      id: j + 1,
      loadId: null,
      bay: 0,
      progress: 0,
    }));
    let stagedUnits = 0,
      reservedInbound = 0,
      waiting = 0;
    const waitingFor = { fleet: 0, bay: 0, forklift: 0 };
    const loads = [];
    for (const r of rows) {
      const { t } = r,
        p = r.y.phase;
      if (t.to === i) reservedInbound += t.qty;
      const local = place(r) === i;
      if (r.i !== i && !local) continue;
      const unloading = receiving(p),
        mode = unloading ? "unload" : queued(p) || handling(p) ? "load" : null;
      const id = identifier(r),
        fraction = progress(r),
        forklifts = teams.get(r) || [];
      const blockedBy = staged(p)
        ? "fleet"
        : queued(p)
          ? "bay"
          : handling(p) && r.y.align <= EPS && !forklifts.length
            ? "forklift"
            : null;
      const queuePosition = blockedBy
        ? 1 +
          rows.filter(
            (other) =>
              place(other) === place(r) &&
              ordered(other, r) < 0 &&
              (blockedBy === "fleet"
                ? staged(other.y.phase)
                : blockedBy === "bay"
                  ? queued(other.y.phase)
                  : handling(other.y.phase) &&
                    other.y.align <= EPS &&
                    !teams.has(other)),
          ).length
        : 0;
      if (local && blockedBy) waitingFor[blockedBy]++;
      if (local && queued(p)) waiting++;
      if (
        r.i === i &&
        !isInbound(t) &&
        (staged(p) || p === "wait-load" || p === "loading")
      )
        stagedUnits += t.qty;
      if (local && r.y.bay) {
        Object.assign(baySlots[r.y.bay - 1], {
          loadId: id,
          mode,
          progress: fraction,
        });
        for (const n of forklifts)
          Object.assign(forkSlots[n - 1], {
            loadId: id,
            bay: r.y.bay,
            progress: fraction,
          });
      }
      loads.push({
        id,
        origin: r.i,
        to: t.to,
        kind: t.kind,
        item: t.item,
        qty: t.qty,
        phase: p,
        mode,
        bay: r.y.bay,
        truck: r.y.truck,
        forklifts,
        progress: fraction,
        travelProgress: clamp(t.time / t.duration),
        local,
        wait: r.y.wait,
        legacy: p.startsWith("legacy-"),
        blockedBy,
        queuePosition,
        queuedAt: r.y.queuedAt,
        bookingId: t.bookingId ?? null,
        positioning: handling(p) && r.y.align > EPS,
        handledUnits: handling(p) ? clamp(1 - r.y.left / t.qty) * t.qty : 0,
      });
    }
    const upgrades = Object.entries(equipment).map(([key, u]) => ({
      key,
      name: u.name,
      level: y[u.field],
      max: LIMIT,
      cost: u.prices[y[u.field] - 1] ?? null,
    }));
    return {
      bays: y.bays,
      forklifts: y.forklifts,
      fleet: fleet(d),
      baySlots,
      forkSlots,
      loads,
      queued: waiting,
      stagedUnits,
      reservedInbound,
      waitSeconds: y.waitSeconds,
      moves: y.moves,
      waitingFor,
      upgrades,
    };
  }
  function verify(regions) {
    if (!Array.isArray(regions)) return false;
    const occupied = regions.map(() => new Set());
    const liftOccupancy = regions.map(() => new Set());
    for (const [i, d] of regions.entries()) {
      if (!d || !Array.isArray(d.freight)) return false;
      const y = d.yard;
      if (y === undefined) {
        if (d.freight.some((t) => t?.yard !== undefined)) return false;
        continue;
      }
      if (
        !y ||
        y.version !== 1 ||
        !integer(y.bays, 1, LIMIT) ||
        !integer(y.forklifts, 1, LIMIT) ||
        !integer(y.nextId, 1, Number.MAX_SAFE_INTEGER) ||
        !amount(y.clock) ||
        !amount(y.waitSeconds) ||
        !integer(y.moves, 0, Number.MAX_SAFE_INTEGER)
      )
        return false;
      const ids = new Set(),
        trucks = new Set();
      for (const t of d.freight) {
        if (!t) return false;
        const a = t.yard;
        if (a === undefined) continue;
        if (
          !a ||
          !phases.includes(a.phase) ||
          !integer(a.id, 1, y.nextId - 1) ||
          ids.has(a.id) ||
          !amount(a.wait) ||
          !amount(a.queuedAt) ||
          a.queuedAt > y.clock + EPS ||
          !amount(a.align) ||
          a.align > ALIGN + EPS ||
          !amount(a.left) ||
          a.left > t.qty + EPS ||
          !integer(a.bay, 0, LIMIT) ||
          !integer(
            a.truck,
            0,
            Math.max(
              fleet(d),
              a.phase === "legacy-travel" ? d.freight.length : 0,
            ),
          )
        )
          return false;
        ids.add(a.id);
        if (
          t.active !== !!a.truck ||
          staged(a.phase) !== !a.truck ||
          !!a.bay !== handling(a.phase)
        )
          return false;
        if (a.truck && trucks.has(a.truck)) return false;
        if (a.truck) trucks.add(a.truck);
        if (!a.bay && (a.align !== 0 || a.left !== 0)) return false;
        if (
          a.lifts !== undefined &&
          (!Array.isArray(a.lifts) ||
            a.lifts.length > Math.min(2, Math.ceil(t.qty / 4)) ||
            (a.lifts.length && (!a.bay || a.align > EPS)))
        )
          return false;
        if (!a.phase.startsWith("legacy-")) {
          if (isInbound(t) && t.to !== i) return false;
          if ((t.kind === "sale" || t.kind === "contract") && t.to !== -1)
            return false;
          if (t.kind === "transfer" && (t.to === i || !regions[t.to]?.owned))
            return false;
          if (!amount(t.time) || t.time > t.duration + EPS) return false;
          if (
            (a.phase === "staged" ||
              a.phase === "wait-load" ||
              a.phase === "loading") &&
            t.time !== 0
          )
            return false;
          if (
            isInbound(t) &&
            (a.phase === "wait-load" || a.phase === "loading")
          )
            return false;
          if (
            receiving(a.phase) &&
            (t.to < 0 ||
              !regions[t.to]?.owned ||
              Math.abs(t.duration - t.time) > EPS)
          )
            return false;
        }
        if (a.bay) {
          const local = receiving(a.phase) ? t.to : i,
            localYard = regions[local]?.yard;
          if (
            !localYard ||
            a.bay > localYard.bays ||
            occupied[local].has(a.bay)
          )
            return false;
          occupied[local].add(a.bay);
          for (const n of a.lifts || []) {
            if (
              !integer(n, 1, localYard.forklifts) ||
              liftOccupancy[local].has(n)
            )
              return false;
            liftOccupancy[local].add(n);
          }
        }
      }
    }
    return true;
  }
  const api = { init, book, advance, schedule, upgrade, view, verify };
  root.FarmFreightYard = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
