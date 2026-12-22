import { describe, expect, it } from 'vitest';
import { Box3, BoxGeometry, CylinderGeometry, Group, Mesh, PerspectiveCamera, Vector3, type Object3D } from 'three';
import { missions } from '../src/worlds/valley/moon/mission';
import { leaderEnd } from '../src/worlds/valley/stage';
import type { Bench, Plan } from '../src/worlds/valley/bay/glasshouse/types';

const brief = missions['MO05']!;
// Round 0, level 1: 3 rows x 4 columns, radishes in the outer columns.
const good: Plan = { r0: 0, c0: 1, d0: 1, l0: 3, r1: 0, c1: 2, d1: 1, l1: 3 };
function frame(patch: Plan, extra: Partial<Bench> = {}) {
  const bench: Bench = {
    plan: { ...brief.initial(0, 1), ...patch },
    round: 0, level: 1, direct: false, tested: false, helped: false, complete: false, use: 0, plays: 0,
    edit() {},
    play() {},
    ...extra,
  };
  const f = brief.frame(bench);
  f.scene.updateMatrixWorld(true);
  const obj = (id: string) => {
    const found = f.actions.find((a) => a.id === id)?.object;
    expect(found, id).toBeDefined();
    return found!;
  };
  return { f, obj };
}
const bounds = (o: Object3D) => new Box3().setFromObject(o);
function meshes(o: Object3D) {
  const all: Mesh[] = [];
  o.traverse((m) => {
    if (m instanceof Mesh) all.push(m);
  });
  return all;
}
const canvas = (cloth: Object3D) =>
  meshes(cloth).find((m) => m.geometry instanceof BoxGeometry && Math.abs(m.geometry.parameters.height - 0.027) < 1e-6)!;
const posts = (cloth: Object3D) =>
  meshes(cloth).filter((m) => {
    if (!(m.geometry instanceof CylinderGeometry)) return false;
    const s = bounds(m).getSize(new Vector3());
    return s.y > 0.2 && s.x < 0.1 && s.z < 0.1;
  });
const trayTop = (cell: Object3D) => bounds(cell.children[0]!).max.y;

describe('leader line endpoint', () => {
  const under = () => {
    const parent = new Group(),
      object = new Group();
    parent.position.set(3, 1, -2);
    parent.rotation.y = Math.PI / 2;
    parent.scale.setScalar(2);
    object.position.set(1, 0.5, 0);
    parent.add(object);
    return object;
  };
  const close = (v: Vector3, to: number[]) => v.toArray().forEach((n, i) => expect(n).toBeCloseTo(to[i]!));
  it('adds the leader height in world units under a transformed parent', () => {
    const object = under();
    close(leaderEnd({ object, pinHeight: 5, pinLeaderHeight: 0.3 }), [3, 2.3, -4]);
    // Zero is a real height, not a request for the fallback.
    close(leaderEnd({ object, pinHeight: 5, pinLeaderHeight: 0 }), [3, 2, -4]);
  });
  it('falls back to the label height, then the default', () => {
    const object = under();
    close(leaderEnd({ object, pinHeight: 5 }), [3, 7, -4]);
    close(leaderEnd({ object }), [3, 3.1, -4]);
  });
  it('stays on the same world point while the camera scrolls', () => {
    const action = { object: under(), pinHeight: 5, pinLeaderHeight: 0.3 };
    const camera = new PerspectiveCamera(47, 1, 0.12, 150);
    const out = new Vector3();
    for (const x of [0, 4]) {
      camera.position.set(x, 8, 10);
      camera.lookAt(x, 0, 0);
      camera.updateMatrixWorld(true);
      // Reusing the projected scratch vector must not carry into the next frame.
      close(leaderEnd(action, out), [3, 2.3, -4]);
      out.project(camera);
    }
  });
});

describe('MO05 shade house', () => {
  const pinned = (f: ReturnType<typeof frame>['f']) => f.actions.filter((a) => a.pin).map((a) => [a.id, a.label]);
  it('keeps projected chip names short, meaningful and correctly plural', () => {
    expect(pinned(frame({ ...good, l0: 3, l1: 1 }).f)).toEqual([
      ['mo05-select-0', '#1: 3 pots'],
      ['mo05-select-1', '#2: 1 pot'],
      ['mo05-rotate', 'Turn across'],
      ['mo05-shorter', 'Cut to 2 pots'],
      ['mo05-longer', 'Grow to 4 pots'],
    ]);
    expect(pinned(frame({ ...good, d0: 0, l0: 2 }).f).slice(2, 4)).toEqual([
      ['mo05-rotate', 'Turn down'],
      ['mo05-shorter', 'Cut to 1 pot'],
    ]);
  });
  it('drops blocked length captions but keeps their knobs and named actions', () => {
    for (const direct of [false, true])
      for (const [l, id, label] of [
        [1, direct ? 'mo05-pair-less' : 'mo05-shorter', '1 pot minimum'],
        [4, direct ? 'mo05-pair-more' : 'mo05-longer', '4 pots maximum'],
      ] as const) {
        const a = frame({ ...good, l0: l, l1: l }, { direct }).f.actions.find((x) => x.id === id)!;
        expect(a).toMatchObject({ label, disabled: true, pin: false });
        expect(a.object).toBeDefined();
      }
  });
  it('lifts length captions above their knobs without moving the knobs', () => {
    for (const direct of [false, true]) {
      const { f, obj } = frame({ ...good, l0: 2, l1: 2 }, { direct });
      const less = direct ? 'mo05-pair-less' : 'mo05-shorter';
      const more = direct ? 'mo05-pair-more' : 'mo05-longer';
      const height = (id: string) => f.actions.find((a) => a.id === id)!.pinHeight!;
      expect(height(more)).toBeGreaterThanOrEqual(5);
      expect(height(less) - height(more)).toBeGreaterThanOrEqual(1.5);
      for (const [id, z] of [[less, 1.5], [more, 2.52]] as const) {
        expect(obj(id).position.toArray()).toEqual([2.62, 0.1325, z]);
        expect(f.actions.find((a) => a.id === id)).toMatchObject({ pin: true, disabled: false });
      }
    }
  });
  it('aims only the length leaders at the top of their knobs', () => {
    for (const direct of [false, true]) {
      const { f, obj } = frame({ ...good, l0: 2, l1: 2 }, { direct });
      const ids: string[] = direct ? ['mo05-pair-less', 'mo05-pair-more'] : ['mo05-shorter', 'mo05-longer'];
      expect(f.actions.filter((a) => a.pinLeaderHeight !== undefined).map((a) => a.id)).toEqual(ids);
      for (const id of ids) {
        const origin = obj(id).getWorldPosition(new Vector3());
        const end = origin.y + f.actions.find((a) => a.id === id)!.pinLeaderHeight!;
        // The plus knob's cross is 1 mm taller than the minus bar.
        expect(Math.abs(end - bounds(obj(id)).max.y), id).toBeLessThan(0.0011);
      }
    }
  });
  it('says in its brief help that strips must not overlap', () => {
    expect((brief.hint as () => string)()).toMatch(/overlap/i);
  });
  it('names and applies paired changes in direct mode', () => {
    const edits: Plan[] = [];
    const { f } = frame(good, { direct: true, edit: (p: Plan) => void edits.push(p) });
    expect(pinned(f).slice(2).map((a) => a[1])).toEqual(['Both across', 'Both to 2 pots', 'Both to 4 pots']);
    for (const id of ['mo05-rotate', 'mo05-pair-less', 'mo05-pair-more']) f.actions.find((a) => a.id === id)!.run();
    expect(edits).toEqual([{ d0: 0, d1: 0 }, { l0: 2, l1: 2 }, { l0: 4, l1: 4 }]);
  });
  it('shows orientation and one marker per pot of length in the world', () => {
    for (const [d, l] of [[0, 1], [0, 4], [1, 3]] as const) {
      const { obj } = frame({ ...good, d0: d, l0: l });
      const pips = obj('mo05-rotate').children.filter((c) => c.name === 'mo05-length-pip');
      expect(pips).toHaveLength(l);
      const spine = obj('mo05-rotate').children.find((c) => c.name === 'mo05-direction')!;
      const size = bounds(spine).getSize(new Vector3());
      expect(d ? size.z > size.x : size.x > size.z).toBe(true);
      for (const p of pips) expect(d ? p.position.x : p.position.z).toBeCloseTo(0);
    }
  });
  it('keeps mistake feedback and help short without naming cells', () => {
    const check = (patch: Plan) => brief.check({ ...brief.initial(0, 1), ...good, ...patch }, 0, 1).feedback;
    const texts = [
      check({ r0: -1 }),
      check({ l0: 2 }),
      check({ c1: 1 }),
      check({ c0: 0 }),
      check({ d0: 0, d1: 0, c0: 0, c1: 0, r1: 1, l0: 4, l1: 4 }),
      (brief.hint as () => string)(),
    ];
    for (const text of texts) {
      expect(text.length, text).toBeLessThanOrEqual(64);
      expect(text).not.toMatch(/\b[A-G][1-9]\b|column|row [1-9]/);
    }
    expect(frame(good).f.message.length).toBeLessThanOrEqual(130);
  });
  it('moves a lamp light patch with the afternoon light', () => {
    const patch = (use: number) => {
      const found = frame(good, { complete: true, use }).f.scene.getObjectByName('mo05-light-patch');
      expect(found).toBeDefined();
      return found!.getWorldPosition(new Vector3());
    };
    expect(patch(0).distanceTo(patch(2))).toBeGreaterThan(0.6);
  });
  it('rests pots, shadows, posts and cloth rolls on their supports', () => {
    const { obj } = frame(good);
    const cell = obj('mo05-pot-0-1');
    const top = trayTop(cell);
    const pot = cell.children.find((c) => c instanceof Group)!;
    expect(Math.abs(bounds(pot).min.y - top), 'pot').toBeLessThan(0.008);
    const shadow = meshes(cell).find((m) => m.parent === cell && m.geometry instanceof BoxGeometry && m !== cell.children[0])!;
    expect(Math.abs(bounds(shadow).min.y - top), 'shadow').toBeLessThan(0.008);
    const feet = posts(obj('mo05-select-on-0'));
    expect(feet).toHaveLength(4);
    for (const p of feet) expect(Math.abs(bounds(p).min.y - top), 'post').toBeLessThan(0.008);
    const roll = obj('mo05-select-0');
    const table = bounds(roll.parent!.children[2]!).max.y;
    expect(Math.abs(bounds(roll).min.y - table), 'roll').toBeLessThan(0.008);
  });
  it('layers overlapping cloth and never hangs it past the tray', () => {
    const over = frame({ ...good, c1: 1 });
    const a = bounds(canvas(over.obj('mo05-select-on-0')));
    const b = bounds(canvas(over.obj('mo05-select-on-1')));
    expect(a.intersectsBox(b), 'cloths pass through each other').toBe(false);
    expect(posts(over.obj('mo05-select-on-1'))).toHaveLength(4);
    for (const p of posts(over.obj('mo05-select-on-1')))
      expect(bounds(p).min.y, 'upper post pierces lower cloth').toBeGreaterThanOrEqual(a.max.y - 0.001);
    const long = frame({ ...good, r0: 2 });
    const edge = bounds(long.obj('mo05-pot-2-1')).max.z;
    expect(bounds(canvas(long.obj('mo05-select-on-0'))).max.z).toBeLessThanOrEqual(edge + 0.01);
  });
  it('starts finished for reduced motion, keeps feet planted and replays to the same pose', () => {
    for (const use of [1, 2]) {
      const { f } = frame(good, { complete: true, use });
      const pose = () => {
        f.scene.updateMatrixWorld(true);
        return meshes(f.scene).flatMap((m) => m.matrixWorld.elements.map((v) => Math.round(v * 1000) / 1000 + 0));
      };
      const cloths = () => {
        const found: Object3D[] = [];
        f.scene.traverse((o) => {
          if (o.children.some((c) => c instanceof Mesh && c === canvas(o)) || o.name === 'mo05-strip') found.push(o);
        });
        return found;
      };
      const still = pose();
      const feet = () => cloths().flatMap((c) => posts(c).map((p) => bounds(p).min.y));
      const planted = feet();
      f.animate!(0);
      f.animate!(0.6);
      pose();
      feet().forEach((y, i) => expect(y, 'post lifted').toBeCloseTo(planted[i]!, 3));
      // Plants and the robot idle gently; cloth, sun and lamp must settle.
      const settled = (t: number) => {
        f.animate!(t);
        f.scene.updateMatrixWorld(true);
        return cloths().flatMap((c) => bounds(canvas(c)).min.toArray());
      };
      const early = settled(4);
      settled(9).forEach((v, i) => expect(v, 'cloth keeps bobbing').toBeCloseTo(early[i]!, 3));
      const end = cloths().map((c) => bounds(canvas(c)).min.y);
      f.scene.updateMatrixWorld(true);
      const fresh = frame(good, { complete: true, use });
      const rest: number[] = [];
      fresh.f.scene.traverse((o) => {
        if (o instanceof Mesh && o === canvas(o.parent!)) rest.push(bounds(o).min.y);
      });
      end.forEach((y, i) => expect(y, 'still pose differs from finished pose').toBeCloseTo(rest[i]!, 3));
      expect(still.length).toBeGreaterThan(0);
      const weave = fresh.obj('mo05-weave');
      const sun = fresh.obj('mo05-sun');
      expect(weave).not.toBe(sun);
      expect(bounds(weave).intersectsBox(bounds(sun))).toBe(false);
      expect(bounds(weave).getSize(new Vector3()).x, 'weave is its own small prop').toBeLessThan(1.2);
    }
  });
});
