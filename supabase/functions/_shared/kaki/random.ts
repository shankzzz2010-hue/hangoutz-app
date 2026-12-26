// GENERATED from packages/shared/src/random.ts by scripts/sync-functions-shared.mjs. Do not edit.
/** FNV-1a string hash -> 32-bit seed. */
export function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Mulberry32: tiny, fast, deterministic PRNG returning floats in [0, 1).
 * Used for decorative layouts (chart light bars, map streets) so they look identical on
 * every render and device, and later for the plan-seeded jitter in scoring (spec 7.3).
 */
export function seededRandom(seed: number | string): () => number {
  let a = typeof seed === 'string' ? hashString(seed) : seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
