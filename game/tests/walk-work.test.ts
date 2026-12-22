import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { PersonMotion, type PersonBones } from '../src/world/personMotion';
import { groundFor, steer } from '../src/worlds/valley/paths';
import { keeperGait } from '../src/worlds/valley/stage';

function walker() {
  const o = () => new T.Object3D();
  const bones: PersonBones = {
    body: o(), head: o(), armL: o(), armR: o(), foreL: o(), foreR: o(),
    legL: o(), legR: o(), shinL: o(), shinR: o(),
  };
  const motion = new PersonMotion(bones, [], 0.9);
  return { bones, motion };
}

/** Walk in a straight line at a world speed, as the stage does each frame. */
function run(speed: number, scale: number, fps: number, seconds = 1) {
  const w = walker();
  const dt = 1 / fps;
  const pos = { x: 0, z: 0 };
  let pace = 0;
  for (let i = 0; i < Math.round(seconds * fps); i++) {
    const from = { ...pos };
    pos.x += speed * dt;
    pace = keeperGait(w.motion, from, pos, dt, scale, false, pace);
  }
  return { ...w, pos, pace };
}

const legs = (b: PersonBones) => [b.legL.rotation.x, b.legR.rotation.x, b.shinL.rotation.x, b.shinR.rotation.x];
const swing = (b: PersonBones) => Math.abs(b.legL.rotation.x) + Math.abs(b.shinL.rotation.x) + Math.abs(b.shinR.rotation.x);
function same(a: PersonBones, b: PersonBones, digits = 6) {
  legs(a).forEach((v, i) => expect(v).toBeCloseTo(legs(b)[i]!, digits));
}

describe('keeper gait follows ground actually covered', () => {
  it.each([1.2, 2.75, 5.5, 7])('paces by achieved speed %s', (speed) => {
    expect(run(speed, 1, 60).pace).toBeCloseTo(speed, 6);
  });

  it.each([1, 1.46, 1.7])('divides by the drawn scale %s', (scale) => {
    const big = run(5.5 * scale, scale, 60, 0.7);
    expect(big.pace).toBeCloseTo(5.5, 6);
    same(big.bones, run(5.5, 1, 60, 0.7).bones);
  });

  it('gives the same pose at any frame rate', () => {
    same(run(5.5, 1.7, 30, 0.8).bones, run(5.5, 1.7, 120, 0.8).bones);
  });

  it('has a different cadence for a partial stick', () => {
    const slow = run(1.5, 1, 60, 0.7), fast = run(5.5, 1, 60, 0.7);
    expect(Math.abs(slow.bones.legL.rotation.x - fast.bones.legL.rotation.x)).toBeGreaterThan(0.05);
  });

  it.each([
    ['solid scenery', 1, 0],
    ['opposite keys', 0, 0],
  ])('stays idle against %s', (_, dx, dz) => {
    const w = walker();
    const free = groundFor('moon-base');
    const pos = { x: 1.9, z: 0 };
    let pace = 0;
    for (let i = 0; i < 60; i++) {
      const from = { ...pos };
      steer(pos, (dx * 5.5) / 60, (dz * 5.5) / 60, free);
      pace = keeperGait(w.motion, from, pos, 1 / 60, 1.7, false, pace);
    }
    expect(pos).toEqual({ x: 1.9, z: 0 });
    expect(swing(w.bones)).toBeLessThan(1e-6);
  });

  it('walks at the slide speed along a blocked edge', () => {
    const w = walker();
    const free = groundFor('moon-base');
    const pos = { x: 1.9, z: -1 };
    const step = (5.5 * Math.SQRT1_2) / 60;
    let pace = 0;
    for (let i = 0; i < 20; i++) {
      const from = { ...pos };
      steer(pos, step, step, free);
      pace = keeperGait(w.motion, from, pos, 1 / 60, 1, false, pace);
    }
    expect(pos.x).toBe(1.9);
    expect(pace).toBeCloseTo(5.5 * Math.SQRT1_2, 6);
    expect(swing(w.bones)).toBeGreaterThan(0.1);
  });

  it('settles to idle after stopping and can set off again', () => {
    const w = run(5.5, 1, 60);
    let pace = w.pace;
    for (let i = 0; i < 90; i++) pace = keeperGait(w.motion, w.pos, w.pos, 1 / 60, 1, false, pace);
    expect(swing(w.bones)).toBeLessThan(0.01);
    pace = keeperGait(w.motion, w.pos, { x: w.pos.x + 5.5 / 60, z: 0 }, 1 / 60, 1, false, pace);
    expect(pace).toBeGreaterThan(0);
  });

  it('does not twitch on one short frame at a path corner', () => {
    const w = run(7, 1, 60);
    const pace = keeperGait(w.motion, w.pos, { x: w.pos.x + 0.005, z: 0 }, 1 / 60, 1, false, w.pace);
    expect(pace).toBeGreaterThan(5.5);
  });

  it('keeps legs still with reduced motion', () => {
    const w = walker();
    keeperGait(w.motion, { x: 0, z: 0 }, { x: 0.1, z: 0 }, 1 / 60, 1, true, 0);
    expect(swing(w.bones)).toBe(0);
  });

  it('ignores a frame with no time in it', () => {
    const w = walker();
    expect(keeperGait(w.motion, { x: 0, z: 0 }, { x: 1, z: 0 }, 0, 1, false, 0)).toBe(0);
    expect(legs(w.bones).every(Number.isFinite)).toBe(true);
  });
});
