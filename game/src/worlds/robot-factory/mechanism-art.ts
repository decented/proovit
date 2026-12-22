import * as T from 'three';
import { factoryRobot } from '@world/factoryRobot';
import {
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
  quayCrate,
  stone,
} from '../valley/bay/scenery';
import {
  ground,
  meadow,
  metres,
  plaque,
  rod,
  deckLine,
  seedPot,
  wagon,
  type Point,
} from '../valley/bay/glasshouse/measure-art';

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
  quayCrate,
  stone,
  metres,
  plaque,
  rod,
  deckLine,
  wagon,
};
export type { Point };
export const green = '#6d9b89';
export const steel = '#678593';
export const gold = '#e3ad48';
export const warmRed = '#cd6647';

export function hall(name: string, outdoor = false) {
  const scene = ground(outdoor ? '#a9bc80' : '#aab9a0');
  scene.name = name;
  meadow(scene, (x, z) => Math.abs(x) < 5.7 && Math.abs(z) < 5.8);
  box(scene, '#967762', 0, 0.035, 0, 10.5, 0.07, 10.1);
  box(scene, outdoor ? '#b9a779' : green, 0, 0.08, 0, 10.23, 0.06, 9.8);
  for (let i = 0; i < 18; i++) {
    const x = (i - 8.5) * 0.55;
    for (const z of [-4.72, 4.72]) box(scene, i % 2 ? cream : navy, x, 0.127, z, 0.46, 0.018, 0.09);
  }
  for (const sign of [-1, 1]) {
    const column = group(scene, sign * 4.92, 0, -3.95);
    for (let i = 0; i < 9; i++) {
      for (let j = 0; j < 3; j++)
        box(
          column,
          i % 3 === 0 ? '#ad674e' : '#b67b60',
          0,
          0.16 + i * 0.21,
          (j - 1) * 0.57 + (i % 2) * 0.12,
          0.27,
          0.19,
          0.54,
        );
    }
    box(column, cream, 0, 2.1, 0, 0.3, 0.17, 1.95);
    box(scene, '#c99765', sign * 4.45, 0.21, 0, 0.73, 0.42, 5.8);
    box(scene, darkWood, sign * 4.45, 0.45, 0, 0.8, 0.11, 5.91);
    for (const z of [-1.9, 1.55]) quayCrate(scene, sign * 4.46, 0.51, z, 0.36, '#c6a878');
    for (const z of [-4.15, 4.28]) {
      seedPot(scene, sign * 4.35, z, 0.08, '#f2cc5b').scale.setScalar(1.1);
    }
  }
  if (!outdoor) {
    const back = group(scene, 0, 0, -4.8);
    box(back, '#a36e5a', 0, 0.86, 0, 9.92, 1.72, 0.22);
    for (let i = -3; i <= 3; i++) {
      box(back, navy, i * 1.35, 1.0, 0.15, 1.09, 1.21, 0.055);
      box(back, '#a8cfc5', i * 1.35, 1.0, 0.19, 0.94, 1.04, 0.05);
      box(back, cream, i * 1.35, 1.0, 0.23, 0.045, 1.02, 0.025);
      box(back, cream, i * 1.35, 0.99, 0.23, 0.92, 0.04, 0.025);
    }
    box(back, cream, 0, 1.83, 0.1, 9.92, 0.18, 0.28);
    for (const x of [-3.9, -1.3, 1.3, 3.9]) {
      const upright = group(back, x, 0, 0);
      box(upright, '#954f3a', 0, 1.02, 0.18, 0.16, 2.03, 0.2);
      box(upright, cream, 0, 2.15, 0.23, 0.15, 0.15, 0.85).rotation.x = -0.4;
    }
  }
  return scene;
}

export function pip(parent: T.Object3D, x: number, z: number, scale = 0.83) {
  const robot = factoryRobot({ paint: 1, stripe: true, tank: false }, 4);
  robot.scale.setScalar(scale);
  robot.position.set(x, 0.12, z);
  parent.add(robot);
  return robot;
}

export function cog(
  parent: T.Object3D,
  x: number,
  y: number,
  z: number,
  colour: string,
  r = 0.53,
  teeth = 12,
) {
  const root = group(parent, x, y, z);
  cylinder(root, colour, 0, 0, 0, r * 0.82, 0.19, r * 0.82, teeth).rotation.x = Math.PI / 2;
  cylinder(root, '#a6c0c7', 0, 0, 0.135, r * 0.36, 0.13).rotation.x = Math.PI / 2;
  cylinder(root, navy, 0, 0, 0.23, r * 0.15, 0.12, undefined, 10).rotation.x = Math.PI / 2;
  for (let i = 0; i < teeth; i++) {
    const tooth = group(root);
    tooth.rotation.z = (i * Math.PI * 2) / teeth;
    box(tooth, colour, 0, r * 0.89, 0, r * 0.31, r * 0.27, 0.2);
  }
  for (let i = 0; i < 3; i++) {
    const arm = group(root);
    arm.rotation.z = (i * Math.PI * 2) / 3;
    box(arm, cream, 0, r * 0.52, 0.112, r * 0.085, r * 0.27, 0.07);
  }
  return root;
}
export function directionArrow(
  parent: T.Object3D,
  x: number,
  y: number,
  z: number,
  clockwise: boolean,
  colour = cream,
  r = 0.36,
) {
  const root = group(parent, x, y, z);
  const torus = new T.Mesh(
    new T.TorusGeometry(r, 0.037, 8, 28, Math.PI * 1.42),
    new T.MeshStandardMaterial({ color: colour }),
  );
  torus.rotation.z = clockwise ? Math.PI * 0.5 : Math.PI;
  root.add(torus);
  const theta = clockwise ? Math.PI * 0.5 : Math.PI + Math.PI * 1.42;
  const along = clockwise ? -Math.PI / 2 : Math.PI / 2;
  const head = group(root, r * Math.cos(theta), r * Math.sin(theta), 0);
  head.rotation.z = theta + along - Math.PI / 2;
  box(head, colour, -0.06, -0.02, 0, 0.06, 0.16, 0.06).rotation.z = -0.64;
  box(head, colour, 0.06, -0.02, 0, 0.06, 0.16, 0.06).rotation.z = 0.64;
  return root;
}
export function ruler(parent: T.Object3D, start: number, unit: number, steps: number, z: number, y = 0.15) {
  const width = unit * steps;
  box(parent, cream, start + width / 2, y, z, width + 0.31, 0.1, 0.53);
  for (let i = 0; i <= steps; i++) {
    box(parent, navy, start + i * unit, y + 0.062, z - 0.15, 0.026, 0.025, 0.18);
    metres(parent, i, start + i * unit, y + 0.066, z + 0.1, 0.24);
  }
}

export function choiceRack(parent: T.Object3D, values: number[], z: number, selected: number) {
  const step = 1.37;
  const root = group(parent, 0, 0.13, z);
  box(root, darkWood, 0, 0.11, 0, values.length * step + 0.14, 0.22, 1.25);
  return values.map((n, i) => {
    const socket = group(root, (i - (values.length - 1) / 2) * step, 0.25, 0);
    box(socket, n === selected ? '#b9d6c3' : '#d6ba86', 0, 0.08, 0, step - 0.08, 0.13, 1.09);
    return socket;
  });
}
