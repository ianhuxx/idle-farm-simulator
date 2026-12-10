/* Farmstead desks read the same acreage, rations and buyer orders as the simulation. */
(function (root) {
  "use strict";

  const policyChoices = [
    ["off", "Off"],
    ["compost", "Compost only"],
    ["fertilizer", "Fertilizer only"],
    ["either", "Compost first, then fertilizer"],
  ];
  function orderLabel(S, order) {
    const task = S.crew.tasks[order.task];
    if (order.task === "sow")
      return task + " " + S.items[order.crop].name.toLowerCase();
    if (order.task === "plow" && Array.isArray(order.sowAfter))
      return task + " before sowing " + S.items[order.crop].name.toLowerCase();
    return task;
  }
  function stockControls(s, inputs, { btn, fmt }) {
    const { bagPrice, dosesPerBag, fertilizerDoses, compostDoses } = inputs;
    const reserved = s.crew.plots.reduce(
      (sum, plot) => sum + Object.keys(plot.order?.doses || {}).length,
      0,
    );
    const assigned = reserved
      ? `<p>Field crews hold ${reserved} reserved ${reserved === 1 ? "dose" : "doses"} for active jobs.</p>`
      : "";
    const buy = (bags) =>
      btn(
        "buyFertilizer",
        "Buy " +
          bags +
          (bags === 1 ? " bag" : " bags") +
          " · " +
          fmt(bags * bagPrice),
        "",
        bags,
        "secondary compact",
        s.cash < bags * bagPrice,
      );
    return `<div class="field-supplies"><div class="field-supply-counts"><span>Fertilizer <b>${fertilizerDoses} doses</b></span><span>Compost <b>${compostDoses} doses</b></span></div>${assigned}<p>One bag covers ${dosesPerBag} tiles. Each tile takes one dose per crop.</p><div class="field-supply-buys">${buy(1)}${buy(5)}</div></div>`;
  }

  function create(ctx) {
    const S = root.FarmSim;
    const { state, put, btn, select, gauge, fmt, icon, esc } = ctx;
    const yards = ["dairy", "coop"];
    let page = "seeds",
      seed = "",
      lastPlot = -1,
      yard = "dairy",
      animal = "dairy";

    const units = (n, word) => n + " " + word + (n === 1 ? "" : "s");
    const product = (key) => S.items[key].name;
    const percent = (n) => Math.round(n * 100) + "%";
    const changeRate = (n) =>
      (n >= 1 ? "+" : "") + Math.round((n - 1) * 100) + "%";
    const signed = (n) => (n > 0 ? "+" : "") + n;
    const seconds = (n) =>
      Number.isFinite(n) && n > 0 ? Math.ceil(n) + "s" : "—";
    function reset() {
      page = "seeds";
      seed = "";
      lastPlot = -1;
      yard = "dairy";
      animal = "dairy";
    }
    function showSpecies(key) {
      page = "yards";
      for (const k of yards) {
        const v = S.husbandry.view(state(), k);
        if (v.species.some((a) => a.key === key)) {
          yard = k;
          animal = key;
          return;
        }
      }
      yard = yards.includes(key) ? key : "dairy";
      animal = S.husbandry.view(state(), yard).species[0].key;
    }
    function showCatalog(key) {
      page = "seeds";
      lastPlot = state().crew.selected;
      seed = Object.hasOwn(S.agriculture.crops, key)
        ? key
        : state().crew.plots[lastPlot].next;
    }
    function art(key, fallback, size = "") {
      const url = root.FarmWorld?.itemArt?.(key);
      return `<span class="ag-art ${size}" data-palette="${esc(key)}">${
        url
          ? '<img src="' + esc(url) + '" alt="" draggable="false">'
          : icon(fallback)
      }</span>`;
    }
    function tab(type, key, label, active, css = "ag-tab", title = "") {
      return `<button type="button" class="${css}" data-ag="${type}" data-key="${esc(key)}" aria-pressed="${active}"${title ? ' aria-label="' + esc(title) + '"' : ""}>${label}</button>`;
    }
    function metric(label, value) {
      return `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
    }
    function heading(s) {
      return `<header class="ag-mast"><div><h2>Crops &amp; livestock</h2><p>${icon("sun")}${esc(S.season(s))} · Day ${S.day(s)} · ${esc(S.conditions(s))}</p></div>
        <nav class="ag-tabs" aria-label="Farmstead management">
        ${tab("page", "seeds", icon("sprout") + "Seed catalog", page === "seeds")}
        ${tab("page", "yards", icon("animal") + "Livestock yards", page === "yards")}</nav></header>`;
    }
    function tileMap(lot) {
      const geo = S.crew.geo;
      const [cols, rows] = geo.size(lot.tiles.length);
      const cells = lot.tiles
        .map((t, i) => {
          const [x, y] = geo.cell(i);
          return `<i data-phase="${esc(t.phase === "empty" && t.plowed ? "plowed" : t.phase)}" style="grid-column:${x + 1};grid-row:${y + 1}"></i>`;
        })
        .join("");
      return `<span class="ag-tile-map" aria-hidden="true" style="--cols:${cols};--rows:${rows}">${cells}</span>`;
    }
    function acreage(s) {
      const selected = s.crew.selected;
      const cards = s.crew.plots
        .map((lot, i) => {
          const ripe = lot.tiles.filter((t) => t.phase === "ready").length,
            planted = lot.tiles.filter((t) => t.phase !== "empty").length;
          const crops = new Map();
          for (const tile of lot.tiles) {
            if (tile.phase !== "empty")
              crops.set(tile.crop, (crops.get(tile.crop) || 0) + 1);
          }
          const mix = [...crops]
            .map(([key, n]) => n + " " + product(key).toLowerCase())
            .join(" · ");
          return `<button class="ag-plot" data-act="plot" data-val="${i}" aria-pressed="${i === selected}">
          ${tileMap(lot)}<span><b>${esc(S.crew.names[i])}</b><small>${planted} / ${lot.tiles.length} planted · ${ripe} ripe</small>${mix ? '<small class="ag-mix">' + esc(mix) + "</small>" : ""}</span></button>`;
        })
        .join("");
      const growing = s.crew.plots.reduce(
        (sum, p) => sum + p.tiles.filter((t) => t.phase === "growing").length,
        0,
      );
      const ripe = s.crew.plots.reduce(
        (sum, p) => sum + p.tiles.filter((t) => t.phase === "ready").length,
        0,
      );
      return `<section class="ag-parcels"><div class="ag-head"><h3>Field register</h3><small>${growing} growing · ${ripe} ripe across the farm</small></div><div class="ag-plot-grid">${cards}</div></section>`;
    }
    function buyers(s, key) {
      const day = S.day(s),
        price = S.price(s, key);
      const line = (label, value) =>
        `<li><span>${esc(label)}</span><strong>${esc(value)}</strong></li>`;
      const order = S.order(s),
        due = S.needed(s, key);
      let rows =
        line("In the hauling barn", units(s.stock[key], "unit")) +
        line("Market stall today", fmt(price) + " / unit");
      if (s.contract.accepted && due)
        rows += line(order.name, units(due, "unit") + " still needed");
      const offers = S.economy.offers(s).filter((o) => o.item === key);
      for (const o of offers)
        rows += line(
          o.name,
          o.remaining + " open · " + fmt(o.unit) + " / unit",
        );
      for (const o of S.economy
        .offers(s, day + 1)
        .filter((o) => o.item === key))
        rows += line(
          o.name + " tomorrow",
          o.limit + " wanted · " + fmt(o.unit) + " / unit",
        );
      return `<div class="ag-buyers"><div class="ag-head"><h4>Buyers</h4><button data-do="market" class="ag-text-link">Open market ${icon("chev")}</button></div><ul>${rows}</ul></div>`;
    }
    function cropDetails(s, key) {
      const lot = s.crew.plots[s.crew.selected],
        name = S.crew.names[s.crew.selected];
      const c = S.agriculture.crops[key],
        p = S.agriculture.profile(s, key),
        bare = lot.tiles.filter((t) => t.phase === "empty").length;
      const inputs = S.agriculture.inputs(s, s.crew.selected);
      const fieldSize = lot.tiles.length,
        seedCost = S.agriculture.seedCost(key, fieldSize);
      const orderCost = S.agriculture.seedCost(key, bare);
      const spot = S.economy.quote(s, key, p.baseYield).total - seedCost;
      const affected = p.repeat + p.breaks;
      const history = affected
        ? units(p.repeat, "tile") +
          " repeat this family and " +
          units(p.breaks, "tile") +
          " change family."
        : "This field has no previous crop family recorded.";
      const selectSeed = btn(
        "crop",
        "Use " + c.name.toLowerCase() + " on " + name,
        "field",
        key,
        "primary",
      );
      const sow = btn(
        "sow",
        bare === 0
          ? "No bare tiles"
          : "Sow " +
              c.name.toLowerCase() +
              " · " +
              (orderCost ? fmt(orderCost) : "free seed"),
        "field",
        "",
        "primary",
        !!lot.order || bare === 0 || s.cash < orderCost,
      );
      return `<section class="sheet ag-detail"><header class="ag-specimen">${art(key, "sprout", "ag-large")}
        <div><p class="ag-kicker">${esc(c.family)} · Seed</p><h3>${esc(c.name)}</h3><p>${esc(c.use)}</p></div></header>
        <div class="ag-actionbar"><div><b>${esc(product(lot.next))} seed selected</b><small>${lot.order ? esc(orderLabel(S, lot.order)) + " · " + lot.order.done + " / " + lot.order.total + " tiles" : units(inputs.plowed, "plowed tile") + " · " + inputs.uncultivated + " need plowing"}</small></div>${lot.next === key ? sow : selectSeed}</div>
        <dl class="ag-metrics">${metric("Best seasons", c.preferred.join(" / "))}${metric("Time to ripen", seconds(p.seconds))}${metric("Full field harvest", units(p.baseYield, "unit"))}${metric("Seed for " + fieldSize + " tiles", fmt(seedCost))}</dl>
        <div class="ag-crop-plan"><div class="ag-head"><h4>${esc(name)} forecast</h4><small>${esc(S.season(s))} · soil ${Math.round(p.meanSoil)}%</small></div>
        <dl class="ag-list">${metric("Dry harvest without dressing", units(p.untreatedYield, "unit"))}${metric("Dry harvest with all tiles dressed", units(p.fertilizedYield, "unit"))}${metric("Seasonal growth", changeRate(p.seasonRate))}${metric("Rotation growth", changeRate(p.rotation))}${metric("Soil after harvest", signed(c.soil) + " points / tile")}${metric("Spot revenue less seed", fmt(spot))}</dl>
        <p class="ag-note">${esc(history)} The forecast uses a full dry field. Sowing includes a plowing pass wherever soil is unprepared.</p></div>

        ${buyers(s, key)}</section>`;
    }
    function catalog(s) {
      if (
        lastPlot !== s.crew.selected ||
        !Object.hasOwn(S.agriculture.crops, seed)
      )
        showCatalog();
      const lot = s.crew.plots[s.crew.selected];
      const entries = Object.entries(S.agriculture.crops)
        .map(([key, c]) => {
          const selected = lot.next === key;
          return tab(
            "seed",
            key,
            `${art(key, "sprout")}<span class="ag-card-copy"><b>${esc(c.name)}</b><small>${selected ? "Selected seed" : esc(c.family)}</small></span>`,
            key === seed,
            "ag-choice",
            c.name + ", inspect seed",
          );
        })
        .join("");
      return (
        acreage(s) +
        `<div class="ag-layout"><section class="sheet ag-library"><div class="ag-head"><h3>Seed catalog</h3><small>${units(Object.keys(S.agriculture.crops).length, "crop")}</small></div><div class="ag-items" aria-label="Inspect a crop">${entries}</div></section>${cropDetails(s, seed)}</div>`
      );
    }
    function yardStrip(s) {
      const cards = yards
        .map((k) => {
          const v = S.husbandry.view(s, k);
          const desc = v.built
            ? v.occupied + " / " + units(v.capacity, "group") + " housed"
            : "Build · " + fmt(S.crew.buildCosts[k]);
          return tab(
            "yard",
            k,
            `${art(k, "animal")}<span><b>${esc(S.facilities[k].name)}</b><small>${esc(desc)}</small></span>`,
            k === yard,
            "ag-yard-choice",
          );
        })
        .join("");
      return `<section class="ag-parcels"><div class="ag-head"><h3>Livestock yards</h3></div><div class="ag-yard-grid">${cards}</div></section>`;
    }
    function penControls(s, v) {
      const yardName = S.facilities[v.yard].name;
      if (!v.built)
        return `<div class="ag-actions-panel"><h4>Open this yard</h4><p class="ag-note">Construction includes the first group of ${v.yard === "dairy" ? "cows" : "hens"}.</p>${btn("build", "Build " + yardName.toLowerCase() + " · " + fmt(S.crew.buildCosts[v.yard]), v.yard, "", "primary", s.cash < S.crew.buildCosts[v.yard])}</div>`;
      const expand = v.expansionPrice
        ? btn(
            "livestockSpace",
            "Add 2 spaces · " + fmt(v.expansionPrice),
            v.yard,
            "",
            "secondary compact",
            s.cash < v.expansionPrice,
          )
        : "";
      const steward = v.steward
        ? ""
        : btn(
            "yardSteward",
            "Hire yard steward · " + fmt(v.stewardPrice),
            v.yard,
            "",
            "secondary compact",
            s.cash < v.stewardPrice,
          );
      return `<div class="ag-actions-panel"><div class="ag-head"><h4>Yard management</h4><small>Level ${v.level}</small></div><p class="ag-note">${units(v.capacity - v.occupied, "group space")} free. ${v.steward ? "The steward tends low-comfort animals for $2 per group per visit." : "The steward visits at 65% comfort or lower for $2 per group."}</p>
      <div class="ag-buttons">${expand}${steward}<button data-facility="${v.yard}" class="ag-text-link">Equipment &amp; maintenance ${icon("chev")}</button></div></div>`;
    }
    function stockControls(s, v, a) {
      const label =
        "Stock " + a.headsPerGroup + " " + a.unitLabel + " · " + fmt(a.price);
      const room = units(a.headroom, "group space") + " available";
      return `<div class="ag-actionbar"><div><b>${a.heads} ${esc(a.unitLabel)} in yard</b><small>${v.built ? esc(room) : "Build this yard to stock animals"}</small></div>
        ${btn("stockAnimal", label, a.key, "", "secondary compact", !a.canStock)}</div>`;
    }
    function animalDetails(s, v, a) {
      const quote = S.price(s, a.item),
        yieldLabel = units(a.count ? a.yield : a.batch, "unit") + " / cycle";
      const factories = root.FactorySim;
      const outputs = [
        ...new Set(
          Object.values(factories.recipes)
            .filter((r) => r.input[a.item])
            .map((r) => factories.names[r.out]),
        ),
      ];
      const current = a.rations.find((r) => r.id === a.ration);
      let care = "";
      if (v.built && a.count > 0) {
        const options = a.rations.map((r) => [r.id, r.name]);
        const ration = select(
          "ration",
          a.key,
          "Next feeder fill",
          options,
          a.ration,
        );
        const auto = [];
        if (v.level >= 2)
          auto.push(
            btn(
              "animalAutomation",
              a.autoCollect ? "Auto-collection on" : "Auto-collection off",
              a.key,
              "collect",
              "secondary compact",
            ),
          );
        if (v.level >= 3)
          auto.push(
            btn(
              "animalAutomation",
              a.autoFeed ? "Auto-feed on" : "Auto-feed off",
              a.key,
              "feed",
              "secondary compact",
            ),
          );
        care = `<div class="ag-cycle"><div class="ag-head"><h4>Production cycle</h4><strong>${percent(a.progress)}</strong></div>${gauge(a.progress, "Production cycle")}
          <div class="ag-cycle-strip"><span><b>${a.feed} / ${a.feedMax}</b> feeder</span><span><b>${a.care}%</b> comfort</span><span><b>${a.ready}</b> ready</span><span><b>${a.feedPerCycle}</b> feed / cycle</span></div></div>
          <div class="ag-ration">${ration}<p class="ag-note">${esc(current.ingredients)} · ${units(current.portions, "portion")} per fill · ${Math.round(current.quality * 100)}% base feed quality</p>
          <div class="ag-buttons">${btn("feed", esc(a.feedLabel), a.key, "", "secondary compact", !a.canFeed)}${btn("care", esc(a.careLabel), a.key, "", "secondary compact", !a.canCare)}${btn("collect", "Collect " + a.ready + " " + product(a.item).toLowerCase(), a.key, "", "primary compact", !a.canCollect)}${auto.join("")}</div></div>`;
      }
      return `<section class="sheet ag-detail"><header class="ag-specimen">${art(a.key, "animal", "ag-large")}<div><p class="ag-kicker">${esc(S.facilities[v.yard].name)}</p><h3>${esc(a.name)}</h3><p>${esc(a.status)}</p></div></header>
        <dl class="ag-metrics">${metric("Product", product(a.item))}${metric("Spot price", fmt(quote) + " / unit")}${metric(a.count ? "Group output" : "One group", yieldLabel)}${metric(a.count ? "Cycle time" : "Base cycle", seconds(a.count ? a.cycleSeconds : a.seconds))}</dl>
        <p class="ag-use">${outputs.length ? "Regional processing uses " + esc(product(a.item).toLowerCase()) + " for " + esc(outputs.join(", ").toLowerCase()) + "." : ""}</p>
        ${care}${stockControls(s, v, a)}${penControls(s, v)}${buyers(s, a.item)}</section>`;
    }
    function herds(s) {
      const v = S.husbandry.view(s, yard);
      const focused = v.species.find((a) => a.key === animal) || v.species[0];
      const cards = v.species
        .map((a) =>
          tab(
            "animal",
            a.key,
            `${art(a.key, "animal")}<span class="ag-card-copy"><b>${esc(a.name)}</b><small>${a.heads} in yard · ${esc(product(a.item))}</small></span>`,
            a.key === focused.key,
            "ag-choice",
            a.name + ", inspect livestock",
          ),
        )
        .join("");
      return (
        yardStrip(s) +
        `<div class="ag-layout"><section class="sheet ag-library"><div class="ag-head"><h3>Stock book</h3><small>${v.occupied} / ${v.capacity} spaces</small></div><div class="ag-items" aria-label="Inspect livestock">${cards}</div></section>${animalDetails(s, v, focused)}</div>`
      );
    }
    function facilityLink(key) {
      return `<button type="button" data-yard-link="${esc(key)}" class="secondary compact">${icon("animal")} Manage livestock</button>`;
    }
    function render() {
      const s = state();
      put(
        document.getElementById("agriculture-desk"),
        `<div class="ag-desk">${heading(s)}${page === "seeds" ? catalog(s) : herds(s)}</div>`,
      );
    }
    function click(b) {
      const kind = b.dataset.ag;
      if (!kind) return false;
      const key = b.dataset.key;
      if (kind === "page") page = key === "yards" ? "yards" : "seeds";
      if (kind === "seed") seed = key;
      if (kind === "yard" || kind === "animal") showSpecies(key);
      render();
      return true;
    }
    return {
      render,
      click,
      change: () => false,
      reset,
      showSpecies,
      showCatalog,
      facilityLink,
    };
  }
  root.AgricultureUI = { create, policyChoices, stockControls, orderLabel };
})(typeof window !== "undefined" ? window : globalThis);
