import * as T from 'three';
import {
  marketSquare,
  neighbour,
  worktable,
  chair,
  gold,
  sage,
  linen,
  coral,
  brick,
  blue,
  action,
  ease,
  plate,
  apple,
} from './market-art';
import { box, cylinder, group, cream, teal, navy, red, wood, darkWood, brass } from '../bay/scenery';
import { metres, plaque, rod, deckLine, wagon, seedPot, type Point } from '../bay/glasshouse/measure-art';
import { clock } from '../../railway-island/freight-art';

export {
  marketSquare,
  neighbour,
  worktable,
  chair,
  gold,
  sage,
  linen,
  coral,
  brick,
  blue,
  action,
  ease,
  plate,
  apple,
  box,
  cylinder,
  group,
  cream,
  teal,
  navy,
  red,
  wood,
  darkWood,
  brass,
  metres,
  plaque,
  rod,
  deckLine,
  wagon,
  seedPot,
  clock,
};
export type { Point };

export function squareTile(parent: T.Group, x: number, z: number, size: number, colour: string) {
  const cell = group(parent, x, 0.105, z);
  box(cell, colour, 0, 0, 0, size - 0.027, 0.09, size - 0.027);
  return cell;
}
export function benchModel(parent: T.Group, x: number, z: number, width: number, rotation = 0) {
  const seat = group(parent, x, 0.16, z);
  seat.rotation.y = rotation;
  box(seat, wood, 0, 0.41, 0, width, 0.13, 0.49);
  for (const s of [-1, 1]) {
    box(seat, darkWood, s * (width / 2 - 0.16), 0.18, 0, 0.13, 0.36, 0.43);
    box(seat, wood, s * (width / 2 - 0.16), 0.65, -0.22, 0.1, 0.43, 0.11);
  }
  box(seat, teal, 0, 0.78, -0.23, width, 0.18, 0.11);
  return seat;
}

export function gate(parent: T.Group, x: number, z: number, width: number, rotation = 0) {
  const root = group(parent, x, 0.12, z);
  root.rotation.y = rotation;
  for (const side of [-1, 1]) {
    box(root, brick, side * (width / 2 + 0.13), 0.59, 0, 0.28, 1.18, 0.31);
    box(root, cream, side * (width / 2 + 0.13), 1.21, 0, 0.34, 0.12, 0.35);
  }
  box(root, teal, 0, 1.35, 0, width + 0.48, 0.14, 0.22);
  plaque(root, 'Gate', 0, 1.44, 0, 1.1);
  return root;
}
export function flag(parent: T.Group, symbol: number, colour: string, x = 0, y = 0, z = 0) {
  const root = group(parent, x, y, z);
  const shape = new T.Shape();
  shape.moveTo(-0.25, 0);
  shape.lineTo(0.25, 0);
  if (symbol === 1) shape.lineTo(0, -0.52);
  else if (symbol === 2) {
    shape.lineTo(0.25, -0.48);
    shape.lineTo(-0.25, -0.48);
  } else {
    shape.lineTo(0.25, -0.53);
    shape.lineTo(0, -0.31);
    shape.lineTo(-0.25, -0.53);
  }
  shape.closePath();
  const cloth = new T.Mesh(
    new T.ShapeGeometry(shape),
    new T.MeshStandardMaterial({ color: colour, side: T.DoubleSide }),
  );
  root.add(cloth);
  box(root, cream, 0, 0.025, 0, 0.07, 0.14, 0.07);
  return root;
}
export const motifColours = [coral, gold, blue];
export const motifNames = ['triangle', 'square', 'fishtail'];

export function fountain(parent: T.Group, x: number, z: number) {
  const root = group(parent, x, 0.09, z);
  cylinder(root, '#b2b0a4', 0, 0.18, 0, 0.81, 0.35);
  cylinder(root, '#8cc8d3', 0, 0.36, 0, 0.72, 0.08);
  cylinder(root, '#bcb8a8', 0, 0.67, 0, 0.18, 0.61);
  cylinder(root, cream, 0, 1.0, 0, 0.37, 0.14, 0.24);
  // Streams leave the centre nozzle and land inside the basin. Only
  // their crests rise in dance mode, keeping both contact points fixed.
  const count = 16;
  const jets = new T.InstancedMesh(
    new T.SphereGeometry(0.044, 7, 6),
    new T.MeshStandardMaterial({ color: '#c0f4ff', roughness: 0.15 }),
    6 * count,
  );
  jets.frustumCulled = false;
  root.add(jets);
  const transform = new T.Matrix4();
  function flow(t: number, on: boolean, style = 0) {
    jets.visible = on;
    if (!on) return;
    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI) / 3;
      const crest = 0.46 + (style ? 0.26 : 0.035) * Math.sin(t * 4 + i * style);
      for (let j = 0; j < count; j++) {
        const u = ((j + t * 19 + i * 0.43) % count) / count;
        const radius = 0.14 + 0.47 * u;
        const y = 1.08 - 0.68 * u + 4 * u * (1 - u) * crest;
        transform.makeTranslation(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
        jets.setMatrixAt(i * count + j, transform);
      }
    }
    jets.instanceMatrix.needsUpdate = true;
  }
  flow(0, false);
  return { root, flow };
}
export function bandstand(parent: T.Group, x: number, z: number) {
  const root = group(parent, x, 0.1, z);
  box(root, wood, 0, 0.16, 0, 2.13, 0.29, 1.4);
  box(root, linen, 0, 0.33, 0, 2.03, 0.08, 1.32);
  for (const side of [-1, 1])
    for (const front of [-1, 1]) box(root, darkWood, side * 0.96, 0.95, front * 0.62, 0.09, 1.38, 0.09);
  for (const side of [-1, 1]) {
    const roof = box(root, coral, side * 0.56, 1.77, 0, 1.22, 0.12, 1.55);
    roof.rotation.z = -side * 0.25;
  }
  // A pair of notes above the canopy faces the same way as the time strips.
  const notes = group(root, 0, 2.04, 0.72);
  cylinder(notes, brass, 0, 0.27, 0, 0.036, 0.66);
  box(notes, brass, -0.17, 0.58, 0, 0.4, 0.084, 0.08);
  cylinder(notes, brass, -0.34, 0.27, 0, 0.036, 0.66);
  for (const x of [-0.45, -0.11]) cylinder(notes, teal, x, -0.025, 0, 0.138, 0.085);
  const drum = group(root, -0.52, 0.36, 0.18);
  cylinder(drum, teal, 0, 0.33, 0, 0.28, 0.53);
  cylinder(drum, cream, 0, 0.62, 0, 0.31, 0.095);
  const flute = group(root, 0.49, 0.46, 0.18);
  cylinder(flute, gold, 0, 0.24, 0, 0.07, 0.65).rotation.z = Math.PI / 2;
  return root;
}
