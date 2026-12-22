import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { lunar } from '../src/worlds/valley/moon/lunar';
import { disposeScene } from '../src/worlds/valley/stage';
import type { Bench, Plan } from '../src/worlds/valley/bay/glasshouse/types';

const layouts = [0, 1, 2].flatMap((round) => [1, 2, 3].flatMap((level) => [false, true].map((direct) => ({ round, level, direct }))));
const plan = (reserve: number, a: number, b: number, c: number): Plan => ({ reserve, a, b, c });

function frameFor(o: Partial<Bench>) {
  const round = o.round ?? 0, level = o.level ?? 1;
  const frame = lunar.MO10!.frame({
    plan: plan(0, 0, 0, 0), round, level, direct: false, tested: false,
    helped: false, complete: false, use: 0, plays: 0, edit() {}, play() {}, ...o,
  } as Bench);
  frame.scene.updateMatrixWorld(true);
  return frame;
}
function where(root: T.Object3D, test: (o: T.Object3D) => boolean) {
  const found: T.Object3D[] = [];
  root.traverse((o) => { if (test(o)) found.push(o); });
  return found;
}
const stripOf = (scene: T.Object3D) => {
  const found = where(scene, (o) => o.userData.kind === 'litre-strip');
  expect(found).toHaveLength(1);
  return found[0]!;
};
function read(scene: T.Object3D) {
  const strip = stripOf(scene);
  const cells = where(strip, (o) => o.userData.cell !== undefined);
  const held = [0, 0, 0, 0];
  let water = 0, over = 0, slots = 0;
  for (const cell of cells) {
    if (!cell.userData.over) slots++;
    for (const part of cell.children) {
      if (!part.visible) continue;
      if (part.userData.part === 'water') water += part.scale.x * 100;
      if (part.userData.part === 'tile') {
        held[part.userData.holder as number]! += part.scale.x * 100;
        if (cell.userData.over) over += part.scale.x * 100;
      }
    }
  }
  const status = where(strip, (o) => o.userData.part === 'status')[0]!;
  return { slots, water: Math.round(water), held: held.map(Math.round), over: Math.round(over), status, text: status.userData.text as string, cells };
}
const bounds = (o: T.Object3D) => new T.Box3().setFromObject(o, true);
const overlaps = (a: T.Box3, b: T.Box3) => {
  const s = a.clone().intersect(b);
  return !s.isEmpty() && Math.min(...s.getSize(new T.Vector3()).toArray()) > .004;
};

describe('MO10 litre strip', () => {
  it.each(layouts)('has ten 100 ml blocks to the litre, clear of the rack and controls: %o', (layout) => {
    const frame = frameFor(layout);
    const s = read(frame.scene);
    const total = [1000, 1000, 1400][(layout.round + (layout.level - 1) * 2) % 3]!;
    expect(s.slots).toBe(total / 100);
    expect(s.water).toBe(total);
    const xs = s.cells.map((c) => c.position.x);
    const steps = xs.slice(1).map((x, i) => x - xs[i]!);
    steps.forEach((step, i) => {
      expect(step).toBeGreaterThanOrEqual(.4);
      if (i === 9) expect(step).toBeGreaterThan(steps[0]! + .15);
      else expect(step).toBeCloseTo(steps[0]!);
    });
    const box = bounds(stripOf(frame.scene));
    expect(Math.max(-box.min.x, box.max.x)).toBeLessThan(4.35);
    const others = where(frame.scene, (o) => o.userData.sign !== undefined).concat(frame.actions.map((a) => a.object!));
    expect(others.filter((o) => overlaps(box, bounds(o)))).toEqual([]);
    disposeScene(frame.scene);
  });

  it('moves every block to one place only, at all levels', () => {
    for (const layout of layouts) for (const p of [plan(100, 0, 0, 0), plan(400, 200, 200, 200), plan(200, 100, 300, 0), plan(100, 300, 300, 300)]) {
      const frame = frameFor({ ...layout, plan: p });
      const s = read(frame.scene);
      const total = s.slots * 100, sum = p.reserve! + p.a! + p.b! + p.c!;
      expect(s.held).toEqual([p.reserve, p.a, p.b, p.c]);
      expect(s.water).toBe(Math.max(0, total - sum));
      expect(s.over).toBe(Math.max(0, sum - total));
      expect(s.text).toBe(sum > total ? `${sum - total} ml over` : `${total - sum} ml left`);
      expect(frame.message).toContain(s.text);
      expect(s.text.length).toBeLessThan(16);
      disposeScene(frame.scene);
    }
  });

  it('keeps every block of the largest overdraw', () => {
    const frame = frameFor({ level: 2, plan: plan(1400, 1400, 1400, 1400) });
    const s = read(frame.scene);
    expect(s.held).toEqual([1400, 1400, 1400, 1400]);
    expect(s.over).toBe(4200);
    expect(s.text).toBe('4200 ml over');
    disposeScene(frame.scene);
  });

  it('marks the test tube and trays apart, matching tags on the vessels', () => {
    const frame = frameFor({ plan: plan(100, 100, 100, 100) });
    const marks = read(frame.scene).cells.slice(0, 4).map((c) => ({
      colour: ((c.children.find((p) => p.userData.part === 'tile') as T.Mesh).material as T.MeshStandardMaterial).color.getHex(),
      pips: c.children.filter((p) => p.userData.part === 'pip' && p.visible).length,
    }));
    expect(marks.map((m) => m.pips)).toEqual([0, 1, 2, 3]);
    expect(marks[0]!.colour).not.toBe(marks[1]!.colour);
    const tags = where(frame.scene, (o) => o.userData.tag !== undefined);
    expect(tags.map((t) => t.userData.tag)).toEqual([0, 1, 2, 3]);
    disposeScene(frame.scene);
  });

  it('follows the knobs, including the common dose', () => {
    for (const direct of [false, true]) {
      let p = plan(0, 0, 0, 0);
      const edit = (patch: Plan) => { p = { ...p, ...patch }; };
      const press = (id: string) => {
        const frame = frameFor({ direct, plan: p, edit });
        const run = Object.values(frame.actions.find((a) => a.id === id)!).find((v) => typeof v === 'function') as () => void;
        run();
        disposeScene(frame.scene);
        const next = frameFor({ direct, plan: p, edit });
        const s = read(next.scene);
        disposeScene(next.scene);
        return s;
      };
      expect(press('MO10-reserve-more').text).toBe('900 ml left');
      const dosed = press('MO10-a-more');
      expect(dosed.held).toEqual(direct ? [100, 100, 100, 100] : [100, 100, 0, 0]);
      expect(dosed.water).toBe(direct ? 600 : 800);
      expect(press('MO10-a-less').water).toBe(900);
    }
  });

  it('keeps the reservoir level equal to the water left in a draft', () => {
    const level = (p: Plan) => {
      const frame = frameFor({ plan: p });
      const bottle = frame.scene.children.find((c) => Math.abs(c.position.x + 3.5) < .01 && c.children.length > 10)!;
      const fluid = bottle.children.find((c) => c instanceof T.Mesh && c.geometry instanceof T.BoxGeometry && Math.abs(c.geometry.parameters.depth - .76) < .001)!;
      const out = fluid.visible ? fluid.scale.y : 0;
      disposeScene(frame.scene);
      return out;
    };
    expect(level(plan(0, 0, 0, 0))).toBeCloseTo(1);
    expect(level(plan(100, 200, 200, 200))).toBeCloseTo(.3);
    expect(level(plan(400, 300, 300, 300))).toBe(0);
  });

  it('drains without losing water while pouring, then states the result', () => {
    for (const p of [plan(100, 300, 300, 300), plan(400, 400, 400, 400)]) {
      const frame = frameFor({ plan: p, tested: true });
      let before = Infinity;
      for (let t = 0; t <= 3.2; t += .05) {
        frame.animate!(t);
        const s = read(frame.scene);
        const moved = s.held.reduce((a, b) => a + b, 0);
        expect(Math.abs(s.water + moved - s.over - 1000)).toBeLessThanOrEqual(3);
        expect(s.water).toBeLessThanOrEqual(before);
        if (t === 0) expect(s.water).toBe(1000);
        if (t > .1 && t < 2.6) expect(s.status.visible).toBe(false);
        before = s.water;
      }
      const end = read(frame.scene);
      expect(end.status.visible).toBe(true);
      expect(end.held).toEqual([p.reserve, p.a, p.b, p.c]);
      disposeScene(frame.scene);
    }
  });

  it('draws large blocks with thick, distinct holder markings', () => {
    for (const layout of layouts) {
      const frame = frameFor({ ...layout, plan: plan(100, 100, 100, 100) });
      const cells = read(frame.scene).cells.slice(0, 4);
      const size = bounds(stripOf(frame.scene)).getSize(new T.Vector3());
      expect(size.x).toBeGreaterThan(7.5);
      const colours = new Set<number>();
      cells.forEach((cell, holder) => {
        const tile = cell.children.find((p) => p.userData.part === 'tile') as T.Mesh<T.BoxGeometry, T.MeshStandardMaterial>;
        expect(tile.geometry.parameters.width).toBeGreaterThanOrEqual(.45);
        expect(tile.geometry.parameters.depth).toBeGreaterThanOrEqual(.8);
        colours.add(tile.material.color.getHex());
        const stripes = cell.children.filter((p) => p.userData.part === 'pip' && p.visible) as T.Mesh<T.BoxGeometry>[];
        expect(stripes).toHaveLength(holder);
        for (const s of stripes) {
          expect(s.geometry.parameters.width).toBeGreaterThanOrEqual(.35);
          expect(s.geometry.parameters.depth).toBeGreaterThanOrEqual(.14);
        }
        expect(cell.children.find((p) => p.userData.part === 'seal')!.visible).toBe(holder === 0);
      });
      expect(colours.size).toBe(4);
      disposeScene(frame.scene);
    }
  });

  it('puts an oversized plus or minus on every key, without overlapping keys', () => {
    for (const layout of layouts) {
      const frame = frameFor({ ...layout, plan: plan(100, 100, 100, 100) });
      for (const a of frame.actions) {
        const symbols = a.object!.children.filter((c) => c.userData.part === 'symbol');
        expect(symbols).toHaveLength(a.id.endsWith('-more') ? 2 : 1);
        expect(bounds(symbols[0]!).getSize(new T.Vector3()).x).toBeGreaterThanOrEqual(1.1);
      }
      const keys = frame.actions.map((a) => bounds(a.object!));
      expect(keys.every((k, i) => keys.slice(i + 1).every((other) => !overlaps(k, other)))).toBe(true);
      disposeScene(frame.scene);
    }
  });

  it('links the shared keys to all three trays in direct mode only', () => {
    for (const layout of layouts) {
      const frame = frameFor(layout);
      const branches = where(frame.scene, (o) => o.userData.kind === 'shared-branch');
      expect(branches).toHaveLength(layout.direct ? 1 : 0);
      if (layout.direct) {
        const heads = where(branches[0]!, (o) => o.userData.tray !== undefined);
        expect(heads.map((h) => h.userData.tray)).toEqual([1, 2, 3]);
        heads.forEach((h, i) => expect(h.position.x).toBeCloseTo((i - .5) * 2.15));
        const keys = frame.actions.map((a) => bounds(a.object!));
        const link = bounds(branches[0]!);
        expect(link.max.z).toBeGreaterThan(4);
        expect(where(branches[0]!, (o) => o instanceof T.Mesh).filter((m) => keys.some((k) => overlaps(k, bounds(m))))).toEqual([]);
      }
      disposeScene(frame.scene);
    }
  });

  it('hints with ten blocks to the litre without giving the dose', () => {
    for (const { round, level, direct } of layouts) {
      const text = lunar.MO10!.hint({ round, level, direct } as Bench);
      expect(text).toContain('Ten blocks make 1 litre');
      expect(text).not.toMatch(/tray (gets|has)|each tray|300 ml/i);
    }
  });

  it('aligns direct keys with what they dose and leaves the branch in the open', () => {
    for (const layout of layouts) {
      const frame = frameFor({ ...layout, plan: plan(100, 100, 100, 100) });
      const key = (id: string) => frame.actions.find((a) => a.id === 'MO10-' + id)!.object!;
      if (!layout.direct) {
        expect([key('reserve-more').position.z, key('reserve-less').position.z]).toEqual([1.92, 3.26]);
        expect(where(frame.scene, (o) => o.userData.keyName !== undefined || o.userData.part === 'deck')).toEqual([]);
        disposeScene(frame.scene);
        continue;
      }
      const names = where(frame.scene, (o) => o.userData.keyName !== undefined);
      expect(names.map((n) => n.userData.keyName).sort()).toEqual(['All 3 trays', 'Test tube']);
      const signs = where(frame.scene, (o) => o.userData.sign !== undefined && o.userData.kind !== 'scale').map(bounds);
      const signFront = Math.max(...signs.map((b) => b.max.z));
      const keys = frame.actions.map((a) => bounds(a.object!));
      const keyBack = Math.min(...keys.map((k) => k.min.z));
      expect(keyBack - signFront).toBeGreaterThan(.9);
      const deck = bounds(where(frame.scene, (o) => o.userData.part === 'deck')[0]!);
      for (const [id, x, text] of [['reserve', -3.225, 'Test tube'], ['a', 1.075, 'All 3 trays']] as const) {
        const name = bounds(names.find((n) => n.userData.keyName === text)!);
        for (const end of ['more', 'less']) {
          const pad = key(`${id}-${end}`);
          expect(pad.position.x).toBeCloseTo(x);
          const b = bounds(pad);
          expect(b.min.x).toBeGreaterThanOrEqual(deck.min.x);
          expect(b.max.x).toBeLessThanOrEqual(deck.max.x);
          expect(b.max.z).toBeLessThan(name.min.z);
          expect(overlaps(b, deck)).toBe(false);
        }
        expect((name.min.x + name.max.x) / 2).toBeCloseTo(x);
        expect(name.max.z).toBeLessThanOrEqual(deck.max.z);
        expect(overlaps(name, deck)).toBe(false);
      }
      const branch = where(frame.scene, (o) => o.userData.kind === 'shared-branch')[0]!;
      const stem = bounds(where(branch, (o) => o.userData.part === 'stem')[0]!);
      expect((stem.min.x + stem.max.x) / 2).toBeCloseTo(1.075);
      expect(stem.min.z).toBeGreaterThan(signFront);
      expect(keyBack - stem.max.z).toBeLessThan(.05);
      expect(stem.max.z).toBeLessThanOrEqual(keyBack);
      const pipes = where(branch, (o) => o instanceof T.Mesh).map(bounds);
      expect(pipes.filter((p) => signs.some((s) => overlaps(p, s)) || keys.some((k) => overlaps(p, k)))).toEqual([]);
      disposeScene(frame.scene);
    }
  });

  it('does not depend on the answer', () => {
    const p = plan(200, 100, 100, 100);
    const picture = (round: number) => {
      const frame = frameFor({ round, plan: p });
      const s = read(frame.scene);
      const out = JSON.stringify([s.slots, s.water, s.held, s.text, s.cells.map((c) => c.position.toArray())]);
      disposeScene(frame.scene);
      return out;
    };
    expect(picture(0)).toBe(picture(1));
  });
});
