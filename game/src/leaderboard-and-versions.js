// Leaderboard (round-robin, both seat orders) and version comparison
// (two bot versions vs the same three opponents on the same seeds).
import { runDuel } from "./duel-engine.js";

export function runRoundRobinLeaderboard(bots, seeds) {
  const table = new Map(bots.map((bot) => [bot.id, {
    id: bot.id, name: bot.name, played: 0, wins: 0, draws: 0, losses: 0,
    leaguePoints: 0, totalScore: 0, averageScore: 0,
  }]));
  const duels = [];
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (const seed of seeds) {
        // runDuel already plays both seat orders (leg 2 swaps seats).
        const log = runDuel(seed, bots[i], bots[j]);
        duels.push(log);
        const a = table.get(bots[i].id);
        const b = table.get(bots[j].id);
        a.played++; b.played++;
        a.totalScore += log.totals[bots[i].id];
        b.totalScore += log.totals[bots[j].id];
        if (log.winnerId === null) {
          a.draws++; b.draws++; a.leaguePoints += 1; b.leaguePoints += 1;
        } else if (log.winnerId === bots[i].id) {
          a.wins++; b.losses++; a.leaguePoints += 3;
        } else {
          b.wins++; a.losses++; b.leaguePoints += 3;
        }
      }
    }
  }
  const rows = [...table.values()];
  for (const row of rows) row.averageScore = row.played ? row.totalScore / row.played : 0;
  rows.sort((x, y) => y.leaguePoints - x.leaguePoints || y.averageScore - x.averageScore || x.name.localeCompare(y.name));
  return { rows, duels, seeds: [...seeds] };
}

function changedOrdersBetween(logX, logY, versionX, versionY) {
  const changed = [];
  for (let leg = 0; leg < 2; leg++) {
    for (let i = 0; i < logX.legs[leg].entries.length; i++) {
      const ex = logX.legs[leg].entries[i];
      const ey = logY.legs[leg].entries[i];
      const outcomeX = ex.winnerId === versionX.id ? "won +" + ex.profit : ex.winnerId ? "lost" : "nobody";
      const outcomeY = ey.winnerId === versionY.id ? "won +" + ey.profit : ey.winnerId ? "lost" : "nobody";
      if (outcomeX !== outcomeY) {
        changed.push({
          seed: logX.seed, leg: leg + 1, orderIndex: ex.orderIndex,
          size: ex.size, ceiling: ex.ceiling, outcomeX, outcomeY,
        });
      }
    }
  }
  return changed;
}

export function compareBotVersions(versionX, versionY, opponents, seeds) {
  const perOpponent = [];
  const changedOrders = [];
  let totalX = 0, totalY = 0, winsX = 0, winsY = 0, draws = 0;
  for (const opponent of opponents) {
    let scoreX = 0, scoreY = 0, oppX = 0, oppY = 0;
    for (const seed of seeds) {
      const logX = runDuel(seed, versionX, opponent);
      const logY = runDuel(seed, versionY, opponent);
      scoreX += logX.totals[versionX.id];
      scoreY += logY.totals[versionY.id];
      oppX += logX.totals[opponent.id];
      oppY += logY.totals[opponent.id];
      if (logX.winnerId === versionX.id) winsX++; else if (logX.winnerId === null) draws++;
      if (logY.winnerId === versionY.id) winsY++; else if (logY.winnerId === null) draws++;
      changedOrders.push(...changedOrdersBetween(logX, logY, versionX, versionY)
        .map((row) => ({ ...row, opponent: opponent.name })));
    }
    totalX += scoreX; totalY += scoreY;
    perOpponent.push({ opponent: opponent.name, scoreX, scoreY, oppX, oppY, diff: scoreY - scoreX });
  }
  return {
    versionX: versionX.name, versionY: versionY.name,
    opponents: opponents.map((o) => o.name), seeds: [...seeds],
    perOpponent, totalX, totalY, difference: totalY - totalX,
    winsX, winsY, draws, changedOrders,
  };
}
