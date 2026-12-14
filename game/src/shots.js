// The screenshot scenes behind ?shot=title|battle|preview|end (with &seed=N): each one sets the
// game up exactly as a short real game would look, plays it forward deterministically, and paints
// the frame, so the screenshots are renders of the game's own code and the same seed always gives
// the same picture. It drives the battle like a player's clicks would.

import { SCREEN } from './render.js';
import { PHASE, abilityTargets, activeUnit, alive, createBattle, endTurn, moveUnit, pathFor, previewAttack, reachableFor, startBattle, useAbility } from './battle.js';
import { planEnemyTurn } from './ai.js';
import { missionAt } from './missions.js';
import { ABILITIES } from './units.js';

/** The game is over when the phase says so. */
function isOver(battle) {
  return battle.phase === PHASE.WON || battle.phase === PHASE.LOST;
}

/** Advance the enemy's turn instantly (no pacing): plan, move, act, pass. Bounded by a step cap. */
function enemyTurn(battle) {
  for (let i = 0; i < 40 && battle.phase === PHASE.ENEMY && !isOver(battle); i += 1) {
    const unit = activeUnit(battle);
    if (unit === null || unit.side !== 'enemy') return;
    const plan = planEnemyTurn(battle, unit);
    if (plan.path !== null && plan.path.length > 1) moveUnit(battle, unit, plan.path);
    if (plan.abilityId !== null) useAbility(battle, unit, plan.abilityId, plan.x, plan.y);
    if (battle.phase === PHASE.ENEMY) endTurn(battle);
  }
}

/** One player turn with a simple autopilot: attack the nearest foe in range, else close in. */
function playerAction(battle, unit) {
  const foes = alive(battle).filter((u) => u.side === 'enemy');
  for (const abilityId of unit.abilities) {
    const targets = abilityTargets(battle, unit, abilityId);
    const hit = foes.find((f) => targets.has(`${f.x},${f.y}`));
    if (hit !== undefined) {
      useAbility(battle, unit, abilityId, hit.x, hit.y);
      return;
    }
  }
  let best = null;
  for (const foe of foes) {
    const path = pathFor(battle, unit, foe.x, foe.y);
    if (path !== null && (best === null || path.length < best.length)) best = path;
  }
  if (best !== null) moveUnit(battle, unit, best);
}

/** Play one player turn and the enemy's answer, settling on the next player's turn. */
function playTurn(battle) {
  enemyTurn(battle);
  if (isOver(battle)) return;
  const unit = activeUnit(battle);
  if (unit === null || unit.side !== 'player') return;
  playerAction(battle, unit);
  if (!isOver(battle) && activeUnit(battle) === unit && unit.hp > 0) endTurn(battle);
  enemyTurn(battle);
}

/** Play `turns` turns, unless `until` says the battle is already in the wanted state. */
function playForward(battle, turns, until) {
  for (let i = 0; i < turns; i += 1) {
    if (until !== undefined && until()) return;
    playTurn(battle);
    if (isOver(battle)) return;
  }
}

/** The first offensive ability the active player unit could use on an enemy from here. */
function attackInRange(battle) {
  const unit = activeUnit(battle);
  if (unit === null || unit.side !== 'player') return undefined;
  return unit.abilities.find((id) => {
    const a = ABILITIES[id];
    const offensive = a.kind === 'strike' || a.kind === 'bolt' || a.kind === 'pierce';
    return offensive && alive(battle).some((u) => u.side === 'enemy' && abilityTargets(battle, unit, id).has(`${u.x},${u.y}`));
  });
}

/**
 * Stage a screenshot scene into `ui`: the UI state to draw. The scenes are self-contained and
 * deterministic for a seed.
 */
export function stageShot(name, ui, renderer) {
  const params = new URLSearchParams(window.location.search);
  const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
  const seed = Number.isInteger(seedParam) ? seedParam : 7;
  if (name === 'title' || name === undefined) {
    ui.screen = SCREEN.TITLE;
    ui.battle = null;
    return ui;
  }
  const missionIndex = name === 'end' ? 3 : name === 'preview' ? 1 : 0;
  ui.screen = SCREEN.BATTLE;
  ui.battle = createBattle(missionAt(missionIndex), seed);
  startBattle(ui.battle);
  playForward(ui.battle, name === 'end' ? 12 : name === 'preview' ? 14 : 3, name === 'preview' ? () => attackInRange(ui.battle) !== undefined : undefined);

  const unit = activeUnit(ui.battle);
  ui.cursor = unit === null ? null : { x: unit.x, y: unit.y };
  ui.abilityId = null;
  ui.moveTiles = null;
  ui.targetTiles = null;
  ui.path = null;
  ui.preview = null;
  ui.hint = 'Your turn: click a tile to move, 1-3 for an ability, T to end';
  if (unit !== null && unit.side === 'player' && !unit.moved) {
    // The movement range, as hovering the board would show it.
    const reached = reachableFor(ui.battle, unit);
    ui.moveTiles = new Set(reached.keys());
    ui.path = pathFor(ui.battle, unit, ui.cursor.x, ui.cursor.y);
  }
  if (name === 'preview' && unit !== null && unit.side === 'player') {
    // A target preview: the offensive ability with an enemy in range, its tiles lit, the cursor
    // on that enemy.
    const abilityId = attackInRange(ui.battle);
    if (abilityId !== undefined) {
      ui.abilityId = abilityId;
      ui.moveTiles = null;
      ui.path = null;
      ui.targetTiles = abilityTargets(ui.battle, unit, abilityId);
      const foe = alive(ui.battle).find((u) => ui.targetTiles.has(`${u.x},${u.y}`));
      ui.cursor = { x: foe.x, y: foe.y };
      ui.preview = { ...previewAttack(ui.battle, unit, foe, abilityId), note: `${ABILITIES[abilityId].name} at ${foe.name}: ${foe.hp} hp` };
    }
  }
  if (isOver(ui.battle)) ui.screen = SCREEN.RESULT;
  renderer.layout(unit);
  return ui;
}
