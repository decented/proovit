import { describe, expect, it } from 'vitest';
import { Box3, Mesh, Vector3, type Object3D } from 'three';
import type { Bench } from '../src/worlds/valley/bay/glasshouse/types';
import { beltFrame } from '../src/worlds/valley/power/night-factory';

function makeBench(patch: Partial<Bench> = {}): Bench {
  const bench: Bench = {
    plan: { first: 0, second: 0 }, level: 1, round: 0,
    direct: false, tested: false, complete: false, helped: false, use: 0, plays: 0,
    edit(p) { bench.plan = { ...bench.plan, ...p }; },
    play(use) { bench.use = use; bench.plays++; },
    ...patch,
  };
  return bench;
}

describe('paired production belts', () => {
  it('keeps enlarged moving hubs inside both machines and on the loaded cart', () => {
    const frame = beltFrame(makeBench({ plan: { first: 1, second: 2 }, complete: true, use: 2 }));
    const bounds = (object: Object3D) => {
      object.updateWorldMatrix(true, false);
      return new Box3().setFromObject(object, true);
    };
    const bySize = (object: Object3D) => bounds(object).getSize(new Vector3());
    const clearance = (part: Box3, sides: Box3[]) => {
      expect(sides).toHaveLength(2);
      const [left, right] = sides.sort((a, b) => a.min.z - b.min.z);
      expect(part.min.z).toBeGreaterThan(left!.max.z);
      expect(part.max.z).toBeLessThan(right!.min.z);
    };
    const parts = [1, 2].map(lane => frame.scene.getObjectByName('Order ' + lane + ' travelling hub')!);
    parts.forEach((part, i) => {
      const press = frame.scene.getObjectByName('Order ' + (i + 1) + ' press')!;
      const dryer = frame.scene.getObjectByName('Order ' + (i + 1) + ' drying tunnel')!;
      expect(bySize(part).x).toBeGreaterThanOrEqual(.70);
      // Upright press posts, excluding the lamp, beam and movable die.
      const posts = press.children.filter(o => o instanceof Mesh && bySize(o).y > 1);
      frame.animate!(.8 + i * 1.45);
      expect(part.position.x).toBeCloseTo(press.position.x);
      clearance(bounds(part), posts.map(bounds));
      // The opening beneath the dryer roof is bounded by its two side walls.
      const walls = dryer.children.filter(o => o instanceof Mesh && bySize(o).y > .35);
      const roof = dryer.children.filter(o => o instanceof Mesh && bySize(o).z > 1);
      expect(roof).toHaveLength(1);
      frame.animate!(2.2 + i * 1.45);
      expect(part.position.x).toBeCloseTo(dryer.position.x);
      clearance(bounds(part), walls.map(bounds));
      expect(bounds(part).max.y).toBeLessThan(bounds(roof[0]!).min.y);
    });
    frame.animate!(10);
    const cart = frame.scene.getObjectByName('Two-hub cart')!;
    const deck = cart.children.find(o => o instanceof Mesh && o.position.y < .3 && bySize(o).z > 4)!;
    const platform = bounds(deck);
    const rails = cart.children.filter(o => o instanceof Mesh && o !== deck);
    expect(rails.length).toBeGreaterThan(0);
    for (const part of parts) {
      const load = bounds(part);
      expect(load.min.x).toBeGreaterThanOrEqual(platform.min.x);
      expect(load.max.x).toBeLessThanOrEqual(platform.max.x);
      expect(load.min.z).toBeGreaterThanOrEqual(platform.min.z);
      expect(load.max.z).toBeLessThanOrEqual(platform.max.z);
      expect(load.min.y).toBeCloseTo(platform.max.y, 5);
      expect(rails.some(rail => bounds(rail).intersectsBox(load))).toBe(false);
    }
  });

  it('offers physical hour targets, updates combined loads and shows a jam at the overloaded hour', () => {
    const bench = makeBench();
    let frame = beltFrame(bench);
    const first = frame.actions.find(a => a.id === 'PO11-first-1')!;
    const second = frame.actions.find(a => a.id === 'PO11-second-1')!;
    expect(first.object?.name).toBe('Blue order hour 1');
    expect(second.object?.name).toBe('Gold order hour 1');
    expect(first.object!.getWorldPosition(first.object!.position.clone()).distanceTo(
      second.object!.getWorldPosition(second.object!.position.clone()))).toBeGreaterThan(2);
    first.run(); second.run();
    bench.tested = true;
    frame = beltFrame(bench);
    expect(frame.scene.getObjectByName('Hour 1: 6 of 4')).toBeDefined();
    expect(frame.message).toContain('Jammed in hour 1');
    for (const i of [1, 2]) {
      const hub = frame.scene.getObjectByName('Order ' + i + ' travelling hub')!;
      const press = frame.scene.getObjectByName('Order ' + i + ' press')!;
      expect(hub.position.x).toBe(press.position.x);
    }
    frame.actions.find(a => a.id === 'PO11-second-2')!.run();
    bench.tested = false;
    frame = beltFrame(bench);
    expect(frame.scene.getObjectByName('Hour 2: 4 of 4')).toBeDefined();
    expect(frame.actions.find(a => a.id === 'PO11-second-2')!.selected).toBe(true);
  });

  it('keeps the same numeric schedule inputs as an alternative to the paired physical pieces', () => {
    const bench = makeBench({ direct: true });
    const frame = beltFrame(bench);
    expect(frame.actions).toHaveLength(4);
    const setting = frame.actions.find(a => a.id === 'PO11-first-2')!;
    expect(setting.object?.name).toBe('Blue order hour 2');
    setting.run();
    expect(bench.plan.first).toBe(2);
  });

  it.each([1, 2] as const)('advances the same hubs through the stages without reversing or duplicating on use %i', use => {
    const bench = makeBench({ plan: { first: 1, second: 2 }, complete: true, use });
    const frame = beltFrame(bench);
    const first = frame.scene.getObjectByName('Order 1 travelling hub')!;
    const second = frame.scene.getObjectByName('Order 2 travelling hub')!;
    const cart = frame.scene.getObjectByName('Two-hub cart')!;
    const initial = [first.position.clone(), second.position.clone(), cart.position.clone()];
    frame.animate!(0);
    expect(first.position.x).toBe(second.position.x);
    frame.animate!(.8);
    expect(first.position.x).toBeCloseTo(frame.scene.getObjectByName('Order 1 press')!.position.x);
    expect(second.position.x).toBeLessThan(first.position.x);
    frame.animate!(2.2);
    expect(first.position.x).toBeCloseTo(frame.scene.getObjectByName('Order 1 drying tunnel')!.position.x);
    expect(second.position.x).toBeCloseTo(frame.scene.getObjectByName('Order 2 press')!.position.x);
    let previous = [first.position.x, second.position.x];
    for (let t = 2.25; t <= 10; t += .025) {
      frame.animate!(t);
      [first, second].forEach((hub, i) => {
        expect(hub.position.x).toBeGreaterThanOrEqual(previous[i]! - 1e-9);
        expect(hub.position.x - previous[i]!).toBeLessThan(.4);
      });
      previous = [first.position.x, second.position.x];
    }
    expect(first.position.distanceTo(initial[0]!)).toBeLessThan(1e-6);
    expect(second.position.distanceTo(initial[1]!)).toBeLessThan(1e-6);
    expect(cart.position.distanceTo(initial[2]!)).toBeLessThan(1e-6);
    if (use === 2) {
      expect(first.position.x).toBe(cart.position.x);
      expect(second.position.x).toBe(cart.position.x);
      expect(first.position.z + second.position.z).toBeCloseTo(2 * cart.position.z);
      expect(cart.position.z).toBeGreaterThan(2.5);
    } else {
      expect(first.position.x).toBeLessThan(cart.position.x);
      expect(cart.position.z).toBeCloseTo((first.position.z + second.position.z) / 2);
    }
  });
});
