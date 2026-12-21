import { it, expect } from 'vitest';
import {
  challenges,
  blankTrail,
  validTrail,
  tiles,
  tilePoint,
  extendTrail,
  trailResult,
  distance,
} from '@core/session/lightTrail';
import { safePoint } from '@core/session/drivePaths';
import { yardState, freshYard } from '@core/session/factoryYard';
it('keeps every route clear of the buildings with several ways to play', () => {
  for (const id of tiles) expect(safePoint(tilePoint(id))).toEqual(tilePoint(id));
  challenges.forEach(({ steps }, stage) => {
    const state = blankTrail(stage);
    function solve(route: number[]): number {
      if (route.length === steps + 1) return Number(trailResult({ ...state, route }) === 'success');
      return tiles
        .filter((id) => distance(id, route.at(-1)!) === 1 && !route.includes(id))
        .reduce((count, id) => count + solve([...route, id]), 0);
    }
    expect(solve(state.route), 'stage ' + stage).toBeGreaterThan(0);
  });
});
it('counts spaces, rejects diagonals and revisiting tiles, and distinguishes the mistake', () => {
  const trail = blankTrail();
  expect(extendTrail([5], 1)).toEqual([5]);
  expect(extendTrail([5], 9)).toEqual([5, 6, 7, 8, 9]);
  expect(extendTrail([5, 6, 7], 5)).toEqual([5, 6, 7]);
  expect(trailResult({ ...trail, route: [5, 6, 7, 8, 9] })).toBe('stars');
  expect(trailResult({ ...trail, route: [5, 0, 1, 2, 3, 4, 9] })).toBe('success');
  expect(trailResult({ ...trail, route: [5, 0, 1, 2, 3, 4, 9, 8] })).toBe('long');
});
it('restores paint separately from a new design and recovers broken trails locally', () => {
  const lights = { ...blankTrail(1, true), route: [4, 9], lit: [1, 2, 3] };
  const saved = { ...freshYard(), seeds: 7, lights };
  expect(yardState(structuredClone(saved))).toEqual(saved);
  expect(validTrail({ ...lights, route: [1, 7] })).toBe(false);
  expect(yardState({ ...saved, lights: { ...lights, lit: [2, 2] } })).toEqual({
    ...saved,
    lights: undefined,
  });
});
