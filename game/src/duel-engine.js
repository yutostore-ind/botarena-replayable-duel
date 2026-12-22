// BotArena duel engine: 30 sealed-bid delivery orders, played twice with seats swapped.
// Rules (exact): order size 1-5 units, ceiling 8-28 points, each bot starts each leg
// with 24 capacity, cost is 3 points per unit, a valid bid is an integer above cost
// and not above the ceiling from a bot with enough capacity, the lowest valid bid
// wins (equal bids: Seat 1 has fixed priority), the winner spends the capacity and
// earns bid minus cost. No valid bid: the order goes to nobody.
export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = "Seat 1 wins equal bids (fixed)";

export function hashSeedText(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seededRandom(seedText) {
  let state = hashSeedText(String(seedText)) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateOrders(seed) {
  const rand = seededRandom("orders:" + seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(rand() * 5);
    const ceiling = 8 + Math.floor(rand() * 21);
    orders.push({ index: i + 1, size, ceiling, cost: size * COST_PER_UNIT });
  }
  return orders;
}

export function visibleStateForBot(bot, order, leg, seat, capacityLeft, scoreSoFar) {
  // Everything a bot may see: the order, the ceiling, its own capacity.
  // Never the opponent's bid, capacity or score: bids are sealed.
  return Object.freeze({
    botId: bot.id,
    leg,
    seat,
    orderIndex: order.index,
    ordersLeft: ORDERS_PER_DUEL - order.index + 1,
    size: order.size,
    ceiling: order.ceiling,
    costPerUnit: COST_PER_UNIT,
    cost: order.cost,
    capacityLeft,
    startCapacity: START_CAPACITY,
    scoreSoFar,
  });
}

export function judgeBid(rawBid, order, capacityLeft) {
  if (rawBid === null || rawBid === undefined) return { bid: null, valid: false, reason: "passed" };
  if (!Number.isInteger(rawBid)) return { bid: rawBid, valid: false, reason: "not an integer bid" };
  if (capacityLeft < order.size) return { bid: rawBid, valid: false, reason: "not enough capacity left" };
  if (rawBid <= order.cost) return { bid: rawBid, valid: false, reason: "bid not above cost " + order.cost };
  if (rawBid > order.ceiling) return { bid: rawBid, valid: false, reason: "bid above ceiling " + order.ceiling };
  return { bid: rawBid, valid: true, reason: "valid bid" };
}

export function explainOrder(entry) {
  const [a, b] = entry.bids;
  if (!a.valid && !b.valid) {
    return "No valid bid (" + a.name + " " + a.reason + "; " + b.name + " " + b.reason +
      "), so the order goes to nobody and no capacity is spent.";
  }
  if (a.valid && !b.valid) return a.name + " wins unopposed: " + b.name + " " + b.reason + ".";
  if (!a.valid && b.valid) return b.name + " wins unopposed: " + a.name + " " + a.reason + ".";
  if (a.bid === b.bid) {
    return "Equal bids at " + a.bid + ": Seat 1 priority gives the order to " +
      entry.winnerName + " (fixed tie-break, shown before the duel).";
  }
  const low = a.bid < b.bid ? a : b;
  const high = a.bid < b.bid ? b : a;
  return low.name + " bid " + low.bid + " undercuts " + high.name + " at " + high.bid +
    ": lowest valid bid wins, profit " + low.bid + " - cost " + entry.cost + " = " + entry.profit + ".";
}

function playLeg(seed, orders, seat1Bot, seat2Bot, leg) {
  const bots = [seat1Bot, seat2Bot];
  const capacity = [START_CAPACITY, START_CAPACITY];
  const score = [0, 0];
  const randoms = bots.map((bot) => seededRandom(seed + ":leg" + leg + ":" + bot.id));
  const entries = [];
  for (const order of orders) {
    const judged = bots.map((bot, seat) => {
      const state = visibleStateForBot(bot, order, leg, seat + 1, capacity[seat], score[seat]);
      let raw = null;
      try { raw = bot.bid(state, randoms[seat]); } catch { raw = null; }
      return { botId: bot.id, name: bot.name, seat: seat + 1, ...judgeBid(raw, order, capacity[seat]) };
    });
    let winnerSeat = -1;
    if (judged[0].valid && judged[1].valid) winnerSeat = judged[0].bid <= judged[1].bid ? 0 : 1;
    else if (judged[0].valid) winnerSeat = 0;
    else if (judged[1].valid) winnerSeat = 1;
    let profit = 0;
    if (winnerSeat >= 0) {
      profit = judged[winnerSeat].bid - order.cost;
      capacity[winnerSeat] -= order.size;
      score[winnerSeat] += profit;
    }
    const entry = {
      leg,
      orderIndex: order.index,
      size: order.size,
      ceiling: order.ceiling,
      cost: order.cost,
      bids: judged,
      winnerSeat: winnerSeat < 0 ? null : winnerSeat + 1,
      winnerId: winnerSeat < 0 ? null : bots[winnerSeat].id,
      winnerName: winnerSeat < 0 ? "Nobody" : bots[winnerSeat].name,
      profit,
      capacityAfter: [...capacity],
      scoreAfter: [...score],
    };
    entry.explanation = explainOrder(entry);
    entries.push(entry);
  }
  return { leg, seat1Id: seat1Bot.id, seat2Id: seat2Bot.id, entries, legScore: [...score], capacityLeft: [...capacity] };
}

export function runDuel(seed, botA, botB) {
  const cleanSeed = String(seed).trim() || "1";
  const orders = generateOrders(cleanSeed);
  const leg1 = playLeg(cleanSeed, orders, botA, botB, 1);
  const leg2 = playLeg(cleanSeed, orders, botB, botA, 2); // same orders, seats swapped
  const totals = {
    [botA.id]: leg1.legScore[0] + leg2.legScore[1],
    [botB.id]: leg1.legScore[1] + leg2.legScore[0],
  };
  const winnerId = totals[botA.id] === totals[botB.id] ? null
    : totals[botA.id] > totals[botB.id] ? botA.id : botB.id;
  const log = {
    format: "botarena-duel-log/v1",
    seed: cleanSeed,
    botA: { id: botA.id, name: botA.name },
    botB: { id: botB.id, name: botB.name },
    seatPriority: SEAT_PRIORITY,
    startCapacity: START_CAPACITY,
    costPerUnit: COST_PER_UNIT,
    orders,
    legs: [leg1, leg2],
    totals,
    winnerId,
    winnerName: winnerId === null ? "Draw" : winnerId === botA.id ? botA.name : botB.name,
  };
  log.hash = hashDuelLog(log);
  return log;
}

export function canonicalLogText(log) {
  const { hash, ...rest } = log;
  return JSON.stringify(rest);
}

export function hashDuelLog(log) {
  const text = canonicalLogText(log);
  let h1 = 2166136261 >>> 0;
  let h2 = 42424242 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h1 ^= text.charCodeAt(i);
    h1 = Math.imul(h1, 16777619);
    h2 = Math.imul(h2 ^ text.charCodeAt(i), 2654435761);
  }
  return (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
}

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLogJson(text) {
  const log = JSON.parse(text);
  if (log.format !== "botarena-duel-log/v1") throw new Error("Not a botarena-duel-log/v1 file.");
  if (!Array.isArray(log.orders) || log.orders.length !== ORDERS_PER_DUEL) {
    throw new Error("Log must hold exactly 30 orders.");
  }
  if (!Array.isArray(log.legs) || log.legs.length !== 2) throw new Error("Log must hold two legs (seats swapped).");
  const recomputed = hashDuelLog(log);
  if (log.hash !== recomputed) {
    throw new Error("Hash mismatch: file says " + log.hash + ", log recomputes to " + recomputed + ".");
  }
  return log;
}

export function replayMatchesSeed(log, botA, botB) {
  const fresh = runDuel(log.seed, botA, botB);
  return fresh.hash === log.hash;
}
