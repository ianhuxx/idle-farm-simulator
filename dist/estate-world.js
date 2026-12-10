/* The estate is painted on a survey-aligned pixel grid. Simulation positions stay continuous;
   only the illustrated layers are snapped to ink pixels before nearest-neighbour presentation. */
(function (root) {
  "use strict";
  const art = root.FarmWorld.itemArt;
  const views = new WeakMap(),
    pictures = new Map(),
    cropTiles = new Map();
  const ground = { x: -21, y: -48, w: 565, h: 377 };
  const sites = {
    hq: [278, 147],
    barn: [244, 139],
    mill: [349, 102],
    dairy: [205, 190],
    coop: [379, 182],
    market: [295, 230],
  };
  const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
  const reduced = root.matchMedia?.("(prefers-reduced-motion: reduce)");
  const point = (p, i) => root.FarmCrew.geo.tile(p, i);
  const footprint = (p, n) => {
    const [x, y] = point(p, 0),
      [a, b] = root.FarmCrew.geo.size(n),
      w = a * 8,
      h = b * 8;
    return [
      [x, y - 4],
      [x + w, y + w / 2 - 4],
      [x + w - h, y + (w + h) / 2 - 4],
      [x - h, y + h / 2 - 4],
    ];
  };
  function random(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }
  function poly(c, pts, paint) {
    c.beginPath();
    c.moveTo(...pts[0]);
    for (let j = 1; j < pts.length; j++) c.lineTo(...pts[j]);
    c.closePath();
    c.fillStyle = paint;
    c.fill();
  }
  function line(c, pts, color, width = 1, dash = []) {
    if (pts.length < 2) return;
    c.beginPath();
    c.moveTo(...pts[0]);
    for (let i = 1; i < pts.length; i++) c.lineTo(...pts[i]);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = "round";
    c.lineJoin = "round";
    c.setLineDash(dash);
    c.stroke();
    c.setLineDash([]);
  }
  function ellipse(c, x, y, rx, ry, color, angle = 0) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  }
  function iso(x, y, a, b) {
    return [
      [x, y],
      [x - a, y - a / 2],
      [x - a + b, y - (a + b) / 2],
      [x + b, y - b / 2],
    ];
  }
  function asset(name) {
    if (!pictures.has(name)) {
      const img = new Image();
      img.decoding = "async";
      img.src =
        root.fieldworkAssets?.["pixel-" + name] ||
        "assets/pixel-" + name + ".png";
      pictures.set(name, { img });
    }
    const entry = pictures.get(name);
    return entry.img.complete && entry.img.naturalWidth ? entry : null;
  }
  function groundShadow(c, x, y, w, h, light) {
    const along = x + w * light.shadow * 0.1,
      base = y - h * 0.03;
    ellipse(
      c,
      along + w * 0.04,
      base + 0.4,
      w * 0.4,
      Math.max(1.1, h * 0.078),
      "rgba(50,62,38,.14)",
      0.05,
    );
    ellipse(
      c,
      along,
      base,
      w * 0.33,
      Math.max(0.7, h * 0.054),
      "rgba(45,56,38,.20)",
      0.05,
    );
  }
  const understory = new Map();
  function scrub(kind, variant) {
    const key = kind + variant;
    if (understory.has(key)) return understory.get(key);
    const sheet = document.createElement("canvas");
    sheet.width = 34;
    sheet.height = 30;
    const c = sheet.getContext("2d"),
      rng = random(1391 + variant * 751);
    function rect(x, y, w, h, col) {
      c.fillStyle = col;
      c.fillRect(Math.round(x), Math.round(y), w, h);
    }
    function stamp(rows, palette, x, y) {
      for (const [j, row] of rows.entries())
        for (let i = 0; i < row.length; i++)
          if (row[i] !== " ") rect(x + i, y + j, 1, 1, palette[row[i]]);
    }
    if (kind === "rock") {
      const stone = [
        "     lllll    ",
        "   llhhhhhll  ",
        " lhhhcchhmmml ",
        "lhhcccccmmmdml",
        "mccccccmmdddml",
        "lmmccmmdmdddml",
        " mmmmdddmdddl ",
        "  ldddddmmll  ",
      ];
      const colors = {
        l: "#677057",
        h: "#b5b485",
        c: "#959779",
        m: "#828872",
        d: "#686e60",
      };
      stamp(stone, colors, 5, 13);
      stamp(["  llh ", " lhccm", "lccmmd", " mdddl"], colors, 21, 20);
      for (const [x, y] of [
        [8, 17],
        [9, 16],
        [14, 18],
        [24, 22],
      ])
        rect(x, y, 2, 1, "#a6ac6c");
      for (let i = 0; i < 5; i++)
        rect(
          4 + rng() * 22,
          23 + rng() * 3,
          2,
          1,
          i % 2 ? "#8f8864" : "#aaa383",
        );
    } else if (kind === "sapling") {
      rect(15, 9, 2, 17, "#785d3d");
      rect(14, 24, 5, 2, "#866a43");
      rect(16, 15, 1, 8, "#b8945a");
      for (const [x, y] of [
        [9, 9],
        [13, 5],
        [17, 7],
        [15, 12],
        [21, 11],
      ]) {
        stamp(
          ["  ll   ", " lcchl ", "hccchmk", " kmmkk "],
          {
            l: "#a3b55e",
            c: "#829e51",
            h: "#a3b560",
            m: "#5e824b",
            k: "#516b43",
          },
          x - 2,
          y + 1,
        );
      }
    } else {
      const ramp = ["#516c44", "#65834a", "#769650", "#91a85a", "#afba6a"];
      for (let i = 0; i < 4; i++) {
        const x = 5 + i * 5,
          y = 16 + Math.abs(i - 1) * 2 - Math.round(rng() * 2);
        stamp(
          [
            "   lll   ",
            " llcchml ",
            "lccchmmmk",
            "hcccmmdmk",
            " kmmdmdk ",
            "   kkk   ",
          ],
          {
            l: ramp[3],
            c: ramp[2],
            h: ramp[4],
            m: ramp[1],
            d: ramp[0],
            k: "#526943",
          },
          x,
          y,
        );
        if (kind === "berry") {
          rect(x + 2, y + 3, 2, 1, "#ac624b");
          rect(x + 6, y + 5, 1, 1, "#d69469");
        }
      }
    }
    understory.set(key, sheet);
    return sheet;
  }
  function borderScenery(c, add, plots, built) {
    // Native shrubs follow the rising bank and rock outcrop at the two ends
    // of the home meadow. Purchasing the north acre clears its field margin.
    const places = [
      [210, 148, "rock", 1, 0.62],
      [200, 151, "berry", 2, 0.49],
      [207, 152, "scrub", 3, 0.42],
      [251, 78, "sapling", 1, 0.75],
      [246, 77, "scrub", 0, 0.39],
      [324, 162, "rock", 2, 0.85],
      [334, 164, "rock", 0, 0.52],
      [320, 166, "berry", 1, 0.52],
      [330, 167, "scrub", 3, 0.4],
      [344, 79, "scrub", 1, 0.55],
      [325, 81, "berry", 2, 0.49],
      [319, 72, "sapling", 3, 0.77],
      [103, 214, "rock", 2, 0.75],
      [100, 215, "scrub", 0, 0.55],
      [358, 241, "sapling", 2, 0.71],
    ];
    if (!plots[2])
      places.push([203, 95, "rock", 0, 0.67], [198, 95, "scrub", 2, 0.47]);
    if (!built.dairy)
      places.push([197, 207, "berry", 0, 0.55], [193, 210, "rock", 1, 0.5]);
    for (const [x, y, kind, variant, scale] of places)
      add(y, () => {
        const img = scrub(kind, variant);
        ellipse(
          c,
          x + 0.5,
          y + 0.3,
          7 * scale,
          1.15 * scale,
          "rgba(60,75,45,.19)",
        );
        c.drawImage(
          img,
          x - 16 * scale,
          y - 26 * scale,
          img.width * scale,
          img.height * scale,
        );
      });
  }
  function building(c, key, x, y, w, ax, ay, light) {
    const a = asset(key);
    if (!a) {
      // Local assets normally decode on the next frame. A simple volume avoids
      // disappearing hit targets on slow storage.
      const q = w * 0.34,
        h = w * 0.29;
      poly(
        c,
        [
          [x - q, y - q * 0.5],
          [x, y],
          [x, y - h],
          [x - q, y - h - q * 0.5],
        ],
        "#b5a388",
      );
      poly(
        c,
        [
          [x, y],
          [x + q, y - q * 0.5],
          [x + q, y - h - q * 0.5],
          [x, y - h],
        ],
        "#8a806c",
      );
      poly(
        c,
        [
          [x - q, y - h - q * 0.5],
          [x, y - h - q],
          [x + q, y - h - q * 0.5],
          [x, y - h],
        ],
        "#6b685c",
      );
      return null;
    }
    const h = (w * a.img.height) / a.img.width,
      left = x - w * ax,
      bottom = y + h * (1 - ay),
      top = bottom - h;
    groundShadow(c, left + w * 0.5, bottom, w, h, light);
    c.drawImage(a.img, left, top, w, h);
    return { left, top, w, h };
  }
  function tangent(path, fraction) {
    if (!path?.length) return null;
    const lengths = path
      .slice(1)
      .map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
    let d = clamp(fraction) * lengths.reduce((a, b) => a + b, 0);
    for (let i = 0; i < lengths.length; i++) {
      const len = lengths[i];
      if (!len) continue;
      if (d <= len || i === lengths.length - 1) {
        const a = path[i],
          dx = path[i + 1][0] - a[0],
          dy = path[i + 1][1] - a[1];
        return {
          x: a[0] + (dx * d) / len,
          y: a[1] + (dy * d) / len,
          heading: [dx, dy],
        };
      }
      d -= len;
    }
    return { x: path[0][0], y: path[0][1], heading: [1, 0] };
  }
  function tileInside(x, y, p, count) {
    const [ox, oy] = point(p, 0),
      [w, h] = root.FarmCrew.geo.size(count),
      dx = x - ox,
      dy = y - oy;
    const u = dy + dx / 2,
      v = dy - dx / 2;
    return u >= -4 && u < w * 8 - 4 && v >= -4 && v < h * 8 - 4;
  }
  function fit(canvas, opt, pending, plots) {
    const r = canvas.getBoundingClientRect(),
      w = r.width,
      h = r.height;
    if (!w || !h) return null;
    let bounds = { left: 44, top: 35, right: 431, bottom: 240 };
    if (pending) {
      bounds = { left: 186, top: 64, right: 372, bottom: 177 };
    } else if (opt.estate?.status === "founded" && !opt.landSurvey) {
      const extent = [
        [252, 87],
        [317, 160],
      ];
      for (const [index, p] of plots.entries())
        if (p && p.owned !== false)
          extent.push(...footprint(index, p.tiles.length));
      if (opt.crew?.built?.mill) extent.push([316, 43], [368, 109]);
      if (opt.crew?.built?.dairy) extent.push([161, 156], [268, 239]);
      if (opt.crew?.built?.coop) extent.push([357, 149], [430, 211]);
      if (opt.levels?.market > 1) extent.push([271, 194], [321, 237]);
      if (opt.levels?.barn > 1) extent.push([216, 83], [271, 151]);
      if (opt.crew?.rooms > 1) extent.push([251, 65], [317, 101]);
      const xx = extent.map((n) => n[0]),
        yy = extent.map((n) => n[1]);
      bounds = {
        left: Math.min(...xx) - 10,
        top: Math.min(...yy) - 8,
        right: Math.max(...xx) + 10,
        bottom: Math.max(...yy) + 9,
      };
    }
    const sel = opt.crew?.selected || 0;
    if (!pending && opt.focus && plots[sel]) {
      const q = footprint(sel, plots[sel].tiles.length),
        xx = q.map((p) => p[0]),
        yy = q.map((p) => p[1]);
      bounds = {
        left: Math.min(...xx) - 12,
        top: Math.min(...yy) - 13,
        right: 318,
        bottom: Math.max(160, ...yy) + 12,
      };
    }
    const padX = Math.min(w * 0.055, 24),
      padTop = Math.min(h * 0.15, 37),
      padBottom = Math.min(h * 0.15, 32);
    const zoom = clamp(Number(opt.zoom) || 1, 0.6, 2.9);
    let scale =
      Math.min(
        (w - padX * 2) / (bounds.right - bounds.left),
        (h - padTop - padBottom) / (bounds.bottom - bounds.top),
      ) * zoom;
    const worker =
      opt.trackWorker == null
        ? null
        : opt.crew?.workers?.find((w) => w.id === opt.trackWorker);
    if (worker) {
      const ticket = [
        ...(opt.dock?.slots || []),
        ...(opt.dock?.queue || []),
      ].find((j) => j?.actor === "worker" && j.id === worker.id);
      const [x, y] = ticket?.point || [worker.x, worker.y];
      if (Number.isFinite(x) && Number.isFinite(y)) {
        scale = Math.min(4.55, Math.max(3.9, Math.min(w / 115, h / 70))) * zoom;
        const halfW = w / (scale * 2),
          halfH = h / (scale * 2),
          cy = y - 3.8;
        bounds = {
          left: x - halfW,
          top: cy - halfH,
          right: x + halfW,
          bottom: cy + halfH,
        };
      }
    }
    const left = (bounds.left + bounds.right) / 2 - w / scale / 2;
    const top =
      (bounds.top + bounds.bottom) / 2 - (h + padTop - padBottom) / scale / 2;
    return {
      w,
      h,
      scale,
      left,
      top,
      bounds,
      project: (x, y) => ({ x: (x - left) * scale, y: (y - top) * scale }),
    };
  }
  function sky(opt) {
    const weather = String(
        opt.climate?.weather || opt.weather || "Sunny",
      ).toLowerCase(),
      phase = opt.climate?.phase || "Day",
      dark =
        phase === "Night"
          ? 0.72
          : phase === "Dusk"
            ? 0.28
            : phase === "Dawn"
              ? 0.13
              : 0;
    return {
      phase,
      weather,
      dark,
      season: opt.season || "Spring",
      wet: /rain|storm|snow/.test(weather),
      cloud: /cloud|overcast|rain|snow/.test(weather),
      shadow: dark > 0.3 ? 0.7 : phase === "Day" ? 0.34 : 0.56,
      shadowOpacity: /rain|overcast/.test(weather) ? 0.14 : 0.25,
    };
  }
  function terrain(c, v, light) {
    const plate = asset("meadow");
    if (!plate) {
      c.fillStyle = "#89975a";
      c.fillRect(v.left, v.top, v.w / v.scale, v.h / v.scale);
      return;
    }
    const { x, y, w, h } = ground;
    // The outer banks reflect at their forest edges on ultrawide displays, so
    // fitting a short iframe does not expose unpainted strips.
    const firstCol = Math.floor((v.left - x) / w),
      lastCol = Math.floor((v.left + v.w / v.scale - x) / w);
    const firstRow = Math.floor((v.top - y) / h),
      lastRow = Math.floor((v.top + v.h / v.scale - y) / h);
    for (let row = firstRow; row <= lastRow; row++)
      for (let col = firstCol; col <= lastCol; col++) {
        const flipX = Math.abs(col % 2),
          flipY = Math.abs(row % 2);
        c.save();
        c.translate(x + (col + flipX) * w, y + (row + flipY) * h);
        c.scale(flipX ? -1 : 1, flipY ? -1 : 1);
        c.drawImage(plate.img, 0, 0, w + 0.02, h + 0.02);
        c.restore();
      }
    const season = light.season;
    if (season === "Winter" || season === "Autumn" || season === "Summer") {
      c.fillStyle =
        season === "Winter"
          ? "rgba(214,225,217,.32)"
          : season === "Autumn"
            ? "rgba(166,109,41,.16)"
            : "rgba(166,142,45,.055)";
      c.fillRect(v.left, v.top, v.w / v.scale, v.h / v.scale);
    }
  }
  function roadSelection(crew, built) {
    if (!crew?.roads || !crew.plots.length) return [];
    const geo = root.FarmCrew.geo,
      roads = geo.roads(crew),
      seen = new Set();
    const mark = (pts) => {
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1].join(),
          b = pts[i].join();
        seen.add(a + "/" + b);
        seen.add(b + "/" + a);
      }
    };
    for (const [p, lot] of crew.plots.entries()) {
      if (!lot || lot.owned === false) continue;
      for (const end of ["north", "south"])
        if (lot.gate === "auto" || lot.gate === end)
          mark(geo.fieldRoute(crew, p, 0, end).path);
    }
    for (const [key, yes] of Object.entries({
      dairy: built.dairy,
      coop: built.coop,
      mill: built.mill,
      market: true,
    })) {
      if (yes) mark(geo.freight(crew, "barn", key));
    }
    return roads.filter(
      (e) =>
        e.grade > 1 ||
        e.type === "upgrade" ||
        e.points.some(
          (p, i) => i > 0 && seen.has(e.points[i - 1].join() + "/" + p.join()),
        ),
    );
  }
  function pathSurface(c, e, isLegacy) {
    if (e.grass) {
      line(c, e.points, "rgba(157,152,100,.48)", 1.3);
      line(c, e.points, "rgba(182,175,124,.43)", 0.66);
      return;
    }
    const pts = e.points,
      grade = e.grade || 1,
      trail = grade === 1 && !isLegacy && e.type !== "upgrade";
    const w = trail
      ? e.type === "lane"
        ? 1.45
        : 2.65
      : e.type === "freight"
        ? 5.9
        : e.type === "lane"
          ? 3
          : 4.3;
    const rim =
      grade === 3
        ? "#7d8477"
        : grade === 2
          ? "#9b9684"
          : trail
            ? "rgba(107,95,58,.3)"
            : "#918c69";
    const base =
      grade === 3
        ? "#878b83"
        : grade === 2
          ? "#b2ac96"
          : trail
            ? "rgba(183,172,126,.65)"
            : "#b5a682";
    line(c, pts, rim, w + 1.1);
    line(c, pts, base, w);
    if (e.enabled === false) {
      line(c, pts, "rgba(67,73,57,.58)", 0.7, [1.5, 3]);
    }
    let radius = grade === 3 ? 0.14 : 0.26;
    const rng = random(
      e.id.split("").reduce((a, s) => a + s.charCodeAt(0), 19),
    );
    for (let j = 1; j < pts.length; j++) {
      const [x, y] = pts[j - 1],
        [xx, yy] = pts[j],
        dx = xx - x,
        dy = yy - y,
        len = Math.hypot(dx, dy);
      if (!len) continue;
      for (let k = 0; k < len * (trail ? 0.7 : 1.6); k++) {
        const f = rng(),
          off = (rng() - 0.5) * w,
          px = x + dx * f - (dy / len) * off,
          py = y + dy * f + (dx / len) * off;
        ellipse(
          c,
          px,
          py,
          radius + rng() * 0.24,
          0.12 + rng() * 0.11,
          rng() > 0.5 ? "rgba(243,232,196,.39)" : "rgba(71,70,52,.25)",
        );
      }
      if (grade === 3 && e.type === "freight")
        line(
          c,
          [
            [x, y],
            [xx, yy],
          ],
          "rgba(218,211,179,.58)",
          0.36,
          [3.5, 5],
        );
    }
  }
  function paintSurvey(c, roads, opt, dockPoint) {
    if (opt.routes)
      for (const e of roads)
        if (e.enabled !== false)
          line(c, e.points, "rgba(194,221,167,.84)", 0.75, [1.4, 4]);
    const o = opt.roadOverlay;
    if (!o) return;
    const chosen =
      roads.find((e) => e.id === o.selected) ||
      root.FarmCrew.geo.sections[o.selected];
    if (chosen) {
      line(c, chosen.points, "#705b37", 2.1, [4, 1]);
      line(c, chosen.points, "#edca7a", 1.25, [4, 1]);
    }
    if (o.mode === "traffic") {
      const max = Math.max(1, ...Object.values(o.roads || {}));
      for (const e of roads) {
        const q = (o.roads?.[e.id] || 0) / max;
        if (q) line(c, e.points, q > 0.6 ? "#cc8258" : "#bbad74", 0.55 + q);
      }
    }
    if (o.mode === "wait" && o.dockWait > 0)
      ellipse(c, ...dockPoint, 7, 3.1, "rgba(225,151,75,.60)");
  }
  // One character is one ink pixel in the original botanical plates. Eight
  // cultivars keep their own head, leaf arrangement and fruit silhouette.
  const cultivars = {
    wheat: {
      leaf: "#557946",
      edge: "#9bb15e",
      fruit: "#e3a242",
      light: "#ffe39c",
      sprite: [
        "    l  ",
        "   ffl ",
        "  lffk ",
        "  ffl  ",
        "   ff  ",
        "   fk  ",
        " l  s l",
        "  l skl",
        "  elsk ",
        "   ls  ",
        "    s  ",
      ],
    },
    barley: {
      leaf: "#648148",
      edge: "#b2b55d",
      fruit: "#dc8937",
      light: "#ffd586",
      sprite: [
        " l  l l",
        "  ll l ",
        " l fl l",
        "  lffl ",
        "   ffl ",
        "  lff  ",
        "   ff  ",
        "    s  ",
        " l  s l",
        "  elsle",
        "   ls  ",
        "    s  ",
      ],
    },
    oats: {
      leaf: "#738749",
      edge: "#bdc47a",
      fruit: "#d5b57c",
      light: "#f6e3b0",
      sprite: [
        "    s    ",
        "   s sl  ",
        " ls  kfl ",
        " lf s f  ",
        "  fs s   ",
        "   s  lf ",
        "   s   f ",
        "   s l   ",
        " l se    ",
        "  ls     ",
        "   s     ",
      ],
    },
    corn: {
      leaf: "#336a48",
      edge: "#84ae51",
      fruit: "#e2ac3b",
      light: "#ffe38b",
      sprite: [
        "    l l  ",
        "     f   ",
        "     s   ",
        "  e  s  e",
        "   les el",
        "e   esle ",
        " lefls   ",
        "  effs e ",
        "    lsel ",
        " el  se  ",
        "  lels   ",
        "    ls   ",
        "     s   ",
      ],
    },
    peas: {
      leaf: "#366b4a",
      edge: "#8bb15a",
      fruit: "#a6c552",
      light: "#dfde9e",
      sprite: [
        "    lf  ",
        "  le s l",
        " lffssfl",
        "  es eff",
        " lsssle ",
        "  efel  ",
        " kffske ",
        "  fs s  ",
        "   ss   ",
      ],
    },
    potatoes: {
      leaf: "#526b44",
      edge: "#8c9b56",
      fruit: "#b78550",
      light: "#dfb67b",
      sprite: [
        "   ee   ",
        "  eels l",
        " lsllsee",
        "  elslk ",
        " keelsl ",
        "  lsse  ",
        "  sskff ",
        " fflfflk",
        " kfk fk ",
      ],
    },
    clover: {
      leaf: "#407e55",
      edge: "#91b779",
      fruit: "#c57695",
      light: "#edb9c4",
      sprite: [
        "  lf   ",
        " fff  l",
        "  ff ef",
        " se  ff",
        "  lels ",
        " eelle ",
        " keesek",
        "   ss  ",
      ],
    },
    sunflower: {
      leaf: "#497749",
      edge: "#83a351",
      fruit: "#e9a52c",
      light: "#ffe18a",
      sprite: [
        "   lfl   ",
        "  lfffl  ",
        " lfkakfl ",
        "  faakf  ",
        "  lfffl  ",
        "    s    ",
        " el s  e ",
        "  ess ee ",
        "   lslk  ",
        " e  s    ",
        "  ess    ",
        "   ls    ",
        "    s    ",
      ],
    },
  };
  const cropStamps = new Map();
  function atlasCrop(crop, st) {
    const key = crop + st;
    if (cropStamps.has(key)) return cropStamps.get(key);
    const def = cultivars[crop] || cultivars.wheat;
    let pattern = def.sprite;
    const grain = ["wheat", "oats", "barley"].includes(crop),
      stalk = crop === "corn" || crop === "sunflower";
    if (st === 2)
      pattern = grain
        ? ["l e", " es", "  s"]
        : stalk
          ? ["  e ", " le ", "  ss", "   s"]
          : [" e l", " ek ", "  s "];
    else if (st === 3)
      pattern = grain
        ? [" e e ", "  ss ", "  se ", " les ", "  ls ", "   s "]
        : stalk
          ? [
              "  e   ",
              "e s e ",
              " elsle",
              "  se  ",
              " les  ",
              "  ls  ",
              "   s  ",
            ]
          : ["  el  ", " ee le", "  ksee", " lesl ", "  sk  "];
    const cols = Math.max(...pattern.map((row) => row.length)),
      s = document.createElement("canvas");
    s.width = cols;
    s.height = pattern.length;
    const c = s.getContext("2d"),
      flowering = st === 4,
      color = {
        s: st === 5 && grain ? "#ad883c" : "#4b773f",
        k: "#435b3f",
        a: "#80542b",
        e: def.leaf,
        l: flowering && !grain ? "#d5cf91" : def.edge,
        f: flowering
          ? grain
            ? "#a9ac65"
            : crop === "potatoes"
              ? "#bd9abb"
              : crop === "sunflower"
                ? "#b7a547"
                : def.edge
          : def.fruit,
      };
    for (const [y, row] of pattern.entries())
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === " ") continue;
        c.fillStyle =
          st === 5 && ch === "l" && y < pattern.length * 0.42
            ? def.light
            : color[ch];
        c.fillRect(x, y, 1, 1);
      }
    cropStamps.set(key, s);
    return s;
  }
  function cropImage(crop, st, variant) {
    const key = crop + "/" + st + "/" + variant;
    if (cropTiles.has(key)) return cropTiles.get(key);
    const scale = 2,
      t = document.createElement("canvas");
    t.width = 42;
    t.height = 44;
    const c = t.getContext("2d");
    c.imageSmoothingEnabled = false;
    const rng = random(931 + variant * 491),
      grain = ["wheat", "oats", "barley"].includes(crop),
      tall = crop === "corn" || crop === "sunflower";
    const count = grain ? 4 : tall ? 2 : 3,
      sites = [];
    for (let u = 0; u < count; u++)
      for (let v = 0; v < 3; v++) {
        const a = -3.5 + ((u + 0.25 + rng() * 0.28) * 7) / count,
          b = -3.6 + (v + 0.25 + rng() * 0.24) * 2.4;
        sites.push([
          Math.round(20 + (a - b) * scale),
          Math.round(27 + ((a + b) * scale) / 2),
        ]);
      }
    sites.sort((a, b) => a[1] - b[1]);
    for (const [x, y] of sites) {
      if (st === 1) {
        c.fillStyle = "#58432c";
        c.fillRect(x - 1, y, 3, 1);
        c.fillStyle = "#bb9957";
        c.fillRect(x, y - 1, 2, 1);
        continue;
      }
      const a = atlasCrop(crop, st);
      c.fillStyle = "rgba(49,55,33,.40)";
      c.fillRect(x, y - 1, Math.ceil(a.width * 0.6), 2);
      c.drawImage(a, x - Math.floor(a.width / 2), y - a.height + 1);
    }
    cropTiles.set(key, t);
    return t;
  }
  function stage(t) {
    if (t.phase === "empty") return 0;
    if (t.phase === "ready") return 5;
    if (t.growth < 0.09) return 1;
    if (t.growth < 0.35) return 2;
    if (t.growth < 0.7) return 3;
    return 4;
  }
  function soilTile(c, x, y, t, rng) {
    const cultivated = t.plowed ?? t.phase !== "empty",
      wet = !!t.watered;
    const px = (a, b, w, h, col) => {
      c.fillStyle = col;
      c.fillRect(Math.round(a * 2) / 2, Math.round(b * 2) / 2, w, h);
    };
    const patch = () => {
      const a = rng() * 7.35 - 3.68,
        b = rng() * 7.35 - 3.68;
      return [x + a - b, y + (a + b) / 2];
    };
    if (!cultivated) {
      const base = wet ? "#7d8050" : "#a09655";
      poly(c, iso(x, y + 4, 8, 8), base);
      for (let i = 0; i < 17; i++) {
        const [xx, yy] = patch(),
          stubble = i % 3 === 0;
        px(xx, yy, stubble ? 1.4 : 1, 0.5, stubble ? "#777844" : "#92814b");
        if (stubble) {
          px(xx + 0.5, yy - 0.7, 0.5, 1, "#d9be69");
          px(xx + 1, yy - 0.5, 0.5, 0.5, "#a9ab5e");
        } else if (i % 4 === 1) px(xx - 0.3, yy - 0.5, 1, 0.5, "#c5af68");
      }
    } else {
      const lo = wet ? "#594235" : "#795038",
        ridge = wet ? "#836145" : "#ab7950",
        crest = wet ? "#9b7c53" : "#c19763";
      poly(c, iso(x, y + 4, 8, 8), lo);
      for (let u = -3; u < 4; u += 2) {
        for (let v = -3.5; v < 4; v += 0.5) {
          const xx = x + u - v,
            yy = y + (u + v) / 2;
          px(xx, yy, 1, 0.5, "#563e32");
          px(xx, yy - 0.5, 1, 0.5, ridge);
          if ((v * 2 + u + 8) % 5 !== 0) px(xx, yy - 1, 0.5, 0.5, crest);
        }
      }
      for (let i = 0; i < 8; i++) {
        const [xx, yy] = patch();
        px(xx, yy, 0.5, 0.5, i % 3 ? "#826045" : "#d0a876");
      }
    }
    if (t.fertilized) {
      const compost = t.fertilized === "compost";
      for (let i = 0; i < (compost ? 7 : 9); i++) {
        const [xx, yy] = patch();
        px(xx, yy, compost ? 1.5 : 1, 0.5, compost ? "#523e31" : "#988f71");
        px(
          xx,
          yy - 0.5,
          compost ? 1 : 0.5,
          0.5,
          compost ? "#815541" : "#e1d7b1",
        );
        if (compost && i % 2 === 0) px(xx + 0.5, yy - 1, 0.5, 0.5, "#af8055");
      }
    }
    if (wet) {
      for (let i = 0; i < 2; i++) {
        const [xx, yy] = patch();
        px(xx, yy, 1.5, 0.5, "#8d9c89");
      }
    }
  }
  const fieldLayers = new Map();
  function field(c, plot, p, selected) {
    const tiles = plot.tiles,
      q = footprint(p, tiles.length),
      key = [
        p,
        tiles.length,
        plot.gate,
        selected,
        ...tiles.map((t) =>
          [
            t.crop,
            stage(t),
            +!!t.plowed,
            +!!t.watered,
            t.fertilized || "",
          ].join("/"),
        ),
      ].join(":");
    let layer = fieldLayers.get(p);
    if (!layer || layer.key !== key) {
      const minX = Math.min(...q.map((a) => a[0])) - 3,
        maxX = Math.max(...q.map((a) => a[0])) + 3,
        minY = Math.min(...q.map((a) => a[1])) - 10,
        maxY = Math.max(...q.map((a) => a[1])) + 4;
      const scale = 2,
        s = document.createElement("canvas");
      s.width = Math.ceil((maxX - minX) * scale);
      s.height = Math.ceil((maxY - minY) * scale);
      const cc = s.getContext("2d");
      cc.imageSmoothingEnabled = false;
      cc.scale(scale, scale);
      cc.translate(-minX, -minY);
      poly(
        cc,
        q.map(([x, y]) => [x + 0.1, y + 0.7]),
        "#76844d",
      );
      poly(cc, q, "#795c3e");
      const sorted = tiles
        .map((t, i) => ({ t, i, xy: point(p, i) }))
        .sort((a, b) => a.xy[1] - b.xy[1]);
      for (const {
        xy: [x, y],
        t,
        i,
      } of sorted) {
        soilTile(cc, x, y, t, random(20017 + i * 179 + p * 831));
      }
      for (const {
        t,
        i,
        xy: [x, y],
      } of sorted) {
        const st = stage(t);
        if (st)
          cc.drawImage(cropImage(t.crop, st, i % 4), x - 10, y - 13.5, 21, 22);
      }
      for (let i = 0; i < 4; i++)
        line(cc, [q[i], q[(i + 1) % 4]], "rgba(118,108,69,.85)", 0.48);
      for (const [x, y] of q) {
        line(
          cc,
          [
            [x + 0.12, y + 0.2],
            [x + 0.12, y - 1.8],
          ],
          "#6f6651",
          0.58,
        );
        if (selected) ellipse(cc, x, y - 1.9, 0.38, 0.22, "#ddc681");
      }
      layer = { key, s, minX, minY, scale };
      fieldLayers.set(p, layer);
    }
    c.drawImage(
      layer.s,
      layer.minX,
      layer.minY,
      layer.s.width / layer.scale,
      layer.s.height / layer.scale,
    );
  }
  function fence(c, pts) {
    for (let j = 1; j < pts.length; j++) {
      const [x, y] = pts[j - 1],
        [xx, yy] = pts[j],
        len = Math.hypot(xx - x, yy - y),
        n = Math.ceil(len / 7);
      for (const h of [1, 2.4]) {
        line(
          c,
          [
            [x, y - h],
            [xx, yy - h],
          ],
          "#716b50",
          0.58,
        );
        line(
          c,
          [
            [x, y - h - 0.19],
            [xx, yy - h - 0.19],
          ],
          "#b1a07a",
          0.22,
        );
      }
      for (let i = 0; i <= n; i++) {
        const a = x + ((xx - x) * i) / n,
          b = y + ((yy - y) * i) / n;
        line(
          c,
          [
            [a, b],
            [a - 0.05, b - 3.45],
          ],
          "#645a44",
          0.83,
        );
        line(
          c,
          [
            [a - 0.18, b - 0.05],
            [a - 0.2, b - 3.43],
          ],
          "#b49e70",
          0.24,
        );
      }
    }
  }
  function baySurface(c, dock, levels) {
    const pads = dock?.bayPoints || [[278, 147]],
      n = Math.min(3, Math.max(1, dock?.bays || levels.barn || 1));
    for (let i = 0; i < n; i++) {
      const [x, y] = pads[i] || [278 - i * 17, 147 - i * 8];
      poly(c, iso(x, y + 3.5, 7, 7), "#a79e8b");
      line(
        c,
        [
          [x - 6, y + 0.5],
          [x, y + 3.5],
          [x + 6, y + 0.5],
        ],
        "#ddcda5",
        0.65,
      );
      line(
        c,
        [
          [x + 5, y - 2],
          [x + 5, y - 5],
        ],
        "#686d5d",
        0.8,
      );
      ellipse(
        c,
        x + 5,
        y - 5.25,
        0.75,
        0.6,
        dock?.slots?.[i] ? "#d6b665" : "#8fa07d",
      );
    }
  }
  const yardLayers = new Map();
  function yard(c, key, husbandry) {
    const ext = husbandry?.[key]?.expansions || 0,
      isDairy = key === "dairy",
      x = isDairy ? 223 - 14 * ext : 384,
      y = isDairy ? 220 + 7 * ext : 204,
      w = isDairy ? 59 : 27,
      h = isDairy ? 45 + 14 * ext : 29 + 12 * ext,
      q = iso(x, y, w, h);
    const ducks =
      !isDairy &&
      !!husbandry?.coop?.species?.some(
        (row) => row.key === "ducks" && row.heads > 0,
      );
    const identity = key + "/" + ext + "/" + ducks;
    if (!yardLayers.has(identity)) {
      const scale = 4,
        left = Math.floor(q[1][0]) - 2,
        top = Math.floor(q[2][1]) - 5;
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(q[3][0] - left + 2) * scale;
      canvas.height = Math.ceil(y - top + 2) * scale;
      const detail = canvas.getContext("2d");
      detail.scale(scale, scale);
      detail.translate(-left, -top);
      paintYardFloor(detail, q, x, y, w, h, isDairy, ducks);
      yardLayers.set(identity, { canvas, left, top, scale });
    }
    const layer = yardLayers.get(identity);
    c.drawImage(
      layer.canvas,
      layer.left,
      layer.top,
      layer.canvas.width / layer.scale,
      layer.canvas.height / layer.scale,
    );
    return () => {
      fence(c, [q[1], q[0]]);
      const midpoint = [
        q[0][0] * 0.44 + q[3][0] * 0.56,
        q[0][1] * 0.44 + q[3][1] * 0.56,
      ];
      fence(c, [q[0], [midpoint[0] - 3, midpoint[1] + 1.5]]);
      fence(c, [[midpoint[0] + 3, midpoint[1] - 1.5], q[3]]);
    };
  }
  function paintYardFloor(c, q, x, y, w, h, isDairy, ducks) {
    poly(c, q, isDairy ? "rgba(148,161,89,.27)" : "rgba(182,154,104,.65)");
    const rng = random(isDairy ? 364 : 721);
    for (let j = 0; j < (isDairy ? 450 : 155); j++) {
      const a = rng() * w,
        b = rng() * h,
        px = x - a + b,
        py = y - (a + b) / 2;
      line(
        c,
        [
          [px, py],
          [px + 0.32, py - 0.5],
        ],
        isDairy ? "rgba(190,188,130,.36)" : "rgba(130,113,78,.32)",
        0.18,
      );
    }
    fence(c, [q[1], q[2], q[3]]);
    if (ducks) {
      ellipse(c, x + h - 17, y - (h + 12) / 2, 7, 2.7, "#929c88", -0.24);
      ellipse(
        c,
        x + h - 17,
        y - (h + 12) / 2 - 0.3,
        6.4,
        2.2,
        "#779e9d",
        -0.24,
      );
    }
  }
  // Paddock bodies and grazing heads have separate pixel plates so the pose
  // stays readable in a whole-estate view.
  const livestockArt = {
    dairy: {
      body: [
        "    kkkkkkkkk      ",
        "  kkcccscccsskk    ",
        " kcccllsscllccck   ",
        "kccccllccclccsck   ",
        "kccssscclsssccck   ",
        "kkcsscccccsdcck    ",
        "k kkkcccdccddk     ",
        "k   ddk  kkddk     ",
        "   ddk    ddk      ",
        "   kk     kkk      ",
      ],
      head: [
        "  h   h ",
        " kckkck ",
        "kccsscck",
        " kccceck",
        "  kccppk",
        "   kpppk",
        "    kk  ",
      ],
      palette: {
        c: "#d8d2aa",
        l: "#f0e5be",
        s: "#535649",
        d: "#a09d7e",
        p: "#c58e73",
        h: "#c1a77a",
      },
    },
    sheep: {
      body: [
        "   kkk kkkk        ",
        "  kcllkclllkk      ",
        " kcllllllcllck     ",
        "kcllcllllllcclk    ",
        "kclllccclccllck    ",
        " kccclllcccdck     ",
        "  kcccccddcdk      ",
        "   kkddkkddk       ",
        "    ddk  ddk       ",
        "    kk   kk        ",
      ],
      head: [
        "   ll   ",
        " kcllck ",
        "sskkddsk",
        "  kssesk",
        "   ksssk",
        "   kddk ",
        "    kk  ",
      ],
      palette: {
        c: "#d9d2a7",
        l: "#f3e9bd",
        s: "#646952",
        d: "#8a8b72",
        p: "#bd9685",
        h: "#c7b494",
      },
    },
    goats: {
      body: [
        "  h     kkkkk      ",
        " kk kkkkccccck     ",
        " kckcsscccccsck    ",
        "  kccclllcccsck    ",
        "  ksscccclcccdk    ",
        "   kcdddcsccdk     ",
        "   kddkkkddkk      ",
        "   ddk   ddk       ",
        "   kdk    dk       ",
        "   kk     kk       ",
      ],
      head: [
        " h    h ",
        "hk   hk ",
        " hskkck ",
        " kcccldk",
        "  kccesl",
        "   ksssk",
        "    cdk ",
        "    dk  ",
      ],
      palette: {
        c: "#ba9760",
        l: "#e0c58e",
        s: "#8b6d4d",
        d: "#7f7759",
        p: "#cba88c",
        h: "#d9c8a1",
      },
    },
    coop: {
      body: [
        " k         ",
        "kkk  kkk   ",
        "ksckkccck  ",
        " kcsccclck ",
        "  kccsclck ",
        "   kcdcck  ",
        "    kkdk   ",
        "    dd d   ",
        "   dk  dk  ",
      ],
      head: [" pp  ", "kpppk", " kcek", "  kkh", "  pk "],
      palette: {
        c: "#d9bc88",
        l: "#f4dca3",
        s: "#9e7750",
        d: "#a68543",
        p: "#be5743",
        h: "#e1ad56",
      },
    },
    ducks: {
      body: [
        "  kk      ",
        "kkcckkkk  ",
        " kccsclck ",
        "  kscclck ",
        "  kssccck ",
        "   kdddk  ",
        "    d d   ",
        "   dk dk  ",
      ],
      head: ["  ssk ", " ssesk", " ksshh", "  cl  "],
      palette: {
        c: "#bca887",
        l: "#e7d7a7",
        s: "#567c67",
        d: "#aa8855",
        p: "#a7744f",
        h: "#e9ac5b",
      },
    },
  };
  const stockStamps = new Map();
  function animalStamp(key, variant, grazing) {
    const cacheKey = key + variant + grazing;
    if (stockStamps.has(cacheKey)) return stockStamps.get(cacheKey);
    const spec = livestockArt[key];
    if (!spec) return null;
    const bird = key === "coop" || key === "ducks",
      s = document.createElement("canvas");
    s.width = bird ? 17 : 25;
    s.height = bird ? 14 : 16;
    const c = s.getContext("2d"),
      palette = {
        ...spec.palette,
        k: bird ? "#535844" : "#525444",
        e: "#303b33",
      };
    if (variant && key === "coop") {
      palette.c = "#ad7350";
      palette.s = "#816147";
      palette.l = "#d49b68";
    }
    if (variant && key === "ducks") {
      palette.c = "#d8cc9d";
      palette.s = "#a8a686";
    }
    if (variant && key === "dairy") {
      palette.s = "#755d46";
      palette.c = "#dcbd8b";
    }
    if (variant && key === "goats") {
      palette.c = "#d5c6a0";
      palette.s = "#94866d";
    }
    function paint(sheet, ox, oy) {
      for (const [y, row] of sheet.entries())
        for (let x = 0; x < row.length; x++) {
          const char = row[x];
          if (char === " ") continue;
          c.fillStyle = palette[char];
          c.fillRect(ox + x, oy + y, 1, 1);
        }
    }
    paint(spec.body, 0, bird ? 4 : 4);
    paint(spec.head, bird ? 8 : 14, grazing ? (bird ? 6 : 6) : bird ? 1 : 0);
    stockStamps.set(cacheKey, s);
    return s;
  }
  function beast(c, x, y, key, n, t) {
    const bird = key === "coop" || key === "ducks",
      scale = bird ? 0.36 : 0.49,
      s = animalStamp(key, n % 3 === 1, Math.sin(t * 0.48 + n * 1.9) > 0.58);
    if (!s) return;
    c.save();
    c.translate(x, y);
    c.scale(n % 3 === 1 ? -1 : 1, 1);
    const w = s.width * scale,
      h = s.height * scale;
    ellipse(c, 0.65, 0.25, w * 0.42, h * 0.11, "rgba(56,61,39,.31)");
    c.drawImage(s, -w * 0.45, -h * 0.89, w, h);
    c.restore();
  }
  function rotor(c, box, angle) {
    if (!box) return;
    const x = box.left + box.w * 0.3214,
      y = box.top + box.h * 0.3571,
      r = box.w * 0.83;
    c.save();
    c.translate(x, y);
    c.transform(0.83, -0.22, 0.12, 0.93, 0, 0);
    c.rotate(angle);
    for (let j = 0; j < 4; j++) {
      c.rotate(Math.PI / 2);
      poly(
        c,
        [
          [r * 0.23, -0.32],
          [r, -0.48],
          [r, r * 0.12],
          [r * 0.42, r * 0.105],
        ],
        "rgba(200,179,132,.65)",
      );
      line(
        c,
        [
          [0, 0],
          [r, 0],
        ],
        "#66513b",
        0.7,
      );
      line(
        c,
        [
          [r * 0.28, r * 0.1],
          [r, r * 0.12],
        ],
        "#907a55",
        0.41,
      );
      for (let k = 2; k < 9; k++) {
        const lx = (r * k) / 8;
        line(
          c,
          [
            [lx, 0],
            [lx - 0.15, r * 0.11],
          ],
          "#8e7654",
          0.32,
        );
      }
    }
    ellipse(c, 0, 0, 1.2, 1.1, "#6d5942");
    c.restore();
  }
  function actors(c, opt, v, time, add) {
    const crew = opt.crew || {},
      entries = [...(opt.dock?.slots || []), ...(opt.dock?.queue || [])].filter(
        (x) => x && x.point,
      );
    const jobs = new Map(entries.map((e) => [e.actor + ":" + e.id, e])),
      entities = [];
    const selected = (needle, id) =>
      needle != null && id != null && String(needle) === String(id);
    function register(type, id, x, y, r, h, label, focus, draw) {
      const e = { type, id, x, y, r, h, label, focus };
      entities.push(e);
      add(y + 0.2, () => {
        if (focus) {
          c.save();
          c.setLineDash([1.5, 1]);
          c.beginPath();
          c.ellipse(x, y + 0.15, r, r * 0.42, 0, 0, Math.PI * 2);
          c.strokeStyle = type === "worker" ? "#c2ebc8" : "#efca78";
          c.lineWidth = 0.8;
          c.stroke();
          c.restore();
        }
        draw();
      });
    }
    for (const w of crew.workers || []) {
      const job = jobs.get("worker:" + w.id),
        [x, y] = job?.point || [w.x, w.y];
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      const level = opt.levels?.field || 1,
        parked = w.state === "idle",
        last = v.headings.get(w.id);
      let heading = last?.dir || [w.dir || 1, 0.3];
      if (last && Math.hypot(x - last.x, y - last.y) > 0.018)
        heading = [x - last.x, y - last.y];
      v.headings.set(w.id, { x, y, dir: heading });
      const capacity =
        ([4, 7, 12][(crew.baskets || 1) - 1] || 4) +
        (w.role === "carrier" ? 4 : 0) +
        (level - 1) * 2;
      const work =
        (w.task
          ? {
              plow: "Plowing",
              sow: "Sowing",
              harvest: "Harvesting",
              water: "Watering",
              fertilize: "Fertilizing",
            }[w.task]
          : "Working") || "Working";
      const status = job
        ? job.state === "service"
          ? "Unloading"
          : job.state === "blocked"
            ? "Barn full"
            : "In queue"
        : {
            idle: "Available",
            walk: "To field",
            work,
            haul: "Hauling",
            return: "Returning",
            unload: "Unloading",
            blocked: "Barn full",
          }[w.state] || work;
      const actual = w.claim
        ? crew.plots[w.claim[0]]?.tiles[w.claim[1]]?.crop
        : w.item;
      register(
        "worker",
        w.id,
        x,
        y,
        w.id === 0 && level >= 2 ? 7.5 : 4.1,
        w.id === 0 && level >= 2 ? 12 : 10,
        (root.FarmCrew.people[w.id] || "Farmhand") + " · " + status,
        selected(opt.focusWorker, w.id),
        () =>
          root.EstateActors?.worker(c, w, {
            x,
            y,
            scale: 1,
            screenScale: v.scale,
            heading,
            level,
            capacity,
            progress: w.progress,
            task: w.task,
            item: actual,
            load: w.cargo,
            time,
            reduced: reduced?.matches,
            parked,
            job,
          }),
      );
    }
    for (const haul of opt.hauls || []) {
      const job = jobs.get("cart:" + haul.cartId),
        pos = job
          ? { x: job.point[0], y: job.point[1], heading: [-1, -0.45] }
          : tangent(haul.path, haul.progress || 0);
      if (!pos) continue;
      const { x, y, heading } = pos,
        tier =
          haul.tier ||
          (haul.to === "market" || haul.from === "market"
            ? opt.levels?.market
            : opt.levels?.barn) ||
          1;
      const load = job
        ? job.mode === "receive" ||
          (job.mode === "load" &&
            1 - job.remaining / (job.duration || 1) > 0.78)
        : haul.loaded !== false;
      register(
        "trip",
        haul.id,
        x,
        y,
        tier > 1 ? 7 : 5.7,
        9,
        haul.id +
          " · " +
          (job
            ? job.state === "service"
              ? "At bay"
              : "In queue"
            : load
              ? "In transit"
              : "Returning"),
        selected(opt.focusTrip, haul.id) ||
          selected(opt.focusTrip, haul.orderId),
        () =>
          root.EstateActors?.cart(c, haul, {
            x,
            y,
            heading,
            level: tier,
            tier,
            scale: 1,
            screenScale: v.scale,
            capacity: haul.qty || 0,
            loaded: load,
            load: load ? haul.qty : 0,
            job,
            item: haul.item,
            progress: haul.progress,
            time,
            reduced: reduced?.matches,
          }),
      );
    }
    const loads = (opt.waiting || []).filter((l) => l.qty > 0),
      visible = loads.slice(0, 6);
    const active = loads.find((l) => selected(opt.focusTrip, l.id));
    if (active && !visible.includes(active))
      visible[visible.length - 1] = active;
    for (const [i, l] of visible.entries()) {
      const col = i % 3,
        row = Math.floor(i / 3),
        x = 313 + col * 4 - row * 5,
        y = 142 + col * 2 + row * 2.5;
      register(
        "trip",
        l.id,
        x,
        y,
        3.4,
        5,
        l.id + " · Staged",
        selected(opt.focusTrip, l.id) || selected(opt.focusTrip, l.orderId),
        () => {
          const b = iso(x, y, 3.5, 3.5);
          poly(
            c,
            [b[0], b[1], [b[1][0], b[1][1] - 2.4], [x, y - 2.4]],
            "#8c6841",
          );
          poly(
            c,
            [b[3], b[0], [x, y - 2.4], [b[3][0], b[3][1] - 2.4]],
            "#ac8352",
          );
          poly(
            c,
            b.map(([a, d]) => [a, d - 2.4]),
            "#b99b69",
          );
        },
      );
    }
    v.entities = entities;
  }
  function nightWindows(c, box, brightness) {
    if (!box || brightness < 0.08) return;
    // A few low lamps keep the immediate workplace visible after sunset.
    for (const [u, v] of [
      [0.33, 0.77],
      [0.55, 0.59],
      [0.83, 0.74],
    ]) {
      const x = box.left + u * box.w,
        y = box.top + v * box.h,
        r = box.w * 0.105;
      const glow = c.createRadialGradient(x, y, 0, x, y, r);
      glow.addColorStop(0, "rgba(250,197,111," + 0.63 * brightness + ")");
      glow.addColorStop(0.23, "rgba(237,183,90," + 0.34 * brightness + ")");
      glow.addColorStop(1, "rgba(221,159,74,0)");
      ellipse(c, x, y, r, r, glow);
    }
  }
  function skyLayer(c, v, light, time, lamps, lit) {
    const { left: x, top: y } = v,
      w = v.w / v.scale,
      h = v.h / v.scale;
    if (light.phase === "Dawn" || light.phase === "Dusk") {
      const horizon = c.createLinearGradient(x, y, x + w * 0.9, y + h);
      horizon.addColorStop(
        0,
        light.phase === "Dawn"
          ? "rgba(255,205,137,.34)"
          : "rgba(249,149,88,.42)",
      );
      horizon.addColorStop(0.6, "rgba(198,154,109,.07)");
      horizon.addColorStop(1, "rgba(83,101,153,.17)");
      c.fillStyle = horizon;
      c.fillRect(x, y, w, h);
    }
    if (light.cloud) {
      c.fillStyle = "rgba(92,110,120,.13)";
      c.fillRect(x, y, w, h);
    }
    if (light.dark) {
      c.fillStyle = "rgba(20,32,62," + light.dark * 0.86 + ")";
      c.fillRect(x, y, w, h);
      for (const b of lamps) nightWindows(c, b, light.dark * 1.3);
      if (lit) {
        for (const [lx, ly] of [
          [278, 147],
          [187, 162],
          [263, 154],
        ]) {
          const g = c.createRadialGradient(lx, ly, 0, lx, ly, 12);
          g.addColorStop(0, "rgba(255,218,125,.35)");
          g.addColorStop(1, "rgba(247,191,86,0)");
          ellipse(c, lx, ly, 12, 7, g);
          ellipse(c, lx, ly - 4, 0.54, 0.63, "#ffe7aa");
        }
      }
    }
    if (light.wet) {
      const snowy =
        /snow|frost/.test(light.weather) || light.season === "Winter";
      const n = Math.round(clamp(v.w / 11, 27, 140));
      for (let i = 0; i < n; i++) {
        const a =
          ((((i * 91.547 + Math.sin(i * 14.9) * 51 - time * (snowy ? 3 : 13)) %
            (w + 20)) +
            (w + 20)) %
            (w + 20)) +
          x -
          10;
        const b =
          ((((i * 43.17 + time * (snowy ? 9 : 74)) % (h + 20)) + (h + 20)) %
            (h + 20)) +
          y -
          10;
        if (snowy) ellipse(c, a, b, 0.42, 0.45, "rgba(250,254,244,.45)");
        else
          line(
            c,
            [
              [a, b],
              [a - 1.3, b + 3.9],
            ],
            "rgba(215,234,237,.29)",
            0.28,
          );
      }
    }
  }
  function tags(c, v, dpr) {
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.font = "600 11px Arial, sans-serif";
    c.textBaseline = "middle";
    for (const e of v.entities || [])
      if (e.focus) {
        const p = v.project(e.x, e.y - e.h),
          w = Math.min(c.measureText(e.label).width + 12, v.w - 6),
          x = clamp(p.x - w / 2, 3, v.w - w - 3),
          y = clamp(p.y - 19, 3, v.h - 24);
        c.fillStyle = "#273b30";
        c.fillRect(x, y, w, 19);
        c.fillStyle = e.type === "worker" ? "#c4e1bf" : "#e7c279";
        c.fillRect(x, y, 2, 19);
        c.fillStyle = "#f6f4dd";
        c.fillText(e.label, x + 6, y + 9.5);
        e.tag = { x, y, w, h: 19 };
      }
  }
  let roadCache = { key: "", edges: [], canvas: null };
  function roads(c, crew, opt) {
    const legacy = opt.estate?.status === "legacy" || !opt.estate,
      trade =
        legacy ||
        opt.levels?.market > 1 ||
        opt.hauls?.some((t) => t.from === "market" || t.to === "market");
    const key = JSON.stringify([
      crew.roads,
      crew.built,
      crew.plots.map((p) => [p.tiles.length, p.gate]),
      legacy,
      !!trade,
    ]);
    if (roadCache.key !== key) {
      const geo = root.FarmCrew.geo;
      const edges = roadSelection(crew, crew.built).filter(
        (e) =>
          trade || !["tradeRoad", "marketDock", "marketRoad"].includes(e.id),
      );
      // The workers enter the end of each crop row from the surveyed headland.
      // A parcel smaller than its full 6×5 allotment has a short grass verge.
      for (const [p, lot] of crew.plots.entries()) {
        if (!lot || lot.owned === false) continue;
        const [cols, rows] = geo.size(lot.tiles.length);
        const touched = [];
        for (let row = 0; row < rows; row++) {
          const i = lot.tiles.findIndex((_, j) => {
            const [col, r] = geo.cell(j);
            return col === cols - 1 && r === row;
          });
          if (i < 0) continue;
          const [x, y] = geo.tile(p, i),
            a = [x + 4, y + 2],
            b = geo.rowEdge(p, i);
          touched.push(b);
          if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.1)
            edges.push({
              id: "verge" + p + "-" + row,
              type: "lane",
              grade: 1,
              points: [a, b],
              grass: true,
            });
        }
        if (touched.length) {
          const gates = geo.gates(p),
            first = touched[0],
            last = touched[touched.length - 1];
          if (lot.gate !== "south")
            edges.push({
              id: "northVerge" + p,
              type: "lane",
              grade: 1,
              points: [gates.north, first],
              grass: true,
            });
          if (lot.gate !== "north")
            edges.push({
              id: "southVerge" + p,
              type: "lane",
              grade: 1,
              points: [last, gates.south],
              grass: true,
            });
          edges.push({
            id: "sideVerge" + p,
            type: "lane",
            grade: 1,
            points: [first, last],
            grass: true,
          });
        }
      }
      const s = document.createElement("canvas"),
        scl = 3;
      s.width = 570 * scl;
      s.height = 350 * scl;
      const ctx = s.getContext("2d");
      ctx.scale(scl, scl);
      ctx.translate(45, 20);
      for (const e of edges) pathSurface(ctx, e, legacy);
      roadCache = { key, edges, canvas: s };
    }
    c.drawImage(roadCache.canvas, -45, -20, 570, 350);
    return roadCache.edges;
  }
  function draw(canvas, opt = {}) {
    if (!canvas) return;
    const crew = opt.crew || {},
      pending = opt.estate?.status === "pending" || !!crew.pending,
      plots = pending ? [] : crew.plots || [],
      built = crew.built || {},
      camera = fit(canvas, opt, pending, plots);
    if (!camera) return;
    const prior = views.get(canvas),
      received = Number(opt.time) || 0,
      t = prior
        ? prior.time +
          (opt.paused || prior.paused
            ? 0
            : Math.max(0, received - prior.received))
        : received;
    const v = {
      ...camera,
      pending,
      plots,
      selected: crew.selected || 0,
      built,
      focus: !!opt.focus,
      land: !!opt.landSurvey,
      husbandry: opt.husbandry,
      headings: prior?.headings || new Map(),
      time: t,
      received,
      paused: opt.paused,
      entities: [],
      sites: {},
      rotor:
        (prior?.rotor || 0.4) +
        (opt.milling && prior && !opt.paused && !reduced?.matches
          ? Math.max(0, t - prior.time) * 0.83
          : 0),
    };
    views.set(canvas, v);
    const dpr = clamp(root.devicePixelRatio || 1, 1, 2),
      cw = Math.max(1, Math.round(v.w * dpr)),
      ch = Math.max(1, Math.round(v.h * dpr));
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    // Compose once at two ink pixels per survey unit. The quantized source
    // origin keeps soil and building edges stable when a tracked worker moves.
    const ink = 2,
      scene = prior?.scene || document.createElement("canvas");
    v.scene = scene;
    const ox = Math.floor(v.left * ink) / ink,
      oy = Math.floor(v.top * ink) / ink;
    const sw = Math.ceil((v.w / v.scale) * ink) + 2,
      sh = Math.ceil((v.h / v.scale) * ink) + 2;
    if (scene.width !== sw || scene.height !== sh) {
      scene.width = sw;
      scene.height = sh;
    }
    canvas.style.imageRendering = "pixelated";
    const c = scene.getContext("2d");
    c.setTransform(ink, 0, 0, ink, -ox * ink, -oy * ink);
    c.imageSmoothingEnabled = false;
    const light = sky(opt),
      paint = [],
      lamps = [],
      levels = opt.levels || {},
      mature = opt.estate?.status === "legacy" || !opt.estate;
    function add(y, fn) {
      paint.push({ y, fn });
    }
    function site(key, sprite, x, y, width, ax = 0.5, ay = 0.98) {
      const a = asset(sprite),
        height = width * (a ? a.img.height / a.img.width : 0.77),
        left = x - width * ax,
        top = y - height * ay;
      v.sites[key] = {
        x: left + width * 0.5,
        y: top + height * (key === "hq" ? 0.065 : 0.49),
        left,
        right: left + width,
        top,
        bottom: top + height,
      };
      add(y, () => {
        const box = building(c, sprite, x, y, width, ax, ay, light);
        if (box) {
          lamps.push(box);
          if (key === "mill") rotor(c, box, v.rotor);
        }
      });
    }
    terrain(c, v, light);
    let network = [];
    if (!pending) {
      network = roads(c, crew, opt);
      for (const [i, p] of plots.entries())
        if (p && p.owned !== false) field(c, p, i, i === v.selected);
      if (opt.landSurvey)
        for (let i = 0; i < 4; i++)
          if (!plots[i]) {
            const q = footprint(i, 12);
            line(c, [...q, q[0]], "#dac58b", 0.7, [2.3, 2.8]);
          }
      if (built.dairy) {
        add(235, yard(c, "dairy", opt.husbandry));
        site("dairy", "dairy", ...sites.dairy, 32, 0.48, 1);
      }
      if (built.coop) {
        add(207, yard(c, "coop", opt.husbandry));
        site("coop", "coop", ...sites.coop, 27, 0.48, 0.99);
      }
      if (built.mill) site("mill", "mill", ...sites.mill, 26, 0.47, 0.995);
      if (mature || levels.barn > 1) {
        baySurface(c, opt.dock, levels);
        site(
          "barn",
          "barn",
          ...sites.barn,
          levels.barn >= 3 ? 48 : 39,
          0.48,
          0.99,
        );
        add(125, () =>
          building(
            c,
            "silo",
            228,
            122,
            levels.barn >= 3 ? 16 : 12,
            0.48,
            0.99,
            light,
          ),
        );
        if (levels.barn >= 3)
          add(119, () => building(c, "silo", 240, 116, 12, 0.48, 0.99, light));
      }
      if (mature || levels.market > 1)
        site("market", "market", ...sites.market, 30, 0.48, 0.98);
      const quarters = (crew.rooms || 1) - 1;
      for (let n = 0; n < Math.min(3, quarters); n++) {
        const x = 270 + n * 18,
          y = 91 + (n % 2) * 6;
        add(y, () => building(c, "quarters", x, y, 21, 0.48, 0.98, light));
      }
      const grazing = [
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
      for (const yardKey of ["dairy", "coop"])
        if (built[yardKey]) {
          const yardState = opt.husbandry?.[yardKey],
            rows =
              yardState?.species ||
              (yardKey === "dairy"
                ? [{ key: "dairy", heads: 2 }]
                : [{ key: "coop", heads: 4 }]);
          let n = 0;
          for (const row of rows)
            for (let i = 0; i < row.heads; i++, n++) {
              let x, y;
              if (yardKey === "dairy") {
                if (n >= grazing.length) continue;
                const [u, vv] = grazing[n];
                x = 223 - u + vv;
                y = 220 - (u + vv) / 2;
              } else {
                const u = 4 + 6 * (n % 4),
                  vv = 4 + Math.floor(n / 4) * 5;
                x = 384 - u + vv;
                y = 204 - (u + vv) / 2;
              }
              add(y, () =>
                beast(c, x, y, row.key, i, reduced?.matches ? 0 : t),
              );
            }
        }
      paintSurvey(c, network, opt, sites.hq);
      actors(c, opt, v, t, add);
    }
    // The receiving point of the simulation is the farmhouse's ground-level porch.
    site("hq", "headquarters", ...sites.hq, 54, 0.31, 0.985);
    // Oak clumps edge the home meadow. The future pasture clears these two
    // southern crowns when its fence and livestock are installed.
    const trees = [
      [56, 63, 31],
      [410, 42, 34],
      [436, 237, 35],
      [96, 262, 27],
      [197, 69, 37],
      [211, 53, 23],
      [326, 78, 45],
      [344, 69, 28],
      [352, 82, 20],
    ];
    if (!built.dairy) trees.push([201, 211, 39], [185, 214, 24]);
    for (const [x, y, width] of trees) {
      add(y, () => {
        if (asset("oak")) building(c, "oak", x, y, width, 0.49, 0.985, light);
      });
    }
    borderScenery(c, add, plots, built);
    paint.sort((a, b) => a.y - b.y);
    for (const task of paint) task.fn();
    skyLayer(
      c,
      v,
      light,
      reduced?.matches ? 0 : t,
      lamps,
      opt.estate?.upgrades?.lights,
    );
    const screen = canvas.getContext("2d");
    screen.setTransform(dpr, 0, 0, dpr, 0, 0);
    screen.imageSmoothingEnabled = false;
    screen.drawImage(
      scene,
      (ox - v.left) * v.scale,
      (oy - v.top) * v.scale,
      (sw * v.scale) / ink,
      (sh * v.scale) / ink,
    );
    tags(screen, v, dpr);
    screen.resetTransform();
  }
  function anchors(canvas) {
    const v = views.get(canvas);
    if (!v) return {};
    const result = {};
    for (const [key, b] of Object.entries(v.sites))
      result[key] = v.project(b.x, b.y);
    for (const [i, p] of v.plots.entries())
      if (p && p.owned !== false) {
        const [x, y] = point(i, 0);
        result["plot-" + i] = v.project(x + 3, y - 0.5);
        if (i === v.selected) result.field = result["plot-" + i];
      }
    // Built-in survey controls can refer to the location of an unopened facility.
    if (!v.pending)
      for (const [key, p] of Object.entries(sites))
        if (!result[key]) result[key] = v.project(p[0], p[1] - 5);
    return result;
  }
  function worldPoint(canvas, x, y) {
    const v = views.get(canvas);
    if (!v) return null;
    const r = canvas.getBoundingClientRect();
    return [v.left + (x - r.left) / v.scale, v.top + (y - r.top) / v.scale];
  }
  function hit(canvas, cx, cy) {
    const v = views.get(canvas),
      p = worldPoint(canvas, cx, cy);
    if (!v || !p) return null;
    const [x, y] = p;
    for (const [key, b] of Object.entries(v.sites).sort(
      (a, b) => b[1].bottom - a[1].bottom,
    )) {
      if (x > b.left && x < b.right && y > b.top && y < b.bottom + 1)
        return key;
    }
    if (v.pending) return null;
    for (let i = 0; i < 4; i++)
      if (tileInside(x, y, i, v.plots[i]?.tiles?.length || 12))
        return v.plots[i] && v.plots[i].owned !== false
          ? "plot-" + i
          : v.land
            ? "land-" + i
            : null;
    for (const key of ["dairy", "coop"]) {
      if (!v.built[key]) continue;
      const e = v.husbandry?.[key]?.expansions || 0,
        poultry = key === "coop",
        fx = poultry ? 384 : 223 - 14 * e,
        fy = poultry ? 204 : 220 + 7 * e;
      const u = fy - y - (x - fx) / 2,
        b = fy - y + (x - fx) / 2;
      if (
        u >= 0 &&
        u <= (poultry ? 27 : 59) &&
        b >= 0 &&
        b <= (poultry ? 29 + 12 * e : 45 + 14 * e)
      )
        return key;
    }
    return null;
  }
  function entityHit(canvas, cx, cy) {
    const v = views.get(canvas),
      p = worldPoint(canvas, cx, cy);
    if (!p || v.pending) return null;
    let best = 1,
      who = null;
    const r = canvas.getBoundingClientRect(),
      px = cx - r.left,
      py = cy - r.top;
    for (const a of v.entities) {
      if (
        a.tag &&
        px >= a.tag.x &&
        px <= a.tag.x + a.tag.w &&
        py >= a.tag.y &&
        py <= a.tag.y + a.tag.h
      )
        return { type: a.type, id: a.id };
      const radius = Math.max(a.r, 5.7 / v.scale),
        hh = Math.max(a.h, 10 / v.scale),
        score =
          ((p[0] - a.x) / radius) ** 2 +
          ((p[1] - a.y + hh * 0.41) / (hh * 0.64)) ** 2;
      if (score < best) {
        best = score;
        who = a;
      }
    }
    return who ? { type: who.type, id: who.id } : null;
  }
  function framing(canvas) {
    const f = views.get(canvas);
    return (
      f && {
        left: f.left,
        top: f.top,
        w: f.w,
        h: f.h,
        scale: f.scale,
        bounds: { ...f.bounds },
        project: f.project,
      }
    );
  }
  root.FarmWorld = { draw, anchors, hit, entityHit, framing, itemArt: art };
})(window);
