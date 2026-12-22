import { describe, expect, it } from 'vitest';
import { Mesh, MeshBasicMaterial, type Object3D } from 'three';
import { field } from '../src/worlds/valley/wood/field';
import type { Bench, Brief, Plan } from '../src/worlds/valley/bay/glasshouse/types';

const get = (id: string) => field[id]!;
function check(id: string, patch: Plan, round = 0, level = 1) {
  const brief = get(id);
  return brief.check({ ...brief.initial(round, level), ...patch }, round, level);
}
function route(points: number[]) {
  return { n: points.length, ...Object.fromEntries(points.map((v, i) => [`p${i + 1}`, v])) };
}
function dispose(scene: Object3D) {
  scene.traverse((obj) => {
    if (!(obj instanceof Mesh)) return;
    obj.geometry.dispose();
    for (const material of Array.isArray(obj.material) ? obj.material : [obj.material]) material.dispose();
  });
}
function harness(brief: Brief) {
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
    const result = brief.check(bench.plan, 0, 1);
    bench.complete = result.ok;
    bench.tested = !result.ok;
    return result;
  }
  function use(ids: string[]) {
    const f = brief.frame(bench);
    try {
      expect(f.actions.map((a) => a.id).sort()).toEqual([...ids].sort());
      expect(f.actions.every((a) => !!a.object)).toBe(true);
      f.animate?.(0);
      f.animate?.(2.4);
    } finally {
      dispose(f.scene);
    }
    for (const id of ids) take(id);
    expect(bench.plays).toBe(2);
  }
  return { bench, take, test, use };
}

describe('Wildwood field notebooks', () => {
  it('counts gaps from B4, checks the actual route, and changes on later outings', () => {
    expect(check('WI01', route([11, 6, 7, 8]))).toMatchObject({ ok: true, skills: { direction: true } });
    expect(check('WI01', route([11, 12, 13])).feedback).toContain('step 2');
    expect(check('WI01', route([6, 8])).ok).toBe(false);
    expect(check('WI01', route([7, 12, 13]), 1).ok).toBe(true);
    expect(check('WI01', route([18, 12, 6, 7, 8, 9, 10]), 0, 3).ok).toBe(true);
  });
  it('infers variable step distances and rejects a steady walk', () => {
    expect(check('WI02', { m5: 1, m6: 1, m8: 1 }).ok).toBe(true);
    expect(check('WI02', { m5: 1, m6: 1, m7: 1 }).ok).toBe(false);
    expect(check('WI02', { m5: 1, m6: 1, m8: 1, m9: 1 }).ok).toBe(false);
    expect(check('WI02', { m6: 1, m7: 1, m8: 1 }, 1).ok).toBe(true);
    expect(check('WI02', { m7: 1, m9: 1, m12: 1 }, 0, 3).ok).toBe(true);
  });
  it('accepts both quiet detours and rejects intrusion, jumps, and a longer walk', () => {
    expect(check('WI03', route([5, 6, 7, 8, 9, 14])).ok).toBe(true);
    expect(check('WI03', route([15, 16, 17, 18, 19, 14])).ok).toBe(true);
    expect(check('WI03', route([11, 12, 13, 14])).feedback).toContain('shelter at C3');
    expect(check('WI03', route([5, 8, 9, 14])).ok).toBe(false);
    expect(check('WI03', route([5, 0, 1, 2, 3, 4, 9, 14])).feedback).toContain('8 steps');
  });
  it('distinguishes individual butterfly identities from visits even when group counts match', () => {
    expect(check('WI04', { mode: 1, visits: 5, individuals: 3 }).ok).toBe(true);
    expect(check('WI04', { mode: 1, visits: 5, individuals: 5 }).ok).toBe(false);
    const seen = { seen0: 1, seen1: 1, seen2: 1, seen3: 1, seen4: 1 };
    expect(check('WI04', { ...seen, g0: 1, g1: 2, g2: 1, g3: 3, g4: 2 }).ok).toBe(true);
    expect(check('WI04', { ...seen, g0: 1, g1: 2, g2: 3, g3: 1, g4: 2 }).feedback).toContain(
      'matching marks',
    );
    expect(check('WI04', { mode: 1, visits: 7, individuals: 5 }, 0, 3).ok).toBe(true);
  });
  it('rounds up nesting places while crediting the fixed roof and accepting alternate stands', () => {
    expect(check('WI05', { b0: 1, b1: 1, b2: 1 })).toMatchObject({
      ok: true,
      feedback: expect.stringContaining('8 places'),
    });
    expect(check('WI05', { b1: 1, b2: 1, b3: 1 }).ok).toBe(true);
    expect(check('WI05', { b0: 1, b1: 1 }).feedback).toContain('1 bird is still waiting');
    expect(check('WI05', { b0: 1, b1: 1, b2: 1, b3: 1 }).feedback).toContain('whole box');
  });
  it('compares changes rather than totals, accepts ties and zero gains', () => {
    expect(check('WI06', { g0: 1, g1: 3, choice: 1 }).ok).toBe(true);
    expect(check('WI06', { mode: 1, g1: 3, choice: 1 }).ok).toBe(true);
    expect(check('WI06', { g0: 1, g1: 3, choice: 0 }).feedback).toContain('busiest site');
    expect(check('WI06', { mode: 1, g0: 3, choice: 0 }, 1, 2).ok).toBe(true);
    expect(check('WI06', { mode: 1, g1: 3, choice: 1 }, 1, 2).ok).toBe(true);
    expect(check('WI06', { mode: 1, g0: 0, choice: 0 }, 2, 3).ok).toBe(true);
  });
  it('keeps later patterns, groups and observation sheets solvable', () => {
    for (let level = 1; level <= 3; level++)
      for (let round = 0; round < 3; round++) {
        let patterns = 0,
          boxes = 0,
          watches = 0,
          changes = 0;
        for (let a = 1; a <= 13; a++)
          for (let b = a + 1; b <= 13; b++)
            for (let c = b + 1; c <= 13; c++)
              if (check('WI02', { [`m${a}`]: 1, [`m${b}`]: 1, [`m${c}`]: 1 }, round, level).ok) patterns++;
        const keys = Object.keys(get('WI05').initial(round, level));
        for (let mask = 0; mask < 2 ** keys.length; mask++)
          if (
            check('WI05', Object.fromEntries(keys.map((key, i) => [key, (mask >> i) & 1])), round, level).ok
          )
            boxes++;
        for (let visits = 1; visits <= 7; visits++)
          for (let individuals = 1; individuals <= 5; individuals++)
            if (check('WI04', { mode: 1, visits, individuals }, round, level).ok) watches++;
        for (let choice = 0; choice <= 1; choice++)
          for (let gain = 0; gain <= 9; gain++)
            if (check('WI06', { mode: 1, choice, [`g${choice}`]: gain }, round, level).ok) changes++;
        for (const count of [patterns, boxes, watches, changes]) expect(count).toBeGreaterThan(0);
      }
  });
});

describe('Wildwood direct and object work', () => {
  it('follows the mud trail, rubs a mistake, then enters a waypoint and follows in both directions', () => {
    const h = harness(get('WI01'));
    h.take('wi01-cell-11');
    h.take('wi01-cell-12');
    expect(h.test().ok).toBe(false);
    h.take('wi01-erase');
    h.bench.direct = true;
    h.take('wi01-cell-6');
    h.take('wi01-cell-8');
    expect(h.test().ok).toBe(true);
    h.use(['wi01-follow', 'wi01-other']);
  });
  it('presses a wrong stride stamp then revises a numbered mark', () => {
    const h = harness(get('WI02'));
    h.take('wi02-mark-5');
    h.take('wi02-mark-6');
    h.take('wi02-mark-7');
    expect(h.test().ok).toBe(false);
    h.take('wi02-mark-7');
    h.bench.direct = true;
    h.take('wi02-number-more');
    h.take('wi02-number-more');
    h.take('wi02-number-more');
    h.take('wi02-place');
    expect(h.test().ok).toBe(true);
    h.use(['wi02-rhythm', 'wi02-new']);
  });
  it('checks the shelter crossing and makes an alternative direct detour', () => {
    const h = harness(get('WI03'));
    h.bench.direct = true;
    h.take('wi03-cell-14');
    expect(h.test().ok).toBe(false);
    for (let i = 0; i < 4; i++) h.take('wi03-erase');
    h.take('wi03-cell-5');
    h.take('wi03-cell-9');
    h.take('wi03-cell-14');
    expect(h.test().ok).toBe(true);
    h.use(['wi03-follow', 'wi03-other']);
  });
  it('pairs physical wing marks and keeps the tally across direct mode', () => {
    const h = harness(get('WI04'));
    [1, 2, 1, 3, 2].forEach((n, i) => {
      h.take(`wi04-event-${i}`);
      h.take(`wi04-pair-${n}`);
    });
    expect(h.bench.plan.visits).toBe(5);
    expect(h.bench.plan.individuals).toBe(3);
    h.bench.direct = true;
    h.take('wi04-individuals-more');
    expect(h.test().ok).toBe(false);
    h.take('wi04-individuals-less');
    expect(h.test().ok).toBe(true);
    h.use(['wi04-flipbook', 'wi04-follow']);
  });
  it('prints the same enlarged, single-colour silhouettes in both butterfly notebook modes', () => {
    const h = harness(get('WI04'));
    const patterns = new Map<string, string>();
    for (const level of [1, 2, 3]) {
      h.bench.level = level;
      h.bench.plan = get('WI04').initial(0, level);
      for (const direct of [false, true]) {
        h.bench.direct = direct;
        const f = get('WI04').frame(h.bench);
        const observed: string[] = [];
        try {
          f.scene.traverse((object) => {
            if (!object.name.startsWith('Observation print: ')) return;
            observed.push(object.name);
            expect(object.scale.x).toBeGreaterThanOrEqual(0.3);
            const mesh = object.children[0];
            expect(mesh).toBeInstanceOf(Mesh);
            const mark = mesh as Mesh;
            expect(mark.material).toBeInstanceOf(MeshBasicMaterial);
            expect((mark.material as MeshBasicMaterial).color.getHexString()).toBe('332a23');
            const fingerprint = JSON.stringify(Array.from(mark.geometry.getAttribute('position').array));
            if (patterns.has(object.name)) expect(fingerprint).toBe(patterns.get(object.name));
            else patterns.set(object.name, fingerprint);
          });
          expect(observed).toHaveLength(level + 4);
        } finally {
          dispose(f.scene);
        }
      }
    }
    expect(patterns.size).toBe(5);
    expect(new Set(patterns.values()).size).toBe(5);
  });
  it('fits model roofs, adds a counted box directly and then plays', () => {
    const h = harness(get('WI05'));
    h.take('wi05-box-0');
    h.take('wi05-box-2');
    expect(h.test().ok).toBe(false);
    h.bench.direct = true;
    h.take('wi05-more');
    expect(h.test().ok).toBe(true);
    h.use(['wi05-chorus', 'wi05-paint']);
  });
  it('extends old marks, repairs a wrong hide placement and replays each watch', () => {
    const h = harness(get('WI06'));
    h.take('wi06-0-more');
    h.take('wi06-1-more');
    h.take('wi06-1-more');
    h.take('wi06-1-more');
    h.take('wi06-grove');
    expect(h.test().ok).toBe(false);
    h.bench.direct = true;
    h.take('wi06-bank');
    expect(h.test().ok).toBe(true);
    h.use(['wi06-move', 'wi06-compare']);
  });
});
