/* Estate deeds, standing sales agreements and operating credit share the farm clock. */
(function (root) {
  "use strict";
  const packages = [
    { id: "small", name: "Market garden", tiles: 12, price: 650 },
    { id: "medium", name: "Family holding", tiles: 20, price: 980 },
    { id: "large", name: "Commercial parcel", tiles: 30, price: 1550 },
  ];
  const buyers = [
    { id: "cooperative", name: "County Growers Cooperative" },
    { id: "spot", name: "Open produce market" },
    { id: "store", name: "Farm stores" },
  ];
  const upgrades = [
    {
      id: "irrigation",
      name: "Drip irrigation",
      price: 235,
      effect:
        "Waters growing tiles automatically and restores heat-stressed growth.",
    },
    {
      id: "frost",
      name: "Frost protection",
      price: 320,
      effect:
        "Protects planted crops on frost days and during freezing nights.",
    },
    {
      id: "drainage",
      name: "Field drainage",
      price: 185,
      effect: "Restores field access and growth during heavy rain.",
    },
    {
      id: "lights",
      name: "Yard lighting",
      price: 145,
      effect: "Restores crew pace at dusk, dawn and night.",
    },
  ];
  const rate = 0.02,
    limit = 1500;
  const phaseAt = (h) =>
    h < 5 || h >= 21 ? "Night" : h < 8 ? "Dawn" : h < 18 ? "Day" : "Dusk";
  const bounded = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const whole = (n, lo = 0, hi = Number.MAX_SAFE_INTEGER) =>
    Number.isSafeInteger(n) && n >= lo && n <= hi;
  const validBuyer = (b) => buyers.some((x) => x.id === b);
  const object = (o) => o && typeof o === "object" && !Array.isArray(o);
  const dayAt = (t) => 1 + Math.floor(t / 180);
  function fresh(status = "legacy", elapsed = 0) {
    return {
      version: 1,
      status,
      name: status === "pending" ? "" : "Clover Creek Farm",
      debt: 0,
      accrued: 0,
      lastDay: dayAt(elapsed),
      assignments: {},
      claims: {},
      sold: {},
      upgrades: Object.fromEntries(upgrades.map((u) => [u.id, false])),
      lastSale: "",
    };
  }
  function migrate(s) {
    if (s.estate === undefined) s.estate = fresh("legacy", s.elapsed);
  }
  function climate(s, elapsed = s.elapsed) {
    const day = dayAt(elapsed),
      hour = (6 + ((elapsed % 180) * 24) / 180) % 24,
      phase = phaseAt(hour);
    const season = ["Spring", "Summer", "Autumn", "Winter"][
      Math.floor((day - 1) / 7) % 4
    ];
    const typical = [
      "Sunny",
      "Breezy",
      "Rainy",
      "Sunny",
      "Overcast",
      "Rainy",
      "Breezy",
    ][(day - 1) % 7];
    const weather =
      season === "Summer" && [0, 3].includes((day - 1) % 7)
        ? "Heatwave"
        : season === "Winter" && [0, 3, 6].includes((day - 1) % 7)
          ? "Frost"
          : typical === "Rainy" && day % 2 === 0
            ? "Heavy rain"
            : typical;
    const u = s.estate?.upgrades || {};
    const growingAtNight =
      phase === "Night"
        ? 0.84
        : phase === "Dawn" || phase === "Dusk"
          ? 0.96
          : 1;
    let growth = growingAtNight,
      work = u.lights
        ? 1
        : phase === "Night"
          ? 0.69
          : phase === "Dawn" || phase === "Dusk"
            ? 0.9
            : 1;
    if (weather === "Heatwave") growth *= u.irrigation ? 1 : 0.73;
    if (weather === "Frost")
      growth *= u.frost ? 0.99 : phase === "Night" ? 0.45 : 0.7;
    if (weather === "Heavy rain") {
      growth *= u.drainage ? 1.12 : 0.84;
      work *= u.drainage ? 1 : 0.78;
    }
    if (weather === "Rainy") growth *= 1.18;
    const active =
      s.estate?.status === "pending" ||
      s.estate?.status === "founded" ||
      Object.values(u).some(Boolean);
    if (!active) {
      growth = typical === "Rainy" ? 1.23 : 1;
      work = 1;
    }
    return {
      day,
      hour,
      phase,
      weather: active || s.estate?.status === "pending" ? weather : typical,
      season,
      growth,
      work,
      summary:
        phase +
        " · " +
        (active || s.estate?.status === "pending" ? weather : typical),
    };
  }
  function create(getSim) {
    const catalog = (k) => Object.hasOwn(getSim().crops, k);
    function stableUnit(crop) {
      // The co-op discounts fresh peas and graded oilseed for guaranteed collection.
      const factor =
        crop === "peas" ? 0.76 : crop === "sunflower" ? 0.75 : 0.95;
      return Math.max(1, Math.round(getSim().items[crop].price * factor));
    }
    function terms(s, price, seed, funding) {
      const borrowed = funding === "loan" ? Math.ceil(price / 2) : 0;
      const remaining = s.cash + borrowed - price;
      return {
        price,
        seed,
        borrowed,
        remaining,
        rate,
        interest: Math.ceil((s.estate.debt + borrowed) * rate),
        canAfford:
          remaining >= seed && (!borrowed || s.estate.debt + borrowed <= limit),
      };
    }
    function extendQuote(s, p, funding = "cash") {
      if (
        !whole(p, 0, s.crew.plots.length - 1) ||
        !["cash", "loan"].includes(funding)
      )
        return null;
      const lot = s.crew.plots[p],
        index = packages.findIndex((q) => q.tiles === lot.tiles.length);
      const current = packages[index],
        next = packages[index + 1];
      if (!current || !next) return null;
      const crop = s.estate.assignments[p]?.crop || lot.next;
      const seed = getSim().agriculture.seedCost(crop, next.tiles);
      return {
        from: current.tiles,
        to: next.tiles,
        name: next.name,
        crop,
        ...terms(s, next.price - current.price, seed, funding),
      };
    }
    function quote(s, id, crop, buyer = "cooperative", funding = "cash") {
      const S = getSim(),
        pkg = packages.find((x) => x.id === id);
      if (
        !pkg ||
        !catalog(crop) ||
        !validBuyer(buyer) ||
        !["cash", "loan"].includes(funding)
      )
        return null;
      const seed = S.agriculture.seedCost(crop, pkg.tiles);
      let units = 0,
        wateredUnits = 0;
      for (let i = 0; i < pkg.tiles; i++) {
        const soil = { crop, soil: 80, watered: false };
        units += S.crew.amount(s, soil, i);
        soil.watered = true;
        wateredUnits += S.crew.amount(s, soil, i);
      }
      const stockValue = S.economy.quote(s, crop, units).total;
      const unit =
        buyer === "store"
          ? 0
          : buyer === "spot"
            ? S.price(s, crop)
            : stableUnit(crop);
      const gross = buyer === "spot" ? stockValue : units * unit;
      return {
        ...pkg,
        crop,
        seed,
        unit,
        units,
        wateredUnits,
        gross,
        stockValue,
        net: gross - seed,
        buyer,
        ...terms(s, pkg.price, seed, funding),
      };
    }
    function finance(s) {
      const e = s.estate;
      return {
        debt: e.debt,
        limit,
        available: Math.max(0, limit - e.debt),
        rate,
        accrued: e.accrued,
        nextDue: e.lastDay * 180,
        interest: Math.ceil(e.debt * rate),
      };
    }
    function view(s) {
      const S = getSim(),
        e = s.estate,
        weather = climate(s);
      const fields = s.crew.plots.map((p, i) => ({
        index: i,
        name: S.crew.names[i],
        crop: e.assignments[i]?.crop || p.next,
        buyer: e.assignments[i]?.buyer || null,
        managed: !!e.assignments[i],
        tiles: p.tiles.length,
        extension: extendQuote(s, i),
      }));
      return {
        status: e.status,
        name: e.name,
        packages,
        buyers,
        fields,
        canExpand: e.status !== "pending" && fields.length < 4,
        finance: finance(s),
        climate: {
          ...weather,
          upgrades: upgrades.map((u) => ({ ...u, owned: e.upgrades[u.id] })),
          forecast: [0, 1, 2].map((n) => climate(s, s.elapsed + n * 180)),
        },
        sold: e.sold,
      };
    }
    function assign(s, p, crop, buyer) {
      const S = getSim();
      s.estate.assignments[p] = { crop, buyer };
      s.crew.plots[p].next = crop;
      S.shiftPlan.action(s, "planRoutine", String(p), crop, S);
      S.shiftPlan.action(s, "planRoutineWater", String(p), "on", S);
      S.shiftPlan.action(s, "planRoutineOverflow", String(p), "off", S);
      if (s.crew.selected === p) S.crew.sync(s);
    }
    function draw(s, n) {
      getSim().ledger(s, n, "Estate operating loan", "finance");
      s.estate.debt += n;
    }
    function buy(s, input, found) {
      const S = getSim(),
        e = s.estate;
      if (found !== (e.status === "pending"))
        return found
          ? "This farm already holds a deed."
          : "Found the farm first.";
      if (!found && s.crew.plots.length >= 4)
        return "All four parcels are already owned.";
      if (!object(input)) return "Choose a deed, a crop, a buyer and funding.";
      const name = typeof input.name === "string" ? input.name.trim() : "";
      if (
        found &&
        (!name || name.length > 48 || /[\u0000-\u001f\u007f]/.test(name))
      )
        return "Enter a farm name of one to 48 characters.";
      const q = quote(s, input.package, input.crop, input.buyer, input.funding);
      if (!q)
        return "Choose an available deed, crop, buyer and funding option.";
      if (!q.canAfford)
        return "Keep enough cash for the first seed and remain within the estate credit line.";
      if (q.borrowed) draw(s, q.borrowed);
      S.ledger(s, -q.price, q.name + " deed and access", "land");
      if (found) {
        s.crew = S.crew.create();
        s.crew.plots = [];
        e.name = name;
        e.status = "founded";
        s.crew.tour = 3;
      }
      const p = s.crew.plots.length;
      s.crew.plots.push(S.crew.newPlot(input.crop, q.tiles));
      const link = [null, "cut", "north", "bypass"][p];
      if (link) {
        s.crew.roads.links[link] = true;
        s.crew.roads.enabled[link] = true;
      }
      s.crew.selected = p;
      assign(s, p, q.crop, q.buyer);
      return (
        (found ? name + " founded. " : q.name + " acquired. ") +
        (q.buyer === "store"
          ? "Field work and barn storage are scheduled."
          : "Field work and buyer deliveries are scheduled.")
      );
    }
    function action(s, verb, key, val) {
      const S = getSim(),
        e = s.estate;
      if (verb === "estateFound" || verb === "estateExpand")
        return buy(s, val, verb === "estateFound");
      if (e.status === "pending")
        return "Found a farm before starting operations.";
      if (
        verb === "estateExtend" ||
        (verb === "expandPlot" && e.status === "founded")
      ) {
        const p = verb === "expandPlot" ? s.crew.selected : Number(key);
        const q = extendQuote(
          s,
          p,
          verb === "expandPlot" ? "cash" : val || "cash",
        );
        if (!q) return "This parcel cannot be enlarged further.";
        if (!q.canAfford)
          return "Keep enough for the next seed order and remain within the estate credit limit.";
        if (q.borrowed) draw(s, q.borrowed);
        S.ledger(s, -q.price, S.crew.names[p] + " boundary extension", "land");
        S.crew.extendPlot(s, p, q.to);
        return (
          S.crew.names[p] +
          " enlarged to " +
          q.to +
          " tiles. The present work order keeps its original targets."
        );
      }
      if (verb === "estateBorrow" || verb === "estateRepay") {
        const repay = verb === "estateRepay",
          n = repay && val === "all" ? e.debt : Number(val);
        if (!(repay && val === "all") && ![100, 250, 500].includes(n))
          return "Choose an offered credit amount.";
        const amount = repay ? Math.min(n, e.debt, Math.floor(s.cash)) : n;
        if (amount <= 0 || (!repay && amount > limit - e.debt))
          return "The estate credit balance cannot cover this transaction.";
        if (repay) {
          S.ledger(s, -amount, "Estate loan repayment", "finance");
          e.debt -= amount;
          e.accrued = Math.max(0, e.accrued - amount);
        } else draw(s, amount);
        return (repay ? "Repaid $" : "Borrowed $") + amount + ".";
      }
      if (verb === "estateAssign") {
        const p = Number(key);
        if (
          !whole(p, 0, s.crew.plots.length - 1) ||
          !object(val) ||
          !catalog(val.crop) ||
          !validBuyer(val.buyer)
        )
          return "Choose a valid acre, crop and outlet.";
        assign(s, p, val.crop, val.buyer);
        return "The next planting and its outlet have been assigned.";
      }
      if (verb === "estateUpgrade") {
        const u = upgrades.find((u) => u.id === key);
        if (!u || e.upgrades[key]) return "This protection is unavailable.";
        if (s.cash < u.price)
          return (
            "Need $" +
            (u.price - s.cash) +
            " more for " +
            u.name.toLowerCase() +
            "."
          );
        S.ledger(s, -u.price, u.name, "capital");
        e.upgrades[key] = true;
        return u.name + " installed.";
      }
      if (verb === "land" && e.status === "founded")
        return "Choose an expansion package in the land office.";
      return null;
    }
    function bill(s) {
      const S = getSim(),
        e = s.estate,
        day = dayAt(s.elapsed);
      if (e.lastDay >= day) return;
      const days = day - e.lastDay;
      e.lastDay = day;
      if (!e.debt) return;
      const interest = Math.ceil(e.debt * rate) * days,
        paid = Math.min(Math.floor(s.cash), interest);
      if (paid) S.ledger(s, -paid, "Estate loan interest", "interest");
      if (paid < interest) {
        const left = interest - paid;
        S.costing.accrue(s, left);
        e.debt += left;
        e.accrued += left;
      }
    }
    function harvested(s, w, t, qty) {
      if (!t.estateBuyer || t.estateBuyer === "store") return;
      const lots = (w.estateLots ??= []),
        last = lots.at(-1);
      if (last?.buyer === t.estateBuyer) last.qty += qty;
      else lots.push({ buyer: t.estateBuyer, qty });
    }
    function received(s, w, qty) {
      if (!w.estateLots?.length) return;
      // A basket can mix the same crop from different parcels. The unassigned
      // balance stays with the farmer; each buyer claim is credited only on unload.
      let left = qty;
      while (left > 0 && w.estateLots.length) {
        const lot = w.estateLots[0],
          n = Math.min(left, lot.qty),
          row = (s.estate.claims[w.item] ??= { cooperative: 0, spot: 0 });
        row[lot.buyer] += n;
        left -= n;
        lot.qty -= n;
        if (!lot.qty) w.estateLots.shift();
      }
      if (!w.estateLots.length) delete w.estateLots;
    }
    function tick(s, book) {
      bill(s);
      const S = getSim(),
        e = s.estate,
        keys = Object.keys(e.claims),
        start = keys.indexOf(e.lastSale);
      for (let i = 1; i <= keys.length; i++) {
        const item = keys[(start + i) % keys.length],
          row = e.claims[item];
        let surplus = Math.max(0, row.spot + row.cooperative - s.stock[item]);
        for (const b of ["spot", "cooperative"]) {
          const used = Math.min(row[b], surplus);
          row[b] -= used;
          surplus -= used;
        }
        if (!row.spot && !row.cooperative) {
          delete e.claims[item];
          continue;
        }
        if (
          [...s.trips, ...s.waiting].some(
            (t) => t.purpose === "sale" && t.item === item,
          )
        )
          continue;
        const free =
            s.stock[item] - (s.contract.accepted ? S.needed(s, item) : 0),
          outlet = row.cooperative ? "cooperative" : "spot";
        const qty = Math.min(row[outlet], free, S.load(s));
        if (qty <= 0) continue;
        const lots =
          outlet === "spot"
            ? S.economy.quote(s, item, qty).lots
            : [{ qty, unit: stableUnit(item) }];
        book(
          s,
          item,
          lots.map((l) => ({ ...l, estateOutlet: outlet })),
        );
        row[outlet] -= qty;
        e.lastSale = item;
        break;
      }
    }
    function delivered(s, t) {
      // Manually sold farm stores also count once the cart reaches its buyer.
      if (
        !t.estateOutlet &&
        (s.estate.status !== "founded" || !catalog(t.item))
      )
        return;
      const row = (s.estate.sold[t.item] ??= { qty: 0, revenue: 0 });
      row.qty += t.qty;
      row.revenue += t.qty * t.unit;
    }
    function tradeRank(s) {
      return Math.min(
        3,
        Math.floor(
          Object.values(s.estate?.sold || {}).reduce(
            (n, row) => n + row.qty,
            0,
          ) / 12,
        ),
      );
    }
    function verify(s) {
      const e = s.estate;
      if (
        !object(e) ||
        e.version !== 1 ||
        !["pending", "founded", "legacy"].includes(e.status) ||
        typeof e.name !== "string" ||
        e.name.length > 48 ||
        /[\u0000-\u001f\u007f]/.test(e.name) ||
        !whole(e.debt) ||
        !whole(e.accrued, 0, e.debt) ||
        !whole(e.lastDay, 1, dayAt(s.elapsed))
      )
        return false;
      if (
        !object(e.upgrades) ||
        !upgrades.every((u) => typeof e.upgrades[u.id] === "boolean") ||
        !object(e.assignments) ||
        !object(e.claims) ||
        !object(e.sold) ||
        !(e.lastSale === "" || catalog(e.lastSale))
      )
        return false;
      if (
        !Object.entries(e.assignments).every(
          ([p, a]) =>
            /^[0-3]$/.test(p) &&
            s.crew.plots[p] &&
            object(a) &&
            catalog(a.crop) &&
            validBuyer(a.buyer),
        )
      )
        return false;
      if (
        !Object.entries(e.claims).every(
          ([k, v]) =>
            catalog(k) && object(v) && whole(v.spot) && whole(v.cooperative),
        )
      )
        return false;
      if (
        !Object.entries(e.sold).every(
          ([k, v]) =>
            catalog(k) && object(v) && whole(v.qty) && whole(v.revenue),
        )
      )
        return false;
      if (
        !s.crew.plots.every(
          (l) =>
            (l.order?.estateBuyer === undefined ||
              ((l.order.task === "sow" ||
                (l.order.task === "plow" && Array.isArray(l.order.sowAfter))) &&
                validBuyer(l.order.estateBuyer))) &&
            l.tiles.every(
              (t) =>
                t.estateBuyer === undefined ||
                (t.phase !== "empty" && validBuyer(t.estateBuyer)),
            ),
        )
      )
        return false;
      if (
        !s.crew.workers.every(
          (w) =>
            w.estateLots === undefined ||
            (Array.isArray(w.estateLots) &&
              w.estateLots.length <= 24 &&
              w.estateLots.every(
                (l) =>
                  object(l) &&
                  ["cooperative", "spot"].includes(l.buyer) &&
                  whole(l.qty, 1, 24),
              ) &&
              w.estateLots.reduce((n, l) => n + l.qty, 0) <= w.cargo),
        )
      )
        return false;
      if (
        ![...s.trips, ...s.waiting].every(
          (t) =>
            t.estateOutlet === undefined ||
            (["cooperative", "spot"].includes(t.estateOutlet) &&
              catalog(t.item) &&
              !t.buyer &&
              t.purpose === "sale" &&
              (t.estateOutlet !== "cooperative" ||
                t.unit === stableUnit(t.item))),
        )
      )
        return false;
      if (e.status === "pending")
        return (
          !e.name &&
          s.crew.pending === true &&
          !s.crew.plots.length &&
          !s.crew.workers.length &&
          !s.elapsed &&
          !e.debt &&
          !Object.keys(e.sold).length
        );
      return !s.crew.pending && s.crew.plots.length > 0 && !!e.name.trim();
    }
    return {
      fresh,
      migrate,
      quote,
      extendQuote,
      view,
      action,
      tick,
      climate,
      harvested,
      received,
      delivered,
      tradeRank,
      verify,
    };
  }
  const api = { create, climate };
  root.FarmEstate = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
