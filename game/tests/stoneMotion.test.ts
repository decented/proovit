import { describe, it, expect } from 'vitest';
import { stoneMotion } from '../src/worlds/valley/bay/glasshouse/stoneMotion';

const D = 0.72;
const S = (i: number) => ({ x: -2.45 + i * 0.3, y: 0.84, z: -1.11 + i * 0.5 });
const E = (i: number) => ({ x: -1.515 + i * 0.4, y: 0.04, z: -3.2 - i * 0.35 });
const at = (p: number, i: number) => stoneMotion(p, i, S(i), E(i));
const same = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) =>
  a.x === b.x && a.y === b.y && a.z === b.z;
const idx = [0, 1, 2, 3];

describe('stoneMotion', () => {
  it('has exact endpoints and clamps progress', () => {
    for (const i of idx) {
      const a = at(0, i);
      expect(a).toEqual({ ...S(i), travel: 0 });
      const b = at(1, i);
      expect(b).toEqual({ ...E(i), travel: D });
      expect(at(-5, i)).toEqual(a);
      expect(at(9, i)).toEqual(b);
      expect(at(NaN, i)).toEqual(a);
    }
  });

  it('moves carts in the first 32% without overshoot, then holds', () => {
    let prev = 0;
    for (let k = 0; k <= 1000; k++) {
      const p = k / 1000;
      const t = at(p, 0).travel;
      expect(t).toBeGreaterThanOrEqual(prev);
      expect(t).toBeLessThanOrEqual(D);
      prev = t;
      if (p >= 0.32) expect(t).toBe(D);
    }
    expect(at(0.32, 0).travel).toBe(D);
    expect(at(0.16, 0).travel).toBeCloseTo(D / 2, 12);
  });

  it('keeps parcels on deck until their turn and sets them at end after', () => {
    for (const i of idx) {
      const s = 0.32 + 0.17 * i;
      for (let k = 0; k <= 50; k++) {
        const p = (s * k) / 50;
        const r = at(p, i);
        expect(r.x).toBe(S(i).x);
        expect(r.y).toBe(S(i).y);
        expect(r.z).toBeCloseTo(S(i).z - r.travel, 12);
      }
      expect(at(s + 1e-9, i).y).toBeGreaterThanOrEqual(S(i).y);
      expect(at(s + 0.17 + 1e-9, i)).toEqual({ ...E(i), travel: D });
    }
  });

  it('moves only one parcel at a time, in order', () => {
    for (let k = 0; k <= 4000; k++) {
      const p = k / 4000;
      const moving = idx.filter((i) => {
        const r = at(p, i);
        const moved = { ...S(i), z: S(i).z - D };
        return p > 0.32 && !same(r, moved) && !same(r, E(i));
      });
      expect(moving.length).toBeLessThanOrEqual(1);
      if (moving.length === 1) {
        const i = moving[0] as number;
        expect(p).toBeGreaterThanOrEqual(0.32 + 0.17 * i - 1e-9);
        expect(p).toBeLessThanOrEqual(0.32 + 0.17 * (i + 1) + 1e-9);
      }
    }
  });

  it('lifts clear, never drops below destination, no overshoot', () => {
    for (const i of idx) {
      let maxY = -Infinity;
      const lo = Math.min(S(i).x, E(i).x), hi = Math.max(S(i).x, E(i).x);
      const zl = E(i).z, zh = S(i).z;
      for (let k = 0; k <= 600; k++) {
        const r = at(k / 600, i);
        maxY = Math.max(maxY, r.y);
        expect(r.y).toBeGreaterThanOrEqual(E(i).y);
        expect(r.x).toBeGreaterThanOrEqual(lo - 1e-12);
        expect(r.x).toBeLessThanOrEqual(hi + 1e-12);
        expect(r.z).toBeGreaterThanOrEqual(zl - 1e-12);
        expect(r.z).toBeLessThanOrEqual(zh + 1e-12);
      }
      expect(maxY).toBeGreaterThanOrEqual(S(i).y + 0.8);
    }
  });

  it('has smooth joins (no velocity pops)', () => {
    const N = 6000;
    for (const i of idx) {
      let prev = at(0, i), pv = [0, 0, 0, 0];
      for (let k = 1; k <= N; k++) {
        const r = at(k / N, i);
        const v = [r.x - prev.x, r.y - prev.y, r.z - prev.z, r.travel - prev.travel];
        v.forEach((c, j) => expect(Math.abs(c - (pv[j] as number))).toBeLessThan(1e-3));
        pv = v;
        prev = r;
      }
    }
  });

  it('is deterministic', () => {
    for (const i of idx) expect(at(0.61, i)).toEqual(at(0.61, i));
  });
});
