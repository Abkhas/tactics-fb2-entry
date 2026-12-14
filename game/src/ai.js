// The enemy brain: one decision per step, so the UI can pace it and the player can watch. It
// scores every order and every tile by the same numbers the player sees (hit chance, expected
// damage, kill chance), plus a little weight for staying alive. Bosses follow their telegraph:
// the order announced last round is the one they will try first.

import {
  activeUnitOf,
  distance,
  isAreaAbility,
  moveTiles,
  nextTurn,
  previewAbility,
  useAbility,
  moveUnit,
  unitAt,
} from './battle.js';
import { abilityOf } from './units.js';

/** Expected value of an attack: hit chance times damage, with a bonus for a kill. */
function attackValue(battle, unit, abilityId, target) {
  const p = previewAbility(battle, unit, abilityId, target.x, target.y);
  if (!p) return -1;
  const dmg = (p.dmgMin + p.dmgMax) / 2;
  return (p.hit / 100) * (dmg + (p.kill / 100) * target.maxHp * 0.6);
}

/** How good a tile is to stand on: cover, and being near the enemy. */
function tileValue(battle, unit, x, y) {
  const code = battle.terrain[y][x];
  const cover = code === 'r' ? 2 : code === 'f' ? 1.5 : code === 'h' ? 1 : 0;
  const enemy = nearestPlayer(battle, unit, x, y);
  const d = enemy ? Math.max(Math.abs(enemy.x - x), Math.abs(enemy.y - y)) : 9;
  return cover + Math.max(0, 4 - Math.abs(d - 2));
}

function nearestPlayer(battle, unit, x = unit.x, y = unit.y) {
  let best = null;
  for (const other of battle.units) {
    if (other.dead || other.side === unit.side) continue;
    const d = Math.max(Math.abs(other.x - x), Math.abs(other.y - y));
    if (!best || d < best.d) best = { ...other, d };
  }
  return best;
}

/** All (abilityId, target) options the unit has the AP for. */
function options(battle, unit) {
  const out = [];
  for (const abilityId of unit.abilities) {
    const ability = abilityOf(abilityId);
    if (!ability || unit.ap < ability.cost) continue;
    if (isAreaAbility(ability) || ability.range === 0) {
      out.push({ abilityId, x: null, y: null });
      continue;
    }
    for (const other of battle.units) {
      if (other.dead || other.id === unit.id) continue;
      const wantEnemy = ability.target === 'enemy';
      if (wantEnemy !== (other.side !== unit.side)) continue;
      if (distance(unit, other) <= ability.range) out.push({ abilityId, x: other.x, y: other.y });
    }
  }
  return out;
}

/**
 * One step of the enemy's turn: move if that helps, else use the best order, else end the turn.
 * Returns a description of what it did ({ kind: 'move' | 'order' | 'end', ... }).
 */
export function enemyStep(battle) {
  const unit = activeUnitOf(battle);
  if (!unit || unit.side !== 'enemy') return { kind: 'none' };
  const opts = options(battle, unit);
  let best = null;
  for (const o of opts) {
    const ability = abilityOf(o.abilityId);
    let value = 0;
    if (o.x === null) {
      // Self or area orders: worth it when it helps or hurts something.
      if (ability.target === 'enemy') {
        const inRange = battle.units.filter(
          (u) => !u.dead && u.side !== unit.side && distance(unit, u) <= ability.range,
        ).length;
        value = inRange * 3 + (ability.kind === 'shock' ? 2 : 0);
      } else if (ability.kind === 'guard' || ability.kind === 'taunt') {
        value = 2;
      } else if (ability.kind === 'rally' || ability.kind === 'heal') {
        value = unit.hp < unit.maxHp * 0.6 ? 4 : 1;
      } else {
        value = 1.5;
      }
    } else {
      const target = unitAt(battle, o.x, o.y);
      if (!target) continue;
      if (ability.target === 'enemy') value = attackValue(battle, unit, o.abilityId, target);
      else value = target.hp < target.maxHp * 0.7 ? 3 : 0.5;
    }
    if (!best || value > best.value) best = { ...o, value };
  }

  // Move first when the target is out of reach or a better tile is close.
  let moved = false;
  if (!unit.hasMoved && unit.ap >= 1) {
    const tiles = [...moveTiles(battle, unit)];
    if (tiles.length > 0) {
      let bestTile = null;
      for (const key of tiles) {
        const [x, y] = key.split(',').map(Number);
        const v = tileValue(battle, unit, x, y);
        if (!bestTile || v > bestTile.v) bestTile = { x, y, v };
      }
      const now = tileValue(battle, unit, unit.x, unit.y);
      // Move only if it is clearly better, or the best order has no target in reach.
      if (bestTile && (bestTile.v > now + 0.5 || (best === null && bestTile.v > now))) {
        moveUnit(battle, unit, bestTile.x, bestTile.y);
        moved = true;
        if (battle.activeId !== unit.id) return { kind: 'move', unit, x: bestTile.x, y: bestTile.y, ended: true };
        return { kind: 'move', unit, x: bestTile.x, y: bestTile.y };
      }
    }
  }
  if (best && (best.value >= 0.8 || unit.ap <= 1)) {
    // Bosses follow their telegraph: do the announced order if there is a valid way to, else
    // do the best order instead.
    const announced = unit.boss && unit.intent ? unit.intent.abilityId : null;
    const announcedOption = announced ? opts.find((o) => o.abilityId === announced) : null;
    const choice = announcedOption ?? best;
    const tx = choice.x;
    const ty = choice.y;
    if (useAbility(battle, unit, choice.abilityId, tx, ty)) {
      return { kind: 'order', unit, abilityId: choice.abilityId, x: tx, y: ty };
    }
    // The order did not land: do not let the same step repeat forever.
    nextTurn(battle);
    return { kind: 'end', unit };
  }
  if (moved && unit.ap >= 1 && !unit.hasMoved) {
    // Still AP left after a move: try again next step.
    return { kind: 'move', unit };
  }
  nextTurn(battle);
  return { kind: 'end', unit };
}
