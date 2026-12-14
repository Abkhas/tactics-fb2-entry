# tactics-fb2-entry

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Abkhas/tactics-fb2-entry/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Abkhas/tactics-fb2-entry/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Emberwatch Tactics**: an original turn-based tactics game in the browser, entry for make.fun's
best turn-based tactics game bounty. Draft a party from 14 classes (56 orders in all) and cross 24
maps in 10 chapters, one boss at the end of each, on a bright isometric 14x9 board. Initiative turn
order, terrain that blocks and slows, a hit-chance breakdown with damage and kill odds on every
order, priced orders, a turn rail, boss telegraphs, and a victory ledger that counts the battle's
exact numbers.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

To hand it in: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` writes the dossier to `out/`.

## Controls

Click a tile to move (the reachable tiles light up). `1`-`4` pick an order, or click its row in the
panel; click a lit target to use it. `T` ends the turn, `Esc` cancels or goes back, `M` returns to
the atlas.

## Screenshots

`screenshots/` holds four renders of the game's own code (a battle, the order preview, the campaign
atlas with the camp draft, and the victory ledger); `shots.json` lists the `?shot=` URL of each.

## Layout

- `game/` - the game: `index.html` and plain ES modules in `game/src/` (no library, no network)
- `main.ts` - hands in `game/` and `screenshots/`, and writes `dossier.json` with `vendor/makefun-game.ts`
- `serve.ts` - a local static server for `game/`
- `screenshots/`, `shots.json` - the four screenshots and the scene URLs that produce them

Licensed under the MIT License (see `LICENSE`).

---

<sub>Entered on [make.fun](https://make.fun/?ref=&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
