/* Isometric pixel districts. Buildings, vehicles, shadows and operating signals
   share a half-survey-unit pixel grid at every camera scale. */
(() => {
  "use strict";
  const detail = 2;
  const pixel = 1 / detail;
  const W = 850,
    H = 565,
    OX = 145,
    OY = 119;
  const names = ["power", "mill", "creamery", "depot", "bakery", "packing"];
  const lots = {
    power: { x: 275, y: 88, a: 35, b: 32 },
    mill: { x: 203, y: 144, a: 39, b: 40 },
    creamery: { x: 338, y: 139, a: 36, b: 36 },
    depot: { x: 165, y: 210, a: 37, b: 34 },
    bakery: { x: 265, y: 208, a: 37, b: 34 },
    packing: { x: 372, y: 208, a: 39, b: 33 },
  };
  const starter = { mill: 1, power: 1, depot: 1 };
  const cameras = new WeakMap(),
    caches = new Map();
  const motionLimit = window.matchMedia?.(
    "(prefers-reduced-motion: reduce)",
  ) || { matches: false };
  let ctx, frame, rng;
  const round = Math.round;
  function seed(start) {
    return () =>
      (start = (Math.imul(start, 1664525) + 1013904223) >>> 0) / 4294967296;
  }
  const pick = (a) => a[Math.floor(rng() * a.length)];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  // The same iron, brick, canvas and enamel ramps appear on rolling stock and
  // plant façades. Their highlights stay distinct against grass and pavement.
  const swatches = (
    "#282f3a #34404b #41525a #506366 #657576 #778788 #8f9c99 #acb5ab #c3c7b9 #d9d9c4 #f0e9cf " +
    "#37453f #405346 #56614b #68765b #85906b #97a17a #aeb594 #c4c7a6 #d8d5b1 " +
    "#35523c #456647 #58784e #6b8856 #829b5b #9bab68 #b3bd7d #c8c88a " +
    "#324957 #385f68 #46757c #54878b #699a9d #85b1aa #9cc6bc #b9d1bf " +
    "#3e4a65 #536282 #6f7f98 #91a3b2 #b1bec5 #c9d2d0 " +
    "#463e3b #55473e #695749 #80644e #967954 #ad8f66 #c3a677 #d7bb8b #e9d3a3 " +
    "#5b3e40 #714439 #884f3b #a25c3f #b76846 #cc8055 #dc996c #e8b58e " +
    "#665844 #836a43 #a57f41 #bb954d #d1ab58 #e4bf6d #f4d88d " +
    "#5d5463 #756777 #91818b #af9da1 #cbbaae #e2d3bc"
  )
    .split(" ")
    .map((hex) => ({ hex, rgb: channels(hex) }));
  const inkCache = new Map();
  function channels(hex) {
    return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  }
  function ink(paint) {
    if (typeof paint !== "string" || paint[0] !== "#") return paint;
    if (inkCache.has(paint)) return inkCache.get(paint);
    const [r, g, b] = channels(paint),
      l = 0.24 * r + 0.58 * g + 0.18 * b;
    const grades = [r, g, b].map((v) => (v - l) * 1.3 + (l - 148) * 1.26 + 141);
    let nearest = swatches[0],
      distance = Infinity;
    for (const s of swatches) {
      const d =
        2 * (grades[0] - s.rgb[0]) ** 2 +
        3 * (grades[1] - s.rgb[1]) ** 2 +
        1.7 * (grades[2] - s.rgb[2]) ** 2;
      if (d < distance) {
        distance = d;
        nearest = s;
      }
    }
    inkCache.set(paint, nearest.hex);
    return nearest.hex;
  }
  function surface() {
    const c = document.createElement("canvas");
    c.width = W * detail;
    c.height = H * detail;
    return c;
  }
  function use(surface) {
    ctx = surface.getContext("2d");
    ctx.setTransform(detail, 0, 0, detail, OX * detail, OY * detail);
    ctx.imageSmoothingEnabled = false;
  }
  function rect(x, y, w, h, color) {
    if (w <= 0 || h <= 0) return;
    const x0 = round(x * detail),
      y0 = round(y * detail);
    ctx.fillStyle = ink(color);
    ctx.fillRect(
      x0 * pixel,
      y0 * pixel,
      Math.max(1, round((x + w) * detail) - x0) * pixel,
      Math.max(1, round((y + h) * detail) - y0) * pixel,
    );
  }
  function line(x, y, tx, ty, color, pen = 1) {
    let x0 = round(x * detail),
      y0 = round(y * detail);
    const x1 = round(tx * detail),
      y1 = round(ty * detail),
      dx = Math.abs(x1 - x0),
      dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1,
      sy = y0 < y1 ? 1 : -1;
    const width = Math.max(1, round(pen * detail)),
      off = Math.floor(width / 2);
    let error = dx + dy;
    ctx.fillStyle = ink(color);
    while (true) {
      ctx.fillRect(
        (x0 - off) * pixel,
        (y0 - off) * pixel,
        width * pixel,
        width * pixel,
      );
      if (x0 === x1 && y0 === y1) break;
      const e = 2 * error;
      if (e >= dy) {
        error += dy;
        x0 += sx;
      }
      if (e <= dx) {
        error += dx;
        y0 += sy;
      }
    }
  }
  function poly(points, paint) {
    // Walk the half-open spans through native pixel centres. Adjacent roof and
    // wall faces meet without a pale antialiased seam along an isometric edge.
    const p = points.map(([x, y]) => [round(x * detail), round(y * detail)]);
    const ys = p.map((v) => v[1]),
      bottom = Math.max(...ys);
    ctx.fillStyle = ink(paint);
    for (let row = Math.min(...ys); row < bottom; row++) {
      const scan = row + 0.5,
        edges = [];
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const a = p[j],
          b = p[i];
        if (a[1] > scan === b[1] > scan) continue;
        edges.push(a[0] + ((scan - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
      }
      edges.sort((a, b) => a - b);
      for (let i = 0; i + 1 < edges.length; i += 2) {
        const start = Math.ceil(edges[i] - 0.5),
          end = Math.ceil(edges[i + 1] - 0.5);
        if (end > start)
          ctx.fillRect(
            start * pixel,
            row * pixel,
            (end - start) * pixel,
            pixel,
          );
      }
    }
  }
  function oval(x, y, rx, ry, paint) {
    if (rx <= 0 || ry <= 0) return;
    const cx = round(x * detail),
      cy = round(y * detail),
      a = Math.max(1, rx * detail),
      b = Math.max(1, ry * detail);
    ctx.fillStyle = ink(paint);
    for (let row = Math.ceil(cy - b); row <= Math.floor(cy + b); row++) {
      const yRatio = (row - cy) / b,
        span = round(a * Math.sqrt(Math.max(0, 1 - yRatio * yRatio)));
      ctx.fillRect(
        (cx - span) * pixel,
        row * pixel,
        (2 * span + 1) * pixel,
        pixel,
      );
    }
  }
  function material(x1, y1, x2, y2, stops) {
    const paint = ctx.createLinearGradient(x1, y1, x2, y2);
    if (!stops.every((stop) => stop[1][0] === "#")) {
      for (const [offset, color] of stops) paint.addColorStop(offset, color);
      return paint;
    }
    // Six broad bands give cylinders and shaded brickwork a painted pixel ramp.
    for (let i = 0; i < 8; i++) {
      const t = (i + 0.5) / 8;
      let j = 1;
      while (j < stops.length - 1 && t > stops[j][0]) j++;
      const [lo, ca] = stops[j - 1],
        [hi, cb] = stops[j],
        f = Math.max(0, Math.min(1, (t - lo) / (hi - lo)));
      const a = channels(ca),
        b = channels(cb);
      const hex =
        "#" +
        a
          .map((v, k) =>
            round(v + (b[k] - v) * f)
              .toString(16)
              .padStart(2, "0"),
          )
          .join("");
      paint.addColorStop(i / 8, ink(hex));
      paint.addColorStop((i + 1) / 8, ink(hex));
    }
    return paint;
  }
  function lot(x, y, a, b, c) {
    poly(
      [
        [x, y],
        [x - a, y - a / 2],
        [x - a + b, y - (a + b) / 2],
        [x + b, y - b / 2],
      ],
      c,
    );
  }
  function block(x, y, a, b, h, roof, front, side) {
    poly(
      [
        [x, y],
        [x - a, y - a / 2],
        [x - a, y - a / 2 - h],
        [x, y - h],
      ],
      front,
    );
    poly(
      [
        [x, y],
        [x + b, y - b / 2],
        [x + b, y - b / 2 - h],
        [x, y - h],
      ],
      side,
    );
    lot(x, y - h, a, b, roof);
  }
  function stud(x, y, c) {
    rect(x, y, 2, 1, c);
  }
  const palette = [
    {
      ground: "#aab781",
      verge: "#93a774",
      accent: "#b7c18c",
      soil: "#a8a475",
      water: "#7ca8ab",
      deep: "#669aa2",
      ballast: "#8d8f78",
    },
    {
      ground: "#a8aa91",
      verge: "#969a82",
      accent: "#b4b6a0",
      soil: "#a49e85",
      water: "#779292",
      deep: "#6c888b",
      ballast: "#84857a",
    },
    {
      ground: "#afbbad",
      verge: "#98ab9b",
      accent: "#bfc7b7",
      soil: "#abae9e",
      water: "#72aab1",
      deep: "#5d969f",
      ballast: "#8a938a",
    },
  ];
  function waterEdge(y, region) {
    return region === 0
      ? 67 + Math.sin(y / 60) * 12 + y * 0.1
      : region === 1
        ? 52 + y * 0.18
        : 471 - y * 0.23;
  }
  function terrain(r) {
    const p = palette[r];
    rect(-OX, -OY, W, H, p.ground);
    for (let i = 0; i < 800; i++) {
      const x = rng() * W - OX,
        y = rng() * H - OY;
      const sx = 2 + rng() * 6,
        sy = 1 + rng() * 2.5;
      if (r === 0)
        poly(
          [
            [x - sx, y],
            [x - sx * 0.7, y - sy * 0.9],
            [x, y - sy],
            [x + sx * 0.72, y - sy * 0.5],
            [x + sx, y + 1],
            [x + sx * 0.55, y + sy],
            [x - sx * 0.35, y + sy * 0.8],
          ],
          pick([
            "rgba(117,138,79,.16)",
            "rgba(205,209,133,.20)",
            "rgba(122,150,86,.14)",
          ]),
        );
      else
        lot(
          x,
          y,
          sx,
          sy * 2,
          pick(["rgba(63,78,70,.07)", "rgba(222,223,193,.12)"]),
        );
    }
    for (let i = 0; i < 8400; i++) {
      const x = rng() * W - OX,
        y = rng() * H - OY;
      rect(x, y, 1 + rng() * 2, 1, pick([p.verge, p.accent, p.soil]));
    }
    for (let y = -OY; y < H - OY; y++) {
      const edge = round(waterEdge(y, r)),
        k = r === 0 ? round(Math.sin(y * 0.47) * 1.3) : 0;
      if (r < 2) {
        const width = r === 0 ? 25 : 36,
          x = edge - width;
        rect(x - 4 + k, y, width + 7, 1, r ? "#8e958a" : "#a5aa85");
        rect(x - 2 + k, y, width + 3, 1, r ? "#c5c0a9" : "#c1bf9b");
        rect(x + k, y, width, 1, p.water);
        rect(x + 3 + k, y, width - 6, 1, p.deep);
      } else {
        rect(edge - 4, y, W - OX - edge + 6, 1, "#899a91");
        rect(edge - 2, y, W - OX - edge + 3, 1, "#b9baa6");
        rect(edge + 2, y, W - OX - edge, 1, p.water);
        rect(edge + 7, y, W - OX - edge, 1, p.deep);
      }
    }
    for (let i = 0; i < (r === 2 ? 1500 : 310); i++) {
      const y = rng() * H - OY,
        x =
          waterEdge(y, r) +
          (r === 2 ? 5 + rng() * 170 : -5 - rng() * (r ? 25 : 15));
      rect(x, y, 2 + rng() * 6, 1, pick([p.water, "#96b6b3", "#89adae"]));
    }
  }
  function roadSegment(a, b, rx, color) {
    const [x, y] = a,
      [ex, ey] = b;
    const d = Math.hypot(ex - x, ey - y),
      nx = (-(ey - y) * rx) / d,
      ny = ((ex - x) * rx) / d;
    poly(
      [
        [x + nx, y + ny],
        [ex + nx, ey + ny],
        [ex - nx, ey - ny],
        [x - nx, y - ny],
      ],
      color,
    );
    oval(x, y, rx, rx, color);
    oval(ex, ey, rx, rx, color);
  }
  // Roads and dispatch routes share junction coordinates. A painted lane is
  // always the lane a truck actually follows, including at three-way turns.
  const junction = {
    west: [154, 208], cross: [186, 193], grain: [243, 165],
    hub: [289, 142], steam: [245, 121], cold: [328, 161.5],
    east: [417, 206], south: [252, 226], ovens: [275, 214.5],
    north: [369, 102], shore: [369, 168], freightGate: [186, 241],
    mill: [207, 147], power: [277, 92], creamery: [341, 142],
    depot: [170, 215], bakery: [267, 211], packing: [374, 211],
    depotApron: [183, 221], bayJunction: [212, 206], quay: [200, 230], packingGate: [392, 220],
    creameryGate: [354, 148.5], powerGate: [289, 98],
  };
  const laneGroups = [
    ["west", "cross", "grain", "hub", "north"],
    ["steam", "hub", "cold", "east"],
    ["cross", "bayJunction", "south", "ovens", "shore"],
    ["mill", "grain"], ["power", "powerGate", "steam"],
    ["creamery", "creameryGate", "cold"], ["bakery", "ovens"],
    ["packing", "packingGate", "east"], ["depot", "west"],
    ["depot", "depotApron", "quay", "freightGate"],
    ["depotApron", "bayJunction"],
  ];
  const roadPaths = laneGroups.map((lane) => lane.map((key) => junction[key]));
  const approachPaths = [
    [[-80, 22], [78, 101], [142, 69], junction.steam],
    [[-77, 324], [81, 245], junction.west],
    [junction.north, [448, 63], [565, 121]],
    [junction.east, [489, 170], [617, 234]],
    [junction.shore, [460, 123]],
  ];
  const roadNetwork = new Map();
  for (const lane of laneGroups) {
    for (let i = 1; i < lane.length; i++) {
      const a = lane[i - 1], b = lane[i];
      if (!roadNetwork.has(a)) roadNetwork.set(a, []);
      if (!roadNetwork.has(b)) roadNetwork.set(b, []);
      roadNetwork.get(a).push(b);
      roadNetwork.get(b).push(a);
    }
  }
  function strokeRoads(paths, width, color) {
    for (const path of paths) {
      for (let i = 1; i < path.length; i++) roadSegment(path[i - 1], path[i], width, color);
    }
  }
  function dashed(a, b, step, length, color, width = 1, margin = 0) {
    const distance = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let k = margin; k + length < distance - margin; k += step) {
      line(...mix(a, b, k / distance), ...mix(a, b, (k + length) / distance), color, width);
    }
  }
  function roads(r) {
    const schemes = [
      ["#82917a", "#d3c7a6", "#91938c", "#e4d7b4"],
      ["#738178", "#b4baac", "#78888c", "#d6d6be"],
      ["#82958c", "#c0c5b7", "#85979b", "#e6dec0"],
    ];
    const [verge, curb, asphalt, paint] = schemes[r];
    const all = roadPaths.concat(approachPaths);
    for (const [w, c] of [
      [6.5, verge],
      [5.5, curb],
      [4.5, asphalt],
    ]) {
      strokeRoads(all, w, c);
    }
    for (const path of all)
      for (let j = 1; j < path.length; j++) {
        const a = path[j - 1],
          b = path[j],
          dx = b[0] - a[0],
          dy = b[1] - a[1],
          len = Math.hypot(dx, dy);
        if (!len) continue;
        const scatter = seed(Math.floor(a[0] * 701 + b[1] * 193));
        for (let k = 0; k < len; k += 2.1) {
          const t = scatter(),
            across = (scatter() - 0.5) * 7.8;
          const x = a[0] + dx * t - (dy / len) * across,
            y = a[1] + dy * t + (dx / len) * across;
          rect(
            x,
            y,
            0.5 + scatter(),
            0.5,
            k % 3 ? "rgba(46,56,52,.16)" : "rgba(216,210,188,.24)",
          );
        }
      }
    // Full-size traffic has center lines. Plant spurs and the loadout apron
    // are unmarked at their intersections, where reversing rigs need space.
    for (const path of roadPaths.slice(0, 3).concat(approachPaths)) {
      for (let i = 1; i < path.length; i++)
        dashed(path[i - 1], path[i], 14, 4, paint, 1, 6);
    }
  }
  function tree(x, y, s = 1, warm = false) {
    oval(x + 2 * s, y + 1, 9 * s, 2.4 * s, "#899a77");
    rect(x - s, y - 10 * s, 3 * s, 11 * s, "#766956");
    rect(x - s, y - 5 * s, s, 5 * s, "#9a8366");
    const tone = warm
      ? ["#758450", "#8c9b5e", "#abb270", "#bdc082"]
      : ["#5e805d", "#779968", "#92aa73", "#acbd87"];
    for (const [xx, yy, a, b] of [
      [-4, -12, 6, 7],
      [2, -12, 6, 6],
      [0, -17, 7, 7],
      [-2, -21, 5, 5],
      [4, -16, 5, 5],
    ]) {
      oval(x + xx * s, y + yy * s, a * s, b * s, tone[0]);
      oval(
        x + (xx - 0.7) * s,
        y + (yy - 1.2) * s,
        (a - 1) * s,
        (b - 1) * s,
        tone[1],
      );
    }
    for (const [xx, yy, a, b] of [
      [-4, -21, 3, 4],
      [-2, -24, 3, 3],
      [-4, -15, 5, 4],
      [2, -18, 3, 3],
      [2, -12, 3, 2],
    ])
      oval(x + xx * s, y + yy * s, a * s, b * s, tone[2]);
    for (const [xx, yy] of [
      [-4, -25],
      [-7, -17],
      [1, -20],
      [-3, -14],
    ])
      rect(x + xx * s, y + yy * s, 3 * s, s, tone[3]);
  }
  function tank(x, y, r, h, c = "silver") {
    const colors = {
      silver: ["#a9b6b0", "#cbd0bd", "#e1deca", "#899b95", "#798c86"],
      blue: ["#78999b", "#9cb5ad", "#bec9b9", "#64878b", "#5b797d"],
      cream: ["#c4b59a", "#daceb5", "#e8dac0", "#ac9f88", "#928c7c"],
      rust: ["#ac7458", "#c48b68", "#d4a47c", "#91664f", "#795c4a"],
    }[c];
    const metal = material(x - r, y, x + r, y, [
      [0, colors[3]],
      [0.16, colors[1]],
      [0.33, colors[2]],
      [0.55, colors[0]],
      [1, colors[4]],
    ]);
    oval(x + 2, y + 1, r + 2, Math.max(2, r * 0.36), "rgba(54,59,46,.27)");
    oval(x, y, r, Math.max(2, r * 0.3), metal);
    rect(x - r, y - h, 2 * r, h, metal);
    for (let i = 3; i < h; i += Math.max(5, round(h / 3))) {
      let last = [x - r, y - i];
      for (let step = 1; step <= 10; step++) {
        const a = Math.PI - (step * Math.PI) / 10,
          p = [x + r * Math.cos(a), y - i + r * 0.25 * Math.sin(a)];
        line(...last, ...p, colors[3], 0.5);
        last = p;
      }
    }
    oval(x, y - h, r, Math.max(2, r * 0.3), colors[4]);
    oval(x, y - h - 0.6, r - 0.4, Math.max(1, r * 0.24), colors[1]);
    line(x - r + 2, y - h - 2, x - 2, y - h - 3, colors[2]);
    rect(x - 1, y - h - 4, 3, 3, colors[3]);
    if (r > 6) {
      for (const dx of [r - 2, r + 1])
        rect(x + dx, y - h + 1, 1, h - 1, colors[4]);
      for (let z = 2; z < h; z += 4) rect(x + r - 2, y - z, 4, 1, colors[4]);
    }
  }
  function pipe(points, width = 3, color = "#859b95", shine = "#bac7b8") {
    for (let j = 1; j < points.length; j++) {
      line(...points[j - 1], ...points[j], "#687d76", width + 1);
      line(...points[j - 1], ...points[j], color, width);
    }
    for (let j = 1; j < points.length; j++)
      line(...points[j - 1], ...points[j], shine);
    for (const [x, y] of points.slice(1, -1))
      rect(x - 1, y - 1, width + 2, 2, color);
  }
  function crates(x, y, n = 1, blue = false) {
    for (let i = 0; i < n; i++) {
      const xx = x + (i % 2) * 6,
        yy = y - (i % 2) * 3 - Math.floor(i / 2) * 5;
      block(
        xx,
        yy,
        6,
        6,
        5,
        blue ? "#8aa599" : "#c3a071",
        blue ? "#6e9288" : "#ae8458",
        blue ? "#5e8078" : "#8b6c4d",
      );
      line(xx - 5, yy - 6, xx - 1, yy - 2, blue ? "#9cb5a6" : "#dbc092");
      line(xx - 5, yy - 3, xx - 1, yy - 7, blue ? "#9cb5a6" : "#d1ae7f");
    }
  }
  function chimney(x, y, r, h, banded = false) {
    rect(x - r, y - h, r * 2, h, banded ? "#b57d62" : "#a97b65");
    rect(x - r, y - h, 2, h, banded ? "#cb9373" : "#bd8c71");
    rect(x + r - 2, y - h, 2, h, banded ? "#99674f" : "#8e6656");
    for (let z = 3; z < h; z += 5)
      rect(x - r, y - z, r * 2, 1, banded ? "#ae785b" : "#946c59");
    if (banded)
      for (let z = h - 8; z > 2; z -= 15) {
        rect(x - r, y - z, r * 2, 5, "#d7c8a8");
        rect(x + r - 2, y - z, 2, 5, "#b7ad97");
      }
    rect(x - r - 1, y - h - 1, r * 2 + 2, 3, "#8a7766");
    oval(x, y - h - 1, r + 1, 1.6, "#b3a593");
    rect(x - r + 1, y - h - 1, r * 2 - 2, 1, "#6b665c");
  }
  const styles = {
    brick: {
      wall: "#b47b62",
      side: "#9f6c57",
      joint: "#cc9273",
      shade: "#936650",
      trim: "#d5c6a6",
      roof: "#7b8c86",
      cap: "#a7b3a3",
    },
    red: {
      wall: "#b87458",
      side: "#996048",
      joint: "#cb8b6b",
      shade: "#945d48",
      trim: "#d6b98e",
      roof: "#937962",
      cap: "#b49a78",
    },
    cream: {
      wall: "#d1c7a8",
      side: "#b8b69c",
      joint: "#ded6b7",
      shade: "#afb29a",
      trim: "#e7dbb8",
      roof: "#739295",
      cap: "#adc1b5",
    },
    teal: {
      wall: "#8eabab",
      side: "#789694",
      joint: "#a6b9af",
      shade: "#78948e",
      trim: "#d2cfad",
      roof: "#688583",
      cap: "#a1b3a2",
    },
    timber: {
      wall: "#b7a17c",
      side: "#9c8b6c",
      joint: "#cbbb92",
      shade: "#9d896b",
      trim: "#dccbaa",
      roof: "#74877d",
      cap: "#b3bd9f",
    },
  };
  function building(x, y, a, b, h, style, options = {}) {
    const p = styles[style],
      lx = x - a,
      ly = y - a / 2;
    const at = (u, z, right = false) =>
      right
        ? [x + b * u, y - (b * u) / 2 - z]
        : [lx + a * u, ly + (a * u) / 2 - z];
    function panel(u, v, z, t, color, right) {
      poly(
        [at(u, z, right), at(v, z, right), at(v, t, right), at(u, t, right)],
        color,
      );
    }
    function beam(u, z, v, t, color, right, w = 1) {
      line(...at(u, z, right), ...at(v, t, right), color, w);
    }
    const cast = h * .32;
    poly([[x-a,y-a/2], [x+b,y-b/2], [x+b+cast,y-b/2+cast*.48],
      [x+cast,y+cast*.48], [x,y+.5]], "rgba(41,49,39,.24)");
    const lightWall = material(x, y-h, x, y, [[0,p.wall],[.76,p.wall],[1,p.shade]]);
    const shadeWall = material(x, y-h, x+b, y, [[0,p.side],[1,p.shade]]);
    block(x, y, a, b, h, p.roof, lightWall, shadeWall);
    for (const side of [false, true]) {
      const span = side ? b : a,
        base = side ? p.shade : p.joint;
      beam(0, 1, 1, 1, "#8b8f7a", side, 2);
      beam(0, 3, 1, 3, p.trim, side);
      for (let z = 5; z < h - 1; z += 3) {
        for (let i = (Math.floor(z / 3) % 2) * 3; i < span - 1; i += 6) {
          if (rng() > 0.29)
            beam(
              i / span,
              z,
              Math.min((i + 2 + rng() * 2) / span, 0.99),
              z,
              base,
              side,
            );
        }
      }
      const doors = options.door && !side;
      const rows =
        options.windows === false ? 0 : Math.max(1, Math.floor((h - 3) / 10));
      const cols = Math.max(2, Math.floor(span / 8));
      for (let row = 0; row < rows; row++) {
        const z = h - 8 - 10 * row;
        if (z < 3) continue;
        for (let j = 0; j < cols; j++) {
          if (doors && z < 12 && j > 0 && j < cols - 1) continue;
          const u = (j + 0.15) / cols,
            v = (j + 0.85) / cols;
          panel(u, v, z - 1, z + 5, p.trim, side);
          panel(
            u + 0.013,
            v - 0.013,
            z,
            z + 4,
            side ? "#4c6562" : "#506e6b",
            side,
          );
          if (options.arch)
            beam(u + 0.035, z + 5, v - 0.035, z + 5, p.trim, side);
          panel(
            u + 0.024,
            u + (v - u) * 0.45,
            z + 2,
            z + 4,
            side ? "#76918a" : "#92b0a6",
            side,
          );
          beam((u + v) / 2, z, (u + v) / 2, z + 4, p.roof, side);
          beam(u, z + 2, v, z + 2, p.roof, side);
        }
      }
      beam(0, h - 2, 1, h - 2, p.trim, side, 2);
      beam(0, 2, 0, h - 2, p.trim, side);
    }
    if (options.door) {
      panel(0.26, 0.72, 2, options.oven ? 11 : 12, p.trim, false);
      panel(0.29, 0.69, 2, 10, options.oven ? "#814e3e" : "#5a716c", false);
      if (options.oven) {
        panel(0.34, 0.64, 3, 7, "#675747", false);
        beam(0.36, 3, 0.62, 3, "#96806a", false);
      } else
        for (let z = 4; z < 10; z += 2) beam(0.3, z, 0.69, z, "#7d9185", false);
    }
    const roofY = y - h;
    if (options.roof === "saw") {
      const teeth = options.big ? 4 : 3,
        rise = options.big ? 6 : 5;
      for (let k = teeth - 1; k >= 0; k--) {
        const offset = (k * b) / teeth,
          x0 = x + offset,
          y0 = roofY - offset / 2,
          step = b / teeth;
        poly(
          [
            [x0 - a, y0 - a / 2],
            [x0, y0],
            [x0 + step, y0 - step / 2 - rise],
            [x0 - a + step, y0 - a / 2 - step / 2 - rise],
          ],
          p.roof,
        );
        for (let l = 4; l < a; l += 6)
          line(
            x0 - l,
            y0 - l / 2,
            x0 - l + step,
            y0 - l / 2 - step / 2 - rise,
            "#91a198",
          );
        line(
          x0 - a + step,
          y0 - a / 2 - step / 2 - rise,
          x0 + step,
          y0 - step / 2 - rise,
          p.cap,
        );
        poly(
          [
            [x0, y0],
            [x0 + step, y0 - step / 2],
            [x0 + step, y0 - step / 2 - rise],
          ],
          "#637c78",
        );
        line(
          x0 + step - 2,
          y0 - step / 2 - 2,
          x0 + step - 2,
          y0 - step / 2 - rise + 1,
          "#a2b8ad",
        );
      }
    } else if (options.roof === "gable") {
      const peak = [x - a / 2, roofY - a / 4 - (options.peak || 8)],
        end = [peak[0] + b, peak[1] - b / 2];
      const l = [lx - 2, ly - h],
        f = [x + 2, roofY],
        rr = [x + b + 2, roofY - b / 2];
      poly([l, [l[0] + b, l[1] - b / 2], end, peak], p.cap);
      poly([peak, end, rr, f], p.roof);
      for (let i = 3; i < b; i += 4)
        line(peak[0] + i, peak[1] - i / 2, f[0] + i, f[1] - i / 2, p.cap);
      poly([l, peak, f], p.wall);
      line(...l, ...peak, p.trim, 2);
      line(...peak, ...f, p.trim, 2);
      line(...peak, ...end, p.cap, 2);
      line(...f, ...rr, p.shade, 2);
    } else {
      block(x, roofY, a, b, 2, p.roof, p.trim, p.cap);
      line(lx, ly - h - 2, lx + b, ly - h - b / 2 - 2, p.cap);
      line(x + b, roofY - b / 2 - 2, lx + b, ly - h - b / 2 - 2, p.cap);
      for (let i = 4; i < a; i += 7)
        line(
          x - i,
          roofY - 2 - i / 2,
          x - i + b,
          roofY - 2 - i / 2 - b / 2,
          p.cap,
        );
    }
  }
  function railLineY(x, track = 0) {
    return 289 - x * 0.225 + track * 12;
  }
  function rails(r) {
    const p = palette[r];
    for (const track of [0, 1]) {
      for (let x = -OX; x < W - OX; x++) {
        const y = railLineY(x, track);
        rect(x, y - 6, 1, 12, p.ballast);
        for (let i = 0; i < 3; i++)
          rect(
            x,
            y - 5 + rng() * 10,
            1,
            1,
            pick(["#a9aa94", "#919382", "#a1a28e"]),
          );
      }
      for (let x = -OX; x < W - OX; x += 4) {
        const y = railLineY(x, track);
        line(x - 2, y - 4, x + 2, y + 4, "#776e5e", 2);
        line(x - 2, y - 4, x + 1, y + 3, "#99886d");
      }
      for (const y of [-2.5, 2.5]) {
        line(
          -OX,
          railLineY(-OX, track) + y,
          W - OX,
          railLineY(W - OX, track) + y,
          "#66746b",
          2,
        );
        line(
          -OX,
          railLineY(-OX, track) + y,
          W - OX,
          railLineY(W - OX, track) + y,
          "#b7beb0",
        );
      }
    }
  }
  function signal(x, side = 1) {
    const y = railLineY(x, side > 0 ? 1 : 0) + side * 8;
    block(x + 1, y, 2, 2, 2, "#b2b6a4", "#8c9787", "#7c887c");
    rect(x, y - 19, 2, 18, "#63776d");
    rect(x, y - 16, 1, 14, "#9fab99");
    rect(x - 2, y - 23, 5, 9, "#54675e");
    rect(x - 1, y - 22, 3, 2, side > 0 ? "#ac5c4d" : "#85aa72");
    rect(x - 1, y - 18, 3, 2, side > 0 ? "#809d71" : "#a3594b");
  }
  function lamp(x, y) {
    rect(x, y - 14, 1, 14, "#63776a");
    line(x, y - 14, x + 4, y - 16, "#66796c");
    rect(x + 3, y - 16, 4, 2, "#9ea28a");
    rect(x + 4, y - 14, 2, 1, "#e8dcaa");
  }
  function gate(x, y, n = 13) {
    for (let d = 0; d < n; d += 3)
      line(x + d, y - d / 2 - 2, x + d + 2, y - d / 2 - 5, "#9ca592");
    line(x, y - 5, x + n, y - n / 2 - 5, "#bec3ab");
    rect(x, y - 7, 2, 8, "#84917e");
    rect(x + n, y - n / 2 - 7, 2, 8, "#84917e");
  }
  function waterTower(x, y, h = 24, s = 1) {
    for (const dx of [-7, -2, 6]) {
      rect(x + dx * s, y - h, 2 * s, h, "#7b7e66");
    }
    for (let z = 3; z < h - 4; z += 8) {
      line(x - 7 * s, y - z, x + 6 * s, y - z - 7, "#7e856e");
      line(x + 6 * s, y - z, x - 7 * s, y - z - 7, "#a09d7b");
    }
    tank(x, y - h, 9 * s, 10 * s, "rust");
    poly(
      [
        [x - 10 * s, y - h - 10 * s],
        [x, y - h - 16 * s],
        [x + 10 * s, y - h - 10 * s],
      ],
      "#82958a",
    );
    rect(x, y - h - 18 * s, 2, 3, "#6b8278");
  }
  function crane(x, y, size = 1, c = "#b69a61") {
    const p = (a, b) => [x + a * size, y + b * size],
      l = (a, b, d, e, col, w) => line(...p(a, b), ...p(d, e), col, w || 1);
    block(x, y, 9 * size, 11 * size, 3 * size, "#a5a697", "#979d8c", "#858f82");
    l(-6, -2, -3, -27, "#7f8169", 2);
    l(6, -2, 3, -27, "#7f8169", 2);
    for (let z = 4; z < 25; z += 6) {
      l(-5, -z, 4, -z - 5, c, 2);
      l(5, -z, -4, -z - 5, "#92906b");
    }
    block(
      x + 1,
      y - 26 * size,
      6 * size,
      7 * size,
      5 * size,
      "#c6b377",
      c,
      "#9f8d61",
    );
    rect(x - 3 * size, y - 33 * size, 3 * size, 3 * size, "#657e77");
    l(-8, -30, 24, -49, c, 3);
    l(-8, -34, 24, -49, "#d0bb80", 2);
    for (let i = -5; i < 20; i += 5)
      l(i, -32 - (i + 8) * 0.53, i + 4, -32 - (i + 8) * 0.53, "#938561");
    l(23, -48, 23, -22, "#687d73");
    l(23, -22, 21, -20, "#718276", 2);
    l(-7, -30, -10, -24, "#958966");
    block(
      x - 8 * size,
      y - 24 * size,
      5 * size,
      4 * size,
      4 * size,
      "#9ba79a",
      "#929c8f",
      "#7b8c80",
    );
  }
  function harbor(r) {
    const x = 477,
      y = 163;
    // Tied-up freighter with a tide line, stacked containers and a cream wheelhouse.
    poly(
      [
        [x - 15, y - 35],
        [x - 9, y - 42],
        [x + 8, y - 39],
        [x + 21, y - 13],
        [x + 31, y + 26],
        [x + 25, y + 34],
        [x + 12, y + 29],
        [x - 2, y - 1],
      ],
      "#537a7c",
    );
    poly(
      [
        [x - 17, y - 38],
        [x - 9, y - 45],
        [x + 6, y - 41],
        [x + 20, y - 14],
        [x + 29, y + 23],
        [x + 24, y + 30],
        [x + 10, y + 25],
        [x - 4, y - 4],
      ],
      "#956c5b",
    );
    poly(
      [
        [x - 16, y - 39],
        [x - 9, y - 45],
        [x + 5, y - 41],
        [x + 20, y - 13],
        [x + 27, y + 23],
        [x + 23, y + 26],
        [x + 12, y + 22],
        [x - 3, y - 5],
      ],
      "#b0a48b",
    );
    for (let k = 0; k < 5; k++)
      block(
        x - 2 + k * 3,
        y - 20 + k * 8,
        8,
        7,
        5,
        k % 2 ? "#aaba9a" : "#c89470",
        k % 2 ? "#7b9b8f" : "#b78060",
        k % 2 ? "#698c83" : "#91684f",
      );
    building(x + 20, y + 19, 10, 7, 8, "cream", { windows: true });
    chimney(x + 18, y + 8, 2, 8);
    for (let n = 0; n < 6; n++) {
      const yy = 30 + n * 41,
        xx = waterEdge(yy, r) - 6;
      block(xx, yy, 8, 6, 4, "#bcb7a1", "#aaa38c", "#949c8e");
      rect(xx - 2, yy - 5, 2, 4, "#718479");
    }
    crane(435, 90, 0.95);
    crane(440, 173, 1.2);
    crane(397, 287, 1.1);
    for (const [x, y] of [
      [418, 92],
      [425, 99],
      [421, 106],
      [406, 267],
      [416, 272],
    ])
      crates(x, y, 4, true);
  }
  function rowHouses(x, y, n) {
    for (let i = n - 1; i >= 0; i--) {
      const xx = x + i * 14,
        yy = y - i * 7;
      chimney(xx + 5, yy - 9, 2, 18);
      building(
        xx,
        yy,
        15,
        13,
        15 + (i % 2) * 2,
        i % 3 === 0 ? "cream" : "red",
        { roof: "gable", peak: 5 },
      );
    }
  }
  function fringe(r) {
    if (r === 0) {
      for (const [x, y, sz] of [
        [115, 47, 18],
        [155, 28, 25],
        [387, 46, 21],
        [88, 157, 12],
        [430, 269, 18],
        [105, 271, 18],
        [558, 157, 18],
        [-50, 182, 22],
        [520, 18, 22],
        [299, -35, 28],
      ]) {
        const trees = [];
        for (let i = 0; i < sz; i++) {
          const a = rng() * Math.PI * 2,
            d = Math.sqrt(rng()) * 33;
          trees.push([
            x + Math.cos(a) * d,
            y + Math.sin(a) * d * 0.42,
            0.7 + rng() * 0.6,
          ]);
        }
        trees.sort((a, b) => a[1] - b[1]);
        for (const [tx, ty, s] of trees) tree(tx, ty, s, rng() < 0.2);
      }
      for (const [x, y] of [
        [194, 36],
        [453, 139],
        [128, 314],
      ]) {
        lot(x, y, 22, 32, "#bbad76");
        for (let z = 1; z < 22; z += 3)
          line(x - z, y - z / 2 - 2, x - z + 31, y - z / 2 - 17, "#89985e", 2);
      }
      building(103, 104, 23, 17, 13, "timber", { roof: "gable" });
      tank(124, 97, 6, 18, "cream");
      building(451, 78, 26, 23, 13, "red", { roof: "gable" });
      waterTower(464, 84, 15, 0.8);
      building(436, 275, 27, 21, 12, "cream", { roof: "gable" });
    } else if (r === 1) {
      for (const [x, y, n] of [
        [92, 52, 7],
        [177, 28, 7],
        [322, 30, 7],
        [419, 95, 5],
        [447, 153, 5],
        [83, 180, 3],
        [401, 280, 7],
        [-38, 115, 5],
      ])
        rowHouses(x, y, n);
      building(104, 102, 22, 21, 22, "brick", { roof: "saw", arch: true });
      waterTower(130, 87, 20, 0.85);
      building(424, 131, 20, 18, 27, "brick", { arch: true });
      building(419, 118, 8, 8, 35, "cream");
      const cx = 417,
        cy = 79;
      oval(cx, cy, 3, 3, "#d8cfab");
      line(cx, cy, cx + 1, cy - 2, "#62776c");
      line(cx, cy, cx - 2, cy, "#62776c");
      for (const [x, y] of [
        [122, 138],
        [130, 142],
        [388, 58],
        [399, 54],
        [108, 235],
        [402, 254],
        [415, 246],
      ])
        tree(x, y, 0.86);
    } else {
      for (const [x, y, n] of [
        [106, 66, 4],
        [170, 37, 3],
        [309, 31, 4],
        [-32, 161, 4],
      ])
        rowHouses(x, y, n);
      building(105, 108, 30, 28, 13, "teal", { roof: "saw" });
      crates(125, 103, 4);
      building(374, 49, 26, 23, 15, "red", { roof: "gable" });
      tank(392, 52, 6, 14, "blue");
      for (const [x, y] of [
        [141, 51],
        [78, 132],
        [109, 163],
        [429, 217],
        [100, 260],
        [223, 26],
      ])
        tree(x, y, 0.9);
      harbor(r);
    }
    // Bridge girders and stone abutments remain visible across the canal.
    if (r < 2) {
      const y = 247,
        edge = waterEdge(y, r),
        x = edge - 3;
      const length = r ? 47 : 37;
      for (let k = -length; k < 5; k++)
        line(x + k, y - k * 0.5 - 5, x + k + 5, y - k * 0.5 + 4, "#abae99");
      for (const off of [-6, 5]) {
        line(
          x - length,
          y + length * 0.5 + off - 6,
          x + 4,
          y - 2 + off - 6,
          "#738979",
          2,
        );
        for (let k = -length; k < 4; k += 7) {
          line(
            x + k,
            y - k * 0.5 + off,
            x + k + 7,
            y - (k + 7) * 0.5 + off - 6,
            "#8e9d8a",
            2,
          );
          rect(x + k, y - k * 0.5 + off - 6, 1, 7, "#718777");
        }
      }
    }
  }
  function plot(x, y, a, b, r) {
    lot(x, y + 1, a + 3, b + 3, "#9da28b");
    lot(x, y, a + 2, b + 2, r === 2 ? "#bebfb0" : "#c1baa1");
    lot(x, y - 2, a, b, r === 2 ? "#b2b6a8" : "#b4b19a");
    for (let i = 0; i < (a + b) * 1.5; i++) {
      const ax = rng() * a,
        bx = rng() * b;
      rect(
        x - ax + bx,
        y - 2 - (ax + bx) / 2,
        2,
        1,
        pick(["#c3bfa8", "#a8ac99", "#bcb9a4"]),
      );
    }
  }
  const apronColor = {
    mill: "#cfaa72", creamery: "#9ebfbb", bakery: "#c99876",
    packing: "#97ac83", power: "#bdaf78", depot: "#8fa9a5",
  };
  function parcel(name, r, level) {
    const { x, y, a, b } = lots[name];
    plot(x, y, a, b, r);
    if (!level) return;
    // The first band follows the building frontage. Short painted divisions
    // mark the additional load positions available to the expanded plant.
    const curb = apronColor[name];
    line(x - a + 2, y - a / 2 + 1, x - 2, y - 1, curb, 2);
    line(x + 1, y - 1, x + b - 2, y - b / 2, curb, 2);
    const count = Math.min(4, level);
    for (let n = 0; n < count; n++) {
      const xx = x + 9 + n * 5, yy = y - 1 - (xx - x) / 2;
      line(xx, yy, xx + 3, yy + 2, "#ece2c6");
    }
  }
  const serviceStand = (id) => {
    const x = 151 + (id - 1) * 38;
    return [x, railLineY(x) - 15];
  };
  function waitingStand(i) {
    // The receiving road comes around the western end of the loading dock.
    const x = 137 - i * 23;
    return [x, 216 + (137 - x) * 0.49];
  }
  function stagedStand(i) {
    const col = i % 4,
      row = Math.floor(i / 4),
      x = 117 + col * 7.1 - row * 1.55;
    return [x, railLineY(x) - 9.5 - row * 4.6];
  }
  function loadRail(x, y) {
    for (const dx of [-10, 1, 12]) {
      block(
        x + dx,
        y - dx * 0.22,
        1.7,
        1.3,
        2.2,
        "#a9b2a4",
        "#75857d",
        "#647977",
      );
      rect(x + dx - 1.2, y - dx * 0.22 - 3, 2, 1.2, "#d8bd7b");
    }
  }
  function bayFloor(id) {
    const [x, y] = serviceStand(id);
    // A reverse-loading lane, steel dock leveler and roof-mounted bump bar.
    poly(
      [
        [x - 16, y - 9],
        [x - 4, y - 15],
        [x + 14, y - 6],
        [x + 2, y],
      ],
      "#b4b9a5",
    );
    line(x - 15, y - 9, x + 3, y + 0.5, "#d6c995", 1.5);
    line(x - 4, y - 15, x + 14, y - 6, "#d6c995", 1.5);
    for (let i = 0; i < 5; i++) {
      const xx = x - 16 + i * 2.1,
        yy = y - 9.4 - i * 1.05;
      line(xx, yy, xx + 2.1, yy + 1, "#e4c16b", 1.3);
      line(xx + 1.1, yy - 0.45, xx + 2.5, yy + 0.25, "#58635a", 0.65);
    }
    const ax = x - 11,
      ay = y - 9;
    block(ax, ay, 5.5, 8, 1.5, "#94a39b", "#6b807b", "#627775");
    for (let u = 0; u < 4; u++)
      line(
        ax - 4 + u * 2,
        ay - 3 - u * 0.35,
        ax - 2 + u * 2,
        ay - 4.3 - u * 0.35,
        "#c9cbbb",
        0.55,
      );
    rect(ax - 4.5, ay - 11, 1.3, 9.7, "#607975");
    rect(ax + 6.5, ay - 14.5, 1.3, 10.3, "#5e7372");
    block(ax + 0.8, ay - 9, 6, 9, 1.6, "#a5b3a4", "#638079", "#526d6b");
    rect(ax + 0.7, ay - 11, 4, 2.5, "#455953");
    for (let j = 0; j < id; j++)
      rect(ax + 1.2 + j, ay - 10.7, 0.55, 1.45, "#e7d291");
    rect(ax - 4.7, ay - 6.3, 1.6, 1.2, "#e6be61");
    rect(ax + 6.5, ay - 10, 1.6, 1.2, "#daba62");
  }
  function yardPlatform(region, bays) {
    const edge = (x) => railLineY(x) - 5.7,
      left = 80,
      right = 246,
      depth = 21;
    poly(
      [
        [left, edge(left)],
        [right, edge(right)],
        [right, edge(right) - depth],
        [left, edge(left) - depth],
      ],
      ["#abae98", "#9fa9a2", "#a7b2a8"][region],
    );
    line(left, edge(left), right, edge(right), "#73877d", 2);
    line(left, edge(left) - 1.5, right, edge(right) - 1.5, "#d9c385", 1.4);
    for (let x = left + 4; x < right; x += 14) {
      line(x, edge(x) - 3.2, x - 5, edge(x) - 14.2, "#9ba69c", 0.65);
      rect(x, edge(x) - 1.5, 1, 0.8, "#6f7568");
    }
    for (let x = left + 7; x < right; x += 39) loadRail(x, edge(x) - 0.3);
    // Covered order-marshalling pad with empty pallet skids; actual staged
    // cargo is drawn by the per-load pass and clears as the load is handled.
    const pad = [
      [111, 257],
      [144, 249.6],
      [139.5, 234.8],
      [106.5, 242.2],
    ];
    poly(pad, "#a6ae9b");
    line(...pad[0], ...pad[1], "#d7c69c", 0.8);
    line(...pad[2], ...pad[3], "#d7c69c", 0.8);
    for (let i = 0; i < 12; i++) {
      const [px, py] = stagedStand(i);
      line(px - 3, py, px + 0.6, py + 1.5, "#768578", 0.75);
      line(px, py - 1.3, px + 3.7, py + 0.3, "#d5c7a3", 0.8);
    }
    for (let i = 1; i <= bays; i++) bayFloor(i);
    const hx = 100,
      hy = edge(100) - 6;
    if (region === 0) {
      // The grain sampler and its auger feed are stationary hardware.
      tank(hx, hy, 4.4, 13, "silver");
      tank(hx + 10, hy - 2, 4.8, 16, "silver");
      pipe(
        [
          [hx, hy - 15],
          [hx + 8, hy - 18],
          [hx + 21, hy - 12],
        ],
        1.9,
      );
      for (let n = 0; n < 4; n++)
        line(
          hx + 8,
          hy - 5 - n * 2.4,
          hx + 10,
          hy - 5 - n * 2.4,
          "#dde0c9",
          0.55,
        );
    } else if (region === 1) {
      building(hx + 8, hy - 3, 12, 10, 8, "brick", { roof: "saw", door: true });
      pipe(
        [
          [hx + 13, hy - 10],
          [hx + 21, hy - 14],
          [hx + 25, hy - 12],
        ],
        1.8,
      );
    } else {
      crane(hx + 7, hy - 1, 0.64);
      block(hx + 16, hy - 1, 3.5, 3, 3, "#a2b1a6", "#738e88", "#657f7d");
    }
    // Queue stop light, zebra crossing and physical walkways.
    for (let i = 0; i < 4; i++)
      line(128 + i * 2.1, 217 - i, 131 + i * 2.1, 219 - i, "#d7d1af", 1.1);
    rect(139, 210, 1.5, 6, "#6b8176");
    rect(138, 207, 3.5, 4.5, "#465951");
  }
  function freightPlatform(r, capacity) {
    const left = 111, right = 234;
    const edge = (x) => railLineY(x) - 6;
    function slab(i, end, depth, tone) {
      poly([[i, edge(i)], [end, edge(end)], [end, edge(end) - depth],
        [i, edge(i) - depth]], tone);
    }
    slab(left, right, 11, ["#bdb39a", "#a4a79a", "#a6b3ad"][r]);
    line(left, edge(left), right, edge(right), "#79897d", 2);
    line(left, edge(left) - 2, right, edge(right) - 2, "#e7cf8f", 2);
    for (let x = left + 8; x < right; x += 15) {
      line(x, edge(x) - 3, x - 3, edge(x) - 10, "#949b8e");
    }
    if (!capacity) return;
    // The railhead stages grain sacks, the town uses shuttered pallet bays,
    // and the port handles standardized containers along a bonded quay.
    if (r === 0) {
      for (let i = 0; i < 3; i++) {
        const x = 121 + i * 7, y = edge(x) - 7;
        block(x, y, 5, 4, 1, "#b99a64", "#8f7955", "#947d59");
        for (let z = 0; z < 2; z++) {
          oval(x - 1 + z * 2, y - 3 - z * 2, 4, 2, "#ad9980");
          rect(x - 3 + z * 2, y - 4 - z * 2, 4, 1, "#d5bd90");
        }
      }
    } else if (r === 1) {
      building(135, edge(135) - 7, 14, 11, 7, "brick", { roof: "saw", door: true });
      crates(149, edge(149) - 7, 2);
    } else {
      for (let i = 0; i < 3; i++) container(120 + i * 12, edge(120 + i * 12) - 5, i);
    }
    // Truck stands are off the road, with a forward exit into the apron.
    const colors = ["#b9ab8c", "#b0b2a1", "#acb7ac"];
    for (let i = 0; i < Math.min(4, capacity); i++) {
      const [x, y] = truckStand(i);
      lot(x + 4, y + 3, 12, 12, colors[r]);
      line(x - 8, y - 3, x + 3, y + 3, "#e1d6b9");
      line(x + 4, y + 3, x + 12, y - 1, "#e1d6b9");
    }
    gate(211, 235, 8);
  }
  function vacant(x, y, a, b, r, key) {
    const ground = r === 2 ? "#afb4a5" : "#acae91";
    lot(x, y, a - 3, b - 3, ground);
    const corners = [
      [x, y - 2],
      [x - a + 2, y - a / 2 - 1],
      [x - a + b, y - (a + b) / 2],
      [x + b - 2, y - b / 2 - 1],
    ];
    for (let j = 0; j < 4; j++) {
      const aa = corners[j],
        bb = corners[(j + 1) % 4],
        steps = Math.ceil(Math.hypot(aa[0] - bb[0], aa[1] - bb[1]) / 6);
      for (let k = 0; k < steps; k++) {
        line(
          ...mix(aa, bb, k / steps),
          ...mix(aa, bb, (k + 0.58) / steps),
          "#ddd2a7",
        );
      }
      rect(aa[0] - 1, aa[1] - 5, 2, 5, "#a68d62");
      rect(aa[0] - 1, aa[1] - 5, 2, 1, "#e4c98f");
    }
    for (let z = 0; z < 11; z++) {
      const a1 = rng() * a * 0.78 + 2,
        b1 = rng() * b * 0.78 + 2,
        xx = x - a1 + b1,
        yy = y - (a1 + b1) / 2 - 1;
      line(xx, yy, xx + 1, yy - 3, "#8e9b70");
      rect(xx - 2, yy - 2, 2, 1, "#a7af7f");
    }
    // Survey stakes, small stockpiles and pipe bundles mark the construction lots.
    const xx = x - a / 2 + 3,
      yy = y - a / 4 - 1;
    for (let z = 0; z < 3; z++)
      block(xx + z * 2, yy - z, 8, 3, 1, "#c0ad82", "#9f8967", "#9a8968");
    if (key === "creamery") {
      for (let z = 0; z < 3; z++)
        pipe(
          [
            [x + 15, y - 15 - z * 2],
            [x + 22, y - 19 - z * 2],
          ],
          2,
          "#9ca99b",
          "#bbc4b1",
        );
    } else crates(x + b / 2, y - b / 4 - 2, 1);
  }
  function mill(x, y, l) {
    if (l >= 3) building(x - 13, y - 20, 21, 17, 27, "teal", { roof: "saw" });
    tank(x + 17, y - 22, 6, 25 + (l - 1) * 4, "cream");
    tank(x + 28, y - 22, 6, 24 + (l - 1) * 4, "cream");
    if (l >= 2) tank(x + 38, y - 21, 6, 26, "silver");
    const h = 23 + Math.min(l - 1, 2) * 4;
    building(x, y, 32, 26, h, "brick", {
      roof: "saw",
      door: true,
      arch: true,
      big: l >= 3,
    });
    // Elevator house, headhouse and enclosed conveyor run above the bin battery.
    block(x + 10, y - 15, 8, 9, h + 9, "#93a69a", "#c5b895", "#adac90");
    pipe(
      [
        [x + 11, y - 17 - h - 6],
        [x + 22, y - 23 - h - 6],
        [x + 22, y - 23 - h],
      ],
      2,
      "#95a899",
      "#b0bbaa",
    );
    for (let z = 3; z < h + 9; z += 5) rect(x + 7, y - 16 - z, 2, 2, "#718a80");
    if (l >= 2) {
      crates(x + 25, y - 9, 4);
      block(x - 23, y - 12 - h, 5, 7, 4, "#a9b5a5", "#83988d", "#748c82");
    }
    if (l >= 3) {
      pipe(
        [
          [x - 21, y - 28],
          [x - 25, y - 29],
          [x - 25, y - 40],
          [x - 12, y - 47],
        ],
        3,
      );
      waterTower(x + 38, y - 13, 14, 0.65);
    }
    crates(x - 30, y - 10, 3);
    lamp(x + 25, y - 8);
  }
  function creamery(x, y, l) {
    const h = 16 + Math.min(l - 1, 2) * 3;
    if (l >= 2) tank(x + 4, y - 23, 8, 23, "blue");
    tank(x + 15, y - 19, 7, 16 + l * 2, "silver");
    tank(x + 26, y - 16, 6, 16 + l, "silver");
    building(x - 3, y, 25, 21, h, "cream", {
      roof: "gable",
      door: true,
      peak: 7,
    });
    block(x - 14, y - h - 14, 6, 7, 3, "#bac9bc", "#8da79d", "#849e95");
    pipe(
      [
        [x + 11, y - 18],
        [x + 10, y - 23],
        [x + 26, y - 31],
        [x + 26, y - 19],
      ],
      2,
    );
    if (l >= 2) {
      tank(x + 21, y - 4, 5, 11, "blue");
      pipe(
        [
          [x + 16, y - 8],
          [x + 12, y - 9],
          [x + 12, y - 17],
        ],
        2,
      );
    }
    if (l >= 3) {
      tank(x - 26, y - 16, 6, 22, "silver");
      crane(x + 30, y - 6, 0.5);
      crates(x - 15, y - 2, 2, true);
    }
    for (const d of [0, 4, 8]) {
      rect(x + 3 + d, y - 1 - d / 2, 3, 4, "#8fa499");
      rect(x + 3 + d, y - 2 - d / 2, 3, 1, "#d1d5bd");
    }
  }
  function bakery(x, y, l) {
    const h = 17 + Math.min(l - 1, 2) * 3;
    chimney(x + 11, y - 23, 3, 25 + l * 3);
    if (l >= 2) chimney(x + 22, y - 18, 3, 29);
    if (l >= 3) building(x + 6, y - 19, 19, 17, 20, "red", { roof: "saw" });
    building(x, y, 28, 23, h, "red", {
      roof: "gable",
      door: true,
      oven: true,
      arch: true,
      peak: 9,
    });
    const xx = x + 18,
      yy = y - 4;
    block(xx, yy, 9, 8, 6, "#c19770", "#ac7555", "#996c54");
    oval(xx - 2, yy - 6, 7, 4, "#c4916d");
    rect(xx - 4, yy - 5, 4, 5, "#7b5e4d");
    rect(xx - 3, yy - 3, 2, 2, "#675747");
    if (l >= 2) {
      tank(x - 25, y - 12, 5, 14, "cream");
      crates(x + 25, y - 11, 3);
    }
    if (l >= 3) {
      pipe(
        [
          [x - 17, y - 24],
          [x - 16, y - 29],
          [x + 4, y - 39],
        ],
        2,
      );
      crates(x - 8, y + 1, 3);
    }
    crates(x - 24, y - 7, 2);
  }
  function power(x, y, l) {
    const h = 14 + Math.min(l - 1, 2) * 3;
    chimney(x + 11, y - 22, 4, 31 + Math.min(l - 1, 2) * 5, true);
    chimney(x + 23, y - 21, 3, 25 + l * 2, true);
    if (l >= 3) chimney(x + 30, y - 17, 3, 31, true);
    building(x, y, 28, 23, h, "teal", { roof: "gable", door: true, peak: 7 });
    tank(x + 21, y - 7, 5, 10, "rust");
    pipe(
      [
        [x - 18, y - 13],
        [x - 18, y - 23],
        [x - 12, y - 26],
        [x - 12, y - 30],
      ],
      3,
    );
    if (l >= 2) {
      tank(x - 23, y - 13, 6, 18, "blue");
      pipe(
        [
          [x - 21, y - 8],
          [x - 26, y - 12],
          [x - 26, y - 19],
        ],
        2,
      );
    }
    if (l >= 3) {
      building(x + 12, y + 2, 10, 8, 7, "cream", { windows: false });
    }
    for (const d of [0, 5, 10]) {
      rect(x - 2 + d, y + 2 - d / 2 - 8, 2, 7, "#82988b");
      oval(x - 2 + d, y - 7 - d / 2, 2, 1, "#c3c7ab");
    }
  }
  function depot(x, y, l, liveYard = false) {
    if (l >= 2) building(x - 8, y - 17, 18, 14, 13, "brick", { roof: "gable" });
    block(x + 3, y + 4, 31, 35, 3, "#aaa99a", "#949480", "#859080");
    building(x, y, 26, 23, 14 + Math.min(l - 1, 2) * 3, "timber", {
      roof: "gable",
      door: true,
      peak: 7,
    });
    for (const d of [0, 13, 25]) {
      rect(x - 25 + d, y - 12 + d / 2 - 10, 2, 11, "#7a806c");
    }
    poly(
      [
        [x - 30, y - 24],
        [x - 24, y - 29],
        [x + 3, y - 16],
        [x - 3, y - 11],
      ],
      "#6d8a84",
    );
    line(x - 30, y - 24, x - 3, y - 11, "#b5bba2", 2);
    if(!liveYard){
      crates(x + 12, y - 1, 3);
      crates(x + 18, y - 5, 2, true);
    }else{
      block(x+12,y-1,5,4.5,1.3,"#95a29a","#6f817d","#5d7270");
      rect(x+14,y-8,1,6,"#788e86");rect(x+13.1,y-9.5,4,2,"#657c76");
      rect(x+13.6,y-9.1,2.8,1,"#c2c9aa");
    }
    if (l >= 2) {
      crane(x + 27, y - 9, 0.68);
      if(!liveYard)crates(x - 29, y - 11, 4);
    }
    if (l >= 3) {
      waterTower(x - 25, y - 19, 17, 0.76);
      if(!liveYard)crates(x + 29, y - 3, 4, true);
    }
    lamp(x + 22, y + 1);
  }
  function packing(x, y, l) {
    if (l >= 2) building(x + 5, y - 15, 21, 20, 16, "teal", { roof: "saw" });
    building(x, y, 30, 24, 16 + Math.min(l - 1, 2) * 3, "brick", {
      roof: "saw",
      door: true,
      big: l >= 3,
    });
    const xx = x - 8,
      yy = y + 2;
    for (let k = 0; k < 4; k++) {
      rect(xx - 13 + k * 4, yy - k * 2, 2, 4, "#708679");
    }
    block(xx - 7, yy + 1, 5, 16, 3, "#748a80", "#96a899", "#7f9183");
    for (let k = 1; k < 16; k += 3)
      line(xx - 12 + k, yy - 4 - k / 2, xx - 7 + k, yy - 2 - k / 2, "#b7bfaa");
    if (l >= 2) {
      tank(x + 21, y - 10, 5, 13, "blue");
      crates(x + 18, y - 1, 4);
    }
    if (l >= 3) {
      crane(x + 26, y - 7, 0.62);
      block(x - 16, y - 37, 6, 7, 4, "#b3c0ad", "#8fa99b", "#819b8e");
    }
    crates(x - 29, y - 10, 3, true);
  }
  const plants = { mill, creamery, bakery, power, depot, packing };
  function container(x, y, c) {
    const schemes = [
      ["#ba886a", "#a47257", "#91654e", "#d3aa87"],
      ["#81a099", "#698f87", "#587d79", "#a4b8a8"],
      ["#b7a16c", "#a49061", "#8c825c", "#cfbc85"],
    ];
    const [top, front, side, seam] = schemes[c % 3];
    block(x, y, 11, 7, 6, top, front, side);
    for (let u = 2; u < 11; u += 3)
      line(x - u, y - u / 2 - 5, x - u, y - u / 2 - 1, seam);
    line(x + 1, y - 1, x + 7, y - 4, side);
    rect(x + 3, y - 6, 1, 4, seam);
  }
  function goodsYard(x, y) {
    plot(x, y, 22, 19, 1);
    container(x - 4, y - 14, 1);
    container(x + 5, y - 12, 0);
    container(x + 1, y - 7, 1);
    container(x + 2, y - 13, 2);
    crates(x - 13, y - 8, 3);
    crates(x + 11, y - 7, 2, true);
    gate(x - 2, y + 2, 16);
    lamp(x + 12, y - 5);
  }
  function viaduct(r) {
    const center = r === 2 ? waterEdge(190, r) : waterEdge(276, r) - 15;
    const start = r === 2 ? center - 7 : center - 22,
      end = r === 2 ? W - OX : center + 25;
    // Open trusses, concrete piers and stone abutments at the water crossing.
    for (const off of [-6, 18]) {
      for (let x = start; x < end; x += 15) {
        const e = Math.min(x + 15, end),
          yy = railLineY(x) + off,
          ey = railLineY(e) + off;
        poly(
          [
            [x, yy],
            [e, ey],
            [e, ey + 3],
            [x, yy + 3],
          ],
          "#7f9084",
        );
        line(x, yy - 1, e, ey - 1, "#9faaa0", 2);
        line(x, yy - 8, e, ey - 8, "#849a8c", 2);
        line(x, yy - 7, e, ey, "#919e8f", 2);
        line(x, yy, e, ey - 7, "#829788");
        rect(x, yy - 8, 2, 9, "#758a7c");
        if ((x - start) % 30 === 0 && off > 0)
          block(x + 3, yy + 7, 4, 5, 7, "#b5b5a3", "#9a9f8e", "#839689");
      }
    }
  }
  function substation(x, y) {
    lot(x, y, 14, 12, "#a4a995");
    for (const d of [0, 5, 10]) {
      block(x - 3 + d, y - 4 - d / 2, 5, 3, 4, "#a6b4a1", "#899b8d", "#758f81");
      for (const n of [-1, 1]) {
        rect(x - 5 + d + n, y - 11 - d / 2, 1, 4, "#6c8279");
        rect(x - 6 + d + n, y - 11 - d / 2, 3, 1, "#b4bfa9");
      }
    }
    gate(x - 11, y - 6, 9);
    gate(x + 1, y, 9);
  }
  function furnishings(r) {
    // A working district has permanent yards, substations and inherited architecture
    // even before the player develops the reserved factory parcels.
    viaduct(r);
    if (r === 0) {
      waterTower(135, 115, 24, 0.95);
      crates(145, 119, 3);
      building(391, 107, 16, 13, 9, "timber", { roof: "gable", peak: 5 });
      container(400, 108, 2);
      for (const [xx, yy, ss] of [
        [230, 58, 0.86],
        [237, 57, 0.75],
        [299, 46, 0.92],
        [128, 147, 0.7],
        [255, 243, 0.8],
        [251, 247, 0.72],
        [417, 174, 0.65],
      ])
        tree(xx, yy, ss, true);
      for (const [xx, yy] of [
        [98, 198],
        [290, 248],
        [403, 139],
      ]) {
        lot(xx, yy, 9, 15, "#a6b17d");
        for (let k = 0; k < 8; k++) {
          const x = xx + (rng() - 0.5) * 12,
            y = yy - rng() * 7;
          rect(x, y, 1, 2, "#849962");
          rect(x, y - 1, 2, 1, "#d6cb8e");
        }
      }
    } else if (r === 1) {
      goodsYard(384, 102);
      building(148, 87, 15, 14, 20, "red", { arch: true });
      block(145, 65, 5, 5, 3, "#a6af9e", "#83988a", "#768d81");
      tank(112, 164, 9, 17, "blue");
      tank(127, 162, 7, 14, "cream");
      building(282, 267, 22, 19, 22, "brick", { roof: "saw" });
      waterTower(314, 254, 23, 1);
      for (const [xx, yy] of [
        [231, 57],
        [240, 53],
        [399, 137],
        [409, 135],
      ])
        tree(xx, yy, 0.8);
    } else {
      goodsYard(383, 101);
      goodsYard(158, 75);
      goodsYard(276, 251);
      tank(116, 157, 8, 16, "cream");
      tank(129, 155, 6, 13, "rust");
      crane(414, 216, 0.77);
      // The passenger-barge road sits on a raised timber pier outside the wharf.
      for (let x = 447; x < 543; x += 8) {
        const yy = 64 + (x - 448) * 0.5;
        rect(x, yy + 2, 2, 7, "#71897e");
        line(x - 1, yy + 3, x + 7, yy + 7, "#909e8a", 2);
      }
    }
    substation(298, 83);
    gate(258, 97, 14);
    const tower = [431, 151];
    waterTower(tower[0], tower[1], 21, 0.88);
    for (const [xx, yy] of [
      [229, 157],
      [312, 172],
      [140, 189],
      [322, 251],
    ]) {
      for (let i = 0; i < 4; i++) {
        const x = xx + i * 3,
          y = yy - i * 0.8;
        oval(x, y, 2.2, 1.5, "#849d72");
        rect(x - 1, y - 2, 2, 1, "#a5b780");
      }
    }
    for (const [xx, yy] of [
      [250, 162],
      [389, 190],
      [192, 180],
    ]) {
      rect(xx, yy - 6, 2, 6, "#847c64");
      poly(
        [
          [xx - 2, yy - 8],
          [xx + 3, yy - 9],
          [xx + 3, yy - 6],
          [xx - 2, yy - 5],
        ],
        "#bcaa78",
      );
    }
  }
  function scene(r, levels, yardBays) {
    const key = [r, names.map((n) => levels[n]).join(","), yardBays].join(":");
    if (caches.has(key)) return caches.get(key);
    const c = surface();
    use(c);
    rng = seed(732055 + r * 77123);
    terrain(r);
    roads(r);
    rails(r);
    fringe(r);
    furnishings(r);
    for (const name of names) parcel(name, r, levels[name]);
    if (yardBays === null) freightPlatform(r, levels.depot);
    else if (levels.depot) yardPlatform(r, yardBays);
    // Steel communication poles, a small lineside office and loading platforms
    // keep a greenfield depot visibly connected to the surrounding settlement.
    building(115, 223, 12, 10, 9, "cream", { roof: "gable", peak: 4 });
    for (const [x, y] of [
      [140, 219],
      [214, 237],
      [385, 218],
      [406, 208],
    ])
      lamp(x, y);
    for (const [x, y] of [
      [108, 130],
      [234, 117],
      [299, 172],
      [409, 160],
    ])
      gate(x, y);
    for (const x of [110, 310, 455]) signal(x, x === 310 ? -1 : 1);
    const ordered = [...names].sort((a, b) => lots[a].y - lots[b].y);
    for (const k of ordered) {
      const { x, y, a, b } = lots[k];
      if (levels[k]) {
        plants[k](x, y, Math.min(4, levels[k]), yardBays !== null && k === "depot");
        enamelSign(k, x, y);
      } else vacant(x, y, a, b, r, k);
    }
    for (const [x, y] of [
      [120, 175],
      [309, 98],
      [291, 210],
      [216, 156],
      [389, 213],
    ])
      lamp(x, y);
    if (caches.size >= 4) caches.delete(caches.keys().next().value);
    caches.set(key, c);
    return c;
  }
  const cachedRoutes = new Map();
  function route(from, to) {
    if (!roadNetwork.has(from) || !roadNetwork.has(to) || from === to) return [];
    const key = from + ":" + to;
    if (cachedRoutes.has(key)) return cachedRoutes.get(key);
    const distances = new Map([[from, 0]]), previous = new Map();
    const pending = new Set(roadNetwork.keys());
    while (pending.size) {
      let next, best = Infinity;
      for (const name of pending) {
        if (distances.has(name) && distances.get(name) < best) {
          next = name;
          best = distances.get(name);
        }
      }
      if (!next || next === to) break;
      pending.delete(next);
      for (const neighbor of roadNetwork.get(next)) {
        if (!pending.has(neighbor)) continue;
        const a = junction[next], b = junction[neighbor];
        const cost = best + Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (cost < (distances.get(neighbor) ?? Infinity)) {
          distances.set(neighbor, cost);
          previous.set(neighbor, next);
        }
      }
    }
    const path = [];
    if (distances.has(to)) {
      for (let node = to; node; node = previous.get(node)) path.unshift(junction[node]);
    }
    cachedRoutes.set(key, path);
    return path;
  }
  function onPath(p, t) {
    const lengths = p
      .slice(1)
      .map(([x, y], j) => Math.hypot(x - p[j][0], y - p[j][1]));
    let d =
      Math.max(0, Math.min(0.999999, t)) * lengths.reduce((a, b) => a + b, 0);
    for (let k = 0; k < lengths.length; k++) {
      if (d < lengths[k])
        return [
          ...mix(p[k], p[k + 1], d / lengths[k]),
          Math.sign(p[k + 1][0] - p[k][0]) || 1,
        ];
      d -= lengths[k];
    }
    return [...p[p.length - 1], 1];
  }
  function traceRoutes(levels, shipments) {
    if (!levels.depot) return;
    const seen = new Set();
    for (const k of names.concat("freightGate")) {
      if (k !== "freightGate" && !levels[k]) continue;
      const path = route(k, "depot");
      for (let j = 1; j < path.length; j++) {
        const a = path[j - 1], b = path[j];
        const edge = [a.join(","), b.join(",")].sort().join(":");
        if (seen.has(edge)) continue;
        seen.add(edge);
        dashed(a, b, 6, 2, "#4f8071", 2);
        dashed(a, b, 6, 2, "#d4dfaf");
      }
    }
    // Amber segments show the route reserved by a live shipment.
    for (const trip of shipments) {
      const path = shipmentPath(trip, levels);
      for (let j = 1; j < path.length; j++) {
        dashed(path[j - 1], path[j], 7, 3, "#946f42", 2);
        dashed(path[j - 1], path[j], 7, 3, "#efd385");
      }
    }
  }
  function shipmentPath(trip, levels) {
    // External freight can contain goods with no local processing plant.
    // Deliver those loads to or from the warehouse staging area.
    const origin = levels[trip.from] ? trip.from : "freightGate";
    const destination = levels[trip.to] ? trip.to : "freightGate";
    return route(origin, destination);
  }
  const cargoTypes = {
    milk: "liquid",
    goatMilk: "liquid",
    sunflowerOil: "liquid",
    butter: "chilled",
    chevre: "chilled",
    cheese: "chilled",
    eggs: "chilled",
    duckEggs: "chilled",
    wheat: "grain",
    oats: "grain",
    barley: "grain",
    corn: "grain",
    sunflower: "grain",
    flour: "grain",
    pearledBarley: "grain",
    oatmeal: "grain",
    potatoes: "grain",
    peas: "grain",
    wool: "fibre",
    yarn: "fibre",
  };
  const placards = {
    mill: ["#aa793d", ["..#..", ".##..", "..##.", ".##..", "..#.."]],
    creamery: ["#528e97", ["..#..", ".###.", ".###.", "#####", ".###."]],
    bakery: ["#b86645", [".....", ".###.", "#####", "#.#.#", ".###."]],
    packing: ["#67834d", [".###.", "#####", "#.#.#", "#.#.#", ".###."]],
    depot: ["#58717c", [".....", "..##.", "####.", "#####", ".#.#."]],
    power: ["#ab8543", ["..###", ".###.", ".##..", "..#..", ".#..."]],
  };
  function enamelSign(key, x, y) {
    const [enamel, rows] = placards[key];
    const ox = x - 6,
      oy = y - 12;
    // A small bolted sign on the front wall identifies each production hall.
    poly(
      [
        [ox - 1, oy - 1],
        [ox + 6, oy + 2.5],
        [ox + 6, oy + 9],
        [ox - 1, oy + 5.5],
      ],
      "#475443",
    );
    poly(
      [
        [ox, oy],
        [ox + 5, oy + 2.5],
        [ox + 5, oy + 8],
        [ox, oy + 5.5],
      ],
      enamel,
    );
    rows.forEach((row, v) => {
      for (let u = 0; u < row.length; u++)
        if (row[u] === "#") {
          rect(
            ox + 0.55 + u * 0.74,
            oy + 1 + v * 0.72 + u * 0.35,
            0.7,
            0.75,
            "#f4e2bc",
          );
        }
    });
  }
  function operator(x, y, phase, repair = false) {
    const lean = (1 - Math.cos(phase * Math.PI * 2)) * 0.5;
    oval(x + 0.6, y + 0.2, 2.7, 0.7, "rgba(39,46,39,.28)");
    line(x - 0.7, y - 3.1, x - 1.2, y, "#465460", 1);
    line(x + 0.4, y - 3, x + 1.6, y - 0.5, "#40505a", 1);
    poly(
      [
        [x - 1.2, y - 6 + lean],
        [x + 0.7, y - 6 + lean],
        [x + 1, y - 3],
        [x - 1.3, y - 2.9],
      ],
      repair ? "#49697b" : "#c77d42",
    );
    line(
      x - 1,
      y - 4.6 + lean,
      x + 0.8,
      y - 4.2 + lean,
      repair ? "#aebbad" : "#e7c77b",
      0.65,
    );
    rect(x - 0.75 + lean * 0.6, y - 7.6 + lean, 2, 1.75, "#c59772");
    rect(
      x - 1 + lean * 0.6,
      y - 8.1 + lean,
      2.8,
      1,
      repair ? "#e5c268" : "#bdad7c",
    );
    line(
      x + 1,
      y - 5 + lean,
      x + 2.3 + lean,
      y - 5.3 + lean * 1.7,
      "#b58a67",
      0.8,
    );
    if (repair)
      line(x + 2, y - 4 + lean, x + 3.5, y - 6 + lean, "#889691", 0.6);
  }
  function plantSignals(levels, plantState, running, t, shipments) {
    for (const name of names) {
      if (!levels[name]) continue;
      const { x, y } = lots[name],
        p = plantState?.[name],
        job = p?.job;
      const busy =
        name === "depot"
          ? shipments.length > 0
          : name === "power"
            ? ["mill", "creamery", "bakery", "packing"].some(running)
            : running(name);
      const repair = p?.service > 0,
        held = !!job && !busy && !repair,
        sx = x + 3,
        sy = y - 6;
      // The signal cabinet is steady when stopped; lamp positions match shift,
      // held-batch and service states, even for players who do not read hue.
      rect(sx, sy - 6, 2.5, 5.5, "#44544d");
      rect(sx + 0.5, sy - 0.5, 0.65, 2.5, "#59645a");
      const lamp = repair
        ? "#ecc66a"
        : held
          ? "#d46949"
          : busy
            ? "#9bd392"
            : "#859181";
      rect(sx + 0.5, sy - 5 + (repair || held ? 2 : 0), 1.5, 1.4, lamp);
      if (repair) {
        operator(x + 7, y + 1, t * 0.39, true);
        poly(
          [
            [x + 10, y + 0.5],
            [x + 12, y - 3.5],
            [x + 13.5, y + 1],
          ],
          "#dfad5e",
        );
        rect(x + 11, y - 0.8, 2, 1, "#644e3e");
      } else if (busy && name === "mill") {
        const phase = Math.max(0, Math.min(1, job?.progress || 0));
        const xx = x + 13 + phase * 6;
        rect(x + 9, y - 3.5, 14, 2, "#61716a");
        oval(xx, y - 4.5, 2, 1.35, "#ccad76");
        line(xx - 1, y - 5.1, xx + 0.9, y - 5.8, "#e0c58c", 0.5);
      } else if (busy && name === "creamery") {
        const phase = Math.max(0, Math.min(1, job?.progress || 0));
        rect(x + 16, y - 15, 2, 8, "#627d82");
        rect(
          x + 16.5,
          y - 7.5 - phase * 6,
          1,
          Math.max(0.6, phase * 6),
          "#d2e3d5",
        );
      }
    }
  }
  function freight(x, y, dir, kind = 0, item, travel = 0) {
    const p = (a, b) => [x + dir * a, y + b];
    const shape = (pts, col) =>
      poly(
        pts.map((q) => p(...q)),
        col,
      );
    oval(x, y + 1, 10, 2, "#8b9682");
    shape(
      [
        [-10, -4],
        [-6, -7],
        [5, -4],
        [8, -2],
        [5, 0],
        [-10, -2],
      ],
      "#536b61",
    );
    shape(
      [
        [-10, -9],
        [-6, -12],
        [5, -9],
        [1, -6],
      ],
      kind ? "#adc2b4" : "#d7bc86",
    );
    shape(
      [
        [-10, -9],
        [1, -6],
        [1, -1],
        [-10, -4],
      ],
      kind ? "#8aa79c" : "#bf9b65",
    );
    shape(
      [
        [1, -6],
        [5, -9],
        [5, -4],
        [1, -1],
      ],
      kind ? "#78988b" : "#a78a60",
    );
    shape(
      [
        [2, -6],
        [5, -8],
        [9, -6],
        [11, -2],
        [8, 0],
        [2, -2],
      ],
      "#a96b4f",
    );
    shape(
      [
        [5, -7],
        [8, -6],
        [9, -4],
        [6, -4],
      ],
      "#bdd1c2",
    );
    line(...p(3, -5), ...p(5, -4), "#89a9a1");
    for (const k of [-7, 6]) {
      oval(x + dir * k, y + (k > 0 ? 0 : -2), 2, 2, "#58675d");
      rect(x + dir * k, y + (k > 0 ? 0 : -2), 1, 1, "#acb39d");
    }
    const category = cargoTypes[item] || (item ? "packaged" : "parked");
    if (category === "liquid") {
      shape(
        [
          [-11, -6],
          [-10, -9],
          [-6, -12],
          [2, -10],
          [4, -8],
          [4, -5],
          [1, -3],
        ],
        "#8ca9ad",
      );
      line(...p(-8, -9.4), ...p(1, -7.6), "#d2d8c7", 1.6);
      for (const off of [-6, 0])
        line(...p(off, -10), ...p(off, -4.8), "#728d96", 0.8);
      rect(...p(-5, -12.5), 3.5, 1.2, "#627f84");
    } else if (category === "grain") {
      shape(
        [
          [-10, -8],
          [-6, -10.5],
          [4, -8.4],
          [1, -6],
        ],
        "#dac082",
      );
      for (const k of [-7, -2])
        line(...p(k, -8.5), ...p(k + 0.5, -3.7), "#947643", 0.85);
      line(...p(-10, -5.5), ...p(1, -3.1), "#d7af70");
    } else if (category === "chilled") {
      shape(
        [
          [-10, -9],
          [-6, -12],
          [5, -9],
          [1, -6],
        ],
        "#d4d5bd",
      );
      shape(
        [
          [-10, -9],
          [1, -6],
          [1, -1],
          [-10, -4],
        ],
        "#a2b7aa",
      );
      line(...p(-10, -6.5), ...p(1, -3.5), "#4c8a99", 1.5);
      for (const k of [-9, -7, -5])
        line(...p(k, -9), ...p(k + 1, -8.5), "#617b7f", 0.7);
    } else if (category === "fibre" || category === "packaged") {
      for (const k of [-8, -3])
        line(...p(k, -7.9), ...p(k, -3.7), "#d0b185", 0.8);
    }
    for (const dx of [-7, 6]) {
      const yy = dx > 0 ? 0 : -2;
      rect(
        ...p(
          dx + Math.sin(travel * 0.5) * 0.8,
          yy + Math.cos(travel * 0.5) * 0.6,
        ),
        0.75,
        0.75,
        "#c4c6af",
      );
    }
    rect(...p(10, -2), 2, 1, "#e3d7a8");
  }
  function forklift(x, y, dir, lift = 0, cargo) {
    const p = (a, b) => [x + a * dir, y + b];
    oval(x, y, 6, 1.7, "#919981");
    line(...p(-5, -3), ...p(3, -2), "#ccac61", 3);
    line(...p(-1, -3), ...p(-1, -9), "#718679");
    line(...p(3, -2), ...p(3, -8), "#718679");
    line(...p(-2, -10), ...p(3, -9), "#a28d60", 2);
    rect(...p(0, -7), 2, 3, "#b89b75");
    rect(...p(0, -8), 2, 1, "#d5c178");
    line(...p(5, -8), ...p(5, 0), "#65776d");
    const height = lift * 3.3;
    line(...p(5, -height), ...p(9, -1 - height), "#485c58");
    line(...p(5, -height - 0.5), ...p(9, -1.5 - height), "#a3b09a", 0.6);
    if (cargo) {
      if (cargoTypes[cargo] === "liquid") {
        oval(...p(7, -height - 1), 2.6, 1, "#859a9d");
        rect(...p(7, -height - 5), 2.5, 3.6, "#92abac");
        oval(...p(7, -height - 5), 2.3, 1, "#c2cabb");
      } else {
        const [px, py] = p(7, -height - 0.8);
        block(px, py, 3.5, 3.5, 2.5, "#dcc18c", "#bc925a", "#91734e");
      }
    }
    for (const dx of [-3, 3]) oval(x + dx * dir, y, 1.6, 1.6, "#5e6b60");
  }
  function locomotive(x, track) {
    const y = railLineY(x, track),
      v = (t) => y - t * 0.225;
    poly(
      [
        [x - 15, v(-15) - 3],
        [x + 12, v(12) - 3],
        [x + 17, v(17)],
        [x + 12, v(12) + 2],
        [x - 14, v(-14) + 2],
      ],
      "#54665e",
    );
    for (const dx of [-11, -6, 5, 11]) {
      oval(x + dx, v(dx) + 1, 2, 2, "#65736a");
      rect(x + dx, v(dx) + 1, 1, 1, "#b7bbaa");
    }
    poly(
      [
        [x - 14, v(-14) - 4],
        [x - 14, v(-14) - 11],
        [x + 9, v(9) - 11],
        [x + 15, v(15) - 7],
        [x + 15, v(15) - 2],
      ],
      "#9c614b",
    );
    poly(
      [
        [x - 14, v(-14) - 11],
        [x - 10, v(-10) - 15],
        [x + 11, v(11) - 15],
        [x + 9, v(9) - 11],
      ],
      "#c28e66",
    );
    for (let i = -4; i < 9; i += 3)
      line(x + i, v(i) - 10, x + i, v(i) - 6, "#855943");
    line(x - 14, v(-14) - 5, x + 13, v(13) - 5, "#dfbe7c", 2);
    block(x - 7, v(-7) - 8, 6, 7, 7, "#74877c", "#a87959", "#915f47");
    rect(x - 11, v(-11) - 16, 3, 3, "#a8c3b5");
    rect(x - 5, v(-5) - 17, 3, 3, "#9bb7aa");
    rect(x + 12, v(12) - 8, 2, 2, "#ead594");
  }
  function wagon(x, track, id, t, item) {
    const y = railLineY(x, track),
      v = (k) => y - k * 0.225;
    line(x - 16, v(-16) - 1, x + 16, v(16) - 1, "#5e7066", 2);
    for (const dx of [-11, -7, 7, 11]) {
      oval(x + dx, v(dx) + 0.5, 2, 2, "#617168");
      if (Math.sin(t * 7 + dx) > 0.2) rect(x + dx, v(dx), 1, 1, "#a9b2a2");
    }
    const kind = cargoTypes[item],
      tankCar = item ? kind === "liquid" : id % 3 === 1,
      top = tankCar
        ? "#c0c9b8"
        : kind === "chilled"
          ? "#d8d6bf"
          : id % 2
            ? "#b29d79"
            : "#91aaa0";
    const side = tankCar
      ? "#a6b4a8"
      : kind === "chilled"
        ? "#8faeaa"
        : id % 2
          ? "#a28a67"
          : "#799a8f";
    if (tankCar) {
      poly(
        [
          [x - 13, v(-13) - 4],
          [x - 12, v(-12) - 9],
          [x - 8, v(-8) - 12],
          [x + 10, v(10) - 12],
          [x + 14, v(14) - 9],
          [x + 13, v(13) - 4],
          [x + 9, v(9) - 2],
          [x - 9, v(-9) - 2],
        ],
        side,
      );
      line(x - 9, v(-9) - 10, x + 9, v(9) - 10, top, 2);
      for (const i of [-7, 7])
        line(x + i, v(i) - 10, x + i, v(i) - 3, "#8c9c90");
      rect(x - 2, y - 14, 5, 2, "#819488");
    } else {
      poly(
        [
          [x - 14, v(-14) - 4],
          [x - 14, v(-14) - 10],
          [x + 11, v(11) - 10],
          [x + 11, v(11) - 3],
        ],
        side,
      );
      poly(
        [
          [x - 14, v(-14) - 10],
          [x - 9, v(-9) - 13],
          [x + 15, v(15) - 13],
          [x + 11, v(11) - 10],
        ],
        top,
      );
      poly(
        [
          [x + 11, v(11) - 10],
          [x + 15, v(15) - 13],
          [x + 15, v(15) - 6],
          [x + 11, v(11) - 3],
        ],
        "#778a7d",
      );
      for (let i = -11; i < 11; i += 4)
        line(x + i, v(i) - 9, x + i, v(i) - 5, top);
      if (kind === "chilled")
        line(x - 13, v(-13) - 5, x + 10, v(10) - 5, "#548b98", 2);
      if (kind === "grain")
        for (const q of [-7, 4]) {
          poly(
            [
              [x + q - 3, v(q) - 3],
              [x + q + 3, v(q) - 3],
              [x + q + 1, v(q) - 1],
              [x + q - 1, v(q)],
            ],
            "#8b795b",
          );
        }
    }
  }
  function train(lead, track, count, wheelTime, item) {
    for (let i = count; i >= 1; i--)
      wagon(lead - i * 31, track, i, wheelTime, item);
    locomotive(lead, track);
  }
  function truckStand(index) {
    const column = index % 2, row = Math.floor(index / 2);
    return [219 + column * 22 - row * 13, 229 - column * 4.5 - row * 8];
  }
  function drawFreight(levels, shipments) {
    if (!levels.depot) return;
    const travel = [],
      trains = [],
      loads = [];
    const clamp = (v) => Math.max(0, Math.min(1, v));
    for (const [i, trip] of shipments.entries()) {
      const p = clamp(Number(trip.progress) || 0);
      const inbound = trip.from === "depot";
      // Model a single trip in successive legs: train, platform handling,
      // then road for incoming stock. Outbound cargo takes the reverse path.
      if (inbound ? p < 0.4 : p > 0.6) {
        trains.push({
          x: inbound ? -42 + (244 * p) / 0.4 : 202 + (420 * (p - 0.6)) / 0.4,
          wheel: p,
          item: trip.item,
          qty: trip.qty,
        });
      } else if (inbound ? p <= 0.56 : p >= 0.44) {
        loads.push({
          progress: inbound ? (p - 0.4) / 0.16 : (p - 0.44) / 0.16,
          item: trip.item,
        });
      } else {
        const path = shipmentPath(trip, levels);
        if (path.length) {
          const progress = inbound ? (p - 0.56) / 0.44 : p / 0.44;
          travel.push({
            position: onPath(path, clamp(progress)),
            palette: i % 2,
            item: trip.item,
            phase: p * 175,
          });
        }
      }
    }
    // Each built depot level adds one road vehicle. Inactive vehicles occupy
    // marked stands, leaving the goods lane unobstructed.
    for (let i = travel.length; i < Math.min(levels.depot, 4); i++) {
      freight(...truckStand(i), 1, i % 2);
    }
    for (const item of travel)
      freight(...item.position, item.palette, item.item, item.phase);
    const handling = loads[0];
    if (handling === undefined) forklift(176, 232, 1);
    else {
      const p = clamp(handling.progress),
        offset = Math.sin(p * Math.PI) * 9;
      const lift = Math.min(1, Math.min(p * 4, (1 - p) * 4));
      forklift(
        176 + offset,
        232 + offset * 0.5,
        p < 0.5 ? 1 : -1,
        lift,
        p > 0.16 && p < 0.83 ? handling.item : null,
      );
      operator(191, 234, p);
    }
    // A shunter remains at the platform until a real load needs rail haulage.
    const consists = Math.min(3, levels.depot + 1);
    if (!trains.length) train(202, 0, consists, 0);
    else {
      for (const [i, movement] of trains.slice(0, 2).entries()) {
        const cars = Number.isFinite(movement.qty)
          ? Math.min(consists, Math.max(1, Math.ceil(movement.qty / 6)))
          : consists;
        train(movement.x, i, cars, movement.wheel * 18, movement.item);
      }
    }
  }
  const fraction = (value) => Math.min(1, Math.max(0, Number(value) || 0));
  function purchaseTrip(load) {
    return load.kind === "farm" || load.kind === "supplier";
  }
  function yardRoute(load) {
    const western = [
      [150, 222.5],
      waitingStand(0),
      [111, 229.5],
      [81, 245],
      [-77, 324],
    ];
    return purchaseTrip(load) ? western.slice().reverse() : western;
  }
  function handlingUnits(load) {
    return Math.min(
      load.qty,
      Math.max(0, Math.floor(load.handledUnits + 0.00001)),
    );
  }
  function yardPallet(x, y, item, units, total) {
    if (!units) return;
    const type = cargoTypes[item] || "packaged",
      layers = Math.min(
        4,
        Math.max(1, Math.ceil((units / Math.max(1, total)) * 4)),
      );
    block(x, y, 4.7, 4, 1, "#af8f62", "#886f4d", "#705f48");
    for (let i = 0; i < 2; i++)
      line(
        x - 2 + i * 2,
        y - 0.3 + i * 0.1,
        x - 1 + i * 2,
        y - 0.9 + i * 0.1,
        "#5c5b4b",
        0.55,
      );
    if (type === "liquid") {
      const h = 1.5 + layers * 0.75;
      for (const [dx, dy] of [
        [-0.9, -1],
        [1.1, -0.7],
      ]) {
        rect(x + dx - 1.3, y + dy - h, 2.7, h, "#91a7a3");
        oval(x + dx, y + dy - h, 1.55, 0.7, "#c1c9bd");
        line(
          x + dx - 1.3,
          y + dy - 1.1,
          x + dx + 1.1,
          y + dy - 1,
          "#647e7f",
          0.5,
        );
      }
    } else if (type === "grain" || type === "fibre") {
      for (let i = 0; i < layers; i++) {
        const xx = x - 0.4 + (i % 2 ? 1 : -1),
          yy = y - 1.6 - i * 0.73;
        oval(xx, yy, 2.9, 1.45, type === "grain" ? "#c3a373" : "#b4b3a2");
        line(
          xx - 1.7,
          yy - 0.5,
          xx + 0.7,
          yy - 0.7,
          type === "grain" ? "#e0c78c" : "#d4d1bd",
          0.6,
        );
      }
    } else {
      const h = 1.4 + layers * 0.72,
        chilled = type === "chilled";
      block(
        x,
        y - 0.7,
        4,
        3.6,
        h,
        chilled ? "#c4cec4" : "#ceb187",
        chilled ? "#92aaa3" : "#b78e62",
        chilled ? "#79988d" : "#99805b",
      );
      line(
        x - 0.7,
        y - 1.5,
        x - 0.7,
        y - h - 1.5,
        chilled ? "#67929b" : "#e1ce9a",
        0.65,
      );
    }
  }
  function yardRig(x, y, dir, load, cargoCount) {
    const facing = dir >= 0 ? 1 : -1,
      p = (a, b) => [x + a * facing, y + b],
      shape = (pts, c) =>
        poly(
          pts.map((v) => p(...v)),
          c,
        );
    const cabColors = [
      ["#b36e43", "#d39261"],
      ["#527f7a", "#86a799"],
      ["#8e7150", "#c2a076"],
      ["#597694", "#96a8ae"],
    ];
    const tone =
      cabColors[
        ((load.truck || 1) - 1 + Math.max(0, load.origin || 0)) % cabColors.length
      ];
    oval(x + 0.9, y + 1.3, 10.5, 2.1, "rgba(50,58,51,.28)");
    shape(
      [
        [-12, -3.6],
        [3, -0.8],
        [8, -3.1],
        [8, -1.35],
        [3, 1.1],
        [-12, -1.65],
      ],
      "#445951",
    );
    function tyre(u, v) {
      oval(...p(u, v), 1.9, 2.05, "#364342");
      oval(...p(u + 0.14, v - 0.1), 1.02, 1.04, "#778781");
      rect(...p(u, v - 0.4), 0.6, 0.6, "#b6b8a2");
    }
    tyre(-8.8, -1.8);
    tyre(-5.8, -1.2);
    tyre(7.1, 0.15);
    shape(
      [
        [-12, -4.5],
        [-7, -7.2],
        [5, -4.2],
        [0.8, -1.8],
      ],
      "#b1a282",
    );
    shape(
      [
        [-12, -4.4],
        [0.8, -1.8],
        [0.8, -0.8],
        [-12, -3.4],
      ],
      "#866d51",
    );
    const type = cargoTypes[load.item] || "packaged",
      full = fraction(cargoCount / Math.max(1, load.qty));
    if (type === "liquid") {
      shape(
        [
          [-11, -4.9],
          [-11, -7.9],
          [-8.5, -10],
          [-5.5, -10.3],
          [3, -8.4],
          [4.2, -6.5],
          [3.6, -4.8],
          [1, -3.8],
        ],
        "#91a6a7",
      );
      line(...p(-9.6, -8.5), ...p(1.9, -6), "#d2d5c0", 1.1);
      for (const u of [-7.3, -1]) line(...p(u, -9), ...p(u, -5), "#667f80", 0.65);
      rect(...p(-5, -10.4), 2, 0.7, "#687a75");
    } else {
      if (cargoCount) {
        const slots = Math.ceil(full * 3);
        for (let i = 0; i < slots; i++) {
          const [xx, yy] = p(-8 + i * 3.55, -4 + i * 0.65);
          yardPallet(
            xx,
            yy,
            load.item,
            Math.max(1, Math.ceil(cargoCount / slots)),
            Math.max(1, Math.ceil(load.qty / 3)),
          );
        }
      }
      line(...p(-12, -5.7), ...p(0.2, -3.2), "#a68b64", 1);
      for (let i = 0; i < 4; i++)
        line(
          ...p(-11 + i * 3.5, -4.0 + i * 0.67),
          ...p(-11 + i * 3.5, -6.2 + i * 0.67),
          "#6f725e",
          0.65,
        );
    }
    shape(
      [
        [1, -6.8],
        [5.2, -8.7],
        [9.6, -6.2],
        [11.4, -2.3],
        [7.4, -0.1],
        [1, -2.8],
      ],
      tone[0],
    );
    shape(
      [
        [1, -6.8],
        [5.2, -8.8],
        [9.3, -6.7],
        [5.5, -4.9],
      ],
      tone[1],
    );
    shape(
      [
        [5.6, -5],
        [9.2, -6.6],
        [10.4, -4.5],
        [6.9, -3.2],
      ],
      "#b3c8bd",
    );
    shape(
      [
        [2.4, -6.2],
        [4.6, -5.4],
        [5.4, -3.7],
        [2.4, -4.7],
      ],
      "#819faa",
    );
    line(...p(2.3, -3.5), ...p(4.6, -2.8), "#dfb37b", 0.65);
    rect(...p(10, -2.4), 1.3, 0.8, "#e8d5a1");
    if (type === "liquid") {
      line(...p(-9.8, -5.4), ...p(-4.5, -4.2), "#4f6566", 0.85);
      if (full)
        line(
          ...p(-9.8, -5.4),
          ...p(-9.8 + full * 5.3, -5.4 + full * 1.2),
          "#d8bc78",
          0.7,
        );
    }
  }
  function yardLamp(x, y, busy, blocked) {
    rect(x - 0.9, y - 5.5, 2, 5.6, "#57675e");
    rect(x - 1.5, y - 9.5, 3.2, 5, "#3c4944");
    const lights = blocked
      ? ["#dc835b", "#856f4f", "#5e7365"]
      : busy
        ? ["#806e5d", "#f1c975", "#617361"]
        : ["#796960", "#877b59", "#a9cd86"];
    for (let i = 0; i < 3; i++)
      rect(x - 0.8, y - 8.8 + i * 1.28, 1.6, 0.76, lights[i]);
  }
  function yardFleet(yard, levels, selected, quiet, focusBay) {
    const byId = new Map(yard.loads.map((load) => [load.id, load])),
      entries = [],
      paint = [];
    if (!levels.depot) return entries;
    const queue = yard.loads
      .filter(
        (load) =>
          load.local &&
          (load.phase === "wait-load" || load.phase === "wait-unload"),
      )
      .sort(
        (a, b) =>
          a.queuePosition - b.queuePosition ||
          a.queuedAt - b.queuedAt ||
          b.wait - a.wait,
      );
    const localsStaged = yard.loads.filter(
      (load) =>
        load.local &&
        ["staged", "legacy-staged", "wait-load"].includes(load.phase) &&
        !purchaseTrip(load),
    );
    const occupied = yard.baySlots.filter((b) => b.loadId != null),
      forked = yard.forkSlots.filter((f) => f.loadId != null);
    const blocked =
      queue.length > 0 &&
      (occupied.length === yard.bays || forked.length === yard.forklifts);
    function actor(type, id, x, y, rx, ry, load = null, extra = {}) {
      const e = { type, id, x, y, rx, ry, load, ...extra };
      entries.push(e);
      return e;
    }
    function add(y, fn) {
      paint.push({ y, fn });
    }
    function selectedRing(x, y, r) {
      const corners = [
        [x - r, y - r * 0.22],
        [x + 1, y + r * 0.32],
        [x + r, y - r * 0.1],
        [x - 1, y - r * 0.58],
      ];
      for (let i = 0; i < 4; i++)
        dashed(corners[i], corners[(i + 1) % 4], 3.4, 2.1, "#f3d381", 0.8);
    }
    const railStock = Math.max(1, Math.min(3, levels.depot + 1));
    train(92, 1, railStock, 0);
    yardLamp(139.3, 216.1, queue.length > 0, blocked);
    for (const slot of yard.baySlots) {
      const [x, y] = serviceStand(slot.id),
        load = byId.get(slot.loadId);
      const forkItems = yard.forkSlots.filter(
        (f) => f.loadId != null && f.loadId === slot.loadId,
      );
      const busy = !!load,
        hold = busy && !load.positioning && !forkItems.length;
      // Bay plates remain selectable even when a truck fills the berth.
      actor("bay", slot.id, x - 10.4, y - 14.5, 6.2, 5.5, load, {
        busy,
        hold,
        bay: slot.id,
      });
      add(y + 1, () => {
        if (slot.id === focusBay) selectedRing(x, y, 16);
        yardLamp(x + 10.6, y - 4.5, busy, hold);
      });
      if (!load) continue;
      const done = handlingUnits(load),
        unload = slot.mode === "unload";
      const onTruck = unload ? load.qty - done : done,
        atDoor = unload ? done : load.qty - done;
      const rack = [x - 15, y - 4.5],
        nose = [x, y];
      actor("truck", load.id, x, y - 4.5, 12, 7, load, {
        bay: slot.id,
        done,
        hold,
      });
      add(y - 2, () => yardPallet(...rack, load.item, atDoor, load.qty));
      add(y, () => {
        if (load.id === selected) selectedRing(x, y, 14);
        yardRig(...nose, 1, load, onTruck);
      });
      for (const [i, f] of forkItems.entries()) {
        const trips = Math.max(1, Math.min(6, Math.ceil(load.qty / 3))),
          p = fraction(load.handledUnits / load.qty);
        const period = quiet ? 0.4 : (p * trips + i / forkItems.length) % 1;
        const progress = period < 0.5 ? period * 2 : (1 - period) * 2;
        const path =
          i === 0
            ? mix([rack[0] - 7, rack[1] + 2], [x - 12.8, y + 0.3], progress)
            : mix([x + 8, y + 4], [x + 2, y + 1], progress);
        const forkCargo = unload ? period > 0.5 : period < 0.5;
        add(path[1] + 1, () =>
          forklift(
            ...path,
            (period < 0.5 ? 1 : -1) * (i === 0 ? 1 : -1),
            Math.sin(progress * Math.PI) * 0.8,
            forkCargo ? load.item : null,
          ),
        );
      }
    }
    for (const [i, l] of queue.entries()) {
      const [x, y] = waitingStand(i);
      actor("truck", l.id, x, y - 4.5, 12, 7, l, { waitIndex: i + 1 });
      add(y, () => {
        if (l.id === selected) selectedRing(x, y, 14);
        yardRig(x, y, 1, l, l.phase === "wait-unload" ? l.qty : 0);
        rect(x + 10.5, y - 1.55, 1, 0.55, "#e9bc66");
      });
    }
    for (const [i, l] of localsStaged.entries()) {
      const [x, y] = stagedStand(i);
      if (l.phase !== "wait-load")
        actor("truck", l.id, x, y - 3.6, 4.6, 4.6, l, { pallet: true });
      add(y, () => {
        if (l.id === selected) selectedRing(x, y, 6.3);
        yardPallet(x, y, l.item, l.qty, l.qty);
      });
    }
    for (const row of yard.loads) {
      if (row.phase === "travel" || row.phase === "legacy-travel") {
        const pos = onPath(yardRoute(row), fraction(row.travelProgress)),
          [x, y, dir] = pos;
        actor("truck", row.id, x, y - 4.5, 12, 7, row);
        add(y, () => {
          if (row.id === selected) selectedRing(x, y, 14);
          yardRig(x, y, dir, row, row.qty);
        });
      } else if (
        ["staged", "legacy-staged"].includes(row.phase) &&
        purchaseTrip(row) &&
        row.id === selected
      ) {
        // Collection requests wait offsite. Their selection points to the
        // dispatch window until a carrier is assigned and enters the map.
        actor("truck", row.id, 115, 213, 5.4, 5, row, { offsite: true });
      }
    }
    for (const f of yard.forkSlots)
      if (f.loadId == null) {
        const x = 229 + (f.id - 1) * 6.2,
          y = 215.5 - (f.id - 1) * 1.4;
        add(y, () => forklift(x, y, -1, 0, null));
      }
    paint.sort((a, b) => a.y - b.y);
    for (const a of paint) a.fn();
    return entries;
  }
  function yardBadges(dest, view, dpr, show, selected, focusBay) {
    const entries = view.yardEntries,
      painted = [];
    const badges = entries.filter(
      (e) =>
        (e.type === "truck" && e.id === selected) ||
        ((show || e.id === focusBay) && e.type === "bay") ||
        (show && e.waitIndex === 1 && !selected),
    );
    badges.sort(
      (a, b) =>
        Number(b.type === "truck" && b.id === selected) -
        Number(a.type === "truck" && a.id === selected),
    );
    dest.save();
    dest.setTransform(dpr, 0, 0, dpr, 0, 0);
    dest.font = "600 10px Arial,sans-serif";
    dest.textBaseline = "middle";
    for (const entry of badges) {
      const { load } = entry,
        x = (entry.x - view.left) * view.scale,
        y = (entry.y - view.top) * view.scale;
      if (x < -5 || x > view.w + 5 || y < -5 || y > view.h + 5) continue;
      let label, colour;
      if (entry.type === "bay") {
        if (load?.id === selected) continue;
        label =
          "B" +
          entry.id +
          " · " +
          (entry.hold
            ? "Lift wait"
            : load?.positioning
              ? "Docking"
              : load
                ? handlingUnits(load) + "/" + load.qty
                : "Idle");
        colour =
          entry.id === focusBay
            ? "#f2d487"
            : entry.hold
              ? "#dda16c"
              : load
                ? "#e5c16e"
                : "#a8c996";
      } else {
        const state = entry.offsite
          ? "Offsite"
          : entry.pallet
            ? "Staged"
            : entry.waitIndex
              ? "Queue " + entry.waitIndex
              : entry.bay
                ? "B" + entry.bay
                : "Road";
        const qty = entry.bay
          ? handlingUnits(load) + "/" + load.qty
          : load.qty + "u";
        label =
          entry.id === selected
            ? state +
              " · " +
              (Number.isInteger(load.bookingId)
                ? "Order " + load.bookingId + " · "
                : "") +
              load.id +
              " · " +
              qty
            : state + " · " + qty;
        colour = entry.id === selected ? "#f2d487" : "#dfb275";
      }
      const width = dest.measureText(label).width + 10,
        height = 15;
      const candidates = [];
      for (const dy of [0, -17, 15, -32])
        for (const dx of [0, width * 0.45, -width * 0.45]) {
          const xx = Math.max(
            2,
            Math.min(view.w - width - 2, x - width * 0.5 + dx),
          );
          const yy = y - 9 * view.scale - height + dy;
          if (yy < 2 || yy + height > view.h - 2) continue;
          const blocked = [
            { x: 0, y: 0, w: 75, h: 29 },
            { x: 0, y: view.h - 30, w: 115, h: 30 },
            ...painted,
          ].some(
            (b) =>
              xx < b.x + b.w + 2 &&
              xx + width > b.x - 2 &&
              yy < b.y + b.h + 2 &&
              yy + height > b.y - 2,
          );
          if (blocked) continue;
          const onActor = entries.some((e) => {
            const sx = (e.x - view.left) * view.scale,
              sy = (e.y - view.top) * view.scale;
            return (
              sx > xx - 4 &&
              sx < xx + width + 4 &&
              sy > yy - 6 &&
              sy < yy + height + 6
            );
          });
          if (!onActor) candidates.push([xx, yy]);
        }
      if (!candidates.length) {
        if (entry.id !== selected) continue;
        candidates.push([Math.max(2, view.w - width - 4), 3]);
      }
      const [left, top] = candidates[0];
      dest.strokeStyle = "#758777";
      dest.lineWidth = 1;
      dest.beginPath();
      dest.moveTo(x, y - 1.4 * view.scale);
      dest.lineTo(left + width / 2, top + height);
      dest.stroke();
      dest.fillStyle = "#283a35";
      dest.fillRect(left, top, width, height);
      dest.fillStyle = colour;
      dest.fillRect(left, top, 2, height);
      dest.fillStyle = "#f3f1dd";
      dest.fillText(label, left + 5, top + height / 2 + 0.3);
      entry.labelBox = { x: left, y: top, w: width, h: height };
      painted.push(entry.labelBox);
    }
    dest.restore();
  }
  function steam(x, y, t, k = 1) {
    for (let i = 0; i < 4; i++) {
      const f = (t * 0.18 + i * 0.24) % 1,
        xx = x + f * 8 + Math.sin(f * 7) * 1.4,
        yy = y - f * (13 + 3 * k);
      const c = f < 0.3 ? "#c9cabb" : f < 0.64 ? "#d8d8c6" : "#d6d8c9";
      oval(xx, yy, 1.5 + f * 2.3, 1.1 + f * 1.35, c);
    }
  }
  function fan(x, y, t, r = 4) {
    oval(x, y, r + 1, r + 1, "#61796f");
    oval(x, y, r, r, "#9aab9a");
    for (let k = 0; k < 4; k++) {
      const a = t * 1.9 + k * Math.PI * 0.5;
      line(
        x,
        y,
        x + Math.cos(a) * (r - 1),
        y + Math.sin(a) * (r - 1),
        "#647e73",
        2,
      );
    }
    rect(x, y, 1, 1, "#d2d4bd");
  }
  function conveyor(x, y, t) {
    const x0 = x - 12 + ((t * 2) % 14),
      yy = y - 2 - (x0 - (x - 12)) / 2;
    block(x0, yy, 3, 3, 3, "#d0ac7e", "#b58d61", "#977e56");
  }
  function shiftLight(climate, levels) {
    if (!climate || !Number.isFinite(climate.hour)) return;
    const altitude = Math.sin(((climate.hour - 6) * Math.PI) / 12);
    const night = Math.min(1, Math.max(0, (0.11 - altitude) * 1.32));
    const horizon = Math.max(0, 1 - Math.abs(altitude) * 2.8);
    if (horizon)
      rect(-OX, -OY, W, H, "rgba(238,182,105," + 0.14 * horizon + ")");
    if (night > 0) {
      rect(-OX, -OY, W, H, "rgba(23,37,65," + 0.49 * night + ")");
      for (const key of names) {
        if (!levels[key]) continue;
        const { x, y } = lots[key];
        for (const [rx, ry, alpha] of [
          [12, 5, 0.07],
          [8, 3.3, 0.1],
          [4, 1.7, 0.15],
        ]) {
          oval(x + 6, y - 3, rx, ry, "rgba(247,198,115," + alpha * night + ")");
        }
        oval(x + 5, y - 7, 1.3, 0.8, "rgba(255,231,175," + night + ")");
      }
    }
    if (climate.weather === "Rainy" || climate.weather === "Overcast") {
      rect(-OX, -OY, W, H, "rgba(79,101,122,.12)");
    }
  }
  function regionID(v) {
    if (typeof v === "number") return Math.max(0, Math.min(2, Math.floor(v)));
    if (v && typeof v === "object") return regionID(v.index ?? v.id ?? v.name);
    const s = String(v || "").toLowerCase();
    if (s === "2" || /port|coast|harbou?r/.test(s)) return 2;
    if (s === "1" || /town|city|urban/.test(s)) return 1;
    return 0;
  }
  function draw(canvas, state = {}) {
    if (!canvas) return;
    const r = regionID(state.region),
      input = state.levels ?? state.plants ?? starter,
      levels = {};
    for (const name of names) {
      const value = Array.isArray(input)
        ? input.find((p) => (p.id ?? p.key) === name)
        : input[name];
      const n =
        typeof value === "object" && value
          ? (value.level ?? value.tier ?? 0)
          : value;
      levels[name] = Math.max(0, Math.min(12, Math.floor(Number(n) || 0)));
    }
    const area = canvas.getBoundingClientRect(),
      w = area.width,
      h = area.height;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== round(w * dpr) || canvas.height !== round(h * dpr)) {
      canvas.width = round(w * dpr);
      canvas.height = round(h * dpr);
    }
    const zoom = Math.max(0.68, Math.min(2.4, Number(state.zoom) || 1));
    const yard = state.yard ?? null,
      selected = state.focusTruck ?? null,
      focus = !!yard && !!state.yardFocus;
    const queueCount = yard?.queued || 0;
    const minX = focus
      ? Math.max(
          35,
          Math.min(104, waitingStand(Math.max(0, queueCount - 1))[0] - 16),
        )
      : 0;
    const maxX = focus ? Math.max(213, serviceStand(yard.bays)[0] + 26) : 0;
    const scale = focus
      ? Math.min((w - 8) / (maxX - minX), h / 86) * zoom
      : Math.min(Math.max(w / 480, h / 267), w / 325) * zoom;
    let centerX = focus ? (minX + maxX) / 2 : 272,
      centerY = focus ? 222 : 141;
    if (focus && selected != null) {
      const selectedLoad = yard.loads.find((l) => l.id === selected);
      // A selected truck may travel out along the county road. Keep the active
      // camera on it only when it would leave the depot's visible floor.
      const position =
        selectedLoad &&
        (["travel", "legacy-travel"].includes(selectedLoad.phase)
          ? onPath(yardRoute(selectedLoad), fraction(selectedLoad.travelProgress))
          : selectedLoad.local && selectedLoad.blockedBy === "bay"
            ? waitingStand(Math.max(0, selectedLoad.queuePosition - 1))
            : null);
      if (position) {
        const [x, y] = position;
        if (
          Math.abs(x - centerX) > (w / scale) * 0.36 ||
          Math.abs(y - centerY) > (h / scale) * 0.33
        ) {
          centerX = x;
          centerY = y - 2;
        }
      }
    }
    const left = centerX - w / scale / 2,
      top = centerY - h / scale / 2;
    const received = Number.isFinite(state.time)
      ? state.time
      : performance.now() / 1000;
    const previous = cameras.get(canvas),
      paused = state.running === false || state.paused === true;
    const elapsed = previous
      ? previous.t +
        (paused || previous.paused
          ? 0
          : Math.max(0, received - previous.received))
      : received;
    const t = motionLimit.matches ? 0 : elapsed;
    cameras.set(canvas, {
      left,
      top,
      scale,
      w,
      h,
      levels,
      t: elapsed,
      received,
      paused,
    });
    const backing = scene(r, levels, yard ? yard.bays : null);
    if (!frame) frame = surface();
    use(frame);
    ctx.drawImage(backing, -OX, -OY, W, H);
    const shipments = Array.isArray(state.shipments)
      ? state.shipments.filter((trip) => trip && trip.active !== false)
      : [];
    if (state.routes) {
      if (!yard || !focus) traceRoutes(levels, yard ? [] : shipments);
      if (yard) {
        const moving = yard.loads.find(
          (l) =>
            (!selected || l.id === selected) &&
            ["travel", "legacy-travel"].includes(l.phase),
        );
        if (moving) {
          const path = yardRoute(moving);
          for (let i = 1; i < path.length; i++)
            dashed(path[i - 1], path[i], 8, 2.2, "#d4bd78", 1);
        }
      }
    }
    const running = (name) => levels[name] && !!state.running?.[name];
    const worksActive = ["mill", "creamery", "bakery", "packing"].some(running);
    if (levels.power && worksActive) {
      const l = Math.min(4, levels.power),
        load = Number.isFinite(state.utilization)
          ? Math.max(0, Math.min(1, state.utilization))
          : 0.44;
      steam(
        286,
        88 - 22 - 31 - Math.min(l - 1, 2) * 5 - 2,
        t * (0.58 + 0.62 * load),
        load * 1.6,
      );
      if (load > 0.2) steam(298, 88 - 21 - 25 - l * 2 - 3, t + 1.3, load);
      if (load > 0.86)
        rect(294, 69, 2, 2, Math.sin(t * 3) > 0.22 ? "#d3a458" : "#aa7850");
    }
    if (levels.mill)
      fan(
        184,
        118 - (Math.min(3, levels.mill) - 1) * 4,
        running("mill") ? t : 0,
        3,
      );
    if (levels.creamery)
      fan(
        323,
        116 - (Math.min(3, levels.creamery) - 1) * 3,
        running("creamery") ? t * 0.71 : 0,
        3,
      );
    if (running("bakery")) {
      poly(
        [
          [247, 192],
          [255, 196],
          [255, 200],
          [247, 196],
        ],
        "#c0824c",
      );
      line(248, 195, 254, 198, "#efb664", 2);
      rect(280, 201, 2, 2, "#e3ae66");
      steam(
        276,
        208 - 23 - 25 - Math.min(4, levels.bakery) * 3 - 3,
        t * 0.64 + 2,
        0.43,
      );
    }
    if (running("packing")) conveyor(372, 208, t);
    if (levels.packing > 1) {
      const busy = running("packing");
      const offset = busy ? Math.sin(t * 0.25) * 5 : 0;
      forklift(
        394 + offset,
        203 - offset * 0.5,
        busy && Math.cos(t * 0.25) < 0 ? -1 : 1,
      );
    }
    plantSignals(levels, state.plantState, running, t, shipments);
    const viewport = cameras.get(canvas);
    viewport.yardEntries = yard
      ? yardFleet(yard, levels, selected, motionLimit.matches, state.focusBay)
      : [];
    if (!yard) drawFreight(levels, shipments);
    shiftLight(state.climate, levels);
    const dest = canvas.getContext("2d");
    dest.setTransform(1, 0, 0, 1, 0, 0);
    dest.imageSmoothingEnabled = false;
    canvas.style.imageRendering = "pixelated";
    dest.fillStyle = ink(palette[r].ground);
    dest.fillRect(0, 0, canvas.width, canvas.height);
    dest.drawImage(
      frame,
      (OX + left) * detail,
      (OY + top) * detail,
      (w / scale) * detail,
      (h / scale) * detail,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    if (yard) yardBadges(dest, viewport, dpr, focus, selected, state.focusBay);
  }
  function anchorPosition(key, v) {
    const l = lots[key],
      z = v.levels[key] ? Math.min(3, v.levels[key]) * 1.5 + 13 : 1;
    return [l.x + (l.b - l.a) * 0.22, l.y - (l.a + l.b) * 0.23 - z];
  }
  function anchors(canvas) {
    const v = cameras.get(canvas);
    if (!v) return {};
    return Object.fromEntries(
      names.map((key) => {
        const [x, y] = anchorPosition(key, v);
        return [key, { x: (x - v.left) * v.scale, y: (y - v.top) * v.scale }];
      }),
    );
  }
  function hit(canvas, clientX, clientY) {
    const v = cameras.get(canvas);
    if (!v) return null;
    const a = canvas.getBoundingClientRect(),
      x = (clientX - a.left) / v.scale + v.left,
      y = (clientY - a.top) / v.scale + v.top;
    let best = 1,
      result = null;
    for (const k of names) {
      const [cx, cy] = anchorPosition(k, v),
        l = lots[k],
        score =
          ((x - cx) / ((l.a + l.b) * 0.53)) ** 2 +
          ((y - cy) / (v.levels[k] ? 30 : 22)) ** 2;
      if (score < best) {
        result = k;
        best = score;
      }
    }
    return result;
  }
  function yardAnchors(canvas) {
    const v = cameras.get(canvas),
      result = { trucks: {}, bays: {} };
    if (!v) return result;
    for (const e of v.yardEntries || []) {
      const xy = { x: (e.x - v.left) * v.scale, y: (e.y - v.top) * v.scale };
      if (e.type === "truck") result.trucks[e.id] = xy;
      else result.bays[e.id] = xy;
    }
    return result;
  }
  function yardHit(canvas, clientX, clientY) {
    const v = cameras.get(canvas);
    if (!v) return null;
    const box = canvas.getBoundingClientRect(),
      px = clientX - box.left,
      py = clientY - box.top;
    const x = px / v.scale + v.left,
      y = py / v.scale + v.top;
    let best = 1,
      result = null,
      label = null;
    for (const e of v.yardEntries || []) {
      const b = e.labelBox,
        hit = { kind: e.type, id: e.id };
      if (b && px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h)
        label = hit;
      const score =
        ((x - e.x) / Math.max(4.5 / v.scale, e.rx)) ** 2 +
        ((y - e.y) / Math.max(5 / v.scale, e.ry)) ** 2;
      if (score < best) {
        best = score;
        result = hit;
      }
    }
    return best < 0.09 ? result : label || result;
  }
  window.FactoryWorld = { draw, anchors, hit, yardAnchors, yardHit };
})();
