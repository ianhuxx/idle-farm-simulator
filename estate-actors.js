/* Articulated estate actors. Positions are in the same survey units as the farm.
   Pose inputs are snapshots from the crew, freight and receiving-bay simulation. */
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
  function basket(g, p, fullness, item, tilt = 0) {
    const radius = 9.8;
    const base = ring(g, p, radius * 0.77, 5.2, 0, 12);
    const rim = ring(
      g,
      shift(p, tilt * 2.5, 0, 0),
      radius,
      7.1,
      8.7 - tilt * 1.7,
      12,
    );
    sides(g, base, rim, "#a98352", "#69583d");
    for (const z of [2.3, 5.5]) {
      const r = ring(
        g,
        p,
        radius * (0.77 + (0.23 * z) / 8.7),
        5.2 + (1.9 * z) / 8.7,
        z,
        12,
      );
      g.line(
        r.filter((v) => g.point(v)[1] >= g.point(p)[1] - z - 1),
        "#c39c67",
        0.9,
      );
    }
    const level = clamp(fullness);
    if (level > 0) {
      const n = Math.max(1, Math.ceil(level * 5));
      for (let i = 0; i < n; i++) {
        const up = 6.6 + level * 3 + (i % 3) * 0.6;
        bundle(
          g,
          shift(p, -5 + 2.7 * i, i % 2 ? -1.3 : 1.6, up),
          item,
          0.58 + level * 0.15,
        );
      }
    }
    const ends = [
      shift(p, 0, -6.7, 8.3),
      shift(p, 0, -4, 14.8),
      shift(p, 0, 2.5, 16),
      shift(p, 0, 7, 8.4),
    ];
    g.line(ends, "#795d3b", 1.45);
    g.line(ends.slice(0, 3), "#d6b57b", 0.65);
  }
  // Each key is a beat within the actual tile service, expressed as bend, hand
  // reach and hand height. The cut, gathering and lift are separate beat ranges.
  const poses = {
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
  function leg(g, side, hip, foot, pants) {
    const dx = foot[0] - hip[0],
      dz = foot[2] - hip[2],
      dist = Math.max(0.01, Math.hypot(dx, dz));
    const bow = Math.sqrt(Math.max(1, 21 * 21 - 0.25 * dist * dist));
    const knee = shift(
      jointAlong(hip, foot, 0.51),
      (-dz / dist) * bow,
      side * 0.4,
      (dx / dist) * bow,
    );
    const calf = jointAlong(knee, foot, 0.58);
    limb(g, hip, knee, 4.65, 3.55, pants);
    limb(g, knee, foot, 3.5, 2.45, toneHex(pants, -0.08));
    limb(g, calf, foot, 3, 2.5, "#625242");
    const heel = shift(foot, -1.9, 0, -1.2),
      toe = shift(foot, 4.2, 0, -1.7);
    limb(g, heel, toe, 2.55, 2.35, "#514438");
    g.line(
      [shift(heel, 0, side * 0.45, -1.5), shift(toe, 0.4, side * 0.4, -1)],
      "#383b34",
      1.25,
    );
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
  function scatter(g, hand, p, compost) {
    const flight = clamp(
      (p - (compost ? 0.57 : 0.54)) / (compost ? 0.4 : 0.41),
    );
    if (flight <= 0 || flight >= 1) return;
    for (let i = 0; i < (compost ? 6 : 8); i++) {
      const t = clamp(flight * (1 + i * 0.027) - i * 0.026);
      const tip = shift(
        hand,
        t * (12 + (i % 4) * 4),
        t * (i - 3) * 2.5,
        (1 - t) * (t * 25) - t * hand[2] + 1,
      );
      g.ellipse(
        tip,
        compost ? 1.25 : 0.86,
        compost ? 0.9 : 0.6,
        compost ? (i % 2 ? "#70583d" : "#9a7c50") : "#e6c46f",
      );
    }
  }
  function watering(g, hand, p, reduced) {
    const tilt = phase(p, 0.19, 0.43) * (1 - phase(p, 0.74, 0.97));
    const body = shift(hand, 1, 0, -7);
    const base = ring(g, body, 5.3, 3.5, 0, 12),
      rim = ring(g, shift(body, 1.5 * tilt, 0, 0), 5, 3.7, 7, 12);
    sides(g, base, rim, "#809b9a", "#b7c9bf");
    g.line(
      [
        shift(body, -3, 0, 6),
        shift(body, -4, 0, 10),
        shift(body, 2, 0, 11),
        shift(body, 4, 0, 6),
      ],
      "#6b827e",
      1.25,
    );
    const tip = shift(body, 13, 0, 8 - tilt * 5);
    limb(g, shift(body, 4, 0, 2.7), tip, 2, 1.2, "#7f9996");
    g.ellipse(tip, 2.05, 1.4, "#afbfaf");
    if (tilt < 0.35) return;
    for (let i = 0; i < 6; i++) {
      const t = reduced ? 0.2 + i * 0.116 : (p * 4.3 + i * 0.167) % 1;
      const drop = shift(
        tip,
        7 * t + (i % 3) * 1.5 * t,
        ((i % 3) - 1) * t * 2.1,
        -(tip[2] - 1) * t * t,
      );
      g.line([drop, shift(drop, 0.4, 0, -1.45)], "#b9e2de", 1.12);
    }
  }
  function sickle(g, hand, p) {
    const sweep = phase(p, 0.31, 0.54);
    const base = shift(hand, 4 - 6 * sweep, -1, 2),
      end = shift(base, 6 - 3 * sweep, -5, 2.5);
    g.line([shift(hand, -1.5, 0, -2), base], "#926c41", 2.3);
    const [a, b, c] = [base, shift(base, 10, -1, 7), end].map(g.point);
    g.c.beginPath();
    g.c.moveTo(...a);
    g.c.quadraticCurveTo(...b, ...c);
    g.c.quadraticCurveTo(b[0] - 2, b[1] + 3, a[0], a[1]);
    g.c.fillStyle = "#c8c9ab";
    g.c.fill();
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

  function person(g, w, opt) {
    const [skin, shirt, pants, hat] = staff[Math.abs(w.id || 0) % staff.length];
    const near = g.fx < 0 ? -1 : 1,
      far = -near;
    const moving = ["walk", "return", "haul"].includes(w.state) && !opt.parked;
    const job = opt.job;
    const working = w.state === "work" && !job;
    const servicing = job ? job.state === "service" : w.state === "unload";
    const task = servicing ? "unload" : working ? opt.task || w.task : "";
    const p = clamp(
      job?.duration && Number.isFinite(job.remaining)
        ? 1 - job.remaining / job.duration
        : (opt.progress ?? w.progress ?? 0),
    );
    const articulation = opt.reduced ? (task === "harvest" ? 0.43 : 0.58) : p;
    const [bend, reach, alt] = poseAt(task, articulation);
    const distance =
      opt.distance ?? Math.max(0, (w.duration || 0) - (w.distance || 0));
    const stance = 0.44,
      step = 17;
    const projectedSpeed = Math.hypot(g.fx, g.fy * groundDepth);
    const cycleDistance = (2 * step * g.worldUnit * projectedSpeed) / stance;
    const gait =
      moving && !opt.reduced
        ? distance / cycleDistance + (w.id || 0) * 0.19
        : 0.17;
    const bob = moving && !opt.reduced ? 0.95 * Math.cos(gait * TAU * 2) : 0;
    const load = Math.max(0, opt.load ?? w.cargo ?? 0);
    const filled = clamp(load / Math.max(1, opt.capacity || 4));
    const item = opt.item || w.item || "wheat";
    const hips = [-2.9 * bend, 0, 43 - 11 * bend + bob],
      neck = shift(hips, 17 * bend + 1.5, 0, 30 - 13 * bend);
    const chest = jointAlong(hips, neck, 0.77);
    const sling = load > 0 || task === "unload";
    const carrying = sling && !working;
    const feet = {},
      hands = {},
      shoulders = {};
    for (const side of [-1, 1]) {
      const swing = (gait + (side === 1 ? 0.5 : 0)) % 1;
      // The stance foot travels backwards under the pelvis; only the returning
      // foot leaves the ground. Both feet keep their marks throughout field work.
      const stride =
        moving && !opt.reduced
          ? swing < stance
            ? mix(step, -step, swing / stance)
            : mix(-step, step, smooth((swing - stance) / (1 - stance)))
          : side * (working ? 5.8 : 3.5);
      const lift =
        moving && !opt.reduced && swing > stance
          ? 7.2 * Math.sin((Math.PI * (swing - stance)) / (1 - stance))
          : 0;
      feet[side] = [stride, side * 3.6, 3.1 + lift];
      shoulders[side] = shift(chest, 0, side * 6, 0);
      hands[side] = [moving ? -stride * 0.65 : 2, side * 7.4, 40 + bob];
    }
    const lead = 1,
      other = -lead;
    if (task) {
      hands[lead] = [reach, 5.2, alt];
      hands[other] =
        task === "harvest"
          ? [8 + bend * 7, -4, alt + 4]
          : task === "unload"
            ? [reach - 2, -5.3, alt]
            : [1 + 6 * bend, -6.6, 39 - 12 * bend];
    } else if (carrying) {
      hands[near] = [6, near * 9.6, 39];
      hands[-near] = [1, -near * 7.9, 40];
    }
    if (opt.pull) {
      hands[near] = [-8, near * 6, 33];
      hands[far] = [-9, far * 6, 34];
    }
    const itemPos =
      task === "unload"
        ? shift(hands[lead], 1, -4, -8.4)
        : [7, near * 10.6, carrying ? 29.8 + bob : 30 - 6 * bend];
    shadow(g, 13.8, 4.2);
    leg(g, far, shift(hips, 0, far * 3.3, 0), feet[far], toneHex(pants, -0.12));
    arm(g, far, shoulders[far], hands[far], toneHex(shirt, -0.12), skin);
    leg(g, near, shift(hips, 0, near * 3.3, 0), feet[near], pants);
    const belt = shift(hips, 1, 0, 2),
      upper = shift(chest, 0, 0, 1.2);
    sides(
      g,
      ring(g, belt, 4.5, 5.5, 0, 12),
      ring(g, upper, 5.1, 6.6, 0, 12),
      shirt,
      toneHex(shirt, 0.15),
    );
    sides(
      g,
      ring(g, shift(belt, 0, 0, -3), 4.6, 5.6, 0, 12),
      ring(g, belt, 4.9, 5.8, 1, 12),
      pants,
    );
    if (g.fy > -0.5) {
      g.poly(
        [
          shift(belt, 4.5, -4, 0),
          shift(belt, 4.8, 4, 0),
          shift(upper, 4.9, 3, 0),
          shift(upper, 4.9, -3, 0),
        ],
        pants,
      );
      for (const side of [-1, 1])
        g.line(
          [
            shift(upper, -1, side * 4.6, 1.3),
            shift(upper, 4.7, side * 2.8, -2),
          ],
          toneHex(pants, 0.25),
          1.5,
        );
    }
    limb(g, shift(neck, 0, 0, -2.1), shift(neck, 0.5, 0, 2), 2.8, 2.6, skin);
    face(g, neck, skin, hat, w.id || 0);
    if (task === "sow" || task === "fertilize") {
      const pouch = shift(hands[other], 0, 0, -5.6);
      g.ellipse(pouch, 4.4, 5.3, task === "sow" ? "#c09b66" : "#846a4e");
      g.ellipse(
        shift(pouch, 0, 0, 3.3),
        3.6,
        1.4,
        task === "sow" ? "#d9b66f" : "#68533c",
      );
    }
    arm(g, near, shoulders[near], hands[near], shirt, skin);
    if (task === "water") watering(g, hands[lead], articulation, opt.reduced);
    if (task === "sow" || task === "fertilize")
      scatter(g, hands[lead], articulation, task === "fertilize");
    if (task === "harvest") {
      if (articulation > 0.54) bundle(g, hands[other], item, 1.25);
      sickle(g, hands[lead], articulation);
    }
    if (task === "unload" || carrying || (working && sling)) {
      const tilt =
        task === "unload"
          ? phase(articulation, 0.44, 0.63) * (1 - phase(articulation, 0.8, 1))
          : 0;
      const [bx, by] = g.point(itemPos);
      g.c.save();
      g.c.translate(bx, by);
      g.c.scale(1.13, 1.13);
      basket(g, [0, 0, 0], filled * (1 - tilt * 0.85), item, tilt);
      g.c.restore();
      if (tilt > 0.3 && filled > 0) {
        const t = phase(articulation, 0.54, 0.88);
        bundle(
          g,
          shift(itemPos, 5 + t * 15, -1, -t * t * (itemPos[2] - 4) + 4),
          item,
          0.85,
        );
      }
    }
  }

  // The wheel disk is vertical in the vehicle's local forward plane. Treads
  // and spokes rotate over measured travel, including when the vehicle backs up.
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
    if (task === "sow" || task === "fertilize") {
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
    const body = auto ? "#477477" : "#587653",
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
      wheel(g, f, -near * 16, r, 8, spin, toneHex(body, 0.17));
    box(g, [0, 0, 11.5], 69, 24, 5.5, metal);
    box(g, [16, 0, 18], 36, 20, 13, body);
    box(g, [17, 0, 30], 32, 19, 1.8, toneHex(body, 0.2));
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
    wheel(g, -23, near * 16, 17, 9, spin, toneHex(body, 0.16));
    wheel(g, 26, near * 15, 10.8, 6, (spin * 17) / 10.8, toneHex(body, 0.23));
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
    const metal = tier === 3 ? "#5b7979" : "#847154";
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
    const cssScale = Math.hypot(transform.a, transform.b) / Math.max(0.1, dpr);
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
        const [dx, dy] = g.point([-55, -8, 0]);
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
