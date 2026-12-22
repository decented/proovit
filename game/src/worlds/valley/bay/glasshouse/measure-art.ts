import * as T from 'three';
import { box, brass, cream, cylinder, darkWood, group, navy, red, stone, teal, wood } from '../scenery';

export type Point = readonly [number, number];

// The engraved numerals are coloured geometry, so the same marks survive an
// offline run, reduced graphics and the scene's ordinary resource disposal.
const glyphs = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgecd', 'abc', 'abcdefg', 'abfgcd'];
export function metres(
  parent: T.Object3D,
  value: number,
  x: number,
  y: number,
  z: number,
  size = 0.22,
  colour = navy,
) {
  const figures = String(value);
  const label = group(parent, x, y, z);
  for (const [i, digit] of [...figures].entries()) {
    const at = (i - (figures.length - 1) / 2) * size * 0.8;
    const segments = glyphs[Number(digit)] ?? '';
    const stroke = (id: string, dx: number, dz: number, w: number, d: number) => {
      if (segments.includes(id)) box(label, colour, at + dx * size, 0, dz * size, w * size, 0.012, d * size);
    };
    stroke('a', 0, -0.46, 0.57, 0.1);
    stroke('g', 0, 0, 0.57, 0.1);
    stroke('d', 0, 0.46, 0.57, 0.1);
    stroke('f', -0.29, -0.23, 0.1, 0.4);
    stroke('b', 0.29, -0.23, 0.1, 0.4);
    stroke('e', -0.29, 0.23, 0.1, 0.4);
    stroke('c', 0.29, 0.23, 0.1, 0.4);
  }
  return label;
}

export function plaque(parent: T.Object3D, name: string, x: number, y: number, z: number, width: number, pixelWidth = Math.max(112, Math.round(width * 202)), depth = 0.42) {
  // This is a sign painted on a model. Accessible names and work instructions
  // come from the actions, with no dependence on the canvas being available.
  box(parent, cream, x, y, z, width, 0.08, depth);
  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = pixelWidth;
  canvas.height = 108;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = cream;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = navy;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 86px sans-serif';
  ctx.fillText(name, canvas.width / 2, canvas.height / 2, canvas.width - 16);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  const face = new T.Mesh(new T.PlaneGeometry(width - 0.015, depth - 0.01), new T.MeshBasicMaterial({ map: texture }));
  face.position.set(x, y + 0.046, z);
  face.rotation.x = -Math.PI / 2;
  face.userData.reading = name;
  parent.add(face);
}

export function deckLine(
  parent: T.Object3D,
  colour: string,
  a: Point,
  b: Point,
  y: number,
  width: number,
  height: number,
) {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const length = Math.hypot(dx, dz);
  if (length < 0.001) return;
  const plank = box(parent, colour, (a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, length, height, width);
  plank.rotation.y = -Math.atan2(dz, dx);
  return plank;
}
export function rod(parent: T.Object3D, colour: string, a: T.Vector3, b: T.Vector3, radius: number) {
  const length = a.distanceTo(b);
  if (length < 0.001) return;
  const middle = a.clone().lerp(b, 0.5);
  const segment = cylinder(parent, colour, middle.x, middle.y, middle.z, radius, length);
  segment.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return segment;
}
export function ground(colour: string) {
  const scene = new T.Group();
  box(scene, colour, 0, -0.12, 0, 80, 0.22, 80);
  return scene;
}

function tree(parent: T.Object3D, x: number, z: number, scale: number) {
  const crown = group(parent, x, 0, z);
  crown.scale.setScalar(scale);
  cylinder(crown, '#795c3f', 0, 0.74, 0, 0.11, 1.48, 0.085);
  const branchColours = ['#4f8551', '#659552', '#7ba65a'];
  for (const [i, offset] of [
    [0, 0],
    [-0.38, 0.23],
    [0.36, -0.17],
  ] as const) {
    const leaf = stone(
      crown,
      i,
      1.48 + Math.abs(i) * 0.16,
      offset,
      0.78 - Math.abs(i) * 0.2,
      branchColours[i < 0 ? 0 : i > 0 ? 2 : 1],
    );
    leaf.scale.set(1, 1.12, 1);
  }
}
function tuft(parent: T.Object3D, x: number, z: number, seed: number) {
  const root = group(parent, x, 0, z);
  const colour = seed % 2 ? '#7a9b55' : '#537f49';
  for (const i of [-1, 0, 1]) {
    box(root, colour, i * 0.06, 0.105, 0, 0.039, 0.22 + (seed % 3) * 0.035, 0.04).rotation.z = -i * 0.28;
  }
  if (seed % 3 === 0) {
    cylinder(root, '#8d9b49', 0, 0.17, 0.09, 0.016, 0.28);
    cylinder(root, seed % 2 ? '#f0c55e' : '#eee2c3', 0, 0.31, 0.09, 0.054, 0.042);
  }
}

// A continuous side path, orchard and uncultivated verges frame each worksite.
// The predicate leaves all working parts and the river itself clear.
export function meadow(scene: T.Group, clear: (x: number, z: number) => boolean) {
  for (let row = -10; row <= 10; row++) {
    for (let col = -4; col <= 4; col++) {
      const seed = Math.abs(row * 83 + col * 97);
      const x = col * 1.55 + Math.sin(seed * 0.71) * 0.48;
      const z = row * 1.51 + Math.sin(seed * 1.73) * 0.53;
      if (clear(x, z)) continue;
      cylinder(
        scene,
        seed % 2 ? '#9cb27c' : '#a5b781',
        x,
        0,
        z,
        0.48 + (seed % 3) * 0.19,
        0.026,
        0.51 + (seed % 3) * 0.19,
      );
      if (seed % 6 === 0) tree(scene, x, z, 0.81 + (seed % 4) * 0.12);
      else if (seed % 7 === 0) stone(scene, x, 0.16, z, 0.34, seed % 2 ? '#a5a69a' : '#8e9d89');
      else if (seed % 3 === 0) tuft(scene, x, z, seed);
    }
  }
}

// Curving channel runs beyond both ends of the camera. Its stone banks and
// broken reflections make the crossing part of the landscape.
export function canal(scene: T.Group) {
  const center = (z: number) =>
    z < -2
      ? -1.35 * Math.sin((Math.min(1, (-2 - z) / 5) * Math.PI) / 2)
      : z > 0.2
        ? 8.7 * Math.sin((Math.min(1, (z - 0.2) / 2.8) * Math.PI) / 2)
        : 0;
  function strip(left: number, right: number, colour: string, y: number) {
    const vertices: number[] = [];
    for (let z = -20; z < 20; z += 0.35) {
      const next = z + 0.35,
        a = center(z),
        b = center(next);
      vertices.push(a + left, y, z, b + left, y, next, a + right, y, z);
      vertices.push(a + right, y, z, b + left, y, next, b + right, y, next);
    }
    const mesh = new T.BufferGeometry();
    mesh.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    mesh.computeVertexNormals();
    scene.add(
      new T.Mesh(mesh, new T.MeshStandardMaterial({ color: colour, side: T.DoubleSide, roughness: 0.85 })),
    );
  }
  strip(-3.05, 3.05, '#c8b995', 0.012);
  strip(-2.82, 2.82, '#7ab6bb', 0.026);
  strip(-2.82, -2.55, '#93cbc5', 0.034);
  strip(2.55, 2.82, '#93cbc5', 0.034);
  for (let i = 0; i < 108; i++) {
    const z = -16 + ((i * 1.47) % 32);
    const x = center(z) + Math.sin(i * 2.7) * 2.37;
    box(scene, i % 4 ? '#a5d1cd' : '#d3e4d7', x, 0.044, z, 0.15 + (i % 4) * 0.08, 0.012, 0.04);
  }
  for (let i = 0; i < 22; i++) {
    const z = -8.4 + i * 0.81;
    if (Math.abs(z + 1.1) < 0.8) continue;
    const sign = i % 2 ? -1 : 1;
    stone(scene, center(z) + sign * 2.95, 0.075, z, 0.145 + (i % 3) * 0.05, '#9caa96');
  }
  return (x: number, z: number) => Math.abs(x - center(z)) < 3.25;
}

export function seedPot(parent: T.Object3D, x: number, z: number, y = 0, blossom = '#e1b14d') {
  const root = group(parent, x, y, z);
  cylinder(root, '#ae6345', 0, 0.12, 0, 0.13, 0.24, 0.18);
  cylinder(root, cream, 0, 0.235, 0, 0.19, 0.055);
  cylinder(root, '#5d4c36', 0, 0.26, 0, 0.15, 0.026);
  cylinder(root, '#497a4c', 0, 0.39, 0, 0.018, 0.28);
  for (const side of [-1, 1]) {
    const leaf = box(root, '#588948', side * 0.08, 0.37 + side * 0.04, side * 0.035, 0.18, 0.035, 0.09);
    leaf.rotation.z = side * 0.45;
    leaf.rotation.y = side * 0.4;
  }
  cylinder(root, blossom, 0, 0.53, 0, 0.075, 0.09, 0.085, 8);
  return root;
}

export function wagon(parent: T.Object3D, colour = red, planted = true) {
  const cart = group(parent);
  box(cart, navy, 0, 0.17, 0, 0.82, 0.13, 0.56);
  box(cart, colour, 0, 0.31, 0, 0.9, 0.17, 0.68);
  box(cart, wood, 0, 0.415, 0, 0.76, 0.1, 0.56);
  for (const x of [-0.27, 0.27]) {
    for (const z of [-0.35, 0.35]) {
      cylinder(cart, navy, x, 0.14, z, 0.14, 0.11).rotation.x = Math.PI / 2;
      cylinder(cart, brass, x, 0.14, z * 1.14, 0.069, 0.05).rotation.x = Math.PI / 2;
    }
  }
  rod(cart, darkWood, new T.Vector3(0.45, 0.26, 0), new T.Vector3(0.76, 0.59, 0), 0.025);
  box(cart, wood, 0.76, 0.61, 0, 0.075, 0.075, 0.24);
  if (planted) {
    seedPot(cart, -0.18, 0.03, 0.49, '#e37b45').scale.setScalar(0.76);
    seedPot(cart, 0.19, -0.03, 0.49, '#e7d14e').scale.setScalar(0.76);
  } else {
    box(cart, cream, 0, 0.62, 0, 0.53, 0.33, 0.38);
    box(cart, teal, 0, 0.62, 0.2, 0.1, 0.32, 0.035);
  }
  return cart;
}

export function nursery(parent: T.Object3D, x: number, z: number, w: number, d: number) {
  const frame = group(parent, x, 0, z);
  box(frame, '#aaa999', 0, 0.065, 0, w + 0.16, 0.13, d + 0.16);
  box(frame, '#d6c6a1', 0, 0.14, 0, w, 0.05, d);
  const archColour = '#547b64';
  // The open roof ribs and low glass sill leave the ramps and plants visible.
  for (const gx of [-w / 2, 0, w / 2]) {
    for (const gz of [-d / 2, d / 2]) {
      box(frame, archColour, gx, 0.84, gz, 0.07, 1.4, 0.075);
      rod(frame, archColour, new T.Vector3(gx, 1.52, gz), new T.Vector3(gx, 2, 0), 0.04);
    }
  }
  box(frame, archColour, 0, 1.52, -d / 2, w, 0.09, 0.08);
  box(frame, archColour, 0, 1.52, d / 2, w, 0.09, 0.08);
  box(frame, archColour, 0, 2, 0, w, 0.075, 0.075);
  box(frame, '#a8d4be', 0, 0.42, -d / 2, w - 0.04, 0.43, 0.05);
  box(frame, '#bddbd0', w / 2, 0.42, 0, 0.055, 0.43, d - 0.04);
  for (const row of [-1, 1]) {
    box(frame, darkWood, 0, 0.25, row * d * 0.27, w * 0.8, 0.2, d * 0.27);
    for (let i = -1; i <= 1; i++)
      seedPot(frame, i * w * 0.22, row * d * 0.27, 0.35, row < 0 ? '#edbb4b' : '#bc5848').scale.setScalar(
        0.78,
      );
  }
  return frame;
}

export function pennant(parent: T.Object3D, x: number, z: number, colour = red) {
  const root = group(parent, x, 0, z);
  cylinder(root, darkWood, 0, 0.61, 0, 0.027, 1.2);
  box(root, colour, 0.19, 1.04, 0, 0.38, 0.22, 0.045);
  cylinder(root, cream, 0, 1.24, 0, 0.065, 0.077);
  return root;
}

// Beyond the work surface the same canal, launch and nursery stay visible.
// Keep tall scenery outside the area occupied by manipulable parts.
export function wharfEdges(scene:T.Group,wet:boolean,clearForeground = false){
  // The low phone camera projects tall foreground trees onto the loading list.
  meadow(scene,(x,z)=>z<5.4 && z>-10.5 || Math.abs(x)<1.2 ||
    (clearForeground && z >= 5.4 && z < 9 && Math.abs(x) < 5));
  box(scene,'#71b3be',0,.016,-7.7,30,.04,5.42);
  for(let i=0;i<33;i++){
   const x=6.5*Math.sin(i*13.75),z=-5.4-(i%7)*.63;
   box(scene,i%3?'#98c9c8':'#bedcda',x,.054,z,.26+(i%4)*.16,.013,.045);
  }
  const launch=group(scene,wet?-2.45:2.54,.15,-6.9);
  launch.rotation.y=wet?.35:-.42;
  cylinder(launch,teal,0,.1,0,.5,.31,.66,10).scale.x=2.3;
  cylinder(launch,cream,0,.26,0,.64,.07,.64,10).scale.x=2.3;
  cylinder(launch,wood,0,.31,0,.52,.04,.52,10).scale.x=2.38;
  for(const x of [-.68,0,.68])box(launch,darkWood,x,.37,0,.16,.09,.88);
  const buoy=group(scene,wet?2.1:-2.1,.09,-6.2);
  cylinder(buoy,red,0,.15,0,.25,.35,.18);
  cylinder(buoy,cream,0,.36,0,.18,.07,.18);
  for(let i=-8;i<=8;i++)box(scene,'#c4af84',Math.sin(i*.24)*.32,.026,5.18+(i+8)*.64,1.72,.038,.68);
  for(const side of [-1,1])for(let i=0;i<4;i++)seedPot(scene,side*(1.28+i*.38),5.7+Math.sin(i)*.22,.05);
}
