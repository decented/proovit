import * as T from 'three';
import { train } from '../countryside/track';
import { BalloonLoop, loopLength } from '../countryside/line';
import { box, brass, cream, cylinder, darkWood, group, navy, red, teal, wood } from '../valley/bay/scenery';
import { metres } from '../valley/bay/glasshouse/measure-art';

export { box, brass, cream, cylinder, darkWood, group, navy, red, teal, wood, metres };
const brick = '#b66d52';
export const steel = '#617675';
export const amber = '#e0b361';
export const colours = ['#cf8055', '#7da5a9', '#c8ab4d', '#8ca678'];
export const skins = ['#b98b62', '#edc9a7', '#846044', '#d2a27b'];

function sphere(parent: T.Object3D, colour: string, x: number, y: number, z: number, r: number) {
  const m = new T.Mesh(
    new T.SphereGeometry(r, 12, 8),
    new T.MeshStandardMaterial({ color: colour, roughness: 0.8 }),
  );
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
export function railwayScene() {
  const scene = new T.Group();
  box(scene, '#9ab87d', 0, -0.15, 0, 80, 0.28, 80);
  for (let i = 0; i < 18; i++) {
    const x = -9 + i * 1.06;
    box(scene, i % 2 ? '#c6b599' : '#cebda0', x, 0.045, -4.05, 1.02, 0.08, 0.38);
  }
  for (const x of [-7, -4.5, 4.5, 7]) {
    const tree = group(scene, x, 0, -5.0);
    cylinder(tree, darkWood, 0, 0.65, 0, 0.1, 1.26);
    for (let i = 0; i < 3; i++)
      sphere(tree, i % 2 ? '#82a764' : '#679459', (i - 1) * 0.27, 1.57 + 0.14 * (i % 2), 0, 0.56);
  }
  const shed = group(scene, 0, 0, -5.08);
  box(shed, brick, 0, 0.86, 0, 3.8, 1.72, 1.32);
  box(shed, cream, 0, 1.77, 0, 3.92, 0.14, 1.46);
  for (const side of [-1, 1])
    box(shed, '#966650', side * 0.99, 2.01, 0, 2.12, 0.16, 1.62).rotation.z = -side * 0.24;
  for (const x of [-1.28, 1.28]) {
    box(shed, cream, x, 1.17, 0.68, 0.71, 0.7, 0.11);
    box(shed, '#8db1b5', x, 1.17, 0.76, 0.56, 0.54, 0.06);
    box(shed, darkWood, x, 1.17, 0.8, 0.05, 0.56, 0.04);
  }
  box(shed, teal, 0, 0.58, 0.69, 0.86, 1.16, 0.1);
  box(shed, brass, 0.29, 0.61, 0.77, 0.08, 0.1, 0.05);
  return scene;
}

export interface Route {
  length: number;
  point(d: number): T.Vector3;
  tangent(d: number): T.Vector3;
}
export function fromCurve(curve: T.Curve<T.Vector3>): Route {
  const length = curve.getLength();
  function sample(d: number) {
    if (d < 0) return curve.getPointAt(0).addScaledVector(curve.getTangentAt(0), d);
    if (d > length) return curve.getPointAt(1).addScaledVector(curve.getTangentAt(1), d - length);
    return curve.getPointAt(d / length);
  }
  return { length, point: sample, tangent: (d) => curve.getTangentAt(T.MathUtils.clamp(d / length, 0, 1)) };
}
export function straight(a: number, b: number, z = 0): Route {
  const sign = Math.sign(b - a),
    length = Math.abs(b - a);
  return {
    length,
    point: (d) => new T.Vector3(a + d * sign, 0, z),
    tangent: () => new T.Vector3(sign, 0, 0),
  };
}
export function curved(points: [number, number][]): Route {
  const curve = new T.CatmullRomCurve3(
    points.map(([x, z]) => new T.Vector3(x, 0, z)),
    false,
    'centripetal',
  );
  curve.arcLengthDivisions = 200;
  return fromCurve(curve);
}

export function circuit(half = 2.95, radius = 1.42) {
  const line = straight(-half, half),
    length = line.length;
  const span = (loopLength * radius) / 5;
  const loop = (sign: 1 | -1): Route => {
    const raw = new BalloonLoop(new T.Vector3(), sign);
    return {
      length: span,
      point(d) {
        return raw
          .getPointAt(T.MathUtils.clamp(d / span, 0, 1))
          .multiplyScalar(radius / 5)
          .add(new T.Vector3(sign * half, 0, 0));
      },
      tangent(d) {
        return raw.getTangentAt(T.MathUtils.clamp(d / span, 0, 1));
      },
    };
  };
  const factory = loop(1),
    farm = loop(-1);
  const back = length + span,
    farmSwitch = back + length,
    total = farmSwitch + span;
  function point(d: number) {
    const x = T.MathUtils.euclideanModulo(d, total);
    if (x <= length) return line.point(x);
    if (x < back) return factory.point(x - length);
    if (x <= farmSwitch) return line.point(farmSwitch - x);
    return farm.point(x - farmSwitch);
  }
  const route: Route = {
    length: total,
    point,
    tangent: (d) =>
      point(d + 0.035)
        .sub(point(d - 0.035))
        .normalize(),
  };
  return {
    line,
    factory,
    farm,
    route,
    length,
    span,
    farmSwitch,
    total,
    start(side: number) {
      return (side === 1 ? length : farmSwitch) - 1.1;
    },
  };
}

export function rails(scene: T.Group, route: Route, scale = 0.42, colour = '#9c917e') {
  const model = group(scene);
  const step = Math.max(0.09, 0.42 * scale);
  const n = Math.max(2, Math.ceil(route.length / step));
  function strip(offset: number, width: number, y: number, paint: string) {
    const vertices: number[] = [],
      indices: number[] = [];
    for (let i = 0; i <= n; i++) {
      const distance = (route.length * i) / n;
      const p = route.point(distance),
        t = route.tangent(distance);
      for (const side of [-1, 1]) {
        const w = offset + (side * width) / 2;
        vertices.push(p.x + t.z * w, y, p.z - t.x * w);
      }
      if (i) {
        const at = (i - 1) * 2;
        indices.push(at, at + 2, at + 1, at + 1, at + 2, at + 3);
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    model.add(new T.Mesh(geometry, new T.MeshStandardMaterial({ color: paint, side: T.DoubleSide })));
  }
  strip(0, 1.92 * scale, 0.025, colour);
  const count = Math.max(1, Math.floor(route.length / (0.55 * scale)));
  const sleepers = new T.InstancedMesh(
    new T.BoxGeometry(1.6 * scale, 0.1 * scale, 0.23 * scale),
    new T.MeshStandardMaterial({ color: '#7c6954' }),
    count,
  );
  const matrix = new T.Matrix4(),
    q = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0),
    unit = new T.Vector3(1, 1, 1);
  for (let i = 0; i < count; i++) {
    const distance = ((i + 0.5) * route.length) / count;
    const p = route.point(distance),
      t = route.tangent(distance);
    p.y = 0.045;
    q.setFromAxisAngle(up, Math.atan2(t.x, t.z));
    matrix.compose(p, q, unit);
    sleepers.setMatrixAt(i, matrix);
  }
  model.add(sleepers);
  for (const side of [-1, 1]) strip(side * 0.48 * scale, 0.1 * scale, 0.1, '#65706c');
  return model;
}

// Use the actual countryside engine and cream coach. Every vehicle follows its
// own arc-length location and wheelbase chord, including both balloon turns.
export function miniature(scene: T.Group, scale: number, coach = true, passengers = 0) {
  const source = new T.Scene();
  const m = train(source);
  const engine = m.engine,
    car = m.coach.root;
  scene.add(engine);
  engine.scale.setScalar(scale);
  if (coach) {
    scene.add(car);
    car.scale.setScalar(scale);
    m.coach.seats(passengers);
  }
  for (const obj of [...source.children])
    obj.traverse((child) => {
      if (!(child instanceof T.Mesh)) return;
      child.geometry.dispose();
      for (const material of Array.isArray(child.material) ? child.material : [child.material])
        material.dispose();
    });
  const spacing = 3.55 * scale;
  function poseVehicle(root: T.Group, d: number, route: Route, radius: number) {
    const front = route.point(d + 0.95 * scale),
      back = route.point(d - 0.95 * scale);
    root.position.lerpVectors(back, front, 0.5);
    root.position.y = Math.max(0.01, 0.1 - 0.21 * scale);
    root.rotation.y = Math.atan2(front.x - back.x, front.z - back.z);
    for (const child of root.children) if (child.name === 'Wheel') child.rotation.x = d / (radius * scale);
  }
  return {
    engine,
    coach: coach ? car : undefined,
    spacing,
    pose(d: number, route: Route) {
      poseVehicle(engine, d, route, 0.385);
      if (coach) poseVehicle(car, d - spacing, route, 0.29);
    },
    seats(n: number) {
      if (coach) m.coach.seats(n);
    },
  };
}

export function lever(scene: T.Group, x: number, z: number, engaged: boolean, locked = false) {
  const model = group(scene, x, 0.08, z);
  box(model, navy, 0, 0.12, 0, 0.65, 0.24, 0.59);
  cylinder(model, brass, 0, 0.3, 0, 0.16, 0.11);
  const handle = box(model, locked ? red : teal, 0, 0.6, 0, 0.12, 0.52, 0.12);
  handle.rotation.z = engaged ? -0.4 : 0.4;
  sphere(model, cream, engaged ? 0.11 : -0.11, 0.82, 0, 0.095);
  if (locked) box(model, brass, 0, 0.37, 0.11, 0.31, 0.15, 0.16);
  return model;
}
export function signal(scene: T.Group, x: number, z: number, go: boolean) {
  const root = group(scene, x, 0, z);
  box(root, '#adab96', 0, 0.06, 0, 0.29, 0.12, 0.28);
  cylinder(root, navy, 0, 0.65, 0, 0.058, 1.13);
  box(root, navy, 0, 1.12, 0, 0.27, 0.51, 0.23);
  sphere(root, go ? '#395d54' : '#d65843', 0, 1.24, 0.13, 0.1);
  sphere(root, go ? '#87d5a3' : '#3c5f52', 0, 1.0, 0.13, 0.1);
  return root;
}
export function station(scene: T.Group, x: number, z: number, colour = teal, width = 2.2) {
  const base = group(scene, x, 0, z);
  box(base, '#b8a98e', 0, 0.13, 0, width, 0.26, 1.15);
  for (const i of [-1, 1]) box(base, darkWood, i * (width / 2 - 0.22), 0.63, -0.3, 0.095, 1.0, 0.1);
  box(base, colour, 0, 1.12, -0.3, width - 0.1, 0.17, 0.42);
  box(base, cream, 0, 1.23, -0.3, width, 0.055, 0.47);
  box(base, wood, 0, 0.34, 0.05, width * 0.74, 0.13, 0.38);
  return base;
}
export function arrow(scene: T.Group, x: number, z: number, direction: number) {
  const root = group(scene, x, 0.12, z);
  root.rotation.y = direction === 1 ? Math.PI : 0;
  box(root, direction ? teal : '#a5997e', 0, 0.08, 0, 0.8, 0.16, 0.47);
  box(root, cream, -0.1, 0.18, 0, 0.36, 0.045, 0.08);
  box(root, cream, 0.13, 0.18, 0.09, 0.25, 0.045, 0.07).rotation.y = 0.6;
  box(root, cream, 0.13, 0.18, -0.09, 0.25, 0.045, 0.07).rotation.y = -0.6;
  return root;
}
export function marker(scene: T.Group, x: number, z: number, n: number, selected: boolean) {
  const root = group(scene, x, 0.08, z);
  cylinder(root, navy, 0, 0.15, 0, 0.16, 0.27);
  cylinder(root, selected ? amber : cream, 0, 0.31, 0, 0.22, 0.075);
  metres(root, n, 0, 0.356, 0, 0.24, navy);
  return root;
}

export function traveller(parent: T.Group, id: number, seated: boolean, coat?: string) {
  const p = group(parent);
  const colour = coat ?? colours[(id - 1 + 4) % 4]!;
  const skin = skins[(id - 1 + 4) % 4]!;
  const bodyY = seated ? 0.38 : 0.51;
  box(p, colour, 0, bodyY, 0, 0.33, 0.38, 0.2);
  for (const side of [-1, 1]) {
    const leg = box(
      p,
      navy,
      side * 0.087,
      seated ? 0.14 : 0.18,
      seated ? 0.12 : 0,
      0.13,
      seated ? 0.21 : 0.34,
      0.13,
    );
    if (seated) leg.rotation.x = 0.46;
    sphere(p, darkWood, side * 0.09, seated ? 0.07 : 0.045, seated ? 0.22 : 0.055, 0.075);
    box(p, colour, side * 0.2, bodyY, 0.01, 0.1, 0.29, 0.1).rotation.z = side * 0.21;
    sphere(p, skin, side * 0.19, bodyY - 0.13, 0.06, 0.055);
  }
  sphere(p, skin, 0, bodyY + 0.31, 0.025, 0.135);
  const hair = sphere(
    p,
    ['#564438', '#99704e', '#3e3230', '#665142'][(id - 1 + 4) % 4]!,
    0,
    bodyY + 0.39,
    -0.012,
    0.13,
  );
  hair.scale.y = 0.52;
  for (const side of [-1, 1]) sphere(p, '#384340', side * 0.045, bodyY + 0.34, 0.14, 0.016);
  if (id === 3 || id === 4) box(p, amber, 0, bodyY + 0.18, 0.105, 0.31, 0.075, 0.035);
  return p;
}
export function wheelchair(parent: T.Group, id = 1) {
  const model = group(parent);
  for (const side of [-1, 1]) {
    const wheel = cylinder(model, navy, side * 0.31, 0.3, -0.1, 0.27, 0.1, 0.27, 18);
    wheel.rotation.z = Math.PI / 2;
    cylinder(model, '#c4c5ae', side * 0.37, 0.3, -0.1, 0.15, 0.06, 0.15, 18).rotation.z = Math.PI / 2;
    cylinder(model, steel, side * 0.25, 0.12, 0.31, 0.1, 0.09, 0.1).rotation.z = Math.PI / 2;
    box(model, steel, side * 0.21, 0.39, 0.03, 0.075, 0.1, 0.56);
  }
  box(model, navy, 0, 0.4, 0, 0.48, 0.09, 0.43);
  box(model, teal, 0, 0.63, -0.23, 0.46, 0.38, 0.1);
  box(model, steel, 0, 0.16, 0.35, 0.45, 0.08, 0.31);
  const person = traveller(model, id, true, '#8ea075');
  person.position.y = 0.36;
  return model;
}

export function coachRoom(scene: T.Group, x = 0, z = -0.4, scale = 1, fold = 0) {
  const room = group(scene, x, 0, z);
  room.scale.setScalar(scale);
  box(room, navy, 0, 0.31, 0, 5.1, 0.35, 2.78);
  box(room, '#c7a77c', 0, 0.57, 0, 4.95, 0.17, 2.65);
  const wheels: T.Group[] = [];
  for (const side of [-1, 1]) {
    for (const dx of [-1.76, 1.76]) {
      const wheel = group(room, dx, 0.31, side * 1.44);
      cylinder(wheel, navy, 0, 0, 0, 0.32, 0.2, 0.32, 16).rotation.x = Math.PI / 2;
      cylinder(wheel, brass, 0, 0, side * 0.12, 0.18, 0.08, 0.18, 12).rotation.x = Math.PI / 2;
      for (let n = 0; n < 4; n++)
        box(wheel, cream, 0, 0, side * 0.16, 0.035, 0.44, 0.025).rotation.z = (n * Math.PI) / 4;
      wheels.push(wheel);
    }
  }
  // Open roof and near wall are a cutaway of the same enamel-and-cream coach.
  box(room, '#477768', 0, 0.94, -1.3, 5.0, 0.62, 0.11);
  box(room, cream, 0, 1.27, -1.3, 5.05, 0.12, 0.12);
  for (const x of [-2.36, -1.25, 0, 1.25, 2.36]) box(room, cream, x, 1.58, -1.29, 0.1, 0.62, 0.13);
  box(room, teal, 0, 1.94, -1.3, 5.05, 0.14, 0.16);
  for (const side of [-1, 1]) box(room, teal, side * 2.43, 0.92, 0, 0.14, 0.55, 2.62);
  for (const x of [-1.7, 1.7]) box(room, teal, x, 0.81, 1.29, 1.42, 0.35, 0.13);
  const seats: T.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const row = Math.floor(i / 2),
      col = i % 2;
    const s = group(room, (col - 0.5) * 1.03, 0.66, (row - 0.5) * 1.65);
    s.name = `Seat ${i + 1}`;
    const isFolded = fold === row + 1;
    if (isFolded) {
      box(s, '#7d5947', 0, 0.32, (row ? 1 : -1) * 0.3, 0.95, 0.53, 0.13);
      box(s, '#c1a77c', 0, 0.04, 0, 0.92, 0.035, 0.69);
    } else {
      box(s, darkWood, 0, 0.13, 0, 0.93, 0.25, 0.68);
      box(s, '#985b4d', 0, 0.3, 0, 0.93, 0.16, 0.7);
      box(s, '#a86c54', 0, 0.56, (row ? 1 : -1) * 0.3, 0.93, 0.48, 0.14);
    }
    const label = group(s, 0, 0.025, (row ? -1 : 1) * 0.51);
    box(label, cream, 0, 0, 0, 0.48, 0.04, 0.29);
    metres(label, i + 1, 0, 0.032, 0, 0.24, navy);
    seats.push(s);
  }
  return { room, seats, wheels };
}
