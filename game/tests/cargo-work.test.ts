import { describe, expect, it } from 'vitest';
import { Box3, Mesh, type Object3D, Raycaster, Vector3 } from 'three';
import { missions } from '../src/worlds/valley/moon/mission';
import type { Bench, Plan } from '../src/worlds/valley/bay/glasshouse/types';

function frame(extra: Partial<Bench> = {}, patch: Plan = {}, round = 0, level = 1) {
  const m = missions.MO02!;
  const bench: Bench = {
    plan: { ...m.initial(round, level), ...patch }, round, level, direct: false, tested: false,
    helped: false, complete: false, use: 0, plays: 0, edit() {}, play() {}, ...extra,
  };
  return m.frame(bench);
}
const shown = (o: Object3D | null): boolean => !o || (o.visible && shown(o.parent));
function all(root: Object3D, name: string) {
  root.updateMatrixWorld(true);
  const found: Object3D[] = [];
  root.traverse((o) => {
    if (o.name === name && shown(o)) found.push(o);
  });
  return found;
}
const bounds = (o: Object3D) => new Box3().setFromObject(o);
const labelsOn = (root: Object3D) =>
  ['cargo-0', 'cargo-1', 'cargo-2', 'cargo-3', 'spare'].flatMap((n) => all(root, n).flatMap((p) => all(p, 'kg-label')));
// Sight lines towards a camera in front of and above the deck.
function unobscured(root: Object3D, label: Object3D, when: string) {
  const meshes: Object3D[] = [];
  const own = new Set<Object3D>();
  label.traverse((o) => own.add(o));
  root.traverse((o) => {
    if (o instanceof Mesh && shown(o) && !own.has(o)) meshes.push(o);
  });
  const b = bounds(label);
  for (const deg of [40, 55, 70])
    for (const u of [0.08, 0.5, 0.92])
      for (const v of [0.15, 0.5, 0.85]) {
        const from = new Vector3(b.min.x + (b.max.x - b.min.x) * u, b.max.y + 0.01, b.min.z + (b.max.z - b.min.z) * v);
        const dir = new Vector3(0, Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180));
        const hit = new Raycaster(from, dir).intersectObjects(meshes, false);
        expect(hit.length, `${when} kg ${label.userData.kg} hidden at ${deg}`).toBe(0);
      }
}
const weights = [[[4, 5, 3, 3], [4, 5, 4, 3], [3, 5, 3, 3]], [[5, 7, 5, 4], [4, 7, 4, 5], [5, 8, 5, 5]], [[7, 10, 6, 6], [8, 11, 7, 6], [7, 11, 7, 6]]];
const plans: Plan[] = Array.from({ length: 16 }, (_, m) => ({ p0: m & 1, p1: (m >> 1) & 1, p2: (m >> 2) & 1, p3: (m >> 3) & 1 }));

describe('MO02 captions stay clear of mass and dial', () => {
  it('pins only the antenna, led to its dish, and keeps every item tappable and named', () => {
    for (let level = 1; level <= 3; level++)
      for (let round = 0; round < 3; round++)
        for (const plan of plans) {
          const f = frame({}, plan, round, level);
          f.scene.updateMatrixWorld(true);
          expect(f.actions.map((a) => a.label)).toEqual(['Antenna', 'Tank', 'Lamp', 'Tray'].map((n, i) =>
            `${plan[`p${i}`] === 1 ? 'Unload' : 'Roll'} ${n} ${weights[level - 1]![round]![i]} kg`));
          f.actions.forEach((a, i) => {
            expect(a.id).toBe(`mo02-pod-${i}`);
            expect(a.object!.name).toBe(`cargo-${i}`);
          });
          expect(f.actions.filter((a) => a.pin).map((a) => a.id)).toEqual(['mo02-pod-0']);
          const a = f.actions[0]!;
          const y = a.object!.getWorldPosition(new Vector3()).y;
          const art = bounds(all(a.object!, 'cargo-art')[0]!);
          const mass = bounds(all(a.object!, 'kg-label')[0]!);
          const leader = y + (a.pinLeaderHeight ?? 0);
          expect(leader).toBeGreaterThan(mass.max.y + 0.5);
          expect(leader).toBeLessThanOrEqual(art.max.y);
          expect(leader).toBeGreaterThan(art.max.y - 0.5);
          expect(y + (a.pinHeight ?? 0)).toBeGreaterThan(art.max.y + 0.7);
          expect(a.pinBelow).toBeFalsy();
        }
  });
  it('hangs the fit caption below the comms, away from the limit', () => {
    for (const direct of [false, true])
      for (const use of [0, 1, 2]) {
        const f = frame({ complete: true, use, direct }, { p0: 1, p2: 1 });
        const fit = f.actions.find((a) => a.id === 'mo02-install')!;
        expect(fit.label).toBe('Fit the garden kit');
        expect(fit.pin).toBe(true);
        expect(fit.object!.name).toBe('garden-comms');
        expect(fit.pinBelow).toBe(true);
      }
  });
});

describe('MO02 weights are readable in the world', () => {
  it('shows all four masses, large and unobscured, on both routes and every load', () => {
    for (let level = 1; level <= 3; level++)
      for (let round = 0; round < 3; round++)
        for (const direct of [false, true])
          for (const plan of plans) {
            const f = frame({ direct }, plan, round, level);
            const labels = labelsOn(f.scene);
            expect(labels.map((l) => l.userData.kg)).toEqual(weights[level - 1]![round]);
            for (const l of labels) {
              const b = bounds(l);
              expect(b.max.z - b.min.z).toBeGreaterThanOrEqual(0.5);
              expect(b.min.x).toBeGreaterThan(-3.8);
              expect(b.max.x).toBeLessThan(3.8);
              unobscured(f.scene, l, `${level}/${round} ${direct} ${JSON.stringify(plan)}`);
            }
            labels.forEach((a, i) => labels.slice(i + 1).forEach((b) => expect(bounds(a).intersectsBox(bounds(b))).toBe(false)));
          }
  }, 60000);
  it('keeps each item in its own column between shelf and scale', () => {
    const a = frame();
    const b = frame({}, { p0: 1, p1: 1, p2: 1, p3: 1 });
    for (let i = 0; i < 4; i++) {
      const x = (s: Object3D) => all(s, `cargo-${i}`)[0]!.getWorldPosition(new Vector3()).x;
      expect(x(a.scene)).toBeCloseTo(x(b.scene));
    }
  });
  it('marks only the limit on the raised dial, never a live total', () => {
    for (const direct of [false, true]) {
      const f = frame({ direct }, { p0: 1, p1: 1 });
      const every = all(f.scene, 'kg-label');
      expect(every).toHaveLength(5);
      const limit = all(all(f.scene, 'dial')[0]!, 'kg-label');
      expect(limit.map((l) => l.userData.kg)).toEqual([10]);
      unobscured(f.scene, limit[0]!, 'limit');
      expect(all(f.scene, 'limit-stop')).toHaveLength(1);
      expect(all(f.scene, 'live-needle')).toHaveLength(1);
    }
  });
  it('sinks the scale further for more weight without passing through its base', () => {
    const y = (plan: Plan) => all(frame({}, plan).scene, 'scale-deck')[0]!.position.y;
    expect(y({}) - y({ p0: 1 })).toBeGreaterThan(0.05);
    expect(y({ p0: 1 })).toBeGreaterThan(y({ p0: 1, p1: 1 }));
    const full = frame({}, { p0: 1, p1: 1, p2: 1, p3: 1 }).scene;
    expect(bounds(all(full, 'scale-deck')[0]!).min.y).toBeGreaterThan(bounds(all(full, 'scale-base')[0]!).max.y - 0.005);
  });
  it('stands the antenna and trays on their skids, clear of the weight tag', () => {
    const f = frame();
    for (let i = 0; i < 4; i++) {
      const pod = all(f.scene, `cargo-${i}`)[0]!;
      const art = bounds(all(pod, 'cargo-art')[0]!);
      const at = pod.getWorldPosition(new Vector3());
      expect(Math.abs(art.min.y - (at.y + 0.26)), `art ${i}`).toBeLessThan(0.006);
      expect(art.max.z - at.z, `front ${i}`).toBeLessThanOrEqual(0.46);
      expect(Math.max(art.max.x - at.x, at.x - art.min.x), `width ${i}`).toBeLessThan(0.74);
    }
    const parts = all(all(f.scene, 'cargo-3')[0]!, 'cargo-art')[0]!.children.map(bounds).sort((a, b) => a.min.y - b.min.y);
    let top = parts[0]!.max.y;
    for (const p of parts.slice(1)) {
      expect(p.min.y - top).toBeLessThan(0.006);
      top = Math.max(top, p.max.y);
    }
  });
  it('keeps weights readable while moving, offloaded and on the cart, repeatedly', () => {
    for (const direct of [false, true])
      for (const use of [0, 1, 2])
        for (let plays = 0; plays < 2; plays++) {
          const f = frame({ complete: true, use, plays, direct }, { p0: 1, p2: 1, p3: 1 });
          for (const t of [0, 0.5, 1, 1.5, 2, 3, 30]) {
            f.animate?.(t);
            const labels = labelsOn(f.scene);
            expect(labels).toHaveLength(4);
            for (const l of labels) expect(l.getWorldScale(new Vector3()).x).toBeCloseTo(1);
          }
          for (const l of labelsOn(f.scene)) unobscured(f.scene, l, `use ${use} ${direct}`);
          if (use === 2) {
            const spare = all(f.scene, 'spare')[0]!.getWorldPosition(new Vector3());
            const cart = all(f.scene, 'cart')[0]!.getWorldPosition(new Vector3());
            expect(Math.abs(spare.x - cart.x)).toBeLessThan(0.05);
            expect(Math.abs(spare.z + 0.3 - cart.z)).toBeLessThan(0.05);
          }
        }
  });
});
