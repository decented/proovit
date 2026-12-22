import * as T from 'three';
import { train } from '../countryside/track';
import { BalloonLoop } from '../countryside/line';
import {
  box,
  cylinder,
  group,
  cream,
  navy,
  red,
  brass,
  darkWood,
  wood,
  teal,
  quayCrate,
  stone,
} from '../valley/bay/scenery';
import {
  ground,
  meadow,
  metres,
  plaque,
  deckLine,
  rod,
  seedPot,
  type Point,
} from '../valley/bay/glasshouse/measure-art';

export {
  box,
  cylinder,
  group,
  cream,
  navy,
  red,
  brass,
  darkWood,
  wood,
  teal,
  quayCrate,
  stone,
  metres,
  plaque,
  deckLine,
  rod,
  seedPot,
};
export type { Point };
export const railGreen = '#3b7968',
  slate = '#556b70',
  brick = '#b7755d',
  yellow = '#e7bd58';

export function railLand(name: string, shed = false) {
  const scene = ground('#a9bd85');
  scene.name = name;
  meadow(scene, (x, z) => Math.abs(x) < 5.4 && z > -4.85 && z < 4.2);
  box(scene, '#c9b58e', 0, 0.022, 1.98, 10.2, 0.045, 3.94);
  for (const side of [-1, 1]) {
    const stop = group(scene, side * 4.64, 0, -3.8);
    for (let i = 0; i < 6; i++) {
      box(stop, i % 2 ? '#a76551' : brick, 0, 0.13 + i * 0.2, 0, 0.86, 0.19, 0.68);
    }
    box(stop, cream, 0, 1.38, 0, 0.95, 0.18, 0.76);
    if (shed) {
      box(stop, wood, 0, 0.18, 1.2, 1.08, 0.33, 0.93);
      quayCrate(stop, 0, 0.38, 1.2, 0.62, '#d5af76');
    } else {
      seedPot(stop, 0, 0.58).scale.setScalar(1.2);
    }
  }
  if (shed) {
    const wall = group(scene, 0, 0, -4.62);
    box(wall, brick, 0, 0.93, 0, 9.25, 1.87, 0.23);
    for (let i = -3; i <= 3; i++) {
      box(wall, navy, i * 1.23, 1.1, 0.15, 0.9, 1.06, 0.07);
      box(wall, '#a6c5ba', i * 1.23, 1.1, 0.2, 0.76, 0.91, 0.07);
      box(wall, cream, i * 1.23, 1.1, 0.24, 0.04, 0.89, 0.04);
    }
    box(wall, cream, 0, 1.99, 0.13, 9.4, 0.17, 0.35);
    const crane = group(scene, -3.7, 0, -2.4);
    cylinder(crane, slate, 0, 1.04, 0, 0.13, 2.08);
    box(crane, red, 0.64, 2.04, 0, 1.55, 0.17, 0.18);
    rod(crane, darkWood, new T.Vector3(1.24, 2.0, 0), new T.Vector3(1.24, 0.93, 0), 0.025);
    cylinder(crane, brass, 1.24, 0.92, 0, 0.12, 0.25);
  }
  return scene;
}

export function straightRail(scene: T.Group, z: number, min = -9, max = 9) {
  box(scene, '#a59f90', (min + max) / 2, 0.05, z, max - min, 0.1, 0.84);
  for (let x = min; x <= max; x += 0.39) box(scene, darkWood, x, 0.115, z, 0.15, 0.1, 0.82);
  for (const s of [-1, 1]) box(scene, '#b7bdbc', (min + max) / 2, 0.18, z + s * 0.28, max - min, 0.09, 0.065);
}
export function loadBed(parent: T.Group, bays: number, decks = 5.8) {
  const root = group(parent);
  box(root, navy, 0, 0.49, 0, decks + 0.12, 0.26, 0.9);
  box(root, '#ac8458', 0, 0.68, 0, decks, 0.14, 0.87);
  for (let i = 0; i < bays; i++) {
    const x = ((i - (bays - 1) / 2) * decks) / bays;
    box(root, i % 2 ? '#d9b783' : '#caa373', x, 0.77, 0, decks / bays - 0.035, 0.08, 0.81);
    box(root, cream, x - (decks / bays) * 0.5 + 0.025, 0.83, 0, 0.032, 0.027, 0.76);
  }
  for (const x of [-decks * 0.33, decks * 0.33])
    for (const s of [-1, 1]) {
      const wheel = group(root, x, 0.3, s * 0.44);
      wheel.name = 'Loading wheel';
      cylinder(wheel, navy, 0, 0, 0, 0.25, 0.15).rotation.x = Math.PI / 2;
      cylinder(wheel, brass, 0, 0, s * 0.09, 0.1, 0.06).rotation.x = Math.PI / 2;
      for (let j = 0; j < 4; j++)
        box(wheel, '#c7a06c', 0, 0, s * 0.125, 0.035, 0.36, 0.025).rotation.z = (j * Math.PI) / 4;
    }
  for (const x of [-decks / 2 - 0.12, decks / 2 + 0.12]) box(root, navy, x, 0.43, 0, 0.29, 0.16, 0.18);
  return root;
}
export function engineOnly(parent: T.Group, scale = 0.6) {
  const temp = new T.Scene();
  const model = train(temp);
  parent.add(temp);
  temp.children.forEach((object) => (object.visible = object === model.engine));
  model.engine.scale.setScalar(scale);
  model.engine.rotation.y = Math.PI / 2;
  return model.engine;
}
export function rollBed(root: T.Group, distance: number) {
  root.traverse((object) => {
    if (object.name === 'Loading wheel') object.rotation.z = -distance / 0.25;
  });
}

export function cratePackets(parent: T.Group, count: number, max: number) {
  const crate = group(parent);
  box(crate, darkWood, 0, 0.1, 0, 1.03, 0.2, 0.72);
  for (const side of [-1, 1]) {
    box(crate, wood, side * 0.49, 0.24, 0, 0.11, 0.31, 0.73);
    box(crate, wood, 0, 0.24, side * 0.34, 1.02, 0.31, 0.1);
  }
  const spacing = 0.91 / max;
  for (let i = 0; i < max; i++) {
    const x = (i - (max - 1) / 2) * spacing;
    box(crate, cream, x, 0.21, 0, spacing - 0.045, 0.075, 0.53);
    if (i < count) {
      box(crate, '#dabe72', x, 0.3, 0, spacing - 0.055, 0.16, 0.44);
      box(crate, '#6e9759', x, 0.39, -0.06, spacing * 0.5, 0.035, 0.19);
    }
  }
  return crate;
}

export function clock(parent: T.Group, x: number, z: number, minutes: number, radius = 1.34) {
  const root = group(parent, x, 0.13, z);
  cylinder(root, brass, 0, 0.12, 0, radius + 0.08, 0.15, radius + 0.08, 40);
  cylinder(root, cream, 0, 0.22, 0, radius, 0.11, radius, 48);
  for (let n = 1; n <= 12; n++) {
    const theta = (n * Math.PI) / 6;
    metres(root, n, Math.sin(theta) * (radius - 0.26), 0.29, -Math.cos(theta) * (radius - 0.26), 0.19);
  }
  for (let i = 0; i < 60; i++) {
    const theta = (i * Math.PI) / 30;
    const tick = group(root, Math.sin(theta) * (radius - 0.06), 0.29, -Math.cos(theta) * (radius - 0.06));
    tick.rotation.y = -theta;
    box(tick, navy, 0, 0, 0, i % 5 ? 0.023 : 0.039, 0.02, i % 5 ? 0.064 : 0.12);
  }
  const hand = (length: number, width: number, colour: string) => {
    const g = group(root, 0, 0.36, 0);
    box(g, colour, 0, 0, -length * 0.46, width, 0.05, length);
    return g;
  };
  const hour = hand(radius * 0.5, 0.085, navy),
    minute = hand(radius * 0.76, 0.055, teal);
  cylinder(root, brass, 0, 0.41, 0, 0.095, 0.11);
  function set(time: number) {
    hour.rotation.y = (-time * Math.PI) / 360;
    minute.rotation.y = (-time * Math.PI) / 30;
  }
  set(minutes);
  return { root, set };
}

/** A single main track with both balloon turns. Each model car samples its
 * own arc-distance, and every wheel moves forward throughout a full circuit. */
export function miniatureRail(parent: T.Group, centreZ = -2.16) {
  const scale = 0.18,
    half = 2.36,
    straight = half * 2;
  const turnLength = ((7 * Math.PI) / 3) * 5 * scale;
  const circuit = 2 * straight + 2 * turnLength;
  const east = new BalloonLoop(new T.Vector3(half / scale, 0, centreZ / scale), 1);
  const west = new BalloonLoop(new T.Vector3(-half / scale, 0, centreZ / scale), -1);
  function point(distance: number) {
    const d = T.MathUtils.euclideanModulo(distance, circuit);
    if (d <= straight) return new T.Vector3(-half + d, 0, centreZ);
    if (d < straight + turnLength) return east.getPointAt((d - straight) / turnLength).multiplyScalar(scale);
    if (d <= 2 * straight + turnLength) return new T.Vector3(half - (d - straight - turnLength), 0, centreZ);
    return west.getPointAt((d - 2 * straight - turnLength) / turnLength).multiplyScalar(scale);
  }
  function tangent(distance: number) {
    return point(distance + 0.025)
      .sub(point(distance - 0.025))
      .normalize();
  }
  for (const [offset, width, y, colour] of [
    [0, 0.53, 0.039, '#a99a85'],
    [-0.15, 0.036, 0.085, '#aab8b5'],
    [0.15, 0.036, 0.085, '#aab8b5'],
  ] as const) {
    const vertices: number[] = [],
      indices: number[] = [];
    const steps = 180;
    for (let i = 0; i <= steps; i++) {
      const d = (i * circuit) / steps,
        p = point(d),
        v = tangent(d);
      for (const s of [-1, 1])
        vertices.push(p.x + (offset + (s * width) / 2) * v.z, y, p.z - (offset + (s * width) / 2) * v.x);
      if (i > 0) {
        const n = (i - 1) * 2;
        indices.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    parent.add(new T.Mesh(g, new T.MeshStandardMaterial({ color: colour, side: T.DoubleSide })));
  }
  for (let n = 0; n < circuit; n += 0.24) {
    const p = point(n),
      v = tangent(n);
    const sleeper = box(parent, darkWood, p.x, 0.062, p.z, 0.48, 0.06, 0.095);
    sleeper.rotation.y = Math.atan2(v.x, v.z);
  }
  const holder = new T.Scene();
  parent.add(holder);
  const model = train(holder);
  const cars = [model.engine, model.wagon, model.coach.root],
    s = 0.29;
  holder.children.forEach((obj) => {
    obj.visible = cars.includes(obj as T.Group);
  });
  cars.forEach((car) => car.scale.setScalar(s));
  model.coach.seats(3);
  function pose(distance: number, moving = false) {
    cars.forEach((car, i) => {
      const d = distance - i * 0.99;
      const a = point(d - 0.25),
        b = point(d + 0.25);
      car.position.lerpVectors(a, b, 0.5);
      car.position.y = 0.045;
      car.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
      car.traverse((obj) => {
        if (obj.name === 'Wheel') obj.rotation.x = distance / (0.32 * s);
      });
    });
    void moving;
  }
  pose(1.4);
  return { pose, point, circuit, engine: model.engine, wagon: model.wagon, coach: model.coach.root };
}
