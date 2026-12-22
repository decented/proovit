import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type Crop, type Site, gardenCols } from './model';
import { type RoverRig, contactLift, tireRadius, wheelCenterY, wheelRadius } from './rover-motion';

export const palette = {
  cream: 0xf2f3e5,
  navy: 0x29384e,
  teal: 0x30a5a9,
  orange: 0xef9551,
  metal: 0x9daeca,
  blue: 0x425d99,
  gold: 0xffda75,
  soil: 0x625565,
  luna: 0xaba9b4,
  light: 0xc9c6db,
  track: 0x86839a,
};
export function group(parent: T.Group, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
function mesh(
  parent: T.Group,
  geometry: T.BufferGeometry,
  color: number,
  x: number,
  y: number,
  z: number,
  emissive = 0,
  opacity = 1,
) {
  const material = new T.MeshStandardMaterial({
    color,
    roughness: 0.72,
    emissive,
    emissiveIntensity: emissive ? 0.46 : 0,
    transparent: opacity < 1,
    opacity,
    depthWrite: opacity === 1,
  });
  const value = new T.Mesh(geometry, material);
  value.position.set(x, y, z);
  parent.add(value);
  return value;
}
export function box(
  p: T.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  c: number,
  emissive = 0,
  alpha = 1,
) {
  return mesh(p, new T.BoxGeometry(w, h, d), c, x, y, z, emissive, alpha);
}
export function cyl(
  p: T.Group,
  x: number,
  y: number,
  z: number,
  rt: number,
  rb: number,
  height: number,
  c: number,
  segments = 24,
) {
  return mesh(p, new T.CylinderGeometry(rt, rb, height, segments), c, x, y, z);
}
export function ball(p: T.Group, x: number, y: number, z: number, r: number, c: number, segments = 20) {
  return mesh(p, new T.SphereGeometry(r, segments, 12), c, x, y, z);
}
export function disc(p: T.Group, x: number, z: number, r: number, c: number, y = 0.035) {
  return cyl(p, x, y, z, r, r, 0.055, c, 40);
}
export function ring(p: T.Group, x: number, y: number, z: number, r: number, tube: number, c: number) {
  const m = mesh(p, new T.TorusGeometry(r, tube, 8, 48), c, x, y, z);
  m.rotation.x = -Math.PI / 2;
  return m;
}
export function line(p: T.Group, from: T.Vector3, to: T.Vector3, r: number, c: number) {
  const difference = to.clone().sub(from);
  const m = cyl(p, 0, 0, 0, r, r, difference.length(), c, 8);
  m.position.copy(from).addScaledVector(difference, 0.5);
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), difference.normalize());
  return m;
}
function seed(n: number) {
  return Math.abs(Math.sin(n * 91.472 + 1.2) * 918.34) % 1;
}
export function ground(color = palette.luna) {
  const root = new T.Group();
  box(root, 0, -0.3, 0, 76, 0.6, 76, color);
  return root;
}
export function moonGround(work = false) {
  const root = ground(0xa7a9bb);
  const shadow = work ? 0xa4a2af : 0x9794a6;
  for (let i = 0; i < 48; i++) {
    const x = (seed(i + 1) - 0.5) * 48,
      z = (seed(i + 40) - 0.5) * 40;
    if (Math.abs(x) < (work ? 6 : 10) && Math.abs(z) < (work ? 5 : 7)) continue;
    const r = 0.18 + seed(i + 75) * 0.65;
    const stone = mesh(
      root,
      new T.DodecahedronGeometry(r, 0),
      i % 2 ? palette.light : shadow,
      x,
      r * 0.26,
      z,
    );
    stone.scale.y = 0.53;
    stone.rotation.y = i * 0.73;
  }
  // Pebbly regolith and subtle irregular patches remain visible between the buildings.
  const pebbles = new T.InstancedMesh(
    new T.DodecahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ color: 0xb7b6c5, roughness: 1 }),
    125,
  );
  const matrix = new T.Object3D();
  for (let i = 0; i < 125; i++) {
    const x = (seed(i + 132) - 0.5) * 26,
      z = (seed(i + 221) - 0.5) * 20,
      r = 0.031 + seed(i + 300) * 0.11;
    matrix.position.set(x, r * 0.18, z);
    matrix.scale.set(r, r * 0.35, r * 0.83);
    matrix.rotation.y = i * 0.5;
    matrix.updateMatrix();
    pebbles.setMatrixAt(i, matrix.matrix);
  }
  root.add(pebbles);
  for (let i = 0; i < 24; i++) {
    const x = (seed(i + 218) - 0.5) * 31,
      z = (seed(i + 118) - 0.5) * 22;
    if (Math.abs(x) < (work ? 5 : 8) && Math.abs(z) < (work ? 4 : 5)) continue;
    const patch = mesh(
      root,
      new T.CircleGeometry(0.55 + seed(i + 76) * 1.3, 11),
      i % 2 ? 0xa1a2b5 : 0xb3b1c0,
      x,
      0.018,
      z,
    );
    patch.rotation.x = -Math.PI / 2;
    patch.scale.x = 1.35;
  }
  for (const [x, z, r] of [
    [-15, -5, 3.2],
    [13, 7, 2.7],
    [9, -12, 3.7],
    [-12, 12, 4.1],
    [3, -15, 2],
  ]) {
    disc(root, x!, z!, r!, shadow);
    disc(root, x!, z! + 0.14, r! * 0.74, 0x858598, 0.069);
    ring(root, x!, 0.06, z!, r!, r! * 0.085, 0xbdbac6);
  }
  return root;
}
function track(root: T.Group, ax: number, az: number, bx: number, bz: number, w = 0.8) {
  const dx = bx - ax,
    dz = bz - az;
  const m = box(root, (ax + bx) / 2, 0.027, (az + bz) / 2, w, 0.035, Math.hypot(dx, dz), palette.track);
  m.rotation.y = Math.atan2(dx, dz);
}
export function paths(root: T.Group, points: Array<[number, number]>) {
  for (const [x, z] of points) track(root, 0, 1.3, x, z);
  disc(root, 0, 1.3, 1.2, palette.track, 0.06);
  ring(root, 0, 0.1, 1.3, 1.0, 0.035, palette.gold);
}
export function pad(p: T.Group, x: number, z: number) {
  const g = group(p, x, 0, z);
  disc(g, 0, 0, 2.0, palette.navy);
  disc(g, 0, 0, 1.8, palette.metal, 0.08);
  ring(g, 0, 0.14, 0, 1.45, 0.075, palette.gold);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const c = cyl(g, Math.cos(a) * 1.82, 0.18, Math.sin(a) * 1.82, 0.09, 0.09, 0.17, palette.gold, 12);
    c.material.emissive.setHex(0xffb24d);
    c.material.emissiveIntensity = 0.5;
  }
  return g;
}
export function rocket(parent: T.Group, x = 0, y = 0, z = 0, scale = 1) {
  const p = group(parent, x, y, z);
  p.scale.setScalar(scale);
  cyl(p, 0, 0.24, 0, 0.29, 0.41, 0.42, palette.navy);
  cyl(p, 0, 1.45, 0, 0.56, 0.56, 2.0, palette.cream, 32);
  cyl(p, 0, 2.52, 0, 0.36, 0.56, 0.4, palette.orange, 32);
  cyl(p, 0, 2.98, 0, 0.025, 0.36, 0.55, palette.orange, 32);
  const port = ball(p, 0, 1.95, 0.5, 0.24, palette.navy);
  port.scale.set(1, 1, 0.24);
  const glass = ball(p, 0, 2, 0.55, 0.16, 0x67c4fb);
  glass.scale.set(1, 1, 0.2);
  for (let i = 0; i < 4; i++) {
    const fin = group(p);
    fin.rotation.y = (i * Math.PI) / 2;
    const geom = new T.Shape();
    geom.moveTo(0.35, 0.48);
    geom.lineTo(0.78, 0.1);
    geom.lineTo(0.76, 0.92);
    geom.lineTo(0.52, 1.44);
    geom.closePath();
    mesh(
      fin,
      new T.ExtrudeGeometry(geom, {
        depth: 0.1,
        bevelEnabled: true,
        bevelThickness: 0.035,
        bevelSize: 0.03,
        bevelSegments: 1,
      }),
      palette.teal,
      0,
      0,
      -0.05,
    );
  }
  const plume = group(p, 0, -0.16, 0);
  const flame = cyl(plume, 0, -0.34, 0, 0.24, 0.02, 0.7, 0xffae3d, 16);
  flame.material.emissive.setHex(0xff822c);
  flame.material.emissiveIntensity = 1.1;
  cyl(plume, 0, -0.14, 0, 0.17, 0.04, 0.3, 0xffe1aa, 16);
  plume.visible = false;
  return { p, plume };
}
function pine(parent: T.Group, x: number, z: number, s: number) {
  const t = group(parent, x, 0, z);
  t.scale.setScalar(s);
  cyl(t, 0, 0.6, 0, 0.13, 0.17, 1.2, 0x785341, 8);
  for (let i = 0; i < 3; i++) cyl(t, 0, 1 + i * 0.52, 0, 0, 0.76 - i * 0.13, 1.32, 0x447d64, 10);
}
export function earthGround() {
  const root = ground(0x93b884);
  for (let i = 0; i < 27; i++) {
    const x = (seed(i + 1) - 0.5) * 33,
      z = (seed(i + 61) - 0.5) * 23;
    if (Math.abs(x) < 9 && Math.abs(z) < 6) continue;
    pine(root, x, z, 0.72 + seed(i + 84) * 0.5);
  }
  track(root, -13, 5, -4, 1, 1.8);
  track(root, -4, 1, 2, 1, 1.8);
  box(root, -5, 0.2, -2, 4.6, 0.4, 4.2, 0xb8b9aa);
  box(root, -5, 1.55, -2, 3.8, 2.6, 3.3, palette.cream);
  box(root, -5, 2.9, -2, 4.15, 0.27, 3.7, palette.teal);
  box(root, -5, 1.3, -0.32, 2.65, 1.2, 0.06, palette.navy);
  for (let i = 0; i < 3; i++) box(root, -5.88 + i * 0.87, 1.3, -0.26, 0.74, 0.89, 0.08, 0x6da3b9);
  const dish = antenna(root, -5, -2, 0.52);
  dish.position.y = 3;
  // Pit lane and service lights point towards the countryside launch pad.
  for (let i = 0; i < 7; i++) {
    box(root, 0.2 + i * 0.53, 0.035, 3.6, 0.25, 0.06, 0.7, 0xf4dfaa);
  }
  const tower = group(root, 4.0, 0, -2.7);
  for (const x of [-0.5, 0.5])
    for (const z of [-0.5, 0.5]) box(tower, x, 1.7, z, 0.12, 3.4, 0.12, palette.metal);
  for (let i = 0; i < 4; i++) {
    box(tower, 0, 0.25 + i * 0.95, 0, 1.15, 0.11, 1.15, palette.metal);
    line(
      tower,
      new T.Vector3(-0.48, i * 0.9, 0.5),
      new T.Vector3(0.48, (i + 1) * 0.9, 0.5),
      0.055,
      palette.navy,
    );
  }
  // Small propellant tanks and a fenced service enclosure beside the tower.
  for (const x of [6.1, 7.2]) {
    cyl(root, x, 0.67, -1.9, 0.43, 0.43, 1.18, palette.cream, 20);
    ball(root, x, 1.26, -1.9, 0.43, palette.cream, 16);
    box(root, x, 0.62, -1.49, 0.55, 0.13, 0.08, palette.orange);
    line(root, new T.Vector3(x, 0.22, -1.9), new T.Vector3(5.2, 0.22, -2.9), 0.065, palette.navy);
  }
  for (let i = 0; i < 7; i++) {
    const x = 5.1 + i * 0.57;
    box(root, x, 0.42, -3.55, 0.08, 0.84, 0.08, palette.metal);
    if (i < 6) box(root, x + 0.285, 0.65, -3.55, 0.57, 0.07, 0.07, palette.metal);
  }
  for (let i = 0; i < 5; i++) {
    const grass = disc(root, -8 + i * 3.2, 6.5, 0.8 + seed(i + 88) * 0.5, 0xa4c589, 0.028);
    grass.scale.x = 1.45;
  }
  return root;
}
export function planet(parent: T.Group, x: number, y: number, z: number, r: number, earth: boolean) {
  const g = group(parent, x, y, z),
    main = ball(g, 0, 0, 0, r, earth ? 0x347db2 : 0xc6c4cd, 36);
  // Rounded patches on the globe, placed as spherical surface caps.
  for (let i = 0; i < (earth ? 19 : 12); i++) {
    const a = seed(i + 11) * Math.PI * 2,
      b = (seed(i + 49) - 0.5) * Math.PI;
    const normal = new T.Vector3(Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b));
    const spot = ball(
      g,
      0,
      0,
      0,
      r * (0.12 + seed(i + 23) * 0.12),
      earth ? (i % 4 === 0 ? 0xc9e1d8 : 0x76bb82) : 0x9694a3,
      12,
    );
    spot.position.copy(normal.multiplyScalar(r * 0.985));
    spot.scale.y = 0.22;
    spot.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), normal.normalize());
  }
  main.material.roughness = 0.86;
  return g;
}
export function space() {
  const root = ground(0x242b43);
  for (let i = 0; i < 110; i++) {
    const x = (seed(i + 8) - 0.5) * 35,
      z = (seed(i + 120) - 0.5) * 26;
    const star = ball(root, x, 0.04, z, 0.025 + seed(i + 30) * 0.045, i % 3 ? 0xbacdf3 : 0xffe0a0, 6);
    star.material.emissive.setHex(0x99b6fa);
    star.material.emissiveIntensity = 0.5;
  }
  return root;
}
export function antenna(parent: T.Group, x = 0, z = 0, scale = 1, working = false) {
  const g = group(parent, x, 0, z);
  g.scale.setScalar(scale);
  cyl(g, 0, 0.1, 0, 0.74, 0.84, 0.2, palette.navy);
  cyl(g, 0, 0.65, 0, 0.22, 0.44, 1.1, palette.cream);
  const pivot = group(g, 0, 1.55, 0);
  pivot.rotation.x = 0.45;
  const shape = new T.SphereGeometry(1.05, 24, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const dish = mesh(pivot, shape, working ? 0xe2e9ea : palette.metal, 0, 0.5, 0);
  dish.material.side = T.DoubleSide;
  ring(pivot, 0, 0.49, 0, 1.05, 0.075, palette.teal);
  cyl(pivot, 0, 0.75, 0, 0.045, 0.06, 0.65, palette.navy);
  ball(pivot, 0, 1.1, 0, 0.16, working ? palette.gold : palette.orange);
  return g;
}
export function solarPanel(parent: T.Group, x: number, z: number, on: boolean, scale = 1) {
  const g = group(parent, x, 0, z);
  g.scale.setScalar(scale);
  box(g, 0, 0.1, 0, 1.5, 0.2, 1.22, palette.navy);
  box(g, 0, 0.47, 0, 0.15, 0.75, 0.2, palette.metal);
  const p = group(g, 0, 0.85, 0);
  p.rotation.x = on ? -0.24 : 0.5;
  box(p, 0, 0, 0, 1.65, 0.12, 1.34, palette.cream);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      box(p, -0.49 + 0.49 * i, 0.075, -0.4 + 0.4 * j, 0.46, 0.05, 0.36, on ? palette.blue : 0x526070);
  box(g, 0, 0.18, 0.59, 0.55, 0.1, 0.19, on ? palette.gold : 0x6a6a82, on ? 0xe0a428 : 0);
  return g;
}
export function battery(parent: T.Group, x: number, z: number, on: boolean) {
  const g = group(parent, x, 0, z);
  box(g, 0, 0.14, 0, 1.6, 0.2, 1.28, palette.navy);
  box(g, 0, 0.57, 0, 1.06, 0.75, 0.85, on ? palette.teal : palette.metal);
  box(g, 0, 0.99, 0, 0.28, 0.12, 0.28, palette.navy);
  for (let i = 0; i < 3; i++)
    box(g, -0.32 + i * 0.32, 0.65, 0.45, 0.23, 0.19, 0.06, on ? palette.gold : 0x64758c, on ? 0xc78a10 : 0);
  return g;
}
export function bulb(parent: T.Group, x: number, z: number, on: boolean, c = palette.gold) {
  const g = group(parent, x, 0, z);
  cyl(g, 0, 0.08, 0, 0.35, 0.35, 0.16, palette.navy);
  cyl(g, 0, 0.42, 0, 0.15, 0.21, 0.68, palette.metal);
  const light = ball(g, 0, 0.94, 0, 0.34, on ? c : 0x777f91, 16);
  if (on) {
    light.material.emissive.setHex(c);
    light.material.emissiveIntensity = 0.85;
  }
  return g;
}
// Seedling-local height of the raised bed's soil; anything rooted reaches down to it.
const bedSoil = -0.08;

// A low-poly leaf blade spanning two points, lying flat across its width.
function blade(from: T.Vector3, to: T.Vector3, width: number, thickness: number) {
  const along = to.clone().sub(from);
  const length = along.length();
  along.normalize();
  const across = new T.Vector3().crossVectors(along, new T.Vector3(0, 1, 0)).normalize();
  const normal = new T.Vector3().crossVectors(across, along);
  const middle = from.clone().add(to).multiplyScalar(0.5);
  return new T.SphereGeometry(1, 8, 5)
    .scale(width / 2, thickness / 2, length / 2)
    .applyMatrix4(new T.Matrix4().makeBasis(across.negate(), normal, along).setPosition(middle));
}

// One mesh per colour keeps draw calls low.
function foliage(p: T.Group, parts: T.BufferGeometry[], color: number) {
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return mesh(p, merged, color, 0, 0, 0);
}

function stem(x: number, z: number, top: number, radius: number) {
  return new T.CylinderGeometry(radius, radius, top - bedSoil, 6).translate(x, (top + bedSoil) / 2, z);
}

function lettuceRosette(g: T.Group) {
  const whorl = (count: number, turn: number, reach: number, y: number, width: number) =>
    Array.from({ length: count }, (_, i) => {
      const a = turn + (i * Math.PI * 2) / count;
      return blade(
        new T.Vector3(0, 0.02, 0),
        new T.Vector3(Math.cos(a) * reach, y, Math.sin(a) * reach),
        width,
        0.075,
      );
    });
  foliage(g, [...whorl(7, 0, 0.4, 0.09, 0.3), stem(0, 0, 0.06, 0.07)], 0x59a55d);
  foliage(g, whorl(5, 0.45, 0.29, 0.22, 0.25), 0x8dca69);
  const heart = ball(g, 0, 0.17, 0, 0.12, 0x8dca69, 8);
  heart.scale.y = 0.8;
}

function radishRoot(g: T.Group) {
  // Plump bulb shouldered out of the soil on +X; narrow leaves stand off to -X.
  const bulb = ball(g, 0.11, 0.12, 0.03, 0.22, 0xc25d95, 12);
  bulb.scale.y = 0.93;
  const crown = new T.Vector3(-0.03, 0.23, 0);
  const leaf = (x: number, y: number, z: number) => blade(crown, new T.Vector3(x, y, z), 0.09, 0.04);
  foliage(g, [leaf(-0.27, 0.45, -0.21), leaf(-0.34, 0.42, 0.11)], 0x428860);
  foliage(g, [leaf(-0.16, 0.49, -0.04), leaf(-0.3, 0.33, -0.08)], 0x79b452);
}

function strawberryCluster(g: T.Group) {
  // Three leaflet clusters held behind, three separate berries resting on the soil in front.
  const profile = [
    [0, 0],
    [0.055, 0.04],
    [0.105, 0.15],
    [0.085, 0.23],
    [0, 0.255],
  ].map(([r, y]) => new T.Vector2(r, y));
  const calyces: T.BufferGeometry[] = [];
  for (const [x, z] of [
    [-0.26, 0.11],
    [0.02, 0.29],
    [0.27, 0.08],
  ] as const) {
    mesh(g, new T.LatheGeometry(profile, 8), 0xf05d4f, x, bedSoil, z);
    calyces.push(new T.ConeGeometry(0.065, 0.045, 5).translate(x, bedSoil + 0.27, z));
  }
  const leaves: T.BufferGeometry[] = [];
  for (const [x, y, z] of [
    [-0.2, 0.2, -0.17],
    [0.02, 0.3, -0.09],
    [0.21, 0.2, -0.18],
  ] as const) {
    const centre = new T.Vector3(x, y, z);
    for (const a of [-Math.PI / 2, Math.PI / 6, (Math.PI * 5) / 6])
      leaves.push(
        blade(centre, centre.clone().add(new T.Vector3(Math.cos(a) * 0.17, 0.03, Math.sin(a) * 0.17)), 0.13, 0.05),
      );
    calyces.push(stem(x, z, y, 0.022));
  }
  foliage(g, leaves, 0x57a25b);
  foliage(g, calyces, 0x92c66a);
}

export function seedling(parent: T.Group, crop: Crop, scale = 1) {
  const g = group(parent, 0, 0.09, 0);
  g.scale.setScalar(scale);
  if (crop === 'lettuce') lettuceRosette(g);
  else if (crop === 'radish') radishRoot(g);
  else strawberryCluster(g);
  return g;
}
export function bedCell(
  parent: T.Group,
  x: number,
  z: number,
  crop: Crop | null,
  marked: boolean,
  scale = 1,
) {
  const g = group(parent, x, 0, z);
  g.scale.setScalar(scale);
  box(g, 0, 0.095, 0, 0.92, 0.19, 0.92, marked ? palette.teal : palette.metal);
  box(g, 0, 0.2, 0, 0.77, 0.08, 0.77, palette.soil);
  if (crop) {
    const plant = group(g, 0, 0.23, 0);
    seedling(plant, crop);
  } else {
    for (const px of [-0.19, 0.19]) box(g, px, 0.25, 0, 0.045, 0.025, 0.48, 0x817283);
  }
  return g;
}
export function greenhouse(
  parent: T.Group,
  x: number,
  z: number,
  plants: Array<Crop | null>,
  scale = 1,
  lit = false,
  openAisle = false,
) {
  const g = group(parent, x, 0, z);
  g.scale.setScalar(scale);
  box(g, 0, 0.07, 0, 4.3, 0.14, 3.8, palette.navy);
  for (let r = 0; r < (openAisle ? 2 : 4); r++)
    for (let c = 0; c < 5; c++)
      bedCell(g, (c - 2) * 0.72, (r - 1.5) * 0.72, plants[r * gardenCols + c] ?? null, false, 0.69);
  // Four arches and clear back/side cladding leave the growing bed visible from the front.
  for (const x of [-2.05, 0, 2.05]) {
    const arch = mesh(g, new T.TorusGeometry(1.8, 0.055, 8, 20, Math.PI), palette.cream, x, 0.24, 0);
    arch.rotation.y = Math.PI / 2;
  }
  for (const z of [-1.8, 1.8]) box(g, 0, 0.34, z, 4.15, 0.36, 0.11, palette.teal);
  box(g, 0, 0.91, -1.63, 4.13, 1.25, 0.07, 0xa4d9dc, 0, 0.32);
  // In the annex the end panes slide back alongside the two planted rows.
  for (const x of [-2.02, 2.02])
    box(g, x, 0.76, openAisle ? -0.754 : 0, 0.09, 1.25, openAisle ? 1.79 : 3.3, 0xa4d9dc, 0, 0.28);
  bulb(g, -1.83, 1.49, lit);
  // The supply tank and connected irrigation pipe are visible even in the wide base view.
  cyl(g, 2.46, 0.53, -0.85, 0.34, 0.34, 0.94, palette.metal, 16);
  cyl(g, 2.46, 1.02, -0.85, 0.28, 0.32, 0.12, palette.teal, 16);
  line(g, new T.Vector3(2.46, 0.24, -0.85), new T.Vector3(1.65, 0.24, -0.85), 0.06, palette.teal);
  for (const cx of [-1.1, 0, 1.1])
    box(g, cx, 1.48, -1.55, 0.75, 0.09, 0.09, lit ? palette.gold : palette.metal, lit ? palette.gold : 0);
  return g;
}

// Scout is a small wheeled bot with a mast camera and a status lamp, distinct from the expedition rover.
// Six rectangular treads. The lowest outer corner is on the tread nearest vertical.
export function scoutClearance(angle: number) {
  const sector = Math.PI / 3;
  const offset = Math.abs(angle - Math.round(angle / sector) * sector);
  return 0.24 - (0.232 * Math.cos(offset) + 0.03 * Math.sin(offset));
}

export function scoutBot(parent: T.Group, x: number, z: number, status: number) {
  const dock = group(parent, x, 0, z);
  const bot = group(dock);
  bot.name = 'Scout lunar helper';
  // A narrow hull under a thin deck leaves the wheels room to steer.
  box(bot, 0, 0.36, 0, 0.48, 0.31, 0.9, palette.teal).name = 'hull';
  box(bot, 0, 0.5, 0, 0.9, 0.025, 0.9, palette.teal).name = 'deck';
  box(bot, 0, 0.66, -0.04, 0.74, 0.32, 0.69, palette.cream);
  const wheels: T.Group[] = [];
  const steering: [T.Group, number][] = [];
  for (const z of [-0.33, 0.33]) {
    const shaft = cyl(bot, 0, .24, z, .05, .05, .92, palette.navy, 10);
    shaft.name = 'steering axle';
    shaft.rotation.z = Math.PI / 2;
  }
  for (const side of [-1, 1]) {
    for (const wheelZ of [-0.33, 0.33]) {
      const pivot = group(bot, side * 0.46, 0.24, wheelZ);
      // The angle that lines the wheel up with its circle about the body centre.
      steering.push([pivot, Math.atan(-wheelZ / (side * 0.46))]);
      const axle = group(pivot);
      wheels.push(axle);
      const wheel = cyl(axle, 0, 0, 0, 0.21, 0.21, 0.18, palette.navy, 16);
      wheel.rotation.z = Math.PI / 2;
      const hub = cyl(axle, side * 0.105, 0, 0, 0.155, 0.155, 0.03, palette.cream, 20);
      hub.rotation.z = Math.PI / 2;
      // A broad off-centre pointer keeps rotation readable at phone size.
      box(axle, side * 0.128, 0.07, 0, 0.016, 0.14, 0.085, palette.navy).name = 'hub mark';
      for (let i = 0; i < 6; i++) {
        const tread = group(axle);
        tread.rotation.x = i * Math.PI / 3;
        box(tread, 0, 0.211, 0, 0.2, 0.042, 0.06, palette.metal).name = 'tread';
      }
    }
  }
  cyl(bot, 0, 0.94, -0.1, 0.075, 0.09, 0.25, palette.metal);
  const head = group(bot, 0, 1.14, -0.1);
  box(head, 0, 0, 0, 0.63, 0.37, 0.46, palette.cream);
  box(head, 0, 0, 0.25, 0.53, 0.25, 0.07, palette.navy);
  for (const eye of [-0.13, 0.13]) {
    const lens = ball(head, eye, 0.02, 0.3, 0.085, 0x8be9eb, 12);
    lens.material.emissive.setHex(0x6cdadb);
    lens.material.emissiveIntensity = 0.68;
  }
  cyl(head, 0.24, 0.27, 0, 0.028, 0.03, 0.3, palette.navy, 8);
  const lamp = ball(head, 0.24, 0.44, 0, 0.1, status, 16);
  lamp.material.emissive.setHex(status);
  lamp.material.emissiveIntensity = 0.8;
  return {
    dock, bot, head, lamp,
    turnRadius: Math.hypot(0.46, 0.33),
    restOn(height: number) {
      const left = scoutClearance(wheels[0]!.rotation.x);
      const right = scoutClearance(wheels[2]!.rotation.x);
      dock.position.y = height - Math.min(left, right) * dock.scale.y;
    },
    // 0 points the wheels straight ahead, 1 sets them to pivot on the spot.
    steer(amount: number) {
      for (const [pivot, angle] of steering) pivot.rotation.y = angle * amount;
    },
    // World distances rolled by the wheels on the -x and +x sides. Radius includes the tread.
    roll(distance: number, otherDistance = distance) {
      for (let i = 0; i < wheels.length; i++)
        wheels[i]!.rotation.x = (i < 2 ? distance : otherDistance) / (0.232 * dock.scale.x);
    },
  };
}
interface WheelKit {
  readonly tire: T.CylinderGeometry;
  readonly hub: T.CylinderGeometry;
  readonly axle: T.CylinderGeometry;
  readonly mark: T.BoxGeometry;
  readonly lug: T.BoxGeometry;
  readonly dark: T.MeshStandardMaterial;
  readonly light: T.MeshStandardMaterial;
}
// One set of geometry and materials is shared by all six wheels of a rover.
function wheelKit(): WheelKit {
  const lit = (color: number) => new T.MeshStandardMaterial({ color, roughness: 0.72 });
  return {
    tire: new T.CylinderGeometry(tireRadius, tireRadius, 0.25, 24),
    hub: new T.CylinderGeometry(0.12, 0.12, 0.09, 12),
    axle: new T.CylinderGeometry(0.04, 0.04, 1.38, 8),
    mark: new T.BoxGeometry(0.016, 0.1, 0.05),
    lug: new T.BoxGeometry(0.23, (wheelRadius - tireRadius) * 2, 0.07),
    dark: lit(palette.navy),
    light: lit(palette.metal),
  };
}
// The group pivots on the axle line, so rotation.x rolls tire, lugs, hub and marker together.
// Children: 0 tire, 1 hub, 2 hub marker, 3..8 tread lugs.
function wheelAssembly(parent: T.Group, kit: WheelKit, x: number, z: number) {
  const wheel = group(parent, x, wheelCenterY, z);
  const hubX = x * 0.19;
  const tire = new T.Mesh(kit.tire, kit.dark);
  tire.rotation.z = Math.PI / 2;
  const hub = new T.Mesh(kit.hub, kit.light);
  hub.rotation.z = Math.PI / 2;
  hub.position.x = hubX;
  const mark = new T.Mesh(kit.mark, kit.dark);
  mark.position.set(hubX + Math.sign(x) * 0.053, 0.06, 0);
  wheel.add(tire, hub, mark);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const lug = new T.Mesh(kit.lug, kit.light);
    lug.position.set(0, Math.cos(a) * tireRadius, Math.sin(a) * tireRadius);
    lug.rotation.x = a;
    wheel.add(lug);
  }
  return wheel;
}
export function rover(parent: T.Group, x = 0, z = 0, scale = 1, upgraded = false) {
  return buildRover(parent, x, z, scale, upgraded, false).root;
}
/** Same vehicle for the expedition track: lifted so the treads meet the track top, with wheel handles. */
export function expeditionRover(parent: T.Group, x = 0, z = 0, scale = 1, upgraded = false) {
  return buildRover(parent, x, z, scale, upgraded, true);
}
function buildRover(
  parent: T.Group,
  x: number,
  z: number,
  scale: number,
  upgraded: boolean,
  expedition: boolean,
): RoverRig {
  const root = group(parent, x, 0, z);
  root.scale.setScalar(scale);
  const g = expedition ? group(root, 0, contactLift(scale), 0) : root;
  box(g, 0, 0.54, 0, 1.22, 0.35, 1.53, palette.orange);
  box(g, 0, 0.87, -0.13, 0.84, 0.42, 0.92, palette.cream);
  box(g, 0, 1.04, 0.31, 0.7, 0.26, 0.09, palette.navy);
  box(g, 0, 1.19, -0.18, 0.92, 0.13, 1.04, palette.teal);
  const kit = wheelKit();
  const wheels: T.Group[] = [];
  for (const z of [-0.63, 0, 0.63]) {
    const axle = new T.Mesh(kit.axle, kit.dark);
    axle.position.set(0, wheelCenterY, z);
    axle.rotation.z = Math.PI / 2;
    g.add(axle);
    for (const x of [-0.69, 0.69]) wheels.push(wheelAssembly(g, kit, x, z));
  }
  for (const x of [-0.33, 0.33]) ball(g, x, 0.6, 0.8, 0.12, upgraded ? palette.gold : palette.cream, 12);
  cyl(g, 0, 1.44, -0.42, 0.04, 0.04, 0.48, palette.navy, 8);
  ball(g, 0, 1.69, -0.42, 0.1, palette.orange);
  if (upgraded) {
    box(g, 0, 0.92, -0.77, 0.52, 0.49, 0.25, palette.teal);
    box(g, 0, 1.15, -0.77, 0.19, 0.1, 0.16, palette.gold);
  }
  return { root, wheels };
}
export function probe(parent: T.Group, x = 0, z = 0, scale = 1) {
  const g = group(parent, x, 0.28, z);
  g.scale.setScalar(scale);
  cyl(g, 0, 0.23, 0, 0.3, 0.31, 0.5, palette.orange, 12);
  for (const side of [-1, 1]) {
    box(g, side * 0.48, 0.31, 0, 0.38, 0.09, 0.1, palette.cream);
    box(g, side * 0.87, 0.32, 0, 0.56, 0.08, 0.67, palette.blue);
    box(g, side * 0.87, 0.38, 0, 0.025, 0.035, 0.67, palette.metal);
  }
  cyl(g, 0, 0.61, 0, 0.38, 0.16, 0.18, palette.cream, 18);
  ball(g, 0, 0.74, 0, 0.085, palette.teal);
  return g;
}
export const roverPoints: Record<Site, [number, number]> = {
  base: [-3.8, 2.65],
  ridge: [-0.8, -2.8],
  crater: [4.15, 2.45],
  ice: [4.25, -2.8],
};
export function sampleSite(parent: T.Group, site: Site, collected: boolean) {
  const [x, z] = roverPoints[site],
    g = group(parent, x, 0, z);
  if (site === 'base') {
    pad(g, 0, 0).scale.setScalar(0.5);
    box(g, -1.25, 0.3, 0, 0.48, 0.6, 0.85, palette.teal);
    return g;
  }
  if (site === 'crater') {
    disc(g, 0, 0, 1.48, 0x817f95);
    ring(g, 0, 0.08, 0, 1.35, 0.16, 0xd0ced7);
  }
  for (let i = 0; i < 5; i++) {
    // Keep stones beyond the parking circle, on the side away from incoming tracks.
    const r = 0.21 + seed(i + 46) * 0.2;
    const along = (i - 2) * .64;
    const outside = 1.52 + seed(i + 17) * .17;
    const stone = mesh(
      g,
      new T.DodecahedronGeometry(r, 0),
      site === 'ice' ? 0x84cde4 : site === 'ridge' ? 0x625c78 : 0xc3bbc6,
      site === 'crater' ? outside : along,
      r * 0.4,
      site === 'crater' ? along : -outside,
    );
    stone.rotation.y = i * 0.7;
  }
  if (!collected) {
    ring(g, 0, 0.14, 0, 1.04, 0.055, palette.gold);
    ball(g, 0, 0.42, 0, 0.17, palette.gold, 12);
  }
  return g;
}
