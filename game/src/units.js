// The unit roster and the abilities a unit can carry. A unit is plain data (a class template
// copied into a battle unit): name, stats, weapon range, movement, initiative, and the ids of its
// abilities. An ability is a small descriptor: what it targets, how far it reaches, and how it
// resolves. The battle engine (battle.js) reads them; nothing here draws or touches the DOM.

/** Ability kinds the engine knows how to resolve. */
export const ABILITY = {
  STRIKE: 'strike', // one enemy in range, damage
  BOLT: 'bolt', // one enemy in range, damage, ignores cover
  HEAL: 'heal', // one ally in range (or self), restores hp
  RALLY: 'rally', // one ally in range, +damage for two of its turns
  MARK: 'mark', // one enemy in range, +hit for every attacker until its next turn
  PIERCE: 'pierce', // one enemy in range, damage that half-ignores armor
  SHOVE: 'shove', // one enemy in range, pushes it one tile and damages it
  BURN: 'burn', // one enemy in range, damage now and at the start of its turns
  GUARD: 'guard', // self, braces: halves damage until the next turn
  STEP: 'step', // self, a free extra 2 tiles of movement
};

/** Target sides an ability can aim at. */
export const TARGET = { ENEMY: 'enemy', ALLY: 'ally', SELF: 'self' };

/**
 * The ability table. `range` is in tiles (Chebyshev), `power` a damage or heal amount.
 */
export const ABILITIES = {
  saber: { id: 'saber', name: 'Saber', kind: ABILITY.STRIKE, target: TARGET.ENEMY, range: 1, power: 0, description: 'A blade strike. Melee: base hit 92.' },
  shortbow: { id: 'shortbow', name: 'Shortbow', kind: ABILITY.STRIKE, target: TARGET.ENEMY, range: 3, power: 0, description: 'A ranged shot. Base hit 86, less at long range.' },
  longbow: { id: 'longbow', name: 'Longbow', kind: ABILITY.BOLT, target: TARGET.ENEMY, range: 4, power: 0, description: 'A long shot that ignores terrain cover.' },
  maul: { id: 'maul', name: 'Maul', kind: ABILITY.STRIKE, target: TARGET.ENEMY, range: 1, power: 3, description: 'A heavy blow: +3 damage, -6 hit.' },
  mend: { id: 'mend', name: 'Mend', kind: ABILITY.HEAL, target: TARGET.ALLY, range: 2, power: 8, description: 'Restores 8 hp to an ally (or self) within 2.' },
  rally: { id: 'rally', name: 'Rally', kind: ABILITY.RALLY, target: TARGET.ALLY, range: 2, power: 3, description: 'An ally within 2 deals +3 damage for two of its turns.' },
  hexmark: { id: 'hexmark', name: 'Hexmark', kind: ABILITY.MARK, target: TARGET.ENEMY, range: 3, power: 0, description: 'Marks an enemy: +15 hit for everyone against it until its next turn.' },
  pierce: { id: 'pierce', name: 'Pierce', kind: ABILITY.PIERCE, target: TARGET.ENEMY, range: 2, power: 0, description: 'Ignores half of armor and of cover.' },
  shove: { id: 'shove', name: 'Shove', kind: ABILITY.SHOVE, target: TARGET.ENEMY, range: 1, power: 2, description: 'Knocks an enemy one tile back, 2 damage.' },
  emberlash: { id: 'emberlash', name: 'Ember Lash', kind: ABILITY.BURN, target: TARGET.ENEMY, range: 2, power: 4, description: 'Sets an enemy burning: 4 now, 3 at each of its turns (2 turns).' },
  guard: { id: 'guard', name: 'Guard', kind: ABILITY.GUARD, target: TARGET.SELF, range: 0, power: 0, description: 'Brace: take half damage until your next turn.' },
  sidestep: { id: 'sidestep', name: 'Sidestep', kind: ABILITY.STEP, target: TARGET.SELF, range: 0, power: 0, description: 'A free extra 2 tiles of movement this turn.' },
};

/**
 * The roster: three playable classes and the enemy archetypes. `atk` is the base damage a hit
 * deals before armor, `init` its place in the turn order (higher goes earlier).
 */
export const CLASSES = {
  // ---- the player's three ----
  warden: {
    id: 'warden',
    name: 'Warden',
    blurb: 'A line-holder. Tough, hits hard up close.',
    hp: 30,
    move: 3,
    armor: 2,
    atk: 6,
    init: 5,
    abilities: ['saber', 'shove', 'guard'],
  },
  ranger: {
    id: 'ranger',
    name: 'Ranger',
    blurb: 'Reach and terrain. Sees far, shoots far.',
    hp: 22,
    move: 4,
    armor: 0,
    atk: 5,
    init: 8,
    abilities: ['shortbow', 'longbow', 'sidestep'],
  },
  emberwright: {
    id: 'emberwright',
    name: 'Emberwright',
    blurb: 'Keeps the party standing, sets enemies alight.',
    hp: 20,
    move: 3,
    armor: 1,
    atk: 5,
    init: 6,
    abilities: ['emberlash', 'mend', 'rally'],
  },
  // ---- enemy archetypes ----
  raider: {
    id: 'raider',
    name: 'Raider',
    blurb: 'A cutthroat with a short blade.',
    hp: 16,
    move: 3,
    armor: 0,
    atk: 5,
    init: 7,
    abilities: ['saber'],
  },
  archer: {
    id: 'archer',
    name: 'Archer',
    blurb: 'A skirmisher who favors high ground.',
    hp: 13,
    move: 3,
    armor: 0,
    atk: 4,
    init: 9,
    abilities: ['shortbow'],
  },
  brute: {
    id: 'brute',
    name: 'Brute',
    blurb: 'Slow, armored, and it hurts.',
    hp: 22,
    move: 2,
    armor: 3,
    atk: 7,
    init: 3,
    abilities: ['maul'],
  },
  hexer: {
    id: 'hexer',
    name: 'Hexer',
    blurb: 'Marks its prey and burns them from afar.',
    hp: 14,
    move: 3,
    armor: 0,
    atk: 4,
    init: 6,
    abilities: ['hexmark', 'emberlash'],
  },
  warlord: {
    id: 'warlord',
    name: 'Warlord',
    blurb: 'The leader of the band. Heavily armored.',
    hp: 30,
    move: 3,
    armor: 3,
    atk: 7,
    init: 5,
    abilities: ['maul', 'pierce'],
  },
};

/** A fresh copy of a class template, safe to put in a battle and change there. */
export function classOf(id) {
  return { ...CLASSES[id], abilities: [...CLASSES[id].abilities] };
}
