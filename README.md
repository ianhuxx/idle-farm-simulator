# Fieldwork · Clover Creek Farm

A single-player pixel-art farming and industrial logistics game. Start on one bare 12-tile acre with one worker and free wheat seed. Grow into an automated farm, run regional food factories and ship finished goods through a three-district freight network.

[Play Homestead](https://ianhuxx.github.io/idle-farm-simulator/?scenario=homestead#farm) · [Play Established Cooperative](https://ianhuxx.github.io/idle-farm-simulator/?scenario=cooperative#industry) · [Explore crops and livestock](https://ianhuxx.github.io/idle-farm-simulator/?scenario=cooperative#agriculture) · [Download the game](https://ianhuxx.github.io/idle-farm-simulator/downloads/) · [Research and design](docs/design.md)

![A working shift at Clover Creek Farm with its tool browser, live map and inspector](media/fieldwork-gameplay.jpg)

## Start playing

From the farm control room, choose **Start field routine** to give Robin a standing wheat assignment. Choose **Enable automatic dispatch** on the bakery order if you want the cart to send wheat as baskets reach the barn. After twelve wheat arrive, the bakery pays. Robin continues the field routine. Open **Plan** to change the crop, add tending jobs, prioritize an acre or pause its routine. **Sell overflow** can book one cartload of the routine crop when barn occupancy reaches 80%. It keeps enough for the active county order plus four spare units.

The farm stays in the center as you use the tool browser. Open **Land & roads** to improve a route, select a worker to inspect their assignment, or open the ledger to see what a buyer just paid. You can make purchases, change a field routine and review the accounts with the clock running. The district map opens inside the industry tools. On a phone the selected tool sits below the farm.

On desktop, drag either divider to resize a sidebar. You can also focus a divider and use the arrow keys. Double-click it or press **Home** to restore its standard width. **F** toggles a map-focused layout and restores your chosen panels when pressed again. **Space** pauses, and **1**, **2**, and **4** change simulation speed.

[Watch a working shift move between equipment, roads, throughput and finance](media/fieldwork-workspace.webp)

## Farm systems

| Decision | Effect |
| --- | --- |
| Plant eight crops | Grow wheat, corn, clover, oats, barley, field peas, potatoes and sunflowers. Compare seed cost on the selected acreage, seasonal speed, dry yield and likely receipts. Changing crop families affects the next planting. |
| Water and fertilize | Water accelerates growth and improves yield. Livestock compost or purchased fertilizer restores soil fertility. Rain speeds crop growth. |
| Plan fields and roads | Expand a parcel from 12 to 20 to 30 tiles, acquire up to four parcels, choose each field gate, build optional road links and surface individual sections. Crews and vehicles use the fastest open route. |
| Schedule fieldwork | Give each acre a repeating crop routine or queue individual jobs. Seed costs, worker availability and barn space affect when work can proceed. Tractors and better tools increase how much each worker can do. |
| Manage a crew | Hire up to eight people across four roles. Each worker claims one tile. Loaded baskets wait at the barn if storage fills. |
| Raise five types of livestock | Keep cattle, sheep and goats in the pasture, and hens and ducks in the poultry yard. Stock groups, buy more yard space and choose rations. Feed, care, equipment and available crate space govern production. Each collection also returns compost. |
| Book local buyers | Three buyers post finite daily offers. The Market shows tomorrow’s demand and bulk spot quotes. Reserve the buyer’s quota and earn the locked price when the cart arrives. |
| Invest in equipment | Run a repeating routine with hand tools from day one, then invest in tractors for additional yield, carrying capacity and speed. Barns, mills, pastures, coops and the market each have three equipment tiers. |
| Set dispatch rules | Choose manual dispatch, any available quantity, a minimum lot, a full cart or a complete order. Follow a shipment from its reservation to the customer and inspect the receipt. |
| Add loading bays | Workers unloading baskets and carts handling freight compete for up to three bays. Compare queue time with loaded and empty driving time before buying capacity. |
| Route carts | Pickups compete for finite carts and barn space. Choose the pickup priority, increase loads or expand storage. Outgoing deliveries load first. |
| Process and sell | Turn two wheat into one flour. Lock in daily prices or fill multi-product contracts. On-time contracts earn an extra 15%. |
| Maintain the farm | Equipment wear slows production. Feed animals, service machines, reserve grain and manage working capital. |
| Measure production | Compare 1, 3 and 10 simulation minutes of harvests, arrivals, dispatches, traffic, crew time, fleet usage and cash flow. Record a baseline and compare results after an investment. |

The **Ledger** carries actual input and processing costs through recipes and transfers. Inspect individual order contribution, cash movement, accrued profit, and the last fourteen accounting days. The industrial **Freight desk** and **Flow report** trace each ingredient through the warehouse, running batches and incoming freight. Office decisions explain purchases, skipped loads and upcoming arrivals.

A hand harvest unlocks the tractor. Three completed contracts unlock advanced equipment. A farm day lasts 180 simulation seconds. Each seven-day season contributes to a four-season year. The clock pauses while the tab is hidden or closed. Saves are local to the browser and game address. Use **Settings → Export save** and **Import save** to transfer a farm.

## Industrial expansion

![Clover Railhead with three production lines running and a freight order for butter and bread](media/fieldwork-industry.jpg)

After delivering the first bakery order, open **Industry** and lease Clover Railhead. Start with eight wheat, a roller mill, a powerhouse and a freight depot. Complete the first flour consignment, build a creamery and bakery, then pack finished goods for wholesale customers.

The **Freight desk** also serves grain and produce buyers, pasture and fibre buyers, and mixed larder buyers. Roll oats, pearl barley, press sunflower oil, spin yarn, make chèvre and oatcakes, or pack vegetables and larder assortments. A buyer change applies to the next booking.

The three districts have independent inventories, machinery, utilities and freight fleets. Upgrade each of six facility types through four levels. Buy grower inputs, transfer cargo between districts, invest in cold rooms, inspect a line’s bottleneck or prioritize its power supply. The rolling flow report shows actual production and shipments.

Hire nine departments at headquarters and add office space as they grow. The production office plans multistage recipes. Purchasing sources missing materials. Dispatch handles the freight order. Engineering, quality, people and research improve the lines. Finance provides working capital, while sales can clear excess goods. The national distributor charter requires twelve freight contracts, including two in each district.

**Established Cooperative** starts a separate save one simulated minute into an operating shift with automatic purchasing, production and freight. Its first minute of measured activity is visible in the [farm flow report](https://ianhuxx.github.io/idle-farm-simulator/?scenario=cooperative#flow). Switch back to the hand-grown Homestead in Settings. Original farm saves acquire the industrial expansion when loaded.

## Release and hosting

- **Offline.** Download `Fieldwork-offline.html` and open it in a modern desktop browser with JavaScript enabled. The file embeds every sprite, font, stylesheet and script. Export a save if your browser restricts storage for local files.
- **itch.io.** Upload `Fieldwork-itch.zip` as an HTML game and select **This file will be played in the browser**. The ZIP contains `index.html` at its root. A resizable embed at 1100 × 650 with fullscreen enabled works well. The interface adapts to phones and tablets. The listing kit includes ready-to-paste copy, a cover, five gameplay screenshots and both builds.
- **Static hosting.** Serve the contents of `dist/` at any path. The GitHub Pages branch contains these same files. The game runs entirely on the player's device.
- **Local development.** Run `python3 -m http.server 3000 --directory dist` and open `http://localhost:3000`.

## Source and verification

The contents of `dist/` are the editable source. There is no compilation step or runtime dependency.

| File | Role |
| --- | --- |
| `dist/sim.js`, `dist/economy.js` | Spot pricing, local buying windows, cart scheduling, county contracts and equipment |
| `dist/agriculture.js`, `dist/husbandry.js`, `dist/agriculture-ui.js` | Crop catalogue, seasonal growth, rotations, livestock groups, rations and the farm management screen |
| `dist/crew.js`, `dist/network.js` | Tile work, finite baskets, labor specialization, road graph, parcel geometry and telemetry |
| `dist/farm-plan.js` | Interactive land survey, road investments and historical farm reports |
| `dist/world.js` | Original procedural pixel landscape, artwork, animations and facility hit testing |
| `dist/industry.js` | Industrial recipes, offices, power, credit, procurement, cold storage and freight |
| `dist/industry-world.js`, `dist/industry-ui.js` | Three regional maps, office management, freight desk and production reports |
| `dist/app.js` | Controls, facility panels, marketplace, ledger and portable save files |
| `dist/style.css`, `dist/index.html` | Responsive interface and game shell |
| `dist/assets/` | Original pixel-art facility and interface sprites |
| `tests/simulation.test.cjs` | Production, accounting, persistence and full-campaign regression checks |

Run `node --test tests/*.test.cjs` with Node 18 or newer. Run `python3 scripts/package.py` to create the game downloads and the itch.io listing kit in `release/`.

Read the [Throughput systems analysis](docs/throughput-reference.md) for the order, scheduling, transport and finance decisions behind the farm control room. The production design takes inspiration from order fulfillment and transport constraints in [Throughput by Vayamos](https://vayamos.itch.io/throughput). Fieldwork uses its own code, graphics, crops, contracts and progression. DM Sans and DM Serif Text are bundled under the SIL Open Font License. Their license texts are included in `dist/fonts/` and the downloads.

To verify the offline download in Chromium, install Playwright for Python in your development environment, build the downloads, then run `python3 tests/offline_smoke.py`. This test runs the embedded document with networking disabled, imports genuine saves from versions 1–5, follows an in-transit load, collects the bakery payment, and checks the farm and factory controls on phone, tablet and desktop layouts. Run `python3 tests/enterprise_smoke.py` to check the crop and livestock controls. Run `python3 tests/control_room_smoke.py` to follow an automated first harvest through payment, a second harvest, and save recovery. Run `python3 tests/workspace_smoke.py` to verify the same interactive canvas stays visible through an equipment purchase, road changes, finance and factory operations at desktop and phone sizes. Run `node scripts/compare-dispatch.cjs` and `node scripts/compare-bays.cjs` for matched dispatch and loading-bay benchmarks. Run `node scripts/compare-crops.cjs` to compare actual yields, delivery times and cash earned from all eight spring plantings.

The GitHub Pages build includes the game and a downloads page on the same host. After committing a release, run `python3 scripts/publish_pages.py` to package it and publish the `gh-pages` branch through the configured Git origin. Every release archive contains editable browser source.
