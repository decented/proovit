import * as T from 'three';
import type { Action } from '../contract';
import { box, cylinder, group, ring, sphere } from './scenery';
import { mergeSculpts, type Placed, type SculptData } from '@world/sculpt';
import oak from '@world/sculpt/data/treeOak.json';
import birch from '@world/sculpt/data/treeBirch.json';
import pine from '@world/sculpt/data/treePine.json';
import bush from '@world/sculpt/data/bush.json';
import bluebells from '@world/sculpt/data/bluebells.json';
import grass from '@world/sculpt/data/grassTuft.json';
import stones from '@world/sculpt/data/stones.json';
import mushrooms from '@world/sculpt/data/mushrooms.json';

export const ink = {
  leaf: '#789b55',
  moss: '#5b8050',
  warm: '#d7b27a',
  wood: '#b98a5a',
  bark: '#71523e',
  cream: '#f7e8c5',
  chalk: '#f7efd0',
  mud: '#a88765',
  slate: '#71888a',
  red: '#b65c45',
  blue: '#5c91a7',
  gold: '#e8b65b',
  green: '#49846a',
  dark: '#3e5748',
};
export function pick<T>(round: number, level: number, tiers: readonly (readonly T[])[]) {
  const v = tiers[Math.max(0, Math.min(tiers.length - 1, level - 1))]!;
  return v[Math.max(0, round) % v.length]!;
}
export function integer(n: number | undefined, fallback = 0) {
  return Number.isSafeInteger(n) ? n! : fallback;
}
export function ease(t: number) {
  const p = T.MathUtils.clamp(t, 0, 1);
  return p * p * (3 - 2 * p);
}
export function act(
  id: string,
  label: string,
  run: () => void,
  object?: T.Group,
  pin = false,
  disabled = false,
  selected?: boolean,
  pinHeight = 0.4,
): Action {
  return { id, label, run, object, pin, instant: true, disabled, selected, pinHeight };
}
export const centred = (i: number, n: number, step: number) => (i - (n - 1) / 2) * step;
export function glade(trail?: { width: number; depth: number; z: number }) {
  const scene = new T.Group();
  const geometry = new T.PlaneGeometry(76, 76, 48, 48);
  const vertices = geometry.getAttribute('position'),
    colours: number[] = [];
  const moss = new T.Color('#789b61'),
    light = new T.Color('#a0b97c');
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i),
      y = vertices.getY(i);
    const tone = 0.53 + 0.22 * Math.sin(x * 0.63 + y * 0.43) + 0.2 * Math.sin(y * 0.49 - x * 0.36);
    const c = moss.clone().lerp(light, T.MathUtils.clamp(tone, 0, 1));
    colours.push(c.r, c.g, c.b);
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  const ground = new T.Mesh(geometry, new T.MeshLambertMaterial({ vertexColors: true }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.035;
  ground.receiveShadow = true;
  scene.add(ground);
  // Keep the working surface clear and use the original farm trees at its edges.
  const flora: Placed[] = [];
  const transform = new T.Object3D();
  function plant(data: SculptData, x: number, z: number, scale: number, angle: number) {
    transform.position.set(x, 0, z);
    transform.rotation.set(0, angle, 0);
    transform.scale.setScalar(scale);
    transform.updateMatrix();
    flora.push({ data, at: transform.matrix.clone(), options: { detail: 'lite' } });
  }
  if (trail) {
    // A small clearing in the woods. Keep tall plants behind the work and
    // low ferns, flowers and leaf litter beside it, away from the tap targets.
    const { width, depth, z } = trail;
    const back = z - depth / 2;
    const side = width / 2;
    for (let i = 0; i < 9; i++) {
      const x = centred(i, 9, 1.72);
      plant([birch, oak, pine][i % 3]!, x, back - 2.35 - 0.32 * (i % 3), 0.95 + 0.13 * (i % 4), i * 2.1);
      plant([oak, pine, birch][i % 3]!, x + 0.68, back - 4.65, 1.23 + 0.1 * (i % 3), i * 1.7);
    }
    // Leave the back approach at the right and the front approach at the left open.
    for (let i = 0; i < 7; i++) {
      const x = -side - .15 + i * (side * 1.25 / 6);
      plant(bush, x, back - 1.15 - 0.22 * (i % 2), 0.56 + .1 * (i % 3), i * 1.9);
      plant(i % 3 ? bluebells : grass, x + .24, back - .68, .8 + .13 * (i % 3), i * .7);
    }
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const x = sign * (side + .96 + .22 * (i % 3));
        const rowZ = back - .15 + i * (depth + 1.3) / 4;
        plant(i % 2 ? bluebells : grass, x, rowZ, 1.06 + .13 * (i % 3), i * 1.7);
        plant(i % 3 ? bush : mushrooms, x + sign * .38, rowZ + .23, i % 3 ? .45 : 1.38, i * 2.1);
        if (i % 2 === 0) plant(stones, x - sign * .15, rowZ + .36, .64, i);
      }
      plant(sign < 0 ? birch : oak, sign * (side + .86), back - 1.6, .9, sign * 2.3);
    }
    for (let i = 0; i < 5; i++) {
      const x = .5 + .45 * i;
      const front = z + depth / 2 + 2.25 + .4 * (i % 2);
      plant(i % 2 ? grass : bluebells, x, front, .88 + .1 * (i % 3), i);
      if (i % 2 === 0) plant(bush, x + .23, front + .26, .5, i * 1.5);
    }
  } else {
    for (let i = 0; i < 12; i++)
      plant(
        [oak, birch, pine][i % 3]!,
        centred(i, 12, 1.67),
        -5.8 - 0.7 * (i % 3),
        0.8 + 0.12 * (i % 4),
        i * 2.1,
      );
    for (const side of [-1, 1])
      for (let i = 0; i < 7; i++) {
        const x = side * (5.11 + 0.65 * (i % 3)),
          z = -4.25 + i * 1.8;
        plant(i % 3 ? oak : birch, x, z, 0.8 + 0.1 * (i % 4), i * 1.4);
        plant(bush, side * 4.5, z, 0.48 + 0.06 * (i % 3), i * 2.1);
        plant(i % 2 ? grass : bluebells, side * 4.27, z + 0.4, 0.79, i * 1.7);
      }
    for (let i = 0; i < 9; i++) {
      plant(bush, centred(i, 9, 1.1), -4.62, 0.53 + 0.1 * (i % 3), i * 0.97);
      plant(i % 2 ? grass : bluebells, centred(i, 9, 1.1) + 0.4, -4.22, 0.72, i * 0.8);
    }
  }
  const merged = mergeSculpts(flora);
  merged.material = new T.MeshLambertMaterial({ vertexColors: true });
  if (trail) merged.receiveShadow = true;
  scene.add(merged);
  return scene;
}

// Shallow, irregular woodland soil. The individual measuring squares are pressed
// into this continuous trail, leaving the grid visible without a raised board.
export function trailSoil(scene: T.Group, width: number, depth: number, z: number) {
  const outline = new T.Shape();
  const corner = 0.22;
  const sides = [
    [[-width / 2 + corner, -depth / 2], [width / 2 - corner, -depth / 2]],
    [[width / 2, -depth / 2 + corner], [width / 2, depth / 2 - corner]],
    [[width / 2 - corner, depth / 2], [-width / 2 + corner, depth / 2]],
    [[-width / 2, depth / 2 - corner], [-width / 2, -depth / 2 + corner]],
  ] as const;
  sides.forEach(([a, b], side) => {
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const ripple = .045 * Math.sin(side * 13 + i * 1.8);
      const x = T.MathUtils.lerp(a[0], b[0], t) + (side % 2 ? ripple : 0);
      const y = T.MathUtils.lerp(a[1], b[1], t) + (side % 2 ? 0 : ripple);
      if (side === 0 && i === 0) outline.moveTo(x, y);
      else outline.lineTo(x, y);
    }
  });
  outline.closePath();
  const mud = new T.Mesh(new T.ShapeGeometry(outline), new T.MeshLambertMaterial({ color: '#8d7251' }));
  mud.rotation.x = -Math.PI / 2;
  mud.position.set(0, .029, z);
  mud.receiveShadow = true;
  scene.add(mud);

  // The work site lies on an ordinary winding path that continues into the forest.
  const approach = (points: readonly (readonly [number, number])[]) => {
    const curve = new T.CatmullRomCurve3(points.map(([x, pz]) => new T.Vector3(x, .012, pz)));
    const positions: number[] = [], colors: number[] = [], indices: number[] = [];
    const edge = new T.Color('#a58f66'), middle = new T.Color('#b9a078');
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const p = curve.getPoint(t), tangent = curve.getTangent(t);
      const half = .59 + .045 * Math.sin(i * .91);
      for (const offset of [-1, 0, 1]) {
        positions.push(p.x + tangent.z * half * offset, p.y, p.z - tangent.x * half * offset);
        const c = offset === 0 ? middle : edge;
        colors.push(c.r, c.g, c.b);
      }
      if (i < 24) {
        const k = i * 3;
        indices.push(k, k + 3, k + 1, k + 1, k + 3, k + 4, k + 1, k + 4, k + 2, k + 2, k + 4, k + 5);
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const path = new T.Mesh(geometry, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
    path.receiveShadow = true;
    scene.add(path);
  };
  approach([[-width * .29, z + depth / 2 - .16], [-width * .29 - .25, z + depth / 2 + .85], [-2.1, z + depth / 2 + 2.5], [-1.35, z + depth / 2 + 5.5]]);
  approach([[width * .34, z - depth / 2 + .13], [width * .34 + .55, z - depth / 2 - .82], [width * .43 + 1.2, z - depth / 2 - 2.05], [width * .3 + 1.5, z - depth / 2 - 5]]);
}
export function board(parent: T.Group, x: number, z: number, w: number, d: number, colour = ink.wood) {
  const g = group(parent, x, 0.09, z);
  box(g, ink.bark, 0, 0.05, 0, w + 0.15, 0.15, d + 0.12);
  box(g, colour, 0, 0.155, 0, w, 0.11, d);
  for (const s of [-1, 1]) box(g, ink.warm, s * (w / 2 - 0.07), 0.225, 0, 0.08, 0.08, d);
  return g;
}
const segments: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abdeg',
  '3': 'abcdg',
  '4': 'bcfg',
  '5': 'acdfg',
  '6': 'acdefg',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
  A: 'abcefg',
  B: 'cdefg',
  C: 'adef',
  D: 'bcdeg',
  E: 'adefg',
  F: 'aefg',
  N: 'ceg',
  S: 'acdfg',
  W: 'bcdef',
  '-': 'g',
};
export function stamp(
  p: T.Group,
  value: number | string,
  x: number,
  y: number,
  z: number,
  size = 0.24,
  colour = ink.cream,
) {
  const g = group(p, x, y, z),
    w = size * 0.62,
    t = size * 0.13,
    chars = String(value);
  chars.split('').forEach((ch, i) => {
    const dx = (i - (chars.length - 1) / 2) * (w + t * 2);
    const bars: [string, number, number, number, number][] = [
      ['a', 0, -size / 2, w, t],
      ['b', w / 2, -size / 4, t, size / 2],
      ['c', w / 2, size / 4, t, size / 2],
      ['d', 0, size / 2, w, t],
      ['e', -w / 2, size / 4, t, size / 2],
      ['f', -w / 2, -size / 4, t, size / 2],
      ['g', 0, 0, w, t],
    ];
    for (const [name, bx, bz, bw, bd] of bars)
      if (segments[ch]?.includes(name)) box(g, colour, dx + bx, 0, bz, bw, 0.012, bd);
  });
  return g;
}
export function tag(
  p: T.Group,
  value: number | string,
  x: number,
  y: number,
  z: number,
  size = 0.24,
  colour = ink.dark,
) {
  box(p, colour, x, y, z, (String(value).length * 0.82 + 0.4) * size, 0.055, size * 1.38);
  return stamp(p, value, x, y + 0.036, z, size);
}
export function cord(
  p: T.Group,
  colour: string,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  y = 0.23,
  width = 0.038,
) {
  const len = Math.hypot(bx - ax, bz - az);
  const b = box(p, colour, (ax + bx) / 2, y, (az + bz) / 2, width, width, len);
  b.rotation.y = Math.atan2(bx - ax, bz - az);
  return b;
}
export function paw(p: T.Group, x: number, y: number, z: number, colour = ink.bark, scale = 1) {
  const g = group(p, x, y, z);
  g.scale.setScalar(scale);
  sphere(g, colour, 0, 0.012, 0.065, 0.13, 0.023, 0.105);
  for (let i = 0; i < 4; i++)
    sphere(g, colour, (i - 1.5) * 0.065, 0.012, -0.045 - Math.abs(i - 1.5) * 0.018, 0.038, 0.021, 0.043);
  return g;
}
export function knob(p: T.Group, x: number, z: number, more: boolean) {
  const g = group(p, x, 0.12, z);
  cylinder(g, ink.bark, 0, 0.07, 0, 0.34, 0.37, 0.14, 16);
  cylinder(g, more ? ink.green : ink.red, 0, 0.2, 0, 0.29, 0.31, 0.16, 16);
  box(g, ink.cream, 0, 0.291, 0, 0.29, 0.028, 0.068);
  if (more) box(g, ink.cream, 0, 0.291, 0, 0.068, 0.028, 0.29);
  return g;
}
export function compass(p: T.Group, x: number, z: number) {
  const g = group(p, x, 0.12, z);
  cylinder(g, ink.bark, 0, 0.05, 0, 0.38, 0.42, 0.12, 24);
  cylinder(g, ink.cream, 0, 0.13, 0, 0.34, 0.34, 0.045, 24);
  const needle = box(g, ink.red, 0, 0.17, -0.1, 0.09, 0.03, 0.23);
  needle.rotation.y = 0;
  box(g, ink.slate, 0, 0.17, 0.09, 0.09, 0.03, 0.2);
  stamp(g, 'N', 0, 0.18, -0.26, 0.095, ink.dark);
  return g;
}
export function hide(p: T.Group, x: number, z: number, scale = 1) {
  const g = group(p, x, 0, z);
  g.scale.setScalar(scale);
  box(g, ink.bark, 0, 0.13, 0, 1.53, 0.24, 1.1);
  for (const a of [-0.65, 0.65])
    for (const b of [-0.47, 0.47]) box(g, ink.bark, a, 0.76, b, 0.12, 1.17, 0.12);
  for (let i = 0; i < 7; i++)
    box(g, i % 2 ? ink.wood : '#c09565', 0, 0.3 + i * 0.145, -0.48, 1.4, 0.13, 0.07);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) box(g, ink.wood, side * 0.69, 0.36 + i * 0.17, 0, 0.07, 0.15, 1.02);
    box(g, ink.moss, side * 0.4, 1.48, 0, 1.0, 0.11, 1.26).rotation.z = -side * 0.31;
  }
  box(g, ink.warm, 0, 0.48, 0.5, 1.37, 0.09, 0.31);
  return g;
}
export function log(p: T.Group, x: number, z: number, scale = 1) {
  const g = group(p, x, 0.1, z);
  g.scale.setScalar(scale);
  cylinder(g, ink.bark, 0, 0.35, 0, 0.27, 0.31, 0.98, 12).rotation.z = Math.PI / 2;
  cylinder(g, ink.warm, 0.5, 0.35, 0, 0.24, 0.24, 0.035, 18).rotation.z = Math.PI / 2;
  const r = ring(g, ink.bark, 0.52, 0.35, 0, 0.14, 0.018);
  r.rotation.y = Math.PI / 2;
  for (const d of [-0.34, 0.2]) box(g, ink.moss, d, 0.54, 0.06, 0.18, 0.1, 0.33);
  return g;
}
