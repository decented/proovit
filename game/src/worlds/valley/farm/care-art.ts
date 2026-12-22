import * as T from 'three';
import { buildAnimal } from '@world/models/animals';
import type { AnimalMode } from '@world/sculpt/motion';
import { mergeSculpts, type Placed, type SculptData } from '@world/sculpt';
import oak from '@world/sculpt/data/treeOak.json';
import birch from '@world/sculpt/data/treeBirch.json';
import bush from '@world/sculpt/data/bush.json';
import daisies from '@world/sculpt/data/daisies.json';
import type { Action } from '../contract';
import { box, cylinder, group, cream, wood, darkWood, brass, teal, navy, red, stone } from '../bay/scenery';
import { metres, plaque, rod, wagon, seedPot } from '../bay/glasshouse/measure-art';
export {
  box,
  cylinder,
  group,
  cream,
  wood,
  darkWood,
  brass,
  teal,
  navy,
  red,
  stone,
  metres,
  plaque,
  rod,
  wagon,
  seedPot,
};
export const wheat = '#dbb76b',
  soil = '#93694a',
  leaf = '#6da256',
  water = '#71b9cb',
  enamel = '#86b7b8',
  copper = '#bb8054';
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
export function farmScene(name: string) {
  const scene = new T.Group();
  scene.name = name;
  box(scene, '#8fb574', 0, -0.14, 0, 80, 0.26, 80);
  box(scene, '#c9b48b', 0, 0.014, 0, 9.6, 0.055, 8.45);
  for (let i = 0; i < 90; i++) {
    const x = Math.sin(i * 7.13) * 4.55,
      z = Math.sin(i * 5.91) * 3.93;
    box(scene, i % 2 ? '#b9a681' : '#ddc7a2', x, 0.051, z, 0.09 + (i % 3) * 0.04, 0.012, 0.065);
  }
  const plants: Placed[] = [],
    dummy = new T.Object3D();
  function plant(data: SculptData, x: number, z: number, scale: number) {
    dummy.position.set(x, 0, z);
    dummy.rotation.y = x + z;
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    plants.push({ data, at: dummy.matrix.clone(), options: { detail: 'lite' } });
  }
  for (let i = 0; i < 9; i++)
    plant(i % 2 ? oak : birch, centred(i, 9, 1.7), -5.9 - (i % 3) * 0.48, 0.75 + (i % 3) * 0.12);
  for (const side of [-1, 1])
    for (let i = 0; i < 6; i++) {
      plant(i % 2 ? bush : daisies, side * 4.9, -4 + i * 1.65, 0.68 + (i % 3) * 0.11);
    }
  const trees = mergeSculpts(plants);
  trees.material = new T.MeshLambertMaterial({ vertexColors: true });
  scene.add(trees);
  // A low rear fence frames the demonstration area; the camera side stays open to hands and bowls.
  for (let i = 0; i < 9; i++) {
    const x = centred(i, 9, 1.07);
    cylinder(scene, darkWood, x, 0.47, -4.05, 0.075, 0.94);
    cylinder(scene, cream, x, 0.97, -4.05, 0.1, 0.08);
    if (i < 8) for (const y of [0.35, 0.72]) box(scene, wood, x + 0.535, y, -4.05, 1.02, 0.085, 0.07);
  }
  return scene;
}
export function animal(p: T.Group, id: string, variant: number, x: number, z: number, scale = 1) {
  const rig = buildAnimal(id, variant);
  const mesh = rig.sculpt.mesh;
  mesh.geometry = mesh.geometry.clone();
  mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => m.clone()) : mesh.material.clone();
  mesh.geometry.addEventListener('dispose', () => mesh.skeleton.dispose());
  delete mesh.userData.sculpt;
  rig.root.position.set(x, 0, z);
  rig.root.scale.setScalar(scale);
  p.add(rig.root);
  let prior = 0;
  return {
    rig,
    root: rig.root,
    pose(t: number, mode: AnimalMode = 'idle', speed = 1) {
      rig.motion.update(Math.max(0, Math.min(0.1, t - prior)), mode, false, speed);
      prior = t;
    },
  };
}
export function tray(p: T.Object3D, x: number, z: number, w: number, d: number, colour = wood) {
  const g = group(p, x, 0.1, z);
  box(g, darkWood, 0, 0.06, 0, w + 0.08, 0.13, d + 0.08);
  box(g, colour, 0, 0.15, 0, w, 0.1, d);
  for (const s of [-1, 1]) box(g, darkWood, s * (w / 2 - 0.04), 0.23, 0, 0.08, 0.14, d);
  return g;
}
export function bowl(p: T.Object3D, x: number, y: number, z: number, colour = enamel, r = 0.38) {
  const g = group(p, x, y, z);
  cylinder(g, colour, 0, 0.11, 0, r, 0.22, r * 0.7, 24);
  cylinder(g, navy, 0, 0.23, 0, r * 0.84, 0.028, r * 0.84, 24);
  cylinder(g, cream, 0, 0.245, 0, r, 0.026, r, 24);
  return g;
}
export function grain(p: T.Object3D, x: number, y: number, z: number, size = 0.075) {
  return stone(p, x, y, z, size, wheat);
}
export function carrot(p: T.Object3D, x: number, y: number, z: number) {
  const g = group(p, x, y, z);
  cylinder(g, '#d77e3e', 0, 0.07, 0, 0.09, 0.14, 0.065, 12);
  cylinder(g, '#f09f5c', 0, 0.147, 0, 0.07, 0.018, 0.07, 12);
  return g;
}
export function knob(p: T.Object3D, x: number, z: number, more: boolean) {
  const g = group(p, x, 0.13, z);
  cylinder(g, darkWood, 0, 0.07, 0, 0.32, 0.14, 0.35, 16);
  cylinder(g, more ? teal : red, 0, 0.2, 0, 0.28, 0.16, 0.31, 16);
  box(g, cream, 0, 0.29, 0, 0.3, 0.024, 0.065);
  if (more) box(g, cream, 0, 0.29, 0, 0.065, 0.024, 0.3);
  return g;
}
export function jug(p: T.Object3D, x: number, z: number, full = true) {
  const g = group(p, x, 0.13, z);
  cylinder(g, enamel, 0, 0.2, 0, 0.24, 0.35, 0.2, 16);
  cylinder(g, full ? water : navy, 0, 0.392, 0, 0.19, 0.035, 0.19, 16);
  rod(g, darkWood, new T.Vector3(-0.2, 0.16, 0), new T.Vector3(-0.34, 0.38, 0), 0.04);
  rod(g, enamel, new T.Vector3(0.18, 0.31, 0), new T.Vector3(0.35, 0.39, 0), 0.065);
  return g;
}
export function glass(p: T.Object3D, x: number, y: number, z: number, w: number, h: number, d: number) {
  const m = new T.Mesh(
    new T.BoxGeometry(w, h, d),
    new T.MeshStandardMaterial({
      color: '#a9dfde',
      transparent: true,
      opacity: 0.21,
      depthWrite: false,
      roughness: 0.24,
    }),
  );
  m.position.set(x, y, z);
  p.add(m);
  return m;
}
