// The campaign: 24 maps in 10 chapters, each chapter ending at one of the 10 bosses. A mission
// names its board style, the party's starting slots, what fights there, and the goal. The board
// itself is grown from the style and a seed by a small deterministic generator (the same seed
// always gives the same map), repaired so the party can always reach the enemy. The battle engine
// (battle.js) builds a battle from a mission; the campaign (campaign.js) tracks progress.
// Terrain codes: . plain, f forest, h hill, r ruins, w water, # wall.

import { createRandom } from './random.js';

export const COLS = 14;
export const ROWS = 9;

/** Terrain mixes by board style: the weight of each terrain code. */
const STYLES = {
  ruins: { '.': 5, r: 3, h: 1, f: 1, w: 0, '#': 1 },
  riverland: { '.': 6, w: 3, f: 1, h: 1, r: 1, '#': 0 },
  woodland: { '.': 4, f: 5, h: 1, r: 1, w: 0, '#': 0 },
  marsh: { '.': 5, w: 2, f: 2, r: 1, h: 1, '#': 0 },
  ashfield: { '.': 6, r: 2, h: 2, f: 0, w: 1, '#': 1 },
  beacon: { '.': 5, h: 4, r: 1, f: 1, w: 0, '#': 1 },
  cloister: { '.': 5, r: 2, '#': 2, h: 1, f: 1, w: 0 },
  foundry: { '.': 5, '#': 2, r: 2, h: 1, w: 1, f: 0 },
  street: { '.': 6, '#': 2, r: 2, h: 0, f: 0, w: 1 },
  caldera: { '.': 5, '#': 2, w: 2, r: 2, h: 1, f: 0 },
};

const CODES = ['#', 'w', 'r', 'h', 'f'];

/** Weighted pick of a terrain code for a style and a random source. */
function pickStyle(random, style) {
  const weights = STYLES[style];
  let total = 0;
  for (const key of Object.keys(weights)) total += weights[key];
  let roll = random() * total;
  for (const key of Object.keys(weights)) {
    roll -= weights[key];
    if (roll <= 0) return key;
  }
  return '.';
}

/**
 * Grow one mission's board: weighted tiles from the style, one smoothing pass so obstacles
 * clump, a clear plaza around the party start (2, 6), and a repair that keeps every passable
 * tile connected to it (or turns it into plain, so pockets never strand an enemy).
 */
function growTerrain(style, seed) {
  const random = createRandom(seed);
  let rows = [];
  for (let y = 0; y < ROWS; y += 1) {
    let row = '';
    for (let x = 0; x < COLS; x += 1) {
      const edge = x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1;
      row += edge ? '.' : pickStyle(random, style);
    }
    rows.push(row.split(''));
  }
  // Smoothing: a lone obstacle joins its neighbours, a crowded open tile becomes an obstacle.
  const next = rows.map((row) => [...row]);
  for (let y = 1; y < ROWS - 1; y += 1) {
    for (let x = 1; x < COLS - 1; x += 1) {
      const around = [rows[y - 1][x], rows[y + 1][x], rows[y][x - 1], rows[y][x + 1]];
      const blocked = around.filter((c) => c === '#' || c === 'w').length;
      if (blocked >= 3 && rows[y][x] === '.') next[y][x] = around.find((c) => c === '#' || c === 'w');
      if (blocked === 0 && (rows[y][x] === '#' || rows[y][x] === 'w')) next[y][x] = '.';
    }
  }
  rows = next;
  // The party's plaza stays open.
  for (let y = 4; y <= 7; y += 1) for (let x = 1; x <= 3; x += 1) rows[y][x] = '.';
  // Connectivity: flood from the start; any passable tile not reached becomes plain (it only
  // ever adds ground, so the reached region itself never changes).
  const seen = new Set(['2,6']);
  const stack = [[2, 6]];
  while (stack.length > 0) {
    const [x, y] = stack.pop();
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      const code = rows[ny][nx];
      if (code === '#' || code === 'w') continue;
      const key = `${nx},${ny}`;
      if (seen.has(key)) continue;
      seen.add(key);
      stack.push([nx, ny]);
    }
  }
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const code = rows[y][x];
      if ((code === '#' || code === 'w') && seen.has(`${x},${y}`)) rows[y][x] = '.';
    }
  }
  return rows.map((row) => row.join(''));
}

/** The five party start slots, front to back: the first is the plaza at (2, 6). */
export const PARTY_SPOTS = [
  { x: 2, y: 6 },
  { x: 1, y: 5 },
  { x: 2, y: 4 },
  { x: 1, y: 7 },
  { x: 3, y: 5 },
];

/** Open tiles of a board, by distance from a point, farthest first. */
function openTiles(terrain, fromX, fromY, minDistance) {
  const out = [];
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const code = terrain[y][x];
      if (code === '#' || code === 'w') continue;
      const d = Math.max(Math.abs(x - fromX), Math.abs(y - fromY));
      if (d >= minDistance) out.push({ x, y, d });
    }
  }
  out.sort((a, b) => b.d - a.d || a.y - b.y || a.x - b.x);
  return out;
}

/** The enemy roster of a mission: a class and how many, spread over the far side of the board. */
function placeEnemies(terrain, roster, seed) {
  const random = createRandom(seed + 101);
  const spots = openTiles(terrain, 2, 6, 4);
  const placed = [];
  const taken = new Set();
  let index = 0;
  for (const [classId, count] of roster) {
    for (let i = 0; i < count; i += 1) {
      // Walk from the far end of the list, with a little jitter so ranks do not line up, and
      // never put two units on one tile.
      let at = Math.min(spots.length - 1, index + Math.floor(random() * 2));
      while (at < spots.length && taken.has(`${spots[at].x},${spots[at].y}`)) at += 1;
      index += 1;
      const pick = spots[at];
      if (pick === undefined) continue;
      taken.add(`${pick.x},${pick.y}`);
      placed.push({ classId, x: pick.x, y: pick.y });
    }
  }
  return placed;
}

/** A mission from its compact spec: terrain, party, enemies and the rest are filled in. */
function mission(spec) {
  const seed = spec.seed;
  const terrain = growTerrain(spec.style, seed);
  const party = spec.party.map((classId, i) => ({ classId, ...PARTY_SPOTS[i] }));
  const roster = [...spec.roster];
  if (spec.boss !== undefined) roster.unshift([spec.boss, 1]);
  const enemies = placeEnemies(terrain, roster, seed);
  return {
    id: spec.id,
    name: spec.name,
    chapter: spec.chapter,
    brief: spec.brief,
    intro: spec.intro,
    cols: COLS,
    rows: ROWS,
    terrain,
    party,
    enemies,
    goal: spec.goal ?? 'rout',
    turns: spec.turns,
    turnLimit: spec.turnLimit ?? 20,
    level: spec.chapter,
    slots: spec.party.length,
    reward: spec.reward,
    boss: spec.boss,
    bossName: spec.bossName,
  };
}

/** The chapter titles, shown on the campaign atlas. */
export const CHAPTERS = [
  'The Ruined Watch',
  'Ford of Ashes',
  'Emberwood Hold',
  'The Cinder Fields',
  'The Beacon Steps',
  'The Quiet Cloister',
  'The Foundry Yard',
  'Lantern Street',
  'The Caldera Gate',
  'The Long Night',
];

/**
 * The 24 missions in order. `party` is the default draft (the camp can change it), `roster` the
 * enemies besides the boss, `style` the board's terrain mix.
 */
export const MISSIONS = [
  // ---- chapter 1: The Ruined Watch ----
  mission({
    id: 'ruined-watch', chapter: 1, seed: 11, style: 'ruins',
    name: 'The Ruined Watch',
    brief: 'Raiders camp in the old watchtower ruins. Clear them out.',
    intro: ['Smoke rises from the old watchtower.', 'Raiders have taken the ruins. Drive them out before they move on the village.'],
    party: ['warden', 'ranger', 'emberwright'],
    roster: [['raider', 2], ['archer', 1]],
    turnLimit: 14,
    reward: 'The watchtower is yours. But the raiders were not alone.',
  }),
  mission({
    id: 'signal-tower', chapter: 1, seed: 12, style: 'ruins',
    name: 'Old Signal Tower',
    brief: 'Light the signal tower before the war band regroups.',
    intro: ['The signal tower still stands, its brazier cold.', 'Hold the tower yard long enough to light it.'],
    party: ['warden', 'ranger', 'emberwright'],
    roster: [['raider', 2], ['brute', 1]],
    goal: 'hold', turns: 8, turnLimit: 8,
    reward: 'The signal burns. Every village in the vale can see it.',
  }),
  mission({
    id: 'smoke-ridge', chapter: 1, seed: 13, style: 'ashfield',
    name: 'Smoke on the Ridge',
    brief: 'The raider captains meet on the ridge. Break the meeting.',
    intro: ['Three fires on the ridge: a war council.', 'Break it before it becomes an army.'],
    party: ['warden', 'ranger', 'emberwright'],
    roster: [['raider', 3], ['hexer', 1]],
    turnLimit: 16,
    reward: 'The captains scatter. One of them left a horn behind.',
  }),
  mission({
    id: 'warlord-court', chapter: 1, seed: 14, style: 'ruins',
    name: "The Warlord's Court",
    brief: 'The Warlord of the War Band waits in the ruined court.',
    intro: ['The horn was answered.', 'The Warlord stands in the ruined court, and he is not alone.'],
    party: ['warden', 'ranger', 'emberwright'],
    roster: [['raider', 2], ['archer', 1]],
    boss: 'warlord', bossName: 'Warlord',
    goal: 'slay', turnLimit: 22,
    reward: 'The war band is broken. The Warlord falls. Somewhere deeper, something older stirs.',
  }),
  // ---- chapter 2: Ford of Ashes ----
  mission({
    id: 'ford-of-ashes', chapter: 2, seed: 21, style: 'riverland',
    name: 'Ford of Ashes',
    brief: 'Cross the river crossing before the war band slips away.',
    intro: ['A wide water line splits the vale.', 'A brute holds the ford with archers on both banks.'],
    party: ['warden', 'ranger', 'emberwright'],
    roster: [['brute', 1], ['archer', 2], ['raider', 1]],
    turnLimit: 16,
    reward: 'The ford is crossed. The war band is broken, but their hexer escaped.',
  }),
  mission({
    id: 'ashen-causeway', chapter: 2, seed: 22, style: 'riverland',
    name: 'The Ashen Causeway',
    brief: 'Hold the causeway against the drowned warband.',
    intro: ['The causeway is the only dry road south.', 'They want it back. Hold it.'],
    party: ['warden', 'ranger', 'emberwright', 'sentinel'],
    roster: [['raider', 2], ['hexer', 1], ['archer', 1]],
    goal: 'hold', turns: 9, turnLimit: 9,
    reward: 'The causeway holds. The river keeps what it takes.',
  }),
  mission({
    id: 'drowned-ford', chapter: 2, seed: 23, style: 'riverland',
    name: 'The Drowned Ford',
    brief: 'Tidebreaker rose from the ford. Put it back.',
    intro: ['The water stands up.', 'Tidebreaker of the Drowned Ford has come for the causeway.'],
    party: ['warden', 'ranger', 'emberwright', 'sentinel'],
    roster: [['raider', 2], ['archer', 1]],
    boss: 'tidebreaker', bossName: 'Tidebreaker',
    goal: 'slay', turnLimit: 22,
    reward: 'The river goes still. Something gold glints in the mud.',
  }),
  // ---- chapter 3: Emberwood Hold ----
  mission({
    id: 'emberwood-hold', chapter: 3, seed: 31, style: 'woodland',
    name: 'Emberwood Hold',
    brief: 'Hold the forest clearing for ten rounds against the war band.',
    intro: ['The war band turns on you in the deep woods.', 'There is no retreat. Hold the clearing ten rounds.'],
    party: ['warden', 'ranger', 'emberwright', 'thornsinger'],
    roster: [['raider', 2], ['hexer', 1], ['brute', 1]],
    goal: 'hold', turns: 10, turnLimit: 10,
    reward: 'The war band breaks against the clearing. The Warlord is finally seen.',
  }),
  mission({
    id: 'deepwood', chapter: 3, seed: 32, style: 'woodland',
    name: 'Deepwood Clearing',
    brief: 'Something has been burning the deep woods. Find it.',
    intro: ['The trees are scorched in a ring.', 'Something has been burning the deep woods from the middle out.'],
    party: ['warden', 'ranger', 'emberwright', 'thornsinger'],
    roster: [['hexer', 2], ['brute', 1]],
    turnLimit: 18,
    reward: 'The ring is broken. Under the ash: a barrow door.',
  }),
  mission({
    id: 'mire-barrow', chapter: 3, seed: 33, style: 'marsh',
    name: 'The Mire Barrow',
    brief: 'Bonecrown sits in the barrow under the mire.',
    intro: ['The barrow door was open all along.', 'Bonecrown of the Mire Barrow has been waiting for a court.'],
    party: ['warden', 'ranger', 'emberwright', 'thornsinger'],
    roster: [['hexer', 1], ['brute', 1]],
    boss: 'bonecrown', bossName: 'Bonecrown',
    goal: 'slay', turnLimit: 22,
    reward: 'The barrow goes quiet. A crown of bone rolls into the water.',
  }),
  // ---- chapter 4: The Cinder Fields ----
  mission({
    id: 'cinder-fields', chapter: 4, seed: 41, style: 'ashfield',
    name: 'The Cinder Fields',
    brief: 'Cross the burning fields to the Cinder Court.',
    intro: ['The ground is warm through your boots.', 'The Cinder Court does not send soldiers. It sends weather.'],
    party: ['warden', 'ranger', 'emberwright', 'thornsinger'],
    roster: [['hexer', 2], ['archer', 1], ['brute', 1]],
    turnLimit: 18,
    reward: 'The fields are crossed. The Court gates are ahead, and they are open.',
  }),
  mission({
    id: 'cinder-court', chapter: 4, seed: 42, style: 'ashfield',
    name: 'The Cinder Court',
    brief: 'The Ember Queen holds court. End it.',
    intro: ['The throne is a bonfire.', 'The Ember Queen was the first fire, and she has never gone out.'],
    party: ['warden', 'ranger', 'emberwright', 'thornsinger'],
    roster: [['hexer', 1], ['archer', 1]],
    boss: 'emberqueen', bossName: 'Ember Queen',
    goal: 'slay', turnLimit: 24,
    reward: 'The Queen goes out. It takes a long time. The hall is cold after.',
  }),
  // ---- chapter 5: The Beacon Steps ----
  mission({
    id: 'beacon-steps', chapter: 5, seed: 51, style: 'beacon',
    name: 'The Beacon Steps',
    brief: 'Climb the beacon steps through the storm line.',
    intro: ['Lightning walks the steps.', 'The beacon has been lit by something that is not us.'],
    party: ['warden', 'ranger', 'emberwright', 'sentinel', 'duelist'],
    roster: [['archer', 2], ['brute', 1], ['raider', 1]],
    turnLimit: 18,
    reward: 'The steps are climbed. The beacon is close enough to feel.',
  }),
  mission({
    id: 'storm-beacon', chapter: 5, seed: 52, style: 'beacon',
    name: 'Storm on the Beacon',
    brief: 'Stormpike holds the beacon. Take it.',
    intro: ['Lightning keeps coming back to the tallest thing.', 'Tonight, that is Stormpike.'],
    party: ['warden', 'ranger', 'emberwright', 'sentinel', 'duelist'],
    roster: [['archer', 1], ['hexer', 1]],
    boss: 'stormpike', bossName: 'Stormpike',
    goal: 'slay', turnLimit: 24,
    reward: 'The beacon dies. In the dark, you can see the whole vale.',
  }),
  // ---- chapter 6: The Quiet Cloister ----
  mission({
    id: 'quiet-cloister', chapter: 6, seed: 61, style: 'cloister',
    name: 'The Quiet Cloister',
    brief: 'The cloister is quiet. Too quiet. Walk it.',
    intro: ['No birds. No bells.', 'The cloister has been quiet for a hundred years, and it is still quiet now.'],
    party: ['warden', 'ranger', 'emberwright', 'sentinel', 'duelist'],
    roster: [['hexer', 2], ['brute', 1], ['archer', 1]],
    turnLimit: 18,
    reward: 'The cloister lets you leave. It does not seem to mind.',
  }),
  mission({
    id: 'hollow-choir', chapter: 6, seed: 62, style: 'cloister',
    name: 'The Hollow Choir',
    brief: 'The Hollow Abbot is still holding a service.',
    intro: ['The choir is singing with no mouths.', 'The Hollow Abbot kept the faith. Something else kept him.'],
    party: ['warden', 'ranger', 'emberwright', 'sentinel', 'duelist'],
    roster: [['hexer', 1], ['archer', 1]],
    boss: 'hollowabbot', bossName: 'Hollow Abbot',
    goal: 'slay', turnLimit: 24,
    reward: 'The choir stops. The silence after is the first honest one in the building.',
  }),
  // ---- chapter 7: The Foundry Yard ----
  mission({
    id: 'foundry-yard', chapter: 7, seed: 71, style: 'foundry',
    name: 'The Foundry Yard',
    brief: 'Cross the yard while the presses still run.',
    intro: ['The foundry never stopped working.', 'The presses run on their own. Nobody wants to meet what winds them.'],
    party: ['warden', 'ranger', 'emberwright', 'sentinel', 'duelist'],
    roster: [['brute', 2], ['archer', 1], ['hexer', 1]],
    turnLimit: 18,
    reward: 'The yard is crossed. The Bull gate is stamped with something like a face.',
  }),
  mission({
    id: 'brass-bull', chapter: 7, seed: 72, style: 'foundry',
    name: 'The Brass Bull',
    brief: 'Brass Bull in the forge. Break it.',
    intro: ['It was built to carry the city.', 'It broke the city instead.'],
    party: ['warden', 'ranger', 'emberwright', 'sentinel', 'duelist'],
    roster: [['brute', 1], ['hexer', 1]],
    boss: 'brassbull', bossName: 'Brass Bull',
    goal: 'slay', turnLimit: 24,
    reward: 'The Bull goes down like a cathedral. The presses stop, finally.',
  }),
  // ---- chapter 8: Lantern Street ----
  mission({
    id: 'lantern-street', chapter: 8, seed: 81, style: 'street',
    name: 'Lantern Street',
    brief: 'Walk the market street after the lanterns go out.',
    intro: ['Every stall is shuttered, every lantern lit.', 'The street is empty and every price is already paid.'],
    party: ['warden', 'ranger', 'emberwright', 'sentinel', 'duelist'],
    roster: [['raider', 3], ['archer', 2]],
    turnLimit: 18,
    reward: 'The street lets you through. Something takes your shadow at the corner.',
  }),
  mission({
    id: 'night-market', chapter: 8, seed: 82, style: 'street',
    name: 'The Night Market',
    brief: 'The Night Market names its price. Refuse it.',
    intro: ['The stalls open all at once.', 'Every price it names, it has already taken.'],
    party: ['warden', 'ranger', 'emberwright', 'sentinel', 'duelist'],
    roster: [['raider', 2], ['hexer', 1]],
    boss: 'nightmarket', bossName: 'The Night Market',
    goal: 'slay', turnLimit: 24,
    reward: 'The market folds away like a stall at dawn. You have your shadow back.',
  }),
  // ---- chapter 9: The Caldera Gate ----
  mission({
    id: 'caldera-gate', chapter: 9, seed: 91, style: 'caldera',
    name: 'The Caldera Gate',
    brief: 'The gate is open and the heat is coming out.',
    intro: ['The gate has been open for a long time.', 'Nothing that went in has come out. You are going in.'],
    party: ['warden', 'ranger', 'emberwright', 'sentinel', 'duelist'],
    roster: [['brute', 2], ['hexer', 2]],
    turnLimit: 18,
    reward: 'The gate is crossed. The heat stops at the threshold, which is worse.',
  }),
  mission({
    id: 'ash-warden', chapter: 9, seed: 92, style: 'caldera',
    name: 'The Ash Warden',
    brief: 'The Ash Warden keeps the gate. Pass it or end it.',
    intro: ['The gate needed a keeper who could not burn.', 'It found one.'],
    party: ['warden', 'ranger', 'emberwright', 'sentinel', 'duelist'],
    roster: [['brute', 1], ['hexer', 1]],
    boss: 'ashwarden', bossName: 'Ash Warden',
    goal: 'slay', turnLimit: 24,
    reward: 'The Warden is ash. The gate closes behind you, gently.',
  }),
  // ---- chapter 10: The Long Night ----
  mission({
    id: 'long-night', chapter: 10, seed: 1001, style: 'street',
    name: 'The Long Night',
    brief: 'Emberwatch is dark. Walk it to the light.',
    intro: ['The town is dark, and it is your town.', 'There is one light left, and it is not warm.'],
    party: ['warden', 'ranger', 'emberwright', 'sentinel', 'duelist'],
    roster: [['brute', 2], ['hexer', 2], ['archer', 1]],
    turnLimit: 20,
    reward: 'The street ends at the last lantern. It is waiting for you.',
  }),
  mission({
    id: 'last-lantern', chapter: 10, seed: 1002, style: 'caldera',
    name: 'The Last Lantern',
    brief: 'The Last Lantern is the end of the campaign. Put it out.',
    intro: ['The light at the end of the campaign.', 'It has been leading you here the whole time.'],
    party: ['warden', 'ranger', 'emberwright', 'sentinel', 'duelist'],
    roster: [['brute', 2], ['hexer', 1]],
    boss: 'lastlantern', bossName: 'The Last Lantern',
    goal: 'slay', turnLimit: 26,
    reward: 'The lantern goes out. Emberwatch is dark for a moment, and then the sun comes up on its own. The campaign is over.',
  }),
];

export function missionAt(index) {
  return MISSIONS[Math.max(0, Math.min(MISSIONS.length - 1, index))];
}

/** The missions of one chapter (1-based). */
export function chapterMissions(chapter) {
  return MISSIONS.filter((m) => m.chapter === chapter);
}

/** Every boss mission, in order. */
export function bossMissions() {
  return MISSIONS.filter((m) => m.boss !== undefined);
}
