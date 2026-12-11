# Fieldwork

A single-player farming business simulator in a detailed isometric pixel-art landscape. Name your farm, buy your first parcel and choose what the farmer grows. Expand into animal husbandry, processing and freight while the people and vehicles carry out your decisions.

[Play Homestead](https://ianhuxx.github.io/idle-farm-simulator/?scenario=homestead#estate) · [Play Established Cooperative](https://ianhuxx.github.io/idle-farm-simulator/?scenario=cooperative#industry) · [Explore crops and livestock](https://ianhuxx.github.io/idle-farm-simulator/?scenario=cooperative#agriculture) · [Download the game](https://ianhuxx.github.io/idle-farm-simulator/downloads/) · [Research and design](docs/design.md)

![A working homestead with the fields and farm management desk in view](media/fieldwork-gameplay.jpg)

## Start playing

The Homestead opens on a farmhouse and meadow. At Headquarters, enter a farm name and compare three deed sizes and eight crops. You start with $1,250 in equity. Each proposal shows the purchase price, seed bill, expected yield, buyer price and remaining cash. Pay for the land in full or finance half. The clock starts when you sign.

Your farmer plows, sows, tends, harvests and carries the crop home under a repeating field assignment. Each harvest leaves stubble to plow again. In the field controls, choose no dressing, livestock compost, purchased fertilizer, or compost first. A $12 bag covers twelve tiles. Automatic work uses stock on hand and continues planting when supplies run out. Choose a fixed cooperative price, accept fluctuating spot prices, or keep a crop for feed and processing. Cash arrives with the cart at the buyer. Use **Headquarters → Fields** to change subsequent plantings, **Land** to buy a neighboring parcel with access, **Finance** to borrow or repay, and **Climate** to check the forecast and fund protection.

The farm stays in view while you shop for tools, inspect a worker or read a report. On phones the selected tool opens below the farm. Select the farmer and choose **Watch worker** for a close view of the job. **Fit farm** frames your headquarters and fields again.

On desktop, drag either divider to resize a sidebar. You can also focus a divider and use the arrow keys. Double-click it or press **Home** to restore its standard width. **F** toggles a map-focused layout and restores your chosen panels when pressed again. **Space** pauses, and **1**, **2**, and **4** change simulation speed.

[Watch the farm run while its management tools are open](media/fieldwork-workspace.webp)

## Farm systems

| Decision | Effect |
| --- | --- |
| Plant eight crops | Grow wheat, corn, clover, oats, barley, field peas, potatoes and sunflowers. Compare seed cost on the selected acreage, seasonal speed, dry yield and likely receipts. Changing crop families affects the next planting. |
| Water and fertilize | Water accelerates growth and improves yield. Choose a nutrient source for each field and buy fertilizer by the bag. The crew dresses individual tiles until supplies run out. Rain speeds crop growth. |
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
| Measure production | Compare 1, 3 and 10 simulation minutes of harvests, arrivals, dispatches, traffic, crew time, fleet usage and cash flow. Record a baseline and compare results after an investment. Field conditions shows the live ground, prepared tiles, standing crops and estimated yield parcel by parcel. |

The **Ledger** carries actual input and processing costs through recipes and transfers. Inspect individual order contribution, cash movement, accrued profit, and the last fourteen accounting days. The industrial **Freight desk** and **Flow report** trace each ingredient through the warehouse, running batches and incoming freight. Office decisions explain purchases, skipped loads and upcoming arrivals.

A hand harvest unlocks the tractor. Three completed contracts unlock advanced equipment. A farm day lasts 180 simulation seconds. Each seven-day season contributes to a four-season year. The clock pauses while the tab is hidden or closed. Saves are local to the browser and game address. Use **Settings → Export save** and **Import save** to transfer a farm.

## Industrial expansion

[Open the cooperative’s production schedule](https://ianhuxx.github.io/idle-farm-simulator/?scenario=cooperative#industry/0/schedule)

Before booking, select a buyer in **Production schedule**. Compare the time of the last delivery with the deadline and inspect expected revenue, the carried cost of goods and contribution. Compare growing or drawing farm inputs with purchasing supplies. The estimate replays the farm in quarter-second steps and assumes the displayed sourcing and office policies continue. When those policies cannot fulfill the order, inspect the missing input or work that needs a player instruction.

![A sourcing forecast beside the working district](media/fieldwork-schedule.jpg)

An operating district can serve three buyers at once. Change their priority, queue recipes at individual plants and inspect the depot when finished goods wait for handling. Goods already shipped keep their buyer. The last delivery settles each booking separately, including its own product costs and any on-time bonus.

![Two loading bays work on separate trucks at Clover Railhead while another shipment waits](media/fieldwork-industry.jpg)

After delivering 12 units under standing sales agreements or completing the first bakery order, open **Industry** and lease Clover Railhead. Start with eight wheat, a roller mill, a powerhouse and a freight depot. Complete the first flour consignment, build a creamery and bakery, then pack finished goods for wholesale customers.

The **Freight desk** also serves grain and produce buyers, pasture and fibre buyers, and mixed larder buyers. Roll oats, pearl barley, press sunflower oil, spin yarn, make chèvre and oatcakes, or pack vegetables and larder assortments. A buyer change applies to the next booking.

The three districts have independent inventories, machinery, utilities and freight fleets. Upgrade each of six facility types through four levels. Buy grower inputs, transfer cargo between districts, invest in cold rooms, inspect a line’s bottleneck or prioritize its power supply. The rolling flow report shows actual production and shipments.

Hire nine departments at headquarters and add office space as they grow. The production office plans multistage recipes. Purchasing sources missing materials. Dispatch handles the freight order. Engineering, quality, people and research improve the lines. Finance provides working capital, while sales can clear excess goods. The national distributor charter requires twelve freight contracts, including two in each district.

**Established Cooperative** starts a separate save one simulated minute into an operating shift with automatic purchasing, production and freight. Its first minute of measured activity is visible in the [farm flow report](https://ianhuxx.github.io/idle-farm-simulator/?scenario=cooperative#flow). Switch back to the hand-grown Homestead in Settings. Original farm saves acquire the industrial expansion when loaded.

## Release and hosting

- **Offline.** Download `Fieldwork-offline.html` and open it in a modern desktop browser with JavaScript enabled. The file embeds every sprite, font, stylesheet and script. Export a save if your browser restricts storage for local files.
- **itch.io.** Upload `Fieldwork-itch.zip` as an HTML game and select **This file will be played in the browser**. The ZIP contains `index.html` at its root. The layout follows the dimensions of the game iframe. Use a 960 × 540 or 1100 × 650 player and enable optional fullscreen. Short landscape players retain a map beside their controls. The listing kit includes ready-to-paste copy, a cover, seven gameplay screenshots, two animations and both builds.
- **Static hosting.** Serve the contents of `dist/` at any path. The GitHub Pages branch contains these same files. The game runs entirely on the player's device.
- **Local development.** Run `python3 -m http.server 3000 --directory dist` and open `http://localhost:3000`.

## Source and verification

The game runs directly from the editable source in `dist/`. To regenerate the original pixel-art farm sprites, run `python3 scripts/art/estate_sprites.py` with Pillow installed. The downloadable games already contain the artwork.

| File | Role |
| --- | --- |
| `dist/sim.js`, `dist/economy.js` | Spot pricing, local buying windows, cart scheduling, county contracts and equipment |
| `dist/agriculture.js`, `dist/husbandry.js`, `dist/agriculture-ui.js` | Crop catalogue, seasonal growth, rotations, livestock groups, rations and the farm management screen |
| `dist/crew.js`, `dist/network.js` | Tile work, finite baskets, labor specialization, road graph, parcel geometry and telemetry |
| `dist/farm-plan.js` | Interactive land survey, road investments and historical farm reports |
| `dist/estate.js`, `dist/estate-ui.js` | Founding, owned parcels, field agreements, climate technology and operating credit |
| `dist/estate-world.js`, `dist/estate-actors.js` | Farm projection, high-resolution environments, moving people, machinery, lighting and selection |
| `dist/industry.js` | Industrial recipes, offices, power, credit, procurement, cold storage and freight |
| `dist/production-orders.js`, `dist/freight-yard.js` | District buyer priorities, plant batches, mobile forklifts, loading bays and receiving queues |
| `dist/order-forecast.js`, `dist/production-ui.js` | Read-only planning simulations, sourcing comparisons, timelines and district receipts |
| `dist/industry-world.js`, `dist/industry-ui.js` | Three regional maps, office management, freight desk and production reports |
| `dist/app.js` | Controls, facility panels, marketplace, ledger and portable save files |
| `dist/style.css`, `dist/index.html` | Responsive interface and game shell |
| `dist/assets/` | Original pixel-art farmhouse, meadow, facilities, crop specimens and interface art |
| `tests/simulation.test.cjs` | Production, accounting, persistence and full-campaign regression checks |

Run `node --test tests/*.test.cjs` with Node 18 or newer. Run `python3 scripts/package.py` to create the game downloads and the itch.io listing kit in `release/`.

Read the [Throughput systems analysis](docs/throughput-reference.md) for the order, scheduling, transport and finance decisions behind the farm control room. The production design takes inspiration from order fulfillment and transport constraints in [Throughput by Vayamos](https://vayamos.itch.io/throughput). Fieldwork uses its own code, graphics, crops, contracts and progression. DM Sans and DM Serif Text are bundled under the SIL Open Font License. Their license texts are included in `dist/fonts/` and the downloads.

To verify the offline download in Chromium, install Playwright for Python in your development environment, build the downloads, then run `python3 tests/offline_smoke.py`. This test runs the embedded document with networking disabled, imports genuine saves from versions 1–5, follows an in-transit load, collects the bakery payment, and checks the farm and factory controls on phone, tablet and desktop layouts. Run `python3 tests/enterprise_smoke.py` to check the crop and livestock controls. Run `python3 tests/control_room_smoke.py` to follow an automated first harvest through payment, a second harvest, and save recovery. Run `python3 tests/workspace_smoke.py` to verify the same interactive canvas stays visible through an equipment purchase, road changes, finance and factory operations at desktop and phone sizes. Run `node scripts/compare-dispatch.cjs` and `node scripts/compare-bays.cjs` for matched dispatch and loading-bay benchmarks. Run `node scripts/compare-crops.cjs` to compare actual yields, delivery times and cash earned from all eight spring plantings.

The GitHub Pages build includes the game and a downloads page on the same host. After committing a release, run `python3 scripts/publish_pages.py` to package it and publish the `gh-pages` branch through the configured Git origin. Every release archive contains editable browser source.

Run `node scripts/compare-field-care.cjs` to compare the same wheat harvest with no dressing, an empty fertilizer store and one purchased bag. Run `node scripts/compare-estates.cjs` to replay the first two days for each of the eight crops. The report records actual seed prices, sales receipts and cash on hand. Check the named farm and funding journey with `python3 tests/estate_business_smoke.py` and actual nested iframe sizes with `python3 tests/embed_smoke.py`. Run `python3 tests/watch_worker_smoke.py` to check the close camera on desktop and phone. Run `python3 tests/tillage_smoke.py` to follow explicit supply purchases, plowing and consecutive harvests through the controls.

Run `node scripts/compare-production.cjs` to compare forecast deliveries against actual paid receipts as you change buyer priority and sourcing. Run `python3 tests/production_smoke.py` after packaging to play through forecasts, buyer competition, plant queues, loading upgrades and a saved v9 shipment in Chromium. Run `python3 tests/freight_yard_map_smoke.py` to verify that each queued load and loading bay can be selected on the compact map.
