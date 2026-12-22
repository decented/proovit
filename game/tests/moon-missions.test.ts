import { describe, expect, it } from 'vitest';
import { Mesh, type Object3D } from 'three';
import { missions } from '../src/worlds/valley/moon/mission';
import type { Bench, Brief, Plan } from '../src/worlds/valley/bay/glasshouse/types';

const get = (id: string) => missions[id]!;
function check(id: string, patch: Plan, round = 0, level = 1) {
  const b = get(id);
  return b.check({ ...b.initial(round, level), ...patch }, round, level);
}
function dispose(scene: Object3D) {
  scene.traverse((obj) => {
    if (!(obj instanceof Mesh)) return;
    obj.geometry.dispose();
    for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) m.dispose();
  });
}
function harness(brief: Brief) {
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
    const outcome = brief.check(bench.plan, 0, 1);
    bench.tested = !outcome.ok;
    bench.complete = outcome.ok;
    return outcome;
  }
  function use(ids: string[]) {
    const f = brief.frame(bench);
    try {
      expect(f.actions.map((a) => a.id).sort()).toEqual([...ids].sort());
      expect(f.actions.every((a) => !!a.object)).toBe(true);
      f.animate?.(0);
      f.animate?.(2.5);
    } finally {
      dispose(f.scene);
    }
    for (const id of ids) take(id);
    expect(bench.plays).toBe(2);
  }
  return { bench, take, test, use };
}

describe('Moon engineering mission plans', () => {
  it('schedules both handover intervals across the hour', () => {
    expect(check('MO01', { departure: 565 })).toMatchObject({
      ok: true,
      skills: { time: true },
      feedback: expect.stringContaining('9.50 am'),
    });
    expect(check('MO01', { departure: 575 })).toMatchObject({
      ok: false,
      feedback: expect.stringContaining('10.10 am'),
    });
    expect(check('MO01', { departure: 560 }).feedback).toContain('shutters are still closed');
  });
  it('packs the compulsory antenna, stays under the limit and optimises combinations', () => {
    expect(check('MO02', { p0: 1, p2: 1, p3: 1 })).toMatchObject({
      ok: true,
      skills: { mass: true, sums: true },
    });
    expect(check('MO02', { p0: 1, p1: 1 })).toMatchObject({
      ok: false,
      skills: { mass: true, sums: false },
      feedback: expect.stringContaining('1 kg free'),
    });
    expect(check('MO02', { p0: 1, p1: 1, p2: 1 })).toMatchObject({
      ok: false,
      skills: { mass: false, sums: false },
      feedback: expect.stringContaining('over the limit'),
    });
    expect(check('MO02', { p1: 1, p2: 1 }).ok).toBe(false);
  });
  it('counts gaps around the station-one seam in either direction', () => {
    expect(check('MO03', { pulses: 3 })).toMatchObject({ ok: true, skills: { direction: true } });
    expect(check('MO03', { pulses: 4 }).feedback).toContain('station 3');
    expect(check('MO03', { pulses: 11 }).ok).toBe(false);
    expect(check('MO03', { pulses: 3 }, 1).ok).toBe(true);
  });
  it('keeps square coverage independent of a blocked aisle', () => {
    expect(check('MO04', { r: 1, c: 0, rows: 3, cols: 2 }).ok).toBe(true);
    expect(check('MO04', { r: 0, c: 3, rows: 3, cols: 2 }).ok).toBe(true);
    expect(check('MO04', { r: 0, c: 0, rows: 2, cols: 3 })).toMatchObject({
      ok: false,
      skills: { area: true, direction: false },
      feedback: expect.stringContaining('C1'),
    });
    expect(check('MO04', { r: 0, c: 0, rows: 2, cols: 2 })).toMatchObject({
      ok: false,
      skills: { area: false, direction: true },
    });
    expect(check('MO04', { r: 2, c: 3, rows: 3, cols: 2 }).ok).toBe(false);
  });
  it('counts distinct shaded pots, with matching strips and no radishes underneath', () => {
    const solution = { r0: 0, c0: 1, d0: 1, l0: 3, r1: 0, c1: 2, d1: 1, l1: 3 };
    expect(check('MO05', solution)).toMatchObject({ ok: true, skills: { fraction: true } });
    expect(check('MO05', { ...solution, c1: 1 })).toMatchObject({
      ok: false,
      feedback: expect.stringContaining('only 3 different pots'),
    });
    expect(
      check('MO05', { ...solution, r0: 0, c0: 0, d0: 0, l0: 4, r1: 1, c1: 0, d1: 0, l1: 4 }).feedback,
    ).toContain('8/12');
    expect(check('MO05', { ...solution, c0: 0 })).toMatchObject({
      ok: false,
      skills: { fraction: true },
      feedback: expect.stringContaining('radish'),
    });
    expect(check('MO05', { ...solution, r1: 1 }).ok).toBe(false);
  });
  it('includes the first and last growing days and checks simultaneous occupancy', () => {
    expect(check('MO06', { s0: 1, s1: 4, s2: 1 })).toMatchObject({
      ok: true,
      skills: { time: true, capacity: true },
      feedback: expect.stringContaining('6, 6, 6, 5, 5'),
    });
    expect(check('MO06', { s0: 3, s1: 1, s2: 1 }).ok).toBe(true);
    expect(check('MO06', { s0: 1, s1: 3, s2: 1 })).toMatchObject({
      ok: false,
      skills: { time: true, capacity: false },
      feedback: expect.stringContaining('Day 3'),
    });
    expect(check('MO06', { s0: 1, s1: 5, s2: 1 })).toMatchObject({
      ok: false,
      skills: { time: false, capacity: true },
    });
  });

  it('offers a solvable later round at every difficulty', () => {
    for (let level = 1; level <= 3; level++)
      for (let round = 0; round < 3; round++) {
        let times = 0,
          loads = 0,
          pulses = 0,
          beds = 0,
          shades = 0,
          days = 0;
        for (let departure = 480; departure <= 720; departure += 5)
          if (check('MO01', { departure }, round, level).ok) times++;
        for (let mask = 0; mask < 16; mask++)
          if (
            check(
              'MO02',
              Object.fromEntries([0, 1, 2, 3].map((i) => [`p${i}`, (mask >> i) & 1])),
              round,
              level,
            ).ok
          )
            loads++;
        for (let n = 0; n < 12; n++) if (check('MO03', { pulses: n }, round, level).ok) pulses++;
        for (let r = 0; r < 6; r++)
          for (let c = 0; c < 6; c++)
            for (let rows = 1; rows <= 6; rows++)
              for (let cols = 1; cols <= 6; cols++)
                if (check('MO04', { r, c, rows, cols }, round, level).ok) beds++;
        // Two equal-length parallel strips. Vary their orientation, row/column origins and lengths.
        for (let dir = 0; dir < 2; dir++)
          for (let length = 2; length <= 6; length++)
            for (let a = 0; a < 6; a++)
              for (let z = a + 1; z < 6; z++) {
                const p = dir === 1 ? { r0: 0, c0: a, r1: 0, c1: z } : { r0: a, c0: 0, r1: z, c1: 0 };
                if (check('MO05', { ...p, d0: dir, d1: dir, l0: length, l1: length }, round, level).ok)
                  shades++;
              }
        for (let s0 = 1; s0 <= 7; s0++)
          for (let s1 = 1; s1 <= 7; s1++)
            for (let s2 = 1; s2 <= 7; s2++) if (check('MO06', { s0, s1, s2 }, round, level).ok) days++;
        for (const result of [times, loads, pulses, beds, shades, days]) expect(result).toBeGreaterThan(0);
      }
  });
});

describe('Moon mission object and direct actions', () => {
  it('winds the launch clock, switches method, and uses both communications', () => {
    const h = harness(get('MO01'));
    h.take('mo01-back-five');
    expect(h.test().ok).toBe(false);
    h.bench.direct = true;
    h.take('mo01-earlier');
    expect(h.test().ok).toBe(true);
    h.use(['mo01-call', 'mo01-picture']);
  });
  it('exchanges indivisible pods on scales and delivers the completed load', () => {
    const h = harness(get('MO02'));
    h.take('mo02-pod-0');
    h.take('mo02-pod-1');
    expect(h.test().ok).toBe(false);
    h.bench.direct = true;
    h.take('mo02-manifest-6');
    expect(h.test().ok).toBe(true);
    h.use(['mo02-install', 'mo02-spare']);
  });
  it('fires a relay, corrects the pulse count, tunes and sends', () => {
    const h = harness(get('MO03'));
    h.take('mo03-tab-4');
    expect(h.test().ok).toBe(false);
    h.bench.direct = true;
    h.take('mo03-count-3');
    expect(h.test().ok).toBe(true);
    h.use(['mo03-tune', 'mo03-send']);
  });
  it('lays rectangle corners and rotates a right-area plan clear of the aisle', () => {
    const h = harness(get('MO04'));
    h.take('mo04-cell-0-0');
    h.take('mo04-cell-1-2');
    expect(h.test()).toMatchObject({ ok: false, skills: { area: true, direction: false } });
    h.bench.direct = true;
    h.take('mo04-rotate');
    expect(h.test().ok).toBe(true);
    h.use(['mo04-trolley', 'mo04-harvest']);
  });
  it('chooses cloth lengths and locations, avoiding the radishes', () => {
    const h = harness(get('MO05'));
    h.take('mo05-select-0');
    h.take('mo05-longer');
    h.take('mo05-longer');
    h.take('mo05-pot-0-0');
    h.take('mo05-select-1');
    h.take('mo05-longer');
    h.take('mo05-longer');
    h.take('mo05-pot-0-2');
    expect(h.test().ok).toBe(false);
    h.bench.direct = true;
    h.take('mo05-pair-less');
    expect(h.test().ok).toBe(false);
    h.take('mo05-pair-more');
    h.take('mo05-select-0');
    h.take('mo05-pot-0-1');
    expect(h.test().ok).toBe(true);
    h.use(['mo05-weave', 'mo05-sun']);
  });
  it('revises the timing of a footprint, harvests and delivers', () => {
    const h = harness(get('MO06'));
    h.take('mo06-crop-0');
    h.take('mo06-day-1');
    h.take('mo06-crop-1');
    h.take('mo06-day-3');
    h.take('mo06-crop-2');
    h.take('mo06-day-1');
    expect(h.test().ok).toBe(false);
    h.bench.direct = true;
    h.take('mo06-crop-1');
    h.take('mo06-finish-5');
    expect(h.test().ok).toBe(true);
    h.use(['mo06-harvest', 'mo06-deliver']);
  });
});
