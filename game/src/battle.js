// The battle engine: one fight's whole state and rules, with no drawing and no browser in it.
// It builds a battle from a mission, runs the turn order (initiative), and resolves every action:
// moving along a path, using an ability (damage, heal, mark, burn, push, guard), counter-attacks,
// burns at a unit's turn start, and the mission's goal and defeat conditions. The UI (ui.js)
// reads the state and calls these functions; the AI (ai.js) plans with the same helpers.

import { COUNTER, CRIT, HIT } from './config.js';
import { createBoard, distance, lineOfSight, neighbors, passable, pathTo, reachable, terrainAt, tileAt } from './board.js';
import { chance, createRandom } from './random.js';
import { ABILITIES, classOf } from './units.js';
import { counterChance, damageOf, hitChance, isMelee, shoveDirection } from './combat.js';

export const SIDE = { PLAYER: 'player', ENEMY: 'enemy' };
export const PHASE = { INTRO: 'intro', PLAYER: 'player', ENEMY: 'enemy', WON: 'won', LOST: 'lost' };

let nextUnitId = 1;

/** A battle unit from a class id, at a tile, on a side. */
function makeUnit(classId, x, y, side) {
  const template = classOf(classId);
  return {
    id: nextUnitId++,
    classId,
    name: template.name,
    side,
    x,
    y,
    hp: template.hp,
    maxHp: template.hp,
    armor: template.armor,
    atk: template.atk,
    move: template.move,
    init: template.init,
    abilities: template.abilities,
    moved: false,
    acted: false,
    guarding: false,
    rally: 0,
    rallyTurns: 0,
    marked: 0,
    burn: 0,
    burnTurns: 0,
    flanked: false,
    extraMove: 0,
  };
}

/**
 * Build a battle from a mission: its board, the party, the enemies, the turn order (every unit
 * by initiative, highest first, ties by id), and the mission's goal. The order is a list of ids;
 * `queue` is the rest of the round after the current unit.
 */
export function createBattle(mission, seed) {
  const board = createBoard(mission.cols, mission.rows, mission.terrain);
  const units = [];
  for (const spot of mission.party) units.push(makeUnit(spot.classId, spot.x, spot.y, SIDE.PLAYER));
  for (const spot of mission.enemies) units.push(makeUnit(spot.classId, spot.x, spot.y, SIDE.ENEMY));
  const order = [...units].sort((a, b) => b.init - a.init || a.id - b.id).map((u) => u.id);
  return {
    mission,
    board,
    units,
    order,
    queue: order.slice(1),
    activeId: order[0],
    round: 1,
    phase: PHASE.INTRO,
    random: createRandom(seed ?? 1),
    log: [],
    result: null,
    pending: null,
    turnCount: 0,
  };
}

export function unitById(battle, id) {
  return battle.units.find((u) => u.id === id) ?? null;
}

export function activeUnit(battle) {
  return unitById(battle, battle.activeId);
}

export function alive(battle) {
  return battle.units.filter((u) => u.hp > 0);
}

export function unitsOf(battle, side) {
  return alive(battle).filter((u) => u.side === side);
}

export function isOver(battle) {
  return battle.phase === PHASE.WON || battle.phase === PHASE.LOST;
}

/** Whether the tile is free for a unit to stand on: passable and no living unit there. */
export function freeTile(battle, x, y, ignoreId) {
  if (!passable(battle.board, x, y)) return false;
  return !alive(battle).some((u) => u.id !== ignoreId && u.x === x && u.y === y);
}

/** The tiles a unit can reach this turn: its move plus any free extra movement, minus what it spent. */
export function moveBudget(unit) {
  return unit.moved ? 0 : unit.move + unit.extraMove;
}

export function reachableFor(battle, unit) {
  if (moveBudget(unit) <= 0) return new Map();
  return reachable(battle.board, unit.x, unit.y, moveBudget(unit), (x, y) => !freeTile(battle, x, y, unit.id));
}

/** The path a unit would take to a tile, or null when it is not reachable. */
export function pathFor(battle, unit, x, y) {
  const reached = reachableFor(battle, unit);
  const key = `${x},${y}`;
  if (!reached.has(key)) return null;
  return pathTo(reached, key);
}

/** Every enemy tile an ability could hit from where `unit` stands, as a Set of "x,y". */
export function abilityTargets(battle, unit, abilityId) {
  const ability = ABILITIES[abilityId];
  const out = new Set();
  if (ability === undefined) return out;
  for (const other of alive(battle)) {
    if (ability.target === 'enemy' && other.side === unit.side) continue;
    if (ability.target === 'ally' && other.side !== unit.side) continue;
    if (ability.target === 'self' && other.id !== unit.id) continue;
    if (distance(unit.x, unit.y, other.x, other.y) > ability.range) continue;
    if (ability.kind === 'strike' || ability.kind === 'bolt' || ability.kind === 'pierce') {
      if (!lineOfSight(battle.board, unit.x, unit.y, other.x, other.y)) continue;
    }
    out.add(`${other.x},${other.y}`);
  }
  return out;
}

/** The ability a unit's attack would be: its first damaging one, for the plain Attack command. */
export function basicAttack(unit) {
  for (const id of unit.abilities) {
    const ability = ABILITIES[id];
    if (ability.kind === 'strike' || ability.kind === 'bolt' || ability.kind === 'pierce') return id;
  }
  return unit.abilities[0];
}

function logLine(battle, text, tone) {
  battle.log.push({ text, tone: tone ?? 'plain', round: battle.round });
  if (battle.log.length > 60) battle.log.shift();
}

/** What a hit would do, without doing it: for the preview. */
export function previewAttack(battle, attacker, defender, abilityId) {
  const ability = ABILITIES[abilityId];
  const hit = hitChance(battle.board, attacker, defender, ability, ability);
  const crit = CRIT.chance;
  const damage = damageOf(attacker, defender, ability);
  const counter = counterChance(attacker, defender, ABILITIES[defender.abilities[0]]);
  const counterDamage = counter > 0 ? damageOf(defender, attacker, ABILITIES[defender.abilities[0]]) : 0;
  return { hit, crit, damage, counter, counterDamage };
}

/** True when the defender would be flanked: an enemy of it on the opposite side from the attacker. */
function wouldFlank(battle, attacker, defender) {
  const dx = Math.sign(attacker.x - defender.x);
  const dy = Math.sign(attacker.y - defender.y);
  const opposite = { x: defender.x - dx, y: defender.y - dy };
  return alive(battle).some((u) => u.side !== defender.side && u.id !== attacker.id && u.x === opposite.x && u.y === opposite.y);
}

/**
 * Resolve one attack from attacker to defender with abilityId, returning the outcome
 * { hit, crit, damage, counter, counterDamage, killed }. Rolls hit, then crit, applies damage,
 * then the defender's melee counter-attack when it survives.
 */
export function resolveAttack(battle, attacker, defender, abilityId) {
  const ability = ABILITIES[abilityId];
  const random = battle.random;
  defender.flanked = wouldFlank(battle, attacker, defender);
  const hit = hitChance(battle.board, attacker, defender, ability, ability);
  const outcome = { hit: false, crit: false, damage: 0, counter: 0, counterDamage: 0, killed: false };
  if (chance(random, hit)) {
    outcome.hit = true;
    const crit = chance(random, CRIT.chance);
    outcome.crit = crit;
    outcome.damage = damageOf(attacker, defender, ability, crit);
    defender.hp = Math.max(0, defender.hp - outcome.damage);
    outcome.killed = defender.hp === 0;
  }
  defender.flanked = false;
  if (!outcome.killed && defender.hp > 0) {
    const defenderAbility = ABILITIES[defender.abilities[0]];
    const counter = counterChance(attacker, defender, defenderAbility);
    if (counter > 0 && chance(random, counter)) {
      outcome.counter = counter;
      outcome.counterDamage = Math.max(1, Math.round(damageOf(defender, attacker, defenderAbility) * COUNTER.share));
      attacker.hp = Math.max(0, attacker.hp - outcome.counterDamage);
    }
  }
  return outcome;
}

/** The text of one attack's outcome, for the log. */
export function attackLog(attacker, defender, abilityId, outcome) {
  const ability = ABILITIES[abilityId];
  const who = `${attacker.name} ${ability.kind === 'bolt' ? 'looses an arrow at' : ability.kind === 'pierce' ? 'pierces' : ability.kind === 'burn' ? 'lashes' : isMelee(ability) ? 'strikes' : 'shoots'} ${defender.name}`;
  if (!outcome.hit) return `${who} and misses.`;
  const crit = outcome.crit ? ' A crit!' : '';
  const kill = outcome.killed ? ` ${defender.name} falls.` : '';
  const counter = outcome.counterDamage > 0 ? ` ${defender.name} counters for ${outcome.counterDamage}.` : '';
  return `${who} for ${outcome.damage}.${crit}${kill}${counter}`;
}

/** Apply an ability that is not a plain attack (heal, rally, mark, burn, shove, guard, step). */
export function resolveSupport(battle, user, target, abilityId) {
  const ability = ABILITIES[abilityId];
  switch (ability.kind) {
    case 'heal': {
      const healed = Math.min(ability.power, target.maxHp - target.hp);
      target.hp += healed;
      logLine(battle, `${user.name} mends ${target.name} for ${healed}.`, 'good');
      return { healed };
    }
    case 'rally': {
      target.rally = ability.power;
      target.rallyTurns = 2;
      logLine(battle, `${user.name} rallies ${target.name}: +${ability.power} damage.`, 'good');
      return { rallied: ability.power };
    }
    case 'mark': {
      target.marked = 1;
      logLine(battle, `${user.name} marks ${target.name}: +15 hit against it.`, 'good');
      return { marked: true };
    }
    case 'burn': {
      target.hp = Math.max(0, target.hp - ability.power);
      target.burn = 3;
      target.burnTurns = 2;
      logLine(battle, `${user.name} sets ${target.name} burning (${ability.power}).`, 'good');
      return { burned: ability.power, killed: target.hp === 0 };
    }
    case 'shove': {
      const { dx, dy } = shoveDirection(user, target);
      const tx = target.x + dx;
      const ty = target.y + dy;
      let pushed = false;
      if (freeTile(battle, tx, ty, target.id)) {
        target.x = tx;
        target.y = ty;
        pushed = true;
      }
      target.hp = Math.max(0, target.hp - ability.power);
      logLine(battle, `${user.name} shoves ${target.name}${pushed ? ' back' : ''} for ${ability.power}.`, 'good');
      return { pushed, damage: ability.power, killed: target.hp === 0 };
    }
    case 'guard': {
      user.guarding = true;
      logLine(battle, `${user.name} braces.`, 'plain');
      return { guarding: true };
    }
    case 'step': {
      user.extraMove += 2;
      user.moved = false;
      logLine(battle, `${user.name} slips 2 tiles further.`, 'plain');
      return { extraMove: 2 };
    }
    default:
      return {};
  }
}

/** Move the active unit along a path if it can afford it. Returns true when it moved. */
export function moveUnit(battle, unit, path) {
  if (path === null || path.length < 2) return false;
  const budget = moveBudget(unit);
  let cost = 0;
  for (let i = 1; i < path.length; i += 1) {
    cost += terrainAt(battle.board, path[i][0], path[i][1]).cost;
    if (!freeTile(battle, path[i][0], path[i][1], unit.id)) return false;
  }
  if (cost > budget) return false;
  const [x, y] = path[path.length - 1];
  unit.x = x;
  unit.y = y;
  unit.moved = true;
  unit.extraMove = Math.max(0, budget - cost);
  return true;
}

/**
 * Use an ability from the active unit at a target tile. Returns an outcome object for the UI
 * (its animation and feedback), or null when the action is not legal.
 */
export function useAbility(battle, unit, abilityId, tx, ty) {
  if (unit.acted || isOver(battle)) return null;
  const ability = ABILITIES[abilityId];
  if (ability === undefined) return null;
  const target = alive(battle).find((u) => u.x === tx && u.y === ty) ?? null;
  if (ability.target === 'self') {
    if (target !== null && target.id !== unit.id) return null;
  } else if (target === null) return null;
  if (ability.target === 'enemy' && target.side === unit.side) return null;
  if (ability.target === 'ally' && target.side !== unit.side) return null;
  if (distance(unit.x, unit.y, tx, ty) > ability.range) return null;
  if ((ability.kind === 'strike' || ability.kind === 'bolt' || ability.kind === 'pierce') && !lineOfSight(battle.board, unit.x, unit.y, tx, ty)) return null;
  unit.acted = true;
  unit.guarding = false;
  let outcome = { abilityId, targetId: target === null ? unit.id : target.id };
  if (ability.kind === 'strike' || ability.kind === 'bolt' || ability.kind === 'pierce') {
    const attack = resolveAttack(battle, unit, target, abilityId);
    outcome = { ...outcome, ...attack, kind: 'attack' };
    logLine(battle, attackLog(unit, target, abilityId, attack), attack.hit ? 'hit' : 'miss');
  } else {
    outcome = { ...outcome, kind: 'support', ...resolveSupport(battle, unit, target ?? unit, abilityId) };
  }
  checkEnd(battle);
  return outcome;
}

/** End the active unit's turn: clear its flags, tick its statuses, and pass to the next unit. */
export function endTurn(battle) {
  const unit = activeUnit(battle);
  if (unit !== null) {
    unit.moved = false;
    unit.acted = false;
    unit.extraMove = 0;
    if (unit.rallyTurns > 0) {
      unit.rallyTurns -= 1;
      if (unit.rallyTurns === 0) unit.rally = 0;
    }
  }
  advance(battle);
}

/**
 * Pass the turn to the next living unit. At the start of each unit's turn its burns tick,
 * its mark and guard clear, and the mission's hold goal counts the rounds. Dead units are
 * skipped; a new round starts when the queue is empty.
 */
function advance(battle) {
  if (isOver(battle)) return;
  for (;;) {
    if (battle.queue.length === 0) {
      battle.round += 1;
      battle.queue = [...battle.order];
      if (battle.mission.goal === 'hold' && battle.round > battle.mission.turns) {
        checkEnd(battle);
        if (!isOver(battle)) winBattle(battle);
        return;
      }
    }
    const id = battle.queue.shift();
    const unit = unitById(battle, id);
    if (unit === null || unit.hp <= 0) continue;
    battle.activeId = id;
    battle.turnCount += 1;
    unit.marked = 0;
    unit.guarding = false;
    if (unit.burnTurns > 0) {
      unit.burnTurns -= 1;
      unit.hp = Math.max(0, unit.hp - unit.burn);
      logLine(battle, `${unit.name} burns for ${unit.burn}.`, 'burn');
      if (unit.hp === 0) {
        logLine(battle, `${unit.name} falls.`, 'bad');
        checkEnd(battle);
        if (isOver(battle)) return;
        continue;
      }
    }
    // The turn limit: when every round of it is spent, the mission fails.
    if (battle.round > battle.mission.turnLimit) {
      loseBattle(battle, 'The war band overruns you.');
      return;
    }
    battle.phase = unit.side === SIDE.PLAYER ? PHASE.PLAYER : PHASE.ENEMY;
    return;
  }
}

/** Begin the battle after the intro: hand the turn to the first unit. */
export function startBattle(battle) {
  if (battle.phase !== PHASE.INTRO) return;
  battle.phase = PHASE.PLAYER;
  battle.queue = battle.order.slice(1);
  const first = activeUnit(battle);
  battle.phase = first !== null && first.side === SIDE.ENEMY ? PHASE.ENEMY : PHASE.PLAYER;
}

export function winBattle(battle) {
  if (isOver(battle)) return;
  battle.phase = PHASE.WON;
  battle.result = { won: true, text: battle.mission.reward };
  logLine(battle, 'Victory.', 'good');
}

export function loseBattle(battle, reason) {
  if (isOver(battle)) return;
  battle.phase = PHASE.LOST;
  battle.result = { won: false, text: reason };
  logLine(battle, 'Defeat.', 'bad');
}

/** Whether the mission's goal is met, or the party is gone: sets the battle's end. */
export function checkEnd(battle) {
  if (isOver(battle)) return;
  if (unitsOf(battle, SIDE.PLAYER).length === 0) {
    loseBattle(battle, 'Your whole party has fallen.');
    return;
  }
  if (battle.mission.goal === 'rout' && unitsOf(battle, SIDE.ENEMY).length === 0) {
    winBattle(battle);
  }
}

/** A short terrain summary of a tile, for the hover line. */
export function tileSummary(battle, x, y) {
  const tile = tileAt(battle.board, x, y);
  if (tile === null) return '';
  const terrain = terrainAt(battle.board, x, y);
  const unit = alive(battle).find((u) => u.x === x && u.y === y);
  return `${terrain.name}${unit ? `: ${unit.name} ${unit.hp}/${unit.maxHp}` : ''}`;
}

export { HIT, neighbors };
