// A small seeded random number generator (mulberry32): the same seed builds the same
// sector, which is what makes the screenshot scenes repeatable and the autopilot runs
// comparable. Returns a float in [0, 1).

export function createRandom(seed) {
  let state = seed | 0;
  return function random() {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float in [low, high) from the same generator. */
export function range(random, low, high) {
  return low + random() * (high - low);
}

/** Pick one entry of an array, uniformly. */
export function pick(random, items) {
  return items[Math.floor(random() * items.length)];
}
