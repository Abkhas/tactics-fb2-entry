// The campaign's maps and encounters, one mission per stage. Each mission names its board (rows
// of terrain codes, see board.js), where the party starts, what fights them, and the goal. The
// battle engine (battle.js) builds a battle from a mission; the campaign (campaign.js) picks one.
// Terrain codes: . plain, f forest, h hill, r ruins, w water, # wall.

const DEFAULT_PARTY = [
  { classId: 'warden', x: 2, y: 6 },
  { classId: 'ranger', x: 1, y: 5 },
  { classId: 'emberwright', x: 2, y: 4 },
];

/**
 * The mission list, in order. `enemies` are { classId, x, y }; `goal` is 'rout' (defeat every
 * enemy) or 'hold' (survive `turns` turns); `turnLimit` fails the battle when the rounds run out.
 */
export const MISSIONS = [
  {
    id: 'ruined-watch',
    name: 'The Ruined Watch',
    brief: 'Raiders camp in the old watchtower ruins. Clear them out.',
    intro: ['Smoke rises from the old watchtower.', 'Raiders have taken the ruins. Drive them out before they move on the village.'],
    cols: 14,
    rows: 9,
    terrain: [
      '..............',
      '..r..r........',
      '.....rrr..h...',
      '..h...r.......',
      '......ff......',
      '...f.....r....',
      '.h....f...h...',
      '..............',
      '..............',
    ],
    party: DEFAULT_PARTY,
    enemies: [
      { classId: 'raider', x: 11, y: 3 },
      { classId: 'raider', x: 9, y: 6 },
      { classId: 'archer', x: 12, y: 1 },
    ],
    goal: 'rout',
    turnLimit: 14,
    reward: 'The watchtower is yours. But the raiders were not alone.',
  },
  {
    id: 'ford-of-ashes',
    name: 'Ford of Ashes',
    brief: 'Cross the river crossing before the war band slips away.',
    intro: ['A wide water line splits the vale.', 'A brute holds the ford with archers on both banks.'],
    cols: 14,
    rows: 9,
    terrain: [
      '....w.........',
      '....w...h.....',
      '....w.........',
      '...ww....f....',
      '...........w..',
      '....h.....w...',
      '....w.........',
      '....w....r....',
      '....w.........',
    ],
    party: DEFAULT_PARTY,
    enemies: [
      { classId: 'brute', x: 10, y: 4 },
      { classId: 'archer', x: 12, y: 2 },
      { classId: 'archer', x: 9, y: 7 },
      { classId: 'raider', x: 11, y: 6 },
    ],
    goal: 'rout',
    turnLimit: 16,
    reward: 'The ford is crossed. The war band is broken, but their hexer escaped.',
  },
  {
    id: 'emberwood-hold',
    name: 'Emberwood Hold',
    brief: 'Hold the forest clearing for ten rounds against the war band.',
    intro: ['The war band turns on you in the deep woods.', 'There is no retreat. Hold the clearing ten rounds.'],
    cols: 14,
    rows: 9,
    terrain: [
      '..f..f..f.....',
      '.fff..h..ff...',
      '..f..r.....f..',
      '....fff.......',
      '.f........ff.',
      '..f..h..r.....',
      '.ff.....f..f..',
      '....ff........',
      '..f....f.f....',
    ],
    party: [
      { classId: 'warden', x: 5, y: 5 },
      { classId: 'ranger', x: 3, y: 5 },
      { classId: 'emberwright', x: 5, y: 7 },
    ],
    enemies: [
      { classId: 'raider', x: 10, y: 1 },
      { classId: 'raider', x: 12, y: 5 },
      { classId: 'hexer', x: 11, y: 7 },
      { classId: 'brute', x: 9, y: 4 },
    ],
    goal: 'hold',
    turns: 10,
    turnLimit: 10,
    reward: 'The war band breaks against the clearing. The Warlord is finally seen.',
  },
  {
    id: 'last-ember',
    name: 'The Last Ember',
    brief: 'End it: defeat the Warlord and the guard around him.',
    intro: ['The Warlord waits at the ember shrine.', 'Break the guard, then end the war band for good.'],
    cols: 14,
    rows: 9,
    terrain: [
      '..h........h..',
      '.h..r....r..h.',
      '..............',
      '..w.....##....',
      '.....h...#....',
      '..r......#....',
      '..............',
      '.h..ff..ff..h.',
      '..h........h..',
    ],
    party: [
      { classId: 'warden', x: 2, y: 6 },
      { classId: 'ranger', x: 1, y: 5 },
      { classId: 'emberwright', x: 2, y: 4 },
    ],
    enemies: [
      { classId: 'warlord', x: 11, y: 2 },
      { classId: 'brute', x: 9, y: 3 },
      { classId: 'hexer', x: 12, y: 6 },
      { classId: 'archer', x: 10, y: 7 },
      { classId: 'raider', x: 8, y: 5 },
    ],
    goal: 'rout',
    turnLimit: 18,
    reward: 'The war band is ended. Emberwatch keeps its light.',
  },
];

export function missionAt(index) {
  return MISSIONS[Math.max(0, Math.min(MISSIONS.length - 1, index))];
}
