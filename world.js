/* Fieldwork • original pixel-art landscape. All coordinates below are world pixels.
   Static scenery is painted once. Carts, livestock, mill sails and workers use a
   separate low-resolution layer so they share the same pixel grid as the terrain. */
(() => {
  "use strict";

  const BW = 850,
    BH = 630,
    OX = 145,
    OY = 145;
  const anchorsWorld = {
    barn: [275, 111],
    mill: [350, 77],
    dairy: [216, 190],
    coop: [381, 168],
    market: [302, 218],
  };
  const hitAreas = {
    barn: [279, 109, 43, 37],
    mill: [350, 74, 27, 36],
    dairy: [217, 195, 49, 29],
    coop: [380, 173, 31, 23],
    market: [302, 219, 32, 24],
  };
  let terrainCanvas, staticCanvas, frameCanvas, brush, random;
  let facilityKey = "",
    plotCanvas,
    plotKey = "";
  const surveyOffsets = [
    [0, 0],
    [-56, 0],
    [0, -48],
    [-56, -48],
  ];
  const plotBounds = { x: 43, y: 44, w: 206, h: 115 };
  let decorationCanvas,
    network = [];
  const emptyTile = {
    crop: "wheat",
    phase: "empty",
    growth: 0,
    watered: false,
    soil: 60,
  };
  const emptyField = { tiles: Array(12).fill(emptyTile) };
  function grid(u, v) {
    return [145 + u - v, 114 + (u + v) / 2];
  }
  function plotSize(count) {
    return (
      window.FarmCrew?.geo?.size?.(count) ||
      (count >= 30 ? [6, 5] : count >= 20 ? [5, 4] : [4, 3])
    );
  }
  function tileCell(index) {
    if (window.FarmCrew?.geo?.cell) return window.FarmCrew.geo.cell(index);
    // Older acres retain their indices when the east column and south row are added.
    if (index < 12) return [index % 4, Math.floor(index / 4)];
    if (index < 15) return [4, index - 12];
    if (index < 20) return [index - 15, 3];
    if (index < 24) return [5, index - 20];
    return [index - 24, 4];
  }
  function tilePoint(plot, index) {
    const geo = window.FarmCrew?.geo;
    if (geo?.cell && geo.tile) return geo.tile(plot, index);
    const [u, v] = surveyOffsets[plot],
      [col, row] = tileCell(index);
    return grid(u + col * 8, v + row * 8);
  }
  function corners(plot, count = 12) {
    const [x, y] = tilePoint(plot, 0),
      [cols, rows] = plotSize(count),
      a = cols * 8,
      b = rows * 8;
    return [
      [x, y - 4],
      [x + a, y + a / 2 - 4],
      [x + a - b, y + (a + b) / 2 - 4],
      [x - b, y + b / 2 - 4],
    ];
  }
  function midpoint(a, b) {
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  }
  function owns(plots, k) {
    return !!plots[k] && plots[k].owned !== false;
  }
  function selectedPlot(crew, plots) {
    return owns(plots, crew?.selected)
      ? crew.selected
      : Math.max(
          0,
          plots.findIndex((p, i) => owns(plots, i)),
        );
  }
  const contexts = new WeakMap();
  const integer = Math.round;
  const choose = (a) => a[Math.floor(random() * a.length)];
  function seeded(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }
  function ctxFor(c) {
    const ctx = c.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(1, 0, 0, 1, OX, OY);
    return ctx;
  }
  function rect(x, y, w, h, color) {
    if (w < 1 || h < 1) return;
    brush.fillStyle = color;
    brush.fillRect(integer(x), integer(y), integer(w), integer(h));
  }
  function line(x0, y0, x1, y1, color, width = 1) {
    x0 = integer(x0);
    x1 = integer(x1);
    y0 = integer(y0);
    y1 = integer(y1);
    const dx = Math.abs(x1 - x0),
      dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1,
      sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    brush.fillStyle = color;
    for (;;) {
      brush.fillRect(x0, y0, width, width);
      if (x0 === x1 && y0 === y1) return;
      const e = 2 * err;
      if (e >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }
  function poly(points, color) {
    // Scan-convert rather than anti-alias; even diagonal rooflines stay crisp.
    const top = Math.ceil(Math.min(...points.map((p) => p[1])));
    const bottom = Math.ceil(Math.max(...points.map((p) => p[1])));
    brush.fillStyle = color;
    for (let y = top; y < bottom; y++) {
      const scan = y + 0.5,
        hits = [];
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [ax, ay] = points[j],
          [bx, by] = points[i];
        if (ay > scan !== by > scan)
          hits.push(ax + ((bx - ax) * (scan - ay)) / (by - ay));
      }
      hits.sort((a, b) => a - b);
      for (let i = 0; i + 1 < hits.length; i += 2) {
        const x = integer(hits[i]),
          w = integer(hits[i + 1]) - x;
        if (w > 0) brush.fillRect(x, y, w, 1);
      }
    }
  }
  function outline(pts, color) {
    pts.forEach((p, i) => line(...p, ...pts[(i + 1) % pts.length], color));
  }
  function ellipse(x, y, rx, ry, color) {
    brush.fillStyle = color;
    for (let k = -Math.ceil(ry); k <= Math.ceil(ry); k++) {
      const w = Math.floor(
        rx * Math.sqrt(Math.max(0, 1 - (k * k) / (ry * ry))),
      );
      brush.fillRect(integer(x - w), integer(y + k), 2 * w + 1, 1);
    }
  }
  function iso(x, y, a, b, color) {
    poly(
      [
        [x, y],
        [x - a, y - a / 2],
        [x - a + b, y - (a + b) / 2],
        [x + b, y - b / 2],
      ],
      color,
    );
  }
  function block(x, y, a, b, h, top, light, shade) {
    poly(
      [
        [x, y],
        [x - a, y - a / 2],
        [x - a, y - a / 2 - h],
        [x, y - h],
      ],
      light,
    );
    poly(
      [
        [x, y],
        [x + b, y - b / 2],
        [x + b, y - b / 2 - h],
        [x, y - h],
      ],
      shade,
    );
    iso(x, y - h, a, b, top);
  }
  const landscapes = {
    Spring: {
      grass: "#a1bb72",
      lawns: ["#a7bf75", "#98b66c", "#a6bc70", "#9db86e", "#a9bf77"],
      tufts: ["#8aa664", "#92ab66", "#b8ca80", "#a8be71"],
      flowers: ["#e3d491", "#eedb92", "#e9e9c1", "#cbc8ac"],
    },
    Summer: {
      grass: "#a7b86f",
      lawns: ["#acbd73", "#9fb36c", "#b0ba71", "#a3b36a", "#b1c078"],
      tufts: ["#90a665", "#9cab68", "#bdc780", "#acba71"],
      flowers: ["#e9cb80", "#e2d38d", "#e8ddad", "#d9c396"],
    },
    Autumn: {
      grass: "#b2b180",
      lawns: ["#b9b783", "#a9a979", "#b5ae79", "#afa978", "#beb989"],
      tufts: ["#969668", "#a4a271", "#c6bf92", "#aeb17c"],
      flowers: ["#b9a177", "#c4ae7b", "#c1a977", "#d8bf8f"],
    },
    Winter: {
      grass: "#b7c4ad",
      lawns: ["#c0cbb5", "#aebba3", "#b5c3ac", "#b1bfa7", "#c0cab4"],
      tufts: ["#9daa94", "#adb99d", "#d5dccc", "#b1bda7"],
      flowers: ["#cbd5c1", "#dae0d1", "#d2dac9", "#c4ceba"],
    },
  };
  let landscape = landscapes.Spring,
    currentSeason = "";
  function streamX(y) {
    // In the survey area the stream bends around the largest western plot.
    const inset = 30 * Math.exp(-((y - 99) ** 2) / (2 * 25 ** 2));
    return (
      46 +
      Math.sin((y + 50) / 66) * 12 +
      Math.sin(y / 26) * 9 +
      y * 0.14 -
      inset
    );
  }
  function rock(x, y, s = 1) {
    const pts = [
      [-6, 0],
      [-5, -3],
      [-2, -5],
      [2, -5],
      [5, -3],
      [6, 0],
      [3, 2],
      [-3, 2],
    ];
    const shape = pts.map(([a, b]) => [x + a * s, y + b * s]);
    ellipse(x + 1, y + 1, 6 * s, 2 * s, "#80925e");
    poly(shape, "#8a9886");
    poly(
      [
        [-6, 0],
        [-4, -3],
        [-2, -5],
        [2, -5],
        [3, -3],
        [-1, -2],
      ].map(([a, b]) => [x + a * s, y + b * s]),
      "#c1c7ab",
    );
    line(x + 2 * s, y, x + 4 * s, y - s, "#63776a");
  }
  function terrain() {
    rect(-OX, -OY, BW, BH, landscape.grass);
    const { lawns, tufts, flowers } = landscape;
    for (let n = 0; n < 520; n++) {
      const x = random() * BW - OX,
        y = random() * BH - OY;
      const a = 8 + random() * 33,
        b = 9 + random() * 39;
      poly(
        [
          [x - a, y],
          [x - a * 0.8, y - 3],
          [x - a * 0.44, y - 8],
          [x, y - 9],
          [x + b * 0.4, y - 5],
          [x + b, y],
          [x + b * 0.6, y + 4],
          [x, y + 7],
          [x - a * 0.5, y + 5],
        ],
        choose(lawns),
      );
    }
    for (let n = 0; n < 10500; n++) {
      const x = integer(random() * BW - OX),
        y = integer(random() * BH - OY);
      if (random() < 0.23) {
        line(x - 2, y - 2, x, y, tufts[0]);
        rect(x + 1, y - 2, 1, 2, tufts[1]);
        rect(x - 2, y - 3, 1, 1, tufts[2]);
      } else rect(x, y, 1 + random() * 2, 1, choose(tufts));
    }
    for (let n = 0; n < 760; n++) {
      const x = random() * BW - OX,
        y = random() * BH - OY;
      for (let a = 0; a < 2 + random() * 6; a++) {
        const fx = x + (random() - 0.5) * 15,
          fy = y + (random() - 0.5) * 7;
        rect(fx, fy, 1, 2, tufts[0]);
        rect(fx, fy - 1, 2, 1, choose(flowers));
      }
    }
    for (let y = -OY; y < BH - OY; y++) {
      const x = integer(streamX(y)),
        breadth = 30 + integer(4 * Math.sin(y / 26));
      const jag = Math.round(1.1 * Math.sin(y * 0.87) + Math.sin(y * 0.27));
      rect(x - breadth - 4 + jag, y, breadth + 9, 1, "#839b67");
      rect(x - breadth - 3 + jag, y, breadth + 7, 1, "#c5bd90");
      rect(x - breadth - 2 + jag, y, breadth + 4, 1, "#92aaa0");
      rect(x - breadth + jag, y, breadth, 1, "#7faeb0");
      rect(x - breadth + 2 + jag, y, breadth - 5, 1, "#73a6ae");
      rect(x - breadth + 6 + jag, y, breadth - 12, 1, "#659ea7");
      if (y % 3 === 0) rect(x - 3 + jag, y, 2, 1, "#b5ccbb");
    }
    for (let n = 0; n < 480; n++) {
      const y = random() * BH - OY,
        x = streamX(y) - 4 - random() * 23;
      rect(
        x,
        y,
        1 + random() * 5,
        1,
        choose(["#85b4b8", "#82b0b2", "#70a9ab", "#98bfbd"]),
      );
      if (n % 5 === 0) rect(x - 2, y + 1, 3, 1, "#9bc1be");
    }
    for (let n = 0; n < 125; n++) {
      const y = random() * BH - OY,
        x = streamX(y) + (random() > 0.45 ? 3 : -33) + (random() - 0.5) * 5;
      if (n % 3 === 0) rock(x, y, 0.45 + random() * 0.42);
      else {
        rect(x, y - 3, 1, 5, "#738e64");
        line(x, y, x - 3, y - 4, "#849a64");
        rect(x - 1, y - 6, 1, 3, "#997b51");
      }
    }
  }
  const fallbackRoads = [
    {
      id: "county",
      type: "freight",
      points: [
        [-110, 284],
        [152, 153],
        [218, 186],
        [275, 157],
      ],
    },
    {
      id: "market",
      type: "freight",
      points: [
        [275, 157],
        [346, 193],
        [292, 231],
      ],
    },
    {
      id: "mill",
      type: "road",
      points: [
        [275, 157],
        [367, 111],
        [349, 102],
      ],
    },
    {
      id: "dairy",
      type: "road",
      points: [
        [218, 186],
        [238, 205],
      ],
    },
    {
      id: "coop",
      type: "road",
      points: [
        [346, 193],
        [375, 187],
      ],
    },
    {
      id: "dock",
      type: "road",
      points: [
        [275, 157],
        [278, 147],
      ],
    },
    {
      id: "fields",
      type: "lane",
      points: [
        grid(-56, 39),
        grid(48, 39),
        [190, 164],
        [238, 140],
        [254, 148],
        [278, 147],
      ],
    },
    {
      id: "north-lane",
      type: "lane",
      points: [grid(-56, -9), grid(48, -9), grid(48, 39)],
    },
  ];
  function getRoads(crew) {
    const roads =
      crew?.roads && window.FarmCrew?.geo?.roads
        ? window.FarmCrew.geo.roads(crew)
        : fallbackRoads;
    return roads.filter((e) => Array.isArray(e.points) && e.points.length > 1);
  }
  function surfaceStyle(edge, crew) {
    const grade = Math.max(
      1,
      Math.min(3, edge.grade || crew?.roads?.surface || 1),
    );
    const disabled = edge.enabled === false;
    const width =
      { lane: 1.9, road: 3.3, freight: 4.1, upgrade: 2.8 }[edge.type] || 3;
    const tones = disabled
      ? ["#a2a77f", "#b9b78e", "#b5b48c"]
      : grade === 3
        ? ["#8a9a89", "#b0b8a6", "#c3cab7"]
        : grade === 2
          ? ["#a6a48a", "#c1bda7", "#d2ceba"]
          : ["#ada67a", "#c4b38a", "#ddcca1"];
    return { width, tones, grade, disabled };
  }
  function ribbon(a, b, r, color) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      n = Math.hypot(dx, dy);
    if (!n) return;
    const nx = (-dy * r) / n,
      ny = (dx * r) / n;
    poly(
      [
        [a[0] + nx, a[1] + ny],
        [b[0] + nx, b[1] + ny],
        [b[0] - nx, b[1] - ny],
        [a[0] - nx, a[1] - ny],
      ],
      color,
    );
    ellipse(a[0], a[1], r, r, color);
    ellipse(b[0], b[1], r, r, color);
  }
  function paintRoads(roads, crew) {
    const edges = roads.map((e) => ({ edge: e, ...surfaceStyle(e, crew) }));
    // Across all edges, join shoulders first, then beds and surfaces. No seams
    // or end caps remain in the middle of a busy junction.
    for (let layer = 0; layer < 3; layer++)
      for (const { edge, width, tones } of edges) {
        const r = Math.max(0.7, width - [0, 0.65, 1.35][layer]);
        for (let j = 1; j < edge.points.length; j++)
          ribbon(edge.points[j - 1], edge.points[j], r, tones[layer]);
      }
    for (const { edge, width, grade, disabled } of edges) {
      for (let j = 1; j < edge.points.length; j++) {
        const a = edge.points[j - 1],
          b = edge.points[j],
          dx = b[0] - a[0],
          dy = b[1] - a[1],
          n = Math.hypot(dx, dy);
        if (!n) continue;
        const nx = -dy / n,
          ny = dx / n;
        for (let k = 3; k < n; k += grade === 3 ? 6 : 4) {
          const f = k / n,
            off = (random() - 0.5) * Math.max(1, width - 1);
          const x = a[0] + f * dx + off * nx,
            y = a[1] + f * dy + off * ny;
          if (grade === 3 && !disabled)
            line(x - nx, y - ny, x + nx, y + ny, "#b0baaa");
          else
            rect(
              x,
              y,
              1 + (k % 3 === 0),
              1,
              disabled ? "#a6ad82" : grade === 2 ? "#b9b5a0" : "#c9b995",
            );
        }
      }
      if (disabled) {
        const [x, y] = edge.points[Math.floor((edge.points.length - 1) / 2)];
        rect(x - 2, y - 3, 1, 4, "#887957");
        rect(x + 3, y - 3, 1, 4, "#887957");
        rect(x - 3, y - 4, 8, 2, "#d6bc8b");
        rect(x - 2, y - 4, 2, 2, "#ae7660");
        rect(x + 2, y - 4, 2, 2, "#ae7660");
      }
    }
  }
  function bridge(roads) {
    // A road may cross water on any bearing. Draw the actual crossing along
    // the same polyline followed by vehicles, including its rails and deck.
    for (const { points } of roads)
      for (let j = 1; j < points.length; j++) {
        const a = points[j - 1],
          b = points[j],
          dx = b[0] - a[0],
          dy = b[1] - a[1],
          n = Math.hypot(dx, dy);
        if (!n) continue;
        const ux = dx / n,
          uy = dy / n,
          nx = -uy,
          ny = ux;
        let start = null,
          end = null;
        for (let k = 0; k <= n; k++) {
          const x = a[0] + ux * k,
            y = a[1] + uy * k,
            shore = streamX(y);
          if (x < shore + 1 && x > shore - 34) {
            if (start === null) start = k;
            end = k;
          }
        }
        if (start === null || end - start < 9) continue;
        const at = (d, o) => [a[0] + ux * d + nx * o, a[1] + uy * d + ny * o];
        start = Math.max(0, start - 2);
        end = Math.min(n, end + 2);
        poly(
          [at(start, -4.5), at(end, -4.5), at(end, 4.5), at(start, 4.5)],
          "#987b58",
        );
        for (let k = start; k < end; k += 2.8)
          line(...at(k, -4), ...at(k, 4), k % 2 < 1 ? "#c2a274" : "#b19166");
        for (const o of [-4.5, 4.5]) {
          const p = at(start, o),
            q = at(end, o);
          line(p[0], p[1] - 4, q[0], q[1] - 4, "#78664c", 2);
          line(p[0], p[1] - 5, q[0], q[1] - 5, "#c3a777");
          const count = Math.max(2, Math.round((end - start) / 11));
          for (let i = 0; i <= count; i++) {
            const [x, y] = at(start + ((end - start) * i) / count, o);
            rect(x - 1, y - 6, 2, 7, "#96794f");
            rect(x - 1, y - 7, 2, 2, "#d2b889");
          }
        }
      }
  }
  function fence(x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0),
      n = Math.max(1, Math.round(d / 13));
    for (const z of [3, 6]) {
      line(x0, y0 - z, x1, y1 - z, "#735e45", 2);
      line(x0, y0 - z, x1, y1 - z, "#c5aa77");
    }
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n,
        y = y0 + ((y1 - y0) * i) / n;
      rect(x - 1, y - 8, 3, 9, "#866947");
      rect(x - 1, y - 8, 1, 8, "#b08c5d");
      rect(x - 1, y - 9, 3, 2, "#d2ba87");
    }
  }
  function conifer(x, y, s, palette) {
    const pine =
      palette ||
      choose([
        ["#537654", "#45674e", "#6c8e60", "#81a16c"],
        ["#4e7655", "#3f674f", "#638c60", "#7c9e6b"],
        ["#60815a", "#4e7053", "#76955e", "#8da46b"],
      ]);
    const shape = (pts) => pts.map(([xx, yy]) => [x + xx * s, y + yy * s]);
    ellipse(x + 3 * s, y + 1, 9 * s, 3 * s, "#859e68");
    rect(x - 1 * s, y - 9 * s, 3 * s, 10 * s, "#745f48");
    rect(x - 1 * s, y - 6 * s, s, 6 * s, "#997d57");
    poly(
      shape([
        [-11, -8],
        [-8, -12],
        [-10, -12],
        [-6, -18],
        [-7, -18],
        [-3, -24],
        [-4, -24],
        [0, -33],
        [3, -25],
        [2, -25],
        [6, -20],
        [5, -19],
        [8, -15],
        [7, -14],
        [12, -9],
        [8, -9],
        [10, -7],
        [3, -6],
        [-3, -7],
        [-7, -6],
      ]),
      pine[1],
    );
    poly(
      shape([
        [-10, -10],
        [-7, -15],
        [-8, -15],
        [-4, -21],
        [-5, -21],
        [-1, -30],
        [1, -31],
        [2, -25],
        [0, -25],
        [4, -20],
        [2, -21],
        [6, -15],
        [4, -15],
        [8, -10],
        [3, -11],
        [5, -8],
        [-2, -9],
        [-1, -7],
        [-6, -9],
      ]),
      pine[0],
    );
    poly(
      shape([
        [-8, -11],
        [-3, -18],
        [-5, -17],
        [-1, -24],
        [-2, -23],
        [0, -30],
        [2, -24],
        [0, -23],
        [1, -18],
        [-1, -18],
        [1, -13],
        [-3, -14],
        [-2, -10],
        [-6, -12],
      ]),
      pine[2],
    );
    line(x - 3 * s, y - 18 * s, x - s, y - 21 * s, pine[3]);
    rect(x - 5 * s, y - 13 * s, 2 * s, s, pine[3]);
  }
  function oak(x, y, s, warm = false) {
    const p =
      currentSeason === "Autumn"
        ? warm
          ? ["#8c7653", "#a78956", "#c59a63", "#ddad73"]
          : ["#807d55", "#a19659", "#bca764", "#d1b77a"]
        : currentSeason === "Winter"
          ? ["#7f8e79", "#95a18a", "#abb79f", "#c9d2b8"]
          : warm
            ? ["#667c4c", "#829650", "#99a859", "#b6b66c"]
            : choose([
                ["#577d50", "#71935a", "#8ca763", "#a3b773"],
                ["#5d8150", "#809d5a", "#99ae61", "#b1be73"],
                ["#5a7f56", "#739660", "#8fae6d", "#a7b97c"],
              ]);
    ellipse(x + 3 * s, y + 1, 12 * s, 3 * s, "#859f66");
    const q = (pts) => pts.map(([xx, yy]) => [x + xx * s, y + yy * s]);
    poly(
      q([
        [-2, 0],
        [-1, -12],
        [-4, -16],
        [-4, -19],
        [0, -15],
        [3, -20],
        [4, -18],
        [2, -12],
        [2, -1],
        [4, 1],
      ]),
      "#715f47",
    );
    line(x, y - 8 * s, x + s, y - 1 * s, "#a18355");
    const lobes = [
      [-8, -16, 7, 5],
      [-6, -21, 7, 7],
      [0, -24, 8, 7],
      [7, -21, 7, 6],
      [10, -16, 6, 5],
      [5, -13, 7, 6],
      [-2, -14, 8, 6],
    ];
    for (const [a, b, c, d] of lobes)
      ellipse(x + a * s, y + b * s, c * s, d * s, p[0]);
    for (const [a, b, c, d] of lobes)
      ellipse(x + (a - 1) * s, y + (b - 1) * s, (c - 1) * s, (d - 1) * s, p[1]);
    for (const [a, b, c, d] of [
      [-9, -20, 5, 3],
      [-5, -24, 6, 4],
      [0, -27, 6, 4],
      [5, -23, 4, 3],
      [-1, -18, 5, 3],
      [6, -16, 4, 2],
    ])
      ellipse(x + a * s, y + b * s, c * s, d * s, p[2]);
    for (const [a, b] of [
      [-10, -22],
      [-5, -27],
      [0, -30],
      [3, -26],
      [-3, -19],
      [5, -24],
    ])
      rect(x + a * s, y + b * s, 3 * s, s, p[3]);
    for (const [a, b] of [
      [4, -20],
      [8, -17],
      [-6, -17],
      [1, -13],
      [7, -13],
    ])
      rect(x + a * s, y + b * s, 2 * s, s, p[0]);
  }
  function woodland() {
    const trees = [];
    function grove(cx, cy, rx, ry, count) {
      for (let i = 0; i < count; i++) {
        const rad = Math.sqrt(random()),
          angle = random() * Math.PI * 2;
        const x = cx + Math.cos(angle) * rx * rad,
          y = cy + Math.sin(angle) * ry * rad;
        if (x > streamX(y) - 37 && x < streamX(y) + 6) continue;
        trees.push([x, y, 0.69 + random() * 0.58, random() < 0.48]);
      }
    }
    grove(-38, 80, 60, 130, 125);
    grove(-12, 250, 53, 104, 88);
    grove(157, 23, 62, 21, 54);
    grove(231, 4, 47, 21, 38);
    grove(444, 40, 54, 27, 47);
    grove(508, 105, 54, 47, 66);
    grove(522, 232, 68, 38, 63);
    grove(409, 293, 80, 30, 72);
    grove(133, 280, 54, 25, 42);
    grove(85, 149, 11, 10, 8);
    grove(97, 5, 25, 22, 13);
    grove(619, 20, 62, 141, 74);
    grove(299, -56, 100, 38, 87);
    grove(301, 395, 119, 49, 110);
    trees.sort((a, b) => a[1] - b[1]);
    for (const [x, y, s, pine] of trees)
      pine ? conifer(x, y, s) : oak(x, y, s, random() < 0.12);
  }
  function hay(x, y, s = 1) {
    const a = 7 * s,
      b = 8 * s,
      h = 5 * s;
    block(x, y, a, b, h, "#e4c270", "#c8a358", "#a1884b");
    for (const i of [0.27, 0.75]) {
      line(
        x - a * i,
        y - (a * i) / 2,
        x - a * i,
        y - (a * i) / 2 - h,
        "#877950",
      );
      line(
        x - a * i,
        y - (a * i) / 2 - h,
        x - a * i + b,
        y - (a * i) / 2 - h - b / 2,
        "#a49462",
      );
    }
    rect(x - a + 1, y - a / 2 - h + 2, 2, 1, "#e0b967");
  }
  function crate(x, y, a = 6, b = 6, produce) {
    block(x, y, a, b, 5, "#bea06a", "#ab8759", "#876b4a");
    for (const h of [1, 4]) {
      line(x - a, y - a / 2 - h, x, y - h, "#d1ae75");
      line(x, y - h, x + b, y - b / 2 - h, "#9e8056");
    }
    line(x - a + 1, y - a / 2 - 1, x - 2, y - 5, "#876d4b");
    if (produce) {
      iso(x, y - 5, a - 1, b - 1, "#716343");
      for (let i = 1; i < a - 1; i += 2)
        for (let j = 1; j < b - 1; j += 2)
          rect(x - i + j, y - 6 - (i + j) / 2, 2, 2, produce[(i + j) % 3]);
    }
  }
  function barrel(x, y, s = 1) {
    ellipse(x + 1, y, 4 * s, 2 * s, "#8f935f");
    rect(x - 3 * s, y - 7 * s, 7 * s, 7 * s, "#a88759");
    rect(x - 3 * s, y - 6 * s, 2 * s, 6 * s, "#bb9866");
    rect(x + 2 * s, y - 6 * s, 2 * s, 6 * s, "#866e50");
    for (const v of [-5, -2]) rect(x - 3 * s, y + v * s, 7 * s, s, "#807d65");
    ellipse(x, y - 7 * s, 3 * s, 1.5 * s, "#c3a272");
    rect(x - 2 * s, y - 7 * s, 4 * s, s, "#b08d60");
  }
  function tuft(x, y) {
    line(x, y, x - 3, y - 4, "#859953");
    line(x, y, x + 2, y - 5, "#738b51");
    line(x, y, x, y - 5, "#9daf67");
  }
  const barnPalette = {
    front: "#c16046",
    side: "#aa4d39",
    seam: "#a34c39",
    light: "#d57b57",
    back: "#a44f3e",
    dark: "#854437",
    trim: "#e8d9af",
    trimShade: "#cbbd97",
    roof: "#be6751",
    roofLight: "#d28261",
    roofShade: "#a54e40",
    ridge: "#e39b74",
    eave: "#76483b",
    window: "#435e5b",
    glass: "#80a19a",
  };
  const shedPalette = {
    front: "#c5a77a",
    side: "#a48a60",
    seam: "#ac8c60",
    light: "#dac29a",
    back: "#9d815c",
    dark: "#7f6c50",
    trim: "#ede0b7",
    trimShade: "#d2c39b",
    roof: "#687e66",
    roofLight: "#83947a",
    roofShade: "#576c5a",
    ridge: "#a0ab87",
    eave: "#5d6653",
    window: "#4d685d",
    glass: "#8fa99a",
  };
  const coopPalette = {
    ...shedPalette,
    front: "#e5c491",
    side: "#c3a374",
    light: "#edd3a9",
    seam: "#c1a077",
    roof: "#a26747",
    roofLight: "#ba8157",
    roofShade: "#8e5940",
    ridge: "#cf9463",
  };
  function building(x, y, a, b, h, g, p, kind) {
    const lx = x - a,
      ly = y - a / 2,
      top = y - h;
    const at = (u, z, right = false) =>
      right
        ? [x + b * u, y - (b * u) / 2 - z]
        : [lx + a * u, ly + (a * u) / 2 - z];
    const pane = (from, to, base, height, color, right = false) => {
      poly(
        [
          at(from, base, right),
          at(to, base, right),
          at(to, base + height, right),
          at(from, base + height, right),
        ],
        color,
      );
    };
    const stroke = (u1, z1, u2, z2, c, right = false, w = 1) =>
      line(...at(u1, z1, right), ...at(u2, z2, right), c, w);
    // Shadow, foundation stones and two separately lit clapboard walls.
    iso(x + 3, y + 3, a + 1, b + 1, "#8a9c67");
    block(x, y, a, b, 3, "#bcb9a0", "#a99e84", "#92977e");
    block(x, y - 2, a, b, h - 2, p.back, p.front, p.side);
    for (let j = 2; j < a; j += 3) {
      stroke(j / a, 3, j / a, h - 1, p.seam);
      if (j % 2 === 0) stroke((j + 1) / a, 4, (j + 1) / a, h - 2, p.light);
    }
    for (let j = 3; j < b; j += 4) stroke(j / b, 3, j / b, h - 1, p.dark, true);
    for (const side of [false, true]) {
      stroke(0, 1, 1, 1, p.dark, side);
      stroke(0, 3, 1, 3, side ? p.trimShade : p.trim, side);
      stroke(0, h - 2, 1, h - 2, side ? p.trimShade : p.trim, side);
      stroke(0, 2, 0, h, side ? p.trimShade : p.trim, side, 2);
      stroke(0.98, 2, 0.98, h, side ? p.trimShade : p.trim, side, 2);
    }
    if (kind === "barn") {
      pane(0.15, 0.87, 2, h * 0.75, p.dark);
      for (let j = 0.2; j < 0.86; j += 0.1) stroke(j, 3, j, h * 0.73, p.front);
      for (const u of [0.16, 0.51, 0.86])
        stroke(u, 3, u, h * 0.76, p.trim, false, 2);
      stroke(0.16, 3, 0.86, 3, p.trim);
      stroke(0.16, h * 0.76, 0.86, h * 0.76, p.trim, false, 2);
      for (const [a, b] of [
        [0.19, 0.49],
        [0.55, 0.84],
      ]) {
        stroke(a, 4, b, h * 0.7, p.trim);
        stroke(a, h * 0.7, b, 4, p.trim);
      }
      for (const u of [0.22, 0.62]) {
        pane(u, u + 0.22, 10, 8, p.trimShade, true);
        pane(u + 0.03, u + 0.19, 11, 6, p.window, true);
        pane(u + 0.045, u + 0.105, 14, 3, p.glass, true);
        stroke(u + 0.11, 11, u + 0.11, 17, p.trimShade, true);
        stroke(u + 0.02, 14, u + 0.2, 14, p.trimShade, true);
        stroke(u - 0.02, 9, u + 0.24, 9, p.trimShade, true);
      }
    } else {
      pane(0.32, 0.72, 2, h * 0.72, p.dark);
      for (let j = 0.38; j < 0.7; j += 0.13) stroke(j, 3, j, h * 0.7, p.back);
      stroke(0.31, 2, 0.31, h * 0.79, p.trim);
      stroke(0.72, 2, 0.72, h * 0.79, p.trim);
      stroke(0.3, h * 0.8, 0.74, h * 0.8, p.trim);
      pane(0.28, 0.69, 4, h * 0.5, p.trimShade, true);
      pane(0.33, 0.64, 5, h * 0.5 - 2, p.window, true);
      stroke(0.48, 5, 0.48, 4 + h * 0.5, p.trimShade, true);
    }
    const left = [lx - 2, ly - h],
      front = [x + 2, top + 1],
      peak = [lx + a / 2, ly + a / 4 - h - g];
    const farLeft = [left[0] + b + 3, left[1] - b / 2 - 1.5];
    const farFront = [front[0] + b + 3, front[1] - b / 2 - 1.5];
    const farPeak = [peak[0] + b + 3, peak[1] - b / 2 - 1.5];
    poly([left, farLeft, farPeak, peak], p.roofLight);
    poly([peak, farPeak, farFront, front], p.roof);
    function interp(v, w, r) {
      return [v[0] + (w[0] - v[0]) * r, v[1] + (w[1] - v[1]) * r];
    }
    for (let z = 3; z < g + a / 2; z += 4) {
      const r = z / (g + a / 2);
      line(
        ...interp(peak, front, r),
        ...interp(farPeak, farFront, r),
        p.roofShade,
      );
      if (z % 3 === 0)
        line(
          ...interp(peak, front, r + 0.03),
          ...interp(farPeak, farFront, r + 0.03),
          p.roofLight,
        );
    }
    for (let j = 3; j < b; j += 6) {
      const r = j / (b + 3),
        fp = interp(peak, farPeak, r),
        fe = interp(front, farFront, r);
      for (let k = (j % 3) * 0.08 + 0.1; k < 0.9; k += 0.28)
        line(...interp(fp, fe, k), ...interp(fp, fe, k + 0.08), p.roofLight);
    }
    line(...front, ...farFront, p.eave, 2);
    line(...peak, ...farPeak, p.ridge, 2);
    poly([[lx, ly - h + 1], [x, top + 1], peak], p.front);
    for (let k = 4; k < a - 2; k += 4) {
      const u = k / a,
        z = (1 - Math.abs(2 * u - 1)) * g;
      stroke(u, h, u, h + z - 2, p.seam);
    }
    stroke(0, h - 1, 1, h - 1, p.trim, false, 2);
    if (kind === "barn") {
      const cx = peak[0],
        cy = ly + a / 4 - h - g * 0.35;
      rect(cx - 4, cy - 4, 8, 6, p.trim);
      rect(cx - 3, cy - 3, 6, 4, p.window);
      rect(cx - 3, cy - 3, 2, 2, p.glass);
      rect(cx, cy - 4, 1, 6, p.trim);
      rect(cx - 4, cy - 1, 8, 1, p.trim);
    }
    line(...left, ...peak, p.eave, 2);
    line(...peak, ...front, p.eave, 2);
    line(left[0], left[1] - 1, peak[0], peak[1] - 1, p.trim, 2);
    line(peak[0], peak[1] - 1, front[0], front[1] - 1, p.trim, 2);
  }
  function silo(x, y, r = 10, h = 30) {
    ellipse(x + 2, y + 2, r + 1, 4, "#8b9a69");
    rect(x - r, y - h, r * 2 + 1, h, "#c4c4ad");
    rect(x - r, y - h, 3, h, "#a5b0a0");
    rect(x - r + 3, y - h, 3, h, "#dcd8bf");
    rect(x - r + 6, y - h, 4, h, "#e5dfc6");
    rect(x + r - 4, y - h, 4, h, "#a9b29c");
    ellipse(x, y, r, 3, "#bfc3a9");
    for (let i = 3; i < h - 1; i += 7) {
      for (let k = -r; k <= r; k++) {
        const yy =
          y - i + integer(2 * Math.sqrt(Math.max(0, 1 - (k * k) / (r * r))));
        rect(x + k, yy, 1, 1, "#a5ad9b");
      }
    }
    ellipse(x, y - h, r + 1, 3, "#718378");
    poly(
      [
        [x - r - 1, y - h],
        [x - r + 1, y - h - 5],
        [x - 4, y - h - 9],
        [x + 1, y - h - 10],
        [x + 7, y - h - 6],
        [x + r + 1, y - h],
      ],
      "#899b93",
    );
    poly(
      [
        [x - r, y - h - 1],
        [x - r + 2, y - h - 5],
        [x - 4, y - h - 8],
        [x, y - h - 9],
        [x - 2, y - h - 4],
        [x - 4, y - h],
      ],
      "#afbbb0",
    );
    line(x + 1, y - h - 9, x + 6, y - h - 2, "#778e83");
    rect(x - 2, y - h - 12, 4, 2, "#6f8175");
    for (const k of [0, 3]) rect(x + r - 3 + k, y - h + 1, 1, h - 1, "#768679");
    for (let i = 2; i < h; i += 4) rect(x + r - 3, y - i, 4, 1, "#7a897d");
  }
  function mill() {
    const x = 350,
      y = 104;
    ellipse(x + 2, y, 18, 5, "#8b9e67");
    poly(
      [
        [x - 12, y - 1],
        [x - 9, y - 34],
        [x + 4, y - 39],
        [x + 13, y - 35],
        [x + 15, y - 4],
        [x + 8, y + 1],
        [x - 3, y + 3],
      ],
      "#ab9c7b",
    );
    poly(
      [
        [x - 12, y - 1],
        [x - 8, y - 34],
        [x + 4, y - 37],
        [x + 7, y],
        [x - 3, y + 3],
      ],
      "#dbcc9f",
    );
    poly(
      [
        [x - 9, y - 2],
        [x - 7, y - 30],
        [x - 4, y - 31],
        [x - 4, y + 1],
      ],
      "#e4d6ae",
    );
    for (let k = 0; k < 38; k++) {
      const xx = x - 8 + random() * 18,
        yy = y - 3 - random() * 28;
      rect(
        xx,
        yy,
        1 + random() * 3,
        1,
        choose(["#b6a780", "#c6b58c", "#e4d6b1"]),
      );
    }
    rect(x - 5, y - 11, 7, 12, "#9d8464");
    rect(x - 4, y - 10, 5, 10, "#77684d");
    rect(x - 5, y - 11, 6, 1, "#e4d6ad");
    rect(x - 2, y - 8, 1, 6, "#9e845e");
    rect(x + 5, y - 27, 4, 7, "#a99571");
    rect(x + 6, y - 26, 2, 5, "#627c75");
    poly(
      [
        [x - 12, y - 33],
        [x - 10, y - 39],
        [x - 6, y - 44],
        [x - 2, y - 48],
        [x + 3, y - 47],
        [x + 8, y - 43],
        [x + 14, y - 37],
        [x + 13, y - 34],
        [x + 3, y - 32],
      ],
      "#9b5845",
    );
    poly(
      [
        [x - 11, y - 36],
        [x - 7, y - 42],
        [x - 1, y - 47],
        [x + 2, y - 46],
        [x, y - 43],
        [x - 4, y - 36],
      ],
      "#c78562",
    );
    line(x - 12, y - 34, x + 1, y - 32, "#805443");
    line(x + 1, y - 32, x + 14, y - 36, "#805443");
    rect(x - 2, y - 50, 3, 4, "#766c53");
    crate(x + 16, y + 1);
    barrel(x + 11, y + 5);
    hay(x + 24, y - 3, 0.7);
  }
  function market() {
    const x = 303,
      y = 233,
      a = 23,
      b = 21;
    iso(x + 4, y + 4, a + 1, b + 2, "#8c9d67");
    block(x, y, a, b, 3, "#bc9f70", "#a08156", "#94764f");
    for (let j = 3; j < b; j += 4)
      line(x - a + j, y - a / 2 - j / 2 - 3, x + j, y - j / 2 - 3, "#ab8b60");
    for (const [xx, yy] of [
      [x - a, y - a / 2],
      [x - a + b, y - (a + b) / 2],
      [x + b, y - b / 2],
      [x, y],
    ]) {
      rect(xx - 1, yy - 21, 2, 21, "#826f4e");
      rect(xx - 1, yy - 20, 1, 18, "#c29f6c");
    }
    block(x, y - 3, a, b * 0.32, 5, "#c6a775", "#a9895a", "#876f4f");
    for (let i = 0; i < 3; i++) {
      const col = [
        ["#d49c55", "#d8aa62", "#d99d50"],
        ["#a95943", "#c56d4a", "#d47b4e"],
        ["#819856", "#91a85b", "#a8b568"],
      ][i];
      crate(x - i * 6 - 2, y - i * 3 - 9, 5, 5, col);
    }
    const left = [x - a - 3, y - a / 2 - 22],
      front = [x + 2, y - 22],
      back = [x - a + b, y - (a + b) / 2 - 26],
      right = [x + b + 2, y - b / 2 - 26];
    const mix = (p, q, f) => [
      p[0] + (q[0] - p[0]) * f,
      p[1] + (q[1] - p[1]) * f,
    ];
    for (let j = 0; j < 7; j++) {
      const a = mix(left, front, j / 7),
        b = mix(left, front, (j + 1) / 7),
        c = mix(back, right, (j + 1) / 7),
        d = mix(back, right, j / 7);
      poly([a, b, c, d], j % 2 ? "#f1dfac" : "#ce835c");
      poly(
        [a, b, [b[0], b[1] + 4], [a[0], a[1] + 4]],
        j % 2 ? "#decb9e" : "#b8674d",
      );
    }
    line(...back, ...right, "#a98760");
    line(...right, ...front, "#9a7957");
    barrel(x + b + 3, y - b / 2 + 1);
    crate(x + a - 2, y + 3, 6, 6, ["#9baa60", "#b1bb66", "#abb266"]);
    crate(x - a - 5, y - a / 2, 5, 5);
  }
  function cow(x, y, flip = 1, phase = 0, brown = false) {
    const base = brown ? "#cfa879" : "#e3dfc0",
      patches = brown ? "#976b4d" : "#4e5750";
    const pt = (a, b) => [x + flip * a, y + b],
      r = (a, b, w, h, c) =>
        rect(x + (flip > 0 ? a : -a - w + 1), y + b, w, h, c);
    ellipse(x + 1, y + 1, 8, 2, "#8e9f69");
    r(-5, -3, 2, 5, "#6a6551");
    r(2, -3, 2, 5, "#6a6551");
    r(-4, -3, 2, 4, "#bbb99d");
    r(4, -3, 2, 4, "#c5c1a5");
    poly(
      [
        [-7, -7],
        [-5, -9],
        [1, -9],
        [4, -8],
        [6, -7],
        [6, -4],
        [3, -2],
        [-4, -3],
        [-7, -4],
      ].map((p) => pt(...p)),
      patches,
    );
    r(-5, -8, 5, 4, base);
    r(-3, -6, 5, 3, base);
    r(1, -8, 3, 3, base);
    r(-3, -8, 2, 2, patches);
    r(1, -4, 2, 2, patches);
    const dip = Math.sin(phase) > 0.62 ? 2 : 0;
    r(4, -9 + dip, 4, 2, patches);
    r(5, -8 + dip, 4, 4, base);
    r(7, -6 + dip, 3, 2, "#c8aa8f");
    r(7, -8 + dip, 1, 1, "#424d45");
    r(8, -10 + dip, 1, 2, "#d2be91");
    r(3, -9 + dip, 2, 2, patches);
    line(...pt(-6, -7), ...pt(-8, -4), "#655e4c");
    r(-8, -4, 1, 3, patches);
  }
  function hen(x, y, dir, t, brown = false) {
    const p = brown ? "#b77a4e" : "#ece1ba";
    ellipse(x, y + 1, 3, 1, "#919a6a");
    rect(x - 1, y - 1, 1, 3, "#b19257");
    rect(x + 1, y, 1, 2, "#ae8e50");
    rect(x - 2, y - 2, 5, 2, p);
    rect(x - 1, y - 3, 4, 2, p);
    rect(x - dir * 3, y - 4, 2, 3, p);
    const dip = Math.sin(t) > 0.8 ? 1 : 0;
    rect(x + dir * 2, y - 5 + dip, 2, 3, p);
    rect(x + dir * 2, y - 6 + dip, 1, 2, "#b35c41");
    rect(x + dir * 3, y - 4 + dip, 1, 1, "#52584d");
    rect(x + dir * 4, y - 3 + dip, 1, 1, "#c59c57");
  }
  function sheep(x, y, dir, phase, fleece = true) {
    const r = (u, v, w, h, c) =>
      rect(x + (dir > 0 ? u : 1 - u - w), y + v, w, h, c);
    ellipse(x + 1, y + 1, 7, 2, "#8c9b70");
    for (const u of [-4, 3]) {
      r(u, -3, 2, 4, "#686859");
      r(u, -1, 1, 2, "#565b4f");
    }
    ellipse(x, y - 5, 6, 3, fleece ? "#b5b49e" : "#aca48c");
    if (fleece) {
      for (const [u, v] of [
        [-4, -6],
        [-2, -8],
        [1, -8],
        [4, -7],
        [-3, -4],
        [0, -4],
        [3, -5],
      ]) {
        ellipse(x + u * dir, y + v, 2.5, 2, "#dddcc4");
        r(u - 1, v - 1, 2, 1, "#efead3");
      }
    } else {
      ellipse(x, y - 6, 5, 3, "#c8c6ab");
      r(-6, -6, 2, 2, "#dfd9bd");
      r(-3, -8, 2, 1, "#e0d4b9");
    }
    const dip = Math.sin(phase) > 0.6 ? 2 : 0;
    r(4, -9 + dip, 4, 5, "#646858");
    r(6, -6 + dip, 3, 2, "#555e50");
    r(3, -9 + dip, 3, 2, "#868675");
    r(5, -10 + dip, 3, 1, "#e7dfc3");
    r(7, -8 + dip, 1, 1, "#e7dfc8");
  }
  function goat(x, y, dir, phase, tan = false) {
    const r = (u, v, w, h, c) =>
      rect(x + (dir > 0 ? u : 1 - u - w), y + v, w, h, c);
    const ln = (u, v, uu, vv, c) =>
      line(x + u * dir, y + v, x + uu * dir, y + vv, c);
    const coat = tan ? "#bd966b" : "#c4c4aa",
      lit = tan ? "#d9b685" : "#dfdcc0",
      shade = tan ? "#917856" : "#989b87";
    ellipse(x + 1, y + 1, 6, 2, "#8c9b70");
    r(-4, -4, 1, 6, "#747563");
    r(-2, -4, 1, 5, shade);
    r(2, -5, 1, 6, shade);
    r(4, -4, 1, 6, "#747563");
    r(-5, -8, 9, 4, coat);
    r(-4, -9, 8, 2, lit);
    r(-4, -5, 8, 2, shade);
    ln(-5, -7, -7, -10, lit);
    const dip = Math.sin(phase) > 0.74 ? 1 : 0;
    r(3, -10 + dip, 3, 6, coat);
    r(4, -12 + dip, 4, 4, lit);
    r(7, -10 + dip, 2, 2, shade);
    ln(6, -8 + dip, 6, -5 + dip, "#8a8975");
    r(7, -11 + dip, 1, 1, "#555e4d");
    ln(5, -12 + dip, 4, -15 + dip, "#817761");
    ln(4, -15 + dip, 2, -15 + dip, "#b4a17c");
    ln(7, -12 + dip, 6, -15 + dip, "#ad9b78");
    r(2, -11 + dip, 2, 2, shade);
  }
  function duck(x, y, dir, phase, mallard = false) {
    const r = (u, v, w, h, c) =>
      rect(x + (dir > 0 ? u : 1 - u - w), y + v, w, h, c);
    const back = mallard ? "#9b846b" : "#e1dcc0",
      head = mallard ? "#5f8777" : "#eae0bf";
    ellipse(x, y + 1, 4, 1, "#8c9d7c");
    r(-2, 0, 2, 1, "#c69053");
    r(2, 0, 2, 1, "#bd8750");
    r(-4, -4, 7, 3, back);
    r(-3, -2, 7, 2, mallard ? "#b8aa91" : "#c7c9ad");
    r(-5, -5, 3, 2, back);
    r(-2, -4, 4, 2, mallard ? "#77887e" : "#f0e8cb");
    const dip = Math.sin(phase) > 0.85 ? 1 : 0;
    r(2, -7 + dip, 3, 4, head);
    r(2, -7 + dip, 2, 1, mallard ? "#82a18a" : "#f4ecd3");
    r(3, -5 + dip, 4, 1, "#d4a05a");
    r(4, -6 + dip, 1, 1, "#536554");
  }
  function milkCan(x, y) {
    rect(x - 2, y - 5, 5, 6, "#9aa9a2");
    rect(x - 2, y - 4, 2, 4, "#c5cbb6");
    rect(x - 1, y - 7, 3, 2, "#85978d");
    rect(x - 2, y - 7, 5, 1, "#c5ccba");
    rect(x + 2, y - 5, 2, 2, "#7d938a");
  }
  function sign(x, y) {
    rect(x, y - 10, 2, 11, "#89704d");
    poly(
      [
        [x - 4, y - 11],
        [x + 5, y - 12],
        [x + 6, y - 9],
        [x - 4, y - 8],
      ],
      "#b99963",
    );
    line(x - 3, y - 11, x + 4, y - 12, "#ddbd84");
  }
  function pasture(expansions = 0) {
    const extension = expansions * 14,
      x = 223 - extension,
      y = 220 + extension / 2,
      a = 59,
      b = 45 + extension;
    iso(x, y, a, b, "#a9ba78");
    for (let k = 0; k < 175 + 55 * expansions; k++) {
      const i = random() * a,
        j = random() * b;
      rect(
        x - i + j,
        y - (i + j) / 2,
        2,
        1,
        choose(["#a0b16c", "#b8c681", "#98ad69"]),
      );
    }
    fence(x - a, y - a / 2, 209, 168);
    fence(209, 168, 268, 197);
    building(194, 190, 19, 15, 11, 7, shedPalette, "shed");
    hay(178, 191, 0.8);
    milkCan(199, 193);
    milkCan(203, 191);
    if (expansions) {
      block(x + 6, y - 5, 9, 4, 3, "#93856b", "#b39568", "#9b815b");
      iso(x + 6, y - 8, 7, 2, "#8bb3ac");
    }
    fence(x - a, y - a / 2, x, y);
    fence(x, y, 242, 211);
    fence(256, 204, 268, 197);
    for (const [tx, ty] of [
      [205, 201],
      [213, 204],
      [243, 200],
      [221, 214],
      [235, 187],
    ])
      tuft(tx, ty);
  }
  function henHouse(expansions = 0, hasDucks = false) {
    const x = 384,
      y = 204,
      a = 27,
      b = 29 + 12 * expansions;
    iso(x, y, a, b, "#bfb47b");
    for (let k = 0; k < 75 + expansions * 28; k++) {
      const i = random() * (a - 2),
        j = random() * (b - 2);
      rect(x - i + j, y - 1 - (i + j) / 2, 1, 1, "#aa9e68");
    }
    fence(x - a, y - a / 2, x - a + b, y - (a + b) / 2);
    fence(x - a + b, y - (a + b) / 2, x + b, y - b / 2);
    building(381, 178, 21, 20, 13, 9, coopPalette, "coop");
    block(374, 180, 4, 4, 1, "#be9f70", "#937d56", "#9f845b");
    barrel(399, 171, 0.75);
    crate(399, 176, 4, 4);
    if (hasDucks) {
      const px = x - 4 + b - 17,
        py = y - (4 + b - 17) / 2;
      iso(px, py, 17, 13, "#9ca591");
      iso(px, py - 1, 15, 11, "#79a7a3");
      line(px - 4, py - 3, px + 1, py - 5, "#9fc3b5");
      rect(px, py - 5, 4, 1, "#afd0c2");
    }
    fence(358, 190, 368, 195);
    fence(377, 200, x, y);
    fence(x, y, x + b, y - b / 2);
  }
  const grazingSpots = [
    [9, 6],
    [25, 18],
    [39, 6],
    [8, 20],
    [25, 5],
    [38, 20],
    [9, -8],
    [25, -8],
    [41, -8],
    [53, 6],
    [9, -22],
    [25, -22],
    [41, -22],
    [53, -8],
  ];
  function herdAnimation(row, t, number) {
    const speed = Number(row.care) < 35 || row.feed === 0 ? 0.3 : 0.58;
    return t * speed + number * 1.73;
  }
  function livestock(built, husbandry, t) {
    const beasts = [];
    if (built.dairy) {
      const rows = husbandry?.dairy?.species || [{ key: "dairy", heads: 2 }];
      let slot = 0;
      for (const row of rows) {
        for (
          let i = 0;
          i < row.heads && slot < grazingSpots.length;
          i++, slot++
        ) {
          const [u, v] = grazingSpots[slot],
            phase = herdAnimation(row, t, i + slot);
          const x = 223 - u + v + Math.sin(phase * 0.14) * 0.7,
            y = 220 - (u + v) / 2,
            dir = slot % 3 === 1 ? -1 : 1;
          if (row.key === "dairy")
            beasts.push([y, () => cow(x, y, dir, phase, i % 3 === 2)]);
          if (row.key === "sheep") {
            const fleece =
              row.ready > 0 || row.progress >= 0.22 || row.feed === 0;
            beasts.push([y, () => sheep(x, y, dir, phase, fleece)]);
          }
          if (row.key === "goats")
            beasts.push([y, () => goat(x, y, dir, phase, i % 3 !== 2)]);
        }
      }
    }
    if (built.coop) {
      const yard = husbandry?.coop,
        rows = yard?.species || [{ key: "coop", heads: 4 }];
      const ext = yard?.expansions || 0,
        depth = 29 + ext * 12,
        lanes = 3 + 2 * ext;
      let near = 0,
        far = lanes * 4 - 1;
      for (const row of rows) {
        for (let i = 0; i < row.heads && near <= far; i++) {
          const isDuck = row.key === "ducks",
            idx = isDuck ? far-- : near++;
          const lane = Math.floor(idx / 4),
            u = 4 + 6 * (idx % 4),
            v = 4 + (lane * (depth - 8)) / (lanes - 1);
          const phase = herdAnimation(row, t, idx);
          const x = 384 - u + v + Math.sin(phase * 0.3) * 0.6,
            y = 204 - (u + v) / 2,
            dir = idx % 2 ? -1 : 1;
          if (isDuck)
            beasts.push([y, () => duck(x, y, dir, phase, i % 3 === 0)]);
          else beasts.push([y, () => hen(x, y, dir, phase, i % 4 === 2)]);
        }
      }
    }
    beasts.sort((a, b) => a[0] - b[0]);
    for (const [, paint] of beasts) paint();
  }
  function canvasLayer(width = BW, height = BH) {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    return c;
  }
  function waterPump(x, y) {
    iso(x, y + 1, 7, 8, "#a7a387");
    block(x + 1, y - 1, 5, 5, 2, "#bfc0a2", "#9ea28a", "#858f7d");
    rect(x - 1, y - 11, 3, 10, "#6f8e81");
    rect(x - 1, y - 11, 1, 9, "#a1b09a");
    line(x, y - 11, x + 5, y - 14, "#718879", 2);
    line(x + 5, y - 14, x + 7, y - 12, "#8ca18b");
    line(x - 1, y - 8, x - 5, y - 8, "#668576", 2);
    rect(x - 5, y - 8, 1, 3, "#789484");
    rect(x - 6, y - 3, 4, 3, "#9dada0");
    rect(x - 6, y - 3, 4, 1, "#c8cbb0");
  }
  function surveyPosts(points, owned) {
    for (const [x, y] of points) {
      rect(x - 1, y - 3, 2, 4, owned ? "#93724e" : "#ae9870");
      rect(x - 1, y - 4, 2, 2, owned ? "#dbbc80" : "#dbcca0");
    }
  }
  function reserveMeadow(x, y, a, b) {
    const corners = [
      [x, y],
      [x - a, y - a / 2],
      [x - a + b, y - (a + b) / 2],
      [x + b, y - b / 2],
    ];
    for (let i = 0; i < 4; i++) {
      const p = corners[i],
        q = corners[(i + 1) % 4];
      line(
        ...p,
        p[0] + (q[0] - p[0]) * 0.12,
        p[1] + (q[1] - p[1]) * 0.12,
        "#b6c387",
      );
    }
    surveyPosts(corners, false);
  }
  function background(season = "Spring") {
    if (terrainCanvas && season === currentSeason) return;
    currentSeason = season;
    landscape = landscapes[season] || landscapes.Spring;
    terrainCanvas = canvasLayer();
    staticCanvas = canvasLayer();
    frameCanvas = canvasLayer();
    brush = ctxFor(terrainCanvas);
    random = seeded(340187);
    terrain();
    decorationCanvas = canvasLayer();
    brush = ctxFor(decorationCanvas);
    woodland();
    for (const [x, y, s] of [
      [101, 210, 0.75],
      [105, 210, 0.5],
      [324, 265, 0.7],
      [328, 266, 0.45],
      [461, 168, 0.8],
      [462, 171, 0.42],
      [302, 49, 0.55],
      [400, 113, 0.5],
      [244, 80, 0.45],
    ])
      rock(x, y, s);
    for (const [x, y] of [
      [122, 178],
      [115, 181],
      [101, 204],
      [284, 249],
      [156, 185],
      [321, 149],
      [73, 220],
      [429, 186],
      [452, 186],
      [248, 86],
      [419, 117],
      [436, 85],
      [401, 239],
      [388, 253],
    ])
      tuft(x, y);
    for (const [x, y] of [
      [402, 95],
      [414, 101],
      [428, 90],
      [430, 237],
      [444, 242],
      [390, 253],
    ])
      oak(x, y, 0.72);
    fence(404, 230, 426, 219);
    fence(426, 219, 451, 231);
    waterPump(228, 130);
    barrel(234, 130, 0.7);
  }
  const defaultBayPoints = [
    [278, 147],
    [261, 139],
    [244, 131],
  ];
  function apronCapacity(dock, levels) {
    return Math.max(
      1,
      Math.min(3, dock?.bays || dock?.slots?.length || levels?.barn || 1),
    );
  }
  function apronPoints(dock, capacity) {
    return defaultBayPoints
      .slice(0, capacity)
      .map((pt, i) => dock?.bayPoints?.[i] || dock?.slots?.[i]?.point || pt);
  }
  function loadingApron(dock, capacity, queueCapacity) {
    const pads = apronPoints(dock, capacity),
      back = 14 + pads[0][0] - pads.at(-1)[0];
    // Planked loading edge, stone service pads and the gravel waiting lane.
    // The threshold is below the barn wall and follows its isometric footprint.
    iso(279, 154, back + 1, 13, "#9d9f87");
    iso(279, 153, back, 12, "#c3baa1");
    for (let i = 2; i < back; i += 4) {
      line(
        279 - i,
        153 - i / 2,
        291 - i,
        147 - i / 2,
        i % 3 ? "#b0ad96" : "#d2c7aa",
      );
    }
    block(279, 146, back, 5, 2, "#c3a47b", "#a48762", "#8f7958");
    for (let i = 2; i < back; i += 3)
      line(279 - i, 144 - i / 2, 284 - i, 141.5 - i / 2, "#ad9168");
    for (const [x, y] of pads) {
      iso(x, y + 3, 5, 6, "#aaab94");
      line(x - 4, y + 1, x, y + 3, "#e9d9a7");
      line(x, y + 3, x + 5, y + 0.5, "#eadbb0");
      rect(x + 5, y - 3, 1, 4, "#796f54");
      rect(x + 5, y - 4, 2, 2, "#e1bd77");
    }
    for (let start = 0; start < queueCapacity; start += 4) {
      const row = start / 4,
        count = Math.min(4, queueCapacity - start),
        length = 13 * (count - 1) + 10;
      const x = 290 + 13 * (count - 1) - row * 8,
        y = 161 + 6.5 * (count - 1) + row * 6;
      iso(x, y + 1, length, 9, "#b6aa88");
      iso(x, y, length, 8, "#cdbd98");
      for (let i = 0; i < count; i++) {
        const px = 290 + 13 * i - row * 8,
          py = 156 + 6.5 * i + row * 6;
        line(px - 4, py, px, py + 2, "#e6d4a6");
        line(px, py + 2, px + 3, py + 0.5, "#d8c59b");
      }
    }
    // Reserved orders use these pallets only when real goods are set aside.
    iso(318, 151, 14, 11, "#aea386");
    iso(318, 150, 13, 10, "#ccbd9a");
    for (let i = 0; i < 12; i += 4)
      line(318 - i, 150 - i / 2, 327 - i, 145.5 - i / 2, "#b7a37f");
  }
  function housing(rooms) {
    const cabins = [
      [269, 85],
      [296, 76],
      [246, 75],
    ];
    for (let i = 0; i < Math.min(cabins.length, Math.ceil(rooms / 2)); i++) {
      const [x, y] = cabins[i];
      const wide = rooms > i * 2 + 1;
      iso(x + 2, y + 3, wide ? 20 : 15, 17, "#b8ae85");
      building(x, y, wide ? 20 : 15, 15, 11, 8, shedPalette, "cottage");
      rect(x + 3, y - 26, 3, 7, "#a77e60");
      rect(x + 2, y - 27, 5, 2, "#bd9c7a");
      if (wide) {
        barrel(x + 12, y - 4, 0.65);
        crate(x - 16, y - 5, 3, 3);
      }
      line(x - 6, y + 2, x - 1, y + 4, "#d2c49c", 2);
    }
  }
  function facilities(
    built,
    rooms,
    crew,
    plots,
    dock,
    levels,
    husbandry,
    season,
  ) {
    background(season);
    const dairyExpansion = husbandry?.dairy?.expansions || 0,
      coopExpansion = husbandry?.coop?.expansions || 0;
    const hasDucks =
      husbandry?.coop?.species?.some(
        (row) => row.key === "ducks" && row.heads > 0,
      ) || false;
    const bayCount = apronCapacity(dock, levels);
    const queueCapacity = Math.max(
      1,
      Math.min(
        10,
        (crew?.workers?.length || 1) + (levels?.barn || 1) - bayCount,
      ),
    );
    const key = JSON.stringify([
      season,
      dairyExpansion,
      coopExpansion,
      hasDucks,
      !!built.mill,
      !!built.dairy,
      !!built.coop,
      rooms,
      bayCount,
      queueCapacity,
      crew?.roads,
      plots.map((p) => [p?.tiles?.length, p?.gate]),
      !!window.FarmCrew?.geo?.roads,
    ]);
    if (key === facilityKey) return;
    facilityKey = key;
    brush = ctxFor(staticCanvas);
    brush.drawImage(terrainCanvas, -OX, -OY);
    network = getRoads(crew);
    random = seeded(32047);
    paintRoads(network, crew);
    bridge(network);
    brush.drawImage(decorationCanvas, -OX, -OY);
    random = seeded(29319);
    loadingApron(dock, bayCount, queueCapacity);
    housing(rooms);
    if (built.mill) mill();
    else reserveMeadow(350, 106, 22, 21);
    building(271, 113, 23, 18, 14, 8, shedPalette, "shed");
    silo(309, 117, 10, 32);
    silo(326, 117, 7, 24);
    building(278, 143, 36, 34, 26, 19, barnPalette, "barn");
    crate(243, 121, 6, 5);
    crate(237, 121, 5, 5);
    barrel(291, 141);
    barrel(297, 138, 0.85);
    hay(316, 134, 0.92);
    hay(322, 132, 0.84);
    hay(319, 129, 0.71);
    if (built.dairy) pasture(dairyExpansion);
    else reserveMeadow(223, 220, 59, 45);
    if (built.coop) henHouse(coopExpansion, hasDucks);
    else reserveMeadow(384, 204, 27, 29);
    market();
    rect(303, 140, 7, 3, "#a47f51");
    rect(304, 142, 1, 2, "#785f47");
    rect(308, 142, 1, 2, "#785f47");
    rect(309, 138, 3, 3, "#8c704f");
    rect(310, 138, 1, 1, "#6b5b48");
    rect(302, 138, 1, 3, "#a47f51");
    ellipse(315, 140, 2, 1, "#8e9787");
  }
  function growthStage(tile) {
    if (!tile || tile.phase === "empty") return 0;
    if (tile.phase === "ready") return 4;
    return tile.growth < 0.3 ? 1 : tile.growth < 0.7 ? 2 : 3;
  }
  function fertile(tile) {
    const soil = Number(tile.soil);
    return Number.isFinite(soil) && soil >= (soil <= 1 ? 0.95 : 95);
  }
  // These plant crowns share a root position with the surveyed cell. The ripe
  // form changes shape as well as hue so it is readable on all four landscapes.
  const specialtyCrops = new Set([
    "oats",
    "barley",
    "peas",
    "potatoes",
    "sunflower",
  ]);
  function specialtyPlant(x, y, crop, stage) {
    const ripe = stage === 4;
    if (stage === 1) {
      const broad = ["peas", "potatoes", "sunflower"].includes(crop);
      line(x, y, x, y - 2, broad ? "#577a49" : "#799256");
      rect(x - 2, y - 3, broad ? 2 : 1, 1, broad ? "#8ca967" : "#b0bb75");
      rect(x + 1, y - 2, 2, 1, "#a0ae68");
      return;
    }
    if (crop === "oats") {
      const h = stage === 2 ? 4 : stage === 3 ? 6 : 8;
      line(x, y, x - 1, y - h, ripe ? "#a19668" : "#87975f");
      line(x, y - 1, x + 2, y - 4, ripe ? "#c6b58a" : "#a3b37a");
      if (stage >= 3) {
        line(x - 1, y - h, x - 4, y - h + 2, ripe ? "#d2c398" : "#a6b181");
        line(x - 1, y - h + 1, x + 2, y - h + 3, ripe ? "#cec096" : "#a2b07a");
        rect(x - 4, y - h + 2, 1, 3, ripe ? "#f1e3b4" : "#c6ce98");
        rect(x + 2, y - h + 3, 2, 2, ripe ? "#e6d7a8" : "#bdc98d");
      }
    } else if (crop === "barley") {
      const h = stage === 2 ? 3 : stage === 3 ? 5 : 7;
      line(x, y, x + 2, y - h, ripe ? "#a8814c" : "#879343");
      line(x, y - 1, x - 2, y - 3, ripe ? "#c49a5c" : "#a9af60");
      if (stage >= 3) {
        line(
          x + 1,
          y - h + 2,
          x + 3,
          y - h - 1,
          ripe ? "#d99f50" : "#b7aa58",
          2,
        );
        line(x + 3, y - h - 1, x + 4, y - h - 4, ripe ? "#efd193" : "#d3cc83");
        line(x + 1, y - h, x + 1, y - h - 3, ripe ? "#eaba75" : "#c9c97b");
        rect(x + 1, y - h + 1, 2, 1, ripe ? "#f1cb86" : "#d3cd81");
      }
    } else if (crop === "peas") {
      const h = stage === 2 ? 3 : stage === 3 ? 5 : 6;
      line(x, y, x + 1, y - h, "#5c814e");
      line(x + 1, y - h, x - 1, y - h - 1, "#91aa6a");
      rect(x - 2, y - 3, 3, 2, "#709255");
      rect(x + 1, y - 4, 3, 2, "#9cb377");
      if (stage >= 3) {
        rect(x - 2, y - h, 2, 2, ripe ? "#67884a" : "#d7c6ce");
        rect(x + 1, y - h - 1, 2, 1, ripe ? "#acc26e" : "#ede1d7");
        line(
          x + 3,
          y - h + 2,
          x + 1,
          y - h + 5,
          ripe ? "#91b658" : "#78975b",
          2,
        );
        if (ripe) rect(x + 2, y - h + 3, 1, 2, "#d1d98f");
      }
    } else if (crop === "potatoes") {
      ellipse(x, y, 3, 1, "#99774f");
      if (ripe) {
        // Exposed tubers sit beside the fading haulm at maturity.
        line(x - 3, y - 3, x + 2, y - 1, "#758154", 2);
        rect(x + 1, y - 4, 3, 2, "#98a163");
        ellipse(x - 1, y, 3, 1, "#866e50");
        ellipse(x - 1, y - 1, 2, 2, "#cfaa78");
        rect(x - 2, y - 2, 2, 1, "#e9cc94");
        rect(x + 2, y, 2, 1, "#c59765");
      } else {
        rect(x - 2, y - 2, 5, 2, "#627d49");
        rect(x - 3, y - 4, 3, 3, "#77935a");
        rect(x, y - 5, 3, 3, "#91a768");
        rect(x + 2, y - 3, 2, 2, "#a3b174");
        if (stage === 3) {
          rect(x - 2, y - 6, 2, 2, "#ab90b3");
          rect(x - 1, y - 6, 1, 1, "#e5d3ac");
        }
      }
    } else {
      const h = stage === 2 ? 4 : stage === 3 ? 7 : 10;
      line(x, y, x, y - h, "#66854d", 2);
      line(x, y - 3, x - 3, y - 5, "#749557", 2);
      line(x + 1, y - 4, x + 4, y - 7, "#89a35c", 2);
      if (stage === 3) {
        rect(x - 1, y - h - 1, 3, 3, "#8c9c54");
        rect(x - 1, y - h - 1, 2, 1, "#bec071");
      }
      if (ripe) {
        rect(x - 2, y - h - 2, 5, 4, "#e5ae4f");
        rect(x - 1, y - h - 3, 3, 6, "#f0c85e");
        rect(x - 3, y - h - 1, 7, 2, "#edc154");
        rect(x - 1, y - h - 1, 3, 3, "#8c653e");
        rect(x - 1, y - h - 1, 2, 1, "#aa8250");
      }
    }
  }
  function cropCell(x, y, tile) {
    const stage = growthStage(tile),
      wet = tile.watered,
      enriched = fertile(tile);
    iso(x, y + 4, 8, 8, wet ? "#997b51" : enriched ? "#a38355" : "#b1905f");
    line(
      x - 7,
      y,
      x,
      y + 3,
      wet ? "#806848" : enriched ? "#8d724d" : "#a18458",
    );
    line(
      x,
      y + 3,
      x + 7,
      y,
      wet ? "#927750" : enriched ? "#9d8156" : "#c09d69",
    );
    if (enriched)
      for (const [a, b] of [
        [-2, 0],
        [2, 1],
        [0, -2],
      ])
        rect(x + a, y + b, 1, 1, "#84734e");
    for (const u of [-2, 2]) {
      const sx = x + u + 3,
        sy = y + (u - 3) / 2,
        ex = x + u - 3,
        ey = y + (u + 3) / 2;
      line(sx, sy, ex, ey, wet ? "#806746" : enriched ? "#8e704b" : "#98774f");
      line(
        sx,
        sy + 1,
        ex,
        ey + 1,
        wet ? "#aa8b5e" : enriched ? "#b29163" : "#bf9d6b",
      );
    }
    if (!stage) return;
    if (specialtyCrops.has(tile.crop)) {
      const planting =
        tile.crop === "sunflower"
          ? [
              [-2, -1],
              [2, 2],
            ]
          : tile.crop === "potatoes" || tile.crop === "peas"
            ? [
                [-2, -2],
                [2, 0],
                [-1, 3],
              ]
            : [
                [-2, -2],
                [2, -2],
                [-1, 1],
                [2, 2],
              ];
      for (const [u, v] of planting)
        specialtyPlant(x + u - v, y + (u + v) / 2, tile.crop, stage);
      return;
    }
    for (const [u, v] of [
      [-2, -2],
      [2, -2],
      [-1, 1],
      [2, 2],
    ]) {
      const px = x + u - v,
        py = y + (u + v) / 2;
      if (stage === 1) {
        rect(px, py - 2, 1, 2, "#718651");
        rect(px - 1, py - 2, 1, 1, "#b7bc74");
        if (random() > 0.5) rect(px + 1, py - 3, 1, 1, "#99aa66");
      } else if (tile.crop === "clover") {
        rect(px - 2, py - 2, 4, 2, "#637e4b");
        rect(px - 2, py - 3, 2, 2, "#819a55");
        rect(px + 1, py - 4, 2, 2, "#a6b96e");
        if (stage >= 3) rect(px - 1, py - 3, 2, 2, "#a5b479");
        if (stage === 4 && random() > 0.27) {
          rect(px - 1, py - 5, 2, 2, "#c895a0");
          rect(px - 1, py - 5, 1, 1, "#e2b8be");
        }
      } else if (tile.crop === "corn") {
        const h = stage === 2 ? 4 : stage === 3 ? 6 : 8;
        line(px, py, px, py - h, "#748b49");
        line(px + 1, py - 1, px + 1, py - h + 1, "#a0aa5c");
        line(px, py - 2, px - 3, py - 4, "#8ba053");
        line(px + 1, py - 3, px + 3, py - 5, "#acb567");
        if (stage >= 3)
          rect(px - 1, py - 6, 2, 3, stage === 4 ? "#ddbd64" : "#a8ac57");
        if (stage === 4) rect(px, py - h - 1, 2, 2, "#d5ba70");
      } else {
        const h = stage === 2 ? 3 : stage === 3 ? 4 : 6,
          ripe = stage === 4;
        line(px, py, px - 1, py - h, ripe ? "#bb964f" : "#8a9b53");
        line(px, py - 1, px + 2, py - h, ripe ? "#c4a057" : "#a9b268");
        if (stage >= 3) {
          rect(px - 1, py - h - 1, 1, 3, ripe ? "#f2d07c" : "#c7bd72");
          rect(px + 2, py - h - 1, 1, 2, ripe ? "#eed27f" : "#bac175");
        }
      }
    }
  }
  function plotGates(plot, choice, shape) {
    const positions = window.FarmCrew?.geo?.gates?.(plot) || {
      north: shape[1],
      south: shape[2],
    };
    for (const key of ["north", "south"]) {
      const [x, y] = positions[key],
        open = choice === "auto" || choice === key;
      for (const d of [-3, 3]) {
        rect(x + d, y + d / 2 - 3, 2, 4, "#927952");
        rect(x + d, y + d / 2 - 4, 2, 2, open ? "#d6c88b" : "#b6aa82");
      }
      if (!open) line(x - 3, y - 4, x + 3, y - 1, "#a58f68");
    }
  }
  function fieldLayer(plots, selected) {
    const stamp = [selected];
    for (let p = 0; p < 4; p++) {
      if (!owns(plots, p)) {
        stamp.push("-");
        continue;
      }
      const tiles = plots[p].tiles || [];
      stamp.push(tiles.length, plots[p].gate || "auto");
      for (let i = 0; i < tiles.length; i++) {
        const tile = tiles[i] || emptyTile;
        stamp.push(
          [tile.crop, growthStage(tile), +!!tile.watered, +fertile(tile)].join(
            "",
          ),
        );
      }
    }
    const key = stamp.join("|"),
      q = plotBounds;
    if (!plotCanvas || key !== plotKey) {
      if (!plotCanvas) plotCanvas = canvasLayer(q.w, q.h);
      const previous = brush;
      brush = plotCanvas.getContext("2d");
      brush.setTransform(1, 0, 0, 1, 0, 0);
      brush.clearRect(0, 0, q.w, q.h);
      brush.setTransform(1, 0, 0, 1, -q.x, -q.y);
      for (const p of [3, 1, 2, 0]) {
        const shape = corners(p, plots[p]?.tiles?.length || 12);
        if (!owns(plots, p)) {
          for (let i = 0; i < 4; i++) {
            const a = shape[i],
              b = shape[(i + 1) % 4];
            line(
              ...a,
              a[0] + (b[0] - a[0]) * 0.17,
              a[1] + (b[1] - a[1]) * 0.17,
              "#b8c78b",
            );
          }
          surveyPosts(shape, false);
          continue;
        }
        const tiles = plots[p].tiles || [];
        const order = tiles
          .map((tile, index) => ({ index, point: tilePoint(p, index), tile }))
          .sort((a, b) => a.point[1] - b.point[1]);
        for (const { tile, index, point } of order) {
          random = seeded(1691 + p * 61 + index * 71);
          cropCell(...point, tile || emptyTile);
        }
        outline(shape, "#b29464");
        if (selected === p) {
          for (let i = 0; i < 4; i++) {
            const a = shape[i],
              b = shape[(i + 1) % 4],
              c = shape[(i + 3) % 4];
            for (const end of [b, c])
              line(
                ...a,
                a[0] + (end[0] - a[0]) * 0.22,
                a[1] + (end[1] - a[1]) * 0.22,
                "#fff0a6",
                2,
              );
          }
        }
        surveyPosts(shape, true);
        plotGates(p, plots[p].gate || "auto", shape);
      }
      brush = previous;
      plotKey = key;
    }
    brush.drawImage(plotCanvas, q.x, q.y);
  }
  function sails(time) {
    const x = 348,
      y = 69,
      a = time * 0.22 - 0.35;
    for (let k = 0; k < 4; k++) {
      const ang = a + (Math.PI * k) / 2,
        cs = Math.cos(ang),
        sn = Math.sin(ang);
      const p = (r, b) => [x + cs * r - sn * b, y + sn * r + cs * b];
      const corners = [p(7, -1), p(25, -1), p(24, 4), p(11, 3)];
      poly(corners, "#dfd3ac");
      outline(corners, "#908268");
      line(...p(0, 0), ...p(26, 0), "#806f55", 2);
      for (let j = 10; j < 25; j += 4) line(...p(j, 0), ...p(j, 3), "#b5a27e");
      line(...p(9, 2), ...p(23, 3), "#e7ddbd");
    }
    ellipse(x, y, 3, 3, "#806d52");
    rect(x - 1, y - 2, 3, 3, "#ad9770");
    rect(x - 1, y - 1, 1, 1, "#e4d5ab");
  }
  function farmer(x, y, dir, t, hat = true) {
    const step = Math.sin(t * 4) > 0 ? 1 : -1;
    ellipse(x + 1, y + 1, 4, 1, "#a69c70");
    rect(x - 2, y - 3, 2, 3 + (step > 0), "#526b64");
    rect(x + 1, y - 3, 2, 3 + (step < 0), "#4d6158");
    rect(x - 2, y - 8, 5, 5, hat ? "#b96e49" : "#6f9185");
    rect(x - 1, y - 6, 3, 4, "#627e78");
    rect(x + dir * 3, y - 7, 1, 3, "#c5a078");
    rect(x - 1, y - 11, 3, 3, "#d8b28c");
    rect(x + dir * 2, y - 10, 1, 1, "#bd9470");
    rect(x - 2, y - 12, 4, 2, hat ? "#cca463" : "#75664d");
    if (hat) rect(x - 3, y - 11, 7, 1, "#b58f53");
  }
  function tractor(x, y, dir, t, autonomous = false, parked = false) {
    const g = localSprite(x, y, dir),
      paint = autonomous ? "#507d73" : "#567a50";
    const highlight = autonomous ? "#91bca9" : "#a4b878";
    // Oblique chassis, tire sidewalls and their contact shadow keep the machine on the lane.
    ellipse(x + 2, y + 2, 11, 2, "rgba(52,65,47,.22)");
    g.oval(-4, -4, 4, 4, "#3c4c41");
    g.oval(7, -3, 2, 3, "#3b4e44");
    g.shape(
      [
        [-10, -6],
        [-7, -9],
        [7, -8],
        [10, -5],
        [8, -2],
        [-9, -3],
      ],
      "#475d4c",
    );
    g.stroke(-7, -5, 7, -4, "#72816a", 2);
    g.shape(
      [
        [0, -5],
        [0, -10],
        [6, -10],
        [9, -8],
        [9, -5],
      ],
      paint,
    );
    g.shape(
      [
        [0, -10],
        [2, -11],
        [7, -11],
        [9, -9],
        [4, -8],
      ],
      highlight,
    );
    g.box(7, -8, 3, 3, "#485e50");
    g.box(7, -8, 2, 1, "#eddb9b");
    g.box(7, -6, 2, 1, "#97a58e");
    if (autonomous) {
      g.shape(
        [
          [-8, -7],
          [-7, -14],
          [-4, -16],
          [0, -14],
          [1, -7],
        ],
        "#49665e",
      );
      g.shape(
        [
          [-6, -13],
          [-3, -14],
          [-1, -12],
          [-1, -9],
          [-6, -10],
        ],
        "#94b4a7",
      );
      g.stroke(-5, -12, -3, -13, "#c4d5bc");
      g.box(-6, -9, 5, 2, "#718d78");
      g.box(-7, -15, 8, 2, "#5c806c");
      g.box(-5, -16, 6, 1, "#a8bc98");
      g.box(-4, -18, 4, 2, "#476865");
      g.box(-3, -18, 2, 1, "#b3d2c2");
      g.box(-5, -14, 1, 1, parked ? "#778c72" : "#dec17a");
    } else {
      g.box(-6, -8, 4, 2, "#544f3b");
      g.stroke(-1, -7, 0, -10, "#5d6b58");
      g.stroke(-1, -10, 1, -10, "#7b8068");
      if (!parked) {
        g.box(-5, -11, 4, 4, "#975e41");
        g.stroke(-3, -10, 0, -9, "#d9b187");
        g.box(-5, -14, 4, 3, "#d8aa7c");
        g.box(-6, -15, 4, 1, "#cfab69");
        g.box(-6, -14, 6, 1, "#edcc80");
      }
      g.stroke(-8, -6, -8, -14, "#657862");
      g.box(-9, -15, 4, 1, "#9ca88a");
      g.box(3, -13, 1, 4, "#596655");
      g.box(3, -13, 2, 1, "#b0af8b");
    }
    for (const [u, r] of [
      [-6, 4],
      [6, 3],
    ]) {
      g.oval(u, -1, r, r, "#36493f");
      g.oval(u - 1, -2, r - 1, r - 1, "#526452");
      g.oval(u, -1, r - 2, r - 2, autonomous ? "#99ad91" : "#c3a567");
      g.box(u, -1, 1, 1, "#e6cd92");
      g.box(u - 2, -1 - r, 2, 1, "#74806a");
      g.box(u + r - 1, 0, 1, 1, "#68745e");
    }
    g.stroke(-10, -5, -7, -7, highlight);
    g.box(-7, -7, 5, 2, paint);
  }
  function pathPoint(path, pct) {
    const lens = path
      .slice(1)
      .map(([x, y], i) => Math.hypot(x - path[i][0], y - path[i][1]));
    let dist =
      lens.reduce((a, b) => a + b, 0) * Math.max(0, Math.min(0.99999, pct));
    for (let i = 0; i < lens.length; i++) {
      if (lens[i] > 0 && dist <= lens[i]) {
        const f = dist / lens[i];
        return [
          path[i][0] + (path[i + 1][0] - path[i][0]) * f,
          path[i][1] + (path[i + 1][1] - path[i][1]) * f,
          Math.sign(path[i + 1][0] - path[i][0]) || 1,
        ];
      }
      dist -= lens[i];
    }
    return [...path[path.length - 1], 1];
  }
  function parcel(x, y, item, large = false) {
    if (item === "wool") {
      ellipse(x, y - 2, 4, 3, "#c1bba5");
      ellipse(x - 1, y - 3, 3, 2, "#e5dfca");
      rect(x, y - 5, 1, 6, "#9b8a69");
      return;
    }
    if (item === "milk" || item === "goatMilk") {
      milkCan(x, y);
      if (item === "goatMilk") rect(x - 2, y - 3, 5, 1, "#769187");
      if (large) milkCan(x + 4, y - 2);
      return;
    }
    if (item === "flour") {
      ellipse(x, y - 2, 3, 3, "#c9b894");
      rect(x - 2, y - 5, 4, 2, "#e6d4ad");
      rect(x - 1, y - 7, 3, 2, "#c8ad80");
      rect(x - 2, y - 6, 4, 1, "#9f8966");
      return;
    }
    const goods = {
      oats: ["#d8c99f", "#eee0b5", "#d2c196"],
      barley: ["#c69b5b", "#e4bb73", "#bd985d"],
      peas: ["#8fa757", "#abb967", "#79984c"],
      potatoes: ["#cb9b70", "#d7b187", "#b48964"],
      sunflower: ["#dac05d", "#977747", "#d9ae4a"],
      duckEggs: ["#c1d3c2", "#dfdebf", "#afc6b7"],
      eggs: ["#ede3c1", "#d8d2ad", "#e3d7b9"],
      clover: ["#a9b86f", "#8ca865", "#c999a1"],
      corn: ["#d6ae59", "#e4bb61", "#bea259"],
      wheat: ["#d7b565", "#e1c17a", "#cfad65"],
    };
    if (item === "wheat") {
      hay(x, y, large ? 0.69 : 0.5);
      return;
    }
    crate(x, y, large ? 5 : 4, large ? 5 : 4, goods[item] || goods.wheat);
  }
  function handcart(x, y, dir, t, loaded, item) {
    ellipse(x + 2, y + 1, 6, 2, "#a69a6e");
    block(x, y - 1, 5, 5, 3, "#c8a56b", "#ac8558", "#876b4d");
    if (loaded) parcel(x, y - 4, item);
    ellipse(x - 3, y, 2, 2, "#675f4b");
    ellipse(x + 4, y - 1, 2, 2, "#675f4b");
    rect(x - 3, y, 1, 1, "#c5a573");
    rect(x + 4, y - 1, 1, 1, "#c5a573");
    line(x + dir * 3, y - 2, x + dir * 7, y - 2, "#9c7d53");
    farmer(x + dir * 8, y, dir, t, false);
  }
  function freightVehicle(x, y, dir, t, loaded, tier, item) {
    if (tier < 2) {
      handcart(x, y, dir, t, loaded, item);
      return;
    }
    const r = (dx, dy, w, h, c) =>
      rect(x + (dir > 0 ? dx : -dx - w), y + dy, w, h, c);
    ellipse(x, y + 1, tier === 2 ? 11 : 12, 2, "#969774");
    r(-11, -4, 21, 4, "#5c6e5e");
    if (tier === 2) {
      r(-11, -7, 14, 4, "#ab8759");
      r(-11, -8, 14, 2, "#ccb17a");
      for (const dx of [-10, -4, 1]) r(dx, -9, 1, 6, "#846d4d");
      r(3, -7, 5, 4, "#859b70");
      r(6, -7, 4, 1, "#aab885");
      r(3, -10, 2, 3, "#809687");
      r(3, -12, 2, 2, "#c6a47d");
      r(1, -13, 5, 1, "#caae70");
    } else {
      r(-11, -7, 15, 4, "#7e9d89");
      r(-11, -8, 15, 2, "#aab99a");
      r(4, -10, 6, 7, "#6d978e");
      r(4, -11, 5, 2, "#abc0a9");
      r(7, -9, 3, 3, "#b8cfc2");
      r(7, -4, 4, 2, "#dfcf9b");
      r(4, -13, 2, 2, Math.sin(t * 4) > 0.3 ? "#ecc474" : "#b9985a");
    }
    if (loaded) parcel(x - dir * 4, y - 7, item, true);
    for (const dx of [-7, 7]) {
      ellipse(x + dir * dx, y - 1, 2.5, 2.5, "#4f6053");
      rect(x + dir * dx - 1, y - 2, 2, 2, tier === 2 ? "#b79a66" : "#9bad97");
    }
  }
  const motionPreference = window.matchMedia?.(
    "(prefers-reduced-motion: reduce)",
  );
  const tau = Math.PI * 2;
  const crewClothes = {
    hand: ["#a45038", "#d88352", "#dfb66a"],
    grower: ["#4f684e", "#82a06b", "#d8ba73"],
    reaper: ["#8a563d", "#bd8051", "#b99865"],
    carrier: ["#476b78", "#77a3a1", "#738995"],
  };
  const cropBundle = {
    wheat: ["#ad8746", "#f2cf76"],
    corn: ["#65804e", "#e8ba50"],
    clover: ["#618052", "#b892a3"],
    oats: ["#a48c62", "#eadbad"],
    barley: ["#a6804e", "#e0b76a"],
    peas: ["#527b4c", "#9fbe6a"],
    potatoes: ["#91684b", "#dfb38b"],
    sunflower: ["#716344", "#e4b54f"],
  };
  const clamp01 = (n) => Math.max(0, Math.min(1, n));
  const motionStep = (p, start, end) => clamp01((p - start) / (end - start));
  // A work order lasts one real tile service. Its poses go from anticipation through
  // contact to follow-through, with the hands and implement sharing one coordinate frame.
  const poses = {
    sow: [
      [0, 0, 1, -7],
      [0.23, 0.95, 0, -5],
      [0.47, 0.25, 3, -10],
      [0.68, 0.26, 8, -9],
      [1, 0.05, 2, -6],
    ],
    water: [
      [0, 0.02, 3, -6],
      [0.22, 0.25, 4, -8],
      [0.42, 0.57, 6, -7],
      [0.79, 0.58, 6, -7],
      [1, 0.04, 3, -6],
    ],
    fertilize: [
      [0, 0.04, 3, -6],
      [0.23, 1, 3, -3],
      [0.45, 0.72, 4, -5],
      [0.68, 0.25, 7, -9],
      [1, 0.09, 2, -6],
    ],
    harvest: [
      [0, 0.1, 3, -6],
      [0.2, 0.65, 7, -5],
      [0.43, 1, 5, -3],
      [0.6, 0.96, 1, -2],
      [0.78, 0.88, 5, -3],
      [1, 0.1, 0, -7],
    ],
    unload: [
      [0, 0.03, 1, -7],
      [0.22, 0.65, 3, -5],
      [0.45, 0.18, 5, -10],
      [0.7, 0.4, 8, -8],
      [1, 0.1, 3, -6],
    ],
  };
  function workPose(task, p) {
    const keys = poses[task];
    if (!keys) return [0, 2, -7];
    const i = keys.findIndex((key, j) => j > 0 && p <= key[0]);
    const a = keys[i < 0 ? keys.length - 2 : i - 1],
      b = keys[i < 0 ? keys.length - 1 : i];
    const f = motionStep(p, a[0], b[0]);
    return [1, 2, 3].map((k) => a[k] + (b[k] - a[k]) * f);
  }
  // World pixels are mirrored at the feet so opposite headings keep tools in hand.
  function localSprite(x, y, dir) {
    const pt = (u, v) => [x + dir * u, y + v];
    return {
      pt,
      box: (u, v, w, h, c) =>
        rect(x + (dir > 0 ? u : -u - w + 1), y + v, w, h, c),
      stroke: (a, b, c, d, col, width = 1) =>
        line(...pt(a, b), ...pt(c, d), col, width),
      shape: (points, col) =>
        poly(
          points.map((v) => pt(...v)),
          col,
        ),
      oval: (u, v, w, h, c) => ellipse(...pt(u, v), w, h, c),
    };
  }
  function castMaterial(g, progress, compost, reduced) {
    const release = motionStep(progress, 0.46, 0.91);
    if (release === 0 || release === 1) return;
    const count = compost ? 7 : 5;
    for (let i = 0; i < count; i++) {
      const f = clamp01((release - i * 0.038) / (1 - i * 0.038));
      if (!f) continue;
      const u = 5 + (4 + (i % 3) * 2) * f,
        v = -8 + (8 + (i % 2)) * f - 3.6 * Math.sin(Math.PI * f);
      g.box(
        u,
        v,
        compost && i % 2 === 0 ? 2 : 1,
        1,
        compost
          ? i % 2
            ? "#a0754e"
            : "#6c543e"
          : i % 2
            ? "#f3da8e"
            : "#b3874b",
      );
      if (reduced && i === 2) break;
    }
  }
  function cropInHand(g, u, v, item) {
    const [base, tip] = cropBundle[item] || cropBundle.wheat;
    for (let i = 0; i < 3; i++) {
      g.stroke(u, v, u + i * 2 - 1, v - 3 - (i % 2), base);
      g.box(u + i * 2 - 2, v - 5 - (i % 2), 2, 2, tip);
    }
    g.box(u - 1, v - 1, 3, 1, "#aa8451");
  }
  function filledBasket(g, u, v, fill, item, tilted = false) {
    const [base, tip] = cropBundle[item] || cropBundle.wheat;
    const rise = tilted ? 2 : 0;
    g.shape(
      [
        [u - 4, v - 3],
        [u + 3, v - 3 - rise],
        [u + 3, v + 1 - rise],
        [u - 2, v + 2],
      ],
      "#725437",
    );
    g.shape(
      [
        [u - 3, v - 2],
        [u + 2, v - 2 - rise],
        [u + 2, v - rise],
        [u - 2, v + 1],
      ],
      "#aa7b4d",
    );
    g.stroke(u - 3, v - 3, u + 3, v - 3 - rise, "#dfb677");
    for (let i = 0; i < 3; i++)
      g.box(u - 2 + i * 2, v - 1 - (tilted && i > 0 ? 1 : 0), 1, 2, "#c59b62");
    const amount = Math.ceil(8 * clamp01(fill));
    const pile = [
      [-2, -4],
      [0, -4],
      [2, -4],
      [-1, -5],
      [1, -5],
      [-2, -6],
      [1, -6],
      [0, -7],
    ];
    for (let i = 0; i < amount; i++) {
      const [dx, dy] = pile[i];
      g.box(
        u + dx,
        v + dy - (tilted && dx > 0 ? 1 : 0),
        2,
        i % 3 === 0 ? 2 : 1,
        i % 3 === 0 ? base : tip,
      );
    }
    g.stroke(u - 3, v - 4, u - 2, v - 7, "#765d41");
    g.stroke(u - 2, v - 7, u + 1, v - 8 - rise, "#c99d65");
    g.stroke(u + 1, v - 8 - rise, u + 3, v - 4 - rise, "#95744b");
  }
  function handTool(g, task, p, hand, item, reduced) {
    const [u, v] = hand;
    if (task === "water") {
      const tilt = Math.sin(Math.PI * motionStep(p, 0.15, 0.91));
      g.oval(u + 2, v + 1, 2, 2, "#516e6a");
      g.box(u, v, 5, 3, "#83aaa4");
      g.box(u + 1, v, 3, 1, "#b7cfc1");
      g.stroke(u - 1, v, u, v - 2, "#546f69");
      g.stroke(u, v - 2, u + 2, v - 2, "#7b9c94");
      const spout = [u + 7, v - 2 + 3 * tilt];
      g.stroke(u + 4, v + 1, ...spout, "#7fa69b", 2);
      g.box(spout[0], spout[1], 2, 1, "#d2dbc2");
      if (p > 0.22 && p < 0.86) {
        for (let i = 0; i < 5; i++) {
          const f = ((reduced ? 0.4 : p * 3) + i * 0.21) % 1;
          const x = spout[0] + 2 + 2 * f,
            y = spout[1] + 2 + f * f * 6;
          g.box(x, y, 1, 1 + (i % 2), i % 2 ? "#8bbdbf" : "#d0e2d3");
        }
        g.stroke(u + 8, 0, u + 11, 0, "#9dbeb2");
      }
    } else if (task === "fertilize") {
      const lift = Math.sin(p * Math.PI * 2);
      g.stroke(u - 2, v - 1, u + 3, v + 2 + 2 * lift, "#846347", 2);
      g.shape(
        [
          [u + 2, v + 2 + 2 * lift],
          [u + 5, v + 1 + 2 * lift],
          [u + 6, v + 4 + 2 * lift],
          [u + 4, v + 5 + 2 * lift],
        ],
        "#8f9d89",
      );
      castMaterial(g, p, true, reduced);
    } else if (task === "sow") {
      g.box(-3, -6, 3, 4, "#9c7048");
      g.box(-3, -6, 3, 1, "#d9b173");
      castMaterial(g, p, false, reduced);
    } else if (task === "harvest") {
      const swing = Math.sin(motionStep(p, 0.08, 0.68) * Math.PI);
      const blade = u + 3,
        edge = v + 1 - swing;
      g.stroke(u, v, blade, edge, "#8e6846", 2);
      g.stroke(blade, edge, blade + 3, edge - 1, "#c8cbbc");
      g.stroke(blade + 3, edge - 1, blade + 4, edge - 4, "#a6b6a4");
      g.box(blade + 3, edge - 5, 2, 1, "#e6e4cc");
      if (p > 0.64) cropInHand(g, u - 2, v + 1, item);
    }
  }
  function farmhand(
    w,
    g,
    heading,
    phase,
    progress,
    task,
    capacity,
    job,
    reduced,
    item,
  ) {
    const moving = ["walk", "return", "haul"].includes(w.state),
      working = !!task;
    const cargo = w.cargo || 0,
      stride = moving && !reduced ? Math.sin(phase) : 0;
    const p = working && reduced ? 0.59 : progress;
    const [bend, hx, hy] = workPose(task, p),
      bob = moving && !reduced ? Math.abs(Math.cos(phase)) * 0.85 : 0;
    const hip = [bend * 0.8, -5 + bend],
      shoulder = [bend * 3, -11 + bend * 4.5 + bob];
    const [dark, shirt, hat] = crewClothes[w.role] || crewClothes.hand;
    const away = moving && heading[1] < -0.52;
    const shadow = "rgba(51,61,44,.24)";
    ellipse(w.x + 2, w.y + 1, 5, 1.6, shadow);
    poly(
      [
        [w.x - 1, w.y],
        [w.x + 3, w.y + 1],
        [w.x + 6, w.y + 3],
        [w.x + 3, w.y + 3],
      ],
      "rgba(59,62,43,.18)",
    );
    const step = (back) => {
      const dir = back ? -1 : 1,
        foot = dir * stride,
        spread = (0.65 + Math.abs(heading[0]) * 0.35) * 2.6;
      const u = dir * 1.25 + foot * spread,
        v = foot * heading[1] * 1.45 - Math.max(0, -foot) * 0.8;
      const knee = [(hip[0] + u) / 2 + Math.max(0, -foot) * 1.5, -2.9 + bend];
      g.stroke(hip[0] + dir, hip[1], ...knee, back ? "#40564e" : "#536d60", 2);
      g.stroke(...knee, u, v - 1, back ? "#40564e" : "#627967", 2);
      g.box(u, v, 3, 1, back ? "#4e4c3d" : "#66553e");
    };
    step(true);
    step(false);
    const elbow = [
      shoulder[0] + 2 + (working ? hx * 0.17 : stride),
      shoulder[1] + 3,
    ];
    const palm = working
      ? [hx, hy]
      : cargo
        ? [2, -7 + bob]
        : [1 - stride * 2.8, -6 + bob];
    // Distant sleeve is partly hidden by the torso, giving the turn a clear silhouette.
    g.stroke(
      shoulder[0] - 2,
      shoulder[1] + 1,
      -2 + stride * 2,
      -7 + bob,
      dark,
      2,
    );
    g.box(-2 + stride * 2, -6 + bob, 2, 2, "#c89a73");
    g.shape(
      [
        [hip[0] - 2, hip[1] + 1],
        [hip[0] + 2, hip[1] + 1],
        [shoulder[0] + 3, shoulder[1]],
        [shoulder[0] - 2, shoulder[1]],
      ],
      dark,
    );
    g.stroke(shoulder[0] - 1, shoulder[1], hip[0] - 1, hip[1] - 1, shirt, 2);
    g.box(hip[0] - 1, hip[1] - 2, 3, 3, "#627b6b");
    g.box(hip[0] + 1, hip[1] - 2, 1, 1, "#ccaf77");
    const head = [shoulder[0] + 0.7, shoulder[1] - 3];
    g.box(head[0] - 2, head[1] - 1, 4, 4, "#805b43");
    g.box(head[0], head[1] - 1, 3, 3, away ? "#947457" : "#dfad80");
    if (!away) {
      g.box(head[0] + 2, head[1], 2, 1, "#eed0a0");
      g.box(head[0] + 2, head[1] - 1, 1, 1, "#665442");
    }
    g.box(head[0] - 2, head[1] - 3, 4, 2, hat);
    g.box(head[0] - 2, head[1] - 2, 5, 1, "#a58155");
    g.box(head[0] - 3, head[1] - 1, w.role === "carrier" ? 6 : 8, 1, hat);
    g.box(head[0] - 1, head[1] - 3, 2, 1, "#ead0a0");
    if (task === "harvest" && !cargo) filledBasket(g, -4, 0, 0, item);
    if (cargo && task !== "unload")
      filledBasket(g, -3, -4 + bob, cargo / capacity, w.item);
    if (task === "unload") {
      const transfer = motionStep(p, 0.46, 0.88);
      const fill =
        Math.max(0, cargo - (job?.units || cargo) * transfer) / capacity;
      filledBasket(g, hx + 1, hy + 5, fill, w.item, p > 0.53 && p < 0.9);
      if (transfer > 0 && transfer < 1)
        cropInHand(g, hx + 3 + transfer * 3, hy + 2 + transfer * 3, w.item);
    } else if (working) handTool(g, task, p, palm, item, reduced);
    g.stroke(...shoulder, ...elbow, shirt, 2);
    g.stroke(...elbow, ...palm, "#c99d73", 2);
    g.box(...palm, 2, 2, "#edc39a");
  }
  function tractorImplement(g, task, p, t, autonomous, reduced, item) {
    const reach = autonomous ? 14 : 12;
    if (task === "harvest") {
      const offset = reduced ? 0 : Math.round(Math.sin(p * tau * 2));
      g.stroke(6, -3, reach, -4, "#657665", 2);
      g.stroke(reach - 1, -5, reach + 3, -3, "#b69052", 2);
      for (let i = 0; i < 4; i++)
        g.stroke(
          reach - 3 + i * 2,
          -4,
          reach - 3 + i * 2 + offset,
          -1,
          "#d7c78a",
        );
      if (p > 0.48 && p < 0.85) cropInHand(g, reach - 3, -5, item);
    } else if (task === "water") {
      g.stroke(-6, -5, -reach - 1, -5, "#738f84", 2);
      g.box(-reach - 1, -5, 3, 2, "#a8c0ac");
      for (let i = 0; i < 4; i++)
        g.box(
          -reach + i * 2,
          -2 + (reduced ? i % 2 : (p * 8 + i) % 3),
          1,
          1,
          "#abd3cf",
        );
    } else if (task === "sow" || task === "fertilize") {
      g.stroke(-6, -4, -reach, -3, "#657462", 2);
      g.shape(
        [
          [-reach - 1, -7],
          [-7, -7],
          [-8, -4],
          [-reach, -4],
        ],
        task === "sow" ? "#c7a86e" : "#9a7e57",
      );
      for (let i = 0; i < 3; i++) {
        g.stroke(-reach + i * 2, -4, -reach - 1 + i * 2, -1, "#728374");
        if (p > 0.2 && p < 0.9)
          g.box(
            -reach - 1 + i * 2,
            (reduced ? 0.6 : (p * 4 + i * 0.3) % 1) * 3 - 2,
            1,
            1,
            task === "sow" ? "#ebc77d" : "#805e42",
          );
      }
    }
    if (autonomous && task) {
      g.box(-4, -17, 4, 1, "#486a6c");
      g.box(-3, -18, 2, 1, "#bbd9c9");
      g.box(7, -5, 2, 1, "#c2e7d4");
      if (!reduced)
        g.box(-4, -16, 1, 1, Math.sin(t * 3) > 0.3 ? "#f0cc74" : "#b6a569");
    }
  }
  function crewMember(worker, level, t, capacity, job, reduced, item) {
    const { x, y, state } = worker;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const next = worker.path?.[0],
      dx = next ? next[0] - x : worker.dir,
      dy = next ? next[1] - y : 0;
    const length = Math.hypot(dx, dy) || 1,
      heading = [dx / length, dy / length];
    const dir =
      Math.abs(heading[0]) > 0.1
        ? Math.sign(heading[0])
        : worker.dir < 0
          ? -1
          : 1;
    const progress = clamp01(worker.progress || 0),
      moving = ["walk", "haul", "return"].includes(state);
    const phase =
      ((worker.duration || 0) - (worker.distance || 0)) * 0.48 +
      worker.id * 1.1;
    const task =
      state === "work" ? worker.task : state === "unload" ? "unload" : "";
    const operator = worker.id === 0 && level >= 2,
      machine = operator && state !== "idle";
    const g = localSprite(x, y, dir),
      cargo = worker.cargo || 0;
    if (machine) {
      const mechanicalTime = reduced ? 0 : t;
      tractor(x, y, dir, mechanicalTime, level >= 3);
      if (moving && !reduced) {
        for (const [u, rad] of [
          [-5, 2],
          [5, 1],
        ]) {
          const a = phase / rad;
          g.box(u + Math.cos(a) * rad, -1 + Math.sin(a) * rad, 1, 1, "#dfc689");
        }
      }
      tractorImplement(
        g,
        task,
        reduced ? 0.55 : progress,
        mechanicalTime,
        level >= 3,
        reduced,
        item,
      );
      if (cargo) {
        g.stroke(-6, -2, -10, -2, "#64745c");
        g.oval(-11, 0, 2, 2, "#4c5a4c");
        const left =
          state === "unload"
            ? Math.max(0, cargo - (job?.units || cargo) * progress)
            : cargo;
        filledBasket(
          g,
          -10,
          -2,
          left / capacity,
          worker.item,
          state === "unload" && progress > 0.4,
        );
        if (state === "unload" && progress > 0.25 && progress < 0.9)
          cropInHand(g, -10 + progress * 4, -5 - progress * 2, worker.item);
      }
    } else {
      if (operator) tractor(x - dir * 12, y - 2, dir, 0, level >= 3, true);
      farmhand(
        worker,
        g,
        heading,
        phase,
        progress,
        task,
        capacity,
        job,
        reduced,
        item,
      );
    }
    const height = machine ? 22 : 21;
    if (state !== "idle") {
      const status =
        state === "blocked"
          ? "#da8759"
          : state === "work"
            ? "#aacf75"
            : state === "haul"
              ? "#dbb76a"
              : "#8cb8ac";
      rect(x - 5, y - height, 11, 3, "#526b5b");
      rect(x - 4, y - height + 1, Math.max(1, 9 * progress), 1, status);
    }
    if (cargo) {
      rect(x - 5, y - height - 3, 11, 2, "#70694e");
      rect(
        x - 4,
        y - height - 3,
        Math.max(1, 9 * Math.min(1, cargo / capacity)),
        1,
        "#ecc97b",
      );
    }
  }
  function sameId(a, b) {
    return (
      a !== undefined &&
      a !== null &&
      b !== undefined &&
      b !== null &&
      String(a) === String(b)
    );
  }
  function dockProgress(job) {
    if (job.state !== "service" || !(job.duration > 0)) return 0;
    return Math.max(0, Math.min(1, 1 - job.remaining / job.duration));
  }
  function dockCaption(job) {
    if (job.state === "blocked") return "Barn full";
    if (job.state === "queued") return "In queue";
    return job.mode === "receive" ? "Unloading" : "Loading";
  }
  function operationMarker(x, y, r, selected, worker) {
    if (!selected) return;
    const shape = [
      [x - r, y],
      [x, y - r * 0.43],
      [x + r, y],
      [x, y + r * 0.43],
    ];
    const colour = worker ? "#c2f2d2" : "#ffda91";
    for (let j = 0; j < 4; j++)
      line(...shape[j], ...shape[(j + 1) % 4], "#3c594e", 3);
    for (let j = 0; j < 4; j++)
      line(...shape[j], ...shape[(j + 1) % 4], colour);
  }
  function padSignals(dock) {
    if (!dock) return;
    const slots = dock.slots || [],
      coords = apronPoints(dock, apronCapacity(dock));
    for (const [i, [x, y]] of coords.entries()) {
      const job = slots[i];
      const colour = !job
        ? "#b4c295"
        : job.state === "blocked"
          ? "#d98161"
          : job.mode === "load"
            ? "#e3bd76"
            : "#8dc6ac";
      rect(x + 6, y - 6, 3, 4, "#657568");
      rect(x + 7, y - 5, 1, 2, colour);
      if (job?.state === "service") {
        // Soft light below the active bay's lamp; stationary while simulation is paused.
        ellipse(
          x + 5,
          y - 1,
          4,
          1.5,
          job.mode === "load"
            ? "rgba(234,187,99,.22)"
            : "rgba(151,202,167,.26)",
        );
        line(
          x + 3,
          y,
          x + 6,
          y - 1,
          job.mode === "load" ? "#cfb27c" : "#acc6a0",
        );
      }
    }
  }
  function dockTransfer(job, item, hasCargo) {
    if (job.state !== "service" || !hasCargo) return;
    const progress = dockProgress(job);
    if (progress <= 0.02 || progress >= 0.99) return;
    const [x, y] = job.point,
      p = job.mode === "load" ? 1 - progress : progress;
    // A single handling movement per service cycle; pausing holds it in place.
    parcel(x - 3 + p * 3, y - 2 - p * 5 - Math.sin(p * Math.PI) * 2, item);
  }
  function drawOperations(view, opt, t) {
    const dock = opt.dock,
      crew = opt.crew,
      actors = [];
    const entries = [...(dock?.slots || []), ...(dock?.queue || [])].filter(
      (j) => j && Array.isArray(j.point),
    );
    const jobs = new Map(entries.map((e) => [e.actor + ":" + e.id, e]));
    const isTripSelected = (load) =>
      sameId(opt.focusTrip, load.id) || sameId(opt.focusTrip, load.orderId);
    padSignals(dock);
    for (const worker of crew?.workers || []) {
      const job = jobs.get("worker:" + worker.id);
      const [x, y] = job?.point || [worker.x, worker.y],
        level = opt.levels?.field || 1;
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      const capacity =
        ([4, 7, 12][Math.max(0, (crew.baskets || 1) - 1)] || 4) +
        (worker.role === "carrier" ? 4 : 0) +
        (level - 1) * 2;
      const status = job
        ? dockCaption(job)
        : {
            idle: "Idle",
            walk: "To field",
            return: "Returning",
            work:
              {
                sow: "Sowing",
                harvest: "Harvesting",
                water: "Watering",
                fertilize: "Fertilizing",
              }[worker.task] || "Working",
            haul: "Hauling",
            unload: "Unloading",
            blocked: "Barn full",
            dockWait: "In queue",
          }[worker.state] || "";
      const state = job
        ? {
            ...worker,
            x,
            y,
            progress: dockProgress(job),
            state:
              job.state === "queued"
                ? "dockWait"
                : job.state === "blocked"
                  ? "blocked"
                  : "unload",
          }
        : worker;
      actors.push({
        type: "worker",
        id: worker.id,
        x,
        y,
        r: worker.id === 0 && level >= 2 ? 11 : 5,
        h: worker.id === 0 && level >= 2 ? 25 : 24,
        selected: sameId(opt.focusWorker, worker.id),
        label:
          (window.FarmCrew?.people?.[worker.id] ||
            "Worker " + (worker.id + 1)) +
          " · " +
          status,
        paint: () => {
          const claim = worker.claim;
          const item = claim
            ? crew.plots[claim[0]]?.tiles[claim[1]]?.crop
            : worker.item;
          crewMember(
            state,
            level,
            t,
            capacity,
            job,
            !!motionPreference?.matches,
            item,
          );
        },
      });
    }
    const hauls = opt.hauls || [];
    for (const haul of hauls) {
      const job = jobs.get("cart:" + haul.cartId);
      const path = Array.isArray(haul.path) ? haul.path : [];
      if (!job && path.length < 2) continue;
      const [x, y, dir] = job
        ? [...job.point, -1]
        : pathPoint(path, Number(haul.progress) || 0);
      const tier =
        haul.tier ||
        (haul.from === "market" || haul.to === "market"
          ? opt.levels?.market
          : opt.levels?.barn) ||
        1;
      const selected = isTripSelected(haul);
      const caption = job
        ? dockCaption(job)
        : haul.purpose === "return"
          ? "Returning"
          : haul.loaded === false
            ? "Collecting"
            : "In transit";
      const loaded = job
        ? job.mode === "receive" ||
          (job.mode === "load" &&
            job.state === "service" &&
            dockProgress(job) > 0.78)
        : haul.loaded !== false;
      actors.push({
        type: "trip",
        id: haul.id,
        orderId: haul.orderId,
        x,
        y,
        r: tier === 1 ? 10 : 12,
        h: tier === 3 ? 17 : 16,
        selected,
        label: (haul.id || "Cart") + " · " + caption,
        paint: () => {
          freightVehicle(x, y, dir, job ? 0 : t, loaded, tier, haul.item);
          if (job) {
            if (job.state === "service") {
              rect(x - 5, y - 17, 11, 3, "#576b5b");
              rect(
                x - 4,
                y - 16,
                Math.max(1, 9 * dockProgress(job)),
                1,
                "#d9c081",
              );
              dockTransfer(job, haul.item, haul.qty > 0);
            } else {
              rect(x - 2, y - 17, 5, 3, "#776e56");
              rect(
                x - 1,
                y - 16,
                3,
                1,
                job.state === "blocked" ? "#de8b67" : "#e5c17f",
              );
            }
          }
        },
      });
    }
    // A reservation is stock on a staging pallet. Only allocated trips get vehicles.
    const reserved = (opt.waiting || []).filter((l) => l.qty > 0);
    const displayed = reserved.slice(0, 6);
    const chosen = reserved.find(isTripSelected);
    if (chosen && !displayed.includes(chosen))
      displayed[displayed.length - 1] = chosen;
    for (const [i, load] of displayed.entries()) {
      const col = i % 3,
        row = Math.floor(i / 3),
        x = 313 + col * 4 - row * 5,
        y = 142 + col * 2 + row * 2.5;
      actors.push({
        type: "trip",
        id: load.id,
        orderId: load.orderId,
        x,
        y,
        r: 5,
        h: 9,
        selected: isTripSelected(load),
        label: (load.id || "Load") + " · Staged",
        paint: () => {
          block(x, y, 4, 4, 1, "#a58a62", "#897755", "#756a4e");
          parcel(x, y - 1, load.item, load.qty >= 6);
        },
      });
    }
    actors.sort((a, b) => a.y - b.y || a.x - b.x);
    for (const a of actors) {
      operationMarker(a.x, a.y + 1, a.r, a.selected, a.type === "worker");
      a.paint();
    }
    for (const a of actors)
      if (a.selected) {
        const tip = a.y - a.h - 3;
        poly(
          [
            [a.x - 3, tip - 3],
            [a.x + 4, tip - 3],
            [a.x, tip + 2],
          ],
          "#476253",
        );
        poly(
          [
            [a.x - 2, tip - 3],
            [a.x + 3, tip - 3],
            [a.x, tip],
          ],
          a.type === "worker" ? "#bff0d0" : "#ffdb95",
        );
      }
    view.entities = actors.map(({ paint, ...entry }) => entry);
  }
  function drawFocusLabels(canvas, v) {
    const ctx = canvas.getContext("2d");
    if (typeof ctx.measureText !== "function") return;
    const selected = v.entities.filter((a) => a.selected);
    const labels = [];
    ctx.setTransform(canvas.width / v.w, 0, 0, canvas.height / v.h, 0, 0);
    ctx.font = '600 12px "DM Sans", sans-serif';
    ctx.textBaseline = "middle";
    for (const a of selected) {
      const px = (a.x - v.left) * v.scale,
        py = (a.y - v.top - a.h - 5) * v.scale;
      if (px < 0 || px > v.w || py < 0 || py > v.h) continue;
      const width = Math.ceil(ctx.measureText(a.label).width) + 14,
        height = 21;
      const x = Math.max(2, Math.min(v.w - width - 2, px - width / 2));
      let y = Math.max(2, py - height);
      for (const old of labels) {
        if (
          x < old.x + old.w + 3 &&
          x + width + 3 > old.x &&
          y < old.y + old.h + 2 &&
          y + height + 2 > old.y
        )
          y = old.y - height - 3;
      }
      if (y < 1) continue;
      ctx.fillStyle = "#345347";
      ctx.fillRect(x, y, width, height);
      ctx.fillStyle = a.type === "worker" ? "#c1edce" : "#ffda94";
      ctx.fillRect(x, y, 3, height);
      ctx.fillStyle = "#fffbed";
      ctx.fillText(a.label, x + 8, y + height / 2);
      const box = { x, y, w: width, h: height };
      a.tag = box;
      labels.push(box);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  function routeOverlay() {
    for (const edge of network) {
      if (edge.enabled === false) continue;
      const path = edge.points;
      for (let j = 1; j < path.length; j++) {
        const a = path[j - 1],
          b = path[j],
          length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let i = 3; i < length; i += 7) {
          const x = a[0] + ((b[0] - a[0]) * i) / length,
            y = a[1] + ((b[1] - a[1]) * i) / length;
          rect(x, y + 1, 3, 1, "rgba(73,86,65,.26)");
          rect(x, y, 2, 1, edge.type === "upgrade" ? "#b5c991" : "#9eb49b");
        }
      }
    }
  }
  function markSurveyRoad(points, width, color, dashed = false) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i];
      if (!dashed) {
        ribbon(a, b, width, color);
        continue;
      }
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        length = Math.hypot(dx, dy);
      if (!length) continue;
      const pointAt = (n) => [
        a[0] + (dx * n) / length,
        a[1] + (dy * n) / length,
      ];
      for (let start = 0; start < length; start += 8) {
        ribbon(
          pointAt(start),
          pointAt(Math.min(length, start + 3)),
          width,
          color,
        );
      }
    }
  }
  function surveyOverlay(overlay) {
    if (!overlay) return;
    const geo = window.FarmCrew?.geo;
    const active = network.find((r) => r.id === overlay.selected);
    const selected =
      active ||
      (geo?.links[overlay.selected] && geo.sections[overlay.selected]);
    const dashed = !active || active.enabled === false;
    if (selected) {
      markSurveyRoad(selected.points, 2.85, "#845b39", dashed);
      markSurveyRoad(selected.points, 1.85, "#f4c77b", dashed);
    }
    if (overlay.mode === "traffic" && overlay.observed > 0) {
      const usage = overlay.roads || {};
      const max = Math.max(1, ...Object.values(usage));
      for (const road of network) {
        const seconds = usage[road.id];
        if (!(seconds > 0)) continue;
        const share = seconds / max;
        const tint =
          share > 0.6 ? "#bc6139" : share > 0.2 ? "#c5a14d" : "#698f78";
        markSurveyRoad(road.points, 0.65 + share, tint, road.enabled === false);
      }
    }
    if (overlay.mode === "wait" && overlay.dockWait > 0 && geo?.barn) {
      const [x, y] = geo.barn,
        busy = overlay.dockWait > 5;
      iso(x, y + 3, 6, 6, busy ? "rgba(179,87,51,.6)" : "rgba(212,161,76,.6)");
      line(x - 4, y + 1, x, y + 3, "#f2cf90");
      line(x, y + 3, x + 5, y, "#f2cf90");
    }
    if (selected) {
      for (const [x, y] of [selected.points[0], selected.points.at(-1)]) {
        // Stakes show the exact endpoints even when the traffic tint fills the road.
        line(x, y, x, y - 4, "#76573b", 2);
        rect(x, y - 5, 4, 2, "#f3bf71");
        rect(x, y - 5, 1, 1, "#fff2ba");
      }
    }
  }
  function draw(canvas, options = {}) {
    if (!canvas) return;
    const crew = options.crew,
      plots = Array.isArray(crew?.plots) ? crew.plots : [emptyField];
    const built = crew?.built || { mill: false, dairy: false, coop: false };
    const selected = selectedPlot(crew, plots);
    facilities(
      built,
      Math.max(0, Math.min(4, Number(crew?.rooms) || 0)),
      crew,
      plots,
      options.dock,
      options.levels,
      options.husbandry,
      options.season || "Spring",
    );
    const rect = canvas.getBoundingClientRect();
    const w = rect.width,
      h = rect.height;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (
      canvas.width !== integer(w * dpr) ||
      canvas.height !== integer(h * dpr)
    ) {
      canvas.width = integer(w * dpr);
      canvas.height = integer(h * dpr);
    }
    const zoom = Math.min(2.25, Math.max(0.69, Number(options.zoom) || 1));
    const verge = corners(selected, plots[selected]?.tiles?.length || 12);
    const [acreX, acreY] = midpoint(verge[0], verge[2]);
    const focusWidth =
      Math.abs(278 - acreX) + 120 + (verge[1][0] - verge[3][0] - 56) * 0.4;
    const scale =
      (options.focus
        ? Math.min(w / focusWidth, h / 132)
        : Math.min(Math.max(w / 529, h / 289), w / 399)) * zoom;
    const left = (options.focus ? (acreX + 278) / 2 : 236) - w / (2 * scale);
    const top = (options.focus ? (acreY + 144) / 2 : 144) - h / (2 * scale);
    const received = Number.isFinite(options.time)
      ? options.time
      : performance.now() / 1000;
    const previous = contexts.get(canvas);
    const t = previous
      ? previous.t +
        (options.paused || previous.paused
          ? 0
          : Math.max(0, received - previous.received))
      : received;
    const millTime =
      (previous?.millTime || 0) +
      (built.mill && options.milling && previous
        ? Math.max(0, t - previous.t)
        : 0);
    contexts.set(canvas, {
      plots,
      selected,
      built,
      millTime,
      husbandry: options.husbandry,
      scale,
      left,
      top,
      w,
      h,
      t,
      received,
      paused: !!options.paused,
    });
    brush = ctxFor(frameCanvas);
    brush.drawImage(staticCanvas, -OX, -OY);
    fieldLayer(plots, selected);
    if (options.routes) routeOverlay();
    surveyOverlay(options.roadOverlay);
    if (built.mill) sails(millTime);
    livestock(built, options.husbandry, t);
    // All working positions come from simulation claims, paths and cargo state.
    drawOperations(contexts.get(canvas), options, t);
    // Tiny highlights drifting downstream.
    for (let i = 0; i < 22; i++) {
      const y = ((i * 19 + t * (1 + (i % 3))) % 419) - 46,
        x = streamX(y) - 9 - ((i * 7) % 16);
      line(x, y, x + 2 + (i % 3), y, "#a5c7c3");
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = landscape.grass;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(
      frameCanvas,
      OX + left,
      OY + top,
      w / scale,
      h / scale,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    drawFocusLabels(canvas, contexts.get(canvas));
  }
  function anchors(canvas) {
    const v = contexts.get(canvas);
    if (!v) return {};
    const [px, py] = tilePoint(v.selected, 0);
    const field = [px + 4, py + 2];
    return Object.fromEntries(
      Object.entries({ ...anchorsWorld, field }).map(([key, [x, y]]) => [
        key,
        { x: (x - v.left) * v.scale, y: (y - v.top) * v.scale },
      ]),
    );
  }
  function hit(canvas, clientX, clientY) {
    const v = contexts.get(canvas);
    if (!v) return null;
    const r = canvas.getBoundingClientRect();
    const x = (clientX - r.left) / v.scale + v.left,
      y = (clientY - r.top) / v.scale + v.top;
    for (let p = 0; p < 4; p++) {
      if (!owns(v.plots, p)) continue;
      const [ox, oy] = tilePoint(p, 0),
        dx = x - ox,
        dy = y - oy;
      const u = dy + dx / 2,
        vv = dy - dx / 2;
      const [cols, rows] = plotSize(v.plots[p].tiles?.length || 12);
      if (u >= -4 && u <= cols * 8 - 4 && vv >= -4 && vv <= rows * 8 - 4)
        return "plot-" + p;
    }
    // Expanded paddocks extend past the original building selection ellipses.
    for (const yard of ["dairy", "coop"]) {
      const tier = v.husbandry?.[yard]?.expansions || 0;
      if (!tier || !v.built[yard]) continue;
      const poultry = yard === "coop",
        frontX = poultry ? 384 : 223 - 14 * tier,
        frontY = poultry ? 204 : 220 + 7 * tier;
      const u = frontY - y - (x - frontX) / 2,
        vv = frontY - y + (x - frontX) / 2;
      if (
        u >= 0 &&
        u <= (poultry ? 27 : 59) &&
        vv >= 0 &&
        vv <= (poultry ? 29 + 12 * tier : 45 + 14 * tier)
      )
        return yard;
    }
    let nearest = null,
      best = 1;
    for (const [name, [cx, cy, rx, ry]] of Object.entries(hitAreas)) {
      const score = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      if (score < best) {
        best = score;
        nearest = name;
      }
    }
    return nearest;
  }
  function entityHit(canvas, clientX, clientY) {
    const v = contexts.get(canvas);
    if (!v?.entities) return null;
    const rect = canvas.getBoundingClientRect(),
      px = clientX - rect.left,
      py = clientY - rect.top;
    const x = px / v.scale + v.left,
      y = py / v.scale + v.top;
    let chosen = null,
      best = 1;
    for (let i = v.entities.length - 1; i >= 0; i--) {
      const a = v.entities[i];
      if (a.id === null || a.id === undefined) continue;
      if (
        a.tag &&
        px >= a.tag.x &&
        px <= a.tag.x + a.tag.w &&
        py >= a.tag.y &&
        py <= a.tag.y + a.tag.h
      ) {
        chosen = a;
        break;
      }
      const ry = a.h * 0.54,
        score = ((x - a.x) / (a.r + 1)) ** 2 + ((y - a.y + ry * 0.8) / ry) ** 2;
      if (score < best) {
        best = score;
        chosen = a;
      }
    }
    return chosen ? { type: chosen.type, id: chosen.id } : null;
  }
  // The catalogue and field sprites use the same transparent pixel canvas.
  // Store each finished PNG once so market and stock views can share an image.
  const thumbnails = new Map();
  function grainIcon(key) {
    const oats = key === "oats",
      barley = key === "barley",
      base = oats ? "#aba079" : barley ? "#a17b4e" : "#ad8854";
    const gold = oats ? "#d2c3a0" : barley ? "#d2a05b" : "#dfba77",
      light = oats ? "#f0e2c1" : barley ? "#eed29a" : "#f4d99b";
    for (const [x, y, dir] of [
      [11, 11, -1],
      [21, 6, 0],
      [28, 11, 1],
    ]) {
      line(19, 31, x, y + 3, base, 2);
      if (oats) {
        for (const [u, v] of [
          [-4, 1],
          [4, 4],
          [-3, 7],
        ]) {
          line(x, y + v - 2, x + u, y + v, base);
          line(x + u, y + v, x + u + dir, y + v + 4, gold, 2);
          rect(x + u, y + v + 1, 1, 3, light);
        }
      } else {
        for (let i = 0; i < 4; i++) {
          const sx = x + (i % 2),
            sy = y + 2 * i;
          line(sx - 3, sy - 2, sx, sy + 1, gold, 2);
          line(sx + 2, sy - 2, sx, sy + 2, light, 2);
          if (barley) {
            line(sx - 3, sy - 2, sx - 4, sy - 5, base);
            line(sx + 3, sy - 2, sx + 4, sy - 6, light);
          }
        }
        line(x, y - 2, x, y - 4, light, 2);
      }
    }
    line(15, 24, 22, 26, "#795d44", 2);
    line(15, 23, 22, 25, "#bb8c63", 2);
    line(20, 27, 24, 30, "#aa7750", 2);
  }
  function cornIcon() {
    const cob = [
      [13, 25],
      [15, 12],
      [21, 5],
      [26, 5],
      [29, 10],
      [26, 20],
      [21, 27],
    ];
    poly(cob, "#bc8b46");
    outline(cob, "#937348");
    for (let r = 0; r < 7; r++)
      for (let c = 0; c < 3; c++) {
        if ((r === 0 || r === 6) && c === 2) continue;
        const x = 21 + c * 2 - Math.floor(r * 0.85),
          y = 7 + r * 2 + (c % 2);
        rect(x, y, 2, 2, c === 0 ? "#f9d990" : c === 1 ? "#eab85c" : "#d5a254");
      }
    poly(
      [
        [9, 29],
        [9, 20],
        [5, 13],
        [12, 17],
        [16, 26],
        [22, 22],
        [29, 15],
        [34, 13],
        [28, 21],
        [24, 28],
        [15, 32],
      ],
      "#638152",
    );
    poly(
      [
        [10, 28],
        [10, 20],
        [8, 16],
        [15, 24],
        [16, 28],
      ],
      "#91a867",
    );
    line(15, 30, 29, 18, "#aaba76", 2);
    line(11, 31, 15, 29, "#8b804e", 2);
  }
  function cloverIcon() {
    line(12, 30, 21, 15, "#527c54", 2);
    line(16, 24, 10, 16, "#6a925d", 2);
    for (const [x, y, dx, dy] of [
      [13, 20, -1, -1],
      [20, 15, 1, -1],
      [25, 20, 1, 1],
      [9, 14, -1, -1],
    ]) {
      ellipse(x, y, 5, 4, "#5b845a");
      ellipse(x + dx, y - 1, 4, 3, "#87a96e");
      line(x - 2, y - 1, x, y + 1, "#bad18c");
      line(x, y + 1, x + 2, y - 1, "#a8c382");
      rect(x + dx * 4, y + dy * 2, 1, 1, "#577d52");
    }
    line(21, 20, 27, 8, "#688451", 2);
    ellipse(27, 8, 4, 5, "#a47485");
    ellipse(26, 7, 3, 4, "#d295a5");
    rect(24, 5, 2, 2, "#f0c1c5");
    rect(27, 7, 2, 2, "#e2aeb4");
  }
  function peaIcon() {
    const pod = [
      [5, 25],
      [8, 20],
      [14, 19],
      [20, 17],
      [27, 12],
      [30, 8],
      [32, 7],
      [32, 14],
      [29, 21],
      [22, 27],
      [15, 30],
      [8, 29],
    ];
    poly(pod, "#4e7957");
    outline(pod, "#496d50");
    poly(
      [
        [7, 25],
        [13, 21],
        [20, 20],
        [27, 15],
        [29, 12],
        [27, 19],
        [20, 25],
        [14, 28],
        [8, 28],
      ],
      "#8fae66",
    );
    line(7, 26, 13, 23, "#c5d792", 2);
    for (const [x, y] of [
      [13, 24],
      [19, 22],
      [25, 18],
    ]) {
      ellipse(x, y, 3, 3, "#6b9254");
      ellipse(x - 1, y - 1, 2, 2, "#bdd37d");
      rect(x - 2, y - 2, 2, 1, "#e1e3a2");
    }
    line(31, 9, 32, 5, "#69915a");
    line(32, 5, 29, 3, "#69915a");
    line(29, 3, 26, 4, "#8eb366");
    poly(
      [
        [26, 10],
        [24, 6],
        [20, 5],
        [19, 7],
        [23, 10],
      ],
      "#76995b",
    );
  }
  function potatoIcon() {
    for (const [x, y, rx, ry] of [
      [12, 16, 8, 6],
      [25, 16, 8, 7],
      [19, 24, 10, 6],
    ]) {
      ellipse(x, y, rx, ry, "#886c50");
      ellipse(x, y - 1, rx - 1, ry - 1, "#b89169");
      ellipse(x - 2, y - 2, rx - 3, ry - 3, "#caa87a");
      line(x - 4, y - 3, x - 1, y - 4, "#e1c397");
      for (const [u, v] of [
        [-3, 1],
        [2, -2],
        [4, 2],
      ]) {
        rect(x + u, y + v, 2, 1, "#9b7858");
        rect(x + u, y + v + 1, 1, 1, "#c9aa83");
      }
    }
  }
  function sunflowerIcon() {
    line(19, 31, 21, 13, "#617e4f", 2);
    poly(
      [
        [19, 27],
        [12, 25],
        [7, 18],
        [12, 18],
        [17, 21],
      ],
      "#829d5f",
    );
    poly(
      [
        [20, 24],
        [24, 18],
        [31, 16],
        [28, 21],
        [22, 24],
      ],
      "#92a967",
    );
    line(11, 20, 18, 25, "#a1b777");
    for (let j = 0; j < 10; j++) {
      const a = (j * Math.PI) / 5,
        dx = Math.round(7 * Math.cos(a)),
        dy = Math.round(7 * Math.sin(a));
      ellipse(
        21 + dx,
        12 + dy,
        Math.abs(dx) > 4 ? 4 : 3,
        Math.abs(dy) > 4 ? 4 : 3,
        j % 2 ? "#ddb055" : "#f0c55c",
      );
    }
    ellipse(21, 12, 6, 6, "#8f6d46");
    ellipse(21, 12, 4, 4, "#775b41");
    for (const [x, y] of [
      [18, 10],
      [21, 9],
      [24, 11],
      [20, 12],
      [22, 14],
      [18, 13],
    ])
      rect(x, y, 1, 1, "#ba9763");
  }
  function churnIcon(goatMilk) {
    const band = goatMilk ? "#729b80" : "#7298ab";
    const shape = [
      [13, 29],
      [12, 26],
      [12, 15],
      [16, 10],
      [16, 7],
      [25, 7],
      [25, 10],
      [28, 15],
      [28, 28],
      [25, 30],
      [16, 31],
    ];
    poly(shape, "#a9b4a7");
    outline(shape, "#697c75");
    poly(
      [
        [14, 16],
        [18, 12],
        [19, 15],
        [18, 28],
        [14, 27],
      ],
      "#d6dac6",
    );
    line(24, 14, 26, 16, "#c0c8b9");
    rect(24, 16, 2, 11, "#899b92");
    rect(12, 19, 16, 5, band);
    rect(15, 20, 3, 3, goatMilk ? "#a3baa0" : "#a1b9c0");
    line(9, 15, 10, 10, "#788c81", 2);
    line(10, 10, 15, 9, "#9aa99c", 2);
    line(27, 10, 30, 12, "#889b91", 2);
    line(30, 12, 29, 17, "#74897e");
    ellipse(20, 7, 6, 2, "#879b91");
    line(15, 6, 24, 6, "#dce0c8");
    rect(18, 4, 5, 1, "#8b9b91");
    line(14, 28, 24, 29, "#c5cbbb");
  }
  function basketIcon(duckEggs) {
    const dark = duckEggs ? "#a4b7a4" : "#c3ac8e",
      light = duckEggs ? "#d9e1c8" : "#f0e1bd";
    poly(
      [
        [6, 20],
        [11, 16],
        [28, 15],
        [34, 20],
        [32, 27],
        [22, 31],
        [10, 28],
      ],
      "#886c51",
    );
    for (const [x, y, d] of [
      [14, 18, 5],
      [24, 15, 6],
      [21, 21, 5],
      [29, 20, 4],
    ]) {
      ellipse(x, y, 4, d, dark);
      ellipse(x - 1, y - 1, 3, d - 1, light);
      rect(x - 2, y - 3, 2, 2, duckEggs ? "#eaf0d6" : "#fff1ce");
      if (duckEggs) {
        rect(x + 1, y + 2, 1, 1, "#95b0a0");
        rect(x - 2, y + 1, 1, 1, "#a5b8a2");
      }
    }
    poly(
      [
        [6, 20],
        [12, 23],
        [22, 25],
        [34, 20],
        [32, 27],
        [22, 31],
        [10, 28],
      ],
      "#b78e63",
    );
    line(7, 20, 22, 25, "#d9ad77", 2);
    line(22, 25, 33, 20, "#a78059", 2);
    line(11, 26, 21, 29, "#d0a371");
    line(23, 29, 30, 26, "#8b7153");
  }
  function fleeceIcon() {
    for (const [x, y, r] of [
      [12, 18, 6],
      [17, 13, 6],
      [23, 12, 6],
      [27, 16, 6],
      [30, 22, 5],
      [22, 25, 6],
      [14, 25, 6],
      [10, 22, 5],
      [19, 19, 7],
    ]) {
      ellipse(x, y, r, r - 1, "#aba997");
      ellipse(x, y - 1, r - 1, r - 2, "#d5d3bd");
      rect(x - 2, y - 3, 3, 1, "#eeead4");
    }
    line(17, 10, 19, 15, "#ae8b67", 2);
    line(19, 15, 25, 19, "#ae8b67", 2);
    line(25, 19, 29, 25, "#9c795b", 2);
    line(13, 25, 22, 18, "#be9c72", 2);
    line(22, 18, 27, 15, "#aa8762", 2);
  }
  function flourIcon() {
    const p = [
      [15, 5],
      [25, 5],
      [23, 11],
      [24, 15],
      [29, 21],
      [30, 28],
      [25, 31],
      [14, 31],
      [10, 28],
      [11, 21],
      [17, 12],
    ];
    poly(p, "#cabca0");
    outline(p, "#907e67");
    poly(
      [
        [13, 25],
        [14, 20],
        [18, 15],
        [18, 27],
        [23, 30],
        [16, 30],
      ],
      "#e5dac0",
    );
    line(16, 10, 24, 11, "#a9875e", 2);
    line(17, 8, 23, 9, "#f0e4c6");
    rect(12, 22, 17, 3, "#ac755d");
    rect(14, 22, 4, 2, "#c18c72");
    rect(20, 15, 2, 4, "#a8997f");
    rect(18, 16, 2, 1, "#b2a68b");
  }
  function grazingIcon(kind) {
    const goat = kind === "goats",
      sheep = kind === "sheep";
    const leg = goat ? "#967957" : "#83816e",
      hoof = goat ? "#685c4d" : "#62675a";
    for (const [x, y] of [
      [12, 21],
      [21, 21],
      [9, 23],
      [23, 23],
    ]) {
      poly(
        [
          [x, y],
          [x + 3, y],
          [x + 2, y + 4],
          [x + 1, y + 8],
          [x - 1, y + 8],
        ],
        leg,
      );
      rect(x - 1, y + 7, 3, 2, hoof);
    }
    if (sheep) {
      ellipse(17, 18, 12, 8, "#a8a996");
      for (const [x, y, rx, ry] of [
        [8, 17, 4, 5],
        [11, 13, 4, 4],
        [16, 12, 5, 4],
        [22, 12, 5, 4],
        [25, 16, 5, 5],
        [23, 20, 5, 5],
        [17, 22, 5, 4],
        [12, 22, 4, 4],
        [8, 20, 4, 3],
        [15, 18, 5, 4],
        [20, 18, 5, 4],
      ]) {
        ellipse(x, y, rx, ry, "#d0ceba");
        ellipse(x, y - 1, rx - 1, ry - 1, "#e5e2ce");
        rect(x - 1, y - ry + 1, 2, 1, "#f3ecd7");
      }
      poly(
        [
          [24, 13],
          [27, 10],
          [32, 11],
          [34, 13],
          [33, 17],
          [35, 19],
          [34, 21],
          [30, 21],
          [27, 18],
        ],
        "#686e61",
      );
      ellipse(28, 11, 4, 2, "#d7d4bd");
      line(24, 13, 22, 15, "#7e8171", 2);
      rect(32, 14, 1, 1, "#e3dcc5");
      line(31, 20, 34, 20, "#515c51");
      return;
    }
    const base = goat ? "#bc966e" : "#e5dfc7",
      light = goat ? "#dfbb8b" : "#f3ecd5",
      shade = goat ? "#a2815f" : "#bbbba7";
    const torso = goat
      ? [
          [6, 15],
          [10, 12],
          [22, 13],
          [27, 8],
          [29, 10],
          [27, 18],
          [24, 20],
          [23, 23],
          [17, 23],
          [10, 22],
          [7, 21],
        ]
      : [
          [5, 14],
          [8, 10],
          [16, 10],
          [22, 11],
          [26, 10],
          [30, 13],
          [28, 18],
          [25, 21],
          [23, 24],
          [15, 23],
          [9, 22],
          [6, 20],
        ];
    poly(torso, base);
    outline(torso, shade);
    line(9, goat ? 13 : 11, 16, goat ? 13 : 11, light, 2);
    if (goat) {
      line(7, 17, 4, 12, "#b79875", 2);
      line(4, 12, 4, 10, light, 2);
      poly(
        [
          [23, 14],
          [24, 9],
          [27, 7],
          [29, 6],
          [32, 7],
          [32, 10],
          [35, 12],
          [34, 14],
          [30, 14],
          [28, 12],
          [27, 17],
        ],
        light,
      );
      poly(
        [
          [26, 8],
          [22, 9],
          [21, 11],
          [25, 10],
        ],
        "#a68966",
      );
      line(28, 7, 25, 4, "#8f8267", 2);
      line(25, 4, 22, 4, "#a79a7a", 2);
      line(30, 7, 29, 3, "#a99670", 2);
      line(29, 3, 26, 2, "#b5a480");
      poly(
        [
          [29, 13],
          [33, 14],
          [31, 17],
          [30, 19],
        ],
        "#9f8c70",
      );
      rect(31, 9, 1, 1, "#605b4c");
      rect(33, 12, 2, 1, "#8c775c");
      line(11, 20, 18, 21, "#c4a77d");
      line(19, 20, 23, 19, "#a98c68");
    } else {
      const patch = "#526058";
      poly(
        [
          [8, 11],
          [12, 10],
          [15, 12],
          [14, 15],
          [12, 15],
          [10, 18],
          [7, 17],
        ],
        patch,
      );
      poly(
        [
          [15, 19],
          [18, 16],
          [20, 16],
          [21, 18],
          [20, 21],
          [17, 23],
          [14, 22],
        ],
        patch,
      );
      poly(
        [
          [20, 11],
          [25, 11],
          [26, 14],
          [23, 16],
          [21, 15],
        ],
        patch,
      );
      rect(13, 22, 4, 2, "#c5a99a");
      line(6, 14, 3, 19, "#8d8f78");
      line(3, 19, 3, 23, "#686f61", 2);
      poly(
        [
          [26, 11],
          [27, 8],
          [32, 8],
          [34, 10],
          [33, 13],
          [35, 16],
          [33, 18],
          [30, 17],
          [27, 14],
        ],
        base,
      );
      poly(
        [
          [27, 9],
          [30, 8],
          [31, 10],
          [30, 12],
          [28, 12],
        ],
        patch,
      );
      line(26, 11, 23, 10, patch, 2);
      line(32, 9, 34, 8, "#ab9c78", 2);
      rect(31, 10, 1, 1, "#51594e");
      rect(32, 14, 4, 3, "#c7a08d");
      rect(35, 15, 1, 1, "#987a70");
    }
  }
  function poultryIcon(mallard) {
    // Draw the larger portrait at its native resolution to preserve feather details.
    if (mallard) {
      line(15, 23, 15, 28, "#aa8256", 2);
      line(15, 28, 10, 30, "#ca965b", 2);
      line(22, 24, 21, 29, "#c18651", 2);
      line(21, 29, 25, 30, "#dba764", 2);
      const body = [
        [4, 14],
        [9, 16],
        [16, 14],
        [22, 15],
        [23, 11],
        [26, 9],
        [30, 12],
        [28, 19],
        [29, 22],
        [25, 25],
        [19, 27],
        [12, 26],
        [7, 23],
        [5, 19],
      ];
      poly(body, "#a99580");
      outline(body, "#736e60");
      poly(
        [
          [7, 17],
          [12, 17],
          [16, 15],
          [22, 17],
          [23, 21],
          [17, 22],
          [11, 21],
        ],
        "#798a7d",
      );
      poly(
        [
          [10, 18],
          [15, 17],
          [20, 17],
          [19, 19],
          [12, 21],
        ],
        "#687d80",
      );
      line(13, 20, 17, 19, "#93a7a1", 2);
      line(9, 22, 17, 25, "#c7b69a");
      poly(
        [
          [22, 15],
          [28, 14],
          [29, 19],
          [28, 22],
          [24, 24],
          [23, 20],
        ],
        "#9e775e",
      );
      line(24, 15, 28, 15, "#e1d6b5", 2);
      ellipse(27, 10, 5, 5, "#4f7166");
      ellipse(27, 9, 4, 4, "#648c72");
      line(25, 7, 29, 7, "#86a38a");
      rect(29, 9, 1, 1, "#414e44");
      poly(
        [
          [30, 11],
          [34, 11],
          [36, 13],
          [36, 14],
          [29, 14],
        ],
        "#d7a45e",
      );
      line(31, 13, 35, 14, "#b98551");
    } else {
      line(16, 23, 15, 29, "#a58859", 2);
      line(15, 29, 11, 30, "#ba955e", 2);
      line(22, 24, 22, 29, "#c19a62", 2);
      line(22, 29, 26, 30, "#cea66b", 2);
      const body = [
        [4, 11],
        [8, 12],
        [14, 16],
        [18, 13],
        [22, 12],
        [24, 8],
        [28, 7],
        [31, 10],
        [29, 13],
        [29, 18],
        [26, 23],
        [21, 26],
        [14, 26],
        [9, 23],
        [8, 19],
        [5, 17],
      ];
      poly(body, "#d5c2a0");
      outline(body, "#96816a");
      poly(
        [
          [5, 12],
          [9, 14],
          [13, 18],
          [9, 18],
          [7, 16],
        ],
        "#b7a387",
      );
      poly(
        [
          [10, 19],
          [13, 16],
          [19, 15],
          [23, 17],
          [22, 20],
          [16, 23],
          [12, 22],
        ],
        "#c7b390",
      );
      line(12, 18, 17, 17, "#ebd9b5", 2);
      line(14, 20, 19, 18, "#dfccaa");
      poly(
        [
          [19, 16],
          [23, 12],
          [24, 8],
          [28, 7],
          [30, 10],
          [28, 15],
          [27, 19],
          [25, 19],
          [24, 16],
          [22, 18],
        ],
        "#eddfbc",
      );
      line(24, 7, 25, 4, "#aa5e47", 2);
      line(26, 7, 28, 4, "#b9654a", 2);
      rect(29, 6, 2, 2, "#cb7959");
      rect(28, 9, 1, 1, "#4b5146");
      rect(29, 12, 2, 4, "#b76c50");
      rect(30, 10, 4, 2, "#d0a15d");
    }
  }
  const inventoryArt = {
    wheat: () => grainIcon("wheat"),
    oats: () => grainIcon("oats"),
    barley: () => grainIcon("barley"),
    corn: cornIcon,
    clover: cloverIcon,
    peas: peaIcon,
    potatoes: potatoIcon,
    sunflower: sunflowerIcon,
    milk: () => churnIcon(false),
    goatMilk: () => churnIcon(true),
    eggs: () => basketIcon(false),
    duckEggs: () => basketIcon(true),
    wool: fleeceIcon,
    flour: flourIcon,
    dairy: () => grazingIcon("dairy"),
    sheep: () => grazingIcon("sheep"),
    goats: () => grazingIcon("goats"),
    coop: () => poultryIcon(false),
    ducks: () => poultryIcon(true),
  };
  function itemArt(key) {
    if (!Object.hasOwn(inventoryArt, key)) return "";
    if (thumbnails.has(key)) return thumbnails.get(key);
    const image = canvasLayer(40, 36),
      previous = brush;
    try {
      brush = image.getContext("2d");
      brush.imageSmoothingEnabled = false;
      inventoryArt[key]();
    } finally {
      brush = previous;
    }
    const url = image.toDataURL("image/png");
    thumbnails.set(key, url);
    return url;
  }
  window.FarmWorld = { draw, hit, anchors, entityHit, itemArt };
})();
