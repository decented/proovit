import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { gardenMissions } from '../src/worlds/valley/moon/mission-garden';
import type { Bench, Plan } from '../src/worlds/valley/bay/glasshouse/types';

const layouts = [
  { name: '3 rows', level: 1, round: 2, rows: 3, cols: 5, aisle: 2, plan: { r: 0, c: 0, rows: 2, cols: 2 } },
  { name: '4 rows', level: 1, round: 0, rows: 4, cols: 5, aisle: 2, plan: { r: 0, c: 0, rows: 3, cols: 2 } },
  { name: '5 rows, 5 columns', level: 2, round: 1, rows: 5, cols: 5, aisle: 2, plan: { r: 1, c: 0, rows: 4, cols: 2 } },
  { name: '5 rows, 6 columns', level: 3, round: 0, rows: 5, cols: 6, aisle: 3, plan: { r: 1, c: 0, rows: 4, cols: 3 } },
];
type Layout = (typeof layouts)[number];
function bench(l: Layout, extra: Partial<Bench> = {}): Bench {
  const b: Bench = {
    plan: { ...l.plan, corner: 0 },
    round: l.round,
    level: l.level,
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
      if (supplies) b.supplies = { ...supplies };
    },
    ...extra,
  };
  return b;
}
function view(b: Bench) {
  const frame = gardenMissions.MO04!.frame(b);
  frame.scene.updateMatrixWorld(true);
  return frame;
}
type Frame = ReturnType<typeof view>;
function at(f: Frame, t: number) {
  f.animate?.(t);
  f.scene.updateMatrixWorld(true);
}
function named(f: Frame, prefix: string) {
  const found: T.Object3D[] = [];
  f.scene.traverse((o) => {
    if (o.name.startsWith(prefix)) found.push(o);
  });
  return found;
}
const bounds = (o: T.Object3D) => new T.Box3().setFromObject(o, true);
const bot = (f: Frame) => f.scene.getObjectByName('Scout lunar helper')!;
const press = (f: Frame, id: string) => f.actions.find((a) => a.id === id)!.run();
const world = (o: T.Object3D) => o.getWorldPosition(new T.Vector3());
const times = [0, 0.13, 0.4, 0.77, 1.1, 1.4, 1.65, 3];

function expectGrounded(f: Frame) {
  const floors = named(f, 'aisle floor').map(bounds).sort((a, b) => a.min.z - b.min.z);
  let reach = floors[0]!.max.z;
  for (const floor of floors) {
    expect(floor.min.z).toBeLessThanOrEqual(reach + 1e-4);
    expect(floor.max.y).toBeCloseTo(0.345, 4);
    reach = Math.max(reach, floor.max.z);
  }
  const door = named(f, 'aisle door')[0]!;
  for (const t of times) {
    at(f, t);
    const body = bounds(bot(f));
    expect(body.min.y).toBeCloseTo(0.345, 4);
    expect(body.min.z).toBeGreaterThanOrEqual(floors[0]!.min.z);
    expect(body.max.z).toBeLessThanOrEqual(reach);
    expect(body.min.z).toBeGreaterThan(-3.145);
    for (const part of door.children) expect(body.intersectsBox(bounds(part))).toBe(false);
    for (const module of named(f, 'bed module')) expect(body.intersectsBox(bounds(module))).toBe(false);
  }
}

describe.each(layouts)('MO04 aisle, $name', (l) => {
  it('keeps Scout grounded and clear in both directions without turning', () => {
    const b = bench(l);
    const first = view(b);
    expect(first.actions.map((a) => a.id)).toEqual(['mo04-trolley', 'mo04-harvest']);
    expectGrounded(first);
    at(first, 3);
    const destination = world(bot(first));
    press(first, 'mo04-trolley');
    const back = view(b);
    at(back, 0);
    expect(world(bot(back)).z).toBeCloseTo(destination.z);
    expect(bot(back).parent!.rotation.y).toBeCloseTo(Math.PI);
    expectGrounded(back);
    at(back, 3);
    expect(world(bot(back)).z).toBeGreaterThan(destination.z);
  });

  it('rolls the wheels forward by the world distance travelled', () => {
    const f = view(bench(l));
    const axle = named(f, 'tread')[0]!.parent!.parent!;
    at(f, 0);
    const from = world(bot(f)).z;
    expect(axle.rotation.x).toBeCloseTo(0);
    at(f, 3);
    expect(axle.rotation.x).toBeCloseTo((from - world(bot(f)).z) / (0.232 * 0.57));
  });

  it('stops before a module in any row of the aisle', () => {
    for (let r = 0; r < l.rows; r++) {
      const f = view(bench(l, { complete: false, plan: { r, c: l.aisle, rows: 1, cols: 1, corner: 0 } }));
      expectGrounded(f);
      at(f, 3);
      const module = bounds(named(f, 'bed module')[0]!);
      const gap = bounds(bot(f)).min.z - module.max.z;
      expect(gap).toBeGreaterThan(0);
      expect(gap).toBeLessThan(0.1);
    }
  });

  it('moves whole rows from their beds into the tray, keeps them, then replants', () => {
    const b = bench(l);
    const { rows, cols } = l.plan;
    for (let row = 0; row < rows; row++) {
      const before = view(b);
      const sources = named(before, 'bed plant').slice(0, cols).map(world);
      press(before, 'mo04-harvest');
      const after = view(b);
      expect(named(after, 'tray plant')).toHaveLength((row + 1) * cols);
      expect(named(after, 'bed plant')).toHaveLength((rows - row - 1) * cols);
      const moving = named(after, 'tray plant').slice(-cols);
      at(after, 0);
      moving.forEach((plant, i) => expect(world(plant).distanceTo(sources[i]!)).toBeLessThan(1e-4));
      at(after, 4);
      const tray = bounds(named(after, 'harvest tray')[0]!);
      for (const plant of named(after, 'tray plant')) {
        const p = world(plant);
        expect(p.x > tray.min.x && p.x < tray.max.x && p.z > tray.min.z && p.z < tray.max.z).toBe(true);
      }
      expect(after.message).toContain(`${(row + 1) * cols} of ${rows * cols}`);
      press(after, 'mo04-trolley');
      expect(named(view(b), 'tray plant')).toHaveLength((row + 1) * cols);
    }
    const full = view(b);
    expect(full.actions.find((a) => a.id === 'mo04-harvest')!.label).toBe('Replant the bed');
    press(full, 'mo04-harvest');
    const replanted = view(b);
    expect(named(replanted, 'tray plant')).toHaveLength(0);
    expect(named(replanted, 'bed plant')).toHaveLength(rows * cols);
  });

  it('shows the final state without animation', () => {
    const b = bench(l);
    press(view(b), 'mo04-harvest');
    const still = view(b);
    const positions = named(still, 'tray plant').map(world);
    const scout = world(bot(still));
    at(still, 10);
    named(still, 'tray plant').forEach((p, i) => expect(world(p).distanceTo(positions[i]!)).toBeLessThan(1e-4));
    expect(world(bot(still)).distanceTo(scout)).toBeLessThan(1e-4);
  });
});

describe('MO04 saved free play', () => {
  const l = layouts[1]!;
  it('reads saves which have only use and plays', () => {
    const odd = view(bench(l, { use: 1, plays: 1 }));
    const even = view(bench(l, { use: 1, plays: 2 }));
    expect(world(bot(odd)).z).toBeLessThan(world(bot(even)).z);
    expect(named(view(bench(l, { use: 2, plays: 1 })), 'tray plant')).toHaveLength(l.plan.cols);
  });
  it('ignores invalid counters', () => {
    for (const bad of [-1, 1.5, Number.NaN, 9999]) {
      const f = view(bench(l, { use: 1, plays: 1, supplies: { far: bad, drove: bad, picked: bad, last: bad } }));
      expect(named(f, 'tray plant')).toHaveLength(0);
      expectGrounded(f);
    }
  });
});
