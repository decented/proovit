import { describe, expect, it } from 'vitest';
import { growing } from '../src/worlds/valley/farm/growing';
import { disposeScene } from '../src/worlds/valley/stage';
import type { Bench, Plan } from '../src/worlds/valley/bay/glasshouse/types';

function setup(id: string, round = 0, level = 1) {
  const brief = growing[id]!;
  const methods: string[] = [];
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
    edit(patch: Plan, tool?: string) {
      Object.assign(this.plan, patch);
      if (tool) methods.push(tool);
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
    methods,
    check: () => brief.check(bench.plan, round, level),
    take(id: string) {
      view((frame) => {
        const a = frame.actions.find((item) => item.id === id);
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
describe('Little Acres growing and stall jobs', () => {
  it('counts elapsed nights and reverses the question on another day', () => {
    const game = setup('FA07');
    game.take('FA07-day-4');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('2 complete nights') });
    game.take('FA07-day-3');
    expect(game.check()).toMatchObject({ ok: true, feedback: expect.stringContaining('day 6') });
    expect(game.uses()).toEqual(['FA07-cut-bouquet', 'FA07-bee-border']);
    game.take('FA07-cut-bouquet');
    game.take('FA07-bee-border');
    expect(game.bench.plays).toBe(2);
    const later = setup('FA07', 1);
    later.bench.direct = true;
    later.take('FA07-day-7');
    expect(later.check().ok).toBe(true);
  });
  it('rejects a cloth of the right area that extends past the bed', () => {
    const game = setup('FA08');
    game.take('FA08-shape-1-4');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('right area') });
    game.take('FA08-shape-2-2');
    game.bench.direct = true;
    game.take('FA08-anchor-2-1');
    expect(game.check().ok).toBe(true);
    expect(game.uses()).toEqual(['FA08-afternoon', 'FA08-picnic']);
    const later = setup('FA08', 1);
    later.take('FA08-shape-3-2');
    later.take('FA08-anchor-2-2');
    expect(later.check().ok).toBe(true);
  });
  it('counts only shared edges and separates prediction from the intended layout', () => {
    const game = setup('FA09');
    game.take('FA09-flower-1');
    game.take('FA09-flower-0');
    game.take('FA09-predict-10');
    expect(game.check()).toMatchObject({
      ok: false,
      skills: { data: true, direction: false },
      feedback: expect.stringContaining('diagonal'),
    });
    game.take('FA09-flower-0');
    game.take('FA09-flower-3');
    game.take('FA09-predict-12');
    expect(game.check()).toMatchObject({ ok: true, feedback: expect.stringContaining('12 beans') });
    expect(game.uses()).toEqual(['FA09-replay-flights', 'FA09-save-seeds']);
    const later = setup('FA09', 1);
    later.take('FA09-flower-1');
    later.take('FA09-flower-3');
    later.take('FA09-predict-12');
    expect(later.check().ok).toBe(true);
  });
  it('uses limiting stock to make whole baskets and tracks remainders independently', () => {
    const game = setup('FA10');
    game.take('FA10-basket-4');
    expect(game.check()).toMatchObject({
      ok: false,
      feedback: expect.stringContaining('Only whole baskets'),
    });
    game.take('FA10-basket-3');
    expect(game.check()).toMatchObject({
      ok: true,
      feedback: expect.stringContaining('2 beans, 0 lettuces and 2 flowers'),
    });
    expect(game.brief.check({ baskets: 3, beans: 1, lettuces: 0, flowers: 2 }, 0, 1).ok).toBe(false);
    expect(game.brief.check({ baskets: 3, beans: 2, lettuces: 0, flowers: 2 }, 0, 1).ok).toBe(true);
    expect(game.uses()).toEqual(['FA10-save-seeds', 'FA10-flower-vase']);
    const later = setup('FA10', 1);
    later.take('FA10-basket-2');
    expect(later.check().ok).toBe(true);
  });
  it('shares the purse only after reserving the fixed purchase', () => {
    const game = setup('FA11');
    game.take('FA11-price-4');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('£2 too much') });
    game.bench.direct = true;
    game.take('FA11-price-3');
    expect(game.check()).toMatchObject({ ok: true, skills: { sharing: true } });
    expect(game.uses()).toEqual(['FA11-print-board', 'FA11-new-order']);
  });
  it('keeps change for two visitors without spending the same coin twice', () => {
    const game = setup('FA12');
    for (let i = 0; i < 4; i++) game.take('FA12-a-1');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('reserve pocket') });
    game.take('FA12-a-remove-1-0');
    game.take('FA12-a-remove-1-0');
    game.take('FA12-a-2');
    game.take('FA12-b-1');
    expect(game.check()).toMatchObject({ ok: true, feedback: expect.stringContaining('£4') });
    expect(game.brief.check({ a2: 2, a1: 0, b2: 0, b1: 1 }, 0, 1).ok).toBe(true);
    expect(game.brief.check({ a2: 1, a1: 2, b2: 0, b1: 1 }, 0, 1).ok).toBe(true);
    expect(game.uses()).toEqual(['FA12-stamp', 'FA12-restock']);
  });
  it('keeps an independently feasible plan available across rounds and levels', () => {
    const plans: Record<string, Plan[]> = {
      FA07: Array.from({ length: 9 }, (_, i) => ({ day: i + 1 })),
      FA08: [2, 3].flatMap((w) => [2, 3].map((h) => ({ x: 0, y: 0, w, h }))),
      FA09: Array.from({ length: 64 }, (_, flowers) =>
        [10, 12, 14].map((prediction) => ({ flowers, prediction })),
      ).flat(),
      FA10: Array.from({ length: 5 }, (_, baskets) => ({ baskets, beans: -1, lettuces: -1, flowers: -1 })),
      FA11: Array.from({ length: 6 }, (_, i) => ({ price: i + 1 })),
      FA12: [0, 1, 2].flatMap((a2) =>
        [0, 1, 2, 3, 4].flatMap((a1) =>
          [0, 1, 2].flatMap((b2) => [0, 1, 2, 3, 4].map((b1) => ({ a2, a1, b2, b1 }))),
        ),
      ),
    };
    for (const [id, brief] of Object.entries(growing)) {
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
