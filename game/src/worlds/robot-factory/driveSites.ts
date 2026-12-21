import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { block, factoryRobot } from '@world/factoryRobot';
import { sculptGeometry, type SculptData } from '@world/sculpt';
import pine from '@world/sculpt/data/treePine.json';
import blossom from '@world/sculpt/data/treeBlossom.json';
import flowers from '@world/sculpt/data/flowerbed.json';
import daisies from '@world/sculpt/data/daisies.json';
import { paints } from '@core/session/factory';
import { paradeFrame } from '@core/session/factoryProjects';
import { yardStations, type Machine, type Part, type Yard } from '@core/session/factoryYard';

const navy = '#294650',
  iron = '#718a92',
  silver = '#b4cfcc',
  cream = '#fff1ce';
const wood = '#a97049',
  paleWood = '#d6a56c',
  darkWood = '#694f43';
const brass = '#de9737',
  gold = '#ffc45d',
  green = '#568967',
  teal = '#338f82';
const taupe = '#b9aa8e',
  stone = '#798b7d';
const stationColour: Record<Part, string> = { bolt: '#5889a4', cog: '#cb6e42', lamp: '#d9a33a' };
type Tick = (seconds: number) => void;
type Fitted = (kind: Part) => boolean;

function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
function box(
  parent: T.Object3D,
  c: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshStandardMaterial({ color: c }));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
function round(
  parent: T.Object3D,
  c: string,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  top = r,
  n = 20,
) {
  const mesh = new T.Mesh(new T.CylinderGeometry(top, r, h, n), new T.MeshStandardMaterial({ color: c }));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
function ring(
  parent: T.Object3D,
  c: string,
  x: number,
  y: number,
  z: number,
  radius: number,
  thickness: number,
) {
  const mesh = new T.Mesh(
    new T.TorusGeometry(radius, thickness, 8, 40),
    new T.MeshStandardMaterial({ color: c }),
  );
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
function lens(parent: T.Object3D, c: string, x: number, y: number, z: number, r: number, glow: boolean) {
  const mesh = new T.Mesh(
    new T.SphereGeometry(r, 16, 12),
    new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: glow ? 0.48 : 0, roughness: 0.5 }),
  );
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
function prop(parent: T.Object3D, data: SculptData, x: number, y: number, z: number, scale: number) {
  const mesh = new T.Mesh(
    sculptGeometry(data, { detail: 'lite' }).clone(),
    new T.MeshStandardMaterial({ vertexColors: true }),
  );
  mesh.position.set(x, y, z);
  mesh.scale.setScalar(scale);
  parent.add(mesh);
}

// Each stationary building (including plants) and each moving assembly is one
// vertex-coloured mesh. They own their geometry, and can be faded or disposed
// together when the keeper moves by or changes a saved build.
function bake(from: T.Group, to: T.Object3D) {
  const geometries: T.BufferGeometry[] = [];
  from.updateMatrixWorld(true);
  from.traverse((object) => {
    if (
      !(object instanceof T.Mesh) ||
      !(object.material instanceof T.MeshStandardMaterial || object.material instanceof T.MeshLambertMaterial)
    )
      return;
    const geometry = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone();
    geometry.applyMatrix4(object.matrixWorld);
    for (const name of Object.keys(geometry.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'color') geometry.deleteAttribute(name);
    }
    if (!geometry.hasAttribute('color')) {
      const colours = new Float32Array(geometry.getAttribute('position').count * 3);
      for (let i = 0; i < colours.length; i += 3) object.material.color.toArray(colours, i);
      geometry.setAttribute('color', new T.BufferAttribute(colours, 3));
    }
    geometries.push(geometry);
    object.geometry.dispose();
    object.material.dispose();
  });
  if (!geometries.length) return;
  const merged = mergeGeometries(geometries);
  geometries.forEach((geometry) => geometry.dispose());
  const mesh = new T.Mesh(merged, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  to.add(mesh);
}

function gear(parent: T.Object3D, colour: string) {
  round(parent, colour, 0, 0, 0, 0.39, 0.17, 0.39, 32).rotation.x = Math.PI / 2;
  for (let i = 0; i < 12; i++) {
    const spoke = group(parent);
    spoke.rotation.z = (i * Math.PI) / 6;
    block(spoke, colour, 0, 0.4, 0, 0.165, 0.2, 0.17, 0.025);
  }
  round(parent, '#ffc96d', 0, 0, 0.093, 0.3, 0.028).rotation.x = Math.PI / 2;
  ring(parent, brass, 0, 0, 0.115, 0.245, 0.023);
  round(parent, navy, 0, 0, 0.116, 0.125, 0.024, 0.125, 6).rotation.x = Math.PI / 2;
  round(parent, iron, 0, 0, 0.137, 0.067, 0.025).rotation.x = Math.PI / 2;
}

// These are deliberately larger than the robot's carried pieces, and the
// same silhouettes appear on the counters and the machine's fittings.
function displayPart(parent: T.Object3D, kind: Part, scale = 1) {
  const part = group(parent);
  part.scale.setScalar(scale);
  if (kind === 'bolt') {
    round(part, iron, 0, 0.37, 0, 0.135, 0.7);
    for (let i = 0; i < 6; i++) {
      const thread = ring(part, silver, 0, 0.1 + i * 0.082, 0, 0.145, 0.027);
      thread.rotation.x = Math.PI / 2 + 0.12;
    }
    round(part, '#92b2b8', 0, 0.72, 0, 0.29, 0.17, 0.29, 6);
    round(part, silver, 0, 0.819, 0, 0.24, 0.045, 0.24, 6);
  } else if (kind === 'cog') {
    gear(group(part, 0, 0.52, 0), gold);
  } else {
    round(part, navy, 0, 0.14, 0, 0.23, 0.25, 0.185, 12);
    for (let i = 0; i < 3; i++) round(part, silver, 0, 0.076 + i * 0.067, 0, 0.205, 0.035, 0.205, 12);
    round(part, brass, 0, 0.265, 0, 0.18, 0.09, 0.2);
    lens(part, '#ffe5a1', 0, 0.52, 0, 0.3, false).scale.y = 1.18;
    lens(part, '#fff9e4', -0.1, 0.65, 0.235, 0.068, false).scale.set(0.64, 1.15, 0.5);
  }
  return part;
}

function seedBox(parent: T.Object3D, x: number, y: number, z: number, full: boolean, size = 1) {
  const root = group(parent, x, y, z);
  root.scale.setScalar(size);
  box(root, darkWood, 0, 0.2, 0, 0.66, 0.36, 0.5);
  for (let i = 0; i < 3; i++) {
    for (const side of [-1, 1]) {
      box(root, i === 1 ? paleWood : wood, 0, 0.09 + i * 0.125, side * 0.26, 0.69, 0.11, 0.055);
      box(root, i === 1 ? paleWood : wood, side * 0.333, 0.09 + i * 0.125, 0, 0.055, 0.11, 0.5);
    }
  }
  for (const x of [-0.26, 0.26])
    for (const z of [-0.24, 0.24]) box(root, paleWood, x, 0.207, z, 0.08, 0.41, 0.08);
  box(root, cream, 0, 0.23, 0.296, 0.25, 0.13, 0.012);
  box(root, green, 0, 0.23, 0.307, 0.09, 0.065, 0.014).rotation.z = 0.42;
  if (full) {
    for (const dx of [-0.19, 0, 0.19]) {
      const sack = round(root, '#e3c58d', dx, 0.44, 0.015, 0.1, 0.24, 0.075, 10);
      sack.rotation.z = dx * 0.6;
      round(root, '#90694a', dx, 0.54, 0.015, 0.065, 0.035, 0.065, 10);
    }
  }
}

function foundation(parent: T.Group, colour = taupe) {
  block(parent, stone, 0, 0.035, 0, 4.06, 0.14, 3.45, 0.09);
  block(parent, colour, 0, 0.135, 0, 3.91, 0.12, 3.3, 0.07);
  for (const x of [-1.93, 1.93])
    for (let i = 0; i < 7; i++)
      box(parent, i % 2 ? '#d5c7aa' : '#a89c84', x, 0.205, i * 0.45 - 1.35, 0.085, 0.045, 0.42);
}

function border(parent: T.Group, yard: Yard, index: number) {
  for (const [i, x] of [-1.6, 1.6].entries()) {
    const plant = yard.border?.[index * 2 + i];
    const bed = group(parent, x, 0.19, 1.35);
    block(bed, darkWood, 0, 0.1, 0, 0.71, 0.2, 0.59, 0.07);
    box(bed, wood, 0, 0.197, 0, 0.67, 0.045, 0.56);
    box(bed, '#624637', 0, 0.224, 0, 0.56, 0.02, 0.45);
    if (plant) prop(bed, { pine, blossom, flowers }[plant], 0, 0.24, 0, plant === 'flowers' ? 0.4 : 0.31);
    else {
      for (const dx of [-0.18, 0.18]) prop(bed, daisies, dx, 0.24, 0.05, 0.48);
    }
  }
}

function window(parent: T.Object3D, x: number, y: number, z: number, angle = 0) {
  const root = group(parent, x, y, z);
  root.rotation.y = angle;
  block(root, darkWood, 0, 0, 0, 0.45, 0.57, 0.095, 0.07);
  block(root, '#497c89', 0, 0.015, 0.06, 0.34, 0.45, 0.04, 0.04);
  box(root, '#9dc8ce', -0.09, 0.11, 0.09, 0.1, 0.12, 0.012);
  box(root, cream, 0, 0, 0.09, 0.028, 0.44, 0.025);
  box(root, cream, 0, 0.025, 0.09, 0.34, 0.028, 0.025);
  block(root, cream, 0, -0.27, 0.045, 0.55, 0.07, 0.15);
}

function lantern(details: T.Group, moving: T.Object3D, x: number, y: number, z: number, on: boolean) {
  round(details, navy, x, y - 0.18, z, 0.15, 0.1, 0.18, 12);
  round(details, brass, x, y - 0.1, z, 0.19, 0.065, 0.19, 12);
  for (const a of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2])
    box(details, navy, x + 0.155 * Math.cos(a), y + 0.06, z + 0.155 * Math.sin(a), 0.033, 0.29, 0.033);
  round(details, navy, x, y + 0.23, z, 0.22, 0.17, 0.055, 12);
  round(details, brass, x, y + 0.33, z, 0.04, 0.07);
  const lamp = lens(moving, on ? '#ffda79' : '#637d82', x, y + 0.055, z, 0.167, on);
  lamp.scale.y = 0.86;
}

function mill(
  site: T.Group,
  fixed: T.Group,
  yard: Yard,
  colour: string,
  fitted: Fitted,
  running: boolean,
  ticks: Tick[],
) {
  const tower = group(fixed, 0, 0.19, -0.38);
  round(tower, stone, 0, 0.09, 0, 1.02, 0.18, 1.02, 12);
  round(tower, cream, 0, 1.29, 0, 0.9, 2.42, 0.62, 12);
  round(tower, '#b9a689', 0, 0.37, 0, 0.92, 0.12, 0.89, 12);
  round(tower, paleWood, 0, 2.38, 0, 0.71, 0.12, 0.73, 12);
  round(tower, darkWood, 0, 2.5, 0, 0.93, 0.15, 0.93, 12);
  round(tower, colour, 0, 2.93, 0, 0.93, 0.76, 0.1, 12);
  round(tower, brass, 0, 3.34, 0, 0.1, 0.12, 0.04, 12);
  for (let i = 0; i < 12; i++) {
    const at = (i * Math.PI) / 6;
    const rib = group(tower, Math.sin(at) * 0.54, 2.94, Math.cos(at) * 0.54);
    rib.rotation.y = at;
    box(rib, i % 2 ? paleWood : colour, 0, 0, 0, 0.035, 1.1, 0.045).rotation.x = 0.8;
  }
  for (const side of [-1, 1]) {
    window(tower, side * 0.65, 1.74, 0.32, (side * Math.PI) / 2.9);
    const cap = group(tower, side * 0.51, 0.63, 0.7);
    cap.rotation.y = side * 0.53;
    for (let i = 0; i < 3; i++) box(cap, '#ddccb0', 0, i * 0.21, (i % 2) * 0.015, 0.33, 0.09, 0.055);
  }
  block(tower, darkWood, 0, 0.6, 0.865, 0.75, 1.12, 0.16, 0.1);
  block(tower, colour, 0, 0.595, 0.945, 0.6, 0.98, 0.11, 0.07);
  for (const dx of [-0.17, 0, 0.17]) box(tower, '#76564c', dx, 0.52, 1.008, 0.014, 0.77, 0.012);
  block(tower, '#c5b18b', 0, 0.065, 1.03, 0.95, 0.09, 0.4, 0.06);
  round(tower, brass, 0.22, 0.59, 1.03, 0.055, 0.05).rotation.x = Math.PI / 2;
  // Open retaining bracket and its two bolt holes visibly close on fitting.
  const foot = group(tower, -0.49, 0.34, 0.84);
  block(foot, fitted('bolt') ? silver : iron, 0, 0.07, 0.04, 0.33, 0.46, 0.095, 0.025);
  for (const dy of [-0.055, 0.2]) {
    round(foot, fitted('bolt') ? silver : navy, 0, dy, 0.12, 0.08, 0.07, 0.08, 6).rotation.x = Math.PI / 2;
    if (fitted('bolt')) round(foot, brass, 0, dy, 0.165, 0.058, 0.034, 0.058, 6).rotation.x = Math.PI / 2;
  }
  const rotor = group(site, 0, 2.47, 0.59);
  const blades = new T.Group();
  for (let i = 0; i < 4; i++) {
    const wing = group(blades);
    wing.rotation.z = (i * Math.PI) / 2 + 0.56;
    block(wing, darkWood, 0, 0.8, 0, 0.14, 1.6, 0.16, 0.025);
    block(wing, cream, 0.22, 1.05, 0, 0.38, 1.02, 0.1, 0.045);
    box(wing, colour, 0.22, 1.49, 0.062, 0.37, 0.13, 0.045);
    for (const y of [0.68, 0.98, 1.28]) box(wing, paleWood, 0.22, y, 0.065, 0.39, 0.039, 0.035);
    box(wing, paleWood, 0.39, 1.04, 0.065, 0.035, 0.98, 0.03);
  }
  round(blades, iron, 0, 0, 0.03, 0.39, 0.18).rotation.x = Math.PI / 2;
  if (fitted('cog')) {
    gear(group(blades, 0, 0, 0.22), gold);
  } else {
    // An open, gold-rimmed circular socket in front of the idle sails.
    round(blades, navy, 0, 0, 0.156, 0.33, 0.052).rotation.x = Math.PI / 2;
    ring(blades, brass, 0, 0, 0.205, 0.31, 0.055);
    round(blades, silver, 0, 0, 0.22, 0.105, 0.14, 0.105, 6).rotation.x = Math.PI / 2;
    for (let i = 0; i < 8; i++) {
      const tooth = group(blades, 0, 0, 0.206);
      tooth.rotation.z = (i * Math.PI) / 4;
      box(tooth, gold, 0, 0.34, 0, 0.07, 0.1, 0.05);
    }
  }
  bake(blades, rotor);
  if (running) ticks.push((s) => (rotor.rotation.z = -s * 0.78));
  const lampStand = group(fixed, 1.25, 0.19, 0.35);
  round(lampStand, stone, 0, 0.08, 0, 0.23, 0.16, 0.18, 12);
  round(lampStand, navy, 0, 0.59, 0, 0.065, 1.12);
  lantern(fixed, site, 1.25, 1.13, 0.35, fitted('lamp'));
  seedBox(fixed, -1.32, 0.19, 0.35, yard.order === 'packed', 1.1);
}

function train(
  site: T.Group,
  fixed: T.Group,
  yard: Yard,
  colour: string,
  fitted: Fitted,
  running: boolean,
  ticks: Tick[],
) {
  // A little oval in a grassed display ground; sleepers, track and winding train
  // share the same ellipse so installing its gear has a direct visible result.
  round(fixed, '#8faa6d', 0, 0.21, -0.06, 1.7, 0.07, 1.7, 48).scale.z = 0.67;
  for (let i = 0; i < 34; i++) {
    const a = (i * Math.PI * 2) / 34;
    box(fixed, darkWood, 1.42 * Math.cos(a), 0.285, -0.08 + 0.92 * Math.sin(a), 0.28, 0.06, 0.14).rotation.y =
      -a;
  }
  for (const r of [1.31, 1.56]) {
    const rail = ring(fixed, iron, 0, 0.34, -0.08, r, 0.03);
    rail.rotation.x = Math.PI / 2;
    rail.scale.y = 0.65;
  }
  const centre = group(fixed, 0, 0.25, -0.1);
  prop(centre, flowers, 0.16, 0, -0.1, 0.58);
  prop(centre, daisies, -0.51, 0.02, 0.15, 0.58);
  block(centre, paleWood, 0.28, 0.1, 0.23, 0.52, 0.19, 0.35, 0.035);
  seedBox(centre, 0.3, 0.18, 0.23, false, 0.5);
  // Buffers and signal just behind the locomotive.
  round(fixed, navy, -1.71, 0.64, -0.65, 0.048, 0.86);
  block(fixed, cream, -1.71, 0.94, -0.65, 0.14, 0.28, 0.09, 0.025);
  round(fixed, running ? '#78bc7b' : '#db6650', -1.71, 0.99, -0.59, 0.074, 0.026).rotation.x = Math.PI / 2;
  const engine = group(site);
  const model = new T.Group();
  block(model, navy, 0, 0.18, 0, 0.51, 0.1, 0.96, 0.05);
  block(model, colour, 0, 0.29, 0, 0.5, 0.16, 0.86, 0.05);
  round(model, colour, 0, 0.47, 0.1, 0.2, 0.63).rotation.x = Math.PI / 2;
  for (const z of [-0.08, 0.31]) round(model, brass, 0, 0.47, z, 0.208, 0.026).rotation.x = Math.PI / 2;
  round(model, navy, 0, 0.47, 0.428, 0.18, 0.049).rotation.x = Math.PI / 2;
  round(model, iron, 0, 0.47, 0.457, 0.12, 0.025).rotation.x = Math.PI / 2;
  round(model, navy, 0, 0.71, 0.31, 0.076, 0.25, 0.105, 12);
  round(model, brass, 0, 0.84, 0.31, 0.115, 0.045, 0.115, 12);
  round(model, brass, 0, 0.7, -0.01, 0.095, 0.15, 0.065, 12);
  block(model, fitted('bolt') ? colour : iron, 0, 0.55, -0.27, 0.49, 0.42, 0.36, 0.035);
  if (fitted('bolt')) {
    block(model, cream, 0, 0.8, -0.27, 0.59, 0.095, 0.47, 0.045);
    for (const side of [-1, 1]) block(model, '#b3e0dd', side * 0.25, 0.61, -0.29, 0.03, 0.23, 0.24, 0.025);
  } else
    for (const side of [-1, 1])
      round(model, navy, side * 0.254, 0.55, -0.27, 0.067, 0.025, 0.067, 6).rotation.z = Math.PI / 2;
  for (const side of [-1, 1])
    for (const z of [-0.31, 0.31]) {
      round(model, fitted('cog') ? navy : iron, side * 0.28, 0.18, z, 0.15, 0.09).rotation.z = Math.PI / 2;
      round(model, fitted('cog') ? colour : navy, side * 0.33, 0.18, z, 0.105, 0.03).rotation.z = Math.PI / 2;
      if (fitted('cog')) round(model, gold, side * 0.35, 0.18, z, 0.033, 0.025).rotation.z = Math.PI / 2;
    }
  if (fitted('cog')) for (const side of [-1, 1]) box(model, silver, side * 0.347, 0.19, 0, 0.03, 0.045, 0.62);
  block(model, colour, 0, 0.18, 0.51, 0.65, 0.13, 0.08);
  for (const x of [-0.23, 0.23]) round(model, iron, x, 0.19, 0.58, 0.048, 0.06).rotation.x = Math.PI / 2;
  round(model, navy, 0, 0.5, 0.485, 0.11, 0.09).rotation.x = Math.PI / 2;
  if (fitted('lamp')) lens(engine, '#ffe5a1', 0, 0.5, 0.543, 0.087, true).scale.z = 0.48;
  bake(model, engine);
  const van = group(site);
  const carriage = new T.Group();
  block(carriage, teal, 0, 0.28, 0, 0.55, 0.19, 0.63, 0.035);
  block(carriage, paleWood, 0, 0.386, 0, 0.49, 0.1, 0.57, 0.035);
  for (const x of [-0.28, 0.28])
    for (const z of [-0.2, 0.2]) round(carriage, navy, x, 0.16, z, 0.135, 0.076).rotation.z = Math.PI / 2;
  seedBox(carriage, 0, 0.43, 0, yard.order === 'packed', 0.78);
  bake(carriage, van);
  function move(s: number) {
    const place = (obj: T.Group, a: number) => {
      obj.position.set(1.435 * Math.cos(a), 0.34, -0.08 + 0.933 * Math.sin(a));
      obj.rotation.y = Math.atan2(-1.435 * Math.sin(a), 0.933 * Math.cos(a));
    };
    place(engine, s);
    place(van, s - 0.69);
  }
  move(1.27);
  if (running) ticks.push((s) => move(1.27 + s * 0.88));
}

function garden(
  site: T.Group,
  fixed: T.Group,
  yard: Yard,
  colour: string,
  fitted: Fitted,
  running: boolean,
  ticks: Tick[],
) {
  for (const x of [-0.97, 0.97]) {
    block(fixed, darkWood, x, 0.315, 0.0, 1.42, 0.23, 1.66, 0.045);
    for (const dx of [-0.64, 0.64]) {
      box(fixed, colour, x + dx, 0.46, 0, 0.14, 0.31, 1.66);
      box(fixed, paleWood, x + dx, 0.63, 0, 0.2, 0.059, 1.76);
    }
    for (const z of [-0.8, 0.8]) {
      box(fixed, colour, x, 0.46, z, 1.42, 0.31, 0.14);
      box(fixed, paleWood, x, 0.63, z, 1.48, 0.059, 0.2);
      for (const dx of [-0.56, 0.56]) {
        box(fixed, fitted('bolt') ? brass : iron, x + dx, 0.48, z + 0.08, 0.1, 0.24, 0.045);
        round(fixed, fitted('bolt') ? gold : navy, x + dx, 0.49, z + 0.11, 0.04, 0.03, 0.04, 6).rotation.x =
          Math.PI / 2;
      }
    }
    box(fixed, '#78513b', x, 0.52, 0, 1.17, 0.08, 1.44);
    prop(fixed, flowers, x, 0.55, 0.3, 0.64);
    prop(fixed, fitted('bolt') ? flowers : daisies, x, 0.55, -0.39, fitted('bolt') ? 0.55 : 0.6);
    if (yard.order === 'grown') prop(fixed, x > 0 ? blossom : pine, x, 0.53, -0.33, 0.38);
    round(fixed, navy, x * 0.75, 0.74, 0.92, 0.048, 0.3);
    lantern(fixed, site, x * 0.75, 1.03, 0.92, fitted('lamp'));
  }
  round(fixed, iron, 0, 0.29, 0, 0.2, 0.2, 0.17, 12);
  round(fixed, teal, 0, 0.82, 0, 0.09, 1.1, 0.08);
  round(fixed, fitted('cog') ? brass : navy, 0, 1.33, 0, 0.18, 0.15, 0.18, 8);
  const head = group(site, 0, 1.43, 0);
  const sprinkler = new T.Group();
  if (fitted('cog')) {
    block(sprinkler, teal, 0, 0, 0, 1.66, 0.13, 0.11);
    for (const side of [-1, 1]) {
      block(sprinkler, brass, side * 0.83, -0.06, 0, 0.12, 0.2, 0.18);
      if (running)
        for (let i = 0; i < 8; i++) {
          round(
            sprinkler,
            '#a4e3ea',
            side * (0.83 + i * 0.062),
            -0.13 - i * 0.076,
            (i % 2) * 0.09,
            0.035,
            0.085,
            0.035,
            7,
          ).rotation.z = side * 0.3;
        }
    }
  } else {
    block(sprinkler, iron, 0, 0, 0, 0.3, 0.1, 0.16);
  }
  bake(sprinkler, head);
  if (running) ticks.push((s) => (head.rotation.y = 0.65 * Math.sin(s * 2)));
  seedBox(fixed, 0, 0.19, 1.35, yard.order === 'delivered' || yard.order === 'grown', 0.85);
}

function stall(fixed: T.Group, kind: Part) {
  const paint = stationColour[kind];
  const timber = '#a8764c';
  foundation(fixed, '#d1be9b');
  // A warm open-front parts shop, with the roof set back so the counter and
  // readily identifiable display part face the little robot on the path.
  block(fixed, timber, 0, 0.56, 0.2, 3.24, 0.78, 1.92, 0.075);
  for (let i = 0; i < 7; i++) {
    box(fixed, i % 2 ? paleWood : timber, 0, 0.27 + i * 0.102, 1.17, 3.11, 0.087, 0.033);
  }
  for (const x of [-1.32, 1.32]) {
    block(fixed, paint, x, 0.63, 1.18, 0.34, 0.61, 0.12, 0.035);
    box(fixed, cream, x, 0.69, 1.25, 0.19, 0.065, 0.025);
  }
  for (let i = 0; i < 7; i++)
    block(fixed, i % 2 ? '#ce9c66' : '#d9ad7c', 0, 1.0, i * 0.31 - 0.73, 3.5, 0.15, 0.298, 0.02);
  block(fixed, darkWood, 0, 0.94, 1.3, 3.47, 0.085, 0.1, 0.035);
  for (const x of [-1.48, 1.48]) {
    for (const z of [-1.33, 0.73]) {
      block(fixed, timber, x, 1.79, z, 0.16, 1.54, 0.16, 0.02);
      block(fixed, cream, x, 2.43, z, 0.21, 0.16, 0.21, 0.015);
    }
    box(fixed, darkWood, x, 2.47, -0.3, 0.18, 0.14, 2.25);
  }
  block(fixed, darkWood, 0, 1.82, -1.33, 2.88, 1.28, 0.14);
  for (let i = 0; i < 9; i++)
    box(fixed, i % 2 ? timber : '#ba8658', i * 0.311 - 1.244, 1.81, -1.22, 0.304, 1.22, 0.06);
  block(fixed, paleWood, 0, 1.65, -1.14, 2.85, 0.11, 0.34, 0.02);
  for (const x of [-0.96, 0, 0.96]) displayPart(group(fixed, x, 1.71, -1.04), kind, 0.6);
  for (const x of [-1.08, 1.08]) {
    seedBox(fixed, x, 1.075, -0.14, false, 0.8);
    const part = displayPart(group(fixed, x, 1.34, -0.1), kind, 0.51);
    part.rotation.y = x * -0.25;
  }
  // Oversized, tactile part on the shallow presentation tray at the counter.
  block(fixed, navy, 0, 1.105, 0.64, 1.42, 0.1, 0.85, 0.045);
  block(fixed, cream, 0, 1.163, 0.64, 1.28, 0.05, 0.72, 0.035);
  const sample = group(fixed, 0, 1.2, 0.64);
  if (kind === 'bolt') sample.rotation.z = -0.18;
  displayPart(sample, kind, 1.08);
  // Striped canvas and sewn fringe, with a pitched timber back underneath.
  const canopy = group(fixed, 0, 2.65, -0.27);
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * 0.397;
    const stripe = box(canopy, i % 2 ? cream : paint, x, 0.09, 0, 0.395, 0.12, 2.49);
    stripe.rotation.x = 0.25;
    block(canopy, i % 2 ? cream : paint, x, -0.27, 1.19, 0.395, 0.22, 0.08, 0.075);
  }
  box(fixed, timber, 0, 2.33, -1.35, 2.97, 0.09, 0.21);
  for (const x of [-1.64, 1.64]) {
    round(fixed, darkWood, x, 0.285, 1.36, 0.23, 0.18, 0.27);
    round(fixed, '#b87b51', x, 0.42, 1.36, 0.31, 0.12, 0.34);
    round(fixed, '#654634', x, 0.485, 1.36, 0.27, 0.04, 0.26);
    prop(fixed, daisies, x, 0.51, 1.36, 0.68);
  }
}

function projects(site: T.Group, fixed: T.Group, yard: Yard, machine: Machine, index: number, ticks: Tick[]) {
  const parade = yard.projects?.parade.installed;
  if (parade) {
    const lamps = [0, 1].map((i) => {
      const x = i === 0 ? -1.66 : 1.66;
      const colour = paints[parade.lamps[index * 2 + i]!]!;
      round(fixed, navy, x, 1.22, -1.42, 0.052, 2.05);
      round(fixed, brass, x, 2.32, -1.42, 0.1, 0.13);
      const lamp = lens(site, colour, x, 2.0, -1.42, 0.19, true);
      lamp.scale.y = 1.36;
      for (const y of [1.73, 2.27]) round(fixed, navy, x, y, -1.42, 0.135, 0.056, 0.17, 10);
      return lamp.material;
    });
    ticks.push((s) => {
      const beat = paradeFrame(parade.motion, Math.floor(s * 1.75));
      lamps.forEach((mat, i) => (mat.emissiveIntensity = beat[index * 2 + i] ? 1.35 : 0.06));
    });
  }
  const band = yard.projects?.band.installed;
  if (machine !== 'garden' || !band) return;
  block(fixed, darkWood, 0, 0.43, -1.25, 2.64, 0.39, 0.9, 0.045);
  block(fixed, paleWood, 0, 0.65, -1.25, 2.72, 0.08, 0.95, 0.035);
  const performers = band.instruments.map((instrument, i) => {
    const foot = group(site, (i - 1) * 0.83, 0.7, -1.28);
    const model = new T.Group();
    const musician = factoryRobot({ paint: [2, 0, 3][i]!, stripe: true, tank: false });
    musician.scale.setScalar(0.67);
    model.add(musician);
    if (instrument === 'drum') {
      round(model, '#d0684e', 0, 0.19, 0.29, 0.15, 0.25);
      round(model, cream, 0, 0.33, 0.29, 0.16, 0.05);
    } else if (instrument === 'bell') {
      round(model, gold, 0, 0.21, 0.29, 0.13, 0.19, 0.045);
      round(model, navy, 0, 0.34, 0.29, 0.036, 0.08);
    } else for (let j = -1; j <= 1; j++) round(model, brass, j * 0.092, 0.19, 0.31, 0.037, 0.19 + j * 0.05);
    bake(model, foot);
    return foot;
  });
  ticks.push((s) => {
    const beat = s * 2;
    const performer = band.beats[Math.floor(beat) % 4];
    performers.forEach((foot, i) => {
      const f = performer === i ? Math.sin(Math.PI * (beat % 1)) : 0;
      foot.position.y = 0.7 + f * 0.1;
      foot.rotation.z = (i === 1 ? -1 : 1) * f * 0.13;
    });
  });
}

export function driveSites(scene: T.Scene, yard: Yard, reduced: boolean) {
  const root = group(scene);
  const ticks: Tick[] = [];
  const sites = yardStations(yard).map((station, index) => {
    const site = group(root, ((index % 3) - 1) * 9, 0, index < 3 ? -5 : 5);
    site.name = station;
    const fixed = new T.Group();
    if (station === 'mill' || station === 'train' || station === 'garden') {
      const colour = paints[yard.colours[station]]!;
      const fitted = (part: Part) => yard.installed[station].includes(part);
      const running = yard.installed[station].length === 3 && !yard.paused.includes(station);
      const build = { mill, train, garden }[station];
      foundation(fixed);
      build(site, fixed, yard, colour, fitted, running, ticks);
      border(fixed, yard, index);
      projects(site, fixed, yard, station, index, ticks);
    } else stall(fixed, station);
    bake(fixed, site);
    return site;
  });
  return {
    root,
    sites,
    tick: (seconds: number) => {
      if (!reduced) for (const tick of ticks) tick(seconds);
    },
  };
}
