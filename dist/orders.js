/* One active county order. Only reserved loads have a binding order identity;
   closer, unreserved farm goods are shown as potential coverage. */
(function (root) {
  "use strict";
  const policies = [
    "manual",
    "available",
    "minimum",
    "full-cart",
    "full-order",
  ];
  const stages = [
    "delivered",
    "transit",
    "reserved",
    "barn",
    "carry",
    "field",
    "missing",
  ];
  const HISTORY_LIMIT = 8;
  const EVENT_LIMIT = 320;
  const orderId = (index) => "F-" + String(index + 1).padStart(4, "0");
  const loadId = (n) => "L-" + String(n).padStart(4, "0");
  function validLoadId(id) {
    if (typeof id !== "string" || !/^L-[0-9]{4,16}$/.test(id)) return false;
    const n = Number(id.slice(2));
    return Number.isSafeInteger(n) && n > 0 && loadId(n) === id;
  }
  const isInt = (n, max = Number.MAX_SAFE_INTEGER) =>
    Number.isSafeInteger(n) && n >= 0 && n <= max;
  const isTime = (t) => Number.isFinite(t) && t >= 0;
  function create(getSim) {
    function entry(s) {
      return {
        index: s.contract.index,
        policy: "manual",
        minimum: 2,
        loads: [],
        events: [],
        supply: [],
      };
    }
    function event(s, type, data = {}) {
      const list = s.orderBook.active.events;
      list.unshift({ at: s.elapsed, type, ...data });
      if (list.length > EVENT_LIMIT) list.length = EVENT_LIMIT;
    }
    function nextLoad(s) {
      return loadId(s.orderBook.nextLoad++);
    }
    function record(s, ticket, stage) {
      const load = {
        id: ticket.id,
        orderId: ticket.orderId,
        item: ticket.item,
        qty: ticket.qty,
        stage,
        at: s.elapsed,
      };
      s.orderBook.active.loads.push(load);
      return load;
    }
    function availableCart(s) {
      const used = new Set(s.trips.map((t) => t.cartId));
      let index = 0;
      while (used.has(index)) index++;
      return index;
    }
    function source(s, type, item, qty, location) {
      const a = s.orderBook.active;
      if (!s.contract.accepted || !getSim().needed(s, item) || qty <= 0) return;
      a.supply.unshift({
        at: s.elapsed,
        type,
        item,
        qty,
        ...location,
        supply: true,
      });
      if (a.supply.length > 32) a.supply.length = 32;
    }
    function timeline(a) {
      return [...a.events, ...(a.supply || [])].sort((a, b) => b.at - a.at);
    }
    function init(s) {
      if (s.orderBook) {
        // The developed scenario initializes its county contract after fresh().
        if (s.orderBook.active.index !== s.contract.index) {
          s.orderBook.active = entry(s);
          if (s.contract.accepted) event(s, "accepted");
        }
        return s.orderBook;
      }
      const book = (s.orderBook = {
        nextLoad: 1,
        active: entry(s),
        history: [],
      });
      const restored =
        s.elapsed > 0 ||
        s.trips.length ||
        s.waiting.length ||
        Object.values(s.contract.delivered).some(Boolean);
      if (s.contract.accepted) event(s, restored ? "restored" : "accepted");
      const required = getSim().order(s).goods,
        claimed = { ...s.contract.delivered };
      if (
        !Array.isArray(s.trips) ||
        s.trips.length > 3 ||
        !Array.isArray(s.waiting) ||
        s.waiting.length > 2000
      )
        throw Error("Invalid legacy transport queue");
      const tag = (t, stage) => {
        t.id = nextLoad(s);
        if (t.purpose === "contract") {
          if (
            !isInt(t.qty) ||
            t.qty < 1 ||
            (claimed[t.item] || 0) + t.qty > (required[t.item] || 0)
          )
            throw Error("Invalid legacy contract cargo");
          claimed[t.item] = (claimed[t.item] || 0) + t.qty;
          t.orderId = orderId(s.contract.index);
          record(s, t, stage);
        }
      };
      s.trips.forEach((t, i) => {
        t.cartId = i;
        tag(t, "transit");
        if (t.from === "barn" && ["contract", "sale"].includes(t.purpose))
          t.dockCleared = "load";
      });
      const queue = [];
      for (const t of s.waiting) {
        if (t.purpose !== "contract") {
          tag(t, "reserved");
          queue.push(t);
          continue;
        }
        if (!isInt(t.qty, required[t.item] || 0) || t.qty < 1)
          throw Error("Invalid legacy reservation");
        for (let left = t.qty; left > 0; ) {
          const qty = Math.min(left, getSim().load(s)),
            lot = { ...t, qty };
          tag(lot, "reserved");
          queue.push(lot);
          left -= qty;
        }
      }
      s.waiting = queue;
      return book;
    }
    function parcel(s, item, qty, held, cost) {
      const id = orderId(s.contract.index),
        capacity = getSim().load(s);
      // Only unapportioned staging for a full-order rule may grow before dispatch.
      const tail =
        held &&
        s.waiting.find(
          (t) =>
            t.orderId === id && t.item === item && t.held && t.qty < capacity,
        );
      if (tail) {
        const add = Math.min(qty, capacity - tail.qty);
        tail.costUnit =
          ((tail.costUnit || 0) * tail.qty + cost * add) / (tail.qty + add);
        tail.qty += add;
        qty -= add;
        const row = s.orderBook.active.loads.find((l) => l.id === tail.id);
        row.qty += add;
        event(s, "reserved", { loadId: tail.id, item, qty: add });
      }
      while (qty > 0) {
        const amount = Math.min(qty, capacity);
        const ticket = {
          id: nextLoad(s),
          orderId: id,
          purpose: "contract",
          from: "barn",
          to: "market",
          item,
          qty: amount,
          held,
          costUnit: cost,
        };
        s.waiting.push(ticket);
        record(s, ticket, "reserved");
        event(s, "reserved", { loadId: ticket.id, item, qty: amount });
        qty -= amount;
      }
    }
    function release(s) {
      let count = 0;
      for (const t of s.waiting)
        if (t.orderId === orderId(s.contract.index) && t.held) {
          t.held = false;
          count += t.qty;
        }
      return count;
    }
    function reserve(s, override, takeCost) {
      const S = getSim(),
        active = s.orderBook.active,
        policy = active.policy;
      if (!s.contract.accepted) return "Accept the order first.";
      if (!override && policy === "manual") return "";
      const capacity = S.load(s),
        held = !override && policy === "full-order";
      let n = 0;
      for (const [item] of Object.entries(S.order(s).goods)) {
        const need = S.needed(s, item);
        let qty = Math.min(need, s.stock[item]);
        if (
          !override &&
          !held &&
          (policy === "minimum" || policy === "full-cart")
        ) {
          const threshold =
            policy === "full-cart"
              ? capacity
              : Math.min(capacity, active.minimum);
          if (qty < need) {
            if (qty < threshold) qty = 0;
            else if (policy === "full-cart")
              qty = Math.floor(qty / capacity) * capacity;
            else if (qty % capacity > 0 && qty % capacity < threshold)
              qty -= qty % capacity;
          }
        }
        if (qty <= 0) continue;
        const cost = takeCost(s, item, qty) / qty;
        s.stock[item] -= qty;
        parcel(s, item, qty, held, cost);
        n += qty;
      }
      let unheld = 0;
      if (
        override ||
        !held ||
        Object.keys(S.order(s).goods).every((k) => S.needed(s, k) === 0)
      )
        unheld = release(s);
      return n
        ? "Queued " + n + " units for contract delivery."
        : unheld
          ? "Released " + unheld + " staged units."
          : "No requested goods available in the barn.";
    }
    function action(s, verb, value) {
      const S = getSim(),
        a = s.orderBook.active;
      if (verb === "orderPolicy") {
        if (!policies.includes(value)) return "Choose a listed dispatch rule.";
        if (a.policy === "full-order" && value !== a.policy) release(s);
        a.policy = value;
        return "Dispatch rule updated.";
      }
      if (verb === "orderMinimum") {
        const n = Number(value);
        if (!Number.isInteger(n) || n < 1 || n > S.load(s))
          return "Choose a minimum from 1 to " + S.load(s) + ".";
        a.minimum = n;
        return "Minimum lot set to " + n + ".";
      }
      return null;
    }
    function departed(s, trip) {
      if (trip.purpose !== "contract") return;
      const row = s.orderBook.active.loads.find((l) => l.id === trip.id);
      if (row && row.stage === "reserved") {
        row.stage = "transit";
        row.at = s.elapsed;
        event(s, "departed", { loadId: row.id, item: row.item, qty: row.qty });
      }
    }
    function delivered(s, t) {
      const row = s.orderBook.active.loads.find((l) => l.id === t.id);
      if (
        !row ||
        row.orderId !== orderId(s.contract.index) ||
        row.stage === "delivered"
      )
        return false;
      row.stage = "delivered";
      row.at = s.elapsed;
      event(s, "delivered", { loadId: row.id, item: row.item, qty: row.qty });
      return true;
    }
    function paid(s, amount) {
      const a = s.orderBook.active,
        c = getSim().order(s);
      event(s, "paid", { amount });
      s.orderBook.history.unshift({
        id: orderId(a.index),
        index: a.index,
        name: c.name,
        started: s.contract.started,
        completedAt: s.elapsed,
        required: { ...c.goods },
        delivered: { ...s.contract.delivered },
        reward: c.reward,
        bonus: amount - c.reward,
        paid: amount,
        loads: a.loads,
        events: a.events,
        supply: a.supply,
      });
      if (s.orderBook.history.length > HISTORY_LIMIT)
        s.orderBook.history.length = HISTORY_LIMIT;
    }
    function livestockSources(s) {
      return Object.entries(getSim().husbandry.species).map(([key, spec]) => ({
        item: spec.item,
        facility: spec.yard,
        name: spec.name,
        ready: s.crew.built[spec.yard] ? s.animals[key].ready : 0,
      }));
    }
    function view(s) {
      init(s);
      const S = getSim(),
        order = S.order(s),
        id = orderId(s.contract.index),
        a = s.orderBook.active;
      const source = {},
        carried = {};
      for (const p of s.crew.plots)
        for (const [i, t] of p.tiles.entries())
          if (t.phase === "ready")
            source[t.crop] = (source[t.crop] || 0) + S.crew.amount(s, t, i);
      for (const w of s.crew.workers)
        if (w.cargo) carried[w.item] = (carried[w.item] || 0) + w.cargo;
      for (const q of Object.values(s.queued))
        for (const [k, n] of Object.entries(q))
          source[k] = (source[k] || 0) + n;
      for (const product of livestockSources(s))
        source[product.item] = (source[product.item] || 0) + product.ready;
      for (const t of s.trips)
        if (t.purpose === "pickup") {
          const bucket = t.phase === "collect" ? source : carried;
          bucket[t.item] = (bucket[t.item] || 0) + t.qty;
        }
      const activeTrips = new Map(s.trips.map((t) => [t.id, t]));
      const loads = a.loads.map((l) => {
        const t = activeTrips.get(l.id);
        if (!t || l.stage === "delivered") return { ...l };
        const eta = s.elapsed + Math.max(0, t.duration - t.time);
        return {
          ...l,
          tripId: t.id,
          cartId: t.cartId,
          ...(l.stage === "transit" ? { etaAt: eta } : { earliestAt: eta }),
        };
      });
      const totals = Object.fromEntries(
        ["required", ...stages].map((k) => [k, 0]),
      );
      const goods = Object.entries(order.goods).map(([item, required]) => {
        let left = required;
        const present = {
          delivered: s.contract.delivered[item] || 0,
          transit: 0,
          reserved: 0,
          barn: s.stock[item],
          carry: carried[item] || 0,
          field: source[item] || 0,
        };
        for (const l of loads)
          if (l.item === item && l.stage !== "delivered")
            present[l.stage] += l.qty;
        const g = { item, required };
        for (const k of stages) {
          g[k] = Math.min(left, present[k] ?? left);
          left -= g[k];
          totals[k] += g[k];
        }
        totals.required += required;
        return g;
      });
      return {
        id,
        index: a.index,
        name: order.name,
        client: order.client,
        accepted: s.contract.accepted,
        started: s.contract.started,
        dueAt: s.contract.started + order.due,
        reward: order.reward,
        bonus: Math.round(order.reward * 0.15),
        policy: a.policy,
        minimum: a.minimum,
        cartCapacity: S.load(s),
        goods,
        totals,
        loads,
        events: timeline(a),
        history: s.orderBook.history.map((h) => ({
          ...h,
          events: timeline(h),
        })),
      };
    }
    function verify(s) {
      const book = s.orderBook;
      if (
        !book ||
        !isInt(book.nextLoad) ||
        book.nextLoad < 1 ||
        !book.active ||
        !Array.isArray(book.history) ||
        book.history.length > HISTORY_LIMIT
      )
        return false;
      const S = getSim(),
        a = book.active,
        current = orderId(s.contract.index);
      if (
        a.index !== s.contract.index ||
        !policies.includes(a.policy) ||
        !isInt(a.minimum, 14) ||
        !a.minimum
      )
        return false;
      const seen = new Set();
      const occurred = (t) => isTime(t) && t <= s.elapsed;
      function checkRows(row, index, done, archive = false) {
        const req = S.contracts[index % S.contracts.length].goods,
          id = orderId(index),
          sum = {},
          del = {};
        if (
          !done ||
          !Object.entries(done).every(
            ([item, qty]) => Object.hasOwn(req, item) && isInt(qty, req[item]),
          ) ||
          !Array.isArray(row.loads) ||
          row.loads.length > 100 ||
          !Array.isArray(row.events) ||
          row.events.length > EVENT_LIMIT
        )
          return false;
        if (
          !Array.isArray(row.supply) ||
          row.supply.length > 32 ||
          !row.supply.every(
            (e) =>
              e &&
              e.supply === true &&
              occurred(e.at) &&
              [
                "harvest",
                "unload",
                "production",
                "collected",
                "received",
              ].includes(e.type) &&
              Object.hasOwn(req, e.item) &&
              isInt(e.qty, 64) &&
              e.qty > 0 &&
              (["harvest", "unload"].includes(e.type)
                ? isInt(e.workerId, 7)
                : S.producers.includes(e.facility)) &&
              (e.type !== "harvest" || (isInt(e.plot, 3) && isInt(e.tile, 29))),
          )
        )
          return false;
        for (const l of row.loads) {
          if (
            !l ||
            !validLoadId(l.id) ||
            Number(l.id.slice(2)) >= book.nextLoad ||
            seen.has(l.id) ||
            l.orderId !== id ||
            !Object.hasOwn(req, l.item) ||
            !isInt(l.qty, 14) ||
            !l.qty ||
            !occurred(l.at) ||
            !["reserved", "transit", "delivered"].includes(l.stage) ||
            (archive && l.stage !== "delivered")
          )
            return false;
          seen.add(l.id);
          sum[l.item] = (sum[l.item] || 0) + l.qty;
          if (l.stage === "delivered") del[l.item] = (del[l.item] || 0) + l.qty;
        }
        for (const k of Object.keys(req)) {
          if (
            (del[k] || 0) > (done[k] || 0) ||
            (sum[k] || 0) - (del[k] || 0) + (done[k] || 0) > req[k]
          )
            return false;
        }
        return row.events.every(
          (e) =>
            e &&
            occurred(e.at) &&
            [
              "accepted",
              "restored",
              "reserved",
              "departed",
              "delivered",
              "paid",
            ].includes(e.type) &&
            (["accepted", "restored"].includes(e.type) ||
              (e.type === "paid"
                ? isInt(e.amount)
                : row.loads.some(
                    (l) => l.id === e.loadId && l.item === e.item,
                  ) &&
                  isInt(e.qty, 14) &&
                  e.qty > 0)),
        );
      }
      if (!checkRows(a, a.index, s.contract.delivered)) return false;
      let older = a.index;
      for (const h of book.history) {
        if (
          !h ||
          !isInt(h.index) ||
          h.index >= older ||
          h.id !== orderId(h.index) ||
          !isTime(h.started) ||
          !occurred(h.completedAt) ||
          h.completedAt < h.started
        )
          return false;
        const c = S.contracts[h.index % S.contracts.length];
        if (
          h.name !== c.name ||
          h.reward !== c.reward ||
          ![0, Math.round(c.reward * 0.15)].includes(h.bonus) ||
          h.paid !== h.reward + h.bonus ||
          !h.required ||
          !h.delivered ||
          Object.keys(h.required).length !== Object.keys(c.goods).length ||
          Object.keys(h.delivered).length !== Object.keys(c.goods).length ||
          !Object.entries(c.goods).every(
            ([k, n]) => h.required[k] === n && h.delivered[k] === n,
          ) ||
          !checkRows(h, h.index, h.delivered, true)
        )
          return false;
        older = h.index;
      }
      const cargo = [...s.waiting, ...s.trips],
        ids = new Set(),
        carts = new Set();
      for (const t of cargo) {
        if (
          !validLoadId(t.id) ||
          Number(t.id.slice(2)) >= book.nextLoad ||
          ids.has(t.id) ||
          (t.held !== undefined && typeof t.held !== "boolean") ||
          (t.held &&
            (t.purpose !== "contract" ||
              a.policy !== "full-order" ||
              !s.waiting.includes(t)))
        )
          return false;
        ids.add(t.id);
        if (t.purpose === "contract") {
          const l = a.loads.find((l) => l.id === t.id);
          if (
            t.orderId !== current ||
            !l ||
            l.qty !== t.qty ||
            l.item !== t.item ||
            l.stage === "delivered" ||
            (s.waiting.includes(t) && l.stage !== "reserved")
          )
            return false;
        }
      }
      for (const t of s.trips) {
        if (!isInt(t.cartId, 2) || carts.has(t.cartId)) return false;
        carts.add(t.cartId);
      }
      return a.loads.every(
        (l) =>
          l.stage === "delivered" ||
          cargo.some((t) => t.purpose === "contract" && t.id === l.id),
      );
    }
    return {
      init,
      verify,
      view,
      policies,
      parcel,
      reserve,
      action,
      departed,
      delivered,
      paid,
      event,
      source,
      livestockSources,
      nextLoad,
      availableCart,
    };
  }
  const api = { create };
  root.FarmOrders = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
