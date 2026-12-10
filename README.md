# Fieldwork · Clover Creek Farm

A playable, single-player pixel-art farm logistics game. Start with hand tools and a handcart. Grow and care for crops, keep animals fed, and deliver six county contracts to earn a blue ribbon. The farm stays open after the fair.

[Play in the browser](https://ianhuxx.github.io/idle-farm-simulator/) · [Download the game](https://github.com/ianhuxx/idle-farm-simulator/releases/latest)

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
| `dist/app.js` | Controls, facility panels, marketplace, ledger and portable save files |
| `dist/style.css`, `dist/index.html` | Responsive interface and game shell |
| `dist/assets/` | Original pixel-art facility and interface sprites |
| `tests/simulation.test.cjs` | Production, accounting, persistence and full-campaign regression checks |

Run `node --test tests/simulation.test.cjs` with Node 18 or newer. Run `python3 scripts/package.py` to create both release downloads in `release/`.

The production design takes inspiration from order fulfillment and transport constraints in [Throughput by Vayamos](https://vayamos.itch.io/throughput). Fieldwork uses its own code, graphics, crops, contracts and progression. DM Sans and DM Serif Text are bundled under the SIL Open Font License. Their license texts are included in `dist/fonts/` and the downloads.

To verify the offline download in Chromium, install Playwright for Python in your development environment, build the downloads, then run `python3 tests/offline_smoke.py`. This optional test runs the embedded document with networking disabled, buys a tractor, transfers a save and checks all three views at four screen sizes.
