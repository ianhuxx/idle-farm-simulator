/* The operating ledger reports realized results separately from liquidation quotes. */
(function (root) {
  "use strict";
  const K = root.FarmCosting || require("./costing.js");
  const money = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const escape = (v) =>
    String(v).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const dollars = (n) => money.format(Math.abs(n) < 0.005 ? 0 : n);
  const line = (label, value) =>
    `<div class="summary-line"><span>${label}</span><strong>${value}</strong></div>`;
  function table(columns, rows, empty) {
    if (!rows.length) return `<p class="hint">${empty}</p>`;
    return `<div class="cost-scroll" tabindex="0" role="region" aria-label="Financial table, scroll horizontally for all columns"><table class="cost-table"><thead><tr>${columns.map((c) => `<th scope="col">${c}</th>`).join("")}</tr></thead><tbody>${rows
      .map(
        (r) =>
          `<tr><th scope="row">${escape(r[0])}</th>${r
            .slice(1)
            .map((c) => `<td>${escape(c)}</td>`)
            .join("")}</tr>`,
      )
      .join("")}</tbody></table></div>`;
  }
  const reports = {
    statements: "Statements",
    products: "Products",
    outlets: "Outlets",
    orders: "Orders",
    shifts: "Shift results",
    stock: "Inventory",
    activity: "Journal",
  };
  let selected = "statements";
  function click(button) {
    const key = button.dataset.costReport;
    if (!Object.hasOwn(reports, key)) return false;
    selected = key;
    return true;
  }
  function render(s, activity) {
    if (activity !== undefined && selected === "activity")
      return panel(activity);
    const S = root.FarmSim,
      I = root.FactorySim,
      r = K.report(s),
      f = r.flows;
    const product = (k) => I?.names[k] || S.items[k]?.name || k;
    const sales = () =>
      r.saleRows
        .sort((a, b) => b.revenue - a.revenue)
        .map((v) => [
          product(v.key),
          v.spotQty,
          v.buyerQty,
          v.contractQty,
          dollars(v.revenue),
          dollars(v.basis),
          dollars(v.contribution),
        ]);
    const comparison = () =>
      r.enterprises
        .slice()
        .sort((a, b) => b.contribution - a.contribution || b.output - a.output)
        .map((v) => [
          product(v.key),
          v.output,
          v.productionUnitCost === null ? "—" : dollars(v.productionUnitCost),
          v.unitsHeld,
          v.sold,
          v.marginPerSoldUnit === null ? "—" : dollars(v.marginPerSoldUnit),
          dollars(v.contribution),
        ]);
    const channelNames = {
      buyer: "Local buyer",
      spot: "Commodity spot",
      contract: "Contract",
    };
    const outlets = () =>
      r.outletRows
        .slice()
        .sort(
          (a, b) =>
            product(a.key).localeCompare(product(b.key)) ||
            b.revenue / b.qty - a.revenue / a.qty,
        )
        .map((o) => [
          product(o.key),
          channelNames[o.channel],
          o.qty,
          dollars(o.revenue / o.qty),
          dollars(o.revenue),
          dollars(o.cogs),
          dollars(o.contribution),
        ]);
    const holdings = () =>
      r.stock.map((v) => {
        const farm = v.site === "farm",
          value = farm
            ? S.economy.quote(s, v.key, v.qty).total
            : v.qty * I.gross(s, Number(v.site), v.key);
        return [
          product(v.key),
          farm ? "Farmstead" : I.regions[v.site].name,
          v.qty,
          dollars(v.basis / v.qty),
          dollars(value / v.qty),
          dollars(value),
          dollars(value - v.basis),
        ];
      });
    const receipts = () =>
      r.settlements.map((v) => [
        v.id + " · " + v.label,
        "Day " + (1 + Math.floor(v.at / 180)),
        dollars(v.revenue),
        dollars(v.cogs),
        dollars(v.contribution),
      ]);
    const shiftCash = () =>
      r.shifts.map((v, i) => [
        "Day " + v.day + (i === 0 ? " · current" : ""),
        dollars(v.operatingCash),
        dollars(v.investingCash),
        dollars(v.financingCash),
        dollars(v.cashChange),
      ]);
    const shiftIncome = () =>
      r.shifts.map((v) => [
        "Day " + v.day,
        dollars(v.revenue),
        dollars(v.cogs),
        dollars(
          -v.flows.expense - v.flows.interest + v.unpaidInterest + v.loss,
        ),
        dollars(v.depreciation),
        dollars(v.profit),
      ]);
    const openedDay = 1 + Math.floor(r.openedAt / 180),
      start = `From day ${openedDay}`;
    const sections = {
      statements: () =>
        `<div class="ledger-grid"><section class="sheet"><div class="sheet-head"><h2>Income statement</h2><span>${start}</span></div>` +
        line("Sales and settled contracts", dollars(r.revenue)) +
        line("Cost of goods sold", dollars(r.cogs)) +
        line("Realized product contribution", dollars(r.contribution)) +
        line("Operating expenses", dollars(-f.expense)) +
        line("Inventory write-offs", dollars(r.loss)) +
        line("Equipment depreciation", dollars(r.depreciation)) +
        line(
          "Interest paid or accrued",
          dollars(-f.interest + r.unpaidInterest),
        ) +
        line("Accrued net profit", dollars(r.profit)) +
        '</section><section class="sheet"><div class="sheet-head"><h2>Cash movement</h2><span>' +
        start +
        "</span></div>" +
        line("Opening cash", dollars(r.openingCash)) +
        line("Customer receipts", dollars(f.sales)) +
        line(
          "Materials and processing energy",
          dollars(f.materials + f.conversion),
        ) +
        line(
          "Operating costs and interest paid",
          dollars(f.expense + f.interest),
        ) +
        line(
          "Equipment, livestock, buildings and land",
          dollars(f.capital + f.land),
        ) +
        line("Borrowing less repayments", dollars(f.finance)) +
        line("Net cash movement", dollars(r.cashChange)) +
        line("Cash on hand", dollars(s.cash)) +
        "</section></div>",
      products: () =>
        '<section class="sheet"><div class="sheet-head"><h2>Enterprise comparison</h2><span>From day ' +
        (1 + Math.floor(r.enterprisesSince / 180)) +
        "</span></div>" +
        table(
          [
            "Product",
            "Units made",
            "Cost / unit made",
            "Units held",
            "Units sold",
            "Margin / unit sold",
            "Total contribution",
          ],
          comparison(),
          "Harvest a crop, produce milk, eggs or wool, finish a batch or deliver a sale to compare product lines.",
        ) +
        '<p class="hint">Production cost follows seed, applied fertilizer, feed, ingredients and processing energy into finished goods. Margin uses paid sales and each unit’s carried cost. Units held include ready output and storage. Purchasing and internal transfers add stock without increasing units made.</p></section>' +
        '<section class="sheet"><div class="sheet-head"><h2>Realized contribution by product</h2><span>Farm and districts</span></div>' +
        table(
          [
            "Product",
            "Spot units",
            "Local-buyer units",
            "Contract units",
            "Revenue",
            "Carried cost",
            "Contribution",
          ],
          sales(),
          "Deliver a sale or settle a contract to see its product margin.",
        ) +
        '<p class="hint">Contract revenue is allocated by each delivered product’s share of the bundle at spot prices on settlement. Contribution deducts its weighted-average carried cost.</p></section>',
      outlets: () =>
        '<section class="sheet"><div class="sheet-head"><h2>Sales by outlet</h2><span>From day ' +
        (1 + Math.floor(r.enterprisesSince / 180)) +
        "</span></div>" +
        table(
          [
            "Product",
            "Outlet",
            "Sold",
            "Paid / unit",
            "Receipts",
            "Product cost",
            "Contribution",
          ],
          outlets(),
          "Deliver a spot sale, a local buyer booking or a contract to compare selling options.",
        ) +
        '<p class="hint">Each outlet records actual payouts at delivery or contract settlement. Contract bonuses are shared between products in proportion to their standalone quotes.</p></section>',
      orders: () =>
        '<section class="sheet"><div class="sheet-head"><h2>Settled order margins</h2><span>Last 24 settlements</span></div>' +
        table(
          ["Order", "Paid", "Revenue", "Carried cost", "Contribution"],
          receipts(),
          "Settled county and regional orders appear here with their actual delivered costs.",
        ) +
        "</section>",
      shifts: () =>
        '<section class="sheet"><div class="sheet-head"><h2>Cash flow by shift</h2><span>Last 14 farm days</span></div>' +
        table(
          [
            "Shift",
            "Operating cash",
            "Investing cash",
            "Financing cash",
            "Net movement",
          ],
          shiftCash(),
          "",
        ) +
        '<p class="hint">One farm day is one shift. Operating cash includes customer receipts, materials, energy, overhead and interest payments.</p></section>' +
        '<section class="sheet"><div class="sheet-head"><h2>Income by shift</h2><span>Last 14 farm days</span></div>' +
        table(
          [
            "Shift",
            "Sales",
            "Cost of goods",
            "Overhead, interest & loss",
            "Depreciation",
            "Net profit",
          ],
          shiftIncome(),
          "",
        ) +
        "</section>",
      stock: () =>
        '<section class="sheet"><div class="sheet-head"><h2>Inventory and market value</h2><span>Current quotes</span></div>' +
        table(
          [
            "Product",
            "Location",
            "Units",
            "Cost / unit",
            "Spot average / unit",
            "Whole lot value",
            "Unrealized spread",
          ],
          holdings(),
          "Finished goods appear here at harvest or batch completion.",
        ) +
        '<p class="hint">Whole lot value prices every unit at today’s spot rates, including the farm market’s volume discounts. Unrealized spread subtracts the lot’s carrying cost. Farm inventory includes ready produce, crates and pickups.</p></section>' +
        '<div class="ledger-grid"><section class="sheet"><h2>Capital in production</h2>' +
        line("Harvested and finished stock", dollars(r.stockBasis - r.fertilizerBasis)) +
        line("Unused fertilizer in store", dollars(r.fertilizerBasis)) +
        line("Crops, stored rations and batches in progress", dollars(r.wip)) +
        line("Freight in transit", dollars(r.freight)) +
        line("Delivered on unsettled contracts", dollars(r.deliveredBasis)) +
        line(
          "Internal freight received",
          `${r.transferredQty} units · ${dollars(r.transferredBasis)}`,
        ) +
        '<p class="hint">Transfers carry their existing cost to the receiving district. Customer delivery or contract settlement recognizes the sale.</p></section>' +
        '<section class="sheet"><h2>Equipment and opening basis</h2>' +
        line(
          "Equipment, livestock and building additions",
          dollars(-f.capital),
        ) +
        line("Land additions", dollars(-f.land)) +
        line("Accumulated depreciation", dollars(r.depreciation)) +
        line("Closing fixed-asset book value", dollars(r.assetBook)) +
        '<p class="hint">Purchased equipment, productive livestock and buildings depreciate evenly over 28 farm days from purchase, to zero. Land retains its purchase cost. Scenario grants and goods or assets already owned when these accounts first open have a zero carrying value. Historical results begin at that opening balance.</p></section></div>',
      activity: () => activity || "",
    };
    // Callers exporting the financial statements receive the complete report.
    if (activity === undefined)
      return (
        '<div class="cost-reports">' +
        Object.values(sections)
          .map((report) => report())
          .join("") +
        "</div>"
      );
    return panel(sections[selected]());
  }
  function panel(body) {
    const tabs = Object.entries(reports)
      .map(
        ([key, label]) =>
          '<button type="button" data-cost-report="' +
          key +
          '" aria-pressed="' +
          (selected === key) +
          '">' +
          label +
          "</button>",
      )
      .join("");
    return (
      '<div class="cost-reports"><nav class="desk-sections" aria-label="Ledger reports">' +
      tabs +
      "</nav>" +
      body +
      "</div>"
    );
  }
  const api = {
    render,
    click,
    reset: () => {
      selected = "statements";
    },
  };
  root.FarmCostUI = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
