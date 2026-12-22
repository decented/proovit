import { describe, expect, it } from 'vitest';
import { lunar, lunarSurveyCard } from '../src/worlds/valley/moon/lunar';
import { disposeScene } from '../src/worlds/valley/stage';
import type { Bench, Plan } from '../src/worlds/valley/bay/glasshouse/types';

function setup(id: string, round = 0, level = 1) {
  const brief = lunar[id]!;
  const history: string[] = [];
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
      if (tool) history.push(tool);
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
    history,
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

describe('Lunar expedition and training rack', () => {
  it('keeps north fixed rather than treating the current rover heading as north', () => {
    const game = setup('MO07');
    game.take('MO07-move-0');
    game.take('MO07-move-0');
    game.take('MO07-move-3');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('D1') });
    game.bench.direct = true;
    game.take('MO07-cell-D3');
    expect(game.bench.plan).toMatchObject({ col: 3, row: 2 });
    expect(game.check()).toMatchObject({ ok: true, skills: { direction: true } });
    expect(game.uses()).toEqual(['MO07-weave', 'MO07-panorama']);
    game.take('MO07-weave');
    game.take('MO07-panorama');
    expect(game.bench.plays).toBe(2);
    const later = setup('MO07', 1);
    later.bench.direct = true;
    later.take('MO07-cell-B3');
    expect(later.check().ok).toBe(true);
  });

  it('checks the return distance and charge separately, allowing more than one affordable route', () => {
    const game = setup('MO08');
    game.take('MO08-measure-out');
    game.take('MO08-long-return');
    expect(game.check()).toMatchObject({
      ok: false,
      skills: { length: true, energy: false },
      feedback: expect.stringContaining('10 m from home'),
    });
    game.bench.direct = true;
    game.take('MO08-route-2');
    game.take('MO08-home-more');
    expect(game.check()).toMatchObject({ ok: false, skills: { length: false, energy: true } });
    game.take('MO08-home-more');
    expect(game.check()).toMatchObject({
      ok: true,
      feedback: expect.stringContaining('1 stored energy unit remains'),
    });
    expect(game.uses()).toEqual(['MO08-drive-crossing', 'MO08-sample-shuttle']);
    const later = setup('MO08', 1);
    later.take('MO08-measure-out');
    later.take('MO08-long-return');
    expect(later.check()).toMatchObject({
      ok: true,
      feedback: expect.stringContaining('0 stored energy units'),
    });
    later.take('MO08-bridge-return');
    expect(later.check().ok).toBe(true);
  });

  it('compares both light readings and passes a real committed field card to the next task', () => {
    const game = setup('MO09');
    game.take('MO09-read-1');
    game.take('MO09-site-1');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('Hour 2') });
    expect(lunarSurveyCard(game.bench.plan, 0, 1)).toBeUndefined();
    game.take('MO09-read-2');
    game.take('MO09-site-2');
    expect(game.check()).toMatchObject({ ok: true, skills: { data: true } });
    const field = lunarSurveyCard(game.bench.plan, 0, 1);
    expect(field).toEqual({ cardSite: 2, yield1: 1, yield2: 2 });
    expect(game.uses()).toEqual(['MO09-build-dome', 'MO09-drive-survey']);
    const next = setup('MO12');
    Object.assign(next.bench.plan, field);
    next.take('MO12-panel-2');
    next.take('MO12-bank');
    expect(next.check()).toMatchObject({
      ok: true,
      feedback: expect.stringContaining('2 stored energy units'),
    });
    const later = setup('MO09', 1);
    later.bench.direct = true;
    later.take('MO09-site-1');
    expect(later.check().ok).toBe(true);
    expect(lunarSurveyCard(later.bench.plan, 1, 1)).toEqual({ cardSite: 1, yield1: 2, yield2: 2 });
  });

  it('separates capacity and equal sharing without conflating ml and litres', () => {
    const game = setup('MO10');
    for (let i = 0; i < 3; i++) game.take('MO10-a-more');
    for (let i = 0; i < 3; i++) game.take('MO10-b-more');
    for (let i = 0; i < 4; i++) game.take('MO10-c-more');
    expect(game.check()).toMatchObject({
      ok: false,
      skills: { sharing: false, capacity: false },
      feedback: expect.stringContaining('100 ml'),
    });
    game.take('MO10-reserve-more');
    game.take('MO10-c-less');
    expect(game.check()).toMatchObject({ ok: true, feedback: expect.stringContaining('300 ml') });
    game.bench.direct = true;
    game.take('MO10-a-less');
    expect(game.check()).toMatchObject({ ok: false, skills: { sharing: true, capacity: false } });
    game.take('MO10-a-more');
    expect(game.check().ok).toBe(true);
    expect(game.uses()).toEqual(['MO10-mist', 'MO10-stream']);
  });

  it('continues a pattern from the logged phase instead of resetting it', () => {
    const game = setup('MO11');
    const set = (slot: number, n: number) => {
      for (let i = 0; i < n; i++) game.take('MO11-slot-' + slot);
    };
    [1, 1, 2, 1, 1].forEach((n, i) => set(i + 1, n));
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('hour 2') });
    game.bench.direct = true;
    game.take('MO11-phase-3');
    expect(game.check().ok).toBe(false);
    game.take('MO11-phase-2');
    expect(game.bench.plan).toMatchObject({ slot0: 1, slot1: 2, slot2: 1, slot3: 1, slot4: 2 });
    expect(game.check().ok).toBe(true);
    expect(game.uses()).toEqual(['MO11-view-carriage', 'MO11-spare-repeat']);
  });

  it('makes a bank necessary, tests the full dark hour and accepts the smallest installation', () => {
    const game = setup('MO12');
    game.take('MO12-panel-1');
    game.take('MO12-bank');
    expect(game.check()).toMatchObject({
      ok: false,
      skills: { energy: false, groups: false },
      feedback: expect.stringContaining('hour 3'),
    });
    game.bench.direct = true;
    game.take('MO12-supply-2');
    expect(game.check()).toMatchObject({
      ok: true,
      skills: { energy: true, groups: true },
      feedback: expect.stringContaining('2 stored energy units'),
    });
    game.take('MO12-supply-3');
    expect(game.check()).toMatchObject({
      ok: false,
      skills: { energy: true, groups: false },
      feedback: expect.stringContaining('fewer'),
    });
    game.take('MO12-supply-2');
    game.take('MO12-bank');
    expect(game.check()).toMatchObject({ ok: false, skills: { energy: false, groups: true } });
    game.take('MO12-bank');
    expect(game.uses()).toEqual(['MO12-drive-scout', 'MO12-move-pots']);

    const earth = setup('MO12', 1);
    earth.take('MO12-panel-1');
    earth.take('MO12-bank');
    expect(earth.check()).toMatchObject({
      ok: true,
      feedback: expect.stringContaining('0 stored energy units'),
    });
    const impossible = setup('MO12');
    Object.assign(impossible.bench.plan, { cardSite: 1, yield1: 0, yield2: 4, panels: 3, bank: 1 });
    expect(impossible.check()).toMatchObject({
      ok: false,
      feedback: expect.stringContaining('cannot sustain'),
    });
    expect(impossible.bench.plan.yield1).toBe(0);
    impossible.take('MO12-loan-card');
    expect(impossible.bench.plan).toMatchObject({ cardSite: 0, yield1: 1, yield2: 2 });
  });

  it('retains solvability at every round and level', () => {
    const plans: Record<string, Plan[]> = {
      MO07: [0, 1, 2, 3, 4].flatMap((col) => [0, 1, 2, 3, 4].map((row) => ({ col, row }))),
      MO08: [1, 2].flatMap((route) =>
        [30, 40].flatMap((out) => [20, 30, 40, 50].map((home) => ({ route, out, home }))),
      ),
      MO09: [1, 2, 3].map((site) => ({ site, observed: 7 })),
      MO10: [100, 200, 400].flatMap((reserve) =>
        [100, 200, 300, 400].map((dose) => ({ reserve, a: dose, b: dose, c: dose })),
      ),
      MO11: Array.from({ length: 32 }, (_, mask) =>
        Object.fromEntries(Array.from({ length: 5 }, (_, i) => ['slot' + i, mask & (1 << i) ? 1 : 2])),
      ),
      MO12: [1, 2, 3].map((panels) => ({ panels, bank: 1 })),
    };
    for (const [id, brief] of Object.entries(lunar)) {
      for (let round = 0; round < 6; round++)
        for (let level = 1; level <= 3; level++) {
          const initial = brief.initial(round, level);
          expect(
            plans[id]!.some((p) => brief.check({ ...initial, ...p }, round, level).ok),
            id + ' ' + round + ' ' + level,
          ).toBe(true);
        }
    }
  });
});
