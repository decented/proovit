import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { lunar } from '../src/worlds/valley/moon/lunar';
import { disposeScene } from '../src/worlds/valley/stage';
import type { Bench } from '../src/worlds/valley/bay/glasshouse/types';

const span = (from: number, to: number) => Array.from({ length: Math.round((to - from) / 0.04) + 1 }, (_, i) => from + i * 0.04);

// Renders one frame, then checks tread contact and triangle-level collisions at every sampled time.
function drive(id: string, patch: Partial<Bench>, plan: Record<string, number>, times: number[]) {
  const brief = lunar[id]!;
  const bench = { plan: { ...brief.initial(0, 1), ...plan }, round: 0, level: 1, direct: false, tested: false, helped: false, complete: false, use: 0, plays: 0, edit() {}, play() {}, ...patch } as Bench;
  const frame = brief.frame(bench);
  const bot = frame.scene.getObjectByName('Scout lunar helper')!;
  const own = new Set<T.Object3D>();
  bot.parent!.traverse((o) => own.add(o));
  const gaps: number[] = [];
  const hits = new Set<string>();
  const poses: T.Vector3[] = [];
  for (const t of [null, ...times]) {
    if (t !== null) frame.animate?.(t);
    frame.scene.updateMatrixWorld(true);
    poses.push(bot.parent!.position.clone());
    const solid: T.Mesh[] = [];
    frame.scene.traverseVisible((o) => {
      const m = o as T.Mesh;
      if (!m.isMesh || own.has(o)) return;
      const size = new T.Box3().setFromObject(m).getSize(new T.Vector3());
      // Painted deck strips stand under 2 cm proud; they are markings, not obstacles.
      const box = new T.Box3().setFromObject(m);
      if (size.y < 0.025 && box.max.y < 0.155) return;
      // Flat translucent light pools are glow, not matter.
      if ((m.material as T.Material).transparent && size.y < 0.05) return;
      solid.push(m);
    });
    const wheels = new Map<T.Object3D, T.Vector3>();
    const v = new T.Vector3();
    bot.traverse((o) => {
      if (o.name !== 'tread') return;
      const p = (o as T.Mesh).geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p as T.BufferAttribute, i).applyMatrix4(o.matrixWorld);
        const low = wheels.get(o.parent!.parent!);
        if (!low || v.y < low.y) wheels.set(o.parent!.parent!, v.clone());
      }
    });
    expect(wheels.size).toBe(4);
    for (const p of wheels.values()) {
      const hit = new T.Raycaster(new T.Vector3(p.x, p.y + 0.1, p.z), new T.Vector3(0, -1, 0)).intersectObjects(solid, false)[0];
      gaps.push(hit ? p.y - hit.point.y : 99);
    }
    const mine: T.Box3[] = [];
    let floor = Infinity;
    for (const p of wheels.values()) floor = Math.min(floor, p.y);
    bot.traverse((o) => { if ((o as T.Mesh).isMesh) mine.push(new T.Box3().setFromObject(o).expandByScalar(-0.003)); });
    const all = new T.Box3().setFromObject(bot);
    const tri = new T.Triangle();
    for (const m of solid) {
      const b = new T.Box3().setFromObject(m);
      if (b.max.y <= floor + 0.004 || !b.intersectsBox(all)) continue;
      const p = m.geometry.getAttribute('position') as T.BufferAttribute;
      const index = m.geometry.index;
      const n = index ? index.count : p.count;
      for (let i = 0; i < n; i += 3) {
        [tri.a, tri.b, tri.c].forEach((c, k) => c.fromBufferAttribute(p, index ? index.getX(i + k) : i + k).applyMatrix4(m.matrixWorld));
        if (mine.some((a) => a.intersectsTriangle(tri))) {
          const s = b.getSize(new T.Vector3()), c = b.getCenter(new T.Vector3());
          hits.add(`${m.geometry.type} c=${c.toArray().map((q) => q.toFixed(2))} s=${s.toArray().map((q) => q.toFixed(2))}`);
          break;
        }
      }
    }
  }
  disposeScene(frame.scene);
  return { gaps, hits: [...hits].slice(0, 12), poses };
}

function clean(r: ReturnType<typeof drive>) {
  expect(r.hits).toEqual([]);
  expect(Math.min(...r.gaps)).toBeGreaterThan(-0.003);
  expect(Math.max(...r.gaps)).toBeLessThan(0.004);
}

describe('MO09 Scout survey drive', () => {
  it('rests on the deck lane before any test', () => clean(drive('MO09', {}, {}, [0, 9])));
  for (const site of [1, 2, 3]) {
    const plan = { site, observed: 1 << (site - 1) };
    const x = (site - 2) * 2.75;
    it(`site ${site}: test drive, dome and repeat drive stay in contact and clear`, () => {
      for (const patch of [{ tested: true }, { complete: true }, { complete: true, use: 1, plays: 1 }]) {
        const r = drive('MO09', patch, plan, span(0, 2.4));
        clean(r);
        expect(r.poses[0]!.x).toBeCloseTo(x);
        expect(r.poses.at(-1)!.x).toBeCloseTo(x);
      }
      for (const plays of [1, 2]) {
        const r = drive('MO09', { complete: true, use: 2, plays }, plan, [...span(0, 2.4), 9]);
        clean(r);
        expect(r.poses[1]!.x).toBeCloseTo(-2.75);
        expect(r.poses.at(-1)!.x).toBeCloseTo(2.75);
        expect(r.poses[0]!.x).toBeCloseTo(2.75);
      }
    });
  }
});

describe('MO12 Scout annex drive', () => {
  const plan = { panels: 2, bank: 1 };
  it('waits on the deck before and after completion', () => {
    clean(drive('MO12', {}, {}, [0, 9]));
    clean(drive('MO12', { complete: true }, plan, [0, 9]));
    clean(drive('MO12', { complete: true, use: 2, plays: 1 }, plan, [0, 9]));
  });
  it('drives in one door and out the other, repeatably, with a matching still pose', () => {
    for (const plays of [1, 2]) {
      const r = drive('MO12', { complete: true, use: 1, plays }, plan, span(10, 15));
      clean(r);
      const [still, start] = r.poses;
      const end = r.poses.at(-1)!;
      expect(start!.x).toBeCloseTo(-3.7);
      expect(end.x).toBeCloseTo(4);
      expect(still!.distanceTo(end)).toBeLessThan(0.001);
      expect(r.poses.every((p) => Math.abs(p.z - start!.z) < 1e-6)).toBe(true);
    }
  });
});
