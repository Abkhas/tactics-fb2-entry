// Every tuning number, colour and layout constant of Emberwatch Tactics in one place.
// The canvas is a fixed 1280x720 logical view scaled to the window, so no rule below
// depends on the display size. Nothing here imports anything: it is the bottom of the tree.

/** The logical view every screen is laid out in, in pixels. */
export const VIEW = { width: 1280, height: 720 };

/** One board tile, and where the board sits in the view: a 14x9 grid of 56 px tiles. */
export const TILE = 56;
export const BOARD = { x: 20, y: 116, cols: 14, rows: 9 };

/** The right-hand panel: unit sheet, abilities, combat preview and the battle log. */
export const PANEL = { x: 828, y: 116, w: 432, h: 504 };

/** The initiative strip across the top, and the hint bar at the bottom. */
export const TOPBAR = { h: 104 };
export const FOOTER = { y: 636, h: 64 };

/** The simulation step of the animation clock, in seconds. */
export const STEP = 1 / 60;

/** How long the enemy AI pauses between thinking and acting, in seconds: a beat to read the move. */
export const AI_THINK = 0.55;
export const AI_AFTER_MOVE = 0.35;

export const PALETTE = {
  backdrop: '#0d1017',
  backdropGlow: '#1a2333',
  board: '#1b2129',
  boardEdge: '#3b4656',
  grid: 'rgba(210, 225, 240, 0.10)',
  gridStrong: 'rgba(210, 225, 240, 0.18)',
  text: '#eef1f5',
  muted: '#93a0b4',
  faint: '#5d6a7c',
  gold: '#e8b45a',
  goldDim: '#8a6a32',
  panel: '#161c26',
  panelEdge: '#34404f',
  panelInk: '#0f141c',
  player: '#5fd0c4',
  playerDeep: '#1d6f68',
  enemy: '#e0616b',
  enemyDeep: '#7c2730',
  move: 'rgba(95, 208, 196, 0.28)',
  moveEdge: 'rgba(120, 230, 215, 0.65)',
  attack: 'rgba(224, 97, 107, 0.30)',
  attackEdge: 'rgba(240, 120, 130, 0.75)',
  heal: 'rgba(126, 214, 130, 0.30)',
  healEdge: 'rgba(150, 235, 155, 0.75)',
  path: 'rgba(232, 180, 90, 0.85)',
  hp: '#6fd18a',
  hpMid: '#e8c15a',
  hpLow: '#e0616b',
  hpBack: '#2a1d22',
  crit: '#ffb347',
  miss: '#aab4c4',
  burn: '#ff8a4a',
  mark: '#c98cff',
  shield: '#7fb4ff',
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
};

/** Crit chance and multiplier, and the counter-attack's share of the attacker's damage. */
export const CRIT = { chance: 10, mult: 1.6 };
export const COUNTER = { share: 0.45 };
