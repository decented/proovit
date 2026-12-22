import * as T from 'three';
import { buildVisitor } from '@world/models/characters';
import type { PersonMode } from '@world/personMotion';
import type { Action } from '../contract';
import { box, cylinder, group, stone, cream, wood, darkWood, brass, teal, navy, red } from '../bay/scenery';
import { metres, plaque, rod, wagon } from '../bay/glasshouse/measure-art';
export { box, cylinder, group, cream, wood, darkWood, brass, teal, navy, red, metres, plaque, rod, wagon };
export const gold = '#e7ba64',
  sage = '#8aa66d',
  linen = '#f6dfb0',
  coral = '#cb7258',
  brick = '#b77b60',
  blue = '#6096a2';
export function choose<T>(r: number, l: number, tiers: readonly (readonly T[])[]) {
  const tier = tiers[Math.max(0, Math.min(tiers.length - 1, l - 1))]!;
  return tier[Math.max(0, r) % tier.length]!;
}
export function int(n: number | undefined, def = 0) {
  return Number.isSafeInteger(n) ? n! : def;
}
export const centred = (i: number, n: number, s: number) => (i - (n - 1) / 2) * s;
export function ease(t: number) {
  const u = T.MathUtils.clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
}
export function action(
  id: string,
  label: string,
  object: T.Group,
  run: () => void,
  pin = false,
  disabled = false,
  selected?: boolean,
  pinHeight = 0.38,
): Action {
  return { id, label, object, run, pin, instant: true, disabled, selected, pinHeight };
}
function house(parent: T.Group, x: number, z: number, colour: string) {
  const g = group(parent, x, 0, z);
  box(g, '#afac96', 0, 0.15, 0, 2.8, 0.3, 1.9);
  box(g, colour, 0, 1.22, 0, 2.66, 2.02, 1.79);
  for (const s of [-1, 1]) {
    const roof = box(g, brick, s * 0.72, 2.4, 0, 1.68, 0.17, 2.18);
    roof.rotation.z = -s * 0.37;
    box(g, cream, s * 0.85, 1.35, 0.93, 0.64, 0.7, 0.1);
    box(g, navy, s * 0.85, 1.35, 0.99, 0.51, 0.55, 0.06);
    box(g, cream, s * 0.85, 1.35, 1.04, 0.045, 0.55, 0.035);
    box(g, cream, s * 0.85, 1.35, 1.045, 0.5, 0.04, 0.035);
    box(g, wood, s * 0.85, 0.89, 0.98, 0.67, 0.12, 0.23);
  }
  box(g, darkWood, 0, 0.82, 0.94, 0.65, 1.4, 0.09);
  box(g, teal, 0, 0.82, 1.0, 0.54, 1.26, 0.055);
  cylinder(g, brass, 0.19, 0.86, 1.04, 0.047, 0.07).rotation.x = Math.PI / 2;
}
export function marketSquare(name: string) {
  const scene = new T.Group();
  scene.name = name;
  box(scene, '#91b37c', 0, -0.14, 0, 80, 0.26, 80);
  box(scene, '#cbbda5', 0, 0.02, 0, 11.0, 0.085, 10.2);
  for (let r = -7; r <= 7; r++)
    for (let c = -8; c <= 8; c++) {
      if ((r + c) % 3 === 0)
        box(
          scene,
          (r + c) % 2 ? '#b7ad98' : '#d3c6ad',
          c * 0.65 + (r % 2) * 0.32,
          0.071,
          r * 0.63,
          0.6,
          0.018,
          0.55,
        );
    }
  for (let i = 0; i < 3; i++) house(scene, (i - 1) * 3.15, -4.95, [cream, '#dec9ab', '#d9d5ad'][i]!);
  // Two stalls frame the square, clear of the working benches.
  for (const sign of [-1, 1]) {
    const stall = group(scene, sign * 4.57, 0, -0.48);
    box(stall, wood, 0, 0.64, 0, 1.15, 0.16, 2.0);
    for (const side of [-1, 1]) box(stall, darkWood, 0, 0.34, side * 0.79, 0.13, 0.68, 0.13);
    for (const side of [-1, 1]) box(stall, darkWood, -sign * 0.45, 1.35, side * 0.85, 0.1, 2.52, 0.1);
    for (let i = 0; i < 5; i++) {
      const awning = box(
        stall,
        i % 2 ? cream : sign < 0 ? teal : coral,
        0,
        2.45,
        centred(i, 5, 0.43),
        1.52,
        0.09,
        0.43,
      );
      awning.rotation.z = sign * 0.12;
    }
    for (const z of [-0.6, 0.6]) {
      box(stall, darkWood, 0, 0.81, z, 0.85, 0.19, 0.59);
      for (let j = 0; j < 3; j++) stone(stall, (j - 1) * 0.24, 0.94, z, 0.11, j % 2 ? gold : sage);
    }
  }
  return scene;
}
export function neighbour(p: T.Group, seed: number, x: number, z: number, scale = 0.77) {
  const rig = buildVisitor(seed, false);
  rig.root.position.set(x, 0, z);
  rig.root.scale.multiplyScalar(scale);
  rig.root.traverse((o) => {
    if (o instanceof T.Mesh) {
      o.geometry = o.geometry.clone();
      o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
      if (o instanceof T.SkinnedMesh) o.geometry.addEventListener('dispose', () => o.skeleton.dispose());
      delete o.userData.sculpt;
    }
  });
  p.add(rig.root);
  let prior = 0;
  return {
    rig,
    root: rig.root,
    gesture(t: number, mode: PersonMode = 'idle', speed = 1) {
      const dt = Math.max(0, Math.min(0.1, t - prior));
      prior = t;
      rig.motion.update(dt, mode, false, speed);
    },
  };
}
export function worktable(
  p: T.Object3D,
  x: number,
  z: number,
  w: number,
  d: number,
  height = 0.72,
  colour = wood,
) {
  const g = group(p, x, 0.08, z);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      box(g, darkWood, sx * (w / 2 - 0.1), height / 2, sz * (d / 2 - 0.1), 0.13, height, 0.13);
  box(g, colour, 0, height, 0, w, 0.14, d);
  box(g, linen, 0, height + 0.08, 0, w * 0.82, 0.036, d * 0.72);
  return g;
}
export function chair(p: T.Object3D, x: number, z: number, colour = teal, rotation = 0) {
  const g = group(p, x, 0.1, z);
  g.rotation.y = rotation;
  for (const a of [-1, 1])
    for (const b of [-1, 1]) box(g, darkWood, a * 0.17, 0.21, b * 0.17, 0.07, 0.42, 0.07);
  box(g, colour, 0, 0.47, 0, 0.44, 0.11, 0.44);
  for (const a of [-1, 1]) box(g, darkWood, a * 0.17, 0.7, -0.19, 0.07, 0.44, 0.07);
  box(g, colour, 0, 0.83, -0.19, 0.43, 0.16, 0.08);
  return g;
}
export function knob(p: T.Object3D, x: number, z: number, more: boolean) {
  const g = group(p, x, 0.13, z);
  cylinder(g, darkWood, 0, 0.08, 0, 0.31, 0.16, 0.34, 16);
  cylinder(g, more ? teal : red, 0, 0.21, 0, 0.28, 0.15, 0.3, 16);
  box(g, cream, 0, 0.292, 0, 0.3, 0.024, 0.065);
  if (more) box(g, cream, 0, 0.292, 0, 0.065, 0.024, 0.3);
  return g;
}
export function plate(p: T.Object3D, x: number, y: number, z: number, colour = cream, r = 0.29) {
  const g = group(p, x, y, z);
  cylinder(g, colour, 0, 0.035, 0, r, 0.07, r * 0.88, 24);
  cylinder(g, linen, 0, 0.073, 0, r * 0.78, 0.02, r * 0.78, 24);
  return g;
}
export function bowl(p: T.Object3D, x: number, y: number, z: number, colour = wood, r = 0.4) {
  const g = group(p, x, y, z);
  cylinder(g, colour, 0, 0.1, 0, r, 0.2, r * 0.67, 24);
  cylinder(g, darkWood, 0, 0.206, 0, r * 0.85, 0.025, r * 0.85, 24);
  cylinder(g, linen, 0, 0.224, 0, r, 0.025, r, 24);
  return g;
}
export function apple(p: T.Object3D, x: number, y: number, z: number, colour = coral) {
  const g = group(p, x, y, z);
  const fruit = new T.Mesh(
    new T.SphereGeometry(0.112, 12, 8),
    new T.MeshStandardMaterial({ color: colour, roughness: 0.9 }),
  );
  fruit.scale.set(1, 0.87, 1);
  fruit.position.y = 0.1;
  g.add(fruit);
  cylinder(g, darkWood, 0, 0.212, 0, 0.014, 0.074, undefined, 8);
  const leaf = box(g, sage, 0.055, 0.232, 0, 0.11, 0.025, 0.055);
  leaf.rotation.z = 0.4;
  return g;
}
export function bean(p: T.Object3D, x: number, y: number, z: number, colour = '#805d35') {
  const g = group(p, x, y, z);
  const seed = new T.Mesh(
    new T.SphereGeometry(0.084, 10, 7),
    new T.MeshStandardMaterial({ color: colour, roughness: 0.9 }),
  );
  seed.scale.set(0.76, 0.55, 1.25);
  seed.position.y = 0.05;
  seed.rotation.y = x + z;
  g.add(seed);
  return g;
}
export function vine(p: T.Object3D, x: number, y: number, z: number, size = 0.65) {
  const g = group(p, x, y, z);
  cylinder(g, '#5c8d52', 0, size * 0.5, 0, 0.025, size, undefined, 10);
  for (let i = 0; i < 4; i++) {
    const leaf = new T.Mesh(
      new T.SphereGeometry(0.13, 10, 7),
      new T.MeshStandardMaterial({ color: i % 2 ? '#79ad59' : '#568b52' }),
    );
    leaf.position.set((i % 2 ? 1 : -1) * 0.09, 0.14 + i * size * 0.19, 0);
    leaf.scale.set(1, 0.38, 0.65);
    leaf.rotation.z = (i % 2 ? 1 : -1) * 0.45;
    g.add(leaf);
  }
  return g;
}
export function coin(p: T.Object3D, x: number, y: number, z: number, value: number) {
  const g = group(p, x, y, z);
  const r = 0.15 + Math.min(50, value) * 0.0025,
    colour = value <= 2 ? '#be7951' : value === 5 || value === 10 ? '#c8cdd1' : brass;
  cylinder(g, colour, 0, 0.03, 0, r, 0.06, r, 20);
  cylinder(g, value <= 2 ? '#d5a17f' : '#e4d9b2', 0, 0.065, 0, r * 0.82, 0.014, r * 0.82, 20);
  metres(g, value, 0, 0.078, 0, r * 0.88, navy);
  return g;
}
