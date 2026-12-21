import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sculptGeometry, type SculptData } from '@world/sculpt';
import oak from '@world/sculpt/data/treeOak.json';
import pine from '@world/sculpt/data/treePine.json';
import birch from '@world/sculpt/data/treeBirch.json';
import blossom from '@world/sculpt/data/treeBlossom.json';
import bush from '@world/sculpt/data/bush.json';
import grass from '@world/sculpt/data/grassTuft.json';
import daisies from '@world/sculpt/data/daisies.json';
import buttercups from '@world/sculpt/data/buttercups.json';
import bluebells from '@world/sculpt/data/bluebells.json';
import fencePost from '@world/sculpt/data/fencePost.json';
import fenceRail from '@world/sculpt/data/fenceRail.json';

const meadowSize = 56;
const meadowCentreZ = -4;
type Lane = readonly [x1: number, z1: number, x2: number, z2: number];
const roads: readonly Lane[] = [
  [-13, -2.3, 13, -2.3],
  [-13, 7.7, 13, 7.7],
  ...[-13, -4.5, 4.5, 13].map((x): Lane => [x, -2.3, x, 7.7]),
  [4.5, -12.8, 4.5, -2.3],
  [-9, -2.3, -9, 0.5],
];

function seeded(initial: number) {
  let seed = initial;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

function distanceToRoad(x: number, z: number) {
  let nearest = Infinity;
  for (const [x1, z1, x2, z2] of roads) {
    const dx = x2 - x1,
      dz = z2 - z1;
    const t = T.MathUtils.clamp(((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz), 0, 1);
    nearest = Math.min(nearest, Math.hypot(x - x1 - t * dx, z - z1 - t * dz));
  }
  return nearest;
}

// Keep the works themselves level, with soft rising countryside behind the fence.
function height(x: number, z: number) {
  const side = T.MathUtils.smoothstep(Math.abs(x), 18, 27);
  const far = T.MathUtils.smoothstep(-z, 19, 30);
  return side * (1.4 + 0.8 * Math.sin(z * 0.24 + 1)) + far * (2 + Math.sin(x * 0.19));
}

function meadow(scene: T.Scene, random: () => number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  const g = canvas.getContext('2d')!;
  const scale = canvas.width / meadowSize;
  g.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2 - meadowCentreZ * scale);
  const half = meadowSize / 2;
  g.fillStyle = '#89b365';
  g.fillRect(-half, meadowCentreZ - half, meadowSize, meadowSize);
  for (let i = 0; i < 950; i++) {
    const x = (random() - 0.5) * meadowSize;
    const z = meadowCentreZ + (random() - 0.5) * meadowSize;
    const r = 0.7 + random() * 3.4;
    const tint = g.createRadialGradient(x, z, 0, x, z, r);
    tint.addColorStop(0, i % 3 ? '#44794429' : '#f1e49c50');
    tint.addColorStop(1, '#e1e09800');
    g.fillStyle = tint;
    g.fillRect(x - r, z - r, r * 2, r * 2);
  }
  const paths = new Path2D();
  roads.forEach(([x1, z1, x2, z2], i) => {
    paths.moveTo(x1, z1);
    for (let sample = 1; sample <= 35; sample++) {
      const t = sample / 35;
      const bend = 0.13 * Math.sin(t * Math.PI) * Math.sin(t * Math.PI * 3 + i);
      paths.lineTo(
        T.MathUtils.lerp(x1, x2, t) + (x1 === x2 ? bend : 0),
        T.MathUtils.lerp(z1, z2, t) + (z1 === z2 ? bend : 0),
      );
    }
  });
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const [width, colour] of [
    [3.12, '#6e82583e'],
    [2.88, '#a4a36b'],
    [2.73, '#bfa16e'],
    [2.55, '#d3ae7d'],
    [2.38, '#dfba87'],
  ] as const) {
    g.lineWidth = width;
    g.strokeStyle = colour;
    g.stroke(paths);
  }
  // Dusty patches and worn turf interrupt the even bands of path colour.
  for (let i = 0; i < 460; i++) {
    const x = random() * 30 - 15;
    const z = random() * 24 - 13;
    if (distanceToRoad(x, z) > 1.1) continue;
    const r = 0.14 + random() * 0.5;
    const dust = g.createRadialGradient(x, z, 0, x, z, r);
    dust.addColorStop(0, i % 3 ? '#fff0c84d' : '#af804337');
    dust.addColorStop(1, '#fdf2d700');
    g.fillStyle = dust;
    g.fillRect(x - r, z - r, 2 * r, 2 * r);
  }
  // Short brush marks read as tufts in the distance and little grit underfoot.
  for (let i = 0; i < 42000; i++) {
    const x = (random() - 0.5) * (i < 28000 ? 34 : meadowSize);
    const z = (random() - 0.5) * (i < 28000 ? 26 : meadowSize) + (i < 28000 ? -1 : meadowCentreZ);
    const distance = distanceToRoad(x, z);
    const dirt = distance < 1.18 || (distance < 1.43 && random() < 0.55);
    g.fillStyle = dirt ? (i % 3 ? '#aa795849' : '#fff0c474') : i % 3 ? '#487d4461' : '#d7e48b6a';
    const r = 0.018 + random() * 0.044;
    g.beginPath();
    g.ellipse(x, z, r, r * (dirt ? 0.6 : 1.8), random() * Math.PI, 0, 2 * Math.PI);
    g.fill();
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  const geometry = new T.PlaneGeometry(meadowSize, meadowSize, 76, 76).rotateX(-Math.PI / 2);
  geometry.translate(0, 0, meadowCentreZ);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) position.setY(i, height(position.getX(i), position.getZ(i)));
  geometry.computeVertexNormals();
  const floor = new T.Mesh(geometry, new T.MeshLambertMaterial({ map: texture }));
  floor.name = 'Factory meadow and lanes';
  floor.receiveShadow = true;
  scene.add(floor);
  return texture;
}

type Planting = { at: T.Matrix4; tone: number };

function planting(scene: T.Scene, random: () => number) {
  const entries = new Map<SculptData, Planting[]>();
  function place(
    data: SculptData,
    x: number,
    z: number,
    scale = 1,
    angle = random() * Math.PI * 2,
    y = height(x, z),
    stretchX = scale,
  ) {
    const at = new T.Matrix4().makeRotationY(angle);
    at.scale(new T.Vector3(stretchX, scale, scale));
    at.setPosition(x, y, z);
    const list = entries.get(data) ?? [];
    list.push({ at, tone: 0.89 + 0.16 * random() });
    entries.set(data, list);
  }
  const trees = [oak, pine, birch, blossom];
  // Coppices leave a clear view of the buildings, with taller trees behind.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      const z = -13.6 + i * 1.63 + random() * 0.55;
      const x = side * (17.4 + random() * 2.1);
      place(trees[(i + (side === 1 ? 2 : 0)) % trees.length]!, x, z, 0.93 + random() * 0.63);
      if (i % 2 === 0) place(bush, side * (15.9 + random()), z + 0.5, 1.0 + random() * 0.4);
    }
    for (let i = 0; i < 13; i++) {
      const x = side * (21 + random() * 4);
      const z = -22 + random() * 30;
      place(trees[i % 3]!, x, z, 1.2 + random() * 0.68);
    }
  }
  for (let i = 0; i < 17; i++) {
    place(trees[i % 3]!, -24 + 3 * i, -23 - random() * 4.5, 1.2 + random() * 0.9);
  }
  for (let i = 0; i < 10; i++) {
    place(i % 3 ? oak : blossom, -16 + i * 0.72, -13.6 - random() * 2.3, 0.9 + random() * 0.4);
  }
  function safeToPlant(x: number, z: number) {
    if (Math.abs(x + 4.5) < 4.1 && Math.abs(z) < 2.62) return false; // Light trail
    if (distanceToRoad(x, z) < 1.72) return false;
    if (z < -7.5 && x > -13.7 && x < -4.5) return false; // Project expansion.
    if ([-9, 0, 9].some((sx) => Math.abs(x - sx) < 2.55 && [-5, 5].some((sz) => Math.abs(z - sz) < 2.15)))
      return false;
    return true;
  }
  for (let i = 0; i < 1770; i++) {
    const x = (random() - 0.5) * 33;
    const z = random() * 25 - 12;
    if (!safeToPlant(x, z)) continue;
    const data = i % 12 ? grass : i % 24 ? daisies : buttercups;
    place(data, x, z, 0.46 + random() * 0.62);
  }
  // A few beds of wildflowers at the edge of the woodland.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const centreX = side * (14.9 + random() * 1.4);
      const centreZ = -10 + random() * 22;
      const flower = [daisies, bluebells, buttercups][i % 3]!;
      for (let j = 0; j < 12; j++) {
        const x = centreX + (random() - 0.5) * 1.2;
        const z = centreZ + (random() - 0.5) * 1.2;
        if (safeToPlant(x, z)) place(flower, x, z, 0.67 + random() * 0.48);
      }
    }
  }
  function fence(x1: number, z1: number, x2: number, z2: number) {
    const count = Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 1.75);
    const stepX = (x2 - x1) / count,
      stepZ = (z2 - z1) / count;
    const angle = Math.atan2(-stepZ, stepX);
    const length = Math.hypot(stepX, stepZ);
    for (let i = 0; i <= count; i++) {
      const x = x1 + stepX * i,
        z = z1 + stepZ * i;
      place(fencePost, x, z, 1, angle);
      if (i === count) continue;
      for (const railHeight of [0.36, 0.73])
        place(fenceRail, x, z, 1, angle, height(x, z) + railHeight, length);
    }
  }
  fence(-15.15, -11, -15.15, 9.8);
  fence(15.15, -11, 15.15, 9.8);
  fence(-15.15, -11, 3, -11);
  fence(6, -11, 15.15, -11);
  for (const [data, list] of entries) {
    const small = data === grass || data === daisies || data === buttercups || data === bluebells;
    const geometry = sculptGeometry(data, { detail: 'lite' }).clone();
    const material = new T.MeshLambertMaterial({
      vertexColors: true,
      side: small ? T.DoubleSide : T.FrontSide,
    });
    const mesh = new T.InstancedMesh(geometry, material, list.length);
    mesh.name = data.name;
    const tint = new T.Color();
    list.forEach(({ at, tone }, index) => {
      mesh.setMatrixAt(index, at);
      mesh.setColorAt(index, tint.setRGB(tone, tone, tone));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
    mesh.castShadow = !small;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

// The background works are one mesh, including their window panes, brick caps
// and corrugated roof ribs. The player's camera may see them from either lane.
function works(scene: T.Scene) {
  const pieces: T.BufferGeometry[] = [];
  function part(
    geometry: T.BufferGeometry,
    colour: string,
    x: number,
    y: number,
    z: number,
    rotation = new T.Quaternion(),
  ) {
    const baked = geometry.index ? geometry.toNonIndexed() : geometry;
    if (baked !== geometry) geometry.dispose();
    baked.applyQuaternion(rotation).translate(x, y, z);
    const c = new T.Color(colour);
    const colours = new Float32Array(baked.getAttribute('position').count * 3);
    for (let i = 0; i < colours.length; i += 3) c.toArray(colours, i);
    baked.setAttribute('color', new T.BufferAttribute(colours, 3));
    pieces.push(baked);
  }
  function box(c: string, x: number, y: number, z: number, w: number, h: number, d: number, tilt = 0) {
    part(
      new T.BoxGeometry(w, h, d),
      c,
      x,
      y,
      z,
      new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), tilt),
    );
  }
  function cylinder(c: string, x: number, y: number, z: number, top: number, bottom: number, h: number) {
    part(new T.CylinderGeometry(top, bottom, h, 20), c, x, y, z);
  }
  function beam(c: string, from: T.Vector3, to: T.Vector3, width: number) {
    const delta = to.clone().sub(from);
    const midpoint = from.clone().lerp(to, 0.5);
    part(
      new T.BoxGeometry(width, delta.length(), width),
      c,
      midpoint.x,
      midpoint.y,
      midpoint.z,
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize()),
    );
  }
  function window(x: number, y: number, z: number, w: number, h: number) {
    box('#f4d9a2', x, y, z, w + 0.19, h + 0.19, 0.13);
    box('#729b9c', x, y, z + 0.075, w, h, 0.06);
    box('#b4d8d8', x, y + h * 0.22, z + 0.11, w - 0.05, h * 0.43, 0.02);
    box('#f3e6c7', x, y, z + 0.135, 0.066, h, 0.045);
    box('#f3e6c7', x, y, z + 0.135, w, 0.065, 0.045);
    box('#dcc596', x, y - h * 0.5 - 0.12, z + 0.09, w + 0.26, 0.12, 0.23);
  }
  function hall(
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    wall: string,
    roof: string,
    loading = false,
  ) {
    const eaves = z + d / 2;
    const rise = w * 0.25;
    box('#b5a18a', x, 0.16, z, w + 0.24, 0.32, d + 0.24);
    box(wall, x, h / 2, z, w, h, d);
    box('#eee0bd', x, 0.37, z, w + 0.1, 0.2, d + 0.1);
    box('#e6d5b1', x, h - 0.11, z, w + 0.16, 0.23, d + 0.16);
    const gable = new T.Shape()
      .moveTo(-w / 2, 0)
      .lineTo(0, rise)
      .lineTo(w / 2, 0)
      .closePath();
    part(new T.ExtrudeGeometry(gable, { depth: d, bevelEnabled: false }), wall, x, h, z - d / 2);
    const slope = Math.atan2(rise, w / 2);
    const rafter = Math.hypot(w / 2, rise) + 0.28;
    for (const side of [-1, 1]) {
      box(roof, x + (side * w) / 4, h + rise / 2 + 0.08, z, rafter, 0.16, d + 0.45, -side * slope);
      for (let i = -d / 2; i <= d / 2; i += 0.59) {
        box(
          '#7d8b7e',
          x + (side * w) / 4,
          h + rise / 2 + 0.17,
          z + i,
          rafter - 0.1,
          0.06,
          0.048,
          -side * slope,
        );
      }
    }
    box('#e5cc9b', x, h + rise + 0.14, z, 0.18, 0.18, d + 0.53);
    for (const side of [-1, 1]) {
      box('#f0d9ad', x + side * (w / 2 - 0.14), h / 2, eaves + 0.03, 0.23, h - 0.15, 0.16);
      window(x + side * w * 0.29, h * 0.66, eaves + 0.06, w * 0.18, 0.83);
    }
    if (loading) {
      const door = w * 0.38;
      box('#e8d3a5', x, 0.98, eaves + 0.06, door + 0.2, 2.02, 0.14);
      box('#5b8987', x, 0.94, eaves + 0.15, door, 1.88, 0.13);
      for (let j = 1; j <= 8; j++) box('#86afab', x, j * 0.204, eaves + 0.225, door - 0.07, 0.025, 0.028);
      box('#b7a384', x, 0.13, eaves + 0.28, door + 0.5, 0.24, 0.6);
      box('#d9a14a', x, 2.13, eaves + 0.16, door + 0.52, 0.16, 0.44);
    } else {
      box('#f1d7ac', x, 0.81, eaves + 0.08, 0.95, 1.62, 0.15);
      box('#a4563b', x, 0.77, eaves + 0.17, 0.78, 1.53, 0.09);
      box('#8fbdc0', x, 1.12, eaves + 0.23, 0.52, 0.52, 0.055);
      box('#e6be70', x + 0.25, 0.64, eaves + 0.24, 0.09, 0.07, 0.07);
    }
    const ventZ = eaves + 0.07;
    box('#dec8a3', x, h + rise * 0.35, ventZ, 0.58, 0.31, 0.11);
    for (let i = 0; i < 3; i++)
      box('#846e53', x, h + rise * 0.35 + (i - 1) * 0.069, ventZ + 0.07, 0.45, 0.028, 0.025);
  }
  hall(3.5, -16.1, 4.8, 5.2, 3.05, '#cd9262', '#517d75', true);
  hall(8.2, -16.1, 4.5, 5.2, 2.9, '#b3aa72', '#4b737f', true);
  hall(12.4, -17.0, 3.7, 4.8, 2.75, '#a7bcb1', '#9d6558');
  // The two brick exhaust stacks rise above their roof line.
  for (const [x, h] of [
    [7.7, 5.5],
    [10.6, 6.25],
  ] as const) {
    cylinder('#b16d50', x, h / 2, -18.1, 0.26, 0.38, h);
    for (const y of [h - 0.65, h - 0.27]) cylinder('#e9c69b', x, y, -18.1, 0.3, 0.31, 0.23);
    cylinder('#79544b', x, h + 0.02, -18.1, 0.34, 0.3, 0.14);
    cylinder('#4b4c4d', x, h + 0.096, -18.1, 0.23, 0.23, 0.03);
  }
  // Riveted water tank with a braced tower, hose and inspection platform.
  const tx = -3.7,
    tz = -15.2;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const x = tx + sx * 0.66,
        z = tz + sz * 0.66;
      box('#ae9a7e', x, 0.09, z, 0.36, 0.18, 0.36);
      box('#586b5e', x, 1.42, z, 0.15, 2.84, 0.15);
      beam('#819183', new T.Vector3(x, 0.35, z), new T.Vector3(tx - sx * 0.66, 2.55, z), 0.09);
      if (sx > 0) beam('#819183', new T.Vector3(x, 0.35, z), new T.Vector3(x, 2.55, tz - sz * 0.66), 0.09);
    }
  cylinder('#526b63', tx, 2.84, tz, 1.15, 1.03, 0.22);
  cylinder('#6d9c94', tx, 3.46, tz, 0.96, 0.96, 1.12);
  for (const y of [3.02, 3.63, 3.95]) cylinder('#527e79', tx, y, tz, 1, 1, 0.09);
  cylinder('#bba075', tx, 4.17, tz, 0.58, 1.06, 0.36);
  cylinder('#9b865f', tx, 4.43, tz, 0.17, 0.21, 0.19);
  cylinder('#50736b', tx + 0.85, 1.54, tz + 0.32, 0.075, 0.075, 2.92);
  box('#cbb185', tx, 0.22, tz, 1.82, 0.12, 1.82);
  const geometry = mergeGeometries(pieces);
  pieces.forEach((piece) => piece.dispose());
  const mesh = new T.Mesh(geometry, new T.MeshLambertMaterial({ vertexColors: true }));
  mesh.name = 'Factory halls and water tower';
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
}

/** Static countryside around the working yard. Scene meshes own their geometry
 * and materials; the caller can discard them with the other scene objects. */
export function grounds(scene: T.Scene): () => void {
  const texture = meadow(scene, seeded(731));
  planting(scene, seeded(137));
  works(scene);
  return () => texture.dispose();
}
