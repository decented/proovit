import * as T from 'three';
import type { Bench, Brief, Plan } from '../valley/bay/glasshouse/types';
import type { Action, PlaceFrame } from '../valley/contract';
import { factoryRobot } from '@world/factoryRobot';
import { seedPot } from '../valley/bay/glasshouse/measure-art';
import {
  action,
  arrow,
  box,
  brass,
  centred,
  choose,
  cream,
  crateLift,
  cylinder,
  darkWood,
  deckLine,
  ease,
  gold,
  group,
  hall,
  int,
  knob,
  labelNum,
  metres,
  navy,
  panel,
  parcel,
  pip,
  plaque,
  red,
  rod,
  steel,
  teal,
  tile,
  warmRed,
  wood,
} from './automation-art';

const letters = 'ABCDEF';
interface Floor {
  cols: number;
  rows: number;
  start: number;
  heading: number;
  pick: number;
  drop: number;
}
const programs: readonly (readonly Floor[])[] = [
  [
    { cols: 5, rows: 3, start: 11, heading: 0, pick: 1, drop: 3 },
    { cols: 5, rows: 3, start: 3, heading: 2, pick: 13, drop: 11 },
    { cols: 5, rows: 3, start: 5, heading: 1, pick: 7, drop: 2 },
  ],
  [
    { cols: 5, rows: 4, start: 16, heading: 0, pick: 1, drop: 4 },
    { cols: 5, rows: 4, start: 2, heading: 2, pick: 12, drop: 10 },
    { cols: 5, rows: 4, start: 9, heading: 3, pick: 6, drop: 16 },
  ],
  [
    { cols: 6, rows: 4, start: 19, heading: 0, pick: 1, drop: 5 },
    { cols: 6, rows: 4, start: 4, heading: 2, pick: 22, drop: 18 },
    { cols: 6, rows: 4, start: 6, heading: 1, pick: 10, drop: 22 },
  ],
];
const program = (r: number, l: number) => choose(r, l, programs);
const commandNames = ['', 'Forward', 'Pick', 'Right', 'Left', 'Drop'];
const cmdLimit = 16;
function commands(p: Plan) {
  return Array.from({ length: T.MathUtils.clamp(int(p.n), 0, cmdLimit) }, (_, i) => int(p[`c${i}`]));
}
const col = (v: number, h: { cols: number }) => v % h.cols,
  row = (v: number, h: { cols: number }) => Math.floor(v / h.cols);
const cell = (v: number, h: { cols: number }) => `${letters[col(v, h)]}${row(v, h) + 1}`;
function point(v: number, h: { cols: number; rows: number }, step: number): [number, number] {
  return [centred(col(v, h), h.cols, step), centred(row(v, h), h.rows, step) - 0.85];
}
interface Step {
  at: number;
  heading: number;
  carry: boolean;
  delivered: boolean;
  command: number;
}
function simulate(p: Plan, h: Floor) {
  const tape = commands(p),
    states: Step[] = [{ at: h.start, heading: h.heading, carry: false, delivered: false, command: 0 }];
  let failure = '';
  for (const [i, cmd] of tape.entries()) {
    const old = states.at(-1)!,
      s = { ...old, command: cmd };
    if (cmd === 1) {
      const dx = [0, 1, 0, -1][s.heading]!,
        dz = [-1, 0, 1, 0][s.heading]!,
        c = col(s.at, h) + dx,
        r = row(s.at, h) + dz;
      if (c < 0 || c >= h.cols || r < 0 || r >= h.rows) {
        failure = `Step ${i + 1} would drive past the floor edge.`;
        break;
      }
      s.at = r * h.cols + c;
    } else if (cmd === 3) s.heading = (s.heading + 1) % 4;
    else if (cmd === 4) s.heading = (s.heading + 3) % 4;
    else if (cmd === 2) {
      if (s.at !== h.pick || s.carry || s.delivered) {
        failure = `Pick at step ${i + 1} finds no parcel.`;
        break;
      }
      s.carry = true;
    } else if (cmd === 5) {
      if (s.at !== h.drop || !s.carry) {
        failure = `Drop at step ${i + 1} needs the parcel at ${cell(h.drop, h)}.`;
        break;
      }
      s.carry = false;
      s.delivered = true;
    } else {
      failure = 'Choose a command tile.';
      break;
    }
    states.push(s);
  }
  const last = states.at(-1)!;
  return {
    states,
    ok: !failure && last.delivered && !last.carry,
    feedback:
      failure ||
      (!last.delivered
        ? `The robot stopped at ${cell(last.at, h)}. Collect the parcel and drop it at ${cell(h.drop, h)}.`
        : `Parcel delivered to ${cell(h.drop, h)}! The robot followed its own heading.`),
  };
}
function programCheck(p: Plan, r: number, l: number) {
  const result = simulate(p, program(r, l));
  return { ok: result.ok, skills: { direction: result.ok }, feedback: result.feedback };
}
function append(p: Plan, cmd: number, n = 1) {
  const old = int(p.n);
  if (old + n > cmdLimit) return {};
  return { n: old + n, ...Object.fromEntries(Array.from({ length: n }, (_, i) => [`c${old + i}`, cmd])) };
}
function floorGrid(scene: T.Group, h: { rows: number; cols: number }, step: number) {
  // Keep the top of the backing below the grid squares and the robot's wheels.
  panel(scene, 0, -0.85, h.cols * step + 0.28, h.rows * step + 0.28, navy).position.y = 0.012;
  for (let r = 0; r < h.rows; r++)
    for (let c = 0; c < h.cols; c++) {
      const [x, z] = point(r * h.cols + c, h, step);
      box(scene, (r + c) % 2 ? '#b5c4b4' : '#a6b6a8', x, 0.266, z, step - 0.027, 0.075, step - 0.027);
    }
  for (let c = 0; c < h.cols; c++) {
    const [x, z] = point(c, h, step);
    plaque(scene, letters[c]!, x, 0.28, z - step * 0.7, 0.6);
  }
  for (let r = 0; r < h.rows; r++) {
    const [x, z] = point(r * h.cols, h, step);
    labelNum(scene, r + 1, x - step * 0.74, 0.26, z, 0.34);
  }
}
function renderProgram(b: Bench): PlaceFrame {
  const h = program(b.round, b.level),
    res = simulate(b.plan, h),
    scene = hall('Command floor and parcel claw'),
    actions: Action[] = [],
    step = Math.min(0.9, 5.3 / h.cols);
  floorGrid(scene, h, step);
  const start = point(h.start, h, step),
    pick = point(h.pick, h, step),
    drop = point(h.drop, h, step);
  const pad = crateLift(scene, ...pick, steel);
  pad.scale.setScalar(0.69);
  const delivery = crateLift(scene, ...drop, teal);
  delivery.scale.setScalar(0.69);
  arrow(scene, start[0], 0.34, start[1], h.heading, red, 0.49);
  const bot = pip(scene, start[0], start[1], 0.84);
  bot.position.y = 0.3;
  const load = parcel(scene, pick[0], 0.44, pick[1]);
  const tape = commands(b.plan),
    rail = panel(scene, 0, 1.4, 7.34, 1.24, steel);
  for (let i = 0; i < cmdLimit; i++) {
    const col = i % 8,
      r = Math.floor(i / 8),
      g = tile(scene, tape[i] ?? 0, centred(col, 8, 0.82), 1.04 + r * 0.72, 0.78, i < tape.length);
    if (i < tape.length) labelNum(g, i + 1, 0, 0.22, 0.37, 0.16);
  }
  const kinds = [1, 2, 3, 4, 5];
  if (!b.complete) {
    for (const [i, c] of kinds.entries()) {
      const t = tile(scene, c, centred(i, 5, 1.26), 2.7, 1.1);
      plaque(t, commandNames[c]!, 0, 0.22, 0.44, 0.85);
      actions.push(
        action(
          `RO07-${commandNames[c]!.toLowerCase()}`,
          commandNames[c]!,
          t,
          () => b.edit(append(b.plan, c), b.direct ? 'direct sequence' : 'command tile'),
          false,
          tape.length >= cmdLimit,
        ),
      );
    }
    const erase = knob(scene, 3.61, 1.45, false);
    actions.push(
      action(
        'RO07-erase',
        'Remove last command',
        erase,
        () => b.edit({ n: tape.length - 1, [`c${tape.length - 1}`]: 0 }, 'return command'),
        false,
        tape.length === 0,
      ),
    );
    if (b.direct)
      for (const n of [2, 3]) {
        const g = tile(scene, 1, -3.64, 2.38 - (n - 2) * 0.86, 0.83);
        labelNum(g, n, 0, 0.25, 0.38, 0.19);
        actions.push(
          action(
            `RO07-repeat-${n}`,
            `Forward ×${n}`,
            g,
            () => b.edit(append(b.plan, 1, n), 'direct repeat count'),
            true,
            tape.length + n > cmdLimit,
          ),
        );
      }
  } else {
    actions.push(action('RO07-drive', 'Drive your delivery route', bot, () => b.play(1), true));
    actions.push(action('RO07-stop', 'Collect a parcel at another stop', delivery, () => b.play(2), true));
  }
  let states = b.tested || b.complete ? res.states : [res.states[0]!];
  let collection: T.Group | undefined;
  if (b.complete && b.use === 2) {
    // A valid program may keep moving after the drop. Start at its actual
    // last cell and turn before advancing to the new collection point.
    const end = states.at(-1)!;
    const heading = [0, 1, 3, 2]
      .map((offset) => (end.heading + offset) % 4)
      .find((dir) => {
        const c = col(end.at, h) + [0, 1, 0, -1][dir]!;
        const r = row(end.at, h) + [-1, 0, 1, 0][dir]!;
        return c >= 0 && c < h.cols && r >= 0 && r < h.rows && r * h.cols + c !== h.drop;
      })!;
    const next = end.at + [-h.cols, 1, h.cols, -1][heading]!;
    states = [...states];
    let direction = end.heading;
    while (direction !== heading) {
      const turn = (heading - direction + 4) % 4 === 3 ? 4 : 3;
      direction = (direction + (turn === 3 ? 1 : 3)) % 4;
      states.push({ ...end, heading: direction, command: turn });
    }
    states.push(
      { ...end, at: next, heading, command: 1 },
      { ...end, at: next, heading, command: 2, carry: true },
    );
    const [x, z] = point(next, h, step);
    collection = parcel(scene, x, 0.44, z);
    collection.name = 'Return parcel';
  }
  if (b.tested || b.complete)
    for (let i = 1; i < states.length; i++) {
      const from = point(states[i - 1]!.at, h, step),
        to = point(states[i]!.at, h, step);
      if (states[i]!.at !== states[i - 1]!.at) {
        deckLine(scene, gold, from, to, 0.35, 0.045, 0.025);
        labelNum(scene, i, to[0] + 0.24, 0.35, to[1] + 0.2, 0.12);
      }
    }
  let previous: T.Vector2 | undefined;
  function pose(t: number) {
    const idx = Math.min(states.length - 1, Math.floor(t / 0.62)),
      a = states[idx]!,
      next = states[Math.min(idx + 1, states.length - 1)]!,
      u = ease((t - idx * 0.62) / 0.62),
      [ax, az] = point(a.at, h, step),
      [bx, bz] = point(next.at, h, step);
    const x = T.MathUtils.lerp(ax, bx, u),
      z = T.MathUtils.lerp(az, bz, u),
      yaw = (a.heading * Math.PI) / 2,
      delta = Math.atan2(
        Math.sin(((next.heading - a.heading) * Math.PI) / 2),
        Math.cos(((next.heading - a.heading) * Math.PI) / 2),
      );
    bot.position.set(x, 0.3, z);
    bot.rotation.y = Math.PI - yaw - delta * u;
    if (previous) bot.roll(Math.hypot(x - previous.x, z - previous.y));
    previous = new T.Vector2(x, z);
    // Lifting and lowering meet the same carried position from both
    // directions. Once delivered the first parcel stays on the teal pad.
    const amount = T.MathUtils.lerp(Number(a.carry), Number(next.carry), u);
    if (a.delivered) {
      load.position.set(drop[0], 0.44, drop[1]);
      if (collection) collection.position.y = 0.44 + amount * 0.83;
    } else if (amount > 0 || next.delivered) {
      load.position.set(x, 0.44 + amount * 0.83, z);
    } else load.position.set(pick[0], 0.44, pick[1]);
  }
  pose(states.length * 0.62);
  previous = undefined;
  return {
    scene,
    actions,
    ride: b.complete && b.use ? { subject: bot, seconds: states.length * 0.62, width: 4.4 } : undefined,
    focus: [0, 0.0, 8.2, 6.2],
    tools: b.complete
      ? []
      : actions.slice(0, 6).map((a) => ({ ...a, label: a.id === 'RO07-erase' ? 'Erase' : a.label })),
    job: 'Turn from the robot’s seat',
    message: b.complete
      ? b.use === 2
        ? 'The robot collects a second parcel. The first stays on the delivery pad.'
        : b.use === 1
          ? 'Your command route runs again.'
          : 'Parcel delivered. Drive the route or visit another stop.'
      : `Start ${cell(h.start, h)}, facing ${['north', 'east', 'south', 'west'][h.heading]}. Pick at ${cell(h.pick, h)}, drop at ${cell(h.drop, h)}. Add command tiles.`,
    animate: pose,
  };
}

interface Loop {
  length: number;
  spacing: number;
}
const loops: readonly (readonly Loop[])[] = [
  [
    { length: 8, spacing: 2 },
    { length: 9, spacing: 3 },
    { length: 6, spacing: 2 },
  ],
  [
    { length: 12, spacing: 3 },
    { length: 15, spacing: 3 },
    { length: 10, spacing: 2 },
  ],
  [
    { length: 20, spacing: 4 },
    { length: 18, spacing: 3 },
    { length: 24, spacing: 4 },
  ],
];
const loop = (r: number, l: number) => choose(r, l, loops);
function loopCheck(p: Plan, r: number, l: number) {
  const h = loop(r, l),
    move = int(p.move),
    repeat = int(p.repeat),
    inside = p.scope === 1,
    groups = move === h.spacing && repeat * move === h.length,
    pattern = inside,
    ok = groups && pattern;
  return {
    ok,
    skills: { groups, pattern },
    feedback: ok
      ? `The loop plants every ${move} m, ${repeat} times. All ${h.length} m are covered.`
      : !groups
        ? `Your loop travels ${move * repeat} m in steps of ${move} m. Match both the strip and the spacing.`
        : 'Only Move is inside the loop. The planter drops one seed at the end. Put Plant inside too.',
  };
}
function loopLabel(p: T.Object3D, name: string, x: number, y: number, z: number, width: number) {
  const sign = group(p, x, y, z);
  sign.scale.z = 1.65;
  plaque(sign, name, 0, 0, 0, width);
}
function loopFrame(b: Bench): PlaceFrame {
  const h = loop(b.round, b.level),
    move = int(b.plan.move),
    repeat = T.MathUtils.clamp(int(b.plan.repeat), 0, 8),
    inside = b.plan.scope === 1,
    scene = hall('Planting machine repeat strip', true),
    actions: Action[] = [],
    span = 6.5,
    unit = span / h.length,
    start = -span / 2;
  const ground = panel(scene, 0, -1.45, 7.15, 1.28, '#886944');
  box(ground, '#a37d53', 0, 0.24, 0, 6.78, 0.09, 1.07);
  for (let m = 0; m <= h.length; m++)
    if (m % h.spacing === 0 || m === h.length) {
      const x = start + m * unit;
      box(scene, cream, x, 0.4, -0.93, 0.027, 0.023, 0.24);
      labelNum(scene, m, x, 0.4, -0.6, 0.29);
    }
  const robot = pip(scene, start, -1.46, 0.79);
  robot.position.y = 0.34;
  robot.rotation.y = Math.PI / 2;
  const planted: T.Group[] = [];
  const positions = inside
    ? Array.from({ length: repeat }, (_, i) => (i + 1) * move)
    : repeat && move
      ? [repeat * move]
      : [];
  if (b.tested || b.complete)
    for (let i = 0; i < positions.length; i++) {
      const p = positions[i]!;
      if (p > h.length) continue;
      const g = group(scene, start + p * unit, 0.35, -1.45);
      if (b.complete && b.use === 2) {
        cylinder(g, darkWood, 0, 0.26, 0, 0.07, 0.52);
        const lamp = cylinder(g, gold, 0, 0.56, 0, 0.13, 0.13);
        lamp.material.emissive.set(gold);
        lamp.material.emissiveIntensity = 0.8;
      } else {
        for (let j = 0; j < 3; j++) {
          const plant = seedPot(g, (j - 1) * 0.13, 0.04, 0.08, '#e7b65e');
          plant.scale.setScalar(0.65);
        }
      }
      planted.push(g);
    }
  const brace = panel(scene, -0.88, 0.66, 4.45, 1.72, navy);
  // Physical U-shaped loop bracket with an open slot for the Plant tile.
  for (const x of [-1.98, 1.98]) box(brace, gold, x, 0.3, 0, 0.13, 0.11, 1.48);
  box(brace, gold, 0, 0.3, -0.74, 3.96, 0.11, 0.12);
  loopLabel(brace, `Repeat ${repeat}`, 0, 0.38, -0.55, 1.55);
  const moveTile = tile(brace, 1, -0.98, 0.12, 1.16);
  loopLabel(moveTile, `Move ${move} m`, 0, 0.25, 0.47, 1.06);
  // Empty sockets make it apparent where the loose Plant tile can go.
  const socket = (x: number) => {
    const pad = group(scene, x, 0.29, 0.78);
    box(pad, steel, 0, 0, 0, 1.3, 0.08, 1.26);
    for (const s of [-1, 1]) box(pad, cream, s * 0.58, 0.06, 0, 0.065, 0.04, 1.08);
    return pad;
  };
  socket(0.12);
  const parking = socket(2.62);
  loopLabel(parking, 'Outside', 0, 0.06, 0.88, 1.21);
  const plantTile = tile(scene, 2, inside ? 0.12 : 2.62, 0.78, 1.16);
  plantTile.position.y = 0.35;
  loopLabel(plantTile, b.complete && b.use === 2 ? 'Lamp' : 'Plant', 0, 0.25, 0.47, 0.96);
  if (!b.complete && b.direct) {
    // Direct calculation with numeric factors, rather than placing and repeating tiles.
    const distances = [Math.max(1, h.spacing - 1), h.spacing, h.spacing + 1];
    for (const [i, m] of distances.entries()) {
      const g = panel(scene, -2.1 + i * 1.4, 2.45, 1.25, .9, move === m ? teal : navy);
      plaque(g, m + ' m', 0, .27, 0, 1.08);
      actions.push(action(`RO08-length-${m}`, 'Set movement length to ' + m + ' metres',
        g, () => b.edit({ move: m }, 'multiplication factors'), false, false, move === m));
    }
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const g = panel(scene, -.42 + (n - 4.5) * .83, 3.62, .74, .71, n === repeat ? teal : navy);
      metres(g, n, 0, .27, 0, .32);
      actions.push(action(`RO08-count-${n}`, 'Set repeat factor to ' + n, g,
        () => b.edit({ repeat: n }, 'multiplication factors'), false, false, n === repeat));
    }
    const scope = panel(scene, 2.86, 2.45, 2.01, .9, inside ? teal : navy);
    plaque(scope, inside ? 'Move + Plant' : 'Move only', 0, .27, 0, 1.82);
    actions.push(action('RO08-direct-scope', inside ? 'Repeat Move only' : 'Repeat Move and Plant',
      scope, () => b.edit({ scope: inside ? 0 : 1 }, 'repeat body'), true, false, inside));
    plaque(scene, `${move} × ${repeat} = ${move * repeat} m`, 0, .24, 1.89, 3.1);
  } else if (!b.complete) {
    for (const m of [Math.max(1, h.spacing - 1), h.spacing, h.spacing + 1]) {
      const g = tile(scene, 1, -1.42 + centred(m - h.spacing + 1, 3, 1.42), 2.56, 1.1);
      box(g, move === m ? gold : steel, 0, 0.025, 0.12, 1.1, 0.07, 1.25);
      loopLabel(g, `${m} m`, 0, 0.25, 0.49, 1.0);
      actions.push(
        action(
          `RO08-move-${m}`,
          `Move ${m} m`,
          g,
          () => b.edit({ move: m }, b.direct ? 'direct length' : 'move tile'),
          false,
          false,
          move === m,
        ),
      );
    }
    actions.push(
      action(
        'RO08-scope',
        inside ? 'Move Plant outside loop' : 'Put Plant inside loop',
        plantTile,
        () => b.edit({ scope: inside ? 0 : 1 }, b.direct ? 'direct loop scope' : 'plant tile'),
        false,
        false,
        inside,
      ),
    );
    for (const delta of [-1, 1]) {
      const g = knob(scene, delta < 0 ? 1.62 : 3.03, 2.56, delta > 0);
      loopLabel(g, `${delta > 0 ? '+' : '−'} repeat`, 0, 0.13, 0.52, 1.24);
      actions.push(
        action(
          delta > 0 ? 'RO08-more' : 'RO08-less',
          `${delta > 0 ? 'Add' : 'Remove'} repeat (${repeat})`,
          g,
          () => b.edit({ repeat: repeat + delta }, b.direct ? 'direct loop count' : 'repeat wheel'),
          false,
          repeat + delta < 0 || repeat + delta > 8,
        ),
      );
    }
  } else {
    actions.push(action('RO08-flowers', 'Plant your flower border', ground, () => b.play(1), true));
    actions.push(action('RO08-lamps', 'Swap Plant for Lamp', plantTile, () => b.play(2), true));
  }
  const show = b.tested || b.complete,
    travel = Math.min(h.length, move * repeat);
  if (show) robot.position.x = start + travel * unit;
  let previous: number | undefined;
  return {
    scene,
    actions,
    focus: [0, 0.3, 8.0, b.direct && !b.complete ? 7.4 : 6.45],
    job: 'Make a planting loop',
    message: b.complete
      ? b.use === 2
        ? 'The same loop lights lamps along the border.'
        : 'The planter makes your flower border.'
      : b.direct
        ? `Plant every ${h.spacing} m on this ${h.length} m strip. Choose the two factors for total travel and decide what to repeat.`
        : `Plant every ${h.spacing} m on this ${h.length} m strip. Tap a Move tile, tap Plant to move it inside the loop and set the number of repeats.`,
    animate(t) {
      if (!show) return;
      const phase = repeat ? Math.min(repeat, t / 0.85) : 0,
        whole = Math.floor(phase),
        fraction = ease(phase - whole),
        distance = Math.min(h.length, (whole + fraction) * move),
        x = start + distance * unit;
      robot.position.x = x;
      if (previous !== undefined) robot.roll(Math.abs(x - previous));
      previous = x;
      planted.forEach((g, i) => {
        g.visible = (positions[i] ?? Infinity) <= distance + 0.001;
      });
    },
  };
}

interface Mirror {
  rows: number;
  cols: number;
  axis: 'v' | 'h';
  first: readonly number[];
}
const mirrors: readonly (readonly Mirror[])[] = [
  [
    { rows: 3, cols: 5, axis: 'v', first: [11, 6, 5] },
    { rows: 3, cols: 5, axis: 'v', first: [1, 6, 5] },
    { rows: 5, cols: 5, axis: 'h', first: [1, 2, 7] },
  ],
  [
    { rows: 5, cols: 5, axis: 'h', first: [5, 6, 1] },
    { rows: 4, cols: 5, axis: 'v', first: [16, 11, 10] },
    { rows: 5, cols: 5, axis: 'v', first: [21, 16, 15] },
  ],
  [
    { rows: 5, cols: 5, axis: 'h', first: [1, 6, 8] },
    { rows: 5, cols: 5, axis: 'v', first: [20, 15, 16] },
    { rows: 5, cols: 5, axis: 'h', first: [6, 7, 2] },
  ],
];
const mirror = (r: number, l: number) => choose(r, l, mirrors);
function reflect(v: number, h: Mirror) {
  return h.axis === 'v'
    ? row(v, h) * h.cols + (h.cols - 1 - col(v, h))
    : (h.rows - 1 - row(v, h)) * h.cols + col(v, h);
}
function mirrorCheck(p: Plan, r: number, l: number) {
  const h = mirror(r, l),
    target = h.first.slice(1).map((v) => reflect(v, h)),
    actual = [int(p.p1, -1), int(p.p2, -1)],
    ok = actual.every((v, i) => v === target[i]);
  return {
    ok,
    skills: { direction: ok },
    feedback: ok
      ? 'Both steps reflect across the mirror. The performers stay the same distance from the seam.'
      : `The partner’s step ${actual[0] !== target[0] ? 1 : 2} is on the wrong side or distance. Reflect each position rather than copying its turn.`,
  };
}
function mirrorFrame(b: Bench): PlaceFrame {
  const h = mirror(b.round, b.level),
    scene = hall('Mirror partner performance stage'),
    step = Math.min(0.87, 4.2 / h.rows),
    actions: Action[] = [],
    path = h.first,
    partner = [reflect(path[0]!, h), int(b.plan.p1, -1), int(b.plan.p2, -1)],
    active = b.plan.active === 2 ? 2 : 1;
  let shift = 0;
  if (b.complete && b.use === 2) {
    const across = partner.map((v) => (h.axis === 'v' ? col(v, h) : row(v, h)));
    shift = Math.max(...across) < (h.axis === 'v' ? h.cols : h.rows) - 1 ? 1 : -1;
    for (let i = 0; i < partner.length; i++) partner[i] = partner[i]! + shift * (h.axis === 'v' ? 1 : h.cols);
  }
  floorGrid(scene, h, step);
  if (h.axis === 'v') box(scene, cream, (shift * step) / 2, 0.35, -0.85, 0.085, 0.04, h.rows * step);
  else box(scene, cream, 0, 0.35, -0.85 + (shift * step) / 2, h.cols * step, 0.04, 0.085);
  const paths = [path, partner];
  paths.forEach((route, i) =>
    route.forEach((v, j) => {
      if (v < 0 || v >= h.rows * h.cols) return;
      const [x, z] = point(v, h, step);
      if (j) {
        box(scene, i ? gold : teal, x, 0.345, z, 0.32, 0.045, 0.24);
        labelNum(scene, j, x, 0.37, z, 0.15);
        const prev = route[j - 1]!;
        if (prev >= 0) deckLine(scene, i ? gold : teal, point(prev, h, step), [x, z], 0.36, 0.045, 0.019);
      }
    }),
  );
  const a = pip(scene, ...point(path[0]!, h, step), 0.61),
    other = factoryRobot({ paint: 2, stripe: true, tank: false }, 4);
  other.scale.setScalar(0.61);
  scene.add(other);
  a.position.y = other.position.y = 0.3;
  for (let i = 0; i < h.rows * h.cols; i++)
    if (!b.complete && !b.direct) {
      const [x, z] = point(i, h, step),
        g = group(scene, x, 0.31, z);
      box(g, i === partner[active] ? gold : '#9eafa0', 0, 0, 0, 0.56, 0.035, 0.56);
      actions.push(
        action(
          `RO09-cell-${i}`,
          `Partner step ${active}: ${cell(i, h)}`,
          g,
          () =>
            b.edit(
              { [`p${active}`]: i, active: active === 1 ? 2 : 1 },
              b.direct ? 'ordered coordinates' : 'footprint',
            ),
          false,
          false,
          i === partner[active],
        ),
      );
    }
  for (const i of [1, 2]) {
    const g = group(scene, (i - 1.5) * 1.55, 0.13, 2.22);
    box(g, active === i ? gold : navy, 0, 0.12, 0, 1.25, 0.23, 0.86);
    labelNum(g, i, 0, 0.26, 0, 0.3);
    if (!b.complete)
      actions.push(
        action(
          `RO09-step-${i}`,
          `Choose step ${i}`,
          g,
          () => b.edit({ active: i }, 'select footprint'),
          true,
          false,
          active === i,
        ),
      );
  }
  if (!b.complete && b.direct) {
    // Give relative movements instead of absolute coordinates on the floor.
    const previous = partner[active - 1]!;
    const moves = [
      { name: 'north', dx: 0, dy: -1 },
      { name: 'east', dx: 1, dy: 0 },
      { name: 'south', dx: 0, dy: 1 },
      { name: 'west', dx: -1, dy: 0 },
    ];
    for (const [i, direction] of moves.entries()) {
      for (const distance of [1, 2]) {
        const x = col(previous, h) + direction.dx * distance;
        const y = row(previous, h) + direction.dy * distance;
        const valid = previous >= 0 && x >= 0 && x < h.cols && y >= 0 && y < h.rows;
        const pad = panel(scene, (i - 1.5) * 1.72, 3.04 + (distance - 1) * .94, 1.56, .8, valid ? navy : '#91a09a');
        plaque(pad, direction.name + ' ' + distance, 0, .27, 0, 1.45);
        actions.push(action(`RO09-${direction.name}-${distance}`,
          `Partner step ${active}: ${direction.name} ${distance} square${distance > 1 ? 's' : ''}`,
          pad, () => {
            if (valid) b.edit({ [`p${active}`]: y * h.cols + x, active: active === 1 ? 2 : 1 }, 'reflected relative movement');
          }, false, !valid));
      }
    }
  }
  const stage = panel(scene, 2.8, 1.95, 1.4, 0.85, teal),
    mirrorHandle = group(scene, -2.8, 0.13, 2.1);
  box(mirrorHandle, steel, 0, 0.36, 0, 0.22, 0.72, 0.25);
  box(mirrorHandle, cream, 0, 0.71, 0, 0.8, 0.12, 0.11);
  if (b.complete) {
    actions.push(action('RO09-dance', 'Play paired dance', stage, () => b.play(1), true));
    actions.push(
      action('RO09-mirror', 'Move the mirror for a new dance', mirrorHandle, () => b.play(2), true),
    );
  }
  const moving = b.tested || b.complete;
  const routes = paths.map((route) => route.filter((v) => v >= 0 && v < h.cols * h.rows));
  if (b.complete && b.use === 2) {
    for (let i = 0; i < 2; i++) {
      const route = routes[i]!;
      route.push(route[1]!, route[0]!);
    }
  }
  const actors = [a, other];
  const previous = [new T.Vector2(), new T.Vector2()];
  function dance(t: number, record = true) {
    for (let i = 0; i < 2; i++) {
      const route = routes[i]!,
        segment = moving ? Math.min(route.length - 1, Math.floor(t / 0.8)) : 0,
        next = Math.min(segment + 1, route.length - 1),
        u = ease((t - segment * 0.8) / 0.8),
        [ax, az] = point(route[segment]!, h, step),
        [bx, bz] = point(route[next]!, h, step),
        x = T.MathUtils.lerp(ax, bx, u),
        z = T.MathUtils.lerp(az, bz, u),
        robot = actors[i]!;
      robot.position.set(x, 0.3, z);
      if (next !== segment) robot.rotation.y = Math.atan2(bx - ax, bz - az);
      if (record) robot.roll(Math.hypot(x - previous[i]!.x, z - previous[i]!.y));
      previous[i]!.set(x, z);
    }
  }
  dance(moving ? 8 : 0, false);
  return {
    scene,
    actions,
    focus: [0, b.direct && !b.complete ? .55 : 0, 7.7, b.direct && !b.complete ? 7.7 : 6.1],
    job: 'A partner in the mirror',
    message: b.complete
      ? b.use === 2
        ? 'The performers return along a reflected dance.'
        : 'Your partners dance together.'
      : b.direct
        ? `First performer: ${path.map((v) => cell(v, h)).join(' → ')}. Reflect their movement directions across the ${h.axis === 'v' ? 'vertical' : 'horizontal'} seam. Choose step ${active} from the prior position.`
        : `First performer: ${path.map((v) => cell(v, h)).join(' → ')}. Reflect each step across the ${h.axis === 'v' ? 'vertical' : 'horizontal'} seam.`,
    animate: (t) => dance(t),
  };
}

export const programAutomation: Record<string, Brief> = {
  RO07: {
    title: 'Turn from the robot’s seat',
    skill: 'direction',
    initial: () => ({
      n: 0,
      ...Object.fromEntries(Array.from({ length: cmdLimit }, (_, i) => ['c' + i, 0])),
    }),
    check: programCheck,
    hint: () =>
      'Imagine sitting at the nose of the robot. Right and left turn relative to the robot’s direction.',
    frame: renderProgram,
  },
  RO08: {
    title: 'Make a planting loop',
    skill: 'groups',
    initial: () => ({ move: 0, repeat: 0, scope: 0 }),
    check: loopCheck,
    hint: (b) =>
      `Repeat a ${loop(b.round, b.level).spacing} m move with a planting action inside every repeat. Count the equal sections of the strip.`,
    frame: loopFrame,
  },
  RO09: {
    title: 'A partner in the mirror',
    skill: 'direction',
    initial: () => ({ p1: -1, p2: -1, active: 1 }),
    check: mirrorCheck,
    hint: () =>
      'Imagine folding the floor at the seam. Each partner footprint must land the same distance on the other side.',
    frame: mirrorFrame,
  },
};
