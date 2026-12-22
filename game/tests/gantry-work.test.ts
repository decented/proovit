import { describe, it, expect } from 'vitest';
import { groundFor, clearPath, steer, route, type Passable } from '../src/worlds/valley/paths';

// Solid extent from projects.ts: pad at (-3.66, 1.66), body 0.9 x 0.58,
// screen protruding to local z 0.37.
const solid = { l: -4.11, t: 1.37, r: -3.21, b: 2.03 };
const centre = { x: -3.66, z: 1.66 };
// Room for the keeper and feet, matching the neighbouring lunar footprints.
const margin = 0.28;

const sides = [
  { name: 'east', from: { x: -2, z: 1.66 }, dx: -3, dz: 0 },
  { name: 'west', from: { x: -5.4, z: 1.66 }, dx: 3, dz: 0 },
  { name: 'north', from: { x: -3.66, z: 0 }, dx: 0, dz: 3 },
  { name: 'south', from: { x: -3.66, z: 2.65 }, dx: 0, dz: -3 },
];

const touchesSolid = (x: number, z: number) =>
  x >= solid.l && x <= solid.r && z >= solid.t && z <= solid.b;

function walk(start: { x: number; z: number }, end: { x: number; z: number }, free: Passable) {
  let p = start;
  for (const step of route(p, end, free)) {
    expect(clearPath(p, step, free)).toBe(true);
    p = step;
  }
  return p;
}

describe('Moon Base terminal gantry', () => {
  const free = groundFor('lunar');

  it('blocks the body, screen and keeper clearance', () => {
    for (let i = 0; i <= 20; i++)
      for (let j = 0; j <= 20; j++) {
        const x = solid.l - margin + ((solid.r - solid.l + 2 * margin) * i) / 20;
        const z = solid.t - margin + ((solid.b - solid.t + 2 * margin) * j) / 20;
        expect(free(x, z), `${x},${z}`).toBe(false);
      }
  });

  it('stops the real walk left from (0.54, 1.42)', () => {
    const p = { x: 0.54, z: 1.42 };
    expect(free(p.x, p.z)).toBe(true);
    for (let i = 0; i < 120; i++) {
      steer(p, -0.05, 0, free);
      expect(touchesSolid(p.x, p.z)).toBe(false);
    }
    expect(p.x).toBeGreaterThan(solid.r + margin);
  });

  it('routes around the gantry on that line', () => {
    const end = { x: -5.4, z: 1.42 };
    const p = walk({ x: 0.54, z: 1.42 }, end, free);
    expect(p).toMatchObject(end);
  });

  it.each(sides)('stops a long steering frame from the $name', ({ from, dx, dz }) => {
    const p = { ...from };
    expect(free(p.x, p.z)).toBe(true);
    steer(p, dx, dz, free);
    expect(touchesSolid(p.x, p.z)).toBe(false);
    // Held against the near face, then able to back away.
    expect(Math.hypot(p.x - centre.x, p.z - centre.z)).toBeLessThan(1);
    steer(p, -dx / 6, -dz / 6, free);
    expect(Math.hypot(p.x - from.x, p.z - from.z)).toBeLessThan(
      Math.hypot(from.x - centre.x, from.z - centre.z),
    );
  });

  it.each(sides)('finishes beside the gantry when tapped from the $name', ({ from }) => {
    const p = walk(from, centre, free);
    expect(free(p.x, p.z)).toBe(true);
    expect(Math.hypot(p.x - centre.x, p.z - centre.z)).toBeLessThan(1.1);
  });

  it('keeps the gaps to the habitat and planting bench open', () => {
    for (const z of [0.97, 2.55]) {
      expect(clearPath({ x: -2, z }, { x: -5, z }, free), `z=${z}`).toBe(true);
      const p = { x: -2, z };
      steer(p, -3, 0, free);
      expect(p.x).toBeCloseTo(-5);
    }
  });

  it.each([
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ])('escapes after pushing into corner %i, %i', (sx, sz) => {
    const p = { x: centre.x + sx * 1.2, z: centre.z + sz * 0.75 };
    expect(free(p.x, p.z)).toBe(true);
    steer(p, -sx * 2, -sz * 2, free);
    expect(touchesSolid(p.x, p.z)).toBe(false);
    const q = { ...p };
    steer(q, sx * 0.4, sz * 0.4, free);
    expect(Math.hypot(q.x - p.x, q.z - p.z)).toBeGreaterThan(0.3);
  });

  it('leaves no pocket around the gantry', () => {
    const home = { x: 0.54, z: 1.42 };
    for (let x = -5.5; x <= -2; x += 0.1)
      for (let z = 0; z <= 2.75; z += 0.1) {
        if (!free(x, z)) continue;
        expect(walk({ x, z }, home, free), `${x},${z}`).toMatchObject(home);
      }
  });
});
