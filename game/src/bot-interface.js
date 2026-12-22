// Bot interface: a bot is { id, name, blurb, bid(state, random) }.
// bid(state, random) returns one hidden integer bid, or null to pass.
// state = { botId, leg, seat, orderIndex, ordersLeft, size, ceiling,
//           costPerUnit, cost, capacityLeft, startCapacity, scoreSoFar }
// random is a seeded function in [0,1): use it, never Math.random(),
// or your duel will not replay. A bid only counts when it is above
// cost, not above the ceiling, and capacityLeft covers the size.
export function defineBot(id, name, blurb, bid) {
  return Object.freeze({ id, name, blurb, bid });
}

function clampBid(state, wanted) {
  if (state.capacityLeft < state.size) return null;
  const bid = Math.round(wanted);
  if (bid <= state.cost || bid > state.ceiling) return null;
  return bid;
}

function marginBid(state, share) {
  return clampBid(state, state.cost + Math.max(1, Math.ceil((state.ceiling - state.cost) * share)));
}

export const sprintBot = defineBot("sprint", "Sprint", "Bids cost+1: wins volume, tiny profit, burns capacity fast.",
  (state) => clampBid(state, state.cost + 1));

export const margeBot = defineBot("marge", "Marge", "Bids for margin: keeps about 65% of the ceiling headroom.",
  (state) => marginBid(state, 0.65));

export const taktikBot = defineBot("taktik", "Taktik", "Adapts to capacity left vs orders left; spends hard at the end.",
  (state) => {
    if (state.capacityLeft < state.size) return null;
    const capacityPerOrder = state.capacityLeft / state.ordersLeft;
    const scarce = capacityPerOrder < 0.8;
    const endgame = state.ordersLeft <= 5;
    if (endgame && state.capacityLeft >= state.size) return clampBid(state, state.cost + 1);
    if (scarce && state.ceiling - state.cost < state.size * 2) return null; // save units for richer orders
    const share = scarce ? 0.55 : capacityPerOrder > 1.6 ? 0.22 : 0.4;
    return marginBid(state, share);
  });

export const zufallFixBot = defineBot("zufall-fix", "Zufall-fix", "Seeded pseudo-random bids: same seed, same bids, every replay.",
  (state, random) => {
    if (state.capacityLeft < state.size || state.ceiling <= state.cost) return null;
    if (random() < 0.15) return null;
    const span = state.ceiling - state.cost;
    return clampBid(state, state.cost + 1 + Math.floor(random() * span));
  });

export const sniperBot = defineBot("sniper", "Sniper", "Only fires on rich orders, then bids to actually win them.",
  (state) => {
    const headroomPerUnit = (state.ceiling - state.cost) / state.size;
    if (headroomPerUnit < 2.2 && state.ordersLeft > 6) return null;
    return marginBid(state, 0.3);
  });

export const guardianBot = defineBot("guardian", "Guardian", "Guards capacity early, dumps it on the last orders.",
  (state) => {
    if (state.ordersLeft <= 7) return clampBid(state, state.cost + 1);
    if (state.capacityLeft <= 10) return marginBid(state, 0.7);
    return marginBid(state, 0.5);
  });

export const BUILTIN_BOTS = [sprintBot, margeBot, taktikBot, zufallFixBot, sniperBot, guardianBot];

export function botById(id) {
  return BUILTIN_BOTS.find((bot) => bot.id === id) || BUILTIN_BOTS[0];
}

// Versioned bots for the comparison screen: same family, two generations.
export const taktikV1Bot = defineBot("taktik-v1", "Taktik v1", "First version: fixed 45% margin, no endgame.",
  (state) => marginBid(state, 0.45));

export const taktikV2Bot = defineBot("taktik-v2", "Taktik v2", "Scarcity-aware margin, skips thin orders, endgame spend-down.",
  (state) => taktikBot.bid(state, () => 0.5));

export const sprintV1Bot = defineBot("sprint-v1", "Sprint v1", "Cost+1 on everything, even 5-unit orders.",
  (state) => clampBid(state, state.cost + 1));

export const sprintV2Bot = defineBot("sprint-v2", "Sprint v2", "Cost+1, but passes bulky low-ceiling orders.",
  (state) => (state.size >= 4 && state.ceiling - state.cost <= 3 ? null : clampBid(state, state.cost + 1)));

export const margeV1Bot = defineBot("marge-v1", "Marge v1", "Fixed 75% margin: proud, and often outbid.",
  (state) => marginBid(state, 0.75));

export const margeV2Bot = defineBot("marge-v2", "Marge v2", "Margin eases as orders run out so capacity never strands.",
  (state) => marginBid(state, state.ordersLeft <= 6 ? 0.3 : state.ordersLeft <= 14 ? 0.5 : 0.65));

export const VERSIONED_BOTS = [taktikV1Bot, taktikV2Bot, sprintV1Bot, sprintV2Bot, margeV1Bot, margeV2Bot];

export function versionedBotById(id) {
  return VERSIONED_BOTS.find((bot) => bot.id === id) || VERSIONED_BOTS[0];
}
