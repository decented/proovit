import { describe, expect, it } from 'vitest';
import { freight } from '../src/worlds/railway-island/freight';
import { disposeScene } from '../src/worlds/valley/stage';
import type { Bench, Plan } from '../src/worlds/valley/bay/glasshouse/types';

function setup(id: string, round = 0, level = 1) {
  const brief = freight[id]!;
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
describe('The Railway freight and timetable work', () => {
  it('interprets the remaining packets as a fourth crate, with only the last part full', () => {
    const game = setup('RA01');
    for (let i = 1; i <= 3; i++) game.take('RA01-bay-' + i);
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('2 seed packets') });
    game.take('RA01-stop-2');
    game.bench.direct = true;
    game.take('RA01-part-more');
    game.take('RA01-part-more');
    expect(game.check()).toMatchObject({ ok: true, skills: { groups: true } });
    expect(game.uses()).toEqual(['RA01-drive-farm', 'RA01-return-load']);
    game.take('RA01-drive-farm');
    game.take('RA01-return-load');
    expect(game.bench.plays).toBe(2);
    const bad = { a: 2, b: 5, c: 5, d: 5, stop: 5 };
    expect(game.brief.check(bad, 0, 1)).toMatchObject({
      ok: false,
      feedback: expect.stringContaining('last occupied'),
    });
  });
  it('includes tare mass and the fixed motor, rejecting both unsafe and suboptimal loads', () => {
    const game = setup('RA02');
    game.take('RA02-casting-1');
    game.take('RA02-casting-2');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('35 kg') });
    game.take('RA02-casting-1');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('1 kg unused') });
    game.take('RA02-casting-2');
    game.take('RA02-casting-0');
    game.take('RA02-casting-1');
    expect(game.check()).toMatchObject({ ok: true, feedback: expect.stringContaining('30 kg') });
    expect(game.uses()).toEqual(['RA02-factory', 'RA02-bridge-test']);
    expect(game.brief.check({ mask: 3, gross: 18 }, 0, 1).ok).toBe(false);
  });
  it('requires one continuous rigid space and accepts every fitting flatbed layout', () => {
    const game = setup('RA03');
    game.take('RA03-panel-2');
    game.take('RA03-select-2');
    game.take('RA03-panel-2');
    game.take('RA03-select-3');
    game.take('RA03-panel-5');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('uninterrupted') });
    game.bench.direct = true;
    game.take('RA03-a-less');
    game.take('RA03-b-more');
    expect(game.check()).toMatchObject({ ok: true, skills: { length: true } });
    expect(game.uses()).toEqual(['RA03-parade', 'RA03-sign']);
    for (const fitting of [
      { fish: 1, a: 5, b: 6 },
      { fish: 2, a: 1, b: 6 },
      { fish: 3, a: 1, b: 2 },
    ]) {
      expect(game.brief.check(fitting, 0, 1).ok).toBe(true);
      expect(game.brief.check({ ...fitting, a: fitting.b, b: fitting.a }, 0, 1).ok).toBe(true);
    }
  });
  it('crosses the next hour when predicting a real arrival', () => {
    const game = setup('RA04');
    game.take('RA04-later');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('09:10') });
    game.bench.direct = true;
    game.take('RA04-digit-hour-up');
    game.take('RA04-digit-tens-up');
    game.take('RA04-digit-tens-up');
    expect(game.check().ok).toBe(true);
    expect(game.uses()).toEqual(['RA04-river', 'RA04-window-replay']);
    const later = setup('RA04', 1);
    expect(later.brief.check({ arrival: 10 * 60 + 15 }, 1, 1).ok).toBe(true);
  });
  it('works backwards across both train and walking time for the latest departure', () => {
    const game = setup('RA05');
    game.take('RA05-ride-back');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('5 minutes after') });
    game.take('RA05-walk-back');
    expect(game.check()).toMatchObject({ ok: true, feedback: expect.stringContaining('09:40') });
    expect(game.uses()).toEqual(['RA05-pin-special', 'RA05-follow-choir']);
    expect(game.brief.check({ departure: 9 * 60 + 30 }, 0, 1)).toMatchObject({
      ok: false,
      feedback: expect.stringContaining('10 minutes spare'),
    });
  });
  it('chooses the longest available stop, checking its arrival when stated', () => {
    const game = setup('RA06');
    game.take('RA06-stop-20');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('10:50') });
    game.take('RA06-stop-5');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('longer') });
    game.take('RA06-stop-10');
    expect(game.check()).toMatchObject({ ok: true, feedback: expect.stringContaining('10:40') });
    expect(game.uses()).toEqual(['RA06-fill-water', 'RA06-scenic-trip']);
    expect(game.brief.check({ stop: 10, arrival: 10 * 60 + 35 }, 0, 1).ok).toBe(false);
    expect(game.brief.check({ stop: 20, arrival: 10 * 60 + 45 }, 1, 1).ok).toBe(true);
  });
  it('offers solvable independent variants at every test round and level', () => {
    const plans: Record<string, Plan[]> = {
      RA01: [4, 5, 6].flatMap((cap) =>
        Array.from({ length: cap }, (_, i) => ({ a: cap, b: cap, c: cap, d: i + 1, stop: cap })),
      ),
      RA02: Array.from({ length: 8 }, (_, mask) => ({ mask, gross: 0 })),
      RA03: [1, 2, 3].flatMap((fish) =>
        [1, 2, 3, 5, 6, 7, 8].flatMap((a) =>
          [1, 2, 3, 5, 6, 7, 8].map((b) => ({ fish, a, b, selected: 1, reverse: 0 })),
        ),
      ),
      RA04: Array.from({ length: 36 }, (_, i) => ({ arrival: 9 * 60 + i * 5 })),
      RA05: Array.from({ length: 36 }, (_, i) => ({ departure: 9 * 60 + i * 5 })),
      RA06: [5, 10, 15, 20].map((stop) => ({ stop, arrival: 0 })),
    };
    for (const [id, brief] of Object.entries(freight)) {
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
