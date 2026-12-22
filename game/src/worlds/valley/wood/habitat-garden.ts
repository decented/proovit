import * as T from 'three';
import type { Action, PlaceFrame } from '../contract';
import type { Bench, Plan } from '../bay/glasshouse/types';
import { bankFlower, bird, box, butterfly, cylinder, group, leaf, sphere } from './scenery';
import { act, board, cord, hide, ink, stamp, tag } from './field-art';
import {
  benchSeat,
  flowerPlug,
  hazel,
  meadowGrid,
  plotCell,
  pondMarker,
  ranger,
  shadeScreen,
} from './habitat-art';
import {
  adjacent,
  cellKey,
  cellName,
  clamp,
  clearingInitial,
  clearingLayout,
  clearingRun,
  clearingSpec,
  pathRun,
  pathSpec,
  turfAllocation,
  turfRun,
  turfSpec,
} from './habitat-model';

type Point = [number, number];
function gridPoint(cell: number, width: number, height: number, size: number, offZ = -0.65): Point {
  return [
    ((cell % width) - (width - 1) / 2) * size,
    (Math.floor(cell / width) - (height - 1) / 2) * size + offZ,
  ];
}
function follow(points: Point[], progress: number) {
  const steps = Math.max(1, points.length - 1);
  const phase = Math.min(steps - 0.0001, Math.max(0, progress * steps));
  const a = points[Math.floor(phase)]!,
    b = points[Math.min(points.length - 1, Math.floor(phase) + 1)]!;
  const t = phase % 1;
  return {
    x: T.MathUtils.lerp(a[0], b[0], t),
    z: T.MathUtils.lerp(a[1], b[1], t),
    angle: Math.atan2(b[0] - a[0], b[1] - a[1]),
  };
}

export function pathFrame(bench: Bench): PlaceFrame {
  const spec = pathSpec(bench.round, bench.level);
  const total = spec.width * spec.height;
  const a = clamp(bench.plan.a, -1, total - 1),
    b = clamp(bench.plan.b, -1, total - 1);
  const plan = { a, b };
  const run = pathRun(plan, spec);
  const scene = meadowGrid();
  const actions: Action[] = [],
    tools: Action[] = [];
  const point = (i: number) => gridPoint(i, spec.width, spec.height, 1.14);
  const [startX, startZ] = point(spec.start),
    [endX, endZ] = point(spec.end);
  const nextFree = a < 0 ? 'a' : b < 0 ? 'b' : undefined;
  for (let i = 0; i < total; i++) {
    const [x, z] = point(i);
    const occupied = i === spec.start || i === a || i === b;
    const model = plotCell(scene, x, z, 1.12, occupied ? '#a9bb7b' : '#c5af81');
    tag(model, cellName(i, spec.width), 0, 0.185, 0.39, 0.2, occupied ? ink.green : ink.dark);
    if (occupied) flowerPlug(model, 0, 0, i, 0.87);
    if (!bench.complete && !bench.direct && i !== spec.start && i !== spec.end) {
      const selected = i === a || i === b;
      const edit = selected
        ? () => bench.edit({ [i === a ? 'a' : 'b']: -1 }, 'flower plug')
        : () => {
            if (nextFree) bench.edit({ [nextFree]: i }, 'flower plug');
          };
      actions.push(
        act(
          `WI10-cell-${i}`,
          `${selected ? 'Lift' : 'Plant at'} ${cellName(i, spec.width)}`,
          edit,
          model,
          false,
          !selected && !nextFree,
          selected,
        ),
      );
    }
  }
  const finalHide = hide(scene, endX, endZ - 0.12, 0.57);
  finalHide.rotation.y = Math.PI / 2;
  if (bench.complete && bench.use === 2) finalHide.position.set(4.25, 0.02, -2.65);
  const poolX = endX + (endX < 0 ? -1.16 : 1.16),
    poolZ = endZ + 0.1;
  const pool = pondMarker(scene, poolX, poolZ);
  pool.scale.setScalar(0.77);
  const shelf = board(scene, -1.5, 2.85, 2.08, 1.0);
  for (let i = 0; i < Number(a < 0) + Number(b < 0); i++) flowerPlug(shelf, (i - 0.5) * 0.85, 0, 2 + i, 0.7);
  const goalSign = group(scene, 3.24, 0, 2.7);
  box(goalSign, ink.bark, 0, 0.52, 0, 0.1, 1.04, 0.12);
  box(goalSign, ink.wood, 0, 0.83, 0, 0.95, 0.4, 0.15);
  const endTag = group(goalSign, 0, 0.84, 0.085);
  endTag.rotation.x = Math.PI / 2;
  stamp(endTag, cellName(spec.end, spec.width), 0, 0, 0, 0.22);
  const positions = run.path.map(point);
  const active = bench.tested || bench.complete;
  if (active) {
    for (let i = 1; i < positions.length; i++) {
      const from = positions[i - 1]!,
        to = positions[i]!;
      cord(scene, '#c5d98e', from[0], from[1], to[0], to[1], 0.22, 0.11);
    }
    if (!run.ok && run.valid) {
      const current = run.path.at(-1)!;
      const [x, z] = point(current);
      const distant = [...run.plugs, spec.end].filter((i) => !run.reached.includes(i));
      const missing = distant[0];
      if (missing !== undefined) {
        const [dx, dz] = point(missing);
        const middleX = (x + dx) / 2,
          middleZ = (z + dz) / 2;
        cord(scene, ink.red, x, z, middleX, middleZ, 0.24, 0.07);
        box(scene, ink.red, middleX, 0.25, middleZ, 0.22, 0.03, 0.06).rotation.y = Math.PI / 4;
        box(scene, ink.red, middleX, 0.25, middleZ, 0.22, 0.03, 0.06).rotation.y = -Math.PI / 4;
      }
    }
  }
  const visitor = butterfly(scene, startX, 0.79, startZ);
  const route = bench.complete && bench.use === 2 ? [...positions, [poolX, poolZ] as Point] : positions;
  function move(t: number) {
    const p = follow(route, t);
    visitor.root.position.set(p.x, 0.76 + 0.05 * Math.sin(t * Math.PI * 3), p.z);
    visitor.root.rotation.y = p.angle;
  }
  if ((bench.tested && !bench.complete) || (bench.complete && bench.use)) move(1);
  if (bench.complete) {
    actions.push(
      act('WI10-follow', 'Follow the butterfly to the hide', () => bench.play(1), finalHide, true),
    );
    actions.push(act('WI10-pool', 'Turn the last flower towards the pool', () => bench.play(2), pool, true));
  } else if (bench.direct) {
    for (const key of ['a', 'b'] as const) {
      const other = key === 'a' ? b : a;
      const choices = [
        -1,
        ...Array.from({ length: total }, (_, i) => i).filter(
          (i) => i !== spec.start && i !== spec.end && i !== other,
        ),
      ];
      const index = Math.max(0, choices.indexOf(plan[key]));
      for (const delta of [-1, 1]) {
        const next = choices[Math.max(0, Math.min(choices.length - 1, index + delta))]!;
        tools.push(
          act(
            `WI10-${key}-${delta > 0 ? 'more' : 'less'}`,
            `Plug ${key === 'a' ? '1' : '2'} ${cellName(plan[key], spec.width)} ${delta > 0 ? '+' : '−'}`,
            () => bench.edit({ [key]: next }, 'coordinate list'),
            undefined,
            false,
            next === plan[key],
          ),
        );
      }
    }
  }
  return {
    scene,
    actions,
    tools,
    focus: [0, -0.1, 10.55, 8.0],
    message: bench.complete
      ? 'The flower chain is connected. Follow the visitor to the hide or turn it towards the pool.'
      : `Start at ${cellName(spec.start, spec.width)}; reach ${cellName(spec.end, spec.width)} with exactly two plugs. Flowers must touch along edges. ${bench.direct ? 'Choose the named cells.' : nextFree ? 'Tap empty plots to plant.' : 'Tap a planted plug to lift it.'}`,
    animate(seconds) {
      if ((bench.tested && !bench.complete) || (bench.complete && bench.use))
        move(Math.min(1, seconds / 2.9));
      visitor.wings.forEach((wing, i) => {
        wing.rotation.z = (i ? 1 : -1) * (0.48 + 0.36 * Math.sin(seconds * 15));
      });
    },
  };
}

function oakTrunk(parent: T.Group) {
  const tree = group(parent, 0, 0.14, 0);
  cylinder(tree, '#785d43', 0, 0.7, 0, 0.23, 0.34, 1.37, 10);
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    const root = box(tree, '#81684b', Math.cos(a) * 0.22, 0.07, Math.sin(a) * 0.22, 0.3, 0.11, 0.1);
    root.rotation.y = -a;
  }
  for (const side of [-1, 1]) {
    cylinder(tree, '#8e6b4a', side * 0.18, 1.02, 0, 0.1, 0.13, 0.65).rotation.z = -side * 0.65;
    sphere(tree, side < 0 ? '#61894a' : '#68964e', side * 0.17, 1.38, -0.13, 0.35, 0.28, 0.31);
  }
  return tree;
}

export function turfFrame(bench: Bench): PlaceFrame {
  const spec = turfSpec(bench.round, bench.level);
  const safe: Plan = { order: clamp(bench.plan.order, 0, 12), exclude: clamp(bench.plan.exclude, -1, 11) };
  for (let i = 0; i < 12; i++) safe[cellKey(i)] = clamp(bench.plan[cellKey(i)], 0, 1);
  const run = turfRun(safe, spec);
  const scene = meadowGrid();
  const actions: Action[] = [],
    tools: Action[] = [];
  const point = (i: number) => gridPoint(i, 4, 3, 1.12);
  const shade = new Set(spec.shade);
  for (let i = 0; i < 12; i++) {
    const [x, z] = point(i);
    const shadowed = shade.has(i),
      fitted = safe[cellKey(i)] === 1;
    const model = plotCell(scene, x, z, 1.1, shadowed ? '#81998a' : '#d8c491');
    if (shadowed)
      for (let n = 0; n < 3; n++)
        box(model, '#a0af9a', -0.28 + n * 0.22, 0.16, 0, 0.05, 0.014, 0.8).rotation.y = 0.4;
    if (i === spec.trunk) oakTrunk(model);
    if (fitted) {
      const turf = group(model, i === spec.trunk ? 0.28 : 0, 0.19, i === spec.trunk ? 0.3 : 0);
      box(turf, '#7b9f61', 0, 0.03, 0, 0.94, 0.075, 0.94);
      box(turf, '#98bb78', 0, 0.075, 0, 0.9, 0.035, 0.9);
      for (let j = 0; j < 5; j++) {
        const blade = box(
          turf,
          '#6c9a56',
          Math.sin(j * 4) * 0.35,
          0.1,
          Math.cos(j * 3) * 0.35,
          0.027,
          0.05,
          0.075,
        );
        blade.rotation.y = j * 0.59;
      }
      if (i === spec.trunk) {
        turf.rotation.z = -0.97;
        turf.position.y = 0.59;
      }
      if (bench.tested && (!shadowed || i === spec.trunk))
        box(turf, ink.red, 0, 0.11, 0.4, 0.83, 0.025, 0.06);
    } else if (bench.tested && shadowed && i !== spec.trunk)
      box(model, ink.red, 0, 0.19, 0, 0.31, 0.035, 0.06).rotation.y = 0.72;
    if (safe.exclude === i) {
      box(model, ink.gold, 0, 0.19, 0.46, 0.91, 0.035, 0.08);
      box(model, ink.gold, 0.46, 0.19, 0, 0.08, 0.035, 0.91);
    }
    tag(model, cellName(i, 4), 0, 0.19, 0.44, 0.19);
    if (!bench.complete) {
      if (bench.direct)
        actions.push(
          act(
            `WI11-exclude-${i}`,
            `Leave out ${cellName(i, 4)}`,
            () => bench.edit(turfAllocation(safe.order!, i, spec), 'excluded cell'),
            model,
            i === safe.exclude,
            false,
            i === safe.exclude,
          ),
        );
      else
        actions.push(
          act(
            `WI11-cell-${i}`,
            `${fitted ? 'Lift turf from' : 'Lay 1 m² at'} ${cellName(i, 4)}`,
            () =>
              bench.edit(
                { [cellKey(i)]: fitted ? 0 : 1, order: clamp(safe.order! + (fitted ? -1 : 1), 0, 12) },
                'turf square',
              ),
            model,
            false,
            false,
            fitted,
          ),
        );
    }
  }
  const stock = board(scene, -3.4, 2.26, 1.58, 1.27, '#bdad86');
  const waiting = Math.max(0, 12 - safe.order!);
  for (let i = 0; i < waiting; i++)
    box(
      stock,
      i % 2 ? '#89ac6a' : '#6e9460',
      ((i % 2) - 0.5) * 0.57,
      0.3 + Math.floor(i / 2) * 0.08,
      0,
      0.51,
      0.08,
      0.62,
    );
  for (let i = 0; i < run.excess; i++)
    box(
      scene,
      '#91ae72',
      3.4 + (i % 2) * 0.3,
      0.15 + Math.floor(i / 2) * 0.11,
      -0.54,
      0.55,
      0.08,
      0.55,
    ).rotation.z = 0.21;
  const sitter = benchSeat(scene, 3.68, 2.48, 0.84);
  const robin = bird(scene, 4.2, 0.4, 1.54, '#7b9ba7');
  const choice = run.expected[Math.max(0, bench.plays - 1) % Math.max(1, run.expected.length)] ?? 0;
  const [seatX, seatZ] = point(choice);
  if (bench.complete && bench.use === 1) {
    sitter.position.set(seatX, 0.24, seatZ);
    robin.position.set(seatX + 0.17, 0.81, seatZ - 0.14);
  }
  let screen: T.Group | undefined;
  if (bench.complete && bench.use === 2) {
    screen = shadeScreen(scene, 2.9, 2.6, 1.24, 2.6, 1.3);
    // A miniature cutting pattern preserves the unequal rows and the trunk hole.
    for (const i of run.expected) {
      const x = ((i % 4) - 1.5) * 0.48,
        z = (Math.floor(i / 4) - 1) * 0.33;
      box(screen, '#96ad70', x, 1.33, z, 0.45, 0.05, 0.29);
    }
  }
  const cuttingTool = group(scene, 1.55, 0, 2.77);
  cylinder(cuttingTool, ink.bark, 0, 0.05, 0, 0.45, 0.48, 0.1);
  box(cuttingTool, ink.slate, 0, 0.15, 0, 0.72, 0.045, 0.16).rotation.y = 0.5;
  box(cuttingTool, ink.wood, 0.33, 0.16, -0.18, 0.3, 0.09, 0.12).rotation.y = 0.5;
  if (bench.complete) {
    actions.push(act('WI11-bench', 'Place or move a bench on the shade', () => bench.play(1), sitter, true));
    actions.push(
      act(
        'WI11-screen',
        'Cut a screen using your turf outline',
        () => bench.play(2),
        screen ?? cuttingTool,
        true,
      ),
    );
  } else if (bench.direct) {
    for (const delta of [-1, 1])
      tools.push(
        act(
          `WI11-order-${delta > 0 ? 'more' : 'less'}`,
          `Order ${safe.order} m² ${delta > 0 ? '+' : '−'}`,
          () => bench.edit(turfAllocation(safe.order! + delta, safe.exclude!, spec), 'number'),
          undefined,
          false,
          safe.order! + delta < 0 || safe.order! + delta > 12,
        ),
      );
  } else if (run.excess) {
    tools.push(
      act('WI11-return-extra', 'Return one unused square', () =>
        bench.edit({ order: safe.order! - 1 }, 'turf rack'),
      ),
    );
  }
  if (bench.helped && !bench.complete) {
    const pattern = board(scene, 3.6, 2.7, 1.86, 1.5, '#efdeba');
    for (const i of spec.shade) {
      const px = ((i % 4) - 1.5) * 0.35,
        pz = (Math.floor(i / 4) - 1) * 0.35;
      if (i !== spec.trunk) box(pattern, '#7fa06d', px, 0.25, pz, 0.3, 0.035, 0.3);
      else box(pattern, ink.bark, px, 0.28, pz, 0.17, 0.09, 0.17);
    }
  }
  return {
    scene,
    actions,
    tools,
    focus: [0, 0, 10.8, 7.7],
    message: bench.complete
      ? `${safe.order} m² of turf fit the irregular shade. Place a bench or cut a screen from your pattern.`
      : `Each square is 1 m². Cover the shaded squares, leaving the trunk free. ${safe.order} m² ordered. ${bench.direct ? 'Set the order and mark one excluded cell.' : 'Tap a square to lay or lift turf.'}`,
    animate(seconds) {
      if (bench.complete && bench.use === 1) {
        const t = Math.min(1, seconds / 1.7);
        sitter.position.set(T.MathUtils.lerp(3.68, seatX, t), 0.24, T.MathUtils.lerp(2.48, seatZ, t));
        robin.position.set(
          T.MathUtils.lerp(4.2, seatX + 0.17, t),
          0.81 + Math.sin(Math.PI * t) * 0.75,
          T.MathUtils.lerp(1.54, seatZ - 0.14, t),
        );
      }
    },
  };
}

function openWalk(cells: number[], width: number) {
  const remaining = new Set(cells);
  let longest: number[] = [];
  while (remaining.size) {
    const start = remaining.values().next().value!;
    const component: number[] = [];
    function explore(current: number) {
      remaining.delete(current);
      component.push(current);
      for (const next of [...remaining]) {
        if (remaining.has(next) && adjacent(current, next, width)) {
          explore(next);
          component.push(current);
        }
      }
    }
    explore(start);
    if (component.length > longest.length) longest = component;
  }
  return longest;
}
function fractionName(n: number, d: number) {
  return n === 1 && d === 2 ? 'half' : n === 1 && d === 4 ? 'a quarter' : `${n}/${d}`;
}

export function clearingFrame(bench: Bench): PlaceFrame {
  const spec = clearingSpec(bench.round, bench.level);
  const safe = clearingInitial(spec);
  safe.tool = clamp(bench.plan.tool, 0, 2);
  safe.layout = clamp(bench.plan.layout, 0, 2);
  const total = spec.width * spec.height;
  for (let i = 0; i < total; i++) safe[cellKey(i)] = clamp(bench.plan[cellKey(i)], 0, 2);
  const run = clearingRun(safe, spec);
  const scene = meadowGrid();
  const actions: Action[] = [],
    tools: Action[] = [];
  const size = spec.width > 4 ? 0.99 : 1.15;
  const point = (i: number) => gridPoint(i, spec.width, spec.height, size, -0.82);
  const mats = ['Open', 'Flowers', 'Hazels'];
  for (let i = 0; i < total; i++) {
    const [x, z] = point(i),
      kind = safe[cellKey(i)]!;
    const cell = plotCell(scene, x, z, size, kind === 0 ? '#b2c38c' : kind === 1 ? '#c2af86' : '#a8ba78');
    if (kind === 1) flowerPlug(cell, 0, 0, i, size * 0.68);
    if (kind === 2) hazel(cell, 0, 0, size * 0.8);
    if (!bench.complete && !bench.direct)
      actions.push(
        act(
          `WI12-cell-${i}`,
          `${mats[safe.tool!]} on ${cellName(i, spec.width)}`,
          () => bench.edit({ [cellKey(i)]: safe.tool! }, 'seed mat'),
          cell,
          false,
          false,
          kind === safe.tool,
        ),
      );
  }
  const material: T.Group[] = [];
  for (const [i, kind] of mats.entries()) {
    const x = (i - 1) * 2.2;
    const tray = board(scene, x, 2.65, 1.54, 1.09);
    box(tray, safe.tool === i ? ink.gold : ink.cream, 0, 0.24, -0.45, 1.35, 0.05, 0.09);
    if (i === 0) box(tray, '#a9bd79', 0, 0.29, 0, 0.94, 0.11, 0.7);
    if (i === 1) flowerPlug(tray, 0, 0, 2, 0.92);
    if (i === 2) hazel(tray, 0, 0, 0.85);
    tag(tray, [run.open, run.flowers, run.hazels][i]!, 0, 0.32, 0.38, 0.25);
    material.push(tray);
    if (!bench.complete && !bench.direct)
      actions.push(
        act(
          `WI12-tool-${i}`,
          `Choose ${kind.toLowerCase()} mat`,
          () => bench.edit({ tool: i }, 'mat selection'),
          tray,
          true,
          false,
          safe.tool === i,
        ),
      );
  }
  const observation = hide(scene, 4.17, -0.44, 0.82);
  observation.rotation.y = -Math.PI / 2;
  const visitor = ranger(scene, -4.3, 1.88);
  const path = openWalk(
    Array.from({ length: total }, (_, i) => i).filter((i) => safe[cellKey(i)] === 0),
    spec.width,
  ).map(point);
  function walk(progress: number) {
    if (!path.length) return;
    const p = follow(path, progress);
    visitor.position.set(p.x, 0.23, p.z);
    visitor.rotation.y = p.angle;
  }
  if (bench.complete && bench.use === 1) walk(1);
  if (bench.complete && bench.use === 2) {
    const side = (bench.plays - 1) % 4;
    const edges: [number, number, number][] = [
      [-4.15, -0.65, Math.PI / 2],
      [0, -3.72, 0],
      [4.15, -0.65, -Math.PI / 2],
      [3.9, 2.25, -2.25],
    ];
    const chosen = edges[side]!;
    observation.position.set(chosen[0], 0, chosen[1]);
    observation.rotation.y = chosen[2];
  }
  const planLever = group(scene, 3.32, 0.08, 2.77);
  cylinder(planLever, ink.bark, 0, 0.13, 0, 0.26, 0.31, 0.26);
  box(planLever, ink.gold, 0, 0.32, 0, 0.65, 0.12, 0.14).rotation.y = safe.layout! * 1.01;
  function allocate(flowers: number, hazels: number, layout: number) {
    const next = clearingLayout(spec, flowers, hazels, layout);
    next.tool = safe.tool!;
    bench.edit(next, bench.direct ? 'number and layout' : 'mat layout');
  }
  if (bench.complete) {
    actions.push(act('WI12-walk', 'Walk through the open spaces', () => bench.play(1), visitor, true));
    actions.push(
      act('WI12-hide', 'Move the hide to another boundary', () => bench.play(2), observation, true),
    );
  } else {
    if (bench.direct) {
      for (const [kind, count] of [
        ['flowers', run.flowers],
        ['hazels', run.hazels],
      ] as const) {
        for (const delta of [-1, 1])
          tools.push(
            act(
              `WI12-${kind}-${delta > 0 ? 'more' : 'less'}`,
              `${kind} ${count} ${delta > 0 ? '+' : '−'}`,
              () =>
                allocate(
                  run.flowers + (kind === 'flowers' ? delta : 0),
                  run.hazels + (kind === 'hazels' ? delta : 0),
                  safe.layout!,
                ),
              undefined,
              false,
              count + delta < 0 || run.flowers + run.hazels + delta > total,
            ),
          );
      }
    }
    actions.push(
      act(
        'WI12-layout',
        'Try another mat layout',
        () => allocate(run.flowers, run.hazels, (safe.layout! + 1) % 3),
        planLever,
        !bench.direct,
      ),
    );
  }
  if (bench.helped && !bench.complete) {
    const strip = board(scene, -3.82, -2.18, 1.16, 2.28, '#eee1c1');
    const divisions = Math.max(spec.fd, spec.hd);
    for (let i = 0; i < total; i++) {
      const row = Math.floor(i / Math.ceil(total / divisions)),
        col = i % Math.ceil(total / divisions);
      box(
        strip,
        row % 2 ? '#bdc7a2' : '#d2d7b2',
        -0.35 + col * 0.22,
        0.25,
        -0.93 + (row * 1.85) / divisions,
        0.18,
        0.04,
        1.5 / divisions,
      );
    }
  }
  return {
    scene,
    actions,
    tools,
    focus: [0, -0.14, 11.2, 8.55],
    message: bench.complete
      ? `${run.flowers} flower spaces, ${run.hazels} hazels, ${run.open} open. Walk your clearing or move the hide.`
      : `Of ${total} spaces, give ${fractionName(spec.fn, spec.fd)} to flowers and ${fractionName(spec.hn, spec.hd)} to hazels. Leave the rest open. Now ${run.flowers}, ${run.hazels}, ${run.open}.`,
    animate(seconds) {
      if (bench.complete && bench.use === 1) walk(Math.min(1, seconds / Math.max(2.1, path.length * 0.45)));
    },
  };
}
