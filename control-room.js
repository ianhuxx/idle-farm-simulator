/* Farm control station. Commands use the same simulation entry points as the desks. */
(function (root) {
  "use strict";
  const tabs = ["orders", "plan", "supply", "company"];
  const jobs = {
    plow: "Plow",
    sow: "Sow",
    water: "Water",
    fertilize: "Fertilize",
    harvest: "Harvest",
  };
  const policies = [
    ["manual", "Manual"],
    ["available", "Any available goods"],
    ["minimum", "Minimum lot"],
    ["full-cart", "Full cart"],
    ["full-order", "Complete order"],
  ];
  function create(ctx) {
    const S = root.FarmSim,
      C = S.crew;
    const {
      state,
      put,
      btn,
      select,
      gauge,
      fmt,
      esc,
      inspect,
      focus,
      open,
      pageTo,
    } = ctx;
    let current = "orders",
      planPlot = null,
      draftTask = "sow",
      draftCrop = "",
      draftRoutineCrop = "",
      supplyAll = false,
      selectedRole = "hand";
    const item = (k) => S.items[k].name;
    const name = (k) => S.facilities[k].name;
    const unit = (n, word) => n + " " + word + (n === 1 ? "" : "s");
    const small = (t) => `<small>${esc(t)}</small>`;
    const clock = (t) =>
      Math.floor(Math.max(0, t) / 60) +
      "m " +
      Math.floor(Math.max(0, t) % 60) +
      "s";
    const act = (
      verb,
      text,
      k = "",
      v = "",
      disabled = false,
      primary = false,
    ) =>
      btn(
        verb,
        esc(text),
        k,
        v,
        primary
          ? "primary compact control-action"
          : "secondary compact control-action",
        disabled,
      );
    const link = (kind, ref, label) =>
      `<button type="button" class="secondary compact control-action" data-control="${kind}" data-ref="${esc(ref)}">${esc(label)}</button>`;
    const jump = (page, label) => link("page", page, label);
    const entity = (kind, id, label) => link("inspect-" + kind, id, label);
    const row = (title, detail, actions = "") =>
      `<li class="control-row"><div><strong>${esc(title)}</strong>${detail ? small(detail) : ""}</div>${actions ? `<div class="control-actions">${actions}</div>` : ""}</li>`;
    const rows = (html) => `<ul class="control-rows">${html}</ul>`;
    const heading = (title, aside = "") =>
      `<div class="control-heading"><h3>${esc(title)}</h3>${aside ? small(aside) : ""}</div>`;
    const section = (title, content, aside = "") =>
      `<section class="control-block">${heading(title, aside)}${content}</section>`;
    const note = (t) => `<p class="control-note">${esc(t)}</p>`;
    const buttons = (html) => `<div class="control-actions">${html}</div>`;
    const status = (t, v) =>
      `<div class="control-status"><b>${esc(t)}</b><span>${esc(v)}</span></div>`;
    const choice = (key, label, opts, current) =>
      `<label class="select-line control-select"><span>${esc(label)}</span><select aria-label="${esc(label)}" data-control-select="${key}">${opts.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(current) ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
    const plots = (s) => (S.shiftPlan || root.FarmShiftPlan).view(s, S);
    const cropList = () =>
      Object.entries(S.crops).map(([key]) => [key, item(key)]);
    const fullPlan = (p) =>
      p.jobs.filter((j) => j.origin !== "routine").length >= p.capacity;
    function choosePlot(key) {
      planPlot = Number(key);
      draftCrop = "";
      draftRoutineCrop = "";
    }
    function showTab(key) {
      if (tabs.includes(key)) current = key;
    }
    function reset() {
      current = "orders";
      planPlot = null;
      draftTask = "sow";
      draftCrop = "";
      draftRoutineCrop = "";
      supplyAll = false;
      selectedRole = "hand";
    }
    function planLink(index, label = "Open field plan") {
      return link("plot-plan", index, label);
    }
    function liveWorker(s, w) {
      const role = C.roles[w.role][0];
      if (w.state === "work" || w.state === "walk") {
        const where = w.claim
          ? C.names[w.claim[0]] + " · tile " + (w.claim[1] + 1)
          : "Field";
        return (
          (w.state === "work" ? C.tasks[w.task] || "Working" : "Walking") +
          " · " +
          where
        );
      }
      const cargo = w.cargo ? w.cargo + " " + item(w.item).toLowerCase() : "";
      return (
        {
          idle: cargo || role + " available",
          return: "Returning to barn",
          haul: "Carrying " + cargo,
          dockWait: "Waiting for a bay",
          blocked: "Barn storage full",
          unload: "Unloading " + cargo,
        }[w.state] || role
      );
    }
    function routineStart(s, p, crop) {
      const r = p.routine;
      if (!r)
        return act(
          "planRoutine",
          "Start field routine",
          p.index,
          crop,
          false,
          true,
        );
      if (!r.enabled)
        return act(
          "planRoutineState",
          "Resume field routine",
          p.index,
          "resume",
          false,
          true,
        );
      return planLink(p.index, "Edit field routine");
    }
    function cropConstraint(s, plan, key) {
      const lots = s.crew.plots;
      const ripe = lots.findIndex((l) =>
        l.tiles.some((t) => t.crop === key && t.phase === "ready"),
      );
      const growing = lots.findIndex(
        (l) =>
          l.tiles.some((t) => t.crop === key && t.phase === "growing") ||
          (l.order?.task === "sow" && l.order.crop === key),
      );
      const bare = lots.findIndex((l) =>
        l.tiles.every((t) => t.phase === "empty"),
      );
      const p = ripe >= 0 ? ripe : growing >= 0 ? growing : bare;
      if (p < 0)
        return [
          "Find space for " + item(key).toLowerCase(),
          "The available acres are planted with other crops.",
          jump("roads", "Inspect land"),
        ];
      const plot = plan.plots[p],
        lot = lots[p],
        place = C.names[p],
        lower = item(key).toLowerCase();
      const choice = ripe >= 0 || growing >= 0 ? "harvest" : "sow";
      const task = plot.jobs.find(
        (j) => j.task === choice && (choice !== "sow" || j.crop === key),
      );
      const covered =
        !!task ||
        (plot.routine?.enabled && plot.routine.crop === key) ||
        (lot.order?.task === choice &&
          (choice !== "sow" || lot.order.crop === key));
      const action = covered
        ? planLink(p, "View field plan")
        : act(
            "planAdd",
            choice === "sow" ? "Queue " + lower + " sowing" : "Queue harvest",
            p,
            choice === "sow" ? "sow:" + key : "harvest",
            fullPlan(plot),
          );
      const where = entity("plot", p, "Inspect acre");
      if (ripe >= 0)
        return [
          "Harvest " + lower,
          place +
            " has " +
            unit(
              lot.tiles.filter((t) => t.crop === key && t.phase === "ready")
                .length,
              "ripe tile",
            ) +
            ".",
          action + where,
        ];
      if (growing >= 0)
        return [
          item(key) + " is growing",
          place + " · harvest starts when eligible tiles ripen.",
          action + where,
        ];
      return [
        "Sow " + lower + " on " + place,
        unit(lot.tiles.filter((t) => t.phase === "empty").length, "bare tile") +
          " available for the next sowing.",
        action + where,
      ];
    }
    function producerConstraint(s, plan, key) {
      if (S.crops[key]) return cropConstraint(s, plan, key);
      const pens = ["dairy", "coop"].map((y) => S.husbandry.view(s, y));
      for (const pen of pens) {
        const species = pen.species.find((a) => a.item === key);
        if (!species) continue;
        const yard = pen.yard,
          visit = entity("facility", yard, "Inspect yard");
        if (!pen.built)
          return [
            "Open " + name(yard).toLowerCase(),
            "This yard supplies " + item(key).toLowerCase() + ".",
            act(
              "build",
              "Build · " + fmt(C.buildCosts[yard]),
              yard,
              "",
              s.cash < C.buildCosts[yard],
            ) + visit,
          ];
        if (!species.count)
          return [
            "Stock " + species.name.toLowerCase(),
            unit(pen.capacity - pen.occupied, "group space") +
              " free in the yard.",
            act(
              "stockAnimal",
              "Stock group · " + fmt(species.price),
              species.key,
              "",
              !species.canStock,
            ) + visit,
          ];
        if (species.ready)
          return [
            "Collect " + item(key).toLowerCase(),
            species.ready + " ready at " + name(yard) + ".",
            act(
              "collect",
              "Collect " + item(key).toLowerCase(),
              species.key,
              "",
              !species.canCollect,
            ) + visit,
          ];
        if (species.feed < species.feedPerCycle)
          return [
            "Feed " + species.name.toLowerCase(),
            unit(species.feed, "portion") +
              " available for a cycle requiring " +
              species.feedPerCycle +
              ".",
            act("feed", species.feedLabel, species.key, "", !species.canFeed) +
              visit,
          ];
        return [
          species.name + " · " + species.status,
          Math.round(species.progress * 100) +
            "% of the next production cycle.",
          visit,
        ];
      }
      if (key === "flour") {
        const visit = entity("facility", "mill", "Inspect mill");
        if (!s.crew.built.mill)
          return [
            "Build a flour mill",
            "Each batch consumes wheat from the barn.",
            act(
              "build",
              "Build · " + fmt(C.buildCosts.mill),
              "mill",
              "",
              s.cash < C.buildCosts.mill,
            ) + visit,
          ];
        if (s.mill.active)
          return [
            "Milling flour",
            Math.round(s.mill.progress * 100) + "% of this batch complete.",
            visit,
          ];
        if (s.stock.wheat < 2)
          return [
            "Bring wheat to the mill",
            "Two stored wheat make one flour.",
            planLink(s.crew.selected) + visit,
          ];
        return [
          "Start the flour mill",
          s.stock.wheat + " wheat available in the barn.",
          act("mill", "Start milling", "mill") + visit,
        ];
      }
      return [
        "Supply " + item(key).toLowerCase(),
        "Inspect sources and committed loads in the county order.",
        jump("orders", "Inspect order"),
      ];
    }
    function constraint(s, v, plan) {
      const t = v.totals;
      if (!v.accepted)
        return [
          "County order available",
          "Accept to open the delivery and start its bonus clock.",
          act("accept", "Accept order", "", "", false, true),
        ];
      if (t.barn > 0 && v.policy === "manual")
        return [
          "Release goods from the barn",
          unit(t.barn, "requested unit") + " available to ship.",
          act("dispatch", "Dispatch available", "", "", false, true) +
            entity("facility", "barn", "Inspect barn"),
        ];
      if (t.barn && (v.policy === "minimum" || v.policy === "full-cart"))
        return [
          "Building a shipping lot",
          unit(t.barn, "unit") +
            " in the barn. The current rule batches each commodity separately.",
          act("dispatch", "Ship available now") +
            jump("orders", "Inspect dispatch"),
        ];
      if (t.transit + t.delivered === t.required) {
        const load = v.loads.find((l) => l.stage === "transit" && l.tripId);
        if (load)
          return [
            "Follow " + load.id,
            load.qty +
              " " +
              item(load.item).toLowerCase() +
              " on the road to market.",
            entity("trip", load.tripId, "Inspect cart"),
          ];
      }
      const carrier = s.crew.workers.find(
        (w) => w.cargo && v.goods.some((g) => g.item === w.item && g.carry),
      );
      if (carrier)
        return [
          carrier.state === "blocked"
            ? "Clear space in the barn"
            : "Receive " + item(carrier.item).toLowerCase(),
          C.people[carrier.id] + " · " + liveWorker(s, carrier),
          entity("worker", carrier.id, "Inspect hand") +
            entity("facility", "barn", "Inspect barn"),
        ];
      if (t.carry) {
        const trip = s.trips.find(
          (t) =>
            t.purpose === "pickup" &&
            t.phase !== "collect" &&
            v.goods.some((g) => g.item === t.item && g.carry),
        );
        return [
          "Receive the incoming pickup",
          unit(t.carry, "unit") + " headed for the hauling barn.",
          trip
            ? entity("trip", trip.id, "Inspect cart")
            : entity("facility", "barn", "Inspect barn"),
        ];
      }
      const good =
        v.goods.find((g) => g.field) || v.goods.find((g) => g.missing);
      if (good) {
        const source = s.trips.find(
          (t) =>
            t.purpose === "pickup" &&
            t.item === good.item &&
            t.phase === "collect",
        );
        if (source)
          return [
            "Collect from " + name(source.to),
            unit(source.qty, "unit") +
              " assigned to cart " +
              (source.cartId + 1) +
              ".",
            entity("trip", source.id, "Inspect cart"),
          ];
        const staged = S.producers.find((p) => s.queued[p][good.item] > 0);
        if (staged)
          return [
            "Pickup at " + name(staged),
            s.queued[staged][good.item] +
              " " +
              item(good.item).toLowerCase() +
              " waiting at the source.",
            entity("facility", staged, "Inspect source") +
              entity("facility", "barn", "Inspect barn"),
          ];
        return producerConstraint(s, plan, good.item);
      }
      return [
        t.reserved ? "Load reserved goods" : "Dispatch from the barn",
        unit(t.reserved || t.barn, "unit") +
          " awaiting the next loading or dispatch cycle.",
        entity("facility", "barn", "Inspect dock"),
      ];
    }
    function fieldOperations(s) {
      const fieldRows = plots(s)
        .plots.map((plan) => {
          const plot = s.crew.plots[plan.index];
          const job = plot.order;
          const ripe = plot.tiles.filter((t) => t.phase === "ready").length;
          const growing = plot.tiles.filter(
            (t) => t.phase === "growing",
          ).length;
          const progress = job
            ? C.tasks[job.task] + " · " + job.done + "/" + job.total
            : ripe
              ? ripe + " ripe tiles"
              : growing
                ? growing + " growing tiles"
                : "Bare ground";
          return row(
            plan.name,
            item(plot.next) + " · " + progress,
            entity("plot", plan.index, "Inspect"),
          );
        })
        .join("");
      return (
        section(
          "Field operations",
          rows(fieldRows) +
            buttons(
              jump("estate", "Farm headquarters") + jump("plan", "Field plan"),
            ),
        ) +
        section(
          "Business",
          rows(
            row("Cash", fmt(s.cash)) +
              row("Farm sales", fmt(s.sales)) +
              row("Units shipped", String(s.shipped)),
          ) +
            buttons(
              jump("estate/capital", "Finance") +
                jump("estate/land", "Land packages"),
            ),
        )
      );
    }
    function orders(s) {
      if (s.estate?.status === "founded") return fieldOperations(s);
      const v = S.orders.view(s),
        plan = plots(s),
        [title, detail, action] = constraint(s, v, plan);
      const orderGoods = v.goods
        .map((g) => item(g.item) + " " + g.delivered + "/" + g.required)
        .join(" · ");
      const acre = s.crew.selected,
        p = plan.plots[acre],
        crop =
          v.goods.find((g) => S.crops[g.item] && g.missing)?.item ||
          s.crew.plots[acre].next;
      const rule = p.routine,
        routineText = rule
          ? rule.enabled
            ? item(rule.crop) + " · " + rule.status
            : "Field routine paused"
          : "Repeat " +
            item(crop).toLowerCase() +
            " sowing and harvest on " +
            p.name;
      const auto = v.policy !== "manual",
        dispatch = auto
          ? jump("orders", "Dispatch rules")
          : act(
              "orderPolicy",
              "Enable automatic dispatch",
              "",
              "available",
              !v.accepted,
            );
      const due = v.dueAt - s.elapsed;
      let html = section(
        v.name,
        `<span class="control-kicker">${esc(v.id)} · ${fmt(v.reward)}${v.accepted ? (due >= 0 ? " · bonus " + clock(due) : " · bonus elapsed") : " · offered"}</span>` +
          gauge(
            v.totals.delivered / Math.max(1, v.totals.required),
            "County units delivered",
          ) +
          small(orderGoods) +
          status(title, detail) +
          buttons(action),
      );
      html += section(
        "Automatic work",
        status("Field routine", routineText) +
          buttons(routineStart(s, p, crop)) +
          status(
            "Dispatch for this order",
            auto
              ? policies.find(([k]) => k === v.policy)?.[1] || v.policy
              : "Manual release from the barn",
          ) +
          buttons(dispatch),
      );
      const offers = S.economy
        .offers(s)
        .map((o) => {
          const qty = Math.min(o.remaining, s.stock[o.item]),
            total = o.unit * qty;
          return row(
            o.name,
            `${item(o.item)} · ${o.booked}/${o.limit} booked · ${fmt(o.unit)} each`,
            qty
              ? act("buyerOffer", "Book " + qty + " · " + fmt(total), "", o.id)
              : "",
          );
        })
        .join("");
      html += section(
        "Local buyers",
        rows(offers) +
          buttons(
            jump("market", "Market board") +
              jump("orders", "County order book"),
          ),
        "Day " + S.day(s),
      );
      return html;
    }
    function plan(s) {
      const book = plots(s),
        index =
          planPlot === null
            ? s.crew.selected
            : Math.min(planPlot, book.plots.length - 1);
      const p = book.plots[index],
        lot = s.crew.plots[index],
        crop = draftCrop || lot.next,
        routineCrop = draftRoutineCrop || p.routine?.crop || lot.next;
      const strip = book.plots
        .map((a) => {
          const o = s.crew.plots[a.index].order,
            queued = a.jobs.filter((j) => j.startedAt == null);
          const next = queued[0],
            r = a.routine;
          const display = o
            ? root.AgricultureUI.orderLabel(S, o) +
              " · " +
              o.done +
              "/" +
              o.total +
              " tiles"
            : next
              ? (jobs[next.task] || next.task) + " · " + next.status
              : r
                ? (r.next ? (jobs[r.next] || r.next) + " · " : "") + r.status
                : "Idle";
          const fraction = o
            ? gauge(o.done / Math.max(1, o.total), a.name + " active tiles")
            : "";
          return `<button type="button" class="control-acre-line" data-control="plot-plan" data-ref="${a.index}" aria-pressed="${a.index === index}"><strong>${esc(a.name)}</strong><span>${esc(display)}</span><small>${queued.length} queued</small>${fraction}</button>`;
        })
        .join("");
      const priority = select(
        "planPriority",
        index,
        "Crew priority",
        [
          ["high", "High"],
          ["normal", "Normal"],
          ["low", "Low"],
        ],
        p.priority,
      );
      const active = lot.order
        ? root.AgricultureUI.orderLabel(S, lot.order) +
          " · " +
          lot.order.done +
          "/" +
          lot.order.total +
          " tiles"
        : "No field work in progress";
      let html = section(
        "Acre schedule",
        `<div class="control-acre-strip">${strip}</div>`,
        unit(book.plots.length, "acre"),
      );
      html += section(
        p.name,
        priority +
          small(active) +
          buttons(entity("plot", index, "Inspect acre")),
        unit(p.jobs.length, "job"),
      );
      const queue = p.jobs
        .map((j, i) => {
          const locked = j.status === "working" || j.startedAt != null,
            blocked = j.reason || j.status;
          const label =
            (jobs[j.task] || j.task) +
            (j.task === "sow" ? " " + item(j.crop).toLowerCase() : "");
          const progress = locked
            ? " · " + j.done + "/" + j.total + " tiles"
            : "";
          const previous = p.jobs[i - 1],
            lockPrev =
              previous?.status === "working" || previous?.startedAt != null;
          const controls = locked
            ? ""
            : act("planMove", "Up", j.id, "up", !i || lockPrev) +
              act("planMove", "Down", j.id, "down", i === p.jobs.length - 1) +
              act("planCancel", "Cancel", j.id);
          const variant =
            j.task === "sow" && !locked
              ? select("planCrop", j.id, "Queued seed", cropList(), j.crop)
              : "";
          return `<li class="control-row"><div><strong>${i + 1}. ${esc(label)}</strong>${small(blocked + progress)}</div>${variant}${controls ? buttons(controls) : ""}</li>`;
        })
        .join("");
      const taskInputs =
        choice("task", "Next task", Object.entries(jobs), draftTask) +
        (draftTask === "sow" ? choice("crop", "Seed", cropList(), crop) : "");
      const key = draftTask === "sow" ? "sow:" + crop : draftTask;
      html += section(
        "Job queue",
        queue
          ? `<ol class="control-queue control-rows">${queue}</ol>`
          : note("No jobs queued for this acre."),
      );
      html += section(
        "Add a job",
        taskInputs +
          (draftTask === "fertilize"
            ? note(
                "A queued dressing waits for the selected material. Buy fertilizer in Supply or collect compost from livestock.",
              )
            : "") +
          buttons(act("planAdd", "Queue job", index, key, fullPlan(p), true)),
      );
      const r = p.routine;
      const inputs = S.agriculture.inputs(s, index);
      const seedChoice = choice(
        "routineCrop",
        "Routine seed",
        cropList(),
        routineCrop,
      );
      if (!r)
        html += section(
          "Field routine",
          seedChoice +
            note(
              "Your crew plows, sows and harvests between queued jobs. A full barn holds loaded baskets until stock leaves.",
            ) +
            buttons(routineStart(s, p, routineCrop)),
        );
      else {
        const switchers =
          select(
            "planRoutineWater",
            index,
            "Water each crop",
            [
              ["off", "Off"],
              ["on", "On"],
            ],
            r.water ? "on" : "off",
          ) +
          select(
            "fieldFertilizer",
            index,
            "Automatic dressing",
            root.AgricultureUI.policyChoices,
            inputs.policy,
          ) +
          select(
            "planRoutineOverflow",
            index,
            "Sell overflow",
            [
              ["off", "Off"],
              ["on", "On"],
            ],
            r.overflow ? "on" : "off",
          );
        const floors = [
          ...new Set([0, 50, 100, 250, 500, 1000, r.reserve]),
        ].sort((a, b) => a - b);
        const floor = select(
          "planRoutineReserve",
          index,
          "Keep cash",
          floors.map((n) => [n, fmt(n)]),
          r.reserve,
        );
        const detail = [
          r.status,
          r.reason,
          r.next ? "Next " + (jobs[r.next] || r.next).toLowerCase() : "",
        ]
          .filter(Boolean)
          .join(" · ");
        html += section(
          "Field routine",
          status(item(r.crop) + " · " + unit(r.cycles, "cycle"), detail) +
            seedChoice +
            switchers +
            note(
              "The crew plows each seedbed and dresses eligible tiles once when the selected material is in stock.",
            ) +
            floor +
            buttons(
              (routineCrop !== r.crop
                ? act("planRoutine", "Apply seed", index, routineCrop)
                : "") +
                act(
                  "planRoutineState",
                  r.enabled ? "Pause routine" : "Resume routine",
                  index,
                  r.enabled ? "pause" : "resume",
                ) +
                act("planRoutineState", "Clear routine", index, "clear"),
            ) +
            note(
              r.overflow
                ? "At 80% barn capacity, this routine sells surplus by the cartload and keeps the outstanding county requirement plus four units of this crop."
                : "Field hands wait with loaded baskets when the barn is full. Sell, dispatch or extend storage to resume.",
            ),
        );
      }
      const history = book.history.filter((j) => j.plot === index).slice(0, 3);
      if (history.length)
        html += section(
          "Recent work",
          rows(
            history
              .map((j) =>
                row(
                  (jobs[j.task] || j.task) + " · " + j.status,
                  j.reason || unit(j.done, "tile") + " worked",
                ),
              )
              .join(""),
          ),
        );
      return html;
    }
    function supply(s) {
      const outbound = (t) => t.purpose === "contract" || t.purpose === "sale";
      const reserved = [
        ...s.waiting,
        ...s.trips.filter((t) => t.dockCleared !== "load"),
      ].filter(outbound);
      const shipped = s.trips
        .filter((t) => outbound(t) && t.dockCleared === "load")
        .reduce((n, t) => n + t.qty, 0);
      const stockRows = S.keys
        .map((key) => {
          const fromCrew = s.crew.workers
            .filter((w) => w.item === key)
            .reduce((n, w) => n + w.cargo, 0);
          const inLoad =
            fromCrew +
            s.trips
              .filter(
                (t) =>
                  t.purpose === "pickup" &&
                  t.item === key &&
                  t.phase !== "collect",
              )
              .reduce((n, t) => n + t.qty, 0);
          const held = reserved
            .filter((t) => t.item === key)
            .reduce((n, t) => n + t.qty, 0);
          if (
            !supplyAll &&
            !s.stock[key] &&
            !inLoad &&
            !held &&
            !S.order(s).goods[key]
          )
            return "";
          return `<tr><th scope="row">${esc(item(key))}</th><td>${s.stock[key]}</td><td>${inLoad}</td><td>${held}</td></tr>`;
        })
        .join("");
      let html = section(
        "Barn inventory",
        `<table class="control-stock"><thead><tr><th>Goods</th><th>Barn</th><th>Inbound</th><th>Held</th></tr></thead><tbody>${stockRows}</tbody></table>` +
          note(
            "Held goods await outbound loading. " +
              unit(shipped, "unit") +
              " on the road to market.",
          ) +
          buttons(
            link(
              "stock",
              "",
              "Show " + (supplyAll ? "active" : "all") + " goods",
            ) + entity("facility", "barn", "Inspect barn"),
          ),
        S.total(s.stock) + "/" + S.capacity(s) + " stored",
      );
      const needs = [];
      for (const k of ["dairy", "coop"]) {
        const v = S.husbandry.view(s, k);
        if (!v.built) continue;
        for (const a of v.species.filter((a) => a.count)) {
          const hungry = a.feed < a.feedPerCycle;
          needs.push(
            row(
              a.name,
              (hungry ? "Needs feed" : a.status) +
                " · " +
                a.feed +
                "/" +
                a.feedMax +
                " portions · " +
                a.ready +
                " ready",
              (a.feed < a.feedMax
                ? act("feed", a.feedLabel, a.key, "", !a.canFeed)
                : "") +
                (a.canCollect
                  ? act(
                      "collect",
                      "Collect " + item(a.item).toLowerCase(),
                      a.key,
                    )
                  : "") +
                entity("facility", k, "Inspect yard"),
            ),
          );
        }
      }
      html += section(
        "Livestock supplies",
        needs.length
          ? rows(needs.join(""))
          : note("No livestock yards operating.") +
              buttons(jump("agriculture", "Crops & livestock")),
      );
      const wear = Object.entries(s.wear)
        .filter(
          ([k, w]) =>
            w < 99 && (!Object.hasOwn(C.buildCosts, k) || s.crew.built[k]),
        )
        .sort((a, b) => a[1] - b[1]);
      html += section(
        "Field inputs & service",
        root.AgricultureUI.stockControls(
          s,
          S.agriculture.inputs(s, s.crew.selected),
          ctx,
        ) +
          (wear.length
            ? rows(
                wear
                  .map(([k, w]) => {
                    const cost = Math.ceil((100 - w) * 0.55);
                    return row(
                      name(k),
                      Math.round(w) + "% condition",
                      act(
                        "repair",
                        "Service · " + fmt(cost),
                        k,
                        "",
                        s.cash < cost,
                      ),
                    );
                  })
                  .join(""),
              )
            : note("Working equipment is in good condition.")) +
          buttons(
            jump("agriculture", "Crops & livestock") +
              link("fertilizer-plan", s.crew.selected, "Schedule fertilizer"),
          ),
      );
      return html;
    }
    function company(s) {
      const c = s.crew,
        beds = C.beds(c),
        [role, cost] = C.roles[selectedRole];
      const staff = rows(
        c.workers
          .map((w) =>
            row(
              C.people[w.id],
              liveWorker(s, w),
              link("focus-worker", w.id, "Locate"),
            ),
          )
          .join(""),
      );
      let html = section(
        "Field crew",
        staff +
          choice(
            "role",
            "New hire",
            Object.entries(C.roles).map(([k, [label, price]]) => [
              k,
              label + " · " + fmt(price),
            ]),
            selectedRole,
          ) +
          buttons(
            act(
              "hire",
              "Hire " + role.toLowerCase(),
              "",
              selectedRole,
              c.workers.length >= beds || s.cash < cost,
            ) +
              (c.rooms < 4 && c.workers.length >= beds
                ? act(
                    "room",
                    "Add quarters · " + fmt(C.roomPrice(c)),
                    "",
                    "",
                    s.cash < C.roomPrice(c),
                  )
                : "") +
              link("open", "crewshop", "Crew & land"),
          ),
        c.workers.length + "/" + beds + " beds",
      );
      const tiles = c.plots.reduce((n, p) => n + p.tiles.length, 0);
      const assets = rows(
        row("Operating cash", fmt(s.cash)) +
          row(
            "Farm land",
            unit(c.plots.length, "acre") + " · " + unit(tiles, "tile"),
          ) +
          row(
            "Field equipment",
            S.facilities.field.tiers[s.levels.field - 1],
            entity("facility", "field", "Inspect"),
          ) +
          row(
            "Hauling fleet",
            unit(S.fleet(s), "cart") + " · " + S.load(s) + " units per load",
            entity("facility", "barn", "Inspect"),
          ),
      );
      html += section(
        "Farm capital",
        assets +
          buttons(
            jump(
              s.estate?.status === "founded" ? "estate/land" : "roads",
              "Land & roads",
            ) + jump("ledger", "Farm ledger"),
          ),
      );
      const ind = s.industry,
        offices = root.FactorySim.offices;
      if (ind)
        html += section(
          "District company",
          rows(
            row(
              "Headquarters",
              "Level " +
                ind.headquarters +
                " · " +
                unit(ind.freightOrders, "freight order") +
                " fulfilled",
            ) +
              row(
                "Offices staffed",
                Object.keys(offices).filter((k) => ind.offices[k] > 0).length +
                  " / " +
                  Object.keys(offices).length +
                  " · loans " +
                  fmt(ind.debt),
              ),
          ) + buttons(jump("industry", "Industrial districts")),
        );
      return html;
    }
    function render() {
      const mount = document.getElementById("control-content");
      if (!mount) return;
      const s = state(),
        body = { orders, plan, supply, company }[current](s);
      put(
        mount,
        `<section class="control-station"><div class="control-body">${body}</div></section>`,
      );
    }
    function click(b) {
      const kind = b.dataset.control;
      if (!kind) return false;
      const ref = b.dataset.ref;
      if (kind === "page") {
        pageTo(ref);
        return true;
      }
      if (kind === "open") {
        open(ref);
        return true;
      }
      if (kind.startsWith("inspect-")) {
        const type = kind.slice(8);
        inspect(type, type === "worker" || type === "plot" ? Number(ref) : ref);
        return true;
      }
      if (kind === "focus-worker") {
        focus("worker", Number(ref));
        return true;
      }
      if (kind === "plot-plan" || kind === "fertilizer-plan") {
        choosePlot(ref);
        showTab("plan");
      }
      if (kind === "fertilizer-plan") draftTask = "fertilize";
      if (kind === "tab") showTab(ref);
      if (kind === "stock") supplyAll = !supplyAll;
      render();
      return true;
    }
    function change(el) {
      const key = el.dataset.controlSelect;
      if (!key) return false;
      if (key === "crop") draftCrop = el.value;
      if (key === "routineCrop") draftRoutineCrop = el.value;
      if (key === "role") selectedRole = el.value;
      if (key === "task") draftTask = el.value;
      el.blur();
      render();
      return true;
    }
    return { render, click, change, reset, showTab };
  }
  root.FarmControl = { create };
})(typeof window !== "undefined" ? window : globalThis);
