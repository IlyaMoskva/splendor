/**
 * Seedable PRNG so games can be replayed and the authoritative host's shuffle
 * is reproducible if we ever need to debug a desync.
 *
 * mulberry32: tiny, fast, decent statistical properties, 32-bit state.
 * Good enough for shuffling a 90-card deck; we are not doing cryptography.
 */

export interface Rng {
  /** Returns a float in [0, 1). */
  next(): number;
  /** Returns a 32-bit unsigned integer. */
  nextU32(): number;
}

export function createRng(seed: number): Rng {
  // Coerce to 32-bit unsigned.
  let state = seed >>> 0;
  // Avoid the zero fixed point.
  if (state === 0) state = 0x9e3779b9;

  const nextU32 = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };

  return {
    nextU32,
    next: () => nextU32() / 4294967296,
  };
}

/** In-place Fisher-Yates shuffle. Returns the same array for chaining. */
export function shuffleInPlace<T>(arr: T[], rng: Rng): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}
