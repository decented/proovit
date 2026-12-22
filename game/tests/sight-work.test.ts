import { afterEach, describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { blocksKeeper, keeperScale } from '../src/worlds/valley/stage';

const box = (x: number, y: number, z: number, w: number, h: number, d: number) =>
  new T.Box3().setFromCenterAndSize(new T.Vector3(x, y, z), new T.Vector3(w, h, d));
const at = (x: number, z = 1.42) => new T.Vector3(x, 0, z);

// Follow camera as frameCamera places it. `lag` is how far the eased centre trails the keeper.
function eyes(keeper: T.Vector3, lag = 0): T.Vector3[] {
  return [12.6, 15].flatMap((base) =>
    [0.7, 1, 1.5].map((zoom) => {
      const distance = base * zoom;
      const pitch = Math.min(1.08, 0.32 + zoom * 0.32);
      return new T.Vector3(
        keeper.x + lag,
        0.6 + distance * Math.sin(pitch),
        keeper.z - 1.9 + distance * Math.cos(pitch),
      );
    }),
  );
}
const seen = (b: T.Box3, keeper: T.Vector3, lag = 0) => eyes(keeper, lag).map((eye) => blocksKeeper(b, keeper, eye));
const never = Array<boolean>(6).fill(false);
const always = Array<boolean>(6).fill(true);

// Moon Base terminal: pad (-3.66, 0, 1.66), gantry raised 0.66.
const terminal = {
  body: box(-3.66, 0.66, 1.66, 0.9, 1.31, 0.58),
  screen: box(-3.66, 0.85, 1.99, 0.78, 0.48, 0.08),
  button: box(-3.44, 0.44, 1.97, 0.14, 0.13, 0.1),
};

describe('Moon keeper scale', () => {
  it.each([320, 390, 479])('enlarges the keeper in portrait follow at width %s', (width) => {
    expect(keeperScale(false, true, true, width, 844)).toBe(1.9);
  });

  it.each([
    ['at 480', true, 480, 844],
    ['in landscape', true, 440, 320],
    ['in other places', false, 390, 844],
  ])('keeps the usual follow size %s', (_, moon, width, height) => {
    expect(keeperScale(false, true, moon, width, height)).toBe(1.7);
  });

  it('leaves wide and focused views alone', () => {
    expect(keeperScale(false, false, true, 390, 844)).toBe(1.46);
    expect(keeperScale(true, false, true, 390, 844)).toBe(1);
    expect(keeperScale(true, true, true, 390, 844)).toBe(1);
  });
});

describe('boot sightline', () => {
  const feet = new T.Vector3(0, 0, 0);
  // Portrait follow camera at default zoom, keeper centred.
  const eye = new T.Vector3(0, 9.56, 10.13);
  const roof = box(0, 1.775, 2, 2, 0.35, 0.2);

  it('sees a roof over the boots only when asked to', () => {
    expect(blocksKeeper(roof, feet, eye)).toBe(false);
    expect(blocksKeeper(roof, feet, eye, true)).toBe(true);
  });

  it('keeps a little clearance below the feet', () => {
    expect(blocksKeeper(box(0, 1.725, 2, 2, 0.25, 0.02), feet, eye, true)).toBe(true);
  });

  it.each([
    ['path', box(0, 0, 1, 2, 0.1, 2)],
    ['low pad', box(0, 0.02, 1, 2, 0.2, 2)],
    ['whole landscape', box(0, 1, 2, 20, 2, 20)],
    ['roof behind the keeper', box(0, 1.775, -2, 2, 0.35, 0.2)],
    ['roof off to one side', box(3, 1.775, 2, 2, 0.35, 0.2)],
  ])('leaves a %s solid', (_, bounds) => {
    expect(blocksKeeper(bounds, feet, eye, true)).toBe(false);
  });

  it('still fades a wall across the torso', () => {
    expect(blocksKeeper(box(0, 1.2, 2, 2, 2.4, 0.2), feet, eye, true)).toBe(true);
  });
});

describe('keeper sightline', () => {
  it.each([-2.86, -2.88, -2.9])('keeps the terminal solid with the keeper at rest at x %s', (x) => {
    for (const part of Object.values(terminal)) expect(seen(part, at(x))).toEqual(never);
  });

  it('keeps the terminal solid on the walk up to it', () => {
    for (let x = 0.54; x >= -2.9; x -= 0.05)
      for (const lag of [0, 0.4, 0.8]) expect(seen(terminal.body, at(x), lag)).toEqual(never);
  });

  it('fades the terminal when the keeper is behind it', () => {
    for (const x of [-3.9, -3.66, -3.4]) expect(seen(terminal.body, at(x, 0.9))).toEqual(always);
  });

  it.each([
    ['wall', box(0, 1.2, 3, 2, 2.4, 0.2)],
    ['thin trunk', box(0, 1.2, 2.5, 0.12, 2.4, 0.12)],
    ['tree canopy', box(0, 2.6, 3.5, 1.6, 1.4, 1.6)],
    ['post over one side of the torso', box(0.3, 1.2, 2.2, 0.3, 2.4, 0.2)],
    ['low crate close in front', box(0, 0.5, 2, 0.8, 1, 0.4)],
  ])('fades a %s in front of the keeper', (_, blocker) => {
    expect(seen(blocker, at(0))).toEqual(always);
  });

  it('fades a wall all the time the keeper walks behind it', () => {
    const wall = box(0, 1.2, 3, 3, 2.4, 0.2);
    for (let x = -1.2; x <= 1.2; x += 0.05)
      for (const lag of [-0.8, 0, 0.8]) expect(seen(wall, at(x), lag)).toEqual(always);
  });

  it('follows the oblique line to a lagging camera', () => {
    // Off to one side of the keeper, but across the view while the camera trails.
    const post = box(1.1, 2.5, 4.4, 0.3, 5, 0.3);
    const eye = new T.Vector3(3, 8, 9.6);
    expect(blocksKeeper(post, at(0), eye)).toBe(true);
    expect(blocksKeeper(post, at(0), new T.Vector3(0, 8, 9.6))).toBe(false);
  });

  describe('broad phase', () => {
    afterEach(() => vi.restoreAllMocks());
    const rays = () => vi.spyOn(T.Ray.prototype, 'intersectBox');

    it.each([
      ['off to the right', box(3, 1.2, 3, 1, 2.4, 1)],
      ['off to the left', box(-3, 1.2, 3, 1, 2.4, 1)],
      ['flat on the floor', box(0, 0.05, 3, 2, 0.1, 2)],
      ['high overhead', box(0, 12, 2.5, 1, 1, 1)],
      ['beyond the camera', box(0, 9, 30, 2, 18, 1)],
      ['behind the keeper', box(0, 1.2, 0.5, 2, 2.4, 0.2)],
    ])('casts no rays at a box %s', (_, other) => {
      const cast = rays();
      for (const lag of [-0.8, 0, 0.8]) expect(seen(other, at(0), lag)).toEqual(never);
      expect(cast).not.toHaveBeenCalled();
    });

    it('still casts rays at a blocker', () => {
      const cast = rays();
      expect(seen(box(0, 1.2, 3, 2, 2.4, 0.2), at(0))).toEqual(always);
      expect(cast).toHaveBeenCalled();
    });

    it.each([
      ['level with the keeper', new T.Vector3(3, 8, 1.42)],
      ['on a torso sample', new T.Vector3(0, 0.48, 1.42)],
      ['behind the keeper', new T.Vector3(0, 8, -6)],
      ['not a number', new T.Vector3(Number.NaN, 8, 9)],
      ['infinitely far', new T.Vector3(0, Infinity, 9)],
    ])('ignores an eye %s', (_, eye) => {
      const cast = rays();
      expect(blocksKeeper(box(0, 1.2, 1.7, 2, 2.4, 0.8), at(0), eye)).toBe(false);
      expect(cast).not.toHaveBeenCalled();
    });

    it('gives the same answer as sampling every box, including oblique passes', () => {
      let seed = 1;
      const between = (a: number, b: number) => a + ((seed = (seed * 48271) % 2147483647) / 2147483647) * (b - a);
      const sampled = (b: T.Box3, keeper: T.Vector3, eye: T.Vector3) => {
        if (b.max.z < keeper.z + 0.15) return false;
        for (const x of [-0.22, -0.11, 0, 0.11, 0.22])
          for (let row = 0; row < 9; row++) {
            const origin = new T.Vector3(x, 0.48 + row * 0.23, 0).add(keeper);
            const line = eye.clone().sub(origin);
            const hit = new T.Ray(origin, line.clone().normalize()).intersectBox(b, new T.Vector3());
            if (hit && hit.distanceTo(origin) <= line.length()) return true;
          }
        return false;
      };
      let hits = 0;
      for (let i = 0; i < 20000; i++) {
        const keeper = new T.Vector3(between(-4, 4), between(0, 0.7), between(-1, 3));
        const eye = new T.Vector3(between(-5, 5), between(-1, 16), between(1, 16)).add(keeper);
        // Centre boxes near a point on the sight line so that many are close calls.
        const c = keeper.clone().setY(keeper.y + 1.4).lerp(eye, between(0, 1.1));
        const b = box(c.x + between(-2, 2), c.y + between(-2, 2), c.z + between(-1, 1), between(0.05, 3), between(0.05, 3), between(0.05, 3));
        const expected = sampled(b, keeper, eye);
        if (expected) hits++;
        expect(blocksKeeper(b, keeper, eye), `case ${i}`).toBe(expected);
      }
      expect(hits).toBeGreaterThan(2000);
      expect(hits).toBeLessThan(18000);
    });
  });

  it('leaves things behind, beside and huge terrain alone', () => {
    expect(seen(box(0, 1.2, 0.5, 2, 2.4, 0.2), at(0))).toEqual(never);
    expect(seen(box(1.2, 1.2, 2.5, 0.5, 2.4, 0.5), at(0))).toEqual(never);
    expect(seen(box(0, 1.2, 3, 13, 2.4, 0.2), at(0))).toEqual(never);
  });
});
