import { describe, it, expect } from 'vitest';
import { stationBriefs } from '../src/app/adventures/stationBriefs';
import { briefs } from '../src/worlds/valley/bay/glasshouse';
import { workshop, blankWorks, restoreWorks, type Works } from '../src/worlds/valley/bay/glasshouse/workshop';
import type { Brief } from '../src/worlds/valley/bay/glasshouse/types';
import type { Outcome } from '../src/worlds/valley/contract';
import { field } from '../src/worlds/valley/wood/field';
import { habitat } from '../src/worlds/valley/wood/habitat';
import { missions } from '../src/worlds/valley/moon/mission';
import { lunar } from '../src/worlds/valley/moon/lunar';
import { sources } from '../src/worlds/valley/power/sources';
import { night } from '../src/worlds/valley/power/night';
import { disposeScene } from '../src/worlds/valley/stage';
// The same JS fixtures drive desktop browser visits.
import { alternatives as original } from '../scripts/alt-original.mjs';
import { alternatives as valley } from '../scripts/alt-valley.mjs';
import { alternatives as science } from '../scripts/alt-science.mjs';

const sequences: Record<string, string[]> = {
  ...original,
  ...valley,
  ...science,
};
const all: Record<string, Brief> = {
  ...briefs,
  ...field,
  ...habitat,
  ...missions,
  ...lunar,
  ...sources,
  ...night,
};
for (const place of ['farm', 'factory', 'depot', 'village'] as const)
  Object.assign(all, await stationBriefs(place));

describe('direct methods on first plans and return visits', () => {
  it('covers every job once', () => {
    expect(Object.keys(all)).toHaveLength(96);
    expect(Object.keys(sequences).sort()).toEqual(Object.keys(all).sort());
  });
  for (const [id, steps] of Object.entries(sequences))
    it(
      id,
      () => {
        const book = { [id]: all[id]! };
        let w: Works = blankWorks();
        const outcomes: Outcome[] = [];
        function revisit() {
          const shop = workshop(
            {
              saved: null,
              challenge: () => ({ level: 1, help: false }),
              gifts: {},
              reduced: false,
              change() {},
              redraw() {},
            },
            book,
            restoreWorks(structuredClone(w), book),
            (next, o) => {
              w = next;
              if (o) outcomes.push(o);
            },
          );
          shop.open(id);
          return (key: string) => {
            const f = shop.render(() => {})!;
            try {
              const choices = [...f.actions, ...(f.tools ?? [])];
              const selected = choices.find((a) => a.id === key && !a.disabled);
              if (!selected)
                throw new Error(
                  id +
                    ' missing ' +
                    key +
                    ' at ' +
                    f.message +
                    ' choices ' +
                    choices.map((a) => a.id).join(' '),
                );
              selected.run();
            } finally {
              disposeScene(f.scene);
            }
          };
        }
        const enter = revisit();
        enter('works-mode');
        for (const key of steps) enter(key);
        enter('works-test');
        expect(outcomes[0]?.check, id + ' ' + JSON.stringify(w.drafts[id]?.plan)).toMatchObject({
          completed: true,
          method: 'direct',
          automatic: false,
          requested: false,
        });
        if (['VI01', 'VI03', 'FA04', 'BU04', 'BU07', 'BU08', 'BU09', 'WI07', 'WI08'].includes(id))
          expect(outcomes[0]?.check?.numericalUse).toEqual({
            [all[id]!.skill]: true,
          });
        else expect(outcomes[0]?.check?.numericalUse).toBeUndefined();
        expect(outcomes[0]).toMatchObject({ jobs: 1, gifts: 1 });
        const made = structuredClone(w.finished[id]);
        const second = revisit();
        second('works-revise');
        expect(w.drafts[id]?.plan).toEqual(made?.plan);
        const third = revisit();
        third('works-use');
        third('works-resume');
        third('works-test');
        expect(w.finished[id]?.plan).toEqual(made?.plan);
        const fourth = revisit();
        fourth('works-new');
        expect(w.drafts[id]?.round).toBe(1);
        const fifth = revisit();
        fifth('works-use');
        expect(w.finished[id]?.plan).toEqual(made?.plan);
        expect(outcomes).toHaveLength(1);
      },
      30000,
    );
});

it('reopens old single-pin and new two-counter rhythms without accepting an unequal pair', () => {
  const w = blankWorks();
  const book = { RO11: all.RO11! };
  const legacy = { plan: { beat: 12 }, plays: 1, use: 1, round: 0, level: 1 };
  w.previous.RO11 = legacy;
  w.finished.RO11 = { ...legacy, plan: { beat: 12, drumBeat: 12 } };
  const restored = restoreWorks(structuredClone(w), book);
  expect(restored.previous.RO11).toEqual(legacy);
  expect(restored.finished.RO11).toEqual(w.finished.RO11);
  w.finished.RO11.plan.drumBeat = 8;
  expect(restoreWorks(w, book).finished.RO11).toBeUndefined();
});
