import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeSculpts, sculptGeometry, type Placed, type SculptData } from '@world/sculpt';
import oak from '@world/sculpt/data/treeOak.json';
import pine from '@world/sculpt/data/treePine.json';
import blossom from '@world/sculpt/data/treeBlossom.json';
import bush from '@world/sculpt/data/bush.json';
import grass from '@world/sculpt/data/grassTuft.json';
import daisies from '@world/sculpt/data/daisies.json';
import buttercups from '@world/sculpt/data/buttercups.json';
import crate from '@world/sculpt/data/crate.json';
import barrel from '@world/sculpt/data/barrel.json';
import sheep from '@world/sculpt/data/sheep.json';
import duck from '@world/sculpt/data/duck.json';
import scarecrow from '@world/sculpt/data/scarecrow.json';
import windmill from '@world/sculpt/data/windmill.json';
import windmillSails from '@world/sculpt/data/windmillSails.json';
import coopHouse from '@world/sculpt/data/coopHouse.json';
import chicken from '@world/sculpt/data/chicken.json';
import { factoryRobot } from '@world/factoryRobot';
import { t } from '@content/strings';
import type { LandView } from './land';
import { inLandmark, landmarks } from './landmarks';
import { festivalLength, flagColours, type Flag } from '@core/session/village';

export const palette = ['#287f6c', '#bf4836', '#336c85', '#d4a33e'];
export const material = (colour: string) => new T.MeshStandardMaterial({ color: colour, roughness: 0.84 });
export function box(
  root: T.Object3D,
  colour: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), material(colour));
  mesh.position.set(x, y, z);
  root.add(mesh);
  return mesh;
}
export function cylinder(
  root: T.Object3D,
  colour: string,
  x: number,
  y: number,
  z: number,
  top: number,
  bottom: number,
  h: number,
  sides = 20,
) {
  const mesh = new T.Mesh(new T.CylinderGeometry(top, bottom, h, sides), material(colour));
  mesh.position.set(x, y, z);
  root.add(mesh);
  return mesh;
}
function cluster(root: T.Object3D, x: number, z: number, scale = 1, angle = 0) {
  const group = new T.Group();
  group.position.set(x, 0, z);
  group.scale.setScalar(scale);
  group.rotation.y = angle;
  root.add(group);
  return group;
}
/** Bake opaque stationary pieces together to keep the many small architectural details inexpensive. */
function bake(root: T.Group, destination: T.Object3D) {
  root.updateMatrixWorld(true);
  const geometries: T.BufferGeometry[] = [];
  root.traverse((object) => {
    if (!(object instanceof T.Mesh) || !(object.material instanceof T.MeshStandardMaterial)) return;
    const geometry = (
      object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone()
    ).applyMatrix4(object.matrixWorld);
    const vertices = geometry.getAttribute('position').count;
    const colours = new Float32Array(vertices * 3);
    for (let i = 0; i < vertices; i++) object.material.color.toArray(colours, i * 3);
    geometry.setAttribute('color', new T.BufferAttribute(colours, 3));
    geometries.push(geometry);
    object.geometry.dispose();
    object.material.dispose();
  });
  if (geometries.length) {
    const geometry = mergeGeometries(geometries);
    const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
    destination.add(mesh);
    geometries.forEach((geometry) => geometry.dispose());
  }
}
const seedRandom = (initial: number) => {
  let seed = initial;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
};
export const riverX = (z: number) => -17 + 1.2 * Math.sin(z * 0.15) + 0.9 * Math.cos(z * 0.22);
function surface(scene: T.Scene, random: () => number, home = false) {
  const landWidth = home ? 200 : 150, landDepth = home ? 148 : 80;
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1536;
  const g = canvas.getContext('2d')!;
  g.setTransform(canvas.width / landWidth, 0, 0, canvas.height / landDepth, canvas.width / 2, canvas.height / 2);
  g.fillStyle = '#8cba68';
  g.fillRect(-landWidth / 2, -landDepth / 2, landWidth, landDepth);
  for (let i = 0; i < (home ? 1850 : 950); i++) {
    const x = (random() - 0.5) * landWidth,
      z = (random() - 0.5) * landDepth,
      r = 1.6 + random() * 5.6;
    const brush = g.createRadialGradient(x, z, 0, x, z, r);
    brush.addColorStop(0, i % 3 ? '#3e814d29' : '#f5e19260');
    brush.addColorStop(1, '#f5e19200');
    g.fillStyle = brush;
    g.fillRect(x - r, z - r, 2 * r, 2 * r);
  }
  // Winding stream that divides Little Acres from the village.
  const river = new Path2D();
  river.moveTo(riverX(-landDepth / 2), -landDepth / 2);
  for (let z = -landDepth / 2; z <= landDepth / 2; z += 0.35) river.lineTo(riverX(z), z);
  g.lineCap = 'round';
  g.lineWidth = 4.7;
  g.strokeStyle = '#769b6b';
  g.stroke(river);
  g.lineWidth = 3.8;
  g.strokeStyle = '#d2c68e';
  g.stroke(river);
  g.lineWidth = 3.38;
  g.strokeStyle = '#5aaeb6';
  g.stroke(river);
  g.lineWidth = 2.7;
  g.strokeStyle = '#6abeca';
  g.stroke(river);
  for (let i = 0; i < (home ? 310 : 205); i++) {
    const z = (random() - 0.5) * landDepth,
      x = riverX(z) + (random() - 0.5) * 2.1;
    g.strokeStyle = i % 3 ? '#a6e3df90' : '#e1f8e695';
    g.lineWidth = 0.06;
    g.beginPath();
    g.moveTo(x, z);
    g.lineTo(x + 0.22 + random() * 0.25, z + 0.04);
    g.stroke();
  }
  // Crops, paddocks and working yards, each bounded by field margins.
  function patch(x: number, z: number, w: number, h: number, c: string) {
    g.fillStyle = '#7da95f';
    g.beginPath();
    g.roundRect(x - 0.45, z - 0.45, w + 0.9, h + 0.9, 0.6);
    g.fill();
    g.fillStyle = c;
    g.beginPath();
    g.roundRect(x, z, w, h, 0.45);
    g.fill();
  }
  function crop(x: number, z: number, w: number, h: number, c: string, rows: string) {
    patch(x, z, w, h, c);
    for (let i = 0.55; i < w; i += 0.68) {
      g.strokeStyle = rows;
      g.lineWidth = 0.32;
      g.beginPath();
      g.moveTo(x + i, z + 0.5);
      g.lineTo(x + i, z + h - 0.5);
      g.stroke();
      g.strokeStyle = '#ffe9a238';
      g.lineWidth = 0.1;
      g.beginPath();
      g.moveTo(x + i + 0.15, z + 0.5);
      g.lineTo(x + i + 0.15, z + h - 0.5);
      g.stroke();
    }
  }
  crop(-28, -25, 8, 9, '#c59355', '#9b6945');
  crop(-42, 1, 11, 10, '#b8ad62', '#dac370');
  patch(-43, -20, 12, 10, '#a4c875');
  patch(-12, -13, 22, 14, '#d2b28a');
  patch(-11, 4, 14, 7, '#b9aa88');
  patch(10, -1, 13, 9, '#b5aa90');
  patch(27, -1, 14, 10, '#b5b0a0');
  patch(-9, -22, 16, 6, '#96b86a');
  patch(18, 15, 10, 10, '#a9c77a');
  if (home) {
    crop(-47, -33, 13, 8, '#b9be75', '#e2cd79');
    crop(-47, 17, 16, 11, '#b5c77c', '#8ba857');
    crop(-12, 16, 15, 11, '#c0ba79', '#ddce8b');
    patch(14, -29, 13, 11, '#a8c77c');
    crop(30, -27, 12, 11, '#bcb379', '#e0ce86');
    patch(31, 18, 13, 8, '#9ec16d');
  }
  // Give the loops two distinct landmarks, kept low so the entire train
  // remains visible on the far arc even on a narrow screen.
  crop(-63, -25, 13, 8, '#b9b262', '#e0c56e');
  crop(48, -8, 13, 10, '#a1be70', '#789b5a');
  crop(47, 21, 15, 8, '#d6ac67', '#b18151');
  for (const [size, colour] of [[3.2, '#77994d'], [2.95, '#e3c57e'], [2.65, '#57a7ad'], [2.35, '#75c7cd']] as const) {
    g.fillStyle = colour;
    g.beginPath();
    g.ellipse(-52.6, -9, size, size * 0.74, -0.36, 0, Math.PI * 2);
    g.fill();
  }
  const roads = new Path2D();
  roads.moveTo(-23, -12);
  roads.quadraticCurveTo(-27, -10, -35, -12);
  roads.moveTo(-10, -5);
  roads.lineTo(10, -5);
  roads.moveTo(-1, -14);
  roads.quadraticCurveTo(0, -6, -2, 1);
  roads.moveTo(11, 3);
  roads.lineTo(22, 3);
  roads.moveTo(27, 5);
  roads.lineTo(40, 5);
  if (home) {
    // The outlying work sites follow the grain of the same landscape, using
    // the river jetty, woodland track and country lanes between working yards.
    roads.moveTo(-34, 11.2);
    roads.quadraticCurveTo(-30, 12.1, -27.4, 15.2);
    roads.lineTo(landmarks['builders-yard'][0] - 3.8, landmarks['builders-yard'][1]);
    roads.moveTo(-22, 12.6);
    roads.quadraticCurveTo(-21.5, 11.2, -19.8, 11.2);
    roads.moveTo(-14.6, 11.2);
    roads.quadraticCurveTo(-12.1, 10.8, -11.8, 7.4);
    roads.lineTo(-10.6, 4.2);
    roads.moveTo(-1, -14);
    roads.quadraticCurveTo(-2.9, -17.5, -3.0, -21.5);
    roads.moveTo(9.5, -9.7);
    roads.quadraticCurveTo(13.2, -13.0, 16.8, -18.1);
    roads.lineTo(landmarks['power-planet'][0] - 4.4, landmarks['power-planet'][1]);
    roads.moveTo(21.9, 7.6);
    roads.quadraticCurveTo(21.8, 13.7, 24.4, 16.7);
    roads.quadraticCurveTo(26.6, 19.9, 28.8, 22.2);
    roads.lineTo(landmarks['moon-base'][0] - 3.8, landmarks['moon-base'][1]);
  }
  g.lineWidth = 2.25;
  g.strokeStyle = '#a68d67';
  g.stroke(roads);
  g.lineWidth = 1.92;
  g.strokeStyle = '#e3c6a0';
  g.stroke(roads);
  for (let i = 0; i < (home ? 48000 : 26500); i++) {
    const x = (random() - 0.5) * landWidth,
      z = (random() - 0.5) * landDepth;
    if (Math.abs(x - riverX(z)) < 1.8) continue;
    g.fillStyle = i % 3 ? '#427d4940' : '#fff2b44e';
    g.beginPath();
    g.ellipse(x, z, 0.035 + random() * 0.06, 0.025 + random() * 0.04, random() * 6, 0, Math.PI * 2);
    g.fill();
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  const floor = new T.Mesh(new T.PlaneGeometry(landWidth, landDepth), new T.MeshLambertMaterial({ map: texture }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  return texture;
}

function shadow(root: T.Object3D, x: number, z: number, w: number, d: number) {
  box(root, '#75965a', x, 0.012, z, w, 0.018, d);
}
function roof(root: T.Object3D, width: number, length: number, height: number, colour: string, pitch = 0.5) {
  const a = Math.atan(pitch),
    slope = width / 2 / Math.cos(a) + 0.24;
  for (const side of [-1, 1]) {
    box(
      root,
      colour,
      (side * width) / 4,
      height + (width * pitch) / 4,
      0,
      slope,
      0.15,
      length + 0.48,
    ).rotation.z = -side * a;
  }
  box(root, '#9b6650', 0, height + (width * pitch) / 2 + 0.08, 0, 0.17, 0.16, length + 0.6);
}
function house(
  parent: T.Object3D,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  wall: string,
  cap: string,
  scale = 1,
  angle = 0,
) {
  const root = cluster(parent, x, z, scale, angle);
  shadow(root, 0.15, 0.15, w + 0.5, d + 0.5);
  box(root, '#b49c7f', 0, 0.16, 0, w + 0.13, 0.32, d + 0.13);
  box(root, wall, 0, h / 2 + 0.25, 0, w, h, d);
  const gable = new T.Shape();
  gable.moveTo(-w / 2, 0);
  gable.lineTo(w / 2, 0);
  gable.lineTo(0, w * 0.25);
  gable.lineTo(-w / 2, 0);
  const gableMesh = new T.Mesh(
    new T.ExtrudeGeometry(gable, { depth: d, bevelEnabled: false }),
    material(wall),
  );
  gableMesh.position.set(0, h + 0.25, -d / 2);
  root.add(gableMesh);
  roof(root, w, d, h + 0.25, cap);
  box(root, '#754e43', w * 0.27, h + w * 0.21 + 0.25, -d * 0.23, 0.42, 0.93, 0.45);
  box(root, '#bd795c', w * 0.27, h + w * 0.21 + 0.72, -d * 0.23, 0.53, 0.17, 0.55);
  box(root, '#7b5c46', 0, 0.67, d / 2 + 0.035, 0.66, 1.32, 0.08);
  box(root, '#c29467', 0.24, 0.69, d / 2 + 0.09, 0.08, 0.08, 0.08);
  const window = (px: number, py: number, pz: number, angle = 0) => {
    const group = cluster(root, px, pz, 1, angle);
    box(group, '#fff1c6', 0, py, 0, 0.72, 0.83, 0.085);
    box(group, '#548a91', 0, py, 0.055, 0.52, 0.63, 0.045);
    box(group, '#fff4d2', 0, py, 0.084, 0.07, 0.64, 0.04);
    box(group, '#fff4d2', 0, py, 0.088, 0.53, 0.07, 0.04);
    box(group, '#c0a68c', 0, py - 0.43, 0.03, 0.81, 0.09, 0.21);
  };
  for (const side of [-1, 1]) {
    window(side * w * 0.31, 1.1, d / 2 + 0.025);
    if (h > 2.5) window(side * w * 0.31, 2.34, d / 2 + 0.025);
    for (const z of [-d * 0.28, d * 0.28]) window((side * w) / 2 + 0.025, 1.18, z, (side * Math.PI) / 2);
  }
  box(root, '#c0a080', 0, 0.075, d / 2 + 0.19, 0.93, 0.15, 0.46);
  return root;
}
function lamp(root: T.Object3D, x: number, z: number) {
  cylinder(root, '#435c58', x, 1.04, z, 0.045, 0.07, 1.94, 12);
  cylinder(root, '#435c58', x, 0.13, z, 0.14, 0.2, 0.26, 12);
  box(root, '#f8dc90', x, 2.03, z, 0.27, 0.33, 0.27);
  cylinder(root, '#3a5a58', x, 2.25, z, 0.04, 0.23, 0.18, 4).rotation.y = Math.PI / 4;
}
function fence(root: T.Object3D, x: number, z: number, length: number, angle = 0) {
  const group = cluster(root, x, z, 1, angle);
  for (let i = 0; i <= Math.floor(length / 0.9); i++)
    box(group, '#e2c59a', -length / 2 + i * 0.9, 0.42, 0, 0.096, 0.84, 0.12);
  for (const y of [0.28, 0.58]) box(group, '#c2a277', 0, y, 0, length, 0.1, 0.1);
}
function sign(scene: T.Scene, key: string, x: number, y: number, z: number, w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 96;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#315f5a';
  g.fillRect(0, 0, 480, 96);
  g.strokeStyle = '#e9d5ab';
  g.lineWidth = 5;
  g.strokeRect(5, 5, 470, 86);
  g.font = 'bold 48px system-ui,sans-serif';
  g.fillStyle = '#fff3d8';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(t(key), 240, 49, 438);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  const sign = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: texture }));
  sign.position.set(x, y, z);
  scene.add(sign);
  return texture;
}
function station(root: T.Object3D) {
  box(root, '#a99b89', -2, 0.12, 0.15, 11.5, 0.24, 2);
  box(root, '#e7d3a6', -2, 0.245, 1.12, 11.5, 0.045, 0.14);
  const main = house(root, -2, -2.1, 4.7, 2.8, 2.45, '#e4ba85', '#4e7776');
  box(main, '#2e655f', 0, 2.12, 1.47, 2.8, 0.38, 0.15);
  for (const x of [-2.7, 2.7]) {
    box(main, '#c6a37c', x, 0.86, 1.83, 0.13, 1.72, 0.14);
    box(main, '#c6a37c', x, 0.86, 2.75, 0.13, 1.72, 0.14);
  }
  box(main, '#456e6a', 0, 1.86, 2.1, 5.8, 0.13, 1.68).rotation.x = 0.15;
  for (let i = 0; i < 9; i++)
    box(main, i % 2 ? '#f0d3ac' : '#446e6b', (i - 4) * 0.63, 1.72, 2.91, 0.57, 0.2, 0.09);
  for (const x of [-6.6, 2.7]) lamp(root, x, 0.25);
  for (const x of [-6.1, 2.4]) {
    box(root, '#77614c', x, 0.48, 0.45, 1.25, 0.12, 0.35);
    box(root, '#2e5c5b', x, 0.34, 0.45, 0.13, 0.28, 0.3);
    box(root, '#77614c', x, 0.78, 0.27, 1.25, 0.15, 0.12);
  }
}
function signalPlant(root: T.Object3D) {
  const tower = cluster(root, 7.6, -0.2);
  shadow(tower, 0.2, 0.1, 2.5, 2.2);
  box(tower, '#a75e45', 0, 0.75, 0, 1.86, 1.5, 1.8);
  box(tower, '#f1d7a4', 0, 2.07, 0, 2.15, 1.25, 2);
  roof(tower, 2.25, 2, 2.72, '#496a65');
  box(tower, '#2e5f5b', 0, 0.52, 1, 0.64, 1.0, 0.09);
  for (let i = 0; i < 3; i++) {
    box(tower, '#3f7779', (i - 1) * 0.64, 2.14, 1.01, 0.49, 0.83, 0.08);
    box(tower, '#f8e9c7', (i - 1) * 0.64, 2.14, 1.065, 0.047, 0.84, 0.04);
    box(tower, '#f8e9c7', (i - 1) * 0.64, 2.14, 1.09, 0.5, 0.047, 0.04);
    box(tower, '#3e7679', 1.09, 2.14, (i - 1) * 0.63, 0.06, 0.83, 0.49);
  }
  box(tower, '#785749', 0, 1.48, 1.06, 2.3, 0.15, 0.19);
  for (let i = 0; i < 7; i++) box(tower, '#9d7454', 1.48, 0.12 + i * 0.2, 1.3 - i * 0.21, 0.58, 0.12, 0.3);
  box(root, '#e0cfc0', 7.6, 0.17, 2.12, 0.56, 0.34, 0.6);
  cylinder(root, '#3b5552', 7.6, 1.35, 2.12, 0.095, 0.12, 2.5);
  box(root, '#334b47', 7.6, 2.58, 2.12, 0.34, 0.78, 0.36);
  box(root, '#273f3c', 7.6, 2.85, 2.36, 0.43, 0.08, 0.21);
  box(root, '#273f3c', 7.6, 2.5, 2.36, 0.43, 0.08, 0.21);
}
function goods(root: T.Object3D) {
  const yard = cluster(root, -7.5, 6.4);
  box(yard, '#b7a289', 0, 0.13, 0, 7.6, 0.26, 3.6);
  box(yard, '#e1c6a0', 0, 0.27, -1.7, 7.6, 0.035, 0.14);
  const shed = house(yard, -2.5, 1.2, 2.4, 2, 1.7, '#ab7c55', '#5c7871', 1, Math.PI);
  box(shed, '#5b6154', 0, 0.74, -1.025, 1.45, 1.45, 0.07);
  for (const [x, z, y] of [
    [-0.8, 0.65, 0.55],
    [-0.1, 0.65, 0.55],
    [-0.45, 0.65, 1.02],
    [0.2, -0.3, 0.55],
  ] as const) {
    box(yard, '#b6814c', x, y, z, 0.64, 0.47, 0.62);
    box(yard, '#d6a568', x, y + 0.24, z, 0.66, 0.065, 0.65);
    for (const dx of [-0.23, 0.23]) {
      box(yard, '#895d3e', x + dx, y, z + 0.318, 0.11, 0.49, 0.035);
      box(yard, '#895d3e', x + dx, y + 0.255, z, 0.1, 0.05, 0.65);
    }
  }
  for (const x of [0.8, 1.35]) {
    cylinder(yard, '#b89361', x, 0.57, 1.22, 0.26, 0.29, 0.6, 14);
    for (const y of [0.36, 0.77]) cylinder(yard, '#776a52', x, y, 1.22, 0.29, 0.29, 0.075, 14);
  }
  const crane = cluster(yard, 2.25, 0.4);
  box(crane, '#677168', 0, 0.24, 0, 1.35, 0.48, 1.35);
  cylinder(crane, '#ad773f', 0, 1.64, 0, 0.18, 0.26, 2.7, 6);
  const arm = box(crane, '#dcac50', -0.9, 3.1, 0, 3.5, 0.17, 0.26);
  arm.rotation.z = -0.09;
  box(crane, '#b67a3f', 0.1, 3.3, 0, 0.27, 0.61, 0.29);
  cylinder(crane, '#504c44', -2.38, 2.52, 0, 0.023, 0.023, 1.4, 8);
  box(crane, '#4e534a', -2.38, 1.83, 0, 0.19, 0.19, 0.19);
}
function depot(root: T.Object3D) {
  const shed = cluster(root, 15.1, 3.1);
  shadow(shed, 0.2, 0.4, 7.6, 5.5);
  box(shed, '#b46e4f', 0, 1.55, 0, 7, 3.1, 4.9);
  box(shed, '#e0a975', 0, 2.75, 2.5, 7.04, 0.45, 0.18);
  roof(shed, 7, 4.9, 3.1, '#567570', 0.26);
  for (const x of [-2.2, 0, 2.2]) {
    box(shed, '#2e494a', x, 1.2, 2.49, 1.66, 2.35, 0.12);
    box(shed, '#527b78', x, 1.27, 2.58, 1.35, 2.15, 0.14);
    for (const y of [0.53, 1.3, 2]) box(shed, '#365b58', x, y, 2.67, 1.35, 0.075, 0.07);
    box(shed, '#d6bb91', x, 2.48, 2.58, 1.74, 0.18, 0.19);
  }
  for (const x of [-3.52, 3.52])
    for (const z of [-1.45, 0.8]) {
      box(shed, '#e4cca4', x, 1.86, z, 0.12, 1.1, 0.9);
      box(shed, '#3d747b', x * 1.017, 1.86, z, 0.1, 0.88, 0.69);
    }
  const tank = cluster(root, 21, 4.8);
  for (const x of [-0.6, 0.6]) for (const z of [-0.6, 0.6]) box(tank, '#675748', x, 1.2, z, 0.18, 2.4, 0.18);
  cylinder(tank, '#50857f', 0, 2.8, 0, 0.98, 0.98, 1.2);
  cylinder(tank, '#446f69', 0, 3.45, 0, 0.78, 1.06, 0.18);
  cylinder(tank, '#385b58', 0.85, 1.93, 0, 0.06, 0.07, 1.5);
  box(tank, '#385b58', 0.42, 2.68, 0, 0.92, 0.15, 0.15);
}
function factory(root: T.Object3D) {
  const workshop = cluster(root, 34.6, 3.8);
  shadow(workshop, 0, 0.3, 10.4, 6.3);
  box(workshop, '#dfc2a0', 0, 1.73, 0, 9.7, 3.35, 5.8);
  box(workshop, '#446b6a', 0, 2.9, 2.94, 9.72, 0.43, 0.12);
  box(workshop, '#587d78', 0, 3.43, 0, 10, 0.32, 6.08);
  for (const x of [-3.2, 0, 3.2]) {
    box(workshop, '#526f71', x, 1.9, 2.95, 2.3, 1.35, 0.09);
    box(workshop, '#8fc5cf', x, 2.0, 3.01, 2.1, 1.1, 0.07);
    for (const dx of [-0.55, 0.55]) box(workshop, '#466e70', x + dx, 2.0, 3.05, 0.07, 1.12, 0.07);
  }
  box(workshop, '#3d706d', 0, 0.82, 2.99, 2.8, 1.64, 0.16);
  box(workshop, '#e1a65d', 0, 1.71, 3.02, 2.9, 0.2, 0.3);
  for (const x of [-3.45, 3.45]) {
    cylinder(workshop, '#b57657', x, 4.55, -1.65, 0.34, 0.46, 3.61);
    cylinder(workshop, '#764e43', x, 6.34, -1.65, 0.43, 0.43, 0.18);
    cylinder(workshop, '#deb48c', x, 5.52, -1.65, 0.4, 0.43, 0.24);
  }
  for (let i = 0; i < 3; i++) {
    box(workshop, '#8ed0cb', -2.7 + i * 2.7, 3.69, 0.32, 2.2, 0.2, 2.8).rotation.x = 0.14;
  }
  fence(root, 39.5, 7.6, 3.6);
}
function farm(root: T.Object3D) {
  const barn = house(root, -34.3, -15.6, 5.8, 4.5, 2.9, '#b96948', '#915140');
  box(barn, '#634535', 0, 0.97, 2.3, 2.7, 1.94, 0.15);
  for (const x of [-0.66, 0.66]) {
    box(barn, '#ab7150', x, 0.98, 2.41, 1.23, 1.82, 0.075);
    box(barn, '#e5cb9c', x, 0.98, 2.46, 1.26, 0.09, 0.07).rotation.z = x < 0 ? 0.8 : -0.8;
  }
  box(barn, '#e4c093', 0, 2.52, 2.31, 1.3, 0.68, 0.11);
  house(root, -39.4, -12.9, 3.5, 3.1, 2.22, '#f0d8a7', '#a85e49', 0.88);
  fence(root, -39, -20.1, 7);
  fence(root, -42.5, -16.7, 6.8, Math.PI / 2);
  fence(root, -35.5, -20.8, 6.3, Math.PI / 2);
  fence(root, -36, 1.05, 10.6);
  fence(root, -41.4, 5.8, 10, Math.PI / 2);
  fence(root, -30.8, 5.8, 10, Math.PI / 2);
  for (const x of [-40, -30]) lamp(root, x, -10.8);
}
function village(root: T.Object3D) {
  house(root, -8.9, -9.8, 3.4, 3, 2.5, '#f3d9ab', '#b06051', 1, -0.07);
  house(root, -4.55, -11.4, 3.8, 3, 2.75, '#edc795', '#99715b');
  house(root, 0.25, -11.3, 3.8, 3.1, 2.7, '#f3ddbd', '#6a8b83');
  house(root, 5.1, -10.5, 3.6, 2.9, 2.4, '#e9be9d', '#af6355', 0.9, 0.08);
  house(root, 8.0, -7.8, 3.3, 3.1, 2.3, '#f1daae', '#638579', 0.94, -0.11);
  house(root, -9.2, -5.9, 2.6, 2.4, 2.32, '#e0c9aa', '#6a827f', 0.84);
  // Village green: stone fountain, flower beds, and a striped market shelter.
  const centre = cluster(root, -1.35, -6.7);
  cylinder(centre, '#ccba94', 0, 0.12, 0, 1.44, 1.52, 0.24, 20);
  cylinder(centre, '#8eaaae', 0, 0.28, 0, 1.22, 1.22, 0.16, 24);
  cylinder(centre, '#cdbb9a', 0, 0.47, 0, 0.23, 0.29, 0.61, 16);
  cylinder(centre, '#ccba98', 0, 0.82, 0, 0.69, 0.39, 0.17, 24);
  cylinder(centre, '#7fa5aa', 0, 0.91, 0, 0.56, 0.56, 0.05, 24);
  for (const x of [-4.25, 3.0]) lamp(root, x, -5.5);
  const market = cluster(root, 3.35, -6.85);
  box(market, '#a67c53', 0, 0.82, 0, 2.65, 0.17, 1.15);
  for (const x of [-1.21, 1.21])
    for (const z of [-0.48, 0.48]) box(market, '#886a48', x, 1.16, z, 0.11, 2.32, 0.11);
  for (let i = 0; i < 8; i++) {
    const c = i % 2 ? '#f8e4b3' : '#b95143';
    box(market, c, (i - 3.5) * 0.36, 2.1, 0.32, 0.36, 0.12, 1.22).rotation.x = 0.22;
    box(market, c, (i - 3.5) * 0.36, 1.93, 0.93, 0.36, 0.24, 0.08);
  }
  for (const x of [-2.6, 0]) box(market, '#927252', x, 0.23, 1.25, 0.72, 0.46, 0.68);
  for (const x of [-6.1, 7]) {
    box(root, '#956e51', x, 0.48, -4.7, 1.2, 0.14, 0.34);
    for (const dx of [-0.45, 0.45]) box(root, '#6f6250', x + dx, 0.23, -4.7, 0.12, 0.45, 0.32);
  }
}

/** Neighbours moving between their homes make a quiet village feel inhabited. */
function villageNeighbours(scene: T.Scene) {
  const neighbours = [
    { x: -4.85, z: -5.35, endX: -3.1, colour: '#a64e47', skin: '#bf8c65', hair: '#5b4035' },
    { x: 5.2, z: -4.3, endX: 1.1, colour: '#4c8a81', skin: '#e7bb93', hair: '#82573b' },
    { x: 3.6, z: -8.5, endX: 6.5, colour: '#dfaa43', skin: '#a86b46', hair: '#513b32' },
  ].map(({ x, z, endX, colour, skin, hair }, i) => {
    const person = cluster(scene, x, z);
    const legs = [-0.12, 0.12].map(dx => {
      const leg = cluster(person, dx, 0);
      leg.position.y = 0.39;
      box(leg, '#55656a', 0, -0.17, 0, 0.16, 0.34, 0.18);
      box(leg, '#624939', 0, -0.34, 0.045, 0.19, 0.12, 0.27);
      return leg;
    });
    cylinder(person, colour, 0, 0.62, 0, 0.24, 0.29, 0.49, 10);
    for (const side of [-1, 1]) {
      box(person, colour, side * 0.29, 0.63, 0, 0.15, 0.37, 0.17).rotation.z = side * 0.15;
      box(person, skin, side * 0.32, 0.43, 0, 0.14, 0.15, 0.14);
    }
    const head = new T.Mesh(new T.SphereGeometry(0.235, 12, 9), material(skin));
    head.position.y = 1.06;
    person.add(head);
    const cap = new T.Mesh(new T.SphereGeometry(0.24, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.55), material(hair));
    cap.position.y = 1.1;
    person.add(cap);
    const parcel = cluster(person, 0, .39);
    box(parcel, '#ac7038', 0, .64, 0, .62, .27, .4);
    for (const dx of [-.16, .16]) {
      const piece = new T.Mesh(new T.SphereGeometry(.13, 8, 6), material(['#8bca53','#cf5433','#8096ae'][i]!));
      piece.position.set(dx,.81,0);
      parcel.add(piece);
    }
    return { x, z, endX, person, legs, i, parcel, site: (['seeds','produce','parts'] as const)[i]! };
  });
  const animateVillage = (seconds: number) => neighbours.forEach(({ x, z, endX, person, legs, i }) => {
    const phase = (seconds * .28 + i * 1.4) % (2 * Math.PI);
    const fraction = (1 - Math.cos(phase)) / 2;
    person.position.set(T.MathUtils.lerp(x, endX, fraction), Math.abs(Math.sin(seconds * 7 + i)) * (seconds ? 0.035 : 0), z);
    person.rotation.y = (endX - x) * Math.sin(phase) >= 0 ? Math.PI / 2 : -Math.PI / 2;
    const stride = seconds ? Math.sin(seconds * 7 + i) * Math.sin(phase) * 0.45 : 0;
    legs[0]!.rotation.x = stride;
    legs[1]!.rotation.x = -stride;
  });
  return {neighbours, animateVillage};
}
const flagPalette: Record<Flag, string> = { red: '#d65848', blue: '#3984b7', gold: '#f3b63b' };
function flagGeometry(flag: Flag) {
  const outline = new T.Shape();
  outline.moveTo(-0.24, 0);
  outline.lineTo(0.24, 0);
  if (flag === 'red') outline.lineTo(0, -0.63);
  else {
    outline.lineTo(0.24, -0.56);
    if (flag === 'gold') outline.lineTo(0, -0.36);
    outline.lineTo(-0.24, -0.56);
  }
  outline.closePath();
  return new T.ShapeGeometry(outline);
}

function festivalBunting(scene: T.Scene) {
  const left = -5.0, right = 2.0, z = -6.15;
  const ropePoint = (fraction: number) => new T.Vector3(
    left + (right - left) * fraction,
    3.4 - 0.37 * Math.sin(Math.PI * fraction),
    z,
  );
  for (const x of [left, right]) {
    cylinder(scene, '#986b45', x, 1.76, z, 0.085, 0.13, 3.52, 10);
    cylinder(scene, '#d7aa5a', x, 3.57, z, 0.12, 0.12, 0.12, 10);
    cylinder(scene, '#898376', x, 0.1, z, 0.23, 0.3, 0.2, 10);
  }
  const rope = new T.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => ropePoint(i / 12)));
  scene.add(new T.Mesh(new T.TubeGeometry(rope, 30, 0.025, 5, false), material('#846247')));
  const flagPoints: T.Vector3[] = [];
  const slots = Array.from({ length: festivalLength }, (_, i) => {
    const point = ropePoint((i + 0.5) / festivalLength);
    flagPoints.push(point.clone().add(new T.Vector3(0, -0.29, 0)));
    const group = new T.Group();
    group.position.copy(point);
    scene.add(group);
    const hook = new T.Mesh(new T.TorusGeometry(0.1, 0.032, 5, 12), material('#c9a36c'));
    hook.position.y = -0.12;
    group.add(hook);
    const flags = flagColours.map(flag => {
      const mesh = new T.Mesh(flagGeometry(flag), new T.MeshStandardMaterial({
        color: flagPalette[flag], roughness: 0.95, side: T.DoubleSide,
      }));
      mesh.position.set(0, -0.06, 0.02);
      group.add(mesh);
      return mesh;
    });
    const highlight = new T.Mesh(new T.RingGeometry(0.31, 0.35, 24), new T.MeshBasicMaterial({
      color: '#fff1a0', side: T.DoubleSide, depthTest: false,
    }));
    highlight.position.set(0, -0.3, 0.04);
    group.add(highlight);
    return { hook, flags, highlight };
  });
  return {
    flagPoints,
    show(view: LandView) {
      slots.forEach(({ hook, flags, highlight }, i) => {
        const flag = view.bunting?.[i];
        hook.visible = !flag && view.project === 'festival';
        flags.forEach((mesh, n) => { mesh.visible = flagColours[n] === flag; });
        highlight.visible = view.project === 'festival' && view.selectedFlag === i;
      });
    },
  };
}
export function scenery(scene: T.Scene, trackDistance: (x: number, z: number) => number, home = false) {
  const random = seedRandom(81);
  const texture = surface(scene, random, home);
  const built = new T.Group();
  station(built);
  signalPlant(built);
  goods(built);
  depot(built);
  factory(built);
  farm(built);
  village(built);
  for (const [x, z] of [
    [-35, -10.55],
    [17, 6.78],
    [35, 8.45],
  ] as const) {
    const floor = cluster(built, x, z);
    box(floor, '#b6a18c', 0, 0.12, 0, 6.2, 0.24, 1.05);
    box(floor, '#e8d8b4', 0, 0.245, 0.48, 6.2, 0.045, 0.13);
    for (const dx of [-2.7, 2.7]) lamp(floor, dx, -0.04);
  }
  bake(built, scene);
  const bunting = festivalBunting(scene);
  const {neighbours, animateVillage} = villageNeighbours(scene);
  const signs = [
    sign(scene, 'rail.play.stop.village', -2, 2.12, -0.53, 2.73, 0.34),
    sign(scene, 'rail.play.stop.depot', 15.1, 2.75, 5.71, 3.4, 0.34),
    sign(scene, 'rail.play.stop.farm', -34.3, 2.52, -13.17, 2.0, 0.39),
    sign(scene, 'rail.play.stop.factory', 34.6, 2.9, 6.81, 3.5, 0.34),
  ];
  const sculpts: Placed[] = [];
  function place(data: SculptData, x: number, z: number, scale = 1, angle = random() * 6.283, y = 0) {
    const at = new T.Matrix4().makeRotationY(angle);
    at.scale(new T.Vector3(scale, scale, scale));
    at.setPosition(x, y, z);
    sculpts.push({ data, at, options: { detail: 'lite' } });
  }
  for (let i = 0; i < 160; i++) {
    const x = random() * 91 - 45.5,
      z = random() * 59 - 29.5;
    if (trackDistance(x, z) < 3.5 || Math.abs(x - riverX(z)) < 2.2 || (home && inLandmark(x,z,0.7))) continue;
    if (
      (z > -25 && z < 14 && x < -19) ||
      (x > -13 && x < 23 && z > -15 && z < 13) ||
      (x > 25 && z > -6 && z < 14)
    )
      continue;
    // Low planting in front of the factory keeps the waiting group visible.
    const inFront = x > 25 && z > 10 && z < 19;
    place(inFront ? bush : i % 3 ? oak : pine, x, z, 0.8 + random() * 0.55);
  }
  // A line of woodland borders the working areas without hiding their entrances.
  for (let i = 0; i < 12; i++) {
    place(i % 3 ? pine : oak, 25 + i * 1.8, -7.2 - random() * 1.5, 0.8 + random() * 0.6);
    const woodedX=-12 + i * 1.8, woodedZ=-16.9 - random() * 0.7, size=0.72 + random() * 0.36;
    if(!home || Math.abs(woodedX+2.5)>1.8) place(i % 2 ? oak : blossom, woodedX, woodedZ, size);
  }
  for (let i = 0; i < 780; i++) {
    const x = random() * 94 - 47,
      z = random() * 62 - 31;
    if (trackDistance(x, z) < 1.45 || Math.abs(x - riverX(z)) < 2.15 || (home && inLandmark(x,z))) continue;
    if (
      (x > -13 && x < 11 && z > -14 && z < 11) ||
      (x > 10 && x < 23 && z > -1 && z < 9) ||
      (x > 27 && z > -2 && z < 10)
    )
      continue;
    place(i % 9 === 0 ? daisies : i % 7 === 0 ? buttercups : grass, x, z, 0.52 + random() * 0.6);
  }
  for (let i = 0; i < 6; i++) {
    place(sheep, -41.5 + (i % 3) * 2.0, -18 + (i % 2) * 2.2, 0.84);
    place(blossom, -38.5 + (i % 3) * 2.1, 12.5 + Math.floor(i / 3) * 2.4, 1.05);
    place(bush, 28.5 + i * 1.85, -3.3, 0.75);
    place(bush, -9.5 + i * 2.6, -13.35, 0.69);
    place(crate, -6.6 + (i % 3) * 0.54, 5.78 + Math.floor(i / 3) * 0.54, 0.83);
  }
  place(windmill, home ? -29.2 : -28.5, home ? -21.6 : -26.9, 1.05, 0);
  place(scarecrow, -23.7, -19.7, 0.82, 0);
  for (const x of [-6.2, 6.8]) {
    place(blossom, x, -3.9, 1.0);
  }
  for (const x of [12, 13.2, 17.8, 19.2, 32]) {
    place(barrel, x, 6.4, 0.88, 0);
    place(crate, x + 0.58, 6.62, 0.75, 0);
  }
  for (let i = 0; i < 3; i++) place(duck, riverX(13 + i * 0.88) + 0.2, 13 + i * 0.88, 0.7, 1, 0.015);
  let sails: T.Mesh | undefined;
  if (home) {
    place(coopHouse, -42, -12.7, 1.25, 0.25);
    for (let i = 0; i < 5; i++) {
      place(chicken, -42.3 + (i % 3) * 0.7, -11.6 + Math.floor(i / 3) * 0.68, 1.12);
    }
    sails = new T.Mesh(sculptGeometry(windmillSails, { detail: 'lite' }).clone(),
      new T.MeshLambertMaterial({ vertexColors: true }));
    sails.position.set(-29.2, 2.05 * 1.05, -21.6 + 0.4 * 1.05);
    sails.scale.setScalar(1.05);
    sails.rotation.z = 0.35;
    scene.add(sails);
    for (const [x, z, paint, rotation] of [
      [40.2, 2.1, 2, -0.45], [40.3, 4.5, 0, 0.3], [31.4, 7.7, 1, Math.PI / 2],
    ] as const) {
      const robot = factoryRobot({ paint, stripe: true, tank: paint !== 1 });
      robot.position.set(x, 0, z);
      robot.rotation.y = rotation;
      robot.scale.setScalar(1.4);
      scene.add(robot);
    }
    for (const [x, z] of [[28.3, 5.2], [28.3, 6.4], [37.2, 7.9], [20.6, 3.3]] as const) {
      place(crate, x, z, 1.18, 0);
    }
  }
  place(duck, -51.7, -9.45, 0.9, 0.2);
  place(duck, -53.3, -8.65, 0.72, 1.25);
  place(duck, -54.0, -9.1, 0.72, 1.3);
  for (const [x, z] of [[-54.8, -10.4], [-50.2, -7.9], [-55.5, -9.8]] as const)
    place(bush, x, z, 0.64);
  for (const sign of [-1, 1]) {
    const mid = sign === 1 ? 10.1 : -9;
    for (let i = 0; i < 11; i++) {
      const x = sign * (44 + i * 1.7);
      place(i % 3 ? oak : pine, x, mid - 8 - 2.5 * random(), 0.75 + random() * 0.45);
      place(i % 4 ? bush : blossom, x, mid + 8 + random() * 1.7, 0.7 + random() * 0.36);
      if (i < 7) place(i % 3 ? pine : oak, sign * (62 + random() * 3), mid + i * 2 - 6, 1.1);
    }
    for (let i = 0; i < 90; i++) {
      const x = sign * (44 + random() * 17), z = mid + random() * 16 - 8;
      if (trackDistance(x, z) > 1.4 && (sign === 1 || Math.hypot(x + 52.6, z + 9) > 3.1))
        place(i % 3 ? grass : daisies, x, z, 0.7 + random() * 0.35);
    }
  }
  // A small railway garden on the factory loop.
  for (let i = 0; i < 12; i++) {
    const angle = Math.PI * i / 6;
    place(i % 2 ? buttercups : daisies, 52.6 + 2.2 * Math.cos(angle), 10.1 + 2.2 * Math.sin(angle), 1.3);
  }
  place(blossom, 52.6, 10.1, 0.96);
  const flora = mergeSculpts(sculpts);
  flora.material = new T.MeshLambertMaterial({ vertexColors: true });
  scene.add(flora);
  const red = new T.Mesh(
    new T.SphereGeometry(0.117, 12, 8),
    new T.MeshStandardMaterial({ color: '#df5434', emissive: '#e33a18', emissiveIntensity: 0.7 }),
  );
  const green = new T.Mesh(
    new T.SphereGeometry(0.117, 12, 8),
    new T.MeshStandardMaterial({ color: '#65eb9c', emissive: '#39b767', emissiveIntensity: 0.9 }),
  );
  red.position.set(7.6, 2.76, 2.33);
  green.position.set(7.6, 2.4, 2.33);
  scene.add(red, green);
  // Each visible improvement starts with one delivery and grows in batches.
  const contributions: Record<keyof LandView['delivered'], T.Group[]> = { seeds: [], parts: [], produce: [] };
  const allocationPoints: Record<keyof LandView['delivered'], T.Vector3[]> = { seeds: [], parts: [], produce: [] };
  const allocations: Record<keyof LandView['delivered'], { group: T.Group; pieces: T.Mesh[] }[]> = { seeds: [], parts: [], produce: [] };
  function orderGroup(type: keyof LandView['delivered'], x: number, y: number, z: number) {
    const group = cluster(scene, x, z);
    group.position.y = y;
    const width = type === 'seeds' ? 0.82 : 0.62;
    if (type === 'parts') {
      box(group, '#9a7653', 0, -0.05, 0, 0.86, 0.1, 0.75);
      for (const side of [-1, 1]) box(group, '#644b37', side * .42, 0.06, 0, .07, .22, .75);
    }
    const pieces = Array.from({ length: 12 }, (_, i) => {
      const geometry = type === 'parts' ? new T.CylinderGeometry(.055, .055, .21, 6) : new T.SphereGeometry(type === 'seeds' ? .09 : .075, 10, 8);
      const mesh = new T.Mesh(geometry, material(type === 'seeds' ? '#edbc7a' : type === 'parts' ? '#a2b9bc' : '#df6552'));
      if (type === 'seeds') mesh.scale.set(0.8, 0.55, 1.15);
      if (type === 'parts') mesh.rotation.z = Math.PI / 2;
      mesh.position.set((i % 4 - 1.5) * width / 4, 0.055, (Math.floor(i / 4) - 1) * .18);
      group.add(mesh);
      return mesh;
    });
    group.visible = false;
    allocations[type].push({ group, pieces });
    allocationPoints[type].push(new T.Vector3(x, y + 0.08, z));
  }
  for (let i = 0; i < 3; i++) {
    const bed = cluster(scene, -6.5 + i * 1.35, -7);
    box(bed, '#9d734f', 0, 0.19, 0, 1.23, 0.38, 1.0);
    box(bed, '#695448', 0, 0.392, 0, 1.1, 0.035, 0.87);
    const plants = cluster(scene, -6.5 + i * 1.35, -7);
    for (const x of [-0.4, 0, 0.4])
      for (const z of [-0.25, 0.25]) {
        const plant = cluster(plants, 0, 0);
        cylinder(plant, '#548445', x, 0.57, z, 0.037, 0.055, 0.36, 7);
        const flower = new T.Mesh(
          new T.SphereGeometry(0.145, 10, 8),
          material(i % 2 ? '#efba54' : '#da7868'),
        );
        flower.position.set(x, 0.76, z);
        plant.add(flower);
      }
    contributions.seeds.push(plants);
    orderGroup('seeds', -6.5 + i * 1.35, 0.46, -7);
    box(scene, '#cfbf96', -5.05 + i * 1.3, 0.04, -9.15, 1.06, 0.07, 0.95);
    const lights = cluster(scene, -5.05 + i * 1.3, -9.15);
    const helper = factoryRobot({ paint: i % 4, stripe: true, tank: i % 2 === 0 });
    helper.rotation.y = -0.25 + i * 0.22;
    helper.scale.setScalar(0.94);
    lights.add(helper);
    box(lights, '#927252', 0.18, 0.2, -0.43, 0.53, 0.4, 0.45);
    contributions.parts.push(lights);
    orderGroup('parts', -5.05 + i * 1.3, 0.12, -9.15);
    const counter = cluster(scene, 2.35 + i * 0.99, -5.67);
    for (const x of [-0.33, 0.33])
      for (const z of [-0.21, 0.21]) box(counter, '#846746', x, 0.36, z, 0.11, 0.72, 0.11);
    box(counter, '#be965f', 0, 0.75, 0, 0.89, 0.16, 0.71);
    box(counter, '#8d6949', 0, 0.91, 0, 0.81, 0.28, 0.61);
    box(counter, '#b48d58', 0, 1.03, 0, 0.82, 0.095, 0.62);
    const fruit = cluster(scene, 2.35 + i * 0.99, -5.67);
    for (const x of [-0.27, 0, 0.27])
      for (const z of [-0.19, 0.16]) {
        const piece = new T.Mesh(new T.SphereGeometry(0.14, 10, 7), material(i % 2 ? '#afc95c' : '#d96c49'));
        piece.position.set(x, 1.16, z);
        fruit.add(piece);
      }
    contributions.produce.push(fruit);
    orderGroup('produce', 2.35 + i * 0.99, 1.13, -5.67);
  }
  return {
    neighbours,
    flagPoints: bunting.flagPoints,
    allocationPoints,
    textures: [texture, ...signs],
    animateHome(seconds: number) {
      if (sails) sails.rotation.z = 0.35 + seconds * 0.38;
      animateVillage(seconds);
    },
    animateVillage,
    show(view: LandView) {
      bunting.show(view);
      for (const {parcel,site} of neighbours) parcel.visible = view.delivered[site] > 0;
      const cleared = view.green && !view.to;
      red.visible = !cleared;
      green.visible = cleared;
      for (const type of ['seeds', 'parts', 'produce'] as const)
        contributions[type].forEach((group, index) => {
          const working = view.project === type && view.allocation !== undefined;
          group.visible = !working && view.delivered[type] > index;
          const allocation = allocations[type][index]!;
          allocation.group.visible = working && index < view.allocation!.length;
          if (allocation.group.visible) allocation.pieces.forEach((piece, i) => { piece.visible = i < view.allocation![index]!; });
          if (type !== 'parts') {
            const count = view.pattern?.[type] ?? 6;
            group.children.forEach((piece, i) => {
              piece.visible = i < count;
            });
          }
        });
    },
  };
}
