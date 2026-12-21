import { describe, expect, it } from 'vitest';
import { clearings, home, places } from '@core/session/helperTrail';
import {
  canTravel,
  friendPosition,
  safeTrailPoint,
  trailPath,
  trailStep,
  type TrailPoint,
} from '@core/session/trailPaths';

const point = ([x, z]: readonly [number, number]) => ({ x, z });
const destinations = [home, ...places.map((place) => clearings[place])].map(point);

function checkRoute(start: TrailPoint, goal: TrailPoint) {
  const path = trailPath(start, goal);
  expect(path.at(-1)).toEqual(goal);
  let length = 0;
  for (const next of path) {
    expect(canTravel(start, next)).toBe(true);
    length += Math.hypot(next.x - start.x, next.z - start.z);
    start = next;
  }
  return length;
}

describe('Helper Trail navigation', () => {
  it('finds unobstructed routes in either direction between every destination', () => {
    for (const start of destinations) {
      for (const goal of destinations) {
        const length = checkRoute(start, goal);
        const direct = Math.hypot(goal.x - start.x, goal.z - start.z);
        expect(length).toBeLessThanOrEqual(direct * 1.45 + 0.1);
      }
    }
  });

  it('can reach each clearing from varied positions across the meadow and its edges', () => {
    for (let x = -8; x <= 8; x += 0.8) {
      for (let z = -7; z <= 7; z += 0.7) {
        const start = { x, z };
        if (!canTravel(start, start)) continue;
        for (const goal of destinations) checkRoute(start, goal);
      }
    }
  });

  it('avoids the tent, pond, gate posts, crate, helpers, and eastern pines', () => {
    const obstacles = [
      { x: 6, z: 2.5 },
      { x: 6, z: -7 },
      { x: -7.3, z: 3.6 },
      { x: -4.7, z: 3.6 },
      { x: -7, z: -6.6 },
      { x: 8, z: 2 },
      ...places.map(friendPosition),
    ];
    const start = { x: 0, z: 0 };
    for (const obstacle of obstacles) {
      expect(canTravel(obstacle, obstacle)).toBe(false);
      const safe = safeTrailPoint(obstacle);
      expect(canTravel(safe, safe)).toBe(true);
      checkRoute(start, safe);
      checkRoute(safe, start);
      const manual = trailStep(start, obstacle.x, obstacle.z);
      expect(canTravel(start, manual)).toBe(true);
      expect(manual).not.toEqual(obstacle);
    }
  });

  it('keeps valid saved positions and bounds ground taps and keyboard movement', () => {
    for (const start of destinations) expect(safeTrailPoint(start)).toEqual(start);
    expect(safeTrailPoint({ x: -40, z: 0 })).toEqual({ x: -8, z: 0 });
    expect(trailStep({ x: -8, z: 0 }, -2, 0)).toEqual({ x: -8, z: 0 });
    const from = { x: 6, z: 0 };
    const manual = trailStep(from, 0, 6);
    expect(manual.z).toBeGreaterThan(0);
    expect(manual.z).toBeLessThan(1);
    expect(canTravel(from, manual)).toBe(true);
    expect(trailStep(manual, -0.4, 0.4).x).toBeLessThan(manual.x);
  });
});
