/* Weighted-average inventory and a cash/accrual ledger shared by both maps. */
(function (root) {
  "use strict";
  const sites = ["farm", "0", "1", "2"];
  const products = [
    "wheat",
    "corn",
    "clover",
    "flour",
    "milk",
    "eggs",
    "butter",
    "cheese",
    "bread",
    "biscuits",
    "crate",
    "hamper",
  ];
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
    const count = bySite();
    function tally(site, key, qty) {
      if (qty > 0 && products.includes(key))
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
    tally("farm", "milk", s.animals?.dairy?.ready);
    tally("farm", "eggs", s.animals?.coop?.ready);
    (s.industry?.regions || []).forEach((d, i) => tallyAll(i, d.stock));
    return count;
  }
  function open(s, restart = false) {
    if (s.costing && !restart) return s.costing;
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
    (s.industry?.regions || []).forEach((d, i) =>
      openingDeliveries(i, d.delivered),
    );
    s.costing = {
      version: 1,
      openedAt: s.elapsed,
      openingCash: s.cash,
      stock,
      pending,
      flows: emptyFlows(),
      assets: [],
      shifts: [],
      settlements: [],
      sold: {},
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
  function sale(s, site, item, qty, basis, revenue, contract = false) {
    const sold = open(s).sold;
    const row =
      sold[item] ||
      (sold[item] = {
        spotQty: 0,
        spotRevenue: 0,
        contractQty: 0,
        contractRevenue: 0,
        basis: 0,
      });
    row[contract ? "contractQty" : "spotQty"] += qty;
    row[contract ? "contractRevenue" : "spotRevenue"] += revenue;
    row.basis += basis;
    const current = shift(s);
    current.revenue += revenue;
    current.cogs += basis;
  }
  function deliver(s, site, item, qty, basis) {
    add(open(s).pending[site], item, qty, basis);
  }
  function settle(s, site, reward, prices) {
    const a = open(s),
      delivered = Object.entries(a.pending[site]);
    // Assign bundle consideration in proportion to each product's standalone quote.
    const weights = delivered.map(([item, c]) => c.qty * (prices[item] || 1));
    const totalWeight = sum(weights, (w) => w);
    let remaining = reward;
    delivered.forEach(([item, c], i) => {
      const amount =
        i === delivered.length - 1
          ? remaining
          : (reward * weights[i]) / totalWeight;
      sale(s, site, item, c.qty, c.basis, amount, true);
      remaining -= amount;
    });
    const farm = site === "farm",
      serial = (farm ? s.contract.index : s.industry.regions[site].orders) + 1;
    const id =
      (farm ? "F-" : "R" + (Number(site) + 1) + "-") +
      String(serial).padStart(4, "0");
    const label =
      (farm ? root.FarmSim?.order(s) : root.FactorySim?.info(s, site))?.name ||
      id;
    const cogs = sum(delivered, (entry) => entry[1].basis);
    a.settlements.unshift({
      id,
      label,
      at: s.elapsed,
      revenue: reward,
      cogs,
      contribution: reward - cogs,
    });
    if (a.settlements.length > keepReceipts)
      a.settlements.length = keepReceipts;
    a.pending[site] = {};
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
      revenue: v.spotRevenue + v.contractRevenue,
      qty: v.spotQty + v.contractQty,
      contribution: v.spotRevenue + v.contractRevenue - v.basis,
    }));
    const stock = sites.flatMap((site) =>
      Object.entries(a.stock[site]).map(([key, v]) => ({ site, key, ...v })),
    );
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
    const wip =
      sum(s.crew?.plots || [], (p) => sum(p.tiles, (t) => t.costBasis || 0)) +
      (s.mill?.active ? s.mill.costBasis || 0 : 0) +
      sum(Object.values(s.animals || {}), (a) => a.feedBasis || 0) +
      sum(s.industry?.regions || [], (d) =>
        sum(Object.values(d.plants), (p) => p.job?.costBasis || 0),
      );
    const deliveredBasis = sum(sites, (i) =>
      sum(Object.values(a.pending[i]), (v) => v.basis),
    );
    const contribution = revenue - cogs,
      operating = contribution + f.expense - depreciation - a.loss;
    const cashChange = sum(Object.values(f), (n) => n);
    return {
      saleRows,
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
      stockBasis: sum(stock, (r) => r.basis),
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
    const a = s.costing;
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
    if (a === undefined) return externalBasis.every((v) => !v);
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
          ["spotQty", "contractQty"].every(
            (k) => Number.isSafeInteger(v[k]) && v[k] >= 0,
          ) &&
          ["spotRevenue", "contractRevenue", "basis"].every((k) =>
            nonnegative(v[k]),
          ),
      )
    )
      return false;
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
            ((i === "farm" ? s.contract : s.industry?.regions[i])?.delivered?.[
              k
            ] || 0),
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
