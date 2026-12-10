/* Yard stock shares existing pasture and poultry pickups. Feed is work in
   progress until an actual animal cycle turns it into finished inventory. */
(function (root) {
  "use strict";
  const K = root.FarmCosting || require("./costing.js");
  const species = {
    dairy: {
      name: "Dairy cattle",
      unitLabel: "cows",
      headsPerGroup: 2,
      yard: "dairy",
      item: "milk",
      price: 180,
      seconds: 36,
      batch: 3,
      careLoss: 6,
      careLabel: "Groom cattle",
    },
    sheep: {
      name: "Sheep",
      unitLabel: "sheep",
      headsPerGroup: 2,
      yard: "dairy",
      item: "wool",
      price: 150,
      seconds: 50,
      batch: 2,
      careLoss: 4,
      careLabel: "Check fleece & hooves",
    },
    goats: {
      name: "Dairy goats",
      unitLabel: "goats",
      headsPerGroup: 2,
      yard: "dairy",
      item: "goatMilk",
      price: 165,
      seconds: 31,
      batch: 2,
      careLoss: 7,
      careLabel: "Brush goats",
    },
    coop: {
      name: "Laying hens",
      unitLabel: "hens",
      headsPerGroup: 4,
      yard: "coop",
      item: "eggs",
      price: 110,
      seconds: 25,
      batch: 4,
      careLoss: 6,
      careLabel: "Change nest bedding",
    },
    ducks: {
      name: "Laying ducks",
      unitLabel: "ducks",
      headsPerGroup: 3,
      yard: "coop",
      item: "duckEggs",
      price: 105,
      seconds: 33,
      batch: 3,
      careLoss: 7,
      careLabel: "Refresh bathing water",
    },
  };
  const yards = { dairy: ["dairy", "sheep", "goats"], coop: ["coop", "ducks"] };
  const diets = {
    balanced: {
      id: "balanced",
      name: "Mixed ration",
      ingredients: "1 farm crop or $6 purchased feed",
      portions: 3,
      quality: 1,
      choices: [
        ["clover", "corn", "wheat", "oats", "barley", "peas", "sunflower"],
      ],
    },
    forage: {
      id: "forage",
      name: "Pasture forage",
      ingredients: "1 clover",
      portions: 4,
      quality: 0.93,
      choices: [["clover"]],
    },
    grain: {
      id: "grain",
      name: "Rolled grain",
      ingredients: "1 oats, barley or corn",
      portions: 3,
      quality: 1.15,
      choices: [["oats", "barley", "corn"]],
    },
    protein: {
      id: "protein",
      name: "Protein mix",
      ingredients: "1 peas or sunflower + 1 oats, barley, wheat or corn",
      portions: 6,
      quality: 1.3,
      choices: [
        ["peas", "sunflower"],
        ["oats", "barley", "wheat", "corn"],
      ],
    },
  };
  const yardDiets = {
    dairy: ["balanced", "forage", "grain", "protein"],
    coop: ["balanced", "grain", "protein"],
  };
  const fresh = () => ({
    version: 1,
    yards: {
      dairy: {
        expansions: 0,
        steward: false,
        nextPickup: 0,
        nextCollection: 0,
      },
      coop: { expansions: 0, steward: false, nextPickup: 0, nextCollection: 0 },
    },
  });
  function animal(key) {
    const original = key === "dairy" || key === "coop";
    return {
      count: original ? 1 : 0,
      feed: original ? 3 : 0,
      care: 90,
      progress: key === "dairy" ? 0.3 : key === "coop" ? 0.55 : 0,
      ready: 0,
      feedBasis: 0,
      feedQuality: 1,
      ration: "balanced",
      automaticFeed: true,
      automaticCollect: true,
    };
  }
  const freshAnimals = () =>
    Object.fromEntries(Object.keys(species).map((k) => [k, animal(k)]));
  function migrate(s) {
    if (Object.hasOwn(s, "husbandry")) {
      for (const yard of Object.keys(yards)) {
        const value = s.husbandry?.yards?.[yard];
        if (value && typeof value === "object") {
          if (!Object.hasOwn(value, "nextPickup")) value.nextPickup = 0;
          if (!Object.hasOwn(value, "nextCollection")) value.nextCollection = 0;
        }
      }
      return;
    }
    if (!s.animals || typeof s.animals !== "object") return;
    // The v4 dairy and coop can contain purchased feed and unsent output.
    // Extend those records without reopening their monetary or physical balances.
    for (const k of ["dairy", "coop"]) {
      if (!s.animals[k] || typeof s.animals[k] !== "object") return;
      s.animals[k] = { ...animal(k), ...s.animals[k] };
    }
    for (const k of ["sheep", "goats", "ducks"]) s.animals[k] = animal(k);
    s.husbandry = fresh();
  }
  const capacity = (s, yard) => 3 + 2 * s.husbandry.yards[yard].expansions;
  const occupied = (s, yard) =>
    yards[yard].reduce((sum, k) => sum + s.animals[k].count, 0);
  const trough = (a) => Math.max(6, a.count * 3);
  const feedCost = 6,
    stewardPrice = 85;
  const expansionPrice = (s, yard) =>
    [140, 230, 0][s.husbandry.yards[yard].expansions];
  const yieldPerCycle = (a, spec) => a.count * spec.batch;
  function cycleSeconds(s, spec, a) {
    const equipment = 1 + (s.levels[spec.yard] - 1) * 0.3;
    const condition = 0.65 + s.wear[spec.yard] * 0.0035;
    return (
      spec.seconds /
      (a.feedQuality * (0.6 + a.care / 200) * condition * equipment)
    );
  }
  function feedPlan(s, a) {
    const recipe = diets[a.ration];
    const selected = recipe.choices.map((group) =>
      group.find((k) => s.stock[k] >= 1),
    );
    const missing = selected.some((k) => !k);
    if (missing && a.ration !== "balanced")
      return {
        can: false,
        cost: 0,
        label: "Needs " + recipe.ingredients,
        selected: [],
        recipe,
      };
    const cost = missing ? feedCost : 0;
    const food = cost ? [] : selected;
    const remaining = trough(a) - a.feed;
    // Existing troughs may have only a few places left. A player may top up
    // mixed feed, while specialized prepared rations require the whole batch.
    const portions =
      a.ration === "balanced"
        ? Math.min(remaining, recipe.portions)
        : recipe.portions;
    const hasSpace = portions > 0 && portions <= remaining;
    const label = !hasSpace
      ? remaining
        ? "Needs room for " + recipe.portions + " portions"
        : "Trough full"
      : cost
        ? "Buy feed · $6"
        : "Feed " + food.join(" + ");
    return {
      can: hasSpace && s.cash >= cost,
      cost,
      label,
      selected: food,
      recipe,
      portions,
    };
  }
  function fill(s, key, S) {
    const a = s.animals[key],
      plan = feedPlan(s, a);
    if (!plan.can)
      return plan.cost && s.cash < plan.cost
        ? "Buy feed for $6 or bring a crop to the barn."
        : plan.label + ".";
    let basis = plan.cost;
    if (plan.cost) S.ledger(s, -plan.cost, "Animal feed", "materials");
    for (const k of plan.selected) {
      basis += K.take(s, "farm", k, 1);
      s.stock[k]--;
    }
    a.feedQuality =
      (a.feed * a.feedQuality + plan.portions * plan.recipe.quality) /
      (a.feed + plan.portions);
    a.feed += plan.portions;
    a.feedBasis += basis;
    return (
      "Filled the " +
      species[key].name.toLowerCase() +
      " trough with " +
      plan.portions +
      " portions."
    );
  }
  function yardOrder(yard, next) {
    const stock = yards[yard];
    return stock.slice(next).concat(stock.slice(0, next));
  }
  function pickup(s, yard) {
    if (!Object.hasOwn(yards, yard)) return;
    const state = s.husbandry.yards[yard];
    for (const key of yardOrder(yard, state.nextPickup)) {
      const item = species[key].item;
      if (s.queued[yard][item] > 0) {
        state.nextPickup = (yards[yard].indexOf(key) + 1) % yards[yard].length;
        return item;
      }
    }
  }
  function collect(s, key, S) {
    const a = s.animals[key],
      spec = species[key];
    if (!a.ready)
      return (
        "No " + S.items[spec.item].name.toLowerCase() + " ready to collect."
      );
    const n = Math.min(a.ready, 48 - S.total(s.queued[spec.yard]));
    if (n <= 0) return "Pickup crates are full.";
    s.queued[spec.yard][spec.item] += n;
    a.ready -= n;
    S.orders.source(s, "collected", spec.item, n, { facility: spec.yard });
    s.compost = Math.min(20, s.compost + 1);
    return (
      "Collected " +
      n +
      " " +
      S.items[spec.item].name.toLowerCase() +
      " for pickup."
    );
  }
  function action(s, verb, key, value, S) {
    if (
      ![
        "stockAnimal",
        "livestockSpace",
        "yardSteward",
        "ration",
        "animalAutomation",
        "feed",
        "care",
        "collect",
      ].includes(verb)
    )
      return null;
    const yardAction = verb === "livestockSpace" || verb === "yardSteward";
    if (yardAction ? !Object.hasOwn(yards, key) : !Object.hasOwn(species, key))
      return null;
    const yard = yardAction ? key : species[key].yard;
    if (!s.crew.built[yard])
      return "Build the " + S.facilities[yard].name.toLowerCase() + " first.";
    const infrastructure = s.husbandry.yards[yard];
    if (verb === "livestockSpace") {
      const cost = expansionPrice(s, yard);
      if (!cost) return "The yard has all seven group spaces.";
      if (s.cash < cost) return "Yard extension costs $" + cost + ".";
      S.ledger(s, -cost, "Livestock yard extension", "capital");
      infrastructure.expansions++;
      return "Two group spaces added to the yard.";
    }
    if (verb === "yardSteward") {
      if (infrastructure.steward) return "A stockkeeper is already assigned.";
      if (s.cash < stewardPrice)
        return "Hire the stockkeeper for $" + stewardPrice + ".";
      S.ledger(s, -stewardPrice, "Hire yard stockkeeper", "expense");
      infrastructure.steward = true;
      return "Stockkeeper hired. Care visits cost $2 per group.";
    }
    const a = s.animals[key],
      spec = species[key];
    if (verb === "stockAnimal") {
      if (a.count >= 4) return "This enterprise has four groups.";
      if (occupied(s, yard) >= capacity(s, yard))
        return "Extend this yard for more stock.";
      if (s.cash < spec.price)
        return "Stocking this group costs $" + spec.price + ".";
      S.ledger(s, -spec.price, spec.name + " group", "capital");
      // Keep the completed work of the existing herd when the next group joins.
      a.progress = (a.progress * a.count) / (a.count + 1);
      a.count++;
      return spec.headsPerGroup + " " + spec.unitLabel + " added to the yard.";
    }
    if (!a.count) return "Stock this enterprise first.";
    if (verb === "feed") return fill(s, key, S);
    if (verb === "collect") return collect(s, key, S);
    if (verb === "care") {
      a.care = 100;
      return spec.careLabel + " completed.";
    }
    if (verb === "ration") {
      if (!yardDiets[yard].includes(value))
        return "Choose an available ration.";
      a.ration = value;
      return diets[value].name + " selected for the next fill.";
    }
    if (
      (value === "feed" && s.levels[yard] >= 3) ||
      (value === "collect" && s.levels[yard] >= 2)
    ) {
      const k = value === "feed" ? "automaticFeed" : "automaticCollect";
      a[k] = !a[k];
      return (
        "Automatic " +
        (value === "feed" ? "feeding" : "collection") +
        (a[k] ? " enabled." : " paused.")
      );
    }
    return "Upgrade this yard to unlock automation.";
  }
  function tick(s, dt, S) {
    for (const [key, spec] of Object.entries(species)) {
      if (!s.crew.built[spec.yard]) continue;
      const a = s.animals[key];
      if (!a.count) continue;
      const tier = s.levels[spec.yard];
      if (tier === 3 && a.automaticFeed && a.feed <= Math.max(2, a.count - 1))
        fill(s, key, S);
      if (
        s.husbandry.yards[spec.yard].steward &&
        a.care <= 65 &&
        s.cash >= 2 * a.count
      ) {
        S.ledger(s, -2 * a.count, spec.name + " care visit", "expense");
        a.care = 100;
      }
      const qty = yieldPerCycle(a, spec);
      if (a.feed >= a.count && a.ready < Math.max(18, 3 * qty)) {
        a.progress += dt / cycleSeconds(s, spec, a);
        if (a.progress >= 1) {
          a.progress = 0;
          const consumed = (a.feedBasis * a.count) / a.feed;
          a.feedBasis = Math.max(0, a.feedBasis - consumed);
          a.feed -= a.count;
          if (!a.feed) a.feedQuality = 1;
          K.produce(s, "farm", spec.item, qty, consumed);
          a.ready += qty;
          a.care = Math.max(25, a.care - spec.careLoss);
          s.wear[spec.yard] = Math.max(35, s.wear[spec.yard] - 1 - a.count);
          S.orders.source(s, "production", spec.item, qty, {
            facility: spec.yard,
          });
        }
      }
    }
    // Collections and pickups each rotate independently. A busy primary herd
    // cannot take every newly freed crate while another species has goods ready.
    for (const yard of Object.keys(yards)) {
      if (!s.crew.built[yard] || s.levels[yard] < 2) continue;
      const state = s.husbandry.yards[yard];
      for (const key of yardOrder(yard, state.nextCollection)) {
        const a = s.animals[key];
        if (!a.ready || !a.automaticCollect) continue;
        if (S.total(s.queued[yard]) >= 48) break;
        collect(s, key, S);
        state.nextCollection =
          (yards[yard].indexOf(key) + 1) % yards[yard].length;
      }
    }
  }
  function view(s, yard) {
    const built = !!s.crew.built[yard],
      level = s.levels[yard],
      infra = s.husbandry.yards[yard];
    const used = built ? occupied(s, yard) : 0,
      cap = capacity(s, yard);
    const rows = yards[yard].map((key) => {
      const a = s.animals[key],
        spec = species[key],
        count = built ? a.count : 0;
      const headroom = built ? Math.min(4 - a.count, cap - used) : 0;
      const plan = feedPlan(s, a),
        qty = count * spec.batch;
      const maxReady = Math.max(18, 3 * qty),
        room = 48 - root.FarmSim.total(s.queued[yard]);
      const status = !built
        ? "Yard unbuilt"
        : !count
          ? "Unstocked"
          : a.ready >= maxReady
            ? "Awaiting collection"
            : a.feed < a.count
              ? "Needs feed"
              : a.care <= 65
                ? "Needs care"
                : "Producing";
      return {
        ...spec,
        key,
        count,
        heads: count * spec.headsPerGroup,
        headroom,
        ration: a.ration,
        rations: yardDiets[yard].map((id) => diets[id]),
        feed: a.feed,
        feedMax: trough(a),
        feedPerCycle: a.count,
        feedCost: plan.cost,
        feedLabel: plan.label,
        canFeed: count > 0 && plan.can,
        feedQuality: a.feedQuality,
        care: a.care,
        canCare: count > 0 && a.care < 100,
        progress: a.progress,
        ready: a.ready,
        yield: qty,
        cycleSeconds: cycleSeconds(s, spec, a),
        status,
        autoFeed: level >= 3 && a.automaticFeed,
        autoCollect: level >= 2 && a.automaticCollect,
        autoCare: infra.steward,
        canCollect: count > 0 && a.ready > 0 && room > 0,
        canStock: headroom > 0 && s.cash >= spec.price,
      };
    });
    return {
      yard,
      built,
      level,
      capacity: cap,
      occupied: used,
      expansions: infra.expansions,
      expansionPrice: expansionPrice(s, yard),
      steward: infra.steward,
      stewardPrice,
      species: rows,
    };
  }
  function verify(s) {
    const h = s.husbandry;
    if (
      !h ||
      h.version !== 1 ||
      !h.yards ||
      !s.animals ||
      Object.keys(s.animals).length !== Object.keys(species).length
    )
      return false;
    const integer = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
    const num = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi;
    for (const [key, spec] of Object.entries(species)) {
      const a = s.animals[key];
      if (
        !a ||
        !integer(a.count, key === spec.yard ? 1 : 0, 4) ||
        !integer(a.feed, 0, trough(a)) ||
        !integer(a.ready, 0, 64) ||
        !num(a.progress, 0, 1) ||
        !num(a.care, 0, 100) ||
        !num(a.feedBasis, 0, Number.MAX_SAFE_INTEGER) ||
        !num(a.feedQuality, 0.92, 1.31) ||
        !yardDiets[spec.yard].includes(a.ration) ||
        typeof a.automaticCollect !== "boolean" ||
        typeof a.automaticFeed !== "boolean" ||
        (!a.count && (a.feed || a.progress || a.ready || a.feedBasis))
      )
        return false;
    }
    for (const yard of Object.keys(yards)) {
      const i = h.yards[yard];
      if (
        !i ||
        !integer(i.expansions, 0, 2) ||
        !integer(i.nextPickup, 0, yards[yard].length - 1) ||
        !integer(i.nextCollection, 0, yards[yard].length - 1) ||
        typeof i.steward !== "boolean" ||
        occupied(s, yard) > capacity(s, yard)
      )
        return false;
    }
    return true;
  }
  const api = {
    species,
    yards,
    diets,
    fresh,
    freshAnimals,
    pickup,
    migrate,
    tick,
    view,
    action,
    verify,
  };
  root.FarmHusbandry = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
