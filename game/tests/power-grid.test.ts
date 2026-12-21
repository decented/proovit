import { describe, it, expect } from 'vitest';
import { gridState, next, flow, offer, check, run, capacity, weather } from '../src/worlds/valley/power/grid';
describe('Power Planet', () => {
  it('has a reachable solution for every shift including mixed difficulty and storage transitions', () => {
    let g = gridState(undefined);
    for (let i = 0; i < 54; i++) {
      const solutions = [];
      for (let solar = 0; solar <= 3; solar++)
        for (let wind = 0; wind <= 3; wind++)
          for (let fusion = 0; fusion <= 3; fusion++) {
            const trial = { ...g, solar, wind, fusion };
            if (!check(trial)) solutions.push(trial);
          }
      expect(solutions.length, JSON.stringify(g)).toBeGreaterThan(0);
      const sent = run(solutions[0]!);
      expect(sent.stored).toBe(g.stored + offer(g).delta);
      expect(sent.deliveries).toBe(i + 1);
      g = next(sent, ([1, 2, 3] as const)[Math.floor(i / 6) % 3]!);
    }
  });
  it('conserves energy in every weather, including empty, full and disconnected storage', () => {
    for (const index of weather.keys())
      for (const stored of [0, 3, capacity])
        for (const connected of [false, true])
          for (let lights = 0; lights < 8; lights++) {
            const g = {
              ...gridState(undefined),
              free: true,
              stored,
              connected,
              lights,
              weather: index,
              solar: 2,
              wind: 1,
            };
            const f = flow(g);
            expect(f.generated + stored + f.short).toBe(f.demand + f.stored + f.spill);
            expect(f.stored).toBeGreaterThanOrEqual(0);
            expect(f.stored).toBeLessThanOrEqual(capacity);
            if (!connected) expect(f.change).toBe(0);
            if (f.short) expect(run(g)).toBe(g);
          }
  });
  it('charges, diverts overflow, and draws only the units required at night', () => {
    let g = { ...gridState(undefined), free: true, solar: 3 };
    g = run(run(g));
    expect(g.stored).toBe(6);
    expect(flow(g).spill).toBe(3);
    g = run({ ...g, weather: 2 });
    expect(g.stored).toBe(3);
    g = run(g);
    expect(g.stored).toBe(0);
    expect(check(g)).toContain('empty');
  });
});

it('respects the reserve in free play, even after a save, and lets a keeper release it', () => {
  const park = gridState({ free: true, stored: 6, reserve: 4, weather: 2 });
  expect(flow(park)).toMatchObject({ demand: 3, short: 1, change: -2 });
  expect(check(park)).toMatch(/saved cell/);
  expect(run(park).stored).toBe(6);
  expect(run({ ...park, reserve: 3 }).stored).toBe(3);
  expect(flow({ ...park, reserve: 6, weather: 0, solar: 3 }).spill).toBe(3);
});
