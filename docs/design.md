# Fieldwork design notes

## From field to freight

Standing field sales and the county bakery order teach the central rule of the economy. A hand cuts one ripe tile at a time, fills a limited basket and follows farm roads to the barn. Grain enters storage when the worker unloads. Dispatching reserves the wheat, and cash arrives when the last load reaches the buyer. Industry extends the same rule across a farm, three regional warehouses, processing lines and freight vehicles.

The farm has a six-contract campaign ending at the county fair. The industrial charter requires twelve freight contracts, with at least two completed in each of three districts. After the charter, wholesale orders continue and increase in size. An independent established-cooperative scenario starts with an operating first district for players who want to manage an existing business.

## Operating the farm from the main screen

Throughput keeps the plant visible while the player works on an order. Its left control room switches between Orders, Plan, Supply and Company. A clock and shift indicators span the top, a live status strip sits below the floor, and equipment inspections open at the right. Its production view lets the player see when work competes for a line. Fieldwork uses this arrangement for the farm and gives the planner control over the actual acres and workers. [Throughput](https://vayamos.itch.io/throughput) · [Creator’s first-shift walkthrough](https://vayamos.itch.io/throughput/devlog/1766172/update-2-a-first-shift-that-works)

A new farm starts at 06:00 with a farmhouse and no owned fields, worker or running obligations. Signing the first deed commissions an operator, sets a crop and outlet, and starts the clock. A standing assignment covers repeated plantings. Fieldwork begins with a plow pass on bare ground. Each tile keeps its own preparation and dressing state through sowing, watering and cutting. A finished harvest leaves that tile unprepared for the next planting. A manual sow command also schedules any needed preparation. Finished produce has to be carried to storage and shipped. An old planting can finish under its original agreement even after the player changes the next crop. The bakery remains an optional county contract.

Open **Plan** to inspect pending work, move a job in the queue, or change which acre should receive labor first. Turning off a routine stops future instructions. Existing manual field controls are available in the inspector. Orders, supply and staff controls use the same saved simulation as the detailed reports.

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

## Starting a business

The opening farmhouse comes with $1,250 cash. A market garden costs $650 for 12 growing tiles, a family holding costs $980 for 20, and a commercial parcel costs $1,550 for 30. Every new parcel includes access. An existing field can step up one size for the difference in land price, even while its farmer is working. Players can pay in full or borrow half the deed price. Operating credit has a $1,500 principal limit and costs 2% of the outstanding balance each game day, rounded up. The finance desk quotes that charge before the player signs. Interest that the farm cannot pay accrues to the balance.

A field assignment specifies both crop and destination. A cooperative agreement fixes the receipt per delivered unit. A spot mandate sells into the volume-sensitive local market. Farm stores retain the crop for feed, milling or a later sale. The original assignment follows the current planting through the basket and loading yard when the next planting is reassigned.

**Two-day comparison.** Each run began at 06:00 in spring with a cash-funded $650 market garden, one farmer and one cooperative assignment. No further commands were issued. The clock ran for 360 simulated seconds. The seed charge applies to each planting. Closing cash includes repeat sowings and payments for goods that actually reached the buyer by the cutoff. [Replay the benchmark](../scripts/compare-estates.cjs)

| Crop | Seed per planting | Cooperative price per unit | Seconds to first cash | Units delivered | Cash after two days |
| --- | ---: | ---: | ---: | ---: | ---: |
| Wheat | $0 | $9 | 94.00 | 44 | $996 |
| Corn | $16 | $14 | 99.25 | 38 | $1,100 |
| Clover | $5 | $7 | 81.00 | 49 | $933 |
| Oats | $7 | $10 | 80.50 | 45 | $1,029 |
| Barley | $20 | $16 | 95.00 | 39 | $1,184 |
| Field peas | $24 | $16 | 91.00 | 39 | $1,176 |
| Potatoes | $38 | $10 | 97.00 | 41 | $934 |
| Sunflower | $35 | $23 | 116.25 | 30 | $1,220 |

**What a bag buys.** Three market gardens followed the same watered wheat routine through their first paid harvest. Untreated wheat yielded 22 units worth $198. A field set to use fertilizer with an empty store produced the same 22 units, with no fertilizer charge. Buying one $12 bag let the worker dress all 12 tiles. On this starting soil the crop yielded 37 units worth $333, leaving $321 after the bag. The last cart delivered at second 258, compared with 181.75 on the untreated field. The difference depends on soil, crop, tools and transport. [Replay the field trial](../scripts/compare-field-care.cjs)

One day lasts 180 simulated seconds. Seasons change every seven days. The same clock drives the field forecast, work pace and lighting. Heat and frost affect crops. Heavy rain also slows field access, and unlit night work takes longer. Drip irrigation, drainage, frost protection and yard lighting each change a specific simulated constraint. These prices and agronomic effects are game-balance choices.

## Equipment and expansion

| Stage | Investment | New decision |
| --- | --- | --- |
| Homestead | A farmhouse, an unworked meadow and $1,250 in equity | Choose the field’s crop and buyer. The crew plows, sows, tends, harvests and unloads baskets. Build a coop, dairy or mill on its surveyed lot. |
| Mechanized farm | Tractor, wagon team, powered mill | Match increased harvests to storage and processing capacity. |
| Autonomous farm | Self-driving tractor, automatic feeders, robotic dairy, automated carts | Manage reserves and maintain equipment while crops and livestock produce continuously. |
| Food hub | District lease, roller mill, powerhouse, depot | Source inputs from the farm or growers, choose batches and meet freight orders. |
| Regional processor | Creamery, bakery, packing hall, cold rooms | Coordinate intermediate goods, power allocation, storage and dispatch. |
| Distribution company | Additional districts, upgraded lines, headquarters floors and departments | Transfer goods between regions, fund expansion, automate demand planning and earn the national charter. |

## Production and control

There are seventeen industrial recipes. Wheat or corn makes flour. Milk makes butter or cheese. Flour makes bread. Adding butter and eggs makes biscuits. Bread and butter make a pantry crate. Cheese, biscuits and bread make an export hamper. Specialty lines roll oats, pearl barley, press sunflower oil, spin yarn, turn goat milk into chèvre, bake oatcakes, and pack vegetable boxes and larder assortments. Duck eggs can supply an alternative biscuit recipe. Three more wholesale markets offer eight specialty orders. Each facility can reach level four. Higher levels support parallel batches while also increasing demand for power and transport.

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

**Version 4.0 opening benchmark.** The same mature 12-tile wheat field, one worker, four-unit baskets and one cart were replayed at 30 simulation steps per second. Releasing as wheat arrived paid the bakery’s $213 after 52.03 seconds from harvest. Staging the complete order paid $213 after 79.30 seconds. Each sent three carts of four units. A full-cart rule tied immediate dispatch in this scenario because each basket already filled a cart. Run `node scripts/compare-dispatch.cjs` to reproduce the table.

**Version 4.0 loading benchmark.** Eight workers and three carts operated four 20-tile plots for 540 simulation seconds. With one bay they handled 287 loads and accumulated 610.9 worker/cart seconds in the loading queue. The same workload with two bays handled 298 loads and accumulated 170.9 seconds of queue time. Combined waiting time can exceed elapsed time when multiple actors wait together. Barn storage stayed full longer in the two-bay run, making extra space a candidate for the next investment. Road overlays show travel on a section. Dock and storage waits are measured independently. Run `node scripts/compare-bays.cjs` to repeat both shifts and replay a snapshot taken during queuing.

## Crops, livestock and farm markets

**Plan the parcel.** Eight crops share the existing tile, weather, irrigation and road systems. Seed is priced for twelve tiles and scaled to the number sown. A tile remembers its last harvested crop. The crew plows again after cutting. A dressing uses a dose on the tile that actually receives it. From Headquarters, choose the permitted source independently for each parcel. If the farm store is empty, an automatic routine moves on to its next job. Repeating that crop multiplies growth speed by 0.94, another member of its family by 0.98, a change from a legume family by 1.12, and other family changes by 1.06. Crop-specific seasonal factors apply alongside weather and watering. Peas and clover also restore soil. The seed catalogue forecasts the selected parcel at current conditions. This gameplay abstraction draws on crop rotation’s role in soil management. [SARE's Crop Rotation on Organic Farms](https://www.sare.org/resources/crop-rotation-on-organic-farms/)

**Opening crop economics.** A dry spring planting of oats on the initial 12 tiles produced 18 units for $7 of seed. A spot sale realized $144, leaving $137 after seed. Selling twelve units to Willow Grain Exchange and the rest at spot realized $180, leaving $173. The last payment arrived at 213.5 simulated seconds in both runs. With identical equipment, potatoes yielded 24 units but required 270.75 seconds through final delivery. Run `node scripts/compare-crops.cjs` to replay all eight plots.

**Plan the yard.** Cattle, sheep and goats share pasture infrastructure. Hens and ducks share the poultry yard. A pasture group has two animals, a hen group four and a duck group three. Capacity is shared. Players can build up to seven group spaces per yard, with up to four groups of one species. Feed choices trade input availability against cycle speed. A protein ration combines a legume or oilseed with grain. A stockkeeper costs $85 to hire and charges $2 per group per care visit. A full pickup area can slow a productive herd. Goat milk’s separate processing line and local creamery give a small herd two distinct routes to market. [Penn State Extension's Dairy Goat Production](https://extension.psu.edu/dairy-goat-production)

**Choose the buyer.** Three local firms post fixed-price offers each simulated day, with tomorrow’s buying list visible in advance. Booking reserves produce and a share of the day’s quota. The quote survives a day change and cash arrives on delivery. For ordinary spot sales, each successive band drops the marginal price by 8% of the daily reference, up to four bands. Band sizes range from 8 to 18 units by product. Unshipped spot bookings, today’s spot deliveries and half of yesterday’s deliveries count towards that volume. The bulk-sale button quotes all price bands actually used. Premium buyers operate independently of these spot volumes.

**Compare businesses.** The Ledger displays observed production, paid input cost, inventory, and realized contributions by product and sales outlet. Livestock feed stays in production until a cycle finishes. Purchased productive groups, equipment and buildings use the 28-day depreciation rule. The farm-day statements also show operating costs including care visits. A migrated business starts collecting enterprise-level output at import and retains its existing cash, quantities, orders, freight, and historical financial statements.

## Production accounts

Newly purchased stock carries its acquisition cost. Paid seed, fertilizer and feed flow into farm output. Industrial recipes carry the weighted-average cost of their inputs plus processing energy into finished goods. Freight transfers carry the same basis between sites. A contract recognizes revenue once at settlement, including the earned bonus. Mixed-product bundles allocate revenue by relative spot value at settlement. Product contribution deducts the transferred cost of sold units. Period expenses, spoilage, interest and depreciation then determine accrued profit.

One 180-second farm day is an accounting shift. The Ledger keeps fourteen daily cash and income statements and the latest 24 settlement receipts. Equipment and buildings depreciate evenly over 28 farm days from purchase. Purchased land retains its cost. Goods and assets granted at a scenario start or carried in from an older release open at zero recorded cost. Existing cash, quantities, commitments and lifetime transaction totals carry forward.

## Scheduling a district

A district can book up to three buyers. A county contract can run alongside repeat local commissions. A booking retains its quantities, reward and deadline. Dispatch uses the priority list when matching free stock to buyers. Material already reserved on a truck keeps its booking, and a batch that has started finishes its recipe. Players can add, reorder or cancel waiting plant batches. Offices continue under the district’s selected policies.

Each district starts with a loading bay and forklift. Handling requires both. Supplier trucks unload before goods enter stock, outbound trucks load before departure, and transfers can wait for a free receiving bay at the destination. The Loading tab shows the state of individual loads and the costs of additional equipment. A booking settles after the last unit arrives. Its receipt deducts the recorded costs of its own cargo, even when another customer ordered the same product.

The production forecast advances a copy of the current farm in quarter-second simulation steps under the selected work and sourcing policies. It looks at least five simulation minutes ahead by default, allowing more time for distant deadlines up to a fifteen-minute limit. Interactive frame timing and later decisions can shift actual arrivals. The last delivery determines deadline slack and the bonus. Previewing a different source or priority leaves the live campaign untouched. The timeline distinguishes a farm or supplier input, processing, handling and final delivery when those stages are needed. An unresolved forecast shows the limiting work instead of quoting a delivery.

## Release checks

The regression suite exercises both campaign endpoints, reservations, interregional transfers, cash reconciliation, loan accounting, cold storage, procurement terms and power allocation. The browser checks run the standalone release with networking disabled and exercise both saved scenarios, an imported pre-expansion farm, multiple layouts and the main management controls.
