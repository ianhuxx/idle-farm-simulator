/* Regional food processing, procurement, power and freight simulation. */
(function (root) {
  "use strict";
  const S = root.FarmSim,
    K = root.FarmCosting || require("./costing.js"),
    P = root.FarmProductionOrders || require("./production-orders.js"),
    Y = root.FarmFreightYard || require("./freight-yard.js");
  const regions = [
    {
      name: "Clover Railhead",
      location: "Willow County",
      specialty: "Grain country · bulk wheat costs 15% less",
      cost: 280,
      orders: 0,
    },
    {
      name: "Milltown Works",
      location: "North Valley",
      specialty: "Industrial district · processing is 20% faster",
      cost: 1250,
      orders: 2,
    },
    {
      name: "Harbor Exchange",
      location: "East Coast",
      specialty: "Export port · finished goods earn 18% more",
      cost: 2650,
      orders: 5,
    },
  ];
  const baseGoods = {
    wheat: 9,
    corn: 15,
    clover: 7,
    flour: 24,
    milk: 21,
    eggs: 13,
    butter: 54,
    cheese: 82,
    bread: 42,
    biscuits: 86,
    crate: 158,
    hamper: 345,
    oats: 10,
    barley: 17,
    peas: 21,
    potatoes: 11,
    sunflower: 30,
    wool: 32,
    goatMilk: 27,
    duckEggs: 19,
    oatmeal: 29,
    pearledBarley: 30,
    sunflowerOil: 57,
    yarn: 78,
    chevre: 90,
    vegBox: 115,
    oatcakes: 86,
    larderBox: 218,
  };
  const names = {
    wheat: "Wheat",
    corn: "Corn",
    clover: "Clover",
    flour: "Flour",
    milk: "Milk",
    eggs: "Eggs",
    butter: "Butter",
    cheese: "Cheese",
    bread: "Bread",
    biscuits: "Biscuits",
    crate: "Pantry crate",
    hamper: "Export hamper",
    oats: "Oats",
    barley: "Barley",
    peas: "Peas",
    potatoes: "Potatoes",
    sunflower: "Sunflower seed",
    wool: "Wool",
    goatMilk: "Goat milk",
    duckEggs: "Duck eggs",
    oatmeal: "Rolled oats",
    pearledBarley: "Pearled barley",
    sunflowerOil: "Sunflower oil",
    yarn: "Wool yarn",
    chevre: "Chèvre",
    vegBox: "Vegetable box",
    oatcakes: "Oatcakes",
    larderBox: "Farm larder box",
  };
  const goods = Object.keys(names),
    raw = [
      "wheat",
      "corn",
      "milk",
      "eggs",
      "oats",
      "barley",
      "peas",
      "potatoes",
      "sunflower",
      "wool",
      "goatMilk",
      "duckEggs",
    ],
    chilled = ["milk", "butter", "cheese", "goatMilk", "chevre"];
  const facilities = {
    mill: {
      name: "Roller mill",
      role: "Grain milling & oil pressing",
      base: 230,
      kw: 2,
    },
    creamery: { name: "Creamery", role: "Dairy processing", base: 290, kw: 2 },
    bakery: { name: "Bakery", role: "Baking", base: 315, kw: 3 },
    packing: {
      name: "Packing hall",
      role: "Produce packing & fibre finishing",
      base: 360,
      kw: 2,
    },
    power: { name: "Powerhouse", role: "Utilities", base: 240, kw: 0 },
    depot: {
      name: "Freight depot",
      role: "Storage & distribution",
      base: 260,
      kw: 0,
    },
  };
  const recipes = {
    flour: {
      plant: "mill",
      name: "Roller-milled flour",
      input: { wheat: 4 },
      out: "flour",
      qty: 3,
      time: 12,
    },
    cornflour: {
      plant: "mill",
      name: "Corn flour",
      input: { corn: 3 },
      out: "flour",
      qty: 3,
      time: 10,
    },
    butter: {
      plant: "creamery",
      name: "Churned butter",
      input: { milk: 4 },
      out: "butter",
      qty: 2,
      time: 14,
    },
    cheese: {
      plant: "creamery",
      name: "Farmhouse cheese",
      input: { milk: 3 },
      out: "cheese",
      qty: 1,
      time: 18,
    },
    bread: {
      plant: "bakery",
      name: "Country bread",
      input: { flour: 2 },
      out: "bread",
      qty: 2,
      time: 12,
    },
    biscuits: {
      plant: "bakery",
      name: "Butter biscuits",
      input: { flour: 2, butter: 1, eggs: 2 },
      out: "biscuits",
      qty: 2,
      time: 16,
    },
    crate: {
      plant: "packing",
      name: "Pantry crate",
      input: { bread: 2, butter: 1 },
      out: "crate",
      qty: 1,
      time: 13,
    },
    hamper: {
      plant: "packing",
      name: "Export hamper",
      input: { cheese: 1, biscuits: 2, bread: 1 },
      out: "hamper",
      qty: 1,
      time: 19,
    },
    oatmeal: {
      plant: "mill",
      name: "Steam-rolled oats",
      input: { oats: 4 },
      out: "oatmeal",
      qty: 3,
      time: 11,
    },
    pearledBarley: {
      plant: "mill",
      name: "Pearled barley",
      input: { barley: 4 },
      out: "pearledBarley",
      qty: 3,
      time: 15,
    },
    sunflowerOil: {
      plant: "mill",
      name: "Cold-pressed sunflower oil",
      input: { sunflower: 3 },
      out: "sunflowerOil",
      qty: 2,
      time: 17,
    },
    yarn: {
      plant: "packing",
      name: "Carded & spun wool yarn",
      input: { wool: 2 },
      out: "yarn",
      qty: 1,
      time: 16,
    },
    chevre: {
      plant: "creamery",
      name: "Fresh chèvre",
      input: { goatMilk: 3 },
      out: "chevre",
      qty: 1,
      time: 18,
    },
    vegBox: {
      plant: "packing",
      name: "Vegetable & dressing box",
      input: { peas: 2, potatoes: 3, sunflowerOil: 1 },
      out: "vegBox",
      qty: 2,
      time: 14,
    },
    oatcakes: {
      plant: "bakery",
      name: "Sunflower oatcakes",
      input: { oatmeal: 2, sunflowerOil: 1, duckEggs: 2 },
      out: "oatcakes",
      qty: 3,
      time: 15,
    },
    larderBox: {
      plant: "packing",
      name: "Farm larder assortment",
      input: { vegBox: 1, pearledBarley: 1, chevre: 1 },
      out: "larderBox",
      qty: 1,
      time: 12,
    },
    duckBiscuits: {
      plant: "bakery",
      name: "Duck-egg butter biscuits",
      input: { flour: 2, butter: 1, duckEggs: 1 },
      out: "biscuits",
      qty: 2,
      time: 16,
    },
  };
  const lines = ["mill", "creamery", "bakery", "packing"];
  const offices = {
    supply: {
      name: "Purchasing office",
      cost: [180, 440],
      roles: [
        "Standing orders replenish raw materials from contracted growers.",
        "Volume purchasing cuts supplier prices by 18%.",
      ],
    },
    planning: {
      name: "Production office",
      cost: [220, 570],
      roles: [
        "Runs repeat batches up to each line’s stock target.",
        "Plans recipes and intermediate goods against the current freight order.",
      ],
    },
    dispatch: {
      name: "Dispatch office",
      cost: [175, 465],
      roles: [
        "Schedules farm pickups before drawing on suppliers.",
        "Dispatches freight orders and books the next buyer automatically.",
      ],
    },
    engineering: {
      name: "Engineering office",
      cost: [190, 430],
      roles: [
        "Schedules paid preventive service below 60% condition.",
        "Improves line speed by 15% and adds two power units per district.",
      ],
    },
    sales: {
      name: "Sales office",
      cost: [150, 390],
      roles: [
        "Sells excess finished goods above the stock target.",
        "Negotiates an extra 12% on spot-market sales.",
      ],
    },
    quality: {
      name: "Quality laboratory",
      cost: [220, 460],
      roles: [
        "Grades outbound freight, adding a 6% certified premium to contracts.",
        "Improved handling halves daily spoilage above cold-room capacity.",
      ],
    },
    research: {
      name: "Research office",
      cost: [290, 630],
      roles: [
        "Heat recovery reduces the energy bill on each processing batch.",
        "Continuous processing shortens recipe times by 18%.",
      ],
    },
    people: {
      name: "People office",
      cost: [140, 310],
      roles: [
        "Cross-trains crews and shortens scheduled service to five seconds.",
        "Shift training improves every production line’s speed by 10%.",
      ],
    },
    finance: {
      name: "Finance office",
      cost: [120, 320],
      roles: [
        "Opens a $1,600 working-capital line at 2% per farm day.",
        "Raises the credit line to $4,000 and cuts interest to 1% per farm day.",
      ],
    },
  };
  const orders = [
    {
      buyer: "County grain cooperative",
      name: "Flour consignment",
      goods: { flour: 6 },
    },
    {
      buyer: "Milltown grocers",
      name: "Breakfast delivery",
      goods: { butter: 4, bread: 6 },
    },
    {
      buyer: "Valley food hub",
      name: "Farmhouse selection",
      goods: { cheese: 4, biscuits: 4 },
    },
    { buyer: "Regional grocers", name: "Pantry shipment", goods: { crate: 4 } },
    {
      buyer: "Harbor merchants",
      name: "Mixed export cargo",
      goods: { hamper: 2, bread: 6 },
    },
    {
      buyer: "National food cooperative",
      name: "Distribution contract",
      goods: { crate: 4, hamper: 3, cheese: 4 },
    },
  ];
  const outlets = {
    standard: { name: "County freight", offers: orders },
    arable: {
      name: "Grain & produce exchange",
      offers: [
        {
          buyer: "North Valley grain merchants",
          name: "Breakfast grain pallets",
          goods: { oatmeal: 6, pearledBarley: 3 },
        },
        {
          buyer: "County produce boxes",
          name: "Market garden consignment",
          goods: { vegBox: 4, sunflowerOil: 2 },
        },
        {
          buyer: "Station café group",
          name: "Oatcake counter service",
          goods: { oatcakes: 6, oatmeal: 3 },
        },
      ],
    },
    pasture: {
      name: "Pasture & fibre exchange",
      offers: [
        {
          buyer: "Pasture producers’ guild",
          name: "Shepherd’s market",
          goods: { yarn: 3, chevre: 2 },
        },
        {
          buyer: "Spinners’ cooperative",
          name: "Fleece and yarn consignment",
          goods: { wool: 4, yarn: 4 },
        },
        {
          buyer: "Country house kitchens",
          name: "Goat dairy & duck eggs",
          goods: { chevre: 3, duckEggs: 6 },
        },
      ],
    },
    larder: {
      name: "Farm larder wholesalers",
      offers: [
        {
          buyer: "Willow provisions",
          name: "Seasonal larder collection",
          goods: { larderBox: 2, oatcakes: 3 },
        },
        {
          buyer: "Harbor farm shop",
          name: "Farm shop selection",
          goods: { vegBox: 4, chevre: 2, yarn: 2 },
        },
      ],
    },
  };
  const specialtyOutlets = Object.keys(outlets).filter((k) => k !== "standard");
  const outletLedger = () =>
    Object.fromEntries(specialtyOutlets.map((k) => [k, 0]));
  const blank = () => Object.fromEntries(goods.map((k) => [k, 0]));
  function newRegion() {
    const plants = Object.fromEntries(
      Object.keys(facilities).map((k) => [
        k,
        {
          level: 0,
          recipe:
            k === "mill"
              ? "flour"
              : k === "creamery"
                ? "butter"
                : k === "bakery"
                  ? "bread"
                  : k === "packing"
                    ? "crate"
                    : null,
          auto: true,
          target: 12,
          condition: 100,
          job: null,
          service: 0,
          produced: 0,
          busy: 0,
        },
      ]),
    );
    return {
      owned: false,
      stock: blank(),
      plants,
      freight: [],
      cold: 0,
      priority: "balanced",
      orders: 0,
      booked: false,
      outlet: "standard",
      bookedOutlet: "standard",
      outletFills: outletLedger(),
      delivered: {},
      started: 0,
      shipped: 0,
      spoiled: 0,
      output: 0,
      batches: 0,
      history: [],
      sampleAt: 0,
      sampleOutput: 0,
      sampleShip: 0,
      board: [],
      clock: 0,
      grower: { until: 0, prices: {} },
      policies: {
        supply: true,
        planning: true,
        dispatch: true,
        engineering: true,
        sales: true,
      },
      reserve: 4,
      cashFloor: 0,
      decisions: [],
      depotDay: 0,
    };
  }
  function fresh() {
    return {
      version: 1,
      headquarters: 1,
      regions: regions.map(newRegion),
      offices: Object.fromEntries(Object.keys(offices).map((k) => [k, 0])),
      debt: 0,
      capital: 1250,
      freightOrders: 0,
      champion: false,
      lastInterestDay: 1,
      log: [],
    };
  }
  const hydrated = new WeakSet();
  function init(s) {
    const ind = (s.industry ??= fresh());
    Y.init(ind.regions);
    for (const [i, d] of ind.regions.entries()) {
      if (!hydrated.has(d)) {
        for (const k of goods) if (!Object.hasOwn(d.stock, k)) d.stock[k] = 0;
        hydrated.add(d);
      }
      d.outlet ??= "standard";
      d.bookedOutlet ??= "standard";
      d.outletFills ??= outletLedger();
      d.cashFloor ??= 0;
      d.decisions ??= [];
      P.init(s, i);
    }
    return ind;
  }
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  const batchQty = (p) => (p.job ? recipes[p.job.recipe].qty * p.job.runs : 0);
  function event(s, d, msg) {
    const log = d ? d.board : s.industry.log;
    log.unshift({ at: s.elapsed, msg });
    if (log.length > 18) log.length = 18;
  }
  function account(s, value, label, kind = "expense") {
    S.ledger(s, value, label, kind);
  }
  function cost(s, value, label, kind = "expense") {
    if (s.cash < value) return false;
    account(s, -value, label, kind);
    return true;
  }
  function gross(s, i, key) {
    return Math.max(
      1,
      Math.round(
        baseGoods[key] *
          (i === 2 ? 1.18 : 1) *
          (1 + 0.035 * Math.sin(S.day(s) + i + goods.indexOf(key))) *
          (s.industry.offices.sales === 2 ? 1.12 : 1),
      ),
    );
  }
  function growerSpot(s, i, k) {
    return Math.ceil(
      baseGoods[k] *
        (i === 0 && k === "wheat" ? 0.85 : 1) *
        (s.industry.offices.supply === 2 ? 1.02 : 1.24) *
        (1 + 0.12 * Math.sin(S.day(s) + goods.indexOf(k))),
    );
  }
  function supplier(s, i, k) {
    const deal = s.industry.regions[i].grower;
    return deal.until > S.day(s) && deal.prices[k] !== undefined
      ? deal.prices[k]
      : growerSpot(s, i, k);
  }
  function lockRates(s, i) {
    if (!s.industry.offices.supply)
      return "Hire a purchasing officer to negotiate a grower agreement.";
    const d = s.industry.regions[i],
      day = S.day(s);
    if (d.grower.until > day) return "The existing agreement is still active.";
    if (!cost(s, 45, "Grower rate agreement"))
      return "The grower agreement costs $45.";
    d.grower = {
      until: day + 3,
      prices: Object.fromEntries(
        raw.map((k) => [k, Math.max(1, Math.round(growerSpot(s, i, k) * 0.9))]),
      ),
    };
    return "Grower rates locked through day " + (day + 2) + ".";
  }
  function info(s, i, outlet) {
    return buyerTerms(s.industry.regions[i], i, outlet);
  }
  function buyerTerms(d, i, outlet) {
    outlet ??= (d.booked ? d.bookedOutlet : d.outlet) || "standard";
    const fills = d.outletFills || outletLedger();
    const n =
      outlet === "standard"
        ? d.orders - sum(fills) - (d.production?.sideFills || 0)
        : fills[outlet];
    const sequence =
      outlet === "standard"
        ? n < 6
          ? (n + i) % 6
          : 3 + ((n + i) % 3)
        : n % outlets[outlet].offers.length;
    const base = outlets[outlet].offers[sequence],
      factor =
        1 +
        Math.min(
          9,
          Math.floor(
            n / (outlet === "standard" ? 6 : outlets[outlet].offers.length),
          ),
        );
    const requested = Object.fromEntries(
      Object.entries(base.goods).map(([k, v]) => [k, v * factor]),
    );
    const value = Math.round(
      Object.entries(requested).reduce((n, [k, v]) => n + baseGoods[k] * v, 0) *
        (i === 2 ? 1.7 : 1.5) +
        90,
    );
    return {
      ...base,
      outlet,
      goods: requested,
      reward: value,
      due: 240 + factor * 90,
    };
  }
  function need(s, i, k, bookingId) {
    const primary = s.industry.regions[i].production?.primaryId;
    return P.need(s, i, bookingId ?? primary, k);
  }
  function capacity(d) {
    return 48 + 32 * d.plants.depot.level;
  }
  function space(s, i) {
    const d = s.industry.regions[i];
    const incoming = s.industry.regions
      .flatMap((r) => r.freight)
      .filter((t) => t.to === i)
      .reduce((n, t) => n + t.qty, 0);
    return Math.max(
      0,
      capacity(d) -
        sum(d.stock) -
        incoming -
        lines.reduce((n, k) => n + batchQty(d.plants[k]), 0),
    );
  }
  function stockInMotion(s, i, k) {
    return s.industry.regions
      .flatMap((r) => r.freight)
      .filter((t) => t.to === i && t.item === k)
      .reduce((a, t) => a + t.qty, 0);
  }
  function capacityPower(s, d) {
    return (
      2 +
      3 * d.plants.power.level +
      (s.industry.offices.engineering === 2 ? 2 : 0)
    );
  }
  function demand(d) {
    return lines.reduce(
      (n, k) =>
        n + (d.plants[k].job ? facilities[k].kw * d.plants[k].job.runs : 0),
      0,
    );
  }
  function powerFactor(s, d, k) {
    const max = capacityPower(s, d),
      asked = demand(d);
    if (asked <= max) return 1;
    const lead = d.plants[d.priority];
    if (!lead?.job) return max / asked;
    const dedicated = facilities[d.priority].kw * lead.job.runs;
    if (k === d.priority) return Math.min(1, max / dedicated);
    return Math.max(0, (max - dedicated) / Math.max(1, asked - dedicated));
  }
  function loadSize(d) {
    return 4 + 4 * d.plants.depot.level;
  }
  function fleet(d) {
    return d.plants.depot.level;
  }
  const freeFreight = (d) => d.freight.length < Math.max(3, fleet(d) * 3);
  function send(s, i, kind, item, amount, to = -1, bookingId = null) {
    const d = s.industry.regions[i];
    if (!d.owned || !Object.hasOwn(names, item) || !freeFreight(d)) return 0;
    let qty = Math.floor(Math.min(amount, loadSize(d)));
    if (qty <= 0 || !Number.isFinite(qty)) return 0;
    let unit = 0,
      costBasis = 0;
    if (kind === "farm" || kind === "supplier") {
      to = i;
      qty = Math.min(qty, space(s, i));
      if (kind === "farm") {
        qty = Math.min(qty, s.stock[item] || 0);
        if (qty <= 0) return 0;
        costBasis = K.take(s, "farm", item, qty);
        s.stock[item] -= qty;
      } else {
        if (
          !raw.includes(item) &&
          !(item === "flour" && d.production.procurement === "buy")
        )
          return 0;
        unit = supplier(s, i, item);
        qty = Math.min(qty, Math.floor(s.cash / unit));
        if (qty <= 0) return 0;
        costBasis = qty * unit;
        cost(s, costBasis, "Grower purchase · " + names[item], "materials");
      }
    } else {
      qty = Math.min(qty, d.stock[item]);
      if (kind === "contract") {
        bookingId ??= d.production.primaryId;
        qty = Math.min(qty, need(s, i, item, bookingId));
      } else if (kind === "transfer") {
        if (to === i || !s.industry.regions[to]?.owned) return 0;
        qty = Math.min(qty, space(s, to));
      } else if (kind === "sale") unit = gross(s, i, item);
      else return 0;
      if (qty <= 0) return 0;
      costBasis = K.take(s, i, item, qty);
      d.stock[item] -= qty;
    }
    const duration =
      (kind === "farm"
        ? 10
        : kind === "supplier"
          ? 16
          : kind === "transfer"
            ? 22
            : 18) /
      (1 + 0.17 * (d.plants.depot.level - 1));
    Y.book(s.industry.regions, i, {
      ...(kind === "contract" ? { bookingId } : {}),
      kind,
      item,
      qty,
      to,
      unit,
      costBasis,
      time: 0,
      duration,
      active: false,
    });
    return qty;
  }
  function book(s, i) {
    const d = s.industry.regions[i];
    if (!d.owned || d.booked || P.active(s, i).length >= P.limit) return false;
    d.bookedOutlet = d.outlet;
    d.booked = true;
    d.delivered = {};
    d.started = s.elapsed;
    P.init(s, i);
    event(s, d, "Booked " + info(s, i).name + ".");
    return true;
  }
  function dispatch(s, i, bookingId) {
    let count = 0;
    const buyers = P.active(s, i);
    const allocations = buyers.length > 1 ? allocatedCoverage(s, i) : null;
    for (const b of buyers) {
      if (bookingId !== undefined && bookingId !== b.id) continue;
      for (const k of Object.keys(b.goods)) {
        let allowed = allocations
          ? allocations.find((r) => r.id === b.id)?.rows[k]?.stock || 0
          : Infinity;
        let qty;
        do {
          qty = send(
            s,
            i,
            "contract",
            k,
            Math.min(allowed, P.need(s, i, b.id, k)),
            -1,
            b.id,
          );
          count += qty;
          allowed -= qty;
        } while (qty && allowed > 0 && buyers.length > 1);
      }
    }
    return count;
  }
  function completeTender(s, i, b, at) {
    const d = s.industry.regions[i];
    if (!Object.entries(b.goods).every(([k, v]) => (b.delivered[k] || 0) >= v))
      return;
    const reward =
      b.reward +
      (at <= b.dueAt ? Math.round(b.reward * 0.12) : 0) +
      (s.industry.offices.quality ? Math.round(b.reward * 0.06) : 0);
    const receipt = K.settle(
      s,
      i,
      reward,
      Object.fromEntries(Object.keys(b.goods).map((k) => [k, gross(s, i, k)])),
      b.id,
      at,
    );
    if (!receipt) return;
    b.basis = receipt.cogs;
    account(s, reward, b.name + " · " + regions[i].name, "sales");
    P.finish(s, i, b, reward, at);
    if (b.primary) {
      if (d.bookedOutlet !== "standard") d.outletFills[d.bookedOutlet]++;
      d.booked = false;
      d.delivered = {};
    }
    d.orders++;
    s.industry.freightOrders++;
    event(s, d, b.name + " delivered · $" + reward + ".");
    event(s, null, regions[i].name + " completed " + b.name + ".");
  }
  function arrive(s, i, t, at = s.elapsed) {
    const d = s.industry.regions[i];
    if (t.to >= 0) {
      K.put(s, t.to, t.item, t.qty, t.costBasis || 0);
      if (t.kind === "farm" || t.kind === "transfer")
        K.transfer(
          s,
          t.item,
          t.qty,
          t.costBasis || 0,
          t.kind === "farm" ? "farm" : i,
          t.to,
        );
      s.industry.regions[t.to].stock[t.item] += t.qty;
      event(
        s,
        s.industry.regions[t.to],
        t.qty +
          " " +
          names[t.item] +
          " received by " +
          (t.kind === "farm"
            ? "farm truck"
            : t.kind === "supplier"
              ? "grower delivery"
              : "regional freight") +
          ".",
      );
      return;
    }
    d.shipped += t.qty;
    if (t.kind === "sale") {
      K.sale(s, i, t.item, t.qty, t.costBasis || 0, t.qty * t.unit);
      account(
        s,
        t.qty * t.unit,
        regions[i].name + " · " + names[t.item] + " sale",
        "sales",
      );
      event(
        s,
        d,
        "Sold " + t.qty + " " + names[t.item] + " for $" + t.qty * t.unit + ".",
      );
    } else {
      const b = P.active(s, i).find((b) => b.id === t.bookingId);
      if (!b) throw new Error("Unresolved freight booking " + t.bookingId);
      K.deliver(s, i, t.item, t.qty, t.costBasis || 0, b.id);
      b.delivered[t.item] = (b.delivered[t.item] || 0) + t.qty;
      b.basis += t.costBasis || 0;
      if (b.primary) d.production.primaryBasis = b.basis;
      completeTender(s, i, b, at);
    }
  }
  function quote(d, k) {
    return Math.round(facilities[k].base * (1 + d.plants[k].level * 0.85));
  }
  function railheadEligible(s) {
    return s.completed >= 1 || (S.estate?.tradeRank(s) || 0) >= 1;
  }
  function commission(s, i) {
    const ind = init(s),
      d = ind.regions[i],
      meta = regions[i];
    if (d.owned) return "This district is already operating.";
    if (i === 0 && !railheadEligible(s))
      return "Deliver 12 units under a field sales agreement or complete the village bakery contract to secure the railhead deed.";
    if (i > 0 && (!ind.regions[i - 1].owned || ind.freightOrders < meta.orders))
      return (
        "Open the previous district and complete " +
        meta.orders +
        " freight orders."
      );
    if (!cost(s, meta.cost, meta.name + " lease", "capital"))
      return "A district lease costs $" + meta.cost + ".";
    d.owned = true;
    for (const k of ["depot", "power", "mill"]) d.plants[k].level = 1;
    K.put(s, i, "wheat", 8, 0);
    d.stock.wheat = 8;
    d.depotDay = S.day(s);
    d.sampleAt = s.elapsed;
    book(s, i);
    event(s, null, "Commissioned " + meta.name + ".");
    return (
      meta.name + " is open. Start the mill with your first wheat delivery."
    );
  }
  function start(s, i, k, requestedRuns = Infinity, bookingId = null) {
    const d = s.industry.regions[i],
      p = d.plants[k];
    if (!p || !lines.includes(k) || !p.level)
      return "Build the production line first.";
    if (p.job) return "A batch is already in progress.";
    if (p.service > 0) return "Service is in progress.";
    const r = recipes[p.recipe];
    const protectedInputs = {};
    if (bookingId !== null && d.production.priority[0] !== bookingId) {
      for (const earlier of allocatedCoverage(s, i)) {
        if (earlier.id === bookingId) break;
        for (const key of Object.keys(r.input))
          protectedInputs[key] =
            (protectedInputs[key] || 0) + (earlier.rows[key]?.stock || 0);
      }
    }
    const usable = (key) =>
      Math.max(0, d.stock[key] - (protectedInputs[key] || 0));
    let runs = Math.min(
      p.level,
      requestedRuns,
      ...Object.entries(r.input).map(([key, n]) => Math.floor(usable(key) / n)),
    );
    if (!runs)
      return (
        "Waiting for " +
        Object.entries(r.input)
          .filter(([key, n]) => usable(key) < n)
          .map(([key, n]) => n + " " + names[key])
          .join(", ") +
        "."
      );
    const costPer = Math.max(
      1,
      1 + p.level - (s.industry.offices.research ? 1 : 0),
    );
    runs = Math.min(runs, Math.floor(s.cash / costPer));
    if (!runs) return "Working capital is too low to start the batch.";
    if (space(s, i) + sum(r.input) * runs < r.qty * runs)
      return "The warehouse needs more output space.";
    let costBasis = runs * costPer;
    cost(s, costBasis, regions[i].name + " · processing energy", "conversion");
    for (const [key, n] of Object.entries(r.input)) {
      costBasis += K.take(s, i, key, n * runs);
      d.stock[key] -= n * runs;
    }
    p.job = { recipe: p.recipe, runs, progress: 0, costBasis };
    return "Started " + r.name + " · " + r.qty * runs + " units.";
  }
  function service(s, i, k) {
    const p = s.industry.regions[i].plants[k];
    if (!lines.includes(k) || !p.level || p.condition >= 99 || p.service > 0)
      return "The line does not need service.";
    const amount = Math.ceil((100 - p.condition) * 0.55);
    if (!cost(s, amount, "Plant maintenance · " + facilities[k].name))
      return "Maintenance needs $" + amount + ".";
    p.service = s.industry.offices.people ? 5 : 7;
    return "Engineers are servicing the line for " + p.service + " seconds.";
  }
  function build(s, i, k) {
    const d = s.industry.regions[i],
      p = d.plants[k];
    if (!d.owned) return "Commission this district first.";
    if (!p || p.level >= 4) return "This facility is fully expanded.";
    const price = quote(d, k);
    if (
      !cost(s, price, regions[i].name + " · " + facilities[k].name, "capital")
    )
      return "This build costs $" + price + ".";
    p.level++;
    event(s, d, facilities[k].name + " expanded to level " + p.level + ".");
    return facilities[k].name + " is now level " + p.level + ".";
  }
  function purchaseOffice(s, k) {
    const ind = s.industry,
      level = ind.offices[k],
      office = offices[k];
    if (!office || level >= 2) return "Department fully staffed.";
    if (!ind.regions.some((r) => r.owned))
      return "Open a district before hiring head-office staff.";
    if (sum(ind.offices) >= desks(ind))
      return "The office is full. Add a floor to create more desks.";
    if (!cost(s, office.cost[level], office.name + " staffing"))
      return "Staffing requires $" + office.cost[level] + ".";
    ind.offices[k]++;
    event(s, null, office.name + " advanced to level " + (level + 1) + ".");
    return office.name + " is operating at level " + (level + 1) + ".";
  }
  function desks(ind) {
    return ind.headquarters * 4;
  }
  function floor(s) {
    const ind = s.industry;
    if (!ind.regions[0].owned) return "Commission the railhead first.";
    if (ind.headquarters >= 5) return "The headquarters is fully expanded.";
    if (!cost(s, ind.headquarters * 270, "Headquarters expansion", "capital"))
      return "The next office floor costs $" + ind.headquarters * 270 + ".";
    ind.headquarters++;
    return "Added four desks for department staff.";
  }
  function recipeCost(s, i, key) {
    const r = recipes[key],
      level = s.industry.regions[i].plants[r.plant].level || 1;
    const energy = Math.max(
      1,
      1 + level - (s.industry.offices.research ? 1 : 0),
    );
    return (
      Object.entries(r.input).reduce(
        (total, [good, n]) => total + n * replacement(s, i, good),
        energy,
      ) / r.qty
    );
  }
  function replacement(s, i, good) {
    const choices = byOutput[good];
    return choices
      ? Math.min(...choices.map((key) => recipeCost(s, i, key)))
      : supplier(s, i, good);
  }
  function capital(s, repay) {
    const ind = s.industry,
      rank = ind.offices.finance;
    if (!rank) return "Hire a finance officer to open a credit line.";
    const limit = rank === 2 ? 4000 : 1600;
    const n = repay
      ? Math.min(400, ind.debt, s.cash)
      : Math.min(400, limit - ind.debt);
    if (n <= 0)
      return repay
        ? "No principal can be repaid."
        : "The credit line is fully drawn.";
    K.cash(
      s,
      repay ? -n : n,
      "finance",
      repay ? "Credit principal repaid" : "Working capital drawn",
    );
    s.cash += repay ? -n : n;
    ind.debt += repay ? -n : n;
    s.transactions.unshift({
      at: s.elapsed,
      why: repay ? "Credit principal repaid" : "Working capital drawn",
      amount: repay ? -n : n,
    });
    s.transactions.length = Math.min(60, s.transactions.length);
    return repay
      ? "Repaid $" + n + " of principal."
      : "Drew $" + n + " in working capital.";
  }
  function bill(s) {
    const ind = s.industry,
      day = S.day(s);
    if (day <= ind.lastInterestDay) return;
    const days = day - ind.lastInterestDay;
    ind.lastInterestDay = day;
    if (ind.debt) {
      const interest = Math.ceil(
          ind.debt * (ind.offices.finance === 2 ? 0.01 : 0.02) * days,
        ),
        paid = Math.min(s.cash, interest);
      if (paid) account(s, -paid, "Credit interest", "interest");
      const accrued = interest - paid;
      if (accrued) {
        K.accrue(s, accrued);
        ind.debt += accrued;
        s.costs += accrued;
        s.transactions.unshift({
          at: s.elapsed,
          why: "Interest added to principal",
          amount: -accrued,
        });
        s.transactions.length = Math.min(60, s.transactions.length);
      }
    }
  }
  function coldCapacity(d) {
    return 6 + 18 * d.cold;
  }
  function refrigerate(s, i) {
    const d = s.industry.regions[i];
    if (d.cold >= 4) return "All cold rooms are installed.";
    const price = 140 * (d.cold + 1);
    if (!cost(s, price, "Refrigerated warehouse", "capital"))
      return "The cold room costs $" + price + ".";
    d.cold++;
    return "Cold storage expanded to " + coldCapacity(d) + " units.";
  }
  function spoil(s, d, i) {
    const day = S.day(s);
    if (day <= d.depotDay) return;
    d.depotDay = day;
    let excess = Math.max(
      0,
      chilled.reduce((n, k) => n + d.stock[k], 0) - coldCapacity(d),
    );
    let lost = 0;
    for (const k of chilled) {
      const n = Math.min(d.stock[k], excess);
      const loss = Math.ceil(
        n * (s.industry.offices.quality === 2 ? 0.125 : 0.25),
      );
      if (loss) K.waste(s, i, k, loss);
      d.stock[k] -= loss;
      excess -= n;
      lost += loss;
    }
    if (lost) {
      d.spoiled += lost;
      event(s, d, lost + " units spoiled above cold-room capacity.");
    }
  }
  function scheduledFreight(s, d) {
    const i = s.industry.regions.indexOf(d);
    return Y.schedule(s.industry.regions).filter((entry) => entry.i === i);
  }
  function batchRate(s, i, k) {
    const ind = s.industry,
      d = ind.regions[i],
      p = d.plants[k];
    return (
      ((0.55 + p.condition * 0.0045) *
        (i === 1 ? 1.2 : 1) *
        (ind.offices.engineering === 2 ? 1.15 : 1) *
        (ind.offices.research === 2 ? 1.22 : 1) *
        (ind.offices.people === 2 ? 1.1 : 1) *
        powerFactor(s, d, k)) /
      recipes[p.job.recipe].time
    );
  }
  function plantReady(s, i, k) {
    const p = s.industry.regions[i].plants[k];
    if (!p.job) return p.service || null;
    const rate = batchRate(s, i, k);
    return rate > 0 ? p.service + Math.max(0, 1 - p.job.progress) / rate : null;
  }
  function nextMaterial(s, i, item) {
    const events = [];
    for (const d of s.industry.regions)
      for (const { t, eta } of scheduledFreight(s, d)) {
        if (t.item === item && t.to === i)
          events.push({ label: names[item] + " arrival", seconds: eta });
      }
    const plants = s.industry.regions[i].plants;
    for (const k of lines) {
      const p = plants[k];
      if (p.job && recipes[p.job.recipe].out === item) {
        const seconds = plantReady(s, i, k);
        if (seconds !== null)
          events.push({ label: names[item] + " batch completion", seconds });
      }
    }
    return events.sort((a, b) => a.seconds - b.seconds)[0] || null;
  }
  // Account for each stage once, in bill-of-materials order. Outbound cargo
  // already left stock. Queued imports and unfinished batches own warehouse space.
  const planningOrder = [
    "larderBox",
    "hamper",
    "crate",
    "vegBox",
    "oatcakes",
    "biscuits",
    "bread",
    "butter",
    "cheese",
    "flour",
    "oatmeal",
    "pearledBarley",
    "sunflowerOil",
    "yarn",
    "chevre",
    "eggs",
    "milk",
    "corn",
    "wheat",
    "clover",
    ...raw.filter((k) => !["eggs", "milk", "corn", "wheat"].includes(k)),
  ];
  const byOutput = {};
  for (const [key, r] of Object.entries(recipes))
    (byOutput[r.out] ??= []).push(key);
  // Allocate interchangeable recipes against distinct ingredients first. Shared
  // butter may still be in production while duck eggs are already in the depot.
  function batchPlan(item, qty, required, stocks, incoming) {
    const choices = byOutput[item] || [];
    const batches = {};
    if (!qty || !choices.length) return batches;
    const take = (key, runs) => {
      if (!runs) return;
      batches[key] = (batches[key] || 0) + runs;
      qty -= runs * recipes[key].qty;
    };
    if (choices.length > 1) {
      const reserved = {};
      for (const onHand of [true, false]) {
        for (const key of choices) {
          if (qty <= 0) break;
          const r = recipes[key];
          const unique = Object.entries(r.input).filter(
            ([part]) =>
              !choices.some(
                (other) =>
                  other !== key && Object.hasOwn(recipes[other].input, part),
              ),
          );
          const factors =
            onHand || !unique.length ? Object.entries(r.input) : unique;
          const possible = Math.min(
            ...factors.map(([part, n]) => {
              const available = stocks[part] + (onHand ? 0 : incoming[part]);
              return Math.floor(
                Math.max(
                  0,
                  available - (required[part] || 0) - (reserved[part] || 0),
                ) / n,
              );
            }),
          );
          const runs = Math.min(Math.ceil(qty / r.qty), possible);
          take(key, runs);
          for (const [part, n] of Object.entries(r.input))
            reserved[part] = (reserved[part] || 0) + n * runs;
        }
      }
    }
    if (qty > 0) take(choices[0], Math.ceil(qty / recipes[choices[0]].qty));
    return batches;
  }
  // Allocate every physical stock lot, inbound shipment, and running batch once,
  // honoring buyer priority even when separate recipes share an intermediate.
  function allocatedCoverage(s, i) {
    const d = s.industry.regions[i],
      stock = { ...d.stock },
      wip = blank(),
      inbound = blank(),
      surplus = blank(),
      result = [];
    for (const k of lines) {
      const p = d.plants[k];
      if (p.job) wip[recipes[p.job.recipe].out] += batchQty(p);
    }
    for (const other of s.industry.regions)
      for (const t of other.freight) if (t.to === i) inbound[t.item] += t.qty;
    function take(pool, item, n) {
      const qty = Math.min(n, pool[item] || 0);
      pool[item] -= qty;
      return qty;
    }
    for (const order of P.active(s, i)) {
      const required = { ...order.goods },
        parents = {},
        rows = {};
      for (const item of planningOrder) {
        if (rows[item]) continue;
        const total = required[item] || 0;
        if (!total) continue;
        const delivered = Math.min(total, order.delivered[item] || 0);
        const outbound = Math.min(
          total - delivered,
          d.freight.reduce(
            (n, t) =>
              n +
              (t.kind === "contract" &&
              t.bookingId === order.id &&
              t.item === item
                ? t.qty
                : 0),
            0,
          ),
        );
        let remaining = total - delivered - outbound;
        const available = take(stock, item, remaining);
        remaining -= available;
        const running = take(wip, item, remaining);
        remaining -= running;
        const arriving = take(inbound, item, remaining);
        remaining -= arriving;
        const purchased =
          item === "flour" && d.production.procurement === "buy";
        const planned = take(surplus, item, remaining);
        const batches = purchased
          ? {}
          : batchPlan(item, remaining - planned, required, stock, inbound);
        const future = Object.entries(batches).reduce(
          (qty, [recipe, runs]) => qty + recipes[recipe].qty * runs,
          0,
        );
        surplus[item] += Math.max(0, future - (remaining - planned));
        const recipe = purchased
          ? null
          : Object.keys(batches)[0] || byOutput[item]?.[0];
        const row = (rows[item] = {
          item,
          total,
          ordered: order.goods[item] || 0,
          delivered,
          outbound,
          planned,
          stock: available,
          wip: running,
          inbound: arriving,
          shortage: remaining,
          recipe: recipe || null,
          batches,
          parents: parents[item] || {},
          inputs: {},
        });
        for (const [key, runs] of Object.entries(batches)) {
          for (const [part, qty] of Object.entries(recipes[key].input)) {
            const amount = qty * runs;
            required[part] = (required[part] || 0) + amount;
            const usedBy = (parents[part] ??= {});
            usedBy[item] = (usedBy[item] || 0) + amount;
            row.inputs[part] = (row.inputs[part] || 0) + amount;
          }
        }
      }
      result.push({ id: order.id, rows });
    }
    return result;
  }
  function coverage(s, i, bookingId) {
    const list = allocatedCoverage(s, i);
    if (bookingId !== undefined)
      return list.find((b) => b.id === Number(bookingId))?.rows || {};
    return combineCoverage(list);
  }
  function combineCoverage(list) {
    if (list.length <= 1) return list[0]?.rows || {};
    const all = {};
    for (const { rows } of list)
      for (const [item, row] of Object.entries(rows)) {
        if (!all[item]) {
          all[item] = {
            ...row,
            batches: { ...row.batches },
            parents: { ...row.parents },
            inputs: { ...row.inputs },
          };
          continue;
        }
        const target = all[item];
        for (const k of [
          "total",
          "ordered",
          "delivered",
          "outbound",
          "stock",
          "wip",
          "inbound",
          "shortage",
          "planned",
        ])
          target[k] += row[k];
        for (const k of ["batches", "parents", "inputs"])
          for (const [good, n] of Object.entries(row[k]))
            target[k][good] = (target[k][good] || 0) + n;
        target.recipe ??= row.recipe;
      }
    return all;
  }
  function demands(rows) {
    return Object.fromEntries(
      Object.values(rows)
        .filter((r) => r.shortage)
        .map((r) => [r.item, r.shortage]),
    );
  }
  function plan(s, i) {
    return demands(coverage(s, i));
  }
  const outcomePriority = { off: 0, idle: 1, wait: 2, acted: 3 };
  function decisions(s, d, i) {
    const next = {};
    return {
      note(policy, kind, msg, target = "office", good = "", waitFor = "") {
        const current = next[policy];
        if (!current || outcomePriority[kind] > outcomePriority[current.kind])
          next[policy] = { policy, kind, msg, target, good, waitFor };
        else if (
          kind === "acted" &&
          current.kind === "acted" &&
          current.msg.length + msg.length < 300
        )
          current.msg += " " + msg;
      },
      finish() {
        for (const entry of Object.values(next)) {
          let hint = null;
          if (entry.waitFor === "item") hint = nextMaterial(s, i, entry.good);
          if (entry.waitFor === "line") {
            const seconds = plantReady(s, i, entry.target);
            if (seconds !== null)
              hint = {
                seconds,
                label: d.plants[entry.target].service
                  ? "Service / batch completion"
                  : "Current batch completion",
              };
          }
          if (entry.waitFor === "freight") {
            const load = scheduledFreight(s, d).sort(
              (a, b) => a.eta - b.eta,
            )[0];
            if (load) hint = { label: "Next freight slot", seconds: load.eta };
          }
          delete entry.waitFor;
          if (hint)
            entry.eta = { at: s.elapsed + hint.seconds, label: hint.label };

          const last = d.decisions.find((e) => e.policy === entry.policy);
          if (
            last &&
            ["kind", "msg", "target", "good"].every(
              (key) => last[key] === entry[key],
            )
          ) {
            if (entry.kind !== "acted") {
              if (entry.eta) last.eta = entry.eta;
              else delete last.eta;
              continue;
            }
            last.at = s.elapsed;
            last.count = Math.min(99999, last.count + 1);
            d.decisions.splice(d.decisions.indexOf(last), 1);
            d.decisions.unshift(last);
            continue;
          }
          d.decisions.unshift({ ...entry, at: s.elapsed, count: 1 });
        }
        d.decisions.length = Math.min(24, d.decisions.length);
      },
    };
  }
  function automate(s, i) {
    const ind = s.industry,
      d = ind.regions[i],
      office = ind.offices,
      policy = d.policies,
      log = decisions(s, d, i);
    const notes = log.note;
    for (const key of Object.keys(policy)) {
      if (!office[key]) notes(key, "off", "No officer hired.");
      else if (!policy[key]) notes(key, "off", "District policy paused.");
    }
    const active = (key) => office[key] && policy[key];
    if (active("dispatch")) {
      if (office.dispatch === 2) {
        if (!d.booked && book(s, i)) {
          notes(
            "dispatch",
            "acted",
            "Booked " + info(s, i).name + ".",
            "freight",
          );
        }
        const n = dispatch(s, i);
        if (n)
          notes(
            "dispatch",
            "acted",
            "Reserved " + n + " units for the buyer.",
            "freight",
          );
        else if (!freeFreight(d))
          notes(
            "dispatch",
            "wait",
            "Freight slots full. The next load waits for a vehicle.",
            "depot",
            "",
            "freight",
          );
        else
          notes(
            "dispatch",
            "idle",
            "No unshipped order goods ready at the depot.",
            "freight",
          );
      } else
        notes(
          "dispatch",
          "idle",
          "Farm pickups enabled. Level two dispatches buyer orders.",
          "freight",
        );
    }
    if (active("planning"))
      notes(
        "planning",
        "idle",
        "Current order requirements and line targets are covered.",
        "freight",
      );
    if (active("engineering"))
      notes(
        "engineering",
        "idle",
        "No operating line below 60% condition needs service.",
        "office",
      );
    const allocations = allocatedCoverage(s, i);
    const hasBuyers = allocations.length > 0;
    if (hasBuyers && office.planning === 2 && active("planning"))
      P.planQueues(s, i, allocations);
    const rows = combineCoverage(allocations),
      needs = demands(rows);
    for (const k of lines) {
      const p = d.plants[k];
      const required = Object.values(rows).filter(
        (row) =>
          Object.keys(row.batches).length &&
          row.recipe &&
          recipes[row.recipe].plant === k,
      );
      if (!p.level) {
        if (active("planning") && required.length)
          notes(
            "planning",
            "wait",
            "Build " +
              facilities[k].name +
              " for " +
              names[required[0].item] +
              ".",
            k,
          );
        continue;
      }
      if (active("engineering") && p.condition < 60 && !p.service) {
        const result = service(s, i, k);
        notes("engineering", p.service ? "acted" : "wait", result, k);
        if (active("planning"))
          notes(
            "planning",
            "wait",
            facilities[k].name + " is awaiting maintenance.",
            k,
            "",
            "line",
          );
        continue;
      }
      if (d.production.queues[k].length) {
        const head = d.production.queues[k][0],
          alreadyWorking = !!p.job;
        const started = P.runQueue(s, i, k, start);
        if (active("planning")) {
          const missing = Object.entries(recipes[head.recipe].input).find(
            ([item, n]) => d.stock[item] < n,
          )?.[0];
          if (started)
            notes(
              "planning",
              "acted",
              "Started the next " + recipes[head.recipe].name + " batch.",
              k,
            );
          else if (alreadyWorking || p.service)
            notes(
              "planning",
              "wait",
              facilities[k].name + " is finishing its current work.",
              k,
              "",
              "line",
            );
          else if (missing)
            notes(
              "planning",
              "wait",
              "Queued " +
                recipes[head.recipe].name +
                " is waiting for " +
                names[missing] +
                ".",
              "freight",
              missing,
              "item",
            );
          else
            notes(
              "planning",
              "wait",
              "Queued batch waiting for line capacity, assigned materials or cash.",
              k,
            );
        }
        continue;
      }
      if (!active("planning")) continue;
      if (p.job || p.service) {
        if (required.length)
          notes(
            "planning",
            "wait",
            facilities[k].name +
              (p.service
                ? " is being serviced."
                : " is finishing its current batch."),
            k,
            "",
            "line",
          );
        continue;
      }
      if (!p.auto) {
        if (required.length)
          notes(
            "planning",
            "wait",
            facilities[k].name + " automatic scheduling is paused.",
            k,
          );
        continue;
      }
      if (office.planning === 2 && hasBuyers) continue;
      if (d.stock[recipes[p.recipe].out] >= p.target) continue;
      const result = start(s, i, k);
      const missing = Object.entries(recipes[p.recipe].input).find(
        ([key, n]) => d.stock[key] < n,
      );
      notes(
        "planning",
        p.job ? "acted" : "wait",
        facilities[k].name + " · " + result,
        p.job || !missing ? k : "freight",
        !p.job && missing ? missing[0] : "",
        !p.job && missing ? "item" : "",
      );
    }
    if (active("dispatch") || active("supply")) {
      const purchaseList =
        d.production.procurement === "buy" ? [...raw, "flour"] : raw;
      const rank = new Map();
      for (const [priority, buyer] of allocations.entries()) {
        for (const row of Object.values(buyer.rows)) {
          if (row.shortage && !rank.has(row.item)) rank.set(row.item, priority);
        }
      }
      const wanted = purchaseList
        .map((k) => {
          let goal = hasBuyers && office.planning === 2 ? needs[k] || 0 : 0;
          if (office.planning < 2 || !hasBuyers) {
            for (const p of Object.values(d.plants)) {
              if (
                p.level &&
                p.recipe &&
                p.auto &&
                p.target > d.stock[recipes[p.recipe].out] &&
                recipes[p.recipe].input[k]
              )
                goal = Math.max(goal, 8 - d.stock[k] - stockInMotion(s, i, k));
            }
          }
          return [k, goal];
        })
        .filter(([, n]) => n > 0)
        .sort(
          (a, b) =>
            (rank.get(a[0]) ?? Infinity) - (rank.get(b[0]) ?? Infinity) ||
            b[1] - a[1],
        );
      if (active("supply"))
        notes(
          "supply",
          "idle",
          "Stock, incoming loads and running batches cover current replenishment requirements.",
          "freight",
        );
      for (const [k, n] of wanted) {
        let missing = n;
        if (
          active("dispatch") &&
          !(d.production.procurement === "buy" && k === "flour")
        ) {
          const stock = Math.max(0, (s.stock[k] || 0) - d.reserve);
          const qty = send(s, i, "farm", k, Math.min(n, stock));
          if (qty)
            notes(
              "dispatch",
              "acted",
              "Booked " + qty + " " + names[k] + " from the farm.",
              "freight",
              k,
            );
          else if (!stock)
            notes(
              "dispatch",
              "wait",
              names[k] +
                " pickup held by the " +
                d.reserve +
                "-unit farm safety stock.",
              "freight",
              k,
            );
          else
            notes(
              "dispatch",
              "wait",
              space(s, i)
                ? "Freight queue is full."
                : "Warehouse capacity is reserved.",
              "depot",
              "",
              space(s, i) ? "freight" : "",
            );
          missing -= qty;
        }
        if (
          missing > 0 &&
          active("supply") &&
          d.production.procurement !== "grow"
        ) {
          const price = supplier(s, i, k),
            available = Math.max(0, s.cash - d.cashFloor);
          const qty = send(
            s,
            i,
            "supplier",
            k,
            Math.min(missing, Math.floor(available / price)),
          );
          if (qty)
            notes(
              "supply",
              "acted",
              "Booked " + qty + " " + names[k] + " at $" + price + " each.",
              "freight",
              k,
            );
          else if (!freeFreight(d))
            notes(
              "supply",
              "wait",
              "Freight queue full for " + names[k] + ".",
              "depot",
              "",
              "freight",
            );
          else if (!space(s, i))
            notes(
              "supply",
              "wait",
              "No free warehouse space for " + names[k] + ".",
              "depot",
            );
          else
            notes(
              "supply",
              "wait",
              names[k] +
                " costs $" +
                price +
                " per unit. Purchasing keeps $" +
                d.cashFloor +
                " in cash.",
              "freight",
              k,
            );
        }
        if (
          missing > 0 &&
          active("supply") &&
          d.production.procurement === "grow"
        ) {
          notes(
            "supply",
            "wait",
            "Farm sourcing is waiting for " +
              names[k] +
              " above the farm reserve.",
            "freight",
            k,
            "item",
          );
        }
        if (!freeFreight(d)) break;
      }
    }
    if (active("sales")) {
      if (!freeFreight(d))
        notes(
          "sales",
          "wait",
          "Freight queue full for sales.",
          "depot",
          "",
          "freight",
        );
      else {
        notes(
          "sales",
          "idle",
          "Finished goods held for orders and the 12-unit buffer.",
          "freight",
        );
        for (const k of goods.filter(
          (k) => !raw.includes(k) && k !== "clover",
        )) {
          const protectedQty = Math.max(12, rows[k]?.stock || 0);
          const headroom = d.stock[k] - protectedQty;
          if (headroom < 4) continue;
          const n = send(s, i, "sale", k, headroom);
          if (n)
            notes(
              "sales",
              "acted",
              "Booked " +
                n +
                " " +
                names[k] +
                " for spot sale, retaining " +
                protectedQty +
                ".",
              "freight",
              k,
            );
          break;
        }
      }
    }
    log.finish();
  }
  function tick(s, dt) {
    const ind = init(s);
    bill(s);
    for (const { i, t, after } of Y.advance(ind.regions, dt))
      arrive(s, i, t, s.elapsed - dt + after);
    for (const [i, d] of ind.regions.entries()) {
      if (!d.owned) continue;
      spoil(s, d, i);
      for (const k of lines) {
        const p = d.plants[k];
        if (p.service > 0) {
          p.service = Math.max(0, p.service - dt);
          if (!p.service) p.condition = 100;
          continue;
        }
        if (!p.job) continue;
        const r = recipes[p.job.recipe];
        p.busy += dt * powerFactor(s, d, k);
        p.job.progress += dt * batchRate(s, i, k);
        if (p.job.progress >= 1) {
          const n = batchQty(p);
          K.produce(s, i, r.out, n, p.job.costBasis || 0);
          d.stock[r.out] += n;
          p.produced += n;
          d.output += n;
          d.batches++;
          p.condition = Math.max(30, p.condition - 3);
          p.job = null;
          event(s, d, r.name + " finished · " + n + " units.");
        }
      }
      d.clock += dt;
      if (d.clock >= 2) {
        d.clock %= 2;
        automate(s, i);
      }
      if (s.elapsed - d.sampleAt >= 5) {
        d.history.push({
          out: d.output - d.sampleOutput,
          ship: d.shipped - d.sampleShip,
        });
        if (d.history.length > 12) d.history.shift();
        d.sampleOutput = d.output;
        d.sampleShip = d.shipped;
        d.sampleAt = s.elapsed;
      }
    }
    if (
      !ind.champion &&
      ind.regions.every((d) => d.owned && d.orders >= 2) &&
      ind.freightOrders >= 12
    ) {
      ind.champion = true;
      event(
        s,
        null,
        "National distributor charter earned. New wholesale orders continue.",
      );
    }
  }
  function action(s, i, verb, k = "", value = "") {
    const ind = init(s),
      d = ind.regions[i];
    if (!d) return "Choose a district.";
    if (verb === "commission") return commission(s, i);
    if (verb === "floor") return floor(s);
    if (verb === "office") return purchaseOffice(s, k);
    if (verb === "borrow" || verb === "repay")
      return capital(s, verb === "repay");
    if (!d.owned) return "Commission the district to start operations.";
    const managed = P.action(s, i, verb, k, value);
    if (managed !== null) {
      if (
        ["acceptOffer", "procurement", "orderPriority"].includes(verb) &&
        ind.offices.planning === 2 &&
        d.policies.planning
      )
        P.planQueues(s, i, allocatedCoverage(s, i));
      return managed;
    }
    if (verb === "yardUpgrade")
      return Y.upgrade(ind.regions, i, k, s.cash, (price, label) =>
        cost(s, price, label, "capital"),
      );
    if (verb === "dispatchOrder") {
      const n = dispatch(s, i, Number(k));
      return n
        ? n + " units booked for this buyer."
        : "No requested stock or available freight slots.";
    }
    if (verb === "build") return build(s, i, k);
    if (verb === "grower") return lockRates(s, i);
    if (verb === "outlet" && Object.hasOwn(outlets, value)) {
      d.outlet = value;
      return "Next buyer market: " + outlets[value].name + ".";
    }
    if (verb === "cold") return refrigerate(s, i);
    if (verb === "start") {
      if (d.production.queues[k]?.length)
        return P.runQueue(s, i, k, start)
          ? "Started the next queued batch."
          : "Queued batch waiting for its line, materials or cash.";
      return start(s, i, k);
    }
    if (verb === "service") return service(s, i, k);
    if (verb === "book") {
      if (d.booked) return "The regular freight order is already booked.";
      return book(s, i)
        ? "Freight order booked."
        : "Three buyers are already booked.";
    }
    if (verb === "dispatch") {
      const n = dispatch(s, i);
      return n
        ? n + " units booked for delivery."
        : "No requested stock or available freight slots.";
    }
    if (verb === "recipe" && recipes[value]?.plant === k) {
      d.plants[k].recipe = value;
      return "Recipe set for the next batch.";
    }
    if (verb === "auto" && lines.includes(k)) {
      d.plants[k].auto = !d.plants[k].auto;
      return (
        "Automatic scheduling " + (d.plants[k].auto ? "enabled." : "paused.")
      );
    }
    if (verb === "target" && lines.includes(k)) {
      d.plants[k].target = [4, 8, 12, 24, 36].includes(+value) ? +value : 12;
      return "Finished stock target updated.";
    }
    if (
      verb === "cashFloor" &&
      [0, 50, 100, 250, 500, 1000].includes(Number(value))
    ) {
      d.cashFloor = Number(value);
      return "Purchasing cash floor updated.";
    }
    if (verb === "reserve") {
      d.reserve = [0, 4, 8, 12, 20].includes(+value) ? +value : 4;
      return "Farm safety stock updated.";
    }
    if (verb === "priority" && ["balanced", ...lines].includes(value)) {
      d.priority = value;
      return "Power allocation updated.";
    }
    if (verb === "policy" && Object.hasOwn(d.policies, k)) {
      d.policies[k] = !d.policies[k];
      return (
        "Department automation " + (d.policies[k] ? "enabled." : "paused.")
      );
    }
    if (["farm", "supplier", "sale", "transfer"].includes(verb)) {
      const qty =
        verb === "transfer" ? loadSize(d) : Number(value) || loadSize(d);
      const n = send(
        s,
        i,
        verb,
        k,
        qty,
        verb === "transfer" ? Number(value) : -1,
      );
      return n
        ? "Booked " + n + " " + names[k] + " for freight."
        : "No load available. Check stock, cash, freight slots and destination capacity.";
    }
    return "Choose a district action.";
  }
  function established() {
    const s = S.fresh(),
      ind = init(s);
    s.completed = 3;
    s.contract = { index: 3, started: 0, delivered: {}, accepted: true };
    s.harvested = 120;
    Object.assign(s.levels, {
      field: 3,
      barn: 3,
      mill: 1,
      dairy: 3,
      coop: 3,
      market: 2,
    });
    Object.assign(s.stock, {
      wheat: 22,
      corn: 8,
      milk: 20,
      eggs: 12,
      clover: 12,
    });
    S.crew.migrate(s, true);
    S.crew.sync(s);
    ind.headquarters = 3;
    ind.capital = 3200;
    s.cash = 3200;
    const d = ind.regions[0];
    d.owned = true;
    Object.assign(ind.offices, {
      supply: 1,
      planning: 2,
      dispatch: 2,
      engineering: 1,
      sales: 1,
      finance: 1,
    });
    for (const k in d.plants) d.plants[k].level = k === "depot" ? 2 : 1;
    d.plants.power.level = 2;
    d.cold = 1;
    Object.assign(d.stock, {
      wheat: 12,
      milk: 10,
      eggs: 6,
      flour: 4,
      butter: 2,
    });
    d.orders = 1;
    ind.freightOrders = 1;
    book(s, 0);
    d.depotDay = 1;
    event(
      s,
      d,
      "First cooperative shift opened. Head office is scheduling the breakfast delivery.",
    );
    S.orders.init(s);
    K.open(s, true);
    return s;
  }
  // Hand over an operating business with an actual first shift in the reports.
  function openShift() {
    const farm = established();
    for (let step = 0; step < 240; step++) {
      S.tick(farm, 0.25);
      tick(farm, 0.25);
    }
    return farm;
  }
  function verify(ind) {
    const integer = (n, max = 1e9) => Number.isInteger(n) && n >= 0 && n <= max,
      number = (n) =>
        Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER;
    const record = (o, keys, check) =>
      o &&
      typeof o === "object" &&
      !Array.isArray(o) &&
      keys.every((k) => Object.hasOwn(o, k) && check(o[k], k)) &&
      Object.keys(o).every((k) => keys.includes(k));
    const log = (l) =>
      Array.isArray(l) &&
      l.length <= 18 &&
      l.every(
        (e) =>
          e && number(e.at) && typeof e.msg === "string" && e.msg.length < 512,
      );
    if (
      !ind ||
      ind.version !== 1 ||
      !integer(ind.headquarters, 5) ||
      !ind.headquarters ||
      !Array.isArray(ind.regions) ||
      ind.regions.length !== 3 ||
      !record(ind.offices, Object.keys(offices), (l) => integer(l, 2)) ||
      ![ind.debt, ind.capital, ind.freightOrders, ind.lastInterestDay].every(
        number,
      ) ||
      typeof ind.champion !== "boolean" ||
      !log(ind.log)
    )
      return false;
    return (
      Y.verify(ind.regions) &&
      ind.regions.every(
        (d, i) =>
          d &&
          typeof d.owned === "boolean" &&
          typeof d.booked === "boolean" &&
          d.stock &&
          typeof d.stock === "object" &&
          !Array.isArray(d.stock) &&
          Object.entries(d.stock).every(
            ([k, v]) => goods.includes(k) && integer(v),
          ) &&
          (d.outlet === undefined || Object.hasOwn(outlets, d.outlet)) &&
          (d.bookedOutlet === undefined ||
            Object.hasOwn(outlets, d.bookedOutlet)) &&
          (d.outletFills === undefined ||
            (record(d.outletFills, specialtyOutlets, (n) => integer(n)) &&
              sum(d.outletFills) <= d.orders)) &&
          record(
            d.plants,
            Object.keys(facilities),
            (p, k) =>
              p &&
              integer(p.level, 4) &&
              (lines.includes(k)
                ? recipes[p.recipe]?.plant === k
                : p.recipe === null) &&
              typeof p.auto === "boolean" &&
              [p.condition, p.target, p.service, p.produced, p.busy].every(
                number,
              ) &&
              (!p.job ||
                (recipes[p.job.recipe]?.plant === k &&
                  integer(p.job.runs, 4) &&
                  p.job.runs > 0 &&
                  (p.job.costBasis === undefined || number(p.job.costBasis)) &&
                  number(p.job.progress))),
          ) &&
          (d.cashFloor === undefined ||
            [0, 50, 100, 250, 500, 1000].includes(d.cashFloor)) &&
          (d.decisions === undefined ||
            (Array.isArray(d.decisions) &&
              d.decisions.length <= 24 &&
              d.decisions.every(
                (e) =>
                  e &&
                  Object.hasOwn(d.policies || {}, e.policy) &&
                  Object.hasOwn(outcomePriority, e.kind) &&
                  ["freight", "office", ...Object.keys(facilities)].includes(
                    e.target,
                  ) &&
                  (e.good === "" || goods.includes(e.good)) &&
                  typeof e.msg === "string" &&
                  e.msg.length <= 360 &&
                  (e.eta === undefined ||
                    (e.eta &&
                      number(e.eta.at) &&
                      typeof e.eta.label === "string" &&
                      e.eta.label.length < 80)) &&
                  number(e.at) &&
                  integer(e.count, 99999) &&
                  e.count > 0,
              ))) &&
          integer(d.cold, 4) &&
          ["balanced", ...lines].includes(d.priority) &&
          [
            d.orders,
            d.started,
            d.shipped,
            d.spoiled,
            d.output,
            d.batches,
            d.sampleAt,
            d.sampleOutput,
            d.sampleShip,
            d.clock,
            d.reserve,
            d.depotDay,
          ].every(number) &&
          d.grower &&
          integer(d.grower.until) &&
          d.grower.prices &&
          Object.entries(d.grower.prices).every(
            ([k, v]) => raw.includes(k) && integer(v, 1000),
          ) &&
          record(
            d.policies,
            ["supply", "planning", "dispatch", "engineering", "sales"],
            (v) => typeof v === "boolean",
          ) &&
          d.delivered &&
          Object.entries(d.delivered).every(
            ([k, v]) => goods.includes(k) && integer(v),
          ) &&
          log(d.board) &&
          Array.isArray(d.history) &&
          d.history.length <= 12 &&
          d.history.every((h) => h && number(h.out) && number(h.ship)) &&
          Array.isArray(d.freight) &&
          d.freight.length <= 12 &&
          d.freight.every(
            (t) =>
              t &&
              ["farm", "supplier", "sale", "contract", "transfer"].includes(
                t.kind,
              ) &&
              goods.includes(t.item) &&
              integer(t.qty, 20) &&
              t.qty > 0 &&
              [-1, 0, 1, 2].includes(t.to) &&
              (t.costBasis === undefined || number(t.costBasis)) &&
              number(t.unit) &&
              number(t.duration) &&
              t.duration > 0 &&
              number(t.time) &&
              typeof t.active === "boolean",
          ) &&
          P.verify(d, api, i),
      )
    );
  }
  const api = {
    production: P,
    yard: Y,
    regions,
    goods,
    raw,
    names,
    recipes,
    facilities,
    lines,
    offices,
    outlets,
    recipeCost,
    fresh,
    init,
    established,
    openShift,
    verify,
    info,
    buyerTerms,
    need,
    space,
    capacity,
    demand,
    capacityPower,
    powerFactor,
    coldCapacity,
    loadSize,
    fleet,
    quote,
    railheadEligible,
    plan,
    coverage,
    nextMaterial,
    supplier,
    gross,
    desks,
    replacement,
    action,
    tick,
  };
  root.FactorySim = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
