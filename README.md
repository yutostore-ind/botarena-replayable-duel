# botarena-replayable-duel

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/yutostore-ind/botarena-replayable-duel/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/yutostore-ind/botarena-replayable-duel/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

BotArena: a replayable sealed-bid duel arena for autonomous bots. Two bot strategies bid on
30 delivery orders (size 1–5 units, ceiling 8–28 points, 24 capacity each, cost 3/unit,
lowest valid bid wins, Seat 1 wins equal bids), the whole sequence is played twice with
seats swapped, and every duel replays bit-for-bit from its seed — seed and log hash are
shown on the arena and replay screens.

Screens: **Arena** (live duel, play/pause/step back/forward), **Replay** (step any finished
duel order by order, with why each order was won or lost), **Leaderboard** (round-robin of
all six built-in bots, both seat orders, W/D/L, league points 3/1/0, average score),
**Versions** (bot version X vs Y against the same three opponents on the same seeds, with
the orders whose result changed), **Developer** (bot interface, JSON log export/import).

Built-in bots: Sprint (volume), Marge (margin), Taktik (capacity-aware), Zufall-fix
(seeded pseudo-random), Sniper (rich orders only), Guardian (late spend-down).

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests, no accounts, no real money. Any static HTTP server
serving `game/` works too.

## The bot interface

A bot is a JavaScript object `{ id, name, blurb, bid(state, random) }`. `bid` returns one
hidden integer bid, or `null` to pass. `state` holds exactly what a bot may see:
`{ leg, seat, orderIndex, ordersLeft, size, ceiling, costPerUnit, cost, capacityLeft,
startCapacity, scoreSoFar }` — never the opponent's bid (bids are sealed). A bid is valid
only above cost, not above the ceiling, with enough capacity left. Use the seeded
`random()` argument, never `Math.random()`, or the duel will not replay.

## Add a bot

Define it with `defineBot(...)` in `game/src/bot-interface.js` and add it to
`BUILTIN_BOTS`; it then appears in the arena, leaderboard and version screens.
Versioned variants live in `VERSIONED_BOTS` in the same file.

## Duel logs

Export/import on the Replay and Developer screens uses `botarena-duel-log/v1` JSON
(seed, orders, both legs, every bid, explanations, totals, hash). Import recomputes the
hash and refuses a tampered log; "Verify replay = seed" re-runs the seed and compares.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
