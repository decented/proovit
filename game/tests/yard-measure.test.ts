import { describe, expect, it } from 'vitest';
import { measure } from '../src/worlds/valley/bay/glasshouse/measure';
import type { Bench, Plan } from '../src/worlds/valley/bay/glasshouse/types';
import { disposeScene } from '../src/worlds/valley/stage';

function setup(id: string, round = 0, level = 1) {
  const job = measure[id]!;
  const tools: string[] = [];
  const bench: Bench = {
    plan: job.initial(round, level),
    round,
    level,
    direct: false,
    tested: false,
    helped: false,
    complete: false,
    use: 0,
    plays: 0,
    edit(patch: Plan, tool?: string) {
      Object.assign(this.plan, patch);
      if (tool) tools.push(tool);
    },
    play(use) {
      this.use = use;
      this.plays++;
    },
  };
  function take(actionId: string) {
    const frame = job.frame(bench);
    try {
      const action = frame.actions.find((item) => item.id === actionId);
      expect(action, actionId).toBeDefined();
      expect(action?.disabled).toBeFalsy();
      expect(action?.object).toBeDefined();
      action!.run();
    } finally {
      disposeScene(frame.scene);
    }
  }
  function actionIds() {
    const frame = job.frame(bench);
    try {
      return frame.actions.map((action) => action.id);
    } finally {
      disposeScene(frame.scene);
    }
  }
  return { job, bench, take, tools, actionIds, check: () => job.check(bench.plan, round, level) };
}

describe('Builder’s Yard measuring and fitting', () => {
  it('fits a single plank between the marked ends and sees both kinds of mismatch', () => {
    const span = setup('BU01');
    span.take('BU01-cut-1');
    expect(span.check()).toMatchObject({
      ok: false,
      skills: { length: false },
      feedback: expect.stringContaining('1 m gap'),
    });
    span.take('BU01-cut-3');
    expect(span.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('1 m past') });
    span.bench.direct = true;
    expect(span.bench.plan.cut).toBe(3);
    span.take('BU01-cut-2');
    expect(span.tools).toEqual(['ruler', 'ruler', 'number']);
    expect(span.check().ok).toBe(true);
    span.bench.complete = true;
    expect(span.actionIds()).toEqual(['BU01-cross', 'BU01-deliver']);
    span.take('BU01-cross');
    span.take('BU01-deliver');
    expect(span.bench.plays).toBe(2);
  });

  it('uses a later bridge with a non-zero survey origin and a different missing length', () => {
    const span = setup('BU01', 1);
    span.take('BU01-cut-2');
    expect(span.check().ok).toBe(false);
    expect(span.job.hint(span.bench)).toContain('mark 5');
    expect(span.job.hint(span.bench)).toContain('mark 9');
    span.take('BU01-cut-4');
    expect(span.check().ok).toBe(true);
  });

  it('keeps separate observations for partitioning and elbow orientation', () => {
    const route = setup('BU02');
    route.take('BU02-east-1');
    route.take('BU02-northA-3');
    expect(route.check()).toMatchObject({ ok: false, skills: { length: true, direction: false } });
    route.take('BU02-turn');
    expect(route.check()).toMatchObject({ ok: true, skills: { length: true, direction: true } });

    route.take('BU02-remove-first');
    route.take('BU02-northA-1');
    expect(route.check()).toMatchObject({ ok: false, skills: { length: false, direction: true } });
    route.take('BU02-northA-2');
    expect(route.bench.plan).toMatchObject({ northA: 1, northB: 2 });
    expect(route.check().ok).toBe(true);

    route.take('BU02-east-2');
    expect(route.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('past the corner') });
    route.bench.direct = true;
    route.take('BU02-east-1');
    route.take('BU02-northB-0');
    expect(route.check().ok).toBe(false);
    route.take('BU02-northA-3');
    expect(route.check().ok).toBe(true);
    route.bench.complete = true;
    expect(route.actionIds()).toEqual(['BU02-water-beds', 'BU02-water-wheel']);
    route.take('BU02-water-beds');
    route.take('BU02-water-wheel');
    expect(route.bench.use).toBe(2);
  });

  it('compares complete routes with the available stock and accepts a changed front route', () => {
    const survey = setup('BU03');
    survey.take('BU03-route-1');
    expect(survey.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('1 m bare') });
    survey.take('BU03-route-2');
    expect(survey.bench.plan).toMatchObject({ first: 2, second: 4 });
    expect(survey.check().ok).toBe(true);

    survey.take('BU03-planter');
    survey.take('BU03-route-1');
    expect(survey.bench.plan).toMatchObject({ route: 1, planter: 1, first: 2, second: 4 });
    expect(survey.check().ok).toBe(true);
    survey.bench.direct = true;
    survey.take('BU03-first-less');
    expect(survey.check()).toMatchObject({
      ok: false,
      feedback: expect.stringContaining('do not reach both pegs'),
    });
    survey.take('BU03-first-more');
    expect(survey.check().ok).toBe(true);
    survey.bench.complete = true;
    expect(survey.actionIds()).toEqual(['BU03-wheel-seedlings', 'BU03-move-door']);
    survey.take('BU03-wheel-seedlings');
    survey.take('BU03-move-door');
    expect(survey.bench.use).toBe(2);
  });

  it('changes which ramp fits on a new problem, including at the more challenging level', () => {
    const later = setup('BU03', 1);
    later.take('BU03-route-2');
    expect(later.check().ok).toBe(false);
    later.take('BU03-route-1');
    expect(later.check().ok).toBe(true);
    const harder = setup('BU03', 0, 3);
    harder.take('BU03-route-1');
    expect(harder.check().ok).toBe(true);
    harder.take('BU03-route-2');
    expect(harder.check().ok).toBe(false);
  });
});
