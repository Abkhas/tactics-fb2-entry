// The battle engine: the rules of a fight in one object. It builds a battle from a mission and
// a drafted party, runs the action-point turn economy, resolves every skill kind, keeps the boss
// telegraph and phase change, and records the exact ledger numbers. It knows nothing about
// drawing or input: render.js paints it, ui.js drives it, ai.js decides enemy turns.

import { AP, COMBO, CRIT, COUNTER, FIRE, HIT, MORALE } from './config.js';
import { createRandom } from './random.js';
import { ABILITY, TARGET, abilityOf, classOf, telegraphsOf } from './units.js';
import { PARTY_SPOTS } from './missions.js';

const BLOCKED = new Set(['#', 'w']);

/** Terrain a position stands on, or '.' off the board. */
export function terrainAt(battle, x, y) {
  if (x < 0 || y < 0 || x >= battle.cols || y >= battle.rows) return '#';
  return battle.terrain[y][x];
}

/** True when a tile can be walked on and is not occupied by a living unit. */
export function isFree(battle, x, y, ignoreId = null) {
  if (BLOCKED.has(terrainAt(battle, x, y))) return false;
  return !battle.units.some((u) => !u.dead && u.id !== ignoreId && u.x === x && u.y === y);
}

/** The living unit on a tile, or null. */
export function unitAt(battle, x, y) {
  return battle.units.find((u) => !u.dead && u.x === x && u.y === y) ?? null;
}

/** Chebyshev distance, the board's metric: every step is one tile in any direction. */
export function distance(a, b) {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/** A unit's display name, unique inside its battle ("Hexer 2" for a second one). */
function uniqueName(units, base) {
  const same = units.filter((u) => u.name === base || u.name.startsWith(`${base} `)).length;
  return same === 0 ? base : `${base} ${same + 1}`;
}

/** Build a unit from a class id: stats from the roster, then the battle's own state. */
function makeUnit(battle, classId, side, x, y, index) {
  const cls = classOf(classId);
  const name = uniqueName(battle.units, side === 'player' ? cls.name : cls.name);
  const unit = {
    id: `u${battle.nextId++}`,
    classId,
    className: cls.name,
    name,
    side,
    boss: cls.boss === true,
    title: cls.title ?? '',
    x,
    y,
    hp: cls.hp,
    maxHp: cls.hp,
    atk: cls.atk,
    armor: cls.armor,
    move: cls.move,
    init: cls.init + index * 0.01,
    ap: AP.perTurn,
    maxAp: cls.boss ? AP.boss : AP.perTurn,
    abilities: cls.abilities,
    telegraphs: telegraphsOf(classId),
    statuses: {},
    hasMoved: false,
    moveBonus: 0,
    aimBonus: 0,
    intent: null,
    patternStep: 0,
    enraged: false,
    dead: false,
  };
  return unit;
}

/**
 * Build a battle for a mission from a drafted party (class ids, one per slot) and a seed.
 * The enemy roster comes from the mission; the seed makes every roll repeatable.
 */
export function createBattle(mission, partyIds, seed = 7) {
  const battle = {
    mission,
    cols: mission.cols,
    rows: mission.rows,
    terrain: [...mission.terrain],
    units: [],
    nextId: 0,
    round: 1,
    turnOrder: [],
    turnIndex: 0,
    activeId: null,
    phase: 'player',
    random: createRandom(seed + mission.chapter * 977),
    floating: [],
    log: [],
    outcome: null,
    goal: mission.goal,
    turnLimit: mission.turnLimit,
    seed,
    // The ember line starts at the enemy edge and sweeps toward the party, one column a round.
    fire: { col: mission.cols - 1 },
    morale: { player: MORALE.start, enemy: MORALE.start },
    ledger: {
      rounds: 0,
      kills: 0,
      dmgDealt: 0,
      dmgTaken: 0,
      hits: 0,
      misses: 0,
      crits: 0,
      heals: 0,
      apSpent: 0,
      counters: 0,
      partyStart: partyIds.length,
      partyEnd: partyIds.length,
      enemiesStart: mission.enemies.length,
      enemiesEnd: mission.enemies.length,
    },
  };
  partyIds.forEach((classId, i) => {
    const spot = PARTY_SPOTS[i] ?? PARTY_SPOTS[PARTY_SPOTS.length - 1];
    battle.units.push(makeUnit(battle, classId, 'player', spot.x, spot.y, i));
  });
  mission.enemies.forEach((e, i) => {
    const unit = makeUnit(battle, e.classId, 'enemy', e.x, e.y, i);
    if (e.classId === mission.boss) {
      unit.name = mission.bossName ?? unit.name;
      unit.intent = null;
    }
    battle.units.push(unit);
  });
  battle.ledger.enemiesStart = battle.units.filter((u) => u.side === 'enemy').length;
  startRound(battle);
  return battle;
}

/**
 * The ember line: it advances one column a round from the enemy edge toward the party and
 * stops before the party's plaza. Whoever stands on it burns, on either side, and catches
 * fire: the priced orders then decide whether they can afford to step off it.
 */
function advanceEmber(battle) {
  if (!battle.fire) return;
  if (battle.fire.col > FIRE.minCol) battle.fire.col -= 1;
  for (const u of battle.units) {
    if (u.dead || u.x !== battle.fire.col) continue;
    damageUnit(battle, u, FIRE.dmg, null, { color: '#d9662f', label: `-${FIRE.dmg} EMBER`, size: 13 });
    if (!u.dead) {
      u.statuses.burn = { turns: FIRE.burnTurns, amount: FIRE.burn };
      logEvent(battle, `${u.name} burns on the ember line.`);
    }
    if (battle.phase === 'over') return;
  }
}

/** Sort this round's living units by initiative and make the first one active. */
export function startRound(battle) {
  // The fire moves after the first round, so round one opens on the board as placed.
  if (battle.round > 1) advanceEmber(battle);
  if (battle.phase === 'over') return;
  const alive = battle.units.filter((u) => !u.dead);
  battle.turnOrder = [...alive].sort((a, b) => {
    if (b.init !== a.init) return b.init - a.init;
    if (a.side !== b.side) return a.side === 'player' ? -1 : 1;
    return a.id.localeCompare(b.id);
  });
  battle.turnIndex = 0;
  battle.ledger.rounds = battle.round;
  // Every living boss names its next order now, so the telegraph shows during the whole round
  // before it acts.
  for (const u of alive) {
    if (u.boss) pickIntent(battle, u);
  }
  beginTurn(battle, battle.turnOrder[0]);
}

/** Start a unit's turn: AP refresh, burn tick, statuses count down at their owner's turn start. */
export function beginTurn(battle, unit) {
  if (!unit || unit.dead) {
    nextTurn(battle);
    return;
  }
  battle.activeId = unit.id;
  battle.phase = unit.side === 'player' ? 'player' : 'enemy';
  unit.ap = unit.maxAp;
  unit.hasMoved = false;
  unit.moveBonus = 0;
  unit.aimBonus = 0;
  applyTurnStart(battle, unit);
  if (unit.dead) nextTurn(battle);
}

/** Burn damage and status decay at the start of a unit's turn. */
function applyTurnStart(battle, unit) {
  const s = unit.statuses;
  if (s.burn) {
    damageUnit(battle, unit, s.burn.amount, null, { source: 'burn' });
    s.burn.turns -= 1;
    if (s.burn.turns <= 0) delete s.burn;
  }
  if (s.braced) delete s.braced; // brace covers until your next turn
  for (const key of ['rally', 'mark', 'evade', 'wither', 'snare']) {
    if (s[key]) {
      s[key].turns -= 1;
      if (s[key].turns <= 0) delete s[key];
    }
  }
}

/** The active unit's turn is over: advance the order, or start the next round. */
export function nextTurn(battle) {
  if (battle.phase === 'over') return;
  const active = activeUnitOf(battle);
  if (active) active.intent = active.boss ? active.intent : null;
  battle.turnIndex += 1;
  while (battle.turnIndex < battle.turnOrder.length && battle.turnOrder[battle.turnIndex].dead) {
    battle.turnIndex += 1;
  }
  if (battle.turnIndex >= battle.turnOrder.length) {
    battle.round += 1;
    if (battle.goal === 'hold' && battle.round > battle.turnLimit) {
      finish(battle, true);
      return;
    }
    if (battle.round > battle.turnLimit + 4) {
      finish(battle, false);
      return;
    }
    startRound(battle);
    return;
  }
  beginTurn(battle, battle.turnOrder[battle.turnIndex]);
}

/** The unit whose turn it is, if any. */
export function activeUnitOf(battle) {
  return battle.units.find((u) => u.id === battle.activeId && !u.dead) ?? null;
}

/** End the active unit's turn early. */
export function endTurn(battle) {
  const unit = activeUnitOf(battle);
  if (!unit || battle.phase === 'over') return;
  unit.ap = 0;
  nextTurn(battle);
}

/** Movement destinations: every free tile reachable within the unit's movement. */
export function moveTiles(battle, unit) {
  if (unit.statuses?.snare) return new Set();
  const reach = unit.move + unit.moveBonus;
  const seen = new Map([[`${unit.x},${unit.y}`, 0]]);
  const out = new Set();
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.cost >= reach) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const key = `${nx},${ny}`;
      if (seen.has(key)) continue;
      if (BLOCKED.has(terrainAt(battle, nx, ny))) continue;
      if (!isFree(battle, nx, ny, unit.id)) continue;
      seen.set(key, cur.cost + 1);
      out.add(key);
      queue.push({ x: nx, y: ny, cost: cur.cost + 1 });
    }
  }
  return out;
}

/** Move the active unit to a reachable tile for 1 AP (once a turn). */
export function moveUnit(battle, unit, x, y) {
  if (battle.phase === 'over' || unit.hasMoved || unit.ap < AP.move) return false;
  if (!moveTiles(battle, unit).has(`${x},${y}`)) return false;
  unit.x = x;
  unit.y = y;
  unit.hasMoved = true;
  unit.ap -= AP.move;
  battle.ledger.apSpent += AP.move;
  if (unit.ap <= 0) nextTurn(battle);
  return true;
}

/** Every tile a single-target ability could aim at (units included). */
export function targetTiles(battle, unit, ability) {
  const out = new Set();
  if (ability.target === TARGET.SELF || ability.range === 0) return out;
  for (const other of battle.units) {
    if (other.dead || other.id === unit.id) continue;
    const wantEnemy = ability.target === TARGET.ENEMY;
    if (wantEnemy !== (other.side !== unit.side)) continue;
    if (distance(unit, other) <= ability.range) out.add(`${other.x},${other.y}`);
  }
  return out;
}

/** True when the ability hits every unit in range and needs no target. */
export function isAreaAbility(ability) {
  return [ABILITY.SHOCK, ABILITY.BLOOM, ABILITY.RADIANCE, ABILITY.TAUNT].includes(ability.kind);
}

/** Terrain cover of a defender's tile, as a hit term. */
function coverTerm(battle, target) {
  const code = terrainAt(battle, target.x, target.y);
  if (code === 'r') return { label: 'Ruins cover', value: HIT.ruins };
  if (code === 'f') return { label: 'Forest cover', value: HIT.forest };
  return null;
}

/** Whether any other ally of the attacker stands beside the target (a flank). */
function isFlanked(battle, attacker, target) {
  return battle.units.some(
    (u) => !u.dead && u.id !== attacker.id && u.side === attacker.side && distance(u, target) === 1,
  );
}

/** A side's morale, 0-100. */
export function moraleOf(battle, side) {
  return battle.morale?.[side] ?? MORALE.start;
}

/** Move a side's morale, clamped to the track. */
function shiftMorale(battle, side, delta) {
  if (!battle.morale || !side) return;
  battle.morale[side] = Math.max(0, Math.min(100, battle.morale[side] + delta));
}

/** The hit term a side's morale adds right now. */
function moraleTerm(battle, side) {
  const m = moraleOf(battle, side);
  if (m >= MORALE.high) return { label: 'High morale', value: MORALE.highBonus };
  if (m <= MORALE.broken) return { label: 'Broken morale', value: MORALE.brokenPenalty };
  if (m <= MORALE.shaken) return { label: 'Shaken morale', value: MORALE.shakenPenalty };
  return { label: 'Morale', value: 0 };
}

/** Why an order on this target combos, if it does: a marked or burning foe is easy to exploit. */
function comboOf(target) {
  if (target?.statuses?.burn) return 'burning';
  if (target?.statuses?.mark) return 'marked';
  return null;
}

/**
 * The exact strike preview: the hit chance with every term that made it, the damage range, and
 * the kill chance. This is the same math the resolution uses, so what the panel shows is what
 * the dice see.
 */
export function previewAbility(battle, unit, abilityId, tx, ty) {
  const ability = abilityOf(abilityId);
  const target = unitAt(battle, tx, ty);
  const terms = [];
  if (!ability) return null;
  if (ability.kind === ABILITY.HEAL || ability.kind === ABILITY.SANCTIFY || ability.kind === ABILITY.BLOOM) {
    const heal = ability.power + Math.round(unit.atk / 3);
    return {
      abilityId,
      kind: 'heal',
      targetId: target?.id,
      hit: 100,
      base: 100,
      terms: [],
      dmgMin: heal,
      dmgMax: heal,
      kill: 0,
      label: `+${heal} HP`,
    };
  }
  if (!target) return null;
  const dist = distance(unit, target);
  // No preview for a target the order cannot reach or legally aim at.
  if (ability.target === TARGET.ENEMY && target.side === unit.side) return null;
  if (ability.target === TARGET.ALLY && target.side !== unit.side) return null;
  if (dist > ability.range) return null;
  const ranged = dist > 1;
  const base = ranged ? HIT.baseRanged : HIT.baseMelee;
  let hit = base;
  terms.push({ label: ranged ? 'Ranged base' : 'Melee base', value: base });
  const cover = coverTerm(battle, target);
  if (cover) {
    hit += cover.value;
    terms.push(cover);
  }
  if (terrainAt(battle, target.x, target.y) === 'h') {
    hit += HIT.hillTarget;
    terms.push({ label: 'Target on hill', value: HIT.hillTarget });
  }
  if (terrainAt(battle, unit.x, unit.y) === 'h') {
    hit += HIT.hillAttacker;
    terms.push({ label: 'Attacker on hill', value: HIT.hillAttacker });
  }
  if (dist >= HIT.longShotAt) {
    hit += HIT.longShot;
    terms.push({ label: 'Long shot', value: HIT.longShot });
  }
  if (target.statuses?.mark) {
    hit += HIT.marked;
    terms.push({ label: 'Marked', value: HIT.marked });
  }
  const flanked = isFlanked(battle, unit, target);
  if (flanked) {
    hit += HIT.flank;
    terms.push({ label: 'Flanked', value: HIT.flank });
  }
  if (unit.aimBonus) {
    hit += unit.aimBonus;
    terms.push({ label: 'Aimed', value: unit.aimBonus });
  }
  const morale = moraleTerm(battle, unit.side);
  if (morale.value !== 0) {
    hit += morale.value;
    terms.push(morale);
  }
  const combo = comboOf(target);
  if (combo) {
    hit += COMBO.hit;
    terms.push({ label: `Combo · ${combo}`, value: COMBO.hit });
  }
  if (target.statuses?.evade) {
    hit -= target.statuses.evade.amount;
    terms.push({ label: 'Target evading', value: -target.statuses.evade.amount });
  }
  hit = Math.max(HIT.min, Math.min(HIT.max, hit));
  // A flanked shot never reads below 90: the floor is a real term, so the breakdown still adds up.
  if (flanked && hit < HIT.flankFloor) {
    terms.push({ label: 'Flank floor', value: HIT.flankFloor - hit });
    hit = HIT.flankFloor;
  }

  const power = ability.power ?? 0;
  const rally = unit.statuses?.rally?.amount ?? 0;
  const wither = unit.statuses?.wither?.amount ?? 0;
  const raw = unit.atk + power + rally - wither - target.armor + (combo ? COMBO.dmg : 0);
  const dmgMin = Math.max(1, raw - 2);
  const dmgMax = Math.max(1, raw + 2);
  const critMin = Math.max(1, Math.floor(dmgMin * CRIT.mult));
  const kill = killChance(hit, target.hp, dmgMin, dmgMax, critMin, Math.max(1, Math.floor(dmgMax * CRIT.mult)));
  return {
    abilityId,
    kind: ability.kind === ABILITY.HEAL ? 'heal' : 'attack',
    targetId: target.id,
    hit,
    base,
    terms,
    dmgMin,
    dmgMax,
    kill,
    combo,
    label: '',
  };
}

/** Chance the hit lands and the damage roll (or a crit) takes the target down. */
function killChance(hit, hp, min, max, critMin, critMax) {
  const p = (hit / 100);
  const range = max - min + 1;
  const normal = hp <= min ? 1 : hp > max ? 0 : (max - hp + 1) / range;
  const critRange = critMax - critMin + 1;
  const crit = hp <= critMin ? 1 : hp > critMax ? 0 : (critMax - hp + 1) / critRange;
  return Math.round(p * (normal * (1 - CRIT.chance / 100) + crit * (CRIT.chance / 100)) * 100);
}

/** A floating combat number on a tile. */
function float(battle, x, y, label, color, size = 15) {
  battle.floating.push({ x, y, text: label, color, t: 1, size });
  // Keep only the newest few: older numbers would pile up on one tile.
  if (battle.floating.length > 10) battle.floating.splice(0, battle.floating.length - 10);
}

/** Note something in the battle log. */
function logEvent(battle, line) {
  battle.log.push(line);
}

/** Apply damage to a unit, with brace and shield, and record it. */
export function damageUnit(battle, unit, amount, source, opts = {}) {
  let dmg = Math.max(0, Math.round(amount));
  if (unit.statuses?.braced) dmg = Math.ceil(dmg / 2);
  const shield = unit.statuses?.shield?.amount ?? 0;
  if (shield > 0) {
    const absorbed = Math.min(shield, dmg);
    unit.statuses.shield.amount -= absorbed;
    dmg -= absorbed;
    if (unit.statuses.shield.amount <= 0) delete unit.statuses.shield;
  }
  unit.hp = Math.max(0, unit.hp - dmg);
  if (opts.ledger !== false && source) {
    if (source.side === 'player') battle.ledger.dmgDealt += dmg;
    else battle.ledger.dmgTaken += dmg;
  } else if (opts.ledger !== false && !source && unit.side === 'player') {
    battle.ledger.dmgTaken += dmg;
  }
  float(battle, unit.x, unit.y, opts.label ?? `-${dmg}`, opts.color ?? (source?.side === 'player' ? PALETTE_HIT : PALETTE_KILL), opts.size ?? 15);
  if (unit.hp <= 0 && !unit.dead) {
    unit.dead = true;
    unit.intent = null;
    if (source?.side === 'player') battle.ledger.kills += 1;
    shiftMorale(battle, unit.side, MORALE.death);
    logEvent(battle, `${unit.name} falls.`);
    checkOutcome(battle);
  } else if (opts.checkBoss !== false) {
    checkBossPhase(battle, unit);
  }
  return dmg;
}

// The two damage colours, kept local so battle.js has no drawing dependency.
const PALETTE_HIT = '#2e8b57';
const PALETTE_KILL = '#b3282d';

/** A boss at half health changes phase: angrier, and its telegraph switches to its big order. */
function checkBossPhase(battle, unit) {
  if (!unit.boss || unit.enraged || unit.dead) return;
  if (unit.hp <= unit.maxHp / 2) {
    unit.enraged = true;
    unit.atk += 2;
    logEvent(battle, `${unit.name} changes phase: the air goes heavy.`);
    float(battle, unit.x, unit.y, 'ENRAGED', '#7a2a8a', 13);
  }
}

/** Heal a unit, capped at its maximum, and record it. */
function healUnit(battle, unit, amount) {
  const healed = Math.min(unit.maxHp - unit.hp, Math.max(0, Math.round(amount)));
  unit.hp += healed;
  if (healed > 0) {
    battle.ledger.heals += healed;
    float(battle, unit.x, unit.y, `+${healed}`, PALETTE_HIT);
  }
  return healed;
}

/** Roll a hit against a previewed chance. */
function rollsHit(battle, chance) {
  return battle.random() * 100 < chance;
}

/** One attack from `unit` on `target` with `ability`: the roll, the damage, the crit, the counter. */
function strike(battle, unit, ability, target, chance) {
  const rally = unit.statuses?.rally?.amount ?? 0;
  const wither = unit.statuses?.wither?.amount ?? 0;
  const raw = unit.atk + (ability.power ?? 0) + rally - wither - target.armor + (comboOf(target) ? COMBO.dmg : 0);
  if (rollsHit(battle, chance)) {
    shiftMorale(battle, unit.side, MORALE.hit);
    const variance = Math.floor(battle.random() * 5) - 2;
    let dmg = Math.max(1, raw + variance);
    const crit = battle.random() * 100 < CRIT.chance;
    if (crit) {
      dmg = Math.max(1, Math.floor(dmg * CRIT.mult));
      battle.ledger.crits += 1;
      float(battle, target.x, target.y, 'CRIT', '#d98324', 12);
    }
    battle.ledger.hits += 1;
    const wasAlive = !target.dead;
    const dealt = damageUnit(battle, target, dmg, unit, { color: crit ? '#d98324' : PALETTE_HIT, size: crit ? 19 : 15 });
    if (wasAlive && target.dead) shiftMorale(battle, unit.side, MORALE.kill);
    // A surviving enemy with a melee weapon answers back.
    if (!target.dead && target.side !== unit.side && distance(unit, target) <= 1) {
      const counterAbility = target.abilities.map(abilityOf).find((a) => a && a.range === 1 && a.target === TARGET.ENEMY && a.kind === ABILITY.STRIKE);
      if (counterAbility) {
        const cdmg = Math.max(1, Math.floor(dealt * COUNTER.share) - unit.armor);
        battle.ledger.counters += 1;
        damageUnit(battle, unit, cdmg, target, { color: PALETTE_KILL, size: 12 });
        float(battle, target.x, target.y, 'COUNTER', PALETTE_KILL, 10);
      }
    }
  } else {
    battle.ledger.misses += 1;
    shiftMorale(battle, unit.side, MORALE.miss);
    float(battle, target.x, target.y, 'MISS', '#8b8378', 14);
  }
}

/** Push a unit one tile directly away from the source, when the tile is free. */
function shoveAway(battle, source, target) {
  const dx = Math.sign(target.x - source.x);
  const dy = Math.sign(target.y - source.y);
  const nx = target.x + dx;
  const ny = target.y + dy;
  if (isFree(battle, nx, ny, target.id)) {
    target.x = nx;
    target.y = ny;
    return true;
  }
  return false;
}

/**
 * Use an ability: pay its AP, apply every effect of its kind, and end the turn at 0 AP.
 * Returns true when the order went off.
 */
export function useAbility(battle, unit, abilityId, tx, ty) {
  if (battle.phase === 'over') return false;
  const ability = abilityOf(abilityId);
  if (!ability || unit.ap < ability.cost) return false;
  // An order without a tile aims at its own user for self and ally kinds (range 0).
  const target = tx === null || tx === undefined ? (ability.target === TARGET.SELF || (ability.target === TARGET.ALLY && ability.range === 0) ? unit : null) : unitAt(battle, tx, ty);
  const dist = target ? distance(unit, target) : 0;

  // Validate the target of a single-target order.
  if (!isAreaAbility(ability) && ability.target !== TARGET.SELF) {
    if (!target) return false;
    if (ability.target === TARGET.ENEMY && target.side === unit.side) return false;
    if (ability.target === TARGET.ALLY && target.side !== unit.side) return false;
    if (dist > ability.range) return false;
  }

  const chance = target && !isAreaAbility(ability) && ability.target === TARGET.ENEMY ? previewAbility(battle, unit, abilityId, target.x, target.y).hit : 100;
  let wentOff = true;
  switch (ability.kind) {
    case ABILITY.STRIKE:
    case ABILITY.BOLT:
    case ABILITY.PIERCE:
      strike(battle, unit, ability, target, chance);
      break;
    case ABILITY.DRAIN: {
      const before = battle.ledger.dmgDealt;
      strike(battle, unit, ability, target, chance);
      healUnit(battle, unit, Math.floor((battle.ledger.dmgDealt - before) / 2));
      break;
    }
    case ABILITY.HEAL:
      healUnit(battle, target, ability.power + Math.round(unit.atk / 3));
      break;
    case ABILITY.SANCTIFY:
      healUnit(battle, target, ability.power + Math.round(unit.atk / 3));
      delete target.statuses.burn;
      delete target.statuses.mark;
      break;
    case ABILITY.RALLY:
      target.statuses.rally = { turns: 3, amount: ability.power };
      float(battle, target.x, target.y, `+${ability.power} ATK`, '#c8912f');
      break;
    case ABILITY.MARK:
      target.statuses.mark = { turns: 2 };
      float(battle, target.x, target.y, 'MARKED', '#8a4fbf');
      break;
    case ABILITY.SHOVE:
      damageUnit(battle, target, ability.power + Math.round(unit.atk / 3) - target.armor, unit);
      if (!target.dead && shoveAway(battle, unit, target)) float(battle, target.x, target.y, 'PUSHED', '#8b8378', 11);
      break;
    case ABILITY.BURN:
      damageUnit(battle, target, ability.power + Math.round(unit.atk / 3) - target.armor, unit);
      if (!target.dead) target.statuses.burn = { turns: 2, amount: Math.max(2, ability.power - 1) };
      float(battle, target.x, target.y, 'BURNING', '#d9662f', 11);
      break;
    case ABILITY.SNARE:
      target.statuses.snare = { turns: 2 };
      float(battle, target.x, target.y, 'SNARED', '#7a5a3a', 11);
      break;
    case ABILITY.WITHER:
      target.statuses.wither = { turns: 3, amount: ability.power };
      float(battle, target.x, target.y, `-${ability.power} ATK`, '#6d4a7a', 11);
      break;
    case ABILITY.VEIL:
      target.statuses.evade = { turns: 3, amount: ability.power };
      float(battle, target.x, target.y, `+${ability.power} EVA`, '#1f7f8c', 11);
      break;
    case ABILITY.GUARD:
      unit.statuses.braced = true;
      float(battle, unit.x, unit.y, 'BRACED', '#3f74c9', 12);
      break;
    case ABILITY.STEP:
      unit.moveBonus += 2;
      unit.hasMoved = false;
      float(battle, unit.x, unit.y, '+2 MOVE', '#c8912f', 11);
      break;
    case ABILITY.AIM:
      unit.aimBonus = 15;
      float(battle, unit.x, unit.y, '+15 HIT', '#c8912f', 11);
      break;
    case ABILITY.SHOCK: {
      for (const other of battle.units) {
        if (other.dead || other.side === unit.side) continue;
        if (distance(unit, other) <= ability.range) {
          const dmg = Math.max(1, ability.power + Math.round(unit.atk / 2) - Math.round(other.armor / 2));
          damageUnit(battle, other, dmg, unit, { size: 13 });
        }
      }
      break;
    }
    case ABILITY.BLOOM: {
      for (const other of battle.units) {
        if (other.dead || other.side !== unit.side) continue;
        if (distance(unit, other) <= ability.range) healUnit(battle, other, ability.power);
      }
      break;
    }
    case ABILITY.RADIANCE: {
      for (const other of battle.units) {
        if (other.dead || other.side !== unit.side) continue;
        if (distance(unit, other) <= ability.range) {
          healUnit(battle, other, ability.power);
          delete other.statuses.burn;
        }
      }
      break;
    }
    case ABILITY.TAUNT: {
      unit.statuses.braced = true;
      for (const other of battle.units) {
        if (other.dead || other.side === unit.side) continue;
        if (distance(unit, other) <= ability.range) other.statuses.mark = { turns: 2 };
      }
      float(battle, unit.x, unit.y, 'TAUNT', '#b8384a', 12);
      break;
    }
    default:
      wentOff = false;
  }
  if (!wentOff) return false;
  unit.ap -= ability.cost;
  battle.ledger.apSpent += ability.cost;
  // A counter-attack can kill the user mid-turn: the turn passes either way.
  if (battle.phase !== 'over' && (unit.dead || unit.ap <= 0)) nextTurn(battle);
  return true;
}

/** Choose the boss's next order at the start of its turn, from its telegraph pattern. */
export function pickIntent(battle, boss) {
  const list = boss.telegraphs.length > 0 ? boss.telegraphs : boss.abilities;
  const step = boss.patternStep ?? 0;
  boss.patternStep = step + 1;
  const abilityId = list[step % list.length] ?? boss.abilities[0];
  const target = nearestEnemy(battle, boss);
  boss.intent = { abilityId, targetId: target?.id ?? null };
  return boss.intent;
}

/** The closest living unit on the other side, preferring the weakest at equal distance. */
export function nearestEnemy(battle, unit) {
  let best = null;
  for (const other of battle.units) {
    if (other.dead || other.side === unit.side) continue;
    const d = distance(unit, other);
    if (!best || d < best.d || (d === best.d && other.hp < best.u.hp)) best = { u: other, d };
  }
  return best?.u ?? null;
}

/** Check victory/defeat after any change: a goal reached or a side wiped out. */
export function checkOutcome(battle) {
  if (battle.phase === 'over') return;
  const players = battle.units.filter((u) => !u.dead && u.side === 'player');
  const enemies = battle.units.filter((u) => !u.dead && u.side === 'enemy');
  if (players.length === 0) {
    finish(battle, false);
    return;
  }
  if (battle.goal === 'slay') {
    const bossAlive = enemies.some((u) => u.boss);
    if (!bossAlive) finish(battle, true);
    return;
  }
  if (enemies.length === 0) finish(battle, true);
}

/** Close the battle with an outcome, and fill the ledger's closing numbers. */
export function finish(battle, won) {
  if (battle.phase === 'over') return;
  battle.phase = 'over';
  battle.outcome = won ? 'won' : 'lost';
  battle.ledger.partyEnd = battle.units.filter((u) => !u.dead && u.side === 'player').length;
  battle.ledger.enemiesEnd = battle.units.filter((u) => !u.dead && u.side === 'enemy').length;
  battle.ledger.rounds = battle.round;
}

/** Tick the floating numbers; remove the spent ones. */
export function tickFloating(battle, dt) {
  for (const f of battle.floating) f.t -= dt;
  battle.floating = battle.floating.filter((f) => f.t > 0);
}

/** The ledger rows shown on the victory sheet: label and exact value. */
export function ledgerRows(battle) {
  const l = battle.ledger;
  return [
    ['Rounds fought', String(l.rounds)],
    ['Enemies defeated', `${l.kills} of ${l.enemiesStart}`],
    ['Damage dealt', String(l.dmgDealt)],
    ['Damage taken', String(l.dmgTaken)],
    ['Hits landed', String(l.hits)],
    ['Attacks missed', String(l.misses)],
    ['Critical hits', String(l.crits)],
    ['Counter-attacks', String(l.counters)],
    ['Healing done', String(l.heals)],
    ['Action points spent', String(l.apSpent)],
    ['Party survivors', `${l.partyEnd} of ${l.partyStart}`],
    ['Final morale', `${Math.round(battle.morale?.player ?? MORALE.start)} / ${Math.round(battle.morale?.enemy ?? MORALE.start)}`],
  ];
}
