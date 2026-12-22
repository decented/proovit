import { describe, expect, it } from 'vitest';
import { mechanisms } from '../src/worlds/robot-factory/mechanisms';
import { disposeScene } from '../src/worlds/valley/stage';
import type { Bench, Plan } from '../src/worlds/valley/bay/glasshouse/types';

function setup(id: string, round = 0, level = 1) {
  const brief = mechanisms[id]!;
  const tools: string[] = [];
  const bench: Bench = {
    plan: brief.initial(round, level),
    round,
    level,
    direct: false,
    tested: false,
    helped: false,
    complete: false,
    use: 0,
    plays: 0,
    edit(p: Plan, tool?: string) {
      Object.assign(this.plan, p);
      if (tool) tools.push(tool);
    },
    play(use) {
      this.use = use;
      this.plays++;
    },
  };
  function view<T>(read: (frame: ReturnType<typeof brief.frame>) => T): T {
    const frame = brief.frame(bench);
    try {
      return read(frame);
    } finally {
      disposeScene(frame.scene);
    }
  }
  return {
    brief,
    bench,
    tools,
    check: () => brief.check(bench.plan, round, level),
    take(id: string) {
      view((frame) => {
        const a = frame.actions.find((a) => a.id === id);
        expect(a, id).toBeDefined();
        expect(a?.object).toBeDefined();
        expect(a?.disabled).toBeFalsy();
        a!.run();
      });
    },
    uses() {
      bench.complete = true;
      return view((frame) => frame.actions.map((a) => a.id));
    },
  };
}

describe('Robot Factory machine mechanisms', () => {
  it('tests the prediction independently of achieving the required gear direction', () => {
    const game = setup('RO01');
    game.take('RO01-predict-2');
    expect(game.check()).toMatchObject({
      ok: false,
      skills: { pattern: true },
      feedback: expect.stringContaining('wrong way'),
    });
    game.take('RO01-idler');
    expect(game.check()).toMatchObject({
      ok: false,
      skills: { pattern: false },
      feedback: expect.stringContaining('clockwise'),
    });
    game.bench.direct = true;
    game.take('RO01-even');
    expect(game.check()).toMatchObject({ ok: true, skills: { pattern: true } });
    expect(game.uses()).toEqual(['RO01-grind', 'RO01-flag-wheel']);
    game.take('RO01-grind');
    game.take('RO01-flag-wheel');
    expect(game.bench.plays).toBe(2);
    const later = setup('RO01', 1);
    later.take('RO01-idler');
    later.take('RO01-predict-2');
    expect(later.check().ok).toBe(true);
  });
  it('relates the crank radius to both ends of its travel', () => {
    const game = setup('RO02');
    game.take('RO02-radius-4');
    game.take('RO02-travel-8');
    expect(game.check()).toMatchObject({
      ok: false,
      skills: { length: true },
      feedback: expect.stringContaining('2 cm too far'),
    });
    game.take('RO02-radius-3');
    expect(game.check()).toMatchObject({ ok: false, skills: { length: false } });
    game.bench.direct = true;
    game.take('RO02-travel-less');
    game.take('RO02-travel-less');
    expect(game.check()).toMatchObject({ ok: true, feedback: expect.stringContaining('6 cm') });
    expect(game.uses()).toEqual(['RO02-maker-mark', 'RO02-ribbon-border']);
  });
  it('restores a missing stripe and later detects an extra one', () => {
    const game = setup('RO03');
    game.take('RO03-metre-5');
    expect(game.check()).toMatchObject({ ok: false, skills: { data: false } });
    game.take('RO03-mark-more');
    expect(game.check()).toMatchObject({ ok: true, skills: { data: true } });
    expect(game.uses()).toEqual(['RO03-sweep-picture', 'RO03-parade-line']);
    const later = setup('RO03', 1);
    later.take('RO03-metre-6');
    expect(later.check().ok).toBe(false);
    later.take('RO03-metre-7');
    expect(later.check().ok).toBe(true);
  });
  it('accepts one forearm or two shorter pieces of the same length', () => {
    const game = setup('RO04');
    game.take('RO04-piece-18');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('6 cm past') });
    game.take('RO04-remove-0');
    game.take('RO04-piece-6');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('6 cm short') });
    game.take('RO04-piece-6');
    expect(game.bench.plan).toMatchObject({ first: 6, second: 6 });
    expect(game.check().ok).toBe(true);
    game.bench.direct = true;
    game.take('RO04-piece-12');
    expect(game.bench.plan).toMatchObject({ first: 12, second: 0 });
    expect(game.check().ok).toBe(true);
    expect(game.uses()).toEqual(['RO04-pick-pears', 'RO04-stack-foam']);
  });
  it('builds the humanoid and compares complete legs despite unequal thighs', () => {
    const game = setup('RO05');
    for (const part of ['head', 'torso', 'arms']) game.take('RO05-' + part);
    game.take('RO05-shin-12');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('right is 32 cm') });
    game.bench.direct = true;
    game.take('RO05-total-30');
    expect(game.check()).toMatchObject({ ok: true, feedback: expect.stringContaining('30 cm') });
    expect(game.uses()).toEqual(['RO05-walk', 'RO05-wave']);
  });
  it('builds the entire harvester and preserves independent coverage and fit decisions', () => {
    const game = setup('RO06');
    for (const part of ['cab', 'feeder', 'tank', 'spout']) game.take('RO06-body-' + part);
    game.take('RO06-left-1');
    game.take('RO06-right-1');
    expect(game.check()).toMatchObject({
      ok: false,
      skills: { sharing: false, fit: true },
      feedback: expect.stringContaining('2 m of wheat'),
    });
    game.take('RO06-left-2');
    expect(game.check()).toMatchObject({ ok: false, skills: { fit: false } });
    game.take('RO06-right-2');
    expect(game.check()).toMatchObject({
      ok: true,
      skills: { sharing: true, fit: true },
      feedback: expect.stringContaining('3 m header'),
    });
    expect(game.uses()).toEqual(['RO06-drive-unload', 'RO06-mow-maze']);
    const later = setup('RO06', 1);
    for (const part of ['cab', 'feeder', 'tank', 'spout']) later.take('RO06-body-' + part);
    later.take('RO06-left-1');
    later.take('RO06-right-1');
    later.take('RO06-pass-change');
    expect(later.check()).toMatchObject({ ok: true, feedback: expect.stringContaining('3 equal passes') });
  });
  it('has a feasible repair at every tested round and challenge level', () => {
    const plans: Record<string, Plan[]> = {
      RO01: [0, 1].flatMap((idler) => [1, 2].map((prediction) => ({ idler, prediction }))),
      RO02: [2, 3, 4, 5, 6].map((radius) => ({ radius, travel: radius * 2 })),
      RO03: Array.from({ length: 16 }, (_, mark) => ({ mark })),
      RO04: [6, 8, 9, 12, 16, 18, 20, 21].map((first) => ({ first, second: 0 })),
      RO05: [8, 10, 11, 12, 13, 14, 15, 16].map((shin) => ({ shin, head: 1, torso: 1, arms: 1 })),
      RO06: [0, 1, 2, 3, 4].flatMap((left) =>
        [2, 3].map((passes) => ({ left, right: left, passes, cab: 1, feeder: 1, tank: 1, spout: 1 })),
      ),
    };
    for (const [id, brief] of Object.entries(mechanisms)) {
      for (let round = 0; round < 6; round++)
        for (let level = 1; level <= 3; level++) {
          const initial = brief.initial(round, level);
          expect(
            plans[id]!.some((plan) => brief.check({ ...initial, ...plan }, round, level).ok),
            id + ' ' + round + ' ' + level,
          ).toBe(true);
        }
    }
  });
});
