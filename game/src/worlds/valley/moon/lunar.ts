import * as T from 'three';
import type { Action, PlaceFrame } from '../contract';
import type { Bench, Brief, Plan } from '../bay/glasshouse/types';
import {
  lunarSite,
  box,
  cyl,
  ball,
  group,
  line,
  ring,
  colours,
  mark,
  plate,
  plaque,
  action,
  ease,
  track,
  arrow,
  beacon,
  rover,
  scoutBot,
  antenna,
  greenhouse,
  solarPanel,
  chargeCells,
  measuringBottle,
  seedling,
  blueWater,
  amber,
  type Spot,
} from './lunar-art';
import { expeditionRover } from './art';

function pick<T>(round: number, level: number, examples: readonly T[]): T {
  return examples[(round + (level - 1) * 2) % examples.length]!;
}
function value(n: number | undefined, limit: number, fallback = 0) {
  return Number.isSafeInteger(n) && n! >= 0 && n! <= limit ? n! : fallback;
}
function has(mask: number, n: number) {
  return Boolean(mask & (1 << n));
}

type Cell = readonly [number, number];
const columns = ['A', 'B', 'C', 'D', 'E'];
const moves: Cell[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const directions = ['East', 'West', 'North', 'South'];
const cellLabel = (x: number, y: number) => columns[x] + String(y + 1);
function beaconProblem(round: number, level: number) {
  return pick(round, level, [
    { start: [1, 1] as Cell, dx: 2, dy: 1 },
    { start: [3, 3] as Cell, dx: -2, dy: -1 },
    { start: [0, 3] as Cell, dx: 3, dy: -2 },
  ]);
}
function beaconCheck(plan: Plan, round: number, level: number) {
  const { start, dx, dy } = beaconProblem(round, level);
  const x = plan.col,
    y = plan.row;
  const valid =
    x !== undefined &&
    y !== undefined &&
    Number.isSafeInteger(x) &&
    Number.isSafeInteger(y) &&
    x >= 0 &&
    x < 5 &&
    y >= 0 &&
    y < 5;
  const ok = valid && x === start[0] + dx && y === start[1] + dy;
  return {
    ok,
    skills: { direction: ok },
    feedback: ok
      ? `The beacon is fixed at ${cellLabel(x!, y!)}. Scout has the survey point.`
      : valid
        ? `The rover reached ${cellLabel(x!, y!)}. Compare its tracks with the fixed compass and the survey offset.`
        : 'Choose a point inside the survey grid.',
  };
}
function decodeRoute(encoded: number): number[] {
  const route: number[] = [];
  while (encoded >= 1 && route.length < 12) {
    const digit = encoded % 5;
    if (digit < 1 || digit > 4) return [];
    route.unshift(digit - 1);
    encoded = Math.floor(encoded / 5);
  }
  return route;
}
function routePatch(code: number): Plan {
  return {
    route: code % 625,
    routeHigh: Math.floor(code / 625) % 625,
    routeTop: Math.floor(code / (625 * 625)),
  };
}
function encodeRoute(start: Cell, end: Cell) {
  let code = 0;
  const dx = end[0] - start[0],
    dy = end[1] - start[1];
  for (let i = 0; i < Math.abs(dx); i++) code = code * 5 + (dx > 0 ? 1 : 2);
  for (let i = 0; i < Math.abs(dy); i++) code = code * 5 + (dy > 0 ? 3 : 4);
  return code;
}
type Pose = { x: number; z: number; yaw: number; left: number; right: number };

/** A rover trip built from turns on the spot, straight drives, pauses and circles.
 * Each step starts where the last ended, so pose and wheel travel never jump. */
function itinerary(first: Pose, half: number) {
  let last = first,
    total = 0;
  const steps: { start: number; time: number; pose: (f: number) => Pose }[] = [];
  function add(time: number, pose: (f: number) => Pose) {
    steps.push({ start: total, time, pose });
    total += time;
    last = pose(1);
  }
  function turn(yaw: number) {
    const from = last,
      change = Math.atan2(Math.sin(yaw - from.yaw), Math.cos(yaw - from.yaw));
    if (Math.abs(change) < 1e-6) return;
    add((Math.abs(change) / Math.PI) * 0.8, (f) => {
      const a = change * T.MathUtils.smoothstep(f, 0, 1);
      return { ...from, yaw: from.yaw + a, left: from.left + half * a, right: from.right - half * a };
    });
  }
  return {
    turn,
    drive([x, z]: Spot, time: number, reverse = false) {
      const length = Math.hypot(x - last.x, z - last.z);
      if (length < 1e-6) return total;
      turn(Math.atan2(x - last.x, z - last.z) + (reverse ? Math.PI : 0));
      const from = last;
      add(time, (f) => {
        const e = T.MathUtils.smoothstep(f, 0, 1),
          rolled = (reverse ? -length : length) * e;
        return {
          x: T.MathUtils.lerp(from.x, x, e),
          z: T.MathUtils.lerp(from.z, z, e),
          yaw: from.yaw,
          left: from.left + rolled,
          right: from.right + rolled,
        };
      });
      return total;
    },
    wait(time: number) {
      const from = last,
        start = total;
      add(time, () => from);
      return start;
    },
    circle([x, z]: Spot, time: number) {
      const from = last,
        radius = Math.hypot(from.x - x, from.z - z),
        angle = Math.atan2(from.x - x, from.z - z);
      turn(angle + Math.PI / 2);
      const begin = last;
      add(time, (f) => {
        const a = Math.PI * 2 * T.MathUtils.smoothstep(f, 0, 1);
        return {
          x: x + Math.sin(angle + a) * radius,
          z: z + Math.cos(angle + a) * radius,
          yaw: begin.yaw + a,
          left: begin.left + (radius + half) * a,
          right: begin.right + (radius - half) * a,
        };
      });
    },
    at(t: number): Pose {
      let step = steps[0];
      for (const next of steps) if (next.start <= t) step = next;
      return step ? step.pose(T.MathUtils.clamp((t - step.start) / step.time, 0, 1)) : first;
    },
    end: () => last,
    duration: () => total,
  };
}

/** The expedition rover, seated so that its treads rest on `surface`. */
function vehicle(parent: T.Group, scale: number, upgraded: boolean, surface: number, name: string) {
  const rig = expeditionRover(parent, 0, 0, scale, upgraded);
  rig.root.name = name;
  rig.root.updateWorldMatrix(true, true);
  const tread = new T.Box3().setFromObject(rig.wheels[0]!);
  const radius = (tread.max.y - tread.min.y) / 2,
    height = surface - tread.min.y;
  return {
    root: rig.root,
    half: Math.abs(rig.wheels[0]!.position.x) * scale,
    place(p: Pose) {
      rig.root.position.set(p.x, height, p.z);
      rig.root.rotation.y = p.yaw;
      rig.wheels.forEach((wheel, i) => (wheel.rotation.x = (i % 2 ? p.right : p.left) / radius));
    },
  };
}

// Map lettering as raised strokes: polylines of x,z pairs in a unit square, top at -z.
const beaconStrokes: Record<string, number[][]> = {
  N: [[-5, 5, -5, -5, 5, 5, 5, -5]],
  E: [[5, -5, -5, -5, -5, 5, 5, 5], [-5, 0, 3, 0]],
  S: [[5, -5, -5, -5, -5, 0, 5, 0, 5, 5, -5, 5]],
  W: [[-5, -5, -3, 5, 0, -1, 3, 5, 5, -5]],
  A: [[-5, 5, 0, -5, 5, 5], [-3, 1, 3, 1]],
  B: [[-5, 5, -5, -5, 2, -5, 5, -3, 2, 0, 5, 3, 2, 5, -5, 5], [-5, 0, 2, 0]],
  C: [[5, -5, -5, -5, -5, 5, 5, 5]],
  D: [[-5, -5, 1, -5, 5, -2, 5, 2, 1, 5, -5, 5, -5, -5]],
  1: [[-3, -2, 0, -5, 0, 5], [-3, 5, 3, 5]],
  2: [[-5, -5, 5, -5, 5, 0, -5, 0, -5, 5, 5, 5]],
  3: [[-5, -5, 5, -5, 5, 5, -5, 5], [-3, 0, 5, 0]],
  4: [[-5, -5, -5, 1, 5, 1], [2, -5, 2, 5]],
  5: [[5, -5, -5, -5, -5, 0, 5, 0, 5, 5, -5, 5]],
};
function beaconGlyph(parent: T.Group, char: string, x: number, y: number, z: number) {
  const root = group(parent, x, y, z);
  root.name = `MO07-glyph-${char}`;
  for (const path of beaconStrokes[char] ?? []) {
    // Strokes are centred on the group, so callers can stand or scale a letter.
    for (let i = 0; i + 3 < path.length; i += 2) {
      const ax = path[i]! * 0.034,
        az = path[i + 1]! * 0.05,
        bx = path[i + 2]! * 0.034,
        bz = path[i + 3]! * 0.05;
      // A short overrun closes the notch where two strokes meet.
      const length = Math.hypot(bx - ax, bz - az),
        ox = ((bx - ax) / length) * 0.03,
        oz = ((bz - az) / length) * 0.03;
      track(root, [ax - ox, az - oz], [bx + ox, bz + oz], colours.cream, 0.09, 0);
    }
  }
  return root;
}

const beaconViews = [
  { heading: 'North', letter: 'N', bearing: 0 },
  { heading: 'East', letter: 'E', bearing: Math.PI / 2 },
  { heading: 'West', letter: 'W', bearing: -Math.PI / 2 },
];

/** Colour that stays bright in shade, for windows, lamps and stars. */
function beaconLit(mesh: T.Mesh, color: number) {
  mesh.material = new T.MeshBasicMaterial({ color });
  mesh.name = 'MO07-lit';
  return mesh;
}

function beaconRock(parent: T.Group, x: number, y: number, z: number, r: number, color = 0x969aaa) {
  const rock = new T.Mesh(new T.DodecahedronGeometry(r), new T.MeshStandardMaterial({ color, flatShading: true, roughness: 1 }));
  rock.position.set(x, y, z);
  parent.add(rock);
  return rock;
}

// One scenic piece per map feature, standing on the model ground (top at 0.13).
function beaconEarth(item: T.Group) {
  box(item, 0, 0.47, 0, 0.05, 0.72, 0.05, colours.metal);
  cyl(item, 0, 0.15, 0, 0.14, 0.18, 0.06, colours.navy, 20);
  ball(item, 0, 1.03, 0, 0.27, blueWater, 24);
  // Land and cloud sit just proud of the globe, on the side the child sees.
  const patch = (x: number, y: number, z: number, r: number, color: number) => {
    const d = new T.Vector3(x, y, z).normalize().multiplyScalar(0.278 - r);
    ball(item, d.x, 1.03 + d.y, d.z, r, color, 10);
  };
  patch(-0.5, 0.45, 0.7, 0.09, 0x6fbf73);
  patch(-0.25, 0.3, 0.9, 0.08, 0x6fbf73);
  patch(-0.1, 0.05, 1, 0.065, 0x82c97a);
  patch(0.5, 0.3, 0.75, 0.075, 0xd8c58a);
  patch(0.6, 0.02, 0.7, 0.06, 0x6fbf73);
  patch(0.05, 0.95, 0.3, 0.085, colours.cream);
  patch(0.2, 0.62, 0.72, 0.045, colours.cream);
  patch(-0.3, -0.3, 0.9, 0.05, colours.cream);
}

function beaconArray(item: T.Group) {
  for (const x of [-0.25, 0.25]) box(item, x, 0.165, 0, 0.05, 0.09, 0.05, colours.metal);
  box(item, 0, 0.22, 0, 0.66, 0.05, 0.07, colours.metal);
  box(item, 0, 0.42, 0, 0.05, 0.42, 0.05, colours.silver);
  box(item, 0, 0.6, 0, 0.12, 0.05, 0.05, colours.gold);
  for (const x of [-0.2, 0.2]) {
    const panel = group(item, x, 0.62, 0);
    panel.rotation.x = -0.5;
    box(panel, 0, 0, 0, 0.37, 0.36, 0.04, 0x2f62a8);
    for (const at of [-0.062, 0.062]) box(panel, at, 0, 0.022, 0.012, 0.34, 0.008, colours.silver);
    for (const at of [-0.06, 0.06]) box(panel, 0, at, 0.022, 0.35, 0.012, 0.008, colours.silver);
  }
}

function beaconHabitat(item: T.Group) {
  box(item, 0, 0.17, 0, 0.78, 0.1, 0.34, colours.dark);
  cyl(item, 0, 0.36, 0, 0.19, 0.19, 0.66, colours.silver, 20).rotation.z = Math.PI / 2;
  for (const x of [-0.35, 0.35]) cyl(item, x, 0.36, 0, 0.205, 0.205, 0.07, colours.tealDark, 20).rotation.z = Math.PI / 2;
  box(item, 0.14, 0.56, 0, 0.2, 0.09, 0.16, colours.tealDark);
  box(item, -0.18, 0.6, 0, 0.025, 0.14, 0.025, colours.metal);
  beaconLit(ball(item, -0.18, 0.69, 0, 0.04, amber, 10), 0xff8a5c);
  box(item, 0, 0.39, 0.17, 0.58, 0.16, 0.035, colours.navy);
  for (const x of [-0.19, 0, 0.19]) beaconLit(box(item, x, 0.39, 0.19, 0.13, 0.11, 0.02, amber), 0xffdd8a);
}

function beaconCompass(item: T.Group) {
  cyl(item, 0, 0.17, 0, 0.09, 0.13, 0.09, colours.metal, 16);
  cyl(item, 0, 0.25, 0, 0.25, 0.25, 0.09, colours.navy, 28);
  cyl(item, 0, 0.305, 0, 0.21, 0.21, 0.025, colours.cream, 28);
  box(item, 0, 0.325, -0.075, 0.065, 0.025, 0.17, colours.orange);
  box(item, 0, 0.325, 0.075, 0.065, 0.025, 0.15, colours.tealDark);
  cyl(item, 0, 0.345, 0, 0.035, 0.035, 0.03, colours.gold, 12);
}

function beaconMast(item: T.Group) {
  for (const side of [-1, 1]) box(item, side * 0.105, 0.585, 0, 0.035, 0.945, 0.035, colours.cream).rotation.z = side * 0.16;
  for (const [y, width] of [[0.4, 0.29], [0.7, 0.2], [0.98, 0.11]] as const) box(item, 0, y, 0, width, 0.03, 0.03, colours.silver);
  const dish = cyl(item, 0.1, 0.7, 0.06, 0.13, 0.05, 0.07, colours.silver, 20);
  dish.rotation.x = Math.PI / 2;
  box(item, 0, 1.11, 0, 0.035, 0.27, 0.035, colours.cream);
  beaconLit(ball(item, 0, 1.27, 0, 0.065, colours.gold, 12), 0xffc94d);
}

/** A tilted sign facing the child. Its plate and letter move together. */
function beaconSign(item: T.Group, char: string) {
  box(item, 0, 0.19, 0, 0.06, 0.16, 0.06, colours.metal);
  const sign = group(item, 0, 0.37, 0);
  sign.rotation.x = -0.7;
  box(sign, 0, 0, 0, 0.37, 0.43, 0.06, colours.navy);
  const glyph = beaconGlyph(sign, char, 0, 0, 0.045);
  glyph.rotation.x = Math.PI / 2;
  glyph.scale.setScalar(0.62);
}

/** The fixed lunar ground and horizon behind the landmarks. */
function beaconLandscape(root: T.Group) {
  box(root, 0, 0.06, 4.2, 6.5, 0.14, 1.6, 0x777b8c);
  box(root, 0, 0.066, 4.75, 6.52, 0.152, 0.52, colours.navy);
  box(root, 0, 0.4, 3.45, 6.48, 0.66, 0.08, 0x18213a);
  for (let i = 0; i < 26; i++)
    beaconLit(box(root, -3.1 + i * 0.248, 0.46 + ((i * 7) % 11) * 0.022, 3.495, 0.022, 0.022, 0.012, colours.cream), 0xfff4d6);
  // Ridge line, then craters and loose rock between the landmark rows.
  for (let i = 0; i < 15; i++) {
    const peak = beaconRock(root, -3 + i * 0.43, 0.17, 3.53, 0.2 + ((i * 5) % 4) * 0.035, i % 2 ? 0x8b8fa0 : 0x666a7c);
    peak.scale.set(1.5, 1, 0.42);
  }
  for (const [x, z, r] of [[-2.55, 4.12, 0.19], [-1.15, 3.84, 0.13], [0.62, 4.1, 0.22], [1.9, 3.8, 0.15], [2.8, 4.22, 0.12]] as const) {
    cyl(root, x, 0.134, z, r, r, 0.012, 0x565a6b, 20);
    const rim = new T.Mesh(new T.TorusGeometry(r, 0.025, 6, 24), new T.MeshStandardMaterial({ color: 0xaaaebc, roughness: 1 }));
    rim.position.set(x, 0.14, z);
    rim.rotation.x = Math.PI / 2;
    root.add(rim);
  }
  for (let i = 0; i < 22; i++)
    beaconRock(root, -3.05 + i * 0.29, 0.15, 3.68 + ((i * 7) % 9) * 0.085, 0.035 + ((i * 3) % 4) * 0.012);
}

/** A folding scenic model of what lies one way from the beacon. Each landmark is
 * a real map feature, set across the model by its bearing from the survey point. */
function beaconPanorama(scene: T.Group, from: Spot, place: string, index: number, marks: [string, Spot][]) {
  const { heading, letter, bearing } = beaconViews[index]!;
  const root = group(scene, 0, 0, 0);
  root.name = 'MO07-panorama-model';
  root.userData.heading = heading;
  const floor = 0.13;
  beaconLandscape(root);
  const wings = [-1, 1].map((side) => {
    const wing = group(root, side * 3.25, 0, 3.46);
    wing.name = 'MO07-wing';
    box(wing, 0, 0.4, 0.4, 0.08, 0.8, 0.8, 0x18213a);
    box(wing, 0, 0.815, 0.4, 0.1, 0.05, 0.82, colours.tealDark);
    return wing;
  });
  function open(f: number) {
    wings.forEach((wing, i) => (wing.rotation.y = (i ? 0.6 : -0.6) * f));
  }
  open(1);
  const seen: string[] = [];
  for (const [name, [x, z]] of marks) {
    const angle = Math.atan2(x - from[0], from[1] - z) - bearing;
    const relative = Math.atan2(Math.sin(angle), Math.cos(angle));
    const limit = (75 * Math.PI) / 180;
    if (Math.abs(relative) > limit) continue;
    const across = (relative / limit) * 2.95;
    // Depth rows, back to front: sky and arrays, then buildings, then signs.
    const [depth, build]: [number, (item: T.Group) => void] =
      name === 'earth'
        ? [3.56, beaconEarth]
        : name.startsWith('solar')
          ? [3.72, beaconArray]
          : name === 'mast'
            ? [3.78, beaconMast]
            : name.startsWith('habitat')
              ? [3.98, beaconHabitat]
              : name === 'compass'
                ? [4.2, beaconCompass]
                : [4.36, (item: T.Group) => beaconSign(item, name.slice(7))];
    const item = group(root, across, 0, depth);
    item.name = `landmark-${name}`;
    seen.push(name);
    build(item);
  }
  // Orientation along the front edge: heading, then the survey point.
  beaconGlyph(root, letter, -2.55, floor + 0.015, 4.73).scale.set(0.95, 1, 0.95);
  plaque(root, `${heading} view`, -1.1, floor + 0.045, 4.73, 1.9);
  [...place].forEach((char, i) => beaconGlyph(root, char, 1.9 + i * 0.5, floor + 0.015, 4.73));
  return { open, heading, bearing, seen };
}

function beaconFrame(bench: Bench): PlaceFrame {
  const { start, dx, dy } = beaconProblem(bench.round, bench.level);
  const col = value(bench.plan.col, 4, start[0]);
  const row = value(bench.plan.row, 4, start[1]);
  const scene = lunarSite('Ridge survey grid', false);
  const actions: Action[] = [];
  const units = 1.28;
  const originZ = -0.53;
  const xy = (x: number, y: number): Spot => [(x - 2) * units, originZ + (2 - y) * units];
  const target = xy(start[0] + dx, start[1] + dy);
  const points: Spot[] = [xy(start[0], start[1])];
  let runningX = start[0],
    runningY = start[1];
  const code =
    value(bench.plan.route, 624) +
    value(bench.plan.routeHigh, 624) * 625 +
    value(bench.plan.routeTop, 624) * 625 * 625;
  let sequence = decodeRoute(code);
  // Numeric mode may set a coordinate without recording separate steering
  // inputs. It uses the same visible endpoint and trace.
  if (!sequence.length && (col !== start[0] || row !== start[1]))
    sequence = decodeRoute(encodeRoute(start, [col, row]));
  for (const n of sequence) {
    const movement = moves[n]!;
    runningX += movement[0];
    runningY += movement[1];
    if (runningX < 0 || runningX > 4 || runningY < 0 || runningY > 4) break;
    points.push(xy(runningX, runningY));
  }
  for (let y = 0; y < 5; y++) {
    for (let x = 0; x < 5; x++) {
      const [px, pz] = xy(x, y);
      const cell = group(scene, px, 0.06, pz);
      box(
        cell,
        0,
        0.01,
        0,
        units - 0.035,
        0.09,
        units - 0.035,
        x === col && y === row ? colours.tealDark : (x + y) % 2 ? 0xa4a8b8 : 0xb8bbc5,
      );
      for (const side of [-1, 1]) {
        box(cell, side * (units / 2 - 0.05), 0.045, 0, 0.04, 0.04, units - 0.1, colours.cream);
        box(cell, 0, 0.045, side * (units / 2 - 0.05), units - 0.1, 0.04, 0.04, colours.cream);
      }
      if (bench.direct && !bench.complete)
        actions.push(
          action(
            `MO07-cell-${columns[x]}${y + 1}`,
            `Choose destination ${cellLabel(x, y)}`,
            () => bench.edit({ col: x, row: y, ...routePatch(encodeRoute(start, [x, y])) }, 'coordinate'),
            cell,
            false,
            false,
            x === col && y === row,
          ),
        );
    }
    const [px, pz] = xy(0, y);
    const label = group(scene, px - 0.99, 0, pz);
    box(label, 0, 0.12, 0, 0.66, 0.24, 0.66, colours.navy);
    beaconGlyph(label, String(y + 1), 0, 0.25, 0);
  }
  for (let x = 0; x < 5; x++) {
    const [px, pz] = xy(x, 4);
    const label = group(scene, px, 0, pz - 0.98);
    box(label, 0, 0.12, 0, 0.66, 0.24, 0.66, colours.navy);
    beaconGlyph(label, columns[x]!, 0, 0.25, 0);
  }
  const compass = group(scene, 4.15, 0.13, -1.92);
  compass.name = 'MO07-compass';
  cyl(compass, 0, 0.015, 0, 0.92, 0.92, 0.29, colours.navy, 32);
  arrow(compass, 0, 0, 0, -1, colours.gold).position.y = 0.19;
  beaconGlyph(compass, 'N', 0, 0.17, -0.6);
  beaconGlyph(compass, 'E', 0.64, 0.17, 0);
  beaconGlyph(compass, 'S', 0, 0.17, 0.6);
  beaconGlyph(compass, 'W', -0.64, 0.17, 0);
  // Only the child's laid route appears until testing. The correct beacon
  // never gives away the marked offset.
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!,
      b = points[i]!;
    // Painted guides lie between the wheels and nearly flush with the deck.
    track(scene, a, b, colours.teal, 0.32, 0.096);
    arrow(scene, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, b[0] - a[0], b[1] - a[1], colours.gold).position.y = 0.115;
  }
  const [sx, sz] = points[0]!;
  const end = points[points.length - 1]!;
  const marker = beacon(
    scene,
    bench.complete ? target[0] : end[0],
    bench.complete ? target[1] : end[1],
    bench.complete,
  );
  marker.visible = bench.complete || bench.tested;
  marker.name = 'MO07-beacon';
  const driver = vehicle(scene, 0.54, bench.complete, 0.125, 'MO07-rover');
  const showing = bench.complete || bench.tested;
  const trip = itinerary({ x: sx, z: sz, yaw: Math.PI / 2, left: 0, right: 0 }, driver.half);
  for (const point of points.slice(1)) trip.drive(point, 0.6);
  // Reverse clear of the grid point, then the beacon rises exactly on it.
  const heading = trip.end().yaw;
  const behind = (distance: number): Spot => [
    end[0] - Math.sin(heading) * distance,
    end[1] - Math.cos(heading) * distance,
  ];
  if (showing) trip.drive(behind(0.76), 0.6, true);
  const cleared = trip.duration();
  driver.place(showing ? trip.end() : trip.at(0));
  const weave = itinerary(trip.end(), driver.half);
  weave.drive(behind(1), 0.4, true);
  weave.circle(end, 4.2);
  weave.turn(heading);
  weave.drive(behind(0.76), 0.4);
  weave.wait(0.4);
  if (!bench.direct && !bench.complete) {
    for (let i = 0; i < 4; i++) {
      const [mx, my] = moves[i]!;
      const x = (i - 1.5) * 1.6;
      const pad = group(scene, x, 0.13, 3.18);
      box(pad, 0, 0.05, 0.1, 1.52, 0.37, 1.47, colours.navy);
      const glyph = arrow(pad, 0, -0.14, mx, -my, colours.gold);
      glyph.scale.set(1.6, 1, 1.6);
      glyph.position.y = 0.264;
      plaque(pad, directions[i]!, 0, 0.28, 0.62, 1.22);
      const nx = col + mx,
        ny = row + my;
      actions.push(
        action(
          `MO07-move-${i}`,
          `Lay an arrow ${directions[i]!.toLowerCase()}`,
          () => bench.edit({ col: nx, row: ny, ...routePatch(code * 5 + i + 1) }, 'compass arrows'),
          pad,
          false,
          nx < 0 || nx > 4 || ny < 0 || ny > 4 || sequence.length >= 10,
        ),
      );
    }
  }
  const panorama = antenna(scene, 3.92, 1.12, 0.55, bench.complete && bench.use === 2);
  // Views taken so far, 1 to 3. An older save that last chose the panorama has
  // no record, so it shows the first view.
  const stored = bench.supplies?.view;
  const taken = stored === 1 || stored === 2 || stored === 3 ? stored : bench.use === 2 ? 1 : 0;
  const place = cellLabel(start[0] + dx, start[1] + dy);
  let view: ReturnType<typeof beaconPanorama> | undefined;
  if (bench.complete && taken) {
    const marks: [string, Spot][] = [
      ['earth', [-4.7, -7.55]],
      ['solar-west', [-5.2, -6.45]],
      ['solar-east', [5.2, -6.45]],
      ['habitat-west', [-5.3, -4.8]],
      ['habitat-east', [5.3, -4.8]],
      ['compass', [4.15, -1.92]],
      ['mast', [3.92, 1.12]],
    ];
    for (let i = 0; i < 5; i++) {
      marks.push([`marker-${columns[i]}`, [xy(i, 4)[0], xy(i, 4)[1] - 0.98]]);
      marks.push([`marker-${i + 1}`, [xy(0, i)[0] - 0.99, xy(0, i)[1]]]);
    }
    view = beaconPanorama(scene, target, place, taken - 1, marks);
    // A sight on top of the beacon mast points the way the view was taken.
    const sight = box(
      marker,
      Math.sin(view.bearing) * 0.17,
      1.12,
      -Math.cos(view.bearing) * 0.17,
      0.09,
      0.09,
      0.2,
      colours.navy,
    );
    sight.name = 'MO07-sight';
    sight.rotation.y = -view.bearing;
  }
  if (bench.complete) {
    // Short captions, lifted clear of the survey grid.
    actions.push({
      ...action('MO07-weave', 'Weave rover', () => bench.play(1, taken ? { view: taken } : undefined), driver.root, true),
      pinHeight: 2.1,
      pinLeaderHeight: 0.6,
    });
    actions.push({
      ...action(
        'MO07-panorama',
        taken ? 'Next view' : 'Panorama',
        () => bench.play(2, { view: (taken % 3) + 1 }),
        panorama,
        true,
      ),
      // Low pin: a taller leader runs up into the compass lettering behind.
      pinHeight: 2,
      pinLeaderHeight: 0.5,
    });
  }
  let began: number | undefined;
  return {
    scene,
    actions,
    focus: [0, -0.25, 10.2, 8.8],
    message: bench.complete
      ? view && bench.use === 2
        ? `${view.heading} from beacon ${place}: ${[
            view.seen.includes('earth') && 'Earth',
            view.seen.some((n) => n.startsWith('habitat')) && 'habitat',
            view.seen.some((n) => n.startsWith('marker')) && 'grid markers',
            view.seen.includes('compass') && 'compass',
            view.seen.includes('mast') && 'radio mast',
          ]
            .filter(Boolean)
            .join(', ')}. Turn for another view or weave.`
        : `Beacon ${place} is in place. Weave round it or take a panorama.`
      : `From ${cellLabel(...start)}, go ${Math.abs(dx)} squares ${dx > 0 ? 'east' : 'west'} and ${Math.abs(dy)} ${dy > 0 ? 'north' : 'south'}. North stays at the top.`,
    animate(t) {
      began ??= t;
      const dt = t - began;
      if (bench.complete && bench.use === 1) driver.place(weave.at(dt % weave.duration()));
      else if (!bench.plays && showing) {
        driver.place(trip.at(dt));
        const rise = T.MathUtils.smoothstep(dt - cleared, 0, 0.5);
        marker.visible = rise > 0;
        marker.scale.y = Math.max(0.001, rise);
      }
      if (bench.complete && bench.use === 2) {
        panorama.rotation.y = Math.min(dt, 2) * 0.65;
        view?.open(T.MathUtils.smoothstep(dt, 0, 0.9));
      }
    },
  };
}

function sampleProblem(round: number, level: number) {
  return pick(round, level, [
    { out: 3, ordinary: 4, bridge: 2, charge: 6 },
    { out: 3, ordinary: 4, bridge: 2, charge: 7 },
    { out: 4, ordinary: 5, bridge: 3, charge: 7 },
  ]);
}
function sampleResult(plan: Plan, round: number, level: number) {
  const p = sampleProblem(round, level);
  const route = value(plan.route, 2);
  const home = route === 1 ? p.ordinary : route === 2 ? p.bridge : 0;
  const length = route > 0 && plan.out === p.out * 10 && plan.home === home * 10;
  const energy = route > 0 && p.out + home <= p.charge;
  return { ...p, route, home, length, energy, ok: length && energy };
}
function sampleCheck(plan: Plan, round: number, level: number) {
  const r = sampleResult(plan, round, level);
  return {
    ok: r.ok,
    skills: { length: r.length, energy: r.energy },
    feedback: r.ok
      ? `The sample comes home after ${(r.out + r.home) * 10} m. ${r.charge - r.out - r.home === 1 ? '1 stored energy unit remains' : `${r.charge - r.out - r.home} stored energy units remain`}.`
      : !r.route
        ? 'Choose a way home from the sample site.'
        : !r.length
          ? 'Measure both completed legs of the route before leaving.'
          : `The proposed ${(r.out + r.home) * 10} m trip leaves the rover ${(r.out + r.home - r.charge) * 10} m from home when the pack is empty.`,
  };
}
function sampleFrame(bench: Bench): PlaceFrame {
  const r = sampleResult(bench.plan, bench.round, bench.level);
  const scene = lunarSite('Sample return route', false);
  const actions: Action[] = [];
  const base: Spot = [-2.65, -0.12],
    sample: Spot = [2.65, -0.12],
    unit = (sample[0] - base[0]) / r.bridge;
  const slope = unit * Math.sqrt(0.75);
  const out: Spot[] = [base, [base[0] + unit * 0.5, base[1] - slope]];
  for (let i = 1; i <= r.out - 2; i++) out.push([base[0] + unit * (0.5 + i), base[1] - slope]);
  out.push(sample);
  const ordinary: Spot[] = [sample, [sample[0], sample[1] + unit]];
  for (let i = 1; i <= r.bridge; i++) ordinary.push([sample[0] - i * unit, sample[1] + unit]);
  ordinary.push(base);
  const shortcut: Spot[] = [sample];
  for (let i = 1; i <= r.bridge; i++) shortcut.push([sample[0] - i * unit, sample[1]]);
  const path = (points: Spot[], c: number, live: boolean) => {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!,
        b = points[i]!;
      // Ten-metre sections wide enough to carry both rows of wheels.
      track(scene, a, b, live ? c : 0x777e91, 1.1, 0.095);
      cyl(scene, b[0], 0.093, b[1], 0.62, 0.62, 0.05, live ? c : 0x777e91, 24);
      const mx = (a[0] + b[0]) / 2,
        mz = (a[1] + b[1]) / 2;
      plate(scene, 10, mx, 0.12, mz, 0.34, live ? colours.navy : colours.dark);
      ring(scene, b[0], 0.1, b[1], 0.11, 0.027, colours.cream);
    }
  };
  path(out, colours.teal, bench.plan.out === r.out * 10);
  path(ordinary, colours.gold, r.route === 1);
  // The shortcut follows two (or more) marked legs across a shallow crater.
  box(scene, 0, 0.023, base[1], 0.64, 0.045, 1.8, colours.dark);
  path(shortcut, 0xe2bc70, r.route === 2);
  const bridge = group(scene, 0, 0.115, base[1]);
  if (r.route === 2) {
    box(bridge, 0, -0.02, 0, 0.84, 0.06, 1.25, colours.silver);
    for (const s of [-1, 1]) box(bridge, 0, 0.02, s * 0.6, 0.85, 0.045, 0.07, colours.gold);
  } else {
    box(bridge, 0, 0.15, 0.75, 0.91, 0.16, 0.76, colours.silver);
    for (const s of [-1, 1]) box(bridge, 0, 0.24, 0.75 + s * 0.32, 0.84, 0.05, 0.065, colours.gold);
  }
  const home = group(scene, base[0], 0.11, base[1]);
  cyl(home, 0, -0.015, 0, 0.75, 0.76, 0.05, colours.silver, 24);
  antenna(home, -1.4, 0.1, 0.45, true);
  plaque(home, 'Home', -1.3, 0.13, 0.67, 1.22, undefined, .54);
  const locker: Spot = [base[0] - 0.85, base[1] - 0.95];
  box(scene, locker[0], 0.21, locker[1], 0.5, 0.42, 0.5, colours.tealDark);
  // The sample waits on a stand beside the parking point, clear of the rover.
  const crate = group(scene, sample[0] + 1.2, 0.13, sample[1]);
  box(crate, 0, 0.23, 0, 0.67, 0.42, 0.67, colours.navy);
  plaque(crate, 'Sample', 0.25, 0.27, 0.74, 1.38, undefined, .54);
  // Ground lettering in front of the long way home. Kept low and left of the
  // battery rack so it never screens the shortcut or the passing sample.
  const gate = group(scene, -3.1, 0.1, ordinary[1]![1] + 0.9);
  gate.name = 'MO08-long-sign';
  plaque(gate, 'Long return', 0, 0.06, 0, 2.1, undefined, .6);
  if (!bench.complete && bench.direct) {
    // Route selection cannot calculate either entered measurement. The
    // learner reads the 10 m sections and records both distances separately.
    for (const [field, x, name] of [['out', -2.16, 'Outward'], ['home', 2.16, 'Return']] as const) {
      const distance = value(bench.plan[field], 90);
      const ruler = group(scene, x, .14, 4.5);
      box(ruler, 0, .12, 0, 4.1, .24, 1.46, colours.navy);
      plaque(ruler, name, 0, .27, -.37, 1.95, undefined, .58);
      plaque(ruler, distance + ' m', 0, .27, .35, 1.95, undefined, .68);
      for (const delta of [-10, 10]) {
        const key = group(ruler, delta > 0 ? 1.5 : -1.5, .27, 0);
        box(key, 0, .06, 0, .9, .12, 1.23, colours.tealDark);
        plaque(key, delta > 0 ? '+10' : '-10', 0, .145, 0, .86, undefined, .7);
        actions.push(action('MO08-' + field + (delta > 0 ? '-more' : '-less'),
          name + ' distance ' + (delta > 0 ? 'add' : 'subtract') + ' 10 m (now ' + distance + ' m)',
          () => bench.edit({ [field]: distance + delta }, 'independent distance measurement'),
          key, false, distance + delta < 0 || distance + delta > 90));
      }
    }
    for (const [route, object, label] of [[1, gate, 'Ordinary return'], [2, bridge, 'Bridge return']] as const) {
      actions.push(action('MO08-route-' + route, 'Plan ' + label,
        () => bench.edit({ route, home: 0 }, 'route comparison'), object, true, false, r.route === route));
    }
  } else if (!bench.complete) {
    actions.push(
      action(
        'MO08-measure-out',
        'Peg the outward leg at the sample',
        () => bench.edit({ out: r.out * 10 }, 'survey tape'),
        crate,
        true,
      ),
    );
    actions.push(
      action(
        'MO08-long-return',
        'Peg the ordinary way home',
        () => bench.edit({ route: 1, home: r.ordinary * 10 }, 'survey tape'),
        gate,
        true,
        false,
        r.route === 1,
      ),
    );
    actions.push(
      action(
        'MO08-bridge-return',
        'Slide the bridging plate across',
        () => bench.edit({ route: 2, home: r.bridge * 10 }, 'bridge plate'),
        bridge,
        true,
        false,
        r.route === 2,
      ),
    );
  }
  const selected = [...out, ...(r.route === 2 ? shortcut : ordinary).slice(1)];
  const stop = Math.min(r.out + r.home, r.charge);
  const remaining = Math.max(0, r.charge - stop);
  const pack = chargeCells(scene, 0, 3.42, bench.complete || bench.tested ? remaining : r.charge);
  // Later models can hold seven units. The seventh cell sits beside the rack.
  const extra = group(scene, 2.04, 0.12, 3.42);
  extra.visible = r.charge > 6;
  const extraCell = box(
    extra,
    0,
    0.52,
    0,
    0.41,
    0.62,
    0.48,
    !bench.complete && !bench.tested ? colours.teal : colours.metal,
  );
  mark(extra, 7, 0, 0.29, 0.35, 0.16, colours.navy);
  const driver = vehicle(scene, 0.58, bench.complete, 0.12, 'MO08-rover');
  const showing = bench.complete || bench.tested;
  const start: Pose = {
    x: base[0],
    z: base[1],
    yaw: Math.atan2(out[1]![0] - base[0], out[1]![1] - base[1]),
    left: 0,
    right: 0,
  };
  // One leg is one 10 m section and one energy unit.
  const trip = itinerary(start, driver.half);
  const legEnds: number[] = [];
  let pickup = Infinity;
  for (let i = 1; i <= stop; i++) {
    legEnds.push(trip.drive(selected[i]!, 0.85));
    if (i === r.out) pickup = trip.wait(0.9);
  }
  const parked = showing ? trip.end() : start;
  driver.place(parked);

  const cargo = group(scene, 0, 0, 0);
  cargo.name = 'MO08-cargo';
  // A tray and collar seat the sample; its radius stops short of the rover mast.
  box(cargo, 0, 0.03, 0, 0.38, 0.06, 0.38, colours.navy);
  cyl(cargo, 0, 0.09, 0, 0.13, 0.17, 0.06, colours.cream, 16);
  ball(cargo, 0, 0.31, 0, 0.21, 0xff3fbf, 16).name = 'MO08-sample';
  const stand = new T.Vector3(sample[0] + 1.2, 0.57, sample[1]);
  const hatch = new T.Vector3(locker[0], 0.42, locker[1]);
  const deck = () => {
    const d = driver.root,
      forward = 0.1 * d.scale.z;
    return new T.Vector3(
      d.position.x + Math.sin(d.rotation.y) * forward,
      d.position.y + (d.children[0]!.position.y + 1.255) * d.scale.y,
      d.position.z + Math.cos(d.rotation.y) * forward,
    );
  };
  // Lift the sample over in an arc: 0 is at `from`, 1 is at `to`.
  const transfer = (from: T.Vector3, to: T.Vector3, f: number) => {
    const e = T.MathUtils.smoothstep(f, 0, 1);
    cargo.position.lerpVectors(from, to, e);
    cargo.position.y += Math.sin(Math.PI * e) * 0.5;
  };
  if (showing && stop >= r.out) cargo.position.copy(deck());
  else cargo.position.copy(stand);

  const wayHome = selected.slice(r.out);
  // Crossing: out to the sample site and home again, carrying the sample.
  // marks[i] is the time at which the i-th 10 m section of that lap ends.
  const sections = wayHome.length - 1,
    lap = sections * 2;
  const stops = [...wayHome].reverse().concat(wayHome.slice(1));
  const crossing = itinerary(parked, driver.half);
  const marks = [0, ...stops.slice(1).map((point) => crossing.drive(point, 0.85))];
  crossing.wait(0.6);
  // Shuttle: unload at home, fetch the next box, carry it back.
  const shuttle = itinerary(parked, driver.half);
  shuttle.wait(1.4);
  for (const point of out.slice(1)) shuttle.drive(point, 0.85);
  const collect = shuttle.wait(0.9);
  for (const point of wayHome.slice(1)) shuttle.drive(point, 0.85);
  shuttle.wait(0.6);
  // Free play. Supplies remember where the rover was when the child last chose,
  // so each new picture carries on from there. Saves without them keep looping.
  const data = bench.complete ? bench.supplies : undefined;
  const manual = bench.use === 1 && data !== undefined;
  const auto = bench.complete && bench.use === 2;
  // The marker the rover is heading for, or parked on. 0 is home.
  const at = manual ? value(data.at, lap - 1) : 0;
  // Sections driven by hand: a trip meter that rolls over, not a score.
  const driven = value(data?.driven, 99);

  const drawCrossing = (t: number) => {
    driver.place(crossing.at(t));
    cargo.visible = true;
    cargo.position.copy(deck());
  };
  const drawShuttle = (t: number) => {
    driver.place(shuttle.at(t));
    cargo.visible = true;
    if (t < 0.9) transfer(deck(), hatch, t / 0.9);
    else if (t < 1.4) {
      // Lowered into the home locker.
      cargo.position.copy(hatch).y -= T.MathUtils.smoothstep(t, 0.9, 1.4) * 0.55;
      cargo.visible = t < 1.35;
    } else if (t < collect) {
      // The next box rises out of the sample stand.
      cargo.position.copy(stand).y -= (1 - T.MathUtils.smoothstep(t, 1.4, 2)) * 0.55;
      cargo.visible = t > 1.45;
    } else if (t < collect + 0.9) transfer(stand, deck(), (t - collect) / 0.9);
    else cargo.position.copy(deck());
  };
  const drawTrip = (t: number) => {
    driver.place(trip.at(t));
    const left = Math.max(0, r.charge - legEnds.filter((end) => t >= end).length);
    pack.fill(left);
    extraCell.material.color.setHex(left > 6 ? colours.teal : colours.metal);
    if (t < pickup) cargo.position.copy(stand);
    else if (t < pickup + 0.9) transfer(stand, deck(), (t - pickup) / 0.9);
    else cargo.position.copy(deck());
  };

  // The one-off motions that lead from the last picture into this choice.
  type Run = { time: number; draw(t: number): void };
  const part = (draw: Run['draw'], start: number, end: number): Run => ({
    time: Math.max(0, end - start),
    draw: (t) => draw(Math.min(end, start + t)),
  });
  const runs: Run[] = [];
  // Takeover only: replay what is left of the automatic motion along the same
  // path, keeping each turn and section stop, but at a brisk steady pace with
  // short ramps and without the idle pauses.
  let catching = false;
  const catchUp = (run: Run): Run => {
    const count = Math.ceil(run.time * 120);
    if (!count) return run;
    catching = true;
    const step = run.time / count,
      ramp = 0.14;
    const at = new T.Vector3(),
      load = new T.Vector3();
    let yaw = 0,
      shown = false;
    // Seconds each slice needs at top speed: rover, turn or visible load.
    const need: number[] = [0];
    for (let i = 0; i <= count; i++) {
      run.draw(i * step);
      const p = driver.root.position,
        heading = driver.root.rotation.y;
      if (i)
        need.push(
          shown && cargo.visible
            ? Math.max(
                Math.hypot(p.x - at.x, p.z - at.z) / 5.2,
                Math.abs(Math.atan2(Math.sin(heading - yaw), Math.cos(heading - yaw))) / 7,
                cargo.position.distanceTo(load) / 5.5,
              )
            : step, // A hidden load changes places at its usual pace.
        );
      at.copy(p);
      load.copy(cargo.position);
      yaw = heading;
      shown = cargo.visible;
    }
    const sum: number[] = [0];
    for (let i = 1; i <= count; i++) sum.push(sum[i - 1]! + need[i]!);
    const legs: { from: number; to: number; start: number; time: number; edge: number }[] = [];
    let from = 0,
      total = 0;
    for (let i = 1; i <= count; i++) {
      const rest = need[i]! < step * 0.15 && need[i]! <= need[i - 1]! && need[i]! < (need[i + 1] ?? 0);
      if (!rest && i < count) continue;
      const length = sum[i]! - sum[from]!;
      if (length > 1e-6) {
        const edge = Math.min(ramp, Math.sqrt(length * ramp)),
          time = edge < ramp ? 2 * edge : length + ramp;
        legs.push({ from, to: i, start: total, time, edge });
        total += time;
      }
      from = i;
    }
    return {
      time: total,
      draw(t) {
        if (t >= total) return run.draw(run.time);
        let leg = legs[0]!;
        for (const next of legs) if (next.start <= t) leg = next;
        const u = t - leg.start,
          left = leg.time - u,
          length = sum[leg.to]! - sum[leg.from]!;
        const gone =
          u < leg.edge
            ? (u * u) / (2 * ramp)
            : left < leg.edge
              ? length - (left * left) / (2 * ramp)
              : (leg.edge * (u - leg.edge / 2)) / ramp;
        const goal = sum[leg.from]! + gone;
        let low = leg.from,
          high = leg.to;
        while (high - low > 1) {
          const mid = (low + high) >> 1;
          if (sum[mid]! < goal) low = mid;
          else high = mid;
        }
        const span = sum[high]! - sum[low]!;
        run.draw((low + (span > 0 ? T.MathUtils.clamp((goal - sum[low]!) / span, 0, 1) : 0)) * step);
      },
    };
  };
  // What was moving at the time of the tap: 1 shuttle, 2 old crossing loop,
  // 3 first arrival, 0 nothing (parked).
  const from = value(data?.from, 3);
  const when = value(data?.sec, 1439) + value(data?.ms, 999) / 1000;
  const rest = () => {
    if (manual) return drawCrossing(marks[at || lap]!);
    driver.place(parked);
    cargo.visible = true;
    cargo.position.copy(deck());
  };
  if (manual || (auto && data)) {
    if (from === 1 && when < 1.4) {
      // Still unloading at home: lift that box back aboard before leaving.
      drawShuttle(when);
      const dropped = cargo.position.clone();
      runs.push({
        time: 0.9,
        draw: (t) => {
          driver.place(parked);
          cargo.visible = true;
          transfer(dropped, deck(), t / 0.9);
        },
      });
    } else if (from === 1) runs.push(catchUp(part(drawShuttle, when, shuttle.duration())));
    else if (from === 3) runs.push(catchUp(part(drawTrip, when, trip.duration())));
    else if (from === 2) runs.push(catchUp(part(drawCrossing, when, marks[manual ? at || lap : lap]!)));
    else if (auto) {
      // Ease home from a parked marker, by the shorter way along the crossing.
      const stop = value(data?.stop, lap - 1);
      if (stop >= sections) runs.push(catchUp(part(drawCrossing, marks[stop]!, marks[lap]!)));
      else if (stop > 0) {
        const back = itinerary(crossing.at(marks[stop]!), driver.half);
        for (let i = stop - 1; i >= 0; i--) back.drive(stops[i]!, 0.85);
        runs.push(
          catchUp({
            time: back.duration(),
            draw: (t) => {
              driver.place(back.at(t));
              cargo.position.copy(deck());
            },
          }),
        );
      }
    }
    // The chosen section itself (the old loop above already ends on a marker).
    if (manual && from !== 2) runs.push(part(drawCrossing, marks[(at || lap) - 1]!, marks[at || lap]!));
    rest();
  }

  // Shown only while a takeover is catching up and taps have to wait.
  const waiting = group(scene, 0, 0.1, 4.5);
  waiting.name = 'MO08-wait';
  waiting.visible = false;
  plaque(waiting, 'Please wait', 0, 0.06, 0, 2.4, undefined, 0.65);
  let busy = false;
  let live: { from: number; when: number } | undefined;
  const choose = (use: 1 | 2, patch: Plan, meter: number, moving: typeof live) => {
    const ms = Math.round((moving?.when ?? 0) * 1000);
    bench.play(use, { ...patch, driven: meter, from: moving?.from ?? 0, sec: Math.floor(ms / 1000), ms: ms % 1000 });
  };
  const toward = at < sections ? 'the sample' : 'home';
  if (bench.complete) {
    actions.push(
      action(
        'MO08-drive-crossing',
        'Drive 10 m',
        () => {
          // Finish the motion in hand first, so quick taps never skip ground.
          if (busy) return;
          let moving = live,
            next = (at + 1) % lap,
            meter = (driven + 1) % 100;
          if (moving?.from === 2) {
            const ahead = marks.findIndex((mark) => mark > moving!.when + 0.05);
            if (ahead > 0) {
              // Pull up at the next marker; a part section is not counted.
              next = ahead % lap;
              meter = driven;
            } else moving = undefined;
          }
          choose(1, { at: next }, meter, moving);
        },
        driver.root,
        true,
      ),
    );
    actions.push(
      action(
        'MO08-sample-shuttle',
        'Auto shuttle',
        () => {
          if (busy || (auto && live)) return;
          choose(2, { stop: at }, driven, live);
        },
        crate,
        true,
      ),
    );
    // Float both captions high, clear of the tracks; leader lines still meet the object.
    for (const control of actions) Object.assign(control, { pinHeight: 4, pinLeaderHeight: 0.4 });
  }
  let began: number | undefined;
  return {
    scene,
    actions,
    focus: bench.direct ? [0, .87, 9.6, 8.7] : [0, -.15, 9.6, 8.3],
    message: bench.complete
      ? catching
        ? manual
          ? `Taking over. Wait while the sign is up. Trip meter when parked: ${driven * 10} m.`
          : `Home first, then shuttle. Wait while the sign is up. Trip meter: ${driven * 10} m.`
        : manual
        ? `Next drive: toward ${toward}. Trip meter: ${driven * 10} m.`
        : auto && data
          ? `Auto shuttle on. Drive can take over. Trip meter: ${driven * 10} m.`
          : `Route open! Drive toward ${toward}, or Auto shuttle. Trip meter: ${driven * 10} m.`
      : `${r.charge} energy units. Each 10 m uses one. ${bench.direct ? 'Choose a way back and enter both distances.' : 'Measure out and home.'}`,
    animate(t) {
      began ??= t;
      let elapsed = t - began;
      if (!showing) return;
      busy = false;
      waiting.visible = false;
      live = undefined;
      const loop = (from: number, draw: Run['draw'], duration: number) => {
        live = { from, when: elapsed % duration };
        draw(live.when);
      };
      if (manual || (auto && data)) {
        for (const run of runs) {
          if (elapsed < run.time) {
            busy = true;
            waiting.visible = catching;
            return run.draw(elapsed);
          }
          elapsed -= run.time;
        }
        if (auto) loop(1, drawShuttle, shuttle.duration());
        else rest();
      } else if (bench.complete && bench.use === 1) loop(2, drawCrossing, crossing.duration());
      else if (auto) loop(1, drawShuttle, shuttle.duration());
      else if (!bench.plays) {
        drawTrip(elapsed);
        if (elapsed < trip.duration()) live = { from: 3, when: elapsed };
      }
    },
  };
}

const surveySites = ['Ridge', 'Crater', 'Flat'];
// A painted sign whose canvas matches its on-screen shape (about 31px by 22px
// per unit), so lettering fills the sign's depth without being squashed.
function surveySign(p: T.Object3D, text: string, x: number, y: number, z: number, width: number, depth: number) {
  plaque(p, text, x, y, z, width, Math.round((108 * width * 31) / (depth * 22)), depth);
}
// One large number on a dark tile, used for both targets and readings.
function surveyDigit(p: T.Group, name: string, value: number | string, x: number, z: number, colour: number | string) {
  const cell = group(p, x, 0, z);
  cell.name = name;
  cell.userData.reading = value;
  if (value === '?') surveySign(cell, value, 0, .34, 0, .96, .88);
  else {
    box(cell, 0, .34, 0, .96, .065, .88, colour as typeof colours.dark);
    if (value === 1) surveyOne(cell);
    else mark(cell, value, 0, .385, 0, .8);
  }
}
// A centred 1 with an angled cap and a foot: a lone seven-segment bar reads as a
// stray stripe on the edge of a wide tile.
function surveyOne(cell: T.Group) {
  const g = group(cell, 0, .385, 0);
  box(g, 0, 0, 0, .13, .015, .8, colours.cream);
  box(g, -.09, 0, -.31, .28, .015, .13, colours.cream).rotation.y = .75;
  box(g, 0, 0, .4, .48, .015, .104, colours.cream);
}
function surveyProblem(round: number, level: number) {
  return pick(round, level, [
    {
      readings: [
        [3, 0],
        [1, 2],
        [2, 1],
      ],
      need: [1, 2],
    },
    {
      readings: [
        [2, 2],
        [4, 0],
        [1, 3],
      ],
      need: [2, 2],
    },
    {
      readings: [
        [1, 3],
        [3, 1],
        [2, 2],
      ],
      need: [2, 2],
    },
  ]);
}
function surveyResult(plan: Plan, round: number, level: number) {
  const p = surveyProblem(round, level);
  const site = value(plan.site, 3);
  const observed = value(plan.observed, 7);
  const reading = site ? p.readings[site - 1] : undefined;
  const seen = site > 0 && has(observed, site - 1);
  const ok = seen && !!reading && reading.every((reading, i) => reading >= p.need[i]!);
  return { ...p, site, observed, reading, seen, ok };
}
function surveyCheck(plan: Plan, round: number, level: number) {
  const r = surveyResult(plan, round, level);
  const short = r.reading?.findIndex((n, i) => n < r.need[i]!);
  return {
    ok: r.ok,
    skills: { data: r.ok },
    feedback: r.ok
      ? `Both hours work at ${surveySites[r.site - 1]!.toLowerCase()}. The field card is saved for the greenhouse.`
      : !r.seen
        ? 'Take both readings at a site and choose its field card.'
        : `Hour ${short! + 1} at ${surveySites[r.site - 1]!.toLowerCase()} makes ${r.reading![short!]} energy units. The bench needs ${r.need[short!]} and its lamp stops.`,
  };
}
// The link supplies the exact field reading from a successful committed survey,
// not a replacement forecast. The expedition controller may copy these fields
// into a new MO12 draft.
export function lunarSurveyCard(plan: Plan, round: number, level: number): Plan | undefined {
  const r = surveyResult(plan, round, level);
  return r.ok ? { cardSite: r.site, yield1: r.reading![0]!, yield2: r.reading![1]! } : undefined;
}
function surveyFrame(bench: Bench): PlaceFrame {
  const r = surveyResult(bench.plan, bench.round, bench.level);
  const scene = lunarSite('Scout’s greenhouse survey');
  const actions: Action[] = [];
  // The greenhouse lamp's need board: hour 1 left and hour 2 right, in the same
  // order as every field card. Its lamps answer the chosen site's readings.
  const board = group(scene, 0, 0.13, -3.1);
  board.name = 'survey-need-board';
  // Targets are only needed while choosing; the built view keeps this space for its two captions.
  board.visible = !bench.complete;
  // The whole row sits between the deck's rear corner posts (inner edges x = ±3.52),
  // which stand taller than the board and would cut across anything near them.
  box(board, 0, .05, 0, 7, .1, 1.12, colours.tealDark);
  surveySign(board, 'Need', -2.99, .12, 0, .9, .8);
  const testLamps: ReturnType<typeof ball>[] = [];
  for (let j = 0; j < 2; j++) {
    const cx = j ? 2.435 : -.79;
    surveySign(board, `Hour ${j + 1}`, cx - 1.115, .12, 0, 1.06, .7);
    surveyDigit(board, `survey-need-${j}`, r.need[j]!, cx, 0, colours.dark);
    const met = (bench.complete || bench.tested) && !!r.reading && r.reading[j]! >= r.need[j]!;
    cyl(board, cx + .785, .2, 0, .2, .24, .2, colours.metal, 16);
    const light = ball(board, cx + .785, .4, 0, .2, met ? colours.gold : colours.navy, 16);
    light.name = `survey-lamp-${j}`;
    light.material.emissive.setHex(met ? colours.gold : 0);
    testLamps.push(light);
  }
  // The path links three different sites. Scout travels along this level
  // service lane, leaving the geology and pegged field notes intact.
  // The lane carries both wheel pairs and stays clear of the field cards.
  const laneZ = .72, laneTop = .185;
  track(scene, [-4.2, laneZ], [3.8, laneZ], 0x9faab3, .86, .16);
  for (const x of [-2.75, 0, 2.75]) track(scene, [x, laneZ], [x, -.24], colours.track, .54, .16);
  const selectedX = (r.site - 2) * 2.75;
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 2.75;
    const plot = group(scene, x, 0.14, -0.97);
    const seen = has(r.observed, i);
    const selected = r.site === i + 1;
    const material = [0x858999, 0x9e9cb3, 0xb5b9c4][i]!;
    const geology = group(plot);
    const constructed = bench.complete && selected && bench.use === 1;
    cyl(geology, 0, 0.095, 0, 1.16, 1.08, 0.17, material, 24);
    if (i === 0) {
      for (let j = 0; j < 3; j++) {
        const rock = cyl(geology, (j - 1) * 0.49, 0.33, -0.23, 0.09, 0.53, 0.47 + j * 0.29, 0x777d92, 5);
        rock.rotation.y = j * 0.56;
      }
    } else if (i === 1) {
      ring(geology, 0, 0.18, 0, 0.86, 0.16, 0xd0c8d8);
      cyl(geology, 0, 0.11, 0, 0.68, 0.69, 0.07, 0x747b90);
    } else {
      box(geology, 0, 0.17, 0.1, 1.63, 0.17, 1.3, material);
      for (const s of [-1, 1]) box(geology, s * 0.7, 0.28, 0.11, 0.11, 0.09, 1.18, colours.metal);
    }
    const mast = beacon(geology, 0.53, -0.27, seen);
    solarPanel(geology, -0.24, 0.12, seen, 0.72);
    geology.visible = !constructed;
    if (!bench.complete)
      actions.push(
        action(
          `MO09-read-${i + 1}`,
          `Take both light readings at ${surveySites[i]}`,
          () => bench.edit({ observed: r.observed | (1 << i) }, 'light meter'),
          plot,
          false,
          false,
          seen,
        ),
      );
    // The cards sit a little wider than the plots so the two columns have room.
    const card = group(scene, (i - 1) * 2.95, 0.13, 2.42);
    card.name = `survey-card-${i}`;
    // A field card on a low stand: the site name, then one column per hour.
    box(card, 0, .15, 0, 2.84, .26, 2.52, selected ? colours.tealDark : 0xa5b6c4);
    box(card, 0, .29, 0, 2.66, .065, 2.48, 0xe1d6b6);
    surveySign(card, surveySites[i]!, 0, .36, -.93, 2.3, .67);
    for (let j = 0; j < 2; j++) {
      const at = (j - 0.5) * 1.38;
      surveySign(card, `Hour ${j + 1}`, at, .34, -.32, 1.14, .54);
      const reading = r.readings[i]![j]!;
      const known = seen || bench.direct;
      surveyDigit(card, `survey-reading-${i}-${j}`, known ? reading : '?', at, .41, selected ? colours.dark : colours.tealDark);
      // Energy cells repeat the number as something to count.
      if (known) {
        const count = group(card, at, 0, 1.095);
        count.name = `survey-count-${i}-${j}`;
        box(count, 0, .335, 0, 1.2, .025, .28, colours.dark);
        for (let k = 0; k < reading; k++)
          cyl(count, (k - (reading - 1) / 2) * .28, .39, 0, .115, .115, .07, colours.gold, 16).name = 'survey-cell';
      }
      if ((bench.complete || bench.tested) && selected && reading < r.need[j]!)
        box(card, at, .36, .9, .96, .11, .07, colours.red);
    }
    if (!bench.complete) {
      actions.push(
        action(
          `MO09-site-${i + 1}`,
          bench.direct
            ? `${surveySites[i]}: ${r.readings[i]![0]} in hour 1, ${r.readings[i]![1]} in hour 2. Choose this site`
            : `Choose ${surveySites[i]} field card`,
          () =>
            bench.edit(
              { site: i + 1, observed: r.observed | (1 << i) },
              bench.direct ? 'field readings' : 'field card',
            ),
          card,
          false,
          !bench.direct && !seen,
          selected,
        ),
      );
    }
    if (bench.complete && selected) {
      mast.visible = true;
    }
  }
  const scout = scoutBot(scene, -3.7, laneZ, bench.tested && !bench.complete ? colours.orange : colours.teal);
  scout.dock.scale.setScalar(.72);
  scout.dock.rotation.y = Math.PI / 2;
  if (r.site && (bench.tested || bench.complete)) scout.dock.position.x = selectedX;
  if (bench.complete && bench.use === 2) scout.dock.position.x = 2.75;
  scout.restOn(laneTop);
  let building: T.Group | undefined;
  if (bench.complete) {
    const dome = group(scene, selectedX, 0.17, -0.97);
    if (bench.use !== 1) {
      ring(dome, 0, 0.07, 0, 1.08, 0.06, colours.teal);
      for (const s of [-1, 1]) cyl(dome, s * 0.68, 0.38, 0.7, 0.035, 0.05, 0.73, colours.silver);
    } else {
      building = greenhouse(dome, 0, -.05, Array(20).fill('lettuce'), .62, true);
    }
    actions.push(
      action('MO09-build-dome', 'Build dome', () => bench.play(1), dome, true),
    );
    actions.push(
      action(
        'MO09-drive-survey',
        'Drive Scout',
        () => bench.play(2),
        scout.dock,
        // No on-screen leader: from here it would run across the field cards. Scout stays tappable.
        false,
      ),
    );
  }
  return {
    scene,
    actions,
    focus: [0, -0.15, 9.2, 7.7],
    message: bench.complete
      ? `The ${surveySites[r.site - 1]!.toLowerCase()} field card is saved. Build the dome, or tap Scout to drive.`
      : `Need ${r.need[0]} in hour 1 and ${r.need[1]} in hour 2, without storage. Take both readings and choose a site.`,
    animate(t) {
      if (bench.complete && bench.use === 2) {
        const progress = Math.min(t / 2.2, 1);
        const next = -2.75 + 5.5 * ease(progress);
        scout.dock.position.x = next;
        scout.roll(next + 2.75);
        scout.head.rotation.y = Math.sin(t * 1.35) * .38;
      } else if ((bench.tested || bench.complete) && r.site) {
        const move = ease(t / 1.6);
        scout.dock.position.x = T.MathUtils.lerp(-3.7, selectedX, move);
        scout.roll((selectedX + 3.7) * move);
        scout.head.rotation.y = Math.PI / 2 * ease((t - 1.6) / .4);
      }
      scout.restOn(laneTop);
      if (building) {
        building.scale.y = .62 * (.18 + .82 * ease(t / 1.45));
      }
      if (r.reading && (bench.tested || bench.complete)) {
        testLamps.forEach((lamp, index) => {
          const lit = t > .7 + index * .8 && r.reading![index]! >= r.need[index]!;
          lamp.material.color.setHex(lit ? colours.gold : colours.navy);
          lamp.material.emissive.setHex(lit ? colours.gold : 0);
        });
      }
    },
  };
}

function shareProblem(round: number, level: number) {
  return pick(round, level, [
    { total: 1000, reserve: 100 },
    { total: 1000, reserve: 400 },
    { total: 1400, reserve: 200 },
  ]);
}
const trayKeys = ['a', 'b', 'c'] as const;
// A painted board tipped toward the bench camera. The canvas keeps the board's
// own proportions, so a deeper board gives taller lettering, not stretched text.
function waterSign(
  parent: T.Group, text: string, x: number, y: number, z: number,
  width: number, depth: number, tilt: number,
) {
  const board = group(parent, x, y, z);
  board.rotation.x = tilt;
  board.userData.sign = text;
  plaque(board, text, 0, 0, 0, width, Math.round((width / depth) * 108), depth);
  return board;
}
// Replace the bottle's thin stamped figures with bold upright ones. Every 100 ml
// tick stays; fewer are numbered when a taller capacity packs them closer.
function waterScale(bottle: ReturnType<typeof measuringBottle>, width: number, capacity: number) {
  bottle.root.remove(...bottle.root.children.filter((c) => c instanceof T.Group));
  for (const n of capacity > 1000 ? [200, 600, 1000, 1400] : [200, 400, 600, 800, 1000]) {
    const y = .25 + (n / capacity) * 1.83;
    waterSign(bottle.root, String(n), width / 2 + .61, y, .45, .8, .36, Math.PI / 2)
      .userData.kind = 'scale';
  }
}
function shareResult(plan: Plan, round: number, level: number) {
  const p = shareProblem(round, level);
  const reserve = plan.reserve ?? 0;
  const doses = trayKeys.map((key) => plan[key] ?? 0);
  const valid = [reserve, ...doses].every(
    (n) => Number.isSafeInteger(n) && n >= 0 && n % 100 === 0 && n <= p.total,
  );
  const sum = reserve + doses.reduce((a, b) => a + b, 0);
  const sharing = valid && doses[0]! > 0 && doses.every((n) => n === doses[0]);
  const capacity = valid && reserve === p.reserve && sum === p.total;
  return { ...p, chosenReserve: reserve, doses, valid, sum, sharing, capacity, ok: sharing && capacity };
}
function shareCheck(plan: Plan, round: number, level: number) {
  const r = shareResult(plan, round, level);
  return {
    ok: r.ok,
    skills: { sharing: r.sharing, capacity: r.capacity },
    feedback: r.ok
      ? `The test tube keeps ${r.reserve} ml. Each of the three trays has ${r.doses[0]} ml.`
      : !r.valid
        ? 'Use the 100 ml marks on the bottles.'
        : r.chosenReserve !== r.reserve
          ? `Scout needs exactly ${r.reserve} ml in the test tube before dosing the trays.`
          : r.sum > r.total
            ? `The plan uses ${r.sum - r.total} ml more water than the rack contains.`
            : !r.sharing
              ? 'The tray levels must be equal. Compare all three bottles.'
              : `There are still ${r.total - r.sum} ml in the rack. Share all the remaining water.`,
  };
}
// Who can hold a block: the test tube (gold, no pips) or tray 1-3 (teal with
// that many pips), so the marks do not rely on colour alone.
// Trays carry one, two or three thick dark stripes; the test tube a diamond.
const holderColours = [0xffbf1f, 0xffffff, 0xff8fc0, 0xa6e34a] as const;
function holderMarks(
  parent: T.Group, width: number, height: number, depth: number, y: number, z: number, seal: number,
) {
  const pips = [0, 1, 2].map(() => {
    const pip = box(parent, 0, y, z, width, height, depth, colours.navy);
    pip.userData.part = 'pip';
    return pip;
  });
  const diamond = box(parent, 0, y, z, seal, Math.min(height, seal), Math.min(depth * 2, seal), colours.navy);
  diamond.userData.part = 'seal';
  return { pips, diamond };
}
function markHolder(
  tile: ReturnType<typeof box>, marks: ReturnType<typeof holderMarks>, holder: number,
  spacing: number, axis: 'x' | 'y' | 'z',
) {
  tile.material.color.setHex(holderColours[holder]!);
  tile.userData.holder = holder;
  marks.diamond.visible = holder === 0;
  marks.pips.forEach((pip, i) => {
    pip.visible = i < holder;
    const offset = (i - (holder - 1) / 2) * spacing;
    if (axis === 'x') pip.position.x = offset;
    // Upright stripes stack about the tag's centre; flat ones about the block's.
    else if (axis === 'y') pip.position.y = offset;
    else pip.position.z = offset;
  });
}
function holderTile(parent: T.Group, y: number, z: number, width: number, height: number, depth: number) {
  const tile = box(parent, 0, y, z, width, height, depth, colours.teal);
  // Own material: the tile is recoloured as blocks change hands.
  tile.material = tile.material.clone();
  tile.userData.part = 'tile';
  return tile;
}
// The rack's water laid out in 100 ml blocks, ten to the litre. A block is
// either blue water still in the rack or a flat tile showing who holds it.
// Blocks asked for beyond the rack's supply appear in red rows underneath.
function litreStrip(parent: T.Group, total: number, planned: readonly number[]) {
  const root = group(parent, 0, 3.7, -3);
  root.rotation.x = .8;
  root.userData.kind = 'litre-strip';
  const supply = total / 100;
  const asked = Math.ceil(planned.reduce((a, b) => a + Math.max(0, b), 0) / 100);
  // The row always fills the same wide span, so a block is as large as it can be.
  const litreGap = .18, gaps = Math.floor((supply - 1) / 10) * litreGap;
  const pitch = (8 - gaps) / supply, wide = pitch - .08;
  const span = supply * pitch + gaps;
  const cells = Array.from({ length: Math.max(supply, Math.min(4 * supply, asked)) }, (_, k) => {
    const n = k % supply, over = k >= supply;
    const row = Math.floor(k / supply);
    const depth = over ? .2 : .96;
    const cell = group(root,
      -span / 2 + pitch / 2 + n * pitch + Math.floor(n / 10) * litreGap,
      0, over ? .6 + (row - 1) * .22 : 0);
    cell.userData.cell = k;
    cell.userData.over = over;
    box(cell, 0, 0, 0, pitch - .02, .06, depth, over ? 0xd9483b : colours.navy);
    const water = box(cell, 0, .13, 0, wide, .2, over ? .16 : .86, blueWater);
    water.userData.part = 'water';
    const tile = holderTile(cell, .13, 0, wide, .2, over ? .16 : .86);
    const marks = over
      ? holderMarks(cell, .06, .05, .14, .25, 0, .11)
      : holderMarks(cell, wide * .78, .05, .15, .25, 0, wide * .5);
    marks.diamond.rotation.y = Math.PI / 4;
    return { water, tile, marks, over };
  });
  // A rail under each whole litre groups its ten divisions.
  for (let l = 0; l + 10 <= supply; l += 10)
    box(root, -span / 2 + l * pitch + (l / 10) * litreGap + 5 * pitch, 0, -.57, 10 * pitch - .04, .08, .1, colours.cream);
  // The key to the blocks, on show before anything is moved.
  plaque(root, '1 block = 100 ml', -1.65, 0, -.98, 4.4, Math.round((4.4 / .66) * 108), .66);
  for (const side of [-1, 1]) {
    const x = side * (span / 2 - .2);
    line(parent, new T.Vector3(x, .12, -3.62), new T.Vector3(x, 3.62, -3.62), .045, colours.metal);
    line(parent, new T.Vector3(x, 3.62, -3.62), new T.Vector3(x, 3.7, -3), .045, colours.metal);
  }
  const sum = planned.reduce((a, b) => a + b, 0);
  const status = sum > total ? `${sum - total} ml over` : `${total - sum} ml left`;
  // Beside the key, so nothing hangs down over the reservoir's sign.
  const readout = group(root, 2.3, 0, -.98);
  readout.userData.part = 'status';
  readout.userData.text = status;
  plaque(readout, status, 0, 0, 0, 3.1, 108 * 5, .62);
  function show(amounts: readonly number[]) {
    const ends: number[] = [];
    amounts.reduce((start, n) => {
      ends.push(start + Math.max(0, n));
      return start + Math.max(0, n);
    }, 0);
    cells.forEach((cell, k) => {
      let used = 0, most = 0, holder = 0;
      ends.forEach((end, i) => {
        const start = i ? ends[i - 1]! : 0;
        const part = Math.max(0, Math.min(end, (k + 1) * 100) - Math.max(start, k * 100)) / 100;
        used += part;
        if (part > most) {
          most = part;
          holder = i;
        }
      });
      const free = cell.over ? 0 : Math.max(0, 1 - used);
      cell.water.visible = free > .001;
      cell.water.scale.x = Math.max(.001, free);
      cell.water.position.x = (wide / 2) * (1 - free);
      markHolder(cell.tile, cell.marks, holder, cell.over ? .11 : .27, cell.over ? 'x' : 'z');
      cell.tile.visible = used > .001;
      cell.tile.scale.x = Math.max(.001, used);
      cell.tile.position.x = -(wide / 2) * (1 - used);
      if (used <= .001) [...cell.marks.pips, cell.marks.diamond].forEach((m) => (m.visible = false));
    });
  }
  show(planned);
  return { show, status, readout };
}
function shareFrame(bench: Bench): PlaceFrame {
  const r = shareResult(bench.plan, bench.round, bench.level);
  const scene = lunarSite('Training habitat water rack');
  const actions: Action[] = [];
  const active = bench.tested || bench.complete;
  const reservoir = measuringBottle(
    scene,
    -3.5,
    -2.34,
    r.total,
    Math.max(0, r.total - r.sum),
    1.25,
  );
  waterScale(reservoir, 1.25, r.total);
  // Carried above the cap, where the test tube in front cannot hide it.
  cyl(reservoir.root, 0, 2.5, 0, .04, .04, .4, colours.metal, 10);
  waterSign(reservoir.root, r.total / 1000 + ' litre' + (r.total === 1000 ? '' : 's'), 0, 2.78, 0, 1.6, .55, .8);
  const chosen = [r.chosenReserve, ...r.doses];
  const strip = litreStrip(scene, r.total, chosen);
  const manifoldY = 2.45;
  // Rise behind the reservoir, then cross above its cap.
  line(scene, new T.Vector3(-3.5, .34, -2.92), new T.Vector3(-3.5, 2.62, -2.92), .055, colours.tealDark);
  line(scene, new T.Vector3(-3.5, 2.62, -2.92), new T.Vector3(-3.5, manifoldY, -1.35), .055, colours.tealDark);
  ball(scene, -3.5, 2.62, -2.92, .07, colours.silver, 12);
  line(scene, new T.Vector3(-3.5, manifoldY, -1.35), new T.Vector3(3.225, manifoldY, -1.35), .055, colours.tealDark);
  const jets: T.Group[] = [], crops: T.Group[] = [];
  const runnels: ReturnType<typeof box>[] = [];
  const tray = group(scene, 1.075, .12, -2.55);
  const bottles = [...chosen].map((n, i) => {
    const x = (i - 1.5) * 2.15,
      z = -0.4;
    const remaining = r.total - chosen.slice(0, i).reduce((a, b) => a + b, 0);
    const amount = active ? Math.min(Math.max(0, n), Math.max(0, remaining)) : n;
    const bottle = measuringBottle(scene, x, z, r.total, amount, .95);
    waterScale(bottle, .95, r.total);
    waterSign(bottle.root, i === 0 ? 'Test tube' : 'Tray ' + i, 0, .46, .9, 1.95, .5, .6);
    waterSign(bottle.root, n + ' ml', 0, .25, 1.43, 1.95, .66, .6);
    // The same mark as this vessel's blocks on the litre strip.
    const tag = group(bottle.root, 0, 2.08, .52);
    tag.userData.tag = i;
    const face = holderTile(tag, 0, 0, .9, .46, .06);
    const marks = holderMarks(tag, .68, .08, .05, 0, .05, .24);
    marks.diamond.rotation.z = Math.PI / 4;
    markHolder(face, marks, i, .14, 'y');
    line(scene, new T.Vector3(x, manifoldY, -1.35), new T.Vector3(x, manifoldY, z), .055, colours.tealDark);
    ball(scene, x, manifoldY, -1.35, .087, colours.silver, 12);
    const jet = group(scene, x, manifoldY, z);
    const drop = ball(jet, 0, 0, 0, .084, blueWater, 12);
    drop.scale.set(.68, 1.3, .68);
    jet.visible = false;
    jets.push(jet);
    if (i > 0) {
      const planter = group(tray, x - tray.position.x, .0, 0);
      box(planter, 0, .13, 0, 1.52, .25, .91, colours.tealDark);
      box(planter, 0, .265, 0, 1.36, .09, .76, colours.soil);
      for (const side of [-1, 1]) {
        box(planter, side * .72, .29, 0, .09, .14, .91, colours.silver);
        const crop = seedling(planter, 'lettuce', .89);
        crop.position.set(side * .35, .31, -.12);
        crops.push(crop);
      }
      // A visible inlet from each vessel and wet furrow in each real seed
      // tray correspond to the measured water. The reservoir is separate.
      line(scene, new T.Vector3(x, .33, z - .6), new T.Vector3(x, .33, -2.55), .048, colours.tealDark);
      line(scene, new T.Vector3(x, .33, -2.55), new T.Vector3(x, .45, -2.51), .048, colours.tealDark);
      const furrow = box(planter, 0, .32, .24, 1.2, .04, .21, blueWater, 0, .83);
      furrow.scale.x = Math.max(.001, amount / r.total);
      furrow.visible = active && amount > 0;
      runnels.push(furrow);
      cyl(planter, 0, .61, .04, .04, .045, .57, colours.metal, 10);
      const sprinkler = cyl(planter, 0, .93, .04, .11, .16, .12, colours.teal, 12);
      sprinkler.material.emissive.setHex(0x17575c);
    }
    return bottle;
  });
  const keys = ['reserve', ...trayKeys] as const;
  const add = (field: string, change: number, all = false) => {
    const starting = bench.plan[field] ?? 0;
    const next = Math.max(0, Math.min(r.total, starting + change));
    bench.edit(
      all ? { a: next, b: next, c: next } : { [field]: next },
      bench.direct ? 'millilitres' : 'float gauge',
    );
  };
  if (!bench.complete) {
    const fields = bench.direct ? ['reserve', 'a'] : keys;
    for (const [i, key] of fields.entries()) {
      // Direct: under the test tube, and under the middle tray.
      const x = bench.direct ? (i === 0 ? -3.225 : 1.075) : (i - 1.5) * 2.15;
      for (const delta of [-100, 100]) {
        // Direct keys sit further forward, leaving the gold pipe in open view.
        const row = bench.direct ? (delta === 100 ? 3 : 4.3) : delta === 100 ? 1.92 : 3.26;
        const pad = group(scene, x, 0.13, row);
        box(
          pad,
          0,
          0.13,
          0,
          bench.direct ? 2.25 : 1.96,
          0.23,
          1.18,
          delta > 0 ? colours.tealDark : colours.navy,
        );
        // One huge raised symbol fills each key; the strip says what a block is.
        box(pad, 0, .31, 0, 1.2, .14, .26, colours.cream).userData.part = 'symbol';
        if (delta > 0) box(pad, 0, .315, 0, .26, .14, 1.02, colours.cream).userData.part = 'symbol';
        const all = bench.direct && key === 'a';
        actions.push(
          action(
            `MO10-${key}-${delta > 0 ? 'more' : 'less'}`,
            `${delta > 0 ? 'Add' : 'Return'} 100 ml ${key === 'reserve' ? 'for the test tube' : all ? 'for every tray' : 'for tray ' + i}. Currently ${bench.plan[key] ?? 0} ml`,
            () => add(key, delta, all),
            pad,
            false,
            (bench.plan[key] ?? 0) + delta < 0 || (bench.plan[key] ?? 0) + delta > r.total,
          ),
        );
      }
    }
  }
  if (bench.direct && !bench.complete) {
    // One pair of keys doses every tray: a gold branch runs from it to all three.
    const branch = group(scene, 0, 0, 0);
    branch.userData.kind = 'shared-branch';
    // A solid base under the forward keys and their names.
    box(scene, -.6, .05, 3.85, 8, .12, 4.1, colours.metal).userData.part = 'deck';
    line(branch, new T.Vector3(-1.075, .22, 1.95), new T.Vector3(3.225, .22, 1.95), .1, colours.gold);
    // The one stem from the shared keys into the branch.
    const stem = group(branch, 0, 0, 0);
    stem.userData.part = 'stem';
    line(stem, new T.Vector3(1.075, .22, 1.95), new T.Vector3(1.075, .22, 2.38), .1, colours.gold);
    for (let i = 1; i <= 3; i++) {
      const x = (i - 1.5) * 2.15;
      // Slim and low beneath the sign boards, then up to the pipe in the open.
      line(branch, new T.Vector3(x, .072, .1), new T.Vector3(x, .072, 1.45), .05, colours.gold);
      line(branch, new T.Vector3(x, .072, 1.45), new T.Vector3(x, .22, 1.95), .085, colours.gold);
      const head = cyl(branch, x, .42, 1.6, 0, .2, .3, colours.gold, 12);
      head.rotation.x = -Math.PI / 2;
      head.userData.tray = i;
    }
    for (const [parent, text, x] of [[scene, 'Test tube', -3.225], [branch, 'All 3 trays', 1.075]] as const) {
      const name = group(parent, x, .28, 5.35);
      name.rotation.x = .4;
      name.userData.keyName = text;
      plaque(name, text, 0, 0, 0, 2.25, Math.round((2.25 / .65) * 108), .65);
    }
  }
  const mist: T.Group[] = [];
  // Arc out from the nozzle and down in front of the leaves to the soil.
  const place = (drop: T.Object3D, side: number, fall: number) =>
    drop.position.set(side * (.1 + fall * .5), -.5485 * fall, .04 + fall * .26);
  for (let i = 0; i < 3; i++) {
    const spray = group(tray, (i - 1) * 2.15, .93, .04);
    for (const side of [-1, 1])
      for (let n = 0; n < 5; n++) {
        // Spread from the nozzle (y .93) down to the soil.
        const drop = ball(spray, 0, 0, 0, .055, 0xe4f8ff, 8);
        drop.material.emissive.setHex(0x3a6c7c);
        drop.scale.y = 1.3;
        place(drop, side, (n + 1) / 5);
      }
    spray.visible = bench.complete && bench.use === 1;
    mist.push(spray);
  }
  // A raised trough on posts, so the flow runs in view above the seed trays.
  const stream = group(scene, -.12, 1.1, -3.3);
  box(stream, 0, .06, 0, 5.8, .1, .5, colours.metal);
  for (const side of [-1, 1]) box(stream, 0, .14, side * .22, 5.8, .13, .065, colours.tealDark);
  for (const x of [-2.6, 0, 2.6]) cyl(stream, x, -.48, 0, .055, .07, .98, colours.metal, 10);
  const streamWater = box(stream, 0, .15, 0, 5.7, .045, .36, blueWater, 0, .82);
  streamWater.userData.flow = 'water';
  const crests = Array.from({ length: 6 }, (_, i) => {
    const crest = box(stream, -2.6 + i * .95, .185, 0, .2, .025, .3, 0xe4f8ff);
    crest.userData.flow = 'crest';
    return crest;
  });
  stream.visible = bench.complete && bench.use === 2;
  // Feed from the reservoir outlet into the head of the channel.
  line(stream, new T.Vector3(-3.38, -.79, .37), new T.Vector3(-2.82, .17, 0), .048, colours.tealDark);
  if (bench.complete) {
    actions.push(
      action('MO10-mist', 'Mist the seed trays in different sequences', () => bench.play(1), tray, true),
    );
    actions.push(
      action(
        'MO10-stream',
        'Divert the practice mist into the stream and back',
        () => bench.play(2),
        reservoir.root,
        true,
      ),
    );
  }
  // Each press takes the next wave: left to right, right to left, then middle outwards.
  const wave = [[0, 1, 2], [2, 1, 0], [1, 0, 1]][(Math.max(1, bench.plays) - 1) % 3]!;
  const gap = 1.5 / (Math.max(...wave) + 1);
  let began: number | undefined;
  return {
    scene,
    actions,
    focus: [0, -0.24, 10.6, 8.5],
    message: bench.complete
      ? 'The trays have matching doses and the sensor tube is full. Run the mist or divert the next batch.'
      : `Share ${r.total / 1000} litre${r.total === 1000 ? '' : 's'} of water. Keep ${r.reserve} ml for the sensor. Give the rest equally to three trays. ${strip.status}.`,
    animate(t) {
      began ??= t;
      if (active && !bench.plays) {
        const elapsed = t - began;
        let taken = 0;
        bottles.forEach((b, i) => {
          const quota = Math.max(0, Math.min(r.total - taken, chosen[i]!));
          const phase = ease((elapsed - i * .65) / .78);
          const poured = quota * phase;
          b.fill(poured);
          taken += poured;
          const jet = jets[i]!;
          jet.visible = quota > 0 && phase > 0 && phase < 1;
          jet.position.z = T.MathUtils.lerp(-1.35, -.4, phase);
          if (i > 0) {
            const furrow = runnels[i - 1]!;
            furrow.scale.x = Math.max(.001, poured / r.total);
            furrow.visible = poured > 0;
          }
        });
        reservoir.fill(r.total - taken);
        // Unclamped, so an overdrawn plan still shows every block it asks for.
        strip.show(chosen.map((n, i) => n * ease((elapsed - i * .65) / .78)));
        strip.readout.visible = elapsed >= 3 * .65 + .78;
      }
      if (bench.complete && bench.use === 1) {
        mist.forEach((spray, i) => {
          const since = t - wave[i]! * gap;
          spray.visible = since >= 0 && since % 1.5 < .9;
          spray.children.forEach((drop, n) => {
            const fall = (t * .95 + (n % 5) / 5 + i / 3) % 1;
            place(drop, n < 5 ? -1 : 1, fall);
          });
        });
        crops.forEach((crop, i) => crop.rotation.z = Math.sin(t * 2.5 + i * 1.1) * .06);
      }
      if (bench.complete && bench.use === 2) {
        const fill = ease(t / 1.7);
        streamWater.scale.x = Math.max(.001, fill);
        streamWater.position.x = -2.85 + 2.85 * fill;
        crests.forEach((crest, i) => {
          const along = (t * .9 + i * .95) % 5.7;
          crest.position.x = -2.85 + along;
          crest.visible = along < 5.7 * fill;
        });
      }
    },
  };
}

const symbolNames = ['Empty', 'Dust', 'Dry'];
function filterProblem(round: number, level: number) {
  return pick(round, level, [
    { repeat: [1, 1, 2], previous: 0 },
    { repeat: [1, 2, 2], previous: 1 },
    { repeat: [2, 1, 1], previous: 1 },
  ]);
}
function filterResult(plan: Plan, round: number, level: number) {
  const p = filterProblem(round, level);
  const actual = Array.from({ length: 5 }, (_, i) => value(plan['slot' + i], 2));
  const required = actual.map((_, i) => p.repeat[(p.previous + i + 1) % p.repeat.length]!);
  const failed = actual.findIndex((n, i) => n !== required[i]);
  return { ...p, actual, required, failed, ok: failed < 0 };
}
function filterCheck(plan: Plan, round: number, level: number) {
  const r = filterResult(plan, round, level);
  return {
    ok: r.ok,
    skills: { pattern: r.ok },
    feedback: r.ok
      ? 'The five cartridges carry the repeat through the join. The viewing window is clear.'
      : r.actual[r.failed] === 0
        ? `Hour ${r.failed + 1} has an empty filter slot. Continue from the last logged cycle.`
        : `At hour ${r.failed + 1} the air cart stops. This cartridge breaks the repeating order after the last logged cycle.`,
  };
}
// Signs deep enough for 11px+ type on a 320px phone (about 17px per unit of depth).
function filterSign(parent: T.Object3D, name: string, x: number, y: number, z: number, width: number) {
  const sign = group(parent as T.Group, x, y, z);
  sign.userData.sign = name;
  const depth = 0.85;
  plaque(sign, name, 0, 0, 0, width, Math.round((width / depth) * 108), depth);
  return sign;
}
// One marking everywhere: Dust is three round dots, Dry is two long bars.
function filterMarks(parent: T.Group, symbol: number, y: number) {
  if (symbol === 1)
    for (const [x, z] of [[-0.27, -0.2], [0.27, -0.2], [0, 0.19]] as const)
      cyl(parent, x, y, z, 0.16, 0.16, 0.03, colours.navy, 16).userData.mark = 'dot';
  if (symbol === 2)
    for (const x of [-0.22, 0.22])
      box(parent, x, y + 0.01, 0, 0.2, 0.07, 0.74, colours.cream).userData.mark = 'bar';
}
// A solid block under a sign, so it rests on the deck instead of hovering.
function filterSupport(parent: T.Group, x: number, z: number, width: number, depth: number, bottom: number, top: number) {
  box(parent, x, (bottom + top) / 2, z, width, top - bottom, depth, colours.dark).userData.support = true;
}
// Raised gold rails and a gold name backing: the last-used cartridge reads from any angle.
function filterLastUsed(parent: T.Group, x: number) {
  const marker = group(parent, x, 0, 0);
  marker.userData.marker = 'last';
  box(marker, 0, 0.02, 0, 1.6, 0.04, 1.3, colours.gold);
  for (const side of [-1, 1]) box(marker, side * 0.73, 0.19, 0, 0.14, 0.38, 1.2, colours.gold);
  box(marker, 0, 0.19, -0.6, 1.6, 0.38, 0.12, colours.gold);
  box(marker, 0, 0.26, 0.95, 1.6, 0.04, 1.01, colours.gold);
}
function cartridge(parent: T.Group, x: number, z: number, symbol: number, y = 0.13) {
  const root = group(parent, x, y, z);
  box(
    root,
    0,
    0.13,
    0,
    1.22,
    0.26,
    0.97,
    symbol === 1 ? colours.orange : symbol === 2 ? colours.teal : colours.dark,
  );
  for (const side of [-1, 1]) {
    box(root, side * .56, .17, 0, .13, .31, 1.02, colours.metal);
    box(root, side * .41, .28, -.45, .11, .14, .17, colours.silver);
  }
  if (symbol === 1) {
    box(root, 0, .29, 0, .98, .06, .86, 0xe0a060);
    filterMarks(root, symbol, .335);
  } else if (symbol === 2) {
    filterMarks(root, symbol, .32);
  } else {
    box(root, 0, .275, 0, .89, .03, .74, 0x647086);
    box(root, 0, .30, 0, .43, .06, .11, colours.metal);
  }
  for (const s of [-1, 1])
    box(root, s * .15, .28, .48, .08, .13, .16, colours.metal);
  box(root, 0, .36, .52, .39, .075, .09, colours.silver);
  return root;
}
function filterFrame(bench: Bench): PlaceFrame {
  const r = filterResult(bench.plan, bench.round, bench.level);
  const scene = lunarSite('Habitat filter service drum');
  const actions: Action[] = [];
  // Rear text stays within x = +-3.4, inside the corner posts.
  const repeat = group(scene, -0.95, 0.15, -2.9);
  // Headings stand on backing boards, high enough to clear the cartridges in front.
  filterSupport(repeat, 0, -1, 2.6, 0.16, -0.15, 0.5);
  filterSign(repeat, 'Repeat ↻', 0, 0.54, -1, 3);
  // Gold frames tie the last logged cartridge to its place in the repeat.
  filterLastUsed(repeat, (r.previous - 1) * 1.75);
  for (let i = 0; i < r.repeat.length; i++) {
    const part = cartridge(repeat, (i - 1) * 1.75, 0, r.repeat[i]!, 0);
    filterSupport(part, 0, 0.95, 1.2, 0.6, -0.02, 0.28);
    filterSign(part, `${i + 1} ${symbolNames[r.repeat[i]!]}`, 0, 0.32, 0.95, 1.36);
  }
  const log = group(scene, 2.6, 0.14, -2.9);
  filterSupport(log, -0.55, -1, 2.2, 0.16, -0.14, 0.51);
  filterSign(log, 'Left off: ' + (r.previous + 1), -0.55, 0.55, -1, 2.6);
  filterLastUsed(log, 0);
  const last = cartridge(log, 0, 0, r.repeat[r.previous]!, 0);
  filterSupport(last, 0, 0.95, 1.2, 0.6, -0.02, 0.28);
  filterSign(last, symbolNames[r.repeat[r.previous]!]!, 0, 0.32, 0.95, 1.36);
  const machine = group(scene, 0, 0.13, -0.32);
  box(machine, 0, .13, 0, 5.08, .26, 1.26, colours.silver);
  for (const side of [-1, 1]) {
    box(machine, side * 2.43, .565, 0, .29, 1, 1.27, colours.tealDark);
    cyl(machine, side * 2.43, 1, 0, .32, .32, .33, colours.metal, 24).rotation.z = Math.PI / 2;
  }
  const drum = group(machine, 0, 0.87, 0);
  cyl(drum, 0, 0, 0, 0.50, 0.50, 4.5, colours.navy, 28).rotation.z = Math.PI / 2;
  for (let i = 0; i < 5; i++) {
    const symbol = r.actual[i]!;
    const colour = symbol === 1 ? colours.orange : symbol === 2 ? colours.teal : colours.dark;
    const ringPart = group(drum, (i - 2) * .91, 0, 0);
    for (const side of [-1, 1])
      cyl(ringPart, side * .40, 0, 0, .60, .60, .09, colours.silver, 24).rotation.z = Math.PI / 2;
    for (let j = 0; j < 6; j++) {
      const slot = group(ringPart);
      slot.rotation.x = (j * Math.PI) / 3;
      box(slot, 0, .50, 0, .68, .095, .46, colour);
      if (symbol === 1)
        for (const x of [-.22, 0, .22]) cyl(slot, x, .56, 0, .095, .095, .025, colours.navy, 12);
      if (symbol === 2)
        for (const x of [-.16, .16]) box(slot, x, .57, 0, .13, .055, .38, colours.cream);
    }
    plate(machine, i + 1, (i - 2) * .91, .30, -.60, .22, colours.tealDark);
    if (bench.tested && i === r.failed)
      box(machine, (i - 2) * .91, .32, .59, .68, .09, .08, colours.red);
  }
  const window = group(scene, 3.28, 0.12, -0.37);
  box(window, 0, 0.7, -.2, 1.2, 1.3, 0.16, colours.silver);
  box(window, 0, .73, -.08, 1.01, .99, .04, 0x4b626f);
  const fan = group(window, 0, .76, .04);
  cyl(fan, 0, 0, 0, .11, .11, .12, colours.silver, 16).rotation.x = Math.PI / 2;
  for (let i = 0; i < 5; i++) {
    const blade = group(fan);
    blade.rotation.z = i * Math.PI * 2 / 5;
    const mesh = box(blade, 0, .23, 0, .18, .31, .065, colours.cream);
    mesh.rotation.z = .35;
  }
  for (const side of [-1, 1]) box(window, side * .58, .72, .1, .12, 1.3, .45, colours.metal);
  box(window, 0, 1.33, .1, 1.2, .12, .45, colours.metal);
  box(window, 0, .13, .1, 1.2, .14, .45, colours.metal);
  const fog = box(
    window,
    0,
    0.74,
    0.25,
    0.99,
    0.96,
    0.06,
    bench.complete ? 0x9cddd8 : 0x7d8d9d,
    bench.complete ? 0x327779 : 0,
    bench.complete ? .25 : .94,
  );
  for (const side of [-1, 1]) box(window, side * .4, .74, .30, .035, .91, .027, colours.cream);
  line(scene, new T.Vector3(2.5, .53, -.32), new T.Vector3(3.28, .53, -.57), .15, colours.metal);
  const air = ball(scene, 2.63, .57, -.40, .095, colours.teal, 12);
  air.material.emissive.setHex(colours.teal);
  air.visible = bench.complete;
  if (bench.tested && !bench.complete) {
    // In front of the window housing, over the rail, where nothing hides it.
    filterSupport(window, -0.08, 1.09, 1.3, 0.5, -0.12, 0.07);
    filterSign(window, 'Misted', -0.08, 0.11, 1.09, 1.5);
  }
  // The carriage keeps facing the window: it drives out, waits, then reverses home.
  const home = -3.35, station = 3.35, railZ = .79;
  const { root: carriage, wheels } = expeditionRover(scene, home, railZ, .52, bench.complete);
  // At this scale the rig's contact lift holds the treads .064 above its root; rail tops are at .183.
  carriage.position.y = .119;
  carriage.rotation.y = Math.PI / 2;
  const drive = (x: number) => {
    carriage.position.x = x;
    for (const wheel of wheels) wheel.rotation.x = (x - home) / (.29 * carriage.scale.x);
  };
  track(scene, [-3.95, railZ], [3.95, railZ], colours.track, .72, .147);
  for (const side of [-1, 1])
    box(scene, 0, .17, railZ + side * .34, 7.9, .026, .039, colours.gold);
  const rack = group(scene, 0, 0.12, 2);
  box(rack, 0, 0.12, 0.34, 7.63, 0.23, 2.1, colours.dark);
  for (let i = 0; i < 5; i++) {
    const symbol = r.actual[i]!;
    const slot = cartridge(rack, (i - 2) * 1.48, 0, symbol, 0.24);
    filterSign(slot, symbolNames[symbol]!, 0, 0.04, 0.95, 1.4);
    if (bench.tested && !bench.complete && i === r.failed)
      box(slot, 0, 0.36, -0.48, 1.2, 0.09, 0.12, colours.red);
    if (!bench.complete && !bench.direct)
      actions.push(
        action(
          `MO11-slot-${i + 1}`,
          `Hour ${i + 1}: ${symbolNames[symbol]}. Clip on ${symbolNames[(symbol + 1) % 3]} cartridge`,
          () =>
            bench.edit({ ['slot' + i]: (symbol + 1) % 3 }, 'cartridges'),
          slot,
          false,
          false,
          symbol > 0,
        ),
      );
  }
  if (!bench.direct && !bench.complete) {
    filterSupport(scene, 0, 3.95, 8.4, 0.6, 0, 0.16);
    filterSign(scene, 'Tap a slot: Empty → Dust → Dry ↻', 0, 0.2, 3.95, 8.6);
  }
  if (bench.direct && !bench.complete) {
    // The alternate controller programs the repeat at a chosen phase.
    // No phase is selected for the child and each produces a different run.
    // One wide row per phase, its five tiles in the same left-to-right order as the slots.
    const controller = group(scene, 0, .14, 0);
    box(controller, 0, .12, 5.35, 9, .24, 3.85, colours.navy);
    for (let phase = 0; phase < r.repeat.length; phase++) {
      const symbols = r.actual.map((_, i) => r.repeat[(phase + i) % r.repeat.length]!);
      const selected = symbols.every((symbol, i) => symbol === r.actual[i]);
      const key = group(controller, 0, .28, 4.1 + phase * 1.25);
      box(key, 0, .06, 0, 8.8, .11, 1.15, selected ? colours.gold : colours.metal);
      filterSign(key, 'Start ' + (phase + 1), -3.45, .16, 0, 1.7);
      symbols.forEach((symbol, i) => {
        const tile = group(key, -1.8 + i * 1.35, 0, 0);
        tile.userData.symbol = symbol;
        box(tile, 0, .16, 0, 1.15, .09, .95, symbol === 1 ? colours.orange : colours.teal);
        filterMarks(tile, symbol, .22);
      });
      const plan = Object.fromEntries(symbols.map((symbol,i) => ['slot' + i, symbol]));
      actions.push(action('MO11-phase-' + (phase + 1), 'Begin the repeat at position ' + (phase + 1) + ': ' + symbols.map((n) => symbolNames[n]).join(', '),
        () => bench.edit(plan, 'cyclic sequence phase'), key, false, false, selected));
    }
  }
  if (bench.complete) {
    actions.push(
      action(
        'MO11-view-carriage',
        'Run the clear-window viewing carriage',
        () => bench.play(1),
        carriage,
        true,
      ),
    );
    actions.push(
      action('MO11-spare-repeat', 'Compose a repeat on the spare drum', () => bench.play(2), drum, true),
    );
    if (bench.use === 2) {
      const spare = group(scene, 0, 0.14, 4.1);
      for (let i = 0; i < 3; i++) cartridge(spare, (i - 1) * 1.43, 0, r.repeat[(i + bench.plays) % 3]!);
    }
  }
  return {
    scene,
    actions,
    focus: bench.direct ? [0, 1.3, 10.4, 12.1] : [0, -0.05, 10.4, 9.4],
    message: bench.complete
      ? 'The service pattern keeps the window clear. Run the carriage or design a spare repeat.'
      : `Continue ${r.repeat.map((n) => symbolNames[n]!.toLowerCase()).join('–')} after position ${r.previous + 1}. ${bench.direct ? 'Tap the row that comes next.' : 'Tap a slot: Empty → Dust → Dry.'}`,
    animate(t) {
      if (bench.tested || bench.complete) {
        const turns = bench.complete ? 5 : Math.max(0, r.failed);
        const at = Math.min(t, turns * .72);
        drum.rotation.x = at * Math.PI / (.72 * 3);
        if (bench.complete) {
          fan.rotation.z = t * 3.2;
          fog.material.opacity = T.MathUtils.lerp(.94, .25, ease(t / (turns * .72)));
          air.visible = t > 0.4;
          air.position.x = T.MathUtils.lerp(2.51, 3.02, (t * 1.1) % 1);
        } else if (r.failed >= 0) {
          fan.rotation.z = at * 3.2;
          fog.material.opacity = .94;
        }
      }
      if (bench.complete && bench.use === 1) {
        // 2.2 s out, 0.8 s at the window, 2.2 s back, then rest at home.
        drive(T.MathUtils.lerp(home, station, ease(t / 2.2) - ease((t - 3) / 2.2)));
      }
      if (bench.complete && bench.use === 2) drum.rotation.x = t * 2.6;
    },
  };
}

// Short names, so the painted letters are not squeezed on a phone.
const cardNames = ['Loan crater', 'Ridge field', 'Crater field', 'Flat field', 'Earth roof'];
const demands = [1, 1, 2];
function lampInitial(round: number, level: number): Plan {
  const earth = (round + level - 1) % 2 === 1;
  return { panels: 0, bank: 0, cardSite: earth ? 4 : 0, yield1: earth ? 2 : 1, yield2: 2 };
}
function lampRun(yields: number[], panels: number, connected: boolean) {
  let charge = 0;
  let failed = -1;
  const hours: { made: number; before: number; after: number; lit: number; spill: number }[] = [];
  for (let i = 0; i < demands.length; i++) {
    const made = panels * yields[i]!,
      need = demands[i]!,
      before = charge;
    const lit = Math.min(need, made + (connected ? charge : 0));
    const spare = made - lit;
    if (connected) charge = Math.max(0, Math.min(6, charge + spare));
    const spill = Math.max(0, spare + (connected ? before - 6 : 0));
    hours.push({ made, before, after: charge, lit, spill });
    if (lit < need && failed < 0) failed = i;
    if (failed >= 0) break;
  }
  return { failed, hours, charge, ok: failed < 0 };
}
function lampResult(plan: Plan, round: number, level: number) {
  const base = lampInitial(round, level);
  const cardSite = value(plan.cardSite, 4, base.cardSite!);
  const y1 = value(plan.yield1, 4, base.yield1!),
    y2 = value(plan.yield2, 4, base.yield2!);
  const actualValid =
    Number.isSafeInteger(plan.yield1) &&
    Number.isSafeInteger(plan.yield2) &&
    plan.yield1 === y1 &&
    plan.yield2 === y2;
  const yields = [y1, y2, 0];
  const panels = value(plan.panels, 3);
  const connected = plan.bank === 1;
  const run = lampRun(yields, panels, connected);
  const minimum = [1, 2, 3].find((n) => lampRun(yields, n, true).ok);
  const energy = actualValid && connected && run.ok;
  const groups = actualValid && minimum !== undefined && panels === minimum;
  return { cardSite, yields, panels, connected, run, minimum, energy, groups, ok: energy && groups };
}
function lampCheck(plan: Plan, round: number, level: number) {
  const r = lampResult(plan, round, level);
  return {
    ok: r.ok,
    skills: { energy: r.energy, groups: r.groups },
    feedback: r.ok
      ? `Both lamps work through the dark hour. The bank finishes with ${r.run.charge} stored energy units.`
      : r.minimum === undefined
        ? 'This card cannot sustain every lamp hour. Use the loan card.'
        : r.panels === 0
          ? 'No panels yet, so no power is made.'
          : !r.connected
            ? 'The bank lead is loose, so spare power is lost.'
            : r.run.failed >= 0
              ? `At hour ${r.run.failed + 1}, lamps are short ${lampShort(r)}.`
              : r.panels > r.minimum
                ? 'Both lamps work, but try fewer panels.'
                : 'Check the field card readings.',
  };
}
function lampShort(r: ReturnType<typeof lampResult>) {
  return demands[r.run.failed]! - r.run.hours[r.run.failed]!.lit;
}
// Speaks to the balance on the bench. Results are only discussed after a test.
function lampHint({ plan, round, level, tested, requested, complete }: Bench) {
  const r = lampResult(plan, round, level);
  if (complete) return 'The annex is lit.';
  if (r.minimum === undefined) return 'Tap Loan card for a new sky.';
  if (r.panels === 0)
    return requested
      ? 'Each shows what a panel can make. Add a panel, then check Made.'
      : 'Check the Each signs. How could you make power?';
  if (!r.connected)
    return requested
      ? 'Clip in the bank lead. The bank saves spare power for night.'
      : 'How could the bank help in the Dark?';
  if (!tested)
    return requested
      ? 'Lamps use Made first. The bank saves the rest for night. Test each hour.'
      : 'Test to see what is saved for night.';
  const i = r.run.failed;
  if (i >= 0) {
    const h = r.run.hours[i]!;
    // With a card that can be solved, only the Dark hour can run short.
    return requested
      ? `Dark needs ${demands[i]} but has ${h.made + h.before}. Day spare fills the bank. How could you save more?`
      : `Need ${demands[i]}. Made ${h.made}, saved ${h.before}. What could change earlier?`;
  }
  if (r.panels > r.minimum)
    return requested
      ? 'Keep the bank linked. Take a panel off, then test every hour again.'
      : `${r.run.charge} saved at the end. Is every panel needed?`;
  return 'Every lamp hour is covered.';
}
// The workshop puts this before a requested clue, so it must not repeat the task.
function lampLead(r: ReturnType<typeof lampResult>) {
  if (r.minimum === undefined) return 'New card needed.';
  if (r.panels === 0) return 'Check Made.';
  if (!r.connected) return 'Check the bank.';
  if (r.run.failed === 2) return 'Check the Dark hour.';
  if (r.panels > r.minimum) return 'Check saved power.';
  return 'Check each hour.';
}
// After an edit the result is untested, so this reads only what is on the bench.
function editedLead(r: ReturnType<typeof lampResult>, direct: boolean) {
  if (r.minimum === undefined) return 'New card needed.';
  return direct ? 'Keys show hour 1, 2.' : 'Check your setup.';
}
function lampFrame(bench: Bench): PlaceFrame {
  const r = lampResult(bench.plan, bench.round, bench.level);
  const scene = lunarSite(
    r.cardSite === 4 ? 'Lamp trial with Earth roof readings' : 'Second lunar greenhouse night circuit',
  );
  const actions: Action[] = [];
  const panelRail = group(scene, -2.57, 0.14, -1.68);
  box(panelRail, 0, 0.12, 0, 3.92, 0.24, 1.86, colours.silver);
  const indicators: ReturnType<typeof box>[] = [];
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 1.27;
    const slot = group(panelRail, x, 0.26, 0);
    box(slot, 0, 0.09, 0, 1.2, 0.18, 1.7, i < r.panels ? colours.tealDark : colours.metal);
    for (const side of [-1, 1])
      box(slot, side * .56, .25, -.12, .08, .19, 1.26, colours.cream);
    if (i < r.panels) solarPanel(slot, 0, -0.12, true, 0.69);
    else {
      // A raised plus marks a socket that can still take a panel.
      cyl(slot, 0, .24, -.2, .42, .46, .12, colours.navy, 20);
      box(slot, 0, .34, -.2, .58, .08, .16, colours.gold);
      box(slot, 0, .34, -.2, .16, .08, .58, colours.gold);
    }
    indicators.push(box(slot, 0, .35, .27, .31, .07, .11, colours.dark));
    plaque(slot, String(i + 1), 0, 0.2, 0.73, 1.08, undefined, .72);
    if (!bench.complete && !bench.direct)
      actions.push(
        action(
          `MO12-panel-${i + 1}`,
          `${i < r.panels ? 'Lift panels back to' : 'Fit panels up to'} ${i < r.panels ? i : i + 1}`,
          () =>
            bench.edit({ panels: i < r.panels ? i : i + 1 }, 'solar sockets'),
          slot,
          false,
          false,
          i < r.panels,
        ),
      );
  }
  const cable = group(scene, -0.2, 0.12, -0.68);
  box(cable, 0, 0.12, 0, .94, .24, .86, colours.silver);
  box(cable, -.25, .39, 0, .35, .30, .48, colours.tealDark);
  // The bank lead actually closes the gap between its plug and socket.
  const plugX = r.connected ? .10 : .38;
  const plugZ = r.connected ? 0 : -.17;
  const plug = group(cable, plugX, .39, plugZ);
  box(plug, 0, 0, 0, .32, .27, .42, colours.teal);
  for (const side of [-1, 1]) {
    box(plug, -.21, .015, side * .12, .18, .075, .065, colours.gold);
    box(cable, -.065, .41, side * .12, .065, .11, .11, colours.dark);
  }
  if (!bench.complete) {
    // A colour pad, teal or red. The words are on the large pin, and taps here still land on the lead.
    box(cable, 0, 0.25, 0.63, 1.15, 0.08, .56, r.connected ? colours.teal : colours.red);
    // A backboard behind the plug, so taps just above it still land on the lead.
    box(cable, 0, .36, -.5, .98, .72, .08, colours.silver);
  }
  if (!bench.complete)
    actions.push(
      action(
        'MO12-bank',
        r.connected ? 'Bank linked. Unplug?' : 'Bank loose. Clip in',
        () => bench.edit({ bank: r.connected ? 0 : 1 }, bench.direct ? 'connection' : 'cable lead'),
        cable,
        true,
        false,
        r.connected,
      ),
    );
  const active = bench.tested || bench.complete;
  const stored = active ? r.run.charge : 0;
  const bank = chargeCells(scene, 1.8, -2.2, stored);
  box(bank.bank, 0, .59, .35, 3.1, .18, .22, colours.silver);
  const panelOutlet = new T.Vector3(-2.57, .35, -.76);
  const junction = new T.Vector3(-.45, .51, -.68);
  const bankInlet = new T.Vector3(1.8, .43, -1.84);
  const bankLead = new T.Vector3(-.2 + plugX + .14, .51, -.68 + plugZ);
  const annexInlet = new T.Vector3(.66, .37, -.35);
  line(scene, panelOutlet, junction, .084, colours.navy);
  // The bank lead belongs to the cable, so tapping anywhere along it works.
  line(cable, bankLead.clone().sub(cable.position), bankInlet.clone().sub(cable.position), .084, colours.tealDark);
  // An independent supply branch feeds the lamps even with the bank loose.
  line(scene, junction, annexInlet, .066, colours.navy);
  const panelPulse = ball(scene, panelOutlet.x, panelOutlet.y, panelOutlet.z, .11, colours.gold, 12);
  const bankPulse = ball(scene, bankLead.x, bankLead.y, bankLead.z, .11, colours.gold, 12);
  const directPulse = ball(scene, junction.x, junction.y, junction.z, .10, colours.gold, 12);
  for (const pulse of [panelPulse, bankPulse, directPulse]) {
    pulse.material.emissive.setHex(colours.gold);
    pulse.visible = false;
  }
  // Two crop rows leave the front half of the annex open as Scout's aisle.
  const benchCrop = greenhouse(scene, 2.1, -0.27, Array(10).fill('lettuce'), 0.71, bench.complete, true);
  // A level apron carries Scout out of the far door, past the raised deck's edge.
  box(scene, 4.12, .109, .25, .9, .05, 1, colours.silver);
  const lamps: ReturnType<typeof ball>[] = [];
  const pools: ReturnType<typeof box>[] = [];
  for (let i = 0; i < 2; i++) {
    const x = 1.35 + i * 1.37;
    const pole = group(scene, x, 0.12, -0.25);
    cyl(pole, 0, 0.63, 0, .07, .075, 1.26, colours.metal);
    line(pole, new T.Vector3(0, 1.23, 0), new T.Vector3(0, 1.38, -.37), .06, colours.metal);
    const lamp = ball(pole, 0, 1.35, -.37, .24, colours.navy, 16);
    lamp.scale.y = .63;
    lamps.push(lamp);
    cyl(pole, 0, 1.51, -.37, .28, .31, .13, colours.silver);
    const pool = box(pole, 0, .22, -.35, 1.2, .02, 1.22, 0xffd58b, 0xb68b39, .28);
    pools.push(pool);
  }
  function light(n: number) {
    lamps.forEach((lamp, i) => {
      lamp.material.color.setHex(i < n ? colours.gold : colours.dark);
      lamp.material.emissive.setHex(i < n ? colours.gold : 0);
      pools[i]!.visible = i < n;
    });
  }
  light(active ? (r.run.hours.at(-1)?.lit ?? 0) : 0);
  line(
    scene,
    new T.Vector3(1.8, 0.36, -1.84),
    new T.Vector3(2.1, 0.2, -0.62),
    0.08,
    r.connected ? colours.tealDark : colours.metal,
  );
  const lampPulse = ball(scene, 1.8, .36, -1.84, .10, colours.gold, 12);
  lampPulse.material.emissive.setHex(colours.gold);
  lampPulse.visible = false;
  const out = new T.Vector3(1.8, .36, -1.84);
  const lightsInlet = new T.Vector3(2.1, .20, -.62);
  // Completed benches sit further forward, leaving the cart a lane below Scout on screen.
  const card = group(scene, 0, 0.12, bench.complete ? 4.38 : 2.2);
  // Once complete, the card title moves to the front, off Scout's approach.
  plaque(card, cardNames[r.cardSite]!, bench.complete ? -1.7 : -1.58, 0.29, bench.complete ? 4.52 : -1.42, bench.complete ? 3.4 : 3.16, bench.complete ? 560 : 515, bench.direct && !bench.complete ? .86 : .8);
  // The unfinished strips sit a little lower, clear of the card name.
  const stripZ = bench.complete ? 0 : .4;
  const hourMarkers: ReturnType<typeof box>[] = [];
  // One block per energy unit in a single row, so hours compare by eye.
  const units = (parent: T.Group, name: string, count: number, z: number, colour: number) =>
    Array.from({ length: count }, (_, n) => {
      // A single row, closing up when there are many.
      const step = Math.min(.3, 2.4 / count);
      const unit = box(parent, (n - (count - 1) / 2) * step, .35, z, step * .8, .18, .2, colour);
      unit.name = name;
      return unit;
    });
  const results: T.Group[] = [];
  const needs: ReturnType<typeof box>[][] = [];
  for (let i = 0; i < 3; i++) {
    const strip = group(card, (i - 1) * 2.78, 0, stripZ);
    strip.name = 'mo12-hour-' + (i + 1);
    box(strip, 0, 0.13, 1.39, 2.68, 0.26, 5.42, i === 2 ? 0x59607d : 0xa8aec2);
    // The hour marker frames the sides of the heading.
    hourMarkers.push(box(strip, 0, .28, -.9, 2.66, .075, .82, colours.metal));
    const made = r.panels * r.yields[i]!;
    plaque(strip, i === 2 ? 'Dark' : 'Hour ' + (i + 1), 0, 0.32, -.9, 2.42, 320, .84);
    plaque(strip, 'Each ' + r.yields[i], 0, 0.31, -.08, 2.5, 320, .8);
    plaque(strip, 'Made ' + made, 0, 0.31, .81, 2.5, 320, .95);
    units(strip, 'mo12-made', made, 1.42, colours.gold);
    plaque(strip, 'Need ' + demands[i], 0, 0.31, 2.03, 2.5, 320, .95);
    needs.push(units(strip, 'mo12-need', demands[i]!, 2.64, colours.cream));
    const result = group(strip, 0, 0, 0);
    result.visible = false;
    results.push(result);
    if (!active) continue;
    const h = r.run.hours[i];
    if (!h) {
      plaque(result, 'Waiting', 0, 0.31, 3.27, 2.5, 320, .95);
      continue;
    }
    const short = demands[i]! - h.lit;
    const state = group(result, 0, 0, 3.27);
    if (short || h.spill) {
      state.name = short ? 'mo12-short' : 'mo12-spill';
      box(state, 0, .29, 0, 2.66, .08, .99, short ? colours.red : amber);
    }
    plaque(state, short ? 'Short ' + short : h.spill ? 'Spill ' + h.spill : 'Store ' + h.after, 0, 0.34, 0, 2.38, 320, .95);
    units(result, 'mo12-stored', h.after, 3.9, colours.teal);
  }
  // Shows the outcome of every hour up to the one being tested.
  function reveal(index: number) {
    const last = r.run.hours.length - 1;
    results.forEach((result, i) => {
      result.visible = active && (i <= index || index >= last);
      const h = r.run.hours[i];
      needs[i]!.forEach((unit, n) =>
        unit.material.color.setHex(!result.visible || !h ? colours.cream : n < h.lit ? colours.gold : colours.red),
      );
    });
  }
  reveal(2);
  if (bench.direct && !bench.complete) {
    const ledger = group(scene, 0, .14, 7.85);
    box(ledger, 0, .10, 0, 8.08, .20, 1.85, colours.navy);
    for (let panels = 0; panels <= 3; panels++) {
      const key = group(ledger, (panels - 1.5) * 1.98, .21, 0);
      box(key, 0, .05, 0, 1.88, .12, 1.72, panels === r.panels ? colours.teal : colours.metal);
      const made = r.yields.slice(0, 2).map((n) => n * panels);
      plaque(key, panels === 1 ? '1 panel' : panels + ' panels', 0, .13, -.42, 1.8, 300, .82);
      plaque(key, made.join(' / '), 0, .13, .42, 1.8, 300, .82);
      actions.push(action('MO12-supply-' + panels, 'Plan ' + made[0] + ' units then ' + made[1] + ' units from ' + panels + ' panels',
        () => bench.edit({ panels }, 'solar production comparison'), key, false, false, r.panels === panels));
    }
  }
  if (!bench.complete && r.minimum === undefined) {
    // Behind the card name, between Scout and the bank lead, clear of the hour strips.
    const loan = group(scene, -2.05, 0.14, -.1);
    box(loan, 0, 0.13, 0, 2.3, 0.25, .9, colours.tealDark);
    plaque(loan, 'Loan card', 0, 0.29, 0, 2.18, 430, .8);
    actions.push(
      action(
        'MO12-loan-card',
        'Use the labelled loan crater card',
        () => bench.edit({ cardSite: 0, yield1: 1, yield2: 2 }, 'loan card'),
        loan,
        true,
      ),
    );
  }
  const aisleZ = .25, deckTop = .133;
  const scout = scoutBot(scene, -3.7, aisleZ, colours.teal);
  scout.dock.scale.setScalar(.68);
  scout.dock.rotation.y = Math.PI / 2;
  let plantCart: T.Group | undefined;
  // Free play flags. scout 1 is parked right. cart 1 is moved left, 0 is back, absent is unused.
  // Saves without flags take their positions from the last use.
  const flag = (n: number | undefined) => (n === 0 || n === 1 ? n : undefined);
  const scoutSide = flag(bench.supplies?.scout) ?? (bench.use === 1 ? 1 : 0);
  const cartSide = flag(bench.supplies?.cart) ?? (bench.use === 2 ? 1 : undefined);
  // Scout's x and the matching wheel travel share one path, so reversing unwinds the wheels.
  const driveTo = (travel: number) => {
    scout.dock.position.x = -3.7 + travel;
    scout.roll(travel);
  };
  const cartX = (side: number) => (side ? 1.2 : 2.9);
  if (bench.complete) {
    const cartFlag: Record<string, number> = cartSide === undefined ? {} : { cart: cartSide };
    actions.push(action('MO12-drive-scout', 'Drive Scout', () => bench.play(1, { ...cartFlag, scout: 1 - scoutSide }), scout.dock));
    actions.push(action('MO12-move-pots', 'Move pots', () => bench.play(2, { scout: scoutSide, cart: cartSide === 1 ? 0 : 1 }), benchCrop));
    if (cartSide !== undefined) {
      plantCart = group(scene, cartX(cartSide), .14, 2.25);
      plantCart.name = 'mo12-cart';
      box(plantCart, 0, .23, 0, 1.64, .18, .72, colours.tealDark);
      for (const x of [-.53, .53])
        for (const z of [-.30, .30]) {
          const wheel = cyl(plantCart, x, .12, z, .12, .12, .1, colours.navy, 16);
          wheel.rotation.x = Math.PI / 2;
        }
      for (let i = 0; i < 3; i++) {
        const pot = group(plantCart, (i - 1) * .51, .32, 0);
        cyl(pot, 0, .13, 0, .24, .16, .26, 0xce9258, 16);
        cyl(pot, 0, .27, 0, .20, .20, .035, colours.soil, 16);
        const crop = seedling(pot, 'strawberry', .83);
        crop.position.y = .28;
      }
    }
    // The still pose matches the end of the last move, with or without animation.
    driveTo(scoutSide * 7.7);
    scout.head.rotation.y = scoutSide * Math.PI / 2;
  }
  scout.restOn(deckTop);
  if (bench.complete) {
    // Gold marks show what to tap, in place of leader pins across the scene.
    const halo = new T.Mesh(
      new T.TorusGeometry(.66 / .68, .055 / .68, 8, 40),
      new T.MeshBasicMaterial({ color: colours.gold }),
    );
    halo.name = 'mo12-tap';
    halo.rotation.x = Math.PI / 2;
    halo.position.y = (deckTop + .07 - scout.dock.position.y) / .68;
    // A slightly oval ring stays clear of the cart wheels while both share the bench.
    if (plantCart) halo.scale.x = .86;
    scout.dock.add(halo);
    // Gold trim along the wall tops outlines the crop house. It sits above the hour strips.
    const trim = (x: number, y: number, z: number, width: number, depth: number) => {
      const s = benchCrop.scale.x;
      const edge = box(benchCrop, (x - benchCrop.position.x) / s, y / s, (z - benchCrop.position.z) / s,
        width / s, .09 / s, depth / s, colours.gold, colours.gold);
      edge.name = 'mo12-tap';
    };
    trim(2.1, .42, 1.01, 2.94, .11);
    trim(2.1, 1.135, -1.425, 2.94, .11);
    for (const x of [.665, 3.535]) trim(x, 1.025, -.8, .11, 1.27);
  }
  let began: number | undefined;
  return {
    scene,
    actions,
    focus: bench.complete ? [0, 1.95, 9.05, 10.3] : bench.direct ? [0, 2.5, 9.3, 11.4] : [0, 1.65, 9.05, 9.7],
    // Keep the bench still on phones when feedback, help or Scout changes the caption.
    stableRows: true,
    message: bench.complete
      ? `Tap Scout, the white robot in the ring, to drive ${scoutSide ? 'left' : 'right'}. Tap the greenhouse to move pots${cartSide === 1 ? ' back' : ''}.`
      : bench.helped || bench.requested
      ? bench.tested ? lampLead(r) : editedLead(r, bench.direct)
      : `Each is one panel’s power. Made is the total power. The bank saves spare for night. Use the fewest panels.${bench.direct ? ' Key numbers are for hour 1 and hour 2.' : ''}`,
    animate(t) {
      began ??= t;
      const elapsed = t - began;
      if (active && !bench.plays && r.run.hours.length) {
        const index = Math.min(r.run.hours.length - 1, Math.floor(elapsed / 1.25));
        const state = r.run.hours[index]!;
        reveal(index);
        const transfer = ease((elapsed - index * 1.25) / 1.25);
        bank.fill(Math.round(T.MathUtils.lerp(state.before, state.after, transfer)));
        light(state.lit);
        const phase = (elapsed * 1.7) % 1;
        const running = elapsed < r.run.hours.length * 1.25;
        hourMarkers.forEach((marker, i) => marker.material.color.setHex(i === index ? colours.gold : colours.metal));
        indicators.forEach((marker, i) => {
          const sunny = i < r.panels && state.made > 0;
          marker.material.color.setHex(sunny ? colours.gold : colours.dark);
          marker.material.emissive.setHex(sunny ? colours.gold : 0);
        });
        panelPulse.visible = running && state.made > 0;
        panelPulse.position.lerpVectors(panelOutlet, junction, phase);
        directPulse.visible = running && state.made > 0 && state.lit > 0;
        directPulse.position.lerpVectors(junction, annexInlet, phase);
        bankPulse.visible = running && r.connected && state.after > state.before;
        bankPulse.position.lerpVectors(bankLead, bankInlet, phase);
        lampPulse.visible = running && state.after < state.before;
        lampPulse.position.lerpVectors(out, lightsInlet, phase);
      }
      if (bench.complete && bench.use === 1) {
        const move = ease(elapsed / 3.6);
        driveTo(7.7 * (scoutSide ? move : 1 - move));
        scout.restOn(deckTop);
        // Turn the head at arrival going right. Face forward again before backing left.
        const turn = scoutSide ? ease((elapsed - 3.6) / .5) : 1 - ease(elapsed / .5);
        scout.head.rotation.y = Math.PI * turn / 2;
      }
      if (plantCart && bench.use === 2)
        plantCart.position.x = T.MathUtils.lerp(cartX(1 - cartSide!), cartX(cartSide!), ease(elapsed / 1.3));
    },
  };
}

export const lunar: Record<string, Brief> = {
  MO07: {
    title: 'Drop a beacon beside the ridge',
    skill: 'direction',
    initial(round, level) {
      const { start } = beaconProblem(round, level);
      return { col: start[0], row: start[1], ...routePatch(0) };
    },
    check: beaconCheck,
    hint: () =>
      'Use the fixed compass at the side of the map. East is right and north is up, even when the rover is turned.',
    frame: beaconFrame,
  },
  MO08: {
    title: 'Bring the sample all the way back',
    skill: 'length',
    initial: () => ({ route: 0, out: 0, home: 0 }),
    check: sampleCheck,
    hint: (bench) => {
      const { charge } = sampleProblem(bench.round, bench.level);
      return `Each marked 10 m section takes one stored unit. Count the outward sections, then compare both return paths with the ${charge} available.`;
    },
    frame: sampleFrame,
  },
  MO09: {
    title: 'Scout the second greenhouse',
    skill: 'data',
    initial: () => ({ site: 0, observed: 0 }),
    check: surveyCheck,
    hint: (bench) => {
      const { need } = surveyProblem(bench.round, bench.level);
      return `Match each first reading with ${need[0]} and its second reading with ${need[1]}. Look at both hours together.`;
    },
    frame: surveyFrame,
  },
  MO10: {
    title: 'Share the day’s water',
    skill: 'sharing',
    initial: () => ({ reserve: 0, a: 0, b: 0, c: 0 }),
    check: shareCheck,
    hint: (bench) => {
      const p = shareProblem(bench.round, bench.level);
      return `Ten blocks make 1 litre. Set aside the test tube’s ${p.reserve} ml first, then share the other blocks fairly between the three trays.`;
    },
    frame: shareFrame,
  },
  MO11: {
    title: 'Change the filters in the right order',
    skill: 'pattern',
    initial: () => ({ slot0: 0, slot1: 0, slot2: 0, slot3: 0, slot4: 0 }),
    check: filterCheck,
    hint: (bench) => {
      const r = filterProblem(bench.round, bench.level);
      return `The last logged cartridge was number ${r.previous + 1} in the repeat. Start just after it, then wrap around the drum when you reach the end.`;
    },
    frame: filterFrame,
  },
  MO12: {
    title: 'Light the annex',
    skill: 'energy',
    initial: lampInitial,
    check: lampCheck,
    hint: lampHint,
    frame: lampFrame,
  },
};
