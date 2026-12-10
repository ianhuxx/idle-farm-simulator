/* Native pixel people and isometric machinery. Each action frame is selected
   from the crew, freight, or receiving bay simulation. */
(function (root) {
  "use strict";
  const TAU = Math.PI * 2;
  const groundDepth = 0.52;
  const unit = 0.095;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (n) => n * n * (3 - 2 * n);
  const phase = (p, a, b) => smooth(clamp((p - a) / (b - a)));
  const shift = (p, f, l, z) => [p[0] + f, p[1] + l, p[2] + z];
  const blends = new Map();

  function tone(hex, n) {
    const key = hex + n;
    if (blends.has(key)) return blends.get(key);
    const rgb = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16);
      return Math.round(n > 0 ? mix(v, 255, n) : v * (1 + n));
    });
    const result = "rgb(" + rgb.join(",") + ")";
    blends.set(key, result);
    return result;
  }

  function polygon(c, points, color) {
    c.beginPath();
    c.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) c.lineTo(...points[i]);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  function line(c, points, color, width) {
    c.beginPath();
    c.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) c.lineTo(...points[i]);
    c.lineWidth = width;
    c.lineCap = "round";
    c.lineJoin = "round";
    c.strokeStyle = color;
    c.stroke();
  }
  function ellipse(c, x, y, rx, ry, color, angle = 0) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, angle, 0, TAU);
    c.fillStyle = color;
    c.fill();
  }

  // Forward, left and height coordinates keep both hands, the implement and cargo
  // in the same pose when the worker turns up a row or crosses it diagonally.
  function frame(c, opt, dir, worldUnit) {
    let [fx, fy] = opt.heading || [dir || 1, 0.23];
    if (!fx && !fy) fx = dir || 1;
    fy /= groundDepth;
    const norm = Math.hypot(fx, fy) || 1;
    fx /= norm;
    fy /= norm;
    const point = ([f, l, z]) => [
      f * fx - l * fy,
      (f * fy + l * fx) * groundDepth - z,
    ];
    return {
      c,
      fx,
      fy,
      point,
      worldUnit,
      poly: (points, colour) => polygon(c, points.map(point), colour),
      line: (points, colour, width) =>
        line(c, points.map(point), colour, width),
      ellipse(p, rx, ry, color, tilt) {
        const [x, y] = point(p);
        ellipse(c, x, y, rx, ry, color, tilt);
      },
    };
  }
  function ring(g, center, forward, lateral, height, count = 16) {
    const result = [];
    for (let i = 0; i < count; i++) {
      const a = (TAU * i) / count;
      result.push(
        shift(center, forward * Math.cos(a), lateral * Math.sin(a), height),
      );
    }
    return result;
  }
  function sides(g, bottom, upper, color, topColor) {
    const faces = [];
    for (let i = 0; i < bottom.length; i++) {
      const j = (i + 1) % bottom.length;
      const a = g.point(bottom[i]),
        b = g.point(bottom[j]);
      if (b[0] > a[0]) continue;
      const len = Math.hypot(b[0] - a[0], (b[1] - a[1]) / groundDepth) || 1;
      const light = -0.06 + (0.38 * (a[1] - b[1])) / (len * groundDepth);
      faces.push({
        y: a[1] + b[1],
        pts: [bottom[i], bottom[j], upper[j], upper[i]],
        light,
      });
    }
    for (const face of faces.sort((a, b) => a.y - b.y)) {
      g.poly(face.pts, tone(color, Math.round(face.light * 10) / 10));
    }
    if (topColor) g.poly(upper, topColor);
  }
  function box(g, p, length, width, height, color, top) {
    const [a, b] = [length / 2, width / 2];
    const base = [
      [-a, -b],
      [a, -b],
      [a, b],
      [-a, b],
    ].map(([f, l]) => shift(p, f, l, 0));
    sides(
      g,
      base,
      base.map((v) => shift(v, 0, 0, height)),
      color,
      top || tone(color, 0.22),
    );
  }
  function limb(g, start, end, r1, r2, colour) {
    const a = g.point(start),
      b = g.point(end);
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len,
      ny = dx / len;
    const shape = [
      [a[0] + nx * r1, a[1] + ny * r1],
      [b[0] + nx * r2, b[1] + ny * r2],
      [b[0] - nx * r2, b[1] - ny * r2],
      [a[0] - nx * r1, a[1] - ny * r1],
    ];
    const positive = nx > 0 ? 1 : -1;
    const grad = g.c.createLinearGradient(
      a[0] - positive * nx * r1,
      a[1] - positive * ny * r1,
      a[0] + positive * nx * r1 + 0.01,
      a[1] + positive * ny * r1 + 0.01,
    );
    grad.addColorStop(0, tone(colour, 0.18));
    grad.addColorStop(0.45, colour);
    grad.addColorStop(1, tone(colour, -0.3));
    polygon(g.c, shape, grad);
    g.ellipse(start, r1, r1 * 0.85, grad);
    g.ellipse(end, r2, r2 * 0.85, grad);
  }
  const staff = [
    ["#bd7652", "#bd7755", "#374d58", "#d9b875"],
    ["#9b694f", "#829589", "#354b53", "#ccb282"],
    ["#d9a680", "#ac7e55", "#475464", "#aa8b62"],
    ["#875c46", "#72939d", "#344a53", "#dbb67c"],
    ["#d2a184", "#b9ae8a", "#526054", "#91866c"],
    ["#b9825c", "#8a766e", "#40535b", "#d0aa76"],
  ];
  const goods = {
    wheat: "#dfb862",
    oats: "#e3d2a2",
    barley: "#cfa35c",
    corn: "#e5b64a",
    clover: "#b688a0",
    peas: "#8ca765",
    sunflower: "#e5b346",
    potatoes: "#bd9270",
    milk: "#d3d8c7",
    goatMilk: "#d4d5c1",
    eggs: "#e4c59e",
    duckEggs: "#c6cbb3",
    wool: "#c5b9a5",
    flour: "#ddd3af",
    feed: "#aaa270",
    compost: "#66523d",
  };
  const grain = new Set([
    "wheat",
    "oats",
    "barley",
    "corn",
    "sunflower",
    "clover",
    "peas",
  ]);
  function goodsColor(item) {
    return goods[item] || "#c9ac78";
  }

  function bundle(g, p, item, size = 1) {
    const col = goodsColor(item);
    if (!grain.has(item)) {
      g.ellipse(p, 4.1 * size, 3 * size, col, -0.3);
      g.ellipse(
        shift(p, -0.7, 0, 1.1),
        1.5 * size,
        0.8 * size,
        tone(col, 0.25),
      );
      return;
    }
    for (let i = -2; i <= 2; i++) {
      const tip = shift(
        p,
        (3 + i) * size,
        i * 0.95 * size,
        (8 - Math.abs(i)) * size,
      );
      g.line([p, tip], i % 2 ? "#93814c" : "#ad9657", size);
      g.ellipse(tip, 1.4 * size, 2.7 * size, col, g.fx * 0.28);
    }
  }
  // Each key is a beat within the actual tile service, expressed as bend, hand
  // reach and hand height. The cut, gathering and lift are separate beat ranges.
  const poses = {
    plow: [
      [0, 0.08, 6, 52],
      [0.18, 0.1, 11, 57],
      [0.39, 0.6, 15, 36],
      [0.59, 0.96, 18, 24],
      [0.77, 0.7, 7, 28],
      [1, 0.14, 3, 47],
    ],
    sow: [
      [0, 0, 4, 45],
      [0.19, 0.42, -2, 39],
      [0.39, 0.74, 2, 33],
      [0.58, 0.26, 17, 53],
      [0.77, 0.13, 27, 49],
      [1, 0, 5, 43],
    ],
    water: [
      [0, 0.05, 6, 36],
      [0.22, 0.16, 13, 41],
      [0.42, 0.36, 17, 43],
      [0.76, 0.4, 19, 40],
      [1, 0.09, 7, 37],
    ],
    fertilize: [
      [0, 0.17, 6, 42],
      [0.26, 0.96, 13, 24],
      [0.43, 0.86, 9, 30],
      [0.64, 0.3, 17, 48],
      [0.78, 0.2, 29, 45],
      [1, 0.06, 5, 42],
    ],
    harvest: [
      [0, 0.05, 7, 42],
      [0.2, 0.72, 17, 23],
      [0.38, 1, 23, 12],
      [0.55, 1, 4, 14],
      [0.69, 0.98, 15, 15],
      [0.85, 0.58, 6, 30],
      [1, 0.12, -2, 44],
    ],
    unload: [
      [0, 0.02, 1, 38],
      [0.22, 0.34, 4, 31],
      [0.46, 0.08, 12, 51],
      [0.68, 0.34, 22, 50],
      [0.87, 0.29, 14, 36],
      [1, 0.06, 5, 37],
    ],
  };
  function poseAt(task, p) {
    const keys = poses[task];
    if (!keys) return [0, 3, 39];
    let i = 1;
    while (i < keys.length - 1 && p > keys[i][0]) i++;
    const a = keys[i - 1],
      b = keys[i],
      t = phase(p, a[0], b[0]);
    return [1, 2, 3].map((j) => mix(a[j], b[j], t));
  }
  function jointAlong(a, b, t) {
    return a.map((v, i) => mix(v, b[i], t));
  }
  function toneHex(hex, n) {
    const key = hex + ":" + n;
    if (blends.has(key)) return blends.get(key);
    const v = tone(hex, n)
      .match(/\d+/g)
      .map((s) => Number(s).toString(16).padStart(2, "0"));
    const result = "#" + v.join("");
    blends.set(key, result);
    return result;
  }
  function arm(g, side, shoulder, hand, shirt, skin) {
    const mid = jointAlong(shoulder, hand, 0.48);
    const dist = Math.hypot(
      shoulder[0] - hand[0],
      shoulder[2] - hand[2],
      shoulder[1] - hand[1],
    );
    const elbow = shift(
      mid,
      -Math.sqrt(Math.max(0, 18 * 18 - (dist * dist) / 4)) * 0.76,
      side * 2,
      -3,
    );
    limb(g, shoulder, elbow, 4.3, 3.15, shirt);
    const cuff = jointAlong(elbow, hand, 0.12);
    limb(g, elbow, cuff, 3.05, 3.15, toneHex(shirt, 0.16));
    limb(g, cuff, hand, 2.55, 1.85, skin);
    g.ellipse(hand, 2.15, 2.6, skin);
  }
  function face(g, neck, skin, hat, id) {
    const head = shift(neck, 1.7, 0, 5);
    g.ellipse(head, 4.6, 6.0, "#634c40");
    const jaw = shift(head, 1.4, 0, -0.7);
    g.ellipse(jaw, 4.0, 5.0, skin);
    if (g.fy > -0.55) {
      g.ellipse(shift(head, 4.8, 0, 0.15), 1.3, 1.6, toneHex(skin, 0.16));
      if (Math.abs(g.fx) > 0.38)
        g.ellipse(
          shift(head, 3.9, 1 * Math.sign(g.fx), 1.8),
          0.65,
          0.55,
          "#51483b",
        );
    } else {
      g.ellipse(
        shift(head, -1.2, 0, 1),
        4.4,
        4.5,
        id % 2 ? "#5d4b3b" : "#65513f",
      );
    }
    const brim = shift(head, 0.2, 0, 3.7);
    const base = ring(g, brim, 8.5, 7.3, 0),
      top = ring(g, brim, 8.4, 7.2, 0.9);
    sides(g, base, top, toneHex(hat, -0.35), toneHex(hat, 0.12));
    const crown = ring(g, brim, 4.9, 4.45, 1),
      ridge = ring(g, shift(brim, -0.3, 0, 0), 3.9, 3.65, 5.4);
    sides(g, crown, ridge, hat, toneHex(hat, 0.24));
    sides(g, crown, ring(g, brim, 4.65, 4.35, 2.4), "#715c43");
  }
  function shadow(g, length, width) {
    ellipse(
      g.c,
      length * 0.3,
      width * 0.61,
      length,
      width,
      "rgba(37,43,32,.17)",
      0.16,
    );
    g.ellipse([0, 0, 0], length * 0.53, width * 0.5, "rgba(30,37,28,.21)");
  }

  const handSprites = new Map();
  const uniform = [
    ["#cd8357", "#bb6247", "#356571", "#e5bd69"],
    ["#ac724f", "#5d996d", "#335c69", "#dab47c"],
    ["#e4a47c", "#a36993", "#4e617a", "#cb9658"],
    ["#996247", "#5b9da1", "#435b70", "#e3b76b"],
    ["#d49a76", "#cf9150", "#427066", "#9ca281"],
    ["#ba8058", "#7f829d", "#3c6772", "#daad6d"],
  ];
  function personSprite(id, task, frame, away, walking, bucket, item, pull) {
    const key = [id, task, frame, +away, +walking, bucket, item, +pull].join(
      "/",
    );
    if (handSprites.has(key)) return handSprites.get(key);
    const canvas = document.createElement("canvas");
    canvas.width = 46;
    canvas.height = 40;
    const c = canvas.getContext("2d"),
      [skin, shirt, pants, straw] = uniform[id],
      ink = "#3d4138",
      hair = "#694c38",
      boot = "#72533b",
      highlight = toneHex(skin, 0.25);
    // Ink in complete screen pixels. The two views share the same motion
    // timing, while hat back, bib, sleeve and boots change with orientation.
    const rect = (x, y, w, h, col) => {
      c.fillStyle = col;
      c.fillRect(Math.round(x), Math.round(y), w, h);
    };
    function stroke(x0, y0, x1, y1, col, w = 1) {
      x0 = Math.round(x0);
      y0 = Math.round(y0);
      x1 = Math.round(x1);
      y1 = Math.round(y1);
      let dx = Math.abs(x1 - x0),
        dy = -Math.abs(y1 - y0),
        err = dx + dy,
        sx = x0 < x1 ? 1 : -1,
        sy = y0 < y1 ? 1 : -1;
      while (true) {
        rect(x0, y0, w, w, col);
        if (x0 === x1 && y0 === y1) break;
        let e = 2 * err;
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
    const p = frame / 9,
      stride = walking ? Math.sin(p * TAU) : 0,
      bob = walking && Math.abs(stride) > 0.78 ? 1 : 0;
    const pose = poseAt(task, p),
      bend = task ? pose[0] : 0,
      root = 15,
      collarX = root + Math.round(3 * bend),
      collarY = 16 + Math.round(4 * bend) - bob,
      headX = collarX + 1,
      headY = collarY - 8,
      hipY = 25 - bob,
      clothShadow = toneHex(shirt, -0.33),
      legShadow = toneHex(pants, -0.3),
      hem = toneHex(pants, 0.24);
    const armX = task
        ? 18 + Math.round(pose[1] * 0.28)
        : walking
          ? 17 - Math.round(stride * 3)
          : 17,
      armY = task ? 35 - Math.round(pose[2] * 0.3) : bucket ? 22 : 24 - bob;
    // Creased trouser legs and leather clogs keep traction at the actual feet.
    function foot(far) {
      const d = far ? -1 : 1,
        x = root + d * 2 + Math.round(stride * d * 3),
        y = 34 - (walking && stride * d > 0.5 ? 2 : 0) - (far ? 1 : 0);
      stroke(root + d, hipY - 2, x - d, hipY + 4, far ? legShadow : pants, 3);
      stroke(x - d, hipY + 4, x - 1, y - 2, far ? legShadow : pants, 3);
      if (!far) stroke(x, hipY + 4, x, y - 2, hem);
      rect(x - 1, y - 2, 3, 2, far ? "#594937" : boot);
      rect(x - 1, y, 5, 1, ink);
      rect(x + 1, y - 1, 3, 1, boot);
    }
    foot(true);
    foot(false);
    let offX = collarX - 5,
      offY = collarY + 3;
    const offHand =
      task === "plow"
        ? [armX + 2, armY - 3]
        : [root - 4 - Math.round(stride * 1.5), 23 - bob];
    stroke(offX, offY, ...offHand, clothShadow, 3);
    rect(offHand[0], offHand[1], 3, 2, skin);
    for (let y = collarY; y <= hipY; y++) {
      const k = (y - collarY) / Math.max(1, hipY - collarY),
        xx = Math.round(collarX * (1 - k) + root * k);
      rect(xx - 3, y, 7, 1, ink);
      rect(xx - 2, y, 5, 1, shirt);
      rect(xx - 2, y, 1, 1, clothShadow);
    }
    rect(root - 3, hipY - 3, 7, 4, pants);
    rect(root - 3, hipY, 6, 1, legShadow);
    if (!away) {
      stroke(collarX - 1, collarY, root, hipY - 4, hem, 1);
      stroke(collarX + 2, collarY, root + 2, hipY - 4, pants, 1);
      rect(root, hipY - 6, 4, 4, pants);
      rect(root + 1, hipY - 5, 2, 1, hem);
      rect(root, hipY - 6, 1, 1, "#e3bd71");
    } else {
      stroke(collarX - 2, collarY, root + 2, hipY - 4, pants);
      stroke(collarX + 2, collarY, root - 1, hipY - 4, hem);
    }
    rect(headX - 2, headY + 6, 4, 3, skin);
    rect(headX - 4, headY + 1, 8, 5, hair);
    rect(headX - 3, headY + 6, 6, 1, hair);
    if (!away) {
      rect(headX - 1, headY + 2, 6, 4, skin);
      rect(headX + 4, headY + 4, 2, 1, highlight);
      rect(headX + 3, headY + 2, 1, 1, ink);
      rect(headX, headY + 3, 2, 1, highlight);
      rect(headX, headY + 6, 3, 1, skin);
      rect(headX - 3, headY + 3, 2, 2, skin);
    } else {
      rect(headX - 3, headY + 2, 6, 3, "#815c3d");
      rect(headX + 2, headY + 4, 2, 2, skin);
    }
    // Straw crown, indigo ribbon, sunlit brim and underside.
    rect(headX - 7, headY, 14, 2, ink);
    rect(headX - 6, headY - 1, 14, 2, straw);
    rect(headX - 5, headY - 2, 10, 2, "#a1794b");
    rect(headX - 4, headY - 4, 8, 3, straw);
    rect(headX - 3, headY - 5, 6, 1, toneHex(straw, 0.24));
    rect(headX - 3, headY - 4, 2, 2, "#f7da96");
    rect(headX - 4, headY - 2, 8, 1, away ? "#6f7259" : "#6c644b");
    rect(headX - 6, headY - 1, 3, 1, "#f5d787");
    if (task === "sow" || task === "fertilize") {
      rect(root - 5, hipY - 4, 4, 5, "#745235");
      rect(root - 5, hipY - 3, 3, 3, task === "sow" ? "#c39354" : "#8d7052");
      rect(root - 5, hipY - 4, 4, 1, "#d6ad64");
    }
    const elbowX = collarX + 3,
      elbowY = collarY + 4,
      handX = pull ? 13 : armX,
      handY = pull ? 23 : armY;
    stroke(collarX + 2, collarY + 1, elbowX, elbowY, clothShadow, 3);
    stroke(collarX + 2, collarY + 1, elbowX, elbowY - 1, shirt, 2);
    rect(elbowX, elbowY, 3, 1, toneHex(shirt, 0.34));
    stroke(elbowX, elbowY + 1, handX, handY, skin, 2);
    rect(handX, handY, 2, 2, highlight);
    if (task === "plow") {
      const lift = 1 - Math.sin(p * Math.PI),
        tipX = handX + 5 + Math.round(lift * 4),
        tipY = Math.round(32 - lift * 14);
      const dx = tipX - handX,
        dy = tipY - handY;
      stroke(handX - dx * 0.62, handY - dy * 0.62, tipX, tipY, ink, 2);
      stroke(handX - dx * 0.62, handY - dy * 0.62, tipX, tipY, "#ba8b53");
      rect(tipX - 1, tipY, 6, 2, "#697c77");
      rect(tipX + 1, tipY, 4, 1, "#c1c9aa");
      rect(tipX + 4, tipY + 1, 2, 3, "#91a396");
      rect(tipX + 4, tipY + 3, 2, 1, ink);
      if (p > 0.33 && p < 0.79) {
        rect(tipX + 2, tipY + 3, 2, 1, "#7a5636");
        rect(tipX + 5, tipY + 4, 2, 1, "#a9804b");
      }
    } else if (task === "water") {
      const tilt = p > 0.22 && p < 0.8;
      rect(handX - 2, handY + 2, 7, 5, "#4d7170");
      rect(handX - 1, handY + 2, 4, 4, "#75a9ac");
      rect(handX - 2, handY + 1, 5, 1, "#c0d4bf");
      stroke(handX + 4, handY + 4, handX + 9, handY + 1, "#557c80", 2);
      rect(handX + 8, handY, 3, 2, "#a9c9c1");
      if (tilt)
        for (let i = 0; i < 4; i++)
          rect(handX + 10 + (i % 2), handY + 3 + i * 2, 1, 1, "#b7e2e1");
    } else if (task === "harvest") {
      stroke(handX, handY + 1, handX + 4, handY - 1, "#986337", 2);
      stroke(handX + 4, handY - 1, handX + 7, handY - 3, "#c5d4bd", 2);
      stroke(handX + 8, handY - 2, handX + 9, handY - 6, "#789199");
      rect(handX + 8, handY - 6, 2, 1, "#dbe0cb");
      if (frame >= 6)
        for (let j = 0; j < 3; j++)
          stroke(
            offHand[0] + j,
            offHand[1] + 2,
            offHand[0] + j - 1,
            offHand[1] - 3 - (j % 2),
            goodsColor(item),
          );
    } else if (
      (task === "sow" || task === "fertilize") &&
      frame >= 5 &&
      frame < 9
    ) {
      for (let j = 0; j < 5; j++) {
        const d = (frame - 4) * 1.4 + j * 1.1;
        rect(
          handX + d,
          handY + Math.round(0.11 * d * d) - (j % 2),
          1 + (j % 2),
          1,
          task === "sow" ? "#e9c878" : j % 2 ? "#99805a" : "#745239",
        );
      }
    }
    if (bucket || task === "unload") {
      const bx = task === "unload" ? handX - 1 : root + 2,
        by = task === "unload" ? handY + 1 : hipY - 2;
      rect(bx - 1, by, 8, 5, "#795638");
      rect(bx, by + 1, 6, 3, "#c18d54");
      rect(bx - 1, by, 8, 1, "#e6b774");
      rect(bx + 1, by + 3, 5, 1, "#9a6e45");
      rect(bx + 2, by + 1, 1, 4, "#d3a362");
      if (bucket)
        for (let j = 0; j <= bucket; j++)
          rect(bx + j, by - 1 - (j % 2), 2, 2, goodsColor(item));
    }
    if (handSprites.size > 768) handSprites.clear();
    handSprites.set(key, canvas);
    return canvas;
  }
  function person(g, w, opt) {
    const moving = ["walk", "haul", "return"].includes(w.state) && !opt.parked,
      job = opt.job;
    const servicing = job ? job.state === "service" : w.state === "unload";
    const task = servicing
      ? "unload"
      : !job && w.state === "work"
        ? opt.task || w.task || ""
        : "";
    const distance =
      opt.distance ?? Math.max(0, (w.duration || 0) - (w.distance || 0));
    const p = job?.duration
      ? 1 - job.remaining / job.duration
      : (opt.progress ?? w.progress ?? 0);
    const frame = task
      ? Math.round((opt.reduced ? 0.55 : clamp(p)) * 9)
      : moving && !opt.reduced
        ? Math.floor(distance * 0.94) % 10
        : 2;
    const id = Math.abs(w.id || 0) % uniform.length,
      load = opt.load ?? w.cargo ?? 0,
      bucket = load
        ? Math.max(1, Math.ceil(3 * clamp(load / (opt.capacity || 4))))
        : 0;
    const sprite = personSprite(
      id,
      task,
      frame,
      g.fy < -0.42,
      moving,
      bucket,
      opt.item || w.item || "wheat",
      !!opt.pull,
    );
    shadow(g, 19, 5);
    g.c.save();
    g.c.scale(g.fx < 0 ? -1 : 1, 1);
    g.c.imageSmoothingEnabled = false;
    g.c.drawImage(
      sprite,
      -15 * 3.03,
      -34 * 3.03,
      sprite.width * 3.03,
      sprite.height * 3.03,
    );
    g.c.restore();
  }
  function wheel(g, f, l, r, width, spin, hub, rubber = true) {
    const side = l < 0 ? -1 : 1;
    const point = (a, depth = 0, rad = r) => [
      f + Math.cos(a) * rad,
      l + side * depth,
      r + Math.sin(a) * rad,
    ];
    const ringAt = (depth, rad) =>
      Array.from({ length: 20 }, (_, i) => point((i * TAU) / 20, depth, rad));
    const back = ringAt(-width * 0.5, r),
      front = ringAt(width * 0.5, r);
    const tread = rubber ? "#3f4642" : "#6c5b43";
    g.poly(back, tread);
    for (let i = 0; i < 20; i++) {
      const j = (i + 1) % 20;
      g.poly(
        [back[i], back[j], front[j], front[i]],
        i < 11 ? tread : toneHex(tread, 0.12),
      );
    }
    g.poly(front, rubber ? "#333b38" : "#594c39");
    g.poly(
      ringAt(width * 0.55, r * (rubber ? 0.56 : 0.76)),
      rubber ? hub : "#9b835e",
    );
    g.poly(
      ringAt(width * 0.57, r * (rubber ? 0.4 : 0.64)),
      rubber ? toneHex(hub, -0.14) : "#68583d",
    );
    for (let i = 0; i < (rubber ? 7 : 8); i++) {
      const a = spin + (i * TAU) / (rubber ? 7 : 8);
      if (rubber) {
        g.line(
          [
            point(a, width * 0.52, r * 0.9),
            point(a + 0.1, width * 0.52, r * 0.77),
          ],
          "#61665a",
          1.3,
        );
      } else {
        g.line(
          [point(a, width * 0.58, r * 0.18), point(a, width * 0.58, r * 0.7)],
          "#c3a36d",
          1.7,
        );
      }
    }
    g.ellipse([f, l + side * (width * 0.6), r], 2.5, 2.5, toneHex(hub, 0.28));
  }
  function crate(g, p, item, quantity) {
    box(g, p, 22, 18, 10, "#9f784e", "#806b49");
    const [f, l, z] = p;
    for (const side of [-1, 1]) {
      g.line(
        [
          [f - 10, l + side * 9, z + 4],
          [f + 10, l + side * 9, z + 4],
        ],
        "#715d45",
        1.1,
      );
      g.line(
        [
          [f - 10, l + side * 9, z + 8],
          [f + 10, l + side * 9, z + 8],
        ],
        "#c4a272",
        1.3,
      );
    }
    if (quantity > 0) {
      for (let i = 0; i < Math.min(4, quantity); i++) {
        bundle(
          g,
          shift(p, -7 + (i % 2) * 10, -4 + Math.floor(i / 2) * 7, 9),
          item,
          0.78,
        );
      }
    }
  }
  function seatDriver(g, start, id) {
    const [skin, shirt, pants, hat] = staff[(id || 0) % staff.length];
    const seat = shift(start, 0, 0, 3),
      neck = shift(seat, 1.5, 0, 21);
    const a = g.fx < 0 ? -1 : 1;
    limb(g, shift(seat, 0, 4 * a, 0), shift(seat, 12, 4 * a, -3), 4, 3, pants);
    limb(
      g,
      shift(seat, 12, 4 * a, -3),
      shift(seat, 15, 4 * a, -16),
      3,
      2.5,
      "#665644",
    );
    sides(
      g,
      ring(g, seat, 4.5, 5, 0),
      ring(g, neck, 4.7, 6, -4),
      shirt,
      toneHex(shirt, 0.15),
    );
    face(g, neck, skin, hat, id);
    const grips = shift(seat, 17, 1.5 * a, 9);
    arm(g, a, shift(neck, 0, 4 * a, -5), grips, shirt, skin);
    g.line([shift(grips, -2, 0, -3), shift(grips, 4, 0, 3)], "#555e53", 1.85);
  }
  function implement(g, task, p, spin, reduced) {
    if (!poses[task] || task === "unload") return;
    const f = -62;
    g.line(
      [
        [-29, 0, 14],
        [f, 0, 8],
      ],
      "#665f47",
      3.6,
    );
    if (task === "plow") {
      // Offset moldboards turn the earth individually behind the hitch.
      box(g, [f + 1, 0, 8], 7, 43, 3, "#9f6146", "#c4804d");
      for (const l of [-15, -1, 13]) {
        g.line(
          [
            [f + 1, l, 9],
            [f - 6, l, 3],
          ],
          "#494f43",
          2.8,
        );
        g.poly(
          [
            [f - 6, l, 7],
            [f - 13, l + 1, 6],
            [f - 16, l + 5, 1],
            [f - 5, l + 6, 1],
          ],
          "#889b8b",
        );
        g.line(
          [
            [f - 14, l + 4, 2],
            [f - 5, l + 6, 1],
          ],
          "#c4cab0",
          1.3,
        );
        if (p > 0.19 && p < 0.92)
          g.ellipse([f - 14 - ((l + 15) % 4), l + 4, 1], 3, 1.5, "#967145");
      }
    } else if (task === "sow" || task === "fertilize") {
      box(g, [f, 0, 8], 13, 30, 8, task === "sow" ? "#a76847" : "#8b8562");
      const bin = ring(g, [f, 0, 15], 7, 14, 1, 12);
      g.poly(bin, task === "sow" ? "#d3ab64" : "#69573c");
      g.line(
        [
          [f, -18, 8],
          [f, 18, 8],
        ],
        "#7c7961",
        2.8,
      );
      for (const l of [-14, -5, 5, 14]) {
        g.line(
          [
            [f, l, 8],
            [f - 4, l, 2],
          ],
          "#595c4b",
          1.7,
        );
        if (p > 0.28 && p < 0.87) {
          const t = reduced ? 0.63 : (p * 2.9 + l * 0.07 + 4) % 1;
          g.ellipse(
            [f - 5 - 6 * t, l, 5 * (1 - t)],
            1.1,
            0.8,
            task === "sow" ? "#d7b267" : "#826447",
          );
        }
      }
    } else if (task === "water") {
      const tank = [f, 0, 11];
      sides(
        g,
        ring(g, tank, 7.4, 11, 0),
        ring(g, tank, 7.4, 11, 13),
        "#799595",
        "#b2bcb0",
      );
      g.line(
        [
          [f, -26, 9],
          [f, 26, 9],
        ],
        "#869e98",
        2.6,
      );
      for (const l of [-24, -15, 0, 15, 24]) {
        g.line(
          [
            [f, l, 9],
            [f, l, 6],
          ],
          "#b2b7a3",
          1.9,
        );
        if (p > 0.15 && p < 0.91) {
          const a = reduced ? 0.55 : (p * 4.2 + l * 0.02 + 3) % 1;
          g.line(
            [
              [f - a * 3, l, 6 * (1 - a)],
              [f - a * 3 - 0.6, l, 5 * (1 - a)],
            ],
            "#c4e0d4",
            1.45,
          );
        }
      }
    } else {
      box(g, [f, 0, 4.8], 10, 41, 4, "#947344");
      for (let l = -19; l <= 19; l += 5) {
        const cut = reduced ? 0.45 : Math.cos(spin + l * 0.09) * 1.3;
        g.poly(
          [
            [f - 4, l - 2, 5.4],
            [f - 11 - cut, l, 3.7],
            [f - 4, l + 2, 5.4],
          ],
          "#c5c1a1",
        );
      }
      for (const l of [-18, 18])
        g.line(
          [
            [f + 2, l, 6],
            [f - 6, l, 11],
          ],
          "#6b7053",
          1.8,
        );
      g.line(
        [
          [f - 6, -18, 11],
          [f - 6, 18, 11],
        ],
        "#b29a63",
        1.8,
      );
    }
  }
  function tractor(g, w, opt, parked = false) {
    g.c.save();
    g.c.scale(1.36, 1.36);
    const auto = opt.level >= 3;
    const near = g.fx < 0 ? -1 : 1;
    const task = !parked && w.state === "work" ? opt.task || w.task : "";
    const progress = opt.reduced
      ? 0.58
      : clamp(opt.progress ?? w.progress ?? 0);
    const distance =
      opt.reduced || parked
        ? 0
        : (opt.distance ?? Math.max(0, (w.duration || 0) - (w.distance || 0)));
    const spin = distance / (14 * unit);
    const body = auto ? "#287c81" : "#438244",
      metal = "#4f5b50";
    shadow(g, 47, 13);
    if (task && g.fy >= 0)
      implement(
        g,
        task,
        progress,
        opt.reduced ? 0 : progress * TAU,
        opt.reduced,
      );
    for (const [f, r] of [
      [-23, 17],
      [26, 10.8],
    ])
      wheel(g, f, -near * 16, r, 8, spin, auto ? "#c8bf86" : "#d7ad56");
    box(g, [0, 0, 11.5], 69, 24, 5.5, metal);
    box(g, [16, 0, 18], 36, 20, 13, body);
    box(g, [17, 0, 30], 32, 19, 1.8, toneHex(body, 0.2));
    for (const side of [-1, 1]) {
      g.line(
        [
          [5, side * 10.1, 26],
          [27, side * 10.1, 26],
        ],
        auto ? "#e6cb7a" : "#eed390",
        2.1,
      );
      for (const f of [6, 11, 16, 21])
        g.line(
          [
            [f, side * 10.3, 21],
            [f + 1, side * 10.3, 24],
          ],
          "#405c48",
          1.2,
        );
    }
    const end = 34.1;
    g.poly(
      [
        [end, -9, 18],
        [end, 9, 18],
        [end, 9, 30],
        [end, -9, 30],
      ],
      "#4b5a50",
    );
    for (let z = 20; z <= 28; z += 2.4)
      g.line(
        [
          [end + 0.2, -7, z],
          [end + 0.2, 7, z],
        ],
        "#9caa94",
        0.9,
      );
    for (const l of [-7.5, 7.5])
      g.ellipse([end + 0.7, l, 28], 2.05, 1.8, "#e8dbab");
    box(g, [2, -6, 31.5], 2.7, 3, 12.5, "#505b51");
    box(g, [2, -6, 44], 3.4, 3.5, 1.2, "#718171");
    for (const l of [-1, 1]) {
      box(g, [-23, l * 15, 32], 22, 9.5, 2.5, body);
      g.line(
        [
          [-29, l * 10, 33],
          [-26, l * 10, 50],
          [-12, l * 10, 50],
        ],
        "#465b50",
        2.1,
      );
    }
    if (auto) {
      box(g, [-14, 0, 19], 22, 18, 9, toneHex(body, 0.04));
      box(g, [-14, 0, 28], 15, 13, 4, "#b5bdac");
      for (const l of [-8, 8])
        g.poly(
          [
            [-23, l, 31],
            [-6, l, 31],
            [-9, l, 46],
            [-21, l, 46],
          ],
          l === near * 8 ? "#83a9a4" : "#648b8e",
        );
      box(g, [-15, 0, 46], 19, 20, 2.5, "#47737a", "#8fb4a9");
      g.line(
        [
          [-17, 0, 31],
          [-17, 0, 48],
        ],
        "#778b83",
        2.5,
      );
      box(g, [-17, 0, 47], 9, 7, 3, "#c5c8af");
      g.ellipse([-21, 0, 49], 1.6, 1.6, "#e9b55e");
    } else {
      box(g, [-15, 0, 20], 12, 15, 4, "#514b3d");
      if (!parked) seatDriver(g, [-15, 0, 23], w.id);
    }
    wheel(g, -23, near * 16, 17, 9, spin, auto ? "#c8bf86" : "#d7ad56");
    wheel(
      g,
      26,
      near * 15,
      10.8,
      6,
      (spin * 17) / 10.8,
      auto ? "#d8cfa0" : "#e1bb6c",
    );
    if (task && g.fy < 0)
      implement(
        g,
        task,
        progress,
        opt.reduced ? 0 : progress * TAU,
        opt.reduced,
      );
    const cargo = opt.load ?? w.cargo ?? 0;
    if (cargo > 0) {
      box(g, [-38, 0, 12], 18, 23, 4, "#725f45");
      crate(g, [-38, 0, 16], opt.item || w.item, cargo);
    }
    g.c.restore();
  }
  function horse(g, f, spin, moving) {
    const near = g.fx < 0 ? -1 : 1,
      col = "#976c48",
      mane = "#544b3d";
    const sway = moving ? 0.48 * Math.cos(spin * 2) : 0;
    function pair(side) {
      for (const fore of [-1, 1]) {
        const move = moving
          ? Math.sin(spin + (side === fore ? 0 : Math.PI))
          : 0;
        const hip = [f + fore * 14, side * 5, 27 + sway],
          ankle = [
            f + fore * 14 + move * 5,
            side * 5,
            3 + Math.max(0, -move) * 2.8,
          ];
        const knee = shift(
          jointAlong(hip, ankle, 0.53),
          fore * 2 + Math.abs(move) * 1.8,
          0,
          -1.1,
        );
        limb(g, hip, knee, 3.3, 1.8, col);
        limb(g, knee, ankle, 1.8, 1.4, toneHex(col, -0.2));
        g.ellipse(shift(ankle, 1, 0, -1.2), 2.3, 1.5, mane);
      }
    }
    pair(-near);
    limb(g, [f - 12, 0, 29 + sway], [f + 12, 0, 29 + sway], 7.8, 7.6, col);
    limb(g, [f + 10, 0, 32 + sway], [f + 17, 0, 43 + sway], 6, 3.6, col);
    limb(g, [f + 18, 0, 43 + sway], [f + 24, 0, 39 + sway], 3.6, 2.7, col);
    g.line(
      [
        [f + 14, 0, 46 + sway],
        [f + 10, 0, 38 + sway],
        [f + 7, 0, 34 + sway],
      ],
      mane,
      2.7,
    );
    g.line(
      [
        [f - 16, 0, 30 + sway],
        [f - 20, 0, 24 + sway],
        [f - 22, 0, 17],
      ],
      mane,
      3.45,
    );
    for (const s of [-1, 1])
      g.poly(
        [
          [f + 16, s * 1.6, 44 + sway],
          [f + 15.5, s * 2.8, 49 + sway],
          [f + 18, s * 2, 45 + sway],
        ],
        col,
      );
    g.line(
      [
        [f + 8, -5.5, 35],
        [f + 11, 0, 27],
        [f + 8, 5.5, 35],
      ],
      "#6d5840",
      2.3,
    );
    g.line(
      [
        [f + 18, near * 2, 43],
        [f + 24, near * 2, 39],
      ],
      "#65523e",
      1,
    );
    pair(near);
  }
  function freight(g, trip, opt) {
    const tier = clamp(opt.tier || opt.level || trip.tier || 1, 1, 3);
    const near = g.fx < 0 ? -1 : 1;
    const job = opt.job;
    const progress = clamp(Number(opt.progress ?? trip.progress) || 0);
    const service = job?.state === "service";
    const serviceProgress =
      service && job.duration ? clamp(1 - job.remaining / job.duration) : 0;
    const handling = opt.reduced && service ? 0.58 : serviceProgress;
    const quantity = trip.qty ?? 0;
    const loaded = job
      ? job.mode === "receive" || (service && serviceProgress > 0.76)
      : !!(opt.loaded ?? trip.loaded ?? quantity > 0);
    const dist = Number.isFinite(opt.distance)
      ? opt.distance
      : pathLength(trip.path) * progress;
    const spin = opt.reduced || job || opt.parked ? 0 : dist / (9 * unit);
    const moving = !job && !opt.parked && !opt.reduced;
    const item = opt.item || trip.item;
    const renderLoad = (f, z) => {
      if (loaded && quantity) crate(g, [f, 0, z], item, quantity);
      if (service && quantity && handling > 0.08 && handling < 0.94) {
        const p = job.mode === "receive" ? handling : 1 - handling;
        bundle(
          g,
          [
            f - 8 - p * 16,
            near * (2 + p * 12),
            z + 10 + 4 * Math.sin(p * Math.PI) - p * 6,
          ],
          item,
          0.85,
        );
      }
    };
    if (tier === 1) {
      shadow(g, 20, 6);
      const f = -8;
      wheel(g, f, -near * 9, 6.8, 2.6, spin, "#a28254", false);
      box(g, [f, 0, 6.5], 25, 19, 5, "#98734d");
      for (const s of [-1, 1])
        g.line(
          [
            [f, s * 8, 10],
            [25, s * 6, 33],
          ],
          "#826947",
          2.1,
        );
      renderLoad(f, 11.5);
      wheel(g, f, near * 9, 6.8, 2.6, spin, "#a28254", false);
      const [dx, dy] = g.point([33, 0, 0]);
      g.c.save();
      g.c.translate(dx, dy);
      person(
        g,
        {
          id: (trip.cartId || 0) + 3,
          state: moving ? "walk" : "idle",
          progress,
        },
        { distance: dist, reduced: opt.reduced, pull: true },
      );
      g.c.restore();
      return;
    }
    shadow(g, 44, 10);
    const metal = tier === 3 ? "#4a8581" : "#967148";
    for (const f of [-22, 19])
      wheel(g, f, -near * 13, 10.2, 4, spin, metal, tier === 3);
    box(g, [0, 0, 10], 63, 26, 4, "#586054");
    if (tier === 2) {
      const hf = 61;
      if (g.fy < 0) horse(g, hf, dist * 1.1, moving);
      for (const s of [-1, 1])
        g.line(
          [
            [19, s * 10, 14],
            [hf + 8, s * 5, 26],
          ],
          "#8d7855",
          2.2,
        );
      box(g, [-9, 0, 14], 40, 25, 7, "#a37d50");
      renderLoad(-11, 21);
      box(g, [16, 0, 15], 10, 16, 7, "#78674c");
      seatDriver(g, [16, 0, 21], 3);
      if (g.fy >= 0) horse(g, hf, dist * 1.1, moving);
    } else {
      box(g, [-9, 0, 14], 39, 26, 7, "#71908c");
      renderLoad(-12, 21);
      box(g, [19, 0, 14], 20, 24, 17, metal);
      g.poly(
        [
          [30, -10, 30],
          [30, 10, 30],
          [25, 10, 38],
          [25, -10, 38],
        ],
        "#a8c7c0",
      );
      g.poly(
        [
          [10, near * 11, 30],
          [27, near * 11, 30],
          [24, near * 10, 37],
          [12, near * 10, 37],
        ],
        "#8ba59d",
      );
      box(g, [18, 0, 38], 20, 24, 1.5, "#b3bfac");
      g.line(
        [
          [29, -9, 22],
          [29, 9, 22],
        ],
        "#d8cba5",
        1.5,
      );
      for (const l of [-8, 8]) g.ellipse([30, l, 24], 2, 1.4, "#e6dab2");
    }
    for (const f of [-22, 19])
      wheel(g, f, near * 13, 10.2, 4.5, spin, metal, tier === 3);
  }
  function pathLength(path) {
    let length = 0;
    if (!Array.isArray(path)) return 0;
    for (let i = 1; i < path.length; i++) {
      length += Math.hypot(
        path[i][0] - path[i - 1][0],
        path[i][1] - path[i - 1][1],
      );
    }
    return length;
  }
  function at(c, opt, target, draw) {
    if (!c || !target) return;
    c.save();
    c.translate(opt.x ?? target.x ?? 0, opt.y ?? target.y ?? 0);
    const transform = c.getTransform();
    const dpr = c.canvas.clientWidth
      ? c.canvas.width / c.canvas.clientWidth
      : 1;
    const cssScale =
      opt.screenScale ||
      Math.hypot(transform.a, transform.b) / Math.max(0.1, dpr);
    const optical = clamp(11 / Math.max(1, 8.3 * cssScale), 1, 1.35);
    const scale = unit * (opt.scale || 1) * optical;
    c.scale(scale, scale);
    draw(frame(c, opt, target.dir, scale));
    c.restore();
  }
  function worker(c, w, opt = {}) {
    at(c, opt, w, (g) => {
      const mechanized = w.id === 0 && opt.level >= 2;
      const receiving =
        !!opt.job || ["unload", "dockWait", "blocked"].includes(w.state);
      if (mechanized && !receiving) {
        tractor(g, w, opt);
        return;
      }
      if (mechanized) {
        const [dx, dy] = g.point([-70, -12, 0]);
        g.c.save();
        g.c.translate(dx, dy);
        tractor(g, { ...w, cargo: 0 }, { ...opt, load: 0 }, true);
        g.c.restore();
      }
      person(g, w, opt);
    });
  }
  function cart(c, trip, opt = {}) {
    at(c, opt, trip, (g) => freight(g, trip, opt));
  }
  root.EstateActors = { worker, cart };
})(window);
