/* Local produce prices and standing buyer offers. All quantities use farm units
   and bookings travel through the same finite fleet as any other sale. */
(function (root) {
  "use strict";
  const counters = [
    [
      ["Willow Grain Exchange", "oats", 12],
      ["Malt House", "barley", 14],
      ["Valley Oil Press", "sunflower", 10],
      ["Village Bakers", "wheat", 16],
      ["Cider Mill Kitchen", "corn", 14],
    ],
    [
      ["County School Kitchen", "potatoes", 16],
      ["Greengrocer", "peas", 12],
      ["Pasture Cooperative", "clover", 16],
      ["Market Garden Stall", "potatoes", 12],
      ["Community Kitchen", "peas", 14],
    ],
    [
      ["Willow Spinners", "wool", 5],
      ["Artisan Creamery", "goatMilk", 8],
      ["Noodle Kitchen", "duckEggs", 8],
      ["Breakfast Club", "eggs", 12],
      ["Cheesemakers’ Guild", "milk", 9],
    ],
  ];
  function create(getSim) {
    const fresh = () => ({ version: 1, days: [] });
    function dayRow(s, day) {
      const book = s.marketTrade || (s.marketTrade = fresh());
      let row = book.days.find((b) => b.day === day);
      if (!row) {
        row = { day, spot: {}, booked: {}, buyerSales: {} };
        book.days = book.days.filter((b) => b.day >= day - 6);
        book.days.push(row);
      }
      return row;
    }
    function loadPressure(s, k) {
      const S = getSim(),
        today = S.day(s),
        days = s.marketTrade?.days || [];
      let count = 0;
      for (const row of days) {
        const age = today - row.day;
        if (age === 0 || age === 1)
          count += (row.spot[k] || 0) * (age ? 0.5 : 1);
      }
      for (const t of [...s.trips, ...s.waiting])
        if (
          t.purpose === "sale" &&
          !t.buyer &&
          t.estateOutlet !== "cooperative" &&
          t.item === k
        )
          count += t.qty;
      return count;
    }
    function reference(k, day) {
      const S = getSim(),
        item = S.items[k],
        i = S.keys.indexOf(k);
      const normal = 1 + 0.17 * Math.sin((day - 1) * 1.6 + i * 0.9);
      const season = ["Spring", "Summer", "Autumn", "Winter"][
        Math.floor((day - 1) / 7) % 4
      ];
      const crop = S.crops[k];
      // The three established staples retain their historical daily reference.
      const specialty = crop && !["wheat", "corn", "clover"].includes(k);
      const seasonal =
        specialty && crop.preferred?.length
          ? crop.preferred.includes(season)
            ? 0.93
            : 1.12
          : 1;
      return Math.max(1, Math.round(item.price * normal * seasonal));
    }
    function depth(k) {
      if (["wool", "goatMilk", "duckEggs"].includes(k)) return 8;
      if (["eggs", "milk", "sunflower", "peas", "flour"].includes(k)) return 12;
      return 18;
    }
    function unitAt(referencePrice, k, volume) {
      return Math.max(
        1,
        Math.round(
          referencePrice *
            (1 - Math.min(4, Math.floor(volume / depth(k))) * 0.08),
        ),
      );
    }
    function price(s, k) {
      return unitAt(reference(k, getSim().day(s)), k, loadPressure(s, k));
    }
    function quote(s, k, qty) {
      const used = loadPressure(s, k),
        base = reference(k, getSim().day(s)),
        lots = [];
      let total = 0;
      for (let i = 0; i < qty; i++) {
        const unit = unitAt(base, k, used + i);
        const last = lots[lots.length - 1];
        if (last && last.unit === unit) last.qty++;
        else lots.push({ qty: 1, unit });
        total += unit;
      }
      return { lots, total };
    }
    function offers(s, day = getSim().day(s)) {
      const row = s.marketTrade?.days.find((b) => b.day === day);
      return counters.map((rotation, counter) => {
        const [name, item, limit] = rotation[(day - 1) % rotation.length];
        const booked = row?.booked[counter] || 0;
        return {
          id: day + "." + counter,
          counter,
          day,
          name,
          item,
          limit,
          booked,
          remaining: limit - booked,
          unit: Math.ceil(reference(item, day) * 1.28),
        };
      });
    }
    function accept(s, id, send) {
      const offer = offers(s).find((o) => o.id === id);
      if (!offer)
        return "This buying window has closed. Choose a current offer.";
      if (!offer.remaining) return "This buyer’s quota is filled for today.";
      const qty = Math.min(offer.remaining, s.stock[offer.item]);
      if (!qty)
        return (
          "Bring " +
          getSim().items[offer.item].name.toLowerCase() +
          " to the barn first."
        );
      const tickets = [{ qty, unit: offer.unit, buyer: offer.id }];
      send(s, offer.item, tickets);
      const row = dayRow(s, offer.day);
      row.booked[offer.counter] = offer.booked + qty;
      return (
        qty + " booked with " + offer.name + " at $" + offer.unit + " each."
      );
    }
    function arrival(s, trip) {
      const row = dayRow(s, getSim().day(s)),
        counts = trip.buyer ? row.buyerSales : row.spot;
      counts[trip.item] = (counts[trip.item] || 0) + trip.qty;
    }
    function verify(s) {
      const S = getSim(),
        m = s.marketTrade,
        today = S.day(s);
      const object = (o) => o && typeof o === "object" && !Array.isArray(o);
      const quantity = (n) => Number.isSafeInteger(n) && n >= 0;
      const counts = (o) =>
        object(o) &&
        Object.entries(o).every(([k, n]) => S.keys.includes(k) && quantity(n));
      if (
        !object(m) ||
        m.version !== 1 ||
        !Array.isArray(m.days) ||
        m.days.length > 7
      )
        return false;
      if (
        !m.days.every(
          (r, i) =>
            object(r) &&
            Number.isSafeInteger(r.day) &&
            r.day >= 1 &&
            r.day <= today &&
            (!i || r.day > m.days[i - 1].day) &&
            counts(r.spot) &&
            counts(r.buyerSales) &&
            object(r.booked) &&
            Object.entries(r.booked).every(
              ([k, n]) =>
                ["0", "1", "2"].includes(k) &&
                quantity(n) &&
                n <= counters[+k][(r.day - 1) % 5][2],
            ),
        )
      )
        return false;
      const bookedCargo = {};
      for (const t of [...s.waiting, ...s.trips]) {
        if (t.buyer === undefined) continue;
        if (
          typeof t.buyer !== "string" ||
          !/^[1-9][0-9]*\.[0-2]$/.test(t.buyer) ||
          t.purpose !== "sale"
        )
          return false;
        const [day, counter] = t.buyer.split(".").map(Number);
        if (!Number.isSafeInteger(day) || day > today) return false;
        const offer = offers(s, day)[counter];
        if (t.item !== offer.item || t.unit !== offer.unit) return false;
        bookedCargo[t.buyer] = (bookedCargo[t.buyer] || 0) + t.qty;
        if (bookedCargo[t.buyer] > offer.limit) return false;
        if (
          (m.days.some((d) => d.day === day) || day >= today - 6) &&
          bookedCargo[t.buyer] > offer.booked
        )
          return false;
      }
      return true;
    }
    return {
      fresh,
      price,
      quote,
      offers,
      accept,
      arrival,
      loadPressure,
      depth,
      verify,
    };
  }
  const api = { create };
  root.FarmEconomy = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
