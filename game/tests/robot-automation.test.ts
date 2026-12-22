import { describe, expect, it } from 'vitest';
import { Mesh, type Object3D } from 'three';
import { automation } from '../src/worlds/robot-factory/automation';
import type { Bench, Brief, Plan } from '../src/worlds/valley/bay/glasshouse/types';

const get = (id: string) => automation[id]!;
function check(id: string, patch: Plan, round = 0, level = 1) {
  const brief = get(id);
  return brief.check({ ...brief.initial(round, level), ...patch }, round, level);
}
const tape = (commands: number[]) => ({
  n: commands.length,
  ...Object.fromEntries(commands.map((v, i) => [`c${i}`, v])),
});
function dispose(root: Object3D) {
  root.traverse((obj) => {
    if (!(obj instanceof Mesh)) return;
    obj.geometry.dispose();
    for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) m.dispose();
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
    const result = brief.check(bench.plan, 0, 1);
    bench.complete = result.ok;
    bench.tested = !result.ok;
    return result;
  }
  function free(ids: string[]) {
    const f = brief.frame(bench);
    try {
      expect(f.actions.map((a) => a.id).sort()).toEqual([...ids].sort());
      expect(f.actions.every((a) => !!a.object)).toBe(true);
      f.animate?.(0);
      f.animate?.(3.2);
    } finally {
      dispose(f.scene);
    }
    for (const id of ids) take(id);
    expect(bench.plays).toBe(2);
  }
  return { bench, take, test, free };
}

describe('Robot automation mechanics', () => {
  it('turns relative to the robot heading and only picks and drops at the appropriate docks', () => {
    expect(check('RO07', tape([1, 1, 2, 3, 1, 1, 5]))).toMatchObject({
      ok: true,
      skills: { direction: true },
      feedback: expect.stringContaining('D1'),
    });
    expect(check('RO07', tape([1, 1, 2, 4, 1])).feedback).toContain('A1');
    expect(check('RO07', tape([2, 1, 1, 3, 1, 1, 5])).feedback).toContain('no parcel');
    expect(check('RO07', tape([1, 1, 2, 4, 4, 4, 1, 1, 5])).ok).toBe(true);
    expect(check('RO07', tape([1, 1, 2, 3, 1, 1, 5]), 1).ok).toBe(true);
  });
  it('checks repeated distance separately from putting Plant in the loop body', () => {
    expect(check('RO08', { move: 2, repeat: 4, scope: 1 })).toMatchObject({
      ok: true,
      skills: { groups: true, pattern: true },
    });
    expect(check('RO08', { move: 2, repeat: 4, scope: 0 })).toMatchObject({
      ok: false,
      skills: { groups: true, pattern: false },
      feedback: expect.stringContaining('one seed'),
    });
    expect(check('RO08', { move: 4, repeat: 2, scope: 1 })).toMatchObject({
      ok: false,
      skills: { groups: false, pattern: true },
    });
    expect(check('RO08', { move: 3, repeat: 4, scope: 1 }, 0, 2).ok).toBe(true);
  });
  it('reflects ordered coordinates, not just one endpoint', () => {
    expect(check('RO09', { p1: 8, p2: 9 }).ok).toBe(true);
    expect(check('RO09', { p1: 8, p2: 7 }).feedback).toContain('step 2');
    expect(check('RO09', { p1: 9, p2: 9 }).ok).toBe(false);
    expect(check('RO09', { p1: 22, p2: 17 }, 2).ok).toBe(true);
  });
  it('works backward from claw closure and rejects earlier and later arrivals', () => {
    expect(check('RO10', { release: 5 })).toMatchObject({
      ok: true,
      skills: { time: true },
      feedback: expect.stringContaining('second 8'),
    });
    expect(check('RO10', { release: 6 }).feedback).toContain('still short');
    expect(check('RO10', { release: 4 }).feedback).toContain('past');
    expect(check('RO10', { release: 7 }, 0, 2).ok).toBe(true);
  });
  it('uses the first common repeat, including overlapping rather than coprime cycles', () => {
    expect(check('RO11', { beat: 12 }).ok).toBe(true);
    expect(check('RO11', { beat: 7 }).feedback).toContain('neither');
    expect(check('RO11', { beat: 24 }).feedback).toContain('first shared beat');
    expect(check('RO11', { beat: 4 }, 1).ok).toBe(true);
    expect(check('RO11', { beat: 8 }, 1).ok).toBe(false);
  });
  it('requires a timely emptying and accepts several capacity-safe rendezvous when possible', () => {
    expect(check('RO12', { stop: 3 })).toMatchObject({
      ok: true,
      skills: { capacity: true },
      feedback: expect.stringContaining('6 sacks aboard'),
    });
    expect(check('RO12', { stop: 2 }).feedback).toContain('strip 6');
    expect(check('RO12', { stop: 4 }).feedback).toContain('strip 4');
    expect(check('RO12', { stop: 3, mode: 1, expected: 5 }).ok).toBe(false);
    expect(check('RO12', { stop: 3, mode: 1, expected: 6 }).ok).toBe(true);
    expect(check('RO12', { stop: 2 }, 1).ok).toBe(true);
    expect(check('RO12', { stop: 3 }, 1).ok).toBe(true);
  });
  it('keeps loop, timing, rhythm and grain variants solvable at every tier', () => {
    for (let level = 1; level <= 3; level++)
      for (let round = 0; round < 3; round++) {
        let loops = 0,
          times = 0,
          beats = 0,
          grain = 0;
        for (let move = 1; move <= 5; move++)
          for (let repeat = 1; repeat <= 8; repeat++)
            if (check('RO08', { move, repeat, scope: 1 }, round, level).ok) loops++;
        for (let release = 0; release <= 20; release++)
          if (check('RO10', { release }, round, level).ok) times++;
        for (let beat = 1; beat <= 40; beat++) if (check('RO11', { beat }, round, level).ok) beats++;
        for (let stop = 1; stop <= 10; stop++) if (check('RO12', { stop }, round, level).ok) grain++;
        for (const count of [loops, times, beats, grain]) expect(count).toBeGreaterThan(0);
      }
  });
});

describe('Object-driven automation work', () => {
  it('repairs a heading mistake with different command input and drives the finished program', () => {
    const h = play(get('RO07'));
    for (const id of ['forward', 'forward', 'pick', 'left', 'forward']) h.take(`RO07-${id}`);
    expect(h.test().ok).toBe(false);
    h.take('RO07-erase');
    h.take('RO07-erase');
    h.take('RO07-right');
    h.bench.direct = true;
    h.take('RO07-repeat-2');
    h.take('RO07-drop');
    expect(h.test().ok).toBe(true);
    h.free(['RO07-drive', 'RO07-stop']);
  });
  it('repairs the physical loop scope and swaps its planting action', () => {
    const h = play(get('RO08'));
    h.take('RO08-move-2');
    for (let i = 0; i < 4; i++) h.take('RO08-more');
    expect(h.test().ok).toBe(false);
    h.bench.direct = true;
    h.take('RO08-direct-scope');
    expect(h.test().ok).toBe(true);
    h.free(['RO08-flowers', 'RO08-lamps']);
  });
  it('revises one reflected step and replays the partner dance', () => {
    const h = play(get('RO09'));
    h.take('RO09-cell-8');
    h.take('RO09-cell-7');
    expect(h.test().ok).toBe(false);
    h.bench.direct = true;
    h.take('RO09-step-2');
    h.take('RO09-east-1');
    expect(h.test().ok).toBe(true);
    h.free(['RO09-dance', 'RO09-mirror']);
  });
  it('moves the release peg to get the parcel to the claw', () => {
    const h = play(get('RO10'));
    h.take('RO10-release-6');
    expect(h.test().ok).toBe(false);
    h.bench.direct = true;
    h.take('RO10-calc--1');
    expect(h.test().ok).toBe(true);
    h.free(['RO10-wagons', 'RO10-speed']);
  });
  it('repairs a rhythm pin and performs both free plays', () => {
    const h = play(get('RO11'));
    h.take('RO11-beat-7');
    expect(h.test().ok).toBe(false);
    h.bench.direct = true;
    for (let i = 0; i < 2; i++) h.take('RO11-bell-more');
    expect(h.test().ok).toBe(false);
    for (let i = 0; i < 3; i++) h.take('RO11-drum-more');
    expect(h.test().ok).toBe(true);
    h.free(['RO11-bow', 'RO11-parade']);
  });
  it('revises the early trailer stop and predicts the final tank', () => {
    const h = play(get('RO12'));
    h.take('RO12-stop-2');
    expect(h.test().ok).toBe(false);
    h.bench.direct = true;
    h.take('RO12-stop-more');
    for (let i = 0; i < 6; i++) h.take('RO12-expected-more');
    expect(h.test().ok).toBe(true);
    h.free(['RO12-trailer', 'RO12-mill']);
  });
});
