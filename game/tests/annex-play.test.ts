import * as T from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { PlaceFrame } from '../src/worlds/valley/contract';
import { lunar } from '../src/worlds/valley/moon/lunar';
import type { Bench, Plan } from '../src/worlds/valley/bay/glasshouse/types';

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

type Saved = { use: number; plays: number; supplies?: Plan };

function open(saved: Saved) {
  const brief = lunar.MO12!;
  const frame: PlaceFrame = brief.frame({
    plan: { ...brief.initial(0, 1), panels: 2, bank: 1 }, round: 0, level: 1, direct: false, tested: false,
    helped: false, requested: false, complete: true, ...saved, edit() {},
    play(use: 1 | 2, supplies?: Plan) {
      saved.use = use;
      saved.plays++;
      if (supplies) saved.supplies = JSON.parse(JSON.stringify(supplies)) as Plan;
    },
  } as Bench);
  const scout = frame.actions.find((a) => a.id === 'MO12-drive-scout')!.object!;
  const bot = scout.getObjectByName('Scout lunar helper')!;
  const head = bot.children.find((o) => Math.abs(o.position.y - 1.14) < 0.001)!;
  const wheel = bot.getObjectByName('hub mark')!.parent!;
  const cart = () => frame.scene.getObjectByName('mo12-cart');
  const pose = () => [scout.position.x, scout.position.y, wheel.rotation.x, head.rotation.y, cart()?.position.x];
  return { frame, scout, bot, head, wheel, cart, pose };
}
const press = (saved: Saved, use: 1 | 2) => {
  open(saved).frame.actions.find((a) => a.id === (use === 1 ? 'MO12-drive-scout' : 'MO12-move-pots'))!.run();
  return open(saved);
};
const fresh = (): Saved => ({ use: 0, plays: 0 });

describe('MO12 free play keeps both things where they were left', () => {
  it('drives right, keeps Scout there while pots move, then reverses', () => {
    const saved = fresh();
    press(saved, 1);
    expect(saved.supplies).toEqual({ scout: 1 });
    expect(open(saved).cart()).toBeUndefined();
    let now = press(saved, 2);
    expect(saved.supplies).toEqual({ scout: 1, cart: 1 });
    expect(now.scout.position.x).toBeCloseTo(4);
    expect(now.cart()!.position.x).toBeCloseTo(1.2);
    now = press(saved, 2);
    expect(saved.supplies).toEqual({ scout: 1, cart: 0 });
    expect(now.cart()!.position.x).toBeCloseTo(2.9);
    now = press(saved, 1);
    expect(saved.supplies).toEqual({ scout: 0, cart: 0 });
    expect(now.scout.position.x).toBeCloseTo(-3.7);
    expect(now.cart()!.position.x).toBeCloseTo(2.9);
    expect(saved.plays).toBe(4);
  });

  it('animates only the active item, both ways, ending on the built pose', () => {
    const saved = fresh();
    for (const use of [1, 2, 1, 2, 1] as const) {
      const before = open(saved);
      const from = [before.scout.position.x, before.cart()?.position.x ?? 2.9];
      const now = press(saved, use);
      const settled = now.pose();
      const to = [now.scout.position.x, now.cart()?.position.x];
      const xs: number[] = [];
      const rolls: number[] = [];
      for (const t of [0, 0.6, 1.2, 1.8, 2.4, 3, 3.6, 6]) {
        now.frame.animate!(t);
        xs.push(use === 1 ? now.scout.position.x : now.cart()!.position.x);
        rolls.push(now.wheel.rotation.x);
        if (use === 1) expect(now.cart()?.position.x).toBe(to[1]);
        else expect(now.scout.position.x).toBe(to[0]);
      }
      expect(xs[0]).toBeCloseTo(from[use - 1]!);
      const sign = Math.sign(xs.at(-1)! - xs[0]!);
      expect(sign).not.toBe(0);
      for (let i = 1; i < xs.length; i++) expect((xs[i]! - xs[i - 1]!) * sign).toBeGreaterThanOrEqual(0);
      if (use === 1) for (let i = 1; i < rolls.length; i++) expect((rolls[i]! - rolls[i - 1]!) * sign).toBeGreaterThanOrEqual(0);
      expect(now.pose()).toHaveLength(settled.length);
      now.pose().forEach((v, i) => (v === undefined ? expect(settled[i]).toBeUndefined() : expect(v).toBeCloseTo(settled[i]!)));
    }
  });

  it('settles wheels and head for each side without any animation', () => {
    const saved = fresh();
    const start = open(saved).pose();
    const right = press(saved, 1);
    expect(right.head.rotation.y).toBeCloseTo(Math.PI / 2);
    expect(right.wheel.rotation.x).toBeCloseTo(7.7 / (0.232 * 0.68));
    const left = press(saved, 1);
    left.pose().slice(0, 4).forEach((v, i) => expect(v).toBeCloseTo(start[i] as number));
  });

  it('derives old saves from the last use', () => {
    expect(open({ use: 1, plays: 1 }).scout.position.x).toBeCloseTo(4);
    expect(open({ use: 1, plays: 1 }).cart()).toBeUndefined();
    expect(open({ use: 2, plays: 1 }).scout.position.x).toBeCloseTo(-3.7);
    expect(open({ use: 2, plays: 1 }).cart()!.position.x).toBeCloseTo(1.2);
    const saved: Saved = { use: 1, plays: 1 };
    press(saved, 2);
    expect(saved.supplies).toEqual({ scout: 1, cart: 1 });
  });

  it('ignores malformed flags', () => {
    for (const supplies of [{}, { scout: 2, cart: -1 }, { scout: 0.5, other: 1 }] as Plan[]) {
      const now = open({ use: 1, plays: 1, supplies });
      expect(now.scout.position.x).toBeCloseTo(4);
      expect(now.cart()).toBeUndefined();
    }
  });

  it('names the white robot and the next moves in a short caption', () => {
    const saved = fresh();
    const seen: string[] = [open(saved).frame.message];
    for (const use of [1, 2] as const) seen.push(press(saved, use).frame.message);
    expect(seen[0]).toContain('drive right');
    expect(seen[1]).toContain('drive left');
    expect(seen[2]).toContain('move pots back');
    for (const message of seen) {
      expect(message).toContain('Scout, the white robot in the ring');
      expect(message).not.toMatch(/[:;]/);
      expect(message.length).toBeLessThanOrEqual(110);
    }
  });

  it('keeps Scout clear of the cart on either side and in motion', () => {
    const saved = fresh();
    for (const use of [1, 2, 2, 1, 2, 1, 1] as const) {
      const now = press(saved, use);
      for (const t of [0, 0.65, 1.3, 2, 3, 5]) {
        now.frame.animate!(t);
        const cart = now.cart();
        if (!cart) continue;
        now.frame.scene.updateMatrixWorld(true);
        const robot = new T.Box3().setFromObject(now.bot, true);
        const pots = new T.Box3().setFromObject(cart, true);
        expect(pots.min.z - robot.max.z).toBeGreaterThan(0.15);
      }
    }
  });

  it('keeps the gold ring out of the cart wheels, parked and in motion', () => {
    const saved = fresh();
    for (const use of [1, 2, 2, 1, 2, 1, 1] as const) {
      const now = press(saved, use);
      const ring = now.scout.getObjectByName('mo12-tap') as T.Mesh;
      const points = ring.geometry.getAttribute('position');
      for (let t = 0; t <= 4.2; t += 0.05) {
        now.frame.animate!(t);
        const cart = now.cart();
        if (!cart) break;
        now.frame.scene.updateMatrixWorld(true);
        const wheels = cart.children.slice(1, 5).map((w) => new T.Box3().setFromObject(w, true));
        expect(wheels).toHaveLength(4);
        let inside = 0;
        for (let i = 0; i < points.count; i++) {
          const p = new T.Vector3().fromBufferAttribute(points, i).applyMatrix4(ring.matrixWorld);
          if (wheels.some((b) => b.containsPoint(p))) inside++;
        }
        expect(inside, `use ${use} t ${t}`).toBe(0);
      }
    }
  });
});
