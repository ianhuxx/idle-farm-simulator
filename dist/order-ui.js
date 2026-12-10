/* County orders share the farm's live allocations, dock and shipment journal. */
(function (root) {
  "use strict";
  const policies = [
    ["manual", "Manual dispatch"],
    ["available", "Any available units"],
    ["minimum", "Minimum units"],
    ["full-cart", "Full cart"],
    ["full-order", "Complete order"],
  ];
  const stage = [
    ["field", "Ready on farm", "sprout"],
    ["carry", "To barn", "haul"],
    ["barn", "In barn", "box"],
    ["reserved", "Reserved", "contract"],
    ["transit", "On the road", "route"],
    ["delivered", "Delivered", "check"],
  ];
  const loadStages = {
    reserved: "Reserved",
    transit: "En route",
    delivered: "Delivered",
  };
  function create(ctx) {
    const S = root.FarmSim;
    const { state, put, btn, select, gauge, fmt, icon, esc, focus, open } = ctx;
    let section = "coverage",
      chosenOrder = null,
      chosenItem = "",
      chosenStage = "",
      chosenLoad = "",
      allEvents = false;
    const itemName = (item) => S.items[item]?.name || String(item);
    const count = (qty, noun) => qty + " " + noun + (qty === 1 ? "" : "s");
    function interval(seconds) {
      const t = Math.max(0, Math.floor(seconds));
      return (t >= 60 ? Math.floor(t / 60) + "m " : "") + (t % 60) + "s";
    }
    function control(
      kind,
      value,
      label,
      style = "secondary compact",
      extra = "",
    ) {
      return (
        '<button type="button" class="' +
        style +
        '" data-desk="' +
        kind +
        '" data-ref="' +
        esc(value) +
        '"' +
        extra +
        ">" +
        label +
        "</button>"
      );
    }
    function locate(kind, id, title) {
      return control(
        "focus-" + kind,
        id,
        icon("map") + esc(title),
        "od-locate",
      );
    }
    function site(key, title) {
      return control("site", key, esc(title), "secondary compact");
    }
    function resetDetail() {
      chosenItem = "";
      chosenStage = "";
      chosenLoad = "";
      allEvents = false;
    }
    function selectOrder(id) {
      chosenOrder = id || null;
      section =
        id && state().orderBook.history.some((r) => r.id === id)
          ? "receipt"
          : "coverage";
      resetDetail();
    }
    function current() {
      selectOrder(S.orders.view(state()).id);
    }
    function reset() {
      section = "coverage";
      selectOrder(null);
    }

    function orderSwitcher(v) {
      if (!v.history.length) return "";
      const opts = [
        [v.id, v.id + " · " + v.name + (v.accepted ? " · open" : " · offered")],
        ...v.history.map((r) => [r.id, r.id + " · " + r.name + " · paid"]),
      ];
      return (
        '<label class="od-switch"><span>Order book</span><select data-desk-select="order" aria-label="Order book">' +
        opts
          .map(
            ([id, label]) =>
              '<option value="' +
              esc(id) +
              '"' +
              (chosenOrder === id ? " selected" : "") +
              ">" +
              esc(label) +
              "</option>",
          )
          .join("") +
        "</select></label>"
      );
    }

    function mast(v, rec, archived, s) {
      const due = rec.dueAt - s.elapsed;
      const money = archived
        ? fmt(rec.paid) + " paid"
        : fmt(rec.reward) + " contract";
      const status = archived
        ? "Settled"
        : rec.accepted
          ? "Active order"
          : "Available order";
      const line = archived
        ? "Settled after " + interval(rec.completedAt - rec.started)
        : rec.accepted
          ? due >= 0
            ? fmt(rec.bonus) + " bonus · " + interval(due) + " left"
            : "Bonus window elapsed"
          : fmt(rec.bonus) + " bonus for on-time delivery";
      return (
        '<header class="od-mast"><span class="od-order-icon">' +
        icon("contract") +
        '</span><div class="od-title">' +
        '<div class="od-id">' +
        esc(rec.id) +
        "<span>·</span>" +
        status +
        "</div><h2>" +
        esc(rec.name) +
        "</h2><p>" +
        esc(rec.client || S.contracts[rec.index % S.contracts.length].client) +
        "</p></div>" +
        '<div class="od-money"><strong>' +
        money +
        "</strong><small>" +
        line +
        "</small></div>" +
        orderSwitcher(v) +
        "</header>"
      );
    }

    function stageDetail(s, v) {
      const selected = stage.find(([key]) => key === chosenStage);
      if (!selected) return "";
      const rows = [],
        goods = v.goods.filter((g) => !chosenItem || chosenItem === g.item);
      const add = (name, detail, action = "") =>
        rows.push(
          "<li><div><b>" +
            esc(name) +
            "</b><small>" +
            esc(detail) +
            "</small></div>" +
            action +
            "</li>",
        );
      for (const g of goods) {
        const item = g.item,
          name = itemName(item);
        const qtyText = (qty) => qty + " " + name.toLowerCase();
        if (chosenStage === "field") {
          s.crew.plots.forEach((plot, p) => {
            const ready = plot.tiles.reduce(
              (q, t, i) =>
                q +
                (t.phase === "ready" && t.crop === item
                  ? S.crew.amount(s, t, i)
                  : 0),
              0,
            );
            if (ready)
              add(
                S.crew.names[p],
                qtyText(ready) + " ripe on the field",
                locate("plot", p, "Find field"),
              );
          });
          for (const key of S.producers) {
            const waiting = s.queued[key][item] || 0;
            if (waiting)
              add(
                S.facilities[key].name,
                qtyText(waiting) + " awaiting pickup",
                site(key, "Inspect"),
              );
          }
          for (const animal of S.orders.livestockSources(s)) {
            if (animal.item !== item || !animal.ready) continue;
            add(
              animal.name + " · " + S.facilities[animal.facility].name,
              qtyText(animal.ready) + " ready to collect",
              site(animal.facility, "Inspect"),
            );
          }
          for (const t of s.trips.filter(
            (t) =>
              t.purpose === "pickup" &&
              t.phase === "collect" &&
              t.item === item,
          ))
            add(
              S.facilities[t.to].name,
              qtyText(t.qty) + " awaiting cart " + (t.cartId + 1),
              locate("trip", t.id, "Follow cart"),
            );
        } else if (chosenStage === "carry") {
          for (const w of s.crew.workers.filter(
            (w) => w.item === item && w.cargo,
          ))
            add(
              S.crew.people[w.id],
              qtyText(w.cargo) + " in basket",
              locate("worker", w.id, "Follow worker"),
            );
          for (const t of s.trips.filter(
            (t) =>
              t.purpose === "pickup" &&
              t.phase !== "collect" &&
              t.item === item,
          ))
            add(
              "Cart " + (t.cartId + 1),
              qtyText(t.qty) +
                " from " +
                S.facilities[t.from].name.toLowerCase(),
              locate("trip", t.id, "Follow cart"),
            );
        } else if (chosenStage === "barn") {
          add(
            name,
            count(s.stock[item], "unit") +
              " in stock · " +
              g.barn +
              " available for this order",
            locate("barn", 0, "Inspect barn"),
          );
        } else {
          for (const l of v.loads.filter(
            (l) => l.item === item && l.stage === chosenStage,
          ))
            add(
              l.id,
              qtyText(l.qty) +
                (l.cartId !== undefined ? " · Cart " + (l.cartId + 1) : ""),
              l.tripId
                ? locate("trip", l.tripId, "Follow cart")
                : control("load-journal", l.id, "See journal", "od-tab"),
            );
          if (chosenStage === "delivered") {
            const older =
              g.delivered -
              v.loads
                .filter((l) => l.item === item && l.stage === "delivered")
                .reduce((n, l) => n + l.qty, 0);
            if (older > 0)
              add(
                name,
                qtyText(older) + " delivered before shipment tracking began",
              );
          }
        }
      }
      return (
        '<div class="od-stage-detail"><b>' +
        esc(selected[1]) +
        "</b><ul>" +
        rows.join("") +
        "</ul>" +
        (!rows.length
          ? '<p class="od-footnote">No matching goods at this stage.</p>'
          : "") +
        "</div>"
      );
    }
    function coverage(s, v) {
      const filter = v.goods.find((g) => g.item === chosenItem);
      const row = filter || v.totals;
      const sourceName = filter ? itemName(filter.item) : "All goods";
      const filterBar =
        v.goods.length > 1
          ? '<div class="od-tabs" aria-label="Item coverage">' +
            [
              ["", "All goods"],
              ...v.goods.map((g) => [g.item, itemName(g.item)]),
            ]
              .map(([k, title]) =>
                control(
                  "item",
                  k,
                  esc(title),
                  "od-tab",
                  ' aria-pressed="' + (chosenItem === k) + '"',
                ),
              )
              .join("") +
            "</div>"
          : "";
      const progress = gauge(
        row.delivered / Math.max(1, row.required),
        sourceName + " delivered",
      );
      const nodes = stage
        .map(
          ([key, title, symbol]) =>
            '<li class="' +
            (row[key] > 0 ? "has-units " : "") +
            "od-stage-" +
            key +
            '">' +
            control(
              "stage",
              key,
              icon(symbol) +
                "<strong>" +
                row[key] +
                "</strong><small>" +
                title +
                "</small>",
              "od-stage-button",
              ' aria-pressed="' +
                (chosenStage === key) +
                '" aria-label="' +
                esc(title + ", " + count(row[key], "unit") + ", inspect") +
                '"',
            ) +
            "</li>",
        )
        .join("");
      return (
        '<section class="sheet od-sheet od-coverage"><div class="od-heading"><h3>Order journey</h3><strong>' +
        row.delivered +
        " / " +
        count(row.required, "unit") +
        " delivered</strong></div>" +
        progress +
        filterBar +
        '<ol class="od-stages">' +
        nodes +
        "</ol>" +
        stageDetail(s, v) +
        '<p class="od-footnote">' +
        (filter
          ? esc(sourceName)
          : v.goods.length === 1
            ? esc(itemName(v.goods[0].item))
            : "All goods") +
        " · " +
        count(row.missing, "unit") +
        " still to produce. Goods are committed when reserved at the barn.</p>" +
        (v.goods.length > 1 && !filter
          ? '<div class="od-goods">' +
            v.goods
              .map(
                (g) =>
                  "<div><b>" +
                  esc(itemName(g.item)) +
                  "</b><small>" +
                  g.delivered +
                  " / " +
                  g.required +
                  " delivered</small>" +
                  gauge(
                    g.delivered / g.required,
                    itemName(g.item) + " delivery",
                  ) +
                  "</div>",
              )
              .join("") +
            "</div>"
          : "") +
        "</section>"
      );
    }

    const explanations = {
      manual: "You decide when to release goods to the cart fleet.",
      available: "Release each available quantity as it reaches the barn.",
      minimum:
        "Release a load when this many units of its item are available. The final balance can leave in a smaller load.",
      "full-cart":
        "Release each item in cart-sized lots. A smaller final balance can leave.",
      "full-order":
        "Reserve items as they arrive. Release the carts when all outstanding goods are secured.",
    };
    function policyPanel(v) {
      const options = select(
        "orderPolicy",
        "",
        "Dispatch policy",
        policies,
        v.policy,
      );
      let threshold = "";
      if (v.policy === "minimum") {
        const choices = Array.from(
          { length: Math.max(1, v.cartCapacity, v.minimum) },
          (_, i) => [i + 1, count(i + 1, "unit")],
        );
        threshold = select(
          "orderMinimum",
          "",
          "Minimum load",
          choices,
          v.minimum,
        );
      }
      const canDispatch =
        v.totals.barn > 0 ||
        state().waiting.some((t) => t.orderId === v.id && t.held);
      return (
        '<section class="sheet od-sheet"><div class="od-heading"><h3>Dispatch</h3><small>' +
        count(v.cartCapacity, "unit") +
        " per cart</small></div>" +
        options +
        threshold +
        '<p class="hint">' +
        explanations[v.policy] +
        "</p>" +
        btn(
          "dispatch",
          "Dispatch available goods",
          "",
          "",
          "primary",
          !v.accepted || !canDispatch,
        ) +
        "</section>"
      );
    }

    function nextStep(s, v) {
      if (!v.accepted)
        return [
          "Accept the order",
          "The buyer’s bonus window starts when you accept.",
          btn("accept", "Accept order", "", "", "primary"),
        ];
      const t = v.totals,
        trip = v.loads.find((l) => l.stage === "transit" && l.tripId);
      const secured = t.reserved + t.transit + t.delivered >= t.required;
      if (t.barn > 0 && v.policy === "manual")
        return [
          "Goods are ready to dispatch",
          count(t.barn, "requested unit") +
            " available in the barn. Release them to the cart fleet.",
          btn("dispatch", "Dispatch goods", "", "", "primary compact"),
        ];
      if (t.reserved > 0 && v.policy === "full-order" && !secured)
        return [
          "Holding for the full order",
          count(t.reserved, "unit") +
            " reserved. The order still needs " +
            v.goods
              .filter((g) => g.required > g.reserved + g.transit + g.delivered)
              .map(
                (g) =>
                  g.required -
                  g.reserved -
                  g.transit -
                  g.delivered +
                  " " +
                  itemName(g.item).toLowerCase(),
              )
              .join(", ") +
            ".",
          "",
        ];
      if (trip && secured)
        return [
          "Load " + trip.id + " is on the road",
          trip.qty +
            " " +
            itemName(trip.item).toLowerCase() +
            " bound for the buyer.",
          locate("trip", trip.tripId, "Follow load"),
        ];
      if (t.reserved > 0 && secured)
        return [
          "Reserved for dispatch",
          "Carts collect reserved loads at the loading barn.",
          locate("barn", 0, "Find loading barn"),
        ];
      const needed = new Set(
        v.goods.filter((g) => g.carry > 0).map((g) => g.item),
      );
      const worker = s.crew.workers.find(
        (w) => w.cargo > 0 && needed.has(w.item),
      );
      if (t.carry > 0 && worker) {
        const name = S.crew.people[worker.id];
        const title =
          {
            blocked: "Make room in the barn",
            dockWait: "A basket is waiting for a bay",
            unload: "A basket is unloading",
          }[worker.state] || "A basket is on its way";
        const tip =
          worker.state === "blocked"
            ? " Dispatch, sell or expand storage to clear the basket."
            : " It enters stock when unloaded.";
        return [
          title,
          name +
            " is carrying " +
            worker.cargo +
            " " +
            itemName(worker.item).toLowerCase() +
            "." +
            tip,
          locate("worker", worker.id, "Follow " + name),
        ];
      }
      if (t.carry > 0)
        return [
          "Produce is coming to the barn",
          "The incoming goods enter stock when the load unloads.",
          locate("barn", 0, "Find loading barn"),
        ];
      if (t.barn > 0 && (v.policy === "minimum" || v.policy === "full-cart"))
        return [
          "Building a load",
          count(t.barn, "unit") +
            " available across the order. The dispatch rule is evaluated separately for each item.",
          locate("barn", 0, "Find barn"),
        ];
      if (t.barn > 0 && !t.missing && !t.field)
        return [
          "Goods are ready for reservation",
          "The dispatch desk checks the barn when the farm clock advances.",
          locate("barn", 0, "Find barn"),
        ];
      const good =
        v.goods.find((g) => g.field > 0) || v.goods.find((g) => g.missing > 0);
      if (!good)
        return [
          "Order secured",
          "Follow the shipment journal for the buyer’s receipt.",
          "",
        ];
      if (S.crops[good.item]) {
        let p = s.crew.plots.findIndex((lot) =>
          lot.tiles.some(
            (tile) => tile.crop === good.item && tile.phase === "ready",
          ),
        );
        if (p >= 0)
          return [
            "Harvest " + itemName(good.item).toLowerCase(),
            S.crew.names[p] +
              " has ripe tiles. Harvested units travel back in baskets.",
            locate("plot", p, "Find ripe field"),
          ];
        p = s.crew.plots.findIndex(
          (lot) =>
            lot.tiles.some(
              (tile) => tile.crop === good.item && tile.phase === "growing",
            ) ||
            (lot.order?.task === "sow" && lot.order.crop === good.item),
        );
        if (p >= 0)
          return [
            "Crop in progress",
            itemName(good.item) +
              " is being sown or grown on " +
              S.crew.names[p] +
              ".",
            locate("plot", p, "Find crop"),
          ];
        p = s.crew.plots.findIndex((lot) =>
          lot.tiles.some((tile) => tile.phase === "empty"),
        );
        return [
          "Grow " + itemName(good.item).toLowerCase(),
          p >= 0
            ? "Select this crop and sow the bare tiles on " +
              S.crew.names[p] +
              "."
            : "Make field space for the next sowing.",
          locate("plot", Math.max(0, p), "Find field"),
        ];
      }
      const livestock = S.orders
        .livestockSources(s)
        .find((p) => p.item === good.item);
      const key =
        livestock?.facility || (good.item === "flour" ? "mill" : null);
      if (key) {
        const built = s.crew.built[key];
        return [
          built
            ? "Supply " + itemName(good.item).toLowerCase()
            : "Build the " + S.facilities[key].name.toLowerCase(),
          built
            ? "Inspect production, ready goods and pickup status."
            : "This facility produces the requested item.",
          site(key, "Inspect " + S.facilities[key].name.toLowerCase()),
        ];
      }
      return [
        "Supply the remaining goods",
        "Inspect the uncovered quantity before scheduling your next load.",
        "",
      ];
    }

    function actor(s, entry) {
      if (entry.actor === "worker") {
        const w = s.crew.workers.find((worker) => worker.id === entry.id);
        return {
          name: S.crew.people[entry.id] || "Worker",
          type: "worker",
          id: entry.id,
          contents: w?.cargo
            ? w.cargo + " " + itemName(w.item).toLowerCase()
            : "",
        };
      }
      const trip = s.trips.find((t) => t.cartId === entry.id);
      return {
        name: "Cart " + (entry.id + 1),
        type: "trip",
        id: trip?.id || entry.id,
        contents: trip?.qty
          ? trip.qty + " " + itemName(trip.item).toLowerCase()
          : "",
      };
    }

    function dockPanel() {
      const s = state(),
        d = S.dock.view(s),
        cost = S.dock.price(s);
      const rows = d.slots
        .map((entry, i) => {
          if (!entry)
            return (
              '<li class="od-bay empty"><span class="od-bay-no">' +
              (i + 1) +
              "</span><div><b>Bay " +
              (i + 1) +
              "</b><small>Available</small></div></li>"
            );
          const a = actor(s, entry),
            progress = entry.duration
              ? 1 - entry.remaining / entry.duration
              : 0;
          return (
            '<li class="od-bay"><span class="od-bay-no">' +
            (i + 1) +
            "</span><div><b>" +
            a.name +
            " · " +
            (entry.mode === "receive" ? "Unloading" : "Loading") +
            "</b><small>" +
            esc(a.contents) +
            (a.contents ? " · " : "") +
            interval(Math.ceil(entry.remaining)) +
            " left</small>" +
            gauge(
              Math.max(0, Math.min(1, progress)),
              "Bay " + (i + 1) + " service",
            ) +
            "</div>" +
            locate(a.type, a.id, "Locate") +
            "</li>"
          );
        })
        .join("");
      const queue = d.queue
        .map((entry, i) => {
          const a = actor(s, entry);
          return (
            "<li><span>" +
            (i + 1) +
            "</span><div><b>" +
            esc(a.name) +
            "</b><small>" +
            (a.contents ? esc(a.contents) + " · " : "") +
            (entry.state === "blocked"
              ? "Barn storage full"
              : "Waiting for a bay") +
            " · " +
            interval(s.elapsed - entry.queuedAt) +
            " at apron</small></div>" +
            locate(a.type, a.id, "Locate") +
            "</li>"
          );
        })
        .join("");
      return (
        '<div class="od-dock"><div class="od-heading"><h3>Loading apron</h3><small>' +
        d.slots.filter(Boolean).length +
        " / " +
        count(d.bays, "bay") +
        ' in use</small></div><ol class="od-bays">' +
        rows +
        "</ol>" +
        (queue
          ? '<div class="od-queue-title">Waiting for service · ' +
            d.queue.length +
            '</div><ol class="od-queue">' +
            queue +
            "</ol>"
          : '<p class="od-footnote">Queue empty</p>') +
        (cost
          ? btn(
              "dockBay",
              "Add loading bay · " + fmt(cost),
              "",
              "",
              "secondary compact",
              s.cash < cost,
            )
          : "") +
        "</div>"
      );
    }

    function eventText(ev) {
      const person = S.crew.people[ev.workerId];
      return (
        {
          accepted: "Order accepted",
          restored: "Order tracking resumed",
          reserved: "Load reserved",
          departed: "Cart departed",
          delivered: "Buyer received load",
          paid: "Buyer paid",
          harvest: person + " harvested",
          unload: person + " unloaded",
          production: "Batch finished",
          collected: "Farm goods collected",
          received: "Barn received pickup",
        }[ev.type] || ev.type
      );
    }
    function loadStatus(l, now) {
      if (l.etaAt !== undefined)
        return (
          "Cart " +
          (l.cartId + 1) +
          " · ETA " +
          interval(Math.ceil(l.etaAt - now))
        );
      if (l.earliestAt !== undefined)
        return (
          "Cart " +
          (l.cartId + 1) +
          " · " +
          interval(Math.ceil(l.earliestAt - now)) +
          " drive after loading"
        );
      return loadStages[l.stage] || l.stage;
    }
    function shipments(rec, now) {
      const loads = rec.loads || [],
        events = rec.events || [];
      if (chosenLoad && !loads.some((l) => l.id === chosenLoad))
        chosenLoad = "";
      const selected = loads.find((l) => l.id === chosenLoad);
      const matched = events.filter(
        (ev) => !selected || ev.loadId === selected.id,
      );
      const visibleEvents = allEvents ? matched : matched.slice(0, 6);
      const list = loads
        .map((l) =>
          control(
            "load",
            l.id,
            "<b>" +
              esc(l.id) +
              "</b><span>" +
              l.qty +
              " " +
              esc(itemName(l.item)) +
              "</span><small>" +
              esc(loadStatus(l, now)) +
              "</small>",
            "od-load",
            ' aria-pressed="' + (l.id === chosenLoad) + '"',
          ),
        )
        .join("");
      const log = visibleEvents
        .map((ev) => {
          const goods =
            ev.qty && ev.item
              ? " · " + ev.qty + " " + esc(itemName(ev.item).toLowerCase())
              : "";
          let detail = ev.loadId || "";
          if (ev.supply) {
            const place =
              ev.plot !== undefined
                ? S.crew.names[ev.plot] + " · tile " + (ev.tile + 1)
                : ev.facility
                  ? S.facilities[ev.facility].name
                  : "Hauling barn";
            detail = place + " · farm supply";
          }
          return (
            "<li><time>+" +
            interval(ev.at - rec.started) +
            "</time><div><b>" +
            esc(eventText(ev)) +
            goods +
            "</b>" +
            (detail ? "<small>" + esc(detail) + "</small>" : "") +
            "</div>" +
            (ev.amount != null
              ? "<strong>" + fmt(ev.amount) + "</strong>"
              : "") +
            "</li>"
          );
        })
        .join("");
      return (
        '<section id="order-shipments" class="sheet od-sheet"><div class="od-heading"><h3>Shipment journal</h3><small>' +
        count(loads.length, "load") +
        "</small></div>" +
        (list
          ? '<div class="od-loads" aria-label="Inspect a shipment">' +
            list +
            "</div>"
          : '<p class="od-footnote">Shipments appear here when goods are reserved.</p>') +
        (selected
          ? '<div class="od-heading od-log-filter"><b>Load ' +
            esc(selected.id) +
            "</b>" +
            (selected.tripId
              ? locate("trip", selected.tripId, "Follow cart")
              : "") +
            control("load", "", "All events", "od-tab") +
            "</div>"
          : "") +
        (log ? '<ol class="od-journal">' + log + "</ol>" : "") +
        (matched.length > 6
          ? control(
              "more",
              "",
              allEvents
                ? "Show latest six"
                : "Show all " + count(matched.length, "event"),
              "od-tab",
            )
          : "") +
        "</section>"
      );
    }

    function receipt(s, rec) {
      const goods = Object.entries(rec.required)
        .map(
          ([item, qty]) =>
            "<li><b>" +
            esc(itemName(item)) +
            "</b><strong>" +
            (rec.delivered[item] || 0) +
            " / " +
            qty +
            "</strong></li>",
        )
        .join("");
      const settlement = S.costing
        .report(s)
        .settlements.find((r) => r.id === rec.id);
      const costs = settlement
        ? "<li><span>Cost of goods delivered</span><strong>" +
          fmt(settlement.cogs) +
          "</strong></li><li><b>Contribution</b><strong>" +
          fmt(settlement.contribution) +
          "</strong></li>"
        : "";
      return (
        '<section class="sheet od-sheet"><div class="od-heading"><h3>Delivery receipt</h3>' +
        icon("check") +
        '</div><ul class="od-receipt">' +
        goods +
        "<li><span>Base reward</span><strong>" +
        fmt(rec.reward) +
        "</strong></li><li><span>On-time bonus</span><strong>" +
        fmt(rec.bonus) +
        "</strong></li><li><b>Paid to farm</b><strong>" +
        fmt(rec.paid) +
        "</strong></li>" +
        costs +
        "</ul>" +
        control("order", "", "Return to current order", "secondary compact") +
        "</section>"
      );
    }

    function render() {
      const s = state(),
        v = S.orders.view(s);
      const past = v.history.find((r) => r.id === chosenOrder);
      const record = past || v;
      if (chosenOrder !== record.id) selectOrder(record.id);
      const top = mast(v, record, Boolean(past), s);
      const sections = past
        ? { receipt: "Receipt", shipments: "Shipments" }
        : {
            coverage: "Coverage",
            dispatch: "Dispatch",
            shipments: "Shipments",
            dock: "Loading bays",
          };
      if (!Object.hasOwn(sections, section))
        section = past ? "receipt" : "coverage";
      const tabs =
        '<nav class="desk-sections" aria-label="Order sections">' +
        Object.entries(sections)
          .map(([key, name]) =>
            control(
              "section",
              key,
              name,
              "od-tab",
              ' aria-pressed="' + (section === key) + '"',
            ),
          )
          .join("") +
        "</nav>";
      let body;
      if (section === "shipments") body = shipments(record, s.elapsed);
      else if (section === "receipt") body = receipt(s, past);
      else if (section === "dock")
        body = '<section class="sheet od-sheet">' + dockPanel() + "</section>";
      else if (section === "dispatch")
        body = v.accepted
          ? policyPanel(v)
          : '<section class="sheet od-sheet"><h3>Dispatch policy</h3><p class="hint">Accept the order to reserve stock and schedule deliveries.</p>' +
            btn("accept", "Accept order", "", "", "primary") +
            "</section>";
      else {
        const [title, desc, link] = nextStep(s, v);
        body =
          coverage(s, v) +
          '<section class="od-next"><span>' +
          icon("activity") +
          "</span><div><b>" +
          esc(title) +
          "</b><p>" +
          esc(desc) +
          "</p></div>" +
          link +
          "</section>";
      }
      put(
        document.getElementById("order-desk"),
        '<div class="od-desk">' + top + tabs + body + "</div>",
      );
    }

    function click(b) {
      const kind = b.dataset.desk;
      if (!kind) return false;
      const id = b.dataset.ref;
      if (kind.startsWith("focus-")) {
        const target = kind.slice(6);
        if (target === "trip" && id !== "" && !/^\d+$/.test(id))
          focus(target, id);
        else focus(target, Number(id));
        return true;
      }
      if (kind === "site") {
        open("facility", id);
        return true;
      }
      if (kind === "section") section = id;
      if (kind === "load") {
        chosenLoad = chosenLoad === id ? "" : id;
        allEvents = false;
      }
      if (kind === "load-journal") {
        section = "shipments";
        chosenLoad = id;
        allEvents = false;
        render();
        document
          .querySelector("#order-shipments .od-load[aria-pressed=true]")
          ?.focus({ preventScroll: true });
        return true;
      }
      if (kind === "item") chosenItem = id;
      if (kind === "stage") chosenStage = chosenStage === id ? "" : id;
      if (kind === "more") allEvents = !allEvents;
      if (kind === "order") id ? selectOrder(id) : current();
      render();
      return true;
    }
    function change(el) {
      if (el.dataset.deskSelect !== "order") return false;
      el.blur();
      selectOrder(el.value);
      render();
      return true;
    }
    return {
      render,
      reset,
      openCurrent: current,
      selectOrder,
      click,
      change,
      dockPanel,
    };
  }
  root.OrderDesk = { create };
})(typeof window !== "undefined" ? window : globalThis);
