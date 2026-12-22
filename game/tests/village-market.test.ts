import { describe, expect, it } from 'vitest';
import { Mesh, type Object3D } from 'three';
import { market } from '../src/worlds/valley/village/market';
import type { Bench, Brief, Plan } from '../src/worlds/valley/bay/glasshouse/types';

const get = (id: string) => market[id]!;
function check(id: string, patch: Plan, round = 0, level = 1) {
  const b = get(id);
  return b.check({ ...b.initial(round, level), ...patch }, round, level);
}
function dispose(root: Object3D) {
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.geometry.dispose();
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
  });
}
function play(brief: Brief) {
  const bench: Bench = {
    plan: brief.initial(0, 1),
    round: 0,
    level: 1,
    direct: false,
    tested: false,
    helped: false,
    complete: false,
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
  function free(ids: string[]) {
    const f = brief.frame(bench);
    try {
      expect(f.actions.map((a) => a.id).sort()).toEqual([...ids].sort());
      expect(f.actions.every((a) => !!a.object)).toBe(true);
      f.animate?.(0);
      f.animate?.(2.2);
    } finally {
      dispose(f.scene);
    }
    for (const id of ids) take(id);
    expect(bench.plays).toBe(2);
  }
  return { bench, take, test, free };
}

describe('Village market arithmetic and fairness', () => {
  it('shares every seed among equal beds, avoiding unequal starts and unused seeds', () => {
    expect(check('VI01', { b0: 4, b1: 4, b2: 4 })).toMatchObject({ ok: true, skills: { sharing: true } });
    expect(check('VI01', { b0: 5, b1: 4, b2: 3 }).ok).toBe(false);
    expect(check('VI01', { b0: 3, b1: 3, b2: 3 }).feedback).toContain('3 seeds are still in the tray');
    expect(check('VI01', { b0: 3, b1: 4, b2: 4 }).feedback).toContain('1 seed is still in the tray');
    expect(check('VI01', { b0: 3, b1: 3 }, 1).ok).toBe(true);
  });
  it('accepts halves and quarters as equivalent pieces from identical whole loaves', () => {
    const mix = Object.fromEntries(
      [0, 1, 2, 3].flatMap((i) => [
        [`h${i}`, 1],
        [`q${i}`, 1],
      ]),
    );
    const quarters = Object.fromEntries([0, 1, 2, 3].map((i) => [`q${i}`, 3]));
    expect(check('VI02', mix)).toMatchObject({ ok: true, skills: { fraction: true } });
    expect(check('VI02', quarters).ok).toBe(true);
    expect(check('VI02', { h0: 1, h1: 1, h2: 1, h3: 1 }).feedback).toContain('4 quarters');
    expect(check('VI02', { ...mix, q0: 2, q3: 0 }).ok).toBe(false);
  });
  it('accepts each legal unequal apple split under the two different needs', () => {
    for (const [a, b] of [
      [3, 7],
      [4, 6],
      [5, 5],
    ] as const)
      expect(check('VI03', { a, b }).ok).toBe(true);
    expect(check('VI03', { a: 6, b: 4 }).feedback).toContain('second table');
    expect(check('VI03', { a: 2, b: 8 }).ok).toBe(false);
    expect(check('VI03', { a: 3, b: 5 }).ok).toBe(false);
  });
  it('combines local prices while keeping a fixed hall reserve', () => {
    expect(check('VI04', { tune: 0, decor: 2 })).toMatchObject({
      ok: true,
      skills: { sums: true },
      feedback: expect.stringContaining('50p'),
    });
    expect(check('VI04', { tune: 1, decor: 3 }).ok).toBe(true);
    expect(check('VI04', { tune: 0, decor: 3 }).ok).toBe(true);
    expect(check('VI04', { tune: 1, decor: 2 }).feedback).toContain('5p is left');
    expect(check('VI04', { tune: 0, decor: 2, mode: 1, total: 45 }).ok).toBe(false);
    expect(check('VI04', { tune: 0, decor: 2, mode: 1, total: 50 }).ok).toBe(true);
  });
  it('returns exact change in any stocked coin combination or by amount', () => {
    expect(check('VI05', { c2: 1, c3: 1 })).toMatchObject({ ok: true, skills: { sums: true } });
    expect(check('VI05', { c2: 3 }).ok).toBe(true);
    expect(check('VI05', { mode: 1, amount: 15 }).ok).toBe(true);
    expect(check('VI05', { c4: 1 }).feedback).toContain('55p');
    expect(check('VI05', { c3: 1 }).feedback).toContain('short');
    expect(check('VI05', { c0: 15 }).ok).toBe(false);
  });
  it('separates seats from the price, and permits spare seats when affordable', () => {
    expect(check('VI06', { bundles: 2, singles: 1 })).toMatchObject({
      ok: true,
      skills: { groups: true, sums: true },
      feedback: expect.stringContaining('38p'),
    });
    expect(check('VI06', { bundles: 1, singles: 5 })).toMatchObject({
      ok: false,
      skills: { groups: true, sums: false },
      feedback: expect.stringContaining('46p'),
    });
    expect(check('VI06', { bundles: 1, singles: 2 })).toMatchObject({
      ok: false,
      skills: { groups: false, sums: true },
    });
    expect(check('VI06', { bundles: 2, singles: 0 }, 1).ok).toBe(true);
  });
  it('keeps each later market round solvable', () => {
    for (let level = 1; level <= 3; level++)
      for (let round = 0; round < 3; round++) {
        const bedKeys = Object.keys(get('VI01').initial(round, level)),
          breadKeys = Object.keys(get('VI02').initial(round, level)).filter((k) => /^h\d+$/.test(k));
        let beds = 0,
          breads = 0,
          fruit = 0,
          hire = 0,
          change = 0,
          seats = 0;
        for (let n = 0; n <= 16; n++) {
          if (check('VI01', Object.fromEntries(bedKeys.map((k) => [k, n])), round, level).ok) beds++;
          if (
            check(
              'VI02',
              Object.fromEntries(
                breadKeys.flatMap((k) => [
                  [k, Math.floor(n / 2)],
                  [`q${k.slice(1)}`, n % 2],
                ]),
              ),
              round,
              level,
            ).ok
          )
            breads++;
        }
        for (let a = 0; a <= 18; a++)
          for (let b = 0; b <= 18; b++) if (check('VI03', { a, b }, round, level).ok) fruit++;
        for (let tune = 0; tune <= 1; tune++)
          for (let decor = 2; decor <= 3; decor++)
            if (check('VI04', { tune, decor }, round, level).ok) hire++;
        for (let amount = 0; amount <= 100; amount++)
          if (check('VI05', { mode: 1, amount }, round, level).ok) change++;
        for (let bundles = 0; bundles <= 7; bundles++)
          for (let singles = 0; singles <= 20; singles++)
            if (check('VI06', { bundles, singles }, round, level).ok) seats++;
        for (const [name,n] of Object.entries({beds,breads,fruit,hire,change,seats})) expect(n,[name,round,level].join(" ")).toBeGreaterThan(0);
      }
  });
});

describe('Market object and direct routes', () => {
  it('moves the extra shoot to the shorter bed', () => {
    const h = play(get('VI01'));
    [5, 4, 3].forEach((n, i) => {
      for (let j = 0; j < n; j++) h.take(`VI01-bed-${i}`);
    });
    expect(h.test().ok).toBe(false);
    h.take('VI01-return-0-4');
    h.bench.direct = true;
    h.take('VI01-bed-2');
    expect(h.test().ok).toBe(true);
    h.free(['VI01-arches', 'VI01-arrange']);
  });
  it('uses half and quarter cutters before taking the picnic out', () => {
    const h = play(get('VI02'));
    for (let i = 0; i < 4; i++) h.take(`VI02-place-${i}`);
    expect(h.test().ok).toBe(false);
    h.take('VI02-quarter');
    for (let i = 0; i < 4; i++) h.take(`VI02-place-${i}`);
    expect(h.test().ok).toBe(true);
    h.free(['VI02-fillings', 'VI02-picnic']);
  });
  it('shares apples to meet both tables’ different needs', () => {
    const h = play(get('VI03'));
    for (let i = 0; i < 6; i++) h.take('VI03-table-0');
    for (let i = 0; i < 4; i++) h.take('VI03-table-1');
    expect(h.test().ok).toBe(false);
    h.take('VI03-return-0');
    h.bench.direct = true;
    h.take('VI03-table-1');
    expect(h.test().ok).toBe(true);
    h.free(['VI03-serve', 'VI03-bake']);
  });
  it('swaps a hire tag to keep the hall envelope full', () => {
    const h = play(get('VI04'));
    h.take('VI04-item-1');
    h.take('VI04-item-2');
    expect(h.test().ok).toBe(false);
    h.take('VI04-item-0');
    expect(h.test().ok).toBe(true);
    h.free(['VI04-conduct', 'VI04-decor']);
  });
  it('takes a coin back, then adjusts the same till with a direct amount', () => {
    const h = play(get('VI05'));
    h.take('VI05-coin-20');
    expect(h.test().ok).toBe(false);
    h.bench.direct = true;
    h.take('VI05-amount-minus-5');
    expect(h.test().ok).toBe(true);
    h.free(['VI05-serve', 'VI05-restock']);
  });
  it('replaces expensive loose chairs with a second bundle', () => {
    const h = play(get('VI06'));
    h.take('VI06-bundle');
    for (let i = 0; i < 5; i++) h.take('VI06-single');
    expect(h.test().ok).toBe(false);
    h.bench.direct = true;
    for (let i = 0; i < 4; i++) h.take('VI06-return-singles');
    h.take('VI06-bundle');
    expect(h.test().ok).toBe(true);
    h.free(['VI06-puppets', 'VI06-stories']);
  });
});
