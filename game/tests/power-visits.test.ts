import { expect, it } from 'vitest';
import type { Skill, Level } from '../src/core/session/practicalSkills';
import type { Outcome } from '../src/worlds/valley/contract';
import { createPower } from '../src/worlds/valley/power';
import { check, flow, offer } from '../src/worlds/valley/power/grid';
import { needs, visitGrid, visits, type Visits } from '../src/worlds/valley/power/visits';
import { disposeScene } from '../src/worlds/valley/stage';

it('lets the keeper choose, save, resume and repeat distinct power customer jobs', () => {
  // Start with an existing town delivery and sandbox save created before customer visits.
  let saved = {
    town: { round: 0, stored: 1, lit: 1, flowers: 1, deliveries: 1 },
    park: { stored: 5, reserve: 2, solar: 2 },
    complete: true,
    visits: undefined as Visits | undefined,
  };
  const outcomes: Outcome[] = [];
  let energy: Level = 1;
  const open = () =>
    createPower({
      saved,
      gifts: {},
      challenge: (skill: Skill) => ({ level: skill === 'energy' ? energy : 2, help: false }),
      reduced: false,
      redraw() {},
      change(value, outcome) {
        saved = structuredClone(value) as typeof saved;
        if (outcome) outcomes.push(outcome);
      },
    });
  let render = open();
  function tap(id?: string) {
    const frame = render();
    const target = [...frame.actions, ...(frame.tools ?? [])].find((a) => a.id === id);
    frame.animate?.(0.9);
    disposeScene(frame.scene);
    if (id) {
      expect(target, id).toBeDefined();
      target!.run();
    }
    return frame.message;
  }
  tap('visit-fair');
  expect(tap()).toContain('1 party at 3 each');
  tap('solar');
  tap('send');
  expect(tap()).toContain('short by 1');
  tap('visit-back');
  tap('visit-path');
  expect(tap()).toContain('3 groups at 2 each');
  expect(tap()).toContain('stored 3/6');
  for (let i = 0; i < 3; i++) tap('wind');
  tap('send');
  expect(tap()).toContain('solar path lantern');
  tap('visit-back');
  render = open();
  tap('visit-fair');
  expect(tap()).toContain('Making 2');
  tap('wind');
  tap('send');
  expect(tap()).toContain('celebration flag');
  expect(visits(saved.visits).served).toEqual({ fair: 1, path: 1 });
  tap('visit-back');
  expect(saved.town).toMatchObject({ stored: 1, flowers: 1, deliveries: 1 });
  expect(saved.park).toMatchObject({ stored: 5, reserve: 2, solar: 2 });
  energy = 2;
  tap('visit-fair');
  expect(tap()).toContain('2 parties at 3 each');
  render = open();
  expect(tap()).toContain('2 parties at 3 each');
  expect(visits(saved.visits).served).toEqual({ fair: 1, path: 1 });
  expect(outcomes).toEqual([
    { skill: 'energy', result: 'miss' },
    { skill: 'storage', result: 'success', jobs: 1, gifts: 1 },
    { skill: 'energy', result: 'success', jobs: 1, gifts: 1 },
  ]);
});

it('has reachable fair and evening path jobs for each level and weather variation', () => {
  for (const need of needs)
    for (const level of [1, 2, 3] as const)
      for (const round of [0, 1]) {
        const grid = visitGrid(need, level, round);
        const possible = [];
        for (let solar = 0; solar <= 3; solar++)
          for (let wind = 0; wind <= 3; wind++)
            for (let fusion = 0; fusion <= 3; fusion++) {
              const candidate = { ...grid, solar, wind, fusion };
              if (!check(candidate)) possible.push(candidate);
            }
        expect(possible.length, JSON.stringify(grid)).toBeGreaterThan(0);
        expect(flow(possible[0]!).change).toBe(offer(grid).delta);
      }
});
