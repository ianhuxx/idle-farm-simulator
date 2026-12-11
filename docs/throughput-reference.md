# Throughput and the design of Fieldwork

Throughput gives the operator a specific promise to keep. A customer wants a quantity of finished goods by a deadline. The production plan can forecast enough stock, yet the truck can still leave late while those goods wait in a rack. Fieldwork carries that distinction into farming. Wheat can be ripe, harvested, in a basket, stored, reserved, on a cart, or delivered. Only the last arrival settles the bakery’s order. [Throughput’s developer description](https://vayamos.itch.io/throughput)

## What the factory operator sees

The desktop plant is a navigable 3D scene. The developer’s screenshots show tall blue-and-orange racks, individually visible pallets, yellow forklifts and trucks beside striped loading lanes. Roof cutaway, rotation and zoom let the operator see the path between a rack, a machine and a dock. The opening shift begins with a truck already loading, so the player sees a delivery before taking responsibility for the next one. [Opening shift screenshot](https://img.itch.zone/aW1hZ2UvNTE3NzA4Ny8zMTAwMjc3Mi5wbmc=/original/OnaobG.png) · [Developer’s first-shift notes](https://vayamos.itch.io/throughput/devlog/1766172/update-2-a-first-shift-that-works)

| Screen area | Verified behavior in the linked build |
| --- | --- |
| Top bar and indicators | Day, clock, shift progress, pause and 1×, 2×, 4× or 8× speed sit above the plant. The indicator strip reports today’s profit, on-time rate, production and shipments. |
| Left control room | **Orders** handles offers and bookings. **Plan** shows remaining work, line assignments and expected timing. **Supply** shows material balances, suppliers and inbound purchases. **Company** exposes departments, staffing and investment. The panel can collapse. |
| Plant and right inspector | Selecting a machine, rack, forklift, truck, dock or hall opens its details. Focus mode clears panels. The heatmap cycles between waiting and traffic, which answer different questions about congestion. |
| Bottom strip and reports | The default slim strip shows machine states and finished stock. Selecting an entry opens its object. The expanded planning view shows colored runs along a timeline. Larger overlays show financial trends or a flow diagram linking materials, parts, products and outbound shipments. |

The renderer ties each forklift’s heading, load and carriage height to its simulated state. On-site trucks follow their simulated positions and headings; trucks waiting in the yard occupy parking slots. Those changes make a pickup and the time spent waiting visible even with the panels closed. The screenshots show particular camera and panel settings. [Playable build](https://html-classic.itch.zone/html/20404159/index.html?v=1794260502) · [Production timeline](https://img.itch.zone/aW1hZ2UvNTE3NzA4Ny8zMTAwMjQ4MC5wbmc=/original/d%2BEMj%2B.png) · [Financial reports](https://img.itch.zone/aW1hZ2UvNTE3NzA4Ny8zMTAwMjUyNC5wbmc=/original/1j8cRx.png) · [Plant cockpit](https://img.itch.zone/aW1hZ2UvNTE3NzA4Ny8zMTAwMjUyOC5wbmc=/original/DRmP3H.png)

## How the factory signals are generated

- **Orders and schedules.** The planner counts available finished goods, including unreserved rack stock, goods at assembly outfeeds, and finished goods moving on collection forklifts or conveyors. A plan row reports the quantity still to make. The predicted completion time is compared with the customer’s due time. A firm row can reserve parts. Actual truck loading and departure determine the delivery outcome. [Playable build](https://html-classic.itch.zone/html/20404159/index.html?v=1794260502)
- **Throughput and service.** Produced pallets and shipped pallets are separate shift counters. The on-time indicator divides orders closed on time by the number of closed orders. It displays 100% before the first order closes. Machine monitoring accumulates time in states such as running and starved. The analyst can expose a limiting condition, while the map lets the player inspect physical waiting and traffic. [Playable build](https://html-classic.itch.zone/html/20404159/index.html?v=1794260502)
- **Profit and cash.** Shift cost of goods sold uses opening inventory value plus material purchases less closing inventory value. The profit calculation also includes wages, energy, overhead, repairs, holding costs, interest, depreciation and bonuses. Cash flow separately recognizes collections on invoices, capital spending, borrowing and repayments. A profitable shift can therefore leave less cash available for purchasing. [Playable build](https://html-classic.itch.zone/html/20404159/index.html?v=1794260502)
- **Scope of progression.** The reference starts with one hall, four machines and three forklifts. Its 18 milestones span the complete game. The linked build groups company decisions into nine departments, including Sales, Purchasing, Warehouse, Production, Quality, People, Finance, Site & buildings, and R&D. High-bay storage, automated plants and rail freight arrive through expansion. These counts describe the reference build reviewed in December 2026. [Game listing](https://vayamos.itch.io/throughput) · [Launch notes](https://vayamos.itch.io/throughput/devlog/1713434/throughput-is-out-run-a-factory-like-an-operations-manager)

## The farm operator’s loop

Our design interpretation is that movement earns its space on screen when it explains a number. In Fieldwork, the Orders desk shows the shortfall on a delivery. Plan sequences tile work. Supply exposes the crop, ration or material needed next. Company connects a persistent constraint to a staffing, equipment or facilities decision. On the map, the selected worker bends and casts seed, pours water, spreads compost, or cuts and gathers a crop. The basket fills with that worker’s actual cargo and tips at a receiving bay. The tractor adds working implements; the autonomous tier adds a driverless machine and scheduling. [Crew in action](../media/fieldwork-crew.gif)

That loop extends beyond grain. A flock consumes feed before eggs become available for collection. A regional mill consumes grain and energy before a finished batch reaches stock. Internal freight carries the existing product cost into another district. The Ledger recognizes realized contribution on a paid sale or settled order. It also shows the value of unsold stock at current market depth, allowing the operator to compare keeping grain for feed or processing with selling it today. [Fieldwork’s game systems](design.md)

### Following a field investment in Fieldwork 8

The farmhouse opens at 06:00 with the clock stopped. Headquarters occupies the inspector so the first land offer and the unworked meadow are visible together. Changing acreage, seed, buyer or financing recalculates the deed before the player signs. Signing places the field and assigns a farmhand. The new owner can leave the original instructions running, inspect the worker up close or open Finance while the first load moves.

A cooperative’s price is a promise per unit. A deed’s dry and watered receipts are estimates for a whole harvest. The Finance panel counts only cargo the buyer has received. In a two-day spring trial with one worker on the smallest parcel, oats reached the buyer after 58.25 simulation seconds and earned $540 from 54 delivered units. Sunflowers first paid at 92.25 seconds and earned $828 from 36 units. The same field and labor produced a different wait for cash and a different sale value. [Reproducible eight-crop trial](../scripts/compare-estates.cjs) · [Prices and balances](design.md)

### Using the farm workspace in Fieldwork 7

Throughput keeps its plant visible beside the control room and object inspector. Its production strip and fleet list fold independently. Fieldwork 6 kept the farm visible when opening Company, but the full Orders and Ledger screens replaced it. In Fieldwork 7, those tools open beside the farm. The crew and freight strip and operations log sit below it. [Throughput’s playable build](https://html-classic.itch.zone/html/20404159/index.html?v=1794260502) · [Fieldwork workspace](../dist/workspace.js)

1. In **County orders**, choose **Start field routine**. Follow Robin across the acre while opening **Market**, **Finance** and **Flow report** in the Explorer. Each opens in the right inspector while the same farm keeps running. On narrow screens, choose a tool from the **Workspace** menu.
2. Open **Land & roads → Road survey**. Choose **Barn cut-through** to see its planned path drawn in dashes before construction. Choose **Main street**, then **Traffic** after the crew has traveled. Warmer segments carried more worker and vehicle traffic in the last simulated minute. Open **Finance** to clear the survey markings while keeping the same farm view.
3. Close **Browser**, then press **F** for Focus. **Escape** restores the previous pane visibility and selected tool. Use **Expand log** below the farm to check recent events alongside the crew’s current jobs. [Road survey](../dist/farm-plan.js) · [Crew strip and operations log](../dist/shift-display.js)

### A measured delivery bottleneck

The first bakery order needs **12 wheat by simulation second 180**. Its base price is **$185**, with a rounded **$28** on-time bonus. To isolate the outbound journey, we started three copies of the same farm at second 150 with all 12 wheat in the barn, one empty bay, no other work, and immediate dispatch. We ran Fieldwork’s simulation in quarter-second increments.

| Change before dispatch | Capital paid | Cartloads | Last arrival | Customer payment |
| --- | ---: | --- | ---: | ---: |
| Original handcart | $0 | 4 + 4 + 4 | 186.00 s | $185 |
| Add a second loading bay | $150 | 4 + 4 + 4 | 186.00 s | $185 |
| Upgrade hauling barn to wagon team | $290 | 8 + 4 | 158.25 s | $213 |

With one cart, a second bay sits idle while the cart delivers each load and returns for the next. The wagon team provides two vehicles, a larger load and faster travel. Two trips clear the order in **8.25 seconds**, compared with **36 seconds** for the handcart. The extra $28 on this order covers only part of the $290 purchase. A player deciding whether to invest should look at the next orders, too. A farm where several crews queue with full baskets can have a different bottleneck. [Transport and contract rules](../dist/sim.js) · [Loading-bay rules](../dist/dock.js)

## Putting a price on a delivery promise

Throughput’s planning screen puts outstanding goods, planned production and the due date together. In Fieldwork’s **Production schedule**, choose an offer to project the last truck’s arrival. Preview a sourcing decision or move an accepted buyer to the front to see how the other buyers fare. The simulation includes outstanding fieldwork, suppliers, production lines, stock reservations, depot handling and road travel. A mixed order earns its payment when the complete manifest arrives. The projected goods margin deducts the recorded cost of that cargo. Period overhead still belongs to the company’s Ledger. [Throughput’s playable build](https://html-classic.itch.zone/html/20404159/index.html?v=1794260502) · [Fieldwork forecast](../dist/order-forecast.js)

In this matched run, the cooperative kept its existing mixed order and booked two more buyers 20 seconds into play. Only their priority changed between replays. Times below are simulation seconds from the booking decision to the final delivery.

| Buyer | Default sequence | Baker first |
| --- | ---: | ---: |
| Farmhouse selection | 128.23 s | 128.23 s |
| Rush flour sacks | 48.47 s, on time | 88.47 s, late |
| Morning baker’s cart | 158.47 s, late | 50.70 s, on time |

The baker’s 145-second deadline and the flour customer’s 86-second deadline make the choice tangible. Promoting the baker recovered its bonus, but the flour was then 2.47 seconds late.

A separate replay compared two ways of supplying the rush flour order at the start of cooperative play. Drawing on farm inputs delivered in **60.47 seconds**, with $2.53 in recorded goods costs. Buying supplies delivered in **34.73 seconds** at a cost of $57.20. Both runs earned $195 including the bonus. Spending $54.67 more saved 25.74 simulated seconds on this order. The benchmark checks predictions against paid receipts and the accounts. Results depend on the farm, season, equipment and queues when the player opens the forecast. [Reproduce both comparisons](../scripts/compare-production.cjs)

A separate two-truck yard test put eight units on each truck with four-second road journeys. One bay and one forklift released the last delivery at 8.70 seconds. With two of each, both arrived at 6.35 seconds. Road travel was identical. The time saved came from handling both loads at once. [Freight-yard tests](../tests/freight-yard.test.cjs)
