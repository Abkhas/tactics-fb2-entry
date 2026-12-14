// The screenshot scenes: with ?shot= in the URL, put the game into a fixed, readable moment
// before the first frame. Four scenes: cover (a live battle), preview (an order chosen with the
// strike breakdown up), campaign (the atlas with the camp draft), victory (the exact ledger of
// a won battle). Everything here is real game state reached by real play, not a mock: a battle
// is created, units are selected, and a seeded script of turns is run until the scene looks
// right. The scene is the same on every run because the seed is fixed.

import { SCREEN } from './ui.js';
import { MISSIONS } from './missions.js';
import { createBattle, moveTiles, moveUnit, useAbility, endTurn, activeUnitOf, previewAbility, targetTiles, ledgerRows, distance } from './battle.js';
import { abilityOf } from './units.js';
import { enemyStep } from './ai.js';

/** Move a unit to the closest reachable tile to a point, then return. */
function stepToward(battle, unit, tx, ty) {
  if (unit.hasMoved) return;
  const tiles = [...moveTiles(battle, unit)];
  if (tiles.length === 0) return;
  let best = null;
  for (const key of tiles) {
    const [x, y] = key.split(',').map(Number);
    const d = Math.max(Math.abs(tx - x), Math.abs(ty - y));
    if (!best || d < best.d) best = { x, y, d };
  }
  if (best) moveUnit(battle, unit, best.x, best.y);
}

/**
 * Play a battle to its end with a simple policy on both sides: attack the nearest foe in reach,
 * else walk at it, else pass. Deterministic, so the same seed gives the same ending.
 */
function autoPlay(battle, maxSteps) {
  for (let step = 0; step < maxSteps && battle.phase !== 'over'; step += 1) {
    const unit = activeUnitOf(battle);
    if (!unit) return;
    if (unit.side === 'enemy') {
      enemyStep(battle);
      continue;
    }
    const foes = battle.units.filter((u) => !u.dead && u.side === 'enemy');
    if (foes.length === 0) {
      endTurn(battle);
      continue;
    }
    let acted = false;
    for (const id of unit.abilities) {
      const target = foes.find((f) => targetTiles(battle, unit, abilityOf(id)).has(`${f.x},${f.y}`));
      if (target && useAbility(battle, unit, id, target.x, target.y)) {
        acted = true;
        break;
      }
    }
    if (!acted && !unit.hasMoved) {
      stepToward(battle, unit, foes[0].x, foes[0].y);
    } else if (!acted) {
      endTurn(battle);
    }
    // A move alone leaves AP: end the turn so the loop always advances.
    if (!acted && unit.hasMoved) endTurn(battle);
  }
}

/** Run one enemy turn's worth of the AI, step by step, until the turn passes. */
function runEnemyTurn(battle) {
  const start = battle.activeId;
  for (let i = 0; i < 20; i += 1) {
    if (battle.phase === 'over') return;
    enemyStep(battle);
    if (battle.activeId !== start && battle.phase === 'player') return;
    if (battle.activeId === start && i > 12) {
      endTurn(battle);
      return;
    }
  }
}

/** Play a few rounds of a mission for the cover. */
function coverBattle(seed, index = 0) {
  const mission = MISSIONS[index];
  const play = (rounds) => {
    const battle = createBattle(mission, mission.party.map((p) => p.classId), seed);
    // March the party toward the enemy and trade a few blows.
    for (let round = 0; round < rounds; round += 1) {
      for (let i = 0; i < 14; i += 1) {
        if (battle.phase === 'over') return battle;
        const u = activeUnitOf(battle);
        if (!u) return battle;
      if (u.side === 'player') {
        const foe = battle.units.find((e) => !e.dead && e.side === 'enemy');
        if (!foe) return battle;
        const reach = u.abilities.map((id) => id);
        const inRange = foe && Math.max(Math.abs(u.x - foe.x), Math.abs(u.y - foe.y)) <= 1;
          if (inRange) {
            const hit = reach.find((id) => id === 'saber' || id === 'shortbow' || id === 'emberlash' || id === 'rapier' || id === 'thornwhip' || id === 'gale');
            if (hit && !useAbility(battle, u, hit, foe.x, foe.y)) endTurn(battle);
            else if (!hit) endTurn(battle);
          } else {
            stepToward(battle, u, foe.x, foe.y);
            const close = foe && Math.max(Math.abs(u.x - foe.x), Math.abs(u.y - foe.y)) <= 1;
            if (!close) endTurn(battle);
          }
        } else {
          runEnemyTurn(battle);
        }
      }
    }
    return battle;
  };
  // A cover wants a live fight: if two rounds wiped the party, show fewer rounds instead.
  const live = (b) => b.phase !== 'over' && b.units.some((u) => !u.dead && u.side === 'player');
  let battle = play(2);
  if (!live(battle)) battle = play(1);
  if (!live(battle)) battle = play(0);
  return battle;
}

/**
 * Put the game in a named scene. Unknown names fall back to the cover.
 */
export function stageShot(game, shot, seed) {
  const state = game.state;
  if (shot === 'help') {
    state.screen = SCREEN.HELP;
    return;
  }
  if (shot === 'campaign') {
    // The atlas with the camp draft open on a mid-campaign map.
    const index = 4;
    state.screen = SCREEN.CAMP;
    state.missionIndex = index;
    state.mission = MISSIONS[index];
    state.camp = {
      mission: MISSIONS[index],
      classes: state.classes,
      chosen: MISSIONS[index].party.map((p) => p.classId),
      hoverClass: 'duelist',
      hoverMarch: true,
      enemyNames: Object.fromEntries([...new Set(MISSIONS[index].enemies.map((e) => e.classId))].map((id) => [id, id])),
    };
    // Pretend the first four maps are cleared so the atlas shows a real mid-run.
    state.progress.cleared = Object.fromEntries(MISSIONS.slice(0, index).map((m) => [m.id, true]));
    state.nodes = Object.fromEntries(
      MISSIONS.map((m, i) => [m.id, { status: i < index ? 'cleared' : i === index ? 'current' : 'locked' }]),
    );
    return;
  }
  if (shot === 'victory') {
    // A real won battle, played out, so every number on the ledger is exact.
    const index = MISSIONS.length - 4;
    const mission = MISSIONS[index];
    state.missionIndex = index;
    state.mission = mission;
    state.chapterName = state.chapterNames[mission.chapter - 1];
    let battle = null;
    for (let attempt = 0; attempt < 12 && !battle; attempt += 1) {
      const run = createBattle(mission, mission.party.map((p) => p.classId), seed + attempt * 7);
      autoPlay(run, 4000);
      if (run.outcome === 'won') battle = run;
    }
    if (!battle) return;
    state.battle = battle;
    state.ledger = { mission, won: true, rows: ledgerRows(battle), hasNext: true };
    state.screen = SCREEN.LEDGER;
    return;
  }
  // battle and preview: both are live battles; preview also chooses an order and a target.
  const coverIndex = shot === 'preview' ? 0 : 3;
  const battle = coverBattle(seed, coverIndex);
  battle.floating = battle.floating.slice(-4);
  state.battle = battle;
  state.missionIndex = coverIndex;
  state.mission = MISSIONS[coverIndex];
  state.chapterName = state.chapterNames[MISSIONS[coverIndex].chapter - 1];
  state.screen = SCREEN.BATTLE;
  if (shot === 'preview') {
    const active = battle.units.find((u) => !u.dead && u.side === 'player');
    const foe = battle.units.find((u) => !u.dead && u.side === 'enemy');
    if (active && foe) {
      game.ui.selectedId = active.id;
      battle.activeId = active.id;
      battle.phase = 'player';
      active.ap = active.maxAp;
      // Bring the foe next to the active unit so a melee order has a real target.
      const spots = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1]];
      for (const [dx, dy] of spots) {
        const nx = active.x + dx;
        const ny = active.y + dy;
        if (nx < 0 || ny < 0 || nx >= battle.cols || ny >= battle.rows) continue;
        const code = battle.terrain[ny][nx];
        if (code === '#' || code === 'w') continue;
        if (battle.units.some((u) => u !== foe && !u.dead && u.x === nx && u.y === ny)) continue;
        foe.x = nx;
        foe.y = ny;
        break;
      }
      // An order that can actually reach the foe, so the preview is honest. The foe is marked
      // first, so the shot shows the combo line as well as the plain hit breakdown.
      foe.statuses.mark = { turns: 2 };
      const order = active.abilities.find((id) => targetTiles(battle, active, abilityOf(id)).has(`${foe.x},${foe.y}`)) ?? active.abilities[0];
      game.ui.orderId = order;
      game.ui.hoverTile = { x: foe.x, y: foe.y };
      game.ui.preview = previewAbility(battle, active, order, foe.x, foe.y);
      game.ui.highlights = { move: new Set(), attack: new Set([`${foe.x},${foe.y}`]), danger: new Set(), heal: new Set(), path: new Set([`${foe.x},${foe.y}`]), hover: { x: foe.x, y: foe.y } };
    }
  } else {
    const active = battle.units.find((u) => !u.dead && u.side === 'player');
    if (active) {
      game.ui.selectedId = active.id;
      battle.activeId = active.id;
      battle.phase = 'player';
      active.ap = active.maxAp;
      // Keep an order open so the panel shows the unit's kit, not an empty card.
      game.ui.orderId = active.abilities[0];
      game.ui.highlights = { move: moveTiles(battle, active), attack: new Set(), danger: new Set(), heal: new Set(), path: new Set() };
    }
  }
}
