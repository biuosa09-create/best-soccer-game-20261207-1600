// A tiny seeded random source (mulberry32) so a match, a crowd and a screenshot
// scene play the same way from the same seed.

/** Create a generator returning numbers in [0, 1) from a 32-bit seed. */
export function createRandom(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random number in [min, max) from `rng`. */
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

/** Pick one entry of `list` with `rng`. */
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}
