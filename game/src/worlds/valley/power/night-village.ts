import * as T from 'three';
import { plaque as sign } from '../bay/glasshouse/measure-art';
import type { Action, PlaceFrame } from '../contract';
import type { Bench } from '../bay/glasshouse/types';
import { fairWheel } from './plant';
import { chargeRun, chargeSpec, rideRun, rideSpec, walks, walkSpec, type WalkSpec } from './night-model';
import {
  amber,
  arch,
  bank,
  box,
  brass,
  brick,
  chargeColour,
  cream,
  cylinder,
  darkWood,
  energyTile,
  fountain,
  group,
  navy,
  plaque,
  plaza,
  red,
  steel,
  teal,
  tokens,
  walker,
  wire,
  wood,
} from './night-art';

function action(id: string, label: string, run: () => void, object?: T.Group, pin = false): Action {
  return { id, label, run, object, instant: true, pin, pinHeight: 0.45 };
}
function step(actions: Action[], bench: Bench, id: string, key: string, label: string, max: number, min = 0) {
  const n = bench.plan[key]!;
  for (const delta of [-1, 1])
    actions.push({
      ...action(`${id}-${delta < 0 ? 'less' : 'more'}`, `${label} ${n} ${delta < 0 ? '−' : '+'}`, () =>
        bench.edit({ [key]: n + delta }, 'number'),
      ),
      disabled: n + delta < min || n + delta > max,
    });
}

export function chargingFrame(bench: Bench): PlaceFrame {
  const spec = chargeSpec(bench.round, bench.level);
  const run = chargeRun(bench.plan, spec);
  const scene = plaza(true);
  const actions: Action[] = [],
    tools: Action[] = [];
  const tested = bench.tested || bench.complete;
  const store = bank(scene, -0.1, -2.65, tested ? run.stored : spec.start);
  store.store.scale.set(1.26, 1.22, 1.22);
  sign(store.store, 'Bank +' + bench.plan.charge, 0, 1.3, -.48, 3.1, 316, .89);
  const solar = group(scene, -3.88, 0, -1.75);
  box(solar, brick, 0, 0.31, 0, 2.24, 0.6, 1.23);
  for (const x of [-0.84, 0.84]) box(solar, darkWood, x, 0.85, -0.16, 0.13, 1.0, 0.19);
  const panel = group(solar, 0, 1.12, 0);
  panel.rotation.x = -0.36;
  box(panel, cream, 0, 0, 0, 2.35, 0.12, 1.5);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 5; col++)
      box(
        panel,
        (row + col) % 2 ? '#3f6887' : '#466d8a',
        (col - 2) * 0.43,
        0.077,
        (row - 1) * 0.44,
        0.4,
        0.055,
        0.41,
      );
  }
  sign(solar, 'Roof ' + spec.production, 0, .62, .86, 2.48, 260, .99);
  const house = group(scene, -3.75, 0, 1.52);
  box(house, cream, 0, 0.6, 0, 1.79, 1.2, 1.65);
  for (const side of [-1, 1])
    box(house, red, side * 0.48, 1.31, 0, 1.1, 0.18, 1.87).rotation.z = -side * 0.43;
  for (const x of [-0.52, 0.52]) {
    box(house, darkWood, x, 0.75, 0.85, 0.48, 0.55, 0.1);
    box(house, '#f4d58a', x, 0.75, 0.92, 0.38, 0.43, 0.05);
    box(house, cream, x, 0.75, 0.96, 0.035, 0.45, 0.035);
  }
  box(house, teal, 0, 0.32, 0.89, 0.31, 0.54, 0.06);
  sign(house, 'Home ' + spec.house, 0, .11, 1.57, 2.59, 262, 1);
  const flowing = bench.complete || (tested && bench.plan.fountain === spec.fountain && run.short === 0);
  const style = bench.complete && bench.use ? bench.use + (Math.max(0, bench.plays - 1) % 3) : 0;
  const water = fountain(scene, 3.65, 0.22, flowing, style);
  sign(water.object, 'Jets +' + bench.plan.fountain, 0, .13, 1.48, 2.74, 280, 1.03);
  store.latch.position.x = 2.18;
  if (!bench.complete && !bench.direct && bench.plan.charge)
    sign(store.latch, '−1', .5, .51, .15, 1.25, 134, 1.05);
  const junction = group(scene, 0, 0, 0.18);
  cylinder(junction, navy, 0, 0.12, 0, 0.43, 0.24);
  cylinder(junction, brass, 0, 0.26, 0, 0.33, 0.075);
  box(junction, teal, 0, 0.38, 0, 0.7, 0.13, 0.12).rotation.y = bench.plan.fountain ? -0.52 : 1.55;
  wire(scene, [-3.9, -1.05], [0, 0.18], amber);
  wire(scene, [0, 0.18], [-3.75, 1.52], amber);
  wire(scene, [0, 0.18], [-0.1, -2.15], bench.plan.charge ? chargeColour : steel);
  wire(scene, [0, 0.18], [3.65, 0.22], bench.plan.fountain ? chargeColour : steel);
  tokens(scene, -2.65, 0.14, -0.75, spec.production, amber, 0.26);
  tokens(scene, -2.1, 0.14, 1.23, spec.house, amber);
  // Planned pieces are separate from the actual stored charge, until Try it.
  const routed = Math.min(run.surplus, Math.max(0, bench.plan.charge!));
  for (let i = 0; i < routed; i++)
    energyTile(
      scene,
      -0.4 + (i % 2) * 0.4,
      0.18,
      -0.47 - Math.floor(i / 2) * 0.36,
      tested && i >= run.room ? red : chargeColour,
    );
  tokens(scene, 1.85, 0.14, 0.22, Math.max(0, bench.plan.fountain!), chargeColour);
  if (tested && run.spill)
    for (let i = 0; i < run.spill; i++) {
      const token = energyTile(scene, 2.35 + i * 0.33, 0.21, -2.1 + Math.sin(i) * 0.23, red);
      token.rotation.y = 0.35 * i;
    }
  const flags = group(scene, 3.05, 0, 4.14);
  flags.scale.set(1.68, 1.47, 1);
  if (bench.complete) sign(flags, 'Flags', 0, .13, .25, 1.54, 254, .89);
  for (const x of [-0.95, 0.95]) cylinder(flags, navy, x, 0.55, 0, 0.052, 1.0);
  box(flags, darkWood, 0, 1.04, 0, 1.97, 0.024, 0.03);
  for (let i = 0; i < 6; i++)
    box(
      flags,
      [cream, teal, red, amber][(i + (bench.use === 2 ? bench.plays : 0)) % 4]!,
      (i - 2.5) * 0.3,
      .75,
      0,
      .29,
      .56,
      0.035,
    );
  if (bench.complete) {
    actions.push(action('PO07-jets', 'Steer the fountain jets', () => bench.play(1), water.object));
    actions.push(action('PO07-flags', 'Match the jets to your flags', () => bench.play(2), flags));
  } else {
    if (bench.direct) step(tools, bench, 'PO07-charge', 'charge', 'To bank', run.surplus);
    else {
      actions.push({
        ...action(
          'PO07-charge',
          `Send 1 to bank (${bench.plan.charge} planned)`,
          () => bench.edit({ charge: bench.plan.charge! + 1 }, 'charging arm'),
          store.store,
        ),
        disabled: bench.plan.charge! >= run.surplus,
      });
      actions.push({
        ...action(
          'PO07-uncharge',
          'Return one unit from the charging plan',
          () => bench.edit({ charge: bench.plan.charge! - 1 }, 'charging arm'),
          store.latch,
        ),
        disabled: bench.plan.charge === 0,
      });
    }
    actions.push(
      action(
        'PO07-fountain',
        bench.plan.fountain
          ? `Disconnect ${spec.fountain}-unit fountain`
          : `Divert ${spec.fountain} ${spec.fountain === 1 ? 'unit' : 'units'} to fountain`,
        () =>
          bench.edit(
            { fountain: bench.plan.fountain ? 0 : spec.fountain },
            bench.direct ? 'number' : 'fountain switch',
          ),
        water.object,
      ),
    );
  }
  return {
    scene,
    actions,
    tools,
    stableRows: true,
    focus: [0, -.25, 10.75, 10],
    message: bench.complete
      ? bench.use === 2 ? 'New colours on the flags. Tap the jets to change their pattern.'
        : bench.use === 1 ? 'The jets changed. Tap Flags to change the colours.'
          : 'Tap the jets or the flags to change the fountain.'
      : `Roof makes ${spec.production}. Home takes ${spec.house}. Fill the bank from ${spec.start}/6. Tap ${bench.direct ? 'Jets' : 'Bank and Jets'} to route power. Jets need ${spec.fountain}.`,
    animate(seconds) {
      water.run(seconds);
      if (tested) store.show(Math.min(run.stored, spec.start + Math.floor(seconds * 2.9)));
    },
  };
}

export function rideFrame(bench: Bench): PlaceFrame {
  const spec = rideSpec(bench.round, bench.level);
  const run = rideRun(bench.plan, spec);
  const scene = plaza();
  const actions: Action[] = [],
    tools: Action[] = [];
  const tested = bench.tested || bench.complete;
  const store = bank(
    scene,
    -3.04,
    -2.52,
    tested ? run.stored : spec.start,
    tested && run.lamps ? 0 : Math.min(spec.start, bench.plan.reserve!),
  );
  const reserve = bench.plan.reserve!;
  if (!bench.complete) sign(store.store, 'Hold ' + reserve, 0, 1.3, -.49, 3.53, 275, 1.24);
  const wheelRoot = group(scene, 1.65, 0, -2.14);
  wheelRoot.scale.setScalar(0.78);
  const visitor = walker(scene, red);
  visitor.position.set(2.85, 0.14, 0.09);
  const aboard = bench.complete && bench.use === 1;
  const wheelAnimate = fairWheel(wheelRoot, [amber, teal, red, '#c7a4cf'], tested && run.completed > 0, {
    board(seat) {
      if (!aboard) return;
      seat.add(visitor);
      visitor.name = 'fair-wheel-rider';
      visitor.position.set(0, 0, 0);
      visitor.sit();
    },
  });
  const boarding = group(scene, 2.9, 0, 0.13);
  box(boarding, wood, 0, 0.1, 0, 1.45, 0.2, 0.68);
  box(boarding, cream, 0, 0.19, 0, 1.35, 0.07, 0.53);
  for (const side of [-1, 1]) {
    box(boarding, navy, side * 0.61, 0.44, 0.25, 0.065, 0.58, 0.07);
    box(
      boarding,
      tested && run.completed < bench.plan.rides! ? red : teal,
      side * 0.5,
      0.69,
      0.25,
      0.13,
      0.12,
      0.07,
    );
  }
  const brake = box(
    boarding,
    tested && run.completed < bench.plan.rides! ? red : cream,
    0,
    0.59,
    0.25,
    1.1,
    0.13,
    0.1,
  );
  if (!tested || run.completed === bench.plan.rides) brake.rotation.z = 0.98;
  plaque(boarding, spec.ride, 0, 0.31, 0.44, navy, 0.35);
  wire(scene, [-3.04, -1.9], [-0.3, -0.7], tested && run.completed ? chargeColour : steel);
  wire(scene, [-0.3, -0.7], [1.65, -1.25], tested && run.completed ? chargeColour : steel);
  const pathZ = 2.65;
  const walkLane = group(scene, 0, 0, pathZ);
  box(walkLane, '#cfbaa1', 0.6, 0.07, 0, 7.7, 0.08, 1.2);
  for (let i = 0; i < spec.lamps; i++) {
    const x = 0.3 + (i - (spec.lamps - 1) / 2) * 2.15;
    arch(walkLane, x, 0, tested && run.lamps, Math.PI / 2, i);
    wire(scene, [i === 0 ? -3.04 : x - 2.15, pathZ], [x, pathZ], tested && run.lamps ? amber : steel);
  }
  const queue = group(scene, -1.26, 0, .48);
  const ticketCount = Math.min(6, Math.floor(spec.start / spec.ride) + 1);
  for (let i = 0; i < ticketCount; i++) {
    const ticket = group(queue, (i - (ticketCount - 1) / 2) * 1.13, 0, 0);
    ticket.scale.set(1.88, 1, 1.87);
    const selected = i < bench.plan.rides!;
    box(ticket, selected ? cream : '#a9957d', 0, 0.13, 0, 0.56, 0.23, 0.83);
    box(
      ticket,
      tested && selected && i >= run.completed ? red : selected ? amber : steel,
      0,
      0.28,
      0,
      0.48,
      0.05,
      0.73,
    );
    sign(ticket, String(i + 1), 0, .32, -.077, .43, 106, .46);
    tokens(ticket, 0, 0.32, 0.21, spec.ride, selected ? amber : steel, 0.15);
    if (!bench.complete && !bench.direct)
      actions.push(
        action(
          `PO08-ticket-${i + 1}`,
          `Plan ${i + 1} ${i === 0 ? 'ride' : 'rides'}`,
          () => bench.edit({ rides: i + 1 }, 'ride tickets'),
          ticket,
        ),
      );
  }
  const returner = walker(scene, teal);
  returner.position.set(-3.38, 0.1, pathZ);
  if (bench.complete && bench.use === 2) {
    visitor.position.set(4.15, 0.1, pathZ);
    returner.position.x = 3.56;
  }
  if (bench.complete) {
    actions.push(
      action(
        'PO08-front-seat',
        'Take the front seat on your planned ride',
        () => bench.play(1),
        wheelRoot,
        !aboard,
      ),
    );
    actions.push(
      action('PO08-parade', 'Lead the walkers along the lit lane', () => bench.play(2), walkLane, true),
    );
  } else {
    if (bench.direct) {
      step(tools, bench, 'PO08-reserve', 'reserve', 'Hold', spec.start);
      step(tools, bench, 'PO08-rides', 'rides', 'Rides', ticketCount);
    } else {
      // Each cover is paired with a large numbered handle along the front rail.
      for (const [i, cell] of store.cells.entries()) {
        const handle = group(cell, (i - 2.5) * .88 + 3.04, -.44, 6.68);
        box(handle, i < reserve ? amber : navy, 0, .16, 0, 1.44, .22, 1.36);
        if (i < spec.start) sign(handle, String(i + 1), 0, .31, 0, 1.05, 112, 1.04);
        actions.push({
          ...action(
            `PO08-hold-${i + 1}`,
            `Hold ${i + 1} ${i === 0 ? 'unit' : 'units'} under the hatch`,
            () => bench.edit({ reserve: i + 1 }, 'reserve hatch'),
            cell,
          ),
          disabled: i >= spec.start,
        });
      }
      tools.push(
        action('PO08-release', 'Release', () => bench.edit({ reserve: 0 }, 'reserve hatch')),
      );
      tools.push({
        ...action('PO08-cancel-ticket', '−1 ride', () =>
          bench.edit({ rides: bench.plan.rides! - 1 }, 'ride tickets'),
        ),
        disabled: bench.plan.rides === 0,
      });
    }
  }
  return {
    scene,
    actions,
    tools,
    stableRows: true,
    focus: [0, .3, 11.15, 11.3],
    ride: aboard ? { subject: wheelRoot, width: 5.65, seconds: 6.9 } : undefined,
    message: bench.complete
      ? `${run.completed} rides and the lamp walk are funded. ${run.stored} stored. Another ride needs ${spec.ride} units. Tap the wheel or the lit lane.`
      : `${spec.start} stored. ${bench.direct ? 'Hold' : 'Tap below to hold'} ${spec.lamps} for lamps. Fit the most rides at ${spec.ride} each. Held ${reserve} · Rides ${bench.plan.rides}.`,
    animate(seconds) {
      if (tested) {
        const index = Math.min(run.charge.length - 1, Math.floor(seconds / 0.92));
        store.show(run.charge[index]!);
      }
      if (tested && run.completed > 0) wheelAnimate(aboard ? seconds : Math.min(seconds, run.completed * 1.45));
      if (bench.complete && bench.use === 2) {
        const t = Math.min(1, seconds / 3.2);
        visitor.position.x = T.MathUtils.lerp(-3.7, 4.15, t);
        returner.position.x = T.MathUtils.lerp(-4.2, 3.56, t);
        visitor.rotation.y = returner.rotation.y = Math.PI / 2;
        visitor.position.y = returner.position.y = 0.135;
        visitor.stride(7.85 * t, t < 1);
        returner.stride(7.76 * t, t < 1);
      }
    },
  };
}

type Point = [number, number];
interface Stretch {
  prefix: string;
  count: number;
  points: Point[];
  name: string;
}
const band: Point = [0, 3.48];
const fork: Point = [0, -0.12];
const northGate: Point = [-4.22, -3.45];
const southGate: Point = [4.22, -3.45];
function stretches(spec: WalkSpec): Stretch[] {
  return [
    { prefix: 'C', count: spec.shared, points: [band, fork], name: 'Shared fork' },
    {
      prefix: 'N',
      count: spec.direct,
      points: [band, [-4.6, 2.05], [-4.6, -1.38], northGate],
      name: 'North direct',
    },
    {
      prefix: 'S',
      count: spec.direct,
      points: [band, [4.68, 2.05], [4.68, -1.38], southGate],
      name: 'South direct',
    },
    { prefix: 'NF', count: spec.north, points: [fork, [-2.02, -0.8], northGate], name: 'North fork' },
    {
      prefix: 'SF',
      count: spec.south,
      points: [fork, [2.34, 0.14], [3.33, -1.3], southGate],
      name: 'South fork',
    },
    {
      prefix: 'Q',
      count: spec.shortcut,
      points: [fork, [1.75, -2.15], southGate],
      name: 'Fountain shortcut',
    },
  ];
}
function pointOn(points: Point[], fraction: number): { at: Point; angle: number } {
  const distances = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i]![0], p[1] - points[i]![1]));
  let left = distances.reduce((sum, d) => sum + d, 0) * Math.max(0, Math.min(1, fraction));
  for (const [i, len] of distances.entries()) {
    if (left <= len || i === distances.length - 1) {
      const a = points[i]!,
        b = points[i + 1]!;
      const t = Math.min(1, left / Math.max(0.001, len));
      return {
        at: [T.MathUtils.lerp(a[0], b[0], t), T.MathUtils.lerp(a[1], b[1], t)],
        angle: Math.atan2(b[0] - a[0], b[1] - a[1]),
      };
    }
    left -= len;
  }
  return { at: points[0]!, angle: 0 };
}

export function walkFrame(bench: Bench): PlaceFrame {
  const spec = walkSpec(bench.round, bench.level);
  const w = walks(bench.plan, spec);
  const scene = plaza();
  const actions: Action[] = [],
    tools: Action[] = [];
  const tested = bench.tested || bench.complete;
  const store = bank(scene, -2.4, 4.35, tested ? w.stored : spec.start);
  store.store.scale.setScalar(0.7);
  const pieces = stretches(spec);
  const selected = new Set(w.distinct);
  const lit = new Set(tested ? w.powered : []);
  const lanterns: T.Object3D[] = [];
  const models: Record<string, T.Group> = {};
  for (const stretch of pieces) {
    const anchor = pointOn(stretch.points, 0.54).at;
    const route = group(scene, anchor[0], 0, anchor[1]);
    const local = ([x, z]: Point): Point => [x - anchor[0], z - anchor[1]];
    const chosen = selected.has(`${stretch.prefix}0`);
    for (let i = 1; i < stretch.points.length; i++) {
      const a = local(stretch.points[i - 1]!),
        b = local(stretch.points[i]!);
      const width = stretch.prefix === 'Q' ? 0.46 : 0.68;
      const shape = box(
        route,
        chosen ? '#f6d790' : '#84988f',
        (a[0] + b[0]) / 2,
        0.065,
        (a[1] + b[1]) / 2,
        width,
        0.04,
        Math.hypot(b[0] - a[0], b[1] - a[1]),
      );
      shape.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]);
      wire(route, a, b, chosen ? teal : steel, 0.1);
    }
    for (let i = 0; i < stretch.count; i++) {
      const { at, angle } = pointOn(stretch.points, (i + 0.5) / stretch.count);
      const key = `${stretch.prefix}${i}`;
      const [x, z] = local(at);
      const light = arch(route, x, z, lit.has(key), angle, i);
      light.name = `Arch ${key}`;
      light.scale.setScalar(chosen ? 0.85 : 0.68);
      if (lit.has(key)) lanterns[w.powered.indexOf(key)] = light.getObjectByName('Lanterns')!;
      if (chosen && tested && !lit.has(key)) box(light, red, 0, 1.49, 0, 0.31, 0.18, 0.08);
      if (chosen && !tested) box(light, cream, 0, 0.08, 0.18, 0.25, 0.03, 0.15);
    }
    models[stretch.prefix] = route;
    if (!bench.complete && stretch.prefix !== 'Q') {
      const side = stretch.prefix === 'N' ? 1 : stretch.prefix === 'S' ? -1 : 0;
      sign(route, String(stretch.count), side * .65 + (stretch.prefix === 'C' ? -.78 : 0), .23,
        stretch.prefix.length > 1 ? .82 : .08, 1.02, 112, 1.01);
    }
  }
  const fountainMark = fountain(scene, 2.53, -1.73, false);
  fountainMark.object.scale.setScalar(0.65);
  const shortcut = group(scene, 0.67, 0, -0.87);
  for (const x of [-0.38, 0.38]) box(shortcut, darkWood, x, 0.47, 0, 0.12, 0.91, 0.12);
  const hinge = group(shortcut, -0.38, 0.43, 0);
  box(hinge, bench.plan.shortcut ? teal : red, 0.39, 0, 0, 0.82, 0.12, 0.09);
  hinge.rotation.y = bench.plan.shortcut ? -1.1 : 0;
  if (!bench.complete) {
    box(shortcut, bench.plan.shortcut ? teal : red, .54, .46, -.65, 1.26, .12, 1.21);
    sign(shortcut, String(spec.shortcut), .54, .54, -.65, 1.05, 112, 1);
  }
  const north = group(scene, northGate[0], 0, northGate[1]);
  const south = group(scene, southGate[0], 0, southGate[1]);
  for (const [i, gate] of [north, south].entries()) {
    box(gate, brick, 0, 0.34, 0, 1.13, 0.67, 0.76);
    box(gate, cream, 0, 0.72, 0, 1.18, 0.09, 0.81);
    box(gate, i ? red : teal, 0, 0.34, 0.4, 0.48, 0.48, 0.085);
  }
  const northWalker = walker(scene, teal),
    southWalker = walker(scene, red);
  northWalker.position.set(-0.23, 0.18, 3.62);
  southWalker.position.set(0.33, 0.18, 3.62);
  const northPath =
    bench.plan.north === 1 ? pieces[1]!.points : [...pieces[0]!.points, ...pieces[3]!.points.slice(1)];
  const southPath =
    bench.plan.south === 1
      ? pieces[2]!.points
      : [...pieces[0]!.points, ...pieces[bench.plan.shortcut ? 5 : 4]!.points.slice(1)];
  function length(path: Point[]) {
    return path
      .slice(1)
      .reduce((total, [x, z], i) => total + Math.hypot(x - path[i]![0], z - path[i]![1]), 0);
  }
  const northLength = length(northPath),
    southLength = length(southPath);
  function walk(person: ReturnType<typeof walker>, path: Point[], progress: number) {
    // Stop on the step outside each gate, never inside the building.
    const len = path === northPath ? northLength : southLength;
    const travel = (len - 0.66) * progress;
    const { at, angle } = pointOn(path, travel / len);
    person.position.set(at[0], 0.135, at[1]);
    person.stride(travel, progress > 0 && progress < 1);
    person.rotation.y = angle;
  }
  if (bench.complete && bench.use) {
    walk(northWalker, northPath, 1);
    if (bench.use === 2) walk(southWalker, southPath, 1);
  }
  if (bench.complete) {
    actions.push(
      action('PO09-lantern-walk', 'Take the north lantern walk', () => bench.play(1), north, bench.use !== 1),
    );
    actions.push(
      action('PO09-parade', 'Send the parade down both branches', () => bench.play(2), south, bench.use !== 1),
    );
  } else {
    const choices = [
      ['north', 1, 'N', 'North direct'],
      ['north', 2, 'NF', 'North through fork'],
      ['south', 1, 'S', 'South direct'],
      ['south', 2, 'SF', 'South through fork'],
    ] as const;
    for (const [key, choice, model, label] of choices) {
      const target = bench.direct ? tools : actions;
      target.push({
        ...action(
          `PO09-${key}-${choice}`,
          label + ' · ' + (choice === 1 ? spec.direct : spec.shared + ' shared plus ' +
            (key === 'north' ? spec.north : bench.plan.shortcut ? spec.shortcut : spec.south)),
          () => bench.edit({ [key]: choice }, bench.direct ? 'route list' : 'route trace'),
          bench.direct ? undefined : models[model],
          false,
        ),
        selected: bench.plan[key] === choice,
      });
    }
    actions.push(
      action(
        'PO09-shortcut',
        bench.plan.shortcut ? 'Close the fountain shortcut' : 'Open the fountain shortcut',
        () => bench.edit({ shortcut: 1 - bench.plan.shortcut! }, 'shortcut gate'),
        shortcut,
        false,
      ),
    );
    tools.push(
      action('PO09-order', bench.plan.order ? 'South first (swap)' : 'North first (swap)', () =>
        bench.edit({ order: 1 - bench.plan.order! }, 'load order'),
      ),
    );
  }
  return {
    scene,
    actions,
    tools,
    ride:
      bench.complete && bench.use === 1
        ? { subject: northWalker, seconds: northLength / 1.65, width: 5.6 }
        : undefined,
    stableRows: true,
    focus: [0, 0, 11.2, 11.2],
    message: bench.complete
      ? `${w.distinct.length} arches light both ways. ${w.stored} stored. Tap the left gate to walk or the right for a parade.`
      : `${bench.direct ? 'Choose' : 'Tap'} a path to each gate. Each arch costs 1. ${w.distinct.length} of ${spec.start} planned. ${bench.plan.shortcut ? 'Shortcut open.' : 'Red gate opens a shortcut.'}`,
    animate(seconds) {
      const parade = bench.complete && !!bench.use;
      if (tested) {
        const count = parade ? w.powered.length : Math.min(w.powered.length, Math.floor(seconds * 2.2));
        store.show(spec.start - count);
        lanterns.forEach((light, index) => (light.visible = index < count));
      }
      if (parade) {
        walk(northWalker, northPath, Math.min(1, (seconds * 1.65) / northLength));
        if (bench.use === 2 && seconds > 0.78)
          walk(southWalker, southPath, Math.min(1, ((seconds - 0.78) * 1.65) / southLength));
        else southWalker.position.set(0.33, 0.135, 3.62);
      }
    },
  };
}
