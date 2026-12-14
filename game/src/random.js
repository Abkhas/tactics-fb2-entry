// A small seeded random number generator (mulberry32) plus helpers drawn from it: the same seed
// always gives the same battle, which is what makes the screenshot scenes and the tests repeatable.
// Nothing here touches the DOM.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An integer from 0 to n-1 (n excluded), uniform enough for game rolls. */
export function rollInt(random, n) {
  return Math.min(n - 1, Math.floor(random() * n));
}

/** True with `percent` chance (0 to 100). */
export function chance(random, percent) {
  return random() * 100 < percent;
}

/** One element of a non-empty array, uniformly. */
export function pick(random, items) {
  return items[rollInt(random, items.length)];
}

/** Fisher-Yates shuffle in place, and the same array back. */
export function shuffle(random, items) {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = rollInt(random, i + 1);
    const swap = items[i];
    items[i] = items[j];
    items[j] = swap;
  }
  return items;
}
