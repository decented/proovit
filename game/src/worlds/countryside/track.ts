import * as T from 'three';
import { box, cylinder, material, palette, riverX } from './scenery';
import { capacity, type Cargo } from '@core/session/railway';
import type { LandView, Stop } from './land';

import {
  atCircuit, circuitLength, circuitPoint, coachOffset, curve, engineOffset, direction, length,
  headingOf, loops, nearest, onPlatform, placeOnLine, samples, centres,
} from './line';

function signal(root: T.Object3D, distance: number, height: number) {
  const group = new T.Group();
  onPlatform(group, distance, 1.68, height);
  root.add(group);
  box(group, '#b2a18c', 0, 0.12, 0, 0.5, 0.24, 0.46);
  cylinder(group, '#3d5953', 0, 1.02, 0, 0.09, 0.13, 1.86);
  box(group, '#2d4443', 0, 1.98, 0, 0.38, 0.79, 0.32);
  const lamps = ['#ed533b', '#43d68e'].map((colour, i) => {
    const lens = new T.Mesh(
      new T.SphereGeometry(0.127, 16, 12),
      new T.MeshStandardMaterial({ color: colour, emissive: colour }),
    );
    lens.position.set(0, 2.17 - i * 0.37, 0.167);
    group.add(lens);
    box(group, '#273c39', 0, 2.34 - i * 0.37, 0.19, 0.35, 0.08, 0.25);
    return lens;
  });
  return {
    group,
    show(green: boolean) {
      lamps.forEach((lens, i) => {
        const lit = green === (i === 1);
        lens.material.emissiveIntensity = lit ? 1.15 : 0;
        lens.material.color.set(lit ? (i === 0 ? '#ff573b' : '#66efa7') : i === 0 ? '#65483d' : '#375d53');
      });
    },
  };
}

export function stationSignals(root: T.Object3D, stop: Stop, height: number) {
  return [signal(root, centres[stop] - 5.3, height), signal(root, centres[stop] + 5.3, height)] as const;
}

function strip(
  scene: T.Scene,
  offset: number,
  width: number,
  y: number,
  c: string,
  path: T.Curve<T.Vector3> = curve,
  points = samples,
) {
  const verts: number[] = [],
    indices: number[] = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!;
    const v = path.getTangentAt(i / (points.length - 1));
    for (const side of [-1, 1]) {
      const w = offset + (side * width) / 2;
      verts.push(p.x + v.z * w, y, p.z - v.x * w);
    }
    if (i > 0) {
      const b = (i - 1) * 2;
      indices.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const m = material(c);
  m.side = T.DoubleSide;
  scene.add(new T.Mesh(geometry, m));
}
function rails(scene: T.Scene, path: T.Curve<T.Vector3>, points: T.Vector3[]) {
  strip(scene, 0, 1.92, 0.027, '#9c9178', path, points);
  strip(scene, 0, 1.65, 0.034, '#b4a68f', path, points);
  const count = Math.floor(path.getLength() / 0.53);
  const sleepers = new T.InstancedMesh(new T.BoxGeometry(1.56, 0.105, 0.22), material('#766253'), count);
  const matrix = new T.Matrix4(),
    quat = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0),
    scale = new T.Vector3(1, 1, 1);
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const p = path.getPointAt(t), v = path.getTangentAt(t);
    quat.setFromAxisAngle(up, Math.atan2(v.x, v.z));
    p.y = 0.09;
    matrix.compose(p, quat, scale);
    sleepers.setMatrixAt(i, matrix);
    sleepers.setColorAt(i, new T.Color(i % 3 ? '#e2d0c3' : '#c4af99'));
  }
  scene.add(sleepers);
  for (const side of [-1, 1]) {
    strip(scene, side * 0.48, 0.115, 0.17, '#485250', path, points);
    strip(scene, side * 0.48, 0.085, 0.21, '#c9cac2', path, points);
  }
}
export function track(scene: T.Scene) {
  rails(scene, curve, samples);
  for (const loop of Object.values(loops)) rails(scene, loop, loop.getSpacedPoints(210));
  // The water crossing has stone abutments and timber parapets alongside the rails.
  const crossing = samples.find((p) => Math.abs(p.x - riverX(p.z)) < 0.07) ?? placeOnLine(length * 0.29);
  const bridge = nearest(crossing.x, crossing.z).along;
  const group = new T.Group();
  group.position.copy(crossing);
  const v = direction(bridge);
  group.rotation.y = Math.atan2(v.x, v.z);
  scene.add(group);
  box(group, '#b5a18c', 0, 0.026, 0, 3.25, 0.052, 4.8);
  for (const side of [-1, 1]) {
    box(group, '#84705d', side * 1.4, 0.15, 0, 0.25, 0.3, 4.95);
    box(group, '#c2ad8e', side * 1.4, 0.34, 0, 0.32, 0.13, 4.99);
    for (let i = 0; i < 5; i++) box(group, '#9a8167', side * 1.4, 0.64, -2 + i, 0.14, 0.58, 0.15);
    box(group, '#9a8167', side * 1.4, 0.95, 0, 0.16, 0.11, 4.2);
  }
  for (const z of [-2.5, 2.5]) box(group, '#998675', 0, 0.077, z, 3.4, 0.15, 0.48);
  // Freight siding branches into the loading yard, with the engine's main route remaining continuous.
  const branch = new T.CatmullRomCurve3(
    [
      placeOnLine(nearest(-13.4, 0.3).along),
      new T.Vector3(-12.1, 0, 1.4),
      new T.Vector3(-10, 0, 2.8),
      new T.Vector3(-8, 0, 3.75),
      new T.Vector3(-4.5, 0, 3.82),
    ],
    false,
    'centripetal',
  );
  const branchPoints = branch.getSpacedPoints(48);
  strip(scene, 0, 1.6, 0.031, '#a49a83', branch, branchPoints);
  const matrix = new T.Matrix4(),
    quat = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0),
    scale = new T.Vector3(1, 1, 1);
  const branchSleepers = new T.InstancedMesh(new T.BoxGeometry(1.35, 0.105, 0.21), material('#7d6857'), 16);
  for (let i = 0; i < 16; i++) {
    const p = branch.getPointAt(i / 16 + 0.025),
      v = branch.getTangentAt(i / 16 + 0.025);
    p.y = 0.09;
    quat.setFromAxisAngle(up, Math.atan2(v.x, v.z));
    matrix.compose(p, quat, scale);
    branchSleepers.setMatrixAt(i, matrix);
  }
  scene.add(branchSleepers);
  for (const side of [-1, 1]) {
    strip(scene, side * 0.48, 0.12, 0.176, '#485250', branch, branchPoints);
    strip(scene, side * 0.48, 0.075, 0.215, '#c9cac2', branch, branchPoints);
  }
  const bumper = new T.Group();
  bumper.position.copy(branch.getPointAt(1));
  const terminal = branch.getTangentAt(1);
  bumper.rotation.y = Math.atan2(terminal.x, terminal.z);
  scene.add(bumper);
  box(bumper, '#a17a55', 0, 0.35, 0, 1.35, 0.48, 0.24);
  box(bumper, '#d2b18b', 0, 0.62, 0.04, 1.45, 0.17, 0.27);
}
// Fit a whole number of wheel revolutions to the circuit so that resuming
// at a station across the distance seam preserves the visible spoke angle.
function wheelAngle(distance: number, radius: number) {
  const revolutions = Math.round(circuitLength / (2 * Math.PI * radius));
  return (distance / circuitLength) * revolutions * 2 * Math.PI;
}
function wheel(root: T.Object3D, x: number, z: number, radius: number, y: number) {
  const w = new T.Group();
  w.position.set(x, y, z);
  root.add(w);
  w.name = 'Wheel';
  cylinder(w, '#304344', 0, 0, 0, radius, radius, 0.17, 20).rotation.z = Math.PI / 2;
  cylinder(w, '#a06049', Math.sign(x) * 0.101, 0, 0, radius * 0.78, radius * 0.78, 0.055, 20).rotation.z =
    Math.PI / 2;
  for (let i = 0; i < 5; i++) {
    const spoke = box(w, '#e2b978', Math.sign(x) * 0.138, 0, 0, 0.045, radius * 1.38, 0.047);
    spoke.rotation.x = (i * Math.PI) / 5;
  }
  cylinder(w, '#e4c68c', Math.sign(x) * 0.139, 0, 0, radius * 0.24, radius * 0.24, 0.075, 10).rotation.z =
    Math.PI / 2;
  return { group: w, radius };
}
function boiler(root: T.Object3D, c: string, z: number, r: number, length: number) {
  const tube = cylinder(root, c, 0, 1.21, z, r, r, length, 24);
  tube.rotation.x = Math.PI / 2;
  return tube;
}
/** Passenger carriage with an actual doorway, steps, seats and open windows. */
function passengerCoach(scene: T.Scene) {
  const root = new T.Group();
  scene.add(root);
  root.name = 'Passenger coach';
  box(root, '#384d49', 0, 0.49, 0, 1.2, 0.19, 3.28);
  box(root, '#bc9d71', 0, 0.71, 0, 1.08, 0.24, 3.12);
  box(root, '#455f58', 0, 0.49, 1.76, 0.22, 0.18, 0.44);
  const wheels: T.Group[] = [];
  for (const x of [-0.48, 0.48]) {
    for (const z of [-0.99, 0.99]) {
      const wheel = new T.Group();
      wheel.position.set(x, 0.5, z);
      root.add(wheel);
      wheel.name = 'Wheel';
      cylinder(wheel, '#304344', 0, 0, 0, 0.29, 0.29, 0.18).rotation.z = Math.PI / 2;
      cylinder(wheel, '#a87954', Math.sign(x) * 0.095, 0, 0, 0.225, 0.225, 0.05).rotation.z = Math.PI / 2;
      for (let i = 0; i < 4; i++)
        box(wheel, '#e0b87c', Math.sign(x) * 0.128, 0, 0, 0.04, 0.38, 0.034).rotation.x = (i * Math.PI) / 4;
      wheels.push(wheel);
    }
  }
  const cream = '#f2d9a2';
  for (const z of [-1.52, 1.52]) {
    box(root, '#487768', 0, 1.44, z, 1.18, 1.50, 0.13);
    box(root, cream, 0, 2.24, z, 1.16, 0.26, 0.13);
    box(root, '#45625e', 0, 1.36, z * 1.045, 0.54, 0.51, 0.08);
  }
  const doors: T.Group[] = [];
  const riders: T.Group[][] = [[], []];
  for (const side of [-1, 1]) {
    const x = side * 0.59;
    for (const z of [-0.92, 0.92]) {
      box(root, '#487768', x, 0.99, z, 0.12, 0.46, 1.21);
      box(root, '#d9b66f', x * 1.07, 1.22, z, 0.055, 0.08, 1.19);
      box(root, cream, x, 2.24, z, 0.13, 0.26, 1.21);
      box(root, '#487768', x, 1.96, z, 0.12, 0.31, 1.21);
      box(root, '#d9b66f', x, 1.81, z, 0.135, 0.05, 1.21);
      for (const dz of [-0.59, 0, 0.59]) box(root, cream, x, 1.49, z + dz, 0.135, 0.59, 0.075);
      // Seats and heads are visible through the actual window openings.
      for (const dz of [-0.29, 0.29]) {
        box(root, '#824e45', side * 0.27, 1.09, z + dz, 0.42, 0.48, 0.38);
        const rider = new T.Group();
        rider.position.set(side * 0.34, 0, z + dz);
        root.add(rider);
        const index = riders[side === -1 ? 0 : 1]!.length;
        box(rider, ['#c67b41', '#677f99', '#daab53', '#7eae83'][index]!, 0, 1.27, 0, 0.23, 0.22, 0.23);
        sphere(rider, ['#b98159', '#edc9a2', '#8e6242', '#d5a076'][index]!, 0, 1.47, 0, 0.125);
        sphere(rider, ['#634a38', '#b98b55', '#473831', '#69442c'][index]!, 0, 1.55, 0.015, 0.105);
        rider.visible = false;
        riders[side === -1 ? 0 : 1]!.push(rider);
      }
    }
    box(root, '#af9b7b', side * 0.68, 0.56, 0, 0.28, 0.1, 0.64);
    box(root, '#c4b397', side * 0.79, 0.41, 0, 0.23, 0.1, 0.64);
    const door = new T.Group();
    door.position.x = side * 0.6;
    root.add(door);
    door.name = side === -1 ? 'Left door' : 'Right door';
    box(door, '#3b7164', 0, 1.53, 0, 0.12, 1.64, 0.62);
    box(door, cream, side * 0.07, 1.79, 0, 0.05, 0.62, 0.43);
    box(door, '#6c9ba0', side * 0.095, 1.79, 0, 0.05, 0.54, 0.35);
    box(door, '#dfbe75', side * 0.084, 1.28, 0.2, 0.045, 0.065, 0.07);
    doors.push(door);
  }
  box(root, '#3a5755', 0, 2.45, 0, 1.33, 0.14, 3.34).name = 'Coach ceiling';
  box(root, '#50736c', 0, 2.55, 0, 1.09, 0.13, 3.29);
  box(root, '#648377', 0, 2.63, 0, 0.74, 0.1, 3.25);
  for (const z of [-0.92, 0, 0.92]) cylinder(root, '#c2ad83', 0, 2.71, z, 0.095, 0.16, 0.12, 12);
  return {
    root,
    pose(distance: number) {
      atCircuit(root, distance);
      for (const w of wheels) w.rotation.x = wheelAngle(distance, 0.29);
    },
    open(amount: number, heading = 1) {
      doors[0]!.position.z = heading === 1 ? amount * 0.62 : 0;
      doors[1]!.position.z = heading === -1 ? amount * 0.62 : 0;
    },
    seats(count: number, heading = 1) {
      riders.forEach((side, sideIndex) =>
        side.forEach((rider, i) => {
          rider.visible = sideIndex === (heading === 1 ? 0 : 1) && i < count;
        }),
      );
    },
  };
}

export function freightPiece(kind: Cargo) {
  const root = new T.Group();
  if (kind === 'seeds') {
    const sack = sphere(root, '#d6ab73', 0, 0.27, 0, 0.31);
    sack.scale.set(0.96, 1.03, 0.93);
    cylinder(root, '#9c754b', 0, 0.59, 0, 0.1, 0.075, 0.12, 10);
    box(root, '#729057', 0, 0.32, 0.284, 0.19, 0.13, 0.028);
  } else {
    const parts = kind === 'parts';
    box(root, parts ? '#8daaaa' : '#ba8550', 0, 0.22, 0, 0.56, 0.43, 0.59);
    for (const x of [-0.19, 0.19]) {
      box(root, parts ? '#557d80' : '#93653e', x, 0.22, 0.301, 0.075, 0.43, 0.045);
      box(root, parts ? '#557d80' : '#cda06b', x, 0.44, 0, 0.075, 0.045, 0.59);
    }
    box(root, parts ? '#c5d1c9' : '#dfbf83', 0, 0.27, 0.316, 0.19, 0.13, 0.028);
    if (!parts)
      for (const x of [-0.13, 0.13])
        for (const z of [-0.14, 0.14]) sphere(root, z > 0 ? '#d65c41' : '#eeb644', x, 0.47, z, 0.13);
  }
  return root;
}

function sphere(root: T.Object3D, colour: string, x: number, y: number, z: number, radius: number) {
  const mesh = new T.Mesh(new T.SphereGeometry(radius, 12, 8), material(colour));
  mesh.position.set(x, y, z);
  root.add(mesh);
  return mesh;
}
export function placeFreight(piece: T.Group, index: number) {
  piece.position.set(((index % 2) - 0.5) * 0.55, 0.9, (Math.floor(index / 2) - 0.5) * 1.03);
  piece.scale.setScalar(0.88);
}
function cartCargo(root: T.Object3D, kind: LandView['cargo'], count: number) {
  const group = new T.Group();
  if (!kind) return group;
  for (let i = 0; i < count; i++) {
    const piece = freightPiece(kind);
    placeFreight(piece, i);
    group.add(piece);
  }
  root.add(group);
  return group;
}
export function train(scene: T.Scene) {
  const engine = new T.Group(),
    wagon = new T.Group();
  scene.add(engine, wagon);
  engine.name = 'Locomotive';
  wagon.name = 'Freight wagon';
  const coach = passengerCoach(scene);
  for (const [root, len] of [
    [engine, 1.7],
    [wagon, 1.35],
    [coach.root, 1.7],
  ] as const) {
    const shadow = new T.Mesh(
      new T.CircleGeometry(1, 24),
      new T.MeshBasicMaterial({ color: '#4d4938', transparent: true, opacity: 0.18, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(0.78, len, 1);
    shadow.position.set(0.08, 0.218, 0.03);
    root.add(shadow);
  }
  const coloured: T.Mesh[] = [];
  const body = box(engine, palette[0]!, 0, 0.66, 0, 1.12, 0.36, 3.06);
  coloured.push(body);
  box(engine, '#303e3c', 0, 0.53, 0, 1.19, 0.18, 3.28);
  const cab = box(engine, palette[0]!, 0, 1.3, -0.95, 1.1, 1.37, 1.11);
  coloured.push(cab);
  box(engine, '#354d4e', 0, 2.04, -0.94, 1.31, 0.16, 1.29);
  box(engine, '#f8e0a3', 0, 1.46, -1.526, 0.74, 0.62, 0.07);
  box(engine, '#7ea8ae', 0, 1.46, -1.565, 0.58, 0.46, 0.055);
  for (const side of [-1, 1]) {
    box(engine, '#f8e0a3', side * 0.565, 1.51, -0.98, 0.07, 0.66, 0.62);
    box(engine, '#48767d', side * 0.61, 1.51, -0.98, 0.07, 0.51, 0.47);
    box(engine, '#fff0b9', side * 0.65, 1.51, -0.98, 0.035, 0.5, 0.05);
    box(engine, '#d3a964', side * 0.59, 0.84, 0.22, 0.075, 0.11, 1.78);
  }
  coloured.push(boiler(engine, palette[0]!, 0.37, 0.49, 1.67));
  boiler(engine, '#c8a263', 0.02, 0.515, 0.095);
  boiler(engine, '#c8a263', 0.84, 0.515, 0.095);
  boiler(engine, '#334b4b', 1.18, 0.5, 0.22);
  const front = cylinder(engine, '#263c3c', 0, 1.21, 1.323, 0.39, 0.39, 0.08, 24);
  front.rotation.x = Math.PI / 2;
  const cap = cylinder(engine, '#d1a45a', 0, 1.21, 1.38, 0.17, 0.17, 0.09, 14);
  cap.rotation.x = Math.PI / 2;
  const head = cylinder(engine, '#e9d7a6', 0, 1.61, 1.38, 0.15, 0.15, 0.16, 14);
  head.rotation.x = Math.PI / 2;
  cylinder(engine, '#354d4a', 0, 1.88, 1.02, 0.145, 0.2, 0.54, 16);
  cylinder(engine, '#314746', 0, 2.18, 1.02, 0.23, 0.16, 0.15, 16);
  cylinder(engine, '#d0a45c', 0, 1.78, 0.21, 0.125, 0.19, 0.25, 18);
  box(engine, '#aa5444', 0, 0.48, 1.62, 1.37, 0.25, 0.19);
  box(engine, '#aa5444', 0, 0.48, -1.64, 1.37, 0.25, 0.19);
  const wheels: ReturnType<typeof wheel>[] = [];
  for (const side of [-1, 1]) {
    for (const z of [-1.02, 0, 0.98]) wheels.push(wheel(engine, side * 0.48, z, 0.385, 0.59));
    for (const z of [-0.79, 0.79]) wheels.push(wheel(wagon, side * 0.48, z, 0.29, 0.5));
  }
  box(wagon, '#394f4b', 0, 0.67, 0, 1.17, 0.28, 2.56);
  box(wagon, '#b08c55', 0, 0.82, 0, 1.1, 0.18, 2.48);
  for (const side of [-1, 1]) {
    box(wagon, '#9b7953', side * 0.54, 1, 0, 0.13, 0.43, 2.35);
    box(wagon, '#d3a46c', side * 0.54, 1.24, 0, 0.16, 0.105, 2.43);
    for (const z of [-0.78, 0, 0.78]) box(wagon, '#624f43', side * 0.62, 1, z, 0.055, 0.45, 0.11);
    box(wagon, '#ad8855', 0, 1, side * 1.14, 1.11, 0.45, 0.12);
  }
  for (const z of [-1.38, 1.38]) box(wagon, '#384c49', 0, 0.48, z, 0.22, 0.18, 0.52);
  box(engine, '#384c49', 0, 0.48, -1.78, 0.22, 0.18, 0.42);
  let cargo: LandView['cargo'];
  let cargoCount = 0;
  let load = new T.Group();
  const puffs = new T.Group();
  scene.add(puffs);
  for (let i = 0; i < 7; i++) {
    const mesh = new T.Mesh(
      new T.SphereGeometry(0.3, 12, 8),
      new T.MeshLambertMaterial({ color: '#f3f0d9', transparent: true, opacity: 0.63, depthWrite: false }),
    );
    puffs.add(mesh);
  }
  return {
    engine, wagon, coach,
    show(view: LandView) {
      for (const object of coloured)
        (object.material as T.MeshStandardMaterial).color.set(
          palette[view.colour % palette.length] ?? palette[0]!,
        );
      coach.seats(view.passengerCount ?? 0, headingOf(view));
      const count = view.cargo ? view.cargoCount ?? capacity : 0;
      if (cargo !== view.cargo || cargoCount !== count) {
        load.traverse((object) => {
          if (object instanceof T.Mesh) {
            object.geometry.dispose();
            (object.material as T.Material).dispose();
          }
        });
        load.removeFromParent();
        cargo = view.cargo;
        cargoCount = count;
        load = cartCargo(wagon, cargo, count);
      }
    },
    pose(d: number, time: number, moving: boolean, reduced: boolean) {
      const engineAt = d + engineOffset;
      atCircuit(engine, engineAt);
      atCircuit(wagon, d);
      coach.pose(d - coachOffset);
      for (const wheel of wheels) {
        const distance = wheel.group.parent === engine ? engineAt : d;
        wheel.group.rotation.x = wheelAngle(distance, wheel.radius);
      }
      puffs.visible = moving && !reduced;
      if (puffs.visible) {
        puffs.children.forEach((child, i) => {
          const life = (time * 0.68 + i / 7) % 1;
          child.position.copy(circuitPoint(engineAt + 1.02 - life * 3.1));
          child.position.y = 2.22 + life * 2.2;
          child.scale.setScalar(0.55 + life * 1.58);
          ((child as T.Mesh).material as T.MeshLambertMaterial).opacity = (1 - life) * 0.66;
        });
      }
      return wagon.position;
    },
  };
}
