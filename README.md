# Fieldwork · Clover Creek Farm

A single-player pixel-art farming and industrial logistics game. Start with hand tools and a handcart. Grow into an automated farm, run regional food factories and ship finished goods through a three-district freight network.

[Play Homestead](https://ianhuxx.github.io/idle-farm-simulator/?scenario=homestead#farm) · [Play Established Cooperative](https://ianhuxx.github.io/idle-farm-simulator/?scenario=cooperative#industry) · [Download the game](https://ianhuxx.github.io/idle-farm-simulator/downloads/) · [Research and design](docs/design.md)

![Clover Creek Farm with its wheat field, dairy pasture, hauling barn and delivery contract](media/fieldwork-gameplay.jpg)

## Start playing

Select **Harvest ready** on the map and hand-harvest the wheat. The cart will bring it to the barn four units at a time. Open **Village bakery** in the contract panel and dispatch wheat as it arrives. The bakery pays when all 12 units reach the market.

Choose the next crop, sow the empty field, and water it. Open a building on the map or use its facility card to manage it. The field guide covers the full production chain. Space pauses, and 1, 2, and 4 change simulation speed.

## Farm systems

| Decision | Effect |
| --- | --- |
| Plant wheat, corn, or clover | Wheat becomes flour, corn earns higher market prices, and clover restores fertility and feeds animals. |
| Water and fertilize | Water accelerates growth and improves yield. Livestock compost or purchased fertilizer restores soil fertility. Rain speeds crop growth. |
| Raise cows and hens | Feed and comfort govern production. Collecting milk or eggs also gives compost. |
| Invest in equipment | Grow from hand tools to a tractor that resows, then to autonomous harvesting. Barns, mills, pastures, coops and the market each have three equipment tiers. |
| Route carts | Pickups compete for finite carts and barn space. Choose the pickup priority, increase loads or expand storage. Outgoing deliveries load first. |
| Process and sell | Turn two wheat into one flour. Lock in daily prices or fill multi-product contracts. On-time contracts earn an extra 15%. |
| Maintain the farm | Equipment wear slows production. Feed animals, service machines, reserve grain and manage working capital. |
| Measure production | Inspect pending pickups and trips, last-minute throughput, stored inventory, transactions and net earnings. |

A hand harvest unlocks the tractor. Three completed contracts unlock advanced equipment. A farm day lasts 180 simulation seconds. Each seven-day season contributes to a four-season year. The clock pauses while the tab is hidden or closed. Saves are local to the browser and game address. Use **Settings → Export save** and **Import save** to transfer a farm.

## Industrial expansion

![Clover Railhead with three production lines running and a freight order for butter and bread](media/fieldwork-industry.jpg)

After delivering the first bakery order, open **Industry** and lease Clover Railhead. Start with eight wheat, a roller mill, a powerhouse and a freight depot. Complete the first flour consignment, build a creamery and bakery, then pack finished goods for wholesale customers.

The three districts have independent inventories, machinery, utilities and freight fleets. Upgrade each of six facility types through four levels. Buy grower inputs, transfer cargo between districts, invest in cold rooms, inspect a line’s bottleneck or prioritize its power supply. The rolling flow report shows actual production and shipments.

Hire nine departments at headquarters and add office space as they grow. The production office plans multistage recipes. Purchasing sources missing materials. Dispatch handles the freight order. Engineering, quality, people and research improve the lines. Finance provides working capital, while sales can clear excess goods. The national distributor charter requires twelve freight contracts, including two in each district.

**Established Cooperative** starts a separate save with automatic purchasing, production and freight already running. Switch back to the hand-grown Homestead in Settings. Original farm saves acquire the industrial expansion when loaded.

## Release and hosting

- **Offline.** Download `Fieldwork-offline.html` and open it in a modern desktop browser with JavaScript enabled. The file embeds every sprite, font, stylesheet and script. Export a save if your browser restricts storage for local files.
- **itch.io.** Upload `Fieldwork-itch.zip` as an HTML game and select **This file will be played in the browser**. The ZIP contains `index.html` at its root. A resizable embed with fullscreen enabled works well. The interface adapts to phones and tablets.
- **Static hosting.** Serve the contents of `dist/` at any path. The GitHub Pages branch contains these same files. The game runs entirely on the player's device.
- **Local development.** Run `python3 -m http.server 3000 --directory dist` and open `http://localhost:3000`.

## Source and verification

The contents of `dist/` are the editable source. There is no compilation step or runtime dependency.

| File | Role |
| --- | --- |
| `dist/sim.js` | Economy, fields, livestock, logistics, orders, wear, and equipment tiers |
| `dist/world.js` | Original procedural pixel landscape, artwork, animations and facility hit testing |
| `dist/industry.js` | Industrial recipes, offices, power, credit, procurement, cold storage and freight |
| `dist/industry-world.js`, `dist/industry-ui.js` | Three regional maps, office management, freight desk and production reports |
| `dist/app.js` | Controls, facility panels, marketplace, ledger and portable save files |
| `dist/style.css`, `dist/index.html` | Responsive interface and game shell |
| `dist/assets/` | Original pixel-art facility and interface sprites |
| `tests/simulation.test.cjs` | Production, accounting, persistence and full-campaign regression checks |

Run `node --test tests/*.test.cjs` with Node 18 or newer. Run `python3 scripts/package.py` to create both release downloads in `release/`.

The production design takes inspiration from order fulfillment and transport constraints in [Throughput by Vayamos](https://vayamos.itch.io/throughput). Fieldwork uses its own code, graphics, crops, contracts and progression. DM Sans and DM Serif Text are bundled under the SIL Open Font License. Their license texts are included in `dist/fonts/` and the downloads.

To verify the offline download in Chromium, install Playwright for Python in your development environment, build the downloads, then run `python3 tests/offline_smoke.py`. This optional test runs the embedded document with networking disabled, buys a tractor, transfers a save and checks the farming and industrial views across phone, tablet and desktop sizes.

The GitHub Pages build includes the game and a downloads page on the same host. After committing a release, run `python3 scripts/publish_pages.py` to package it and publish the `gh-pages` branch through the configured Git origin. Every release archive contains editable browser source.
