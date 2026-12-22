import { describe, it, expect } from 'vitest';
import { blankWorks, restoreWorks, workshop } from '../src/worlds/valley/bay/glasshouse/workshop';
import { field } from '../src/worlds/valley/wood/field';
import { habitat } from '../src/worlds/valley/wood/habitat';
import { disposeScene } from '../src/worlds/valley/stage';
import type { Brief } from '../src/worlds/valley/bay/glasshouse/types';

type Fixture = { id: string; wrong: string[]; repair: string[]; free: string[] };
export function verifyPlans(briefs: Record<string, Brief>, fixtures: Fixture[]) {
  for (const { id, wrong, repair, free } of fixtures) {
    it(
      id + ' keeps both unfinished and usable plans across visits',
      () => {
        const shop = workshop(
          {
            challenge: () => ({ level: 1, help: false }),
            saved: undefined,
            reduced: true,
            gifts: {},
            change() {},
            redraw() {},
          },
          briefs,
          blankWorks(),
          () => {},
        );
        shop.open(id);
        for (const key of [...wrong, 'works-test', 'works-hint', ...repair, 'works-test', ...free]) {
          const f = shop.render(() => {})!;
          try {
            const a = [...f.actions, ...(f.tools ?? [])].find((a) => a.id === key);
            expect(a, key).toBeDefined();
            expect(a!.disabled, key).not.toBe(true);
            a!.run();
            const restored = restoreWorks(JSON.parse(JSON.stringify(shop.state)), briefs);
            expect(restored, key).toEqual(shop.state);
          } finally {
            disposeScene(f.scene);
          }
        }
        expect(shop.state.finished[id]?.plays).toBe(2);
      },
      15000,
    );
  }
}
describe('Wildwood interrupted plans', async () => {
  const fixtures = await Promise.all(
    ['wood-field', 'wood-habitat'].map((name) => import('../scripts/' + name + '-fixtures.mjs')),
  );
  verifyPlans(
    { ...field, ...habitat },
    fixtures.flatMap((f) => f.jobs),
  );
});

import { briefs as yard } from '../src/worlds/valley/bay/glasshouse';
import { sources } from '../src/worlds/valley/power/sources';
import { night } from '../src/worlds/valley/power/night';
import { missions } from '../src/worlds/valley/moon/mission';
import { lunar } from '../src/worlds/valley/moon/lunar';
import { stationBriefs } from '../src/app/adventures/stationBriefs';

async function suite(name: string, briefs: Record<string, Brief>, parts: string[]) {
  const modules = await Promise.all(parts.map((n) => import('../scripts/' + n + '-fixtures.mjs')));
  const jobs = modules.flatMap((m) => m.jobs);
  describe(name + ' interrupted plans', () => {
    it('covers all twelve briefs', () => {
      expect(jobs).toHaveLength(12);
      expect(jobs.map((j) => j.id).sort()).toEqual(Object.keys(briefs).sort());
    });
    verifyPlans(briefs, jobs);
  });
}
await suite('Builder’s Yard', yard, ['yard']);
await suite('Power Planet', { ...sources, ...night }, ['power']);
await suite('Moon Base', { ...missions, ...lunar }, ['moon']);
await suite('Robot Factory', await stationBriefs('factory'), ['robot-mechanisms', 'robot-automation']);
await suite('Village Centre', await stationBriefs('village'), ['village-market', 'village-square']);
await suite('The Railway', await stationBriefs('depot'), ['rail-freight', 'rail-platform']);
await suite('Little Acres', await stationBriefs('farm'), ['farm-care', 'farm-growing']);
