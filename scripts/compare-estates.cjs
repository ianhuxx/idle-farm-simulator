// Reproduce the first two days of a cash-funded market garden with one farmer.
const assert = require("node:assert/strict");
const S = require("../dist/sim.js");
const I = require("../dist/industry.js");

function run(crop) {
  const farm = S.fresh("homestead");
  I.init(farm);
  const plan = { name: "First holding", package: "small", crop, buyer: "cooperative", funding: "cash" };
  const quote = S.estate.quote(farm, plan.package, crop, plan.buyer, plan.funding);
  S.action(farm, "estateFound", "", plan);
  let firstReceipt;
  while (farm.elapsed < 360) {
    S.tick(farm, 0.25);
    I.tick(farm, 0.25);
    if (firstReceipt === undefined && farm.estate.sold[crop]?.qty)
      firstReceipt = farm.elapsed;
  }
  const sales = farm.estate.sold[crop];
  assert.ok(firstReceipt && sales.qty > 0, crop + " must settle a real delivery");
  assert.equal(sales.revenue, sales.qty * quote.unit);
  return {
    Crop: S.items[crop].name,
    "Seed per sowing": quote.seed,
    "Buyer per unit": quote.unit,
    "First payment (s)": firstReceipt,
    "Units sold": sales.qty,
    "Cash receipts": sales.revenue,
    "Closing cash": farm.cash,
  };
}

console.table(Object.keys(S.crops).map(run));
