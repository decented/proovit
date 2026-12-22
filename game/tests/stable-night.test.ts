import { Box3, Mesh, PerspectiveCamera, Vector3, type Object3D } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { challenge, skillState } from '@core/session/practicalSkills';
import type { PlaceFrame } from '../src/worlds/valley/contract';
import { createMoon } from '../src/worlds/valley/moon';
import { lunar } from '../src/worlds/valley/moon/lunar';
import type { Bench } from '../src/worlds/valley/bay/glasshouse/types';
import { newEnergy, restoreMoon } from '../src/worlds/valley/moon/model';

beforeAll(() => {
  vi.stubGlobal('document', {
    createElement: () => {
      const canvas = { width: 0, height: 0, getContext: (): unknown => ctx };
      const ctx: object = new Proxy({} as Record<string, unknown>, {
        get: (o, k: string) => (k in o ? o[k] : () => ctx),
        set: (o, k: string, v) => { o[k] = v; return true; },
      });
      return canvas;
    },
  });
});
afterAll(() => { vi.unstubAllGlobals(); });

function bench(patch: Partial<Bench>): PlaceFrame {
  const brief = lunar.MO12!;
  return brief.frame({ plan: brief.initial(0, 1), round: 0, level: 1, direct: false, tested: false, helped: false, requested: false, complete: false, use: 0, plays: 0, edit() {}, play() {}, ...patch } as Bench);
}

describe('MO12 stable phone framing', () => {
  const states: [string, Partial<Bench>][] = [
    ['start', {}], ['tested', { tested: true }], ['help', { helped: true }], ['asked', { requested: true }],
    ['direct', { direct: true }], ['complete', { complete: true }],
    ['drive', { complete: true, use: 1, plays: 1 }], ['pots', { complete: true, use: 2, plays: 1 }],
  ];
  it.each(states)('%s reserves caption space and keeps hour cards', (_, patch) => {
    const frame = bench(patch);
    expect(frame.stableRows).toBe(true);
    for (const i of [1, 2, 3]) expect(frame.scene.getObjectByName('mo12-hour-' + i)?.visible).toBe(true);
  });
});

describe('workshop lamp caption', () => {
  it('sits above the demand lamps with its leader near the upper edge', () => {
    const start = restoreMoon(undefined);
    const saved = { ...start, visits: { ...start.visits, energy: 1 } };
    const render = createMoon({
      saved, gifts: {}, reduced: true,
      challenge: (skill) => challenge(skillState({}, skill, 1)),
      redraw() {}, change() {},
    });
    let frame = render();
    for (const id of ['launch', 'land-moon', 'energy']) {
      frame.actions.find((a) => a.id === id)!.run();
      frame = render();
    }
    const lamps = frame.actions.find((a) => a.id === 'toggle-lamps')!;
    expect(lamps.pin).toBe(true);
    expect(lamps.instant).toBe(true);
    expect(lamps.pinBelow).not.toBe(true);
    frame.scene.updateMatrixWorld(true);
    const row = lamps.object!.children.filter((o) => Math.abs(o.position.z + 1.65) < 0.01);
    expect(row.length).toBeGreaterThanOrEqual(3);
    // Screen-up distance for the overhead camera at (0, 35, 26) from its target.
    const up = (y: number, z: number) => (26 * y - 35 * z) / Math.hypot(35, 26);
    const top = Math.max(...row.map((o) => { const b = new Box3().setFromObject(o, true); return up(b.max.y, b.min.z); }));
    // 390px wide: 11.5 world units across 370px; the caption ends 22px above its anchor.
    const captionBottom = up(lamps.pinHeight ?? 1.1, 0) + (22 * 11.5) / 370;
    expect(captionBottom - top, `caption ${captionBottom}, lamps ${top}`).toBeGreaterThan(0.25);
    // The rear rail of the board is its upper edge on screen.
    expect(Math.abs(up(lamps.pinLeaderHeight ?? 0, 0) - up(0.16, -2.48))).toBeLessThan(0.3);
  });
});

describe('rover charging guidance', () => {
  function open(saved: unknown, id: string) {
    const render = createMoon({
      saved, gifts: {}, reduced: true,
      challenge: (skill) => challenge(skillState({}, skill, 1)),
      redraw() {}, change() {},
    });
    let frame = render();
    for (const step of ['launch', 'land-moon', id]) {
      const all = [...frame.actions, ...(frame.tools ?? [])];
      const target = all.find((a) => a.id === step);
      expect(target, `${step} in ${all.map((a) => a.id).join()}`).toBeDefined();
      target!.run();
      frame = render();
    }
    return frame.message;
  }
  const plan = { ...newEnergy(1, 0), panels: 1 };
  const uncharged = { ...restoreMoon(undefined), energy: plan };
  const charged = { ...uncharged, visits: { ...uncharged.visits, energy: 1 } };

  it('says the Power workshop charges the uncharged rover for polar ice', () => {
    const board = open(uncharged, 'energy');
    expect(board).toMatch(/charge (the )?rover for polar ice/i);
    expect(board).toContain(`exactly ${plan.demand} units`);
    expect(board).toContain(`Supply exactly ${plan.demand} units.`);
    expect(board).toContain(`Each panel gives ${plan.panelYield}.`);
    expect(board).toContain(`Each pack gives ${plan.packYield}.`);
    expect(board.length).toBeLessThanOrEqual(110);
    const rover = open(uncharged, 'rover');
    expect(rover).toMatch(/for polar ice, charge the rover at the Power workshop/i);
  });

  it('does not ask a charged rover to charge again', () => {
    const board = open(charged, 'energy');
    expect(board).not.toMatch(/charge (the )?rover/i);
    expect(board).toContain(`exactly ${plan.demand} units`);
    const rover = open(charged, 'rover');
    expect(rover).toContain('Rover charged. You can reach polar ice.');
    expect(rover).not.toMatch(/charge the rover|power the workshop/i);
  });
});

describe('MO12 completed annex cart clearance', () => {
  const cardOf = (frame: PlaceFrame) => frame.scene.getObjectByName('mo12-hour-1')!.parent!;

  it('keeps a real gap from the whole card group throughout the cart motion', () => {
    const frame = bench({ complete: true, use: 2, plays: 1 });
    const cart = frame.scene.getObjectByName('mo12-cart')!;
    expect(cart).toBeDefined();
    const xs: number[] = [];
    for (const t of [10, 10.65, 11.3]) {
      frame.animate!(t);
      frame.scene.updateMatrixWorld(true);
      xs.push(cart.position.x);
      const moving = new Box3().setFromObject(cart, true);
      const card = new Box3().setFromObject(cardOf(frame), true);
      expect(card.min.z - moving.max.z, `t ${t}: cart ${moving.max.z}, card ${card.min.z}`).toBeGreaterThan(0.4);
    }
    expect(xs[0]).toBeCloseTo(2.9);
    expect(xs[1]).toBeLessThan(xs[0]!);
    expect(xs[1]).toBeGreaterThan(xs[2]!);
    expect(xs[2]).toBeCloseTo(1.2);
  });

  it.each([0, 1, 2])('aligns completed state %i and moves strips and title together', (use) => {
    const frame = bench({ complete: true, use, plays: use ? 1 : 0 });
    const card = cardOf(frame);
    expect(card.position.z).toBeCloseTo(4.38);
    // Three hour strips plus the title's board and lettering.
    expect(card.children).toHaveLength(5);
    expect(card.children.filter((o) => Math.abs(o.position.z - 4.52) < 0.001)).toHaveLength(2);
    for (const i of [1, 2, 3]) expect(frame.scene.getObjectByName('mo12-hour-' + i)!.parent).toBe(card);
  });

  // The phone work camera from the app, without the view offset, which only shifts the picture.
  function phone(frame: PlaceFrame, width: number) {
    const [x, z, w, d] = frame.focus as [number, number, number, number];
    const height = 844, pitch = .83, focal = Math.max(width, height) * .89;
    const distance = (w / (width - 22)) * focal + d * .5 * Math.cos(pitch) + .37;
    const camera = new PerspectiveCamera(2 * Math.atan(height / (2 * focal)) * 180 / Math.PI, width / height, .1, 200);
    camera.position.set(x, .36 + distance * Math.sin(pitch), z + distance * Math.cos(pitch));
    camera.lookAt(x, .36, z);
    camera.updateMatrixWorld(true);
    return camera;
  }
  // Every vertex in screen pixels from the middle of the view, up positive.
  function pixels(object: Object3D, camera: PerspectiveCamera, width: number) {
    const out: { x: number; y: number }[] = [];
    object.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const points = o.geometry.getAttribute('position');
      for (let i = 0; i < points.count; i++) {
        const p = new Vector3().fromBufferAttribute(points, i).applyMatrix4(o.matrixWorld).project(camera);
        out.push({ x: p.x * width / 2, y: p.y * 422 });
      }
    });
    return out;
  }

  it.each([320, 390])('keeps the cart below Scout and the ring on a %ipx screen, parked and crossing', (width) => {
    let least = Infinity;
    let where = '';
    for (const use of [1, 2])
      for (const scout of [0, 1])
        for (const cart of [0, 1]) {
          const frame = bench({ complete: true, use, plays: 1, supplies: { scout, cart } });
          const robot = frame.actions.find((a) => a.id === 'MO12-drive-scout')!.object!;
          expect(robot.getObjectByName('mo12-tap')).toBeDefined();
          const pots = frame.scene.getObjectByName('mo12-cart')!;
          const camera = phone(frame, width);
          for (let t = 0; t <= 4.2; t += .1) {
            frame.animate!(t);
            frame.scene.updateMatrixWorld(true);
            const gap = Math.min(...pixels(robot, camera, width).map((p) => p.y))
              - Math.max(...pixels(pots, camera, width).map((p) => p.y));
            if (gap < least) {
              least = gap;
              where = `use ${use} scout ${scout} cart ${cart} t ${t.toFixed(1)}`;
            }
          }
        }
    expect(least, where).toBeGreaterThan(5);
  });

  it.each([0, 1])('keeps the cart footprint on the deck at end %i', (cart) => {
    const frame = bench({ complete: true, use: 2, plays: 1, supplies: { cart } });
    frame.animate!(10);
    frame.scene.updateMatrixWorld(true);
    const b = new Box3().setFromObject(frame.scene.getObjectByName('mo12-cart')!, true);
    expect(b.min.x).toBeGreaterThan(-4.175);
    expect(b.max.x).toBeLessThan(4.175);
    expect(b.max.z).toBeLessThan(3.65);
  });

  it.each([320, 390])('keeps the card title in view on a %ipx screen', (width) => {
    const frame = bench({ complete: true });
    frame.scene.updateMatrixWorld(true);
    const title = cardOf(frame).children.filter((o) => Math.abs(o.position.z - 4.52) < 0.001);
    const camera = phone(frame, width);
    const points = title.flatMap((o) => pixels(o, camera, width));
    expect(points.length).toBeGreaterThan(0);
    for (const p of points) {
      expect(Math.abs(p.x)).toBeLessThan(width / 2);
      // Assumes at least 520px of the 844px height is free of panels, centred on the target.
      expect(p.y).toBeGreaterThan(-260);
    }
  });

  it('leaves the incomplete bench where it was', () => {
    expect(cardOf(bench({})).position.z).toBeCloseTo(2.2);
  });
});
