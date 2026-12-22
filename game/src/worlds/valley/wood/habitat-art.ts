import * as T from 'three';
import { bankFlower, box, cylinder, groundDisc, group, leaf, ring, sphere } from './scenery';
import { glade, ink, stamp, tag } from './field-art';

export const waterBlue = '#72b6bc';
export const deepWater = '#4c939d';
export const pottery = '#b28064';
const stoneColours = ['#a8b3ad', '#b6bbae', '#9aa7a0'];

export function streamGlade() {
  const scene = glade();
  groundDisc(scene, '#b5ba87', 0, 0, 5.8, 4.65, 0.08);
  for (const x of [-5.1, 5.1]) {
    for (let i = 0; i < 8; i++) {
      const z = -3.2 + i * 0.9;
      const rock = sphere(scene, stoneColours[i % 3]!, x + 0.25 * Math.sin(i * 3), 0.09, z, 0.22, 0.13, 0.18);
      rock.rotation.y = i;
    }
    for (let z = -3.4; z <= 2.6; z += 1.5) reeds(scene, x - Math.sign(x) * 0.1, z);
  }
  return scene;
}

export function reeds(scene: T.Group, x: number, z: number, scale = 1) {
  const plant = group(scene, x, 0.06, z);
  plant.scale.setScalar(scale);
  for (let i = 0; i < 5; i++) {
    const dx = (i - 2) * 0.075;
    const height = 0.44 + (i % 3) * 0.14;
    const stem = cylinder(plant, '#6b9968', dx, height / 2, 0.05 * Math.sin(i), 0.018, 0.024, height, 6);
    stem.rotation.z = (i - 2) * 0.12;
    cylinder(plant, '#8a6949', dx + (2 - i) * 0.023, height * 0.95, 0, 0.036, 0.044, 0.12, 8);
  }
  return plant;
}

export interface TankOptions {
  rim: number;
  level: number;
  mark?: number;
  firstMark?: number;
  width?: number;
  depth?: number;
  raised?: number;
  height?: number;
}
export function tank(scene: T.Group, x: number, z: number, options: TankOptions) {
  const { rim, level, mark, firstMark = 0, width = 2.8, depth = 1.8, raised = 0, height = 1.74 } = options;
  if (raised > 0) {
    const foundation = group(scene, x, 0, z);
    for (const side of [-1, 1])
      box(foundation, ink.bark, side * (width / 2 - 0.22), raised / 2, 0, 0.26, raised, depth + 0.07);
    box(foundation, ink.wood, 0, raised - 0.045, 0, width + 0.2, 0.09, depth + 0.16);
  }
  const model = group(scene, x, raised, z);
  model.name = 'Clear water model';
  const floor = 0.2;
  box(model, ink.bark, 0, 0.09, 0, width + 0.18, 0.18, depth + 0.18);
  box(model, '#b5a98f', 0, 0.19, 0, width, 0.07, depth);
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      box(model, ink.wood, (a * width) / 2, floor + height / 2, (b * depth) / 2, 0.13, height + 0.12, 0.13);
    }
  const panes: T.Mesh[] = [];
  for (const side of [-1, 1]) {
    panes.push(box(model, '#a8d5d0', (side * width) / 2, floor + height / 2, 0, 0.065, height, depth));
    panes.push(box(model, '#b4dad7', 0, floor + height / 2, (side * depth) / 2, width, height, 0.05));
    box(model, ink.wood, (side * width) / 2, floor + height + 0.025, 0, 0.135, 0.095, depth + 0.18);
    box(model, ink.wood, 0, floor + height + 0.025, (side * depth) / 2, width + 0.18, 0.095, 0.12);
  }
  panes.forEach((pane) => {
    const material = pane.material as T.MeshStandardMaterial;
    material.transparent = true;
    material.opacity = 0.24;
    material.depthWrite = false;
    pane.castShadow = false;
  });
  const step = height / rim;
  const levelY = (n: number) => floor + Math.min(rim, Math.max(0, n)) * step;
  const water = box(model, waterBlue, 0, floor, 0, width - 0.15, 1, depth - 0.12);
  (water.material as T.MeshStandardMaterial).transparent = true;
  (water.material as T.MeshStandardMaterial).opacity = 0.78;
  water.castShadow = false;
  const surface = group(model, 0, floor, 0);
  for (let i = 0; i < 7; i++) {
    box(
      surface,
      '#a9dcda',
      Math.sin(i * 4) * (width * 0.31),
      0.007,
      Math.cos(i * 3) * depth * 0.33,
      0.18 + (i % 3) * 0.08,
      0.012,
      0.035,
    );
  }
  const scale = group(model, -width / 2 + 0.24, 0, depth / 2 + 0.06);
  box(scale, ink.cream, 0, floor + height / 2, 0, 0.28, height + 0.045, 0.08);
  for (let n = 0; n <= rim; n++) {
    const labelled =
      n === rim || n === mark || (n >= firstMark && (n - firstMark) % Math.max(2, Math.ceil(rim / 6)) === 0);
    box(
      scale,
      n === mark ? ink.gold : ink.dark,
      0.03,
      levelY(n),
      0.05,
      labelled ? 0.23 : 0.12,
      n === mark ? 0.031 : 0.014,
      0.035,
    );
    if (labelled) {
      const marker = group(scale, -0.23, levelY(n), 0.075);
      marker.rotation.x = Math.PI / 2;
      tag(marker, n, 0, 0, 0, 0.145, n === mark ? ink.green : ink.dark);
    }
  }
  if (mark !== undefined) {
    box(model, ink.gold, 0.14, levelY(mark), depth / 2 + 0.06, width - 0.65, 0.033, 0.055);
    const pointer = group(model, width / 2 - 0.2, levelY(mark), depth / 2 + 0.1);
    pointer.rotation.x = Math.PI / 2;
    stamp(pointer, mark, 0, 0, 0, 0.19, ink.dark);
  }
  function show(n: number) {
    const y = levelY(n);
    water.visible = n > 0;
    water.scale.y = Math.max(0.001, y - floor);
    water.position.y = floor + (y - floor) * 0.5;
    surface.visible = n > 0;
    surface.position.y = y + 0.01;
  }
  show(level);
  return { model, levelY, show, floor, width, depth };
}

export function boat(parent: T.Group, x: number, y: number, z: number) {
  const craft = group(parent, x, y, z);
  craft.name = 'Floating leaf boat';
  groundDisc(craft, '#589050', 0, 0, 0.43, 0.29, 0.01);
  for (const side of [-1, 1]) {
    const edge = box(craft, '#83b468', 0, 0.065, side * 0.17, 0.62, 0.07, 0.06);
    edge.rotation.x = side * 0.4;
  }
  box(craft, '#a4c879', 0.01, 0.035, 0, 0.74, 0.035, 0.055);
  cylinder(craft, ink.bark, -0.05, 0.25, 0, 0.024, 0.028, 0.44, 6);
  const sail = sphere(craft, '#c3d77d', 0.09, 0.36, 0, 0.2, 0.17, 0.027);
  sail.rotation.z = -0.28;
  box(craft, ink.cream, 0.06, 0.35, 0.03, 0.03, 0.25, 0.02).rotation.z = 0.27;
  return craft;
}

export function canal(parent: T.Group, points: [number, number][], wet: boolean, width = 0.54) {
  const channel = group(parent);
  const moving: T.Mesh[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!,
      b = points[i]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const trench = group(channel, (a[0] + b[0]) / 2, 0.1, (a[1] + b[1]) / 2);
    trench.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]);
    box(trench, '#9b9680', 0, 0, 0, width + 0.23, 0.18, len + 0.12);
    box(trench, wet ? deepWater : '#8f927f', 0, 0.105, 0, width, 0.034, len + 0.04);
    for (const side of [-1, 1])
      box(trench, '#bbb7a0', side * (width / 2 + 0.05), 0.14, 0, 0.095, 0.12, len + 0.05);
    if (wet)
      for (let n = 0; n < Math.ceil(len / 0.5); n++) {
        const glint = box(
          trench,
          '#b7ded7',
          (n % 2 ? 1 : -1) * width * 0.21,
          0.134,
          -len / 2 + ((n + 0.5) * len) / Math.ceil(len / 0.5),
          0.06,
          0.015,
          0.24,
        );
        moving.push(glint);
      }
  }
  return {
    channel,
    animate(t: number) {
      moving.forEach((glint, i) => {
        glint.scale.z = 0.7 + 0.3 * Math.sin(t * 4 + i);
      });
    },
  };
}

export function dish(parent: T.Group, x: number, z: number, volume: number) {
  const model = group(parent, x, 0.06, z);
  cylinder(model, pottery, 0, 0.1, 0, 0.56, 0.43, 0.19, 18);
  cylinder(model, volume > 0 ? waterBlue : '#957662', 0, 0.2, 0, 0.48, 0.48, 0.035, 18);
  ring(model, '#e0b79b', 0, 0.23, 0, 0.52, 0.052);
  tag(model, volume, 0, 0.06, 0.66, 0.26);
  return model;
}

export function paddleWheel(parent: T.Group, x: number, z: number) {
  const stand = group(parent, x, 0.08, z);
  for (const side of [-1, 1]) {
    box(stand, ink.bark, side * 0.49, 0.36, 0, 0.13, 0.72, 0.73);
    box(stand, ink.wood, side * 0.49, 0.75, 0, 0.18, 0.11, 0.8);
  }
  const wheel = group(stand, 0, 0.65, 0);
  cylinder(wheel, ink.bark, 0, 0, 0, 0.08, 0.08, 1.14).rotation.z = Math.PI / 2;
  for (const side of [-1, 1]) {
    const band = ring(wheel, ink.wood, side * 0.34, 0, 0, 0.5, 0.065);
    band.rotation.set(0, Math.PI / 2, 0);
  }
  for (let i = 0; i < 8; i++) {
    const blade = group(wheel);
    blade.rotation.x = (i * Math.PI) / 4;
    box(blade, ink.wood, 0, 0.46, 0, 0.72, 0.12, 0.26);
  }
  return { stand, wheel };
}

export function shadeScreen(parent: T.Group, x: number, z: number, height = 2.45, width = 2.9, depth = 1.5) {
  const object = group(parent, x, 0, z);
  for (const side of [-1, 1]) {
    for (const back of [-1, 1])
      box(object, ink.wood, (side * width) / 2, height / 2, (back * depth) / 2, 0.1, height, 0.12);
    box(object, ink.bark, (side * width) / 2, height, 0, 0.11, 0.1, depth + 0.2);
  }
  // Woven slats leave the water gauge and front edge in view.
  for (let i = 0; i < 9; i++) {
    box(
      object,
      i % 2 ? '#819a62' : '#bca477',
      ((i - 4) * width) / 9,
      height,
      -0.09,
      width / 9 - 0.025,
      0.07,
      depth,
    );
  }
  for (const z of [-0.42, 0.42]) box(object, ink.cream, 0, height + 0.05, z, width + 0.08, 0.025, 0.04);
  return object;
}

export function meadowGrid() {
  const scene = glade();
  groundDisc(scene, '#b7b78a', 0, 0.05, 5.7, 4.3, 0.09);
  for (const x of [-5.1, 5.1]) {
    for (let i = 0; i < 5; i++) {
      reeds(scene, x, -3 + i * 1.45, 0.6);
      bankFlower(scene, x * 0.94, -2.7 + i * 1.39, ['#d59bb1', '#f4d277', '#faf0c3'][i % 3]!);
    }
  }
  return scene;
}

export function plotCell(parent: T.Group, x: number, z: number, size: number, colour: string) {
  const cell = group(parent, x, 0.1, z);
  box(cell, '#847658', 0, 0.052, 0, size - 0.055, 0.105, size - 0.055);
  box(cell, colour, 0, 0.119, 0, size - 0.105, 0.045, size - 0.105);
  return cell;
}

export function flowerPlug(parent: T.Group, x: number, z: number, i: number, scale = 1) {
  const plant = group(parent, x, 0.15, z);
  plant.scale.setScalar(scale);
  cylinder(plant, '#926d4a', 0, 0.06, 0, 0.27, 0.29, 0.12);
  const colours = ['#e7b76d', '#d48ab2', '#f1e7ad'];
  for (let k = 0; k < 3; k++) {
    const angle = (k * Math.PI * 2) / 3;
    const f = bankFlower(plant, Math.cos(angle) * 0.14, Math.sin(angle) * 0.14, colours[(i + k) % 3]!);
    f.scale.setScalar(0.86);
  }
  return plant;
}

export function hazel(parent: T.Group, x: number, z: number, scale = 1) {
  const sapling = group(parent, x, 0.13, z);
  sapling.scale.setScalar(scale);
  cylinder(sapling, '#896546', 0, 0.32, 0, 0.048, 0.075, 0.57, 7);
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    sphere(
      sapling,
      i % 2 ? '#709d52' : '#59894c',
      Math.cos(a) * 0.13,
      0.56 + (i % 3) * 0.07,
      Math.sin(a) * 0.13,
      0.21,
      0.23,
      0.19,
    );
  }
  return sapling;
}

export function benchSeat(parent: T.Group, x: number, z: number, scale = 1) {
  const sitter = group(parent, x, 0.14, z);
  sitter.scale.setScalar(scale);
  for (const side of [-1, 1]) box(sitter, ink.bark, side * 0.36, 0.18, 0, 0.11, 0.36, 0.42);
  box(sitter, ink.wood, 0, 0.4, 0, 0.93, 0.12, 0.48);
  box(sitter, '#ab865a', 0, 0.68, -0.19, 0.94, 0.27, 0.1).rotation.x = -0.16;
  return sitter;
}

export function ranger(parent: T.Group, x: number, z: number) {
  const person = group(parent, x, 0.17, z);
  for (const side of [-1, 1]) {
    box(person, ink.bark, side * 0.075, 0.13, 0, 0.12, 0.24, 0.14);
    sphere(person, '#645246', side * 0.078, 0.06, 0.06, 0.07, 0.06, 0.11);
  }
  box(person, '#688e72', 0, 0.35, 0, 0.29, 0.31, 0.19);
  sphere(person, '#dcb794', 0, 0.58, 0, 0.13, 0.13, 0.13);
  cylinder(person, ink.warm, 0, 0.68, 0, 0.17, 0.17, 0.045, 12);
  cylinder(person, '#ae915e', 0, 0.73, 0, 0.105, 0.126, 0.09, 12);
  box(person, ink.bark, 0, 0.35, -0.14, 0.22, 0.25, 0.13);
  return person;
}

export function pondMarker(scene: T.Group, x: number, z: number) {
  const pond = group(scene, x, 0, z);
  groundDisc(pond, '#c1b49a', 0, 0, 1.0, 0.66, 0.11);
  groundDisc(pond, waterBlue, 0, 0, 0.87, 0.53, 0.14);
  leaf(pond, -0.35, 0.16, 0.06, true).scale.setScalar(0.63);
  leaf(pond, 0.32, 0.16, -0.11).scale.setScalar(0.51);
  return pond;
}
