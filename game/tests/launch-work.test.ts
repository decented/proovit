import { describe, expect, it } from 'vitest';
import { Box3, Group, Mesh, type Object3D, Vector3 } from 'three';
import { missions } from '../src/worlds/valley/moon/mission';
import { mark } from '../src/worlds/valley/moon/mission-art';
import type { Bench, Plan } from '../src/worlds/valley/bay/glasshouse/types';

const floor = 0.1325;
function box(o: Object3D) {
  o.updateWorldMatrix(true, true);
  const b = new Box3();
  const walk = (n: Object3D) => {
    if (!n.visible) return;
    if (n instanceof Mesh) b.union(new Box3().setFromObject(n));
    n.children.forEach(walk);
  };
  walk(o);
  return b;
}
const named = (root: Object3D, name: string) => {
  const found: Object3D[] = [];
  root.traverse((o) => {
    if (o.name === name) found.push(o);
  });
  return found;
};
const one = (root: Object3D, name: string) => {
  const found = named(root, name)[0];
  expect(found, name).toBeDefined();
  return found!;
};
const hits = (a: Object3D, b: Object3D) => {
  const x = box(a).expandByScalar(-0.02);
  const y = box(b).expandByScalar(-0.02);
  return !x.isEmpty() && !y.isEmpty() && x.intersectsBox(y);
};
function frame(id: string, extra: Partial<Bench> = {}, patch: Plan = {}, round = 0, level = 1) {
  const m = missions[id]!;
  const bench: Bench = {
    plan: { ...m.initial(round, level), ...patch }, round, level, direct: false, tested: false,
    helped: false, complete: false, use: 0, plays: 0, edit() {}, play() {}, ...extra,
  };
  return m.frame(bench);
}
function pose(root: Object3D) {
  const values: number[] = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => values.push(...o.matrixWorld.elements.map((n) => Math.round(n * 1000) / 1000 + 0)));
  return values;
}
const times = Array.from({ length: 101 }, (_, i) => i * 0.05);
const solved: Plan = { departure: 565 };
const kit: Plan = { p0: 1, p2: 1, p3: 1 };

const centre = { x: -0.85, z: 0 };
// Plan-view distance of every visible vertex from the dial centre.
function radii(o: Object3D) {
  o.updateWorldMatrix(true, true);
  const out: number[] = [];
  const v = new Vector3();
  o.traverse((n) => {
    if (!(n instanceof Mesh)) return;
    const at = n.geometry.getAttribute('position');
    for (let i = 0; i < at.count; i++) {
      v.fromBufferAttribute(at, i).applyMatrix4(n.matrixWorld);
      out.push(Math.hypot(v.x - centre.x, v.z - centre.z));
    }
  });
  expect(out.length).toBeGreaterThan(0);
  return out;
}
const size = (o: Object3D) => box(o).getSize(new Vector3());
const tickIds = Array.from({ length: 12 }, (_, i) => `mo01-tick-${i}`);
const control = (f: ReturnType<typeof frame>, id: string) => {
  const object = f.actions.find((a) => a.id === id)?.object;
  expect(object, id).toBeDefined();
  return object!;
};

describe('MO01 clock clarity', () => {
  it('gives all twelve marks large numerals that stay inside the arcs', () => {
    for (let level = 1; level <= 3; level++) {
      const f = frame('MO01', {}, {}, 0, level);
      const ticks = tickIds.map((id) => control(f, id));
      const inner = Math.min(...radii(one(f.scene, 'clock-arcs')));
      ticks.forEach((tick, i) => {
        const numeral = one(tick, 'numeral');
        expect(size(numeral).z, `height ${i}`).toBeGreaterThanOrEqual(0.289);
        expect(Math.max(...radii(tick)), `arcs ${i}`).toBeLessThan(inner);
        ticks.slice(i + 1).forEach((other) => expect(hits(tick, other), `mark ${i}`).toBe(false));
      });
      expect(Math.max(...radii(one(f.scene, 'clock-arcs')))).toBeLessThanOrEqual(2);
    }
  });
  it('keeps both hands inside the marks at every minute position through the day', () => {
    // 65-minute steps visit all twelve minute positions.
    for (let departure = 0; departure <= 1435; departure += 65) {
      const f = frame('MO01', {}, { departure });
      const inner = Math.min(...tickIds.flatMap((id) => radii(control(f, id))));
      for (const name of ['minute-hand', 'hour-hand'])
        expect(Math.max(...radii(one(f.scene, name))), `${name} ${departure}`).toBeLessThan(inner);
    }
  });
  it('shows large digital times, including noon', () => {
    for (const departure of [565, 720, 725, 1435]) {
      const f = frame('MO01', {}, { departure });
      const shown = one(f.scene, 'departure-time');
      expect(size(shown).z).toBeGreaterThanOrEqual(0.47);
      expect(size(shown).x).toBeGreaterThan(1.2);
      for (const name of ['opens-time', 'closes-time'])
        expect(size(one(f.scene, name)).z, name).toBeGreaterThanOrEqual(0.45);
      expect(hits(one(f.scene, 'opens-time'), one(f.scene, 'closes-time'))).toBe(false);
    }
  });
  it('stands the board and readout behind the dial, clear of every other piece', () => {
    for (let level = 1; level <= 3; level++)
      for (const state of [{}, { direct: true }, { tested: true }, { complete: true, use: 2 }]) {
        const f = frame('MO01', state, {}, 0, level);
        const board = one(f.scene, 'board');
        const readout = one(f.scene, 'clock-readout');
        expect(box(board).max.z).toBeLessThan(-1.5);
        for (const o of [board, readout]) expect(Math.min(...radii(o))).toBeGreaterThan(2.08);
        const others = ['rocket', 'pad', 'receiver', 'scout'].map((n) => one(f.scene, n));
        const controls = f.actions.flatMap((a) => (a.object ? [a.object] : []));
        for (const o of [...others, ...controls]) {
          expect(hits(board, o), `board ${o.name}`).toBe(false);
          expect(hits(readout, o), `readout ${o.name}`).toBe(false);
        }
        expect(hits(board, readout)).toBe(false);
      }
  });
  it('keeps every control and its action', () => {
    const edits: Plan[] = [];
    const f = frame('MO01', { edit: (patch: Plan) => void edits.push(patch) }, { departure: 565 });
    expect(f.actions.map((a) => a.id)).toEqual([...tickIds, 'mo01-hour-less', 'mo01-hour-more', 'mo01-back-five']);
    for (const id of ['mo01-tick-0', 'mo01-hour-less', 'mo01-hour-more', 'mo01-back-five'])
      f.actions.find((a) => a.id === id)!.run();
    expect(edits.map((e) => e.departure)).toEqual([540, 505, 625, 560]);
    const direct = frame('MO01', { direct: true }, { departure: 565 });
    expect(direct.actions.map((a) => a.id)).toEqual([
      'mo01-hour-less', 'mo01-hour-more', 'mo01-earlier', 'mo01-later',
    ]);
    expect(box(control(direct, 'mo01-earlier')).max.x).toBeLessThan(box(control(direct, 'mo01-later')).min.x);
  });
});

// Stamped digits are boxes, so their local positions identify the number shown.
const glyphs = (o: Object3D) => o.children.map((n) => n.position.toArray().map((v) => v.toFixed(3)).join());
const stamped = (value: number | string) => glyphs(mark(new Group(), value, 0, 0, 0, 0.8));

describe('MO01 departure board and feedback', () => {
  it('gives direct mode a digital board in place of the dial', () => {
    for (let level = 1; level <= 3; level++) {
      const direct = frame('MO01', { direct: true }, {}, 0, level).scene;
      for (const name of ['departure-board', 'board-hour', 'board-minute', 'board-flight', 'board-checks'])
        one(direct, name);
      for (const name of ['clock-arcs', 'minute-hand', 'hour-hand', 'numeral'])
        expect(named(direct, name), name).toHaveLength(0);
      const analogue = frame('MO01', {}, {}, 0, level).scene;
      for (const name of ['clock-arcs', 'minute-hand', 'hour-hand']) one(analogue, name);
      expect(named(analogue, 'departure-board')).toHaveLength(0);
    }
  });
  it('carries one draft across the hour and between both methods', () => {
    let plan: Plan = { departure: 540 };
    const show = (direct: boolean) =>
      frame('MO01', { direct, edit: (patch: Plan) => void (plan = { ...plan, ...patch }) }, plan);
    const press = (direct: boolean, id: string) => show(direct).actions.find((a) => a.id === id)!.run();
    const reads = (departure: number, hour: number, minute: string, spoken: string) => {
      expect(plan.departure).toBe(departure);
      const board = show(true).scene;
      expect(glyphs(one(board, 'board-hour'))).toEqual(stamped(hour));
      expect(glyphs(one(board, 'board-minute'))).toEqual(stamped(minute));
      for (const direct of [false, true]) expect(show(direct).message).toContain(spoken);
    };
    press(true, 'mo01-earlier');
    reads(535, 8, '55', '8.55 am');
    press(true, 'mo01-later');
    reads(540, 9, '00', '9.00 am');
    press(false, 'mo01-back-five');
    reads(535, 8, '55', '8.55 am');
    press(true, 'mo01-hour-more');
    reads(595, 9, '55', '9.55 am');
  });
  it('keeps the direct controls apart and clear of the board and station', () => {
    const f = frame('MO01', { direct: true });
    const controls = f.actions.map((a) => a.object!);
    const others = ['departure-board', 'receiver', 'scout', 'board', 'clock-readout'].map((n) => one(f.scene, n));
    controls.forEach((a, i) => {
      for (const b of [...controls.slice(i + 1), ...others]) expect(hits(a, b), `${i} ${b.name}`).toBe(false);
    });
    for (const o of others.slice(1)) expect(hits(others[0]!, o), o.name).toBe(false);
  });
  it('reports what happened without giving the correction', () => {
    const m = missions.MO01!;
    for (let level = 1; level <= 3; level++)
      for (let round = 0; round < 3; round++)
        for (const offset of [-65, -5, 5, 65]) {
          const departure = m.initial(round, level).departure! - 60 + offset;
          const result = m.check({ departure }, round, level);
          if (result.ok) continue;
          expect(result.feedback).toMatch(
            /^Arrival [\d.]+ [ap]m; checks finish [\d.]+ [ap]m\. (The shutters are still closed|The receiver opened before checks finished)\.$/,
          );
        }
  });
});

describe('MO01 compact direct controls', () => {
  it('uses short captions without the current time', () => {
    for (let level = 1; level <= 3; level++)
      for (const departure of [0, 565, 720, 1435]) {
        const f = frame('MO01', { direct: true, helped: true }, { departure }, 0, level);
        expect(f.actions.map((a) => a.label)).toEqual(['−1 h', '+1 h', '−5 min', '+5 min']);
        expect(f.message).toContain('Departure: ');
      }
  });
  it('spaces the four knobs evenly for a narrow screen', () => {
    const f = frame('MO01', { direct: true });
    const xs = f.actions.map((a) => box(a.object!).getCenter(new Vector3()).x);
    xs.slice(1).forEach((x, i) => expect(x - xs[i]!).toBeGreaterThanOrEqual(1.6));
  });
  it('shows AM or PM on the departure board', () => {
    for (const [departure, text] of [[0, 'AM'], [715, 'AM'], [720, 'PM'], [1435, 'PM']] as const) {
      const scene = frame('MO01', { direct: true }, { departure }).scene;
      const shown = one(one(scene, 'departure-board'), 'board-meridiem');
      expect(shown.userData.text).toBe(text);
      for (const name of ['board-flight', 'board-checks', 'board-hour', 'board-minute'])
        expect(hits(shown, one(scene, name)), name).toBe(false);
    }
  });
  it('leaves the clock captions as they were', () => {
    const labels = frame('MO01').actions.map((a) => a.label);
    expect(labels).toContain('Hour −1');
    expect(labels).toContain('Hour +1');
  });
});

describe('MO01 and MO02 physical quality', () => {
  it('keeps the built pose equal to the settled animation for every state', () => {
    for (const [id, patch] of [['MO01', solved], ['MO02', kit]] as const)
      for (const state of [{ tested: true }, { complete: true }, { complete: true, use: 1 }, { complete: true, use: 2 }])
        for (const direct of [false, true]) {
          const f = frame(id, { ...state, direct }, patch);
          const still = pose(f.scene);
          f.animate?.(0.4);
          f.animate?.(30);
          expect(pose(f.scene), `${id} ${JSON.stringify(state)}`).toEqual(still);
        }
  });
  it('rests objects on their supports', () => {
    const a = frame('MO01').scene;
    for (const n of ['rocket', 'board', 'scout', 'wind-back', 'clock-readout'])
      expect(box(one(a, n)).min.y, n).toBeCloseTo(floor, 1);
    const b = frame('MO02', { complete: true, use: 1 }, kit).scene;
    for (const n of ['rocket', 'cart', 'garden-comms', 'cargo-2', 'cargo-3'])
      expect(Math.abs(box(named(b, n).filter((o) => !box(o).isEmpty())[0]!).min.y - floor), n).toBeLessThan(0.03);
    const c = frame('MO02').scene;
    expect(Math.abs(box(one(c, 'cargo-1')).min.y - box(one(c, 'rack')).min.y - 0.15)).toBeLessThan(0.03);
  });
  it('keeps the clock readout clear of the hands at every mark and level', () => {
    for (let level = 1; level <= 3; level++)
      for (let minute = 0; minute < 60; minute += 5) {
        const s = frame('MO01', {}, { departure: 540 + minute }, 0, level).scene;
        expect(hits(one(s, 'clock-readout'), one(s, 'minute-hand'))).toBe(false);
      }
  });
  it('seats the plug on success and backs it off after a mistake', () => {
    const good = frame('MO01', { complete: true }, solved);
    const plug = one(good.scene, 'receiver-plug');
    good.animate!(0);
    expect(plug.position.z).toBeCloseTo(0.63);
    good.animate!(1);
    expect(plug.position.z).toBeCloseTo(0.465);
    const bad = frame('MO01', { tested: true });
    bad.animate!(0.9);
    expect(box(one(bad.scene, 'rocket')).min.y).toBeGreaterThan(0.5);
    bad.animate!(3);
    expect(box(one(bad.scene, 'rocket')).min.y).toBeCloseTo(floor, 1);
  });
  it('carries the garden picture onto the screen, again on repeat', () => {
    for (let play = 0; play < 2; play++) {
      const f = frame('MO01', { complete: true, use: 2, plays: play + 1 }, solved);
      const picture = one(f.scene, 'garden-picture');
      for (const t of times) {
        f.animate!(t);
        expect(hits(picture, one(f.scene, 'board')), `board ${t}`).toBe(false);
        expect(hits(picture, one(f.scene, 'scout')), `scout ${t}`).toBe(false);
      }
      expect(picture.position.z).toBeCloseTo(-0.38);
    }
  });
  it('rolls the spare kit without crossing the dial, rocket or rack', () => {
    for (const direct of [false, true]) {
      const f = frame('MO02', { complete: true, use: 2, direct }, kit);
      const cart = one(f.scene, 'cart');
      expect(box(one(f.scene, 'spare')).isEmpty()).toBe(false);
      for (const t of times) {
        f.animate!(t);
        for (const n of ['dial', 'rocket']) expect(hits(cart, one(f.scene, n)), `${n} ${t}`).toBe(false);
      }
    }
  });
  it('lifts fitted pods clear and relieves the scales', () => {
    for (const [level, round] of [1, 2, 3].flatMap((l) => [0, 1, 2].map((r) => [l, r] as const)))
      for (let mask = 1; mask < 8; mask++) {
        const plan = { p0: 1, p1: mask & 1, p2: (mask >> 1) & 1, p3: (mask >> 2) & 1 };
        if (!missions.MO02!.check(plan, round, level).ok) continue;
        const f = frame('MO02', { complete: true, use: 1 }, plan, round, level);
        const all = [0, 1, 2, 3].flatMap((i) => named(f.scene, `cargo-${i}`));
        for (const t of times) {
          f.animate!(t);
          const shown = all.filter((o) => o.visible);
          shown.forEach((a, i) =>
            shown.slice(i + 1).forEach((b) => expect(hits(a, b), `${level}/${round} ${a.name} ${b.name} ${t}`).toBe(false)),
          );
          for (const o of shown) expect(hits(o, one(f.scene, 'dial'))).toBe(false);
        }
      }
  });
  it('shows a mistake without the cart touching the dial', () => {
    const plans: Plan[] = [{ p0: 1 }, { p0: 1, p1: 1, p2: 1, p3: 1 }];
    for (const plan of plans) {
      const f = frame('MO02', { tested: true }, plan);
      for (const t of times) {
        f.animate!(t);
        expect(hits(one(f.scene, 'cart'), one(f.scene, 'dial'))).toBe(false);
      }
    }
  });
});
