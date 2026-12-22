import * as T from 'three';
import { box, brass, cream, cylinder, darkWood, group, navy, red, teal, wood } from '../bay/scenery';
import {
  deckLine,
  ground,
  meadow,
  metres,
  plaque,
  rod,
  seedPot,
  type Point,
} from '../bay/glasshouse/measure-art';

export {
  box,
  brass,
  cream,
  cylinder,
  darkWood,
  group,
  navy,
  red,
  teal,
  wood,
  deckLine,
  metres,
  plaque,
  rod,
  seedPot,
};
export type { Point };
export const solarGold = '#e7b14f';
export const wetBlue = '#65b4ce';
export const electricity = '#f4ce69';
export const mint = '#4d8e74';
export const steel = '#385d72';
export const stone = '#b9b5a3';

export function sourceLand(name: string, wind = false) {
  const scene = ground(wind ? '#a5bd83' : '#b4c18c');
  scene.name = name;
  meadow(scene, (x, z) => Math.abs(x) < (wind ? 5.9 : 5.1) && z > -4.4 && z < (wind ? 11 : 7.2));
  // The benches sit in working gardens with a through path to the rest of the park.
  deckLine(scene, '#d1ba91', [-4.7, -10], [-4.7, 12], 0.028, 0.88, 0.06);
  deckLine(scene, '#d1ba91', [-4.7, 3], [4.7, 3], 0.03, 0.9, 0.06);
  for (const z of [-4.5, wind ? 8.2 : 6.8]) {
    box(scene, darkWood, 2.5, 0.13, z, 2.35, 0.24, 0.7);
    box(scene, '#795f41', 2.5, 0.26, z, 2.2, 0.06, 0.59);
    for (let i = 0; i < 5; i++)
      seedPot(scene, 1.67 + i * 0.43, z, 0.28, i % 2 ? '#df9460' : '#ebd05b').scale.setScalar(0.88);
  }
  return scene;
}

export function energyTile(
  parent: T.Object3D,
  x: number,
  z: number,
  y = 0.17,
  on = true,
  colour = electricity,
  size = 0.24,
) {
  const root = group(parent, x, y, z);
  box(root, on ? colour : '#a7aba0', 0, 0, 0, size, 0.085, size);
  box(root, on ? cream : steel, -0.025, 0.049, -0.025, size * 0.28, 0.014, size * 0.53).rotation.y = -0.45;
  return root;
}

export function forecast(
  scene: T.Group,
  yields: number[],
  selected: boolean[],
  start = 9,
  z = 1.6,
  title = 'Forecast',
  wind = false,
) {
  const step = yields.length === 3 ? 1.95 : 1.72;
  const width = yields.length * step;
  if (!wind) plaque(scene, title, -width / 2 - 0.64, 0.27, z, 1.1, 218, 0.58);
  // Let the forecast use the full work surface on the two wind jobs.
  const rail = group(scene, 0, 0, z);
  if (wind) rail.scale.set(9.15 / width, 1, 1.55);
  return yields.map((value, i) => {
    const col = group(rail, (i - (yields.length - 1) / 2) * step, 0, 0);
    box(col, darkWood, 0, 0.11, 0, step - 0.08, 0.22, 2.22);
    box(col, selected[i] ? '#bfd5ae' : cream, 0, 0.25, 0, step - 0.14, 0.1, 2.13);
    // Give each hour three separate bands: the time, the energy reading,
    // and its countable tiles. Stroke pegs can sit on the front-right corner.
    plaque(
      col,
      start + i === 12
        ? '12 pm'
        : (start + i > 12 ? start + i - 12 : start + i) + (start + i >= 12 ? ' pm' : ' am'),
      0,
      0.31,
      -0.72,
      step - 0.23,
      Math.round((step - 0.23) * 202),
      0.66,
    );
    plaque(col, wind ? title + ' ' + value : String(value), 0.02, 0.31, 0.02, wind ? step - 0.22 : 0.8, wind ? 315 : 142, 0.74);
    if (!wind) {
      const icon = group(col, -0.62, 0.33, 0.02);
      icon.scale.setScalar(0.78);
      cylinder(icon, solarGold, 0, 0, 0, 0.11, 0.055);
      for (let j = 0; j < 6; j++) {
        const ray = group(icon);
        ray.rotation.y = (j * Math.PI) / 3;
        box(ray, solarGold, 0, 0, 0.17, 0.04, 0.035, 0.1);
      }
    }
    for (let j = 0; j < value; j++)
      energyTile(col, -0.12 + (j - (value - 1) / 2) * 0.29, 0.68, 0.35, true, electricity, 0.24);
    return col;
  });
}

export function cable(parent: T.Object3D, points: Point[], live: boolean, water = false) {
  for (let i = 1; i < points.length; i++) {
    deckLine(parent, water ? stone : steel, points[i - 1]!, points[i]!, 0.055, water ? 0.24 : 0.12, 0.09);
    if (live)
      deckLine(
        parent,
        water ? wetBlue : electricity,
        points[i - 1]!,
        points[i]!,
        0.116,
        water ? 0.13 : 0.06,
        0.053,
      );
  }
}

export function panel(
  parent: T.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  tilt = 0,
  mounted = true,
) {
  const roof = group(parent, x, y, z);
  roof.rotation.z = tilt;
  box(roof, mounted ? cream : wood, 0, 0, 0, w, 0.12, d);
  if (mounted) {
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 3; c++) {
        box(
          roof,
          (r + c) % 3 ? '#365d94' : '#477eaa',
          ((c - 1) * w) / 3,
          0.071,
          ((r - 1) * d) / 3,
          w / 3 - 0.04,
          0.035,
          d / 3 - 0.04,
        );
      }
  } else {
    for (const side of [-1, 1]) box(roof, cream, side * (w / 2 - 0.08), 0.09, 0, 0.08, 0.08, d);
    for (const side of [-1, 1]) box(roof, cream, 0, 0.09, side * (d / 2 - 0.08), w, 0.08, 0.08);
  }
  return roof;
}
export function cottage(parent: T.Object3D, x: number, z: number, width = 3.4, depth = 1.8, roof = true) {
  const house = group(parent, x, 0, z);
  box(house, stone, 0, 0.12, 0, width + 0.18, 0.24, depth + 0.16);
  box(house, '#edddbc', 0, 1.15, -depth / 2 + 0.08, width, 1.94, 0.17);
  for (const side of [-1, 1]) {
    box(house, '#e5cda9', side * (width / 2 - 0.08), 1.15, 0, 0.19, 1.94, depth);
    box(house, darkWood, side * (width / 2 - 0.08), 0.9, depth / 2, 0.12, 1.82, 0.14);
  }
  box(house, '#bc9870', 0, 0.25, 0, width - 0.22, 0.06, depth - 0.1);
  box(house, darkWood, 0, 2.05, depth / 2, width, 0.13, 0.15);
  if (roof) {
    for (const side of [-1, 1]) {
      const slab = box(
        house,
        '#98705b',
        (side * width) / 4,
        2.38,
        -depth * 0.29,
        Math.hypot(width / 2, 0.62),
        0.14,
        depth * 0.56,
      );
      slab.rotation.z = -side * Math.atan2(0.62, width / 2);
      for (let i = 0; i < 4; i++) {
        const at = (i - 1.5) * width * 0.12 + (side * width) / 4;
        const height = 2.74 - (Math.abs(at) * 1.24) / width;
        box(
          house,
          i % 2 ? '#85594e' : '#a8795d',
          at,
          height,
          -depth * 0.3,
          width * 0.125,
          0.06,
          depth * 0.54,
        ).rotation.z = slab.rotation.z;
      }
    }
  }
  for (const sx of [-1, 1]) {
    box(house, darkWood, sx * width * 0.3, 1.39, -depth / 2 + 0.19, 0.59, 0.7, 0.09);
    box(house, '#9ecbd0', sx * width * 0.3, 1.39, -depth / 2 + 0.25, 0.48, 0.59, 0.065);
    box(house, cream, sx * width * 0.3, 1.39, -depth / 2 + 0.29, 0.045, 0.56, 0.025);
    box(house, cream, sx * width * 0.3, 1.39, -depth / 2 + 0.29, 0.48, 0.045, 0.025);
  }
  return house;
}

export function clothesline(
  parent: T.Object3D,
  x: number,
  z: number,
  dry: boolean,
  sequence: number,
  width = 3.4,
) {
  const line = group(parent, x, 0, z);
  for (const side of [-1, 1]) {
    cylinder(line, darkWood, (side * width) / 2, 0.87, 0, 0.06, 1.73);
    cylinder(line, brass, (side * width) / 2, 1.73, 0, 0.09, 0.08);
  }
  rod(line, cream, new T.Vector3(-width / 2, 1.66, 0), new T.Vector3(width / 2, 1.66, 0), 0.023);
  const flags: T.Group[] = [];
  const colours = ['#d46b49', '#dabb46', '#5b9488', '#6484ae', '#c585a5'];
  for (let i = 0; i < 5; i++) {
    const flag = group(line, ((i - 2) * width) / 6, 1.63, 0);
    box(
      flag,
      dry ? colours[(i + sequence) % colours.length]! : '#7b979b',
      0,
      -0.27,
      0,
      width / 6 - 0.08,
      0.52,
      0.042,
    );
    box(flag, cream, 0, -0.06, 0.032, 0.065, 0.15, 0.055);
    flags.push(flag);
  }
  return {
    line,
    animate(t: number) {
      flags.forEach((flag, i) => (flag.rotation.x = (dry ? 0.42 : 0.12) * Math.sin(t * 3.2 + i)));
    },
  };
}

export function washer(parent: T.Object3D, x: number, z: number) {
  const machine = group(parent, x, 0, z);
  box(machine, '#dcd9bf', 0, 0.66, 0, 1.14, 1.28, 1.04);
  box(machine, steel, 0, 1.17, 0.54, 1.02, 0.22, 0.075);
  cylinder(machine, red, 0.32, 1.17, 0.59, 0.08, 0.09).rotation.x = Math.PI / 2;
  cylinder(machine, steel, 0, 0.64, 0.56, 0.41, 0.16, 0.41, 24).rotation.x = Math.PI / 2;
  const drum = group(machine, 0, 0.64, 0.65);
  cylinder(drum, '#79a9ab', 0, 0, 0, 0.32, 0.075, 0.32, 24).rotation.x = Math.PI / 2;
  for (let i = 0; i < 3; i++) {
    const cloth = group(drum);
    cloth.rotation.z = (i * Math.PI * 2) / 3;
    box(cloth, ['#d5c46f', '#ca794f', '#91c2b5'][i]!, 0, 0.14, 0.06, 0.19, 0.21, 0.04);
  }
  return { machine, drum };
}

export function turbine(parent: T.Object3D, x: number, z: number) {
  const tower = group(parent, x, 0, z);
  cylinder(tower, stone, 0, 0.12, 0, 0.67, 0.23, 0.56);
  cylinder(tower, cream, 0, 1.37, 0, 0.18, 2.3, 0.09);
  box(tower, steel, 0, 2.57, 0.08, 0.43, 0.28, 0.48);
  const rotor = group(tower, 0, 2.59, 0.37);
  rotor.name = 'Forecast rotor';
  cylinder(rotor, red, 0, 0, 0, 0.19, 0.18, 0.18).rotation.x = Math.PI / 2;
  for (let i = 0; i < 3; i++) {
    const arm = group(rotor);
    arm.rotation.z = (i * Math.PI * 2) / 3;
    box(arm, cream, 0, 0.56, 0, 0.13, 1.06, 0.085);
    box(arm, red, 0, 1.03, 0, 0.14, 0.19, 0.092);
  }
  const sock = group(tower, -1.08, .92, .92);
  cylinder(tower, steel, -1.08, .46, .92, .04, .92);
  for (let i = 0; i < 4; i++)
    cylinder(sock, i % 2 ? cream : red, i * 0.155, 0, 0, 0.12 - i * 0.016, 0.16).rotation.z = Math.PI / 2;
  return { tower, rotor, sock };
}

export function pump(parent: T.Object3D, x: number, z: number, big = false) {
  const body = group(parent, x, 0, z);
  box(body, stone, 0, 0.12, 0, 1.27, 0.24, 1.1);
  box(body, steel, 0, 0.44, 0, 1.04, 0.48, 0.8);
  const radius = big ? 0.26 : 0.19;
  cylinder(body, mint, 0, 0.89, 0, radius, 0.54);
  const piston = group(body, 0, 1.23, 0);
  cylinder(piston, brass, 0, 0, 0, radius * 0.47, 0.36);
  box(piston, steel, 0, 0.2, 0, 0.82, 0.12, 0.15);
  cylinder(body, red, 0.43, 0.89, 0.33, 0.29, 0.14).rotation.x = Math.PI / 2;
  cylinder(body, brass, 0.43, 0.89, 0.42, 0.07, 0.07).rotation.x = Math.PI / 2;
  return { body, piston };
}

export function tank(parent: T.Object3D, x: number, z: number, limit: number, litres: number, width = 1.48, externalGauge = false) {
  const container = group(parent, x, 0, z);
  const maxHeight = 1.64;
  box(container, stone, 0, 0.11, 0, width + 0.2, 0.21, 1.16);
  box(container, steel, 0, 0.23, -0.45, width, 0.12, 0.13);
  for (const side of [-1, 1]) {
    box(container, steel, side * (width / 2), 1.05, -0.48, 0.09, 1.65, 0.09);
    box(container, steel, side * (width / 2), 1.05, 0.48, 0.09, 1.65, 0.09);
    const glass = box(container, '#a9d3da', side * (width / 2), 1.05, 0, 0.06, 1.66, 0.97);
    glass.material.transparent = true;
    glass.material.opacity = 0.35;
  }
  box(container, steel, 0, 1.87, -0.48, width, 0.09, 0.095);
  const fluid = box(container, wetBlue, 0, 0.24 + maxHeight / 2, 0, width - 0.13, maxHeight, 0.88);
  fluid.material.transparent = true;
  fluid.material.opacity = 0.81;
  const float = box(container, cream, width / 2 - 0.045, 0.24, 0.48, 0.16, 0.08, 0.2);
  function fill(amount: number) {
    const height = Math.max(0.001, (maxHeight * Math.min(limit, Math.max(0, amount))) / limit);
    fluid.scale.y = height / maxHeight;
    fluid.position.y = 0.24 + height / 2;
    fluid.visible = amount > 0;
    float.position.y = 0.24 + height;
  }
  fill(litres);
  for (let n = 0; n <= limit; n++) {
    const y = 0.24 + (n * maxHeight) / limit;
    box(container, navy, width / 2 + 0.13, y, 0.5, n % 2 ? 0.12 : 0.22, 0.031, 0.045);
    if (!externalGauge && (limit <= 6 || n % 2 === 0)) {
      const label = group(container, width / 2 + 0.3, y, 0.53);
      label.rotation.x = Math.PI / 2;
      metres(label, n, 0, 0, 0, 0.17);
    }
  }
  if (!externalGauge) plaque(container, limit + ' litres', 0, 0.255, 0.77, width + 0.16);
  return { container, fill };
}
