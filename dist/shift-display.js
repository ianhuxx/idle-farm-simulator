/* Live farm controls and shift accounting. Observe on either side of a complete
   farm + district tick so crossings of the 180-second day survive save/resume. */
(function (root) {
  "use strict";
  const length = 180;
  const dayOf = (at) => Math.floor(at / length) + 1;
  const whole = (v) => Number.isSafeInteger(v) && v >= 0;
  const sum = (rows, f) => rows.reduce((n, r) => n + f(r), 0);
  const clock = (seconds) => {
    const t = Math.floor(Math.max(0, seconds));
    return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
  };
  // Enterprise output includes both sites. District output increments at the
  // very same batch completion so subtract its change, including migrated games
  // where these two historical series may have different opening balances.
  function counters(s) {
    return {
      output: sum(
        Object.values(s.costing?.enterprise?.rows || {}),
        (r) => r.output,
      ),
      regional: sum(s.industry?.regions || [], (r) => r.output),
      orders: s.completed,
      shipped: s.shipped,
    };
  }
  function open(s, last, from) {
    s.shiftReadout = {
      version: 1,
      day: dayOf(s.elapsed),
      from,
      at: s.elapsed,
      last,
      totals: { made: 0, orders: 0, shipped: 0 },
    };
    return s.shiftReadout;
  }
  function verify(s) {
    if (s.shiftReadout === undefined) return true;
    const r = s.shiftReadout;
    if (
      !r ||
      r.version !== 1 ||
      !r.last ||
      !r.totals ||
      !whole(r.day) ||
      !Number.isFinite(r.from) ||
      !Number.isFinite(r.at) ||
      r.from < 0 ||
      r.from > r.at ||
      r.at > s.elapsed ||
      dayOf(r.from) !== r.day ||
      dayOf(r.at) !== r.day
    )
      return false;
    const current = counters(s);
    return (
      Object.keys(current).every(
        (k) => whole(r.last[k]) && r.last[k] <= current[k],
      ) &&
      ["made", "orders", "shipped"].every(
        (k) =>
          whole(r.totals[k]) &&
          r.totals[k] <= r.last[k === "made" ? "output" : k],
      )
    );
  }
  function observe(s) {
    const now = s.elapsed,
      day = dayOf(now),
      last = counters(s);
    let r = s.shiftReadout;
    if (!r || now < r.at) return open(s, last, now);
    const old = r.last;
    const made = last.output - old.output - (last.regional - old.regional);
    if (made < 0 || Object.keys(last).some((k) => last[k] < old[k]))
      return open(s, last, now);
    if (day !== r.day) {
      // Larger jumps can be imported/manually advanced snapshots. Their events
      // cannot be assigned to one side of midnight from cumulative counters.
      if (day !== r.day + 1 || now - r.at > 2) return open(s, last, now);
      r = open(s, last, (day - 1) * length);
    }
    r.totals.made += made;
    r.totals.orders += last.orders - old.orders;
    r.totals.shipped += last.shipped - old.shipped;
    r.at = now;
    r.last = last;
    return r;
  }
  function create(ctx) {
    const S = root.FarmSim,
      C = S.crew,
      esc = ctx.esc;
    let selection = { kind: "plot" };
    const roomy = root.matchMedia?.("(min-width: 901px)");
    let logPreference = null;
    const logExpanded = () => logPreference ?? roomy?.matches ?? true;
    const item = (k) => S.items[k]?.name || k || "goods";
    const site = (k) => S.facilities[k]?.name || k;
    const money = (n) => (n <= -0.5 ? "−" : "") + ctx.fmt(Math.abs(n));
    const name = (id) => C.people[id] || "Farmhand";
    const action = (key, label, id = "") =>
      '<button class="secondary compact" data-shift-action="' +
      key +
      '" data-shift-id="' +
      esc(String(id)) +
      '">' +
      esc(label) +
      "</button>";
    const nav = (page, label) => action("page", label, page);
    const row = (label, val) => ctx.summary(esc(label), esc(String(val)));
    const customer = (id) =>
      id ? action("order", id, id) : nav("orders", "Orders");
    const section = (label, body, css = "") =>
      '<section class="inspector-section ' +
      css +
      '"><h3>' +
      esc(label) +
      "</h3>" +
      body +
      "</section>";
    function strip(s) {
      const r = observe(s),
        start = (r.day - 1) * length,
        partial = r.from > start + 0.001;
      const kpi = (label, value, hint) =>
        '<div class="shift-kpi" title="' +
        esc(hint) +
        '"><small>' +
        esc(label) +
        "</small><strong>" +
        esc(String(value)) +
        "</strong></div>";
      const profit = S.costing.report(s).shifts[0]?.profit || 0;
      const farmWindow = partial
        ? "Farm counts since " + clock(r.from - start)
        : "Today";
      const profitStart = Math.max(start, s.costing.openedAt);
      return (
        '<div class="shift-clock"><small>Farm day ' +
        r.day +
        "</small><strong>" +
        clock(s.elapsed - start) +
        " <small>/ 3:00</small></strong></div>" +
        '<div class="shift-transport compact" role="group" aria-label="Simulation speed">' +
        '<button class="compact" data-do="pause" aria-label="' +
        (s.settings.paused ? "Resume" : "Pause") +
        ' simulation" aria-pressed="' +
        s.settings.paused +
        '">' +
        (s.settings.paused ? "Resume" : "Pause") +
        "</button>" +
        [1, 2, 4]
          .map(
            (n) =>
              '<button class="compact" data-speed="' +
              n +
              '" aria-label="' +
              n +
              ' times speed" aria-pressed="' +
              (!s.settings.paused && s.settings.speed === n) +
              '">' +
              n +
              "×</button>",
          )
          .join("") +
        '</div><div class="shift-kpis">' +
        kpi(
          "Company profit",
          money(profit),
          "Company-wide accrued profit since " +
            clock(profitStart - start) +
            " this day, including depreciation.",
        ) +
        kpi(
          "County orders",
          r.totals.orders,
          farmWindow + " · county contracts completed and paid.",
        ) +
        kpi(
          "Farm output",
          r.totals.made,
          farmWindow +
            " · units harvested, produced by animals or milled on the farm.",
        ) +
        kpi(
          "Farm shipped",
          r.totals.shipped,
          farmWindow + " · units delivered to the market or county orders.",
        ) +
        "</div>" +
        (partial
          ? '<small class="shift-coverage">' + farmWindow + "</small>"
          : "")
      );
    }
    function plot(s) {
      const p = s.crew.selected,
        lot = s.crew.plots[p],
        plan = S.shiftPlan.view(s, S).plots[p];
      const routine = plan.routine;
      const state = routine
        ? item(routine.crop) + " · " + routine.status
        : "Manual orders";
      const control = routine
        ? ctx.btn(
            "planRoutineState",
            routine.enabled ? "Pause routine" : "Resume routine",
            p,
            routine.enabled ? "pause" : "resume",
            "secondary compact",
          )
        : ctx.btn(
            "planRoutine",
            "Start field routine",
            p,
            lot.next,
            "primary compact",
          );
      const next = !lot.order && routine?.next
        ? "Next pass · " + (C.tasks[routine.next] || routine.next)
        : "";
      const details = routine
        ? '<p class="hint">' +
          esc([routine.reason, next].filter(Boolean).join(" · ")) +
          "</p>"
        : "";
      return (
        section(
          "Field routine",
          row("Schedule", state) +
            details +
            '<div class="inspector-actions">' +
            control +
            action("plan", "Manage plan") +
            "</div>",
          "inspector-routine",
        ) +
        section("Field work", ctx.fieldPanel()) +
        '<div class="inspector-actions">' +
        action("facility", "Field upgrades", "field") +
        "</div>"
      );
    }
    function bay(s, actor, id) {
      const slot = s.dock?.slots.findIndex(
        (e) => e?.actor === actor && e.id === id,
      );
      if (slot >= 0) return "Bay " + (slot + 1) + " · in service";
      const queue = s.dock?.queue.findIndex(
        (e) => e.actor === actor && e.id === id,
      );
      return queue >= 0 ? "Queue position " + (queue + 1) : "";
    }
    function worker(s, id) {
      const w = s.crew.workers.find((w) => w.id === Number(id));
      if (!w)
        return section("Farmhand", "<p>This farmhand is off the roster.</p>");
      const load = w.cargo ? w.cargo + " " + item(w.item) : "Empty";
      const status = ctx.crewStatus(w) || "Available",
        loc = bay(s, "worker", w.id);
      return section(
        name(w.id),
        row("Role", C.roles[w.role][0]) +
          row("Assignment", status) +
          (w.claim ? row("Acre", C.names[w.claim[0]]) : "") +
          (w.state === "work" ? ctx.gauge(w.progress, "Tile work") : "") +
          row("Basket", load + " / " + C.bag(s, w)) +
          (loc ? row("Barn dock", loc) : "") +
          '<div class="inspector-actions">' +
          (ctx.watchButton ? ctx.watchButton(w.id) : "") +
          ctx.button("crewshop", "Hire & equip", "secondary compact") +
          action("plan", "Work plan") +
          "</div>",
        "inspector-flow",
      );
    }
    function laneTitle(t) {
      if (t.purpose === "return") return "Returning empty";
      if (t.phase === "collect") return "Outbound pickup";
      return t.purpose === "contract"
        ? "County order"
        : t.purpose === "pickup"
          ? "Farm pickup"
          : "Market sale";
    }
    function loadPanel(s, choice) {
      const isCart = choice.kind === "cart",
        id = choice.id;
      const t = s.trips.find((t) =>
        isCart ? t.cartId === Number(id) : t.id === id,
      );
      const staged = !t && !isCart && s.waiting.find((t) => t.id === id);
      if (!t && !staged) {
        const record =
          !isCart &&
          [s.orderBook.active, ...s.orderBook.history]
            .flatMap((o) => o.loads)
            .find((l) => l.id === id);
        const heading = isCart ? "Cart " + (Number(id) + 1) : id || "Load";
        return section(
          heading,
          row(
            "Status",
            isCart ? "Parked at barn" : record?.stage || "Off the active board",
          ) +
            (record
              ? row("Manifest", record.qty + " " + item(record.item))
              : "") +
            (isCart ? row("Capacity", S.load(s) + " units") : "") +
            '<div class="inspector-actions">' +
            customer(record?.orderId) +
            action("select", "Hauling barn", "barn") +
            "</div>",
          "inspector-flow",
        );
      }
      const trip = t || staged;
      const heading = t ? "Cart " + (t.cartId + 1) + " · " + t.id : trip.id;
      const status = t
        ? bay(s, "cart", t.cartId) || laneTitle(t)
        : "Staged at barn";
      return section(
        heading,
        row("Status", status) +
          row(
            "Route",
            site(trip.from || "barn") + " → " + site(trip.to || "market"),
          ) +
          row(
            trip.phase === "collect" ? "Pickup manifest" : "Cargo",
            trip.qty ? trip.qty + " " + item(trip.item) : "Empty",
          ) +
          (trip.orderId ? row("County order", trip.orderId) : "") +
          (t && !bay(s, "cart", t.cartId) && t.duration
            ? ctx.gauge(Math.min(1, t.time / t.duration), "Road leg")
            : "") +
          '<div class="inspector-actions">' +
          customer(trip.orderId) +
          action("select", "Hauling barn", "barn") +
          "</div>",
        "inspector-flow",
      );
    }
    function inspector(s) {
      const { kind, id } = selection;
      const titles = {
        plot: "Field orders",
        facility: "Facility controls",
        worker: "Crew assignment",
        crew: "Farm crew",
        cart: "Fleet dispatch",
        load: "Freight dispatch",
      };
      let body;
      if (kind === "facility") body = ctx.facilityPanel(id);
      else if (kind === "worker") body = worker(s, id);
      else if (kind === "crew") body = ctx.crewPanel();
      else if (kind === "load" || kind === "cart")
        body = loadPanel(s, selection);
      else body = plot(s);
      return (
        '<header class="inspector-head"><small class="inspector-kicker">Inspector</small><h2>' +
        titles[kind] +
        '</h2></header><div class="inspector-body">' +
        body +
        "</div>"
      );
    }
    function fleet(s) {
      const actor = (kind, id, title, status, flag) =>
        '<button class="fleet-actor" data-shift-actor="' +
        kind +
        '" data-shift-id="' +
        id +
        '" data-status="' +
        flag +
        '" aria-pressed="' +
        ((selection.kind === kind && Number(selection.id) === id) ||
          (kind === "cart" &&
            selection.kind === "load" &&
            s.trips.some((t) => t.cartId === id && t.id === selection.id))) +
        '"><span class="fleet-name">' +
        esc(title) +
        '</span><small class="fleet-state">' +
        esc(status) +
        "</small></button>";
      const workers = s.crew.workers.map((w) =>
        actor(
          "worker",
          w.id,
          name(w.id),
          ctx.crewStatus(w) || "Available",
          w.state === "blocked"
            ? "blocked"
            : w.state === "idle"
              ? "idle"
              : "active",
        ),
      );
      const carts = Array.from({ length: S.fleet(s) }, (_, i) => {
        const t = s.trips.find((t) => t.cartId === i);
        const status = t
          ? (bay(s, "cart", i) || laneTitle(t)) +
            (t.qty && t.phase === "loaded"
              ? " · " + t.qty + "/" + S.load(s)
              : "")
          : "Parked";
        return actor(
          "cart",
          i,
          "Cart " + (i + 1),
          status,
          t ? "active" : "idle",
        );
      });
      const group = (title, buttons) =>
        '<div class="fleet-group"><small>' +
        title +
        '</small><div class="fleet-actors">' +
        buttons.join("") +
        "</div></div>";
      return (
        '<header class="fleet-head"><h2>Farm fleet</h2></header><div class="fleet-groups">' +
        group("Field crew", workers) +
        group("Freight", carts) +
        "</div>"
      );
    }
    function eventLog(s) {
      const events = [];
      const push = (at, text, link, rank) =>
        events.push({ at, text, link, rank });
      for (const order of [
        s.orderBook.active,
        ...s.orderBook.history.slice(0, 2),
      ]) {
        const id = order.id || "F-" + String(order.index + 1).padStart(4, "0");
        for (const e of [
          ...order.events.slice(0, 6),
          ...(order.supply || []).slice(0, 6),
        ]) {
          const what = e.qty + " " + item(e.item);
          const verbs = {
            reserved: "Reserved",
            departed: "Dispatched",
            delivered: "Delivered",
            harvest: "Harvested",
            unload: "Unloaded",
            production: "Produced",
            collected: "Collected",
            received: "Received",
          };
          const who = e.workerId !== undefined ? name(e.workerId) + " · " : "";
          const place = Number.isInteger(e.plot)
            ? " on " + C.names[e.plot]
            : e.facility
              ? " at " + site(e.facility)
              : "";
          const desc = verbs[e.type]
            ? who + verbs[e.type] + " " + what + place
            : e.type === "paid"
              ? "Order paid · " + money(e.amount)
              : e.type === "accepted"
                ? "County order accepted"
                : e.type === "restored"
                  ? "County order restored"
                  : "";
          if (desc)
            push(
              e.at,
              desc + " · " + id,
              e.loadId ? action("load", e.loadId, e.loadId) : customer(id),
              0,
            );
        }
      }
      for (const t of s.transactions.slice(0, 6))
        push(t.at, t.why + " · " + money(t.amount), nav("ledger", "Ledger"), 1);
      for (const e of s.shiftPlan?.history.slice(0, 6) || [])
        push(
          e.endedAt,
          C.names[e.plot] +
            " · " +
            C.tasks[e.task] +
            " " +
            e.status +
            " · " +
            e.done +
            "/" +
            e.total +
            " tiles",
          action("plot", "Acre", e.plot),
          1,
        );
      for (const f of s.flow.slice(-6).reverse())
        push(
          f.at,
          f.qty + " units · " + site(f.from) + " → " + site(f.to),
          nav("flow", "Flow"),
          2,
        );
      for (const j of s.journal.slice(0, 6))
        push(j.at, j.message, nav("ledger", "Journal"), 3);
      const ordered = events.sort((a, b) => b.at - a.at || a.rank - b.rank);
      const seen = new Set(),
        top = [];
      for (const e of ordered) {
        const key = e.at + "|" + e.text;
        if (seen.has(key)) continue;
        seen.add(key);
        top.push(
          '<div class="shift-event"><time>D' +
            dayOf(e.at) +
            " · " +
            clock(e.at % length) +
            '</time><span class="shift-event-text">' +
            esc(e.text) +
            '</span><span class="shift-event-link">' +
            e.link +
            "</span></div>",
        );
        if (top.length === 6) break;
      }
      const expanded = logExpanded();
      const latest = ordered[0]?.text || "No operations recorded yet.";
      return (
        '<header class="shift-log-head"><h2>Operations log</h2>' +
        '<span class="shift-latest"' + (expanded ? " hidden" : "") + '>' + esc(latest) + '</span>' +
        '<button type="button" class="shift-log-toggle" data-shift-action="toggleLog" aria-controls="shift-log-list" aria-expanded="' +
        expanded + '">' + (expanded ? "Collapse log" : "Expand log") + '</button>' +
        (expanded ? nav("ledger", "Open ledger") : "") +
        '</header><div class="shift-log-list" id="shift-log-list"' + (expanded ? "" : " hidden") + '>' +
        (top.join("") || '<p class="hint">No operations recorded yet.</p>') +
        "</div>"
      );
    }
    function render() {
      const s = ctx.state();
      for (const [id, html] of [
        ["shift-strip", strip],
        ["control-inspector", inspector],
        ["control-fleet", fleet],
        ["shift-log", eventLog],
      ]) {
        const el = document.getElementById(id);
        if (el) {
          if (id === "shift-log") el.dataset.expanded = String(logExpanded());
          ctx.put(el, html(s));
        }
      }
    }
    function inspect(kind, id) {
      const s = ctx.state();
      if (kind === "field" || (kind === "facility" && id === "field"))
        kind = "plot";
      if (Object.hasOwn(S.facilities, kind) && kind !== "field") {
        id = kind;
        kind = "facility";
      }
      if (kind === "trip") kind = typeof id === "number" ? "cart" : "load";
      if (kind === "facility" && !Object.hasOwn(S.facilities, id))
        kind = "plot";
      if (kind === "cart" && (!whole(Number(id)) || Number(id) >= S.fleet(s)))
        kind = "plot";
      if (
        !["plot", "facility", "crew", "worker", "load", "cart"].includes(kind)
      )
        kind = "plot";
      if (
        kind === "plot" &&
        id !== undefined &&
        whole(Number(id)) &&
        s.crew.plots[Number(id)] &&
        s.crew.selected !== Number(id)
      )
        S.action(s, "plot", "", Number(id));
      selection = { kind, id };
    }
    function click(b) {
      const d = b.dataset;
      if (d.shiftActor) {
        const id = Number(d.shiftId);
        if (d.shiftActor === "worker") ctx.focus("worker", id);
        else {
          const trip = ctx.state().trips.find((t) => t.cartId === id);
          if (trip) ctx.focus("trip", trip.id);
          else {
            inspect("cart", id);
            render();
          }
        }
        return true;
      }
      if (!d.shiftAction) return false;
      switch (d.shiftAction) {
        case "toggleLog":
          logPreference = !logExpanded();
          render();
          break;
        case "page":
          ctx.pageTo(d.shiftId);
          break;
        case "order":
          ctx.openOrder ? ctx.openOrder(d.shiftId) : ctx.pageTo("orders");
          break;
        case "plan":
          ctx.managePlan();
          break;
        case "facility":
          ctx.open("facility", d.shiftId);
          break;
        case "select":
          inspect("facility", d.shiftId);
          render();
          break;
        case "load":
          inspect("load", d.shiftId);
          render();
          break;
        case "plot":
          ctx.focus("plot", Number(d.shiftId));
          break;
        default:
          return false;
      }
      return true;
    }
    return {
      render,
      inspect,
      click,
      reset() {
        selection = { kind: "plot" };
      },
    };
  }
  const api = { create, observe, verify };
  root.FarmShiftDisplay = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
