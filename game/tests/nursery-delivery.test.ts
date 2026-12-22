import * as T from 'three';
import { describe, expect, it } from 'vitest';
import type { Bench, Plan } from '../src/worlds/valley/bay/glasshouse/types';
import { gardenMissions } from '../src/worlds/valley/moon/mission-garden';

const brief = gardenMissions.MO06!;
const lengthsByTier = [
  [[3, 2, 5], [2, 3, 5], [2, 3, 5]],
  [[4, 2, 6], [3, 3, 6], [2, 4, 6]],
  [[4, 3, 7], [2, 5, 7], [3, 4, 7]],
];
const layouts = [1, 2, 3].flatMap((level) => [0, 1, 2].map((round) => ({ level, round, days: level + 4 })));
type Layout = (typeof layouts)[number];
type TestBench = Bench & { supplies?: Plan };

function solve({ level, round, days }: Layout): Plan {
  for (let s0 = 1; s0 <= days; s0++)
    for (let s1 = 1; s1 <= days; s1++)
      for (let s2 = 1; s2 <= days; s2++) {
        const plan = { s0, s1, s2, active: 0 };
        if (brief.check(plan, round, level).ok) return plan;
      }
  throw new Error('no solution');
}
function setup(layout: Layout) {
  const plan = Object.freeze(solve(layout)) as Plan;
  const b: TestBench = {
    plan,
    round: layout.round,
    level: layout.level,
    direct: false,
    tested: true,
    helped: false,
    complete: true,
    use: 0,
    plays: 0,
    edit() {},
    play(use: 1 | 2, supplies?: Plan) {
      b.use = use;
      b.plays++;
      b.supplies = supplies ? (JSON.parse(JSON.stringify(supplies)) as Plan) : undefined;
    },
  };
  const lengths = lengthsByTier[layout.level - 1]![layout.round]!;
  const finish = lengths.map((n, i) => plan[`s${i}`]! + n - 1);
  return { b, finish };
}
const frame = (b: Bench) => brief.frame(b);
type Frame = ReturnType<typeof frame>;
const find = (f: Frame, id: string) => f.actions.find((a) => a.id === id)!;
function act(b: Bench, id: 'mo06-harvest' | 'mo06-deliver') {
  find(frame(b), id).run();
  return frame(b);
}
const obj = (f: Frame, name: string) => f.scene.getObjectByName(name)!;
const bundle = (f: Frame, i: number) => obj(f, `mo06-bundle-${i}`);
function named(f: Frame, name: string) {
  const found: T.Object3D[] = [];
  f.scene.traverse((o) => {
    if (o.name === name) found.push(o);
  });
  return found;
}
const duration = (f: Frame) => f.scene.userData.duration as number;
const onShelf = (o: T.Object3D) => o.visible && Math.abs(o.position.z - 2.21) < 0.001;
const inCrate = (f: Frame, o: T.Object3D) =>
  o.visible && Math.abs(o.position.x - obj(f, 'mo06-wagon').position.x) < 0.3 && Math.abs(o.position.z + 2.98) < 0.001;
function pose(f: Frame) {
  const out: (number | boolean)[] = [obj(f, 'mo06-wagon').position.x];
  for (let i = 0; i < 3; i++) out.push(bundle(f, i).visible, ...bundle(f, i).position.toArray());
  f.scene.traverse((o) => {
    if (o.name.startsWith('mo06-plant-')) out.push(o.visible);
  });
  return out;
}
function checkMotion(f: Frame, finish: number[]) {
  const wagon = obj(f, 'mo06-wagon');
  const wheels = wagon.children.filter((o) => o.name === 'mo06-wheel');
  expect(wheels).toHaveLength(4);
  f.scene.updateMatrixWorld(true);
  const railTop = new T.Box3().setFromObject(obj(f, 'mo06-rail')).max.y;
  const last: (T.Vector3 | undefined)[] = [];
  const cargo = [0, 1, 2].map(i => bundle(f, i));
  const plants = finish.map((d, i) => named(f, `mo06-plant-${i}-${d}`));
  for (const group of plants) expect(group.length).toBeGreaterThan(0);
  let lastX: number | undefined;
  for (let t = 0; t <= duration(f) + 0.04; t += 0.02) {
    f.animate!(t);
    wagon.updateWorldMatrix(true, true);
    const x = wagon.position.x;
    expect(Math.abs(x)).toBeLessThanOrEqual(3.01);
    if (lastX !== undefined) expect(Math.abs(x - lastX)).toBeLessThan(0.1);
    lastX = x;
    for (const wheel of wheels) {
      expect(wheel.getWorldPosition(new T.Vector3()).y - 0.13).toBeCloseTo(railTop, 5);
      expect(wheel.rotation.z).toBeCloseTo(-x / 0.13, 5);
    }
    for (let i = 0; i < 3; i++) {
      const item = cargo[i]!;
      const picked = plants[i]!.every((p) => !p.visible);
      expect(item.visible).toBe(picked);
      const before = last[i];
      if (item.visible && before) expect(item.position.distanceTo(before)).toBeLessThan(0.2);
      last[i] = item.visible ? item.position.clone() : undefined;
    }
  }
}

const deckBox = (f: Frame) => new T.Box3().setFromObject(obj(f, 'mo06-deck'));
const packedOf = (o: T.Object3D) => o.getObjectByName('mo06-packed')!;
function riders(f: Frame) {
  f.scene.updateMatrixWorld(true);
  const top = deckBox(f).max.y;
  return [0, 1, 2]
    .map((i) => bundle(f, i))
    .filter((o) => o.visible && Math.abs(o.position.z + 2.98) < 1e-6 && Math.abs(o.position.y - top) < 1e-3);
}

describe('MO06 nursery harvest and delivery', () => {
  it.each(layouts)('carries chunky countable crops, seated and apart ($level/$round)', (layout) => {
    const { b } = setup(layout);
    const f = act(b, 'mo06-deliver');
    const last = new Map<T.Object3D, { x: number; scale: number }>();
    let most = 0;
    for (let t = 0; t <= duration(f); t += 0.02) {
      f.animate!(t);
      const aboard = riders(f);
      const deck = deckBox(f);
      const boxes = aboard.map((o) => new T.Box3().setFromObject(packedOf(o)));
      most = Math.max(most, aboard.length);
      boxes.forEach((box, n) => {
        expect(box.min.y).toBeCloseTo(deck.max.y, 3);
        expect(box.max.y - box.min.y).toBeGreaterThanOrEqual(0.4);
        expect(box.max.x - box.min.x).toBeGreaterThanOrEqual(0.23);
        expect(box.min.x).toBeGreaterThanOrEqual(deck.min.x);
        expect(box.max.x).toBeLessThanOrEqual(deck.max.x);
        expect(box.min.z).toBeGreaterThanOrEqual(deck.min.z);
        expect(box.max.z).toBeLessThanOrEqual(deck.max.z);
        for (const other of boxes.slice(n + 1)) expect(box.intersectsBox(other)).toBe(false);
      });
      for (const o of aboard) {
        const now = { x: o.position.x - obj(f, 'mo06-wagon').position.x, scale: packedOf(o).scale.x };
        const before = last.get(o);
        if (before) {
          expect(Math.abs(now.x - before.x)).toBeLessThan(0.05);
          expect(Math.abs(now.scale - before.scale)).toBeLessThan(0.1);
        }
        last.set(o, now);
        const pips: T.Object3D[] = [];
        packedOf(o).traverse((p) => {
          if (p.name === 'mo06-pip') pips.push(p);
        });
        expect(pips).toHaveLength(o.userData.count);
        expect(packedOf(o).getObjectByName(`mo06-veg-${o.userData.crop}`)).toBeDefined();
      }
    }
    expect(most).toBe(3);
  });

  it.each(layouts)('fills the wagon with a lone crop and keeps cargo continuous ($level/$round)', (layout) => {
    const { b, finish } = setup(layout);
    const first = Math.min(...finish);
    const previous = new Map<number, { x: number; scale: number }>();
    const read = (f: Frame, i: number) => ({
      x: bundle(f, i).position.x - obj(f, 'mo06-wagon').position.x,
      scale: packedOf(bundle(f, i)).scale.x,
    });
    for (let day = 1; day <= layout.days; day++) {
      const f = act(b, 'mo06-harvest');
      f.animate!(0);
      for (const [i, before] of previous) {
        expect(read(f, i).x).toBeCloseTo(before.x);
        expect(read(f, i).scale).toBeCloseTo(before.scale);
      }
      f.animate!(duration(f));
      const aboard = riders(f);
      if (day === first && aboard.length === 1) {
        const size = new T.Box3().setFromObject(packedOf(aboard[0]!)).getSize(new T.Vector3());
        expect(size.x).toBeGreaterThan(0.42);
        expect(size.y).toBeGreaterThan(0.55);
      }
      for (let i = 0; i < 3; i++) if (bundle(f, i).visible) previous.set(i, read(f, i));
    }
  });

  it.each(layouts)('picks only ripe crops day by day ($level/$round)', (layout) => {
    const { b, finish } = setup(layout);
    for (let day = 1; day <= layout.days; day++) {
      const f = act(b, 'mo06-harvest');
      expect(b.supplies!.day).toBe(day);
      checkMotion(f, finish);
      f.animate!(duration(f));
      for (let i = 0; i < 3; i++) {
        const ripe = finish[i]! <= day;
        expect(bundle(f, i).visible).toBe(ripe);
        if (ripe) expect(inCrate(f, bundle(f, i))).toBe(true);
        for (let d = 1; d <= layout.days; d++) {
          const plants = named(f, `mo06-plant-${i}-${d}`);
          expect(plants.every((p) => p.visible === !(ripe && d === finish[i]))).toBe(true);
        }
      }
    }
    expect(find(frame(b), 'mo06-harvest').disabled).toBe(true);
  });

  it.each(layouts)('finishes the week when delivering first ($level/$round)', (layout) => {
    const { b, finish } = setup(layout);
    expect(find(frame(b), 'mo06-deliver').label).toBe('Finish week + deliver');
    const f = act(b, 'mo06-deliver');
    f.animate!(0);
    for (let i = 0; i < 3; i++) expect(bundle(f, i).visible).toBe(false);
    checkMotion(f, finish);
    f.animate!(duration(f));
    for (let i = 0; i < 3; i++) expect(onShelf(bundle(f, i))).toBe(true);
    for (let i = 0; i < 3; i++) {
      const delivered = bundle(f, i);
      const fruit = named(f, 'unpacked crop').filter(o => o.parent?.parent === delivered && o.parent.visible);
      expect(fruit.length).toBe(delivered.userData.count);
      expect(delivered.position.y).toBeCloseTo(.345);
    }
    expect(obj(f, 'mo06-wagon').position.x).toBeCloseTo(-3);
    expect(b.supplies!.day).toBe(layout.days);
  });

  it.each(layouts)('delivers only current cargo, then resumes ($level/$round)', (layout) => {
    const { b, finish } = setup(layout);
    const first = Math.min(...finish);
    for (let day = 1; day <= first; day++) act(b, 'mo06-harvest');
    expect(find(frame(b), 'mo06-deliver').label).toBe('Deliver crate');
    const f = act(b, 'mo06-deliver');
    expect(f.message).toContain('For the lander');
    expect(b.supplies!.day).toBe(first);
    checkMotion(f, finish);
    f.animate!(duration(f));
    for (let i = 0; i < 3; i++) expect(onShelf(bundle(f, i))).toBe(finish[i]! <= first);
    if (first < layout.days) {
      const next = act(b, 'mo06-harvest');
      expect(b.supplies!.day).toBe(first + 1);
      checkMotion(next, finish);
    }
  });

  it.each(layouts)('repeats with bounded state and correct still poses ($level/$round)', (layout) => {
    const { b, finish } = setup(layout);
    for (const id of ['mo06-deliver', 'mo06-deliver', 'mo06-harvest', 'mo06-deliver'] as const) {
      const f = act(b, id);
      const still = pose(f);
      f.animate!(duration(f));
      expect(pose(f)).toEqual(still);
      f.animate!(0.7);
      const middle = pose(f);
      f.animate!(5);
      f.animate!(0.7);
      expect(pose(f)).toEqual(middle);
      checkMotion(f, finish);
      for (const value of Object.values(b.supplies!)) {
        expect(Number.isInteger(value)).toBe(true);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1440);
      }
      expect(pose(frame(b))).toEqual(still);
    }
  });

  it('keeps the track clear of the rack, posts and lander', () => {
    for (const layout of layouts) {
      const { b } = setup(layout);
      const f = frame(b);
      f.scene.updateMatrixWorld(true);
      const wagon = new T.Box3().setFromObject(obj(f, 'mo06-wagon'));
      const axles = named(f, 'mo06-axle').map(o => new T.Box3().setFromObject(o));
      for (const wheel of named(f, 'mo06-wheel')) {
        const centre = wheel.getWorldPosition(new T.Vector3());
        expect(axles.some(a => a.distanceToPoint(centre) < 1e-6)).toBe(true);
      }
      expect(wagon.max.z).toBeLessThan(-2.44);
      expect(wagon.min.z).toBeGreaterThan(-3.44);
      expect(new T.Box3().setFromObject(obj(f, 'mo06-shelf')).min.z).toBeGreaterThan(wagon.max.z);
    }
  });

  it('reads old and untrusted saves safely', () => {
    const { b, finish } = setup(layouts[0]!);
    b.use = 1;
    b.plays = 3;
    let f = frame(b);
    for (let i = 0; i < 3; i++) expect(bundle(f, i).visible).toBe(finish[i]! <= 3);
    b.use = 2;
    f = frame(b);
    for (let i = 0; i < 3; i++) expect(onShelf(bundle(f, i))).toBe(true);
    b.supplies = { day: -4, aboard: 999999, landed: 7, at: 500, from: -1, fresh: 7 };
    expect(() => frame(b)).not.toThrow();
    b.supplies = { day: 'bad' } as unknown as Plan;
    expect(() => act(b, 'mo06-deliver')).not.toThrow();
  });

  const manifestRows = (f: Frame) => [0, 1, 2].map((i) => obj(f, `mo06-manifest-row-${i}`));

  function checkManifest(f: Frame) {
    const sign = obj(f, 'mo06-manifest');
    const wagon = obj(f, 'mo06-wagon');
    expect(wagon.getObjectByName('mo06-manifest')).toBeUndefined();
    let most = 0;
    for (let t = 0; t <= duration(f) + 0.04; t += 0.02) {
      f.animate!(t);
      f.scene.updateMatrixWorld(true);
      const rows = manifestRows(f);
      rows.forEach((row, i) => {
        const item = bundle(f, i);
        expect(row.visible).toBe(item.visible && packedOf(item).visible);
        expect(row.userData.text).toBe(`${item.userData.crop} × ${item.userData.count}`);
      });
      const shown = rows.filter((row) => row.visible);
      most = Math.max(most, shown.length);
      expect(sign.visible).toBe(shown.length > 0);
      expect(sign.position.x).toBeCloseTo(wagon.position.x);
      const deck = deckBox(f);
      const cargoTop = Math.max(
        deck.max.y - deck.min.z,
        ...riders(f).map((o) => {
          const size = new T.Box3().setFromObject(packedOf(o));
          return size.max.y - size.min.z;
        }),
      );
      shown.forEach((row, n) => {
        const bounds = new T.Box3().setFromObject(row);
        expect(bounds.max.x - bounds.min.x).toBeGreaterThanOrEqual(4);
        expect(bounds.min.y).toBeGreaterThan(deck.max.y);
        // Screen height from a 45 degree camera is proportional to y - z.
        expect(bounds.min.y - bounds.max.z).toBeGreaterThan(cargoTop);
        const normal = new T.Vector3(0, 1, 0).applyQuaternion(row.getWorldQuaternion(new T.Quaternion()));
        expect(normal.y).toBeCloseTo(Math.SQRT1_2);
        expect(normal.z).toBeCloseTo(Math.SQRT1_2);
        for (const other of shown.slice(n + 1))
          expect(Math.abs(row.position.z - other.position.z)).toBeGreaterThanOrEqual(0.78);
      });
    }
    return most;
  }

  it.each(layouts)('labels only the cargo in transit ($level/$round)', (layout) => {
    const { b } = setup(layout);
    const f = act(b, 'mo06-deliver');
    expect(checkManifest(f)).toBe(3);
    f.animate!(duration(f));
    expect(obj(f, 'mo06-manifest').visible).toBe(false);
  });

  it.each(layouts)('keeps the manifest through daily picks until delivery ($level/$round)', (layout) => {
    const { b } = setup(layout);
    for (let day = 1; day <= layout.days; day++) checkManifest(act(b, 'mo06-harvest'));
    expect(manifestRows(frame(b)).every((row) => row.visible)).toBe(true);
    const f = act(b, 'mo06-deliver');
    checkManifest(f);
    f.animate!(duration(f));
    expect(obj(f, 'mo06-manifest').visible).toBe(false);
  });

  it('hides the manifest during planning', () => {
    const { b } = setup(layouts[0]!);
    b.complete = false;
    b.use = 1;
    b.plays = 3;
    const f = frame(b);
    expect(obj(f, 'mo06-manifest').visible).toBe(false);
    expect(manifestRows(f).every((row) => !row.visible)).toBe(true);
  });

  it('shows no produce or play actions before the plan is complete', () => {
    const { b } = setup(layouts[0]!);
    b.complete = false;
    const f = frame(b);
    for (let i = 0; i < 3; i++) expect(bundle(f, i).visible).toBe(false);
    expect(find(f, 'mo06-harvest')).toBeUndefined();
    expect(find(f, 'mo06-deliver')).toBeUndefined();
  });
});
