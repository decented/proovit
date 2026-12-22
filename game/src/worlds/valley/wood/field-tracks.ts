import * as T from 'three';
import type { Bench, Brief, Plan } from '../bay/glasshouse/types';
import type { Action, PlaceFrame } from '../contract';
import { animatedFox, potterFox, type WoodlandFox } from './fox';
import { box, cylinder, group, groundDisc, ring, sphere } from './scenery';
import {
  act,
  board,
  centred,
  compass,
  cord,
  ease,
  glade,
  hide,
  ink,
  integer,
  knob,
  log,
  paw,
  pick,
  tag,
  trailSoil,
} from './field-art';

const letters = 'ABCDEF';
interface TrackMap {
  rows: number;
  cols: number;
  start: number;
  target: number;
  required?: readonly number[];
  description?: string;
  shelter?: number;
  budget: number;
}
const routes: readonly (readonly TrackMap[])[] = [
  [
    {
      rows: 4,
      cols: 5,
      start: 16,
      target: 8,
      required: [11, 6, 7, 8],
      description: 'two north, then two east',
      budget: 4,
    },
    {
      rows: 4,
      cols: 5,
      start: 2,
      target: 13,
      required: [7, 12, 13],
      description: 'two south, then one east',
      budget: 3,
    },
    {
      rows: 4,
      cols: 5,
      start: 9,
      target: 12,
      required: [8, 7, 12],
      description: 'two west, then one south',
      budget: 3,
    },
  ],
  [
    {
      rows: 5,
      cols: 5,
      start: 21,
      target: 9,
      required: [16, 11, 6, 7, 8, 9],
      description: 'three north, then three east',
      budget: 6,
    },
    {
      rows: 5,
      cols: 5,
      start: 3,
      target: 16,
      required: [8, 13, 18, 17, 16],
      description: 'three south, then two west',
      budget: 5,
    },
    {
      rows: 5,
      cols: 5,
      start: 5,
      target: 18,
      required: [6, 7, 8, 13, 18],
      description: 'three east, then two south',
      budget: 5,
    },
  ],
  [
    {
      rows: 5,
      cols: 6,
      start: 24,
      target: 10,
      required: [18, 12, 6, 7, 8, 9, 10],
      description: 'three north, then four east',
      budget: 7,
    },
    {
      rows: 5,
      cols: 6,
      start: 5,
      target: 19,
      required: [11, 17, 23, 22, 21, 20, 19],
      description: 'three south, then four west',
      budget: 7,
    },
    {
      rows: 5,
      cols: 6,
      start: 25,
      target: 5,
      required: [26, 27, 28, 29, 23, 17, 11, 5],
      description: 'four east, then four north',
      budget: 8,
    },
  ],
];
const detours: readonly (readonly TrackMap[])[] = [
  [
    { rows: 4, cols: 5, start: 10, target: 14, shelter: 12, budget: 6 },
    { rows: 4, cols: 5, start: 5, target: 9, shelter: 7, budget: 6 },
    { rows: 4, cols: 5, start: 2, target: 17, shelter: 12, budget: 5 },
  ],
  [
    { rows: 5, cols: 5, start: 10, target: 14, shelter: 11, budget: 6 },
    { rows: 5, cols: 5, start: 22, target: 2, shelter: 12, budget: 6 },
    { rows: 5, cols: 5, start: 20, target: 14, shelter: 22, budget: 6 },
  ],
  [
    { rows: 5, cols: 6, start: 12, target: 17, shelter: 15, budget: 7 },
    { rows: 5, cols: 6, start: 2, target: 26, shelter: 14, budget: 6 },
    { rows: 5, cols: 6, start: 24, target: 5, shelter: 25, budget: 9 },
  ],
];
const getMap = (round: number, level: number, detour: boolean) =>
  pick(round, level, detour ? detours : routes);
const row = (v: number, m: TrackMap) => Math.floor(v / m.cols),
  col = (v: number, m: TrackMap) => v % m.cols;
const name = (v: number, m: TrackMap) => `${letters[col(v, m)]}${row(v, m) + 1}`;
const adjacent = (x: number, y: number, m: TrackMap) =>
  Math.abs(row(x, m) - row(y, m)) + Math.abs(col(x, m) - col(y, m)) === 1;
const inside = (v: number, m: TrackMap) => Number.isInteger(v) && v >= 0 && v < m.rows * m.cols;
const maxSteps = 12;
function route(p: Plan, m: TrackMap) {
  return [
    m.start,
    ...Array.from({ length: T.MathUtils.clamp(integer(p.n), 0, maxSteps) }, (_, i) =>
      integer(p[`p${i + 1}`], -1),
    ),
  ];
}
function initialRoute() {
  return { n: 0, ...Object.fromEntries(Array.from({ length: maxSteps }, (_, i) => [`p${i + 1}`, -1])) };
}
function directionBetween(a: number, b: number, m: TrackMap) {
  const dr = row(b, m) - row(a, m),
    dc = col(b, m) - col(a, m);
  return dr < 0 ? 'north' : dr > 0 ? 'south' : dc < 0 ? 'west' : 'east';
}
function routeCheck(p: Plan, r: number, l: number, detour: boolean) {
  const m = getMap(r, l, detour),
    points = route(p, m),
    valid =
      integer(p.n, -1) === points.length - 1 &&
      points.every((v, i) => inside(v, m) && (i === 0 || adjacent(points[i - 1]!, v, m)));
  const count = points.length - 1,
    last = points.at(-1)!;
  const hit = m.shelter !== undefined ? points.indexOf(m.shelter) : -1;
  const expected = m.required;
  const wrong = expected?.findIndex((v, i) => points[i + 1] !== v) ?? -1;
  const ok =
    valid &&
    hit < 0 &&
    count <= m.budget &&
    last === m.target &&
    (!expected || (wrong < 0 && count === expected.length));
  const feedback = ok
    ? `The path reaches ${name(m.target, m)} in ${count} steps. The fox has a clear route.`
    : !valid
      ? 'Use shared edges between neighbouring squares.'
      : hit >= 0
        ? `The route enters the shelter at ${name(m.shelter!, m)}. Turn before that stone.`
        : count > m.budget
          ? `Your path uses ${count} steps. Use at most ${m.budget}.`
          : expected && wrong >= 0
            ? `The chalk trail separates at step ${wrong + 1}. Look at the turn and count the gaps.`
            : `The path ends at ${name(last, m)}. Find ${name(m.target, m)}.`;
  return { ok, skills: { direction: ok }, feedback };
}
function patchPath(p: Plan, m: TrackMap, to: number, direct: boolean): Plan | undefined {
  const old = route(p, m),
    last = old.at(-1)!;
  if (last === to || !inside(last, m)) return;
  let added: number[] = [];
  if (!direct) {
    if (adjacent(last, to, m)) added = [to];
  } else if (row(last, m) === row(to, m) || col(last, m) === col(to, m)) {
    const dc = Math.sign(col(to, m) - col(last, m)),
      dr = Math.sign(row(to, m) - row(last, m));
    let v = last;
    while (v !== to) {
      v += dc + dr * m.cols;
      added.push(v);
      if (added.length > maxSteps) return;
    }
  }
  if (!added.length || old.length - 1 + added.length > maxSteps) return;
  return {
    n: old.length - 1 + added.length,
    ...Object.fromEntries(added.map((v, i) => [`p${old.length + i}`, v])),
  };
}
function trailPoint(v: number, m: TrackMap, step: number): [number, number] {
  return [centred(col(v, m), m.cols, step), centred(row(v, m), m.rows, step) - 0.48];
}
const soilHeight = .056;
const soilColours = ['#b99a73', '#b0916b', '#b49772', '#af936e', '#b99a77'];

// The fox listens and sniffs before a trip, slows to plant its paws at a
// corner, turns in place, then continues. Retain the final position as a
// useful still frame, and count reached stones for the visible tracks.
function foxWalk(fox: WoodlandFox, points: [number, number][], heading: number, boundUnit = 0) {
  let elapsed = .8, distance = 0;
  const legs = points.slice(1).map((b, i) => {
    const a = points[i]!, length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
    const turn = Math.atan2(Math.sin(yaw - heading), Math.cos(yaw - heading));
    const wait = Math.abs(turn) > .1 ? .36 : .09;
    const duration = Math.max(.48, .43 + length * .52);
    const leg = { a, b, yaw, from: heading, turn, length, start: elapsed, wait, duration, distance };
    elapsed += wait + duration;
    distance += length;
    heading = yaw;
    return leg;
  });
  return (seconds: number) => {
    const leg = legs.find((l) => seconds < l.start + l.wait + l.duration);
    if (!leg) {
      const end = points.at(-1)!;
      fox.root.position.set(end[0], soilHeight, end[1]);
      fox.root.rotation.y = heading;
      fox.pose(seconds, false, 0, .62 * Math.max(0, Math.sin((seconds - elapsed) * 1.1)));
      return points.length - 1;
    }
    const local = seconds - leg.start;
    const v = T.MathUtils.clamp((local - leg.wait) / leg.duration, 0, 1);
    const p = ease(v);
    const walking = v > 0 && v < 1;
    const turn = ease(local / leg.wait);
    const pivot = T.MathUtils.clamp(local / leg.wait, 0, 1);
    const turning = pivot > 0 && pivot < 1 && Math.abs(leg.turn) > .1;
    const jump = boundUnit > 0 && leg.length > boundUnit * 1.1 ? Math.sin(v * Math.PI) : 0;
    fox.root.position.set(T.MathUtils.lerp(leg.a[0], leg.b[0], p), soilHeight + jump * Math.min(.22, leg.length * .17), T.MathUtils.lerp(leg.a[1], leg.b[1], p));
    fox.root.rotation.y = leg.from + leg.turn * turn;
    const speed = turning ? .15 * Math.abs(leg.turn) * 6 * pivot * (1 - pivot) / leg.wait : leg.length / leg.duration * 6 * v * (1 - v);
    fox.pose(seconds, walking || turning, speed, local < 0 ? .62 * Math.sin(T.MathUtils.clamp(seconds / .8, 0, 1) * Math.PI) : 0, leg.distance + p * leg.length + (turning ? .15 * Math.abs(leg.turn) * turn : 0), jump, fox.root.position.y - soilHeight);
    return legs.indexOf(leg);
  };
}
function routeFrame(b: Bench, detour: boolean): PlaceFrame {
  const m = getMap(b.round, b.level, detour),
    path = route(b.plan, m),
    actions: Action[] = [],
    step = Math.min(1.02, 5.8 / m.cols),
    width = m.cols * step,
    depth = m.rows * step,
    scene = glade({ width, depth, z: -.48 });
  scene.name = detour ? 'Quiet shelter trail' : 'Muddy fox tracks';
  trailSoil(scene, width + .24, depth + .24, -.48);
  for (let r = 0; r < m.rows; r++)
    for (let c = 0; c < m.cols; c++) {
      const v = r * m.cols + c,
        [x, z] = trailPoint(v, m, step),
        cell = group(scene, x, 0, z);
      box(cell, v === m.shelter ? '#738e56' : soilColours[(c * 3 + r * 2) % soilColours.length]!, 0, .045, 0, step - .027, .022, step - .027);
      const visited = path.includes(v),
        start = v === m.start,
        target = v === m.target;
      if (visited && !start && !target) {
        const from = path[path.lastIndexOf(v) - 1];
        const print = paw(cell, 0, .085, 0, v === m.shelter ? ink.red : ink.chalk, .88);
        if (from !== undefined) print.rotation.y = Math.atan2(c - col(from, m), r - row(from, m)) + Math.PI;
      }
      if (start || target) {
        groundDisc(cell, start ? '#d4ac63' : '#688654', 0, 0, .31, .31, .066);
        ring(cell, start ? ink.cream : '#d7e3a1', 0, .087, 0, .27, .025);
        tag(cell, start ? 'S' : 'F', 0, .083, 0, .23, start ? ink.bark : ink.dark);
        // A pair of low gold or pale stones sets the destination apart by shape.
        if (target) {
          for (const side of [-1, 1]) sphere(cell, '#d6d9b7', side * .37, .105, -.25, .09, .055, .14);
        }
      }
      if (v === m.shelter) {
        const shelter = log(cell, 0, -.06, .77);
        shelter.rotation.y = .38;
        cylinder(shelter, '#453b2c', .50, .35, 0, .11, .11, .05, 16).rotation.z = Math.PI / 2;
        for (const x of [-.24, .24]) sphere(cell, ink.moss, x, .24, .23, .22, .18, .19);
        if (b.tested && visited) {
          for (const yaw of [-Math.PI / 4, Math.PI / 4]) box(cell, ink.red, 0, .52, 0, .54, .052, .065).rotation.y = yaw;
        }
      }
      if (!b.complete) {
        const patch = patchPath(b.plan, m, v, b.direct);
        actions.push(
          act(
            `wi${detour ? '03' : '01'}-cell-${v}`,
            `${name(v, m)}${v === m.shelter ? ', shelter' : ''}${visited ? ', marked' : ''}`,
            () => {
              if (patch) b.edit(patch, b.direct ? 'route waypoint' : 'paw path');
            },
            cell,
            false,
            !patch,
            visited,
          ),
        );
      }
    }
  for (let c = 0; c < m.cols; c++) {
    const [x, z] = trailPoint(c, m, step);
    tag(scene, letters[c]!, x, .08, z - step * .66, .26);
  }
  for (let r = 0; r < m.rows; r++) {
    const [x, z] = trailPoint(r * m.cols, m, step);
    tag(scene, r + 1, x - step * .68, .08, z, .26);
  }
  path.forEach((v, i) => {
    if (i === 0 || !inside(v, m) || !inside(path[i - 1]!, m)) return;
    const [ax, az] = trailPoint(path[i - 1]!, m, step),
      [bx, bz] = trailPoint(v, m, step);
    cord(scene, ink.chalk, ax, az, bx, bz, .071, .036);
  });
  const front = -.48 + depth / 2;
  compass(scene, -width * .43, front + .58);
  const animal = animatedFox(scene, 0, 0);
  animal.root.scale.setScalar(.88);
  const start = trailPoint(m.start, m, step);
  let travel = path.filter((v) => inside(v, m));
  if (b.tested && !b.complete) {
    if (detour && m.shelter !== undefined && travel.includes(m.shelter))
      travel = travel.slice(0, travel.indexOf(m.shelter));
    else if (!detour && m.required) travel = [m.start, ...m.required];
  }
  if (!b.tested && !b.complete) travel = [m.start];
  const hut = hide(scene, width / 2 + .27, front + .68, .58);
  const lamp = group(scene, -width * .14, .015, front + .55);
  cylinder(lamp, ink.bark, 0, 0.14, 0, 0.14, 0.17, 0.28, 12);
  cylinder(lamp, ink.gold, 0, 0.37, 0, 0.15, 0.15, 0.3, 12);
  box(lamp, ink.bark, 0, 0.55, 0, 0.36, 0.075, 0.35);
  ring(lamp, ink.bark, 0, .65, 0, .14, .021).rotation.x = 0;
  if (!b.complete) {
    actions.push(
      act(
        `wi${detour ? '03' : '01'}-erase`,
        'Rub out last step',
        () => b.edit({ n: path.length - 2, [`p${path.length - 1}`]: -1 }, 'rub out'),
        lamp,
        true,
        path.length <= 1,
      ),
    );
  } else {
    actions.push(
      act(
        `wi${detour ? '03' : '01'}-follow`,
        detour ? 'Watch fox on your route' : 'Follow the fox',
        () => b.play(1),
        animal.root,
        true,
      ),
    );
    actions.push(
      act(
        `wi${detour ? '03' : '01'}-other`,
        detour ? 'Move the hide to a turn' : 'Reverse with lantern',
        () => b.play(2),
        detour ? hut : lamp,
        true,
      ),
    );
    if (b.use === 2 && !detour) travel = [...travel].reverse();
    if (b.use === 2 && detour) {
      const p = travel[1 + ((Math.max(1, b.plays) - 1) % Math.max(1, travel.length - 2))] ?? m.start;
      const [x, z] = trailPoint(p, m, step);
      // Look across from the nearest edge instead of setting a building on a path square.
      const north = z < -.48;
      hut.position.set(x, 0, north ? -.48 - depth / 2 - .7 : front + 1.02);
    }
  }
  const points = travel.map((v) => trailPoint(v, m, step));
  const end = points.at(-1) ?? start;
  animal.root.position.set(end[0], soilHeight, end[1]);
  animal.root.rotation.y = -.35;
  const prints = points.slice(1).map(([x, z], i) => {
    const [fromX, fromZ] = points[i]!;
    const print = paw(scene, x + .16, .088, z - .14, b.complete ? '#6f513c' : '#476f83', .53);
    print.rotation.y = Math.atan2(x - fromX, z - fromZ) + Math.PI;
    return print;
  });
  const walk = foxWalk(animal, points, -.35);
  const arrived = b.complete ? ring(scene, '#f4dd88', end[0], .105, end[1], .34, .025) : undefined;
  if (b.complete && b.use === 2 && !detour) {
    lamp.position.set(end[0] + .4, soilHeight, end[1] + .4);
  }
  return {
    scene,
    actions,
    focus: [0, .05, width + 1.55, depth + 1.8],
    job: detour ? 'Quiet way round' : 'Where the prints end',
    message: b.complete
      ? b.use === 1
        ? 'The fox follows the path you saved.'
        : b.use === 2
          ? detour
            ? 'The hide overlooks your chosen turn.'
            : 'The lantern follows your route in reverse.'
          : 'The trail is ready. Follow it or change the way you watch.'
      : detour
        ? `From ${name(m.start, m)} to ${name(m.target, m)} in at most ${m.budget} steps. Keep out of ${name(m.shelter!, m)}. Tap ${b.direct ? 'straight waypoints' : 'neighbouring mud squares'}.`
        : `Start ${name(m.start, m)}. Trace ${m.description}. Tap ${b.direct ? 'the turn and endpoint' : 'one stone for each step'}.`,
    animate(t) {
      if (points.length > 1) {
        const reached = walk(t);
        prints.forEach((print, i) => { print.visible = i < reached; });
        if (arrived) arrived.visible = reached === points.length - 1;
        if (b.complete && b.use === 2 && !detour)
          lamp.position.set(animal.root.position.x + .42, soilHeight, animal.root.position.z + .37);
      } else {
        potterFox(animal, t, end[0], end[1], .09, -.35);
        animal.root.position.y = soilHeight;
      }
    },
  };
}

interface Stride {
  pattern: readonly number[];
}
const strides: readonly (readonly Stride[])[] = [
  [{ pattern: [1, 1, 2] }, { pattern: [2, 1, 1] }, { pattern: [1, 2, 1] }],
  [{ pattern: [2, 1, 2] }, { pattern: [1, 2, 2] }, { pattern: [2, 2, 1] }],
  [{ pattern: [1, 2, 3] }, { pattern: [2, 3, 1] }, { pattern: [3, 1, 2] }],
];
function stridePlaces(round: number, level: number) {
  const { pattern } = pick(round, level, strides);
  const out = [0];
  for (let i = 0; i < 6; i++) out.push(out.at(-1)! + pattern[i % pattern.length]!);
  return out;
}
function strideMarks(p: Plan, max: number) {
  return Array.from({ length: max + 1 }, (_, i) => i).filter((i) => p[`m${i}`] === 1);
}
function strideCheck(p: Plan, r: number, l: number) {
  const all = stridePlaces(r, l),
    target = all.slice(4),
    last = all[3]!,
    max = all[6]! + 1,
    marks = strideMarks(p, max),
    ok = marks.length === 3 && marks.every((v, i) => v === target[i]);
  return {
    ok,
    skills: { pattern: ok },
    feedback: ok
      ? `The next prints are at ${marks.join(', ')}. The cub repeats its short steps and bound.`
      : marks.length !== 3
        ? 'Stamp exactly three new prints.'
        : `The repeat breaks after ${last}. Rehearse the cub’s changing stride, then move a print.`,
  };
}
function strideFrame(b: Bench): PlaceFrame {
  const all = stridePlaces(b.round, b.level),
    last = all[3]!,
    max = all[6]! + 1,
    marks = strideMarks(b.plan, max),
    actions: Action[] = [],
    step = 6.13 / max,
    width = step * (max + 1),
    scene = glade({ width, depth: 1.74, z: -.35 });
  scene.name = 'Long mud strip and cub’s stride stamps';
  trailSoil(scene, width + .12, 1.74, -.35);
  const x = (n: number) => (n - max / 2) * step;
  const hasPrint = all.slice(0, 4);
  const rehearsal: T.Group[] = [];
  for (let i = 0; i <= max; i++) {
    const g = group(scene, x(i), 0, -.58);
    box(g, soilColours[i % soilColours.length]!, 0, .045, 0, step - .018, .022, .92);
    tag(g, i, 0, .08, .51, Math.min(.23, step * .47));
    if (hasPrint.includes(i)) paw(g, 0, .084, 0, ink.bark, Math.min(.92, step * 1.75)).rotation.y = -Math.PI / 2;
    if (marks.includes(i)) paw(g, 0, .086, 0, ink.chalk, Math.min(.92, step * 1.75)).rotation.y = -Math.PI / 2;
    if (b.tested && all.slice(4).includes(i)) {
      const print = paw(g, .055, .083, -.27, '#476f83', .52);
      print.rotation.y = -Math.PI / 2;
      rehearsal.push(print);
    }
    if (!b.complete && i > last)
      actions.push(
        act(
          `wi02-mark-${i}`,
          `${marks.includes(i) ? 'Rub out' : 'Stamp'} position ${i}`,
          () => b.edit({ [`m${i}`]: marks.includes(i) ? 0 : 1 }, b.direct ? 'direct position' : 'paw stamp'),
          g,
          false,
          !marks.includes(i) && marks.length >= 3,
          marks.includes(i),
        ),
      );
  }
  const animal = animatedFox(scene, x(last), -.58);
  animal.root.scale.setScalar(.83);
  animal.root.rotation.y = Math.PI / 2;
  const logs = [0, 1, 2].map((i) => log(scene, (i - 1) * 1.09, 1.96, .85));
  // A swinging clapper makes each footfall visible at its hollow log; the
  // logs themselves stay planted on the soil.
  const clappers = logs.map((g) => {
    box(g, '#836346', 0, .48, -.33, .08, .36, .08);
    const pivot = group(g, 0, .66, -.32);
    box(pivot, '#92684a', 0, 0, .18, .06, .065, .36);
    sphere(pivot, '#d6b483', 0, .012, .37, .09, .07, .085);
    pivot.rotation.x = -.75;
    return pivot;
  });
  const blank = board(scene, 0, 1.02, 2.5, .62, ink.warm);
  for (let i = 0; i < 6; i++) paw(blank, (i - 2.5) * 0.37, 0.23, 0, ink.bark, 0.55);
  if (b.complete) {
    actions.push(act('wi02-rhythm', 'Play footfalls on hollow logs', () => b.play(1), logs[1], true));
    actions.push(act('wi02-new', 'Watch a new stride trail', () => b.play(2), blank, true));
  }
  if (b.direct && !b.complete) {
    // Direct number tabs use the same selected positions as the physical stamps.
    for (const delta of [-1, 1]) {
      const g = knob(scene, delta * 1.93, 1.28, delta > 0);
      const current = integer(b.plan.cursor, last + 1);
      actions.push(
        act(
          `wi02-number-${delta > 0 ? 'more' : 'less'}`,
          `${delta > 0 ? '+' : '−'}1 tile (${current})`,
          () => b.edit({ cursor: current + delta }, 'direct number'),
          g,
          true,
          current + delta <= last || current + delta > max,
        ),
      );
    }
    const current = integer(b.plan.cursor, last + 1);
    const tab = tag(blank, current, 0, 0.26, 0, 0.32);
    actions.push(
      act(
        'wi02-place',
        'Place numbered stamp',
        () => b.edit({ [`m${current}`]: marks.includes(current) ? 0 : 1 }, 'direct number'),
        tab,
        true,
        !marks.includes(current) && marks.length >= 3,
      ),
    );
  }
  const original = b.complete && b.use === 2;
  const newPattern = b.plays % 2 ? [1, 2, 1] : [2, 1, 1];
  const travel = original
    ? [0, newPattern[0]!, newPattern[0]! + newPattern[1]!, newPattern.reduce((a, v) => a + v, 0)]
    : b.tested || b.complete
      ? all
      : [last];
  const secondZ = .24;
  const newPrints = original ? travel.map((pos) => {
    const print = paw(scene, x(pos), .065, secondZ, ink.blue, .66);
    print.rotation.y = -Math.PI / 2;
    return print;
  }) : [];
  const end = travel.at(-1)!;
  animal.root.position.set(x(end), soilHeight, original ? secondZ : -.58);
  const walk = foxWalk(animal, travel.map((pos) => [x(pos), original ? secondZ : -.58]), Math.PI / 2, step);
  const strikes = all.slice(1, 4).map((v) => v * .46);
  return {
    scene,
    actions,
    focus: [0, .12, width + .62, 3.65],
    job: 'Read the broken stride',
    message: b.complete
      ? b.use === 1
        ? 'Hear the short steps and the bound on the logs.'
        : b.use === 2
          ? 'The cub tries another stride along your mud strip.'
          : 'The stride repeats! Play it or watch a new one.'
      : `Prints start at ${all.slice(0, 4).join(', ')}. Stamp the next three positions.`,
    animate(t) {
      if (travel.length > 1) {
        const reached = walk(t);
        rehearsal.forEach((print, i) => { print.visible = original || reached >= i + 4; });
        newPrints.forEach((print, i) => { print.visible = i <= reached; });
      } else {
        potterFox(animal, t, x(last), -.58, .07, Math.PI / 2);
        animal.root.position.y = soilHeight;
      }
      if (b.complete && b.use === 1) {
        const cycle = t % (strikes.at(-1)! + .9);
        clappers.forEach((g, i) => {
          const time = cycle - strikes[i]!;
          const contact = time > -.19 && time < .24 ? Math.max(0, 1 - Math.abs(time) / (time < 0 ? .19 : .24)) : 0;
          g.rotation.x = -.75 + .83 * ease(contact);
        });
      }
    },
  };
}

export const trackBriefs: Record<string, Brief> = {
  WI01: {
    title: 'Where the prints end',
    skill: 'direction',
    initial: initialRoute,
    check: (p, r, l) => routeCheck(p, r, l, false),
    hint: () => 'The starting print is where you stand. One step crosses one gap to the next print.',
    frame: (b) => routeFrame(b, false),
  },
  WI02: {
    title: 'Read the broken stride',
    skill: 'pattern',
    initial: (r, l) => {
      const positions = stridePlaces(r, l);
      return {
        cursor: positions[3]! + 1,
        ...Object.fromEntries(Array.from({ length: positions[6]! + 2 }, (_, i) => ['m' + i, 0])),
      };
    },
    check: strideCheck,
    hint: () => 'Look at the gaps between the four old prints. Repeat that rhythm of short steps and bounds.',
    frame: strideFrame,
  },
  WI03: {
    title: 'Quiet way round',
    skill: 'direction',
    initial: initialRoute,
    check: (p, r, l) => routeCheck(p, r, l, true),
    hint: () => 'A shared edge is one step. Try turning before the shelter, and count each extra square.',
    frame: (b) => routeFrame(b, true),
  },
};
