import { describe, expect, it } from 'vitest';
import {
  dockPoint,
  drivePath,
  driveStep,
  safePoint,
  stationPoint,
  type Point,
} from '@core/session/drivePaths';

const indices = [0, 1, 2, 3, 4, 5];
const centres = indices.map(stationPoint);
const docks = indices.map(dockPoint);
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

function isClear(point: Point): boolean {
  return (
    Math.abs(point.x) <= 14 &&
    Math.abs(point.z) <= 10 &&
    centres.every((centre) => Math.abs(point.x - centre.x) > 2.69 || Math.abs(point.z - centre.z) > 2.34)
  );
}

function clearSegment(from: Point, to: Point): boolean {
  const steps = Math.max(1, Math.ceil(distance(from, to) / 0.02));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (!isClear({ x: from.x + t * (to.x - from.x), z: from.z + t * (to.z - from.z) })) return false;
  }
  return true;
}

function checkRoute(from: Point, to: Point): number {
  const path = drivePath(from, to);
  expect(path.at(-1)).toEqual(to);
  let length = 0;
  for (const next of path) {
    expect(clearSegment(from, next)).toBe(true);
    length += distance(from, next);
    from = next;
  }
  return length;
}

describe('Factory yard driving', () => {
  it('places the six docks out in front of their stations', () => {
    expect(centres).toEqual([
      { x: -9, z: -5 },
      { x: 0, z: -5 },
      { x: 9, z: -5 },
      { x: -9, z: 5 },
      { x: 0, z: 5 },
      { x: 9, z: 5 },
    ]);
    for (const dock of docks) {
      expect(isClear(dock)).toBe(true);
      expect(safePoint(dock)).toEqual(dock);
    }
  });

  it('finds short walkable routes for every pair of docks in either direction', () => {
    for (const start of docks) {
      for (const goal of docks) {
        expect(checkRoute(start, goal)).toBeLessThanOrEqual(distance(start, goal) * 1.7 + 0.1);
      }
    }
    expect(drivePath(docks[0]!, docks[2]!)).toEqual([docks[2]]);
  });

  it('can reach every dock from arbitrary clear spots and the bounds of the yard', () => {
    for (let x = -14; x <= 14; x += 2) {
      for (let z = -10; z <= 10; z += 2) {
        const start = safePoint({ x, z });
        for (const goal of docks) checkRoute(start, goal);
      }
    }
  });

  it('recovers taps and saved coordinates inside scenery or outside the yard', () => {
    expect(safePoint({ x: -40, z: 30 })).toEqual({ x: -14, z: 10 });
    for (const centre of centres) {
      const goal = safePoint(centre);
      expect(isClear(goal)).toBe(true);
      expect(safePoint(goal)).toEqual(goal);
      expect(distance(centre, goal)).toBeLessThan(2.4);
      expect(drivePath({ x: 0, z: 0 }, centre).at(-1)).toEqual(goal);
      checkRoute({ x: 0, z: 0 }, goal);
      checkRoute(goal, { x: 0, z: 0 });
    }
  });

  it('moves freely in clear ground, including changes of direction, and stays within bounds', () => {
    const start = { x: -4, z: 0 };
    const next = driveStep(start, { x: 2, z: 1 });
    expect(next).toEqual({ x: -2, z: 1 });
    expect(driveStep(next, { x: -1, z: -2 })).toEqual({ x: -3, z: -1 });
    expect(driveStep({ x: -13, z: 1 }, { x: -4, z: 0 })).toEqual({ x: -14, z: 1 });
    expect(driveStep({ x: 14, z: 9 }, { x: 0, z: 30 })).toEqual({ x: 14, z: 10 });
  });

  it('approaches blocked edges and slides alongside them when steering diagonally', () => {
    const start = { x: 0, z: 0 };
    const contact = driveStep(start, { x: 0, z: -9 });
    expect(contact.z).toBeLessThan(-2.65);
    expect(contact.z).toBeGreaterThan(-2.66);
    expect(clearSegment(start, contact)).toBe(true);
    const slide = driveStep(contact, { x: 1, z: -1 });
    expect(slide.x).toBeCloseTo(1);
    expect(slide.z).toBeCloseTo(contact.z);
    expect(clearSegment(contact, slide)).toBe(true);
    expect(driveStep(slide, { x: 0, z: 0.4 }).z).toBeGreaterThan(slide.z);
  });

  it('does not tunnel through a station or clip its corners even on a long frame', () => {
    for (let x = -14; x <= 14; x += 4) {
      for (let z = -10; z <= 10; z += 4) {
        const start = safePoint({ x, z });
        for (const dx of [-30, -1, 0, 1, 30]) {
          for (const dz of [-30, -1, 0, 1, 30]) {
            const end = driveStep(start, { x: dx, z: dz });
            expect(clearSegment(start, end)).toBe(true);
          }
        }
      }
    }
  });
});
