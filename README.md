# tactics-fb2-entry

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Abkhas/tactics-fb2-entry/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Abkhas/tactics-fb2-entry/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Emberwatch Tactics**: an original turn-based tactics game in the browser, entry for make.fun's
best turn-based tactics game bounty. Play an Emberwatch party (Warden, Ranger, Emberwright) on a
14x9 grid across a four-mission campaign against five enemy archetypes (Raider, Archer, Brute,
Ranger, Hexer). Initiative turn order, terrain with cover and height, a hit-chance ledger with
damage and counter previews, and abilities from burn and mark to rally, guard and shove.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

To hand it in: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` writes the dossier to `out/`.

## Controls

Click a tile to move (the reachable tiles and the path light up). `1`-`3` pick an ability, or click
its row in the panel; click a lit target to use it. `T` ends the turn, `Esc` deselects, `Space`
confirms the mission intro and the result screens.

## Screenshots

`screenshots/` holds four renders of the game's own code (title, a battle with the movement range,
the target-preview ledger, and a late-campaign frame); `shots.json` lists the `?shot=` URL of each.

## Layout

- `game/` - the game: `index.html` and plain ES modules in `game/src/` (no library, no network)
- `main.ts` - hands in `game/` and `screenshots/`, and writes `dossier.json` with `vendor/makefun-game.ts`
- `serve.ts` - a local static server for `game/`
- `screenshots/`, `shots.json` - the four screenshots and the scene URLs that produce them

Licensed under the MIT License (see `LICENSE`).

---

<sub>Entered on [make.fun](https://make.fun/?ref=&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
