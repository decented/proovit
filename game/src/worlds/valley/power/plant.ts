import { mergeSculpts, type Placed, type SculptData } from '@world/sculpt';
import oak from '@world/sculpt/data/treeOak.json';
import pine from '@world/sculpt/data/treePine.json';
import blossom from '@world/sculpt/data/treeBlossom.json';
import bush from '@world/sculpt/data/bush.json';
import daisies from '@world/sculpt/data/daisies.json';
import buttercups from '@world/sculpt/data/buttercups.json';
import * as T from 'three';
import { box, cylinder } from '../../countryside/scenery';
import { capacity, flow, weather, type Grid } from './grid';

const mint = '#3a8d82',
  steel = '#36536b',
  cream = '#fff1c9',
  amber = '#efa53c',
  rust = '#cf6241';
function group(p: T.Group, x: number, z: number, y = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  p.add(g);
  return g;
}
function ring(p: T.Group, colour: string, r: number, t: number, h: number) {
  const m = new T.Mesh(new T.TorusGeometry(r, t, 8, 36), new T.MeshStandardMaterial({ color: colour }));
  m.rotation.x = Math.PI / 2;
  m.position.y = h;
  p.add(m);
  return m;
}
function light(p: T.Group, x: number, y: number, z: number, on: boolean, colour = '#ffe06c', size = 0.12) {
  const b = new T.Mesh(
    new T.SphereGeometry(size, 10, 7),
    new T.MeshStandardMaterial({
      color: on ? colour : steel,
      emissive: on ? colour : '#000000',
      emissiveIntensity: 0.72,
    }),
  );
  b.position.set(x, y, z);
  p.add(b);
  return b;
}
function base(g: T.Group, w: number, d: number, colour = cream) {
  box(g, steel, 0, 0.09, 0, w, 0.18, d);
  box(g, colour, 0, 0.21, 0, w - 0.16, 0.09, d - 0.16);
}
function greenhouse(parent: T.Group, g: Grid) {
  const p = group(parent, -7, 4);
  base(p, 5, 3.2);
  for (const x of [-2.22, 0, 2.22]) {
    for (const sign of [-1, 1]) {
      box(p, mint, x, 1, 1.4 * sign, 0.16, 1.7, 0.16);
      box(p, mint, x, 2.15, 0.7 * sign, 0.15, 0.13, 1.63).rotation.x = 0.47 * sign;
    }
  }
  for (const sign of [-1, 1]) {
    const pane = box(p, '#73dadc', 0, 2.12, 0.7 * sign, 4.6, 0.075, 1.54);
    pane.rotation.x = 0.47 * sign;
    pane.material.transparent = true;
    pane.material.opacity = 0.34;
    box(p, mint, 0, 1.78, sign * 1.4, 4.72, 0.14, 0.14);
    box(p, '#ac5e3b', 0, 0.45, sign * 0.65, 4.2, 0.34, 0.72);
  }
  box(p, cream, 0, 2.49, 0, 4.78, 0.18, 0.18);
  for (let i = 0; i < 18; i++) {
    const x = ((i % 9) - 4) * 0.45,
      z = i < 9 ? -0.67 : 0.67;
    const h = i < g.flowers ? 0.63 : 0.25;
    cylinder(p, '#32854b', x, 0.61 + h / 2, z, 0.04, 0.05, h, 6);
    light(p, x, 0.6 + h, z, true, i < g.flowers ? (i % 2 ? '#ff7855' : '#ffd451') : '#76bf56', 0.17);
  }
  for (let i = -1; i <= 1; i++) light(p, i * 1.35, 1.65, 1.54, !!(g.lit & 1));
  return p;
}
let parkGeometry: T.BufferGeometry | undefined;
export function park(world: T.Group) {
  if (!parkGeometry) {
    const plants: Placed[] = [];
    const put = (data: SculptData, x: number, z: number, s: number) => {
      const at = new T.Matrix4()
        .makeRotationY(x + z)
        .scale(new T.Vector3(s, s, s))
        .setPosition(x, 0, z);
      plants.push({ data, at, options: { detail: 'lite' } });
    };
    for (let i = 0; i < 88; i++) {
      const a = i * 2.4,
        x = Math.sin(a) * (13 + (i % 8)),
        z = Math.cos(a) * (10 + (i % 10));
      if (Math.abs(x) > 11 || z < -9 || z > 12.5)
        put([oak, pine, blossom, pine][i % 4]!, x, z, 1.2 + (i % 5) * 0.2);
    }
    for (const [x, z] of [
      [-9, -0.9],
      [-6, 1.2],
      [6, -0.44],
      [9, 0.9],
      [-9, 8.5],
      [-6, 8.5],
      [7, 8.5],
      [9, 8.5],
      [-2.7, 7.7],
      [2.7, 7.7],
      [-2, -8.8],
      [6, -8.6],
    ] as const) {
      put(bush, x, z, 0.88);
      for (let i = 0; i < 5; i++)
        put(i % 2 ? daisies : buttercups, x + Math.cos(i) * 0.86, z + Math.sin(i) * 0.6, 1.1);
    }
    const flora = mergeSculpts(plants);
    parkGeometry = flora.geometry;
    for (const m of [flora.material].flat()) m.dispose();
  }
  world.add(new T.Mesh(parkGeometry.clone(), new T.MeshLambertMaterial({ vertexColors: true })));
  for (const x of [-7, 7]) {
    for (let i = 0; i < 6; i++) box(world, cream, x - 2.5 + i, 0.44, 7.75, 0.12, 0.88, 0.12);
    for (const y of [0.3, 0.69]) box(world, '#ce965d', x, y, 7.75, 5, 0.12, 0.09);
  }
}
export function fairWheel(fair: T.Group, colours: string[], running: boolean, gondolas?: { board?: (seat: T.Group) => void }) {
  base(fair, 4.8, 2.8);
  for (const s of [-1, 1]) box(fair, steel, s * 0.63, 1.45, 0, 0.18, 2.8, 0.24).rotation.z = s * 0.46;
  const wheel = group(fair, 0, 0.2, 2.67);
  const rim = ring(wheel, rust, 2, 0.13, 0);
  rim.rotation.x = 0;
  const cabins: T.Group[] = [];
  for (let i = 0; i < 8; i++) {
    const arm = group(wheel, 0, 0);
    arm.rotation.z = (Math.PI * i) / 4;
    box(arm, cream, 0, 1, -0.1, 0.08, 2, 0.12);
    const car = group(arm, 0, 0.2, 2);
    cabins.push(car);
    car.rotation.z = -arm.rotation.z;
    const paint = [mint, rust, amber, '#9867b8'][i % 4]!;
    const colour = colours[i % colours.length] ?? '#ffe06c';
    if (gondolas) {
      car.name = `fair-wheel-gondola-${i + 1}`;
      box(car, paint, 0, -0.35, 0, 0.86, 0.13, 0.65);
      box(car, paint, 0, -0.105, -0.28, 0.79, 0.38, 0.09);
      for (const side of [-1, 1])
        box(car, paint, side * 0.39, -0.17, 0, 0.08, 0.34, 0.61);
      box(car, cream, 0, -0.11, -0.11, 0.7, 0.10, 0.29);
      box(car, paint, 0, -0.20, 0.29, 0.79, 0.23, 0.08);
      box(car, colour, 0, 0.03, 0.29, 0.79, 0.06, 0.07);
      light(car, 0, -0.21, 0.35, running, colour, 0.105);
      const seat = group(car, 0, -0.11, -0.06);
      seat.name = 'fair-wheel-seat';
      if (i === 5) gondolas.board?.(seat);
    } else {
      box(car, paint, 0, -0.18, 0, 0.79, 0.51, 0.57);
      light(car, 0, 0.07, 0.2, running, colour, 0.18);
      if (colours.length) box(car, colour, 0, 0.14, 0, 0.88, 0.11, 0.64);
    }
  }
  return (t: number) => {
    if (running) {
      wheel.rotation.z = t * 0.66;
      cabins.forEach((car, i) => (car.rotation.z = (-i * Math.PI) / 4 - wheel.rotation.z));
    }
  };
}
export function plant(g: Grid, colours: string[] = [], villageLights = 0) {
  const world = new T.Group(),
    w = weather[g.weather]!,
    f = flow(g);
  const day = w.sun > 0,
    grass = day ? '#94bd70' : '#528b80';
  box(world, grass, 0, -0.21, 0, 96, 0.4, 96);
  park(world);
  for (const z of [-2, 2.45, 6.9]) box(world, '#d6bb85', 0, 0.014, z, 34, 0.03, 1.2);
  for (const x of [-4, 4]) box(world, '#d6bb85', x, 0.015, 0, 1.1, 0.035, 25);
  // Copper feeder lines connect each branch to the battery and the running attractions.
  for (const x of [-7, 0, 7]) {
    box(world, steel, x, 0.048, -2.8, 0.13, 0.05, 1.3);
    box(world, steel, x, 0.048, 2, 0.13, 0.05, 2.3);
    box(world, g.lit & (x < 0 ? 1 : x === 0 ? 4 : 2) ? '#ffdc72' : steel, x, 0.09, 2, 0.08, 0.04, 2.3);
  }
  box(world, steel, 0, 0.045, 1.22, 14, 0.06, 0.14);
  const solar = group(world, -6.9, -4.3),
    wind = group(world, 0, -4.9),
    fusion = group(world, 6.9, -4.3);
  // One continuous switch rail joins all three panels. The handle steps along it.
  box(solar, steel, 0, .51, 1.5, 5.48, .18, .15);
  box(solar, amber, (g.solar - 1.5) * 1.62, .55, 1.53, .45, .39, .34);
  const blades: T.Group[] = [],
    cells: T.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 1.87;
    const panel = group(solar, x, 0);
    base(panel, 1.76, 2.9);
    cylinder(panel, steel, 0, 0.7, 0, 0.09, 0.16, 1.12);
    const grid = group(panel, 0, 0, 1.28);
    grid.rotation.x = 0.41;
    box(grid, cream, 0, 0, 0, 1.68, 0.15, 2.52);
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 3; c++)
        box(
          grid,
          i < g.solar && day ? '#357eda' : '#354864',
          0.51 * (c - 1),
          0.087,
          0.6 * (r - 1.5),
          0.47,
          0.06,
          0.55,
        );
    light(panel, 0, 0.5, 1.21, i < g.solar && day, '#fff099');
    const turbine = group(wind, x * 1.28, i === 1 ? -1.2 : 0.35);
    cylinder(turbine, steel, 0, 0.12, 0, 0.57, 0.72, 0.24);
    cylinder(turbine, cream, 0, 1.65, 0, 0.078, 0.2, 3);
    const wheel = group(turbine, 0, 0.23, 3.04);
    for (let j = 0; j < 3; j++) {
      const spoke = group(wheel, 0, 0);
      spoke.rotation.z = (j * 2 * Math.PI) / 3;
      box(spoke, cream, 0, 0.7, 0, 0.15, 1.38, 0.09);
      box(spoke, rust, 0, 1.36, 0, 0.16, 0.19, 0.105);
    }
    wheel.rotation.z = i * 0.7;
    blades.push(wheel);
    light(wheel, 0, 0, 0.1, i < g.wind && w.wind > 0, '#a7fff8', 0.22);
  }
  cylinder(fusion, steel, 0, 0.21, 0, 2, 2.3, 0.42, 32);
  for (let i = 0; i < 10; i++) {
    const section = group(fusion, 0, 0);
    section.rotation.y = (Math.PI * i) / 5;
    box(section, i % 2 ? mint : cream, 1.6, 0.87, 0, 0.76, 1.28, 0.57);
  }
  ring(fusion, amber, 1.6, 0.16, 1.51);
  const torus = ring(fusion, g.fusion ? '#63fff2' : '#7ca6bf', 1, 0.22, 1.59);
  if (g.fusion) torus.material.emissive.set('#168fb8');
  for (let i = 0; i < 3; i++) light(fusion, (i - 1) * 0.65, 1.33, 1.94, i < g.fusion, '#88f8ec', 0.17);
  const bank = group(world, 0, -0.36);
  base(bank, 6, 2.4);
  for (let i = 0; i < capacity; i++) {
    const cell = group(bank, (i - 2.5) * 0.87, 0);
    cells.push(cell);
    const protectedCell = g.free && i < g.reserve;
    const colour = i < g.stored ? '#35b6a0' : '#8797a1';
    cylinder(cell, colour, 0, 0.95, 0, 0.36, 0.36, 1.35);
    if (protectedCell) ring(cell, amber, 0.42, 0.085, 1.56);
    cylinder(cell, steel, 0, 1.64, 0, 0.37, 0.37, 0.13);
    cylinder(cell, amber, 0, 1.78, 0, 0.17, 0.17, 0.16);
    light(cell, 0, 1, 0.37, i < g.stored, '#8cfff2');
  }
  // Village deliveries stay lit across shifts, independently of the park's switched loads.
  for (let i = 0; i < 3; i++) {
    const x = -3 + i * 1.12;
    cylinder(world, steel, x, 0.64, 1.22, 0.07, 0.11, 1.2, 8);
    cylinder(world, rust, x, 1.16, 1.22, 0.31, 0.18, 0.14, 8);
    const bulb = light(world, x, 1.5, 1.22, i < villageLights, '#ffdc65', 0.32);
    bulb.name = 'village-lantern-' + i;
    cylinder(world, mint, x, 1.88, 1.22, 0.06, 0.4, 0.28, 8);
    if (i < villageLights) ring(world, amber, 0.34, 0.055, 1.46).position.set(x, 1.46, 1.22);
  }
  const glass = greenhouse(world, g);
  const fair = group(world, 7.2, 4.4);
  const spin = fairWheel(fair, colours, !!(g.lit & 2));
  const street = group(world, 0, 5.9);
  for (let i = -2; i <= 2; i++) {
    const x = i * 1.3;
    cylinder(street, steel, x, 0.97, 0, 0.06, 0.1, 1.9, 8);
    light(street, x, 2, 0, !!(g.lit & 4), '#ffce60', 0.28);
    cylinder(street, rust, x, 2.25, 0, 0.06, 0.33, 0.2, 8);
  }
  for (let x = -9; x <= 9; x += 0.6) {
    box(world, steel, x, 0.063, -2.18, 0.62, 0.07, 0.1);
    if (Math.abs(x) < f.generated * 0.7) light(world, x, 0.15, -2.18, true, '#80feec', 0.075);
  }
  const sparks: T.Mesh[] = [];
  if (f.change && (g.free || g.deliveries === g.round)) {
    for (let i = 0; i < 3; i++)
      sparks.push(light(world, 0, 0.34, 0, true, f.change > 0 ? '#80feec' : '#ffca52', 0.11));
  }
  const sky = group(world, -9, -7.6, 2.9);
  light(sky, 0, 0, 0, true, day ? '#ffdb63' : '#c0dcfb', 0.78);
  for (let i = 0; i < w.wind; i++) {
    box(sky, cream, 2.1, 0.32 * i - 0.4, 0, 1.75, 0.1, 0.1);
  }
  return {
    scene: world,
    solar,
    wind,
    fusion,
    bank,
    cells,
    loads: [glass, fair, street],
    animate(t: number) {
      sparks.forEach(
        (m, i) => (m.position.z = (f.change > 0 ? -2.15 : 1.05) + ((t * 0.9 + i / 3) % 1) * 1.03),
      );
      blades.forEach((b, i) => (b.rotation.z = i * 0.7 + (i < g.wind ? t * w.wind * 1.6 : 0)));
      if (g.fusion) torus.scale.setScalar(1 + 0.05 * Math.sin(4 * t));
      spin(t);
    },
  };
}
