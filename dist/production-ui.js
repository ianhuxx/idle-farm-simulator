/* Industrial bookings, production queues, loading yard and scoped planning forecasts. */
(function (root) {
  "use strict";

  const I = root.FactorySim;
  const sources = {
    balanced: "Balanced",
    grow: "Grow on farm",
    buy: "Buy supplies",
  };
  const sections = {
    orders: "Orders",
    lines: "Batches",
    yard: "Loading",
    history: "Receipts",
  };
  const phases = {
    staged: "Staged",
    "wait-load": "Waiting to load",
    loading: "Loading",
    travel: "On the road",
    "wait-unload": "Waiting to unload",
    unloading: "Unloading",
    "legacy-travel": "On the road",
    "legacy-staged": "Staged",
  };
  const duration = (value) => {
    const n = Math.ceil(Math.abs(value));
    return (n >= 60 ? Math.floor(n / 60) + "m " : "") + (n % 60) + "s";
  };
  const finite = (value) => typeof value === "number" && Number.isFinite(value);

  function create(ctx) {
    const { state, district, esc, fmt, action, after, repaint } = ctx;
    let section, selection, source, compare, work, lastRegion;
    let plantKey, truckId, bayId, recipes;
    let timer = 0;
    function clearForecast() {
      clearTimeout(timer);
      timer = 0;
      work = null;
    }
    function reset() {
      clearForecast();
      section = "orders";
      selection = null;
      source = null;
      compare = false;
      plantKey = "";
      truckId = null;
      bayId = null;
      recipes = {};
      lastRegion = district();
    }
    reset();
    function board() {
      const s = state(),
        i = district(),
        b = I.production.view(s, i);
      if (!s.industry.regions[i].booked) {
        const county = I.info(s, i, s.industry.regions[i].outlet);
        b.offers = [
          {
            ...county,
            offerId: "county",
            available: b.active.length < b.limit,
            reason:
              b.active.length === b.limit
                ? "Three buyers are already booked."
                : "",
          },
          ...b.offers,
        ];
      }
      return b;
    }
    const yard = () => I.yard.view(state().industry.regions, district());
    const region = () => state().industry.regions[district()];
    const money = (n) => (finite(n) ? (n < 0 ? "−" + fmt(-n) : fmt(n)) : "—");
    const name = (key) => I.names[key] || key;
    const goods = (record) =>
      Object.entries(record || {})
        .filter(([, n]) => n)
        .map(([k, n]) => n + " " + name(k))
        .join(" · ");
    const note = (str) => '<p class="pr-note">' + esc(str) + "</p>";
    const metric = (k, v) =>
      "<div><dt>" + esc(k) + "</dt><dd>" + esc(String(v)) + "</dd></div>";
    const badge = (text) => '<span class="pr-tag">' + esc(text) + "</span>";
    const button = (attrs, label, options = {}) =>
      '<button type="button" class="pr-button' +
      (options.primary ? " pr-primary" : "") +
      '" ' +
      attrs +
      (options.disabled ? " disabled" : "") +
      ">" +
      esc(label) +
      "</button>";
    const select = (attr, label, current, options) =>
      '<label class="pr-select"><span>' +
      esc(label) +
      "</span><select " +
      attr +
      ">" +
      options
        .map(
          ([id, title]) =>
            '<option value="' +
            esc(id) +
            '"' +
            (id === current ? " selected" : "") +
            ">" +
            esc(title) +
            "</option>",
        )
        .join("") +
      "</select></label>";
    function remaining(t, now) {
      if (!finite(t)) return "—";
      return duration(t - now) + (t < now ? " overdue" : " left");
    }

    function jump(place) {
      const dock = document.getElementById("industry-page");
      const node = dock?.querySelector("[data-board-" + place + "]");
      if (!node) return;
      node.focus({ preventScroll: true });
      dock.scrollTop +=
        node.getBoundingClientRect().top - dock.getBoundingClientRect().top - 5;
    }
    function resolve(b) {
      const find = () =>
        selection?.type === "offer"
          ? b.offers.find((o) => o.offerId === selection.id)
          : b.active.find((o) => o.id === selection?.id);
      let row = find();
      if (!row) {
        row = b.active[0] || b.offers.find((o) => o.available) || b.offers[0];
        selection = row
          ? row.id != null
            ? { type: "order", id: row.id }
            : { type: "offer", id: row.offerId }
          : null;
      }
      return row;
    }
    function forecastOptions(b, order) {
      const booked = selection.type === "order";
      const target = booked
        ? { orderId: order.id }
        : { offerId: order.offerId };
      const policy = source || b.procurement;
      const list = [
        {
          key: "selected",
          label: sources[policy],
          options: { ...target, source: policy },
        },
      ];
      if (!compare) return list;
      if (booked && b.active.length > 1 && order.priority > 1) {
        for (const peer of b.active) {
          if (peer.id !== order.id)
            list.push({
              key: "base-" + peer.id,
              label: peer.name,
              options: { orderId: peer.id, source: policy },
            });
          list.push({
            key: "first-" + peer.id,
            label: peer.name,
            options: { orderId: peer.id, source: policy, promoteId: order.id },
          });
        }
      } else
        for (const [id, label] of Object.entries(sources)) {
          if (id !== policy)
            list.push({
              key: "source-" + id,
              label,
              options: { ...target, source: id },
            });
        }
      return list;
    }
    function requestForecast(b, order) {
      if (!root.FarmOrderForecast) return null;
      const specs = forecastOptions(b, order);
      const signature = JSON.stringify([
        district(),
        selection,
        source || b.procurement,
        compare,
        b.active.map((o) => o.id),
      ]);
      if (work?.signature !== signature || work.owner !== state()) {
        clearForecast();
        work = {
          owner: state(),
          snapshot: structuredClone(state()),
          signature,
          specs,
          index: 0,
          job: null,
          reports: {},
        };
      }
      if (work.index < work.specs.length && !timer)
        timer = setTimeout(pump, 10);
      return work;
    }
    function pump() {
      timer = 0;
      const w = work,
        node = document.querySelector("[data-board-forecast]");
      if (
        !w ||
        !node ||
        node.closest("[hidden]") ||
        section !== "orders" ||
        document.hidden
      )
        return;
      const spec = w.specs[w.index];
      if (!spec) return;
      w.job ||= root.FarmOrderForecast.create(
        w.snapshot,
        district(),
        spec.options,
      );
      const started = performance.now();
      let done;
      do {
        done = w.job.advance(4);
      } while (!done && performance.now() - started < 7);
      if (done) {
        w.reports[spec.key] = w.job.result();
        w.index++;
        w.job = null;
        const picker = document.activeElement?.closest("[data-board-source]");
        if (picker && node.contains(picker)) {
          // Keep an open native picker and its keyboard focus intact while the
          // replay finishes. The report can update independently of its menu.
          const b = board(),
            order = resolve(b);
          const template = document.createElement("template");
          template.innerHTML = forecast(b, order);
          const next = template.content.firstElementChild;
          ctx.put(
            node.querySelector("header"),
            next.querySelector("header").innerHTML,
          );
          ctx.put(
            node.querySelector("[data-board-output]"),
            next.querySelector("[data-board-output]").innerHTML,
          );
          node.setAttribute("aria-busy", next.getAttribute("aria-busy"));
        } else repaint();
      }
      if (work === w && w.index < w.specs.length && !timer)
        timer = setTimeout(pump, 8);
    }

    function stages(r) {
      const started = r.asOf;
      const end = Math.max(
        1,
        ...r.stages
          .flatMap((v) => [v.startAt, v.endAt])
          .filter(finite)
          .map((t) => t - started),
        finite(r.finishAt) ? r.finishAt - started : 0,
      );
      return (
        '<section class="pr-timeline"><h4>Production timeline</h4>' +
        r.stages
          .map((v) => {
            const active = finite(v.startAt);
            const left = active
              ? Math.min(99, Math.max(0, ((v.startAt - started) / end) * 100))
              : 0;
            const right = finite(v.endAt)
              ? Math.min(
                  100,
                  Math.max(left + 1, ((v.endAt - started) / end) * 100),
                )
              : 100;
            const stamp = active
              ? "+" +
                duration(Math.max(0, v.startAt - started)) +
                (finite(v.endAt)
                  ? " to +" + duration(Math.max(0, v.endAt - started))
                  : " onward")
              : "No work observed";
            return (
              '<div class="pr-stage" data-stage="' +
              esc(v.key) +
              '"><div><b>' +
              esc(v.label) +
              "</b><small>" +
              esc(stamp) +
              '</small></div><div class="pr-track" aria-hidden="true">' +
              (active
                ? '<i style="left:' +
                  left +
                  "%;width:" +
                  Math.max(1, right - left) +
                  '%"></i>'
                : "") +
              "</div>" +
              (v.detail ? "<p>" + esc(v.detail) + "</p>" : "") +
              "</div>"
            );
          })
          .join("") +
        "</section>"
      );
    }
    const resultName = {
      "on-time": "On time",
      late: "Late",
      blocked: "Blocked",
      horizon: "Beyond forecast window",
    };
    function resultLine(r) {
      if (!r) return "Calculating…";
      if (!finite(r.finishAt)) return resultName[r.status] || "Unresolved";
      return (
        duration(Math.max(0, r.finishAt - r.asOf)) +
        " · " +
        (r.slack >= 0
          ? duration(r.slack) + " early"
          : duration(r.slack) + " late")
      );
    }
    function comparison(b, order, w) {
      if (!compare || !w || w.specs.length < 2) return "";
      if (
        selection.type === "order" &&
        b.active.length > 1 &&
        order.priority > 1
      ) {
        return (
          '<div class="pr-comparison"><h4>If ' +
          esc(order.name) +
          ' moves first</h4><div class="pr-compare-key"><span>Current sequence</span><span>Promoted sequence</span></div>' +
          b.active
            .map((o) => {
              const left =
                  w.reports[o.id === order.id ? "selected" : "base-" + o.id],
                right = w.reports["first-" + o.id];
              return (
                '<article data-board-impact="' +
                esc(o.id) +
                '"><b>' +
                esc(o.name) +
                "</b><div><span>" +
                esc(resultLine(left)) +
                "</span><span>" +
                esc(resultLine(right)) +
                "</span></div></article>"
              );
            })
            .join("") +
          "</div>"
        );
      }
      return (
        '<div class="pr-comparison"><h4>Sourcing alternatives</h4>' +
        w.specs
          .map((spec) => {
            const report = w.reports[spec.key];
            return (
              '<article data-source-plan="' +
              esc(spec.options.source) +
              '"><b>' +
              esc(spec.label) +
              "</b><div><span>" +
              esc(resultLine(report)) +
              "</span><span>" +
              (report && finite(report.margin)
                ? esc(money(report.margin)) + " margin"
                : "—") +
              "</span></div></article>"
            );
          })
          .join("") +
        "</div>"
      );
    }
    function forecast(b, order) {
      const w = requestForecast(b, order),
        r = w?.reports.selected;
      const busy = !!w && w.index < w.specs.length;
      const policy = source || b.procurement;
      const canCompare =
        selection.type === "order" && b.active.length > 1 && order.priority > 1;
      return (
        '<section class="pr-card pr-forecast" data-board-forecast tabindex="-1" aria-busy="' +
        busy +
        '"><header><div><h3>Fulfillment forecast</h3><small>' +
        esc(order.name + " · " + order.buyer) +
        "</small></div>" +
        (r ? badge(resultName[r.status] || r.status) : "") +
        "</header>" +
        select(
          "data-board-source",
          "Forecast sourcing",
          policy,
          Object.entries(sources),
        ) +
        "<div data-board-output>" +
        (policy !== b.procurement
          ? note(
              "Live district policy · " +
                sources[b.procurement] +
                ". Apply the selected policy to change purchasing.",
            )
          : "") +
        (r
          ? '<dl class="pr-metrics">' +
            metric(
              "Predicted delivery",
              finite(r.finishAt) ? "In " + duration(r.finishAt - r.asOf) : "—",
            ) +
            metric(
              "Deadline margin",
              finite(r.slack)
                ? duration(r.slack) + (r.slack >= 0 ? " early" : " late")
                : "—",
            ) +
            metric(
              "Delivery window",
              finite(r.deadline) ? remaining(r.deadline, r.asOf) : "—",
            ) +
            metric("Projected payment", money(r.revenue)) +
            metric(
              "Projected goods cost",
              finite(r.cost) ? money(r.cost) : "Unavailable",
            ) +
            metric("Goods margin", money(r.margin)) +
            "</dl>" +
            (r.blocker
              ? '<p class="pr-cause">' + esc(r.blocker) + "</p>"
              : "") +
            (r.initialMissing?.length
              ? note(
                  "Uncovered at start · " +
                    r.initialMissing
                      .map((x) => x.qty + " " + name(x.item))
                      .join(" · "),
                )
              : "") +
            note(
              "At " +
                duration(r.asOf) +
                " elapsed. Goods margin deducts the delivered cargo’s input and production costs.",
            )
          : note(
              w
                ? "Calculating the order against this farm’s current jobs, stock and vehicles…"
                : "Forecast unavailable.",
            )) +
        '<div class="pr-actions">' +
        button(
          "data-board-compare",
          canCompare ? "Compare priority" : "Compare sourcing",
        ) +
        button("data-board-refresh", "Refresh forecast") +
        (policy !== b.procurement
          ? button(
              "data-board-apply-source",
              "Set district to " + sources[policy],
            )
          : "") +
        "</div>" +
        comparison(b, order, w) +
        (r ? stages(r) : "") +
        "</div></section>"
      );
    }

    function choiceList(b) {
      const cards = (entries, kind) =>
        entries
          .map((o) => {
            const offered = kind === "offer",
              id = offered ? o.offerId : o.id;
            const is = selection?.type === kind && selection.id === id;
            return (
              '<button type="button" class="pr-choice" data-board-' +
              kind +
              '="' +
              esc(id) +
              '" aria-pressed="' +
              is +
              '"><span><b>' +
              (offered ? "" : o.priority + ". ") +
              esc(o.name) +
              "</b><small>" +
              esc(o.buyer) +
              "</small></span><span><strong>" +
              esc(money(o.reward)) +
              "</strong><small>" +
              esc(
                offered
                  ? duration(o.due) + " window"
                  : remaining(o.dueAt, state().elapsed),
              ) +
              "</small></span></button>"
            );
          })
          .join("");
      return (
        '<section class="pr-list" data-board-buyers tabindex="-1"><header><h3>Booked orders</h3>' +
        badge(b.active.length + " / " + b.limit) +
        "</header>" +
        (b.active.length
          ? cards(b.active, "order")
          : note(
              "Choose a buyer below to book the district’s next delivery.",
            )) +
        "<header><h3>Buyer offers</h3></header>" +
        cards(b.offers, "offer") +
        "</section>"
      );
    }
    function selectedOrder(b, o) {
      const offered = selection.type === "offer";
      const manifest = Object.entries(o.goods)
        .map(([k, n]) => {
          const done = o.delivered?.[k] || 0,
            flight = o.outbound?.[k] || 0;
          return (
            '<tr><th scope="row">' +
            esc(name(k)) +
            "</th><td>" +
            n +
            "</td><td>" +
            (region().stock[k] || 0) +
            "</td>" +
            (!offered ? "<td>" + flight + "</td><td>" + done + "</td>" : "") +
            "</tr>"
          );
        })
        .join("");
      const r = work?.reports.selected;
      const deadline = offered
        ? duration(o.due) + " from booking"
        : remaining(o.dueAt, state().elapsed);
      return (
        '<section class="pr-card" data-board-detail tabindex="-1"><header><div><small>' +
        esc(o.buyer) +
        "</small><h3>" +
        esc(o.name) +
        "</h3></div>" +
        badge(money(o.reward)) +
        "</header>" +
        '<div class="pr-deadline"><span>Delivery deadline</span><strong>' +
        esc(deadline) +
        "</strong></div>" +
        (r
          ? '<div class="pr-deadline"><span>Forecast</span><strong>' +
            esc(resultLine(r)) +
            "</strong></div>"
          : "") +
        '<div class="pr-actions">' +
        button('data-board-jump="forecast"', "See forecast") +
        button('data-board-jump="buyers"', "Choose buyer") +
        "</div>" +
        '<table class="pr-table"><thead><tr><th>Goods</th><th>Order</th><th>Stock</th>' +
        (!offered ? "<th>Outbound</th><th>Delivered</th>" : "") +
        "</tr></thead><tbody>" +
        manifest +
        "</tbody></table>" +
        (!offered
          ? note(
              "Outbound includes reserved freight. Delivered quantities count toward payment when the entire order arrives.",
            )
          : "") +
        '<div class="pr-actions">' +
        (offered
          ? button("data-board-book", "Book " + o.name, {
              primary: true,
              disabled: !o.available || b.active.length >= b.limit,
            })
          : button('data-board-promote="' + esc(o.id) + '"', "Move to first", {
              primary: true,
              disabled: o.priority === 1,
            }) +
            button(
              'data-board-dispatch="' + esc(o.id) + '"',
              "Dispatch stock",
              {
                disabled: !Object.entries(o.goods).some(
                  ([k, n]) =>
                    n > (o.delivered[k] || 0) + (o.outbound[k] || 0) &&
                    region().stock[k] > 0,
                ),
              },
            )) +
        "</div>" +
        (offered && source && source !== b.procurement
          ? note(
              "Booking uses " +
                sources[b.procurement] +
                " until the district sourcing policy changes.",
            )
          : "") +
        (offered && (!o.available || b.active.length >= b.limit)
          ? note(o.reason || "All booking slots are occupied.")
          : "") +
        "</section>"
      );
    }
    function orders() {
      const b = board(),
        o = resolve(b);
      const projection = o ? forecast(b, o) : "";
      return choiceList(b) + (o ? selectedOrder(b, o) + projection : "");
    }

    function lineQueue(k) {
      const b = board(),
        line = b.lines[k],
        p = region().plants[k];
      if (!line || !p?.level) return "";
      const choices = Object.entries(I.recipes)
        .filter(([, r]) => r.plant === k)
        .map(([key, r]) => [key, r.name]);
      const recipe = recipes[k] || p.recipe || choices[0]?.[0];
      const next = line.queue[0];
      const ingredients = next
        ? Object.entries(I.recipes[next.recipe].input)
            .map(
              ([item, qty]) =>
                name(item) +
                " " +
                region().stock[item] +
                " in stock / " +
                qty +
                " per run",
            )
            .join(" · ")
        : "";
      return (
        '<section class="pr-card pr-queue"><header><h3>Batch queue</h3>' +
        badge(line.queue.length + " / " + line.limit) +
        "</header>" +
        (p.job
          ? '<p class="pr-now">Running · ' +
            esc(I.recipes[p.job.recipe].name) +
            " · " +
            Math.round(p.job.progress * 100) +
            "%</p>"
          : note(
              p.service > 0
                ? "Line is being serviced."
                : next
                  ? "Waiting to start the first queued batch."
                  : "Line is available.",
            )) +
        (next ? note("Next batch · " + ingredients) : "") +
        (line.queue.length
          ? "<ol>" +
            line.queue
              .map(
                (q, idx) =>
                  "<li><div><b>" +
                  esc(I.recipes[q.recipe].name) +
                  "</b><small>" +
                  esc(
                    q.runs +
                      " run" +
                      (q.runs === 1 ? "" : "s") +
                      " · " +
                      (q.source === "planner"
                        ? "Production office"
                        : "Manual") +
                      (q.bookingId != null ? " · order #" + q.bookingId : ""),
                  ) +
                  '</small></div><div class="pr-actions">' +
                  button(
                    'data-board-batch-move="' +
                      q.id +
                      '" data-line="' +
                      k +
                      '" data-direction="up" aria-label="Move batch ' +
                      q.id +
                      ' up"',
                    "↑",
                    { disabled: idx === 0 },
                  ) +
                  button(
                    'data-board-batch-move="' +
                      q.id +
                      '" data-line="' +
                      k +
                      '" data-direction="down" aria-label="Move batch ' +
                      q.id +
                      ' down"',
                    "↓",
                    { disabled: idx === line.queue.length - 1 },
                  ) +
                  button(
                    'data-board-batch-cancel="' +
                      q.id +
                      '" data-line="' +
                      k +
                      '" aria-label="Cancel batch ' +
                      q.id +
                      '"',
                    "Cancel",
                  ) +
                  "</div></li>",
              )
              .join("") +
            "</ol>"
          : note("No batches waiting.")) +
        select(
          'data-board-batch-recipe="' + k + '"',
          "Recipe to queue",
          recipe,
          choices,
        ) +
        button('data-board-batch-add="' + k + '"', "Queue one batch", {
          disabled: line.queue.length >= line.limit,
        }) +
        "</section>"
      );
    }
    function batches() {
      const keys = I.lines.filter((k) => region().plants[k].level);
      if (!keys.length)
        return note(
          "Commission a production plant before queuing its first batch.",
        );
      if (!keys.includes(plantKey)) plantKey = keys[0];
      return (
        select(
          "data-board-line",
          "Production line",
          plantKey,
          keys.map((k) => [k, I.facilities[k].name]),
        ) + lineQueue(plantKey)
      );
    }
    function yardControls(v = yard()) {
      return (
        '<section class="pr-card"><header><h3>Loading capacity</h3></header><dl class="pr-metrics">' +
        metric("Staged to depart", v.stagedUnits + " units") +
        metric("Inbound space held", v.reservedInbound + " units") +
        metric("Completed bay jobs", v.moves) +
        metric("Cumulative wait", duration(v.waitSeconds)) +
        '</dl><div class="pr-actions">' +
        v.upgrades
          .map((u) =>
            action(
              "yardUpgrade",
              u.cost == null
                ? esc(u.name) + " · maximum"
                : "Add " +
                    (u.key === "bay" ? "bay" : "forklift") +
                    " · " +
                    fmt(u.cost),
              u.key,
              "",
              "secondary compact",
              u.cost == null || state().cash < u.cost,
            ),
          )
          .join("") +
        "</div></section>"
      );
    }
    function yardPanel() {
      const v = yard();
      const bays = v.baySlots
        .map((slot) => {
          const load = v.loads.find((l) => l.id === slot.loadId);
          return button(
            'data-board-bay="' +
              slot.id +
              '" aria-pressed="' +
              (bayId === slot.id) +
              '"',
            "Bay " +
              slot.id +
              " · " +
              (load ? phases[load.phase] || load.phase : "Available"),
          );
        })
        .join("");
      const loads = v.loads
        .map((l) => {
          const selected = truckId === l.id;
          return (
            '<button type="button" class="pr-choice" data-board-truck="' +
            esc(l.id) +
            '" aria-pressed="' +
            selected +
            '"><span><b>' +
            esc(name(l.item)) +
            " × " +
            l.qty +
            "</b><small>" +
            esc(l.id) +
            (l.bay ? " · Bay " + l.bay : "") +
            "</small></span><span>" +
            esc(phases[l.phase] || l.phase) +
            "</span></button>"
          );
        })
        .join("");
      const chosen = v.loads.find((l) => l.id === truckId);
      const berth = v.baySlots.find((slot) => slot.id === bayId);
      const teams = v.forkSlots
        .map((slot) =>
          slot.loadId
            ? "Forklift " +
              slot.id +
              " · bay " +
              slot.bay +
              " · " +
              Math.round(slot.progress * 100) +
              "%"
            : "Forklift " + slot.id + " available",
        )
        .join(" · ");
      const detail = chosen
        ? '<dl class="pr-metrics">' +
          metric("Selected movement", chosen.id) +
          metric("Current phase", phases[chosen.phase] || chosen.phase) +
          metric("Origin", I.regions[chosen.origin]?.name || "Local depot") +
          metric("Time waiting", duration(chosen.wait || 0)) +
          (chosen.blockedBy
            ? metric(
                "Held for",
                chosen.blockedBy + " · queue " + chosen.queuePosition,
              )
            : "") +
          (chosen.bookingId != null
            ? metric("Customer booking", "#" + chosen.bookingId)
            : "") +
          (["loading", "unloading"].includes(chosen.phase)
            ? metric(
                "Handled",
                Math.floor(chosen.handledUnits || 0) +
                  " / " +
                  chosen.qty +
                  " units",
              )
            : "") +
          "</dl>"
        : berth
          ? note(
              "Bay " +
                berth.id +
                " · " +
                (berth.loadId
                  ? "Handling movement " + berth.loadId
                  : "Ready for a truck."),
            )
          : "";
      return (
        '<section class="pr-card"><header><h3>Loading yard</h3>' +
        badge(
          v.bays +
            (v.bays === 1 ? " bay" : " bays") +
            " · " +
            v.forklifts +
            (v.forklifts === 1 ? " forklift" : " forklifts"),
        ) +
        "</header>" +
        '<div class="pr-actions">' +
        bays +
        "</div>" +
        note(teams) +
        detail +
        (loads
          ? '<div class="pr-loads">' + loads + "</div>"
          : note("The yard has no scheduled movements.")) +
        "</section>" +
        yardControls(v)
      );
    }
    function history() {
      const rows = board().receipts;
      return (
        '<section class="pr-card" data-board-history><header><h3>Settled orders</h3></header>' +
        (rows.length
          ? rows
              .map(
                (r) =>
                  '<article class="pr-receipt" data-settlement-id="' +
                  esc(r.id) +
                  '"><header><b>' +
                  esc(r.name) +
                  "</b><strong>" +
                  esc(money(r.paid)) +
                  "</strong></header>" +
                  note(r.buyer + " · delivered at " + duration(r.settledAt)) +
                  '<dl class="pr-metrics">' +
                  metric("Goods cost", money(r.basis)) +
                  metric(
                    "Realized margin",
                    finite(r.basis) ? money(r.paid - r.basis) : "—",
                  ) +
                  "</dl></article>",
              )
              .join("")
          : note(
              "Payment and realized goods margin appear when an order is fully delivered.",
            )) +
        "</section>"
      );
    }
    function render() {
      if (lastRegion !== district()) reset();
      return (
        '<div class="pr-board" data-production-board><header class="pr-mast"><div><small>' +
        esc(I.regions[district()].name) +
        "</small><h2>Dispatch board</h2></div></header>" +
        '<nav class="pr-tabs" aria-label="Dispatch board sections">' +
        Object.entries(sections)
          .map(([id, title]) =>
            button(
              'data-board-section="' +
                id +
                '" aria-pressed="' +
                (section === id) +
                '"',
              title,
            ),
          )
          .join("") +
        "</nav>" +
        { orders, lines: batches, yard: yardPanel, history }[section]() +
        "</div>"
      );
    }
    function perform(verb, key, value) {
      clearForecast();
      after(I.action(state(), district(), verb, key, value));
    }
    function chooseYard(kind, id) {
      truckId = kind === "truck" ? id : null;
      bayId = kind === "bay" ? Number(id) : null;
    }
    function click(el) {
      const d = el.dataset;
      if (d.boardJump) {
        jump(d.boardJump);
        return true;
      }
      if (d.boardSection) {
        section = d.boardSection;
        if (section !== "orders") clearForecast();
      } else if (d.boardOffer || d.boardOrder) {
        selection = d.boardOffer
          ? { type: "offer", id: d.boardOffer }
          : { type: "order", id: Number(d.boardOrder) };
        source = null;
        compare = false;
        clearForecast();
      } else if (d.boardCompare !== undefined) {
        compare = true;
        clearForecast();
      } else if (d.boardRefresh !== undefined) clearForecast();
      else if (d.boardBook !== undefined) {
        const b = board(),
          selected = resolve(b);
        if (selection?.type !== "offer" || !selected?.available) return true;
        const response =
          selected.offerId === "county"
            ? I.action(state(), district(), "book")
            : I.action(state(), district(), "acceptOffer", selected.offerId);
        const accepted = board().active.find(
          (x) => x.offerId === selected.offerId,
        );
        if (accepted) {
          selection = { type: "order", id: accepted.id };
          compare = false;
        }
        clearForecast();
        after(response);
        return true;
      } else if (d.boardPromote) {
        compare = false;
        perform("orderPriority", d.boardPromote, "first");
        return true;
      } else if (d.boardDispatch) {
        perform("dispatchOrder", d.boardDispatch);
        return true;
      } else if (d.boardApplySource !== undefined) {
        if (source) perform("procurement", "", source);
        return true;
      } else if (d.boardBatchAdd) {
        const k = d.boardBatchAdd;
        perform("batchAdd", k, recipes[k] || region().plants[k].recipe);
        return true;
      } else if (d.boardBatchMove) {
        perform("batchMove", d.line, {
          id: Number(d.boardBatchMove),
          direction: d.direction,
        });
        return true;
      } else if (d.boardBatchCancel) {
        perform("batchCancel", d.line, Number(d.boardBatchCancel));
        return true;
      } else if (d.boardTruck || d.boardBay) {
        chooseYard(d.boardTruck ? "truck" : "bay", d.boardTruck || d.boardBay);
      } else return false;
      repaint();
      if (d.boardOffer || d.boardOrder) jump("detail");
      return true;
    }
    function change(el) {
      const d = el.dataset;
      if (d.boardSource !== undefined) {
        source = el.value;
        compare = false;
        clearForecast();
      } else if (d.boardLine !== undefined) plantKey = el.value;
      else if (d.boardBatchRecipe) recipes[d.boardBatchRecipe] = el.value;
      else return false;
      const focused = document.activeElement === el;
      const selector =
        d.boardSource !== undefined
          ? "[data-board-source]"
          : d.boardLine !== undefined
            ? "[data-board-line]"
            : '[data-board-batch-recipe="' + d.boardBatchRecipe + '"]';
      el.blur();
      repaint();
      if (focused)
        document
          .querySelector("#industry-page " + selector)
          ?.focus({ preventScroll: true });
      return true;
    }
    return {
      render,
      click,
      change,
      reset,
      lineQueue,
      yardPanel,
      yardControls,
      chooseYard,
      clearForecast,
      section: () => section,
      truck: () => truckId,
      bay: () => bayId,
    };
  }
  root.FarmProductionUI = { create };
})(window);
