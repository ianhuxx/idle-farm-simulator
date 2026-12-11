/* Weighted-average inventory and a cash/accrual ledger shared by both maps. */
(function (root) {
  "use strict";
  const sites = ["farm", "0", "1", "2"];
  // Both simulators register their catalogues after this module is loaded.
  const productKeys = () => [
    ...new Set([
      ...Object.keys(root.FarmSim?.items || {}),
      ...(root.FactorySim?.goods || []),
    ]),
  ];
  const channels = ["spot", "buyer", "contract"];
  const cashKinds = [
    "sales",
    "materials",
    "conversion",
    "capital",
    "land",
    "expense",
    "interest",
    "finance",
  ];
  const dayLength = 180,
    keepShifts = 14,
    keepReceipts = 24;
  const usefulLife = 28 * dayLength;
  const dayOf = (seconds) => 1 + Math.floor(seconds / dayLength);
  const emptyFlows = () => Object.fromEntries(cashKinds.map((k) => [k, 0]));
  const emptyShift = (day) => ({
    day,
    flows: emptyFlows(),
    revenue: 0,
    cogs: 0,
    loss: 0,
    unpaidInterest: 0,
  });
  const sum = (items, get) =>
    items.reduce((total, item) => total + get(item), 0);
  const bySite = () => Object.fromEntries(sites.map((id) => [id, {}]));
  const nonnegative = (n) =>
    Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER;
  const checkedBasis = (v) => v === undefined || nonnegative(v);
  const pair = () => ({ qty: 0, basis: 0 });
  function add(container, key, qty, basis) {
    if (!qty) return;
    const cell = container[key] || (container[key] = pair());
    cell.qty += qty;
    cell.basis += basis;
  }
  function physicalStock(s) {
    const count = bySite(),
      products = new Set(productKeys());
    function tally(site, key, qty) {
      if (qty > 0 && products.has(key))
        count[site][key] = (count[site][key] || 0) + qty;
    }
    const tallyAll = (site, stock) =>
      Object.entries(stock || {}).forEach(([key, qty]) =>
        tally(site, key, qty),
      );
    tallyAll("farm", s.stock);
    for (const queued of Object.values(s.queued || {}))
      tallyAll("farm", queued);
    for (const w of s.crew?.workers || []) tally("farm", w.item, w.cargo);
    for (const t of s.trips || [])
      if (t.purpose === "pickup") tally("farm", t.item, t.qty);
    const species = root.FarmSim?.husbandry?.species;
    for (const [yard, animal] of Object.entries(s.animals || {})) {
      const product =
        species?.[yard]?.item || { dairy: "milk", coop: "eggs" }[yard];
      tally("farm", product, animal.ready);
    }
    (s.industry?.regions || []).forEach((d, i) => tallyAll(i, d.stock));
    return count;
  }
  // The farm has one county contract. A district can have multiple buyers
  // receiving the same product at different historical costs.
  const bookingKey = (site, id) => site + ":" + id;
  function deliveryOrders(d) {
    if (!d?.production) return [];
    const rows = [...d.production.bookings];
    if (d.booked && d.production.primaryId)
      rows.push({ id: d.production.primaryId, delivered: d.delivered });
    return rows;
  }
  function migrateBookingCosts(s) {
    const a = s.costing;
    if (
      !a ||
      a.bookingPending !== undefined ||
      !s.industry?.regions.some((d) => d.production)
    )
      return;
    a.bookingPending = {};
    for (const [i, d] of s.industry.regions.entries()) {
      const id = d.production?.primaryId;
      if (d.booked && id && a.pending[i] && Object.keys(a.pending[i]).length) {
        a.bookingPending[bookingKey(i, id)] = a.pending[i];
        a.pending[i] = {};
      }
    }
  }
  function open(s, restart = false) {
    if (s.costing && !restart) {
      // Older ledgers already track lifetime sales, but have no production history.
      if (s.costing.enterprise === undefined)
        s.costing.enterprise = { from: s.elapsed, rows: {} };
      migrateBookingCosts(s);
      return s.costing;
    }
    const balances = physicalStock(s),
      stock = bySite(),
      pending = bySite();
    for (const id of sites)
      for (const [item, qty] of Object.entries(balances[id]))
        add(stock[id], item, qty, 0);
    function openingDeliveries(site, delivered) {
      for (const [key, qty] of Object.entries(delivered || {}))
        add(pending[site], key, qty, 0);
    }
    openingDeliveries("farm", s.contract?.delivered);
    const bookingPending = {};
    (s.industry?.regions || []).forEach((d, i) => {
      if (!d.production) return openingDeliveries(i, d.delivered);
      for (const order of deliveryOrders(d)) {
        const lots = {};
        for (const [key, qty] of Object.entries(order.delivered))
          add(lots, key, qty, 0);
        if (Object.keys(lots).length)
          bookingPending[bookingKey(i, order.id)] = lots;
      }
    });
    s.costing = {
      version: 1,
      openedAt: s.elapsed,
      openingCash: s.cash,
      stock,
      pending,
      ...(s.industry?.regions.some((d) => d.production)
        ? { bookingPending }
        : {}),
      flows: emptyFlows(),
      assets: [],
      shifts: [],
      settlements: [],
      sold: {},
      enterprise: { from: s.elapsed, rows: {} },
      transferred: {},
      loss: 0,
      unpaidInterest: 0,
    };
    return s.costing;
  }
  function shift(s) {
    const a = open(s),
      day = dayOf(s.elapsed);
    let last = a.shifts[a.shifts.length - 1];
    if (last?.day === day) return last;
    a.shifts = a.shifts.filter((row) => row.day > day - keepShifts);
    last = emptyShift(day);
    a.shifts.push(last);
    return last;
  }
  function cash(s, amount, kind = "expense", label = "") {
    const a = open(s);
    a.flows[kind] += amount;
    shift(s).flows[kind] += amount;
    if (kind === "capital" && amount < 0) {
      a.assets.push({ name: label, paid: -amount, at: s.elapsed });
    }
  }
  function put(s, site, item, qty, basis) {
    add(open(s).stock[site], item, qty, basis);
  }
  function enterpriseProduct(accounts, item) {
    const rows = accounts.enterprise.rows;
    return (
      rows[item] ||
      (rows[item] = {
        output: 0,
        outputBasis: 0,
        sold: 0,
        revenue: 0,
        cogs: 0,
        outlets: {},
      })
    );
  }
  function produce(s, site, item, qty, basis) {
    put(s, site, item, qty, basis);
    const row = enterpriseProduct(open(s), item);
    row.output += qty;
    row.outputBasis += basis;
  }
  function take(s, site, item, qty) {
    const store = open(s).stock[site],
      cell = store[item];
    if (!qty || !cell) return 0;
    const used = Math.min(qty, cell.qty),
      basis = cell.basis * (used / cell.qty);
    cell.qty -= used;
    cell.basis = Math.max(0, cell.basis - basis);
    if (cell.qty === 0) delete store[item];
    return basis;
  }
  function loss(s, basis) {
    open(s).loss += basis;
    shift(s).loss += basis;
  }
  function waste(s, site, item, qty) {
    loss(s, take(s, site, item, qty));
  }
  function accrue(s, amount) {
    open(s).unpaidInterest += amount;
    shift(s).unpaidInterest += amount;
  }
  function transfer(s, item, qty, basis) {
    add(open(s).transferred, item, qty, basis);
  }
  function sale(s, site, item, qty, basis, revenue, channel = "spot") {
    const sold = open(s).sold;
    const row =
      sold[item] ||
      (sold[item] = {
        spotQty: 0,
        spotRevenue: 0,
        buyerQty: 0,
        buyerRevenue: 0,
        contractQty: 0,
        contractRevenue: 0,
        basis: 0,
      });
    const quantityKey = channel + "Qty",
      revenueKey = channel + "Revenue";
    row[quantityKey] = (row[quantityKey] || 0) + qty;
    row[revenueKey] = (row[revenueKey] || 0) + revenue;
    row.basis += basis;
    const enterprise = enterpriseProduct(open(s), item);
    enterprise.sold += qty;
    enterprise.revenue += revenue;
    enterprise.cogs += basis;
    const outlet =
      enterprise.outlets[channel] ||
      (enterprise.outlets[channel] = { qty: 0, revenue: 0, cogs: 0 });
    outlet.qty += qty;
    outlet.revenue += revenue;
    outlet.cogs += basis;
    const current = shift(s);
    current.revenue += revenue;
    current.cogs += basis;
  }
  function deliver(s, site, item, qty, basis, bookingId) {
    const a = open(s);
    if (bookingId == null) return add(a.pending[site], item, qty, basis);
    const key = bookingKey(site, bookingId);
    a.bookingPending ??= {};
    add((a.bookingPending[key] ??= {}), item, qty, basis);
  }
  function settle(s, site, reward, prices, bookingId, deliveredAt = s.elapsed) {
    const a = open(s);
    const key = bookingKey(site, bookingId);
    const lots = bookingId == null ? a.pending[site] : a.bookingPending?.[key];
    if (!lots || !Object.keys(lots).length) return;
    const delivered = Object.entries(lots);
    // Assign bundle consideration in proportion to each product's standalone quote.
    const weights = delivered.map(([item, c]) => c.qty * (prices[item] || 1));
    const totalWeight = sum(weights, (w) => w);
    let remaining = reward;
    delivered.forEach(([item, c], i) => {
      const amount =
        i === delivered.length - 1
          ? remaining
          : (reward * weights[i]) / totalWeight;
      sale(s, site, item, c.qty, c.basis, amount, "contract");
      remaining -= amount;
    });
    const farm = site === "farm",
      serial = (farm ? s.contract.index : s.industry.regions[site].orders) + 1;
    const id =
      (farm ? "F-" : "R" + (Number(site) + 1) + "-") +
      String(serial).padStart(4, "0");
    const sideOrder =
      !farm && bookingId != null
        ? s.industry.regions[site].production?.bookings.find(
            (b) => b.id === bookingId,
          )
        : null;
    const label =
      sideOrder?.name ||
      (farm ? root.FarmSim?.order(s) : root.FactorySim?.info(s, site))?.name ||
      id;
    const cogs = sum(delivered, (entry) => entry[1].basis);
    const receipt = {
      id,
      label,
      ...(bookingId == null ? {} : { bookingId }),
      at: deliveredAt,
      revenue: reward,
      cogs,
      contribution: reward - cogs,
    };
    // A district can finish a load partway through a step in which the farm
    // has already recorded another payment. Keep the shared ledger in time order.
    a.settlements.unshift(receipt);
    a.settlements.sort((left, right) => right.at - left.at);
    if (a.settlements.length > keepReceipts)
      a.settlements.length = keepReceipts;
    if (bookingId == null) a.pending[site] = {};
    else delete a.bookingPending[key];
    return receipt;
  }
  function depreciated(asset, at) {
    return asset.paid * Math.min(1, Math.max(0, (at - asset.at) / usefulLife));
  }
  function recentShifts(s, a) {
    const now = dayOf(s.elapsed),
      earliest = Math.max(dayOf(a.openedAt), now - keepShifts + 1),
      rows = [];
    for (let day = now; day >= earliest; day--) {
      const source = a.shifts.find((r) => r.day === day) || emptyShift(day),
        f = source.flows;
      const start = Math.max(a.openedAt, (day - 1) * dayLength),
        end = Math.min(s.elapsed, day * dayLength);
      const depreciation = sum(
        a.assets,
        (asset) => depreciated(asset, end) - depreciated(asset, start),
      );
      const operatingCash =
        f.sales + f.materials + f.conversion + f.expense + f.interest;
      const investingCash = f.capital + f.land,
        cashChange = operatingCash + investingCash + f.finance;
      const profit =
        source.revenue -
        source.cogs -
        source.loss +
        f.expense +
        f.interest -
        source.unpaidInterest -
        depreciation;
      rows.push({
        ...source,
        flows: { ...f },
        depreciation,
        operatingCash,
        investingCash,
        financingCash: f.finance,
        cashChange,
        profit,
      });
    }
    return rows;
  }
  function report(s) {
    const a = open(s),
      f = a.flows;
    const saleRows = Object.entries(a.sold).map(([key, v]) => ({
      key,
      ...v,
      buyerQty: v.buyerQty || 0,
      buyerRevenue: v.buyerRevenue || 0,
      revenue: v.spotRevenue + (v.buyerRevenue || 0) + v.contractRevenue,
      qty: v.spotQty + (v.buyerQty || 0) + v.contractQty,
      contribution:
        v.spotRevenue + (v.buyerRevenue || 0) + v.contractRevenue - v.basis,
    }));
    const stock = sites.flatMap((site) =>
      Object.entries(a.stock[site]).map(([key, v]) => ({ site, key, ...v })),
    );
    const enterprises = Object.entries(a.enterprise.rows).map(([key, v]) => ({
      key,
      ...v,
      unitsHeld: sum(
        stock.filter((lot) => lot.key === key),
        (lot) => lot.qty,
      ),
      productionUnitCost: v.output ? v.outputBasis / v.output : null,
      contribution: v.revenue - v.cogs,
      marginPerSoldUnit: v.sold ? (v.revenue - v.cogs) / v.sold : null,
    }));
    const cogs = sum(saleRows, (row) => row.basis),
      revenue = sum(saleRows, (row) => row.revenue);
    const depreciation = sum(a.assets, (asset) =>
      depreciated(asset, s.elapsed),
    );
    const freight =
      sum([...(s.waiting || []), ...(s.trips || [])], (t) =>
        ["sale", "contract"].includes(t.purpose)
          ? t.qty * (t.costUnit || 0)
          : 0,
      ) +
      sum(s.industry?.regions || [], (d) =>
        sum(d.freight, (t) => t.costBasis || 0),
      );
    const dressingReserved = sum(
      s.crew?.plots || [],
      (p) =>
        Object.values(p.order?.doses || {}).filter((v) => v === "fertilizer")
          .length,
    );
    const doseCost = root.FarmAgriculture?.fertilizerUnitCost || 0;
    const fertilizerBasis = (s.agronomy?.fertilizerDoses || 0) * doseCost;
    const wip =
      dressingReserved * doseCost +
      sum(s.crew?.plots || [], (p) => sum(p.tiles, (t) => t.costBasis || 0)) +
      (s.mill?.active ? s.mill.costBasis || 0 : 0) +
      sum(Object.values(s.animals || {}), (a) => a.feedBasis || 0) +
      sum(s.industry?.regions || [], (d) =>
        sum(Object.values(d.plants), (p) => p.job?.costBasis || 0),
      );
    const deliveredBasis = sum(
      [...Object.values(a.pending), ...Object.values(a.bookingPending || {})],
      (lots) => sum(Object.values(lots), (v) => v.basis),
    );
    const contribution = revenue - cogs,
      operating = contribution + f.expense - depreciation - a.loss;
    const cashChange = sum(Object.values(f), (n) => n);
    return {
      saleRows,
      enterprises,
      outletRows: enterprises.flatMap((v) =>
        Object.entries(v.outlets).map(([channel, outlet]) => ({
          key: v.key,
          channel,
          ...outlet,
          contribution: outlet.revenue - outlet.cogs,
        })),
      ),
      enterprisesSince: a.enterprise.from,
      stock,
      revenue,
      cogs,
      contribution,
      operating,
      shifts: recentShifts(s, a),
      settlements: a.settlements.map((v) => ({ ...v })),
      profit: operating + f.interest - a.unpaidInterest,
      depreciation,
      assetBook: -f.capital - depreciation - f.land,
      fertilizerBasis,
      stockBasis: sum(stock, (r) => r.basis) + fertilizerBasis,
      wip,
      freight,
      deliveredBasis,
      cashChange,
      openingCash: a.openingCash,
      openedAt: a.openedAt,
      flows: { ...f },
      loss: a.loss,
      unpaidInterest: a.unpaidInterest,
      transferredQty: sum(Object.values(a.transferred), (t) => t.qty),
      transferredBasis: sum(Object.values(a.transferred), (t) => t.basis),
    };
  }
  const dict = (o) => o && typeof o === "object" && !Array.isArray(o);
  const keysAre = (o, keys) =>
    dict(o) && Object.keys(o).every((key) => keys.includes(key));
  const close = (a, b) =>
    Math.abs(a - b) <= 1e-5 * Math.max(1, Math.abs(a) / 1e6, Math.abs(b) / 1e6);
  function verify(s) {
    if (s.agronomy !== undefined && !root.FarmAgriculture.verifyInputs(s))
      return false;
    const a = s.costing,
      products = productKeys();
    const regions = s.industry?.regions || [];
    const externalBasis = [
      ...(s.trips || []).concat(s.waiting || []).map((t) => t.costUnit),
      ...regions.flatMap((d) => (d.freight || []).map((t) => t.costBasis)),
      s.mill?.costBasis,
      ...Object.values(s.animals || {}).map((animal) => animal.feedBasis),
      ...(s.crew?.plots || []).flatMap((p) => p.tiles.map((t) => t.costBasis)),
      ...regions.flatMap((d) =>
        Object.values(d.plants).map((p) => p.job?.costBasis),
      ),
    ];
    if (!externalBasis.every(checkedBasis)) return false;
    if (a === undefined)
      return !s.agronomy?.fertilizerDoses && externalBasis.every((v) => !v);
    const pairs = (o) =>
      keysAre(o, products) &&
      Object.values(o).every(
        (p) =>
          dict(p) &&
          Number.isSafeInteger(p.qty) &&
          p.qty >= 0 &&
          nonnegative(p.basis) &&
          (p.qty > 0 || p.basis === 0),
      );
    const sitesOf = (o) => keysAre(o, sites) && sites.every((k) => pairs(o[k]));
    if (
      !dict(a) ||
      a.version !== 1 ||
      !nonnegative(a.openedAt) ||
      a.openedAt > s.elapsed ||
      ![a.openingCash, a.loss, a.unpaidInterest].every(nonnegative) ||
      !sitesOf(a.stock) ||
      !sitesOf(a.pending) ||
      !keysAre(a.flows, cashKinds) ||
      !cashKinds.every(
        (k) =>
          Number.isFinite(a.flows[k]) &&
          Math.abs(a.flows[k]) <= Number.MAX_SAFE_INTEGER,
      ) ||
      !pairs(a.transferred) ||
      !Array.isArray(a.assets) ||
      a.assets.length > 4096 ||
      !a.assets.every(
        (t) =>
          dict(t) &&
          typeof t.name === "string" &&
          t.name.length < 512 &&
          nonnegative(t.paid) &&
          t.paid > 0 &&
          nonnegative(t.at) &&
          t.at >= a.openedAt &&
          t.at <= s.elapsed,
      ) ||
      !keysAre(a.sold, products) ||
      !Object.values(a.sold).every(
        (v) =>
          dict(v) &&
          (v.buyerQty === undefined ||
            (Number.isSafeInteger(v.buyerQty) && v.buyerQty >= 0)) &&
          (v.buyerRevenue === undefined || nonnegative(v.buyerRevenue)) &&
          ["spotQty", "contractQty"].every(
            (k) => Number.isSafeInteger(v[k]) && v[k] >= 0,
          ) &&
          ["spotRevenue", "contractRevenue", "basis"].every((k) =>
            nonnegative(v[k]),
          ),
      )
    )
      return false;
    migrateBookingCosts(s);
    const bookingLots = a.bookingPending;
    const expected = new Map(
      regions.flatMap((d, i) =>
        deliveryOrders(d).map((order) => [
          bookingKey(i, order.id),
          order.delivered,
        ]),
      ),
    );
    if (
      bookingLots !== undefined &&
      (!dict(bookingLots) ||
        !Object.entries(bookingLots).every(
          ([id, lots]) => expected.has(id) && pairs(lots),
        ))
    )
      return false;
    for (const [id, delivered] of expected) {
      if (
        !products.every(
          (k) => (bookingLots?.[id]?.[k]?.qty || 0) === (delivered[k] || 0),
        )
      )
        return false;
    }
    if (a.enterprise !== undefined) {
      const e = a.enterprise;
      if (
        !dict(e) ||
        !nonnegative(e.from) ||
        e.from < a.openedAt ||
        e.from > s.elapsed ||
        !keysAre(e.rows, products) ||
        !Object.entries(e.rows).every(([item, v]) => {
          const sales = a.sold[item];
          if (!dict(v) || !keysAre(v.outlets, channels)) return false;
          const outlets = Object.values(v.outlets);
          if (
            !outlets.every(
              (o) =>
                dict(o) &&
                Number.isSafeInteger(o.qty) &&
                o.qty > 0 &&
                nonnegative(o.revenue) &&
                nonnegative(o.cogs),
            ) ||
            !close(
              sum(outlets, (o) => o.qty),
              v.sold,
            ) ||
            !close(
              sum(outlets, (o) => o.revenue),
              v.revenue,
            ) ||
            !close(
              sum(outlets, (o) => o.cogs),
              v.cogs,
            )
          )
            return false;
          return (
            dict(v) &&
            [v.output, v.sold].every(
              (n) => Number.isSafeInteger(n) && n >= 0,
            ) &&
            [v.outputBasis, v.revenue, v.cogs].every(nonnegative) &&
            (v.output > 0 || v.outputBasis === 0) &&
            v.sold <=
              (sales
                ? sales.spotQty + (sales.buyerQty || 0) + sales.contractQty
                : 0) &&
            (v.sold > 0 || (v.revenue === 0 && v.cogs === 0)) &&
            v.revenue <=
              (sales
                ? sales.spotRevenue +
                  (sales.buyerRevenue || 0) +
                  sales.contractRevenue
                : 0) +
                1e-5 &&
            v.cogs <= (sales?.basis || 0) + 1e-5
          );
        })
      )
        return false;
    }
    const validFlows = (flow) =>
      keysAre(flow, cashKinds) &&
      cashKinds.every(
        (k) =>
          Number.isFinite(flow[k]) &&
          Math.abs(flow[k]) <= Number.MAX_SAFE_INTEGER,
      );
    const signed = (n) =>
      Number.isFinite(n) && Math.abs(n) <= Number.MAX_SAFE_INTEGER;
    if (
      !Array.isArray(a.shifts) ||
      a.shifts.length > keepShifts ||
      !a.shifts.every(
        (row, i) =>
          dict(row) &&
          Number.isInteger(row.day) &&
          row.day >= dayOf(a.openedAt) &&
          row.day <= dayOf(s.elapsed) &&
          (!i || row.day > a.shifts[i - 1].day) &&
          validFlows(row.flows) &&
          close(row.revenue, row.flows.sales) &&
          [row.revenue, row.cogs, row.loss, row.unpaidInterest].every(
            nonnegative,
          ),
      ) ||
      !Array.isArray(a.settlements) ||
      a.settlements.length > keepReceipts ||
      !a.settlements.every(
        (row, i) =>
          dict(row) &&
          typeof row.id === "string" &&
          /^(F|R[123])-\d{4,16}$/.test(row.id) &&
          typeof row.label === "string" &&
          row.label.length <= 180 &&
          nonnegative(row.at) &&
          row.at >= a.openedAt &&
          row.at <= s.elapsed &&
          (!i || row.at <= a.settlements[i - 1].at) &&
          [row.revenue, row.cogs].every(nonnegative) &&
          signed(row.contribution) &&
          close(row.revenue - row.cogs, row.contribution),
      )
    )
      return false;
    if (new Set(a.settlements.map((v) => v.id)).size !== a.settlements.length)
      return false;
    if (
      dayOf(s.elapsed) - dayOf(a.openedAt) < keepShifts &&
      !cashKinds.every((k) =>
        close(
          sum(a.shifts, (row) => row.flows[k]),
          a.flows[k],
        ),
      )
    )
      return false;
    const physical = physicalStock(s);
    if (
      !sites.every((i) =>
        products.every(
          (k) => (a.stock[i][k]?.qty || 0) === (physical[i][k] || 0),
        ),
      )
    )
      return false;
    if (
      !sites.every((i) =>
        products.every(
          (k) =>
            (a.pending[i][k]?.qty || 0) ===
            ((i === "farm"
              ? s.contract
              : regions[i]?.production
                ? null
                : regions[i]
            )?.delivered?.[k] || 0),
        ),
      )
    )
      return false;
    if (
      a.flows.sales < 0 ||
      [
        "materials",
        "conversion",
        "capital",
        "land",
        "expense",
        "interest",
      ].some((k) => a.flows[k] > 0)
    )
      return false;
    const r = report(s);
    const carried = r.stockBasis + r.wip + r.freight + r.deliveredBasis;
    return (
      close(a.openingCash + r.cashChange, s.cash) &&
      close(
        sum(a.assets, (t) => t.paid),
        -a.flows.capital,
      ) &&
      close(r.revenue, a.flows.sales) &&
      close(carried + r.cogs + r.loss, -a.flows.materials - a.flows.conversion)
    );
  }
  const api = {
    open,
    cash,
    put,
    produce,
    take,
    sale,
    deliver,
    settle,
    transfer,
    loss,
    waste,
    accrue,
    report,
    verify,
    usefulLife,
  };
  root.FarmCosting = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
