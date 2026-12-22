import * as T from 'three';
import type { Action, PlaceFrame } from '../valley/contract';
import type { Bench, Brief, Plan } from '../valley/bay/glasshouse/types';
import {
  hall,
  pip,
  cog,
  directionArrow,
  ruler,
  choiceRack,
  box,
  cylinder,
  group,
  cream,
  wood,
  darkWood,
  brass,
  teal,
  navy,
  red,
  quayCrate,
  metres,
  plaque,
  rod,
  deckLine,
  wagon,
  steel,
  gold,
  warmRed,
} from './mechanism-art';

function pick<T>(round: number, level: number, examples: readonly T[]): T {
  return examples[(round + (level - 1) * 2) % examples.length]!;
}
function action(
  id: string,
  label: string,
  object: T.Group,
  run: () => void,
  selected?: boolean,
  pin = false,
  disabled = false,
): Action {
  return { id, label, object, run, selected, pin, disabled, instant: true };
}
function integer(n: number | undefined, max: number, fallback = 0) {
  return Number.isSafeInteger(n) && n! >= 0 && n! <= max ? n! : fallback;
}
function flag(value: number | undefined, bit: number) {
  return Boolean((value ?? 0) & (1 << bit));
}

function gearProblem(round: number, level: number) {
  return pick(round, level, [
    { base: 2, want: 1 },
    { base: 3, want: 2 },
    { base: 4, want: 1 },
  ]);
}
function gearResult(plan: Plan, round: number, level: number) {
  const p = gearProblem(round, level);
  const idler = plan.idler === 1;
  const count = p.base + Number(idler);
  const output = count % 2 ? 1 : 2;
  const pattern = plan.prediction === output;
  const fixed = output === p.want;
  return { ...p, idler, count, output, pattern, fixed, ok: pattern && fixed };
}
const turning = ['Choose direction', 'Clockwise', 'Anticlockwise'];
function gearCheck(plan: Plan, round: number, level: number) {
  const r = gearResult(plan, round, level);
  return {
    ok: r.ok,
    reasoning: r.pattern,
    skills: { pattern: r.pattern },
    feedback: r.ok
      ? 'The input and scoop now turn the required way. The hopper can feed the mill.'
      : !r.pattern
        ? `The output actually turns ${turning[r.output]!.toLowerCase()}. Compare each pair of touching teeth.`
        : 'The prediction fits your gears, but the scoop turns the wrong way. Refit the middle cog.',
  };
}
function gearFrame(bench: Bench): PlaceFrame {
  const r = gearResult(bench.plan, bench.round, bench.level);
  const scene = hall('Mill gear and scoop inspection hall');
  const actions: Action[] = [];
  const bed = group(scene, 0, 0.13, -1.25);
  box(bed, navy, 0, 0.16, 0, 8.1, 0.32, 2.0);
  box(bed, wood, 0, 0.35, 0, 8.02, 0.13, 1.88);
  box(bed, '#71898a', 0, 1.16, -0.73, 7.4, 1.48, 0.12);
  for (const x of [-3.5, 3.5]) box(bed, navy, x, 1.12, -0.64, 0.16, 1.61, 0.16);
  const pitch = 1.1;
  const first = -3.12;
  const cogs: T.Group[] = [];
  for (let i = 0; i < r.count; i++) {
    const x = first + i * pitch;
    cylinder(bed, steel, x, 0.97, -0.13, 0.11, 0.93).rotation.x = Math.PI / 2;
    const g = cog(bed, x, 0.99, 0.12, i === 0 ? red : i === 1 && r.idler ? gold : teal, 0.58);
    g.rotation.z = i % 2 ? Math.PI / 12 : 0;
    cogs.push(g);
  }
  const input = group(bed, first, 0.99, 0.4);
  box(input, brass, 0, 0.3, 0, 0.12, 0.65, 0.14);
  cylinder(input, darkWood, 0, 0.61, 0.1, 0.11, 0.3).rotation.x = Math.PI / 2;
  const lastX = first + (r.count - 1) * pitch;
  const output = group(bed, lastX, 0.99, 0.42);
  cylinder(output, steel, 0, 0, 0, 0.32, 0.18).rotation.x = Math.PI / 2;
  // Pale slots show where the output slides to accommodate an idler.
  box(bed, navy, lastX + 0.36, 0.42, -0.15, 1.6, 0.075, 0.19);
  for (let i = 0; i < 6; i++) {
    const paddle = group(output);
    paddle.rotation.z = (i * Math.PI) / 3;
    box(paddle, wood, 0, 0.49, 0.03, 0.2, 0.35, 0.43);
    box(paddle, cream, 0.11, 0.65, 0.03, 0.12, 0.14, 0.43);
  }
  const hopper = group(scene, lastX + 0.83, 0.13, -0.88);
  box(hopper, darkWood, 0, 0.39, 0, 1.25, 0.6, 0.98);
  box(hopper, wood, 0, 0.78, 0, 1.37, 0.18, 1.08);
  for (const sign of [-1, 1]) {
    box(hopper, wood, sign * 0.63, 0.95, 0, 0.12, 0.29, 1.13);
    box(hopper, wood, 0, 0.95, sign * 0.5, 1.36, 0.29, 0.12);
  }
  const grains: T.Group[] = [];
  for (let i = 0; i < 7; i++) {
    const grain = group(hopper, ((i % 4) - 1.5) * 0.21, 0.92, (Math.floor(i / 4) - 0.3) * 0.25);
    cylinder(grain, gold, 0, 0, 0, 0.07, 0.13, 0.08, 8);
    grains.push(grain);
  }
  const sack = group(scene, bench.direct && !bench.complete ? 3.67 : lastX + 1.25, 0.13, 0.38);
  const body = new T.Mesh(
    new T.DodecahedronGeometry(0.43, 1),
    new T.MeshStandardMaterial({ color: '#dfba79', roughness: 1 }),
  );
  body.scale.set(0.87, 1.1, 0.8);
  body.position.y = 0.44;
  sack.add(body);
  cylinder(sack, darkWood, 0, 0.95, 0, 0.12, 0.11);
  box(sack, cream, 0, 0.56, 0.36, 0.38, 0.19, 0.045);
  plaque(sack, 'Grain', 0, 0.98, 0, 0.77);
  if (!bench.complete && bench.direct) {
    // Choose the chain by number, then reason about how many adjacent pairs reverse.
    for (const idler of [0, 1]) {
      const count = r.base + idler;
      const pad = group(scene, -1.52 + idler * 3.04, 0.13, 0.94);
      box(pad, Number(r.idler) === idler ? teal : navy, 0, 0.13, 0, 2.83, 0.25, 1.22);
      plaque(pad, count + ' cogs', 0, 0.28, 0, 2.6, 290, .90);
      actions.push(action('RO01-count-' + count, 'Choose a chain of ' + count + ' cogs',
        pad, () => bench.edit({ idler }, 'chain count'), Number(r.idler) === idler, false));
    }
    for (const even of [true, false]) {
      const direction = even ? 1 : 2;
      const pad = group(scene, even ? -1.52 : 1.52, 0.13, 2.58);
      box(pad, bench.plan.prediction === direction ? teal : navy, 0, 0.13, 0, 2.9, 0.25, 1.73);
      plaque(pad, even ? 'Even' : 'Odd', 0, 0.28, -0.38, 2.62, 258, .69);
      plaque(pad, even ? 'Same turn' : 'Reverse', 0, 0.28, 0.37, 2.62, 348, .69);
      actions.push(action('RO01-' + (even ? 'even' : 'odd'),
        even ? 'Even reversals: same direction' : 'Odd reversals: opposite direction',
        pad, () => bench.edit({ prediction: direction }, 'reversal parity'), bench.plan.prediction === direction, false));
    }
    plaque(scene, r.count + ' cogs · ' + (r.count - 1) + (r.count === 2 ? ' touching pair' : ' touching pairs'), 0, 0.17, 3.98, 5.8, 670, .65);
  } else if (!bench.complete) {
    const stock = group(scene, -2.42, 0.13, 1.48);
    box(stock, darkWood, 0, 0.14, 0, 1.84, 0.27, 1.57);
    const spare = cog(stock, 0, 0.75, 0, gold, 0.54);
    if (r.idler) spare.visible = false;
    plaque(stock, r.idler ? 'Return idler' : 'Fit idler', 0, 0.34, 0.59, 1.55);
    actions.push(
      action(
        'RO01-idler',
        r.idler ? 'Lift the idler from the chain' : 'Mesh the spare idler between the cogs',
        stock,
        () => bench.edit({ idler: r.idler ? 0 : 1 }, bench.direct ? 'chain count' : 'idler'),
        r.idler,
        true,
      ),
    );
    for (let i = 1; i <= 2; i++) {
      const pad = group(scene, (i - 0.5) * 1.85 - 1.1, 0.13, 1.58);
      box(pad, bench.plan.prediction === i ? '#b7d5bb' : navy, 0, 0.14, 0, 1.68, 0.28, 1.38);
      directionArrow(pad, 0, 0.52, 0.05, i === 1, bench.plan.prediction === i ? teal : gold);
      plaque(pad, turning[i]!, 0, 0.32, 0.58, 1.56);
      actions.push(
        action(
          `RO01-predict-${i}`,
          `Predict ${turning[i]!.toLowerCase()} output`,
          pad,
          () => bench.edit({ prediction: i }, bench.direct ? 'direction name' : 'chalk arrow'),
          bench.plan.prediction === i,
        ),
      );
    }
    plaque(scene, `Scoop needs ${turning[r.want]!.toLowerCase()}`, 0, 0.17, 3.13, 3.0);
  } else {
    actions.push(
      action('RO01-grind', 'Grind a sack at the finished mill', sack, () => bench.play(1), undefined, true),
    );
    const flag = group(scene, -0.42, 0.13, 1.68);
    cylinder(flag, darkWood, 0, 0.54, 0, 0.09, 1.06);
    box(flag, bench.use === 2 ? teal : red, 0.45, 0.97, 0, 0.89, 0.42, 0.075);
    actions.push(
      action('RO01-flag-wheel', 'Drive the workshop flag wheel', flag, () => bench.play(2), undefined, true),
    );
    if (bench.use === 2)
      for (let i = 0; i < 4; i++) {
        const pennant = group(output);
        pennant.rotation.z = (i * Math.PI) / 2;
        box(pennant, i % 2 ? teal : gold, 0.11, 0.85, 0.14, 0.26, 0.51, 0.05);
      }
  }
  const robot = pip(scene, -3.45, 1.8);
  if (bench.tested && !r.fixed) directionArrow(scene, lastX, 0.96, -0.02, r.output === 1, red, 0.42);
  const active = bench.tested || bench.complete;
  return {
    scene,
    actions,
    focus: bench.direct ? [0,.4,8.9,9.4] : [0,-.1,9.7,8.2],
    message: bench.complete
      ? 'The mill is working. Grind a sack of grain or drive the flag wheel.'
      : bench.direct
        ? `Handle turns clockwise. Scoop needs ${turning[r.want]!.toLowerCase()}. Pick a chain. Is the number of reversals even or odd?`
        : `Handle turns clockwise. The scoop needs ${turning[r.want]!.toLowerCase()}. Predict the output and fit the right chain.`,
    animate(t) {
      if (!active) return;
      cogs.forEach((g, i) => (g.rotation.z = (i % 2 ? 1 : -1) * t * 1.28 + (i % 2 ? Math.PI / 12 : 0)));
      input.rotation.z = -t * 1.28;
      output.rotation.z = (r.output === 1 ? -1 : 1) * t * 1.28;
      if (r.fixed)
        grains.forEach((g, i) => {
          g.position.y = 0.92 - ((t * 0.9 + i * 0.17) % 1) * 0.6;
          g.position.z = (Math.floor(i / 4) - 0.3) * 0.25 + ((t * 0.9 + i * 0.17) % 1) * 0.31;
        });
      if (bench.complete && bench.use === 1) robot.position.x = -3.45 + Math.min(t * 0.85, 1.4);
    },
  };
}

function stampProblem(round: number, level: number) {
  return pick(round, level, [
    { target: 6, holes: [2, 3, 4] },
    { target: 8, holes: [3, 4, 5] },
    { target: 10, holes: [3, 4, 5, 6] },
  ]);
}
function stampResult(plan: Plan, round: number, level: number) {
  const p = stampProblem(round, level);
  const radius = integer(plan.radius, 6);
  const actual = 2 * radius;
  const prediction = plan.travel === actual && p.holes.includes(radius);
  return { ...p, radius, actual, prediction, ok: prediction && actual === p.target };
}
function stampCheck(plan: Plan, round: number, level: number) {
  const r = stampResult(plan, round, level);
  return {
    ok: r.ok,
    reasoning: r.prediction,
    skills: { length: r.prediction },
    feedback: r.ok
      ? `Your pin makes a ${r.target} cm stroke, exactly across the card.`
      : r.radius === 0
        ? 'Fit a crank pin to choose the radius.'
        : !r.prediction
          ? `The pin moves the stamp ${r.actual} cm from one end to the other. Adjust the predicted endpoint marks.`
          : r.actual > r.target
            ? `The stamp travels ${r.actual - r.target} cm too far and prints beyond the card.`
            : `The stroke stops ${r.target - r.actual} cm short of the card’s edge.`,
  };
}
function stampFrame(bench: Bench): PlaceFrame {
  const r = stampResult(bench.plan, bench.round, bench.level);
  const scene = hall('Eccentric pin and card stamping press');
  const actions: Action[] = [];
  const unit = 0.22;
  const crank = group(scene, -2.4, 1.38, -1.45);
  cylinder(crank, steel, 0, 0, 0, 1.43, 0.17, 1.43, 32).rotation.x = Math.PI / 2;
  cylinder(crank, navy, 0, 0, 0.14, 0.24, 0.18).rotation.x = Math.PI / 2;
  for (const hole of r.holes) {
    cylinder(crank, cream, hole * unit, 0, 0.13, 0.085, 0.095, undefined, 12).rotation.x = Math.PI / 2;
  }
  const pin = group(crank, r.radius * unit, 0, 0.28);
  cylinder(pin, brass, 0, 0, 0, 0.12, 0.22, undefined, 12).rotation.x = Math.PI / 2;
  const sliderCentre = 0.97;
  const guide = group(scene, sliderCentre, 0.13, -1.39);
  box(guide, navy, 0, 0.5, 0, 4.54, 0.32, 0.96);
  for (const side of [-1, 1]) box(guide, steel, 0, 0.74, side * 0.43, 4.58, 0.12, 0.14);
  const slider = group(scene, sliderCentre, 1.38, -1.39);
  box(slider, red, 0, 0, 0, 0.52, 0.56, 0.65);
  box(slider, cream, 0, -0.37, 0, 0.33, 0.22, 0.46);
  const arm = rod(
    scene,
    wood,
    new T.Vector3(-2.4 + r.radius * unit, 1.38, -1.17),
    new T.Vector3(sliderCentre + r.radius * unit, 1.38, -1.17),
    0.09,
  )!;
  const card = group(scene, sliderCentre, 0.91, -1.39);
  box(card, cream, 0, 0, 0, r.target * unit, 0.07, 0.81);
  for (const side of [-1, 1]) box(card, teal, (side * r.target * unit) / 2, 0.05, 0, 0.038, 0.035, 0.77);
  ruler(scene, sliderCentre - 1.32, 0.22, 12, -0.36, 0.13);
  if (bench.plan.travel) {
    for (const side of [-1, 1]) {
      const mark = group(scene, sliderCentre + (side * (bench.plan.travel ?? 0) * unit) / 2, 0.16, -0.68);
      cylinder(mark, brass, 0, 0.13, 0, 0.07, 0.25, 0.11);
      box(mark, cream, 0, 0.26, 0, 0.13, 0.05, 0.22);
    }
  }
  const stampMarks: T.Group[] = [];
  if (bench.tested || bench.complete) {
    for (const side of [-1, 1]) {
      const ink = group(scene, sliderCentre + (side * r.actual * unit) / 2, 0.98, -1.39);
      box(ink, r.actual === r.target ? teal : red, 0, 0, 0, 0.16, 0.025, 0.28);
      stampMarks.push(ink);
    }
  }
  if (!bench.complete && bench.direct) {
    const travel = integer(bench.plan.travel, 12);
    for (const [i, row] of [{ key: 'radius', label: 'Radius', value: r.radius, limit: 6 },
      { key: 'travel', label: 'Stroke', value: travel, limit: 12 }].entries()) {
      const z = 1 + i * 1.46;
      const panel = group(scene, 0, 0.13, z);
      box(panel, navy, 0, 0.13, 0, 2.6, 0.25, 1.12);
      plaque(panel, row.label + ': ' + row.value + ' cm', 0, 0.28, 0, 2.38);
      for (const delta of [-1, 1]) {
        const pad = group(scene, delta * 2.04, 0.13, z);
        box(pad, delta < 0 ? red : teal, 0, 0.13, 0, 1.28, 0.25, 1.12);
        plaque(pad, delta < 0 ? '−1 cm' : '+1 cm', 0, 0.28, 0, 1.08);
        actions.push(action(`RO02-${row.key}-${delta > 0 ? 'more' : 'less'}`,
          `${row.label} ${delta > 0 ? 'longer' : 'shorter'} (${row.value} cm)`, pad,
          () => bench.edit({ [row.key]: Math.max(0, Math.min(row.limit, row.value + delta)) }, 'doubling calculation'),
          undefined, true, row.value + delta < 0 || row.value + delta > row.limit));
      }
    }
    plaque(scene, `${r.radius} + ${r.radius} = ${travel} cm?`, 0, 0.22, 3.18, 3.35);
  } else if (!bench.complete) {
    const pins = choiceRack(scene, r.holes, 0.95, r.radius);
    for (const [i, hole] of r.holes.entries()) {
      const dock = pins[i]!;
      cylinder(dock, brass, 0, 0.31, -0.12, 0.1, 0.42, 0.14);
      metres(dock, hole, 0, 0.16, 0.38, 0.32);
      actions.push(
        action(
          `RO02-radius-${hole}`,
          `${bench.direct ? 'Set radius to' : 'Fit the pin at'} ${hole} cm`,
          dock,
          () => bench.edit({ radius: hole }, bench.direct ? 'centimetres' : 'crank pin'),
          hole === r.radius,
        ),
      );
    }
    const travels = r.holes.map((n) => n * 2);
    const stops = choiceRack(scene, travels, 2.55, bench.plan.travel ?? 0);
    for (const [i, distance] of travels.entries()) {
      const dock = stops[i]!;
      for (const side of [-1, 1]) cylinder(dock, teal, side * 0.23, 0.24, -0.12, 0.065, 0.29, 0.1);
      box(dock, cream, 0, 0.2, -0.12, 0.42, 0.06, 0.09);
      metres(dock, distance, 0, 0.17, 0.36, 0.32);
      actions.push(
        action(
          `RO02-travel-${distance}`,
          `${bench.direct ? 'Predict' : 'Set paired end marks for'} ${distance} cm travel`,
          dock,
          () => bench.edit({ travel: distance }, bench.direct ? 'centimetres' : 'chalk endpoints'),
          bench.plan.travel === distance,
        ),
      );
    }
    plaque(scene, 'Pin radius', -3.75, 0.29, 0.95, 1.34);
    plaque(scene, 'Stroke', -3.75, 0.29, 2.55, 1.32);
  } else {
    const paper = group(scene, -1.5, 0.14, 1.67);
    box(paper, darkWood, 0, 0.1, 0, 2.2, 0.18, 1.12);
    box(paper, cream, 0, 0.21, 0, 1.95, 0.07, 0.9);
    for (let i = -2; i <= 2; i++)
      box(paper, bench.use === 2 ? red : teal, i * 0.34, 0.26, 0, 0.16, 0.026, 0.21).rotation.y = i * 0.3;
    actions.push(
      action('RO02-maker-mark', 'Print the maker’s marks', paper, () => bench.play(1), undefined, true),
    );
    const ribbon = group(scene, 2, 0.14, 1.67);
    cylinder(ribbon, red, -0.63, 0.45, 0, 0.34, 0.82).rotation.z = Math.PI / 2;
    box(ribbon, cream, 0, 0.22, 0, 1.64, 0.08, 0.39);
    actions.push(
      action(
        'RO02-ribbon-border',
        'Feed a ribbon for a patterned border',
        ribbon,
        () => bench.play(2),
        undefined,
        true,
      ),
    );
    if (bench.use === 2) for (let i = -2; i <= 2; i++) box(ribbon, red, i * 0.29, 0.27, 0, 0.1, 0.023, 0.19);
  }
  pip(scene, 3.71, 1.06);
  const active = bench.tested || bench.complete;
  let start: number | undefined;
  const baseLength = sliderCentre + 2.4;
  function pose(angle: number) {
    crank.rotation.z = angle;
    const px = -2.4 + r.radius * unit * Math.cos(angle),
      py = 1.38 + r.radius * unit * Math.sin(angle);
    const sx = px + Math.sqrt(Math.max(0, baseLength ** 2 - (py - 1.38) ** 2));
    slider.position.x = sx;
    const a = new T.Vector3(px, py, -1.17),
      b = new T.Vector3(sx, 1.38, -1.17);
    arm.position.copy(a).lerp(b, 0.5);
    arm.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  }
  if (active) pose(0);
  return {
    scene,
    actions,
    focus: [0, -0.05, 10.3, 7.9],
    message: bench.complete
      ? 'Your stamp reaches both card edges. Print marks or feed a decorative ribbon.'
      : `The card needs a ${r.target} cm stroke. Fit a radius pin and mark the predicted travel between both ends.`,
    animate(t) {
      if (!active) return;
      start ??= t;
      pose(-(t - start) * 1.9);
    },
  };
}

function brushProblem(round: number, level: number) {
  return pick(round, level, [
    { spacing: 2, end: 10, fault: 6, extra: false },
    { spacing: 3, end: 12, fault: 7, extra: true },
    { spacing: 3, end: 15, fault: 9, extra: false },
  ]);
}
function brushCheck(plan: Plan, round: number, level: number) {
  const p = brushProblem(round, level);
  const ok = plan.mark === p.fault;
  return {
    ok,
    skills: { data: ok },
    feedback: ok
      ? `The tape has a brush stripe every ${p.spacing} m again.`
      : p.extra
        ? 'The extra stripe is still breaking the interval. Find the mark that does not match the spacing.'
        : `The new stripe does not restore regular ${p.spacing} m gaps. Compare the marks on both sides of your flag.`,
  };
}
function brushFrame(bench: Bench): PlaceFrame {
  const p = brushProblem(bench.round, bench.level);
  const chosen = integer(bench.plan.mark, p.end, -1);
  const scene = hall('Sweeper brush stripe inspection');
  const actions: Action[] = [];
  const width = 7.2,
    unit = width / p.end,
    start = -width / 2;
  const marks = Array.from({ length: Math.floor(p.end / p.spacing) + 1 }, (_, i) => i * p.spacing).filter(
    (n) => p.extra || n !== p.fault,
  );
  if (p.extra) marks.push(p.fault);
  const active = bench.tested || bench.complete;
  const result =
    active && chosen >= 0 ? (p.extra ? marks.filter((n) => n !== chosen) : [...marks, chosen]) : marks;
  box(scene, darkWood, 0, 0.18, -0.83, width + 0.25, 0.34, 1.3);
  box(scene, '#f3e2b7', 0, 0.37, -0.83, width + 0.16, 0.1, 1.21);
  for (const n of result)
    box(
      scene,
      result.includes(n) && n % p.spacing !== 0 ? red : teal,
      start + n * unit,
      0.44,
      -0.83,
      0.11,
      0.027,
      0.94,
    );
  for (const sign of [-1, 1])
    cylinder(scene, steel, sign * (width / 2 + 0.12), 0.44, -0.83, 0.19, 1.21).rotation.x = Math.PI / 2;
  ruler(scene, start, unit, p.end, 0.02, 0.2);
  if (chosen >= 0) {
    const peg = group(scene, start + chosen * unit, 0.22, -0.18);
    cylinder(peg, brass, 0, 0.35, 0, 0.04, 0.7);
    box(peg, red, 0.11, 0.65, 0, 0.24, 0.24, 0.045);
  }
  const robot = pip(scene, start, 0.95, 0.92);
  robot.rotation.y = Math.PI / 2;
  if (active) robot.position.x = start + width;
  if (!bench.complete && bench.direct) {
    const position = Math.max(0, chosen);
    const intervals = Math.floor(position / p.spacing), remainder = position % p.spacing;
    for (const [i, spec] of [
      { key: 'interval', label: 'Whole intervals', value: intervals, step: p.spacing },
      { key: 'remainder', label: 'Extra metres', value: remainder, step: 1 },
    ].entries()) {
      const z = 1.58 + i * 1.26;
      const display = group(scene, 0, 0.13, z);
      box(display, navy, 0, 0.13, 0, 2.84, 0.25, 1.03);
      plaque(display, spec.label + ': ' + spec.value, 0, 0.28, 0, 2.64);
      for (const delta of [-1, 1]) {
        const pad = group(scene, delta * 2.11, 0.13, z);
        box(pad, delta > 0 ? teal : red, 0, 0.13, 0, 1.22, 0.25, 1.03);
        plaque(pad, delta > 0 ? '+1' : '−1', 0, 0.28, 0, 1.04);
        actions.push(action(`RO03-${spec.key}-${delta > 0 ? 'more' : 'less'}`,
          `${delta > 0 ? 'Add' : 'Remove'} ${spec.label.toLowerCase()} (${spec.value})`, pad, () => {
            const next = position + delta * spec.step;
            if (next < 0 || next > p.end || (i === 1 && (remainder + delta < 0 || remainder + delta >= p.spacing))) return;
            bench.edit({ mark: next }, 'interval decomposition');
          }, undefined, true,
          position + delta * spec.step < 0 || position + delta * spec.step > p.end ||
          (i === 1 && (remainder + delta < 0 || remainder + delta >= p.spacing))));
      }
    }
    plaque(scene, `${intervals} × ${p.spacing} + ${remainder} = ${position} m`, 0, 0.22, 3.63, 3.3);
  } else if (!bench.complete) {
    // The full tape stays readable, while a large stationary selector moves
    // the repair flag between metre marks without tiny touch targets.
    for (const sign of [-1, 1]) {
      const pad = group(scene, sign * 1.36, 0.13, 2.38);
      box(pad, navy, 0, 0.13, 0, 1.56, 0.24, 1.18);
      plaque(pad, sign < 0 ? '← 1 m' : '1 m →', 0, 0.29, 0, 1.43);
      actions.push(
        action(
          `RO03-mark-${sign < 0 ? 'less' : 'more'}`,
          `Move repair flag ${sign < 0 ? 'back' : 'forward'} one metre`,
          pad,
          () =>
            bench.edit(
              { mark: Math.max(0, Math.min(p.end, Math.max(0, chosen) + sign)) },
              bench.direct ? 'metres' : 'repair flag',
            ),
        ),
      );
    }
    const stamp = group(scene, 0, 0.13, 2.38);
    box(stamp, teal, 0, 0.13, 0, 0.97, 0.25, 1.18);
    metres(stamp, Math.max(0, chosen), 0, 0.29, 0, 0.43);
    plaque(stamp, p.extra ? 'Lift tab' : 'Refit tab', 0, 0.29, 0.45, 0.9);
    // Set the position directly on a ruler in either work mode.
    for (let n = 0; n <= p.end; n++) {
      const target = group(scene, start + n * unit, 0.22, 0.08);
      box(target, n === chosen ? teal : cream, 0, 0.04, 0, Math.max(0.16, unit - 0.045), 0.075, 0.49);
      metres(target, n, 0, 0.09, 0, 0.23);
      actions.push(
        action(
          `RO03-metre-${n}`,
          `${p.extra ? 'Remove brush tab at' : 'Fit brush tab at'} ${n} m`,
          target,
          () => bench.edit({ mark: n }, bench.direct ? 'metres' : 'brush tab'),
          chosen === n,
        ),
      );
    }
  } else {
    const sand = group(scene, -2.08, 0.13, 2.1);
    box(sand, darkWood, 0, 0.11, 0, 3.26, 0.22, 1.43);
    box(sand, '#dfc38b', 0, 0.26, 0, 3.06, 0.08, 1.25);
    if (bench.use === 1) {
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        const x = 0.52 * Math.cos(a),
          z = 0.46 * Math.sin(a);
        cylinder(sand, teal, x, 0.32, z, 0.06, 0.025);
      }
    }
    actions.push(
      action(
        'RO03-sweep-picture',
        'Sweep a picture into the sand',
        sand,
        () => bench.play(1),
        undefined,
        true,
      ),
    );
    const chalk = group(scene, 2.1, 0.13, 2.1);
    box(chalk, navy, 0, 0.14, 0, 3.2, 0.28, 1.35);
    for (let i = -2; i <= 2; i++) box(chalk, cream, i * 0.53, 0.29, 0, 0.11, 0.025, 0.95);
    actions.push(
      action(
        'RO03-parade-line',
        'Paint a chalk line for the parade',
        chalk,
        () => bench.play(2),
        undefined,
        true,
      ),
    );
  }
  let began: number | undefined;
  return {
    scene,
    actions,
    focus: [0, -0.06, 10.4, 7.7],
    message: bench.complete
      ? 'The brush is ready. Sweep a sand picture or paint a parade line.'
      : `The robot should mark one stripe every ${p.spacing} m. Find the ${p.extra ? 'extra' : 'missing'} stripe and ${p.extra ? 'lift' : 'refit'} its brush tab.`,
    animate(t) {
      began ??= t;
      const elapsed = t - began;
      if (active) {
        const f = bench.complete && bench.plays ? (elapsed * 0.4) % 1 : Math.min(1, elapsed / 3.1);
        robot.position.x = start + f * width;
        if (bench.complete && bench.use === 1) robot.position.z = 2.1 + 0.39 * Math.sin(elapsed * 2);
      }
    },
  };
}

function pickerProblem(round: number, level: number) {
  return pick(round, level, [
    { reach: 30, upper: 12, grip: 6, sizes: [6, 9, 12, 18] },
    { reach: 36, upper: 14, grip: 6, sizes: [8, 12, 16, 20] },
    { reach: 42, upper: 16, grip: 8, sizes: [9, 12, 18, 21] },
  ]);
}
function pickerResult(plan: Plan, round: number, level: number) {
  const p = pickerProblem(round, level);
  const first = integer(plan.first, 24),
    second = integer(plan.second, 24);
  const valid = [first, second].every((n) => n === 0 || p.sizes.includes(n));
  const fitted = first + second;
  const actual = p.upper + fitted + p.grip;
  return { ...p, first, second, fitted, actual, ok: valid && actual === p.reach };
}
function pickerCheck(plan: Plan, round: number, level: number) {
  const r = pickerResult(plan, round, level);
  return {
    ok: r.ok,
    skills: { length: r.ok },
    feedback: r.ok
      ? 'The finger tips reach the pear without pushing it. The picker can work.'
      : r.actual < r.reach
        ? `The fingers are ${r.reach - r.actual} cm short. Try a longer forearm.`
        : `The fingers go ${r.actual - r.reach} cm past the fruit. Try a shorter forearm.`,
  };
}
function pickerFrame(bench: Bench): PlaceFrame {
  const r = pickerResult(bench.plan, bench.round, bench.level);
  const scene = hall('Picker arm fitting station');
  const actions: Action[] = [];
  const unit = 5.18 / r.reach;
  const shoulder = -2.88,
    z = -0.97,
    y = 1.45;
  const at = (n: number) => shoulder + n * unit;
  box(scene, navy, shoulder, 0.32, z, 0.95, 0.64, 0.91);
  cylinder(scene, steel, shoulder, 0.99, z, 0.31, 0.73, 0.28);
  cylinder(scene, brass, shoulder, y, z, 0.31, 0.19).rotation.x = Math.PI / 2;
  const reach = group(scene, shoulder, y, z);
  const armPart = (start: number, length: number, colour: string) => {
    const segment = group(reach, start * unit, 0, 0);
    box(segment, colour, (length * unit) / 2, 0, 0, length * unit, 0.31, 0.44);
    for (const dx of [0, length * unit])
      cylinder(segment, navy, dx, 0, 0.22, 0.13, 0.08).rotation.x = Math.PI / 2;
    return segment;
  };
  armPart(0, r.upper, red);
  let cursor = r.upper;
  for (const [i, length] of [r.first, r.second].entries()) {
    if (!length) continue;
    const forearm = armPart(cursor, length, i === 0 ? teal : '#4794aa');
    cursor += length;
    if (!bench.complete && !bench.direct)
      actions.push(
        action(`RO04-remove-${i}`, `Lift forearm piece ${length} cm`, forearm, () =>
          bench.edit(i === 0 ? { first: r.second, second: 0 } : { second: 0 }, 'forearm pieces'),
        ),
      );
  }
  const hand = group(reach, cursor * unit, 0, 0);
  box(hand, steel, r.grip * unit * 0.28, 0, 0, r.grip * unit * 0.54, 0.29, 0.4);
  const fingers: T.Group[] = [];
  for (const side of [-1, 1]) {
    const finger = group(hand, r.grip * unit * 0.54, side * 0.16, 0);
    box(finger, brass, r.grip * unit * 0.23, 0, 0, r.grip * unit * 0.46, 0.11, 0.16);
    box(finger, darkWood, r.grip * unit * 0.44, -side * 0.075, 0, 0.13, 0.22, 0.19);
    fingers.push(finger);
  }
  // Real ruler marks span shoulder, joints and fruit. The child can compare
  // all three component lengths with the remaining interval.
  box(scene, cream, shoulder + (r.reach * unit) / 2, 0.18, -0.02, r.reach * unit + 0.2, 0.1, 0.67);
  for (let n = 0; n <= r.reach; n++) {
    box(scene, navy, at(n), 0.25, -0.19, 0.025, 0.022, n % 6 === 0 ? 0.22 : 0.11);
    if (n % 6 === 0) metres(scene, n, at(n), 0.25, 0.13, 0.26);
  }
  const tree = group(scene, at(r.reach), 0.13, z);
  cylinder(tree, darkWood, 0.58, 0.81, 0, 0.13, 1.62, 0.1);
  for (const offset of [
    [0.19, 1.8, 0],
    [0.76, 1.9, 0.18],
    [0.56, 2.18, -0.12],
  ] as const) {
    const leaf = new T.Mesh(
      new T.DodecahedronGeometry(0.65, 0),
      new T.MeshStandardMaterial({ color: '#80a85c' }),
    );
    leaf.position.set(offset[0], offset[1], offset[2]);
    leaf.scale.set(1, 0.79, 0.8);
    tree.add(leaf);
  }
  const fruit = group(scene, at(r.reach), y, z);
  const pearBody = new T.Mesh(
    new T.SphereGeometry(0.145, 12, 9),
    new T.MeshStandardMaterial({ color: '#e1c865' }),
  );
  pearBody.scale.set(0.85, 1.3, 0.84);
  fruit.add(pearBody);
  cylinder(fruit, darkWood, 0, 0.2, 0, 0.025, 0.16);
  rod(tree, darkWood, new T.Vector3(0.52, 1.42, 0), new T.Vector3(0, y - 0.13, 0), 0.035);
  const cart = wagon(scene, red, false);
  cart.position.set(3.35, 0.13, 0.93);
  if (!bench.complete) {
    const sockets = choiceRack(scene, r.sizes, 1.89, bench.direct ? r.fitted : r.second || r.first);
    for (const [i, length] of r.sizes.entries()) {
      const dock = sockets[i]!;
      box(dock, teal, 0, 0.32, -0.1, Math.min(1.09, length * 0.045), 0.23, 0.44);
      for (const s of [-1, 1])
        cylinder(dock, navy, s * Math.min(0.48, length * 0.022), 0.32, 0.13, 0.085, 0.075).rotation.x =
          Math.PI / 2;
      metres(dock, length, 0, 0.17, 0.37, 0.3);
      actions.push(
        action(
          `RO04-piece-${length}`,
          `${bench.direct ? 'Set forearm to' : 'Slide in'} ${length} cm${bench.direct ? '' : ' forearm piece'}`,
          dock,
          () =>
            bench.edit(
              bench.direct ? { first: length, second: 0 } : r.first ? { second: length } : { first: length },
              bench.direct ? 'centimetres' : 'forearm pieces',
            ),
        ),
      );
    }
    if (bench.direct && r.fitted) {
      const clear = group(scene, 0, 0.13, 3.28);
      box(clear, navy, 0, 0.15, 0, 1.62, 0.3, 0.95);
      plaque(clear, 'Lift pieces', 0, 0.32, 0, 1.45);
      actions.push(
        action('RO04-clear', 'Set the forearm back to zero', clear, () =>
          bench.edit({ first: 0, second: 0 }, 'centimetres'),
        ),
      );
    }
  } else {
    actions.push(
      action('RO04-pick-pears', 'Pick pears into the cart', cart, () => bench.play(1), undefined, true),
    );
    const foam = group(scene, -0.22, 0.13, 1.92);
    for (let i = 0; i < 3; i++)
      box(
        foam,
        ['#e7b66c', '#5c9988', '#bd6a51'][i]!,
        i * 0.43,
        0.27 + i * 0.1,
        0,
        0.39,
        0.55 + i * 0.2,
        0.47,
      );
    actions.push(
      action('RO04-stack-foam', 'Rearrange the foam towers', foam, () => bench.play(2), undefined, true),
    );
    if (bench.use === 2) foam.position.x = at(r.reach) - 0.45;
  }
  const tested = bench.tested || bench.complete;
  if (tested && !r.ok) {
    const x = at(r.actual);
    box(
      scene,
      red,
      (x + at(r.reach)) / 2,
      0.37,
      -0.24,
      Math.max(0.04, Math.abs(x - at(r.reach))),
      0.055,
      0.12,
    );
  }
  pip(scene, -3.6, 2.08);
  let began: number | undefined;
  return {
    scene,
    actions,
    focus: [0, -0.13, 10.5, 7.8],
    message: bench.complete
      ? 'The picker reaches the fruit. Load pears or work on foam towers.'
      : `Shoulder to pear: ${r.reach} cm. Upper arm ${r.upper} cm and gripper ${r.grip} cm. Fit the forearm.`,
    animate(t) {
      began ??= t;
      const elapsed = t - began!;
      if (bench.complete && bench.use === 1) {
        const f = (elapsed % 3) / 3;
        reach.rotation.y = 0.38 * Math.sin(f * Math.PI);
        fingers.forEach((finger, i) => (finger.rotation.z = (i ? -1 : 1) * 0.22 * Math.sin(f * Math.PI)));
        fruit.position.set(
          T.MathUtils.lerp(at(r.reach), 3.35, f),
          T.MathUtils.lerp(y, 0.66, f),
          T.MathUtils.lerp(z, 0.96, f),
        );
      } else if (bench.complete && bench.use === 2) {
        reach.rotation.y = 0.43 * Math.sin(elapsed);
      } else if (tested) {
        fingers.forEach((finger, i) => (finger.rotation.z = (i ? -1 : 1) * 0.28 * Math.min(1, elapsed)));
      }
    },
  };
}

const humanoidParts = ['head', 'torso', 'arms'] as const;
function legProblem(round: number, level: number) {
  return pick(round, level, [
    { thigh: 14, shin: 12, boot: 4, rightThigh: 16, rightBoot: 4, sizes: [8, 10, 12, 14] },
    { thigh: 16, shin: 13, boot: 5, rightThigh: 18, rightBoot: 4, sizes: [10, 12, 13, 15] },
    { thigh: 18, shin: 14, boot: 6, rightThigh: 20, rightBoot: 5, sizes: [11, 13, 14, 16] },
  ]);
}
function legResult(plan: Plan, round: number, level: number) {
  const p = legProblem(round, level);
  const left = p.thigh + p.shin + p.boot;
  const right = p.rightThigh + (plan.shin ?? 0) + p.rightBoot;
  const body = humanoidParts.every((key) => plan[key] === 1);
  const equal = p.sizes.includes(plan.shin ?? 0) && left === right;
  return { ...p, left, right, body, equal, ok: body && equal };
}
function legCheck(plan: Plan, round: number, level: number) {
  const r = legResult(plan, round, level);
  return {
    ok: r.ok,
    skills: plan.shin ? { sums: r.equal } : {},
    feedback: r.ok
      ? `Both legs are ${r.left} cm long and the hip bar is level.`
      : !r.body
        ? 'Clip the torso, head and both arms onto the testing stand.'
        : !plan.shin
          ? 'Choose a right shin from the parts rack.'
          : `The left leg is ${r.left} cm and the right is ${r.right} cm. The supported hip bar tilts by the difference.`,
  };
}
function legFrame(bench: Bench): PlaceFrame {
  const r = legResult(bench.plan, bench.round, bench.level);
  const scene = hall('Humanoid assembly stand');
  const actions: Action[] = [];
  const unit = 0.061;
  const stand = group(scene, 0, 0.12, -1.45);
  for (const x of [-1.48, 1.48]) {
    box(stand, navy, x, 0.19, 0, 0.74, 0.37, 0.91);
    box(stand, steel, x, 1.4, -0.34, 0.13, 2.54, 0.14);
    box(stand, brass, x, 2.65, -0.34, 0.33, 0.17, 0.35);
  }
  box(stand, steel, 0, 2.64, -0.34, 3.12, 0.16, 0.13);
  const robot = group(scene, 0, 0.13, -1.13);
  const assembled = bench.complete || bench.tested;
  const rightHeight = (assembled ? r.right : r.left) * unit;
  const leftHeight = r.left * unit;
  const hipWidth = 0.87;
  const hipY = (leftHeight + rightHeight) / 2;
  const hip = group(robot, 0, hipY, 0);
  hip.rotation.z = Math.atan2(rightHeight - leftHeight, hipWidth);
  box(hip, navy, 0, 0, 0, 1.1, 0.24, 0.47);
  box(hip, brass, 0, 0.15, 0.25, 0.99, 0.075, 0.09);
  const legs: T.Group[] = [];
  function leg(x: number, thigh: number, shin: number, boot: number, supportedHeight: number) {
    const limb = group(robot, x, supportedHeight, 0);
    const tibia = group(limb, 0, -(thigh + shin / 2) * unit, 0);
    box(limb, warmRed, 0, (-thigh * unit) / 2, 0, 0.26, thigh * unit, 0.34);
    cylinder(limb, steel, 0, -thigh * unit, 0.16, 0.15, 0.075).rotation.x = Math.PI / 2;
    if (shin) box(tibia, teal, 0, 0, 0, 0.25, shin * unit, 0.31);
    if (shin) {
      box(limb, navy, 0, -(thigh + shin + boot / 2) * unit, 0.12, 0.39, boot * unit, 0.58);
      box(limb, brass, 0, -(thigh + shin + boot) * unit + 0.035, 0.16, 0.42, 0.08, 0.56);
    }
    legs.push(limb);
  }
  leg(-hipWidth / 2, r.thigh, r.shin, r.boot, leftHeight);
  leg(hipWidth / 2, r.rightThigh, integer(bench.plan.shin, 18), r.rightBoot, rightHeight);
  const torso = group(hip, 0, 0.48, 0);
  box(torso, red, 0, 0, 0, 0.86, 0.78, 0.5);
  box(torso, cream, 0, 0.12, 0.27, 0.58, 0.25, 0.08);
  for (const x of [-0.16, 0.16]) cylinder(torso, navy, x, 0.12, 0.33, 0.055, 0.04).rotation.x = Math.PI / 2;
  const head = group(hip, 0, 1.11, 0);
  box(head, teal, 0, 0, 0, 0.62, 0.49, 0.48);
  box(head, navy, 0, 0.03, 0.25, 0.48, 0.24, 0.07);
  for (const x of [-0.12, 0.12]) cylinder(head, cream, x, 0.03, 0.3, 0.06, 0.07).rotation.x = Math.PI / 2;
  cylinder(head, brass, 0, 0.35, 0, 0.032, 0.2);
  const arms: T.Group[] = [];
  for (const s of [-1, 1]) {
    const arm = group(hip, s * 0.57, 0.71, 0);
    cylinder(arm, brass, 0, 0, 0, 0.14, 0.19).rotation.x = Math.PI / 2;
    box(arm, teal, 0, -0.24, 0, 0.22, 0.5, 0.32);
    cylinder(arm, steel, 0, -0.49, 0.1, 0.12, 0.07).rotation.x = Math.PI / 2;
    box(arm, steel, 0, -0.67, 0, 0.22, 0.33, 0.27);
    box(arm, cream, 0, -0.87, 0, 0.32, 0.15, 0.3);
    arms.push(arm);
  }
  torso.visible = bench.plan.torso === 1;
  head.visible = bench.plan.head === 1;
  arms.forEach((a) => (a.visible = bench.plan.arms === 1));
  const targetLine = group(scene, 0, leftHeight + 0.13, -1.49);
  box(targetLine, cream, 0, 0, 0.72, 2.2, 0.027, 0.09);
  box(scene, cream, 0, 0.148, -0.6, 2.2, 0.026, 0.08);
  if (!bench.complete) {
    const rack = group(scene, -3.2, 0.13, -0.8);
    for (const [i, key] of humanoidParts.entries()) {
      const dock = group(rack, 0, 0, (i - 1) * 1.4);
      box(dock, bench.plan[key] === 1 ? '#b8d4bd' : wood, 0, 0.14, 0, 1.48, 0.28, 1.2);
      if (bench.plan[key] !== 1) {
        if (key === 'head') {
          box(dock, teal, 0, 0.51, -0.15, 0.59, 0.46, 0.42);
          box(dock, navy, 0, 0.52, 0.07, 0.44, 0.19, 0.055);
        } else if (key === 'torso') box(dock, red, 0, 0.55, -0.15, 0.67, 0.53, 0.47);
        else for (const s of [-1, 1]) box(dock, steel, s * 0.21, 0.48, -0.12, 0.25, 0.57, 0.32);
      }
      plaque(dock, key, 0, 0.32, 0.48, 1.13);
      actions.push(
        action(
          `RO05-${key}`,
          `${bench.plan[key] === 1 ? 'Remove' : 'Clip on'} ${key === 'arms' ? 'both arms and hands' : key}`,
          dock,
          () => bench.edit({ [key]: bench.plan[key] === 1 ? 0 : 1 }, 'body modules'),
          bench.plan[key] === 1,
        ),
      );
    }
    const totals = r.sizes.map((n) => n + r.rightThigh + r.rightBoot);
    const sockets = choiceRack(scene, bench.direct ? totals : r.sizes, 2.43, bench.direct ? r.right : bench.plan.shin ?? 0);
    if (bench.direct) plaque(scene, 'Make the right leg total', 0, 0.24, 1.54, 3.1);
    for (const [i, n] of r.sizes.entries()) {
      const dock = sockets[i]!;
      if (bench.direct) {
        const total = totals[i]!;
        plaque(dock, total + ' cm', 0, 0.28, 0, 1.02);
        actions.push(action(`RO05-total-${total}`, 'Set right leg total to ' + total + ' cm', dock,
          () => bench.edit({ shin: n }, 'equal total lengths'), bench.plan.shin === n));
        continue;
      }
      box(dock, teal, 0, 0.29, -0.15, Math.min(1.1, n * 0.07), 0.23, 0.39);
      for (const s of [-1, 1])
        cylinder(dock, steel, s * Math.min(0.48, n * 0.034), 0.3, 0.06, 0.09, 0.09).rotation.x = Math.PI / 2;
      metres(dock, n, 0, 0.17, 0.37, 0.31);
      actions.push(
        action(
          `RO05-shin-${n}`,
          `${bench.direct ? 'Set right shin length to' : 'Fit'} ${n} cm${bench.direct ? '' : ' right shin'}`,
          dock,
          () => bench.edit({ shin: n }, bench.direct ? 'centimetres' : 'shin stock'),
          bench.plan.shin === n,
        ),
      );
    }
  } else {
    const walk = group(scene, -2.7, 0.13, 1.75);
    box(walk, teal, 0, 0.12, 0, 1.58, 0.23, 1.12);
    plaque(walk, 'Walk', 0, 0.28, 0, 1.25);
    const wave = group(scene, 2.7, 0.13, 1.75);
    box(wave, red, 0, 0.12, 0, 1.58, 0.23, 1.12);
    plaque(wave, 'Wave', 0, 0.28, 0, 1.25);
    actions.push(
      action(
        'RO05-walk',
        'Lower the stand and walk the humanoid',
        walk,
        () => bench.play(1),
        undefined,
        true,
      ),
    );
    actions.push(
      action('RO05-wave', 'Teach the humanoid a two-handed wave', wave, () => bench.play(2), undefined, true),
    );
    if (bench.plays) stand.position.z = -2.6;
  }
  pip(scene, 3.53, 0.46, 0.88);
  plaque(scene, `L: ${r.thigh} + ${r.shin} + ${r.boot} cm`, -2.24, 0.24, 0.36, 2.32);
  plaque(scene, `R: ${r.rightThigh} + ? + ${r.rightBoot} cm`, 2.24, 0.24, 0.36, 2.32);
  return {
    scene,
    actions,
    focus: [0, -0.22, 10.4, 8.1],
    message: bench.complete
      ? 'The humanoid stands level. Take it for a walk or teach it a two-handed wave.'
      : `Build the body. Left: ${r.thigh} + ${r.shin} + ${r.boot} cm. Right: ${r.rightThigh} + ? + ${r.rightBoot} cm. Fit matching total legs.`,
    animate(t) {
      if (bench.complete && bench.use === 1) {
        robot.position.z = -1.13 + Math.sin(t * 0.9) * 1.6;
        legs.forEach((leg, i) => (leg.rotation.x = Math.sin(t * 4 + i * Math.PI) * 0.32));
        arms.forEach((arm, i) => (arm.rotation.x = -Math.sin(t * 4 + i * Math.PI) * 0.27));
      }
      if (bench.complete && bench.use === 2)
        arms.forEach((arm, i) => {
          arm.rotation.z = (i ? 1 : -1) * (1.67 + 0.26 * Math.sin(t * 4 + i));
        });
    },
  };
}

const harvesterParts = ['cab', 'feeder', 'tank', 'spout'] as const;
function harvestProblem(round: number, level: number) {
  return pick(round, level, [
    { field: 6, passes: 2, gate: 4 },
    { field: 6, passes: 3, gate: 2 },
    { field: 8, passes: 2, gate: 4 },
  ]);
}
function harvestResult(plan: Plan, round: number, level: number) {
  const p = harvestProblem(round, level);
  const left = integer(plan.left, 4),
    right = integer(plan.right, 4);
  const passes = integer(plan.passes, 4);
  const width = 1 + (left + right) / 2;
  const sharing = passes === p.passes && width * passes === p.field;
  const fit = left === right && width <= p.gate;
  const body = harvesterParts.every((part) => plan[part] === 1);
  return {
    ...p,
    requiredPasses: p.passes,
    left,
    right,
    passes,
    width,
    sharing,
    fit,
    body,
    ok: sharing && fit && body,
  };
}
function harvestCheck(plan: Plan, round: number, level: number) {
  const r = harvestResult(plan, round, level);
  return {
    ok: r.ok,
    skills: { sharing: r.sharing, fit: r.fit },
    feedback: r.ok
      ? `Your ${r.width} m header covers the ${r.field} m field in ${r.passes} equal passes.`
      : !r.body
        ? 'Complete the cab, feeder, tank and unloading spout first.'
        : r.left !== r.right
          ? 'The wings need matching widths. The reel is off centre.'
          : r.width > r.gate
            ? `The ${r.width} m header does not fit through the ${r.gate} m practice gate.`
            : r.passes !== r.requiredPasses
              ? 'Choose the required number of passes.'
              : r.width * r.passes < r.field
                ? `${r.field - r.width * r.passes} m of wheat remains standing after the passes.`
                : r.width * r.passes > r.field
                  ? 'The passes would run outside the field. Narrow the header or check the pass plan.'
                  : 'The brief needs its named number of equal passes.',
  };
}
function harvester(parent: T.Group, plan: Plan, left: number, right: number) {
  const root = group(parent);
  box(root, navy, 0, 0.36, 0, 1.22, 0.35, 1.92);
  box(root, warmRed, 0, 0.67, 0, 1.31, 0.53, 1.85);
  for (const side of [-1, 1]) {
    cylinder(root, navy, side * 0.71, 0.51, 0.59, 0.43, 0.28).rotation.z = Math.PI / 2;
    cylinder(root, brass, side * 0.88, 0.51, 0.59, 0.19, 0.08).rotation.z = Math.PI / 2;
    cylinder(root, navy, side * 0.68, 0.37, -0.64, 0.3, 0.21).rotation.z = Math.PI / 2;
    cylinder(root, steel, side * 0.81, 0.37, -0.64, 0.11, 0.075).rotation.z = Math.PI / 2;
  }
  const cab = group(root, -0.22, 0.84, 0.47);
  box(cab, warmRed, 0, 0.37, 0, 0.79, 0.79, 0.83);
  box(cab, '#84b9c1', 0, 0.42, 0.43, 0.67, 0.58, 0.06);
  box(cab, '#91c6c7', 0.42, 0.42, 0, 0.055, 0.58, 0.67);
  box(cab, cream, 0, 0.79, 0, 0.89, 0.14, 0.9);
  box(cab, navy, 0.08, 0.23, 0.29, 0.33, 0.055, 0.13);
  cab.visible = plan.cab === 1;
  const feeder = group(root, 0, 0.52, 1.04);
  box(feeder, steel, 0, 0, 0.3, 0.6, 0.28, 0.8).rotation.x = 0.12;
  for (let i = -1; i <= 1; i++) box(feeder, navy, i * 0.17, 0.09, 0.23, 0.08, 0.06, 0.76);
  feeder.visible = plan.feeder === 1;
  const tank = group(root, 0, 0.92, -0.41);
  box(tank, warmRed, 0, 0.35, 0, 1.25, 0.64, 0.94);
  box(tank, darkWood, 0, 0.7, 0, 1.05, 0.08, 0.7);
  for (const s of [-1, 1]) box(tank, cream, s * 0.57, 0.76, 0, 0.09, 0.27, 0.92);
  tank.visible = plan.tank === 1;
  const grain = group(tank, 0, 0.79, 0);
  for (let i = 0; i < 6; i++)
    cylinder(grain, gold, ((i % 3) - 1) * 0.24, 0, (Math.floor(i / 3) - 0.5) * 0.28, 0.09, 0.1, 0.08, 8);
  const spout = group(root, 0.47, 1.34, -0.45);
  rod(spout, steel, new T.Vector3(0, 0, 0), new T.Vector3(0.85, 0.41, -0.05), 0.083);
  rod(spout, navy, new T.Vector3(0.85, 0.41, -0.05), new T.Vector3(1, 0.22, -0.05), 0.08);
  spout.visible = plan.spout === 1;
  const leftWidth = left / 2,
    rightWidth = right / 2;
  const width = 1 + leftWidth + rightWidth;
  const hx = (rightWidth - leftWidth) / 2;
  const header = group(root, hx, 0.28, 1.54);
  box(header, warmRed, 0, 0.06, 0, width, 0.15, 0.74);
  box(header, steel, 0, -0.035, 0.36, width, 0.09, 0.11);
  for (let x = -width / 2 + 0.08; x < width / 2; x += 0.18)
    box(header, cream, x, -0.045, 0.42, 0.055, 0.075, 0.23);
  const reel = group(header, 0, 0.33, 0.18);
  cylinder(reel, navy, 0, 0, 0, 0.1, width).rotation.z = Math.PI / 2;
  for (let j = 0; j < 6; j++) {
    const blade = group(reel);
    blade.rotation.x = (j * Math.PI) / 3;
    box(blade, brass, 0, 0.22, 0, width - 0.04, 0.075, 0.11);
  }
  for (const x of [-width / 2 + 0.04, width / 2 - 0.04]) {
    cylinder(header, steel, x, 0.33, 0.18, 0.28, 0.09).rotation.z = Math.PI / 2;
  }
  const leftJoin = -width / 2 + leftWidth,
    rightJoin = width / 2 - rightWidth;
  for (const x of [leftJoin, rightJoin]) box(header, cream, x, 0.18, 0, 0.06, 0.12, 0.71);
  for (const s of [-1, 1]) {
    box(root, steel, s * 0.62, 0.62, -0.08, 0.08, 0.13, 0.72);
    for (let i = 0; i < 3; i++) box(root, cream, s * 0.69, 0.35 + i * 0.16, 0.13, 0.09, 0.08, 0.35);
  }
  return { root, reel, spout, tank, grain };
}
function harvestFrame(bench: Bench): PlaceFrame {
  const r = harvestResult(bench.plan, bench.round, bench.level);
  const scene = hall('Harvester and practice wheat field', true);
  const actions: Action[] = [];
  const scale = 0.85;
  const fieldWidth = r.field * scale;
  const startX = -fieldWidth / 2;
  const front = 1.1,
    back = -2.76,
    length = front - back;
  box(scene, '#aa8a51', 0, 0.15, (front + back) / 2, fieldWidth + 0.06, 0.1, length + 0.06);
  const cols = r.field * 2,
    rows = 9;
  const stalks: { object: T.Group; x: number; z: number }[] = [];
  for (let c = 0; c < cols; c++)
    for (let j = 0; j < rows; j++) {
      const x = startX + ((c + 0.5) * scale) / 2;
      const z = back + ((j + 0.5) * length) / rows;
      const wheat = group(scene, x, 0.23, z);
      cylinder(wheat, '#c4a655', 0, 0.17, 0, 0.022, 0.35, 0.024, 6);
      cylinder(wheat, gold, 0, 0.38, 0, 0.055, 0.17, 0.065, 7);
      stalks.push({ object: wheat, x: x - startX, z });
    }
  for (const s of [-1, 1]) {
    const border = group(scene, (s * fieldWidth) / 2, 0.12, (front + back) / 2);
    box(border, cream, 0, 0.08, 0, 0.05, 0.07, length);
    cylinder(border, navy, 0, 0.31, -length / 2, 0.045, 0.54);
    cylinder(border, navy, 0, 0.31, length / 2, 0.045, 0.54);
  }
  for (let i = 0; i <= r.field; i++) {
    const x = startX + i * scale;
    box(scene, cream, x, 0.21, back - 0.16, 0.038, 0.04, 0.19);
    metres(scene, i, x, 0.24, back - 0.39, 0.24);
  }
  if (r.passes > 0) {
    for (let i = 0; i <= r.passes; i++) {
      const x = startX + i * r.width * scale;
      if (x > fieldWidth / 2 + 0.21) break;
      box(scene, teal, x, 0.21, front + 0.15, 0.049, 0.05, 0.22);
    }
  }
  const machine = harvester(scene, bench.plan, r.left, r.right);
  machine.root.scale.setScalar(scale);
  machine.root.position.set(0, 0.16, 1.62);
  machine.root.rotation.y = Math.PI;
  const active = bench.tested || bench.complete;
  const runnable = active && r.body && r.fit && r.passes > 0;
  const completedPasses = runnable ? Math.min(r.passes, Math.floor(r.field / r.width)) : 0;
  const coverage = completedPasses * r.width * scale;
  if (runnable) {
    stalks.forEach((stalk) => (stalk.object.visible = stalk.x >= coverage));
    const lastPass = Math.max(0, completedPasses - 1);
    machine.root.position.set(startX + (lastPass + 0.5) * r.width * scale, 0.16, lastPass % 2 ? front : back);
    machine.root.rotation.y = lastPass % 2 ? 0 : Math.PI;
  }
  const parts = [
    { key: 'cab', x: -4.0, z: -1.86, c: warmRed },
    { key: 'feeder', x: -4.05, z: -0.32, c: steel },
    { key: 'tank', x: 4.0, z: -1.86, c: warmRed },
    { key: 'spout', x: 4.05, z: -0.32, c: navy },
  ] as const;
  if (!bench.complete) {
    for (const { key, x, z, c } of parts) {
      const dock = group(scene, x, 0.13, z);
      box(dock, bench.plan[key] === 1 ? '#a9c5ae' : wood, 0, 0.12, 0, 1.25, 0.24, 1.19);
      if (bench.plan[key] !== 1) {
        if (key === 'cab') {
          box(dock, c, 0, 0.52, -0.09, 0.69, 0.57, 0.56);
          box(dock, '#96c5ca', 0, 0.55, 0.19, 0.52, 0.36, 0.05);
        } else if (key === 'feeder') {
          box(dock, c, 0, 0.38, -0.12, 0.67, 0.23, 0.67);
          for (let i = -1; i <= 1; i++) box(dock, navy, i * 0.18, 0.53, -0.12, 0.055, 0.045, 0.63);
        } else if (key === 'tank') {
          box(dock, c, 0, 0.43, -0.1, 0.83, 0.4, 0.65);
          box(dock, darkWood, 0, 0.65, -0.1, 0.64, 0.06, 0.48);
        } else {
          rod(dock, c, new T.Vector3(-0.46, 0.43, -0.16), new T.Vector3(0.37, 0.74, -0.16), 0.09);
          rod(dock, brass, new T.Vector3(0.37, 0.74, -0.16), new T.Vector3(0.46, 0.51, -0.16), 0.08);
        }
      }
      plaque(dock, key, 0, 0.28, 0.47, 1.14);
      actions.push(
        action(
          `RO06-body-${key}`,
          `${bench.plan[key] === 1 ? 'Lift' : 'Fit'} the ${key}`,
          dock,
          () => bench.edit({ [key]: bench.plan[key] === 1 ? 0 : 1 }, 'machine modules'),
          bench.plan[key] === 1,
        ),
      );
    }
    const sizes = [0, 1, 2, 3, 4];
    // Individual wing sockets let the child compare equal or unmatched
    // lengths. Each marked support uses half-metre units.
    if (bench.direct) {
      const widths = sizes.map((n) => n + 1);
      const racks = choiceRack(scene, widths, 2.8, r.width);
      plaque(scene, 'Total header width', 0, 0.26, 1.9, 2.7);
      for (const [i, width] of widths.entries()) {
        const dock = racks[i]!;
        plaque(dock, width + ' m', 0, 0.29, 0, 1.13);
        actions.push(action(`RO06-width-${width}`, 'Set total header to ' + width + ' m',
          dock, () => bench.edit({ left: i, right: i }, 'field width division'), r.width === width));
      }
      plaque(scene, `${r.passes} × ${r.width} m per pass`, 0, 0.23, 3.62, 3);
    } else for (const [i, side] of ['left', 'right'].entries()) {
      const sockets = choiceRack(scene, sizes, 2.74 + i * 1.25, bench.plan[side] ?? 0);
      plaque(scene, side === 'left' ? 'Left wing' : 'Right wing', -4.36, 0.31, 2.74 + i * 1.25, 1.12);
      for (const [j, n] of sizes.entries()) {
        const dock = sockets[j]!;
        box(dock, side === 'left' ? red : teal, 0, 0.29, -0.12, Math.max(0.08, n * 0.28), 0.22, 0.49);
        plaque(dock, n / 2 + ' m', 0, 0.19, 0.38, 1.04);
        actions.push(
          action(
            `RO06-${side}-${n}`,
            `${bench.direct ? 'Set' : 'Fit'} ${side} wing to ${n / 2} m`,
            dock,
            () => bench.edit({ [side]: n }, bench.direct ? 'wing widths' : 'reel wing'),
            bench.plan[side] === n,
          ),
        );
      }
    }
    const pass = group(scene, 4.03, 0.13, 1.21);
    box(pass, navy, 0, 0.13, 0, 1.48, 0.26, 1.02);
    plaque(pass, `${r.passes} passes`, 0, 0.3, 0, 1.3);
    actions.push(
      action(
        'RO06-pass-change',
        'Change the number of adjacent passes',
        pass,
        () =>
          bench.edit({ passes: r.passes >= 4 ? 1 : r.passes + 1 }, bench.direct ? 'pass count' : 'pass pegs'),
        undefined,
        true,
      ),
    );
  } else {
    const trailer = wagon(scene, red, false);
    trailer.position.set(3.76, 0.13, 1.23);
    const maze = group(scene, -3.65, 0.13, 1.39);
    box(maze, navy, 0, 0.16, 0, 1.13, 0.32, 1.15);
    plaque(maze, 'Maze', 0, 0.35, 0, 1.0);
    actions.push(
      action(
        'RO06-drive-unload',
        'Drive and unload grain into the trailer',
        trailer,
        () => bench.play(1),
        undefined,
        true,
      ),
    );
    actions.push(
      action(
        'RO06-mow-maze',
        'Mow a pattern into the practice field',
        maze,
        () => bench.play(2),
        undefined,
        true,
      ),
    );
    if (bench.use === 1) {
      for (let i = 0; i < 3; i++) quayCrate(trailer, (i - 1) * 0.21, 0.67, 0, 0.19, '#dfb674');
      machine.grain.visible = false;
    }
    if (bench.use === 2)
      stalks.forEach(
        (stalk, i) => (stalk.object.visible = (Math.floor(i / rows) + Math.floor((i % rows) / 2)) % 3 === 0),
      );
  }
  const robot = pip(scene, 4.25, -3.21, 0.86);
  let began: number | undefined;
  function traverse(elapsed: number) {
    const maxPass = Math.max(0, Math.min(r.passes, Math.floor(r.field / r.width)));
    if (!maxPass) return;
    const traverseTime = 2.1,
      turnTime = 0.9,
      cycle = traverseTime + turnTime;
    const n = Math.min(maxPass - 1, Math.floor(elapsed / cycle));
    const time = elapsed - n * cycle;
    const f = Math.min(1, time / traverseTime);
    const x = startX + (n + 0.5) * r.width * scale;
    const z = n % 2 ? T.MathUtils.lerp(back, front, f) : T.MathUtils.lerp(front, back, f);
    machine.root.position.set(x, 0.16, z);
    machine.root.rotation.y = n % 2 ? 0 : Math.PI;
    if (time > traverseTime && n < maxPass - 1) {
      const turn = Math.min(1, (time - traverseTime) / turnTime);
      machine.root.position.x = x + turn * r.width * scale;
      machine.root.position.z = (n % 2 ? front : back) + (n % 2 ? 1 : -1) * 0.56 * Math.sin(Math.PI * turn);
      machine.root.rotation.y = (n % 2 ? 0 : Math.PI) + Math.PI * turn;
    }
    machine.reel.rotation.x = elapsed * 5;
    stalks.forEach((stalk) => {
      const strip = Math.floor(stalk.x / (r.width * scale));
      const reached = n % 2 ? stalk.z <= z : stalk.z >= z;
      stalk.object.visible = strip >= maxPass || strip > n || (strip === n && !reached);
      if (bench.complete && bench.use === 2)
        stalk.object.visible =
          stalk.object.visible && (Math.round(stalk.x * 3) + Math.round(stalk.z * 2)) % 3 === 0;
    });
  }
  return {
    scene,
    actions,
    focus: [0, -0.06, 10.8, 9.1],
    message: bench.complete
      ? 'The full harvester works. Drive and unload it, or cut a practice pattern.'
      : `Field ${r.field} m wide. Make exactly ${harvestProblem(bench.round, bench.level).passes} equal adjacent passes with matching wings. Gate is ${r.gate} m.`,
    animate(t) {
      began ??= t;
      const elapsed = t - began!;
      if (bench.complete && bench.use === 2) {
        machine.root.position.set(
          Math.sin(elapsed * 0.75) * fieldWidth * 0.37,
          0.16,
          (front + back) / 2 + Math.cos(elapsed * 0.75) * length * 0.34,
        );
        machine.root.rotation.y = elapsed * 0.75 + Math.PI / 2;
        machine.reel.rotation.x = elapsed * 4;
      } else if (runnable) {
        traverse(elapsed);
        if (bench.complete && bench.use === 1 && elapsed > r.passes * 3) {
          const f = Math.min(1, (elapsed - r.passes * 3) / 1.35);
          machine.root.position.x = T.MathUtils.lerp(machine.root.position.x, 2.52, f);
          machine.root.position.z = T.MathUtils.lerp(machine.root.position.z, 1.17, f);
          machine.root.rotation.y = T.MathUtils.lerp(machine.root.rotation.y, 0, f);
          machine.spout.rotation.y = 0.21 * f;
        }
      }
    },
  };
}

export const mechanisms: Record<string, Brief> = {
  RO01: {
    title: 'The mill runs backwards',
    skill: 'pattern',
    initial: () => ({ idler: 0, prediction: 0 }),
    check: gearCheck,
    hint: () =>
      'Two touching cogs turn in opposite directions. Follow that change for every pair, from the handle to the scoop.',
    frame: gearFrame,
  },
  RO02: {
    title: 'The stamper misses the card',
    skill: 'length',
    initial: () => ({ radius: 0, travel: 0 }),
    check: stampCheck,
    hint: (bench) =>
      `The pin is the same distance from the centre on both sides of a turn. Compare both distances with the ${stampProblem(bench.round, bench.level).target} cm card.`,
    frame: stampFrame,
  },
  RO03: {
    title: 'A missing brush stripe',
    skill: 'data',
    initial: () => ({ mark: -1 }),
    check: brushCheck,
    hint: (bench) =>
      `Look for gaps of ${brushProblem(bench.round, bench.level).spacing} m between the old stripes. Move along the measuring tape to the place where the repeat breaks.`,
    frame: brushFrame,
  },
  RO04: {
    title: 'A hand that can reach',
    skill: 'length',
    initial: () => ({ first: 0, second: 0 }),
    check: pickerCheck,
    hint: (bench) => {
      const r = pickerProblem(bench.round, bench.level);
      return `The shoulder ruler reaches ${r.reach} cm. The upper arm already uses ${r.upper} and the gripper uses ${r.grip}. Measure what remains between the joints.`;
    },
    frame: pickerFrame,
  },
  RO05: {
    title: 'Stand up and wave',
    skill: 'sums',
    initial: () => ({ head: 0, torso: 0, arms: 0, shin: 0 }),
    check: legCheck,
    hint: (bench) => {
      const r = legProblem(bench.round, bench.level);
      return `Add the three parts of the left leg. The right thigh and boot already use ${r.rightThigh} and ${r.rightBoot} cm. Make the total match.`;
    },
    frame: legFrame,
  },
  RO06: {
    title: 'Make a whole harvester',
    skill: 'sharing',
    initial: () => ({ cab: 0, feeder: 0, tank: 0, spout: 0, left: 0, right: 0, passes: 2 }),
    check: harvestCheck,
    hint: (bench) => {
      const r = harvestProblem(bench.round, bench.level);
      return `Draw ${r.passes} equal strips across the ${r.field} m field. Each header includes the 1 m centre and two matching wings.`;
    },
    frame: harvestFrame,
  },
};
