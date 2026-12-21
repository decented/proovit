import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sculptGeometry, type SculptData } from '@world/sculpt';
import oak from '@world/sculpt/data/treeOak.json';
import pine from '@world/sculpt/data/treePine.json';
import bush from '@world/sculpt/data/bush.json';
import grass from '@world/sculpt/data/grassTuft.json';
import daisies from '@world/sculpt/data/daisies.json';
import buttercups from '@world/sculpt/data/buttercups.json';
import crate from '@world/sculpt/data/crate.json';
import barrel from '@world/sculpt/data/barrel.json';
import type { Paint } from './save';

export const cream = '#f5e4bf';
export const wood = '#bd8756';
export const darkWood = '#6e4d39';
export const red = '#bc4b36';
export const teal = '#317b78';
export const navy = '#244d62';
export const brass = '#d2a74b';
export const sea = '#64aeb9';
export const paints: Record<Paint, string> = { red, teal, gold: '#e4ad42' };
export const bridgeX = -6.6,
  craneX = 0.2,
  boatX = 6.7;
export const beamUnit = 0.54;
export function group(parent: T.Object3D, x = 0, y = 0, z = 0): T.Group {
  const obj = new T.Group();
  obj.position.set(x, y, z);
  parent.add(obj);
  return obj;
}
function mesh(
  parent: T.Object3D,
  colour: string,
  x: number,
  y: number,
  z: number,
  geometry: T.BufferGeometry,
) {
  const obj = new T.Mesh(geometry, new T.MeshStandardMaterial({ color: colour, roughness: 0.85 }));
  obj.position.set(x, y, z);
  obj.castShadow = true;
  obj.receiveShadow = true;
  parent.add(obj);
  return obj;
}
export function box(
  parent: T.Object3D,
  colour: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  return mesh(parent, colour, x, y, z, new T.BoxGeometry(w, h, d));
}
export function cylinder(
  parent: T.Object3D,
  colour: string,
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  top = radius,
  sides = 12,
) {
  return mesh(parent, colour, x, y, z, new T.CylinderGeometry(top, radius, height, sides));
}
export function stone(parent: T.Object3D, x: number, y: number, z: number, scale = 1, colour = '#8e9a97') {
  const obj = mesh(parent, colour, x, y, z, new T.DodecahedronGeometry(scale));
  obj.scale.set(1.2, 0.72, 1);
  obj.rotation.set(0.1, x * 0.71 + z, 0.13);
  return obj;
}
export function strut(parent: T.Object3D, colour: string, a: T.Vector3, b: T.Vector3, width: number) {
  const centre = a.clone().add(b).multiplyScalar(0.5);
  const beam = box(parent, colour, centre.x, centre.y, centre.z, width, a.distanceTo(b), width);
  beam.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return beam;
}
function prop(parent: T.Object3D, data: SculptData, x: number, z: number, scale = 1, y = 0) {
  // Copy the farm's shared original sculpt so this destination owns its scene resources.
  const obj = new T.Mesh(
    sculptGeometry(data, { detail: 'lite' }).clone(),
    new T.MeshLambertMaterial({ vertexColors: true }),
  );
  obj.scale.setScalar(scale);
  obj.position.set(x, y, z);
  obj.rotation.y = x * 1.4 + z;
  obj.castShadow = true;
  parent.add(obj);
  return obj;
}
function random(seed = 991) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
function roof(
  parent: T.Object3D,
  colour: string,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  rise: number,
) {
  const shape = new T.Shape();
  shape.moveTo(-w / 2, 0);
  shape.lineTo(w / 2, 0);
  shape.lineTo(0, rise);
  shape.closePath();
  const g = new T.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
  g.translate(0, 0, -d / 2);
  mesh(parent, colour, x, y, z, g);
  for (const side of [-1, 1]) {
    const panel = box(
      parent,
      colour,
      x + (side * w) / 4,
      y + rise / 2 + 0.06,
      z,
      Math.hypot(w / 2, rise) + 0.11,
      0.12,
      d + 0.13,
    );
    panel.rotation.z = -side * Math.atan2(rise, w / 2);
  }
  // Individual rows of clay tiles break up the roof in the elevated view.
  // Offset alternate rows slightly like a real roof laid by hand.
  const tileColours = ['#98604a', '#a56b50', '#8a5645', '#b17658', '#9b654f'];
  const pitch = Math.atan2(rise, w / 2);
  const rows = Math.ceil(Math.hypot(w / 2, rise) / 0.36);
  const columns = Math.ceil(d / 0.39);
  for (const side of [-1, 1]) {
    for (let row = 0; row < rows; row++) {
      const u = (row + 0.5) / rows;
      for (let col = 0; col < columns; col++) {
        const tile = box(
          parent,
          tileColours[(row * 3 + col * 7 + (side > 0 ? 2 : 0)) % tileColours.length]!,
          x + (side * u * w) / 2,
          y + rise * (1 - u) + 0.13,
          z - d / 2 + ((col + 0.5) * d) / columns,
          Math.hypot(w / 2, rise) / rows + 0.028,
          0.055,
          d / columns - 0.014,
        );
        tile.rotation.z = -side * pitch;
      }
    }
  }
  for (let i = 0; i < Math.ceil(d / 0.23); i++) {
    cylinder(
      parent,
      '#985e49',
      x,
      y + rise + 0.12,
      z - d / 2 + ((i + 0.5) * d) / Math.ceil(d / 0.23),
      0.105,
      0.23,
    ).rotation.x = Math.PI / 2;
  }
}
function window(parent: T.Object3D, x: number, y: number, z: number) {
  box(parent, cream, x, y, z, 0.66, 0.71, 0.11);
  box(parent, navy, x, y, z + 0.066, 0.52, 0.57, 0.045);
  box(parent, '#94c1c4', x - 0.115, y, z + 0.093, 0.17, 0.49, 0.025);
  box(parent, cream, x, y, z + 0.11, 0.045, 0.58, 0.04);
  box(parent, cream, x, y, z + 0.11, 0.54, 0.045, 0.04);
  box(parent, wood, x, y - 0.39, z + 0.04, 0.78, 0.11, 0.24);
}
function shed(
  parent: T.Object3D,
  x: number,
  z: number,
  body: string,
  door: string,
  width = 3.1,
  depth = 2.3,
) {
  const building = group(parent, x, 0, z);
  box(building, '#b2ae98', 0, 0.12, 0, width + 0.22, 0.24, depth + 0.22);
  box(building, body, 0, 1.2, 0, width, 2.1, depth);
  for (let i = -1; i <= 1; i++)
    box(building, '#e4cc9b', i * (width / 2 - 0.1), 1.17, depth / 2 + 0.03, 0.11, 2.06, 0.11);
  roof(building, '#8b5946', 0, 2.25, 0, width + 0.4, depth + 0.4, 0.72);
  const front = depth / 2 + 0.08;
  box(building, darkWood, 0, 0.91, front, 1.03, 1.57, 0.13);
  box(building, door, 0, 0.9, front + 0.08, 0.88, 1.46, 0.06);
  for (let i = -1; i <= 1; i++) box(building, darkWood, i * 0.22, 0.91, front + 0.13, 0.03, 1.37, 0.035);
  box(building, brass, 0.28, 0.91, front + 0.15, 0.1, 0.1, 0.07);
  for (const side of [-1, 1]) window(building, side * (width / 2 - 0.58), 1.48, front + 0.01);
  for (let i = 0; i < 6; i++) {
    const px = (i - 2.5) * 0.32;
    box(building, i % 2 ? cream : door, px, 1.97, front + 0.35, 0.32, 0.08, 0.74).rotation.x = -0.22;
  }
  box(building, darkWood, 0, 0.05, front + 0.44, 1.15, 0.1, 0.56);
  // Rain gutters, corner bricks and timber window boxes carry small details
  // across the roof and walls even when viewed from the whole yard.
  for (const side of [-1, 1]) {
    box(building, '#7d7460', side * (width / 2 + 0.15), 2.28, 0, 0.085, 0.085, depth + 0.34);
    cylinder(building, '#8c8a76', side * (width / 2 + 0.13), 1.26, front - 0.18, 0.045, 2.02);
    for (let i = 0; i < 3; i++)
      box(building, '#b99e80', side * (width / 2 - 0.1), 0.35 + i * 0.21, front, 0.18, 0.13, 0.07);
    const flowerBox = group(building, side * (width / 2 - 0.58), 0.94, front + 0.17);
    box(flowerBox, wood, 0, 0.045, 0.08, 0.61, 0.15, 0.25);
    for (let i = -1; i <= 1; i++) {
      cylinder(flowerBox, '#5b8c52', i * 0.16, 0.14, 0.1, 0.085, 0.18);
      cylinder(flowerBox, i % 2 ? cream : brass, i * 0.16, 0.23, 0.1, 0.06, 0.06);
    }
  }
  if (width > 3.2) {
    const chimney = group(building, -0.7, 2.83, -0.52);
    box(chimney, '#b27a59', 0, 0.28, 0, 0.39, 0.67, 0.44);
    box(chimney, '#8b5946', 0, 0.64, 0, 0.47, 0.13, 0.51);
    cylinder(chimney, '#5d5145', 0, 0.77, 0, 0.12, 0.16, 0.11);
  }
  return building;
}
function post(parent: T.Object3D, x: number, z: number, y = 0.3) {
  cylinder(parent, darkWood, x, y, z, 0.105, 0.75);
  cylinder(parent, cream, x, y + 0.37, z, 0.14, 0.1);
}
function jetty(parent: T.Object3D, x: number, z: number, w: number, d: number) {
  box(parent, darkWood, x, 0.07, z, w + 0.1, 0.12, d);
  const n = Math.ceil(d / 0.23);
  for (let i = 0; i < n; i++)
    box(
      parent,
      i % 3 === 0 ? '#bc8e5a' : wood,
      x,
      0.16,
      z - d / 2 + ((i + 0.5) * d) / n,
      w,
      0.13,
      d / n - 0.017,
    );
  for (const side of [-1, 1]) {
    post(parent, x + side * (w / 2 - 0.12), z - d / 2 + 0.13, 0.3);
    post(parent, x + side * (w / 2 - 0.12), z + d / 2 - 0.13, 0.3);
  }
}
export function quayCrate(parent: T.Object3D, x: number, y: number, z: number, size = 0.44, colour = wood) {
  const c = group(parent, x, y, z);
  box(c, darkWood, 0, size * 0.48, 0, size, size, size);
  box(c, colour, 0, size * 0.52, 0, size * 1.02, size * 0.18, size * 1.02);
  for (const side of [-1, 1]) {
    box(c, colour, side * size * 0.38, size * 0.5, size / 2 + 0.01, size * 0.15, size, 0.045);
    box(c, colour, 0, size * 0.5, side * size * 0.5, size, 0.08, 0.045);
  }
  return c;
}
export function bollard(parent: T.Object3D, x: number, z: number) {
  cylinder(parent, '#596d70', x, 0.16, z, 0.13, 0.28);
  cylinder(parent, navy, x, 0.32, z, 0.2, 0.09);
}
function ladder(parent: T.Object3D, x: number, z: number) {
  for (const side of [-1, 1]) box(parent, darkWood, x + side * 0.22, 0.12, z, 0.06, 0.65, 0.08);
  for (let i = 0; i < 4; i++) box(parent, cream, x, -0.1 + i * 0.15, z, 0.48, 0.05, 0.065);
}
function water(parent: T.Object3D, x: number, z: number, w: number, d: number, random: () => number) {
  box(parent, '#cbb994', x, 0.013, z, w + 0.35, 0.028, d + 0.35);
  box(parent, sea, x, 0.032, z, w, 0.03, d);
  // Broken glints and shallow banks anchor the water in the landscape.
  for (let i = 0; i < 42; i++) {
    const rx = x + (random() - 0.5) * (w - 0.5);
    const rz = z + (random() - 0.5) * (d - 0.3);
    box(parent, i % 3 ? '#98d0cd' : '#c1e1d7', rx, 0.055, rz, 0.09 + random() * 0.34, 0.01, 0.035);
  }
  for (const side of [-1, 1]) {
    box(parent, '#8dbeba', x + side * (w / 2 - 0.09), 0.054, z, 0.12, 0.012, d - 0.2);
    box(parent, '#b3d1c2', x, 0.054, z + side * (d / 2 - 0.08), w - 0.12, 0.012, 0.11);
  }
}
function lighthouse(parent: T.Object3D, x: number, z: number) {
  const tower = group(parent, x, 0, z);
  cylinder(tower, '#b2a98c', 0, 0.13, 0, 0.65, 0.26);
  cylinder(tower, cream, 0, 1.25, 0, 0.43, 2.27, 0.32);
  cylinder(tower, red, 0, 1.5, 0, 0.39, 0.47, 0.36);
  cylinder(tower, navy, 0, 2.42, 0, 0.53, 0.13);
  cylinder(tower, '#f9d779', 0, 2.74, 0, 0.32, 0.5);
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    box(tower, cream, 0.31 * Math.cos(angle), 2.74, 0.31 * Math.sin(angle), 0.07, 0.54, 0.07);
  }
  cylinder(tower, red, 0, 3.14, 0, 0.48, 0.33, 0.05);
  cylinder(tower, navy, 0, 3.33, 0, 0.06, 0.18);
  box(tower, navy, 0, 0.56, 0.41, 0.28, 0.61, 0.08);
}

// Ground, ripples, building walls and harbour timber are fixed. A single vertex-coloured
// mesh keeps the surrounding harbour inexpensive while the interactive parts remain separate.
function bake(root: T.Group, parent: T.Group) {
  root.updateMatrixWorld(true);
  const geometries: T.BufferGeometry[] = [];
  root.traverse((obj) => {
    if (!(obj instanceof T.Mesh) || !(obj.material instanceof T.MeshStandardMaterial)) return;
    const g = (obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone()).applyMatrix4(
      obj.matrixWorld,
    );
    // Textures are not used on any of these pieces.
    g.deleteAttribute('uv');
    const n = g.getAttribute('position').count;
    const colours = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) obj.material.color.toArray(colours, i * 3);
    g.setAttribute('color', new T.BufferAttribute(colours, 3));
    geometries.push(g);
    obj.geometry.dispose();
    obj.material.dispose();
  });
  const merged = mergeGeometries(geometries, false);
  if (merged) {
    const fixed = new T.Mesh(merged, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
    fixed.receiveShadow = true;
    parent.add(fixed);
  }
  geometries.forEach((g) => g.dispose());
}

export function harbour(root: T.Group, bridgeGap: number, reduced: boolean) {
  const rnd = random();
  const fixed = new T.Group();
  box(fixed, '#8eb875', 0, -0.12, 0, 80, 0.23, 80);
  // Soft verdant variations follow the banks and open meadow.
  const turfColours = ['#87b16e', '#8fb876', '#95bb7c', '#91b879'];
  for (let i = 0; i < 125; i++) {
    const x = (rnd() - 0.5) * 36,
      z = -13 + rnd() * 27;
    const tuft = mesh(
      fixed,
      turfColours[i % turfColours.length]!,
      x,
      -0.004,
      z,
      new T.CircleGeometry(0.5 + rnd() * 1.3, 16).rotateX(-Math.PI / 2),
    );
    tuft.scale.set(1.4 + rnd() * 0.5, 1, 0.75 + rnd() * 0.55);
  }
  // Earth paths and grass islands follow the water.
  box(fixed, '#c3a47e', 0, -0.005, 1.44, 22.5, 0.025, 3.15);
  box(fixed, '#d8bd8f', 0, 0.01, 1.44, 21.9, 0.018, 2.76);
  box(fixed, '#b5c48a', 0, 0.008, 3.66, 19.2, 0.025, 1.14);
  box(fixed, '#d4bc90', 0.25, 0.006, -2.3, 5.8, 0.026, 9);
  box(fixed, '#d3b88e', -6.8, 0.006, -5.65, 7.6, 0.026, 1.6);
  box(fixed, '#d3b88e', 6.7, 0.006, -5.65, 6.0, 0.026, 1.6);
  for (let i = 0; i < 140; i++) {
    const x = (rnd() - 0.5) * 22.2;
    const z = 0.3 + rnd() * 2.3;
    box(fixed, i % 3 ? '#beaa87' : '#e1ca9b', x, 0.026, z, 0.04 + 0.08 * rnd(), 0.008, 0.04);
  }
  water(fixed, bridgeX, -2.1, bridgeGap * beamUnit, 5.8, rnd);
  water(fixed, boatX + 0.65, -2.1, 7.1, 5.5, rnd);
  // The boat basin opens onto a larger waterway beside the lighthouse.
  water(fixed, 15.86, -1.5, 10.0, 2.85, rnd);
  // Timber slips, quay pilings, bollards and little step ladders.
  const bank = (bridgeGap * beamUnit) / 2;
  for (const side of [-1, 1]) {
    jetty(fixed, bridgeX + side * (bank + 0.37), -2.2, 0.74, 2.02);
    for (let i = 0; i < 6; i++) {
      stone(
        fixed,
        bridgeX + side * (bank + 0.12),
        0.07,
        -4.75 + i * 0.62,
        0.12 + rnd() * 0.05,
        i % 2 ? '#a9a591' : '#b3b29c',
      );
    }
  }
  jetty(fixed, boatX + 0.65, 0.38, 7.1, 1.03);
  jetty(fixed, 10.53, -2.45, 0.74, 4.3);
  for (const x of [4.1, 6.2, 8.3, 10.42]) bollard(fixed, x, -0.07);
  ladder(fixed, 8.65, -0.19);
  for (let i = 0; i < 9; i++) {
    const x = 4.04 + i * 0.7;
    cylinder(fixed, darkWood, x, -0.05, -0.16, 0.09, 0.38);
  }
  // The stone margin softens the transition between the grass and the busy quay.
  for (let i = 0; i < 32; i++) {
    const x = -10.8 + i * 0.66;
    stone(
      fixed,
      x,
      0.025,
      2.93 + 0.07 * Math.sin(i * 2.4),
      0.081 + rnd() * 0.05,
      i % 3 ? '#b5ac8c' : '#cbc29f',
    );
  }
  shed(fixed, -6.65, -6.55, '#ebd5ac', red);
  shed(fixed, 0.2, -6.65, '#e4ca9b', teal, 3.5, 2.1);
  shed(fixed, 7.3, -6.55, '#e5c99d', navy, 3.6);
  lighthouse(fixed, 12, -3.5);
  for (let i = 0; i < 11; i++) {
    const z = -6.7 + i * 0.76;
    stone(fixed, 11.4 + rnd() * 0.65, 0.07, z, 0.2 + rnd() * 0.22);
  }
  // A low split rail on the edges, benches, supplies and a path out of the bay.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const x = side * (4.3 + i * 1.3);
      post(fixed, x, 4.5, 0.1);
      if (i < 5) {
        for (const y of [0.2, 0.48]) box(fixed, '#c49a6b', x + side * 0.65, y, 4.5, 1.29, 0.1, 0.085);
      }
    }
  }
  for (const x of [-10.2, 3.4]) {
    const seat = group(fixed, x, 0, 3.74);
    for (const side of [-1, 1]) box(seat, darkWood, side * 0.45, 0.24, 0, 0.12, 0.48, 0.45);
    box(seat, wood, 0, 0.52, 0, 1.32, 0.14, 0.56);
    box(seat, '#b5754c', 0, 0.84, -0.29, 1.32, 0.22, 0.11);
  }
  bake(fixed, root);
  // The sculpted foliage uses the same assets as Little Acres. Leave the work yard clear.
  for (let i = 0; i < (reduced ? 16 : 24); i++) {
    const x = -16.4 + (i * 32.8) / (reduced ? 15 : 23);
    const z = -9.0 - rnd() * 2.5;
    prop(root, i % 3 === 0 ? pine : oak, x, z, 0.84 + rnd() * 0.38);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++)
      prop(root, i % 2 ? pine : oak, side * (13 + rnd() * 2), -4 + i * 3.4, 1.0 + rnd() * 0.4);
  }
  for (let i = 0; i < (reduced ? 32 : 66); i++) {
    const x = (rnd() - 0.5) * 24;
    const z = 4.9 + rnd() * 3.2;
    prop(
      root,
      i % 11 === 0 ? bush : i % 5 === 0 ? daisies : i % 3 === 0 ? buttercups : grass,
      x,
      z,
      0.5 + rnd() * 0.55,
    );
  }
  for (const [x, z] of [
    [-4.4, -5.3],
    [-9.1, -5.4],
    [2.6, -5.5],
    [4.9, -5.37],
    [9.6, -5.3],
  ] as const) {
    prop(root, barrel, x, z, 0.75);
    prop(root, crate, x + 0.42, z + 0.36, 0.62);
  }

  // Tiny gulls wheel above the harbour. The two wings read clearly at toy-world scale.
  const gulls = [0, 1, 2].map((i) => {
    const bird = group(root, 4 + i * 0.55, 3.46 + 0.31 * i, -4.6 + i * 0.15);
    box(bird, '#ece9d8', 0, 0, 0, 0.1, 0.09, 0.27);
    const left = group(bird, -0.045, 0.025, 0);
    const right = group(bird, 0.045, 0.025, 0);
    box(left, cream, -0.16, 0, 0, 0.35, 0.045, 0.12).rotation.y = -0.13;
    box(right, cream, 0.16, 0, 0, 0.35, 0.045, 0.12).rotation.y = 0.13;
    box(left, navy, -0.32, 0, -0.014, 0.1, 0.04, 0.1);
    box(right, navy, 0.32, 0, -0.014, 0.1, 0.04, 0.1);
    return { bird, left, right, i };
  });
  return (seconds: number) => {
    if (reduced) return;
    for (const { bird, left, right, i } of gulls) {
      const angle = seconds * 0.38 + i * 0.64;
      bird.position.set(
        5 + Math.sin(angle) * 5,
        3.7 + i * 0.15 + Math.sin(angle * 2) * 0.28,
        -5.5 + Math.cos(angle) * 1.8,
      );
      bird.rotation.y = -angle;
      left.rotation.z = Math.sin(seconds * 5 + i) * 0.38;
      right.rotation.z = -left.rotation.z;
    }
  };
}

export function paintTin(parent: T.Object3D, x: number, z: number, colour: string) {
  const tin = group(parent, x, 0.2, z);
  cylinder(tin, '#858b7f', 0, 0, 0, 0.18, 0.32);
  cylinder(tin, colour, 0, 0.06, 0, 0.185, 0.19);
  cylinder(tin, cream, 0, 0.17, 0, 0.19, 0.05);
  box(tin, colour, 0, 0.2, 0, 0.22, 0.04, 0.17);
  box(tin, darkWood, 0.21, 0.13, 0, 0.045, 0.4, 0.055).rotation.z = -0.55;
  return tin;
}
