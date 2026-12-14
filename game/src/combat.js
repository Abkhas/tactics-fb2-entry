// The combat maths, kept apart from the battle flow so it is easy to reason about and test:
// the hit chance of one attack, its damage after armor, crits and guarding, and the shove
// direction. Every function is pure: inputs in, a number or a small object out, no DOM, no random.

import { CRIT, HIT } from './config.js';
import { TERRAIN, distance, terrainAt } from './board.js';

/** Whether an attack of `ability` is melee (range 1) or ranged (further). */
export function isMelee(ability) {
  return ability.range <= 1;
}

/**
 * The hit chance in percent of `attacker` hitting `defender` on `board` with `ability`:
 * a base by kind, shifted by cover and height of both tiles, long range, a mark, a flank,
 * and a heavy weapon's own penalty. Clamped to HIT.min..HIT.max.
 */
export function hitChance(board, attacker, defender, ability, abilityDef) {
  const atk = terrainAt(board, attacker.x, attacker.y);
  const def = terrainAt(board, defender.x, defender.y);
  let chance = isMelee(ability) ? HIT.baseMelee : HIT.baseRanged;
  chance -= def.cover;
  chance -= def.height * HIT.hillTarget;
  chance += atk.height * HIT.hillAttacker;
  if (distance(attacker.x, attacker.y, defender.x, defender.y) >= HIT.longShotAt) chance += HIT.longShot;
  if (defender.marked > 0) chance += HIT.marked;
  if (defender.flanked) chance += HIT.flank;
  if (abilityDef !== undefined && abilityDef.id === 'maul') chance -= 6;
  if (abilityDef !== undefined && abilityDef.kind === 'bolt') chance = Math.max(chance, chance + def.cover); // ignores cover
  return Math.max(HIT.min, Math.min(HIT.max, Math.round(chance)));
}

/**
 * The damage a hit deals to `defender` from `attacker` with `ability`: the attacker's attack,
 * plus any rally bonus, a weapon's flat power, minus the defender's armor (halved for pierce),
 * floored at 1, then halved while the defender guards, then a crit multiplies it.
 */
export function damageOf(attacker, defender, abilityDef, crit) {
  const power = abilityDef.power ?? 0;
  const armor = abilityDef.kind === 'pierce' ? Math.floor(defender.armor / 2) : defender.armor;
  let damage = Math.max(1, attacker.atk + attacker.rally + power - armor);
  if (defender.guarding) damage = Math.max(1, Math.floor(damage / 2));
  if (crit) damage = Math.round(damage * CRIT.mult);
  return damage;
}

/** The percent chance an attack crits. */
export function critChance() {
  return CRIT.chance;
}

/**
 * The direction (dx, dy) `target` is shoved from `source`: the dominant axis of the difference,
 * 1 tile. (0, 0) when they share a tile (never, in play).
 */
export function shoveDirection(source, target) {
  const dx = Math.sign(target.x - source.x);
  const dy = Math.sign(target.y - source.y);
  if (Math.abs(target.x - source.x) >= Math.abs(target.y - source.y)) return { dx, dy: 0 };
  return { dx: 0, dy };
}

/** The counter-attack chance of `defender` against an attacker: only melee defenders fight back. */
export function counterChance(attacker, defender, defenderAbility) {
  if (defenderAbility === undefined) return 0;
  if (distance(attacker.x, attacker.y, defender.x, defender.y) > 1) return 0;
  if (defenderAbility.range > 1) return 0;
  return HIT.baseMelee - 8;
}

/** A one-line explanation of the hit chance's main modifiers, for the feedback line. */
export function hitReasons(board, attacker, defender, ability) {
  const reasons = [];
  const def = terrainAt(board, defender.x, defender.y);
  const atk = terrainAt(board, attacker.x, attacker.y);
  if (def.cover > 0) reasons.push(`${def.name.toLowerCase()} cover -${def.cover}`);
  if (def.height > 0) reasons.push('high ground -15 to hit');
  if (atk.height > 0) reasons.push('you have high ground +10');
  if (distance(attacker.x, attacker.y, defender.x, defender.y) >= HIT.longShotAt) reasons.push('long shot -10');
  if (defender.marked > 0) reasons.push('marked +15');
  if (defender.flanked) reasons.push('flanked +8');
  if (TERRAIN.wall !== undefined && reasons.length === 0) reasons.push('open ground');
  return reasons;
}
