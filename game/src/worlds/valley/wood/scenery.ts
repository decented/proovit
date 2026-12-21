import * as T from 'three';
import { mergeSculpts, type Placed, type SculptData } from '@world/sculpt';
import oak from '@world/sculpt/data/treeOak.json';
import birch from '@world/sculpt/data/treeBirch.json';
import pine from '@world/sculpt/data/treePine.json';
import bush from '@world/sculpt/data/bush.json';
import bluebells from '@world/sculpt/data/bluebells.json';
import daisies from '@world/sculpt/data/daisies.json';
import buttercups from '@world/sculpt/data/buttercups.json';
import stones from '@world/sculpt/data/stones.json';
import mushrooms from '@world/sculpt/data/mushrooms.json';
import grass from '@world/sculpt/data/grassTuft.json';
import { type Cell, type WoodJob } from './model';

export type Motion = (seconds: number) => void;

export function group(parent: T.Group, x = 0, y = 0, z = 0): T.Group {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
function mesh(
  parent: T.Group,
  geometry: T.BufferGeometry,
  colour: string,
  x: number,
  y: number,
  z: number,
): T.Mesh {
  const m = new T.Mesh(geometry, new T.MeshStandardMaterial({ color: colour, roughness: 0.86 }));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
export function box(
  parent: T.Group,
  colour: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  return mesh(parent, new T.BoxGeometry(w, h, d), colour, x, y, z);
}
export function sphere(
  parent: T.Group,
  colour: string,
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number,
) {
  const m = mesh(parent, new T.SphereGeometry(1, 9, 7), colour, x, y, z);
  m.scale.set(rx, ry, rz);
  return m;
}
export function cylinder(
  parent: T.Group,
  colour: string,
  x: number,
  y: number,
  z: number,
  top: number,
  base: number,
  height: number,
  facets = 12,
) {
  return mesh(parent, new T.CylinderGeometry(top, base, height, facets), colour, x, y, z);
}
export function groundDisc(
  parent: T.Group,
  colour: string,
  x: number,
  z: number,
  rx: number,
  rz: number,
  y = 0.02,
) {
  const g = cylinder(parent, colour, x, y, z, 1, 1, 0.025, 28);
  g.scale.set(rx, 1, rz);
  g.castShadow = false;
  return g;
}
export function ring(
  parent: T.Group,
  colour: string,
  x: number,
  y: number,
  z: number,
  radius: number,
  thick: number,
) {
  const m = mesh(parent, new T.TorusGeometry(radius, thick, 7, 24), colour, x, y, z);
  m.rotation.x = Math.PI / 2;
  return m;
}

// Low plants sit beside the trails and can be tapped without obscuring the keeper.
export function habitatPlant(scene: T.Group, job: WoodJob, x: number, z: number, planted: boolean) {
  const bed = group(scene, x, 0, z);
  groundDisc(bed, '#77694b', 0, 0, 0.43, 0.37, 0.046);
  if (!planted) {
    for (let i = 0; i < 5; i++) {
      const angle = (i * Math.PI * 2) / 5;
      sphere(bed, '#c2ae85', Math.sin(angle) * 0.32, 0.085, Math.cos(angle) * 0.28, 0.1, 0.07, 0.08);
    }
    ring(bed, '#dcc487', 0, 0.069, 0, 0.19, 0.021);
    return bed;
  }
  if (job === 'pool') {
    for (let i = 0; i < 5; i++) {
      const angle = (i * Math.PI * 2) / 5;
      bankFlower(bed, Math.sin(angle) * 0.22, Math.cos(angle) * 0.2, i % 2 ? '#df83b7' : '#fff2b5');
    }
  } else {
    cylinder(bed, '#84644a', 0, 0.24, 0, 0.055, 0.065, 0.46);
    for (let i = 0; i < 5; i++) {
      const angle = (i * Math.PI * 2) / 5;
      const x = Math.sin(angle) * 0.18;
      const z = Math.cos(angle) * 0.18;
      sphere(bed, i % 2 ? '#77a45b' : '#527c46', x, 0.38 + (i % 2) * 0.08, z, 0.23, 0.29, 0.22);
      if (job === 'nest') {
        sphere(bed, '#bd444c', x * 1.7, 0.4 + (i % 2) * 0.1, z * 1.7, 0.048, 0.056, 0.052);
        sphere(bed, '#bf5e49', x * 1.5, 0.32, z * 1.55, 0.052, 0.06, 0.051);
      }
    }
    sphere(bed, '#84a85d', 0, 0.71, 0, 0.2, 0.19, 0.21);
  }
  return bed;
}

const floraGeometry = new Map<boolean, T.BufferGeometry>();
function forestFlora(reduced: boolean): T.BufferGeometry {
  const cached = floraGeometry.get(reduced);
  if (cached) return cached.clone();
  const plants: Placed[] = [];
  const matrix = new T.Object3D();
  const detail = reduced ? 'lite' : 'full';
  function plant(data: SculptData, x: number, z: number, scale: number, turn = 0) {
    matrix.position.set(x, 0, z);
    matrix.rotation.y = turn;
    matrix.scale.setScalar(scale);
    matrix.updateMatrix();
    plants.push({ data, at: matrix.matrix.clone(), options: { detail } });
  }
  const treeLine: Array<[SculptData, number, number, number]> = [
    [oak, -10.3, -5.7, 1.28],
    [pine, -8.2, -7, 1.28],
    [pine, -6.4, -7.7, 1.43],
    [pine, -4.4, -6.9, 1.28],
    [oak, -2.4, -7.3, 1.48],
    [birch, -0.3, -6.8, 1.19],
    [birch, 1.5, -7.2, 1.28],
    [oak, 3.8, -7.6, 1.35],
    [birch, 5.5, -6.9, 1.22],
    [pine, 7.8, -7.6, 1.46],
    [oak, 10.3, -6.0, 1.42],
    [birch, 10.6, -3.6, 1.12],
    [pine, 10.8, -1.4, 1.32],
    [oak, 11.1, 2.3, 1.42],
    [birch, 10.4, 5.7, 1.06],
    [oak, -10.9, -1.8, 1.26],
    [birch, -11.0, 1.8, 1.22],
    [pine, -11.8, 4.2, 1.3],
    [oak, -11.5, 7.1, 1.18],
    [birch, -7.6, 7.7, 1.08],
    // Beyond the clearing, a deeper belt of trees recedes into the woods.
    [pine, -12.2, -10, 1.6],
    [oak, -9.3, -10.6, 1.5],
    [birch, -6.8, -11.3, 1.6],
    [oak, -3.7, -10.8, 1.5],
    [pine, -0.7, -10.8, 1.65],
    [pine, 1.9, -10, 1.45],
    [birch, 4.4, -11.1, 1.6],
    [oak, 7.9, -10.5, 1.5],
    [pine, 11.0, -10.1, 1.5],
    [birch, 14, -5.6, 1.6],
    [oak, 14.2, -2, 1.7],
    [pine, 15, 1.5, 1.55],
    [oak, -14, -0.4, 1.45],
    [pine, -14, 3.5, 1.7],
    [oak, -14.6, 7, 1.45],
    // The tall phone view sees a longer stretch of woodland. Continue the
    // woodland beyond the playable clearing, leaving the entrance trail open.
    [pine, -11.3, -15.2, 1.7],
    [oak, -8.2, -15.8, 1.7],
    [pine, -5.5, -14.8, 1.6],
    [birch, -2.6, -16.3, 1.75],
    [oak, 0.3, -15.2, 1.6],
    [pine, 3.3, -16.4, 1.7],
    [oak, 6.2, -15.0, 1.6],
    [pine, 9.1, -15.8, 1.7],
    [pine, -9.4, 10.6, 1.35],
    [birch, -5.9, 11.2, 1.1],
    [oak, -8.0, 14.5, 1.4],
    [pine, -5.0, 16.7, 1.45],
    [oak, -9.0, 18.6, 1.5],
    [birch, -4.2, 20.8, 1.4],
    [oak, 9.1, 10.6, 1.3],
    [pine, 5.9, 11.7, 1.3],
    [birch, 7.8, 14.4, 1.25],
    [oak, 4.5, 16.3, 1.35],
    [pine, 9.0, 18.8, 1.5],
    [oak, 5.2, 21.2, 1.5],
  ];
  treeLine.forEach(([d, x, z, s], i) => plant(d, x, z, s, i * 1.62));
  const edges: Array<[number, number]> = [
    [-9.5, -6.2],
    [-7.3, -6.4],
    [-5, -6],
    [-3.3, -5.8],
    [-1.4, -5.5],
    [0.4, -6.4],
    [2.5, -6.2],
    [6.4, -5.9],
    [8.8, -5.1],
    [9.3, -3.1],
    [10, -0.2],
    [9.2, 1.8],
    [9.5, 4.7],
    [8.5, 6.7],
    [-10.2, 0],
    [-10, 2.9],
    [-9.4, 4.8],
    [-5.3, 4.9],
    [-4.4, 6.1],
    [-7, 6.5],
    [-10, 6.7],
    [-2.7, 3],
    [-1.2, 5.9],
    [1.9, 0.1],
    [6.8, 0.3],
    [0.7, -2.7],
    [-5.1, 10.7],
    [-3.7, 13.7],
    [-4.1, 17.1],
    [-6.5, 19],
    [4.7, 10.0],
    [4.0, 13.5],
    [3.4, 17.0],
    [6.5, 19.5],
  ];
  edges.forEach(([x, z], i) => {
    plant(bush, x, z, 0.7 + ((i * 5) % 8) * 0.1, i * 2.13);
    for (let k = 0; k < 3; k++) {
      const a = i * 2.4 + k * 2.1,
        r = 0.55 + k * 0.18;
      const flower = [bluebells, buttercups, daisies, grass][(i + k) % 4]!;
      plant(flower, x + Math.cos(a) * r, z + Math.sin(a) * r, 1.1 + k * 0.26, a);
    }
    if (i % 3 === 0) plant(mushrooms, x + 0.52, z + 0.5, 2, i);
    if (i % 5 === 0) plant(stones, x - 0.45, z + 0.64, 0.92, i);
  });
  const gladeMargins: Array<[number, number]> = [
    [-9.4, 1.2],
    [-8.2, 1.7],
    [-6.8, 1.85],
    [-4.1, 1.1],
    [-3.4, 0.3],
    [-2.5, 2.7],
    [-2.3, 4],
    [-3.2, 6.5],
    [-0.1, 7.9],
    [1.5, 6.5],
    [3.9, 6.6],
    [6, 6.4],
    [8.35, 5.35],
    [8.7, 2.1],
    [8.6, -0.8],
    [1.25, -4.3],
    [2.5, -5.4],
    [4.5, -5.55],
    [6.35, -5.5],
    [8.0, -4.4],
  ];
  gladeMargins.forEach(([x, z], i) => {
    plant(grass, x, z, 0.8 + (i % 4) * 0.12, i);
    plant(i % 2 === 0 ? daisies : bluebells, x + 0.52, z + 0.2, 1 + (i % 3) * 0.2, i * 1.4);
  });
  const merged = mergeSculpts(plants);
  // The vertex-coloured geometry belongs to this cache; each render uses an owned clone.
  floraGeometry.set(reduced, merged.geometry);
  return merged.geometry.clone();
}
function path(scene: T.Group, points: Array<[number, number]>, width: number) {
  const curve = new T.CatmullRomCurve3(points.map(([x, z]) => new T.Vector3(x, 0.04, z)));
  const positions: number[] = [],
    indices: number[] = [];
  const resolution = Math.max(12, points.length * 8);
  for (let i = 0; i <= resolution; i++) {
    const t = i / resolution,
      p = curve.getPoint(t),
      s = curve.getTangent(t);
    const w = width * (1 + Math.sin(i * 1.7) * 0.035);
    positions.push(
      p.x - (s.z * w) / 2,
      p.y,
      p.z + (s.x * w) / 2,
      p.x + (s.z * w) / 2,
      p.y,
      p.z - (s.x * w) / 2,
    );
    if (i < resolution) {
      const n = i * 2;
      indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
  }
  const geom = new T.BufferGeometry();
  geom.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  const m = mesh(scene, geom, '#c9b38a', 0, 0, 0);
  (m.material as T.MeshStandardMaterial).side = T.DoubleSide;
  m.castShadow = false;
}
function log(scene: T.Group, x: number, z: number, angle: number) {
  const g = group(scene, x, 0.26, z);
  g.rotation.y = angle;
  cylinder(g, '#886442', 0, 0, 0, 0.27, 0.32, 2.2).rotation.z = Math.PI / 2;
  for (const sign of [-1, 1]) {
    cylinder(g, '#c6a478', sign * 1.11, 0, 0, 0.25, 0.25, 0.018).rotation.z = Math.PI / 2;
    const heart = ring(g, '#8b6744', sign * 1.125, 0, 0, 0.145, 0.015);
    heart.rotation.set(0, Math.PI / 2, 0);
  }
  sphere(g, '#709b59', -0.35, 0.22, -0.09, 0.55, 0.12, 0.24);
  sphere(g, '#8cb65d', 0.28, 0.22, -0.08, 0.45, 0.14, 0.23);
}
export function woodland(reduced: boolean) {
  const scene = new T.Group();
  const groundGeometry = new T.PlaneGeometry(74, 74, 74, 74);
  const positions = groundGeometry.getAttribute('position');
  const colours: number[] = [];
  const light = new T.Color('#9ab477'),
    dark = new T.Color('#729a61');
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      y = positions.getY(i);
    const t = 0.45 + 0.25 * Math.sin(x * 0.77 + y * 0.24) + 0.19 * Math.sin(y * 0.59 - x * 0.43);
    const colour = dark.clone().lerp(light, T.MathUtils.clamp(t, 0, 1));
    colours.push(colour.r, colour.g, colour.b);
  }
  groundGeometry.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  const terrain = mesh(scene, groundGeometry, '#ffffff', 0, -0.035, 0);
  (terrain.material as T.MeshStandardMaterial).vertexColors = true;
  terrain.rotation.x = -Math.PI / 2;
  terrain.castShadow = false;
  groundDisc(scene, '#a5bc73', -6.3, -1.7, 4.7, 4.1);
  groundDisc(scene, '#96b46e', 4.8, -3.0, 4.4, 3.6);
  groundDisc(scene, '#a5bd79', 5.0, 3.6, 4.75, 3.05);
  path(
    scene,
    [
      [0.8, 27],
      [0.1, 21],
      [-0.6, 16],
      [-0.7, 13],
      [-0.9, 7],
      [-1, 4],
      [-1, 1],
      [-0.1, -1.9],
      [-1, -5.8],
    ],
    1.65,
  );
  path(
    scene,
    [
      [-1.1, 1.3],
      [-2.9, 1.1],
      [-4.8, 2.3],
      [-8.8, 2.8],
      [-10.4, 4.5],
    ],
    1.25,
  );
  path(
    scene,
    [
      [-0.8, -1.2],
      [1.2, -2.8],
      [3.0, -1.3],
      [6.8, -0.8],
      [8.4, -1.5],
    ],
    1.25,
  );
  path(
    scene,
    [
      [-0.85, 4.5],
      [1.3, 5.4],
      [4.5, 6.3],
      [7.4, 5.9],
      [8.6, 4.9],
    ],
    1.3,
  );
  const flora = new T.Mesh(forestFlora(reduced), new T.MeshLambertMaterial({ vertexColors: true }));
  flora.castShadow = flora.receiveShadow = true;
  scene.add(flora);
  log(scene, -7.2, 4.8, 0.24);
  log(scene, 7.9, -0.1, -0.62);
  // Small timber trailhead shelter and ranger notice, visible along the entrance path.
  const hut = group(scene, -3, 0, 4.3);
  for (const x of [-0.8, 0.8]) {
    box(hut, '#775941', x, 0.81, 0, 0.13, 1.62, 0.15);
    box(hut, '#9c7752', x, 0.07, 0, 0.25, 0.14, 0.28);
  }
  box(hut, '#bda378', 0, 1.12, 0, 1.72, 0.87, 0.11);
  for (let i = 0; i < 3; i++) box(hut, '#e6d4ae', 0.03, 1.38 - i * 0.22, 0.065, 1.27 - i * 0.21, 0.085, 0.02);
  box(hut, '#687d50', -0.48, 1.7, 0, 1.13, 0.12, 0.73).rotation.z = 0.39;
  box(hut, '#687d50', 0.48, 1.7, 0, 1.13, 0.12, 0.73).rotation.z = -0.39;
  return { scene, shelter: hut };
}

export function stonePoint(cell: Cell): [number, number] {
  return [-9.05 + cell[0] * 1.35, -4.7 + cell[1] * 1.38];
}
export function trailStone(scene: T.Group, cell: Cell, marked: boolean, current: boolean, warning: boolean) {
  const [x, z] = stonePoint(cell);
  const g = group(scene, x, 0, z);
  const shade = warning ? '#cf8659' : current ? '#edc882' : marked ? '#b1a68d' : '#c6cac0';
  const stone = cylinder(g, shade, 0, 0.09, 0, 0.39, 0.47, 0.18, 8);
  stone.rotation.y = (cell[0] * 4 + cell[1]) * 0.7;
  if (marked) {
    // Raised paw impressions clearly distinguish visited stones.
    groundDisc(g, '#846951', 0, 0.07, 0.105, 0.09, 0.188);
    for (let i = 0; i < 3; i++) groundDisc(g, '#846951', (i - 1) * 0.09, -0.075, 0.04, 0.055, 0.188);
  }
  if (current || warning) ring(g, current ? '#fff2b2' : '#c76c43', 0, 0.2, 0, 0.46, 0.045);
  return g;
}
export function trailLink(scene: T.Group, from: Cell, to: Cell) {
  const [ax, az] = stonePoint(from),
    [bx, bz] = stonePoint(to);
  const middle = group(scene, (ax + bx) / 2, 0.048, (az + bz) / 2);
  middle.rotation.y = Math.atan2(bx - ax, bz - az);
  for (const z of [-0.15, 0.15]) {
    groundDisc(middle, '#a08055', z < 0 ? -0.08 : 0.08, z, 0.085, 0.12, 0.014);
  }
}
export function fox(scene: T.Group, x: number, z: number) {
  return animatedFox(scene, x, z).root;
}
export function animatedFox(scene: T.Group, x: number, z: number) {
  const g = group(scene, x, 0, z);
  const russet = '#d6773d',
    cream = '#ffe0af',
    dark = '#513b32';
  sphere(g, russet, 0, 0.37, -0.06, 0.24, 0.3, 0.46);
  sphere(g, cream, 0, 0.39, 0.21, 0.22, 0.28, 0.24);
  const legs: Array<{ part: T.Mesh; z: number; stride: number }> = [];
  for (const dx of [-0.16, 0.16])
    for (const dz of [-0.27, 0.2])
      legs.push({
        part: sphere(g, dark, dx, 0.15, dz, 0.078, 0.19, 0.087),
        z: dz,
        stride: dx * dz > 0 ? 1 : -1,
      });
  sphere(g, russet, 0, 0.66, 0.31, 0.245, 0.24, 0.25);
  for (const x of [-0.16, 0.16]) {
    const ear = cylinder(g, russet, x, 0.9, 0.29, 0, 0.115, 0.25, 3);
    ear.rotation.z = x > 0 ? -0.17 : 0.17;
    sphere(g, dark, x, 0.88, 0.363, 0.044, 0.085, 0.024);
    sphere(g, dark, x * 0.73, 0.704, 0.533, 0.033, 0.035, 0.035);
  }
  sphere(g, cream, 0, 0.59, 0.53, 0.155, 0.105, 0.22);
  sphere(g, dark, 0, 0.615, 0.72, 0.056, 0.047, 0.046);
  const tailBase = group(g, 0.06, 0.38, -0.25);
  const tail = sphere(tailBase, russet, 0.13, 0, -0.32, 0.18, 0.19, 0.46);
  tail.rotation.y = -0.42;
  sphere(tailBase, cream, 0.28, -0.03, -0.66, 0.16, 0.15, 0.2).rotation.y = -0.42;
  return {
    root: g,
    pose(t: number, walking: boolean) {
      for (const { part, z, stride } of legs) {
        const swing = walking ? Math.sin(t * 11) * stride : 0;
        part.position.set(part.position.x, 0.15 + Math.abs(swing) * 0.035, z + swing * 0.065);
        part.rotation.x = swing * 0.48;
      }
      tailBase.rotation.y = Math.sin(t * (walking ? 3.5 : 1.25)) * 0.22;
    },
  };
}
export function bird(scene: T.Group, x: number, y: number, z: number, colour = '#588ba1') {
  const g = group(scene, x, y, z);
  sphere(g, colour, 0, 0.12, 0, 0.17, 0.19, 0.23);
  sphere(g, '#f4d29c', 0, 0.13, 0.13, 0.14, 0.15, 0.105);
  sphere(g, colour, 0, 0.28, 0.09, 0.13, 0.135, 0.14);
  cylinder(g, '#d79540', 0, 0.27, 0.253, 0, 0.052, 0.13, 5).rotation.x = Math.PI / 2;
  for (const dx of [-1, 1]) {
    sphere(g, '#293f3c', dx * 0.096, 0.306, 0.18, 0.02, 0.026, 0.02);
    sphere(g, colour, dx * 0.13, 0.125, -0.038, 0.085, 0.109, 0.2).rotation.z = dx * 0.27;
  }
  sphere(g, colour, 0, 0.15, -0.23, 0.09, 0.074, 0.2).rotation.x = 0.32;
  return g;
}
export function nestStand(
  scene: T.Group,
  x: number,
  z: number,
  occupied: boolean,
  capacity: number,
  fixed: boolean,
) {
  const g = group(scene, x, 0, z);
  cylinder(g, '#806244', 0, 0.68, 0, 0.065, 0.115, 1.36, 8);
  box(g, '#a48354', 0, 0.1, 0, 0.4, 0.18, 0.39);
  box(g, '#cfad78', 0, 1.26, 0, 0.65, 0.1, 0.49);
  if (occupied) {
    const width = 0.62 + (capacity - 1) * 0.34;
    box(g, fixed ? '#a98558' : '#cb9e62', 0, 1.56, 0, width, 0.52, 0.45);
    const roof = box(g, '#647d52', 0, 1.86, 0, width + 0.16, 0.1, 0.61);
    roof.rotation.x = -0.09;
    for (let i = 0; i < capacity; i++) {
      const px = (i - (capacity - 1) / 2) * 0.34;
      cylinder(g, '#514635', px, 1.59, 0.235, 0.087, 0.087, 0.03, 14).rotation.x = Math.PI / 2;
      cylinder(g, '#745539', px, 1.43, 0.3, 0.018, 0.018, 0.18).rotation.x = Math.PI / 2;
    }
  } else {
    box(g, '#95754d', 0, 1.31, 0, 0.4, 0.07, 0.27);
    box(g, '#d0b88e', 0, 1.36, 0, 0.28, 0.05, 0.22);
  }
  return g;
}
export function wateringCan(scene: T.Group, x: number, z: number, large: boolean) {
  const g = group(scene, x, 0, z);
  const colour = large ? '#488eaa' : '#c29a48';
  const scale = large ? 1.2 : 0.85;
  g.scale.setScalar(scale);
  cylinder(g, colour, 0, 0.29, 0, 0.34, 0.43, 0.53);
  cylinder(g, '#255b6e', 0, 0.57, 0, 0.18, 0.18, 0.035);
  const handle = ring(g, colour, 0, 0.68, 0, 0.26, 0.045);
  handle.rotation.set(0, 0, 0);
  cylinder(g, colour, 0.43, 0.35, 0, 0.065, 0.095, 0.65).rotation.z = -1.05;
  cylinder(g, '#d6c9a4', 0.735, 0.51, 0, 0.14, 0.105, 0.08).rotation.z = -1.05;
  return g;
}
export function leaf(scene: T.Group, x: number, y: number, z: number, flower: boolean = false) {
  const g = group(scene, x, y, z);
  groundDisc(g, '#5a9b59', 0, 0, 0.36, 0.3, 0);
  box(g, '#b2cf7d', 0.01, 0.022, 0, 0.45, 0.014, 0.02).rotation.y = -0.25;
  if (flower) {
    for (let i = 0; i < 6; i++)
      sphere(
        g,
        '#f2b5c0',
        Math.cos((i * Math.PI) / 3) * 0.1,
        0.09,
        Math.sin((i * Math.PI) / 3) * 0.1,
        0.12,
        0.065,
        0.07,
      ).rotation.y = (-i * Math.PI) / 3;
    sphere(g, '#f3cd62', 0, 0.11, 0, 0.066, 0.041, 0.066);
  }
  return g;
}
export function frog(scene: T.Group, x: number, y: number, z: number) {
  const g = group(scene, x, y, z);
  sphere(g, '#71a94a', 0, 0.13, 0, 0.21, 0.17, 0.25);
  for (const dx of [-1, 1]) {
    sphere(g, '#569d53', dx * 0.17, 0.09, -0.11, 0.12, 0.08, 0.18);
    sphere(g, '#a8c55d', dx * 0.12, 0.28, 0.08, 0.08, 0.105, 0.08);
    sphere(g, '#3d4930', dx * 0.12, 0.321, 0.14, 0.038, 0.044, 0.031);
  }
  sphere(g, '#c3cf7a', 0, 0.13, 0.18, 0.15, 0.073, 0.046);
  return g;
}

export function bankFlower(scene: T.Group, x: number, z: number, colour: string) {
  const g = group(scene, x, 0, z);
  cylinder(g, '#477a4a', 0, 0.17, 0, 0.025, 0.038, 0.34, 6);
  for (let i = 0; i < 5; i++) {
    const angle = (i * Math.PI * 2) / 5;
    sphere(g, colour, Math.cos(angle) * 0.105, 0.365, Math.sin(angle) * 0.105, 0.09, 0.065, 0.09);
  }
  sphere(g, '#f1c86e', 0, 0.4, 0, 0.074, 0.055, 0.074);
  return g;
}

export function butterfly(scene: T.Group, x: number, y: number, z: number) {
  const g = group(scene, x, y, z);
  sphere(g, '#554534', 0, 0, 0, 0.024, 0.029, 0.14);
  const wings = [-1, 1].map((side) => {
    const wing = group(g, side * 0.02);
    sphere(wing, '#e89a49', side * 0.14, 0, 0.045, 0.16, 0.025, 0.14);
    sphere(wing, '#f7d183', side * 0.1, 0.004, -0.09, 0.115, 0.027, 0.1);
    wing.rotation.z = side * 0.55;
    return wing;
  });
  g.scale.setScalar(1.35);
  return { root: g, wings };
}
