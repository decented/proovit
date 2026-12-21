import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeSculpts, type Placed, type SculptData } from '@world/sculpt';
import oak from '@world/sculpt/data/treeOak.json';
import birch from '@world/sculpt/data/treeBirch.json';
import pine from '@world/sculpt/data/treePine.json';
import bush from '@world/sculpt/data/bush.json';
import bluebells from '@world/sculpt/data/bluebells.json';
import buttercups from '@world/sculpt/data/buttercups.json';
import daisies from '@world/sculpt/data/daisies.json';
import type { Place } from '../valley/contract';
import { fox, bird, frog, nestStand } from '../valley/wood/scenery';

export const landmarks: Record<Place, [number, number]> = {
  'builders-yard': [-22, 16],
  wildwood: [-3, -25],
  'power-planet': [22, -19],
  'moon-base': [33, 22],
};

// Preserve the grown-in foliage framing each site, whilst clearing its working ground.
export function inLandmark(x: number, z: number, margin = 0): boolean {
  return Object.values(landmarks).some(
    ([cx, cz]) => Math.abs(x - cx) < 6.1 + margin && Math.abs(z - cz) < 5.2 + margin,
  );
}
type Motion = (seconds: number) => void;
const mat = (colour: string) => new T.MeshStandardMaterial({ color: colour, roughness: 0.83 });
function group(root: T.Object3D, x = 0, z = 0): T.Group {
  const g = new T.Group();
  g.position.set(x, 0, z);
  root.add(g);
  return g;
}
function mesh(root: T.Object3D, geometry: T.BufferGeometry, colour: string, x: number, y: number, z: number) {
  const m = new T.Mesh(geometry, mat(colour));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  root.add(m);
  return m;
}
function box(root: T.Object3D, c: string, x: number, y: number, z: number, w: number, h: number, d: number) {
  return mesh(root, new T.BoxGeometry(w, h, d), c, x, y, z);
}
function cylinder(
  root: T.Object3D,
  c: string,
  x: number,
  y: number,
  z: number,
  top: number,
  base: number,
  h: number,
  segments = 16,
) {
  return mesh(root, new T.CylinderGeometry(top, base, h, segments), c, x, y, z);
}
function sphere(
  root: T.Object3D,
  c: string,
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number,
) {
  const m = mesh(root, new T.SphereGeometry(1, 12, 8), c, x, y, z);
  m.scale.set(rx, ry, rz);
  return m;
}
function disc(root: T.Object3D, c: string, x: number, z: number, rx: number, rz: number, y = 0.02) {
  const m = cylinder(root, c, x, y, z, 1, 1, 0.045, 32);
  m.scale.set(rx, 1, rz);
  m.castShadow = false;
  return m;
}
function ring(root: T.Object3D, c: string, x: number, y: number, z: number, r: number, thickness: number) {
  const m = mesh(root, new T.TorusGeometry(r, thickness, 7, 32), c, x, y, z);
  m.rotation.x = Math.PI / 2;
  return m;
}
function beam(
  root: T.Object3D,
  c: string,
  a: [number, number, number],
  b: [number, number, number],
  radius = 0.075,
) {
  const from = new T.Vector3(...a),
    to = new T.Vector3(...b),
    delta = to.clone().sub(from);
  const m = mesh(root, new T.CylinderGeometry(radius, radius, delta.length(), 7), c, 0, 0, 0);
  m.position.copy(from.addScaledVector(delta, 0.5));
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize());
  return m;
}
function shed(root: T.Object3D, x: number, z: number, w: number, d: number, wall: string, roof: string) {
  const g = group(root, x, z);
  box(g, wall, 0, 1, 0, w, 2, d);
  for (const dx of [-1, 1])
    box(g, roof, dx * w * 0.25, 2.27, 0, w * 0.56, 0.14, d + 0.3).rotation.z = dx * -0.28;
  box(g, '#7f654e', 0, 0.73, d / 2 + 0.03, 1.15, 1.46, 0.08);
  for (let i = 0; i < 3; i++) box(g, '#b49469', 0, 0.32 + i * 0.46, d / 2 + 0.085, 1.08, 0.06, 0.05);
  box(g, '#c5ab7c', -w * 0.33, 1.34, d / 2 + 0.08, 0.53, 0.57, 0.15);
  box(g, '#638b99', -w * 0.33, 1.34, d / 2 + 0.17, 0.37, 0.4, 0.04);
  return g;
}
/** One draw call per static miniature; moving objects retain their own geometry. */
function bake(root: T.Group, scene: T.Scene) {
  root.updateMatrixWorld(true);
  const pieces: T.BufferGeometry[] = [];
  root.traverse((o) => {
    if (!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial)) return;
    const geometry = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(
      o.matrixWorld,
    );
    const count = geometry.getAttribute('position').count;
    const colours = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) o.material.color.toArray(colours, i * 3);
    geometry.setAttribute('color', new T.BufferAttribute(colours, 3));
    // All handcrafted pieces carry position, normal and UV.
    pieces.push(geometry);
    o.geometry.dispose();
    o.material.dispose();
  });
  if (!pieces.length) return;
  const combined = mergeGeometries(pieces);
  pieces.forEach((g) => g.dispose());
  const m = new T.Mesh(combined, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 }));
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  root.removeFromParent();
}
function plant(root: T.Object3D, entries: Array<[SculptData, number, number, number, number]>) {
  root.updateMatrixWorld(true);
  const parts: Placed[] = entries.map(([data, x, z, s, rotation]) => {
    const at = new T.Matrix4().makeRotationY(rotation);
    at.scale(new T.Vector3(s, s, s));
    at.setPosition(x, 0, z);
    return { data, at, options: { detail: 'lite' } };
  });
  const flora = mergeSculpts(parts);
  flora.material = new T.MeshLambertMaterial({ vertexColors: true });
  flora.castShadow = flora.receiveShadow = true;
  root.add(flora);
}

function boat(root: T.Object3D, x: number, z: number) {
  const g = group(root, x, z);
  const hull = cylinder(g, '#b45648', 0, 0.1, 0, 0.6, 0.47, 0.32, 8);
  hull.scale.z = 2.25;
  const deck = cylinder(g, '#e2c69a', 0, 0.29, 0, 0.54, 0.54, 0.06, 8);
  deck.scale.z = 2.1;
  box(g, '#9f7653', 0, 0.42, -0.28, 0.75, 0.26, 0.73);
  box(g, '#6c8a85', 0, 0.73, -0.4, 0.75, 0.45, 0.57);
  box(g, '#d5e3db', 0, 0.77, -0.08, 0.46, 0.23, 0.07);
  box(g, '#d2be92', 0, 1.0, -0.4, 0.83, 0.1, 0.64);
  cylinder(g, '#7d7161', 0.25, 1.18, -0.6, 0.055, 0.065, 0.34);
  return g;
}
function builder(scene: T.Scene, motion: Motion[]) {
  const [x, z] = landmarks['builders-yard'];
  const built = group(scene, x, z);
  disc(built, '#b4aa84', -0.4, 0, 5.3, 4.6);
  disc(built, '#cbc0a0', -0.7, 0, 5.0, 4.25, 0.045);
  shed(built, -3.2, -2.4, 2.7, 2.6, '#c09c72', '#8a7158');
  // Saw horses and stacks, distinct from the railway's freight crane.
  for (let i = 0; i < 3; i++) {
    const x = -3.7 + i * 0.61;
    box(built, '#8f6c4a', x, 0.18, 1.0, 0.49, 0.12, 2.15);
    for (let j = 0; j < 4; j++)
      box(built, j % 2 ? '#d8b47c' : '#cb9e63', x, 0.36 + j * 0.14, 1.0, 0.45, 0.105, 2.1);
  }
  for (let i = 0; i < 2; i++) {
    const stand = group(built, -3.7 + i * 1.7, 3.2);
    for (const side of [-1, 1])
      box(stand, '#826e56', side * 0.23, 0.34, 0, 0.11, 0.67, 0.13).rotation.z = side * -0.22;
    box(stand, '#bda069', 0, 0.71, 0, 0.94, 0.13, 0.22);
  }
  for (let i = 0; i < 5; i++)
    box(built, '#abaca0', -0.9 + (i % 3) * 0.55, 0.2 + Math.floor(i / 3) * 0.29, -2.8, 0.5, 0.28, 0.55);
  // The little jetty is visibly on the same river as the farm bridge.
  const quay = group(built, 3.65, 0.4);
  box(quay, '#947451', 0, 0.24, 0, 2.35, 0.45, 5.5);
  for (let i = 0; i < 14; i++)
    box(quay, i % 2 ? '#c39e72' : '#d1ad7b', 0, 0.49, -2.56 + i * 0.39, 2.35, 0.12, 0.355);
  for (const dz of [-2.4, 0, 2.4])
    for (const dx of [-1.0, 1.0]) {
      cylinder(quay, '#80654a', dx, 0.39, dz, 0.13, 0.16, 0.92, 8);
      cylinder(quay, '#bfa16e', dx, 0.84, dz, 0.16, 0.16, 0.08, 9);
    }
  // Small footbridge to the village side of the river.
  const crossing = group(scene, -17.2, 11.2);
  for (let i = 0; i < 9; i++)
    box(crossing, i % 2 ? '#c7a375' : '#d4b78a', -2.3 + i * 0.58, 0.37, 0, 0.53, 0.15, 1.35);
  for (const side of [-1, 1]) {
    beam(crossing, '#99754e', [-2.6, 0.82, side * 0.68], [2.6, 0.82, side * 0.68], 0.055);
    for (const xx of [-2.5, -0.85, 0.85, 2.5])
      box(crossing, '#927255', xx, 0.53, side * 0.69, 0.1, 0.62, 0.1);
  }
  bake(crossing, scene);
  // Lattice yard crane with its working arm above the quay; a suspended beam
  // swings gently in the overview.
  const tower = group(built, 1.55, -1.1);
  box(tower, '#747e70', 0, 0.16, 0, 1.55, 0.32, 1.55);
  for (const xx of [-0.29, 0.29])
    for (const zz of [-0.29, 0.29]) beam(tower, '#cd9345', [xx, 0.28, zz], [xx, 4.05, zz], 0.09);
  for (let i = 0; i < 5; i++) {
    const low = 0.35 + i * 0.7,
      high = low + 0.7;
    for (const side of [-1, 1]) {
      beam(tower, '#dda951', [-0.29, low, side * 0.29], [0.29, high, side * 0.29], 0.064);
      beam(tower, '#d3a052', [side * 0.29, low, 0.29], [side * 0.29, high, -0.29], 0.064);
    }
  }
  box(tower, '#a97841', 0, 4.05, 0, 0.74, 0.22, 0.74);
  const moving = group(scene, x + 1.55, z - 1.1);
  moving.position.y = 4.12;
  box(moving, '#e9ba62', 1.08, 0.07, 0, 4.9, 0.17, 0.25);
  box(moving, '#b77e41', -1.2, 0.13, 0, 0.68, 0.4, 0.49);
  beam(moving, '#d4a054', [-0.78, 0.2, 0], [0, 1.04, 0], 0.067);
  beam(moving, '#d4a054', [0, 1.04, 0], [3.5, 0.14, 0], 0.045);
  beam(moving, '#675d4e', [2.86, 0.05, 0], [2.86, -2.5, 0], 0.027);
  box(moving, '#c29a62', 2.86, -2.66, 0, 1.31, 0.18, 0.43);
  motion.push((t) => {
    moving.rotation.y = 0.23 + 0.24 * Math.sin(t * 0.31);
  });
  bake(built, scene);
  const vessel = boat(scene, -17.2, 17.7);
  motion.push((t) => {
    vessel.position.z = 17.7 + Math.sin(t * 0.38) * 1.3;
    vessel.position.x =
      -17 + 1.2 * Math.sin(vessel.position.z * 0.15) + 0.9 * Math.cos(vessel.position.z * 0.22);
    vessel.position.y = 0.035 * Math.sin(t * 2);
    vessel.rotation.y = 0.13 * Math.sin(t * 0.38);
  });
}
function woods(scene: T.Scene, motion: Motion[]) {
  const [x, z] = landmarks.wildwood;
  const built = group(scene, x, z);
  disc(built, '#789e59', 0, 0, 5.9, 4.9);
  disc(built, '#aac27a', -0.5, 0.2, 4.75, 3.6, 0.05);
  // A miniature of the three real woodland clearings.
  disc(built, '#c7b68d', 0, 0.55, 0.68, 3.8, 0.08);
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 4; col++) {
      const stone = group(built, -3.75 + col * 0.74, -2.2 + row * 0.75);
      cylinder(stone, '#c0c3af', 0, 0.12, 0, 0.26, 0.3, 0.16, 8);
    }
  for (let i = 0; i < 3; i++) nestStand(built, 1.4 + i * 1.25, -1.95, true, 1, i === 0).scale.setScalar(0.73);
  disc(built, '#bdc0a4', 2.5, 2.1, 2.0, 1.42, 0.1);
  disc(built, '#68b5bd', 2.5, 2.1, 1.72, 1.19, 0.125);
  for (let i = 0; i < 15; i++) {
    const a = (i * Math.PI * 2) / 15;
    sphere(built, '#b0b4a0', 2.5 + Math.cos(a) * 1.85, 0.22, 2.1 + Math.sin(a) * 1.32, 0.29, 0.25, 0.22);
  }
  for (const [dx, dz] of [
    [1.9, 1.8],
    [2.7, 2.45],
    [3.15, 1.75],
  ] as const)
    disc(built, '#68a261', dx, dz, 0.26, 0.23, 0.16);
  const sign = group(built, -0.65, 3.3);
  box(sign, '#8f6f4e', -0.36, 0.4, 0, 0.09, 0.8, 0.1);
  box(sign, '#8f6f4e', 0.36, 0.4, 0, 0.09, 0.8, 0.1);
  box(sign, '#b89468', 0, 0.86, 0, 1.28, 0.53, 0.13);
  sphere(sign, '#715647', 0, 0.81, 0.083, 0.13, 0.095, 0.022);
  for (let i = 0; i < 3; i++) sphere(sign, '#715647', (i - 1) * 0.13, 0.99, 0.08, 0.05, 0.06, 0.023);
  bake(built, scene);
  const plants = group(scene, x, z);
  const woodland: Array<[SculptData, number, number, number, number]> = [
    [oak, -4.9, -3.8, 1.15, 0],
    [pine, -2.9, -4.2, 1.2, 2],
    [pine, -0.8, -4.2, 1.16, 0],
    [oak, 1.4, -4.15, 1.18, 1],
    [birch, 3.6, -3.85, 1.15, 2],
    [pine, 5.1, -2.6, 1.25, 1],
    [oak, -5.0, -0.5, 1.1, 2],
    [birch, -4.7, 2.6, 0.95, 3],
    [oak, 5.2, 0.0, 1.02, 2],
    [birch, 5.3, 3.4, 0.96, 2],
    [oak, -3.75, 4.1, 0.85, 3],
    [bush, -3.2, -3.35, 0.8, 2],
    [bush, -4.2, 1.15, 0.9, 1],
    [bush, 3.1, -3.1, 0.8, 2],
    [bush, -3.6, 3.1, 0.9, 2],
    [bush, 4.55, 3.65, 0.7, 3],
  ];
  for (let i = 0; i < 15; i++) {
    const a = i * 2.399;
    woodland.push([
      i % 2 ? bluebells : daisies,
      Math.cos(a) * (3.5 + (i % 3) * 0.38),
      Math.sin(a) * 3.7,
      0.85,
      i,
    ]);
  }
  plant(plants, woodland);
  const animal = fox(plants, -2.2, 1.18);
  animal.scale.setScalar(0.86);
  const wren = bird(plants, 1.4, 1.25, -1.48);
  wren.scale.setScalar(0.83);
  frog(plants, 2.7, 0.18, 2.45).scale.setScalar(0.75);
  const baseX = animal.position.x,
    baseZ = animal.position.z;
  motion.push((t) => {
    animal.position.x = baseX + 0.45 * Math.cos(t * 0.49);
    animal.position.z = baseZ + 0.25 * Math.sin(t * 0.49);
    animal.rotation.y = -t * 0.49 + Math.PI / 2;
    wren.position.y = 1.25 + 0.15 * Math.max(0, Math.sin(t * 1.9));
  });
}
function solar(root: T.Object3D, x: number, z: number, w = 1.65, d = 1.38) {
  const g = group(root, x, z);
  box(g, '#667c79', 0, 0.31, 0, 0.15, 0.63, 0.16);
  box(g, '#9aada7', 0, 0.68, 0, w + 0.12, 0.09, d + 0.12).rotation.x = 0.3;
  const panel = group(g);
  panel.rotation.x = 0.3;
  panel.position.y = 0.74;
  box(panel, '#305f80', 0, 0, 0, w, 0.1, d);
  for (let i = 1; i < 4; i++) box(panel, '#7fb8bf', -w / 2 + (i * w) / 4, 0.06, 0, 0.028, 0.013, d);
  for (let i = 1; i < 3; i++) box(panel, '#7fb8bf', 0, 0.06, -d / 2 + (i * d) / 3, w, 0.013, 0.027);
  return g;
}
function power(scene: T.Scene, motion: Motion[]) {
  const [x, z] = landmarks['power-planet'];
  const built = group(scene, x, z);
  disc(built, '#a6ba86', 0, 0, 5.9, 4.85);
  disc(built, '#c8cfb0', 1.8, -0.65, 3.35, 3.0, 0.045);
  // Solar garden and compact fusion research hall.
  for (let row = 0; row < 2; row++)
    for (let col = 0; col < 2; col++) solar(built, -3.65 + col * 2.06, 0.9 + row * 1.85, 1.67, 1.3);
  const hall = group(built, 2.32, -0.6);
  cylinder(hall, '#718987', 0, 0.38, 0, 2.1, 2.25, 0.76, 24);
  cylinder(hall, '#d7e0cc', 0, 1.02, 0, 1.84, 1.84, 0.62, 24);
  sphere(hall, '#a6c8c6', 0, 1.38, 0, 1.78, 1.14, 1.78);
  ring(hall, '#3f8c96', 0, 1.34, 0, 1.84, 0.15);
  cylinder(hall, '#5b9a9e', 0, 2.56, 0, 0.73, 0.99, 0.3, 18);
  ring(hall, '#efd18a', 0, 2.74, 0, 0.63, 0.057);
  box(hall, '#57726f', 0, 0.76, 1.95, 0.92, 1.33, 0.14);
  box(hall, '#94c2c6', 0, 0.89, 2.04, 0.66, 0.73, 0.075);
  const tank = group(built, 4.7, 2.0);
  for (const xx of [-0.36, 0.36]) {
    cylinder(tank, '#b4c1ae', xx, 0.58, 0, 0.32, 0.32, 1.17);
    sphere(tank, '#a9b4a0', xx, 1.18, 0, 0.32, 0.24, 0.32);
    ring(tank, '#6b9e9d', xx, 0.3, 0, 0.32, 0.08);
  }
  beam(built, '#668d89', [3.95, 0.3, 0], [4.7, 0.3, 1.4], 0.1);
  // Two 3-blade wind turbines, each facing the same prevailing wind.
  for (const [i, xx] of [-3.0, 0.55].entries()) {
    const zz = -3.15;
    cylinder(built, '#eef1d7', xx, 2.0, zz, 0.11, 0.25, 4.0, 12);
    cylinder(built, '#bfc8b0', xx, 0.15, zz, 0.6, 0.7, 0.3);
    box(built, '#e8ead8', xx, 4.02, zz, 0.34, 0.34, 0.73);
    const rotor = group(scene, x + xx, z + zz + 0.47);
    rotor.position.y = 4.02;
    sphere(rotor, '#dfe4cd', 0, 0, 0, 0.26, 0.26, 0.15);
    for (let j = 0; j < 3; j++) {
      const blade = new T.Group();
      blade.rotation.z = (j * Math.PI * 2) / 3;
      rotor.add(blade);
      box(blade, '#f1f3de', 0.075, 0.74, 0, 0.18, 1.45, 0.08).rotation.z = 0.08;
      box(blade, '#c9d9cb', 0.03, 1.6, 0, 0.13, 0.38, 0.06).rotation.z = 0.08;
    }
    motion.push((t) => {
      rotor.rotation.z = i * 0.8 - t * (0.9 + i * 0.1);
    });
  }
  bake(built, scene);
  const glow = ring(scene, '#84dfdc', x + 2.32, 2.77, z - 0.6, 0.49, 0.065);
  (glow.material as T.MeshStandardMaterial).emissive.set('#38b9ba');
  motion.push((t) => {
    (glow.material as T.MeshStandardMaterial).emissiveIntensity = 0.5 + 0.45 * Math.sin(t * 1.3);
  });
}
function moon(scene: T.Scene, motion: Motion[]) {
  const [x, z] = landmarks['moon-base'];
  const built = group(scene, x, z);
  disc(built, '#a8b8a2', 0, 0, 5.8, 4.8);
  disc(built, '#afb4ab', 0.8, -0.7, 3.48, 3.35, 0.045);
  disc(built, '#777e79', 0.8, -0.7, 2.98, 2.93, 0.075);
  ring(built, '#dfd1a4', 0.8, 0.11, -0.7, 2.65, 0.08);
  ring(built, '#d9cfa7', 0.8, 0.12, -0.7, 1.15, 0.055);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const tick = box(
      built,
      '#d7d3b5',
      0.8 + Math.cos(a) * 2.82,
      0.12,
      -0.7 + Math.sin(a) * 2.82,
      0.43,
      0.04,
      0.12,
    );
    tick.rotation.y = -a;
  }
  // Small, recognisable retro rocket on a local launch pad.
  const rocket = group(built, 0.8, -0.7);
  cylinder(rocket, '#d8d9c6', 0, 1.93, 0, 0.64, 0.76, 3.1, 24);
  cylinder(rocket, '#d26153', 0, 3.41, 0, 0.66, 0.66, 0.28, 24);
  cylinder(rocket, '#e3d6b5', 0, 4.17, 0, 0.15, 0.66, 1.25, 24);
  cylinder(rocket, '#d29457', 0, 4.87, 0, 0, 0.15, 0.2, 18);
  cylinder(rocket, '#5e686a', 0, 0.4, 0, 0.63, 0.48, 0.47, 18);
  disc(rocket, '#d49d69', 0, 0, 0.91, 0.91, 0.2);
  for (const a of [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3]) {
    const fin = new T.Group();
    fin.rotation.y = a;
    rocket.add(fin);
    box(fin, '#cf6253', 0, 0.66, 0.72, 0.15, 1.09, 0.68).rotation.x = 0.23;
    box(fin, '#e0b16d', 0, 0.25, 0.97, 0.18, 0.22, 0.31);
  }
  const window = cylinder(rocket, '#417b97', 0, 2.75, 0.638, 0.29, 0.29, 0.11, 20);
  window.rotation.x = Math.PI / 2;
  const rim = mesh(rocket, new T.TorusGeometry(0.3, 0.055, 7, 20), '#b9c8c4', 0, 2.75, 0.7);
  rim.rotation.set(0, 0, 0);
  // Habitats with airlock tubes and small solar arrays behind the launchpad.
  const lab = group(built, -3.9, 1.95);
  cylinder(lab, '#aebbb3', 0, 0.3, 0, 1.1, 1.21, 0.6);
  sphere(lab, '#e8e1c8', 0, 0.65, 0, 1.12, 0.83, 1.12);
  box(lab, '#658d8b', 0, 0.56, 1.03, 0.58, 0.74, 0.1);
  const second = group(built, -3.25, -1.3);
  cylinder(second, '#c0bfb0', 0, 0.34, 0, 1.0, 1.05, 0.67);
  sphere(second, '#d6dbc5', 0, 0.71, 0, 1.02, 0.72, 1.02);
  beam(built, '#b7c4bc', [-3.9, 0.55, 1.05], [-3.25, 0.55, -0.3], 0.32);
  solar(built, 3.95, 2.1, 2.0, 1.25);
  solar(built, 1.2, 3.85, 1.71, 1.11);
  const dishStand = group(built, 4.1, -2.9);
  cylinder(dishStand, '#dfe0c9', 0, 0.59, 0, 0.13, 0.32, 1.18);
  bake(built, scene);
  const dish = group(scene, x + 4.1, z - 2.9);
  dish.position.y = 1.23;
  const dishBowl = mesh(
    dish,
    new T.SphereGeometry(0.65, 18, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    '#d5dfd4',
    0,
    0,
    0,
  );
  dishBowl.scale.y = 0.5;
  dishBowl.rotation.x = 0.7;
  beam(dish, '#788f8c', [0, 0, 0], [0, 0.47, 0.36], 0.045);
  sphere(dish, '#e5b45e', 0, 0.47, 0.36, 0.08, 0.08, 0.08);
  motion.push((t) => {
    dish.rotation.y = 0.7 * Math.sin(t * 0.27);
  });
}
export function addLandmarks(scene: T.Scene) {
  const motions: Motion[] = [];
  builder(scene, motions);
  woods(scene, motions);
  power(scene, motions);
  moon(scene, motions);
  return {
    animate(seconds: number) {
      for (const move of motions) move(seconds);
    },
  };
}

function bench(root: T.Group, x: number, z: number, angle: number) {
  const g = group(root, x, z);
  g.rotation.y = angle;
  for (const dx of [-0.52, 0.52]) {
    box(g, '#6a7971', dx, 0.22, 0, 0.11, 0.44, 0.42);
    box(g, '#6a7971', dx, 0.64, -0.17, 0.09, 0.7, 0.1);
  }
  for (let i = 0; i < 3; i++) {
    box(g, '#bd8d5b', 0, 0.48, (i - 1) * 0.12, 1.35, 0.09, 0.095);
    box(g, '#bf905f', 0, 0.68 + i * 0.11, -0.18, 1.35, 0.085, 0.07);
  }
}
function light(root: T.Group, x: number, z: number) {
  const g = group(root, x, z);
  cylinder(g, '#527c71', 0, 0.75, 0, 0.055, 0.1, 1.5, 9);
  cylinder(g, '#718a73', 0, 0.1, 0, 0.16, 0.17, 0.2, 9);
  box(g, '#5e8279', 0, 1.53, 0, 0.36, 0.1, 0.36);
  const bulb = box(g, '#edce84', 0, 1.67, 0, 0.26, 0.27, 0.26);
  (bulb.material as T.MeshStandardMaterial).emissive.set('#f5c466');
  (bulb.material as T.MeshStandardMaterial).emissiveIntensity = 1.2;
  const pool = new T.Mesh(
    new T.CircleGeometry(0.88, 20),
    new T.MeshBasicMaterial({ color: '#ffdd71', transparent: true, opacity: 0.54, depthWrite: false }),
  );
  pool.position.y = 0.07;
  pool.rotation.x = -Math.PI / 2;
  g.add(pool);
  const halo = new T.Mesh(
    new T.SphereGeometry(0.36, 12, 8),
    new T.MeshBasicMaterial({ color: '#fff385', transparent: true, opacity: 0.36, depthWrite: false }),
  );
  halo.position.y = 1.66;
  g.add(halo);
  box(g, '#55766e', 0, 1.83, 0, 0.38, 0.1, 0.38);
  cylinder(g, '#55766e', 0, 1.92, 0, 0.06, 0.17, 0.13, 4);
}
function removeGift(root: T.Group) {
  root.traverse((o) => {
    if (o instanceof T.Mesh) {
      o.geometry.dispose();
      for (const mat of Array.isArray(o.material) ? o.material : [o.material]) mat.dispose();
    }
  });
  root.removeFromParent();
}
/** Each gift changes the square itself. The grouped additions can refresh after
 * a return journey without stacking duplicate furniture or lights. */
export function villageGifts(scene: T.Scene, gifts: Partial<Record<Place, number>>) {
  const count = (place: Place) => Math.min(3, Math.max(0, Math.floor(gifts[place] ?? 0)));
  const signature = Object.keys(landmarks)
    .map((id) => count(id as Place))
    .join(',');
  const prior = scene.getObjectByName('valley-gifts') as T.Group | undefined;
  if (prior?.userData.signature === signature) return;
  if (prior) removeGift(prior);
  const root = group(scene);
  root.name = 'valley-gifts';
  root.userData.signature = signature;
  const benchPlaces = [
    [-8.4, -3.8],
    [-5.4, -3.9],
    [5.5, -3.8],
  ] as const;
  for (let i = 0; i < count('builders-yard'); i++) {
    const [x, z] = benchPlaces[i]!;
    bench(root, x, z, 0.05 + i * 0.1);
  }
  const plants = group(root);
  for (let i = 0; i < count('wildwood'); i++) {
    const x = -3.3 + i * 1.3,
      z = -3.55;
    box(root, '#ac8258', x, 0.15, z, 1.14, 0.3, 0.72);
    box(root, '#79634a', x, 0.315, z, 1.02, 0.04, 0.6);
    for (let j = 0; j < 4; j++) {
      // Flower sculpts have a natural 0.25 high bloom; raise them to bed level.
      const g = group(plants, x - 0.33 + j * 0.22, z);
      g.position.y = 0.34;
      plant(g, [[j % 2 ? bluebells : buttercups, 0, 0, 0.75, 0]]);
    }
    if (i === 1) nestStand(root, x, z - 0.19, true, 1, false).scale.setScalar(0.82);
  }
  const poles = [
    [1.1, -4.0],
    [4.55, -3.55],
    [9.45, -3.9],
  ] as const;
  for (let i = 0; i < count('power-planet'); i++) {
    const [x, z] = poles[i]!;
    light(root, x, z);
  }
  const moons = count('moon-base');
  if (moons) {
    const greenhouse = group(root, 8.9, -5.0);
    cylinder(greenhouse, '#bca882', 0, 0.17, 0, 1.22, 1.27, 0.34, 20);
    cylinder(greenhouse, '#8dbeac', 0, 0.37, 0, 1.14, 1.14, 0.1, 20);
    for (let i = 0; i < moons; i++) {
      const g = group(greenhouse, (i - 1) * 0.47, 0.2);
      box(g, '#a57853', 0, 0.52, 0, 0.32, 0.32, 0.45);
      for (let j = 0; j < 3; j++)
        sphere(g, '#79aa60', 0, 0.72 + j * 0.09, 0, 0.16 - j * 0.025, 0.12, 0.16 - j * 0.02);
    }
    const glass = new T.Mesh(
      new T.SphereGeometry(1.18, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new T.MeshStandardMaterial({
        color: '#b9e1d9',
        transparent: true,
        opacity: 0.48,
        roughness: 0.25,
        depthWrite: false,
      }),
    );
    glass.position.y = 0.38;
    glass.scale.y = 0.81;
    greenhouse.add(glass);
    for (let i = 0; i < 4; i++) {
      const rib = mesh(greenhouse, new T.TorusGeometry(1.18, 0.031, 5, 24, Math.PI), '#86aeaa', 0, 0.38, 0);
      rib.rotation.y = (i * Math.PI) / 4;
      rib.scale.y = 0.81;
    }
  }
}
