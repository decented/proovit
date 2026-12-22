import * as T from 'three';
import type { Action, PlaceFrame } from '../../contract';
import { box, brass, cream, cylinder, darkWood, group, navy, red, teal, wood } from '../scenery';
import type { Bench, Brief, Plan } from './types';
import {
  canal,
  deckLine,
  ground,
  meadow,
  metres,
  nursery,
  pennant,
  plaque,
  seedPot,
  wagon,
  type Point,
} from './measure-art';

const waterBlue = '#7cbfc9';
const stone = '#b6b2a0';

function integer(value: number | undefined, limit: number) {
  return Math.max(0, Math.min(limit, Number.isSafeInteger(value) ? value! : 0));
}
function action(
  id: string,
  label: string,
  object: T.Group,
  run: () => void,
  selected?: boolean,
  pin = false,
): Action {
  return { id, label, object, run, selected, pin, instant: true };
}

function spanProblem(round: number, level: number) {
  const examples = [
    { span: 6, laid: 4, origin: 0 },
    { span: 7, laid: 3, origin: 2 },
    { span: 8, laid: 5, origin: 3 },
  ];
  const example = examples[(round + (level - 1) * 2) % examples.length]!;
  // Extend both banks equally to preserve every previously saved cut.
  // At the higher ranges the keeper has to read past the ten-metre mark.
  if (level === 1) return example;
  return {
    span: example.span + (level === 2 ? 3 : 5),
    laid: example.laid + 3,
    origin: example.origin + 3,
  };
}
function spanCheck(plan: Plan, round: number, level: number) {
  const { span, laid } = spanProblem(round, level);
  const cut = plan.cut ?? 0;
  const difference = laid + cut - span;
  const ok = difference === 0 && Number.isSafeInteger(cut) && cut > 0;
  return {
    ok,
    feedback: ok
      ? 'The timber ends meet the pier exactly. Your crossing is open!'
      : difference < 0
        ? `The cart stops at a ${-difference} m gap. Move the clamp farther along the timber.`
        : difference > 0
          ? `The timber sticks ${difference} m past the pier. Trim it at an earlier mark.`
          : 'Choose a whole-metre cut.',
    skills: { length: ok },
  };
}
function rail(parent: T.Object3D, start: number, end: number, colour: string, unit: number) {
  const root = group(parent, (start + end) / 2, 0.27, -1.1);
  const count = Math.round((end - start) / unit);
  const width = end - start;
  if (count <= 0) return root;
  box(root, darkWood, 0, -0.04, 0, width - 0.018, 0.2, 0.94);
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * unit;
    box(
      root,
      i % 2 ? colour : new T.Color(colour).lerp(new T.Color(cream), 0.16).getStyle(),
      x,
      0.08,
      0,
      unit - 0.021,
      0.13,
      1.02,
    );
    for (const side of [-1, 1]) cylinder(root, cream, x, 0.155, side * 0.4, 0.037, 0.018);
  }
  for (const side of [-1, 1]) box(root, colour, 0, 0.18, side * 0.49, width - 0.02, 0.1, 0.12);
  return root;
}
function spanFrame(bench: Bench): PlaceFrame {
  const { span, laid, origin } = spanProblem(bench.round, bench.level);
  const maxCut = span - laid + 2;
  const cut = integer(bench.plan.cut, maxCut);
  const unit = 5.6 / span;
  const start = -2.8;
  const joint = start + laid * unit;
  const end = 2.8;
  const tip = joint + cut * unit;
  const scene = ground('#aebc86');
  scene.name = 'Glasshouse bridge and timber bench';
  const actions: Action[] = [];
  const wetBank = canal(scene);
  meadow(
    scene,
    (x, z) => wetBank(x, z) || (Math.abs(z) < 4.5 && Math.abs(x) < 4.8) || (x < -3.8 && x > -5.5),
  );
  // Worn stone paths from both piers and the carpenter's yard.
  deckLine(scene, '#cec1a4', [-3.65, -1.1], [-5, -1.1], 0.07, 1.15, 0.13);
  deckLine(scene, '#cec1a4', [-5, -1.1], [-5, 10], 0.045, 1.15, 0.085);
  deckLine(scene, '#cec1a4', [-5, 2.25], [-2.8, 2.25], 0.046, 0.95, 0.09);
  deckLine(scene, '#cec1a4', [3.65, -1.1], [4.08, -3.36], 0.055, 0.83, 0.1);
  box(scene, '#c1ab7d', 0, 0.075, 2.1, 7.6, 0.15, 3.18);
  for (const side of [-1, 1]) {
    box(scene, stone, side * 3.65, 0.08, -1.1, 1.7, 0.42, 1.4);
    box(scene, cream, side * 3.65, 0.316, -1.1, 1.7, 0.09, 1.4);
    for (const z of [-1.88, -0.32]) {
      cylinder(scene, darkWood, side * 2.98, 0.46, z, 0.065, 0.87);
      cylinder(scene, brass, side * 2.98, 0.9, z, 0.106, 0.08);
    }
    pennant(scene, side * 4.2, -2.18, side > 0 ? teal : red);
  }
  // Read absolute ticks on the fixed survey ruler. The cut ruler starts at zero.
  box(scene, cream, 0, 0.115, -2.12, 5.75, 0.13, 0.56);
  for (let i = 0; i <= span; i++) {
    const x = start + i * unit;
    box(scene, navy, x, 0.19, -1.92, 0.029, 0.025, 0.17);
    metres(scene, origin + i, x, 0.192, -2.24, 0.26);
  }
  rail(scene, start, joint, '#a97950', unit);
  if (cut) {
    const piece = rail(scene, joint, tip, bench.complete && bench.use === 2 ? teal : '#e3b87f', unit);
    if (!bench.complete && !bench.direct)
      actions.push(
        action('BU01-lift-cut', 'Lift the cut timber', piece, () => bench.edit({ cut: 0 }, 'ruler')),
      );
  }
  if (bench.tested && !bench.complete && tip !== end) {
    const left = Math.min(tip, end);
    const right = Math.max(tip, end);
    // A striped exposed edge records the overshoot or the gap, even in still mode.
    box(scene, red, (left + right) / 2, 0.09, -0.46, right - left, 0.055, 0.12);
    for (let x = left + 0.08; x < right; x += 0.18) {
      box(scene, cream, x, 0.128, -0.46, 0.06, 0.022, 0.15).rotation.y = 0.4;
    }
  }
  const cart = wagon(scene, bench.use === 2 ? teal : red, bench.use !== 2);
  cart.position.set(-3.65, 0.36, -1.1);
  if (!bench.complete) {
    const step = 1.29;
    for (let offset = 0; offset <= maxCut; offset += 5) {
      const count = Math.min(5, maxCut + 1 - offset);
      const rackStart = -((count - 1) * step) / 2;
      const width = count * step;
      const benchTop = group(scene, 0, 0.15, 1.55 + (offset / 5) * 1.43);
      box(benchTop, darkWood, 0, 0.23, 0, width + 0.19, 0.44, 1.32);
      box(benchTop, '#d0a26e', 0, 0.48, 0, width + 0.27, 0.13, 1.4);
      for (let n = offset; n < offset + count; n++) {
        const pegX = rackStart + (n - offset) * step;
        const peg = group(benchTop, pegX, 0.61, -0.01);
        box(peg, n === cut ? '#c1d8c1' : '#ddb47a', 0, 0, 0, step - 0.06, 0.105, 1.09);
        box(peg, cream, 0, 0.066, 0.28, step - 0.09, 0.09, 0.4);
        box(peg, navy, 0, 0.114, 0.11, 0.032, 0.02, 0.11);
        metres(peg, n, 0, 0.117, 0.35, 0.34);
        cylinder(peg, n === cut ? teal : brass, 0, 0.15, -0.24, 0.12, 0.22, 0.15);
        if (n === cut) {
          box(peg, teal, 0, 0.19, -0.1, 0.09, 0.22, 0.57);
          box(peg, navy, 0.06, 0.29, 0.17, 0.23, 0.085, 0.09);
        }
        actions.push(
          action(
            `BU01-cut-${n}`,
            bench.direct ? `Set cut: ${n} m` : `Clamp the timber at ${n} m`,
            peg,
            () => bench.edit({ cut: n }, bench.direct ? 'number' : 'ruler'),
            cut === n,
          ),
        );
      }
    }
    if (bench.direct) {
      // Work backwards from the two absolute survey marks on a carpenter's slate.
      const slate = group(scene, 0, 0.15, 0.28);
      box(slate, darkWood, 0, 0.23, 0, 4.3, 0.44, 0.8);
      box(slate, cream, 0, 0.47, 0, 4.16, 0.12, 0.76);
      plaque(slate, `${origin + span} − ${origin + laid} = ${cut} m`, 0, 0.54, 0, 2.55);
      for (const delta of [-1, 1]) {
        const pad = group(slate, delta * 1.68, 0.55, 0);
        box(pad, teal, 0, 0, 0, 0.73, 0.08, 0.65);
        plaque(pad, delta > 0 ? '+1' : '−1', 0, 0.05, 0, 0.60);
        actions.push({
          ...action(`BU01-difference-${delta > 0 ? 'more' : 'less'}`,
            `Adjust the difference by ${delta > 0 ? '+1' : '−1'} metre (now ${cut})`, pad,
            () => bench.edit({ cut: cut + delta }, 'difference of survey marks')),
          disabled: cut + delta < 0 || cut + delta > maxCut,
        });
      }
    }
    for (let i = -1; i <= 1; i++) seedPot(scene, -3.9 + i * 0.43, 1.6).scale.setScalar(0.85);
  }
  const greenhouse = nursery(scene, 3.85, -3.42, 2.2, 1.35);
  greenhouse.scale.setScalar(0.8);
  const cargo = group(scene, 3.65, 0, 1.05);
  box(cargo, darkWood, 0, 0.13, 0, 1.12, 0.25, 0.64);
  for (let i = -1; i <= 1; i++) seedPot(cargo, i * 0.33, 0, 0.27).scale.setScalar(0.85);
  if (bench.complete) {
    actions.push(action('BU01-cross', 'Ride the cart across', cart, () => bench.play(1), undefined, true));
    actions.push(
      action('BU01-deliver', 'Carry a load to the glasshouse', cargo, () => bench.play(2), undefined, true),
    );
  }
  const tested = bench.tested && !bench.complete;
  const targetX = bench.complete
    ? bench.plays % 2 === 0
      ? -3.65
      : 3.65
    : tested
      ? Math.min(tip, end) - 0.6
      : -3.65;
  cart.position.x = targetX;
  let began: number | undefined;
  return {
    scene,
    actions,
    focus: [0, -0.75, 10, 6.6],
    message: bench.complete
      ? 'The greenhouse crossing is open. Ride your cart or take supplies across.'
      : bench.direct
        ? `The two survey marks are ${origin + laid} and ${origin + span}. Enter their difference on the slate to cut the timber.`
        : `${span} m crossing. ${laid} m laid. ${cut} m clamped. Choose where to cut.`,
    animate(seconds) {
      if (!bench.plays && !tested) return;
      began ??= seconds;
      const progress = Math.min(1, (seconds - began) / 2);
      cart.position.x = T.MathUtils.lerp(
        bench.complete && bench.plays % 2 === 0 ? 3.65 : -3.65,
        targetX,
        progress,
      );
    },
  };
}

function pipeProblem(round: number, level: number) {
  const examples = [
    { east: 6, fixed: 5, north: 3 },
    { east: 7, fixed: 4, north: 2 },
    { east: 5, fixed: 3, north: 4 },
  ];
  const example = examples[(round + (level - 1) * 2) % examples.length]!;
  return level === 3 ? { ...example, east: example.east + 1, north: example.north + 1 } : example;
}
function pipeCheck(plan: Plan, round: number, level: number) {
  const { east, fixed, north } = pipeProblem(round, level);
  const eastPiece = plan.east ?? 0;
  const [a, b] = [plan.northA ?? 0, plan.northB ?? 0];
  const length =
    eastPiece === east - fixed && a + b === north && [a, b].every((n) => n >= 0 && Number.isSafeInteger(n));
  const direction = plan.turn === 1;
  const ok = length && direction;
  let feedback = 'Water flows right to the glasshouse. Open either outlet!';
  if (eastPiece !== east - fixed)
    feedback =
      eastPiece < east - fixed
        ? 'The pipe turns too soon. The elbow has not reached the corner.'
        : 'The straight pipe runs past the corner. Try a shorter piece before the elbow.';
  else if (!direction) feedback = 'Water is going the wrong way. Turn the blue elbow towards the glasshouse.';
  else if (!length)
    feedback =
      a + b < north
        ? `The outlet stops ${north - (a + b)} m short of the beds. Join a longer pipe.`
        : `The outlet is ${a + b - north} m beyond the beds. Return a pipe or use a shorter piece.`;
  return { ok, feedback, skills: { length, direction } };
}
function pipe(parent: T.Object3D, a: Point, b: Point, colour = teal, y = 0.29) {
  const root = group(parent, (a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2);
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const length = Math.hypot(dx, dz);
  if (!length) return root;
  const vector = new T.Vector3(dx / length, 0, dz / length);
  for (const [rad, off, size, c] of [
    [0.1, 0, length, colour],
    [0.14, -(length / 2 - 0.05), 0.1, cream],
    [0.14, length / 2 - 0.05, 0.1, cream],
  ] as const) {
    const mesh = cylinder(root, c, vector.x * off, 0, vector.z * off, rad, size);
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), vector);
  }
  return root;
}

const directionLabel = ['east', 'north', 'south'];
const unitDirections: Point[] = [
  [1, 0],
  [0, -1],
  [0, 1],
];
function pipeFrame(bench: Bench): PlaceFrame {
  const fixedProblem = pipeProblem(bench.round, bench.level);
  const { east, fixed, north } = fixedProblem;
  const gap = east - fixed;
  const maxEast = gap + 2;
  const maxOutlet = north + 2;
  const e = integer(bench.plan.east, maxEast);
  const a = integer(bench.plan.northA, maxOutlet);
  const b = integer(bench.plan.northB, maxOutlet);
  const turn = integer(bench.plan.turn, 2);
  const direction = unitDirections[turn]!;
  const unit = Math.min(0.72, 8.35 / (east + 2 + maxOutlet));
  const start: Point = [-3.7, -0.2];
  const fixedEnd: Point = [start[0] + fixed * unit, start[1]];
  const target: Point = [start[0] + east * unit, start[1]];
  const outlet: Point = [target[0], target[1] - north * unit];
  const elbow: Point = [fixedEnd[0] + e * unit, fixedEnd[1]];
  const advance = (length: number): Point => [
    elbow[0] + direction[0] * length * unit,
    elbow[1] + direction[1] * length * unit,
  ];
  const join = advance(a);
  const end = advance(a + b);
  const scene = ground('#afbd8a');
  scene.name = 'Glasshouse water pipe junction';
  const actions: Action[] = [];
  meadow(
    scene,
    (x, z) => (z > -4.95 && z < (bench.direct ? 7.5 : 4.3) && Math.abs(x) < 5.75) || (x > -4.9 && x < -3.8),
  );
  deckLine(scene, '#c7ba98', [-4.35, -4.8], [-4.35, 7.7], 0.03, 1.12, 0.075);
  box(scene, '#c8bb96', -0.05, 0.025, 2.65, 8.6, 0.065, 4.45);
  // Pale trench and engraved marks show where the route actually has to run.
  deckLine(scene, '#cfb078', start, target, 0.03, 0.66, 0.06);
  deckLine(scene, '#cfb078', target, outlet, 0.03, 0.66, 0.06);
  for (let i = 0; i <= east; i++) {
    const x = start[0] + i * unit;
    box(scene, navy, x, 0.068, start[1] - 0.26, 0.034, 0.025, 0.15);
    metres(scene, i, x, 0.07, start[1] - 0.53, 0.21);
  }
  for (let i = 1; i <= north; i++) {
    const z = target[1] - i * unit;
    box(scene, navy, target[0] - 0.26, 0.068, z, 0.15, 0.025, 0.034);
    metres(scene, i, target[0] - 0.53, 0.07, z, 0.21);
  }
  const tank = group(scene, -4.05, 0, -0.18);
  for (const s of [-1, 1]) {
    box(tank, darkWood, s * 0.38, 0.15, 0, 0.15, 0.3, 0.86);
    cylinder(tank, cream, 0, 0.42 + s * 0.21, 0, 0.53, 0.12);
  }
  cylinder(tank, navy, 0, 0.81, 0, 0.51, 1.32);
  cylinder(tank, '#6ca9b4', 0, 1.47, 0, 0.51, 0.14, 0.45);
  cylinder(tank, brass, 0.07, 1.6, 0, 0.13, 0.12);
  const fixedPipe = pipe(scene, start, fixedEnd, '#66858a');
  fixedPipe.name = 'Fixed pipe from the tank';
  const straight = pipe(scene, fixedEnd, elbow, '#418e8b');
  if (e && !bench.complete && !bench.direct)
    actions.push(
      action('BU02-remove-east', `Remove the ${e} m straight pipe`, straight, () =>
        bench.edit({ east: 0 }, 'pipe'),
      ),
    );
  const turnPiece = group(scene, elbow[0], 0.29, elbow[1]);
  cylinder(turnPiece, '#3e7190', 0, 0, 0, 0.18, 0.32);
  box(turnPiece, '#3e7190', direction[0] * 0.16, 0, direction[1] * 0.16, 0.19, 0.2, 0.19);
  cylinder(turnPiece, brass, 0, 0.19, 0, 0.079, 0.065);
  // The arrow on the moving elbow is three-dimensional and shows its direction.
  deckLine(turnPiece, cream, [0, 0], [direction[0] * 0.23, direction[1] * 0.23], 0.24, 0.05, 0.024);
  const first = pipe(scene, elbow, join);
  const second = pipe(scene, join, end, '#4a9896');
  if (!bench.complete) {
    actions.push(
      action('BU02-turn', `Rotate the elbow (points ${directionLabel[turn]})`, turnPiece, () =>
        bench.edit({ turn: (turn + 1) % 3 }, bench.direct ? 'number' : 'elbow'),
      ),
    );
    if (!bench.direct && a)
      actions.push(
        action('BU02-remove-first', `Lift outlet pipe ${a} m`, first, () =>
          bench.edit({ northA: b, northB: 0 }, 'pipe'),
        ),
      );
    if (!bench.direct && b)
      actions.push(
        action('BU02-remove-second', `Lift outlet pipe ${b} m`, second, () =>
          bench.edit({ northB: 0 }, 'pipe'),
        ),
      );
    let rackZ = 1;
    const stock = (part: 'east' | 'northA' | 'northB', count: number, colour: string) => {
      const from = bench.direct ? 0 : 1;
      const choices = count - from + 1;
      const width = 1.3;
      for (let row = 0; row < choices; row += 5) {
        const rowChoices = Math.min(5, choices - row);
        const z = rackZ;
        rackZ += 1.18;
        const x = -0.3;
        box(scene, darkWood, x, 0.135, z, rowChoices * width + 0.13, 0.24, 0.88);
        box(scene, wood, x, 0.28, z, rowChoices * width + 0.15, 0.12, 0.95);
        plaque(
          scene,
          part === 'east' ? 'East' : part === 'northB' ? 'Outlet 2' : bench.direct ? 'Outlet 1' : 'Outlet',
          -4.28,
          0.38,
          z,
          1.26,
        );
        for (let n = from + row; n < from + row + rowChoices; n++) {
          const cx = x + (n - from - row - (rowChoices - 1) / 2) * width;
          const piece = group(scene, cx, 0.36, z - 0.06);
          box(piece, '#dbbe85', 0, 0.012, 0.01, width - 0.04, 0.055, 0.88);
          if (n) {
            const length = 0.14 + n * 0.12;
            const model = cylinder(piece, colour, 0, 0.11, -0.15, 0.095, length);
            model.rotation.z = Math.PI / 2;
            for (const side of [-1, 1])
              cylinder(piece, cream, (side * length) / 2, 0.11, -0.15, 0.12, 0.05).rotation.z = Math.PI / 2;
          } else box(piece, cream, 0, 0.045, -0.09, width * 0.8, 0.07, 0.32);
          metres(piece, n, 0, 0.047, 0.31, 0.3);
          const field = part === 'east' ? 'east' : bench.direct ? part : a ? 'northB' : 'northA';
          const label =
            part === 'east'
              ? 'Before elbow'
              : bench.direct
                ? part === 'northA'
                  ? 'First outlet piece'
                  : 'Second outlet piece'
                : 'Join outlet pipe';
          const selection = action(
            `BU02-${part}-${n}`,
            `${label}: ${n} m`,
            piece,
            () => bench.edit({ [field]: n }, bench.direct ? 'number' : 'pipe'),
            bench.direct ? bench.plan[field] === n : undefined,
          );
          selection.disabled =
            field === 'northA' ? n + b > maxOutlet : field === 'northB' ? n + a > maxOutlet : false;
          actions.push(selection);
        }
      }
    };
    stock('east', maxEast, '#418e8b');
    stock('northA', maxOutlet, teal);
    if (bench.direct) stock('northB', maxOutlet, '#4a9896');
  }
  // Both destinations are fed by the manifold when the connected run reaches it.
  const bed = group(scene, outlet[0] - 1.15, 0, outlet[1] - 0.48);
  box(bed, darkWood, 0, 0.125, 0, 1.65, 0.22, 0.83);
  box(bed, bench.complete && bench.use === 1 ? '#4e6c4c' : '#7d6443', 0, 0.25, 0, 1.45, 0.06, 0.65);
  for (let i = -1; i <= 1; i++)
    seedPot(bed, i * 0.48, 0, 0.25, '#e38a45').scale.setScalar(bench.use === 1 ? 1.04 : 0.78);
  nursery(scene, outlet[0] - 1.15, outlet[1] - 1.7, 2.1, 1.05);
  const pond = group(scene, outlet[0] + 1.25, 0, outlet[1] - 0.1);
  cylinder(pond, stone, 0, 0.12, 0, 0.65, 0.25);
  cylinder(pond, waterBlue, 0, 0.25, 0, 0.58, 0.055);
  const wheel = group(pond, 0, 0.52, 0);
  cylinder(wheel, darkWood, 0, 0, 0, 0.34, 0.13).rotation.x = Math.PI / 2;
  for (let i = 0; i < 8; i++) {
    const blade = group(wheel);
    blade.rotation.z = (i * Math.PI) / 4;
    box(blade, wood, 0, 0.33, 0, 0.16, 0.19, 0.24);
  }
  cylinder(wheel, brass, 0, 0, 0.13, 0.09, 0.08).rotation.x = Math.PI / 2;
  if (bench.complete) {
    actions.push(action('BU02-water-beds', 'Water the seedlings', bed, () => bench.play(1), undefined, true));
    actions.push(
      action('BU02-water-wheel', 'Turn the pond wheel', pond, () => bench.play(2), undefined, true),
    );
  }

  // Drops and the wet route follow the assembled pipes, including a wrong bend.
  // Their last visible position is at the actual end, so a still view shows the fault.
  const wet = bench.tested || bench.complete;
  const points: Point[] = [start, elbow, join, end];
  if (bench.complete && bench.use) {
    points.push(bench.use === 1 ? [bed.position.x, bed.position.z] : [pond.position.x, pond.position.z]);
    pipe(scene, outlet, points[points.length - 1]!, '#458b92', 0.16);
  }
  const distances = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i]![0], p[1] - points[i]![1]));
  const total = distances.reduce((sum, n) => sum + n, 0);
  function pointAt(distance: number): Point {
    for (const [i, length] of distances.entries()) {
      if (distance <= length && length > 0) {
        const p = points[i]!,
          q = points[i + 1]!;
        return [
          T.MathUtils.lerp(p[0], q[0], distance / length),
          T.MathUtils.lerp(p[1], q[1], distance / length),
        ];
      }
      distance -= length;
    }
    return points[points.length - 1]!;
  }
  const drops: T.Group[] = [];
  if (wet) {
    for (let i = 0; i < 7; i++) {
      const [x, z] = pointAt((total * (i + 1)) / 7);
      const drop = group(scene, x, 0.43, z);
      cylinder(drop, '#b5edf2', 0, 0, 0, 0.065, 0.085, 0.035);
      drops.push(drop);
    }
    const [x, z] = points[points.length - 1]!;
    cylinder(scene, waterBlue, x, 0.095, z, 0.21, 0.035);
  }
  const w = Math.max(10.6, 2 * Math.abs(end[0]) + 1.7);
  return {
    scene,
    actions,
    tools: actions
      .filter((a) => a.id === 'BU02-turn')
      .map((a) => ({ ...a, object: undefined, label: 'Turn elbow · ' + directionLabel[turn] })),
    focus: [
      0.1,
      bench.direct ? 0.95 : -0.25,
      w,
      Math.max(bench.direct ? 12.4 : 9.0, 2 * Math.abs(end[1]) + 2.2),
    ],
    message: bench.complete
      ? 'Your joints are watertight. Tap the seedlings or run the waterwheel.'
      : `Route: ${east} m east, then ${north} m north. ${fixed} m fixed. Join the pipes and turn the elbow.`,
    animate(seconds) {
      if (!wet) return;
      for (const [i, drop] of drops.entries()) {
        const [x, z] = pointAt((seconds * 1.85 + (i * total) / drops.length) % total);
        drop.position.set(x, 0.43 + 0.07 * Math.sin(seconds * 8 + i), z);
      }
      if (bench.complete && bench.use === 2) wheel.rotation.z = -seconds * 2.4;
    },
  };
}

type Route = readonly [number, number];
function rampProblem(round: number, level: number) {
  const examples: { front: Route; side: Route; edging: number }[] = [
    { front: [3, 4], side: [2, 4], edging: 6 },
    { front: [2, 4], side: [3, 4], edging: 6 },
    { front: [4, 5], side: [3, 5], edging: 8 },
  ];
  const example = examples[(round + (level - 1) * 2) % examples.length]!;
  return level === 3
    ? {
        front: [example.front[0] + 1, example.front[1] + 1] as Route,
        side: [example.side[0] + 1, example.side[1] + 1] as Route,
        edging: example.edging + 2,
      }
    : example;
}
function rampRoutes(plan: Plan, round: number, level: number) {
  const { front, side, edging } = rampProblem(round, level);
  return { front: [front[0] - (plan.planter ? 1 : 0), front[1]] as Route, side, edging };
}
function rampCheck(plan: Plan, round: number, level: number) {
  const { front, side, edging } = rampRoutes(plan, round, level);
  const route = plan.route === 1 ? front : plan.route === 2 ? side : undefined;
  const correctMeasure = !!route && plan.first === route[0] && plan.second === route[1];
  const total = route ? route[0] + route[1] : 0;
  const ok = correctMeasure && total <= edging;
  let feedback = 'Your chosen ramp has edging all the way to the landing.';
  if (!route) feedback = 'Peg the route you want to build.';
  else if (!correctMeasure)
    feedback = 'Your measurements do not reach both pegs. Count between each pair of marks.';
  else if (!ok)
    feedback = `This route is ${total} m long. Your ${edging} m of edging leaves ${total - edging} m bare. Try the other route or move the planter.`;
  return { ok, feedback, skills: { length: ok } };
}
function rampFrame(bench: Bench): PlaceFrame {
  const { front, side, edging } = rampRoutes(bench.plan, bench.round, bench.level);
  const chosen = integer(bench.plan.route, 2);
  const maxMeasure = Math.max(...front, ...side) + 1;
  const first = integer(bench.plan.first, maxMeasure);
  const second = integer(bench.plan.second, maxMeasure);
  const scene = ground('#aab981');
  scene.name = 'Greenhouse nursery survey';
  const actions: Action[] = [];
  meadow(scene, (x, z) => (Math.abs(z) < 4.5 && Math.abs(x) < 5) || (x > -4.1 && x < -2.9 && z > 0));
  // The entrance from the orchard remains a paved approach. Rougher ground
  // and plant beds surround the surveyed ramps without covering their marks.
  deckLine(scene, '#ceb99a', [-3.2, 1.85], [-3.55, 9], 0.037, 1.18, 0.085);
  box(scene, '#b8aa7b', 1.4, 0.01, 2.85, 5.6, 0.052, 1.6);
  for (const z of [-4.6, 4.35]) {
    box(scene, darkWood, 1.7, 0.12, z, 2.5, 0.22, 0.76);
    box(scene, '#816748', 1.7, 0.25, z, 2.34, 0.055, 0.62);
    for (let i = 0; i < 5; i++)
      seedPot(scene, 0.78 + i * 0.46, z, 0.27, i % 2 ? '#e7b64c' : '#e37e4e').scale.setScalar(0.88);
  }
  const unit = Math.min(0.8, 4.45 / Math.max(front[1], side[0], side[1]));
  const start: Point = [-3.2, 1.85];
  const paths: [Point[], Point[]] = [
    [start, [start[0], start[1] - front[0] * unit], [start[0] + front[1] * unit, start[1] - front[0] * unit]],
    [start, [start[0] + side[0] * unit, start[1]], [start[0] + side[0] * unit, start[1] - side[1] * unit]],
  ];
  const delta = unit * 0.14;
  box(scene, stone, start[0], 0.11, start[1], 0.8, 0.22, 0.8);
  const [frontEnd, sideEnd] = [paths[0][2]!, paths[1][2]!];
  const leftWall = sideEnd[0] + 0.35;
  const buildingWidth = Math.max(2.2, frontEnd[0] - leftWall + 1.15);
  const buildingZ = sideEnd[1] - 0.42;
  nursery(scene, leftWall + buildingWidth / 2, buildingZ, buildingWidth, 1.6);
  const frontDoor: Point = [frontEnd[0], buildingZ + 0.8];
  const sideDoor: Point = [leftWall, sideEnd[1]];
  deckLine(scene, stone, frontEnd, frontDoor, 0.095, 1.35, 0.19);
  deckLine(scene, stone, sideEnd, sideDoor, 0.095, 1.2, 0.19);
  for (const [index, path] of paths.entries()) {
    const routeId = index + 1;
    const selected = chosen === routeId;
    const dimensions = index === 0 ? front : side;
    let remaining = edging;
    for (let leg = 0; leg < 2; leg++) {
      const p = path[leg]!,
        q = path[leg + 1]!;
      const meters = dimensions[leg]!;
      const dir: Point = [(q[0] - p[0]) / meters, (q[1] - p[1]) / meters];
      const along = (n: number): Point => [p[0] + dir[0] * n, p[1] + dir[1] * n];
      const shift = (point: Point, amount: number): Point => [
        point[0] - (dir[1] / unit) * amount,
        point[1] + (dir[0] / unit) * amount,
      ];
      deckLine(scene, index === 0 ? '#dcc5a1' : '#c8d5bf', p, q, 0.08, 0.61, 0.15);
      for (let step = 0; step <= meters; step++) {
        const at = shift(along(step), index === 0 ? -0.27 : 0.27);
        const end = shift(at, index === 0 ? 0.11 : -0.11);
        deckLine(scene, navy, at, end, 0.17, 0.029, 0.015);
      }
      const mid = shift(along(meters / 2), index === 0 ? -0.51 : 0.51);
      box(scene, cream, mid[0], 0.05, mid[1], 0.36, 0.1, 0.49);
      metres(scene, meters, mid[0], 0.11, mid[1], 0.32);
      if (!selected) continue;
      const proposal = leg === 0 ? first : second;
      const placed = Math.min(proposal, remaining);
      remaining -= placed;
      for (let i = 0; i < placed; i++) {
        const a = along(i),
          b = along(i + 1);
        const trim = deckLine(
          scene,
          i >= meters ? red : '#9a6b42',
          shift(a, 0.27),
          shift(b, 0.27),
          0.235,
          0.075,
          0.13,
        );
        if (trim) trim.castShadow = true;
      }
      if (bench.tested && !bench.complete) {
        for (let i = placed; i < meters; i++) {
          const at = shift(along(i + 0.5), 0.27);
          box(scene, red, at[0], 0.22, at[1], delta, 0.08, delta);
        }
      }
    }
    const [x, z] = path[2]!;
    const landing = group(scene, x, 0.02, z);
    box(landing, stone, 0, 0.09, 0, 0.82, 0.22, 0.83);
    box(landing, selected ? teal : cream, 0, 0.205, 0, 0.73, 0.05, 0.73);
    // Flag and post form one scene target. A second peg stands at each level turn.
    pennant(landing, 0.28, -0.27, selected ? teal : index === 0 ? '#cc8546' : '#618771');
    const corner = path[1]!;
    cylinder(scene, index === 0 ? '#cc8546' : '#618771', corner[0], 0.24, corner[1], 0.065, 0.11);
    if (!bench.complete) {
      actions.push(
        action(
          `BU03-route-${routeId}`,
          `${bench.direct ? 'Choose' : 'Peg'} the ${index === 0 ? 'front' : 'side'} ramp`,
          landing,
          () => {
            bench.edit(
              bench.direct
                ? { route: routeId }
                : { route: routeId, first: dimensions[0], second: dimensions[1] },
              bench.direct ? 'number' : 'survey',
            );
          },
          selected,
          true,
        ),
      );
    }
  }

  const planter = group(
    scene,
    bench.plan.planter ? -4.25 : -3.15,
    0.02,
    start[1] - (front[0] - 0.5) * unit + 0.48,
  );
  box(planter, wood, 0, 0.12, 0, 0.65, 0.23, 0.55);
  box(planter, darkWood, 0, 0.255, 0, 0.54, 0.05, 0.44);
  for (const x of [-0.17, 0.17]) seedPot(planter, x, 0, 0.28).scale.setScalar(0.9);
  if (!bench.complete)
    actions.push(
      action(
        'BU03-planter',
        bench.plan.planter ? 'Put planter back' : 'Shift planter',
        planter,
        () => bench.edit({ planter: bench.plan.planter ? 0 : 1 }, 'planter'),
        !!bench.plan.planter,
        true,
      ),
    );
  const stock = group(scene, -0.32, 0, 2.65);
  box(stock, darkWood, 0, 0.09, 0, 5, 0.18, 0.66);
  const reserved = Math.min(edging, first + second);
  for (let i = 0; i < edging; i++) {
    const x = (i - (edging - 1) / 2) * (4.6 / edging);
    box(stock, chosen && i < reserved ? '#a39d8a' : wood, x, 0.22, 0, 4.6 / edging - 0.055, 0.16, 0.49);
    box(stock, cream, x, 0.335, 0.13, 0.034, 0.023, 0.12);
  }
  if (bench.direct && !bench.complete) {
    for (let leg = 0; leg < 2; leg++) {
      const at = group(scene, 3.1, 0, 0.58 + leg * 1.48);
      const field = leg === 0 ? 'first' : 'second';
      box(at, cream, 0, 0.11, 0, 2.95, 0.21, 0.95);
      plaque(at, leg === 0 ? 'First' : 'Second', 0, 0.21, -0.29, 1.04);
      metres(at, leg === 0 ? first : second, 0, 0.23, 0, 0.38);
      for (const amount of [-1, 1]) {
        const knob = group(at, amount * 0.97, 0.23, 0);
        box(knob, brass, 0, 0.05, 0, 0.92, 0.14, 0.95);
        box(knob, navy, 0, 0.136, 0, 0.36, 0.016, 0.06);
        if (amount > 0) box(knob, navy, 0, 0.136, 0, 0.06, 0.016, 0.36);
        const value = leg === 0 ? first : second;
        actions.push(
          action(
            `BU03-${field}-${amount > 0 ? 'more' : 'less'}`,
            `${leg === 0 ? 'First' : 'Second'} section: ${value} m, ${amount > 0 ? 'add' : 'remove'} one metre`,
            knob,
            () => bench.edit({ [field]: Math.max(0, Math.min(maxMeasure, value + amount)) }, 'number'),
          ),
        );
      }
    }
  }

  const cart = wagon(scene, teal);
  const path = paths[chosen === 2 ? 1 : 0];
  const measure = chosen === 2 ? side : front;
  const used = Math.min(edging, first + second);
  const rampLength = measure[0] + measure[1];
  const tested = bench.tested && !bench.complete && chosen !== 0;
  const moved = bench.complete && bench.plays > 0;
  const landing = path[2]!;
  const targetDoor: Point =
    chosen === 2
      ? [sideDoor[0], sideDoor[1] - (bench.use === 2 ? 0.27 : 0)]
      : [frontDoor[0] + (bench.use === 2 ? 0.32 : 0), frontDoor[1]];
  const lengthOfLanding = Math.hypot(targetDoor[0] - landing[0], targetDoor[1] - landing[1]) / unit;
  const stop = bench.complete
    ? rampLength + lengthOfLanding
    : Math.min(measure[0], first, used) +
      (first === measure[0] ? Math.min(measure[1], second, Math.max(0, edging - first)) : 0);
  const door = group(scene, targetDoor[0], 0.28, targetDoor[1]);
  // Either opening is on the same landing platform. A changed door remains
  // relocated on the next visit and shows a different approach at the end.
  door.rotation.y = chosen === 2 ? Math.PI / 2 : 0;
  box(door, teal, -0.36, 0.58, 0, 0.08, 1.15, 0.08);
  box(door, teal, 0.36, 0.58, 0, 0.08, 1.15, 0.08);
  box(door, teal, 0, 1.17, 0, 0.8, 0.09, 0.08);
  if (!bench.complete) door.visible = false;
  if (bench.complete) {
    actions.push(
      action(
        'BU03-wheel-seedlings',
        'Wheel the seedlings along your ramp',
        cart,
        () => bench.play(1),
        undefined,
        true,
      ),
    );
    actions.push(
      action(
        'BU03-move-door',
        'Move the entrance and try the ramp',
        door,
        () => bench.play(2),
        undefined,
        true,
      ),
    );
  }
  function positionCart(n: number) {
    if (n > rampLength && lengthOfLanding > 0) {
      const ratio = (n - rampLength) / lengthOfLanding;
      cart.position.set(
        T.MathUtils.lerp(landing[0], targetDoor[0], ratio),
        0.17,
        T.MathUtils.lerp(landing[1], targetDoor[1], ratio),
      );
      cart.rotation.y = -Math.atan2(targetDoor[1] - landing[1], targetDoor[0] - landing[0]);
      return;
    }
    const leg = n < measure[0] ? 0 : 1;
    const p = path[leg]!,
      q = path[leg + 1]!;
    const ratio = leg === 0 ? n / measure[0] : (n - measure[0]) / measure[1];
    cart.position.set(T.MathUtils.lerp(p[0], q[0], ratio), 0.17, T.MathUtils.lerp(p[1], q[1], ratio));
    cart.rotation.y = -Math.atan2(q[1] - p[1], q[0] - p[0]);
  }
  const distance = moved && bench.plays % 2 === 0 ? 0 : moved || tested ? stop : 0;
  positionCart(distance);
  let began: number | undefined;
  return {
    scene,
    actions,
    focus: [-0.55, -0.1, 10, 6.9],
    message: bench.complete
      ? 'The ramp is open. Wheel the seedlings or move the entrance.'
      : `${edging} m of edging. Compare the two marked ramps and peg one you can cover.`,
    animate(seconds) {
      if (!moved && !tested) return;
      began ??= seconds;
      const fraction = Math.min(1, (seconds - began) / 2.6);
      const progress = moved && bench.plays % 2 === 0 ? 1 - fraction : fraction;
      positionCart(stop * progress);
    },
  };
}

export const measure: Record<string, Brief> = {
  BU01: {
    title: 'Close the span',
    varyOnPromotion: true,
    skill: 'length',
    initial: () => ({ cut: 0 }),
    check: spanCheck,
    hint: (bench) => {
      const { span, laid, origin } = spanProblem(bench.round, bench.level);
      return `Start at tape mark ${origin + laid}, where the boards end. Count the spaces up to mark ${origin + span}.`;
    },
    frame: spanFrame,
  },
  BU02: {
    title: 'Turn the water corner',
    skill: 'length',
    initial: () => ({ east: 0, turn: 0, northA: 0, northB: 0 }),
    check: pipeCheck,
    hint: (bench) => {
      const { east, fixed, north } = pipeProblem(bench.round, bench.level);
      return `Follow the trench from ${fixed} to ${east} on the east ruler. Turn at that corner. The north ruler has ${north} spaces.`;
    },
    frame: pipeFrame,
  },
  BU03: {
    title: 'Pick a ramp route',
    skill: 'length',
    initial: () => ({ route: 0, planter: 0, first: 0, second: 0 }),
    check: rampCheck,
    hint: (bench) => {
      const { edging } = rampRoutes(bench.plan, bench.round, bench.level);
      return `Count both legs of each ramp from the start to the coloured flag. You can cover up to ${edging} m. Move the planter and look again if you need a shorter route.`;
    },
    frame: rampFrame,
  },
};
