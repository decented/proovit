import { createHash } from 'node:crypto';
import { Color, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import type { Bench, Brief } from '../src/worlds/valley/bay/glasshouse/types';
import type { PlaceFrame } from '../src/worlds/valley/contract';
import { habitat, nurseryProposal } from '../src/worlds/valley/wood/habitat';
import {
  clearingLayout,
  clearingSpec,
  fillRun,
  fillSpec,
  pathRun,
  pathSpec,
  shadeRun,
  shadeSpec,
  streamRun,
  streamSpec,
  turfAllocation,
  turfSpec,
} from '../src/worlds/valley/wood/habitat-model';

const job = (id: string) => habitat[id]!;
function play(brief: Brief) {
  const bench: Bench = {
    plan: brief.initial(0, 1),
    round: 0,
    level: 1,
    direct: false,
    tested: false,
    complete: false,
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
  function view<T>(check: (frame: PlaceFrame) => T) {
    const frame = brief.frame(bench);
    try {
      return check(frame);
    } finally {
      frame.scene.traverse((obj) => {
        if (!(obj instanceof Mesh)) return;
        obj.geometry.dispose();
        for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) mat.dispose();
      });
    }
  }
  function tap(id: string) {
    view((frame) => {
      const action = [...frame.actions, ...(frame.tools ?? [])].find((a) => a.id === id);
      expect(action, id).toBeDefined();
      expect(action!.disabled, id).toBeFalsy();
      action!.run();
    });
  }
  function appearance() {
    return view((frame) => {
      const value = createHash('sha256');
      frame.scene.updateMatrixWorld(true);
      frame.scene.traverseVisible((obj) => {
        if (!(obj instanceof Mesh)) return;
        value.update(obj.geometry.type);
        value.update(obj.matrixWorld.elements.map((n) => n.toFixed(3)).join(','));
        for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) {
          if ('color' in mat && mat.color instanceof Color) value.update(mat.color.getHexString());
        }
      });
      return value.digest('hex');
    });
  }
  return { bench, tap, appearance, check: () => brief.check(bench.plan, bench.round, bench.level) };
}

describe('Pool maths', () => {
  it('uses the gap from the existing water line and retains overflow in the model dish', () => {
    const spec = fillSpec(0, 1);
    expect(spec).toMatchObject({ start: 2, target: 9, can: 3 });
    expect(fillRun({ added: 9 }, spec)).toMatchObject({ ok: false, total: 11, filled: 10, excess: 1 });
    expect(fillRun({ added: 6 }, spec)).toMatchObject({ ok: false, filled: 8, excess: 0 });
    expect(job('WI07').check({ added: 7 }, 0, 1)).toMatchObject({ ok: true, skills: { capacity: true } });
  });
  it('conserves water, leaving both ledges covered, and accepts either useful transfer', () => {
    const spec = streamSpec(0, 1);
    const first = streamRun({ moved: 4, channel: 0 }, spec);
    expect(first).toMatchObject({ ok: true, upper: 6, lower: 6 });
    const second = streamRun({ moved: 5, channel: 1 }, spec);
    expect(second).toMatchObject({ ok: true, upper: 5, lower: 7 });
    expect(second.upper + second.lower).toBe(12);
    expect(streamRun({ moved: 6, channel: 0 }, spec)).toMatchObject({
      ok: false,
      upperOk: false,
      lowerOk: true,
    });
    expect(streamRun({ moved: 3, channel: 1 }, spec)).toMatchObject({
      ok: false,
      upperOk: true,
      lowerOk: false,
    });
  });
  it('separates choosing shade from predicting the actual level', () => {
    const spec = shadeSpec(0, 1);
    expect(shadeRun({ shade: 1, prediction: 7 }, spec)).toMatchObject({
      ok: true,
      open: 6,
      actual: 7,
      shadedLevel: 7,
    });
    expect(job('WI09').check({ shade: 0, prediction: 6 }, 0, 1)).toMatchObject({
      ok: false,
      skills: { capacity: true, data: false },
    });
    expect(job('WI09').check({ shade: 1, prediction: 9 }, 0, 1)).toMatchObject({
      ok: false,
      skills: { capacity: false, data: true },
    });
  });
});

describe('Planting maths', () => {
  it('rejects corners and accepts alternate edge-connected layouts', () => {
    const spec = pathSpec(0, 1);
    expect(pathRun({ a: 1, b: 6 }, spec)).toMatchObject({ ok: false, path: [4] });
    expect(pathRun({ a: 5, b: 6 }, spec)).toMatchObject({ ok: true, path: [4, 5, 6, 7] });
    expect(pathRun({ a: 6, b: 5 }, spec).ok).toBe(true);
    expect(pathRun({ a: 5, b: 5 }, spec).ok).toBe(false);
    const next = pathSpec(1, 1);
    expect(pathRun({ a: 1, b: 2 }, next).ok).toBe(true);
    expect(pathRun({ a: 4, b: 5 }, next).ok).toBe(true);
  });
  it('counts unequal shaded rows and removes the occupied cell', () => {
    const spec = turfSpec(0, 1);
    expect(spec.shade).toHaveLength(9);
    expect(job('WI11').check(turfAllocation(9, -1, spec), 0, 1).ok).toBe(false);
    expect(job('WI11').check(turfAllocation(8, 4, spec), 0, 1)).toMatchObject({
      ok: false,
      skills: { area: true, fit: false },
    });
    expect(job('WI11').check(turfAllocation(8, spec.trunk, spec), 0, 1)).toMatchObject({
      ok: true,
      skills: { area: true, fit: true },
    });
  });
  it('allows different layouts with the same fraction of the whole', () => {
    const spec = clearingSpec(0, 1);
    expect(job('WI12').check(clearingLayout(spec, 4, 4, 0), 0, 1).ok).toBe(false);
    for (const layout of [0, 1, 2])
      expect(job('WI12').check(clearingLayout(spec, 6, 3, layout), 0, 1).ok).toBe(true);
    expect(nurseryProposal(clearingLayout(spec, 6, 3, 1), 0, 1)).toEqual({ flowers: 3, hazel: 1 });
    expect(nurseryProposal(clearingLayout(spec, 4, 4, 1), 0, 1)).toBeUndefined();
  });
});

const actionCases = [
  {
    id: 'WI07',
    wrong: ['WI07-pour-can', 'WI07-pour-can', 'WI07-pour-can'],
    repair: ['WI07-scoop', 'WI07-scoop'],
    free: ['WI07-launch', 'WI07-lily-course'],
  },
  {
    id: 'WI08',
    wrong: Array<string>(6).fill('WI08-open-sluice'),
    repair: ['WI08-return'],
    free: ['WI08-paddle', 'WI08-petal'],
  },
  {
    id: 'WI09',
    wrong: ['WI09-screen', 'WI09-peg-up'],
    repair: ['WI09-peg-down', 'WI09-peg-down'],
    free: ['WI09-move-screen', 'WI09-compare'],
  },
  {
    id: 'WI10',
    wrong: ['WI10-cell-1', 'WI10-cell-6'],
    repair: ['WI10-cell-1', 'WI10-cell-5'],
    free: ['WI10-follow', 'WI10-pool'],
  },
  {
    id: 'WI11',
    wrong: [0, 1, 2, 3, 4, 5, 6, 8, 9].map((i) => `WI11-cell-${i}`),
    repair: ['WI11-cell-5'],
    free: ['WI11-bench', 'WI11-screen'],
  },
  {
    id: 'WI12',
    wrong: [
      ...[0, 1, 2, 3].map((i) => `WI12-cell-${i}`),
      'WI12-tool-2',
      ...[4, 5, 6, 7].map((i) => `WI12-cell-${i}`),
    ],
    repair: ['WI12-tool-1', 'WI12-cell-4', 'WI12-cell-8'],
    free: ['WI12-walk', 'WI12-hide'],
  },
] as const;

it.each(actionCases)(
  '$id makes a physical wrong attempt, repair and two distinct in-world uses',
  ({ id, wrong, repair, free }) => {
    const game = play(job(id));
    for (const a of wrong) game.tap(a);
    expect(game.check().ok).toBe(false);
    game.bench.tested = true;
    const failed = game.appearance();
    for (const a of repair) game.tap(a);
    expect(game.check().ok).toBe(true);
    game.bench.complete = true;
    const complete = game.appearance();
    expect(complete).not.toBe(failed);
    game.tap(free[0]);
    const first = game.appearance();
    expect(first).not.toBe(complete);
    game.tap(free[1]);
    expect(game.appearance()).not.toBe(first);
    expect(game.bench).toMatchObject({ use: 2, plays: 2 });
  },
);

it('direct controls build the very same plans', () => {
  const fill = play(job('WI07'));
  fill.bench.direct = true;
  for (let i = 0; i < 7; i++) fill.tap('WI07-topup-more');
  expect(fill.check().ok).toBe(true);
  const stream = play(job('WI08'));
  stream.bench.direct = true;
  for (let i = 0; i < 4; i++) stream.tap('WI08-transfer-more');
  expect(stream.check().ok).toBe(true);
  const shade = play(job('WI09'));
  shade.bench.direct = true;
  shade.tap('WI09-screen');
  shade.tap('WI09-prediction-less');
  expect(shade.check().ok).toBe(true);
  const path = play(job('WI10'));
  path.bench.direct = true;
  for (let i = 0; i < 5; i++) path.tap('WI10-a-more');
  for (let i = 0; i < 5; i++) path.tap('WI10-b-more');
  expect(path.check().ok).toBe(true);
  const turf = play(job('WI11'));
  turf.bench.direct = true;
  turf.tap('WI11-exclude-5');
  for (let i = 0; i < 8; i++) turf.tap('WI11-order-more');
  expect(turf.check().ok).toBe(true);
  const clearing = play(job('WI12'));
  clearing.bench.direct = true;
  for (let i = 0; i < 6; i++) clearing.tap('WI12-flowers-more');
  for (let i = 0; i < 3; i++) clearing.tap('WI12-hazels-more');
  clearing.tap('WI12-layout');
  expect(clearing.check().ok).toBe(true);
});

it('all later rounds and skill tiers admit real whole-piece solutions', () => {
  for (const level of [1, 2, 3])
    for (const round of [0, 1, 2]) {
      const fill = fillSpec(round, level),
        stream = streamSpec(round, level),
        shade = shadeSpec(round, level);
      expect(job('WI07').check({ added: fill.target - fill.start }, round, level).ok).toBe(true);
      expect(job('WI08').check({ moved: stream.lowerMin - stream.lower, channel: 0 }, round, level).ok).toBe(
        true,
      );
      expect(
        job('WI09').check({ shade: 1, prediction: shade.start - shade.loss + shade.saving }, round, level).ok,
      ).toBe(true);
      const path = pathSpec(round, level);
      let feasible = false;
      for (let a = 0; a < path.width * path.height; a++)
        for (let b = 0; b < path.width * path.height; b++) {
          feasible ||= job('WI10').check({ a, b }, round, level).ok;
        }
      expect(feasible, `WI10 level ${level} round ${round}`).toBe(true);
      const turf = turfSpec(round, level);
      expect(
        job('WI11').check(turfAllocation(turf.shade.length - 1, turf.trunk, turf), round, level).ok,
      ).toBe(true);
      const clearing = clearingSpec(round, level),
        total = clearing.width * clearing.height;
      expect(
        job('WI12').check(
          clearingLayout(
            clearing,
            (total * clearing.fn) / clearing.fd,
            (total * clearing.hn) / clearing.hd,
            2,
          ),
          round,
          level,
        ).ok,
      ).toBe(true);
    }
});
