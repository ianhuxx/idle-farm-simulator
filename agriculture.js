/* Farm crop planning, growth and harvest share these coefficients. Units are
   game seconds, dollars per twelve sown tiles, and units per twelve dry tiles. */
(function (root) {
  "use strict";
  const Estate = root.FarmEstate || require("./estate.js");
  const seasons = ["Spring", "Summer", "Autumn", "Winter"];
  const weather = [
    "Sunny",
    "Breezy",
    "Rainy",
    "Sunny",
    "Overcast",
    "Rainy",
    "Breezy",
  ];
  const crops = {
    wheat: {
      name: "Wheat",
      price: 9,
      seed: 0,
      seconds: 38,
      yield: 16,
      family: "Cereal",
      soil: -9,
      preferred: ["Spring", "Autumn"],
      rates: [1, 0.91, 1.06, 0.8],
      feed: true,
      use: "Mill two wheat into one flour or send grain to the bakery.",
      market: "Free seed keeps a first planting affordable.",
      stages: ["Germinating", "Tillering", "Filling grain"],
    },
    corn: {
      name: "Corn",
      price: 15,
      seed: 16,
      seconds: 52,
      yield: 16,
      family: "Cereal",
      soil: -12,
      preferred: ["Summer"],
      rates: [1, 1.22, 0.88, 0.65],
      feed: true,
      use: "Fill county grain orders or use kernels in livestock rations.",
      market: "Warm weather accelerates an otherwise long grain crop.",
      stages: ["Sprouting", "Leafing out", "Filling ears"],
    },
    clover: {
      name: "Clover",
      price: 7,
      seed: 5,
      seconds: 28,
      yield: 22,
      family: "Legume",
      soil: 18,
      preferred: ["Spring", "Autumn"],
      rates: [1, 0.94, 1.11, 0.78],
      feed: true,
      use: "Supply forage and replenish soil before another crop family.",
      market: "Low-value forage refills feeders quickly.",
      stages: ["Germinating", "Branching", "Flowering"],
    },
    oats: {
      name: "Oats",
      price: 10,
      seed: 7,
      seconds: 34,
      yield: 18,
      family: "Cereal",
      soil: -6,
      preferred: ["Spring", "Autumn"],
      rates: [1.17, 0.83, 1.06, 0.87],
      feed: true,
      use: "Roll oats into oatmeal at the regional mill or feed them to livestock.",
      market: "A quick cool-season crop for short production runs.",
      stages: ["Germinating", "Tillering", "Filling panicles"],
    },
    barley: {
      name: "Barley",
      price: 17,
      seed: 20,
      seconds: 46,
      yield: 15,
      family: "Cereal",
      soil: -8,
      preferred: ["Autumn", "Winter"],
      rates: [0.99, 0.85, 1.17, 1.06],
      feed: true,
      use: "Supply the regional mill for pearled barley, or keep grain for feed.",
      market: "Cold-season growth keeps the mill supplied through winter.",
      stages: ["Germinating", "Tillering", "Filling heads"],
    },
    peas: {
      name: "Field peas",
      price: 21,
      seed: 24,
      seconds: 40,
      yield: 14,
      family: "Legume",
      soil: 10,
      preferred: ["Spring", "Autumn"],
      rates: [1.16, 0.8, 1.09, 0.74],
      feed: true,
      use: "Pack vegetable boxes with potatoes and oil, or use peas in rations.",
      market: "A lower-volume, high-value legume that restores some fertility.",
      stages: ["Emerging", "Vining", "Filling pods"],
    },
    potatoes: {
      name: "Potatoes",
      price: 11,
      seed: 38,
      seconds: 55,
      yield: 24,
      family: "Nightshade",
      soil: -16,
      preferred: ["Spring", "Autumn"],
      rates: [1.07, 0.88, 1.18, 0.68],
      feed: false,
      use: "Supply the packing hall’s vegetable boxes alongside peas and oil.",
      market: "Bulky harvests reward extra basket and barn capacity.",
      stages: ["Sprouting", "Forming tubers", "Bulking tubers"],
    },
    sunflower: {
      name: "Sunflower",
      price: 30,
      seed: 35,
      seconds: 66,
      yield: 12,
      family: "Aster",
      soil: -10,
      preferred: ["Summer"],
      rates: [0.95, 1.28, 0.92, 0.6],
      feed: true,
      use: "Press seeds into sunflower oil for oatcakes and vegetable boxes.",
      market: "High unit value makes efficient use of a small cart.",
      stages: ["Emerging", "Budding", "Filling seeds"],
    },
  };
  // Keep the original six item positions to preserve their daily market quotes.
  const animalGoods = {
    wool: { name: "Wool", price: 32 },
    goatMilk: { name: "Goat milk", price: 27 },
    duckEggs: { name: "Duck eggs", price: 19 },
  };
  const cropGoods = (keys) =>
    Object.fromEntries(
      keys.map((k) => [k, { name: crops[k].name, price: crops[k].price }]),
    );
  const newCrops = ["oats", "barley", "peas", "potatoes", "sunflower"];
  const newGoods = [...newCrops, ...Object.keys(animalGoods)];
  const items = {
    ...cropGoods(["wheat", "corn", "clover"]),
    flour: { name: "Flour", price: 24 },
    milk: { name: "Milk", price: 21 },
    eggs: { name: "Eggs", price: 13 },
    ...cropGoods(newCrops),
    ...animalGoods,
  };
  function migrate(s) {
    if (!s || typeof s !== "object") return;
    for (const store of [s.stock, ...Object.values(s.queued || {})]) {
      if (store && typeof store === "object" && !Array.isArray(store))
        for (const key of newGoods)
          if (!Object.hasOwn(store, key)) store[key] = 0;
    }
  }
  const day = (s) => Math.floor(s.elapsed / 180) + 1;
  const seasonIndex = (s) => Math.floor((day(s) - 1) / 7) % seasons.length;
  const season = (s) => seasons[seasonIndex(s)];
  const conditions = (s) =>
    s.estate?.status === "founded"
      ? Estate.climate(s).weather
      : weather[(day(s) - 1) % weather.length];
  const seedCost = (key, tiles) => Math.ceil((crops[key].seed * tiles) / 12);
  function rotationRate(last, key) {
    if (!last) return 1;
    if (last === key) return 0.94;
    if (crops[last].family === crops[key].family) return 0.98;
    return crops[last].family === "Legume" ? 1.12 : 1.06;
  }
  function growingConditions(s) {
    const environment = Estate.climate(s);
    return {
      seasonIndex: seasonIndex(s),
      rate: environment.growth * (0.7 + 0.003 * s.wear.field),
      work: environment.work,
    };
  }
  function growthRate(s, t, env = growingConditions(s)) {
    const soilRate = Math.min(1, 0.76 + t.soil * 0.004);
    return (
      env.rate *
      soilRate *
      crops[t.crop].rates[env.seasonIndex] *
      rotationRate(t.lastCrop, t.crop) *
      (t.watered ? 1.3 : 1)
    );
  }
  function amount(s, t, i) {
    const extra = crops[t.crop].yield - 12;
    const extraUnits =
      t.crop === "clover"
        ? Number(i % 3 === 0) + Number(i % 2 === 1)
        : Math.ceil(((i + 1) * extra) / 12) - Math.ceil((i * extra) / 12);
    return (
      1 +
      extraUnits +
      Number(t.soil >= 95) +
      Number(t.watered && i % 2 === 0) +
      Number(s.levels.field > 1)
    );
  }
  function profile(s, key, plotIndex = s.crew.selected) {
    const tiles = s.crew.plots[plotIndex].tiles,
      crop = crops[key],
      env = growingConditions(s);
    let repeats = 0,
      breaks = 0,
      rotationSum = 0,
      timeSum = 0,
      soilSum = 0,
      baseYield = 0;
    for (const [i, t] of tiles.entries()) {
      // For a standing crop, the next sowing follows its harvest. Bare land
      // uses the last observed harvest, never the initial seed selection.
      const lastCrop = t.phase === "empty" ? t.lastCrop : t.crop;
      const soil =
        t.phase === "empty"
          ? t.soil
          : Math.max(15, Math.min(100, t.soil + crops[t.crop].soil));
      const next = { crop: key, watered: false, soil, lastCrop };
      const rotation = rotationRate(lastCrop, key);
      if (lastCrop && crops[lastCrop].family === crop.family) repeats++;
      else if (lastCrop) breaks++;
      rotationSum += rotation;
      timeSum += crop.seconds / growthRate(s, next, env);
      soilSum += t.soil;
      baseYield += amount(s, next, i);
    }
    const seconds = timeSum / tiles.length;
    return {
      season: seasons[env.seasonIndex],
      seasonRate: crop.rates[env.seasonIndex],
      growRate: crop.seconds / seconds,
      seconds,
      rotation: rotationSum / tiles.length,
      repeat: repeats,
      breaks,
      meanSoil: soilSum / tiles.length,
      baseYield,
    };
  }
  function stage(field) {
    if (field.phase === "empty") return "Awaiting seed";
    if (field.phase === "ready") return "Ready to harvest";
    return crops[field.crop].stages[
      field.growth < 0.25 ? 0 : field.growth < 0.72 ? 1 : 2
    ];
  }
  const api = {
    crops,
    items,
    day,
    season,
    conditions,
    seedCost,
    rotationRate,
    growingConditions,
    growthRate,
    amount,
    profile,
    stage,
    migrate,
  };
  root.FarmAgriculture = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
