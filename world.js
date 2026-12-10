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
    field: [171, 119],
    barn: [275, 111],
    mill: [350, 77],
    dairy: [216, 190],
    coop: [381, 168],
    market: [302, 218],
  };
  const hitAreas = {
    field: [170, 125, 59, 31],
    barn: [279, 109, 43, 37],
    mill: [350, 74, 27, 36],
    dairy: [217, 195, 49, 29],
    coop: [380, 173, 31, 23],
    market: [302, 219, 32, 24],
  };
  let staticCanvas, frameCanvas, brush, random;
  const plotBounds = { x: 105, y: 76, w: 131, h: 89 };
  let plotGround, plotCanvas, lastPlotKey;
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
  const grass = "#a1bb72";
  function streamX(y) {
    return 46 + Math.sin((y + 50) / 66) * 12 + Math.sin(y / 26) * 9 + y * 0.14;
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
    rect(-OX, -OY, BW, BH, grass);
    const lawns = ["#a7bf75", "#98b66c", "#a6bc70", "#9db86e", "#a9bf77"];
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
        line(x - 2, y - 2, x, y, "#8aa664");
        rect(x + 1, y - 2, 1, 2, "#92ab66");
        rect(x - 2, y - 3, 1, 1, "#b8ca80");
      } else
        rect(
          x,
          y,
          1 + random() * 2,
          1,
          choose(["#93ae67", "#b4c67e", "#a9c179", "#a8be71"]),
        );
    }
    for (let n = 0; n < 760; n++) {
      const x = random() * BW - OX,
        y = random() * BH - OY;
      for (let a = 0; a < 2 + random() * 6; a++) {
        const fx = x + (random() - 0.5) * 15,
          fy = y + (random() - 0.5) * 7;
        rect(fx, fy, 1, 2, "#769456");
        rect(
          fx,
          fy - 1,
          2,
          1,
          choose(["#e3d491", "#eedb92", "#e9e9c1", "#cbc8ac"]),
        );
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
  const roadPaths = [
    [
      [-110, 284],
      [128, 165],
      [152, 153],
      [218, 186],
      [275, 157],
      [367, 111],
      [389, 100],
      [444, 127],
      [501, 99],
      [673, 185],
    ],
    [
      [183, 168],
      [238, 140],
      [275, 157],
      [346, 193],
      [398, 219],
      [550, 295],
      [682, 360],
    ],
    [
      [346, 193],
      [298, 217],
      [273, 230],
      [238, 248],
      [178, 278],
      [110, 312],
    ],
    [
      [346, 193],
      [366, 183],
      [383, 192],
    ],
    [
      [367, 111],
      [349, 102],
    ],
    [
      [218, 186],
      [203, 178],
    ],
  ];
  function roads() {
    const layers = [
      ["#8da564", 7],
      ["#b3a575", 6],
      ["#cabc8a", 5],
      ["#dbca98", 4],
    ];
    for (const [c, r] of layers)
      for (const path of roadPaths) {
        for (let j = 1; j < path.length; j++) {
          const [x0, y0] = path[j - 1],
            [x1, y1] = path[j];
          poly(
            [
              [x0, y0 - r],
              [x1, y1 - r],
              [x1, y1 + r],
              [x0, y0 + r],
            ],
            c,
          );
          ellipse(x0, y0, r, r, c);
          ellipse(x1, y1, r, r, c);
        }
      }
    for (const path of roadPaths)
      for (let j = 1; j < path.length; j++) {
        const [x0, y0] = path[j - 1],
          [x1, y1] = path[j],
          d = Math.abs(x1 - x0);
        for (let n = 0; n < d * 0.65; n++) {
          const t = random(),
            x = x0 + (x1 - x0) * t,
            y = y0 + (y1 - y0) * t + (random() - 0.5) * 8;
          rect(
            x,
            y,
            1 + random() * 2,
            1,
            choose(["#cfba88", "#d9c695", "#e4d3a4", "#c4ae7c"]),
          );
        }
      }
  }
  function bridge() {
    const y = 196,
      x = streamX(y) - 18;
    block(x - 13, y + 13, 10, 44, 4, "#b18c5e", "#725f47", "#76644d");
    for (let k = 0; k < 44; k += 3) {
      line(
        x - 23 + k,
        y + 4 - k / 2,
        x - 14 + k,
        y + 9 - k / 2,
        k % 2 ? "#c69c6b" : "#8a704e",
      );
    }
    for (const [dx, dy] of [
      [-23, 4],
      [-13, 9],
    ]) {
      line(x + dx, y + dy - 6, x + dx + 42, y + dy - 27, "#796447", 2);
      line(x + dx, y + dy - 7, x + dx + 42, y + dy - 28, "#d3b588");
      for (let k = 0; k < 45; k += 14) {
        rect(x + dx + k, y + dy - k / 2 - 9, 3, 10, "#85684d");
        rect(x + dx + k, y + dy - k / 2 - 9, 2, 2, "#d2b284");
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
    const p = warm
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
    grove(164, 33, 61, 26, 58);
    grove(231, 4, 47, 21, 38);
    grove(444, 40, 54, 27, 47);
    grove(508, 105, 54, 47, 66);
    grove(522, 232, 68, 38, 63);
    grove(409, 293, 80, 30, 72);
    grove(133, 280, 54, 25, 42);
    grove(93, 135, 17, 19, 14);
    grove(97, 5, 25, 22, 13);
    grove(619, 20, 62, 141, 74);
    grove(299, -56, 100, 38, 87);
    grove(301, 395, 119, 49, 110);
    trees.sort((a, b) => a[1] - b[1]);
    for (const [x, y, s, pine] of trees)
      pine ? conifer(x, y, s) : oak(x, y, s, random() < 0.12);
  }
  function cropPlot(x, y, a, b, type, ripe = true) {
    iso(x, y + 2, a + 1, b + 1, "#859b5f");
    iso(x, y, a, b, "#9d794e");
    const light = type === "wheat" ? (ripe ? "#d8b662" : "#b1ae63") : "#a18b59";
    const dirt = type === "wheat" ? "#ae8a54" : "#94754c";
    iso(x, y - 1, a - 1, b - 1, light);
    const dx = type === "wheat" ? 5 : 6;
    for (let i = 3; i < a; i += dx) {
      line(x - i, y - i / 2 - 1, x - i + b - 2, y - i / 2 - b / 2, dirt, 2);
    }
    // Paint from the far corner forward so individual stalks overlap by depth.
    for (let j = b - 3; j > 1; j -= 3)
      for (let i = a - 3; i > 1; i -= dx) {
        const xx = x - i + j,
          yy = y - (i + j) / 2 - 2,
          k = random();
        if (type === "wheat") {
          const high = ripe
            ? ["#f2d27a", "#e8bf69", "#f3d887"]
            : ["#c3c879", "#d4c97a", "#b4b968"];
          line(xx, yy, xx - 1, yy - 4, "#ab854a");
          line(xx, yy - 1, xx + 2, yy - 5, k > 0.5 ? "#b3974e" : "#b99951");
          rect(xx - 1, yy - 6, 1, 3, choose(high));
          rect(xx - 2, yy - 4, 2, 1, high[1]);
          rect(xx + 2, yy - 6, 1, 2, high[0]);
          if (k > 0.6) rect(xx - 1, yy - 7, 1, 1, high[2]);
        } else {
          const shade = type === "greens" ? "#688650" : "#738848",
            mid = type === "greens" ? "#86a45e" : "#98ac62";
          rect(xx - 1, yy - 2, 4, 2, shade);
          rect(xx - 2, yy - 3, 2, 2, mid);
          rect(xx + 1, yy - 4, 2, 2, mid);
          rect(xx, yy - 4, 2, 2, type === "greens" ? "#a6bd74" : "#b4bf6e");
          if (type === "carrot" && k > 0.67) rect(xx, yy - 1, 1, 1, "#cb8d4b");
        }
      }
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
  function scarecrow(x, y) {
    rect(x, y - 9, 2, 10, "#8c7151");
    line(x - 5, y - 9, x + 5, y - 7, "#806849");
    poly(
      [
        [x - 3, y - 11],
        [x, y - 12],
        [x + 3, y - 9],
        [x + 2, y - 4],
        [x - 2, y - 5],
      ],
      "#909a85",
    );
    rect(x - 1, y - 14, 3, 3, "#d9b486");
    rect(x - 4, y - 15, 8, 2, "#b58d52");
    rect(x - 1, y - 17, 4, 3, "#d6ae66");
    rect(x + 1, y - 10, 4, 1, "#c78053");
    rect(x + 3, y - 9, 2, 1, "#ab6846");
  }
  function activeCrop(field, stage) {
    const x = 175,
      y = 158,
      a = 64,
      b = 53,
      watered = !!field.watered;
    iso(x, y + 2, a + 1, b + 1, "#859b5f");
    iso(x, y, a, b, watered ? "#93764f" : "#ac8a58");
    for (let i = 2; i < a; i += 5) {
      line(
        x - i,
        y - i / 2 - 1,
        x - i + b - 2,
        y - i / 2 - b / 2,
        watered ? "#765e44" : "#94704b",
        2,
      );
      line(
        x - i + 2,
        y - i / 2 - 1,
        x - i + b,
        y - i / 2 - b / 2,
        watered ? "#aa885a" : "#bd9863",
      );
    }
    for (let k = 0; k < 150; k++) {
      const i = 1 + random() * (a - 2),
        j = 1 + random() * (b - 2);
      rect(
        x - i + j,
        y - (i + j) / 2 - 1,
        1 + random(),
        1,
        watered ? "#8b704b" : "#a88356",
      );
    }
    if (stage === 0) return;
    const crop = field.crop;
    for (let j = b - 3; j > 1; j -= crop === "corn" ? 5 : 3)
      for (let i = a - 3; i > 1; i -= crop === "corn" ? 7 : 5) {
        const xx = x - i + j,
          yy = y - (i + j) / 2 - 2;
        if (stage === 1) {
          rect(xx, yy - 2, 1, 2, "#718651");
          rect(xx - 1, yy - 2, 1, 1, "#a2ad64");
          if (random() > 0.5) rect(xx + 1, yy - 3, 1, 1, "#a3ad65");
        } else if (crop === "corn") {
          const h = stage === 2 ? 4 : stage === 3 ? 7 : 9;
          line(xx, yy, xx, yy - h + 1, "#688348");
          line(xx + 1, yy - 2, xx + 1, yy - h, "#95a657");
          line(xx, yy - 1, xx - 3, yy - 4, "#7f984f");
          line(xx - 2, yy - 3, xx - 4, yy - 3, "#adb969");
          line(xx + 1, yy - 4, xx + 4, yy - 6, "#809747");
          rect(xx + 3, yy - 7, 2, 1, "#a7b463");
          if (stage >= 3) {
            rect(xx - 1, yy - 6, 2, 3, stage === 4 ? "#dbb455" : "#acaa55");
            rect(xx + 1, yy - h - 1, 1, 2, "#d0b76b");
          }
        } else if (crop === "clover") {
          const c = stage >= 3 ? "#84a05b" : "#809556";
          rect(xx - 2, yy - 2, 4, 2, "#647f4c");
          rect(xx - 2, yy - 3, 2, 2, c);
          rect(xx + 1, yy - 4, 2, 2, "#99ae69");
          if (stage >= 3) rect(xx - 1, yy - 3, 2, 2, "#a4b778");
          if (stage === 4 && random() > 0.38) {
            rect(xx - 1, yy - 5, 2, 2, "#c08f9a");
            rect(xx - 1, yy - 5, 1, 1, "#dfb8c0");
          }
        } else {
          const h = stage === 2 ? 3 : 5;
          line(xx, yy, xx - 1, yy - h, "#85954e");
          line(xx, yy - 1, xx + 2, yy - h - 1, "#adb367");
          if (stage === 3) rect(xx - 2, yy - h - 1, 2, 2, "#c8ba71");
        }
      }
  }
  function fieldDecor(field = { crop: "wheat" }, stage = 4) {
    if (stage === 4 && field.crop === "wheat")
      cropPlot(175, 158, 64, 53, "wheat");
    else activeCrop(field, stage);
    cropPlot(141, 109, 29, 39, "greens");
    fence(111, 128, 145, 145);
    fence(151, 148, 165, 155);
    sign(191, 157);
    scarecrow(145, 136);
    hay(203, 144, 0.85);
    hay(211, 143, 0.72);
  }
  function pasture() {
    const x = 223,
      y = 220,
      a = 59,
      b = 45;
    iso(x, y, a, b, "#aaba74");
    for (let k = 0; k < 190; k++) {
      const i = random() * a,
        j = random() * b;
      rect(
        x - i + j,
        y - (i + j) / 2,
        2,
        1,
        choose(["#a3b16d", "#b5c480", "#99ad69"]),
      );
    }
    fence(164, 190, 209, 168);
    fence(209, 168, 268, 197);
    building(194, 190, 19, 15, 11, 7, shedPalette, "shed");
    hay(178, 191, 0.8);
    milkCan(199, 193);
    milkCan(203, 191);
    fence(164, 190, 223, 220);
    fence(223, 220, 242, 211);
    fence(256, 204, 268, 197);
    for (const [x, y] of [
      [205, 201],
      [213, 204],
      [243, 200],
      [221, 214],
      [235, 187],
    ])
      tuft(x, y);
  }
  function henHouse() {
    iso(384, 204, 27, 29, "#c0b67c");
    for (let k = 0; k < 80; k++) {
      const i = random() * 25,
        j = random() * 27;
      rect(384 - i + j, 203 - (i + j) / 2, 1, 1, "#aa9e68");
    }
    fence(358, 190, 385, 177);
    fence(385, 177, 413, 190);
    building(381, 178, 21, 20, 13, 9, coopPalette, "coop");
    block(374, 180, 4, 4, 1, "#be9f70", "#937d56", "#9f845b");
    barrel(399, 171, 0.75);
    crate(399, 176, 4, 4);
    fence(358, 190, 368, 195);
    fence(377, 200, 384, 204);
    fence(384, 204, 413, 190);
  }
  function staticScene() {
    if (staticCanvas) return;
    staticCanvas = document.createElement("canvas");
    staticCanvas.width = BW;
    staticCanvas.height = BH;
    frameCanvas = document.createElement("canvas");
    frameCanvas.width = BW;
    frameCanvas.height = BH;
    brush = ctxFor(staticCanvas);
    random = seeded(340187);
    terrain();
    roads();
    bridge();
    // Outlying farms and vegetable beds give all four edges a continuing landscape.
    cropPlot(280, 48, 31, 42, "greens");
    cropPlot(296, 52, 12, 41, "carrot");
    cropPlot(412, 102, 24, 31, "greens");
    cropPlot(432, 109, 17, 30, "carrot");
    cropPlot(397, 250, 22, 25, "greens");
    cropPlot(423, 260, 23, 25, "carrot");
    cropPlot(92, 261, 23, 24, "carrot");
    woodland();
    for (const [x, y, s] of [
      [101, 210, 0.75],
      [105, 210, 0.5],
      [324, 265, 0.7],
      [328, 266, 0.45],
      [461, 168, 0.8],
      [462, 171, 0.42],
      [302, 49, 0.55],
      [136, 63, 0.48],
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
    ])
      tuft(x, y);
    fence(255, 70, 281, 57);
    fence(284, 57, 301, 65);
    const q = plotBounds;
    plotGround = document.createElement("canvas");
    plotGround.width = q.w;
    plotGround.height = q.h;
    plotGround
      .getContext("2d")
      .drawImage(staticCanvas, OX + q.x, OY + q.y, q.w, q.h, 0, 0, q.w, q.h);
    plotCanvas = document.createElement("canvas");
    plotCanvas.width = q.w;
    plotCanvas.height = q.h;
    fieldDecor();
    mill();
    // Rear lean-to, silver grain silo and cross-braced red gambrel barn.
    building(271, 113, 23, 18, 14, 8, shedPalette, "shed");
    silo(309, 117, 10, 32);
    silo(326, 117, 7, 24);
    building(278, 143, 36, 34, 26, 19, barnPalette, "barn");
    crate(246, 132, 6, 5);
    crate(240, 133, 5, 5);
    barrel(291, 141);
    barrel(297, 138, 0.85);
    hay(316, 134, 0.92);
    hay(322, 132, 0.84);
    hay(319, 129, 0.71);
    pasture();
    henHouse();
    market();
    sign(346, 186);
    sign(271, 236);
    fence(404, 230, 426, 219);
    fence(426, 219, 451, 231);
    // A farm dog and its bowl by the storehouse.
    rect(303, 140, 7, 3, "#a47f51");
    rect(304, 142, 1, 2, "#785f47");
    rect(308, 142, 1, 2, "#785f47");
    rect(309, 138, 3, 3, "#8c704f");
    rect(310, 138, 1, 1, "#6b5b48");
    rect(302, 138, 1, 3, "#a47f51");
    ellipse(315, 140, 2, 1, "#8e9787");
  }
  function fieldFrame(field) {
    const stage =
      field.phase === "empty"
        ? 0
        : field.phase === "ready"
          ? 4
          : field.growth < 0.28
            ? 1
            : field.growth < 0.68
              ? 2
              : 3;
    // The original stage is already part of the static landscape.
    if (field.crop === "wheat" && stage === 4) return;
    const key = [field.crop, stage, field.watered].join("-"),
      q = plotBounds;
    if (key !== lastPlotKey) {
      const previous = brush;
      brush = plotCanvas.getContext("2d");
      brush.setTransform(1, 0, 0, 1, 0, 0);
      brush.drawImage(plotGround, 0, 0);
      brush.setTransform(1, 0, 0, 1, -q.x, -q.y);
      random = seeded(86712);
      fieldDecor(field, stage);
      brush = previous;
      lastPlotKey = key;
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
  function tractor(x, y, dir, t, autonomous = false) {
    const r = (dx, dy, w, h, c) =>
      rect(x + (dir > 0 ? dx : -dx - w), y + dy, w, h, c);
    ellipse(x + 1, y + 1, 10, 2, "#9b9560");
    r(-8, -5, 17, 4, "#4c6655");
    r(-7, -6, 8, 3, "#799453");
    r(0, -7, 7, 4, "#83a663");
    r(1, -7, 5, 1, "#b0bd7b");
    r(4, -9, 1, 3, "#627567");
    r(6, -6, 2, 2, "#e6d394");
    if (autonomous) {
      r(-6, -13, 6, 7, "#68877e");
      r(-5, -12, 4, 3, "#b8d0bc");
      r(-7, -14, 8, 2, "#71935c");
      r(-3, -16, 2, 2, Math.sin(t * 4) > 0.45 ? "#f4cb70" : "#bd9651");
    } else {
      r(-5, -10, 4, 5, "#718675");
      r(-4, -12, 3, 3, "#d5b18c");
      r(-5, -13, 4, 1, "#dbc078");
    }
    for (const [dx, rad] of [
      [-5, 3],
      [5, 2],
    ]) {
      ellipse(x + dx * dir, y - 1, rad, rad, "#46564c");
      ellipse(x + dx * dir, y - 1, rad - 1, rad - 1, "#b59c5c");
      rect(x + dx * dir, y - 1, 1, 1, "#d1bc76");
    }
  }
  const junction = [275, 157],
    cross = [346, 193];
  const entrances = {
    field: [[187, 166], [238, 140], junction],
    barn: [[278, 147], junction],
    dairy: [[238, 205], [252, 199], [218, 186], junction],
    coop: [[375, 187], [366, 183], cross, junction],
    market: [[292, 231], [277, 228], [299, 217], cross, junction],
    mill: [[349, 102], [367, 111], junction],
  };
  function routeBetween(from, to) {
    const a = entrances[from],
      b = entrances[to];
    if (!a || !b) return [];
    let ai = a.length - 1,
      bi = b.length - 1;
    while (ai > 0 && bi > 0 && a[ai - 1] === b[bi - 1]) {
      ai--;
      bi--;
    }
    return a.slice(0, ai + 1).concat(b.slice(0, bi).reverse());
  }
  function pathPoint(path, pct) {
    const lens = path
      .slice(1)
      .map(([x, y], i) => Math.hypot(x - path[i][0], y - path[i][1]));
    let dist =
      lens.reduce((a, b) => a + b, 0) * Math.max(0, Math.min(0.99999, pct));
    for (let i = 0; i < lens.length; i++) {
      if (dist <= lens[i]) {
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
  function cart(x, y, dir, t) {
    ellipse(x + 2, y + 1, 6, 2, "#a69a6e");
    block(x, y - 1, 5, 5, 3, "#c8a56b", "#ac8558", "#876b4d");
    hay(x, y - 4, 0.45);
    ellipse(x - 3, y, 2, 2, "#675f4b");
    ellipse(x + 4, y - 1, 2, 2, "#675f4b");
    rect(x - 3, y, 1, 1, "#c5a573");
    rect(x + 4, y - 1, 1, 1, "#c5a573");
    line(x + dir * 3, y - 2, x + dir * 7, y - 2, "#9c7d53");
    farmer(x + dir * 8, y, dir, t, false);
  }
  function routeOverlay() {
    for (const [name, path] of Object.entries(entrances)) {
      for (let j = 1; j < path.length; j++) {
        const a = path[j - 1],
          b = path[j],
          len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let i = 0; i < len; i += 6) {
          const x = a[0] + ((b[0] - a[0]) * i) / len,
            y = a[1] + ((b[1] - a[1]) * i) / len;
          rect(x, y, 3, 2, "#527964");
          rect(x, y, 2, 1, "#d0e4a0");
        }
      }
      ellipse(path[0][0], path[0][1], 2, 2, "#5b8066");
    }
  }
  function draw(canvas, options = {}) {
    if (!canvas) return;
    staticScene();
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
    const scale = Math.min(Math.max(w / 529, h / 289), w / 331) * zoom;
    const left = 278 - w / (2 * scale),
      top = 146 - h / (2 * scale);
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
    contexts.set(canvas, {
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
    if (options.field) fieldFrame(options.field);
    if (options.routes) routeOverlay();
    sails(t);
    cow(210 + Math.sin(t * 0.09) * 2, 198, 1, t * 0.64);
    cow(237, 193, -1, t * 0.71 + 2);
    cow(229, 209, -1, t * 0.52 + 1, true);
    for (const [i, x, y, dir] of [
      [0, 380, 194, 1],
      [1, 396, 190, -1],
      [2, 385, 198, 1],
      [3, 389, 186, -1],
    ])
      hen(x + Math.sin(t * 0.19 + i) * 2, y, dir, t * 0.9 + i, i === 3);
    const fieldLevel = options.levels?.field || 1;
    if (fieldLevel >= 2) {
      const cycle = (t * 0.026) % 2,
        f = cycle > 1 ? 2 - cycle : cycle;
      tractor(
        145 + f * 36,
        144 - f * 18,
        cycle > 1 ? -1 : 1,
        t,
        fieldLevel >= 3,
      );
    } else
      farmer(
        158 + Math.sin(t * 0.07) * 3,
        142 - Math.sin(t * 0.07) * 1.5,
        1,
        t * 0.32,
      );
    const hauls = Array.isArray(options.hauls) ? options.hauls : [];
    if (hauls.length) {
      for (const haul of hauls) {
        const path = routeBetween(haul.from, haul.to);
        if (path.length > 1) {
          const [x, y, d] = pathPoint(path, Number(haul.progress) || 0);
          cart(x, y, d, t);
        }
      }
    } else {
      // The farmhand waits beside the wagon while the dispatch queue is empty.
      cart(263, 163, 1, 0);
    }
    const workerPath = [
      [361, 113],
      [337, 125],
      [319, 134],
      [337, 125],
      [361, 113],
    ];
    const [wx, wy, wd] = pathPoint(workerPath, (t * 0.015) % 1);
    farmer(wx, wy, wd, t);
    // Tiny highlights drifting downstream.
    for (let i = 0; i < 22; i++) {
      const y = ((i * 19 + t * (1 + (i % 3))) % 419) - 46,
        x = streamX(y) - 9 - ((i * 7) % 16);
      line(x, y, x + 2 + (i % 3), y, "#a5c7c3");
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = grass;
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
  }
  function anchors(canvas) {
    const v = contexts.get(canvas);
    if (!v) return {};
    return Object.fromEntries(
      Object.entries(anchorsWorld).map(([key, [x, y]]) => [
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
  window.FarmWorld = { draw, hit, anchors };
})();
