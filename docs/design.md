# Fieldwork design notes

## From field to freight

The first bakery order teaches the central rule of the economy. A hand cuts one ripe tile at a time, fills a limited basket and follows farm roads to the barn. Grain enters storage when the worker unloads. Dispatching reserves the wheat, and cash arrives when the last load reaches the buyer. Industry extends the same rule across a farm, three regional warehouses, processing lines and freight vehicles.

The farm has a six-contract campaign ending at the county fair. The industrial charter requires twelve freight contracts, with at least two completed in each of three districts. After the charter, wholesale orders continue and increase in size. An independent established-cooperative scenario starts with an operating first district for players who want to manage an existing business.

## Research behind the systems

| Source finding | Playable decision |
| --- | --- |
| Throughput ties orders, handling capacity and automation to financial outcomes. Its departments cover purchasing, production, warehousing, quality and finance. Its first-shift update introduces transport activity and explains why purchasing can skip an order. | Follow a cart or shipment to its destination. Inspect waiting materials, busy vehicles, unused power and stock targets. Hire staff to schedule production and dispatch freight. [Throughput](https://vayamos.itch.io/throughput) · [Developer’s first-shift notes](https://vayamos.itch.io/throughput/devlog/1766172/update-2-a-first-shift-that-works) |
| USDA’s Value-Added Producer Grants program supports planning and working capital for agricultural activities that process or market producers’ goods. | Compare selling grain or milk with processing flour, butter, cheese, baked goods and packed orders. Staffing, plant construction, procurement, energy and maintenance draw on the same cash balance. [USDA Rural Development](https://www.rd.usda.gov/programs-services/business-programs/value-added-producer-grants) |
| Food hubs aggregate products from multiple growers and coordinate marketing and distribution. Refrigerated storage and transport can help producers meet buyer requirements. | Draw from the player’s farm or purchase from growers. Each warehouse has its own inventory, inbound reservations, vehicle queue and cold-room capacity. Unprotected perishables lose quantity at the day boundary. [USDA Regional Food Hub Resource Guide](https://www.ams.usda.gov/sites/default/files/media/Regional%20Food%20Hub%20Resource%20Guide.pdf) |
| Grain cooperatives connect elevators, storage and loadout with merchandising. Agricultural transport uses distinct truck, rail and port networks. | Invest in freight capacity, move stock between regional warehouses, and decide whether a shipment earns more in the export district. Grain procurement is cheaper at Clover Railhead, Milltown processes faster, and Harbor Exchange pays higher prices. [Agtegra Cooperative](https://www.agtegra.com/products-services/grain) · [USDA Grain Transportation](https://www.ams.usda.gov/services/transportation-analysis/grain-transportation) |

Prices, capacities, yields, processing times and office effects are game-balance choices. The visuals represent each region’s industry. The simulation tracks vehicle loads, inventories and batch progress.

## Field layout and operating decisions

The four adjoining parcels share headlands leading into a loading court. Field expansion adds new cells around the existing planting. A parcel grows from 4 × 3 to 5 × 4 and then 6 × 5. Each field can grow a different crop. In the largest estate, eight workers can tend 120 tiles. Workers claim distinct tasks, carry finite amounts, and wait at a full barn. Each worker's claim, remaining route, inventory and current action survive a save.

Road planning uses the same graph for the survey, the illustrated world and travel. Build the barn cut-through, north loading lane and market bypass independently. Open or close each new connection, choose each acre's northern or southern gate, and improve individual road sections with gravel and paving. Routes minimize travel time across the active surfaces. A cart keeps its booked itinerary through a road policy change, and the next dispatch sees the new network. The route forecast quotes a travel time before the purchase.

The operating report records five-second buckets of actual labor, harvest, storage arrivals, dispatches, freight time and road use. Compare one, three or ten minutes. A saved reference shift lets the player measure an investment against earlier rates. In the opening bakery order, upgrading tools helps when cutting dominates the workday. A shorter road or a larger basket helps when the crew spends most of the shift carrying grain.

## Equipment and expansion

| Stage | Investment | New decision |
| --- | --- | --- |
| Homestead | One bare plot, one worker, roadside buyer and a loading barn | Sow, tend individual tiles, harvest and unload baskets. Build a coop, dairy or mill on its surveyed lot. |
| Mechanized farm | Tractor, wagon team, powered mill | Match increased harvests to storage and processing capacity. |
| Autonomous farm | Self-driving tractor, automatic feeders, robotic dairy, automated carts | Manage reserves and maintain equipment while crops and livestock produce continuously. |
| Food hub | District lease, roller mill, powerhouse, depot | Source inputs from the farm or growers, choose batches and meet freight orders. |
| Regional processor | Creamery, bakery, packing hall, cold rooms | Coordinate intermediate goods, power allocation, storage and dispatch. |
| Distribution company | Additional districts, upgraded lines, headquarters floors and departments | Transfer goods between regions, fund expansion, automate demand planning and earn the national charter. |

## Production and control

There are eight industrial recipes. Wheat or corn makes flour. Milk makes butter or cheese. Flour makes bread. Adding butter and eggs makes biscuits. Bread and butter make a pantry crate. Cheese, biscuits and bread make an export hamper. Each facility can reach level four. Higher levels support parallel batches while also increasing demand for power and transport.

Warehouse reservations prevent overbooking. A job reserves its output capacity when it consumes ingredients. A freight booking reserves its source stock and destination space. Accepted contracts count cargo already in transit. Contract revenue posts once, after all required goods arrive.

The production office’s advanced scheduler breaks outstanding orders into recipe requirements, subtracts stock, in-transit goods and work in progress, and identifies raw-material shortages. The dispatch office tries farm stock above the safety reserve. Purchasing places a grower order for the remaining quantity when cash, warehouse capacity and freight slots permit.

| Department | Operational effect |
| --- | --- |
| Purchasing | Reorders inputs, negotiates three-day grower price agreements and lowers volume prices. |
| Production | Repeats batches to stock targets, then schedules ingredients against booked freight demand. |
| Dispatch | Collects farm surpluses, ships contract goods and books the next freight order. |
| Engineering | Services worn lines and improves power capacity and line speed. |
| Sales | Clears surplus finished goods and improves spot-market prices. |
| Finance | Opens credit, charges daily interest and estimates product contribution after replacement inputs and energy. |
| Quality | Adds a certified premium to freight contracts and reduces cold-chain losses. |
| Research | Reduces energy expense and shortens processing cycles. |
| People | Cross-trains maintenance crews and improves shift productivity. |

Each department has two staff levels. Each staff member needs a desk. A headquarters expansion adds four desks. Players can pause the operating policies of individual districts without dismissing the company’s staff.

## Watching a shift

The district map animates industrial facilities, route traffic, conveyors and freight trains. Recipe progress, load reservations and payments come from the same simulation that drives the control panels. The flow report shows five-second production and shipment totals over a rolling minute. Line diagnostics identify power shortages, service interruptions, stock targets, missing materials and pending order demand. The activity feed records completed batches and deliveries.

## Order tracking and dispatch

The county order inspector shows each requested unit once, at the furthest stage it can cover. Harvest and basket events identify the tile or worker supplying the farm. A specific load belongs to the buyer when the barn reserves it. Its ID survives dispatch, save export, arrival and settlement. Incoming industrial materials and running batches also count once against the remaining ordered output. Select an ingredient in Freight or Flow to trace the limiting input and inspect the relevant line.

Each accepted county order starts under manual control. The player can release any available units, set a minimum per item, fill a cart or stage the complete order. A final small remainder can ship. Staged units free barn storage so even an order larger than the barn can be assembled. Follow a worker, a parked load or a cart from the inspector to the farm map. The loading apron admits workers and wagons to the first available bay. Workers waiting for storage keep their place while outbound loads can leave.

**Opening benchmark.** The same mature 12-tile wheat field, one worker, four-unit baskets and one cart were replayed at 30 simulation steps per second. Releasing as wheat arrived paid the bakery’s $213 after 52.03 seconds from harvest. Staging the complete order paid $213 after 79.30 seconds. Each sent three carts of four units. A full-cart rule tied immediate dispatch in this scenario because each basket already filled a cart. Run `node scripts/compare-dispatch.cjs` to reproduce the table.

**Loading benchmark.** Eight workers and three carts operated four 20-tile plots for 540 simulation seconds. With one bay they handled 287 loads and accumulated 610.9 worker/cart seconds in the loading queue. The same workload with two bays handled 298 loads and accumulated 170.9 seconds of queue time. Combined waiting time can exceed elapsed time when multiple actors wait together. Barn storage stayed full longer in the two-bay run, making extra space a candidate for the next investment. Road overlays show travel on a section. Dock and storage waits are measured independently. Run `node scripts/compare-bays.cjs` to repeat both shifts and replay a snapshot taken during queuing.

## Production accounts

Newly purchased stock carries its acquisition cost. Paid seed, fertilizer and feed flow into farm output. Industrial recipes carry the weighted-average cost of their inputs plus processing energy into finished goods. Freight transfers carry the same basis between sites. A contract recognizes revenue once at settlement, including the earned bonus. Mixed-product bundles allocate revenue by relative spot value at settlement. Product contribution deducts the transferred cost of sold units. Period expenses, spoilage, interest and depreciation then determine accrued profit.

One 180-second farm day is an accounting shift. The Ledger keeps fourteen daily cash and income statements and the latest 24 settlement receipts. Equipment and buildings depreciate evenly over 28 farm days from purchase. Purchased land retains its cost. Goods and assets granted at a scenario start or carried in from an older release open at zero recorded cost. Existing cash, quantities, commitments and lifetime transaction totals carry forward.

## Release checks

The regression suite exercises both campaign endpoints, reservations, interregional transfers, cash reconciliation, loan accounting, cold storage, procurement terms and power allocation. The browser checks run the standalone release with networking disabled and exercise both saved scenarios, an imported pre-expansion farm, multiple layouts and the main management controls.
