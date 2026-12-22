import { describe, it, expect } from 'vitest';
import { pavingMotion } from '../src/worlds/valley/bay/glasshouse/pavingMotion';

const R = 0.18;
const TAU = Math.PI * 2;
const angDiff = (a: number, b: number): number => {
  const d = (((a - b) % TAU) + TAU) % TAU;
  return Math.min(d, TAU - d);
};
const signs: Array<[number, number]> = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const sizes = [0.82, 1.5, 3.28];

describe('pavingMotion', () => {
  it('stays inside the square and clamps progress', () => {
    for (const [sx, sz] of signs) {
      for (const L of sizes) {
        const x0 = 5, z0 = -3, x1 = x0 + sx * L, z1 = z0 + sz * L;
        for (let i = 0; i <= 100; i++) {
          const m = pavingMotion(x0, z0, x1, z1, i / 100);
          expect(m.x).toBeGreaterThanOrEqual(Math.min(x0, x1) - 1e-9);
          expect(m.x).toBeLessThanOrEqual(Math.max(x0, x1) + 1e-9);
          expect(m.z).toBeGreaterThanOrEqual(Math.min(z0, z1) - 1e-9);
          expect(m.z).toBeLessThanOrEqual(Math.max(z0, z1) + 1e-9);
        }
        const lo = pavingMotion(x0, z0, x1, z1, -2);
        const z = pavingMotion(x0, z0, x1, z1, 0);
        const hi = pavingMotion(x0, z0, x1, z1, 7);
        const one = pavingMotion(x0, z0, x1, z1, 1);
        expect(lo).toEqual(z);
        expect(hi).toEqual(one);
        expect(z.distance).toBeCloseTo(0, 9);
      }
    }
  });

  it('keeps exact linear position on straights', () => {
    for (const [sx, sz] of signs) {
      for (const L of sizes) {
        const x0 = 1, z0 = 2, x1 = x0 + sx * L, z1 = z0 + sz * L;
        const a = pavingMotion(x0, z0, x1, z1, 0.125);
        expect(a.x).toBeCloseTo(x0 + sx * L / 2, 9);
        expect(a.z).toBeCloseTo(z0, 9);
        expect(a.yaw).toBeCloseTo(Math.atan2(sx, 0), 9);
        const b = pavingMotion(x0, z0, x1, z1, 0.375);
        expect(b.x).toBeCloseTo(x1, 9);
        expect(b.z).toBeCloseTo(z0 + sz * L / 2, 9);
        const c = pavingMotion(x0, z0, x1, z1, 0.625);
        expect(c.x).toBeCloseTo(x1 - sx * L / 2, 9);
        expect(c.z).toBeCloseTo(z1, 9);
        const d = pavingMotion(x0, z0, x1, z1, 0.875);
        expect(d.x).toBeCloseTo(x0, 9);
        expect(d.z).toBeCloseTo(z1 - sz * L / 2, 9);
        const e = pavingMotion(x0, z0, x1, z1, 0.1);
        expect(e.x).toBeCloseTo(x0 + sx * L * 0.4, 9);
      }
    }
  });

  it('places Bezier midpoints at quarter progress', () => {
    for (const [sx, sz] of signs) {
      const L = 2, x0 = 0, z0 = 0, x1 = sx * L, z1 = sz * L;
      const h = R / 4;
      const m1 = pavingMotion(x0, z0, x1, z1, 0.25);
      expect(m1.x).toBeCloseTo(x1 - sx * h, 9);
      expect(m1.z).toBeCloseTo(z0 + sz * h, 9);
      const m2 = pavingMotion(x0, z0, x1, z1, 0.5);
      expect(m2.x).toBeCloseTo(x1 - sx * h, 9);
      expect(m2.z).toBeCloseTo(z1 - sz * h, 9);
      const m3 = pavingMotion(x0, z0, x1, z1, 0.75);
      expect(m3.x).toBeCloseTo(x0 + sx * h, 9);
      expect(m3.z).toBeCloseTo(z1 - sz * h, 9);
      const m0 = pavingMotion(x0, z0, x1, z1, 0);
      expect(m0.x).toBeCloseTo(x0 + sx * h, 9);
      expect(m0.z).toBeCloseTo(z0 + sz * h, 9);
    }
  });

  it('has accurate cumulative distance', () => {
    for (const [sx, sz] of signs) {
      for (const L of sizes) {
        const x0 = -2, z0 = 4, x1 = x0 + sx * L, z1 = z0 + sz * L;
        const N = 4000;
        let acc = 0;
        let prev = pavingMotion(x0, z0, x1, z1, 0);
        for (let i = 1; i <= N; i++) {
          const cur = pavingMotion(x0, z0, x1, z1, i / N);
          acc += Math.hypot(cur.x - prev.x, cur.z - prev.z);
          prev = cur;
          if (i % 500 === 0) expect(Math.abs(cur.distance - acc)).toBeLessThan(0.001);
        }
        expect(Math.abs(pavingMotion(x0, z0, x1, z1, 1).distance - acc)).toBeLessThan(0.001);
      }
    }
  });

  it('is continuous in position, yaw and distance at corners and seam', () => {
    const eps = 1e-6;
    for (const [sx, sz] of signs) {
      for (const L of sizes) {
        const x0 = 0, z0 = 0, x1 = sx * L, z1 = sz * L;
        for (const q of [0, 0.25, 0.5, 0.75, 1]) {
          const a = pavingMotion(x0, z0, x1, z1, Math.max(0, q - eps));
          const b = pavingMotion(x0, z0, x1, z1, Math.min(1, q + eps));
          expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(1e-4);
          expect(angDiff(a.yaw, b.yaw)).toBeLessThan(1e-3);
          expect(Math.abs(a.distance - b.distance)).toBeLessThan(1e-4);
        }
        // zone boundaries
        const w = R / L / 4;
        for (const q of [0.25 - w, 0.25 + w, w, 1 - w]) {
          const a = pavingMotion(x0, z0, x1, z1, q - eps);
          const b = pavingMotion(x0, z0, x1, z1, q + eps);
          expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(1e-4);
          expect(angDiff(a.yaw, b.yaw)).toBeLessThan(1e-3);
        }
        const s = pavingMotion(x0, z0, x1, z1, 0);
        const e = pavingMotion(x0, z0, x1, z1, 1);
        expect(e.x).toBeCloseTo(s.x, 9);
        expect(e.z).toBeCloseTo(s.z, 9);
        expect(angDiff(e.yaw, s.yaw)).toBeLessThan(1e-9);
      }
    }
  });
});
