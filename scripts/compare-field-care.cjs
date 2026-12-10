// Run the same spring wheat deed with and without one purchased dressing.
const assert = require("node:assert/strict");
const S = require("../dist/sim.js");
const I = require("../dist/industry.js");

function firstHarvest(policy, bags) {
  const farm = S.fresh("homestead");
  I.init(farm);
  S.action(farm, "estateFound", "", {
    name: "Trial field", package: "small", crop: "wheat",
    buyer: "cooperative", funding: "cash",
  });
  const opening = farm.cash;
  if (bags) S.action(farm, "buyFertilizer", "", bags);
  const purchased = opening - farm.cash;
  S.action(farm, "fieldFertilizer", "0", policy);

  let firstPayment, firstHarvested, mostDressed = 0;
  const field = farm.crew.plots[0];
  while (farm.elapsed < 600) {
    S.tick(farm, 0.25);
    I.tick(farm, 0.25);
    mostDressed = Math.max(mostDressed, field.tiles.filter(t => t.fertilized).length);
    const sale = farm.estate.sold.wheat;
    if (sale?.qty && firstPayment === undefined) firstPayment = farm.elapsed;
    if (firstHarvested === undefined && farm.shiftPlan.plots[0].routine.cycles >= 1) {
      firstHarvested = farm.harvested;
      S.action(farm, "planRoutineState", "0", "pause");
    }
    if (firstHarvested && sale?.qty >= firstHarvested) {
      assert.equal(sale.qty, firstHarvested);
      return {
        "Supply policy": policy, "Bags bought": bags, "Inputs paid": purchased,
        "Tiles dressed": mostDressed, "Units delivered": sale.qty,
        "First payment (s)": firstPayment, "All paid (s)": farm.elapsed,
        "Sales receipts": sale.revenue, "Cash gain after inputs": farm.cash - opening,
      };
    }
  }
  throw new Error("The first crop did not reach its buyer.");
}

const rows = [firstHarvest("off", 0), firstHarvest("fertilizer", 0), firstHarvest("fertilizer", 1)];
assert.equal(rows[0]["Units delivered"], rows[1]["Units delivered"]);
assert.equal(rows[1]["Inputs paid"], 0);
assert.equal(rows[2]["Tiles dressed"], 12);
assert.ok(rows[2]["Units delivered"] > rows[0]["Units delivered"]);
console.table(rows);
