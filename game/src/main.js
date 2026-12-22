// BotArena UI: arena (live duel), replay, leaderboard, version comparison, developer page.
// Every screen is driven by the real engine in duel-engine.js — no hard-coded results.
import { runDuel, exportDuelLogJson, importDuelLogJson, replayMatchesSeed } from "./duel-engine.js";
import { BUILTIN_BOTS, VERSIONED_BOTS, botById, versionedBotById } from "./bot-interface.js";
import { runRoundRobinLeaderboard, compareBotVersions } from "./leaderboard-and-versions.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

let log = null;          // current duel log (both legs)
let step = 0;            // 0..59 across leg 1 then leg 2
let timer = null;

function fillSelect(select, bots, chosen) {
  select.innerHTML = bots.map((b) =>
    `<option value="${b.id}"${b.id === chosen ? " selected" : ""}>${b.name}</option>`).join("");
}

function flatEntries() {
  return [...log.legs[0].entries, ...log.legs[1].entries];
}

function botMeta(id) {
  return BUILTIN_BOTS.find((b) => b.id === id) || VERSIONED_BOTS.find((b) => b.id === id)
    || { name: id, blurb: "Imported from a duel log." };
}

function runningTotals(upto) {
  const totals = { [log.botA.id]: 0, [log.botB.id]: 0 };
  flatEntries().slice(0, upto + 1).forEach((e) => {
    if (e.winnerId) totals[e.winnerId] += e.profit;
  });
  return totals;
}

function capacityBar(left) {
  let cells = "";
  for (let i = 0; i < 24; i++) cells += `<i class="${i < left ? "" : "spent"}"></i>`;
  return `<div class="capbar">${cells}</div>`;
}

function stageHtml(entry, upto) {
  const totals = runningTotals(upto);
  const panelList = entry.bids.map((bid, seat) => {
    const meta = botMeta(bid.botId);
    const won = entry.winnerSeat === seat + 1;
    const bidHtml = bid.bid === null
      ? `<div class="bid pass">PASS</div>`
      : `<div class="bid${bid.valid ? "" : " invalid"}">${bid.bid}</div>`;
    return `<div class="bot-panel seat${seat + 1}${won ? " winner" : ""}">
      <div class="seat-tag">Seat ${seat + 1}${seat === 0 ? " · tie priority" : ""}</div>
      <div class="bot-name">${bid.name}</div>
      <div class="bot-blurb">${meta.blurb}</div>
      <div class="bid-label">sealed bid</div>${bidHtml}
      <div>${won ? `<span class="profit">WINS · +${entry.profit} profit</span>`
        : `<span class="profit none">${bid.valid ? "outbid" : bid.reason}</span>`}</div>
      ${capacityBar(entry.capacityAfter[seat])}
      <div class="cap-label">capacity left ${entry.capacityAfter[seat]} / 24</div>
      <div class="score">${totals[bid.botId]}</div>
      <div class="score-label">running score (both legs)</div>
    </div>`;
  });
  const order = `<div class="order-card">
      <div class="order-title">ORDER ${entry.orderIndex}/30 · <span class="leg">LEG ${entry.leg}${entry.leg === 2 ? " · seats swapped" : ""}</span></div>
      <div class="size-blocks">${"▦".repeat(entry.size)}</div>
      <div class="order-facts">
        <div class="fact"><b>${entry.size}</b><span>units</span></div>
        <div class="fact"><b>${entry.ceiling}</b><span>ceiling</span></div>
        <div class="fact"><b>${entry.cost}</b><span>cost 3×${entry.size}</span></div>
      </div>
      <div class="why"><b>Why:</b> ${entry.explanation}</div>
      <div class="duel-total">${log.botA.name} ${totals[log.botA.id]} — ${totals[log.botB.id]} ${log.botB.name}
        ${upto === 59 ? `· final: <b>${log.winnerName}${log.winnerId ? " wins" : ""}</b>` : ""}</div>
    </div>`;
  return `<div class="stage">${panelList[0]}${order}${panelList[1]}</div>`;
}

function renderArena() {
  const entries = flatEntries();
  $("arena-seed").textContent = log.seed;
  $("arena-hash").textContent = log.hash;
  $("arena-stage").innerHTML = stageHtml(entries[step], step);
  $("arena-history").innerHTML = entries.map((e, i) =>
    `<i class="${e.winnerSeat === 1 ? "s1" : e.winnerSeat === 2 ? "s2" : "none"}${i === step ? " now" : ""}"
      title="Leg ${e.leg} order ${e.orderIndex}: ${e.winnerName}">${e.orderIndex}</i>`).join("");
}

function renderReplay() {
  const entries = flatEntries();
  $("replay-seed").textContent = log.seed;
  $("replay-hash").textContent = log.hash;
  $("replay-scrub").value = step;
  $("replay-stage").innerHTML = stageHtml(entries[step], step);
}

function renderAll() { renderArena(); renderReplay(); }

function newDuel() {
  stopPlay();
  log = runDuel($("seed").value, botById($("bot-a").value), botById($("bot-b").value));
  step = 0;
  $("replay-verdict").textContent = "";
  renderAll();
}

function move(delta) {
  step = Math.min(59, Math.max(0, step + delta));
  renderAll();
}

function stopPlay() {
  if (timer) clearInterval(timer);
  timer = null;
  $("play").textContent = "▶ Play";
}

function togglePlay() {
  if (timer) { stopPlay(); return; }
  if (step >= 59) step = 0;
  $("play").textContent = "⏸ Pause";
  timer = setInterval(() => {
    if (step >= 59) { stopPlay(); return; }
    move(1);
  }, Number($("speed").value));
}

function renderLeaderboard() {
  const seeds = Array.from({ length: 20 }, (_, i) => "league-" + (i + 1));
  const { rows, duels } = runRoundRobinLeaderboard(BUILTIN_BOTS, seeds);
  $("league-note").textContent =
    `${BUILTIN_BOTS.length} bots · every pair on ${seeds.length} seeds · each duel = 30 orders × 2 legs (seats swapped) · ${duels.length} duels`;
  const top = rows[0].leaguePoints || 1;
  $("league-table").innerHTML = `<table><tr><th>#</th><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th>
    <th>League pts (3/1/0)</th><th>Avg score / duel</th></tr>` +
    rows.map((r, i) => `<tr class="${i === 0 ? "first" : ""}">
      <td class="rank">${i + 1}</td><td><b>${r.name}</b><div class="ptsbar"><i style="width:${Math.round(r.leaguePoints / top * 100)}%"></i></div></td>
      <td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td>
      <td><b>${r.leaguePoints}</b></td><td>${r.averageScore.toFixed(1)}</td></tr>`).join("") + "</table>";
}

function renderVersions() {
  const x = versionedBotById($("version-x").value);
  const y = versionedBotById($("version-y").value);
  const opponents = [botById("sprint"), botById("marge"), botById("sniper")];
  const seeds = Array.from({ length: 12 }, (_, i) => "versus-" + (i + 1));
  const cmp = compareBotVersions(x, y, opponents, seeds);
  const sign = cmp.difference > 0 ? "+" : "";
  $("version-result").innerHTML = `
    <div class="card" style="text-align:center;margin-bottom:12px">
      <div class="sub">${cmp.versionY} vs ${cmp.versionX} — total score over ${seeds.length} seeds × 3 opponents</div>
      <div class="diff-big ${cmp.difference >= 0 ? "pos" : "neg"}">${sign}${cmp.difference} points</div>
      <div class="sub">${cmp.versionX}: <b>${cmp.totalX}</b> (${cmp.winsX} duel wins) ·
        ${cmp.versionY}: <b>${cmp.totalY}</b> (${cmp.winsY} duel wins) · ${cmp.draws} draws ·
        ${cmp.changedOrders.length} orders changed outcome</div>
    </div>
    <table><tr><th>Opponent (same seeds)</th><th>${cmp.versionX}</th><th>${cmp.versionY}</th><th>Difference</th></tr>
    ${cmp.perOpponent.map((r) => `<tr><td><b>${r.opponent}</b></td><td>${r.scoreX}</td><td>${r.scoreY}</td>
      <td><b>${r.diff > 0 ? "+" : ""}${r.diff}</b></td></tr>`).join("")}</table>
    <h2>Orders where the result changed (${cmp.changedOrders.length})</h2>
    <div class="changed"><table><tr><th>Seed</th><th>Opponent</th><th>Leg</th><th>Order</th><th>Size</th><th>Ceiling</th>
      <th>${cmp.versionX}</th><th>${cmp.versionY}</th></tr>
    ${cmp.changedOrders.slice(0, 60).map((r) => `<tr><td>${r.seed}</td><td>${r.opponent}</td><td>${r.leg}</td>
      <td>${r.orderIndex}</td><td>${r.size}</td><td>${r.ceiling}</td><td>${r.outcomeX}</td><td>${r.outcomeY}</td></tr>`).join("")}
    </table></div>`;
}

function downloadLog() {
  const blob = new Blob([exportDuelLogJson(log)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `botarena-${log.seed}-${log.hash}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function adoptImportedLog(text, verdictEl) {
  try {
    log = importDuelLogJson(text);
    step = 0;
    verdictEl.textContent = `✓ imported, hash ${log.hash} verified — replaying ${log.botA.name} vs ${log.botB.name}`;
    verdictEl.classList.remove("bad");
    renderAll();
    showScreen("replay");
  } catch (err) {
    verdictEl.textContent = "✗ " + err.message;
    verdictEl.classList.add("bad");
  }
}

function showScreen(name) {
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.screen === name));
  document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === "screen-" + name));
}

function init() {
  fillSelect($("bot-a"), BUILTIN_BOTS, params.get("a") || "taktik");
  fillSelect($("bot-b"), BUILTIN_BOTS, params.get("b") || "marge");
  fillSelect($("version-x"), VERSIONED_BOTS, "taktik-v1");
  fillSelect($("version-y"), VERSIONED_BOTS, "taktik-v2");
  if (params.get("seed")) $("seed").value = params.get("seed");
  document.querySelectorAll(".tab").forEach((t) =>
    t.addEventListener("click", () => showScreen(t.dataset.screen)));
  $("new-duel").addEventListener("click", newDuel);
  $("bot-a").addEventListener("change", newDuel);
  $("bot-b").addEventListener("change", newDuel);
  $("step-forward").addEventListener("click", () => move(1));
  $("step-back").addEventListener("click", () => move(-1));
  $("reset").addEventListener("click", () => { stopPlay(); step = 0; renderAll(); });
  $("play").addEventListener("click", togglePlay);
  $("replay-next").addEventListener("click", () => move(1));
  $("replay-prev").addEventListener("click", () => move(-1));
  $("replay-scrub").addEventListener("input", (e) => { step = Number(e.target.value); renderAll(); });
  $("replay-verify").addEventListener("click", () => {
    const a = botById(log.botA.id), b = botById(log.botB.id);
    const ok = replayMatchesSeed(log, a, b);
    $("replay-verdict").textContent = ok
      ? `✓ re-ran seed ${log.seed}: identical log, hash ${log.hash}`
      : "✗ replay differs (imported log from other bots?)";
    $("replay-verdict").classList.toggle("bad", !ok);
  });
  $("export-log").addEventListener("click", downloadLog);
  $("import-log").addEventListener("change", async (e) => {
    if (e.target.files[0]) adoptImportedLog(await e.target.files[0].text(), $("import-verdict"));
  });
  $("dev-export").addEventListener("click", () => { $("log-json").value = exportDuelLogJson(log); downloadLog(); });
  $("dev-import").addEventListener("click", () => adoptImportedLog($("log-json").value, $("dev-verdict")));
  $("version-x").addEventListener("change", renderVersions);
  $("version-y").addEventListener("change", renderVersions);
  newDuel();
  renderLeaderboard();
  renderVersions();
  // Screenshot / deep-link state: ?screen=replay&step=41&seed=20261222
  const screen = params.get("screen");
  if (screen) showScreen(screen);
  if (params.get("step")) { step = Math.min(59, Math.max(0, Number(params.get("step")))); renderAll(); }
  if (params.get("verify")) $("replay-verify").click();
}

init();
