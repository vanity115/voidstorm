// A small seeded random source (mulberry32). The world never touches Math.random: a seed
// fully determines a run, which is what makes the screenshot scenes reproducible.

/** Create a random generator from a 32-bit seed. */
export function createRandom(seed) {
  let state = seed >>> 0;
  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    /** A float in [min, max). */
    range(min, max) {
      return min + next() * (max - min);
    },
    /** An integer in [min, max], both included. */
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    /** -1 or 1, coin flip. */
    sign() {
      return next() < 0.5 ? -1 : 1;
    },
    /** True with probability `p` (for per-step chances like 0.7 per second). */
    chance(p) {
      return next() < p;
    },
    /** One element of a non-empty array. */
    pick(items) {
      return items[Math.floor(next() * items.length)];
    },
  };
}
