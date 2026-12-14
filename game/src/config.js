// Every tuning number, colour and layout constant of Emberwatch Tactics in one place.
// The canvas is a fixed 1280x720 logical view scaled to the window, so no rule below
// depends on the display size. Nothing here imports anything: it is the bottom of the tree.

/** The logical view every screen is laid out in, in pixels. */
export const VIEW = { width: 1280, height: 720 };

/** The isometric board: a tile is a 2:1 diamond of halfW x halfH pixels. A terrain lifts its
 *  top face by its own height, and every face's side walls are drawn down to the base plane. */
export const ISO = { halfW: 30, halfH: 20 };

/** The regions of the view: a top bar, the turn rail, the board, the right-hand panel, the footer. */
export const LAYOUT = {
  top: { x: 0, y: 0, w: VIEW.width, h: 60 },
  rail: { x: 12, y: 68, w: 140, h: 574 },
  board: { x: 164, y: 68, w: 700, h: 574 },
  panel: { x: 876, y: 68, w: 392, h: 574 },
  footer: { y: 648, h: 64 },
};

/** The simulation step of the animation clock, in seconds. */
export const STEP = 1 / 60;

/** How long the enemy AI pauses between thinking and acting, in seconds: a beat to read the move. */
export const AI_THINK = 0.55;
export const AI_AFTER_MOVE = 0.35;

/** Action points: what a turn is worth, what an order costs, and what a boss brings to a fight. */
export const AP = { perTurn: 2, boss: 3, move: 1 };

/** The bright daylight palette: a warm paper UI over a sunlit board. */
export const PALETTE = {
  skyTop: '#e8f2f6',
  skyBottom: '#f8eed8',
  sun: 'rgba(255, 240, 196, 0.85)',
  ink: '#2b2521',
  muted: '#796c59',
  faint: '#a89a84',
  paper: '#fbf5e8',
  paperEdge: '#d9c9a6',
  paperShade: '#f0e6d1',
  paperDeep: '#e6d9bd',
  gold: '#c8912f',
  goldLight: '#f4dda1',
  goldDeep: '#8a6120',
  player: '#1f7f8c',
  playerLight: '#9bdcd6',
  playerDeep: '#12545c',
  enemy: '#b8384a',
  enemyLight: '#f2aab1',
  enemyDeep: '#6f1d2a',
  boss: '#7a2a8a',
  bossLight: '#dcaee8',
  hit: '#2e8b57',
  kill: '#b3282d',
  crit: '#d98324',
  miss: '#8b8378',
  burn: '#d9662f',
  mark: '#8a4fbf',
  shield: '#3f74c9',
  hp: '#4fae61',
  hpMid: '#e0b13c',
  hpLow: '#cf4450',
  hpBack: '#dccfae',
  danger: 'rgba(200, 60, 60, 0.24)',
  dangerEdge: 'rgba(170, 30, 40, 0.85)',
  move: 'rgba(70, 160, 175, 0.34)',
  moveEdge: 'rgba(31, 127, 140, 0.8)',
  attack: 'rgba(200, 70, 80, 0.30)',
  attackEdge: 'rgba(184, 56, 74, 0.85)',
  heal: 'rgba(90, 180, 110, 0.32)',
  healEdge: 'rgba(46, 139, 87, 0.8)',
  path: 'rgba(200, 145, 47, 0.95)',
};

/** Font stacks: system fonts only, so the game loads nothing. */
export const FONT = {
  body: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  title: 'Georgia, "Times New Roman", serif',
};

/** Where campaign progress is kept between visits (this browser only). */
export const SAVE_KEY = 'emberwatch.progress';

/** The hit-chance model: a base per attack kind, then each situation's shift, clamped. */
export const HIT = {
  baseMelee: 92,
  baseRanged: 86,
  min: 25,
  max: 100,
  forest: -15,
  ruins: -25,
  hillTarget: -15,
  hillAttacker: 10,
  longShot: -10,
  longShotAt: 3,
  marked: 15,
  flank: 8,
  flankFloor: 90,
};

/** The ember line: a burning front that sweeps from the enemy edge toward the party. */
export const FIRE = { dmg: 3, burn: 2, burnTurns: 2, minCol: 4 };

/** Side morale: a shared pool per side that shifts the hit chance and is shown in the rail. */
export const MORALE = {
  start: 50,
  high: 70,
  shaken: 30,
  broken: 15,
  highBonus: 5,
  shakenPenalty: -10,
  brokenPenalty: -25,
  hit: 3,
  miss: -2,
  kill: 6,
  death: -6,
};

/** The combo bonus: an order that exploits a marked or burning target hits harder. */
export const COMBO = { hit: 10, dmg: 4 };

/** Crit chance and multiplier, and the counter-attack's share of the attacker's damage. */
export const CRIT = { chance: 10, mult: 1.6 };
export const COUNTER = { share: 0.45 };
