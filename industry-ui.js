/* The industrial map, company offices, freight book and production reports. */
(function (root) {
  "use strict";
  const I = root.FactorySim,
    S = root.FarmSim;
  function create(ctx) {
    const { put, icon, sprite, gauge, summary, fmt, esc } = ctx;
    let district = 0,
      view = "map",
      selectedPlant = null,
      freightSection = "cargo",
      flowSection = "lines",
      freightGood = "wheat",
      traceGood = "",
      marginRecipe = "flour",
      showDecisionHistory = false,
      destination = 0,
      zoom = 1,
      routes = true;
    const state = () => ctx.state(),
      ind = () => I.init(state()),
      local = () => ind().regions[district];
    const action = (
      verb,
      text,
      k = "",
      value = "",
      style = "secondary",
      disabled = false,
    ) =>
      '<button class="' +
      style +
      '" data-work="' +
      verb +
      '" data-k="' +
      k +
      '" data-v="' +
      value +
      '"' +
      (disabled ? " disabled" : "") +
      ">" +
      text +
      "</button>";
    const production = root.FarmProductionUI.create({
      state,
      district: () => district,
      fmt,
      esc,
      action,
      after: ctx.after,
      repaint: render,
      put,
    });
    const plantButton = (k, label, style = "secondary") =>
      '<button class="' +
      style +
      '" data-plant="' +
      k +
      '">' +
      label +
      "</button>";
    const tab = (k, name, style = "secondary", section = "") =>
      '<button class="' +
      style +
      '" data-work-view="' +
      k +
      '" data-work-target="' +
      section +
      '">' +
      name +
      "</button>";
    const sel = (key, k, label, opts, value) =>
      '<label class="select-line">' +
      label +
      '<select aria-label="' +
      esc(label) +
      '" data-work-select="' +
      key +
      '" data-k="' +
      k +
      '">' +
      opts
        .map(
          ([v, t]) =>
            '<option value="' +
            v +
            '"' +
            (v == value ? " selected" : "") +
            ">" +
            t +
            "</option>",
        )
        .join("") +
      "</select></label>";
    const line = (msg, cls = "hint") =>
      '<p class="' + cls + '">' + msg + "</p>";
    const inventory = (o) =>
      Object.entries(o)
        .filter(([, n]) => n)
        .map(([k, n]) => n + " " + I.names[k])
        .join(" · ") || "Empty";
    const counter = (n, label) =>
      '<div class="stat-cell"><strong>' +
      n +
      "</strong><span>" +
      label +
      "</span></div>";
    const time = (t) => Math.floor(t / 60) + "m " + Math.floor(t % 60) + "s";
    function status(k) {
      const s = state(),
        d = local(),
        p = d.plants[k];
      if (!p.level) return "Vacant plot";
      if (k === "power")
        return I.demand(d) + " / " + I.capacityPower(s, d) + " power units";
      if (k === "depot")
        return (
          d.freight.filter((t) => t.active).length +
          " / " +
          I.fleet(d) +
          " vehicles active"
        );
      if (p.service > 0) return "Servicing · " + Math.ceil(p.service) + "s";
      if (p.job)
        return I.powerFactor(s, d, k) < 0.9
          ? "Power limited · " + Math.round(p.job.progress * 100) + "%"
          : "Running · " + Math.round(p.job.progress * 100) + "%";
      if (!p.auto || !ind().offices.planning || !d.policies.planning)
        return "Ready for manual batch";
      if (
        d.stock[I.recipes[p.recipe].out] >= p.target &&
        ind().offices.planning === 1
      )
        return "Stock target reached";
      if (ind().offices.planning === 2 && d.booked) {
        const n = I.plan(s, district);
        if (
          !Object.entries(I.recipes).some(([, r]) => r.plant === k && n[r.out])
        )
          return "Waiting for order demand";
      }
      const missing = Object.entries(I.recipes[p.recipe].input).filter(
        ([i, n]) => d.stock[i] < n,
      );
      return missing.length
        ? "Waiting for " +
            missing.map(([key]) => I.names[key].toLowerCase()).join(", ")
        : "Ready for next shift";
    }
    function regionNav() {
      return (
        '<div class="region-nav" aria-label="Industrial districts">' +
        I.regions
          .map(
            (r, i) =>
              '<button data-region="' +
              i +
              '" class="region-chip ' +
              (i === district ? "selected" : "") +
              '" aria-pressed="' +
              (i === district) +
              '">' +
              icon(i === 2 ? "store" : i === 1 ? "activity" : "route") +
              "<span>" +
              r.name +
              "</span><small>" +
              (ind().regions[i].owned ? "Operating" : "Unopened") +
              "</small></button>",
          )
          .join("") +
        "</div>"
      );
    }
    function localNav() {
      const tabs = [
        ["map", "map", "District map"],
        ["schedule", "contract", "Dispatch board"],
        ["freight", "haul", "Freight desk"],
        ["office", "ledger", "Head office"],
        ["flow", "activity", "Flow report"],
      ];
      return (
        '<nav class="industry-tabs" aria-label="Industrial management">' +
        tabs
          .map(
            ([k, i, n]) =>
              '<button class="' +
              (view === k ? "current" : "") +
              '" data-work-view="' +
              k +
              '" aria-pressed="' +
              (view === k) +
              '">' +
              icon(i) +
              n +
              "</button>",
          )
          .join("") +
        "</nav>"
      );
    }
    function lease() {
      const s = state(),
        d = local(),
        r = I.regions[district],
        can =
          district === 0
            ? I.railheadEligible(s)
            : ind().regions[district - 1].owned &&
              ind().freightOrders >= r.orders;
      return (
        '<section class="panel lease-panel"><span class="eyebrow">District lease</span><h2>' +
        r.name +
        "</h2>" +
        line(r.specialty) +
        line(
          "The lease includes a roller mill, powerhouse, freight depot and 8 wheat.",
        ) +
        summary("Lease price", fmt(r.cost)) +
        (can
          ? ""
          : line(
              district === 0
                ? "Deliver 12 units under a field sales agreement or complete the village bakery order to earn the deed."
                : "Open the preceding district and complete " +
                    r.orders +
                    " freight orders.",
              "notice",
            )) +
        action(
          "commission",
          "Commission district",
          "",
          "",
          "primary",
          !can || s.cash < r.cost,
        ) +
        (!d.owned && ctx.profile() === "homestead"
          ? '<div class="scenario-shortcut"><strong>Established cooperative</strong>' +
            line(
              "Play a separate farm with staffed offices and operating production lines.",
            ) +
            '<button class="secondary" data-profile="cooperative">Play industrial scenario</button></div>'
          : "") +
        "</section>"
      );
    }
    const product = (k) =>
      ["butter", "cheese", "bread", "biscuits", "crate", "hamper"].includes(k)
        ? sprite("goods-" + k)
        : "";
    function tender(detailed = false) {
      const s = state(),
        d = local(),
        t = I.info(s, district),
        items = Object.entries(t.goods),
        upcoming = I.info(s, district, d.outlet);
      return (
        '<section class="panel contract industrial-order"><div class="contract-top eyebrow"><span>' +
        icon("contract") +
        (d.booked ? "Booked freight" : "Freight offer") +
        "</span><span>" +
        fmt(t.reward) +
        "</span></div><h2>" +
        t.name +
        '</h2><p class="buyer">' +
        t.buyer +
        '</p><div class="contract-list">' +
        items
          .map(
            ([k, n]) =>
              '<div class="contract-progress"><span class="order-good">' +
              product(k) +
              I.names[k] +
              "</span><strong>" +
              (d.delivered[k] || 0) +
              " / " +
              n +
              "</strong></div>" +
              gauge((d.delivered[k] || 0) / n, k + " delivered"),
          )
          .join("") +
        "</div>" +
        (detailed && d.booked
          ? line(
              "On-time premium +12% · " +
                (s.elapsed - d.started <= t.due
                  ? time(t.due - s.elapsed + d.started) + " left"
                  : "base rate applies") +
                (ind().offices.quality ? " · certified +6%" : ""),
            )
          : "") +
        (detailed
          ? sel(
              "outlet",
              "",
              "Buyer market for next booking",
              Object.entries(I.outlets).map(([k, o]) => [k, o.name]),
              d.outlet,
            ) +
            (d.booked && d.outlet !== d.bookedOutlet
              ? line(
                  "Next buyer · " +
                    upcoming.buyer +
                    " · " +
                    inventory(upcoming.goods) +
                    " · " +
                    fmt(upcoming.reward),
                )
              : "")
          : "") +
        tab("schedule", "Compare buyer offers", "secondary compact") +
        (!d.booked
          ? action("book", "Book freight order", "", "", "contract-action")
          : detailed
            ? action(
                "dispatch",
                "Dispatch available cargo",
                "",
                "",
                "contract-action",
                !items.some(
                  ([k]) => I.need(s, district, k) > 0 && d.stock[k] > 0,
                ),
              )
            : tab("freight", "Manage freight", "contract-action", "order")) +
        "</section>"
      );
    }
    function facilities() {
      return (
        '<section class="facilities-section"><div class="facility-heading"><h2>' +
        icon("fence") +
        "District facilities</h2><span>" +
        Object.values(local().plants).filter((p) => p.level).length +
        ' commissioned</span></div><div class="works-facilities">' +
        Object.entries(I.facilities)
          .map(
            ([k, f]) =>
              '<button class="facility-card" data-plant="' +
              k +
              '"><span class="facility-visual">' +
              sprite("works-" + k) +
              '<span class="level">' +
              (local().plants[k].level
                ? "LV " + local().plants[k].level
                : "PLOT") +
              "</span></span><strong>" +
              f.name +
              "</strong><small>" +
              status(k) +
              "</small></button>",
          )
          .join("") +
        "</div></section>"
      );
    }
    function constraint() {
      const s = state(),
        d = local(),
        n = I.plan(s, district);
      if (!d.booked)
        return tab(
          "freight",
          "Book the next order",
          "secondary compact",
          "order",
        );
      const missing = Object.values(I.recipes).find(
        (r) => n[r.out] > 0 && !d.plants[r.plant].level,
      );
      if (missing)
        return plantButton(
          missing.plant,
          "Build " + I.facilities[missing.plant].name.toLowerCase(),
          "secondary compact",
        );
      if (I.demand(d) > I.capacityPower(s, d))
        return plantButton(
          "power",
          "Inspect power shortage",
          "secondary compact",
        );
      if (I.space(s, district) < 2)
        return tab(
          "freight",
          "Clear warehouse space",
          "secondary compact",
          "cargo",
        );
      const unstaffed = I.lines.find(
        (k) =>
          d.plants[k].level &&
          !d.plants[k].job &&
          !ind().offices.planning &&
          n[I.recipes[d.plants[k].recipe].out],
      );
      return unstaffed
        ? plantButton(
            unstaffed,
            "Start " + I.facilities[unstaffed].name.toLowerCase(),
            "secondary compact",
          )
        : tab("flow", "Inspect production flow", "secondary compact");
    }
    function yardVisible() {
      return (
        view === "freight" ||
        (view === "schedule" && production.section() === "yard")
      );
    }
    function mapFrame() {
      const label = yardVisible()
        ? "Loading yard. Select a truck or bay on the map or in the Vehicles list."
        : "Industrial district. Select a plant on the map or in the facility list.";
      return (
        '<section class="map-card works-map-frame"><div class="map-scene works-scene"><canvas id="factory-world" aria-label="' +
        label +
        '"></canvas>' +
        '<div class="map-top"><span class="map-badge">' +
        icon("map") +
        (yardVisible() ? "Loading yard" : "District map") +
        "</span>" +
        action("routes", icon("route") + " Routes", "", "", "map-control") +
        '</div><div class="map-bottom"><div class="zoom-controls">' +
        action("zoomout", "−", "", "", "zoom-btn") +
        "<span>" +
        Math.round(zoom * 100) +
        "%</span>" +
        action("zoomin", "+", "", "", "zoom-btn") +
        "</div></div></div></section>"
      );
    }
    function map() {
      const s = state(),
        d = local();
      const active = I.lines.filter(
        (k) => d.plants[k].job && !d.plants[k].service,
      ).length;
      return (
        facilities() +
        '<div class="works-overview">' +
        (d.owned
          ? '<section class="panel"><div class="section-title">' +
            icon("activity") +
            "<h2>Shift report</h2></div>" +
            summary(
              "Lines running",
              active + " / " + I.lines.filter((k) => d.plants[k].level).length,
            ) +
            summary(
              "Power demand",
              I.demand(d) + " / " + I.capacityPower(s, d),
            ) +
            summary("Warehouse", S.total(d.stock) + " / " + I.capacity(d)) +
            constraint() +
            "</section>" +
            tender()
          : lease()) +
        "</div>"
      );
    }
    function plant(k) {
      const s = state(),
        d = local(),
        p = d.plants[k],
        f = I.facilities[k];
      let detail = "";
      if (!d.owned)
        detail = line(
          "Commission this district to develop its facilities.",
          "notice",
        );
      else if (!p.level)
        detail = line(
          "Build the " +
            f.name.toLowerCase() +
            " on this plot to expand the district.",
        );
      else if (k === "power") {
        detail =
          summary("Power demand", I.demand(d) + " units") +
          summary("Available power", I.capacityPower(s, d) + " units") +
          sel(
            "priority",
            "",
            "Priority line",
            [
              ["balanced", "Share power evenly"],
              ...I.lines.map((k) => [k, I.facilities[k].name]),
            ],
            d.priority,
          ) +
          line(
            "When demand exceeds capacity, a priority line receives power first. Other lines share what remains.",
          );
      } else if (k === "depot") {
        detail =
          summary("Freight vehicles", I.fleet(d)) +
          summary("Load per vehicle", I.loadSize(d) + " units") +
          summary(
            "Warehouse occupancy",
            S.total(d.stock) + " / " + I.capacity(d),
          ) +
          summary("Chilled capacity", I.coldCapacity(d) + " units") +
          summary("Spoilage to date", d.spoiled + " units") +
          action(
            "cold",
            "Install cold room · " + fmt(140 * (d.cold + 1)),
            "",
            "",
            "secondary",
            d.cold >= 4 || s.cash < 140 * (d.cold + 1),
          ) +
          line(
            "Each farm day, unchilled milk, butter and cheese above cold-room capacity can spoil.",
          );
      } else {
        const r = I.recipes[p.recipe],
          job = p.job ? I.recipes[p.job.recipe] : null;
        detail =
          "<h3>" +
          status(k) +
          "</h3>" +
          (p.job
            ? gauge(p.job.progress, "Production progress") +
              summary(
                "Active batch",
                p.job.runs * job.qty + " " + I.names[job.out],
              )
            : "") +
          sel(
            "recipe",
            k,
            "Next recipe",
            Object.entries(I.recipes)
              .filter(([, r]) => r.plant === k)
              .map(([key, r]) => [key, r.name]),
            p.recipe,
          ) +
          summary("Recipe inputs", inventory(r.input)) +
          summary("Recipe output", r.qty + " " + I.names[r.out]) +
          summary(
            "Available ingredients",
            Object.keys(r.input)
              .map((i) => d.stock[i] + " " + I.names[i])
              .join(" · "),
          ) +
          summary("Condition", Math.round(p.condition) + "%") +
          '<div class="action-group">' +
          action(
            "start",
            "Start batch",
            k,
            "",
            "primary",
            !!p.job || p.service > 0,
          ) +
          action(
            "service",
            "Service · " + fmt(Math.ceil((100 - p.condition) * 0.55)),
            k,
            "",
            "secondary",
            p.condition >= 99 || p.service > 0,
          ) +
          "</div>" +
          '<div class="dialog-section"><h3>Scheduling</h3>' +
          line(
            ind().offices.planning
              ? "The production office manages enabled lines. Demand planning can change the next recipe."
              : "Hire a production officer to run repeat batches.",
          ) +
          action(
            "auto",
            "Auto batches · " + (p.auto ? "on" : "off"),
            k,
            "",
            "secondary",
            !ind().offices.planning,
          ) +
          sel(
            "target",
            k,
            "Repeat-batch stock target",
            [4, 8, 12, 24, 36].map((n) => [n, n + " units"]),
            p.target,
          ) +
          "</div>";
      }
      if (d.owned && p.level && k === "depot")
        detail += production.yardControls();
      if (d.owned && p.level && I.lines.includes(k))
        detail += production.lineQueue(k);
      const benefit =
        k === "power"
          ? "Adds three power units."
          : k === "depot"
            ? "Adds a freight vehicle, four units per load and 32 warehouse slots."
            : "Adds one parallel batch to this line.";
      return (
        '<div class="facility-intro">' +
        sprite("works-" + k) +
        "<div><h2>" +
        f.name +
        '</h2><p class="subtle">' +
        f.role +
        " · " +
        (p.level ? "Level " + p.level : "Available plot") +
        "</p></div></div>" +
        detail +
        (d.owned && p.level < 4
          ? '<div class="upbox"><span class="eyebrow">' +
            (p.level ? "Facility expansion" : "Commission facility") +
            "</span><h3>" +
            f.name +
            " · Level " +
            (p.level + 1) +
            "</h3>" +
            line(benefit) +
            action(
              "build",
              (p.level ? "Expand" : "Build") + " · " + fmt(I.quote(d, k)),
              k,
              "",
              "primary",
              s.cash < I.quote(d, k),
            ) +
            "</div>"
          : "")
      );
    }
    function office() {
      const s = state(),
        g = ind(),
        desk = S.total(g.offices);
      return (
        '<section class="sheet"><div class="sheet-head"><h2>Company headquarters</h2><span>' +
        desk +
        " / " +
        I.desks(g) +
        ' desks staffed</span></div><div class="office-overview">' +
        line(
          "Departments serve every operating district. Each staff position uses one desk.",
        ) +
        action(
          "floor",
          "Add 4 desks · " + fmt(g.headquarters * 270),
          "",
          "",
          "secondary",
          !g.regions[0].owned ||
            g.headquarters >= 5 ||
            s.cash < g.headquarters * 270,
        ) +
        '</div></section><div class="office-grid">' +
        Object.entries(I.offices)
          .map(([k, o]) => {
            const rank = g.offices[k];
            return (
              '<section class="sheet dept"><div class="between"><span class="symbol">' +
              icon(
                {
                  supply: "box",
                  planning: "ledger",
                  dispatch: "route",
                  engineering: "tool",
                  sales: "store",
                  finance: "ledger",
                  quality: "check",
                  people: "book",
                  research: "sprout",
                }[k],
              ) +
              '</span><span class="level">STAFF ' +
              rank +
              " / 2</span></div><h3>" +
              o.name +
              '</h3><p class="hint">' +
              o.roles[Math.min(rank, 1)] +
              "</p>" +
              (rank < 2
                ? action(
                    "office",
                    (rank ? "Promote" : "Hire") + " · " + fmt(o.cost[rank]),
                    k,
                    "",
                    "secondary",
                    !g.regions[0].owned ||
                      s.cash < o.cost[rank] ||
                      desk >= I.desks(g),
                  )
                : '<span class="badge">Fully staffed</span>') +
              (rank && Object.hasOwn(local().policies, k) && local().owned
                ? action(
                    "policy",
                    "District policy · " + (local().policies[k] ? "on" : "off"),
                    k,
                    "",
                    "secondary compact",
                  )
                : "") +
              "</section>"
            );
          })
          .join("") +
        "</div>" +
        (g.offices.finance
          ? '<section class="sheet"><h2>Working capital</h2>' +
            summary("Outstanding principal", fmt(g.debt)) +
            summary(
              "Credit limit",
              fmt(g.offices.finance === 2 ? 4000 : 1600),
            ) +
            summary(
              "Interest per farm day",
              g.offices.finance === 2 ? "1%" : "2%",
            ) +
            '<div class="action-group">' +
            action(
              "borrow",
              "Draw $400",
              "",
              "",
              "secondary",
              g.debt >= (g.offices.finance === 2 ? 4000 : 1600),
            ) +
            action(
              "repay",
              "Repay up to $400",
              "",
              "",
              "secondary",
              g.debt === 0 || !s.cash,
            ) +
            "</div></section>"
          : "")
      );
    }
    function inspectGood(k, text) {
      return (
        '<button class="secondary compact" data-inspect-good="' +
        k +
        '">' +
        text +
        "</button>"
      );
    }
    function trace() {
      const s = state(),
        d = local();
      if (!d.booked)
        return (
          '<section class="sheet"><h2>Order coverage</h2>' +
          line("Book a freight order to see the material plan.") +
          "</section>"
        );
      const rows = I.coverage(s, district),
        goods = Object.keys(rows);
      const selected = rows[traceGood] || rows[goods[0]],
        t = I.info(s, district);
      const outstanding = Object.values(rows).filter((r) => r.shortage);
      const next = I.nextMaterial(s, district, selected.item);
      const reasons = [
        ...(selected.ordered
          ? [selected.ordered + " ordered by " + t.buyer]
          : []),
        ...Object.entries(selected.parents).map(
          ([k, n]) => n + " for " + I.names[k],
        ),
      ].join(" · ");
      const parts = Object.entries(selected.inputs)
        .map(
          ([k, n]) =>
            '<button class="secondary compact" data-trace-material="' +
            k +
            '">' +
            n +
            " " +
            I.names[k] +
            "</button>",
        )
        .join("");
      const bins = [
        ["Warehouse stock", selected.stock],
        ["Running batches", selected.wip],
        ["Inbound loads", selected.inbound],
        ["Reserved outbound", selected.outbound],
        ["Delivered", selected.delivered],
      ];
      return (
        '<section class="sheet"><div class="sheet-head"><h2>Order coverage</h2><span>' +
        esc(t.name) +
        "</span></div>" +
        sel(
          "traceGood",
          "",
          "Trace material",
          goods.map((k) => [
            k,
            I.names[k] +
              (rows[k].shortage
                ? " · " + rows[k].shortage + " short"
                : " · covered"),
          ]),
          selected.item,
        ) +
        summary(
          selected.ordered
            ? "Buyer demand and recipe inputs"
            : "Required by recipes",
          selected.total + " units",
        ) +
        line(esc(reasons)) +
        bins.map(([label, n]) => summary(label, n + " units")).join("") +
        summary(
          "Still required",
          selected.shortage + " " + I.names[selected.item],
        ) +
        (next
          ? summary(
              next.label,
              "About " + Math.ceil(next.seconds) + "s at current rates",
            )
          : "") +
        gauge(
          1 - selected.shortage / selected.total,
          I.names[selected.item] + " coverage",
        ) +
        (selected.shortage
          ? selected.recipe
            ? plantButton(
                I.recipes[selected.recipe].plant,
                "Inspect " +
                  I.facilities[I.recipes[selected.recipe].plant].name,
                "secondary compact",
              )
            : inspectGood(
                selected.item,
                "Inspect " + I.names[selected.item] + " freight",
              )
          : "") +
        (Object.keys(selected.batches).length > 1
          ? summary(
              "Planned batches",
              Object.entries(selected.batches)
                .map(([key, n]) => n + " × " + I.recipes[key].name)
                .join(" · "),
            )
          : "") +
        (parts ? '<div class="action-group">' + parts + "</div>" : "") +
        (outstanding.length
          ? line(
              "Full order shortages · " +
                outstanding
                  .map((r) => r.shortage + " " + I.names[r.item])
                  .join(", "),
            )
          : line("All required goods are allocated to this order.")) +
        line(
          "Each unit appears once. Planned recipes expand into inputs after existing stock, batches and inbound loads are allocated.",
        ) +
        "</section>"
      );
    }
    function policyDesk() {
      const d = local(),
        latest = new Map();
      for (const entry of d.decisions)
        if (!latest.has(entry.policy)) latest.set(entry.policy, entry);
      const recent = showDecisionHistory
        ? d.decisions.slice(0, 12)
        : [...latest.values()];
      const cards = recent
        .map((e) => {
          const jump =
            e.target === "freight"
              ? e.good
                ? inspectGood(e.good, "Inspect " + I.names[e.good])
                : tab("freight", "Inspect freight", "secondary compact")
              : e.target === "office"
                ? tab("office", "Manage office", "secondary compact")
                : plantButton(
                    e.target,
                    "Inspect " + I.facilities[e.target].name,
                    "secondary compact",
                  );
          return (
            '<div class="dialog-section"><div class="between"><strong>' +
            I.offices[e.policy].name +
            "</strong><small>" +
            { acted: "Acted", wait: "Waiting", off: "Off", idle: "Standby" }[
              e.kind
            ] +
            "</small></div>" +
            line(esc(e.msg)) +
            (e.eta
              ? line(
                  esc(e.eta.label) +
                    " estimated " +
                    (e.eta.at > state().elapsed
                      ? "in " + Math.ceil(e.eta.at - state().elapsed) + "s"
                      : "at " + time(e.eta.at)),
                )
              : "") +
            '<div class="between"><small>Day ' +
            (1 + Math.floor(e.at / 180)) +
            " · " +
            time(e.at % 180) +
            (e.count > 1 ? " · " + e.count + " times" : "") +
            "</small>" +
            jump +
            "</div></div>"
          );
        })
        .join("");
      return (
        '<section class="sheet"><div class="sheet-head"><h2>Office decisions</h2>' +
        action(
          "decisionHistory",
          showDecisionHistory ? "Latest per office" : "Recent changes",
          "",
          "",
          "secondary compact",
        ) +
        "</div>" +
        (cards ||
          line(
            "The next operations review is due within two simulation seconds.",
          )) +
        "</section>"
      );
    }
    const freightSections = {
      cargo: "Cargo",
      order: "Order",
      inventory: "Stock",
      board: "Vehicles",
    };
    const flowSections = {
      lines: "Lines",
      coverage: "Materials",
      decisions: "Decisions",
      journal: "Journal",
    };
    function sections(choices, current) {
      return (
        '<nav class="desk-sections" aria-label="District report sections">' +
        Object.entries(choices)
          .map(
            ([key, name]) =>
              '<button type="button" data-work-section="' +
              key +
              '" aria-pressed="' +
              (current === key) +
              '">' +
              name +
              "</button>",
          )
          .join("") +
        "</nav>"
      );
    }
    function freight() {
      const s = state(),
        d = local();
      if (!d.owned) return lease();
      const k = freightGood,
        stock = d.stock[k],
        qty = I.loadSize(d),
        source = s.stock[k] || 0,
        available = I.space(s, district);
      const owned = I.regions
        .map((r, i) => [i, r.name])
        .filter(([i]) => i !== district && ind().regions[i].owned);
      if (!owned.some(([i]) => i === destination))
        destination = owned[0]?.[0] ?? -1;
      const parts = {
        cargo: () =>
          '<section class="sheet"><div class="sheet-head"><h2>Warehouse & loadout</h2><span>' +
          available +
          " free slots</span></div>" +
          sel(
            "good",
            "",
            "Cargo",
            I.goods.map((k) => [k, I.names[k]]),
            k,
          ) +
          summary("Local stock", stock + " units") +
          (S.keys.includes(k)
            ? summary("At Clover Creek Farm", source + " units")
            : "") +
          summary("Spot price", fmt(I.gross(s, district, k)) + " / unit") +
          (I.raw.includes(k)
            ? summary(
                "Grower price",
                fmt(I.supplier(s, district, k)) + " / unit",
              )
            : "") +
          '<div class="action-group">' +
          (S.keys.includes(k)
            ? action(
                "farm",
                "Haul from farm",
                k,
                qty,
                "secondary",
                !source || !available,
              )
            : "") +
          (I.raw.includes(k)
            ? action(
                "supplier",
                "Buy grower load",
                k,
                qty,
                "secondary",
                !available || s.cash < I.supplier(s, district, k),
              )
            : "") +
          action("sale", "Sell up to " + qty, k, qty, "primary", !stock) +
          "</div>" +
          (owned.length
            ? sel(
                "destination",
                "",
                "Transfer destination",
                owned,
                destination,
              ) +
              action(
                "transfer",
                "Transfer up to " + qty,
                k,
                destination,
                "secondary",
                !stock,
              )
            : "") +
          (ind().offices.supply
            ? '<div class="grower-contract">' +
              line(
                d.grower.until > S.day(s)
                  ? "Grower agreement active through day " +
                      (d.grower.until - 1) +
                      "."
                  : "Pay $45 to lock grower rates 10% below today’s quote for three farm days.",
              ) +
              action(
                "grower",
                "Sign grower agreement · $45",
                "",
                "",
                "secondary compact",
                d.grower.until > S.day(s) || s.cash < 45,
              ) +
              "</div>"
            : "") +
          '<p class="hint">Loads reserve warehouse space when booked. Freight vehicles move one load at a time. A sale pays on arrival.</p>' +
          sel(
            "reserve",
            "",
            "Automated farm pickup reserve",
            [0, 4, 8, 12, 20].map((n) => [n, n + " per item"]),
            d.reserve,
          ) +
          sel(
            "cashFloor",
            "",
            "Automatic purchasing cash floor",
            [0, 50, 100, 250, 500, 1000].map((n) => [n, fmt(n)]),
            d.cashFloor,
          ) +
          summary(
            "Available to purchasing",
            fmt(Math.max(0, s.cash - d.cashFloor)),
          ) +
          "</section>",
        inventory: () =>
          '<section class="sheet"><h2>Inventory</h2><div class="inventory-grid">' +
          I.goods
            .map(
              (k) =>
                '<button type="button" class="secondary compact" data-inspect-good="' +
                k +
                '">' +
                product(k) +
                I.names[k] +
                " <b>" +
                d.stock[k] +
                "</b></button>",
            )
            .join("") +
          "</div></section>",
        order: () => tender(true) + trace(),
        board: () => production.yardPanel(),
      };
      return (
        sections(freightSections, freightSection) + parts[freightSection]()
      );
    }
    function flow() {
      const s = state(),
        d = local(),
        g = ind();
      if (!d.owned) return lease();
      const samples = d.history.slice(-12),
        max = Math.max(1, ...samples.flatMap((q) => [q.out, q.ship]));
      const bars = Array.from(
        { length: 12 },
        (_, i) => samples[i - (12 - samples.length)] || { out: 0, ship: 0 },
      )
        .map(
          (q) =>
            '<div class="bar-pair" title="' +
            q.out +
            " produced, " +
            q.ship +
            ' shipped"><i style="height:' +
            (q.out / max) * 100 +
            '%"></i><b style="height:' +
            (q.ship / max) * 100 +
            '%"></b></div>',
        )
        .join("");
      const log = d.board
        .slice(0, 8)
        .map(
          (e) =>
            '<div class="log-entry"><time>Day ' +
            (1 + Math.floor(e.at / 180)) +
            "</time><span>" +
            esc(e.msg) +
            "</span></div>",
        )
        .join("");
      const parts = {
        lines: () =>
          '<section class="sheet"><div class="sheet-head"><h2>Production throughput</h2><span>Last 60 simulation seconds</span></div><div class="industry-kpis">' +
          counter(
            samples.reduce((n, x) => n + x.out, 0),
            "Units produced",
          ) +
          counter(
            samples.reduce((n, x) => n + x.ship, 0),
            "Units shipped",
          ) +
          counter(d.batches, "Lifetime batches") +
          '</div><div class="history-chart" aria-label="Five-second production and shipping totals">' +
          bars +
          '</div><div class="chart-key"><span>Produced</span><span>Shipped</span></div></section><section class="sheet"><h2>Line diagnostics</h2>' +
          I.lines
            .map(
              (k) =>
                '<button class="line-diagnostic" data-plant="' +
                k +
                '">' +
                sprite("works-" + k) +
                "<span><b>" +
                I.facilities[k].name +
                "</b><small>" +
                status(k) +
                "</small></span><strong>" +
                d.plants[k].produced +
                " units</strong>" +
                icon("chev") +
                "</button>",
            )
            .join("") +
          "</section>" +
          (g.offices.finance
            ? '<section class="sheet"><h2>Product margins</h2>' +
              line(
                "Estimated contribution per unit at today’s spot price, after replacement inputs and batch energy.",
              ) +
              sel(
                "marginRecipe",
                "",
                "Compare recipe",
                Object.entries(I.recipes).map(([k, r]) => [k, r.name]),
                marginRecipe,
              ) +
              summary(
                "Replacement cost per unit",
                fmt(Math.round(I.recipeCost(s, district, marginRecipe))),
              ) +
              summary(
                "Wholesale price per unit",
                fmt(I.gross(s, district, I.recipes[marginRecipe].out)),
              ) +
              summary(
                "Estimated margin per unit",
                fmt(
                  Math.round(
                    I.gross(s, district, I.recipes[marginRecipe].out) -
                      I.recipeCost(s, district, marginRecipe),
                  ),
                ),
              ) +
              summary(
                "Finished per batch",
                I.recipes[marginRecipe].qty +
                  " " +
                  I.names[I.recipes[marginRecipe].out],
              ) +
              "</section>"
            : ""),
        coverage: trace,
        decisions: policyDesk,
        journal: () =>
          '<section class="sheet"><h2>Shift activity</h2>' +
          (log || line("Batch completions and deliveries appear here.")) +
          '</section><section class="sheet"><h2>Company charter</h2>' +
          summary(
            "Districts open",
            g.regions.filter((d) => d.owned).length + " / 3",
          ) +
          summary("Freight contracts", g.freightOrders + " / 12") +
          line(
            g.champion
              ? "National distributor charter earned. Wholesale trade continues."
              : "Complete 12 freight contracts, including two in each district, to become a national distributor.",
          ) +
          "</section>",
      };
      return sections(flowSections, flowSection) + parts[flowSection]();
    }
    function go(region = 0, destination = "map", plantKey = null) {
      const index = Number(region);
      if (index !== district || destination !== view)
        production.clearForecast();
      district =
        Number.isInteger(index) && index >= 0 && index < I.regions.length
          ? index
          : 0;
      view = ["map", "schedule", "freight", "office", "flow"].includes(
        destination,
      )
        ? destination
        : "map";
      selectedPlant = Object.hasOwn(I.facilities, plantKey) ? plantKey : null;
    }
    function render() {
      const content = selectedPlant
        ? '<section class="sheet works-focus"><button type="button" class="secondary compact" data-work="closePlant">Back to district</button>' +
          plant(selectedPlant) +
          "</section>"
        : view === "schedule"
          ? local().owned
            ? production.render()
            : lease()
          : view === "map"
            ? map()
            : view === "office"
              ? office()
              : view === "freight"
                ? freight()
                : flow();
      put(
        document.getElementById("industry-page"),
        regionNav() +
          localNav() +
          (view !== "schedule" || production.section() === "yard"
            ? mapFrame()
            : "") +
          content,
      );
    }
    function draw(time) {
      const canvas = document.getElementById("factory-world");
      if (!canvas || !root.FactoryWorld) return;
      const d = local(),
        jobs = Object.fromEntries(
          I.lines.map((k) => [
            k,
            !!d.plants[k].job &&
              !d.plants[k].service &&
              I.powerFactor(state(), d, k) > 0,
          ]),
        );
      const active = d.freight.filter((t) => t.active);
      const machines = d.plants;
      const plantFor = (k) =>
        I.recipes[k]?.plant ||
        Object.values(I.recipes).find((r) => Object.hasOwn(r.input, k))
          ?.plant ||
        "depot";
      const shipments = active.map((t) => ({
        from: t.to === district ? "depot" : plantFor(t.item),
        to: t.to === district ? plantFor(t.item) : "depot",
        item: t.item,
        qty: t.qty,
        progress: t.time / t.duration,
      }));
      root.FactoryWorld.draw(canvas, {
        time,
        climate: root.FarmSim.estate?.climate(state()),
        paused: state().settings.paused,
        region: district,
        levels: Object.fromEntries(
          Object.entries(machines).map(([k, p]) => [k, p.level]),
        ),
        running: jobs,
        plantState: machines,
        yard: I.yard.view(state().industry.regions, district),
        yardFocus: yardVisible(),
        focusTruck: production.truck(),
        focusBay: production.bay(),
        shipments,
        zoom,
        routes,
        utilization: I.demand(d) / I.capacityPower(state(), d),
      });
    }
    function click(b) {
      if (production.click(b)) return true;
      if (b.dataset.workSection) {
        const key = b.dataset.workSection;
        if (view === "flow" && Object.hasOwn(flowSections, key))
          flowSection = key;
        else if (view === "freight" && Object.hasOwn(freightSections, key))
          freightSection = key;
        ctx.after("");
        return true;
      }
      if (b.dataset.region !== undefined) {
        go(b.dataset.region, view);
        ctx.after("");
        return true;
      }
      if (b.dataset.traceMaterial) {
        traceGood = b.dataset.traceMaterial;
        ctx.after("");
        return true;
      }
      if (b.dataset.inspectGood) {
        freightGood = b.dataset.inspectGood;
        freightSection = "cargo";
        view = "freight";
        ctx.after("");
        return true;
      }
      if (b.dataset.workView) {
        go(district, b.dataset.workView);
        if (
          view === "freight" &&
          Object.hasOwn(freightSections, b.dataset.workTarget)
        )
          freightSection = b.dataset.workTarget;
        ctx.after("");
        return true;
      }
      if (b.dataset.plant) {
        ctx.open("plant", b.dataset.plant);
        return true;
      }
      if (b.dataset.work) {
        const verb = b.dataset.work;
        if (verb === "closePlant") {
          if (ctx.closePlant) ctx.closePlant();
          else {
            selectedPlant = null;
            ctx.after("");
          }
        } else if (verb === "decisionHistory") {
          showDecisionHistory = !showDecisionHistory;
          ctx.after("");
        } else if (verb === "routes") {
          routes = !routes;
          ctx.after("");
        } else if (verb === "zoomin" || verb === "zoomout") {
          zoom = Math.max(
            0.85,
            Math.min(1.45, zoom + (verb === "zoomin" ? 0.15 : -0.15)),
          );
          ctx.after("");
        } else {
          production.clearForecast();
          ctx.after(
            I.action(state(), district, verb, b.dataset.k, b.dataset.v),
          );
        }
        return true;
      }
      return false;
    }
    function change(b) {
      if (production.change(b)) return true;
      if (!b.dataset.workSelect) return false;
      const verb = b.dataset.workSelect;
      b.blur();
      if (verb === "traceGood") traceGood = b.value;
      else if (verb === "marginRecipe" && Object.hasOwn(I.recipes, b.value))
        marginRecipe = b.value;
      else if (verb === "good") freightGood = b.value;
      else if (verb === "destination") destination = Number(b.value);
      else {
        production.clearForecast();
        ctx.after(I.action(state(), district, verb, b.dataset.k, b.value));
        return true;
      }
      ctx.after("");
      return true;
    }
    function hit(canvas, x, y) {
      const hit = root.FactoryWorld?.yardHit?.(canvas, x, y);
      if (hit) {
        production.chooseYard(hit.kind, hit.id);
        freightSection = "board";
        ctx.goRoute("industry/" + district + "/freight");
        ctx.after("");
        return;
      }
      const k = root.FactoryWorld?.hit(canvas, x, y);
      if (k) ctx.open("plant", k);
    }
    return {
      render,
      go,
      location: () => ({ district, view, plant: selectedPlant }),
      draw,
      click,
      change,
      hit,
      plant,
      reset() {
        go();
        production.reset();
        freightSection = "cargo";
        flowSection = "lines";
        freightGood = "wheat";
        destination = 0;
        marginRecipe = "flour";
        routes = true;
        traceGood = "";
        showDecisionHistory = false;
        zoom = 1;
      },
    };
  }
  root.FactoryUI = { create };
})(window);
