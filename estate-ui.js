/* Farmhouse deed, crop mandates, business credit and farm-wide improvements. */
(function (root) {
  "use strict";
  const sections = [
    ["fields", "Fields"],
    ["land", "Land"],
    ["capital", "Finance"],
    ["research", "Climate"],
  ];
  const defaultOffer = () => ({
    package: "small",
    crop: "wheat",
    buyer: "cooperative",
    funding: "cash",
  });
  function create(ctx) {
    const S = root.FarmSim;
    const { state, put, esc, fmt, icon, btn, gauge, perform, go, inspect } =
      ctx;
    let tab = "fields",
      draftName = "",
      offer = defaultOffer();
    const count = (n, k) => n + " " + k + (n === 1 ? "" : "s");
    const cropName = (k) => S.items[k].name;
    const percent = (n) => Math.round(n * 100) + "%";
    const rate = (n) => Number((n * 100).toFixed(2)) + "%";
    const cash = (n) => (n < 0 ? "−" + fmt(-n) : fmt(n));
    const cropChoices = () => Object.keys(S.crops).map((k) => [k, cropName(k)]);
    const buyerChoices = (v) => v.buyers.map((b) => [b.id, b.name]);
    const nameForBuyer = (v, k) =>
      v.buyers.find((b) => b.id === k)?.name || "Manual dispatch";
    const validName = (n) =>
      n.trim().length > 0 &&
      n.trim().length <= 48 &&
      !/[\u0000-\u001f\u007f]/.test(n);
    const pick = (key, label, options, value) =>
      select('data-estate-pick="' + key + '"', label, options, value);
    const detail = (label, text) =>
      `<div><dt>${esc(label)}</dt><dd>${esc(text)}</dd></div>`;
    const hint = (text) => `<p class="estate-note">${esc(text)}</p>`;
    const act = (verb, label, key = "", value = "", disabled = false) =>
      btn(
        verb,
        esc(label),
        key,
        value,
        "secondary compact estate-action",
        disabled,
      );
    function reset() {
      tab = "fields";
      draftName = "";
      offer = defaultOffer();
    }
    function showTab(next) {
      tab = sections.some(([id]) => id === next) ? next : "fields";
    }
    function select(attrs, label, options, value) {
      return `<label class="estate-label"><span>${esc(label)}</span><select ${attrs} aria-label="${esc(label)}">${options
        .map(
          ([k, title]) =>
            `<option value="${esc(k)}"${k === value ? " selected" : ""}>${esc(title)}</option>`,
        )
        .join("")}</select></label>`;
    }
    function art(key) {
      const uri = root.FarmWorld.itemArt(key);
      return `<span class="estate-art"><img src="${esc(uri)}" alt="" draggable="false"></span>`;
    }
    function nav() {
      return `<nav class="estate-departments" aria-label="Headquarters departments">${sections
        .map(
          ([key, label]) =>
            `<button type="button" data-estate-tab="${key}"${tab === key ? ' aria-current="page"' : ""}>${esc(label)}</button>`,
        )
        .join("")}</nav>`;
    }
    function mast(title, sub, aside) {
      return `<header class="estate-mast"><div><p>${esc(sub)}</p><h2>${esc(title)}</h2></div><div class="estate-mast-value">${aside}</div></header>`;
    }
    function spendable(s, f) {
      return (
        `<small>Cash on hand</small><strong>${fmt(s.cash)}</strong>` +
        (f.debt > 0 ? `<span>${fmt(f.debt)} debt</span>` : "")
      );
    }
    function offerEditor(s, v, first) {
      if (!v.packages.some((p) => p.id === offer.package))
        offer.package = v.packages[0].id;
      const q = S.estate.quote(
        s,
        offer.package,
        offer.crop,
        offer.buyer,
        offer.funding,
      );
      const land = v.packages.find((p) => p.id === offer.package),
        crop = cropName(offer.crop);
      const packages = v.packages.map((p) => [
        p.id,
        p.name + " · " + fmt(p.price),
      ]);
      const fields =
        (first
          ? `<label class="estate-label estate-name"><span>Farm name</span><input data-estate-name type="text" required maxlength="48" placeholder="e.g. Alder Hollow Farm" autocomplete="off" aria-label="Farm name" value="${esc(draftName)}"></label>`
          : "") +
        pick("package", "Land package", packages, offer.package) +
        pick(
          "crop",
          first ? "First crop" : "Field crop",
          cropChoices(),
          offer.crop,
        ) +
        pick("buyer", "Harvest outlet", buyerChoices(v), offer.buyer) +
        pick(
          "funding",
          "Payment",
          [
            ["cash", "Pay in full"],
            ["loan", "Finance 50%"],
          ],
          offer.funding,
        );
      const reason = !q.canAfford
        ? q.borrowed > v.finance.available
          ? "The loan exceeds the available credit line."
          : q.remaining < 0
            ? "The land payment needs " + fmt(-q.remaining) + " more cash."
            : q.remaining < q.seed
              ? "The first sowing needs " +
                fmt(q.seed - q.remaining) +
                " more cash after signing."
              : "The farm needs more cash or available credit."
        : first && !validName(draftName)
          ? "Enter a farm name to sign the deed."
          : "";
      const harvest =
        q.units === q.wateredUnits
          ? count(q.units, "unit")
          : q.units + " dry · " + q.wateredUnits + " watered";
      const terms =
        q.borrowed > 0
          ? "Borrow " +
            fmt(q.borrowed) +
            " at " +
            rate(v.finance.rate) +
            " per farm day. Estimated next interest charge on total debt is " +
            fmt(q.interest) +
            "."
          : "Optional financing covers half the land price at " +
            rate(v.finance.rate) +
            " per farm day.";
      const stored = offer.buyer === "store";
      const sales = stored
        ? "Stored crops supply animal rations, milling and district pickups. Cash arrives only when you sell."
        : offer.buyer === "spot"
          ? "The forecast uses today’s spot quote for the whole dry harvest. The sale price can change before dispatch."
          : "The standing buyer pays " + fmt(q.unit) + " per unit delivered.";
      const label = first
        ? "Found farm & plant " + crop.toLowerCase()
        : "Buy field & plant " + crop.toLowerCase();
      return `<div class="estate-fields">${fields}</div>
        <section class="estate-package"><div class="estate-package-head">${art(offer.crop)}<div><h3>${esc(land.name)}</h3><p>${q.tiles} growing tiles · ${esc(crop)}</p></div></div>
        <dl class="estate-budget">${detail("Land price", fmt(q.price))}${detail("First sowing", fmt(q.seed))}${detail("Expected harvest", harvest)}${stored ? detail("Dry harvest stock value", fmt(q.stockValue)) : detail("Dry harvest receipts", fmt(q.gross)) + detail("Receipts less seed, before interest", cash(q.net))}</dl>
        ${hint(sales)}</section>
        <section class="estate-sign"><div class="estate-cashline"><span>Cash after signing</span><strong>${cash(q.remaining)}</strong></div>
        ${hint(terms)}${reason ? `<p class="estate-reason">${esc(reason)}</p>` : ""}</section>
        <div class="estate-deed-submit"><button type="button" class="primary estate-confirm" data-estate-action="${first ? "found" : "expand"}"${!q.canAfford || (first && !validName(draftName)) ? " disabled" : ""}>${esc(label)}</button></div>`;
    }
    function foundingPanel(s, v) {
      return (
        mast("Found your farm", "County land office", spendable(s, v.finance)) +
        `<p class="estate-intro">Your farmhand plows, sows, waters and harvests on repeat. Sell or store each crop.</p>` +
        offerEditor(s, v, true)
      );
    }
    function fieldCard(s, v, line, plans) {
      const i = line.index,
        lot = s.crew.plots[i],
        row = plans[i],
        r = row?.routine,
        inputs = S.agriculture.inputs(s, i);
      const seed = line.crop || r?.crop || lot.next,
        buyer = line.buyer || "cooperative";
      const growing = lot.tiles.filter((t) => t.phase === "growing").length,
        ripe = lot.tiles.filter((t) => t.phase === "ready").length;
      let progress = "";
      if (lot.order) {
        const job = lot.order;
        progress =
          `<div class="estate-field-state"><span>${esc(root.AgricultureUI.orderLabel(S, job))}</span><b>${job.done}/${job.total} tiles</b></div>` +
          gauge(job.done / Math.max(1, job.total), line.name + " field work");
      } else if (r)
        progress = hint([r.status, r.reason].filter(Boolean).join(" · "));
      const currentMandate = line.managed
        ? (r?.enabled ? "Repeat " : "Assigned ") +
          cropName(seed).toLowerCase() +
          " · " +
          nameForBuyer(v, buyer)
        : "Individual field orders";
      const dressing = select(
        'data-set="fieldFertilizer" data-key="' + i + '"',
        "Automatic dressing for " + line.name,
        root.AgricultureUI.policyChoices,
        inputs.policy,
      );
      const assignment =
        select(
          `data-estate-assign="crop" data-field="${i}"`,
          "Crop for " + line.name,
          cropChoices(),
          seed,
        ) +
        select(
          `data-estate-assign="buyer" data-field="${i}"`,
          "Buyer for " + line.name,
          buyerChoices(v),
          buyer,
        );
      return `<section class="estate-acre-card"><header>${art(seed)}<div><h3>${esc(line.name)}</h3><small>${line.tiles} tiles · ${inputs.uncultivated} unplowed · ${inputs.plowed} plowed · ${growing} growing · ${ripe} ripe</small></div>
        <button type="button" data-estate-inspect="${i}" class="estate-map-link" aria-label="Find ${esc(line.name)} on map" title="Find on map">${icon("map")}</button></header>
        ${progress}<div class="estate-mandate"><strong>${esc(currentMandate)}</strong><div class="estate-fields">${assignment}</div><div class="estate-dressing">${dressing}<small>${inputs.fertilized} of ${line.tiles} tiles dressed this crop</small></div>
        ${!line.managed || !r ? `<button type="button" class="secondary compact" data-estate-adopt="${i}">Start repeating ${esc(cropName(seed).toLowerCase())}</button>` : !r.enabled ? act("planRoutineState", "Resume routine", i, "resume") : ""}</div>${extendField(s, v, line)}</section>`;
    }
    function extendField(s, v, line) {
      const cashQuote = line.extension;
      if (!cashQuote) return "";
      const credit = S.estate.extendQuote(s, line.index, "loan");
      const priced = act(
        "estateExtend",
        "Extend to " + cashQuote.to + " tiles · " + fmt(cashQuote.price),
        line.index,
        "cash",
        !cashQuote.canAfford,
      );
      const financed = act(
        "estateExtend",
        "Finance · " + fmt(credit.price - credit.borrowed) + " down",
        line.index,
        "loan",
        !credit.canAfford,
      );
      return `<section class="estate-extension"><h4>${esc(cashQuote.name)} extension</h4>
        <div class="estate-actions">${priced}${financed}</div>
        ${hint("Add " + count(cashQuote.to - cashQuote.from, "tile") + ". Financing borrows " + fmt(credit.borrowed) + " at " + rate(v.finance.rate) + " per farm day." + (cashQuote.seed ? " Keep " + fmt(cashQuote.seed) + " for seed." : ""))}</section>`;
    }
    function fieldsPanel(s, v) {
      const rows = S.shiftPlan.view(s, S).plots,
        tiles = v.fields.reduce((a, f) => a + f.tiles, 0);
      return `<div class="estate-heading"><h3>Field operations</h3><small>${count(v.fields.length, "acre")} · ${tiles} tiles</small></div>
        ${hint("Crop changes take effect at the next sowing. Automatic dressing uses available stock and skips a pass when empty.")}
        ${v.fields.map((f) => fieldCard(s, v, f, rows)).join("")}
        <section class="estate-ledger"><h3>Fertilizer store</h3>${root.AgricultureUI.stockControls(s, S.agriculture.inputs(s, 0), ctx)}</section>
        ${v.canExpand ? `<button type="button" class="secondary estate-wide" data-estate-go="land">Expand the farm · from ${fmt(Math.min(...v.packages.map((p) => p.price)))}</button>` : ""}`;
    }
    function landPanel(s, v) {
      const survey =
        '<button type="button" class="secondary estate-wide" data-tab="roads">Advanced road survey</button>';
      if (!v.canExpand)
        return (
          `<section class="estate-ledger"><h3>Land register</h3>${hint("The farm owns all four surveyed parcels.")}<dl class="estate-budget">${v.fields
            .map((f) => detail(f.name, count(f.tiles, "tile")))
            .join("")}</dl></section>` + survey
        );
      return (
        `<div class="estate-heading"><h3>Buy the next field</h3><small>${v.fields.length} / 4 parcels</small></div>${hint("The land price includes road access to the barn. Your selected crop and buyer take effect at signing.")}` +
        offerEditor(s, v, false) +
        survey
      );
    }
    function financePanel(s, v) {
      const f = v.finance,
        until = Math.max(0, Math.ceil(f.nextDue - s.elapsed));
      const loan = [100, 250, 500]
        .map((n) =>
          act("estateBorrow", "Borrow " + fmt(n), "", n, n > f.available),
        )
        .join("");
      const available = Math.min(Math.floor(s.cash), f.debt);
      const repay =
        [100, 250, 500]
          .filter((n) => n < available)
          .map((n) => act("estateRepay", "Repay " + fmt(n), "", n))
          .join("") +
        act(
          "estateRepay",
          (available === f.debt ? "Repay all" : "Repay available") +
            " · " +
            fmt(available),
          "",
          "all",
          available < 1,
        );
      const sold = Object.entries(v.sold);
      return `<section class="estate-ledger"><div class="estate-heading"><h3>Farm credit line</h3><small>${rate(f.rate)} per farm day</small></div>
        <dl class="estate-budget">${detail("Cash", fmt(s.cash))}${detail("Loan balance", fmt(f.debt))}${detail("Credit limit", fmt(f.limit))}${detail("Available credit", fmt(f.available))}${detail("Unpaid interest in balance", fmt(f.accrued))}${detail("Next charge", fmt(f.interest) + " in " + Math.floor(until / 60) + "m " + (until % 60) + "s")}</dl>
        <h4>Draw working capital</h4><div class="estate-actions">${loan}</div>
        <h4>Repay credit</h4><div class="estate-actions">${repay}</div></section>
        <section class="estate-ledger"><h3>Harvest receipts</h3>${sold.length ? '<dl class="estate-budget">' + sold.map(([k, r]) => detail(cropName(k), r.qty + " delivered · " + fmt(r.revenue))).join("") + "</dl>" : hint("Buyer receipts appear when carts deliver the farm’s harvest.")}</section>`;
    }
    function climatePanel(s, v) {
      const c = v.climate;
      return `<section class="estate-ledger"><div class="estate-heading"><h3>Conditions</h3><small>${esc(c.season)} · ${esc(c.phase)}</small></div>
        <dl class="estate-budget">${detail("Weather", c.weather)}${detail("Crop growth", percent(c.growth) + " of base")}${detail("Field work", percent(c.work) + " of base")}</dl>
        <details class="estate-outlook"><summary>Two-day outlook</summary><dl class="estate-budget">${c.forecast
          .slice(1)
          .map((d) => detail("Day " + d.day, d.weather))
          .join("")}</dl></details></section>
        <div class="estate-heading"><h3>Farm improvements</h3></div><div class="estate-upgrades">${c.upgrades
          .map(
            (u) =>
              `<article><div><h4>${esc(u.name)}</h4><p>${esc(u.effect)}</p></div>${u.owned ? '<span class="estate-owned">Installed</span>' : act("estateUpgrade", "Install · " + fmt(u.price), u.id, "", s.cash < u.price)}</article>`,
          )
          .join("")}</div>`;
    }
    function render() {
      const mount = document.getElementById("estate-desk");
      if (!mount) return;
      const s = state(),
        v = S.estate.view(s);
      const isNew = v.status === "pending";
      const content = isNew
        ? foundingPanel(s, v)
        : mast(
            v.name || "Farm headquarters",
            "Farm business · Headquarters",
            spendable(s, v.finance),
          ) +
          nav() +
          {
            fields: fieldsPanel,
            land: landPanel,
            capital: financePanel,
            research: climatePanel,
          }[tab](s, v);
      put(
        mount,
        `<div class="estate-panel" data-estate-status="${esc(v.status)}">${content}</div>`,
      );
    }
    function assign(index, key, value) {
      const s = state(),
        f = S.estate.view(s).fields.find((f) => f.index === index);
      if (!f) return;
      const lot = s.crew.plots[index];
      const next = {
        crop: f.crop || lot.next,
        buyer: f.buyer || "cooperative",
      };
      if (key) next[key] = value;
      perform("estateAssign", String(index), next);
    }
    function click(b) {
      const d = b.dataset;
      if (d.estateTab || d.estateGo) {
        showTab(d.estateTab || d.estateGo);
        go(tab === "fields" ? "estate" : "estate/" + tab);
        return true;
      }
      if (d.estateInspect !== undefined) {
        inspect("plot", Number(d.estateInspect));
        return true;
      }
      if (d.estateAdopt !== undefined) {
        assign(Number(d.estateAdopt));
        return true;
      }
      if (d.estateAction === "found" || d.estateAction === "expand") {
        const isNew = d.estateAction === "found";
        const v = S.estate.view(state());
        if ((v.status === "pending") !== isNew || (!isNew && !v.canExpand))
          return true;
        if (isNew && !validName(draftName)) return true;
        perform(
          isNew ? "estateFound" : "estateExpand",
          "",
          isNew ? { ...offer, name: draftName.trim() } : { ...offer },
        );
        if (S.estate.view(state()).fields.length > v.fields.length) {
          offer = { ...defaultOffer(), crop: offer.crop, buyer: offer.buyer };
          showTab("fields");
          go("estate");
        }
        return true;
      }
      return false;
    }
    function input(el) {
      if (el.dataset.estateName === undefined) return false;
      draftName = el.value;
      render();
      return true;
    }
    function change(el) {
      if (el.dataset.estateName !== undefined) return input(el);
      const k = el.dataset.estatePick;
      if (k && Object.hasOwn(offer, k)) {
        offer[k] = el.value;
        el.blur();
        render();
        return true;
      }
      const a = el.dataset.estateAssign;
      if (a === "crop" || a === "buyer") {
        el.blur();
        assign(Number(el.dataset.field), a, el.value);
        return true;
      }
      return false;
    }
    function founding() {
      return S.estate.view(state()).status === "pending";
    }
    return { render, reset, showTab, click, change, input, founding };
  }
  root.FarmEstateUI = { create };
})(typeof window !== "undefined" ? window : globalThis);
