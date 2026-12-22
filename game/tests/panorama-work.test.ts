import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { lunar } from '../src/worlds/valley/moon/lunar';
import { disposeScene } from '../src/worlds/valley/stage';

function open(extra: object = {}, plan = { col: 3, row: 2 }, round = 0) {
  const calls: [number, Record<string, number> | undefined][] = [];
  const frame = (lunar as any).MO07.frame({
    plan, round, level: 1, direct: false, tested: false, helped: false, complete: true, plays: 0, use: 0,
    edit() {}, play(use: number, supplies?: Record<string, number>) { calls.push([use, supplies]); }, ...extra,
  });
  frame.scene.updateMatrixWorld(true);
  const model = frame.scene.getObjectByName('MO07-panorama-model') as T.Group | undefined;
  const press = (id: string) => frame.actions.find((a: any) => a.id === id).run();
  return { frame, model, calls, press };
}
const view = (n: number, extra: object = {}) => ({ use: 2, plays: n, supplies: { view: n }, ...extra });
function landmarks(model: T.Object3D) {
  const found = new Map<string, number>();
  model.traverse((o) => { if (o.name.startsWith('landmark-')) found.set(o.name.slice(9), o.position.x); });
  return found;
}

describe('MO07 panorama', () => {
  it('appears only once taken, and repeats through three headings', () => {
    const fresh = open();
    expect(fresh.model).toBeUndefined();
    fresh.press('MO07-panorama');
    expect(fresh.calls).toEqual([[2, { view: 1 }]]);
    for (const [taken, next] of [[1, 2], [2, 3], [3, 1]] as const) {
      const s = open(view(taken));
      s.press('MO07-panorama');
      expect(s.calls).toEqual([[2, { view: next }]]);
    }
  });
  it('keeps the view through weaving, with a way back', () => {
    const s = open(view(2));
    s.press('MO07-weave');
    expect(s.calls).toEqual([[1, { view: 2 }]]);
    const weaving = open(view(2, { use: 1 }));
    expect(weaving.model!.userData.heading).toBe('East');
    expect(weaving.frame.actions.map((a: any) => a.id)).toEqual(['MO07-weave', 'MO07-panorama']);
  });
  it('defaults old and invalid saves', () => {
    expect(open({ use: 2, plays: 1 }).model!.userData.heading).toBe('North');
    expect(open({ use: 1, plays: 1 }).model).toBeUndefined();
    for (const bad of [0, -1, 1.5, 99]) expect(open({ use: 1, supplies: { view: bad } }).model).toBeUndefined();
  });
  it('shows distinct real landmarks with heading and survey point lettering', () => {
    const views = [1, 2, 3].map((n) => open(view(n)).model!);
    const names = views.map((m) => [...landmarks(m).keys()]);
    expect(names[0]).toEqual(expect.arrayContaining(['earth', 'habitat-west', 'habitat-east', 'marker-C']));
    expect(names[1]).toEqual(expect.arrayContaining(['compass', 'mast', 'habitat-east']));
    expect(names[2]).toEqual(expect.arrayContaining(['marker-1', 'marker-5', 'habitat-west']));
    expect(names[1]).not.toContain('earth');
    views.forEach((m, i) => {
      for (const c of [['N', 'E', 'W'][i]!, 'D', '3']) expect(m.getObjectByName(`MO07-glyph-${c}`), c).toBeDefined();
    });
  });
  it('shifts landmarks with the survey point', () => {
    const d3 = landmarks(open(view(1)).model!);
    const b3 = landmarks(open(view(1), { col: 1, row: 2 }, 1).model!);
    expect(b3.get('earth')! - d3.get('earth')!).toBeGreaterThan(0.2);
  });
  it('has three depths, stands on the front floor, and nothing floats', () => {
    for (const [col, row, round] of [[3, 2, 0], [1, 2, 1], [3, 1, 2]] as const)
      for (const n of [1, 2, 3]) {
        const s = open(view(n), { col, row }, round);
        const model = s.model!;
        const depths = new Set<number>();
        model.traverse((o) => { if (o.name.startsWith('landmark-')) depths.add(o.position.z); });
        expect(depths.size).toBeGreaterThanOrEqual(2);
        const all = new T.Box3().setFromObject(model);
        expect(all.min.z).toBeGreaterThan(3);
        expect(all.max.z).toBeLessThanOrEqual(5.05);
        // Size limits follow the wide diorama (about 7.5 across, raised landmarks).
        // Occlusion of the rover and grid is checked from the camera angle below.
        expect(Math.max(-all.min.x, all.max.x)).toBeLessThan(3.9);
        expect(all.max.y).toBeLessThan(1.4);
        let loose: T.Box3[] = [];
        model.traverse((o) => { if ((o as T.Mesh).isMesh) loose.push(new T.Box3().setFromObject(o).expandByScalar(0.004)); });
        const joined = loose.filter((b) => b.min.y <= 0.01);
        loose = loose.filter((b) => !joined.includes(b));
        for (let i = 0; i < joined.length; i++) {
          const touching = loose.filter((b) => b.intersectsBox(joined[i]!));
          joined.push(...touching);
          loose = loose.filter((b) => !touching.includes(b));
        }
        expect(loose.length).toBe(0);
        disposeScene(s.frame.scene);
      }
  });
  it('keeps every marker letter apart from its neighbours', () => {
    for (const [col, row, round] of [[3, 2, 0], [1, 2, 1], [3, 1, 2]] as const)
      for (const n of [1, 2, 3]) {
        const boxes: T.Box3[] = [];
        open(view(n), { col, row }, round).model!.traverse((o) => {
          if (o.name.startsWith('landmark-marker')) boxes.push(new T.Box3().setFromObject(o.children[1]!));
        });
        boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect(a.intersectsBox(b)).toBe(false)));
      }
  });
  const cases = [[3, 2, 0], [1, 2, 1], [3, 1, 2]] as const;
  // Child's camera: high and oblique, looking along -z (assumed 50 degrees down).
  const E = (50 * Math.PI) / 180;
  function screen(o: T.Object3D) {
    const b = new T.Box3().setFromObject(o);
    return {
      x0: b.min.x, x1: b.max.x,
      y0: b.min.y * Math.cos(E) - b.max.z * Math.sin(E),
      y1: b.max.y * Math.cos(E) - b.min.z * Math.sin(E),
      near: (b.min.y + b.max.y) / 2 * Math.sin(E) + (b.min.z + b.max.z) / 2 * Math.cos(E),
    };
  }
  type Rect = ReturnType<typeof screen>;
  const hit = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  const meshes = (o: T.Object3D) => { const out: T.Object3D[] = []; o.traverse((m) => { if ((m as T.Mesh).isMesh) out.push(m); }); return out; };
  it('uses the width available downstage', () => {
    for (const n of [1, 2, 3]) {
      const size = new T.Box3().setFromObject(open(view(n)).model!).getSize(new T.Vector3());
      expect(size.x).toBeGreaterThan(7);
      expect(size.x).toBeLessThan(7.7);
    }
  });
  it('has large raised landmarks with character', () => {
    const north = open(view(1)).model!, east = open(view(2)).model!;
    const size = (m: T.Object3D, name: string) => new T.Box3().setFromObject(m.getObjectByName(`landmark-${name}`)!).getSize(new T.Vector3());
    expect(size(north, 'earth').x).toBeGreaterThan(0.5);
    expect(new T.Box3().setFromObject(north.getObjectByName('landmark-earth')!).max.y).toBeGreaterThan(1.2);
    expect(meshes(north.getObjectByName('landmark-earth')!).length).toBeGreaterThan(6);
    for (const name of ['habitat-west', 'habitat-east', 'solar-west', 'solar-east']) expect(size(north, name).x, name).toBeGreaterThan(0.7);
    expect(north.getObjectByName('landmark-habitat-west')!.children.filter((o) => o.name === 'MO07-lit').length).toBeGreaterThanOrEqual(3);
    expect(size(east, 'mast').y).toBeGreaterThan(1);
  });
  it('shows every marker character large and unobstructed from the camera', () => {
    for (const [col, row, round] of cases)
      for (const n of [1, 2, 3]) {
        const model = open(view(n), { col, row }, round).model!;
        const items: T.Object3D[] = [];
        model.traverse((o) => { if (o.name.startsWith('landmark-')) items.push(o); });
        for (const item of items.filter((o) => o.name.startsWith('landmark-marker'))) {
          const glyph = item.getObjectByName(`MO07-glyph-${item.name.slice(16)}`)!;
          const g = screen(glyph);
          expect(g.y1 - g.y0, item.name).toBeGreaterThan(0.3);
          for (const other of items.filter((o) => o !== item))
            for (const m of meshes(other)) {
              const r = screen(m);
              expect(r.near > g.near && hit(r, g), `${col},${row} view ${n}: ${other.name} over ${item.name}`).toBe(false);
            }
        }
      }
  });
  it('stays clear of the weaving rover', () => {
    for (const [col, row, round] of cases) {
      const s = open(view(1, { use: 1 }), { col, row }, round);
      const rover = s.frame.scene.getObjectByName('MO07-rover')!;
      const parts = meshes(s.model!).map(screen);
      const back = new T.Box3().setFromObject(s.model!).min.z;
      for (let t = 0; t <= 30; t += 0.1) {
        s.frame.animate!(10 + t);
        s.frame.scene.updateMatrixWorld(true);
        expect(back - new T.Box3().setFromObject(rover).max.z).toBeGreaterThan(0.3);
        const r = screen(rover);
        expect(parts.some((p) => hit(p, r))).toBe(false);
      }
    }
  });
  it('keeps the panorama leader off the compass letters', () => {
    const s = open(view(1));
    const pin = s.frame.actions.find((a: any) => a.id === 'MO07-panorama');
    const at = pin.object.getWorldPosition(new T.Vector3());
    const letters: T.Object3D[] = [];
    s.frame.scene.getObjectByName('MO07-compass')!.traverse((o: T.Object3D) => { if (o.name.startsWith('MO07-glyph')) letters.push(o); });
    for (const deg of [45, 50, 55, 65]) {
      const a = (deg * Math.PI) / 180;
      const top = pin.pinHeight * Math.cos(a) - at.z * Math.sin(a);
      for (const g of letters) {
        const b = new T.Box3().setFromObject(g);
        expect(top).toBeLessThan(b.min.y * Math.cos(a) - b.max.z * Math.sin(a));
      }
    }
  });
  it('unfolds to the same pose reduced motion shows', () => {
    const s = open(view(1));
    const wing = s.model!.getObjectByName('MO07-wing')!;
    const settled = wing.rotation.y;
    s.frame.animate!(10);
    expect(Math.abs(wing.rotation.y)).toBeLessThan(1e-6);
    s.frame.animate!(12);
    expect(wing.rotation.y).toBeCloseTo(settled);
  });
});
