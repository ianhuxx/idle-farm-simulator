/* Farm survey and throughput reports. Both views read the live simulation. */
(function (root) {
  "use strict";
  const S = root.FarmSim,
    C = S.crew,
    N = C.geo;
  const pointString = (path) => path.map((point) => point.join(",")).join(" ");
  function create({ state, put, btn, select, summary, gauge, fmt }) {
    let section = "cut",
      windowSeconds = 60,
      overlay = "routes",
      surveySection = "roads",
      flowSection = "material";
    const toggle = (kind, value, text, on) =>
      '<button data-plan="' +
      kind +
      '" data-v="' +
      value +
      '" aria-pressed="' +
      on +
      '">' +
      text +
      "</button>";
    const surveySections = {
      roads: "Road survey",
      land: "Land office",
      network: "Road network",
    };
    const flowSections = {
      material: "Material flow",
      fields: "Field conditions",
      dispatch: "Dispatch",
      crew: "Crew time",
      roads: "Road traffic",
      compare: "Baseline",
    };
    const nav = (title, type, options, active) =>
      '<nav class="desk-sections" aria-label="' +
      title +
      '">' +
      Object.entries(options)
        .map(([key, label]) => toggle(type, key, label, key === active))
        .join("") +
      "</nav>";
    let snapshot = null;
    function readings(s, seconds) {
      if (
        !snapshot ||
        snapshot.farm !== s ||
        snapshot.seconds !== seconds ||
        s.elapsed < snapshot.at ||
        s.elapsed >= snapshot.at + 0.4
      )
        snapshot = {
          farm: s,
          at: s.elapsed,
          seconds,
          data: N.report(s, seconds),
        };
      return snapshot.data;
    }
    function overlayForMap(view) {
      const survey = view === "roads" && surveySection === "roads";
      const traffic = view === "flow" && flowSection === "roads";
      if (!survey && !traffic) return null;
      const mode = survey ? overlay : "traffic";
      const sample = readings(state(), survey ? 60 : windowSeconds);
      return {
        selected: survey ? section : null,
        mode,
        roads: sample.roads,
        dockWait: sample.dockWait,
        observed: sample.span,
      };
    }
    function planMap(s) {
      const c = s.crew,
        stats = readings(s, 60),
        roads = N.roads(c),
        trafficMax = Math.max(1, ...Object.values(stats.roads));
      const acreage = C.names
        .map((name, p) => {
          const lot = c.plots[p],
            count = lot?.tiles.length || 12;
          const fields = Array.from({ length: count }, (_, i) => {
            const [x, y] = N.tile(p, i);
            const phase = lot?.tiles[i].phase;
            return (
              '<polygon points="' +
              pointString([
                [x, y - 4],
                [x + 8, y],
                [x, y + 4],
                [x - 8, y],
              ]) +
              '" fill="' +
              (!lot
                ? "#e1e7cf"
                : phase === "ready"
                  ? "#d6b455"
                  : phase === "growing"
                    ? "#8aac6e"
                    : lot.tiles[i].plowed ? "#aa7657" : "#8a8157") +
              '" stroke="' +
              (p === c.selected ? "#806a43" : "#abb99c") +
              '" stroke-width=".5"/>'
            );
          }).join("");
          const [x, y] = N.tile(p, 0);
          return (
            "<g><title>" +
            name +
            "</title>" +
            fields +
            '<text class="survey-acre" x="' +
            x +
            '" y="' +
            (y - 6) +
            '">' +
            name +
            "</text></g>"
          );
        })
        .join("");
      const available = new Set(roads.map((r) => r.id));
      const drawRoad = (r) => {
        const selected = section === r.id,
          open = available.has(r.id),
          heat = stats.roads[r.id] || 0;
        const color = selected
          ? "#b96431"
          : !open || r.enabled === false
            ? "#a1a78e"
            : overlay === "traffic"
              ? heat / trafficMax > 0.6
                ? "#af552b"
                : heat / trafficMax > 0.2
                  ? "#b39145"
                  : heat
                    ? "#638e78"
                    : "#b2bba4"
              : r.type === "lane"
                ? "#91a184"
                : "#687b71";
        return (
          '<polyline points="' +
          pointString(r.points) +
          '" fill="none" stroke="' +
          color +
          '" stroke-width="' +
          (selected
            ? 3.8
            : open && overlay === "traffic"
              ? 1.5 + (2.5 * heat) / trafficMax
              : open
                ? 2.3
                : 1.4) +
          '" ' +
          (!open || r.enabled === false ? 'stroke-dasharray="3 2"' : "") +
          ' stroke-linejoin="round" stroke-linecap="round"/>'
        );
      };
      const visible = [
        ...roads,
        ...Object.keys(N.links)
          .filter((k) => !available.has(k))
          .map((k) => N.sections[k]),
      ];
      const lines =
        visible
          .filter((r) => r.id !== section)
          .map(drawRoad)
          .join("") +
        (visible.find((r) => r.id === section)
          ? drawRoad(visible.find((r) => r.id === section))
          : "");
      const hits = visible
        .map(
          (r) =>
            '<polyline data-survey-road="' +
            r.id +
            '" points="' +
            pointString(r.points) +
            '" fill="none" stroke="transparent" stroke-width="6" pointer-events="stroke"><title>' +
            r.name +
            "</title></polyline>",
        )
        .join("");
      const sites = [
        ["barn", 278, 135, "Loading barn"],
        ["mill", 352, 97, "Mill"],
        ["dairy", 221, 207, "Dairy"],
        ["coop", 377, 182, "Poultry"],
        ["market", 301, 231, "Market"],
      ];
      const waitMarker =
        overlay === "wait"
          ? (() => {
              const wait = stats.dockWait,
                at = N.barn;
              const color =
                wait > 5 ? "#a64d31" : wait > 0 ? "#bc813b" : "#799681";
              return (
                "<g><title>Loading court · " +
                wait.toFixed(1) +
                " worker / cart seconds waiting for a bay in the past minute</title>" +
                '<circle cx="' +
                at[0] +
                '" cy="' +
                at[1] +
                '" r="' +
                (wait > 0 ? 5 : 3) +
                '" fill="' +
                color +
                '" stroke="#fff6d8" stroke-width="1.3"/></g>'
              );
            })()
          : "";
      const yards = sites
        .map(([k, x, y, label]) => {
          const owned = c.built[k] !== false;
          return (
            '<g><rect x="' +
            (x - 10) +
            '" y="' +
            (y - 7) +
            '" width="20" height="10" rx="2" fill="' +
            (owned ? "#e8d4ac" : "#edf0df") +
            '" stroke="' +
            (owned ? "#8b825d" : "#a7b297") +
            '" ' +
            (owned ? "" : 'stroke-dasharray="2 1"') +
            '/><text class="survey-site" x="' +
            x +
            '" y="' +
            (y - 9) +
            '">' +
            label +
            "</text></g>"
          );
        })
        .join("");
      return (
        '<svg class="survey-map" viewBox="40 42 368 209" role="img" aria-label="Farm survey with selectable road sections and field footprints"><defs><pattern id="survey-grid" width="16" height="8" patternUnits="userSpaceOnUse"><path d="M0 0 16 8 M16 0 0 8" fill="none" stroke="#d4ddc2" stroke-width=".35"/></pattern></defs><rect x="39" y="40" width="380" height="220" fill="#eff1df"/><rect x="39" y="40" width="380" height="220" fill="url(#survey-grid)"/>' +
        acreage +
        lines +
        yards +
        waitMarker +
        hits +
        "</svg>"
      );
    }
    function plan(s) {
      const c = s.crew,
        lot = c.plots[c.selected],
        length = lot.tiles.length;
      const r = N.sections[section],
        link = N.links[section],
        built = !link || c.roads.links[section];
      const visible = N.roads(c);
      const sections = Object.values(N.sections).filter(
        (r) => visible.some((a) => a.id === r.id) || N.links[r.id],
      );
      if (!sections.includes(r)) {
        section = "cut";
        return plan(s);
      }
      const workingGate = N.fieldRoute(c, c.selected, 5),
        travel = (workingGate.cost / 47).toFixed(1);
      const scope = c.plots.map((_, i) => [i, C.names[i]]);
      const sectionPick = select(
        "surveySection",
        "",
        "Road section",
        sections.map((r) => [r.id, r.name]),
        section,
      );
      let roadDetail =
        summary("Length", Math.round(r.length) + " map units") +
        summary(
          "Surface",
          built ? N.surfaces[N.grade(c, section) - 1] : "Surveyed",
        ) +
        summary(
          "Traffic · last minute",
          (readings(s, 60).roads[section] || 0).toFixed(1) +
            " vehicle / crew sec",
        );
      if (!built) {
        const proposed = {
          ...c,
          roads: { ...c.roads, links: { ...c.roads.links, [section]: true } },
        };
        const routes = (sides) => {
          if (section === "bypass") {
            const path = N.freight(sides, "barn", "market");
            return (
              N.legWeights(sides, path).reduce((a, b) => a + b, 0) /
              (25 *
                [1, 1.25, 1.67][s.levels.barn - 1] *
                [1, 1.33, 1.82][s.levels.market - 1])
            );
          }
          return N.fieldRoute(sides, c.selected, 5).cost / 47;
        };
        const before = routes(c),
          after = routes(proposed);
        roadDetail += summary(
          section === "bypass" ? "Barn to market" : "Tile 6 to barn",
          before.toFixed(1) + " → " + after.toFixed(1) + " s",
        );
      }
      if (!built)
        roadDetail += btn(
          "link",
          "Build " + r.name + " · " + fmt(link.price),
          section,
          "",
          "primary",
          s.cash < link.price,
        );
      else {
        const grade = N.grade(c, section),
          cost = N.gradePrice(c, section);
        if (grade < 3)
          roadDetail += btn(
            "pave",
            (grade === 1 ? "Lay gravel" : "Pave section") + " · " + fmt(cost),
            section,
            "",
            "primary",
            s.cash < cost,
          );
        if (link)
          roadDetail += btn(
            "linkToggle",
            c.roads.enabled[section] ? "Close this road" : "Reopen this road",
            section,
          );
      }
      const [cols, rows] = N.size(length),
        nextLength = length === 12 ? 20 : 30;
      const deed = s.estate.status === "founded"
        ? S.estate.extendQuote(s, c.selected) : null;
      const extensionPrice = deed?.price ?? N.acresPrice(lot);
      const canExtend = deed ? deed.canAfford : !lot.order && s.cash >= extensionPrice;
      const sectionsByUse = {
        roads: () =>
          '<section class="sheet survey-sheet"><div class="sheet-head"><h2>Estate survey</h2><div class="plan-switch">' +
          toggle("overlay", "routes", "Roads", overlay === "routes") +
          toggle("overlay", "traffic", "Traffic", overlay === "traffic") +
          toggle("overlay", "wait", "Dock delay", overlay === "wait") +
          "</div></div>" +
          planMap(s) +
          '<p class="hint">' +
          (overlay === "traffic"
            ? "Warmer roads carried more worker and vehicle traffic in the last simulated minute."
            : overlay === "wait"
              ? "The receiving court accumulated " +
                readings(s, 60).dockWait.toFixed(1) +
                " seconds of waiting for an occupied bay in the last simulated minute."
              : "Select a road on the survey or use the road selector. Dashed lines show proposed links and closed routes.") +
          "</p></section>" +
          '<section class="sheet"><h2>Road works</h2>' +
          sectionPick +
          '<div class="survey-detail">' +
          roadDetail +
          "</div></section>",
        land: () =>
          '<section class="sheet"><h2>Land office</h2>' +
          select("plot", "", "Parcel", scope, c.selected) +
          summary(
            "Cultivated area",
            cols + " × " + rows + " · " + length + " tiles",
          ) +
          select(
            "gate",
            "",
            "Field access",
            [
              ["auto", "Fastest gate"],
              ["north", "North gate"],
              ["south", "South gate"],
            ],
            lot.gate,
          ) +
          summary(
            "Tile 6 to barn",
            travel + " s · " + workingGate.side + " gate",
          ) +
          '<p class="hint">Estimate for a farmhand at current road speeds. An assigned worker finishes the route already underway.</p><div class="action-group">' +
          (length < 30
            ? btn(
                "expandPlot",
                "Extend to " +
                  nextLength +
                  " tiles · " +
                  fmt(extensionPrice),
                "",
                "",
                "primary",
                !canExtend,
              )
            : "") +
          (s.estate?.status === "founded"
            ? '<button class="secondary" data-tab="estate/land">Review land packages</button>'
            : c.plots.length < 4
              ? btn(
                  "land",
                  "Buy " +
                    C.names[c.plots.length] +
                    " · " +
                    fmt(C.landPrice(c)),
                  "",
                  "",
                  "secondary",
                  s.cash < C.landPrice(c),
                )
              : "") +
          "</div>" +
          (deed
            ? '<p class="hint">The extension keeps current plantings and crew assignments.' +
              (deed.seed ? " Keep " + fmt(deed.seed) + " available for the next sowing." : "") + "</p>"
            : lot.order && length < 30
              ? '<p class="hint">Boundary work opens when the current field order finishes.</p>'
              : "") +
          "</section>",
        network: () =>
          '<section class="sheet"><h2>Estate roads</h2>' +
          summary("Standard surface", N.surfaces[c.roads.surface - 1]) +
          summary(
            "Improved sections",
            visible.filter((r) => r.grade > 1).length + " / " + visible.length,
          ) +
          summary(
            "Optional links",
            Object.values(c.roads.links).filter(Boolean).length + " / 3",
          ) +
          '<p class="hint">Crews and carts choose their quickest open route. Surface an individual section above, or resurface the whole network here.</p>' +
          (c.roads.surface < 3
            ? btn(
                "surface",
                "Estate-wide " +
                  N.surfaces[c.roads.surface].toLowerCase() +
                  " · " +
                  fmt(N.districtPrice(c)),
                "",
                "",
                "secondary",
                s.cash < N.districtPrice(c),
              )
            : "") +
          "</section>",
      };
      return (
        nav("Estate planning", "surveyTab", surveySections, surveySection) +
        '<div class="survey-layout">' +
        sectionsByUse[surveySection]() +
        "</div>"
      );
    }
    const colors = {
      harvest: "#637f48",
      received: "#447e84",
      shipped: "#bb783a",
    };
    function chart(s, report) {
      const count = windowSeconds / 5,
        start = Math.floor(s.elapsed / 5) * 5 - (count - 1) * 5;
      const samples = new Map(report.series.map((b) => [b.at, b]));
      const data = Array.from({ length: count }, (_, i) =>
        samples.get(start + 5 * i),
      );
      const max = Math.max(
        4,
        ...data.flatMap((v) => Object.keys(colors).map((k) => v?.[k] || 0)),
      );
      const guides = [0, 0.5, 1]
        .map(
          (n) =>
            '<path d="M26 ' +
            (100 - 84 * n) +
            ' H456" stroke="#d6decf" stroke-width=".8"/><text x="20" y="' +
            (103 - 84 * n) +
            '" text-anchor="end">' +
            Math.round(max * n) +
            "</text>",
        )
        .join("");
      const series = Object.entries(colors)
        .map(([key, color]) => {
          const points = data.map((v, i) => [
            26 + (i * 430) / (count - 1),
            100 - (84 * (v?.[key] || 0)) / max,
          ]);
          return (
            '<polyline points="' +
            pointString(points) +
            '" fill="none" stroke="' +
            color +
            '" stroke-width="2.2" stroke-linejoin="round"/>'
          );
        })
        .join("");
      return (
        '<svg viewBox="0 0 466 124" class="throughput-chart" role="img" aria-label="Units harvested, received and shipped in five-second buckets">' +
        guides +
        series +
        '<text x="26" y="118">−' +
        Math.round(windowSeconds / 60) +
        ' min</text><text x="456" y="118" text-anchor="end">Now</text></svg>'
      );
    }
    function fieldConditions(s) {
      const labels = {
        raw: "To plow",
        furrow: "Prepared",
        growing: "Growing",
        ready: "Ripe",
      };
      const fields = s.crew.plots.map((lot, p) => {
        const counts = { raw: 0, furrow: 0, growing: 0, ready: 0 };
        let dressed = 0, watered = 0, standingYield = 0;
        const cells = lot.tiles.map((tile, i) => {
          const stage = tile.phase === "empty"
            ? (tile.plowed ? "furrow" : "raw")
            : tile.phase;
          counts[stage]++;
          if (tile.fertilized) dressed++;
          if (tile.phase !== "empty") {
            if (tile.watered) watered++;
            standingYield += C.amount(s, tile, i);
          }
          const [column, row] = N.cell(i);
          return `<i class="soil-cell soil-${stage}${tile.fertilized ? " soil-fed" : ""}" style="grid-column:${column + 1};grid-row:${row + 1}"></i>`;
        }).join("");
        const [columns] = N.size(lot.tiles.length);
        const routine = s.shiftPlan?.plots[p]?.routine;
        const work = lot.order ? C.tasks[lot.order.task]
          : routine?.enabled ? "Routine active" : "No active order";
        const states = Object.entries(labels).map(([key, label]) =>
          `<span><i class="soil-cell soil-${key}" aria-hidden="true"></i>${label} <b>${counts[key]}</b></span>`
        ).join("");
        return `<article class="field-sample">
          <header><h3>${C.names[p]}</h3><small>${work}</small></header>
          <div class="field-sample-state"><div class="soil-grid" style="--soil-cols:${columns}" aria-hidden="true">${cells}</div><div class="soil-counts">${states}</div></div>
          ${summary("Dressed ground", dressed + " / " + lot.tiles.length + " tiles")}
          ${summary("Watered standing crop", watered + " / " + (counts.growing + counts.ready) + " tiles")}
          ${summary("Standing yield at current care", standingYield + " units")}</article>`;
      }).join("");
      return '<section class="sheet field-report"><h2>Field conditions</h2>' +
        '<p class="hint">Live tile counts. Standing yield estimates what the plants in the ground would produce at their current water, nutrients and equipment level.</p>' +
        fields +
        '<button class="secondary" data-tab="estate/fields">Manage field assignments</button></section>';
    }
    function flow(s) {
      const r = readings(s, windowSeconds),
        c = s.crew,
        observed = Math.max(0.01, r.span);
      const rate = (n) => ((60 * n) / observed).toFixed(1);
      const hours =
        r.work +
        r.walk +
        r.haul +
        r.unload +
        r.crewDockWait +
        r.blocked +
        r.idle;
      const usage = hours
        ? Math.round((100 * (r.work + r.walk + r.haul + r.unload)) / hours)
        : 0;
      const pressure = Object.entries(r.roads).sort((a, b) => b[1] - a[1]);
      const waiting = C.names
        .slice(0, c.plots.length)
        .reduce((n, _, i) => n + (c.plots[i].order?.targets.length || 0), 0);
      const bottleneck =
        r.blocked > 1
          ? "Barn space held up field deliveries. Sell surplus or expand the hauling barn."
          : r.dockWait > 2 && r.dockBusy > 0.5 * r.dockSlots
            ? "Workers or wagons waited for a loading bay. Compare dock delay before and after adding a bay."
            : r.haul + r.walk > r.work && waiting
              ? "Travel took more crew time than tile work. Compare field gates, road surfaces and basket sizes."
              : s.waiting.length
                ? "Market cargo is waiting for a vehicle. Compare fleet utilization with your dispatch queue."
                : !hours || r.idle > hours * 0.6
                  ? "Most field time is available. Assign an order or expand a field."
                  : "Field orders are moving. Compare harvest, barn arrivals and dispatches for a growing backlog.";
      const base = c.baseline,
        match = base.window === windowSeconds;
      const compare = (metric, title, current, unit) => {
        const delta = current - base[metric];
        return summary(
          title,
          base[metric].toFixed(1) +
            " → " +
            current.toFixed(1) +
            " " +
            unit +
            " (" +
            (delta >= 0 ? "+" : "") +
            delta.toFixed(1) +
            ")",
        );
      };
      const baselineBox =
        '<section class="sheet"><h2>Shift comparison</h2>' +
        (match
          ? '<p class="hint">Baseline at day ' +
            (1 + Math.floor(base.at / 180)) +
            ", " +
            Math.round(base.observed) +
            " seconds observed. Values are normalized to one simulation minute.</p>" +
            compare("harvest", "Harvest", Number(rate(r.harvest)), "units") +
            compare("received", "Arrivals", Number(rate(r.received)), "units") +
            compare("shipped", "Shipments", Number(rate(r.shipped)), "units") +
            compare(
              "travel",
              "Crew in transit",
              Number(rate(r.walk + r.haul)),
              "s",
            )
          : '<p class="hint">' +
            (base.window
              ? "Your saved baseline uses the " +
                base.window / 60 +
                " min window. "
              : "") +
            "Record this shift before changing a road or hiring a worker, then compare the same time window after the change.</p>") +
        btn(
          "baseline",
          base.window ? "Replace baseline" : "Record baseline",
          "",
          windowSeconds,
          "secondary",
          r.span < 5,
        ) +
        "</section>";
      const cards = [
        ["Harvest", rate(r.harvest), "units / min"],
        ["Barn arrivals", rate(r.received), "units / min"],
        ["Shipments", rate(r.shipped), "units / min"],
        ["Crew utilization", usage + "%", "on work or transport"],
      ];
      const timeRows = [
        ["Field work", r.work],
        ["Travel to jobs", r.walk],
        ["Carrying & unloading", r.haul + r.unload],
        ["Waiting for a bay", r.crewDockWait],
        ["Blocked by storage", r.blocked],
        ["Available", r.idle],
      ]
        .map(
          ([k, v]) =>
            summary(k, Math.round(v) + " s") +
            gauge(hours ? v / hours : 0, k + " share"),
        )
        .join("");
      const top =
        '<div class="report-head"><div><span class="eyebrow">Farm operations</span><h2>Flow report</h2></div><div class="plan-switch">' +
        [60, 180, 600]
          .map((n) => toggle("window", n, n / 60 + " min", windowSeconds === n))
          .join("") +
        "</div></div>" +
        '<div class="farm-kpis">' +
        cards
          .map(
            ([title, n, unit]) =>
              '<div class="sheet"><small>' +
              title +
              "</small><strong>" +
              n +
              "</strong><span>" +
              unit +
              "</span></div>",
          )
          .join("") +
        "</div>";
      const sectionsByUse = {
        fields: () => fieldConditions(s),
        material: () =>
          '<section class="sheet"><h2>Material flow</h2><div class="chart-legend"><span>Harvest</span><span>Barn arrivals</span><span>Shipments</span></div>' +
          chart(s, r) +
          '<p class="hint">Units per five simulated seconds. ' +
          Math.round(r.span) +
          " seconds observed in this window.</p></section>",
        dispatch: () =>
          '<section class="sheet"><h2>Dispatch & storage</h2>' +
          summary("Barn occupancy", S.total(s.stock) + " / " + S.capacity(s)) +
          gauge(S.total(s.stock) / S.capacity(s), "Barn occupancy") +
          summary(
            "Active fleet time",
            Math.round((100 * r.fleet) / Math.max(1, r.fleetSlots)) + "%",
          ) +
          summary("Loaded cart travel", r.cartLoaded.toFixed(1) + " cart s") +
          summary("Empty cart travel", r.cartEmpty.toFixed(1) + " cart s") +
          summary(
            "Bay occupation",
            r.dockSlots
              ? Math.round((100 * r.dockBusy) / r.dockSlots) + "%"
              : "—",
          ) +
          summary(
            "Waiting for a bay",
            r.dockWait.toFixed(1) + " crew / cart s",
          ) +
          summary("Loads handled", Math.round(r.dockLoads)) +
          summary(
            "Mean dispatch to delivery",
            r.deliveries
              ? (r.cycle / r.deliveries).toFixed(1) + " s"
              : "Awaiting delivery",
          ) +
          summary(
            "Company receipts / spend",
            fmt(r.income) + " / " + fmt(r.expense),
          ) +
          "</section>",
        crew: () =>
          '<section class="sheet"><h2>Crew time</h2>' +
          timeRows +
          '</section><section class="sheet"><h2>Work by parcel</h2>' +
          c.plots
            .map((lot, i) =>
              summary(
                C.names[i],
                Math.round(r.plots[i]) +
                  " tile tasks · " +
                  lot.tiles.length +
                  " tiles",
              ),
            )
            .join("") +
          summary("Orders outstanding", waiting + " tile tasks") +
          '<p class="hint">' +
          bottleneck +
          "</p></section>",
        roads: () =>
          '<section class="sheet road-report"><h2>Busiest roads</h2>' +
          (pressure.length
            ? pressure
                .slice(0, 6)
                .map(
                  ([id, n]) =>
                    summary(
                      N.sections[id].name,
                      n.toFixed(1) + " crew / vehicle sec",
                    ) +
                    gauge(n / pressure[0][1], N.sections[id].name + " traffic"),
                )
                .join("")
            : '<p class="hint">Traffic appears after a worker or cart travels on a road.</p>') +
          "</section>",
        compare: () => baselineBox,
      };
      return (
        top +
        nav("Flow reports", "flowTab", flowSections, flowSection) +
        '<div class="survey-layout">' +
        sectionsByUse[flowSection]() +
        "</div>"
      );
    }
    return {
      overlayForMap,
      render(view) {
        const s = state();
        put(
          document.getElementById("farm-extra"),
          view === "plan" ? plan(s) : flow(s),
        );
      },
      change(key, val) {
        if (key !== "surveySection") return false;
        section = val;
        return true;
      },
      click(type, v) {
        if (type === "road") {
          section = v;
          surveySection = "roads";
        }
        if (type === "surveyTab" && Object.hasOwn(surveySections, v))
          surveySection = v;
        if (type === "flowTab" && Object.hasOwn(flowSections, v))
          flowSection = v;
        if (type === "overlay") overlay = v;
        if (type === "window") windowSeconds = Number(v);
      },
    };
  }
  root.FarmPlanning = { create };
})(typeof window !== "undefined" ? window : globalThis);
