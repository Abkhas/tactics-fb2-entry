// The roster: 14 classes with 56 skills between them, and 10 bosses. A unit is plain data (a
// class template copied into a battle unit): name, stats, weapon range, movement, initiative, and
// the ids of its skills. A skill is a small descriptor: what it targets, how far it reaches, and
// how it resolves. The battle engine (battle.js) reads them; nothing here draws or touches the DOM.

/** Skill kinds the engine knows how to resolve. */
export const ABILITY = {
  STRIKE: 'strike', // one enemy in range, damage
  BOLT: 'bolt', // one enemy in range, damage, ignores terrain cover
  HEAL: 'heal', // one ally in range (or self), restores hp
  RALLY: 'rally', // one ally in range, +damage for two of its turns
  MARK: 'mark', // one enemy in range, +hit for every attacker until its next turn
  PIERCE: 'pierce', // one enemy in range, damage that half-ignores armor
  SHOVE: 'shove', // one enemy in range, pushes it one tile and damages it
  BURN: 'burn', // one enemy in range, damage now and at the start of its turns
  GUARD: 'guard', // self, braces: halves damage until the next turn
  STEP: 'step', // self, a free extra 2 tiles of movement
  SNARE: 'snare', // one enemy in range, it cannot move on its next turn
  AIM: 'aim', // self, +15 hit on the next attack this turn
  WITHER: 'wither', // one enemy in range, -3 attack for two of its turns
  VEIL: 'veil', // one ally in range, +20 evade for two of its turns
  BLOOM: 'bloom', // every ally within range, restores hp
  SHOCK: 'shock', // every enemy within range, damage, no line of sight needed
  DRAIN: 'drain', // one enemy in range, damage it and heal the user half of it
  TAUNT: 'taunt', // self, braces and marks every enemy within range
  SANCTIFY: 'sanctify', // one ally in range, heals and clears burn and mark
  RADIANCE: 'radiance', // every ally within range, heals a little and clears burn
};

/** Target sides a skill can aim at. */
export const TARGET = { ENEMY: 'enemy', ALLY: 'ally', SELF: 'self' };

/**
 * The skill table: 56 skills, four for each of the 14 classes. `range` is in tiles
 * (Chebyshev), `power` a damage or heal amount, `cost` the action points it spends.
 */
export const ABILITIES = {
  // -- Warden --
  saber: { id: 'saber', name: 'Saber', kind: ABILITY.STRIKE, target: TARGET.ENEMY, range: 1, power: 0, cost: 1, description: 'A blade strike. Melee: base hit 92.' },
  shieldwall: { id: 'shieldwall', name: 'Shield Wall', kind: ABILITY.GUARD, target: TARGET.SELF, range: 0, power: 0, cost: 1, description: 'Brace: take half damage until your next turn.' },
  shove: { id: 'shove', name: 'Shove', kind: ABILITY.SHOVE, target: TARGET.ENEMY, range: 1, power: 2, cost: 1, description: 'Knocks an enemy one tile back, 2 damage.' },
  bulwark: { id: 'bulwark', name: 'Bulwark', kind: ABILITY.TAUNT, target: TARGET.SELF, range: 2, power: 0, cost: 2, description: 'Brace and mark every enemy within 2.' },
  // -- Ranger --
  shortbow: { id: 'shortbow', name: 'Shortbow', kind: ABILITY.STRIKE, target: TARGET.ENEMY, range: 3, power: 0, cost: 1, description: 'A ranged shot. Base hit 86, less at long range.' },
  longbow: { id: 'longbow', name: 'Longbow', kind: ABILITY.BOLT, target: TARGET.ENEMY, range: 4, power: 0, cost: 1, description: 'A long shot that ignores terrain cover.' },
  sidestep: { id: 'sidestep', name: 'Sidestep', kind: ABILITY.STEP, target: TARGET.SELF, range: 0, power: 0, cost: 1, description: 'A free extra 2 tiles of movement this turn.' },
  snare: { id: 'snare', name: 'Snare', kind: ABILITY.SNARE, target: TARGET.ENEMY, range: 3, power: 0, cost: 1, description: 'An enemy within 3 cannot move on its next turn.' },
  // -- Emberwright --
  emberlash: { id: 'emberlash', name: 'Ember Lash', kind: ABILITY.BURN, target: TARGET.ENEMY, range: 2, power: 4, cost: 1, description: 'Sets an enemy burning: 4 now, 3 at each of its turns (2 turns).' },
  mend: { id: 'mend', name: 'Mend', kind: ABILITY.HEAL, target: TARGET.ALLY, range: 2, power: 8, cost: 1, description: 'Restores 8 hp to an ally (or self) within 2.' },
  rally: { id: 'rally', name: 'Rally', kind: ABILITY.RALLY, target: TARGET.ALLY, range: 2, power: 3, cost: 1, description: 'An ally within 2 deals +3 damage for two of its turns.' },
  pyre: { id: 'pyre', name: 'Pyre', kind: ABILITY.SHOCK, target: TARGET.ENEMY, range: 2, power: 3, cost: 2, description: 'Every enemy within 2 takes 3 and is set burning.' },
  // -- Sentinel --
  guard: { id: 'guard', name: 'Guard', kind: ABILITY.GUARD, target: TARGET.SELF, range: 0, power: 0, cost: 1, description: 'Brace: take half damage until your next turn.' },
  shieldbash: { id: 'shieldbash', name: 'Shield Bash', kind: ABILITY.SHOVE, target: TARGET.ENEMY, range: 1, power: 3, cost: 1, description: 'Knocks an enemy one tile back for 3.' },
  holdfast: { id: 'holdfast', name: 'Holdfast', kind: ABILITY.RALLY, target: TARGET.ALLY, range: 1, power: 2, cost: 1, description: 'A neighbour gains +2 damage and 4 shield.' },
  // -- Duelist --
  rapier: { id: 'rapier', name: 'Rapier', kind: ABILITY.STRIKE, target: TARGET.ENEMY, range: 1, power: 1, cost: 1, description: 'A quick thrust: +1 damage, high crit.' },
  riposte: { id: 'riposte', name: 'Riposte', kind: ABILITY.PIERCE, target: TARGET.ENEMY, range: 1, power: 2, cost: 1, description: 'Answers a blow: ignores half of armor.' },
  lunge: { id: 'lunge', name: 'Lunge', kind: ABILITY.STEP, target: TARGET.SELF, range: 0, power: 0, cost: 1, description: 'Leap 2 tiles further, then strike.' },
  feint: { id: 'feint', name: 'Feint', kind: ABILITY.MARK, target: TARGET.ENEMY, range: 1, power: 0, cost: 1, description: 'Marks an adjacent enemy: +15 hit against it.' },
  // -- Hexer --
  hexmark: { id: 'hexmark', name: 'Hexmark', kind: ABILITY.MARK, target: TARGET.ENEMY, range: 3, power: 0, cost: 1, description: 'Marks an enemy: +15 hit for everyone against it until its next turn.' },
  wither: { id: 'wither', name: 'Wither', kind: ABILITY.WITHER, target: TARGET.ENEMY, range: 2, power: 3, cost: 1, description: 'An enemy within 2 loses 3 attack for two turns.' },
  curse: { id: 'curse', name: 'Curse', kind: ABILITY.BURN, target: TARGET.ENEMY, range: 2, power: 3, cost: 1, description: 'Burns an enemy: 3 now and 3 at each of its turns.' },
  gloom: { id: 'gloom', name: 'Gloom', kind: ABILITY.SHOCK, target: TARGET.ENEMY, range: 2, power: 2, cost: 2, description: 'Every enemy within 2 takes 2 and is withered.' },
  // -- Archer --
  aim: { id: 'aim', name: 'Aim', kind: ABILITY.AIM, target: TARGET.SELF, range: 0, power: 0, cost: 1, description: 'Steady the bow: +15 hit on the next attack this turn.' },
  volley: { id: 'volley', name: 'Volley', kind: ABILITY.SHOCK, target: TARGET.ENEMY, range: 3, power: 3, cost: 2, description: 'Arrows fall: every enemy within 3 takes 3.' },
  hobble: { id: 'hobble', name: 'Hobble', kind: ABILITY.SNARE, target: TARGET.ENEMY, range: 3, power: 0, cost: 1, description: 'Pins an enemy: it cannot move on its next turn.' },
  // -- Brute --
  maul: { id: 'maul', name: 'Maul', kind: ABILITY.STRIKE, target: TARGET.ENEMY, range: 1, power: 3, cost: 1, description: 'A heavy blow: +3 damage, -6 hit.' },
  stomp: { id: 'stomp', name: 'Stomp', kind: ABILITY.SHOCK, target: TARGET.ENEMY, range: 1, power: 4, cost: 2, description: 'Every enemy within 1 takes 4.' },
  bellow: { id: 'bellow', name: 'Bellow', kind: ABILITY.RALLY, target: TARGET.SELF, range: 0, power: 3, cost: 1, description: 'A war cry: +3 damage to yourself for two turns.' },
  // -- Thornsinger --
  thornwhip: { id: 'thornwhip', name: 'Thorn Whip', kind: ABILITY.STRIKE, target: TARGET.ENEMY, range: 2, power: 1, cost: 1, description: 'A lash of thorns from 2 tiles away.' },
  regrowth: { id: 'regrowth', name: 'Regrowth', kind: ABILITY.HEAL, target: TARGET.ALLY, range: 2, power: 5, cost: 1, description: 'Restores 5 hp and braces the ally.' },
  bloom: { id: 'bloom', name: 'Bloom', kind: ABILITY.BLOOM, target: TARGET.ALLY, range: 2, power: 4, cost: 2, description: 'Every ally within 2 regains 4 hp.' },
  // -- Windblade --
  gale: { id: 'gale', name: 'Gale', kind: ABILITY.STRIKE, target: TARGET.ENEMY, range: 1, power: 2, cost: 1, description: 'A cutting wind: +2 damage.' },
  gust: { id: 'gust', name: 'Gust', kind: ABILITY.SHOVE, target: TARGET.ENEMY, range: 2, power: 1, cost: 1, description: 'Shoves an enemy within 2 one tile.' },
  whirl: { id: 'whirl', name: 'Whirl', kind: ABILITY.SHOCK, target: TARGET.ENEMY, range: 1, power: 3, cost: 2, description: 'Every enemy within 1 takes 3.' },
  vanish: { id: 'vanish', name: 'Vanish', kind: ABILITY.VEIL, target: TARGET.SELF, range: 0, power: 20, cost: 1, description: 'A blur of motion: +20 evade for two turns.' },
  // -- Ironclad --
  brace: { id: 'brace', name: 'Brace', kind: ABILITY.GUARD, target: TARGET.SELF, range: 0, power: 0, cost: 1, description: 'Brace: take half damage until your next turn.' },
  taunt: { id: 'taunt', name: 'Taunt', kind: ABILITY.TAUNT, target: TARGET.SELF, range: 1, power: 0, cost: 1, description: 'Brace and mark every enemy within 1.' },
  quake: { id: 'quake', name: 'Quake', kind: ABILITY.SHOCK, target: TARGET.ENEMY, range: 1, power: 5, cost: 2, description: 'Every enemy within 1 takes 5.' },
  // -- Sunpriest --
  solarflare: { id: 'solarflare', name: 'Solar Flare', kind: ABILITY.BOLT, target: TARGET.ENEMY, range: 3, power: 1, cost: 1, description: 'A searing ray: ignores cover.' },
  sanctify: { id: 'sanctify', name: 'Sanctify', kind: ABILITY.SANCTIFY, target: TARGET.ALLY, range: 3, power: 6, cost: 1, description: 'Heals 6 and clears burn and mark from an ally.' },
  dawnward: { id: 'dawnward', name: 'Dawnward', kind: ABILITY.VEIL, target: TARGET.ALLY, range: 2, power: 20, cost: 1, description: 'An ally gains +20 evade for two turns.' },
  radiance: { id: 'radiance', name: 'Radiance', kind: ABILITY.RADIANCE, target: TARGET.ALLY, range: 3, power: 3, cost: 2, description: 'Every ally within 3 heals 3 and stops burning.' },
  // -- Shadecaller --
  shadebolt: { id: 'shadebolt', name: 'Shade Bolt', kind: ABILITY.BOLT, target: TARGET.ENEMY, range: 3, power: 0, cost: 1, description: 'A bolt of shade: ignores cover.' },
  dread: { id: 'dread', name: 'Dread', kind: ABILITY.WITHER, target: TARGET.ENEMY, range: 3, power: 2, cost: 1, description: 'An enemy within 3 loses 2 attack for two turns.' },
  veil: { id: 'veil', name: 'Veil', kind: ABILITY.VEIL, target: TARGET.ALLY, range: 2, power: 15, cost: 1, description: 'An ally gains +15 evade for two turns.' },
  // -- Falconer --
  beakstrike: { id: 'beakstrike', name: 'Beak Strike', kind: ABILITY.STRIKE, target: TARGET.ENEMY, range: 3, power: 0, cost: 1, description: 'The falcon dives: a ranged strike.' },
  harry: { id: 'harry', name: 'Harry', kind: ABILITY.MARK, target: TARGET.ENEMY, range: 3, power: 0, cost: 1, description: 'The falcon harries: +15 hit against the target.' },
  hawkeye: { id: 'hawkeye', name: 'Hawkeye', kind: ABILITY.AIM, target: TARGET.SELF, range: 0, power: 0, cost: 1, description: 'The falcon circles: +15 hit on the next attack.' },
  stoop: { id: 'stoop', name: 'Stoop', kind: ABILITY.PIERCE, target: TARGET.ENEMY, range: 3, power: 2, cost: 1, description: 'A diving strike that ignores half of armor.' },
  // -- boss skills --
  warhorn: { id: 'warhorn', name: 'War Horn', kind: ABILITY.RALLY, target: TARGET.SELF, range: 0, power: 4, cost: 1, description: 'The Warlord\'s cry: +4 damage.' },
  cleave: { id: 'cleave', name: 'Cleave', kind: ABILITY.SHOCK, target: TARGET.ENEMY, range: 1, power: 5, cost: 2, description: 'A wide swing: every enemy within 1 takes 5.' },
  cinderstorm: { id: 'cinderstorm', name: 'Cinder Storm', kind: ABILITY.SHOCK, target: TARGET.ENEMY, range: 3, power: 4, cost: 2, description: 'Embers rain: every enemy within 3 takes 4.' },
  crownfire: { id: 'crownfire', name: 'Crown Fire', kind: ABILITY.BOLT, target: TARGET.ENEMY, range: 4, power: 2, cost: 1, description: 'A burning ray: ignores cover.' },
  undertow: { id: 'undertow', name: 'Undertow', kind: ABILITY.SNARE, target: TARGET.ENEMY, range: 3, power: 0, cost: 1, description: 'Drags at the feet: the target cannot move.' },
  riptide: { id: 'riptide', name: 'Riptide', kind: ABILITY.SHOCK, target: TARGET.ENEMY, range: 2, power: 5, cost: 2, description: 'A surge: every enemy within 2 takes 5.' },
  marrowdrain: { id: 'marrowdrain', name: 'Marrow Drain', kind: ABILITY.DRAIN, target: TARGET.ENEMY, range: 2, power: 4, cost: 1, description: 'Drains 4, healing the user.' },
  gore: { id: 'gore', name: 'Gore', kind: ABILITY.PIERCE, target: TARGET.ENEMY, range: 1, power: 4, cost: 1, description: 'A horn thrust: ignores half of armor.' },
  thunderclap: { id: 'thunderclap', name: 'Thunderclap', kind: ABILITY.SHOCK, target: TARGET.ENEMY, range: 2, power: 4, cost: 2, description: 'A crack of thunder: every enemy within 2 takes 4.' },
  judgement: { id: 'judgement', name: 'Judgement', kind: ABILITY.BOLT, target: TARGET.ENEMY, range: 4, power: 3, cost: 2, description: 'A falling light: ignores cover.' },
  cutpurse: { id: 'cutpurse', name: 'Cutpurse', kind: ABILITY.DRAIN, target: TARGET.ENEMY, range: 1, power: 3, cost: 1, description: 'A quick theft: drains 3 and heals the user.' },
  cinderfall: { id: 'cinderfall', name: 'Cinder Fall', kind: ABILITY.BURN, target: TARGET.ENEMY, range: 3, power: 5, cost: 1, description: 'Sets an enemy burning: 5 now, 3 at each of its turns.' },
};

/** A skill by id (always defined for an id from the tables). */
export function abilityOf(id) {
  return ABILITIES[id];
}

/**
 * The roster: 14 playable classes. `atk` is the base damage a hit deals before armor, `init` its
 * place in the turn order (higher goes earlier), `ap` the action points a turn is worth.
 */
export const CLASSES = {
  warden: {
    id: 'warden',
    name: 'Warden',
    role: 'Front line',
    blurb: 'A line-holder. Tough, hits hard up close.',
    hp: 32,
    move: 3,
    armor: 3,
    atk: 7,
    init: 5,
    ap: 2,
    abilities: ['saber', 'shieldwall', 'shove', 'bulwark'],
  },
  ranger: {
    id: 'ranger',
    name: 'Ranger',
    role: 'Skirmisher',
    blurb: 'Reach and terrain. Sees far, shoots far.',
    hp: 22,
    move: 4,
    armor: 1,
    atk: 6,
    init: 8,
    ap: 2,
    abilities: ['shortbow', 'longbow', 'sidestep', 'snare'],
  },
  emberwright: {
    id: 'emberwright',
    name: 'Emberwright',
    role: 'Caster',
    blurb: 'Keeps the party standing, sets enemies alight.',
    hp: 20,
    move: 3,
    armor: 1,
    atk: 5,
    init: 6,
    ap: 2,
    abilities: ['emberlash', 'mend', 'rally', 'pyre'],
  },
  sentinel: {
    id: 'sentinel',
    name: 'Sentinel',
    role: 'Defender',
    blurb: 'A living wall. Braces, and makes others better.',
    hp: 34,
    move: 3,
    armor: 4,
    atk: 6,
    init: 4,
    ap: 2,
    abilities: ['saber', 'guard', 'shieldbash', 'holdfast'],
  },
  duelist: {
    id: 'duelist',
    name: 'Duelist',
    role: 'Striker',
    blurb: 'Fast, exact, and hard to pin down.',
    hp: 24,
    move: 4,
    armor: 1,
    atk: 8,
    init: 9,
    ap: 2,
    abilities: ['rapier', 'riposte', 'lunge', 'feint'],
  },
  hexer: {
    id: 'hexer',
    name: 'Hexer',
    role: 'Hexer',
    blurb: 'Marks its prey and drains them from afar.',
    hp: 18,
    move: 3,
    armor: 0,
    atk: 4,
    init: 6,
    ap: 2,
    abilities: ['hexmark', 'wither', 'curse', 'gloom'],
  },
  archer: {
    id: 'archer',
    name: 'Archer',
    role: 'Sharpshooter',
    blurb: 'One arrow, one place. Rains them down.',
    hp: 16,
    move: 3,
    armor: 0,
    atk: 5,
    init: 9,
    ap: 2,
    abilities: ['shortbow', 'aim', 'volley', 'hobble'],
  },
  brute: {
    id: 'brute',
    name: 'Brute',
    role: 'Heavy',
    blurb: 'Slow, armored, and it hurts.',
    hp: 26,
    move: 2,
    armor: 3,
    atk: 8,
    init: 3,
    ap: 2,
    abilities: ['maul', 'shove', 'stomp', 'bellow'],
  },
  thornsinger: {
    id: 'thornsinger',
    name: 'Thornsinger',
    role: 'Healer',
    blurb: 'Grows the party back up, thorn by thorn.',
    hp: 20,
    move: 3,
    armor: 1,
    atk: 4,
    init: 7,
    ap: 2,
    abilities: ['thornwhip', 'mend', 'regrowth', 'bloom'],
  },
  windblade: {
    id: 'windblade',
    name: 'Windblade',
    role: 'Assassin',
    blurb: 'Five tiles of movement and a blur where it stood.',
    hp: 20,
    move: 5,
    armor: 0,
    atk: 7,
    init: 11,
    ap: 2,
    abilities: ['gale', 'gust', 'whirl', 'vanish'],
  },
  ironclad: {
    id: 'ironclad',
    name: 'Ironclad',
    role: 'Tank',
    blurb: 'The last thing between the party and the dark.',
    hp: 38,
    move: 2,
    armor: 5,
    atk: 6,
    init: 2,
    ap: 2,
    abilities: ['maul', 'brace', 'taunt', 'quake'],
  },
  sunpriest: {
    id: 'sunpriest',
    name: 'Sunpriest',
    role: 'Support',
    blurb: 'Mends the party and blinds the enemy with light.',
    hp: 22,
    move: 3,
    armor: 1,
    atk: 5,
    init: 6,
    ap: 2,
    abilities: ['solarflare', 'sanctify', 'dawnward', 'radiance'],
  },
  shadecaller: {
    id: 'shadecaller',
    name: 'Shadecaller',
    role: 'Summoner',
    blurb: 'Speaks to what waits in the dark between tiles.',
    hp: 18,
    move: 3,
    armor: 0,
    atk: 5,
    init: 7,
    ap: 2,
    abilities: ['shadebolt', 'hexmark', 'dread', 'veil'],
  },
  falconer: {
    id: 'falconer',
    name: 'Falconer',
    role: 'Scout',
    blurb: 'A falcon finds the weakness in any line.',
    hp: 18,
    move: 4,
    armor: 0,
    atk: 5,
    init: 10,
    ap: 2,
    abilities: ['beakstrike', 'harry', 'hawkeye', 'stoop'],
  },
};

/**
 * The 10 bosses, each guarding one of the campaign's ten chapters. A boss is a class like any
 * other, with `boss: true`, a bigger frame and 3 action points a turn, and the mission that
 * places it also gives its telegraph its patterns.
 */
export const BOSSES = {
  warlord: {
    id: 'warlord',
    name: 'Warlord',
    title: 'Of the War Band',
    boss: true,
    blurb: 'He gathers what the war left and calls it a court.',
    hp: 46,
    move: 3,
    armor: 4,
    atk: 10,
    init: 6,
    ap: 3,
    abilities: ['maul', 'shove', 'warhorn', 'cleave'],
    telegraphs: ['cleave', 'warhorn', 'maul'],
  },
  emberqueen: {
    id: 'emberqueen',
    name: 'Ember Queen',
    title: 'Of the Cinder Court',
    boss: true,
    blurb: 'She was the first fire, and she has never gone out.',
    hp: 40,
    move: 3,
    armor: 2,
    atk: 9,
    init: 7,
    ap: 3,
    abilities: ['emberlash', 'crownfire', 'cinderstorm', 'pyre'],
    telegraphs: ['cinderstorm', 'crownfire', 'emberlash'],
  },
  tidebreaker: {
    id: 'tidebreaker',
    name: 'Tidebreaker',
    title: 'Of the Drowned Ford',
    boss: true,
    blurb: 'The river did not stop it. The river joined it.',
    hp: 44,
    move: 3,
    armor: 3,
    atk: 10,
    init: 5,
    ap: 3,
    abilities: ['maul', 'shove', 'undertow', 'riptide'],
    telegraphs: ['riptide', 'undertow', 'maul'],
  },
  bonecrown: {
    id: 'bonecrown',
    name: 'Bonecrown',
    title: 'Of the Mire Barrow',
    boss: true,
    blurb: 'A king buried standing up, and still waiting.',
    hp: 42,
    move: 3,
    armor: 3,
    atk: 9,
    init: 6,
    ap: 3,
    abilities: ['hexmark', 'curse', 'dread', 'marrowdrain'],
    telegraphs: ['curse', 'marrowdrain', 'dread'],
  },
  stormpike: {
    id: 'stormpike',
    name: 'Stormpike',
    title: 'Of the Beacon',
    boss: true,
    blurb: 'Lightning keeps coming back to the tallest thing.',
    hp: 38,
    move: 4,
    armor: 2,
    atk: 9,
    init: 9,
    ap: 3,
    abilities: ['longbow', 'aim', 'volley', 'thunderclap'],
    telegraphs: ['volley', 'thunderclap', 'longbow'],
  },
  hollowabbot: {
    id: 'hollowabbot',
    name: 'Hollow Abbot',
    title: 'Of the Quiet Cloister',
    boss: true,
    blurb: 'He kept the faith. Something else kept him.',
    hp: 45,
    move: 2,
    armor: 4,
    atk: 9,
    init: 4,
    ap: 3,
    abilities: ['mend', 'rally', 'sanctify', 'gloom'],
    telegraphs: ['gloom', 'sanctify', 'rally'],
  },
  brassbull: {
    id: 'brassbull',
    name: 'Brass Bull',
    title: 'Of the Foundry',
    boss: true,
    blurb: 'It was built to carry the city. It broke the city instead.',
    hp: 50,
    move: 3,
    armor: 5,
    atk: 11,
    init: 3,
    ap: 3,
    abilities: ['maul', 'stomp', 'bellow', 'gore'],
    telegraphs: ['stomp', 'gore', 'bellow'],
  },
  nightmarket: {
    id: 'nightmarket',
    name: 'The Night Market',
    title: 'Of Lantern Street',
    boss: true,
    blurb: 'Every price it names, it has already taken.',
    hp: 40,
    move: 4,
    armor: 2,
    atk: 8,
    init: 8,
    ap: 3,
    abilities: ['rapier', 'feint', 'vanish', 'cutpurse'],
    telegraphs: ['cutpurse', 'feint', 'vanish'],
  },
  ashwarden: {
    id: 'ashwarden',
    name: 'Ash Warden',
    title: 'Of the Caldera Gate',
    boss: true,
    blurb: 'The gate needed a keeper who could not burn.',
    hp: 48,
    move: 3,
    armor: 4,
    atk: 10,
    init: 5,
    ap: 3,
    abilities: ['saber', 'guard', 'quake', 'cinderfall'],
    telegraphs: ['quake', 'cinderfall', 'guard'],
  },
  lastlantern: {
    id: 'lastlantern',
    name: 'The Last Lantern',
    title: 'Of Emberwatch',
    boss: true,
    blurb: 'The light at the end of the campaign. It is not warm.',
    hp: 55,
    move: 3,
    armor: 4,
    atk: 11,
    init: 7,
    ap: 3,
    abilities: ['solarflare', 'radiance', 'dread', 'judgement'],
    telegraphs: ['judgement', 'radiance', 'dread'],
  },
};

/**
 * The four enemy archetypes the war bands are made of. They are not playable and not counted in
 * the 14, but they are classes like the rest, so the engine treats everyone the same.
 */
export const ENEMY_CLASSES = {
  raider: {
    id: 'raider',
    name: 'Raider',
    role: 'War band',
    hp: 16,
    move: 3,
    armor: 1,
    atk: 5,
    init: 6,
    ap: 2,
    abilities: ['saber'],
  },
  archer: {
    id: 'archer',
    name: 'Archer',
    role: 'War band',
    hp: 13,
    move: 3,
    armor: 0,
    atk: 5,
    init: 8,
    ap: 2,
    abilities: ['shortbow'],
  },
  brute: {
    id: 'brute',
    name: 'Brute',
    role: 'War band',
    hp: 24,
    move: 2,
    armor: 3,
    atk: 7,
    init: 3,
    ap: 2,
    abilities: ['maul'],
  },
  hexer: {
    id: 'hexer',
    name: 'Hexer',
    role: 'War band',
    hp: 13,
    move: 3,
    armor: 0,
    atk: 4,
    init: 7,
    ap: 2,
    abilities: ['hexmark', 'curse'],
  },
};

/** Every class template by id: the 14 classes, the 10 bosses and the 4 enemy archetypes. */
export const ALL_CLASSES = { ...CLASSES, ...ENEMY_CLASSES, ...BOSSES };

/** A fresh copy of a class template, safe to put in a battle and change there. */
export function classOf(id) {
  const template = ALL_CLASSES[id];
  return { ...template, abilities: [...template.abilities] };
}

/** The telegraph patterns of a boss, or an empty list for an ordinary unit. */
export function telegraphsOf(id) {
  return ALL_CLASSES[id]?.telegraphs ? [...ALL_CLASSES[id].telegraphs] : [];
}
