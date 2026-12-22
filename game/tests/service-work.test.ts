import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { lunar } from '../src/worlds/valley/moon/lunar';
import { disposeScene } from '../src/worlds/valley/stage';
import type { Bench } from '../src/worlds/valley/bay/glasshouse/types';

const layouts = [0, 1, 2].flatMap((round) => [1, 2, 3].flatMap((level) => [false, true].map((direct) => ({ round, level, direct }))));

function frameFor(id: string, o: Partial<Bench>) {
  const round = o.round ?? 0, level = o.level ?? 1;
  const frame = lunar[id]!.frame({
    plan: lunar[id]!.initial(round, level), round, level, direct: false, tested: false,
    helped: false, complete: true, use: 0, plays: 0, edit() {}, play() {}, ...o,
  } as Bench);
  frame.scene.updateMatrixWorld(true);
  return frame;
}
const bounds = (o: T.Object3D) => new T.Box3().setFromObject(o, true);
function meshes(root: T.Object3D) {
  const found: T.Mesh[] = [];
  root.traverse((o) => { if (o instanceof T.Mesh) found.push(o); });
  return found;
}
function overlaps(a: T.Box3, b: T.Box3) {
  const s = a.clone().intersect(b);
  return !s.isEmpty() && Math.min(...s.getSize(new T.Vector3()).toArray()) > .004;
}

describe('MO11 carriage', () => {
  it.each(layouts)('goes out, pauses and reverses home on the rails: %o', (layout) => {
    for (const plays of [1, 2]) {
      const frame = frameFor('MO11', { ...layout, use: 1, plays });
      const car = frame.actions.find((a) => a.id === 'MO11-view-carriage')!.object!;
      const wheels = car.children[0]!.children.filter((c) => c instanceof T.Group);
      expect(wheels).toHaveLength(6);
      // The still (reduced motion) pose is at home, wheels unturned and on the rail tops.
      expect(car.position.x).toBeCloseTo(-3.35);
      for (const wheel of wheels) {
        expect(wheel.rotation.x).toBeCloseTo(0);
        expect(bounds(wheel).min.y).toBeCloseTo(.183, 3);
      }
      const own = new Set<T.Object3D>(meshes(car));
      const others = meshes(frame.scene).filter((m) => !own.has(m)).map(bounds);
      const bed = others.find((b) => Math.abs(b.max.y - .172) < .001 && b.max.x - b.min.x > 7)!;
      const xs: number[] = [];
      for (let step = 0; step <= 56; step++) {
        frame.animate!(step / 10);
        frame.scene.updateMatrixWorld(true);
        xs.push(car.position.x);
        expect(car.rotation.y).toBeCloseTo(Math.PI / 2);
        for (const wheel of wheels)
          expect(wheel.rotation.x).toBeCloseTo((car.position.x + 3.35) / (.29 * .52));
        const box = bounds(car);
        expect(box.min.y).toBeGreaterThan(.181);
        expect(box.min.y).toBeLessThan(.205);
        expect(box.min.x).toBeGreaterThanOrEqual(bed.min.x);
        expect(box.max.x).toBeLessThanOrEqual(bed.max.x);
        const parts = meshes(car).map(bounds);
        expect(others.filter((o) => parts.some((p) => overlaps(p, o)))).toEqual([]);
      }
      // Out (0 to 2.2 s), wait at the window, back (3 to 5.2 s), rest.
      for (let i = 1; i <= 56; i++) {
        const moved = xs[i]! - xs[i - 1]!;
        expect(Math.abs(moved)).toBeLessThan(.5);
        if (i <= 22) expect(moved).toBeGreaterThan(0);
        else if (i > 30 && i <= 52) expect(moved).toBeLessThan(0);
        else expect(moved).toBeCloseTo(0);
      }
      expect(xs[0]).toBeCloseTo(-3.35);
      expect(xs[26]).toBeCloseTo(3.35);
      expect(xs[56]).toBeCloseTo(-3.35);
      disposeScene(frame.scene);
    }
  });

  it('waits at home before a run and while the spare drum is used', () => {
    for (const o of [{ complete: false }, { use: 0 }, { use: 2, plays: 3 }]) {
      const frame = frameFor('MO11', o);
      frame.animate!(1);
      const car = frame.scene.children.find((c) => Math.abs(c.position.x + 3.35) < .001 && c.scale.x === .52);
      expect(car).toBeDefined();
      disposeScene(frame.scene);
    }
  });
});

describe('MO10 water', () => {
  it('lands mist on the soil in still and moving poses', () => {
    for (const layout of layouts) {
      const frame = frameFor('MO10', { ...layout, use: 1, plays: 1 });
      const tray = frame.actions.find((a) => a.id === 'MO10-mist')!.object!;
      const sprays = tray.children.filter((c) => c.children.length === 10);
      expect(sprays).toHaveLength(3);
      const lowest = () => {
        frame.scene.updateMatrixWorld(true);
        return Math.min(...sprays.map((s) => bounds(s).min.y));
      };
      const soil = .12 + .31;
      expect(Math.abs(lowest() - soil)).toBeLessThan(.01);
      for (let t = 0; t < 2; t += .05) {
        frame.animate!(t);
        const y = lowest();
        expect(y).toBeGreaterThan(soil - .01);
        expect(y).toBeLessThan(soil + .13);
      }
      disposeScene(frame.scene);
    }
  });

  it('sends a different wave on each press, watering both sides of every tray', () => {
    const orders: string[] = [];
    for (const plays of [1, 2, 3, 4]) {
      const frame = frameFor('MO10', { use: 1, plays });
      const tray = frame.actions.find((a) => a.id === 'MO10-mist')!.object!;
      const sprays = tray.children.filter((c) => c.children.length === 10);
      const first = [Infinity, Infinity, Infinity];
      for (let step = 0; step <= 60; step++) {
        frame.animate!(step / 20);
        frame.scene.updateMatrixWorld(true);
        expect(sprays.some((s) => s.visible)).toBe(true);
        sprays.forEach((spray, i) => {
          if (!spray.visible) return;
          first[i] = Math.min(first[i]!, step);
          for (const side of [spray.children.slice(0, 5), spray.children.slice(5)]) {
            const low = Math.min(...side.map((d) => bounds(d).min.y));
            expect(low).toBeGreaterThan(.42);
            expect(low).toBeLessThan(.56);
          }
        });
      }
      expect(first.every(Number.isFinite)).toBe(true);
      orders.push(first.join());
      disposeScene(frame.scene);
    }
    expect(new Set(orders.slice(0, 3)).size).toBe(3);
    expect(orders[3]).toBe(orders[0]);
  });

  it('connects the reservoir outlet to the channel without piercing the bottle', () => {
    const frame = frameFor('MO10', { use: 2, plays: 1 });
    const bottle = frame.actions.find((a) => a.id === 'MO10-stream')!.object!;
    const glass = new T.Box3(new T.Vector3(-4.1, .4, -2.75), new T.Vector3(-2.9, 2.2, -1.95));
    const pipes = frame.scene.children.filter((c) => c instanceof T.Mesh).map(bounds);
    expect(pipes.filter((p) => p.min.x < -3.4 && p.max.y > 2.4 && overlaps(p, glass))).toEqual([]);
    const outlet = new T.Vector3(-3.5, .34, -2.93), head = new T.Vector3(-2.94, .31, -3.3);
    expect(bounds(bottle).containsPoint(outlet)).toBe(true);
    const fed = meshes(frame.scene).filter((m) => m.visible && m.parent?.visible).map(bounds)
      .some((b) => b.containsPoint(outlet) && b.containsPoint(head));
    expect(fed).toBe(true);
    disposeScene(frame.scene);
  });

  const signs = (root: T.Object3D) => {
    const found: T.Object3D[] = [];
    root.traverse((o) => { if (o.userData.sign !== undefined) found.push(o); });
    return found;
  };
  const apart = (boxes: T.Box3[]) => boxes.every((a, i) => boxes.slice(i + 1).every((b) => !overlaps(a, b)));

  it('puts large tilted name and amount boards in front of each vessel', () => {
    for (const layout of layouts) {
      const plan = { reserve: 400, a: 200, b: 100, c: 300 };
      const frame = frameFor('MO10', { ...layout, complete: false, plan });
      const all = signs(frame.scene);
      const named = (text: string) => all.filter((s) => s.userData.sign === text);
      for (const text of ['Test tube', 'Tray 1', 'Tray 2', 'Tray 3', '400 ml', '200 ml', '100 ml', '300 ml'])
        expect(named(text).length, text).toBeGreaterThan(0);
      const main = all.filter((s) => s.userData.kind !== 'scale');
      const boards = main.map(bounds);
      expect(main).toHaveLength(9);
      expect(apart(boards)).toBe(true);
      for (const sign of main) {
        const { width, depth } = (sign.children[0] as T.Mesh<T.BoxGeometry>).geometry.parameters;
        expect(depth).toBeGreaterThanOrEqual(.5);
        expect(width).toBeGreaterThanOrEqual(1.6);
        expect(sign.rotation.x).toBeGreaterThan(.5);
      }
      for (const b of boards) {
        expect(Math.max(-b.min.x, b.max.x)).toBeLessThan(4.35);
        expect(b.min.y).toBeGreaterThan(.13);
      }
      const pads = frame.actions.map((a) => bounds(a.object!));
      expect(boards.every((b) => pads.every((p) => !overlaps(b, p)))).toBe(true);
      disposeScene(frame.scene);
    }
  });

  it('stamps readable scale numbers that clear each other and the next vessel', () => {
    for (const layout of layouts) {
      const frame = frameFor('MO10', { ...layout, complete: false });
      const scale = signs(frame.scene).filter((s) => s.userData.kind === 'scale');
      expect(scale.length).toBeGreaterThanOrEqual(20);
      const boards = scale.map(bounds);
      expect(apart(boards)).toBe(true);
      for (const b of boards) expect(b.max.y - b.min.y).toBeGreaterThanOrEqual(.33);
      const vessels = [...new Set(scale.map((s) => s.parent!))];
      const glass = vessels.map((v) => bounds(v.children[0]!).expandByPoint(v.position.clone().setY(2.5)));
      expect(boards.every((b) => glass.every((g) => !overlaps(b, g)))).toBe(true);
      disposeScene(frame.scene);
    }
  });

  it('sprays large pale droplets that travel clear of the foliage', () => {
    const frame = frameFor('MO10', { use: 1, plays: 1 });
    const tray = frame.actions.find((a) => a.id === 'MO10-mist')!.object!;
    for (const spray of tray.children.filter((c) => c.children.length === 10)) {
      for (const drop of spray.children as T.Mesh<T.SphereGeometry, T.MeshStandardMaterial>[]) {
        expect(drop.geometry.parameters.radius * 2).toBeGreaterThanOrEqual(.1);
        expect(drop.material.color.getHSL({ h: 0, s: 0, l: 0 }).l).toBeGreaterThan(.7);
      }
      for (const side of [spray.children.slice(0, 5), spray.children.slice(5)]) {
        const low = side.reduce((a, b) => (a.position.y < b.position.y ? a : b));
        expect(Math.abs(low.position.x)).toBeGreaterThan(.55);
        expect(low.position.z).toBeGreaterThan(.25);
      }
    }
    disposeScene(frame.scene);
  });

  it('carries a wide flowing channel above the seed trays', () => {
    const frame = frameFor('MO10', { use: 2, plays: 1 });
    const tray = frame.actions.find((a) => a.id === 'MO10-mist')!.object!;
    const water: T.Object3D[] = [], crests: T.Object3D[] = [];
    frame.scene.traverse((o) => {
      if (o.userData.flow === 'water') water.push(o);
      if (o.userData.flow === 'crest') crests.push(o);
    });
    expect(water).toHaveLength(1);
    expect(crests.length).toBeGreaterThanOrEqual(5);
    frame.animate!(0);
    frame.animate!(2);
    frame.scene.updateMatrixWorld(true);
    const channel = bounds(water[0]!);
    expect(channel.min.y).toBeGreaterThan(bounds(tray).max.y);
    expect(channel.max.z - channel.min.z).toBeGreaterThanOrEqual(.35);
    const before = crests.map((c) => c.position.x);
    frame.animate!(2.2);
    expect(crests.every((c, i) => c.visible && c.position.x !== before[i])).toBe(true);
    disposeScene(frame.scene);
  });
});
