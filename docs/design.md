# Fieldwork design notes

## From field to freight

The first bakery order teaches the central rule of the economy. Harvesting moves wheat into field crates. A cart moves the crates into a barn with limited space. Dispatching reserves the wheat, and cash arrives when the last load reaches the buyer. Industry extends the same rule across a farm, three regional warehouses, processing lines and freight vehicles.

The farm has a six-contract campaign ending at the county fair. The industrial charter requires twelve freight contracts, with at least two completed in each of three districts. After the charter, wholesale orders continue and increase in size. An independent established-cooperative scenario starts with an operating first district for players who want to manage an existing business.

## Research behind the systems

| Source finding | Playable decision |
| --- | --- |
| Throughput ties orders, handling capacity and automation to financial outcomes. Its departments cover purchasing, production, warehousing, quality and finance. Its first-shift update introduces transport activity and explains why purchasing can skip an order. | Follow a cart or shipment to its destination. Inspect waiting materials, busy vehicles, unused power and stock targets. Hire staff to schedule production and dispatch freight. [Throughput](https://vayamos.itch.io/throughput) · [Developer’s first-shift notes](https://vayamos.itch.io/throughput/devlog/1766172/update-2-a-first-shift-that-works) |
| USDA’s Value-Added Producer Grants program supports planning and working capital for agricultural activities that process or market producers’ goods. | Compare selling grain or milk with processing flour, butter, cheese, baked goods and packed orders. Staffing, plant construction, procurement, energy and maintenance draw on the same cash balance. [USDA Rural Development](https://www.rd.usda.gov/programs-services/business-programs/value-added-producer-grants) |
| Food hubs aggregate products from multiple growers and coordinate marketing and distribution. Refrigerated storage and transport can help producers meet buyer requirements. | Draw from the player’s farm or purchase from growers. Each warehouse has its own inventory, inbound reservations, vehicle queue and cold-room capacity. Unprotected perishables lose quantity at the day boundary. [USDA Regional Food Hub Resource Guide](https://www.ams.usda.gov/sites/default/files/media/Regional%20Food%20Hub%20Resource%20Guide.pdf) |
| Grain cooperatives connect elevators, storage and loadout with merchandising. Agricultural transport uses distinct truck, rail and port networks. | Invest in freight capacity, move stock between regional warehouses, and decide whether a shipment earns more in the export district. Grain procurement is cheaper at Clover Railhead, Milltown processes faster, and Harbor Exchange pays higher prices. [Agtegra Cooperative](https://www.agtegra.com/products-services/grain) · [USDA Grain Transportation](https://www.ams.usda.gov/services/transportation-analysis/grain-transportation) |

Prices, capacities, yields, processing times and office effects are game-balance choices. The visuals represent each region’s industry. The simulation tracks vehicle loads, inventories and batch progress.

## Equipment and expansion

| Stage | Investment | New decision |
| --- | --- | --- |
| Homestead | Hand tools, livestock, handcart | Choose a crop, tend it, collect produce and prioritize pickups. |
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

## Release checks

The regression suite exercises both campaign endpoints, reservations, interregional transfers, cash reconciliation, loan accounting, cold storage, procurement terms and power allocation. The browser checks run the standalone release with networking disabled and exercise both saved scenarios, an imported pre-expansion farm, multiple layouts and the main management controls.
