// The enemy's planner: for one enemy unit it scores every reachable tile against every useful
// ability and picks the best move-and-act, then hands the choice back to the battle engine.
// It is deterministic given the battle's seeded random, so a battle replays the same way.
// It reads battle state only; it never draws.

import { ABILITIES } from './units.js';
import { distance, lineOfSight } from './board.js';
import { abilityTargets, alive, basicAttack, freeTile, pathFor, previewAttack, reachableFor, unitsOf } from './battle.js';

/** A rough worth of one target: damage expected, kills, heals, buffs. */
function scoreAction(battle, unit, abilityId, tx, ty) {
  const ability = ABILITIES[abilityId];
  const target = alive(battle).find((u) => u.x === tx && u.y === ty);
  if (target === null) return -Infinity;
  if (ability.target === 'self') {
    if (ability.kind === 'guard') return unit.hp <= unit.maxHp * 0.4 ? 3 : 0.5;
    if (ability.kind === 'step') return 1;
    return 0;
  }
  switch (ability.kind) {
    case 'strike':
    case 'bolt':
    case 'pierce': {
      const preview = previewAttack(battle, unit, target, abilityId);
      let score = (preview.hit / 100) * preview.damage;
      if ((preview.hit / 100) * preview.damage >= target.hp) score += 8;
      score -= (preview.counter / 100) * preview.counterDamage * 0.6;
      return score;
    }
    case 'heal': {
      const missing = target.maxHp - target.hp;
      return missing <= 0 ? -1 : Math.min(ability.power, missing) * 0.9;
    }
    case 'rally':
      return target.rally > 0 ? -1 : 2.5;
    case 'mark':
      return target.marked > 0 ? -1 : 2;
    case 'burn':
      return 2 + ability.power * 0.5 + (target.hp <= ability.power ? 8 : 0);
    case 'shove': {
      const damage = ability.power;
      const behind = freeTile(battle, tx + Math.sign(tx - unit.x), ty + Math.sign(ty - unit.y), target.id) ? 1 : 0;
      return damage + behind * 0.5;
    }
    default:
      return 0;
  }
}

/** Every ability of the unit worth trying, and for enemies the damaging ones. */
function usefulAbilities(unit, side) {
  if (side === 'enemy') {
    return unit.abilities.filter((id) => {
      const kind = ABILITIES[id].kind;
      return kind === 'strike' || kind === 'bolt' || kind === 'pierce' || kind === 'burn' || kind === 'mark' || kind === 'shove';
    });
  }
  return unit.abilities;
}

/**
 * Decide the active enemy unit's turn: returns { path, abilityId, x, y } where path is the move
 * (or null) and the ability is aimed at (x, y) (or null to skip). Prefers acting; falls back to
 * closing distance on the nearest player unit.
 */
export function planEnemyTurn(battle, unit) {
  const reached = reachableFor(battle, unit);
  const candidates = [{ x: unit.x, y: unit.y }];
  for (const node of reached.values()) {
    if (node.x !== unit.x || node.y !== unit.y) candidates.push({ x: node.x, y: node.y });
  }
  const abilities = usefulAbilities(unit, 'enemy');
  let best = null;
  for (const spot of candidates) {
    const from = { ...unit, x: spot.x, y: spot.y };
    for (const abilityId of abilities) {
      const ability = ABILITIES[abilityId];
      for (const target of alive(battle)) {
        if (ability.target === 'enemy' && target.side === unit.side) continue;
        if (ability.target === 'ally' && target.side !== unit.side) continue;
        if (distance(spot.x, spot.y, target.x, target.y) > ability.range) continue;
        if ((ability.kind === 'strike' || ability.kind === 'bolt' || ability.kind === 'pierce') && !lineOfSight(battle.board, spot.x, spot.y, target.x, target.y)) continue;
        let score = scoreAction(battle, from, abilityId, target.x, target.y);
        // Acting sooner is better than acting after a long walk: a small penalty for distance.
        score -= distance(unit.x, unit.y, spot.x, spot.y) * 0.1;
        if (best === null || score > best.score) best = { score, path: pathFor(battle, unit, spot.x, spot.y), abilityId, x: target.x, y: target.y };
      }
    }
  }
  if (best !== null && best.score > 0.2) return best;
  // Nothing worth doing from here: walk toward the nearest living player unit instead.
  const foes = unitsOf(battle, 'player');
  if (foes.length === 0) return { path: null, abilityId: null, x: unit.x, y: unit.y };
  let goal = foes[0];
  for (const foe of foes) if (distance(unit.x, unit.y, foe.x, foe.y) < distance(unit.x, unit.y, goal.x, goal.y)) goal = foe;
  let nearest = null;
  for (const node of reached.values()) {
    const d = distance(node.x, node.y, goal.x, goal.y);
    if (nearest === null || d < nearest.d || (d === nearest.d && node.cost < nearest.cost)) nearest = { ...node, d };
  }
  if (nearest === null || (nearest.x === unit.x && nearest.y === unit.y)) return { path: null, abilityId: null, x: unit.x, y: unit.y };
  return { path: pathFor(battle, unit, nearest.x, nearest.y), abilityId: null, x: unit.x, y: unit.y };
}

export { basicAttack, abilityTargets };
