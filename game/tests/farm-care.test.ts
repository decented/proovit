import { describe, expect, it } from 'vitest';
import { Mesh, type Object3D } from 'three';
import { care } from '../src/worlds/valley/farm/care';
import type { Bench, Brief, Plan } from '../src/worlds/valley/bay/glasshouse/types';
const get = (id: string) => care[id]!;
function check(id: string, patch: Plan, round = 0, level = 1) {
  const brief = get(id);
  return brief.check({ ...brief.initial(round, level), ...patch }, round, level);
}
function dispose(root: Object3D) {
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.geometry.dispose();
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
  });
}
function game(brief: Brief) {
  const bench: Bench = {
    plan: brief.initial(0, 1),
    round: 0,
    level: 1,
    direct: false,
    complete: false,
    tested: false,
    helped: false,
    use: 0,
    plays: 0,
    edit(patch) {
      bench.plan = { ...bench.plan, ...patch };
      bench.tested = false;
    },
    play(use) {
      bench.use = use;
      bench.plays++;
    },
  };
  function take(id: string) {
    const f = brief.frame(bench);
    try {
      const a = [...f.actions, ...(f.tools ?? [])].find((a) => a.id === id);
      expect(a, id).toBeDefined();
      expect(a!.disabled, id).toBeFalsy();
      a!.run();
    } finally {
      dispose(f.scene);
    }
  }
  function test() {
    const r = brief.check(bench.plan, 0, 1);
    bench.complete = r.ok;
    bench.tested = !r.ok;
    return r;
  }
  function use(ids: string[]) {
    const f = brief.frame(bench);
    try {
      expect(f.actions.map((a) => a.id).sort()).toEqual([...ids].sort());
      expect(f.actions.every((a) => !!a.object)).toBe(true);
      f.animate?.(0);
      f.animate?.(2);
    } finally {
      dispose(f.scene);
    }
    for (const id of ids) take(id);
    expect(bench.plays).toBe(2);
  }
  return { bench, take, test, use };
}

describe('Little Acres breakfast and water maths', () => {
  it('distinguishes ration size and number of goats even when the product agrees', () => {
    expect(check('FA01', { ration: 4, bowls: 2 })).toMatchObject({
      ok: true,
      skills: { groups: true },
      feedback: expect.stringContaining('8 scoops'),
    });
    expect(check('FA01', { ration: 2, bowls: 4 }).ok).toBe(false);
    expect(check('FA01', { ration: 4, bowls: 2, mode: 1, total: 7 }).ok).toBe(false);
    expect(check('FA01', { ration: 4, bowls: 2, mode: 1, total: 8 }).ok).toBe(true);
  });
  it('conserves carrot pieces while equalising the starting piles', () => {
    expect(check('FA02', { b0: 3, b1: 3, b2: 3 })).toMatchObject({ ok: true, skills: { sharing: true } });
    expect(check('FA02', { b0: 4, b1: 3, b2: 2 }).ok).toBe(false);
    expect(check('FA02', { b0: 4, b1: 4, b2: 4 }).feedback).toContain('total has changed');
    expect(check('FA02', { b0: 2, b1: 2, b2: 2 }, 1).ok).toBe(true);
  });
  it('chooses the lightest combination meeting the minimum and accounts for the reserve', () => {
    expect(check('FA03', { b1: 1, b2: 1, spare: 50 })).toMatchObject({
      ok: true,
      skills: { mass: true },
      feedback: expect.stringContaining('550 g'),
    });
    expect(check('FA03', { b0: 1, b2: 1, spare: 0 }).feedback).toContain('50 g short');
    expect(check('FA03', { b0: 1, b1: 1, b2: 1, spare: 200 }).feedback).toContain('leaving less');
    expect(check('FA03', { b1: 1, b2: 1, spare: 0 }).ok).toBe(false);
  });
  it('draws the least water that prevents overflow and rejects unused room', () => {
    expect(check('FA04', { draw: 2 })).toMatchObject({ ok: true, skills: { capacity: true } });
    expect(check('FA04', { draw: 1 }).feedback).toContain('1 L spills');
    expect(check('FA04', { draw: 3 }).feedback).toContain('1 L of unused');
    expect(check('FA04', { draw: 1 }, 1).ok).toBe(true);
    expect(check('FA04', { draw: 4 }, 2).ok).toBe(true);
  });
  it('sets the middle support to equal vertical drops, distinguishing running and stalled water', () => {
    expect(check('FA05', { height: 70 })).toMatchObject({ ok: true, skills: { length: true } });
    expect(check('FA05', { height: 75 })).toMatchObject({
      ok: false,
      feedback: expect.stringContaining('5 cm and 15 cm'),
    });
    expect(check('FA05', { height: 80 }).feedback).toContain('pools');
    expect(check('FA05', { height: 60 }).feedback).toContain('middle support');
    expect(check('FA05', { height: 60 }, 1).ok).toBe(true);
  });
  it('uses a quarter and half of the same original full can', () => {
    expect(check('FA06', { first: 2, second: 6 })).toMatchObject({
      ok: true,
      skills: { fraction: true },
      feedback: expect.stringContaining('Herbs 1 L, beans 2 L, flowers 1 L'),
    });
    expect(check('FA06', { first: 2, second: 5 }).feedback).toContain('beans 1.5 L');
    expect(check('FA06', { first: 4, second: 6 }, 1).ok).toBe(true);
    expect(check('FA06', { first: 2, second: 10 }, 0, 2).ok).toBe(true);
  });
  it('provides solvable changed plans through the later tiers', () => {
    for (let level = 1; level <= 3; level++)
      for (let round = 0; round < 3; round++) {
        let rations = 0,
          baskets = 0,
          bags = 0,
          rain = 0,
          slope = 0,
          fractions = 0;
        for (let ration = 1; ration <= 8; ration++)
          for (let bowls = 1; bowls <= 6; bowls++)
            if (check('FA01', { ration, bowls }, round, level).ok) rations++;
        for (let count = 0; count <= 12; count++)
          if (check('FA02', { b0: count, b1: count, b2: count }, round, level).ok) baskets++;
        for (let mask = 1; mask < 8; mask++)
          for (let spare = 0; spare <= 1000; spare += 50)
            if (
              check('FA03', { b0: mask & 1, b1: (mask >> 1) & 1, b2: (mask >> 2) & 1, spare }, round, level)
                .ok
            )
              bags++;
        for (let draw = 0; draw <= 20; draw++) if (check('FA04', { draw }, round, level).ok) rain++;
        for (let height = 30; height <= 150; height += 5)
          if (check('FA05', { height }, round, level).ok) slope++;
        for (let first = 0; first <= 24; first++)
          for (let second = first; second <= 24; second++)
            if (check('FA06', { first, second }, round, level).ok) fractions++;
        for (const solutions of [rations, baskets, bags, rain, slope, fractions])
          expect(solutions).toBeGreaterThan(0);
      }
  });
});

describe('Farm care object and direct actions', () => {
  it('repairs a product-preserving wrong cart and then drives and refits', () => {
    const h = game(get('FA01'));
    for (let i = 0; i < 2; i++) h.take('FA01-ration-more');
    for (let i = 0; i < 4; i++) h.take('FA01-bowls-more');
    expect(h.test().ok).toBe(false);
    for (let i = 0; i < 2; i++) {
      h.take('FA01-ration-more');
      h.take('FA01-bowls-less');
    }
    expect(h.test().ok).toBe(true);
    h.use(['FA01-cart', 'FA01-extra']);
  });
  it('moves carrot pieces between baskets and completes the equal allocation', () => {
    const h = game(get('FA02'));
    for (let i = 0; i < 2; i++) {
      h.take('FA02-basket-0');
      h.take('FA02-basket-1');
    }
    expect(h.test().ok).toBe(false);
    h.take('FA02-basket-1');
    h.take('FA02-basket-2');
    h.take('FA02-basket-0');
    h.take('FA02-basket-2');
    expect(h.test().ok).toBe(true);
    h.use(['FA02-tunnel', 'FA02-hide']);
  });
  it('exchanges a sealed bag and marks the spare mass', () => {
    const h = game(get('FA03'));
    h.take('FA03-bag-0');
    h.take('FA03-bag-2');
    expect(h.test().ok).toBe(false);
    h.take('FA03-bag-0');
    h.bench.direct = true;
    h.take('FA03-bag-1');
    h.take('FA03-spare-more');
    expect(h.test().ok).toBe(true);
    h.use(['FA03-seal', 'FA03-mixer']);
  });
  it('draws another litre after observing the first overflow', () => {
    const h = game(get('FA04'));
    h.take('FA04-draw');
    expect(h.test().ok).toBe(false);
    h.bench.direct = true;
    h.take('FA04-draw');
    expect(h.test().ok).toBe(true);
    h.use(['FA04-water', 'FA04-boat']);
  });
  it('corrects the middle slope, then runs a wheel and fills the duck bath', () => {
    const h = game(get('FA05'));
    h.take('FA05-height-75');
    expect(h.test().ok).toBe(false);
    h.bench.direct = true;
    h.take('FA05-less');
    expect(h.test().ok).toBe(true);
    h.use(['FA05-wheel', 'FA05-duck']);
  });
  it('changes the second partition after allocating half the remainder', () => {
    const h = game(get('FA06'));
    h.take('FA06-mark-2');
    h.take('FA06-partition-2');
    h.take('FA06-mark-5');
    expect(h.test().ok).toBe(false);
    h.bench.direct = true;
    h.take('FA06-more');
    expect(h.test().ok).toBe(true);
    h.use(['FA06-taps', 'FA06-streams']);
  });
});
