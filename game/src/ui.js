// The UI controller: it owns the selected unit, the chosen ability, the hover path, the screen
// (title, battle, result) and the enemy's turn pacing, and it turns input into battle actions.
// It reads the battle and calls the engine; the renderer draws what it decides. No drawing here.

import { ABILITY_KEYS, KEY, createInput } from './input.js';
import { AI_AFTER_MOVE, AI_THINK } from './config.js';
import { ABILITIES } from './units.js';
import { MISSIONS, missionAt } from './missions.js';
import {
  PHASE,
  abilityTargets,
  activeUnit,
  alive,
  createBattle,
  endTurn,
  moveUnit,
  pathFor,
  previewAttack,
  reachableFor,
  startBattle,
  useAbility,
} from './battle.js';
import { planEnemyTurn } from './ai.js';
import { SCREEN } from './render.js';
import { clearMission, loadProgress } from './campaign.js';

/** Create the UI controller: a title screen, then the campaign's current mission. */
export function createUI(renderer) {
  const input = createInput(document.getElementById('game'), renderer.view);
  let progress = loadProgress();

  const ui = {
    screen: SCREEN.TITLE,
    battle: null,
    cursor: null,
    abilityId: null,
    moveTiles: null,
    targetTiles: null,
    path: null,
    preview: null,
    hint: '',
  };
  let pending = null;
  let think = 0;
  let after = 0;

  function beginMission(index) {
    ui.battle = createBattle(missionAt(index), Date.now() & 0x7fffffff);
    ui.screen = SCREEN.BATTLE;
    ui.cursor = null;
    ui.abilityId = null;
    ui.moveTiles = null;
    ui.targetTiles = null;
    ui.path = null;
    ui.preview = null;
    pending = null;
    think = 0;
    after = 0;
    ui.hint = 'Press Space to begin';
  }

  function playerUnit() {
    const unit = activeUnit(ui.battle);
    return unit !== null && unit.side === 'player' ? unit : null;
  }

  /** Recompute the overlays and the preview for the current selection and cursor. */
  function refresh() {
    const unit = playerUnit();
    ui.moveTiles = null;
    ui.targetTiles = null;
    ui.path = null;
    ui.preview = null;
    if (unit === null || ui.battle === null) return;
    if (ui.abilityId === null) {
      if (!unit.moved) {
        const reached = reachableFor(ui.battle, unit);
        ui.moveTiles = new Set(reached.keys());
        if (ui.cursor !== null && reached.has(`${ui.cursor.x},${ui.cursor.y}`)) ui.path = pathTo(reached, `${ui.cursor.x},${ui.cursor.y}`);
      }
    } else {
      const ability = ABILITIES[ui.abilityId];
      ui.targetTiles = ability.target === 'self' ? new Set([`${unit.x},${unit.y}`]) : abilityTargets(ui.battle, unit, ui.abilityId);
      if (ui.cursor !== null && ui.targetTiles.has(`${ui.cursor.x},${ui.cursor.y}`)) {
        const target = alive(ui.battle).find((u) => u.x === ui.cursor.x && u.y === ui.cursor.y) ?? unit;
        if (ability.kind === 'strike' || ability.kind === 'bolt' || ability.kind === 'pierce') {
          ui.preview = { ...previewAttack(ui.battle, unit, target, ui.abilityId), note: `${ability.name} at ${target.name}: ${target.hp} hp` };
        } else {
          ui.preview = { hit: 100, crit: 0, damage: ability.power, counter: 0, counterDamage: 0, note: `${ability.name}: ${target.name}` };
        }
      }
    }
  }

  /** End the active player unit's turn. */
  function doEndTurn() {
    if (ui.battle.phase !== PHASE.PLAYER) return;
    ui.abilityId = null;
    endTurn(ui.battle);
    ui.cursor = null;
    refresh();
    afterTurn();
  }

  /** React to the engine's new phase: pace the enemy, or show the result. */
  function afterTurn() {
    if (ui.battle.phase === PHASE.ENEMY) {
      think = AI_THINK;
      ui.hint = 'The enemy is thinking...';
    } else if (ui.battle.phase === PHASE.WON || ui.battle.phase === PHASE.LOST) {
      ui.screen = SCREEN.RESULT;
      if (ui.battle.result !== null && ui.battle.result.won) progress = clearMission(progress, ui.battle.mission);
      ui.hint = 'Press Space or click to continue';
    } else {
      ui.hint = 'Your turn: click a tile to move, 1-3 for an ability, T to end';
    }
  }

  /** A board click: with an ability chosen, use it on a target; else move there. */
  function actAt(x, y) {
    const unit = playerUnit();
    if (unit === null) return;
    if (ui.abilityId !== null) {
      if (ui.targetTiles === null || !ui.targetTiles.has(`${x},${y}`)) return;
      const outcome = useAbility(ui.battle, unit, ui.abilityId, x, y);
      if (outcome === null) return;
      ui.abilityId = null;
      refresh();
      if (ui.battle.phase === PHASE.WON || ui.battle.phase === PHASE.LOST) afterTurn();
      else if (unit.acted) ui.hint = 'Action spent: T ends the turn';
      return;
    }
    const path = pathFor(ui.battle, unit, x, y);
    if (path !== null && moveUnit(ui.battle, unit, path)) {
      ui.cursor = { x, y };
      refresh();
      ui.hint = 'Moved: choose an ability, or T to end';
    }
  }

  /** The player's turn: keys and clicks become selections and actions. */
  function handlePlayerInput(keys, click) {
    ui.cursor = input.hovered();
    const unit = playerUnit();
    if (keys & KEY.END_TURN) {
      doEndTurn();
      return;
    }
    if (keys & KEY.CANCEL) ui.abilityId = null;
    if (unit !== null && !unit.acted) {
      for (let i = 1; i <= 3; i += 1) {
        if (keys & (ABILITY_KEYS + i) && i <= unit.abilities.length) ui.abilityId = unit.abilities[i - 1];
      }
    }
    const layout = renderer.layout(activeUnit(ui.battle));
    if (click !== null) {
      if (click.inBoard) {
        actAt(click.x, click.y);
      } else {
        for (const row of layout.rows) {
          if (click.lx >= row.x && click.lx <= row.x + row.w && click.ly >= row.y && click.ly <= row.y + row.h) ui.abilityId = row.id;
        }
        const end = layout.endTurn;
        if (click.lx >= end.x && click.lx <= end.x + end.w && click.ly >= end.y && click.ly <= end.y + end.h) doEndTurn();
      }
    }
    refresh();
  }

  /** One enemy turn when its pacing timer is done: plan, move, act, then pass. */
  function runEnemy(dt) {
    const unit = activeUnit(ui.battle);
    if (unit === null) return;
    if (pending === null) {
      think -= dt;
      if (think > 0) return;
      pending = planEnemyTurn(ui.battle, unit);
      after = AI_AFTER_MOVE;
      if (pending.path !== null && pending.path.length > 1) moveUnit(ui.battle, unit, pending.path);
      ui.cursor = { x: unit.x, y: unit.y };
      return;
    }
    after -= dt;
    if (after > 0) return;
    const plan = pending;
    pending = null;
    if (plan.abilityId !== null) useAbility(ui.battle, unit, plan.abilityId, plan.x, plan.y);
    if (ui.battle.phase === PHASE.ENEMY) endTurn(ui.battle);
    afterTurn();
  }

  /**
   * The per-frame update: take the input once, then act by screen. `dt` is the frame time in
   * seconds; `?shot=` scenes call this to settle a battle before the screenshot.
   */
  function update(dt) {
    const keys = input.takeKeys();
    const click = input.takeClick();
    if (ui.screen === SCREEN.TITLE) {
      if ((keys & KEY.CONFIRM) || click !== null) beginMission(progress.stage);
      return;
    }
    if (ui.screen === SCREEN.RESULT) {
      if ((keys & KEY.CONFIRM) || click !== null) {
        const won = ui.battle.result !== null && ui.battle.result.won;
        beginMission(won ? Math.min(MISSIONS.length - 1, progress.stage) : progress.stage);
      }
      return;
    }
    if (ui.battle.phase === PHASE.INTRO) {
      if ((keys & KEY.CONFIRM) || click !== null) {
        startBattle(ui.battle);
        afterTurn();
      }
      return;
    }
    if (ui.battle.phase === PHASE.ENEMY) {
      runEnemy(dt);
      return;
    }
    if (ui.battle.phase === PHASE.PLAYER) handlePlayerInput(keys, click);
  }

  return {
    ui,
    update,
    refresh,
    draw() {
      renderer.draw(ui, ui.battle);
    },
  };
}
