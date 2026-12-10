/* Tile ownership, crew assignments and field logistics. World positions use the same
   isometric survey grid as the renderer. Routes and claims are part of the save. */
(function (root) {
  "use strict";
  const N = root.FarmNetwork || require("./network.js");
  const D = root.FarmDock || require("./dock.js");
  const K = root.FarmCosting || require("./costing.js");
  const A = root.FarmAgriculture || require("./agriculture.js");
  const names = ["Home Acre", "West Acre", "North Acre", "Upper Acre"];
  const people = [
    "Robin",
    "June",
    "Kit",
    "Mara",
    "Ellis",
    "Finn",
    "Ari",
    "Bea",
  ];
  const roles = {
    hand: ["Farmhand", 120],
    grower: ["Grower", 185],
    reaper: ["Harvester", 200],
    carrier: ["Carrier", 175],
  };
  const toolNames = ["Hand tools", "Steel tools", "Precision tools"];
  const tasks = {
    plow: "Plowing",
    sow: "Sowing",
    water: "Watering",
    fertilize: "Fertilizing",
    harvest: "Harvesting",
  };
  const buildCosts = { coop: 110, dairy: 165, mill: 145 };
  const crops = Object.keys(A.crops);
  const durations = {
    plow: 1.25,
    sow: 1.05,
    water: 0.7,
    fertilize: 0.85,
    harvest: 1.45,
  };
  const { tile, barn, rowEdge } = N;
  function extendPlot(s, p, size) {
    const lot = s.crew.plots[p];
    while (lot.tiles.length < size) lot.tiles.push(newTile(lot.next));
    if (s.crew.selected === p) sync(s);
  }
  function newTile(crop) {
    return {
      crop,
      phase: "empty",
      growth: 0,
      watered: false,
      plowed: false,
      fertilized: "",
      soil: 80,
      costBasis: 0,
    };
  }
  function plot(next = "wheat", size = 12) {
    return {
      next,
      nutrientPolicy: "off",
      gate: "auto",
      order: null,
      tiles: Array.from({ length: size }, () => newTile(next)),
    };
  }
  const parking = [
    barn,
    [271, 150],
    [265, 147],
    [282, 152],
    [270, 156],
    [264, 153],
    [257, 150],
    [259, 156],
  ];
  function person(id, role) {
    return {
      id,
      role,
      x: parking[id][0],
      y: parking[id][1],
      dir: -1,
      state: "idle",
      task: "",
      progress: 0,
      cargo: 0,
      item: "",
      claim: null,
      last: null,
      path: [],
      distance: 0,
      duration: 0,
    };
  }
  function create() {
    return {
      roads: N.fresh(),
      history: [],
      baseline: {
        at: 0,
        window: 0,
        observed: 0,
        harvest: 0,
        received: 0,
        shipped: 0,
        travel: 0,
      },
      plots: [plot()],
      selected: 0,
      workers: [person(0, "hand")],
      rooms: 1,
      tools: 1,
      baskets: 1,
      built: { mill: false, dairy: false, coop: false },
      tour: 0,
    };
  }
  function migrate(s, established = false) {
    if (s.crew && !established) return;
    const c = (s.crew = create());
    c.tour = 3;
    Object.keys(c.built).forEach((k) => (c.built[k] = true));
    c.plots[0].next = s.field.next;
    for (const t of c.plots[0].tiles)
      for (const k of ["phase", "crop", "soil", "growth", "watered"])
        t[k] = s.field[k];
    for (const t of c.plots[0].tiles) t.plowed = t.phase !== "empty";
    if (established) {
      c.plots.push(plot("corn"), plot("clover"), plot("wheat"));
      c.rooms = 3;
      c.tools = 2;
      c.baskets = 2;
      for (const role of ["grower", "reaper", "carrier"])
        c.workers.push(person(c.workers.length, role));
      for (const [p, lot] of c.plots.entries())
        for (const [i, t] of lot.tiles.entries()) {
          t.crop = lot.next;
          t.growth = p === 0 ? 1 : (i + 1) / 18;
          t.phase = p === 0 ? "ready" : "growing";
          t.plowed = true;
        }
    }
  }
  const beds = (c) => Math.min(8, c.rooms * 2);
  const bag = (s, w) =>
    [4, 7, 12][s.crew.baskets - 1] +
    (w.role === "carrier" ? 4 : 0) +
    (s.levels.field - 1) * 2;
  const roomPrice = (c) => 140 * c.rooms,
    toolPrice = (c) => 95 * c.tools,
    basketPrice = (c) => 80 * c.baskets;
  const landPrice = (c) => [0, 175, 330, 550][c.plots.length];
  function eligible(t, task) {
    if (task === "plow") return t.phase === "empty" && !t.plowed;
    if (task === "sow") return t.phase === "empty" && t.plowed;
    if (task === "harvest") return t.phase === "ready";
    if (task === "fertilize") return A.dressable(t);
    return task === "water" && t.phase === "growing" && !t.watered;
  }
  function fieldOrder(task, crop, targets) {
    return { task, crop, targets, total: targets.length, done: 0 };
  }
  function order(s, p, task, S) {
    const lot = s.crew.plots[p];
    if (lot.order) return "Finish the current order on this acre first.";
    let targets = lot.tiles.flatMap((t, i) =>
      (
        task === "sow"
          ? t.phase === "empty"
          : eligible(t, task) || (task === "harvest" && t.phase === "growing")
      )
        ? [i]
        : [],
    );
    if (
      !targets.length ||
      (task === "harvest" && !lot.tiles.some((t) => eligible(t, task)))
    )
      return "No eligible tiles on this acre.";
    const crop = lot.next;
    if (task === "sow") {
      const seedBill = A.seedCost(crop, targets.length);
      if (s.cash < seedBill)
        return "Wheat seed is free. Choose wheat or sell produce.";
      if (seedBill) {
        S.ledger(s, -seedBill, crop + " seed", "materials");
        for (const i of targets)
          lot.tiles[i].costBasis =
            (lot.tiles[i].costBasis || 0) + seedBill / targets.length;
      }
      const unprepared = targets.filter((i) => !lot.tiles[i].plowed);
      const o = (lot.order = fieldOrder(
        unprepared.length ? "plow" : "sow",
        crop,
        unprepared.length ? unprepared : targets,
      ));
      if (unprepared.length) o.sowAfter = targets;
      if (s.estate?.assignments[p])
        o.estateBuyer = s.estate.assignments[p].buyer;
    } else if (task === "fertilize") {
      const doses = {};
      for (const i of targets) {
        const source = A.reserveDose(s, lot.nutrientPolicy);
        if (!source) break;
        doses[i] = source;
      }
      targets = targets.slice(0, Object.keys(doses).length);
      if (!targets.length)
        return "No usable dressing in stock. Buy fertilizer or collect compost.";
      lot.order = { ...fieldOrder(task, crop, targets), doses };
    } else lot.order = fieldOrder(task, crop, targets);
    const o = lot.order;
    return (
      tasks[o.task] +
      " ordered on " +
      names[p] +
      " · " +
      o.total +
      " tiles." +
      (o.sowAfter ? " Sowing follows the plow." : "")
    );
  }
  function finishOrder(lot) {
    const o = lot.order;
    if (o.sowAfter) {
      const next = fieldOrder("sow", o.crop, o.sowAfter);
      if (o.estateBuyer) next.estateBuyer = o.estateBuyer;
      if (o.planId !== undefined) next.planId = o.planId;
      lot.order = next;
    } else lot.order = null;
  }
  function action(s, verb, k, value, S) {
    const c = s.crew,
      lot = c.plots[c.selected];
    if (Object.hasOwn(tasks, verb)) return order(s, c.selected, verb, S);
    if (verb === "crop" && crops.includes(value)) {
      lot.next = value;
      s.field.next = value;
      const assigned = s.estate?.assignments[c.selected];
      if (assigned) {
        assigned.crop = value;
        const routine = s.shiftPlan?.plots[c.selected]?.routine;
        if (routine) routine.crop = value;
      }
      return (
        A.crops[value].name + " seed selected for " + names[c.selected] + "."
      );
    }
    if (verb === "plot" && c.plots[Number(value)]) {
      c.selected = Number(value);
      sync(s);
      return names[c.selected] + " selected.";
    }
    const buy = (cost, label, apply, category = "capital") => {
      if (s.cash < cost) return "Need $" + (cost - s.cash) + " more.";
      S.ledger(s, -cost, label, category);
      apply();
      return label + " ready.";
    };
    if (verb === "baseline" && [60, 180, 600].includes(Number(value))) {
      const window = Number(value),
        r = N.report(s, window);
      if (r.span < 5) return "Record at least five seconds of activity first.";
      c.baseline = {
        at: s.elapsed,
        window,
        observed: r.span,
        harvest: (60 * r.harvest) / r.span,
        received: (60 * r.received) / r.span,
        shipped: (60 * r.shipped) / r.span,
        travel: (60 * (r.walk + r.haul)) / r.span,
      };
      return "Shift baseline recorded.";
    }
    if (verb === "expandPlot" && lot.tiles.length < 30) {
      if (lot.order)
        return "Finish this acre’s current order before extending its boundary.";
      return buy(N.acresPrice(lot), "Field extension", () => {
        const n = lot.tiles.length === 12 ? 20 : 30;
        extendPlot(s, c.selected, n);
      });
    }
    if (verb === "gate" && ["auto", "north", "south"].includes(value)) {
      lot.gate = value;
      return names[c.selected] + " gate policy updated.";
    }
    if (verb === "link" && Object.hasOwn(N.links, k) && !c.roads.links[k])
      return buy(
        N.links[k].price,
        N.links[k].name,
        () => (c.roads.links[k] = true),
      );
    if (
      verb === "linkToggle" &&
      Object.hasOwn(N.links, k) &&
      c.roads.links[k]
    ) {
      c.roads.enabled[k] = !c.roads.enabled[k];
      return (
        N.links[k].name +
        (c.roads.enabled[k] ? " opened." : " closed to new routes.")
      );
    }
    if (
      verb === "pave" &&
      Object.hasOwn(N.sections, k) &&
      N.grade(c, k) < 3 &&
      N.roads(c).some((r) => r.id === k)
    ) {
      const next = N.grade(c, k) + 1;
      return buy(
        N.gradePrice(c, k),
        N.sections[k].name + " · " + N.surfaces[next - 1],
        () => (c.roads.grades[k] = next),
      );
    }
    if (verb === "surface" && c.roads.surface < 3)
      return buy(
        N.districtPrice(c),
        "Estate road surfacing",
        () => c.roads.surface++,
      );
    if (verb === "land" && c.plots.length < 4)
      return buy(
        landPrice(c),
        names[c.plots.length],
        () => {
          c.plots.push(plot());
          c.selected = c.plots.length - 1;
          sync(s);
        },
        "land",
      );
    if (verb === "tools" && c.tools < 3)
      return buy(toolPrice(c), toolNames[c.tools], () => c.tools++);
    if (verb === "basket" && c.baskets < 3)
      return buy(basketPrice(c), "Field carrying gear", () => c.baskets++);
    if (verb === "room" && c.rooms < 4)
      return buy(roomPrice(c), "Crew quarters", () => c.rooms++);
    if (verb === "hire" && Object.hasOwn(roles, value)) {
      if (c.workers.length >= beds(c))
        return "Expand crew quarters for more beds.";
      return buy(
        roles[value][1],
        roles[value][0] + " " + people[c.workers.length],
        () => c.workers.push(person(c.workers.length, value)),
        "expense",
      );
    }
    if (verb === "build" && Object.hasOwn(buildCosts, k) && !c.built[k])
      return buy(
        buildCosts[k],
        S.facilities[k].name,
        () => (c.built[k] = true),
      );
    return null;
  }
  const toBarn = (c, p, i) => N.fieldRoute(c, p, i).path;
  function between(c, last, p, i) {
    if (!last) return [...toBarn(c, p, i)].reverse().concat([tile(p, i)]);
    const [prev, j] = last;
    if (prev === p && N.cell(i)[1] === N.cell(j)[1]) return [tile(p, i)];
    if (prev === p) return [rowEdge(prev, j), rowEdge(p, i), tile(p, i)];
    const a = toBarn(c, prev, j),
      b = toBarn(c, p, i);
    while (
      a.length > 1 &&
      b.length > 1 &&
      a.at(-2).join() === b.at(-2).join()
    ) {
      a.pop();
      b.pop();
    }
    return [...a, ...b.reverse(), tile(p, i)];
  }
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function travel(w, state, path) {
    let here = [w.x, w.y];
    w.distance = 0;
    w.path = [];
    for (const point of path) {
      const d = distance(here, point);
      if (d > 0.001) {
        w.path.push(point);
        w.distance += d;
        here = point;
      }
    }
    w.state = state;
    w.progress = 0;
    w.duration = w.distance;
  }
  function walk(s, w, dt, baseSpeed) {
    while (w.path.length && dt > 0) {
      const [x, y] = w.path[0],
        dx = x - w.x,
        dy = y - w.y,
        d = Math.hypot(dx, dy);
      if (dx) w.dir = Math.sign(dx);
      const id = N.segment([w.x, w.y], [x, y]);
      const speed = baseSpeed * N.factor(id ? N.grade(s.crew, id) : 1);
      const used = Math.min(dt * speed, d);
      N.measureRoad(s, id, used / speed);
      w.distance = Math.max(0, w.distance - used);
      dt -= used / speed;
      if (used === d) {
        w.x = x;
        w.y = y;
        w.path.shift();
      } else {
        w.x += (dx * used) / d;
        w.y += (dy * used) / d;
      }
    }
    w.progress = w.path.length
      ? 1 - w.distance / Math.max(0.001, w.duration)
      : 1;
    return !w.path.length;
  }
  function skill(w, task) {
    return (w.role === "grower" && task !== "harvest") ||
      (w.role === "reaper" && task === "harvest")
      ? 1.65
      : 1;
  }
  const amount = A.amount;
  function assign(s, w, S) {
    const opts = [];
    for (const [p, lot] of s.crew.plots.entries()) {
      const o = lot.order;
      if (!o) continue;
      for (const i of o.targets) {
        const t = lot.tiles[i];
        if (
          !eligible(t, o.task) &&
          !(o.task === "fertilize" && o.prepaidDressing)
        )
          continue;
        if (s.crew.workers.some((h) => h.claim?.[0] === p && h.claim[1] === i))
          continue;
        if (
          w.cargo &&
          (o.task !== "harvest" ||
            t.crop !== w.item ||
            w.cargo + amount(s, t, i) > bag(s, w))
        )
          continue;
        const walkDist = distance([w.x, w.y], tile(p, i));
        opts.push({
          p,
          i,
          score:
            walkDist / skill(w, o.task) +
            (w.last?.[0] === p && N.cell(w.last[1])[1] === N.cell(i)[1]
              ? -35
              : 0),
        });
      }
    }
    if (opts.length) {
      const { p, i } = opts.sort(
        (a, b) =>
          S.shiftPlan.priority(s, b.p) - S.shiftPlan.priority(s, a.p) ||
          a.score - b.score,
      )[0];
      w.claim = [p, i];
      w.task = s.crew.plots[p].order.task;
      travel(w, "walk", between(s.crew, w.last, p, i));
      return;
    }
    if (w.last) {
      travel(w, w.cargo ? "haul" : "return", toBarn(s.crew, ...w.last));
      w.last = null;
      if (!w.cargo) w.task = "";
    } else if (!w.cargo && distance([w.x, w.y], parking[w.id]) > 0.01) {
      travel(w, "return", [parking[w.id]]);
    }
  }
  function finish(s, w, S) {
    const [p, i] = w.claim,
      lot = s.crew.plots[p],
      o = lot.order,
      t = lot.tiles[i];
    const sample = N.sample(s);
    sample.tiles++;
    sample.plots[p]++;
    if (o.task === "plow") t.plowed = true;
    if (o.task === "sow")
      Object.assign(t, {
        phase: "growing",
        crop: o.crop,
        growth: 0,
        watered: false,
      });
    if (o.task === "sow") {
      if (o.estateBuyer) t.estateBuyer = o.estateBuyer;
      else delete t.estateBuyer;
    }
    if (o.task === "water") t.watered = true;
    if (o.task === "fertilize") {
      const source = o.prepaidDressing ? "prepaid" : o.doses[i];
      if (o.prepaidDressing || A.dressable(t)) {
        t.soilBeforeDressing = t.soil;
        t.fertilized = source;
        t.soil = Math.min(100, t.soil + 20);
        if (source === "fertilizer")
          t.costBasis = (t.costBasis || 0) + A.fertilizerUnitCost;
      } else A.refundDose(s, source);
      if (o.doses) delete o.doses[i];
    }
    if (o.task === "harvest") {
      const qty = amount(s, t, i);
      S.orders.source(s, "harvest", t.crop, qty, {
        workerId: w.id,
        plot: p,
        tile: i,
      });
      K.produce(s, "farm", t.crop, qty, t.costBasis || 0);
      t.costBasis = 0;
      w.item = t.crop;
      S.estate.harvested(s, w, t, qty);
      delete t.estateBuyer;
      w.cargo += qty;
      s.harvested += qty;
      sample.harvest += qty;
      t.soil = Math.min(100, Math.max(15, t.soil + A.crops[t.crop].soil));
      t.lastCrop = t.crop;
      t.phase = "empty";
      t.plowed = false;
      t.fertilized = "";
      delete t.soilBeforeDressing;
      t.growth = 0;
      t.watered = false;
      s.wear.field = Math.max(35, s.wear.field - 0.3);
    }
    o.targets = o.targets.filter((n) => n !== i);
    o.done++;
    if (!o.targets.length) finishOrder(lot);
    w.last = w.claim;
    w.claim = null;
    w.state = "idle";
    w.progress = 0;
    w.task = "";
  }
  function sync(s) {
    const lot = s.crew.plots[s.crew.selected],
      tiles = lot.tiles;
    const sample =
      tiles.find((t) => t.phase === "ready") ||
      tiles.find((t) => t.phase === "growing") ||
      tiles[0];
    Object.assign(s.field, {
      phase: sample.phase,
      crop: sample.crop,
      next: lot.next,
      growth: tiles.reduce((a, t) => a + t.growth, 0) / tiles.length,
      soil: Math.round(tiles.reduce((a, t) => a + t.soil, 0) / tiles.length),
      watered: tiles
        .filter((t) => t.phase === "growing")
        .every((t) => t.watered),
    });
  }
  function tick(s, dt, S) {
    const env = A.growingConditions(s);
    for (const [p, lot] of s.crew.plots.entries()) {
      for (const t of lot.tiles)
        if (t.phase === "growing") {
          if (s.estate?.upgrades.irrigation) t.watered = true;
          t.growth = Math.min(
            1,
            t.growth + (dt / A.crops[t.crop].seconds) * A.growthRate(s, t, env),
          );
          if (t.growth === 1) t.phase = "ready";
        }
      const o = lot.order;
      // Watering can be overtaken by ripening while a worker is en route.
      if (
        o?.task === "water" ||
        (o?.task === "fertilize" && !o.prepaidDressing)
      ) {
        o.targets = o.targets.filter((i) => {
          const keep =
            eligible(lot.tiles[i], o.task) ||
            s.crew.workers.some((w) => w.claim?.[0] === p && w.claim[1] === i);
          if (!keep && o.doses) {
            A.refundDose(s, o.doses[i]);
            delete o.doses[i];
          }
          return keep;
        });
        o.total = o.done + o.targets.length;
        if (!o.targets.length) lot.order = null;
      }
      if (
        !lot.order &&
        !S.shiftPlan.hasWork(s, p) &&
        lot.nutrientPolicy !== "off"
      ) {
        const supplies = A.inputs(s, p);
        if (supplies.available && supplies.eligibleTiles)
          order(s, p, "fertilize", S);
      }
      if (!lot.order && s.levels.field >= 2 && !S.shiftPlan.hasWork(s, p)) {
        if (s.levels.field === 3 && lot.tiles.some((t) => t.phase === "ready"))
          order(s, p, "harvest", S);
        else if (lot.tiles.some((t) => t.phase === "empty"))
          order(s, p, "sow", S);
      }
    }
    for (const w of s.crew.workers) {
      if (D.handled(s, w)) continue;
      if (["unload", "blocked", "dockWait"].includes(w.state)) {
        D.requestWorker(s, w);
        continue;
      }
      if (w.state === "idle") assign(s, w, S);
      const timeKey =
        w.state === "return" ? "walk" : w.state === "work" ? "work" : w.state;
      N.sample(s)[timeKey] += dt;
      if (["walk", "return", "haul"].includes(w.state)) {
        const speed =
          (w.role === "carrier" ? 61 : 47) *
          (w.id === 0 && s.levels.field > 1 ? 1.38 : 1);
        if (!walk(s, w, dt, speed * env.work)) continue;
        if (w.state === "walk") {
          w.state = "work";
          w.progress = 0;
          w.duration =
            durations[w.task] /
            (env.work *
              skill(w, w.task) *
              [1, 1.45, 2][s.crew.tools - 1] *
              (w.id === 0 ? [1, 1.8, 2.6][s.levels.field - 1] : 1) *
              (0.55 + 0.0045 * s.wear.field));
        } else {
          w.state = "idle";
          w.progress = 0;
          if (w.cargo) D.requestWorker(s, w);
        }
      } else if (w.state === "work") {
        w.progress = Math.min(1, w.progress + dt / w.duration);
        if (w.progress === 1) finish(s, w, S);
      }
    }
    sync(s);
  }
  function verifyInputsOrder(lot) {
    const o = lot.order,
      indices = o.targets;
    if (!Array.isArray(indices)) return false;
    if (
      o.prepaidDressing !== undefined &&
      (o.prepaidDressing !== true ||
        o.task !== "fertilize" ||
        o.doses !== undefined)
    )
      return false;
    if (o.task === "fertilize" && !o.prepaidDressing) {
      if (
        !o.doses ||
        typeof o.doses !== "object" ||
        Array.isArray(o.doses) ||
        Object.keys(o.doses).length !== indices.length
      )
        return false;
      if (!indices.every((i) => ["fertilizer", "compost"].includes(o.doses[i])))
        return false;
    } else if (o.doses !== undefined) return false;
    if (
      o.task === "plow" &&
      !indices.every(
        (i) => lot.tiles[i]?.phase === "empty" && !lot.tiles[i].plowed,
      )
    )
      return false;
    if (o.sowAfter !== undefined) {
      return (
        o.task === "plow" &&
        Array.isArray(o.sowAfter) &&
        o.sowAfter.length > 0 &&
        o.sowAfter.length <= lot.tiles.length &&
        new Set(o.sowAfter).size === o.sowAfter.length &&
        o.sowAfter.every(
          (i) =>
            Number.isInteger(i) &&
            i >= 0 &&
            i < lot.tiles.length &&
            lot.tiles[i].phase === "empty" &&
            (lot.tiles[i].plowed || indices.includes(i)),
        ) &&
        indices.every((i) => o.sowAfter.includes(i))
      );
    }
    return (
      o.task !== "sow" ||
      indices.every(
        (i) => lot.tiles[i]?.phase === "empty" && lot.tiles[i].plowed,
      )
    );
  }
  function verify(c) {
    const int = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
    const num = (n, max) => Number.isFinite(n) && n >= 0 && n <= max;
    const point = (a) =>
      Array.isArray(a) && a.length === 2 && a.every((n) => num(n, 400));
    if (
      !c ||
      !N.verify(c) ||
      !Array.isArray(c.plots) ||
      !int(c.plots.length, c.pending === true ? 0 : 1, 4) ||
      !int(c.selected, 0, Math.max(0, c.plots.length - 1)) ||
      !int(c.rooms, 1, 4) ||
      !int(c.tools, 1, 3) ||
      !int(c.baskets, 1, 3) ||
      !int(c.tour, 0, 3) ||
      !c.built ||
      !Object.keys(buildCosts).every((k) => typeof c.built[k] === "boolean")
    )
      return false;
    if (
      !c.plots.every(
        (l) =>
          l &&
          crops.includes(l.next) &&
          A.nutrientPolicies.includes(l.nutrientPolicy) &&
          ["auto", "north", "south"].includes(l.gate) &&
          Array.isArray(l.tiles) &&
          [12, 20, 30].includes(l.tiles.length) &&
          l.tiles.every(
            (t) =>
              t &&
              crops.includes(t.crop) &&
              typeof t.plowed === "boolean" &&
              ["", "compost", "fertilizer", "prepaid"].includes(t.fertilized) &&
              (t.soilBeforeDressing === undefined ||
                (t.fertilized && num(t.soilBeforeDressing, 100))) &&
              (t.phase === "empty" || t.plowed) &&
              (t.lastCrop === undefined || crops.includes(t.lastCrop)) &&
              ["empty", "growing", "ready"].includes(t.phase) &&
              num(t.growth, 1) &&
              num(t.soil, 100) &&
              typeof t.watered === "boolean" &&
              (t.costBasis === undefined ||
                num(t.costBasis, Number.MAX_SAFE_INTEGER)),
          ) &&
          (l.order === null ||
            (l.order &&
              Object.hasOwn(tasks, l.order.task) &&
              verifyInputsOrder(l) &&
              crops.includes(l.order.crop) &&
              Array.isArray(l.order.targets) &&
              l.order.targets.every((i) => int(i, 0, l.tiles.length - 1)) &&
              new Set(l.order.targets).size === l.order.targets.length &&
              int(l.order.done, 0, l.tiles.length) &&
              int(l.order.total, 1, l.tiles.length) &&
              l.order.done + l.order.targets.length === l.order.total)),
      )
    )
      return false;
    const ref = (a) =>
      Array.isArray(a) &&
      a.length === 2 &&
      int(a[0], 0, c.plots.length - 1) &&
      int(a[1], 0, c.plots[a[0]].tiles.length - 1);
    if (
      !Array.isArray(c.workers) ||
      !int(c.workers.length, c.pending === true ? 0 : 1, beds(c))
    )
      return false;
    const claims = new Set();
    return c.workers.every((w, id) => {
      if (
        !w ||
        w.id !== id ||
        !Object.hasOwn(roles, w.role) ||
        !point([w.x, w.y]) ||
        ![-1, 1].includes(w.dir) ||
        ![
          "idle",
          "walk",
          "work",
          "haul",
          "return",
          "unload",
          "dockWait",
          "blocked",
        ].includes(w.state) ||
        !num(w.progress, 1.00001) ||
        !int(w.cargo, 0, 24) ||
        !(w.cargo ? crops.includes(w.item) : w.item === "") ||
        !num(w.duration, 2000) ||
        !num(w.distance, 2000) ||
        !Array.isArray(w.path) ||
        w.path.length > 32 ||
        !w.path.every(point) ||
        (w.last !== null && !ref(w.last))
      )
        return false;
      if (w.state === "work" || w.state === "walk") {
        if (!ref(w.claim)) return false;
        const [p, i] = w.claim,
          o = c.plots[p].order,
          key = p + "-" + i;
        if (
          !o ||
          !o.targets.includes(i) ||
          o.task !== w.task ||
          claims.has(key)
        )
          return false;
        claims.add(key);
      } else if (w.claim !== null) return false;
      return true;
    });
  }
  const api = {
    create,
    newPlot: plot,
    extendPlot,
    migrate,
    verify,
    action,
    tick,
    sync,
    amount,
    eligible,
    order,
    bag,
    beds,
    roomPrice,
    toolPrice,
    basketPrice,
    landPrice,
    names,
    people,
    roles,
    toolNames,
    tasks,
    buildCosts,
    geo: N,
  };
  root.FarmCrew = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
