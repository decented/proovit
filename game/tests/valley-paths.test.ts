import { describe, it, expect } from 'vitest';
import { groundFor, clearPath, steer, route } from '../src/worlds/valley/paths';

type Pair = [number, number];
const trips: [string, Pair, Pair[]][] = [
  [
    'builders-yard',
    [-3.9, 3.7],
    [
      [-6.6, -0.2],
      [-7, 4.56],
      [1.55, 4.6],
      [0.2, -0.6],
      [6.7, -0.2],
      [0, 4.2],
    ],
  ],
  [
    'power-planet',
    [-4.25, 4.2],
    [
      [-6.9, -2.3],
      [0, -2.9],
      [6.9, -2.3],
      [7.2, 6.4],
      [-7, 6],
      [-3.65, 7.95],
    ],
  ],
  [
    'wildwood',
    [0, 4.2],
    [
      [-2.63, 3],
      [1.57, 0.35],
      [1.97, 6.8],
      [5.2, 5.19],
      [4.8, 0.66],
      [-6.4, 3],
    ],
  ],
  [
    'lunar',
    [0.54, 1.42],
    [
      [-6.15, -1.3],
      [0, -0.6],
      [-1.8, 2.15],
      [2.30, 3.56],
      [3.78, 5.58],
      [6.1, -0.3],
      [6.2, 5],
      [-7, 5.9],
    ],
  ],
  ['moon-base', [2.5, 6.1], [[3.4, 2]]],
];
describe('walking between jobs', () => {
  it.each(trips)(
    'routes between %s interactions and back without crossing a solid',
    (place, start, places) => {
      const free = groundFor(place);
      let p = { x: start[0], z: start[1] };
      expect(free(p.x, p.z)).toBe(true);
      for (const [x, z] of [...places, start]) {
        for (const step of route(p, { x, z }, free)) {
          expect(clearPath(p, step, free)).toBe(true);
          p = step;
        }
        expect(Math.hypot(p.x - x, p.z - z)).toBeLessThan(1.65);
      }
    },
  );
  it('finds a path around the habitat and can steer back out of a corner', () => {
    const free = groundFor('lunar');
    const p = { x: -1.4, z: 1.6 },
      end = { x: -1.4, z: 6.6 };
    expect(clearPath(p, end, free)).toBe(false);
    const path = route(p, end, free);
    expect(path.length).toBeGreaterThan(1);
    expect(path.at(-1)).toMatchObject(end);
    steer(p, 0, 6, free);
    expect(p.z).toBeLessThan(2.8);
    steer(p, -3, 1, free);
    expect(p.x).toBeLessThan(-4);
    steer(p, 0, 3, free);
    expect(p.z).toBeGreaterThan(5);
  });
  it('stops at a thin rail even with a long frame, then slides out through its opening', () => {
    const p = { x: -6, z: 3.6 },
      free = groundFor('builders-yard');
    steer(p, 0, 2, free);
    expect(p.z).toBeLessThan(4.11);
    steer(p, 2.5, 2, free);
    steer(p, 0, 2, free);
    expect(p.z).toBeGreaterThan(5);
  });
});
