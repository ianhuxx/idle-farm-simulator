/* The survey is shared by routing, the landscape and the planning board.
   Distances are in world pixels. Links retain a stable ID across estate upgrades. */
(function (root) {
  "use strict";
  const grid = (u, v) => [145 + u - v, 114 + (u + v) / 2];
  const origins = [
    [0, 0],
    [-56, 0],
    [0, -48],
    [-56, -48],
  ];
  const cells = [];
  for (const [cols, rows] of [
    [4, 3],
    [5, 4],
    [6, 5],
  ])
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++)
        if (!cells.some(([x, y]) => x === col && y === row))
          cells.push([col, row]);
  const size = (n) => (n === 30 ? [6, 5] : n === 20 ? [5, 4] : [4, 3]);
  const cell = (i) => cells[i];
  function tile(p, i) {
    const [u, v] = origins[p],
      [col, row] = cells[i];
    return grid(u + 8 * col, v + 8 * row);
  }
  const barn = [278, 147];
  const points = {
    wn: grid(-12, -52),
    wc: grid(-12, -8),
    ws: grid(-12, 36),
    en: grid(44, -52),
    ec: grid(44, -8),
    es: grid(44, 36),
    field: [190, 164],
    bridge: [152, 153],
    bank: [-40, 249],
    dairyCross: [218, 186],
    junction: [275, 157],
    barn,
    receiving: [254, 148],
    millCross: [367, 111],
    mill: [349, 102],
    poultryCross: [346, 193],
    coop: [375, 187],
    milkGate: [252, 199],
    dairy: [238, 205],
    marketGate: [277, 228],
    market: [292, 231],
    county: [508, 112],
  };
  const links = {
    cut: { name: "Barn cut-through", price: 130 },
    north: { name: "North loading lane", price: 190 },
    bypass: { name: "Market bypass", price: 235 },
  };
  // Interior junctions are separated from crop cells. Spurs end at working doors.
  const specifications = [
    ["back", "Back headland", "wn", "en", "lane"],
    ["middle", "Middle headland", "wc", "ec", "lane"],
    ["front", "Front headland", "ws", "es", "lane"],
    ["westUpper", "West upper lane", "wn", "wc", "lane"],
    ["westLower", "West lower lane", "wc", "ws", "lane"],
    ["eastUpper", "East upper lane", "en", "ec", "lane"],
    ["eastLower", "East lower lane", "ec", "es", "lane"],
    ["fieldGate", "Field gateway", "es", "field", "lane"],
    ["farmRoad", "Field road", "field", "dairyCross", "road"],
    ["bridgeRoad", "Bridge approach", "bank", "bridge", "freight"],
    ["bankRoad", "County lane", "bridge", "dairyCross", "freight"],
    ["main", "Main street", "dairyCross", "junction", "freight"],
    ["dock", "Loading court", "junction", "barn", "road"],
    ["receiving", "Barn apron", "receiving", "barn", "road"],
    ["eastRoad", "Mill road", "junction", "millCross", "freight"],
    ["millSpur", "Mill entrance", "millCross", "mill", "road"],
    [
      "countyRoad",
      "County road",
      "millCross",
      "county",
      "freight",
      [
        [389, 100],
        [444, 127],
      ],
    ],
    ["tradeRoad", "Trading road", "junction", "poultryCross", "freight"],
    [
      "henSpur",
      "Poultry entrance",
      "poultryCross",
      "coop",
      "road",
      [[366, 183]],
    ],
    ["milkRoad", "Pasture road", "dairyCross", "milkGate", "road"],
    ["milkSpur", "Dairy entrance", "milkGate", "dairy", "road"],
    [
      "marketRoad",
      "Market road",
      "poultryCross",
      "marketGate",
      "freight",
      [[299, 217]],
    ],
    ["marketDock", "Market loading bay", "marketGate", "market", "road"],
    [
      "cut",
      "Barn cut-through",
      "ec",
      "receiving",
      "upgrade",
      [
        [222, 144],
        [238, 136],
      ],
    ],
    [
      "north",
      "North loading lane",
      "en",
      "receiving",
      "upgrade",
      [
        [246, 112],
        [234, 130],
      ],
    ],
    [
      "bypass",
      "Market bypass",
      "junction",
      "marketGate",
      "upgrade",
      [
        [255, 167],
        [249, 178],
        [287, 198],
        [302, 211],
      ],
    ],
  ];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const length = (path) =>
    path.slice(1).reduce((n, v, i) => n + dist(path[i], v), 0);
  const sections = Object.fromEntries(
    specifications.map(([id, name, from, to, type, via = []]) => {
      const path = [points[from], ...via, points[to]];
      return [
        id,
        { id, name, from, to, type, points: path, length: length(path) },
      ];
    }),
  );
  const permanent = (k) => !Object.hasOwn(links, k);
  const surfaces = ["Earth", "Gravel", "Paved"];
  const factor = (grade) => [1, 1.38, 1.78][grade - 1];
  function fresh() {
    return {
      surface: 1,
      links: { cut: false, north: false, bypass: false },
      enabled: { cut: true, north: true, bypass: true },
      grades: {},
    };
  }
  const grade = (c, id) => Math.max(c.roads.surface, c.roads.grades[id] || 1);
  function roads(c) {
    return Object.values(sections)
      .filter(
        (r) =>
          (permanent(r.id) || c.roads.links[r.id]) &&
          (r.id !== "millSpur" || c.built.mill) &&
          (r.id !== "henSpur" || c.built.coop) &&
          (!["milkRoad", "milkSpur"].includes(r.id) || c.built.dairy) &&
          (r.id !== "receiving" || c.roads.links.cut || c.roads.links.north),
      )
      .map((r) => ({
        ...r,
        grade: grade(c, r.id),
        enabled: permanent(r.id) || c.roads.enabled[r.id],
      }));
  }
  const adjacent = {};
  const segments = new Map();
  for (const r of Object.values(sections)) {
    for (const node of [r.from, r.to]) (adjacent[node] ??= []).push(r);
    for (let i = 1; i < r.points.length; i++)
      for (const [a, b] of [
        [r.points[i - 1], r.points[i]],
        [r.points[i], r.points[i - 1]],
      ]) {
        const key = b.join(",");
        if (!segments.has(key)) segments.set(key, []);
        segments.get(key).push({ a, b, id: r.id });
      }
  }
  for (let p = 0; p < 4; p++)
    for (let row = 0; row < 5; row++) {
      const [u, v] = origins[p],
        b = grid(u + 44, v + row * 8),
        id = (p % 2 ? "west" : "east") + (p >= 2 ? "Upper" : "Lower");
      const key = b.join(",");
      for (const gate of nodes(p)) {
        if (!segments.has(key)) segments.set(key, []);
        segments.get(key).push({ a: points[gate], b, id });
      }
    }
  // Walking a partial edge (from a particular crop row) uses the same surface.
  function segment(a, b) {
    for (const e of segments.get(b.join(",")) || []) {
      if (Math.abs(dist(a, b) + dist(a, e.a) - dist(e.a, b)) < 0.05)
        return e.id;
    }
    return "";
  }
  function route(c, from, to) {
    if (from === to) return { path: [points[from]], cost: 0, edges: [] };
    const visited = new Set(),
      queue = [{ node: from, cost: 0, edges: [], path: [points[from]] }];
    while (queue.length) {
      queue.sort((a, b) => a.cost - b.cost);
      const here = queue.shift();
      if (here.node === to) return here;
      if (visited.has(here.node)) continue;
      visited.add(here.node);
      for (const edge of adjacent[here.node] || []) {
        if (
          !permanent(edge.id) &&
          (!c.roads.links[edge.id] || !c.roads.enabled[edge.id])
        )
          continue;
        const forward = edge.from === here.node,
          next = forward ? edge.to : edge.from;
        if (visited.has(next)) continue;
        const path = forward ? edge.points : [...edge.points].reverse();
        queue.push({
          node: next,
          cost: here.cost + edge.length / factor(grade(c, edge.id)),
          edges: [...here.edges, edge.id],
          path: [...here.path, ...path.slice(1)],
        });
      }
    }
    throw Error("Disconnected farm survey");
  }
  function nodes(p) {
    return p === 0
      ? ["ec", "es"]
      : p === 1
        ? ["wc", "ws"]
        : p === 2
          ? ["en", "ec"]
          : ["wn", "wc"];
  }
  function gates(p) {
    const [north, south] = nodes(p);
    return { north: points[north], south: points[south] };
  }
  function rowEdge(p, i) {
    const [u, v] = origins[p];
    return grid(u + 44, v + cells[i][1] * 8);
  }
  function fieldRoute(c, p, i, choice = c.plots[p].gate) {
    const edge = rowEdge(p, i),
      tilePos = tile(p, i),
      options = nodes(p).map((node, index) => {
        const r = route(c, node, "barn"),
          side = index ? "south" : "north";
        const headland =
          (p % 2 ? "west" : "east") + (p >= 2 ? "Upper" : "Lower");
        return {
          side,
          path: [edge, ...r.path],
          cost:
            dist(tilePos, edge) +
            dist(edge, points[node]) / factor(grade(c, headland)) +
            r.cost,
        };
      });
    return choice === "auto"
      ? options.sort((a, b) => a.cost - b.cost)[0]
      : options[choice === "south" ? 1 : 0];
  }
  function freight(c, from, to) {
    const r = route(c, from, to);
    return r.path;
  }
  function legWeights(c, path) {
    return path
      .slice(1)
      .map((b, i) => dist(path[i], b) / factor(grade(c, segment(path[i], b))));
  }
  function legAt(t) {
    const path = t.path,
      weights = t.weights;
    if (!path || !weights) return null;
    const total = weights.reduce((n, q) => n + q, 0),
      target = Math.min(1, t.time / t.duration) * total;
    let n = 0,
      travelled = 0;
    for (let i = 0; i < weights.length; i++) {
      const d = dist(path[i], path[i + 1]);
      if (target <= n + weights[i] || i === weights.length - 1)
        return {
          id: segment(path[i], path[i + 1]),
          fraction:
            (travelled + d * Math.min(1, (target - n) / weights[i])) /
            Math.max(1, length(path)),
        };
      n += weights[i];
      travelled += d;
    }
    return null;
  }
  const gradePrice = (c, id) =>
    Math.round((22 + sections[id].length * 0.65) * grade(c, id));
  const acresPrice = (p) => (p.tiles.length === 12 ? 95 : 180);
  const districtPrice = (c) => [0, 680, 980][c.roads.surface];
  const measurements = [
    "span",
    "work",
    "walk",
    "haul",
    "unload",
    "blocked",
    "idle",
    "fleet",
    "fleetSlots",
    "dockWait",
    "crewDockWait",
    "cartLoaded",
    "cartEmpty",
    "dockBusy",
    "dockSlots",
    "dockLoads",
    "harvest",
    "received",
    "shipped",
    "tiles",
    "deliveries",
    "cycle",
    "income",
    "expense",
  ];
  function sample(s) {
    const bins = s.crew.history,
      at = Math.floor(s.elapsed / 5) * 5;
    if (bins.at(-1)?.at === at) return bins.at(-1);
    const b = {
      at,
      ...Object.fromEntries(measurements.map((k) => [k, 0])),
      plots: [0, 0, 0, 0],
      roads: {},
    };
    bins.push(b);
    if (bins.length > 121) bins.shift();
    return b;
  }
  function measureRoad(s, id, dt) {
    if (id) {
      const b = sample(s);
      b.roads[id] = (b.roads[id] || 0) + dt;
    }
  }
  function report(s, windowSeconds) {
    const cutoff = Math.max(0, s.elapsed - windowSeconds),
      out = {
        ...Object.fromEntries(measurements.map((k) => [k, 0])),
        plots: [0, 0, 0, 0],
        roads: {},
        series: [],
      };
    for (const b of s.crew.history) {
      if (b.at + 5 <= cutoff) continue;
      const share = b.at >= cutoff ? 1 : (b.at + 5 - cutoff) / 5;
      for (const k of measurements) out[k] += b[k] * share;
      b.plots.forEach((n, i) => (out.plots[i] += n * share));
      for (const [k, n] of Object.entries(b.roads))
        out.roads[k] = (out.roads[k] || 0) + n * share;
      out.series.push(b);
    }
    return out;
  }
  function verify(c) {
    const num = (n) =>
      Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER;
    if (
      !c.baseline ||
      ![0, 60, 180, 600].includes(c.baseline.window) ||
      !["at", "observed", "harvest", "received", "shipped", "travel"].every(
        (k) => num(c.baseline[k]),
      )
    )
      return false;
    const r = c.roads;
    if (
      !r ||
      ![1, 2, 3].includes(r.surface) ||
      !r.links ||
      !r.enabled ||
      !r.grades ||
      !Object.keys(links).every(
        (k) =>
          typeof r.links[k] === "boolean" && typeof r.enabled[k] === "boolean",
      ) ||
      !Object.entries(r.grades).every(
        ([k, v]) => Object.hasOwn(sections, k) && [1, 2, 3].includes(v),
      )
    )
      return false;
    return (
      Array.isArray(c.history) &&
      c.history.length <= 121 &&
      c.history.every(
        (b, i) =>
          b &&
          num(b.at) &&
          (!i || b.at > c.history[i - 1].at) &&
          measurements.every((k) => num(b[k])) &&
          Array.isArray(b.plots) &&
          b.plots.length === 4 &&
          b.plots.every(num) &&
          b.roads &&
          Object.entries(b.roads).every(
            ([k, v]) => Object.hasOwn(sections, k) && num(v),
          ),
      )
    );
  }
  const api = {
    grid,
    cell,
    size,
    tile,
    barn,
    roads,
    gates,
    sections,
    links,
    grade,
    surfaces,
    gradePrice,
    acresPrice,
    districtPrice,
    fresh,
    dist,
    length,
    fieldRoute,
    rowEdge,
    freight,
    legWeights,
    legAt,
    segment,
    factor,
    sample,
    report,
    measureRoad,
    verify,
  };
  root.FarmNetwork = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
