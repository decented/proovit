/**
 * Deterministic seeded RNG + stable string hash.
 *
 * The learning core and economy never call Math.random — determinism is an
 * acceptance requirement (replaying the same events/seeds must reproduce the
 * same schedule and payments). splitmix32 seeding + mulberry32 stream.
 */

import type { Rng } from './types';

/** Stable 32-bit FNV-1a hash of a string — used for seeds and jitter. */
export function hash32(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRng(seed: number | string, label = ''): Rng {
  const base = typeof seed === 'string' ? hash32(seed) : seed >>> 0;
  const next = mulberry32(label ? (base ^ hash32(label)) >>> 0 : base);
  return {
    next,
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    pick(items) {
      if (items.length === 0) throw new Error('pick from empty list');
      return items[Math.floor(next() * items.length)]!;
    },
    fork(forkLabel) {
      return createRng(base, `${label}/${forkLabel}`);
    },
  };
}

/**
 * Deterministic jitter in [lo, hi] from a composite key — the scheduler's
 * interval jitter (never Math.random; adaptive-retrieval brief D5).
 */
export function deterministicJitter(
  key: string,
  [lo, hi]: readonly [number, number],
): number {
  const u = hash32(key) / 0xffffffff;
  return lo + u * (hi - lo);
}
