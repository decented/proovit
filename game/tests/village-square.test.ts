import { Box3 } from 'three';
import { describe, expect, it } from 'vitest';
import { square } from '../src/worlds/valley/village/square';
import { disposeScene } from '../src/worlds/valley/stage';
import type { Bench, Plan } from '../src/worlds/valley/bay/glasshouse/types';

function setup(id: string, round = 0, level = 1) {
  const brief = square[id]!;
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
  function view<T>(reader: (frame: ReturnType<typeof brief.frame>) => T): T {
    const frame = brief.frame(bench);
    try {
      return reader(frame);
    } finally {
      disposeScene(frame.scene);
    }
  }
  return {
    brief,
    view,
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

describe('Village square arrangements and shifts', () => {
  it('clears the whole two-square lane rather than just one row', () => {
    const game = setup('VI07');
    game.take('VI07-anchor-B3');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('B3') });
    game.bench.direct = true;
    game.take('VI07-step-south');
    expect(game.check()).toMatchObject({ ok: true, skills: { direction: true } });
    expect(game.uses()).toEqual(['VI07-pull-cart', 'VI07-parade']);
    game.take('VI07-pull-cart');
    game.take('VI07-parade');
    expect(game.bench.plays).toBe(2);
    const later = setup('VI07', 1);
    later.take('VI07-anchor-A1');
    later.take('VI07-rotate');
    expect(later.check().ok).toBe(true);
  });

  it('counts canopy overlap once and accepts rotated coverage', () => {
    const game = setup('VI08');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('3 remain bright') });
    game.take('VI08-select-1');
    game.take('VI08-anchor-2-1');
    expect(game.check()).toMatchObject({ ok: true, feedback: expect.stringContaining('9 square metres') });
    const alternative = { ax: 0, ay: 0, ar: 1, bx: 0, by: 1, br: 1, selected: 0 };
    expect(game.brief.check(alternative, 0, 1).ok).toBe(true);
    expect(game.brief.check({ ...alternative, bx: 2 }, 0, 1).ok).toBe(false);
    expect(game.uses()).toEqual(['VI08-picnic', 'VI08-fabric']);
  });

  it('retains the rhythm across the stall break and accepts individual clips', () => {
    const game = setup('VI09');
    game.take('VI09-phase-0');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('Hook 6') });
    game.bench.direct = true;
    game.take('VI09-remainder-2');
    expect(game.check()).toMatchObject({ ok: true, skills: { pattern: true } });
    game.bench.direct = false;
    game.take('VI09-flag-1');
    game.take('VI09-hook-6');
    expect(game.check().ok).toBe(false);
    game.take('VI09-flag-3');
    game.take('VI09-hook-6');
    expect(game.check().ok).toBe(true);
    expect(game.uses()).toEqual(['VI09-play-line', 'VI09-compose']);
  });

  it('crosses the hour at the exact handover and keeps over- and under-time visible', () => {
    const game = setup('VI10');
    for (let i = 0; i < 3; i++) game.take('VI10-later');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('10 minutes') });
    game.bench.direct = true;
    game.take('VI10-later');
    game.take('VI10-later');
    expect(game.check()).toMatchObject({ ok: true, feedback: expect.stringContaining('11:10') });
    game.take('VI10-later');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('unattended') });
    game.take('VI10-earlier');
    expect(game.uses()).toEqual(['VI10-ring', 'VI10-swap']);
  });

  it('accepts either available uninterrupted slot and adds travel on the next call sheet', () => {
    const game = setup('VI11');
    game.take('VI11-start-845');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('same time') });
    game.take('VI11-start-840');
    expect(game.check().ok).toBe(true);
    game.bench.direct = true;
    game.take('VI11-finish-875');
    expect(game.check().ok).toBe(true);
    expect(game.uses()).toEqual(['VI11-fountain', 'VI11-dance']);
    const later = setup('VI11', 1);
    later.take('VI11-start-845');
    expect(later.check().ok).toBe(false);
    later.take('VI11-start-840');
    expect(later.check().ok).toBe(true);
  });

  it('chooses the largest tally while accepting equal largest groups on another day', () => {
    const game = setup('VI12');
    game.take('VI12-time-3');
    expect(game.check()).toMatchObject({ ok: false, feedback: expect.stringContaining('2 more neighbours') });
    game.bench.direct = true;
    game.take('VI12-time-2');
    game.take('VI12-walkers-5');
    expect(game.check()).toMatchObject({ ok: true, feedback: expect.stringContaining('5 neighbours') });
    expect(game.uses()).toEqual(['VI12-walk', 'VI12-doorstep']);
    const later = setup('VI12', 2);
    later.take('VI12-time-1');
    expect(later.check().ok).toBe(true);
    later.take('VI12-time-2');
    expect(later.check().ok).toBe(true);
  });

  it('has feasible variants and declares every action plan field at initialization', () => {
    const generated: Record<string, Plan[]> = {
      VI07: [0, 1, 2, 3, 4].flatMap((col) =>
        [0, 1, 2, 3].flatMap((row) => [0, 1].map((rotation) => ({ col, row, rotation }))),
      ),
      VI08: [0, 1].flatMap((bx) =>
        [0, 1].flatMap((by) =>
          [0, 1].map((rot) => ({ ax: 0, ay: 0, ar: rot, bx, by, br: rot, selected: 0 })),
        ),
      ),
      VI09: [Object.fromEntries(Array.from({ length: 12 }, (_, i) => ['h' + i, (i % 3) + 1]))],
      VI10: Array.from({ length: 60 }, (_, i) => ({ when: 9 * 60 + i * 5 })),
      VI11: Array.from({ length: 20 }, (_, i) => ({ start: 13 * 60 + 30 + i * 5 })),
      VI12: [1, 2, 3].map((slot) => ({ slot, walkers: 0 })),
    };
    for (const [id, brief] of Object.entries(square)) {
      for (let round = 0; round < 6; round++)
        for (let level = 1; level <= 3; level++) {
          const initial = brief.initial(round, level);
          expect(
            generated[id]!.some((plan) => brief.check({ ...initial, ...plan }, round, level).ok),
            id + ' ' + round + ' ' + level,
          ).toBe(true);
        }
    }
  });
});

it.each(['VI07', 'VI08'])('%s exposes each coloured tile above the backing', (id) => {
  for (let round = 0; round < 3; round++) {
    setup(id, round).view((frame) => {
      frame.scene.updateMatrixWorld(true);
      const floor = frame.scene.getObjectByName('Tile backing')!;
      const top = new Box3().setFromObject(floor).max.y;
      const tiles = frame.actions.filter((a) => a.id.startsWith(id + '-anchor-'));
      expect(tiles.length).toBeGreaterThanOrEqual(9);
      for (const tile of tiles) {
        const face = tile.object!.children[0]!;
        expect(new Box3().setFromObject(face).max.y).toBeGreaterThan(top + 0.01);
      }
    });
  }
});
