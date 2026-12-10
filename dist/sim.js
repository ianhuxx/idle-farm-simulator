/* Fieldwork's simulation is independent of its clock, canvas and browser UI. */
(function (root) {
  "use strict";
  const C = root.FarmCrew || require("./crew.js");
  const N = C.geo;
  const D = root.FarmDock || require("./dock.js");
  const K = root.FarmCosting || require("./costing.js");
  const O = (root.FarmOrders || require("./orders.js")).create(() => api);
  const items = {
    wheat: { name: "Wheat", price: 9 },
    corn: { name: "Corn", price: 15 },
    clover: { name: "Clover", price: 7 },
    flour: { name: "Flour", price: 24 },
    milk: { name: "Milk", price: 21 },
    eggs: { name: "Eggs", price: 13 },
  };
  const crops = {
    wheat: { seconds: 38, seed: 0, yield: 12 },
    corn: { seconds: 52, seed: 16, yield: 12 },
    clover: { seconds: 28, seed: 5, yield: 14 },
  };
  const facilities = {
    field: {
      name: "Crop field",
      group: "Cultivation",
      tiers: ["Hand tools", "Tractor", "Autonomous tractor"],
      costs: [370, 880],
    },
    barn: {
      name: "Hauling barn",
      group: "Logistics",
      tiers: ["Handcart", "Wagon team", "Autonomous fleet"],
      costs: [290, 720],
    },
    mill: {
      name: "Flour mill",
      group: "Processing",
      tiers: ["Hand mill", "Powered mill", "Automatic mill"],
      costs: [280, 630],
    },
    dairy: {
      name: "Dairy pasture",
      group: "Husbandry",
      tiers: ["Hand milking", "Milking machine", "Robotic dairy"],
      costs: [310, 690],
    },
    coop: {
      name: "Chicken coop",
      group: "Husbandry",
      tiers: ["Hand gathering", "Egg belt", "Automatic coop"],
      costs: [230, 560],
    },
    market: {
      name: "Market stall",
      group: "Trading",
      tiers: ["Farm stall", "Delivery van", "Trade depot"],
      costs: [260, 620],
    },
  };
  const contracts = [
    {
      name: "Village bakery",
      client: "Baker’s order",
      goods: { wheat: 12 },
      reward: 185,
      due: 180,
    },
    {
      name: "Breakfast baskets",
      client: "The Willow Inn",
      goods: { eggs: 8, milk: 4 },
      reward: 270,
      due: 210,
    },
    {
      name: "The flour run",
      client: "Village bakery",
      goods: { flour: 8 },
      reward: 330,
      due: 250,
    },
    {
      name: "Harvest supper",
      client: "Clover Creek Hall",
      goods: { corn: 12, milk: 6 },
      reward: 490,
      due: 300,
    },
    {
      name: "Winter stores",
      client: "County cooperative",
      goods: { clover: 14, flour: 12, eggs: 12 },
      reward: 760,
      due: 360,
    },
    {
      name: "County fair",
      client: "Willow County",
      goods: { wheat: 20, corn: 16, flour: 12, milk: 10, eggs: 16 },
      reward: 1350,
      due: 500,
    },
  ];
  const weather = [
    "Sunny",
    "Breezy",
    "Rainy",
    "Sunny",
    "Overcast",
    "Rainy",
    "Breezy",
  ];
  const producers = ["field", "dairy", "coop", "mill"];
  const keys = Object.keys(items);
  const blankStock = () => Object.fromEntries(keys.map((k) => [k, 0]));
  const total = (obj) => Object.values(obj).reduce((a, b) => a + b, 0);
  const bounded = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  function fresh() {
    const s = {
      dock: D.fresh(),
      version: 1,
      crew: C.create(),
      elapsed: 0,
      cash: 1250,
      sales: 0,
      costs: 0,
      harvested: 0,
      completed: 0,
      shipped: 0,
      stock: blankStock(),
      queued: Object.fromEntries(producers.map((k) => [k, blankStock()])),
      levels: Object.fromEntries(Object.keys(facilities).map((k) => [k, 1])),
      wear: { field: 100, mill: 100, dairy: 100, coop: 100 },
      field: {
        crop: "wheat",
        next: "wheat",
        phase: "empty",
        growth: 0,
        watered: false,
        soil: 80,
        boosted: false,
      },
      animals: {
        dairy: { feed: 3, care: 90, progress: 0.3, ready: 0 },
        coop: { feed: 3, care: 90, progress: 0.55, ready: 0 },
      },
      mill: { active: false, progress: 0, batch: 0, reserve: 4 },
      priority: "balanced",
      cursor: 0,
      trips: [],
      waiting: [],
      flow: [],
      contract: { index: 0, started: 0, delivered: {}, accepted: true },
      journal: [],
      transactions: [],
      compost: 2,
      tradeAuto: false,
      won: false,
      saveTime: 0,
      settings: { speed: 1, paused: false, sound: false, routes: false },
    };
    O.init(s);
    return s;
  }
  function day(s) {
    return 1 + Math.floor(s.elapsed / 180);
  }
  function season(s) {
    return ["Spring", "Summer", "Autumn", "Winter"][
      Math.floor((day(s) - 1) / 7) % 4
    ];
  }
  function conditions(s) {
    return weather[(day(s) - 1) % weather.length];
  }
  function price(s, k) {
    const n = keys.indexOf(k);
    return Math.round(
      items[k].price * (1 + 0.17 * Math.sin((day(s) - 1) * 1.6 + n * 0.9)),
    );
  }
  function capacity(s) {
    return [64, 110, 180][s.levels.barn - 1];
  }
  function fleet(s) {
    return s.levels.barn;
  }
  function load(s) {
    return [4, 8, 14][s.levels.barn - 1];
  }
  function order(s) {
    return contracts[s.contract.index % contracts.length];
  }
  function ledger(s, amount, why, kind = amount > 0 ? "sales" : "expense") {
    K.cash(s, amount, kind, why);
    N.sample(s)[amount > 0 ? "income" : "expense"] += Math.abs(amount);
    s.cash += amount;
    if (amount > 0) s.sales += amount;
    else s.costs -= amount;
    s.transactions.unshift({ at: s.elapsed, why, amount });
    s.transactions.length = Math.min(60, s.transactions.length);
  }
  function note(s, message) {
    s.journal.unshift({ at: s.elapsed, message });
    s.journal.length = Math.min(30, s.journal.length);
  }
  function inbound(s) {
    return s.trips
      .filter((t) => t.to === "barn" || t.phase === "collect")
      .reduce((n, t) => n + t.qty, 0);
  }
  function committed(s, k) {
    return [...s.waiting, ...s.trips]
      .filter((t) => t.purpose === "contract" && t.item === k)
      .reduce((n, t) => n + t.qty, 0);
  }
  function needed(s, k) {
    return Math.max(
      0,
      (order(s).goods[k] || 0) -
        (s.contract.delivered[k] || 0) -
        committed(s, k),
    );
  }
  function possible(s) {
    return keys.reduce((n, k) => n + Math.min(s.stock[k], needed(s, k)), 0);
  }
  function stage(s) {
    if (s.field.phase === "empty") return "Awaiting seed";
    if (s.field.phase === "ready") return "Ready to harvest";
    return s.field.growth < 0.25
      ? "Germinating"
      : s.field.growth < 0.72
        ? "Growing"
        : "Ripening";
  }
  function yieldSize(s) {
    return s.crew.plots[s.crew.selected].tiles.reduce(
      (n, t, i) => n + (t.phase === "ready" ? C.amount(s, t, i) : 0),
      0,
    );
  }
  function feed(s, k) {
    const a = s.animals[k];
    if (a.feed >= 6) return "The feeder is full.";
    const food = ["clover", "corn", "wheat"].find((i) => s.stock[i] >= 1);
    if (!food && s.cash < 6)
      return "Bring grain to the barn or earn $6 for feed.";
    const basis = food ? K.take(s, "farm", food, 1) : 6;
    a.feedBasis = (a.feedBasis || 0) + basis;
    if (food) s.stock[food]--;
    else ledger(s, -6, "Animal feed", "materials");
    a.feed = Math.min(6, a.feed + 3);
    return "Filled the feeder with " + (food || "purchased feed") + ".";
  }
  function collect(s, k) {
    const a = s.animals[k],
      item = k === "coop" ? "eggs" : "milk";
    if (!a.ready) return "Production is still underway.";
    if (total(s.queued[k]) + a.ready > 48) return "Pickup crates are full.";
    const n = a.ready;
    s.queued[k][item] += n;
    O.source(s, "collected", item, n, { facility: k });
    a.ready = 0;
    s.compost = Math.min(20, s.compost + 1);
    return "Collected " + n + " " + item + " and one compost.";
  }
  function startMill(s, available = s.stock.wheat) {
    if (s.mill.active) return "The mill is running.";
    const batch = Math.min(available, [4, 8, 12][s.levels.mill - 1]);
    if (batch < 2) return "The mill needs at least 2 wheat.";
    const used = batch - (batch % 2);
    s.mill.costBasis = K.take(s, "farm", "wheat", used);
    s.stock.wheat -= used;
    Object.assign(s.mill, { active: true, progress: 0, batch: used / 2 });
    return "Milling " + used + " wheat into " + used / 2 + " flour.";
  }
  function upgradeLock(s, k) {
    if (k === "field" && s.levels.field === 1 && s.harvested === 0)
      return "Complete a hand harvest to unlock the tractor.";
    if (s.levels[k] === 2 && s.completed < 3)
      return (
        "Complete 3 county contracts to unlock advanced equipment (" +
        s.completed +
        "/3)."
      );
    return "";
  }
  function upgrade(s, k) {
    const lv = s.levels[k],
      fac = facilities[k];
    if (lv >= 3) return "This facility is fully upgraded.";
    const lock = upgradeLock(s, k);
    if (lock) return lock;
    const cost = fac.costs[lv - 1];
    if (s.cash < cost)
      return "You need $" + (cost - s.cash) + " more for this upgrade.";
    ledger(s, -cost, fac.tiers[lv] + " upgrade", "capital");
    s.levels[k]++;
    if (k in s.wear) s.wear[k] = 100;

    const msg = fac.name + " upgraded to " + fac.tiers[lv] + ".";
    note(s, msg);
    return msg;
  }
  const takeFarmCost = (s, item, qty) => K.take(s, "farm", item, qty);
  function dispatch(s) {
    return O.reserve(s, true, takeFarmCost);
  }
  function sell(s, k, amount) {
    const qty = Math.min(s.stock[k], Math.floor(amount));
    if (qty <= 0) return "No stock available to sell.";
    const costUnit = takeFarmCost(s, k, qty) / qty;
    s.stock[k] -= qty;
    s.waiting.push({
      id: O.nextLoad(s),
      costUnit,
      from: "barn",
      to: "market",
      item: k,
      qty,
      purpose: "sale",
      unit: price(s, k),
    });
    return qty + " " + k + " queued at $" + price(s, k) + " each.";
  }
  function complete(s) {
    if (
      !Object.entries(order(s).goods).every(
        ([k, v]) => (s.contract.delivered[k] || 0) >= v,
      )
    )
      return;
    const early = s.elapsed - s.contract.started <= order(s).due;
    const paid =
      order(s).reward + (early ? Math.round(order(s).reward * 0.15) : 0);
    O.paid(s, paid);
    K.settle(
      s,
      "farm",
      paid,
      Object.fromEntries(keys.map((k) => [k, price(s, k)])),
    );
    ledger(s, paid, order(s).name + (early ? " · on-time bonus" : ""));
    note(s, order(s).name + " delivered for $" + paid + ".");
    s.completed++;
    if (s.completed === contracts.length) {
      s.won = true;
      note(s, "County fair completed. Clover Creek earned its blue ribbon!");
    }
    s.contract = {
      index: s.contract.index + 1,
      started: s.elapsed,
      accepted: false,
      delivered: {},
    };
    O.init(s);
  }
  function collectJob(s) {
    const space = capacity(s) - total(s.stock) - inbound(s);
    if (space <= 0) return null;
    const ordered = producers.map(
      (_, i) => producers[(i + s.cursor) % producers.length],
    );
    if (producers.includes(s.priority)) ordered.unshift(s.priority);
    for (const from of ordered) {
      const item = keys.find((k) => s.queued[from][k] > 0);
      if (!item) continue;
      const qty = Math.min(load(s), s.queued[from][item], space);
      s.queued[from][item] -= qty;
      s.cursor = (producers.indexOf(from) + 1) % producers.length;
      return { from, to: "barn", qty, item, purpose: "pickup" };
    }
    return null;
  }
  function outgoing(s) {
    const index = s.waiting.findIndex((q) => !q.held);
    const q = s.waiting[index];
    if (!q) return null;
    const qty = Math.min(q.qty, load(s)),
      job = { ...q, qty };
    q.qty -= qty;
    if (!q.qty) s.waiting.splice(index, 1);
    else q.id = O.nextLoad(s);
    return job;
  }
  function routeTrip(s, trip, empty = false) {
    trip.path = N.freight(s.crew, trip.from, trip.to);
    trip.weights = N.legWeights(s.crew, trip.path);
    const canTrade = trip.from === "market" || trip.to === "market";
    const speed =
      25 *
      [1, 1.25, 1.67][s.levels.barn - 1] *
      (canTrade ? [1, 1.33, 1.82][s.levels.market - 1] : 1) *
      (empty ? 1.35 : 1);
    trip.duration = trip.weights.reduce((a, b) => a + b, 0) / speed;
    trip.time = 0;
    return trip;
  }
  function tick(s, dt) {
    K.open(s);
    O.init(s);
    s.elapsed += dt;
    D.tick(s, dt, api);
    const sample = N.sample(s);
    sample.span += dt;
    sample.fleetSlots += fleet(s) * dt;
    sample.fleet += s.trips.length * dt;
    while (s.flow.length && s.flow[0].at < s.elapsed - 60) s.flow.shift();
    C.tick(s, dt, api);
    for (const k of ["dairy", "coop"]) {
      if (!s.crew.built[k]) continue;
      const a = s.animals[k],
        l = s.levels[k];
      if (l === 3 && a.feed <= 2) feed(s, k);
      if (a.feed && a.ready < 18) {
        a.progress +=
          (dt / (k === "coop" ? 25 : 36)) *
          (0.6 + a.care / 200) *
          (0.65 + s.wear[k] * 0.0035) *
          (1 + (l - 1) * 0.3);
        if (a.progress >= 1) {
          a.progress = 0;
          const yieldQty = k === "coop" ? 4 : 3,
            used = (a.feedBasis || 0) / a.feed;
          a.feedBasis = Math.max(0, (a.feedBasis || 0) - used);
          K.put(s, "farm", k === "coop" ? "eggs" : "milk", yieldQty, used);
          a.ready += yieldQty;
          a.feed--;
          a.care = Math.max(25, a.care - 6);
          s.wear[k] = Math.max(35, s.wear[k] - 2);
        }
      }
      if (l >= 2 && a.ready) collect(s, k);
    }
    if (s.mill.active) {
      s.mill.progress = Math.min(
        1,
        s.mill.progress +
          (dt / (15 / s.levels.mill)) * (0.55 + s.wear.mill * 0.0045),
      );
      if (s.mill.progress >= 1 && s.queued.mill.flour + s.mill.batch <= 48) {
        K.put(s, "farm", "flour", s.mill.batch, s.mill.costBasis || 0);
        s.mill.costBasis = 0;
        s.queued.mill.flour += s.mill.batch;
        O.source(s, "production", "flour", s.mill.batch, { facility: "mill" });
        s.mill.active = false;
        s.mill.progress = 0;
        s.wear.mill = Math.max(35, s.wear.mill - 3);
      }
    } else if (s.levels.mill >= 2 && s.stock.wheat >= s.mill.reserve + 2) {
      startMill(s, s.stock.wheat - s.mill.reserve);
    }
    for (let i = s.trips.length - 1; i >= 0; i--) {
      const trip = s.trips[i];
      if (
        trip.from === "barn" &&
        (trip.purpose === "sale" || trip.purpose === "contract")
      ) {
        if (D.holdCart(s, trip, "load")) continue;
        O.departed(s, trip);
      }
      const travelTime = Math.min(dt, Math.max(0, trip.duration - trip.time));
      if (trip.phase === "loaded" && trip.qty > 0) sample.cartLoaded += travelTime;
      else sample.cartEmpty += travelTime;
      if (trip.weights) N.measureRoad(s, N.legAt(trip)?.id, travelTime);
      trip.time += dt;
      if (trip.time < trip.duration) continue;
      if (trip.phase === "collect") {
        trip.from = trip.to;
        trip.to = "barn";
        trip.phase = "loaded";
        routeTrip(s, trip);
        continue;
      }
      if (trip.purpose === "return") {
        s.trips.splice(i, 1);
        continue;
      }
      if (
        trip.to === "barn" &&
        trip.purpose === "pickup" &&
        D.holdCart(s, trip, "receive")
      ) {
        trip.time = trip.duration;
        continue;
      }
      s.flow.push({
        at: s.elapsed,
        from: trip.from,
        to: trip.to,
        qty: trip.qty,
      });
      sample.deliveries++;
      sample.cycle += s.elapsed - (trip.departed ?? s.elapsed - trip.duration);
      if (trip.to === "barn") {
        s.stock[trip.item] += trip.qty;
        sample.received += trip.qty;
        O.source(s, "received", trip.item, trip.qty, { facility: trip.from });
      } else {
        s.shipped += trip.qty;
        sample.shipped += trip.qty;
        if (trip.purpose === "sale") {
          K.sale(
            s,
            "farm",
            trip.item,
            trip.qty,
            trip.qty * (trip.costUnit || 0),
            trip.qty * trip.unit,
          );
          ledger(s, trip.qty * trip.unit, "Sold " + trip.qty + " " + trip.item);
        } else if (O.delivered(s, trip)) {
          K.deliver(
            s,
            "farm",
            trip.item,
            trip.qty,
            trip.qty * (trip.costUnit || 0),
          );
          s.contract.delivered[trip.item] =
            (s.contract.delivered[trip.item] || 0) + trip.qty;
          complete(s);
        }
      }
      if (trip.to === "market") {
        Object.assign(trip, {
          from: "market",
          to: "barn",
          purpose: "return",
          phase: "empty",
          qty: 0,
        });
        routeTrip(s, trip, true);
      } else s.trips.splice(i, 1);
    }
    if (s.contract.accepted && s.orderBook.active.policy !== "manual")
      O.reserve(s, false, takeFarmCost);
    if (s.levels.market === 3 && s.tradeAuto && !s.waiting.length) {
      const k = keys.find(
        (k) => s.stock[k] > 12 + (s.contract.accepted ? needed(s, k) : 0),
      );
      if (k)
        sell(s, k, s.stock[k] - 12 - (s.contract.accepted ? needed(s, k) : 0));
    }
    while (s.trips.length < fleet(s)) {
      const job = outgoing(s) || collectJob(s);
      if (!job) break;
      const empty = job.purpose === "pickup";
      if (empty)
        Object.assign(job, { to: job.from, from: "barn", phase: "collect" });
      else job.phase = "loaded";
      job.id ??= O.nextLoad(s);
      job.cartId = O.availableCart(s);
      job.departed = s.elapsed;
      s.trips.push(routeTrip(s, job, empty));
      if (!empty && !D.holdCart(s, job, "load")) O.departed(s, job);
    }
  }
  function action(s, verb, k, value) {
    K.open(s);
    O.init(s);
    const policy = O.action(s, verb, value);
    if (policy !== null) return policy;
    const dock = D.action(s, verb, api);
    if (dock !== null) return dock;
    const work = C.action(s, verb, k, value, api);
    if (work !== null) return work;
    const facility = verb === "mill" ? "mill" : k;
    if (Object.hasOwn(C.buildCosts, facility) && !s.crew.built[facility])
      return "Build the " + facilities[facility].name.toLowerCase() + " first.";
    if (verb === "feed" && s.animals[k]) return feed(s, k);
    if (verb === "care" && s.animals[k]) {
      s.animals[k].care = 100;
      return k === "dairy"
        ? "Cows groomed. Herd comfort restored."
        : "Fresh bedding laid. Flock comfort restored.";
    }
    if (verb === "collect" && s.animals[k]) return collect(s, k);
    if (verb === "mill") return startMill(s);
    if (verb === "reserve") {
      s.mill.reserve = bounded(Number(value) || 0, 0, 24);
      return "Wheat reserve updated.";
    }
    if (verb === "repair" && k in s.wear) {
      if (s.wear[k] >= 99) return "Equipment is in excellent condition.";
      const cost = Math.ceil((100 - s.wear[k]) * 0.55);
      if (s.cash < cost) return "Repairs cost $" + cost + ".";
      ledger(s, -cost, "Serviced " + facilities[k].name.toLowerCase());
      s.wear[k] = 100;
      return "Equipment serviced.";
    }
    if (verb === "upgrade" && facilities[k]) return upgrade(s, k);
    if (verb === "priority" && ["balanced", ...producers].includes(value)) {
      s.priority = value;
      return "Pickup priority updated.";
    }
    if (verb === "dispatch") return dispatch(s);
    if (verb === "accept") {
      if (!s.contract.accepted) {
        s.contract.accepted = true;
        s.contract.started = s.elapsed;
        O.event(s, "accepted");
      }
      return "Contract accepted.";
    }
    if (verb === "sell" && items[k] && Number.isFinite(Number(value)))
      return sell(s, k, Number(value));
    if (verb === "tradeAuto" && s.levels.market === 3) {
      s.tradeAuto = !s.tradeAuto;
      return s.tradeAuto
        ? "Surplus trading enabled."
        : "Surplus trading paused.";
    }
    return "Choose a farm action.";
  }
  const api = {
    crew: C,
    dock: D,
    costing: K,
    orders: O,
    items,
    crops,
    facilities,
    contracts,
    keys,
    producers,
    fresh,
    tick,
    action,
    day,
    season,
    conditions,
    price,
    capacity,
    fleet,
    load,
    order,
    needed,
    possible,
    committed,
    total,
    inbound,
    yieldSize,
    stage,
    upgradeLock,
    ledger,
  };
  root.FarmSim = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
