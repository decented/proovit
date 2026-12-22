import { pavingMotion } from './pavingMotion';
import {wharfEdges} from './measure-art';
import * as T from 'three';
import type { Action, PlaceFrame } from '../../contract';
import { box, brass, cream, cylinder, darkWood, group, navy, red, strut, teal, wood } from '../scenery';
import type { Bench, Brief, Plan } from './types';

// Each model uses countable whole pieces. Over-allocation is shown by empty
// slots or a real overhang, so a failed trial is still a useful construction.
const stoneColours = ['#ccc2aa', '#dbcfb8', '#b7ae9e', '#cec2ac'];
const green = '#609153';
const chalk = '#f1e1b1';
const glass = '#83c3bd';
const paintColours = [teal, red, '#e7b454'];

function problem<T>(round: number, level: number, variants: readonly (readonly T[])[]): T {
  const tier = variants[Math.max(0, Math.min(variants.length - 1, level - 1))]!;
  return tier[round % tier.length]!;
}

function control(id: string, label: string, run: () => void, object?: T.Group): Action {
  return { id, label, run, object, instant: true };
}

function site(name: string) {
  const scene = new T.Group();
  scene.name = name;
  // Avoid one giant triangle crossing the camera and hiding the paving grid
  // when the narrow portrait view clips the foreground.
  const grass = new T.Mesh(
    new T.PlaneGeometry(80, 80, 16, 16),
    new T.MeshStandardMaterial({ color: '#93b878', roughness: 0.85 }),
  );
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.04;
  grass.receiveShadow = true;
  scene.add(grass);
  box(scene, '#ceb189', 0, 0.015, 0, 10.9, 0.03, 9.2);
  box(scene, '#aca58e', 0, 0.04, -4.72, 12.4, 0.08, 0.42);
  box(scene, '#65adb5', 0, -0.035, -8, 18, 0.06, 6);
  for (let i = 0; i < 21; i++) {
    const x = -6 + i * 0.6;
    box(scene, i % 2 ? '#d0c4ac' : '#b9b09d', x, 0.115, -4.67, 0.57, 0.16, 0.44);
    if (i % 3 === 1) {
      box(scene, darkWood, x, 0.42, -4.89, 0.14, 0.84, 0.14);
      box(scene, cream, x, 0.86, -4.89, 0.22, 0.1, 0.22);
    }
  }
  for (const x of [-5.6, 5.6]) {
    for (let i = 0; i < 6; i++) {
      box(scene, darkWood, x, 0.38, -3.7 + i * 1.3, 0.15, 0.76, 0.15);
      if (i < 5) box(scene, wood, x, 0.45, -3.05 + i * 1.3, 0.09, 0.16, 1.16);
    }
    for (let i = 0; i < 4; i++) seedling(scene, x * 1.02, 0, 2.8 - i * 1.86, i);
  }
  wharfEdges(scene,false);
  return scene;
}

function seedling(parent: T.Object3D, x: number, y: number, z: number, i: number) {
  const plant = group(parent, x, y, z);
  cylinder(plant, '#bb7654', 0, 0.12, 0, 0.13, 0.23, 0.19);
  cylinder(plant, darkWood, 0, 0.24, 0, 0.16, 0.035);
  cylinder(plant, green, 0, 0.37, 0, 0.018, 0.31);
  for (const side of [-1, 1]) {
    const leaf = box(plant, i % 2 ? '#7ba55e' : green, side * 0.08, 0.37, 0, 0.17, 0.04, 0.12);
    leaf.rotation.z = side * 0.37;
  }
  cylinder(plant, i % 3 ? '#9ac56d' : '#dcb34c', 0, 0.51, 0, 0.066, 0.08, 0.035);
  return plant;
}

function cart(parent: T.Object3D) {
  const trolley = group(parent);
  trolley.name = 'Milo’s seedling trolley';
  const wheels: T.Group[] = [];
  box(trolley, teal, 0, 0.28, 0, 0.52, 0.14, 0.77);
  box(trolley, wood, 0, 0.375, 0, 0.48, 0.055, 0.71);
  for (const side of [-1, 1]) {
    for (const z of [-0.25, 0.25]) {
      const wheel = group(trolley, side * 0.27, 0.15, z);
      wheel.name = 'Trolley wheel';
      cylinder(wheel, navy, 0, 0, 0, 0.15, 0.085).rotation.z = Math.PI / 2;
      cylinder(wheel, brass, side * .052, 0, 0, 0.067, 0.025).rotation.z = Math.PI / 2;
      for (const angle of [0, Math.PI / 3, -Math.PI / 3])
        box(wheel, cream, side * .046, 0, 0, .012, .242, .024).rotation.x = angle;
      wheels.push(wheel);
    }
    box(trolley, darkWood, side * 0.22, 0.43, 0.34, 0.065, 0.16, 0.66).rotation.x = -0.35;
  }
  box(trolley, darkWood, 0, 0.59, 0.62, 0.52, 0.065, 0.065);
  seedling(trolley, -0.11, 0.42, -0.14, 0).scale.setScalar(0.78);
  seedling(trolley, 0.11, 0.42, 0.09, 1).scale.setScalar(0.73);
  // The handle is at +Z, so forward travel is along the local -Z axis.
  return { trolley, roll(distance: number) {
    for (const wheel of wheels) wheel.rotation.x = -distance / .15;
  } };
}

// BU07 · Paving an apron. The marked turning square stays attached to the
// selected corner of the worksite; the test uses the real paved dimensions.
const pavingProblems = [
  [
    { stock: 12, turn: 3 },
    { stock: 16, turn: 3 },
    { stock: 15, turn: 3 },
  ],
  [
    { stock: 20, turn: 4 },
    { stock: 18, turn: 3 },
    { stock: 24, turn: 4 },
  ],
  [
    { stock: 24, turn: 4 },
    { stock: 30, turn: 5 },
    { stock: 28, turn: 4 },
  ],
] as const;
const pavingProblem = (round: number, level: number) =>
  problem<{ stock: number; turn: number }>(round, level, pavingProblems);
const maxSide = 7;
const slabSize = 0.82;

function dimensions(plan: Plan) {
  return { rows: plan.rows!, columns: plan.columns!, corner: plan.corner! };
}

function paveCheck(plan: Plan, round: number, level: number) {
  const { stock, turn } = pavingProblem(round, level);
  const { rows, columns, corner } = dimensions(plan);
  const legal =
    [rows, columns].every((n) => Number.isInteger(n) && n > 0 && n <= maxSide) &&
    Number.isInteger(corner) &&
    corner >= 0 &&
    corner <= 3;
  const area = rows * columns;
  const exact = legal && area === stock;
  const fit = legal && rows >= turn && columns >= turn;
  let feedback = `${rows} rows of ${columns} make ${area} m². The cart can turn.`;
  if (!legal) feedback = 'Choose two whole side lengths and a corner.';
  else if (area > stock)
    feedback = `Your ${area} m² plan needs ${area - stock} more slabs. The bare squares need changing.`;
  else if (area < stock) feedback = `${area} m² paved. ${stock - area} slabs are still in the stack.`;
  else if (!fit)
    feedback = `All ${stock} m² are paved, but the ${turn} × ${turn} turning square sticks out. Change the shape.`;
  return { ok: exact && fit, skills: { area: exact, fit }, feedback };
}

function slab(parent: T.Object3D, x: number, y: number, z: number, colour: string, size = slabSize) {
  const tile = group(parent, x, y, z);
  box(tile, '#8c897d', 0, 0.045, 0, size - 0.025, 0.09, size - 0.025);
  box(tile, colour, 0, 0.105, 0, size - 0.08, 0.05, size - 0.08);
  return tile;
}

function outline(parent: T.Object3D, x: number, z: number, size: number, colour: string, height = 0.07) {
  for (const side of [-1, 1]) {
    box(parent, colour, x + side * size * 0.5, height, z, 0.045, 0.025, size);
    box(parent, colour, x, height, z + side * size * 0.5, size, 0.025, 0.045);
  }
}

function paveFrame(bench: Bench): PlaceFrame {
  const { stock, turn } = pavingProblem(bench.round, bench.level);
  const { rows, columns, corner } = dimensions(bench.plan);
  const scene = site('The glasshouse turning apron');
  const actions: Action[] = [],
    tools: Action[] = [];
  const originX = -4.45,
    originZ = -3.62;
  const signX = corner % 3 === 0 ? 1 : -1;
  const signZ = corner < 2 ? 1 : -1;
  const startX = originX + (signX < 0 ? (maxSide - 1) * slabSize : 0);
  const startZ = originZ + (signZ < 0 ? (maxSide - 1) * slabSize : 0);
  const spot = (r: number, c: number): [number, number] => [
    startX + c * signX * slabSize,
    startZ + r * signZ * slabSize,
  ];
  const paved: T.Group[] = [];
  box(
    scene,
    '#bea17c',
    originX + ((maxSide - 1) * slabSize) / 2,
    0.06,
    originZ + ((maxSide - 1) * slabSize) / 2,
    maxSide * slabSize + 0.15,
    0.12,
    maxSide * slabSize + 0.15,
  );
  for (let r = 0; r < maxSide; r++) {
    for (let c = 0; c < maxSide; c++) {
      const [x, z] = spot(r, c);
      outline(scene, x, z, slabSize - 0.06, '#dcbd93', 0.13);
      if (r >= rows || c >= columns) continue;
      if (r * columns + c >= stock) {
        outline(scene, x, z, slabSize - 0.11, red, 0.15);
        continue;
      }
      const mosaic = bench.complete && bench.use === 2;
      const colour = mosaic
        ? paintColours[(r + c + bench.plays) % paintColours.length]!
        : stoneColours[(r * 5 + c) % 4]!;
      const tile = slab(scene, x, 0.12, z, colour);
      tile.name = `Slab row ${r + 1} column ${c + 1}`;
      paved.push(tile);
    }
  }
  // A dotted chalk envelope is visible even before testing. Its red portion
  // over unpaved ground makes a narrow-but-equal-area rectangle recognisable.
  for (let n = 0; n < turn; n++) {
    for (const side of [0, turn - 1]) {
      for (const [r, c, across] of [
        [side, n, true],
        [n, side, false],
      ] as const) {
        const [x, z] = spot(r, c);
        box(
          scene,
          bench.tested && (r >= rows || c >= columns || r * columns + c >= stock) ? red : chalk,
          x,
          0.27,
          z,
          across ? slabSize * 0.56 : 0.055,
          0.035,
          across ? 0.055 : slabSize * 0.56,
        );
      }
    }
  }
  // Stack the slabs still waiting to be laid. Nothing is consumed by changing the plan.
  const spare = Math.max(0, stock - rows * columns);
  const stack = group(scene, 3.22, 0, -1.26);
  box(stack, darkWood, 0, 0.08, 0, 2.25, 0.16, 2.38);
  for (let i = 0; i < spare; i++)
    slab(
      stack,
      ((i % 3) - 1) * 0.64,
      0.17 + Math.floor(i / 9) * 0.14,
      ((Math.floor(i / 3) % 3) - 1) * 0.65,
      stoneColours[i % 4]!,
      0.62,
    );
  const { trolley, roll } = cart(scene);
  const [firstX, firstZ] = spot(0, 0);
  const [turnX, turnZ] = spot(turn - 1, turn - 1);
  const traversable = (r: number, c: number) => r < rows && c < columns && r * columns + c < stock;
  let safeProgress = 1;
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < turn; i++) {
      const r = [0, i, turn - 1, turn - 1 - i][side]!;
      const c = [i, turn - 1, turn - 1 - i, 0][side]!;
      // Stop on the last sound slab. The front axle sits 0.25 ahead of the centre.
      if (!traversable(r, c))
        safeProgress = Math.min(safeProgress, (side + Math.max(0, i - 0.9) / (turn - 1)) / 4);
    }
  }
  function drive(progress: number) {
    const pose = pavingMotion(firstX, firstZ, turnX, turnZ, progress);
    trolley.position.set(pose.x, .25, pose.z);
    trolley.rotation.y = pose.yaw + Math.PI;
    roll(pose.distance);
  }
  const lap = bench.complete && bench.use === 1;
  const going = bench.tested || lap;
  if (going) drive(safeProgress);
  else trolley.position.set(3.2, 0.03, 1.35);
  const compare = group(scene, 3.25, 0, 2.36);
  cylinder(compare, navy, 0, 0.14, 0, 0.33, 0.28);
  cylinder(compare, brass, 0, 0.32, 0, 0.19, 0.13);
  box(compare, red, 0, 0.43, 0, 0.7, 0.09, 0.15).rotation.y = 0.53;
  if (bench.complete) {
    // Bring the paints alongside the turn when driving. Keep both controls
    // in view even when the child starts from the far corner of the apron.
    const dye = lap
      ? group(scene, (firstX + turnX) / 2, rows > turn ? .25 : .12, turnZ + signZ * slabSize)
      : group(scene, 3.3, 0, -1.5);
    for (let i = 0; i < 3; i++) {
      cylinder(dye, paintColours[i]!, (i - 1) * 0.45, 0.19, 0, 0.18, 0.37);
      cylinder(dye, cream, (i - 1) * 0.45, 0.39, 0, 0.2, 0.045);
    }
    actions.push({
      ...control('BU07-drive', 'Drive a turning lap', () => bench.play(1), trolley),
      pinHeight: 1.48,
      pin: true,
    });
    actions.push({
      ...control('BU07-mosaic', 'Change the paving mosaic', () => bench.play(2), dye),
      pin: true,
    });
  } else {
    for (const key of ['rows', 'columns'] as const) {
      for (let i = 1; i <= maxSide; i++) {
        const [x, z] = key === 'rows' ? spot(i - 1, 0) : spot(0, i - 1);
        const peg = group(
          scene,
          x - (key === 'rows' ? signX * 0.62 : 0),
          0,
          z - (key === 'columns' ? signZ * 0.62 : 0),
        );
        cylinder(peg, navy, 0, 0.14, 0, 0.12, 0.26);
        cylinder(peg, bench.plan[key] === i ? red : brass, 0, 0.29, 0, 0.24, 0.09);
        if (!bench.direct)
          actions.push({
            ...control(`BU07-${key}-${i}`, `Lay ${i} ${key}`, () => bench.edit({ [key]: i }, 'pegs'), peg),
            selected: bench.plan[key] === i,
            pin: i === (bench.plan[key] === maxSide ? maxSide - 1 : bench.plan[key]! + 1),
            pinHeight: 0.45,
          });
      }
      if (bench.direct) {
        for (const step of [-1, 1])
          tools.push({
            ...control(
              `BU07-${key}-${step < 0 ? 'less' : 'more'}`,
              `${key === 'rows' ? 'Rows' : 'Columns'} ${bench.plan[key]} ${step < 0 ? '−' : '+'}`,
              () => bench.edit({ [key]: bench.plan[key]! + step }, 'number'),
            ),
            disabled: step < 0 ? bench.plan[key] === 1 : bench.plan[key] === maxSide,
          });
      }
    }
    const rotate = control(
      'BU07-rotate',
      'Rotate rectangle',
      () => bench.edit({ rows: columns, columns: rows }, 'rotate'),
      compare,
    );
    const changeCorner = control('BU07-corner', 'Place at next corner', () =>
      bench.edit({ corner: (corner + 1) % 4 }, 'corner'),
    );
    actions.push({ ...rotate, pin: true });
    tools.push({ ...rotate, id: 'BU07-rotate-tool', object: undefined }, changeCorner);
  }
  return {
    scene,
    actions,
    tools,
    focus: lap
      ? [(firstX + turnX) / 2, (firstZ + turnZ) / 2 + signZ * .34, turn + 1.3, turn + 2.5]
      : [-0.2, -0.45, 11.5, 9.5],
    message: bench.complete
      ? 'Your turning apron is ready. Drive the trolley or make a mosaic.'
      : `${stock} slabs, 1 m² each. Fit a ${turn} × ${turn} turn. ${rows} ${rows === 1 ? 'row' : 'rows'} × ${columns} ${columns === 1 ? 'column' : 'columns'}. ${bench.direct ? 'Set the side lengths.' : 'Tap the brass pegs along both edges.'}`,
    animate(seconds) {
      if (going) drive(Math.min(seconds / 3.3, safeProgress));
      if (bench.complete && bench.use === 2) {
        paved.forEach((tile, i) => {
          tile.position.y = 0.12 + Math.max(0, 1 - Math.abs(seconds * 7 - i * 0.35)) * 0.13;
        });
      }
    },
  };
}

// BU08 · Fixed-size groups. A sleeve with a hole is a visibly unfinished
// group. Children can move whole groups or pack and unpack individual hinges.
const hingeProblems = [
  [
    { total: 14, size: 4 },
    { total: 11, size: 3 },
    { total: 13, size: 3 },
  ],
  [
    { total: 17, size: 5 },
    { total: 18, size: 4 },
    { total: 22, size: 5 },
  ],
  [
    { total: 23, size: 5 },
    { total: 26, size: 6 },
    { total: 29, size: 6 },
  ],
] as const;
const hingeProblem = (round: number, level: number) =>
  problem<{ total: number; size: number }>(round, level, hingeProblems);
const sleeveKeys = ['s0', 's1', 's2', 's3', 's4'] as const;

function packed(plan: Plan) {
  return sleeveKeys.reduce((sum, key) => sum + plan[key]!, 0) + plan.loose!;
}
function hingeCheck(plan: Plan, round: number, level: number) {
  const { total, size } = hingeProblem(round, level);
  const sleeves = sleeveKeys.map((key) => plan[key]!);
  const loose = plan.loose!;
  const used = packed(plan);
  const partial = sleeves.find((n) => n > 0 && n < size);
  const full = sleeves.filter((n) => n === size).length;
  const ok =
    Number.isInteger(loose) &&
    loose >= 0 &&
    loose < size &&
    sleeves.every((n) => n === 0 || n === size) &&
    used === total;
  let feedback = `${full} sealed sleeves of ${size}; ${loose} spare ${loose === 1 ? 'hinge' : 'hinges'} for the tin.`;
  if (!ok) {
    if (
      !sleeves.every((n) => Number.isInteger(n) && n >= 0 && n <= size) ||
      !Number.isInteger(loose) ||
      loose < 0 ||
      used > total
    )
      feedback = 'Use only the hinges in the rack.';
    else if (partial !== undefined)
      feedback = `A sleeve has ${size - partial} empty ${size - partial === 1 ? 'slot' : 'slots'}. Finish it or put those hinges in the spares tin.`;
    else if (loose >= size) feedback = `${loose} loose hinges. There is enough for another complete sleeve.`;
    else if (used < total)
      feedback = `${total - used} hinges still on the strip. Pack them or put any spares in the tin.`;
    else feedback = 'Check the loose hinges and sleeve seals.';
  }
  return { ok, feedback, skills: { groups: ok } };
}

function hinge(parent: T.Object3D, x: number, y: number, z: number, scale = 1) {
  const h = group(parent, x, y, z);
  h.scale.setScalar(scale);
  for (const side of [-1, 1]) {
    box(h, brass, side * 0.075, 0.023, 0, 0.135, 0.035, 0.23);
    for (const dz of [-0.065, 0.065]) cylinder(h, '#815f34', side * 0.095, 0.046, dz, 0.021, 0.014);
  }
  cylinder(h, '#8f794d', 0, 0.048, 0, 0.038, 0.29).rotation.x = Math.PI / 2;
  return h;
}

function rack(parent: T.Object3D, x: number, z: number, w: number, d: number) {
  const table = group(parent, x, 0, z);
  for (const a of [-1, 1])
    for (const b of [-1, 1])
      box(table, darkWood, a * (w / 2 - 0.14), 0.32, b * (d / 2 - 0.14), 0.14, 0.64, 0.15);
  box(table, darkWood, 0, 0.6, 0, w + 0.05, 0.12, d + 0.05);
  box(table, wood, 0, 0.69, 0, w + 0.11, 0.12, d + 0.11);
  return table;
}

function gate(parent: T.Object3D, x: number, z: number, count: number) {
  const frame = group(parent, x, 0, z);
  const swing = group(frame, -0.55, 0.13, 0);
  for (const side of [-1, 1]) {
    box(frame, darkWood, side * 0.59, 0.68, 0, 0.13, 1.36, 0.15);
    box(frame, cream, side * 0.59, 1.4, 0, 0.2, 0.13, 0.21);
  }
  for (let p = 0; p < 6; p++)
    box(swing, p % 2 ? '#cd9a62' : '#bd8756', 0.125 + p * 0.17, 0.6, 0, 0.13, 1.17, 0.09);
  for (const h of [0.22, 0.87]) box(swing, darkWood, 0.53, h, 0.065, 1.08, 0.13, 0.08);
  strut(swing, darkWood, new T.Vector3(0.04, 0.22, 0.09), new T.Vector3(1.02, 0.89, 0.09), 0.075);
  for (let i = 0; i < count; i++) {
    const fitting = hinge(swing, 0.05, 0.15 + (i * 0.82) / Math.max(1, count - 1), 0.12, 0.66);
    fitting.rotation.x = Math.PI / 2;
  }
  box(swing, brass, 1, 0.66, 0.11, 0.12, 0.07, 0.08);
  return { frame, swing };
}

function hingeFrame(bench: Bench): PlaceFrame {
  const { total, size } = hingeProblem(bench.round, bench.level);
  const scene = site('The hinge workshop and gate row');
  const actions: Action[] = [],
    tools: Action[] = [];
  const remaining = Math.max(0, total - packed(bench.plan));
  const loose = bench.plan.loose!;
  const tin = group(scene, 3.68, 0.16, 2.46);
  cylinder(tin, teal, 0, 0.22, 0, 0.39, 0.43, 0.46);
  cylinder(tin, navy, 0, 0.44, 0, 0.47, 0.08);
  for (let i = 0; i < loose; i++) {
    const item = hinge(
      tin,
      ((i % 3) - 1) * 0.22,
      0.49 + Math.floor(i / 3) * 0.065,
      ((Math.floor(i / 3) % 2) - 0.5) * 0.2,
      0.8,
    );
    item.rotation.y = i * 0.23;
  }
  const full = sleeveKeys.filter((key) => bench.plan[key] === size).length;
  if (bench.complete) {
    const swings: T.Group[] = [];
    const painted = bench.use === 2 && full > 0 ? (bench.plays - 1) % full : -1;
    let signObject: T.Group | undefined;
    for (let i = 0; i < full; i++) {
      const x = (i - (full - 1) / 2) * 1.9;
      const installed = gate(scene, x, -0.9, size);
      const { frame, swing } = installed;
      frame.name = `Completed gate ${i + 1}`;
      swings.push(swing);
      if (bench.use === 1) swing.rotation.y = -Math.PI * 0.5;
      if (painted === i) {
        box(swing, paintColours[bench.plays % 3]!, 0.58, 0.68, 0.16, 0.57, 0.28, 0.08);
        box(swing, cream, 0.58, 0.68, 0.21, 0.29, 0.06, 0.02);
      }
      signObject ??= frame;
      // Each gate opens to a seedling bed and a strip of footpath.
      box(scene, '#bcb097', x, 0.035, -.56, 1.25, 0.01, 6.26);
      seedling(scene, x - 0.36, 0.04, -3.35, i);
      seedling(scene, x + 0.36, 0.04, -3.35, i + 1);
    }
    const { trolley, roll } = cart(scene);
    trolley.position.set((Math.floor(full / 2) - (full - 1) / 2) * 1.9, 0.04, bench.use === 1 ? -2.7 : 1.9);
    const paint = group(scene, 2.2, 0, 2.4);
    box(paint, darkWood, 0, 0.24, 0, 0.85, 0.5, 0.53);
    box(paint, cream, 0, 0.52, 0, 0.9, 0.1, 0.58);
    for (let i = 0; i < 3; i++) cylinder(paint, paintColours[i]!, (i - 1) * 0.24, 0.72, 0, 0.11, 0.25);
    actions.push({
      ...control('BU08-open', 'Swing the new gates', () => bench.play(1), signObject),
      pin: true,
    });
    actions.push({ ...control('BU08-sign', 'Paint a gate sign', () => bench.play(2), paint), pin: true });
    return {
      scene,
      actions,
      focus: [0, -0.4, full * 1.9 + 1.1, 7.7],
      message: `${full} gates hung. ${loose} spare hinges are saved. Open the gates or paint a sign.`,
      animate(seconds) {
        if (bench.use !== 1) return;
        for (const [i, wing] of swings.entries())
          wing.rotation.y = -Math.PI * 0.5 * Math.min(1, Math.max(0, seconds - i * 0.21));
        const start = 1 + Math.floor(full / 2) * .21;
        const u = Math.min(1, Math.max(0, (seconds - start) / 1.55));
        const travel = u * u * (3 - 2 * u);
        trolley.position.z = T.MathUtils.lerp(1.9, -2.7, travel);
        roll(4.6 * travel);
      },
    };
  }
  const stock = rack(scene, 0, 2.38, 5.6, 1.65);
  box(stock, '#a89c86', 0, 0.79, 0, 5.32, 0.055, 1.43);
  for (let i = 0; i < remaining; i++)
    hinge(stock, -2.38 + (i % 10) * 0.51, 0.83, -0.47 + Math.floor(i / 10) * 0.44, 1.06);
  const settling: T.Group[] = [];
  const nextSleeve = sleeveKeys.find((key) => bench.plan[key]! < size);
  for (const [i, key] of sleeveKeys.entries()) {
    const n = bench.plan[key]!;
    const x = i < 3 ? (i - 1) * 3.25 : (i - 3.5) * 3.25;
    const z = i < 3 ? -3.11 : -0.72;
    const stand = rack(scene, x, z, 2.65, 1.45);
    const sleeve = group(stand, 0, 0.77, 0);
    sleeve.name = `Sleeve ${i + 1}`;
    box(sleeve, teal, 0, 0.06, 0, 2.37, 0.12, 0.77);
    for (const side of [-1, 1]) box(sleeve, navy, 0, 0.17, side * 0.38, 2.42, 0.18, 0.065);
    for (let j = 0; j < size; j++) {
      const px = -1.1 + ((j + 0.5) * 2.2) / size;
      box(
        sleeve,
        j < n ? '#d8caa3' : bench.tested && n > 0 ? '#ecd1a2' : '#9eb5a8',
        px,
        0.14,
        0,
        2.2 / size - 0.035,
        0.045,
        0.65,
      );
      if (j < n) {
        const fitted = hinge(sleeve, px, 0.19, 0, Math.min(1.1, 4.7 / size));
        if (j === n - 1) settling.push(fitted);
      } else if (bench.tested && n > 0) {
        box(sleeve, red, px, 0.18, 0, 0.21, 0.025, 0.035).rotation.y = 0.65;
        box(sleeve, red, px, 0.18, 0, 0.21, 0.025, 0.035).rotation.y = -0.65;
      }
    }
    const latch = group(stand, 0.94, 0.9, 0.57);
    box(latch, n === size ? green : red, 0, 0, 0, 0.38, 0.14, 0.28);
    cylinder(latch, brass, 0, 0.09, 0, 0.075, 0.09);
    if (!bench.direct) {
      actions.push({
        ...control(
          `BU08-pack-${i}`,
          `Sleeve ${i + 1}: ${n}/${size}. Add hinge`,
          () => bench.edit({ [key]: n + 1 }, 'sleeve'),
          sleeve,
        ),
        disabled: n >= size || remaining === 0,
        pin: key === nextSleeve && remaining > 0,
        pinHeight: 0.45,
      });
      actions.push({
        ...control(
          `BU08-unpack-${i}`,
          `Return hinge from sleeve ${i + 1}`,
          () => bench.edit({ [key]: n - 1 }, 'sleeve'),
          latch,
        ),
        disabled: n === 0,
      });
    }
  }
  if (!bench.direct) {
    actions.push({
      ...control(
        'BU08-spare',
        `Put hinge in spares tin (${loose})`,
        () => bench.edit({ loose: loose + 1 }, 'tin'),
        tin,
      ),
      disabled: remaining === 0,
      pin: true,
    });
    tools.push({
      ...control('BU08-return-spare', `Return spare hinge (${loose})`, () =>
        bench.edit({ loose: loose - 1 }, 'tin'),
      ),
      disabled: loose === 0,
    });
  } else {
    // The manifest chooses a number of sleeves. If the child orders too many,
    // the real stock runs out and the last sleeve is shown with unfilled holes.
    const requested = sleeveKeys.filter((key) => bench.plan[key]! > 0).length;
    const choose = (count: number) => {
      let available = total - loose;
      const next: Plan = {};
      for (const [i, key] of sleeveKeys.entries()) {
        next[key] = i < count ? Math.max(0, Math.min(size, available)) : 0;
        available -= next[key]!;
      }
      bench.edit(next, 'number');
    };
    for (const amount of [-1, 1]) {
      tools.push({
        ...control(
          `BU08-sleeves-${amount < 0 ? 'less' : 'more'}`,
          `${requested} sleeves ${amount < 0 ? '−' : '+'}`,
          () => choose(requested + amount),
        ),
        disabled: amount < 0 ? requested === 0 : requested === sleeveKeys.length || remaining === 0,
      });
      tools.push({
        ...control(
          `BU08-loose-${amount < 0 ? 'less' : 'more'}`,
          `${loose} loose ${amount < 0 ? '−' : '+'}`,
          () => bench.edit({ loose: loose + amount }, 'number'),
        ),
        disabled: amount < 0 ? loose === 0 : remaining === 0,
      });
    }
  }
  return {
    scene,
    actions,
    tools,
    focus: [0, -0.32, 11.1, 8.2],
    message: `Pack ${total} hinges in sleeves of ${size}. ${remaining} left on the strip. ${bench.direct ? 'Choose sleeves and loose hinges.' : 'Tap a sleeve to pack, its latch to lift.'}`,
    animate(seconds) {
      for (const fitting of settling) fitting.position.y = 0.19 + Math.max(0, 0.3 - seconds * 1.3);
    },
  };
}

// BU09 · Equal shares. Count and layout are independent: a new mullion
// arrangement changes the way light lands but keeps the same panes in each frame.
const paneProblems = [
  [
    { panes: 12, across: 2 },
    { panes: 9, across: 3 },
    { panes: 15, across: 5 },
  ],
  [
    { panes: 18, across: 2 },
    { panes: 24, across: 2 },
    { panes: 21, across: 7 },
  ],
  [
    { panes: 27, across: 3 },
    { panes: 30, across: 2 },
    { panes: 24, across: 4 },
  ],
] as const;
const paneProblem = (round: number, level: number) =>
  problem<{ panes: number; across: number }>(round, level, paneProblems);
const frameKeys = ['f0', 'f1', 'f2'] as const;

function paneCount(plan: Plan) {
  return frameKeys.reduce((sum, key) => sum + plan[key]!, 0);
}

function paneCheck(plan: Plan, round: number, level: number) {
  const { panes } = paneProblem(round, level);
  const counts = frameKeys.map((key) => plan[key]!);
  const used = paneCount(plan);
  const share = panes / 3;
  const legal = counts.every((n) => Number.isInteger(n) && n >= 0) && [0, 1].includes(plan.layout!);
  const ok = legal && counts.every((n) => n === share);
  let feedback = `All three frames have ${share} panes. Light reaches every bed.`;
  if (!legal || used > panes) feedback = 'Use whole panes from the rack in one of the two inserts.';
  else if (used < panes)
    feedback = `${panes - used} panes are still on the rack. Share all ${panes} between the three frames.`;
  else if (!ok)
    feedback = `The frames have ${counts.join(', ')} panes. Move panes from the overhang to the empty spaces.`;
  return { ok, feedback, skills: { sharing: ok } };
}

function plantBed(parent: T.Object3D, x: number, z: number) {
  const bed = group(parent, x, 0, z);
  box(bed, '#805b40', 0, 0.16, 0, 2.2, 0.32, 1.1);
  box(bed, '#9e734d', 0, 0.33, 0, 2.08, 0.08, 0.99);
  for (let i = 0; i < 5; i++) seedling(bed, (i - 2) * 0.36, 0.34, 0, i).scale.setScalar(0.87);
  for (const side of [-1, 1]) {
    box(bed, wood, side * 1.05, 0.36, 0, 0.13, 0.16, 1.16);
    box(bed, wood, 0, 0.36, side * 0.52, 2.23, 0.16, 0.13);
  }
  return bed;
}

function paneFrame(bench: Bench): PlaceFrame {
  const { panes, across } = paneProblem(bench.round, bench.level);
  const scene = site('The sunny glasshouse');
  const actions: Action[] = [],
    tools: Action[] = [];
  const gridX = bench.plan.layout === 0 ? across : 1;
  const gridY = panes / 3 / gridX;
  const share = panes / 3;
  const remaining = Math.max(0, panes - paneCount(bench.plan));
  const light: { group: T.Group; base: number }[] = [];
  const ribbons: T.Mesh[] = [];
  const louvres: T.Group[] = [];
  const glazing: T.Group[] = [];
  // A glasshouse with its front roof cut away to leave the three work frames visible.
  box(scene, '#afaa95', 0, 0.08, -0.68, 10, 0.16, 5.15);
  box(scene, '#d6bb83', 0, 0.17, -0.68, 9.73, 0.055, 5);
  for (const side of [-1, 1]) {
    box(scene, darkWood, side * 4.95, 1.2, -3.14, 0.16, 2.4, 0.16);
    box(scene, teal, side * 4.95, 0.58, -1.65, 0.11, 0.85, 3.0);
    strut(scene, cream, new T.Vector3(side * 4.95, 2.4, -3.14), new T.Vector3(side * 4.95, 3.13, -1.8), 0.12);
  }
  box(scene, '#b5dabd', 0, 2.48, -3.12, 10.06, 0.15, 0.15);
  box(scene, teal, 0, 3.1, -1.78, 10.06, 0.13, 0.13);
  for (const x of [-3.15, 0, 3.15])
    strut(scene, cream, new T.Vector3(x, 2.51, -3.12), new T.Vector3(x, 3.13, -1.78), 0.085);
  for (const [i, key] of frameKeys.entries()) {
    const x = (i - 1) * 3.15;
    const n = bench.plan[key]!;
    const frame = group(scene, x, 0.24, -2.42);
    frame.name = `Glazing frame ${i + 1}`;
    const width = 2.54,
      height = 2.31;
    for (const side of [-1, 1]) {
      box(frame, teal, (side * width) / 2, height / 2, 0, 0.14, height + 0.14, 0.18);
      box(frame, cream, 0, height / 2 + (side * height) / 2, 0, width + 0.15, 0.13, 0.18);
    }
    const cellW = width / gridX,
      cellH = height / gridY;
    // The empty opening is also a tap target, even before any glass has been placed.
    const opening = box(frame, glass, 0, height / 2, 0, width, height, 0.05);
    opening.material.transparent = true;
    opening.material.opacity = 0;
    opening.material.depthWrite = false;
    opening.castShadow = false;
    for (let j = 1; j < gridX; j++)
      box(frame, cream, -width / 2 + j * cellW, height / 2, 0, 0.07, height, 0.12);
    for (let j = 1; j < gridY; j++) box(frame, cream, 0, j * cellH, 0, width, 0.065, 0.12);
    for (let j = 0; j < share; j++) {
      const px = -width / 2 + ((j % gridX) + 0.5) * cellW;
      const py = (Math.floor(j / gridX) + 0.5) * cellH;
      if (j < n) {
        const pane = group(frame, px, py, 0.01);
        pane.name = `Frame ${i + 1} pane ${j + 1}`;
        const colour =
          bench.complete && bench.use === 2
            ? ['#e0b785', '#93cebc', '#c6b1d4'][(j + i + bench.plays) % 3]!
            : glass;
        const sheet = box(pane, colour, 0, 0, 0, cellW - 0.08, cellH - 0.075, 0.085);
        sheet.material.transparent = true;
        sheet.material.opacity = 0.68;
        sheet.castShadow = false;
        box(pane, '#e1efe4', -cellW * 0.22, 0, 0.054, 0.045, Math.max(0.06, cellH - 0.13), 0.014).rotation.z =
          -0.18;
        if (j === n - 1 || j === share - 1) glazing.push(pane);
      } else if (bench.tested) {
        const ribbon = box(frame, '#f2e2aa', px, py, 0.25, Math.min(cellW * 0.7, 0.28), 0.04, 0.42);
        ribbon.rotation.x = 0.44;
        ribbons.push(ribbon);
      }
      // A filled panel has a light patch on the corresponding part of the bed.
      const beam = group(scene, x + px * 0.84, 0.205, -0.65 + Math.floor(j / gridX) * (0.9 / gridY));
      box(
        beam,
        bench.complete && bench.use === 2
          ? ['#d4a487', '#a6d6a0', '#c5a6d0'][(j + i + bench.plays) % 3]!
          : '#f4dba1',
        0,
        0.011,
        0,
        cellW * 0.72,
        0.023,
        0.84 / gridY,
      );
      beam.visible = j < n;
      light.push({ group: beam, base: beam.position.z });
    }
    const surplus = Math.max(0, n - share);
    for (let j = 0; j < surplus; j++) {
      const overhang = box(frame, '#7bb7b4', 1.22, 0.22 + j * 0.09, 0.32 + j * 0.028, 0.54, 0.06, 0.42);
      overhang.rotation.z = 0.08;
      overhang.name = `Frame ${i + 1} overhanging pane ${j + 1}`;
    }
    const dial = group(scene, x + 1.03, 0.24, -1.44);
    cylinder(dial, red, 0, 0.2, 0, 0.16, 0.17);
    cylinder(dial, brass, 0, 0.32, 0, 0.1, 0.08);
    const louvre = group(frame, 0, 2.47, 0.02);
    box(louvre, teal, 0, 0.02, 0, width + 0.03, 0.1, 0.47);
    louvres.push(louvre);
    plantBed(scene, x, 0.82);
    if (!bench.complete && !bench.direct) {
      actions.push({
        ...control(
          `BU09-add-${i}`,
          `Frame ${i + 1}: add (${n})`,
          () => bench.edit({ [key]: n + 1 }, 'frame'),
          frame,
        ),
        disabled: remaining === 0,
        pin: true,
        pinHeight: 1.05,
      });
      actions.push({
        ...control(
          `BU09-remove-${i}`,
          `Lift a pane from frame ${i + 1}`,
          () => bench.edit({ [key]: n - 1 }, 'frame'),
          dial,
        ),
        disabled: n === 0,
      });
    }
  }
  const glassRack = rack(scene, -2.9, 3.45, 3.5, 0.92);
  for (let i = 0; i < remaining; i++) {
    const sheet = box(
      glassRack,
      glass,
      ((i % 10) - 4.5) * 0.28,
      0.95 + Math.floor(i / 10) * 0.13,
      0,
      0.22,
      0.41,
      0.095,
    );
    sheet.rotation.z = 0.15;
  }
  const handle = group(scene, 2.6, 0, 3.21);
  cylinder(handle, navy, 0, 0.32, 0, 0.13, 0.64);
  cylinder(handle, brass, 0, 0.64, 0, 0.3, 0.1);
  box(handle, red, 0, 0.75, 0, 0.64, 0.12, 0.13);
  if (bench.complete) {
    const palette = group(scene, -2.9, 0.9, 3.45);
    for (let i = 0; i < 3; i++)
      box(palette, ['#e0b785', '#93cebc', '#c6b1d4'][i]!, (i - 1) * 0.62, 0, 0, 0.48, 0.12, 0.57);
    actions.push({ ...control('BU09-light', 'Turn the louvres', () => bench.play(1), handle), pin: true });
    actions.push({
      ...control('BU09-colour', 'Change the glass colours', () => bench.play(2), palette),
      pin: true,
    });
    if (bench.use === 1) adjustLight(bench.plays % 2 ? 0.64 : -0.42);
  } else {
    const layoutLabel = `Change insert (${gridX} × ${gridY})`;
    const layout = control(
      'BU09-layout',
      layoutLabel,
      () => bench.edit({ layout: 1 - bench.plan.layout! }, 'mullion'),
      handle,
    );
    actions.push({ ...layout, pin: !bench.direct });
    tools.push({ ...layout, id: 'BU09-layout-tool', object: undefined });
    if (bench.direct) {
      const common = bench.plan.f0!;
      for (const step of [-1, 1])
        tools.push({
          ...control(
            `BU09-share-${step < 0 ? 'less' : 'more'}`,
            `${common} panes each ${step < 0 ? '−' : '+'}`,
            () => {
              const target = common + step;
              let left = panes;
              const next: Plan = {};
              for (const key of frameKeys) {
                next[key] = Math.min(target, left);
                left -= next[key]!;
              }
              bench.edit(next, 'number');
            },
          ),
          disabled: step < 0 ? common === 0 : common >= share + 2,
        });
    }
  }
  function adjustLight(pitch: number) {
    for (const louvre of louvres) louvre.rotation.x = pitch;
    for (const patch of light) {
      const z = patch.base + pitch * 1.6;
      patch.group.position.z = z;
      patch.group.position.y = z >= 0.32 && z <= 1.32 ? 0.425 : 0.205;
    }
  }
  return {
    scene,
    actions,
    tools,
    focus: [0, -0.25, 11.15, 8.2],
    message: bench.complete
      ? 'Light reaches the three beds. Turn the louvres or change the glass colours.'
      : `Share ${panes} panes equally between three frames. ${frameKeys.map((key) => bench.plan[key]).join(', ')} fitted. ${remaining} in the rack. ${bench.direct ? 'Set panes per frame.' : 'Tap a frame to glaze it, its red handle to lift one.'}`,
    animate(seconds) {
      ribbons.forEach((ribbon, i) => {
        ribbon.rotation.x = 0.44 + Math.sin(seconds * 5 + i) * 0.4;
      });
      if (bench.complete && bench.use === 1) {
        const pitch = (bench.plays % 2 ? 0.64 : -0.42) * Math.min(seconds, 1);
        adjustLight(pitch);
      }
      if (!bench.complete && glazing.length > 0) {
        for (const pane of glazing) pane.position.z = Math.max(0.01, 0.34 - seconds * 0.85);
      }
    },
  };
}

export const arrays: Record<string, Brief> = {
  BU07: {
    title: 'Pave a turning place',
    skill: 'area',
    initial: () => ({ rows: 1, columns: 1, corner: 0 }),
    check: paveCheck,
    hint(bench) {
      const { turn } = pavingProblem(bench.round, bench.level);
      return `Each peg marks 1 metre. Count squares in one row, then count rows. Both sides need at least ${turn} metres for the trolley.`;
    },
    frame: paveFrame,
  },
  BU08: {
    title: 'Pack gate hinges',
    skill: 'groups',
    initial: () => ({ s0: 0, s1: 0, s2: 0, s3: 0, s4: 0, loose: 0 }),
    check: hingeCheck,
    hint(bench) {
      const { size } = hingeProblem(bench.round, bench.level);
      return `Fill one sleeve of ${size} at a time. When there are too few to fill another sleeve, the loose hinges belong in the tin.`;
    },
    frame: hingeFrame,
  },
  BU09: {
    title: 'Glaze the frames',
    skill: 'sharing',
    initial: () => ({ f0: 0, f1: 0, f2: 0, layout: 0 }),
    check: paneCheck,
    hint: () =>
      'Give one pane to each frame in turn. Keep going until the rack is empty. Look for a hole or an overhang.',
    frame: paneFrame,
  },
};
