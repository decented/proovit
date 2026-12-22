import { stoneMotion } from './stoneMotion';
import {wharfEdges, plaque} from './measure-art';
import * as T from 'three';
import type { Action, PlaceFrame } from '../../contract';
import {
  box,
  brass,
  cream,
  cylinder,
  darkWood,
  group,
  navy,
  red,
  sea,
  stone,
  strut,
  teal,
  wood,
} from '../scenery';
import type { Bench, Brief, Check, Plan } from './types';

// Cast numbers on weights and cargo. Geometry keeps them visible without fonts or textures.
const digitSegments = [
  'abcdef',
  'bc',
  'abdeg',
  'abcdg',
  'bcfg',
  'acdfg',
  'acdefg',
  'abc',
  'abcdefg',
  'abcdfg',
];
function numberMark(
  parent: T.Object3D,
  value: number,
  x: number,
  y: number,
  z: number,
  size = 0.32,
  colour = cream,
) {
  const digits = `${value}`;
  const width = size * 0.65;
  const thick = size * 0.12;
  const marks = group(parent, x, y, z);
  for (let i = 0; i < digits.length; i++) {
    const segments = digitSegments[Number(digits[i])] ?? '';
    const cx = (i - (digits.length - 1) / 2) * (width + thick * 2);
    const bars: [string, number, number, number, number][] = [
      ['a', cx, -size / 2, width, thick],
      ['b', cx + width / 2, -size / 4, thick, size / 2],
      ['c', cx + width / 2, size / 4, thick, size / 2],
      ['d', cx, size / 2, width, thick],
      ['e', cx - width / 2, size / 4, thick, size / 2],
      ['f', cx - width / 2, -size / 4, thick, size / 2],
      ['g', cx, 0, width, thick],
    ];
    for (const [name, bx, bz, w, d] of bars) {
      if (segments.includes(name)) box(marks, colour, bx, 0, bz, w, 0.015, d);
    }
  }
  return marks;
}
function board(
  parent: T.Object3D,
  x: number,
  y: number,
  z: number,
  value: number,
  size = 0.34,
  colour = navy,
) {
  box(parent, colour, x, y, z, size * 1.55, 0.065, size * 1.5);
  numberMark(parent, value, x, y + 0.049, z, size);
}
function quay(waterfront = false, clearForeground = false) {
  const scene = new T.Group();
  box(scene, '#90b680', 0, -0.16, 0, 80, 0.26, 80);
  box(scene, '#cbb999', 0, -0.01, 0, 14.3, 0.1, 9.8);
  if (waterfront) {
    box(scene, sea, 0, 0.06, -2.7, 14.5, 0.08, 6.4);
    for (let i = 0; i < 32; i++) {
      const x = Math.sin(i * 3.18) * 6.8;
      const z = -2.8 + Math.sin(i * 7.13) * 2.8;
      box(scene, i % 3 ? '#87c6cb' : '#b7dcda', x, 0.107, z, 0.28 + (i % 5) * 0.13, 0.01, 0.03);
    }
    for (let i = 0; i < 18; i++)
      box(scene, i % 3 ? wood : '#c69768', (i - 8.5) * 0.65, 0.16, 2.0, 0.63, 0.16, 2.2);
    for (const x of [-5.7, 5.7]) {
      cylinder(scene, darkWood, x, 0.44, 0.91, 0.12, 0.7);
      cylinder(scene, cream, x, 0.78, 0.91, 0.16, 0.09);
    }
  } else {
    for (let i = 0; i < 15; i++) {
      for (const z of [-3.95, 3.95]) {
        box(scene, i % 2 ? '#a4aa99' : '#b6b4a3', (i - 7) * 0.91, 0.05, z, 0.88, 0.1, 0.35);
      }
    }
  }
  for (const x of [-5.5, 5.5]) {
    const edge = group(scene, x, 0.06, -3.5);
    cylinder(edge, darkWood, 0, 0.45, 0, 0.09, 0.9);
    box(edge, cream, 0, 0.85, 0, 0.3, 0.12, 0.3);
    box(edge, teal, 0.25, 0.72, 0, 0.45, 0.24, 0.05);
  }
  wharfEdges(scene,waterfront,clearForeground);
  return scene;
}
function instant(id: string, label: string, run: () => void, object?: T.Group, pinHeight?: number): Action {
  return { id, label, run, object, instant: true, pin: pinHeight !== undefined, pinHeight };
}
function ease(t: number) {
  const p = T.MathUtils.clamp(t, 0, 1);
  return p * p * (3 - 2 * p);
}
function variant<T>(round: number, level: number, values: readonly (readonly T[])[]): T {
  const tier = values[Math.max(0, Math.min(values.length - 1, level - 1))]!;
  return tier[Math.max(0, round) % tier.length]!;
}

// BU04: an equal-arm crane. These kilograms are separate from legacy crane model units.
const weights = [1, 2, 5] as const;
const stock = [2, 3, 2] as const;
function craneLoad(round: number, level: number) {
  return variant(round, level, [
    [7, 8, 6],
    [9, 11, 10],
    [12, 13, 15],
  ]);
}
function counterMass(plan: Plan) {
  return weights.reduce((sum, weight) => sum + weight * (plan[`w${weight}`] ?? 0), plan.adjustable ?? 0);
}
function validCounter(plan: Plan) {
  return (
    weights.every(
      (w, i) => Number.isInteger(plan[`w${w}`]) && plan[`w${w}`]! >= 0 && plan[`w${w}`]! <= stock[i]!,
    ) &&
    Number.isInteger(plan.adjustable) &&
    plan.adjustable! >= 0 &&
    plan.adjustable! <= 20
  );
}
function craneCheck(plan: Plan, round: number, level: number): Check {
  const target = craneLoad(round, level);
  const mass = counterMass(plan);
  const valid = validCounter(plan);
  const ok = valid && mass === target;
  const difference = Math.abs(target - mass);
  return {
    ok,
    skills: { mass: ok },
    feedback: !valid
      ? 'Check that the weights come from the rack.'
      : ok
        ? `Both pans hold ${target} kg. The beam is level!`
        : target > mass
          ? `The stone pan is lower. It needs ${difference} kg more on the weight side.`
          : `The weight pan is lower. Take ${difference} kg off that side.`,
  };
}
function ironWeight(parent: T.Object3D, x: number, y: number, z: number, value: number, colour = navy) {
  const w = group(parent, x, y, z);
  box(w, colour, 0, 0.13, 0, 0.56, 0.26, 0.52);
  box(w, '#6c8587', 0, 0.22, 0, 0.47, 0.09, 0.44);
  box(w, brass, -0.19, 0.29, 0, 0.07, 0.11, 0.37);
  box(w, brass, 0.19, 0.29, 0, 0.07, 0.11, 0.37);
  numberMark(w, value, 0, 0.28, 0, 0.31);
  return w;
}
function pan(parent: T.Object3D) {
  const p = group(parent);
  box(p, navy, 0, 0, 0, 1.82, 0.13, 1.22);
  for (const x of [-0.87, 0.87]) box(p, brass, x, 0.11, 0, 0.07, 0.15, 1.2);
  for (const z of [-0.58, 0.58]) box(p, brass, 0, 0.11, z, 1.8, 0.15, 0.07);
  for (const x of [-0.78, 0.78])
    for (const z of [-0.48, 0.48]) {
      strut(p, navy, new T.Vector3(x, 0.13, z), new T.Vector3(0, 1.14, 0), 0.025);
    }
  cylinder(p, brass, 0, 1.13, 0, 0.12, 0.09);
  return p;
}
function stoneTray(parent: T.Object3D, target: number, level: number) {
  const tray = group(parent);
  tray.name = 'Stone carrier';
  box(tray, wood, 0, 0.13, 0, 1.36, 0.13, 0.92);
  const lumps = level === 1 && target <= 8 ? target : 3;
  for (let i = 0; i < lumps; i++) {
    const col = i % 3,
      row = Math.floor(i / 3);
    const rock = stone(tray, (col - 1) * .42, 0,
      (row - (Math.ceil(lumps / 3) - 1) / 2) * .31,
      lumps > 3 ? .155 : .18, '#95a6a6');
    rock.name = 'Carried stone';
    rock.position.y = rock.getWorldPosition(new T.Vector3()).y + .195 -
      new T.Box3().setFromObject(rock, true).min.y;
  }
  board(tray, 0, 0.23, 0.62, target, 0.38);
  return tray;
}
function pallet(parent: T.Object3D, x: number, z: number, colour = teal) {
  const p = group(parent, x, 0.08, z);
  for (const px of [-0.6, 0.6]) box(p, darkWood, px, 0.06, 0, 0.12, 0.15, 1.25);
  for (let i = 0; i < 5; i++) box(p, i % 2 ? colour : wood, 0, 0.17, (i - 2) * 0.25, 1.5, 0.095, 0.22);
  return p;
}
function craneFrame(bench: Bench): PlaceFrame {
  const scene = quay();
  const target = craneLoad(bench.round, bench.level);
  const amount = counterMass(bench.plan);
  const tower = group(scene, 0, 0.06, -0.85);
  box(tower, '#919e96', 0, 0.11, 0, 1.27, 0.22, 1.15);
  cylinder(tower, navy, 0, 0.27, 0, 0.4, 0.16);
  for (const x of [-0.24, 0.24]) for (const z of [-0.23, 0.23]) box(tower, red, x, 1.59, z, 0.13, 2.5, 0.13);
  for (let i = 0; i < 4; i++)
    for (const z of [-0.24, 0.24]) {
      box(tower, brass, 0, 0.65 + i * 0.62, z, 0.58, 0.1, 0.1);
      strut(
        tower,
        red,
        new T.Vector3(-0.24, 0.38 + i * 0.62, z),
        new T.Vector3(0.24, 1.0 + i * 0.62, z),
        0.084,
      );
    }
  const turning = group(tower, 0, 2.93, 0);
  cylinder(turning, navy, 0, 0, 0, 0.43, 0.2);
  const beam = group(turning, 0, 0.12, 0);
  box(beam, brass, 0, 0, 0, 4.7, 0.17, 0.24);
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.59;
    box(beam, red, x, 0.19, 0, 0.65, 0.1, 0.125).rotation.z = i % 2 ? 0.53 : -0.53;
  }
  box(beam, red, 0, 0.36, 0, 4.25, 0.1, 0.14);
  // The central needle shows both the direction and degree of an imbalance.
  box(turning, cream, 0, -0.12, 0.3, 0.64, 0.28, 0.05);
  box(turning, navy, 0, -0.12, 0.34, 0.035, 0.24, 0.025);
  box(beam, red, 0, -0.14, 0.38, 0.052, 0.35, 0.04);
  const left = pan(turning),
    right = pan(turning);
  left.name = 'Load pan';
  right.name = 'Counterweight pan';
  beam.name = 'Balance beam';
  stoneTray(left, target, bench.round + bench.level);
  const reach = 2.11;
  const deliveryAngle = Math.acos(1.62 / reach);
  const palletZ = tower.position.z + reach * Math.sin(deliveryAngle);
  const leftPallet = pallet(scene, -1.62, palletZ);
  const rightPallet = pallet(scene, 1.62, palletZ, '#c39a5e');
  const stackHeight = .42;
  for (const [i, dock] of [leftPallet, rightPallet].entries()) {
    dock.name = i ? 'Stack pallet' : 'Delivery pallet';
    dock.rotation.y = i ? Math.PI - deliveryAngle : deliveryAngle;
    dock.position.y = .055;
    dock.scale.set(1.29, 1, 1.08);
  }
  // Lower the entire carrier onto an existing course of masonry. Its contents
  // stay attached during travel, landing and a reduced-motion restore.
  for (const side of [-1, 1]) {
    box(rightPallet, '#748487', side * .36, .2175 + stackHeight / 4, 0, .705, stackHeight / 2, 1.16);
    box(rightPallet, '#9bacac', 0, .2175 + 3 * stackHeight / 4, side * .295, 1.43, stackHeight / 2, .57);
  }
  const cables = [left, right].map(p => {
    const cable = cylinder(turning, navy, 0, 0, 0, .029, 1, .029, 8);
    cable.name = p.name + ' cable';
    return cable;
  });
  const actions: Action[] = [];
  let weightIndex = 0;
  for (const w of weights) {
    for (let i = 0; i < Math.min(7, bench.plan[`w${w}`] ?? 0); i++) {
      const n = weightIndex++;
      const obj = ironWeight(
        right,
        ((n % 3) - 1) * 0.58,
        .065 + Math.floor(n / 6) * .345,
        ((Math.floor(n / 3) % 2) - 0.5) * 0.52,
        w,
      );
      if (!bench.complete && !bench.direct)
        actions.push(
          instant(
            `bu04-remove-${w}-${i}`,
            `Return ${w} kg weight`,
            () => bench.edit({ [`w${w}`]: bench.plan[`w${w}`]! - 1 }, 'weights'),
            obj,
          ),
        );
    }
  }
  if (bench.plan.adjustable) {
    const adjust = ironWeight(right, 0, weightIndex ? .41 : .065, 0, bench.plan.adjustable, teal);
    if (!bench.complete && !bench.direct)
      actions.push(
        instant(
          'bu04-remove-adjustable',
          'Return adjustable counterweight',
          () => bench.edit({ adjustable: 0 }, 'weights'),
          adjust,
        ),
      );
  }
  const angle = T.MathUtils.clamp((target - amount) * 0.059, -0.33, 0.33);
  function tilt(a: number, lower = 0) {
    beam.rotation.z = a;
    for (const [i, load] of [left, right].entries()) {
      const arm = i ? reach : -reach;
      const top = beam.position.y + arm * Math.sin(a);
      const x = arm * Math.cos(a);
      load.position.set(x, top - 1.41 - (i ? 0 : lower), 0);
      const hub = load.position.y + 1.13;
      const cable = cables[i]!;
      cable.position.set(x, (top + hub) / 2, 0);
      cable.scale.y = top - hub;
    }
  }
  tilt(angle);
  if (!bench.complete) {
    if (!bench.direct) {
      weights.forEach((w, i) => {
        const pile = group(scene, (i - 1) * 1.58, 0.08, 2.83);
        box(pile, darkWood, 0, 0.08, 0, 1.41, 0.16, 0.96);
        board(pile, 0, 0.17, 0.29, w, 0.28);
        const remaining = stock[i]! - (bench.plan[`w${w}`] ?? 0);
        for (let j = 0; j < remaining; j++) ironWeight(pile, (j - (remaining - 1) / 2) * 0.4, 0.19, -0.15, w);
        actions.push({
          ...instant(
            `bu04-add-${w}`,
            `${w} kg weight`,
            () => bench.edit({ [`w${w}`]: (bench.plan[`w${w}`] ?? 0) + 1 }, 'weights'),
            pile,
            0.42,
          ),
          disabled: remaining <= 0 || amount + w > 20,
        });
      });
    } else {
      // Adjusting this tool deliberately replaces the stack with one calibrated counterweight.
      for (const delta of [-1, 1]) {
        const knob = group(scene, delta * 1.15, 0.12, 2.8);
        cylinder(knob, navy, 0, 0.09, 0, 0.39, 0.18);
        cylinder(knob, delta < 0 ? red : teal, 0, 0.29, 0, 0.32, 0.22);
        box(knob, cream, 0, 0.414, 0, 0.36, 0.035, 0.075);
        if (delta > 0) box(knob, cream, 0, 0.414, 0, 0.075, 0.035, 0.36);
        actions.push({
          ...instant(
            delta < 0 ? 'bu04-less' : 'bu04-more',
            `${delta < 0 ? '−' : '+'}1 kg (${amount} kg now)`,
            () => bench.edit({ w1: 0, w2: 0, w5: 0, adjustable: amount + delta }, 'direct quantities'),
            knob,
            0.42,
          ),
          disabled: amount + delta < 0 || amount + delta > 20,
        });
      }
    }
  } else {
    actions.push({ ...instant('bu04-deliver', 'Lift to delivery pallet', () => bench.play(1), leftPallet, .12), pinBelow: true });
    actions.push({ ...instant('bu04-stack', 'Add to the stone stack', () => bench.play(2), rightPallet, .12), pinBelow: true });
  }
  const stacking = bench.use === 2;
  const swing = bench.complete && bench.use ? (stacking ? Math.PI - deliveryAngle : deliveryAngle) : 0;
  const restY = left.position.y + tower.position.y + turning.position.y;
  const landingY = leftPallet.position.y + .2175 + .065 + (stacking ? stackHeight : 0);
  function swingTo(p: number) {
    turning.rotation.y = swing * ease(p / .58);
    tilt(0, (restY - landingY) * ease((p - .58) / .42));
  }
  if (swing) swingTo(1);
  return {
    scene,
    actions,
    focus: [0, 0.5, 6.8, 5.0],
    job: 'Steady the crane',
    message: bench.complete
      ? bench.use === 1
        ? 'The delivery pallet has its stone.'
        : bench.use === 2
          ? 'The stack is ready for the builders.'
          : 'The crane is balanced. Choose where Milo needs the stone.'
      : `Stone tray: ${target} kg. ${bench.direct ? `Set the counterweight (${amount} kg).` : 'Hang weights opposite. Tap a hung weight to return it.'}`,
    animate(seconds) {
      if (swing) swingTo(seconds / 3.4);
      else tilt(angle * ease(seconds / 0.45));
    },
  };
}

// BU05: assign indivisible stones to two sprung trolleys. The spring stripe marks the load limit.
const parcels = [
  [
    { stones: [5, 4, 3, 2], limit: 8 },
    { stones: [6, 5, 4, 3], limit: 10 },
    { stones: [7, 4, 3, 2], limit: 9 },
  ],
  [
    { stones: [8, 6, 5, 3], limit: 12 },
    { stones: [9, 7, 5, 4], limit: 14 },
    { stones: [10, 8, 5, 3], limit: 13 },
  ],
  [
    { stones: [11, 8, 7, 5], limit: 16 },
    { stones: [12, 9, 8, 5], limit: 17 },
    { stones: [13, 10, 7, 4], limit: 18 },
  ],
] as const;
function shipment(round: number, level: number) {
  return variant<{ stones: readonly number[]; limit: number }>(round, level, parcels);
}
function trolleyLoads(plan: Plan, values: readonly number[]) {
  const loads = [0, 0];
  let waiting = 0;
  values.forEach((mass, i) => {
    const trolley = plan[`s${i}`];
    if (trolley === 1 || trolley === 2) loads[trolley - 1] = loads[trolley - 1]! + mass;
    else waiting++;
  });
  return { first: loads[0]!, second: loads[1]!, waiting };
}
function trolleyCheck(plan: Plan, round: number, level: number): Check {
  const { stones, limit } = shipment(round, level);
  const { first, second, waiting } = trolleyLoads(plan, stones);
  const ok = !waiting && first <= limit && second <= limit;
  const capacity = (mass: number) =>
    mass > limit ? `${mass - limit} kg over the limit` : `${limit - mass} kg spare`;
  return {
    ok,
    skills: { mass: ok },
    feedback: ok
      ? `Trip A carries ${first} kg and trip B ${second} kg. Both brakes release.`
      : `A: ${first} kg (${capacity(first)}). B: ${second} kg (${capacity(second)}).${waiting ? ` ${waiting} stone${waiting === 1 ? '' : 's'} still waiting.` : ' A red brake holds the overloaded trolley.'}`,
  };
}
const stoneColours = ['#9faaa5', '#779096', '#b1aa98', '#9296a3'];
function parcel(parent: T.Object3D, x: number, y: number, z: number, mass: number, i: number) {
  const p = group(parent, x, y, z);
  const rock = stone(p, 0, 0, 0, Math.min(.41, .30 + mass * .014), stoneColours[i]!);
  const baseHeight = rock.getWorldPosition(new T.Vector3()).y;
  rock.position.y = baseHeight - new T.Box3().setFromObject(rock, true).min.y;
  box(p, wood, 0, 0.14, 0.26, 0.5, 0.11, 0.24);
  numberMark(p, mass, 0, 0.203, 0.26, 0.24, navy);
  return p;
}
function weighTrolley(parent: T.Object3D, x: number, limit: number, mass: number, colour: string) {
  const root = group(parent, x, 0.04, -0.8);
  root.name = x < 0 ? 'Stone trolley A' : 'Stone trolley B';
  box(root, navy, 0, 0.22, 0, 1.91, 0.19, 1.5);
  const wheels: T.Group[] = [];
  const radius = .22;
  for (const z of [-.5, .5]) {
    for (const side of [-1, 1]) {
      const wheel = group(root, side * 1.05, radius, z);
      wheel.name = 'Stone wheel';
      cylinder(wheel, '#394f55', 0, 0, 0, radius, .16, radius, 20).rotation.z = Math.PI / 2;
      for (const angle of [0, Math.PI / 3, -Math.PI / 3])
        box(wheel, cream, side * .088, 0, 0, .018, .36, .042).rotation.x = angle;
      cylinder(wheel, brass, side * .1, 0, 0, .08, .056).rotation.z = Math.PI / 2;
      wheels.push(wheel);
    }
  }
  function roll(distance: number) {
    root.position.z = -.8 - distance;
    for (const wheel of wheels) wheel.rotation.x = -distance / radius;
  }
  const compression = T.MathUtils.clamp(mass / limit, 0, 1.3);
  const deckY = 0.78 - compression * 0.25;
  // Leave the bands exposed against the springs so crossing the red stripe can be seen.
  for (const wx of [-0.8, 0.8]) {
    const spring = group(root, wx, 0.33, 0.75);
    const height = deckY - 0.34;
    for (let i = 0; i < 4; i++) cylinder(spring, brass, 0, (height * (i + 0.5)) / 4, 0, 0.115, 0.045);
    box(root, red, wx + 0.22, 0.53, 0.83, 0.1, 0.04, 0.06);
    box(root, cream, wx + 0.22, deckY, 0.86, 0.12, 0.048, 0.09);
  }
  const deck = group(root, 0, deckY, 0);
  box(deck, colour, 0, 0, 0, 2.25, 0.15, 1.5);
  box(deck, wood, 0, 0.09, 0, 2.08, 0.08, 1.35);
  for (const side of [-1, 1]) box(deck, colour, side * 1.09, 0.17, 0, 0.075, 0.26, 1.5);
  const hitch = group(root, 0, 0.27, 1.25);
  for (const s of [-1, 1])
    strut(hitch, navy, new T.Vector3(s * 0.6, 0, -0.52), new T.Vector3(s * 0.19, 0.24, 0.38), 0.075);
  box(hitch, cream, 0, 0.24, 0.38, 0.58, 0.09, 0.1);
  board(deck, 0, 0.13, -0.96, limit, 0.41);
  // A visibly locked stop block contacts the wheel only when overloaded.
  const stop = group(parent, x + Math.sign(x) * (mass > limit ? 1.05 : 1.48), .06, -1.64);
  box(stop, mass > limit ? red : teal, 0, 0.04, 0, 0.35, 0.12, 0.28);
  box(stop, cream, 0, mass > limit ? 0.18 : 0.33, 0.09, 0.08, 0.35, 0.08).rotation.x =
    mass > limit ? -1.18 : 0;
  if (mass > limit) {
    // The wheel chock itself sits behind the deck from the child's angle.
    // Link it to an outer lever with a raised cross visible from above.
    const side = Math.sign(x);
    box(stop, navy, side * .22, .06, 0, .45, .1, .08);
    box(stop, red, side * .45, .37, 0, .09, .73, .1);
    const flag = group(stop, side * .45, .75, 0);
    flag.name = 'Brake locked';
    flag.rotation.x = .63;
    box(flag, red, 0, 0, 0, .57, .10, .56);
    for (const direction of [-1, 1])
      box(flag, cream, 0, .061, 0, .43, .032, .09).rotation.y = direction * Math.PI / 4;
  }
  return { root, deck, roll };
}
function trolleyFrame(bench: Bench): PlaceFrame {
  const scene = quay(false, true);
  const { stones, limit } = shipment(bench.round, bench.level);
  const { first, second } = trolleyLoads(bench.plan, stones);
  const a = weighTrolley(scene, -1.95, limit, first, teal);
  const b = weighTrolley(scene, 1.95, limit, second, red);
  const two = [a, b];
  const rack = pallet(scene, 0, 2.35, '#b3a17b');
  rack.scale.set(2.65, 1, 1);
  const actions: Action[] = [];
  const assigned = [0, 0];
  const paving = bench.complete && bench.use === 2;
  const placed: { obj: T.Group; start: T.Vector3; end: T.Vector3 }[] = [];
  stones.forEach((mass, i) => {
    const current = bench.plan[`s${i}`] ?? 0;
    const destination = (current + 1) % 3;
    let obj: T.Group;
    if (current === 1 || current === 2) {
      const s = assigned[current - 1] ?? 0;
      assigned[current - 1] = s + 1;
      obj = parcel(
        two[current - 1]!.deck,
        ((s % 2) - 0.5) * 1.0,
        0.13,
        (Math.floor(s / 2) - 0.5) * 0.62,
        mass,
        i,
      );
    } else obj = parcel(scene, (i - 1.5) * 1.02, 0.34, 2.35, mass, i);
    const places = ['rack', 'A', 'B'];
    if (!bench.complete) {
      const move = instant(
        `bu05-stone-${i}`,
        `${mass} kg: ${places[current]} → ${places[destination]}`,
        () => bench.edit({ [`s${i}`]: destination }, 'stones'),
        obj,
        .48,
      );
      // Keep the visible brake and deck unobstructed after placing all four.
      move.pin = !bench.direct;
      move.pinBelow = current === 0 || (assigned[current - 1] ?? 0) % 2 === 0;
      actions.push(move);
    }
    obj.name = 'Stone parcel ' + i;
    if (paving) {
      // Keep each numbered stone in its actual deck position until lifted.
      scene.attach(obj);
      placed.push({ obj, start: obj.position.clone(), end: new T.Vector3((i - 1.5) * 1.01, .04, -3.4) });
    }
  });
  if (bench.direct && !bench.complete) {
    // A separate row below the rack stays still while the stones move.
    const manifest = group(scene, 0, .08, 4.2);
    box(manifest, wood, 0, .11, 0, 6.64, .22, 2.06);
    stones.forEach((mass, i) => {
      const inA = bench.plan[`s${i}`] === 1;
      const stamp = group(manifest, (i - 1.5) * 1.63, .27, 0);
      box(stamp, inA ? teal : red, 0, 0, 0, 1.55, .13, 1.94);
      plaque(stamp, mass + ' kg', 0, .09, -.44, 1.43, 234, .81);
      plaque(stamp, inA ? 'A' : bench.plan[`s${i}`] === 2 ? 'B' : '–', 0, .09, .43, .87, 123, .78);
      actions.push({
        ...instant(`bu05-manifest-${i}`, `${inA ? 'Remove' : 'Include'} ${mass} kg on trip A's manifest`,
          () => {
            const patch: Plan = {};
            stones.forEach((_, j) => {
              patch['s' + j] = j === i ? (inA ? 2 : 1) : bench.plan['s' + j] === 1 ? 1 : 2;
            });
            bench.edit(patch, 'partition manifest');
          }, stamp),
        selected: inA,
      });
    });
  }
  if (bench.complete) {
    actions.push(
      instant(
        'bu05-pull',
        'Pull a loaded trolley',
        () => bench.play(1),
        bench.plays % 2 ? b.root : a.root,
        0.66,
      ),
    );
    if (paving) actions[0]!.pinBelow = true;
    actions.push(instant('bu05-path', 'Tip stone into the path', () => bench.play(2), rack, 0.57));
  }
  const travelling = bench.complete && bench.use === 1;
  const pulled = two[(Math.max(1, bench.plays) - 1) % 2]!;
  // A pair of visible lifting straps links the active stone to its winch.
  // Held and reduced-motion poses leave the finished path unobstructed.
  const winch = group(scene);
  winch.visible = false;
  const gantry = group(scene);
  gantry.visible = paving;
  for (const side of [-1, 1]) box(gantry, teal, side * 3.1, 1.41, -3.72, .12, 2.74, .12);
  box(gantry, teal, 0, 2.82, -3.72, 6.32, .13, .15);
  const arm = box(winch, navy, 0, .09, 0, .09, .12, 1);
  box(winch, brass, 0, 0, 0, .43, .16, .3);
  const ropes = [-1, 1].map(side => box(winch, navy, side * .15, 0, 0, .029, 1, .029));
  const hooks = [-1, 1].map(side => box(winch, brass, side * .15, 0, 0, .115, .09, .14));
  function movement(p: number) {
    if (travelling) {
      pulled.roll(p * 2.25);
    }
    if (paving) {
      winch.visible = false;
      for (const [i, item] of placed.entries()) {
        const pose = stoneMotion(p, i, item.start, item.end);
        if (i === 0) for (const trolley of two) trolley.roll(pose.travel);
        item.obj.position.set(pose.x, pose.y, pose.z);
        if (pose.y > item.start.y + .001 || (pose.z === item.end.z && pose.y > item.end.y + .001)) {
          winch.visible = true;
          winch.position.set(pose.x, 2.7, pose.z);
          arm.scale.z = 3.72 + pose.z;
          arm.position.z = -arm.scale.z / 2;
          const drop = 2.7 - pose.y - .34;
          for (const rope of ropes) {
            rope.position.y = -drop / 2;
            rope.scale.y = drop;
          }
          for (const hook of hooks) hook.position.y = -drop;
        }
      }
    }
    if (bench.tested && !bench.complete) {
      for (const [i, t] of two.entries()) {
        const heavy = (i === 0 ? first : second) > limit;
        t.roll(heavy ? 0 : Math.sin(p * Math.PI) * .36);
      }
    }
  }
  movement(1);
  return {
    scene,
    actions,
    focus: [0, 0, 7.2, 5.8],
    job: 'Two trips for stone',
    message: bench.complete
      ? paving
        ? 'Four stones make a path. Tap the pallet to lay them again.'
        : travelling
          ? 'The loaded trolley runs smoothly.'
          : 'Both loads are ready. Pull a trolley or make a stone path.'
      : `Teal A and red B can carry ${limit} kg each. ${bench.direct ? `Tap the weights below for A. The rest go on B. Compare both sums.` : 'Tap stones to send all four in two trips.'}`,
    animate(seconds) {
      movement(paving ? seconds / 6 : ease(seconds / 1.65));
    },
  };
}

// BU06: fit buoyancy as equal increments, then test a separate cargo requirement.
const raftBriefs = [
  [
    { support: 3, minimum: 8, rolls: 10 },
    { support: 2, minimum: 7, rolls: 9 },
    { support: 3, minimum: 9, rolls: 11 },
  ],
  [
    { support: 4, minimum: 10, rolls: 13 },
    { support: 3, minimum: 10, rolls: 12 },
    { support: 5, minimum: 13, rolls: 16 },
  ],
  [
    { support: 5, minimum: 15, rolls: 18 },
    { support: 6, minimum: 17, rolls: 20 },
    { support: 4, minimum: 13, rolls: 16 },
  ],
] as const;
function cargo(round: number, level: number) {
  return variant<{ support: number; minimum: number; rolls: number }>(round, level, raftBriefs);
}
function floatCount(plan: Plan) {
  return [0, 1, 2, 3].filter((i) => plan[`f${i}`] === 1).length;
}
function raftCheck(plan: Plan, round: number, level: number): Check {
  const { support, minimum, rolls } = cargo(round, level);
  const count = floatCount(plan),
    capacity = count * support,
    load = plan.rolls ?? 0;
  const valid =
    [0, 1, 2, 3].every((i) => plan[`f${i}`] === 0 || plan[`f${i}`] === 1) &&
    Number.isInteger(load) &&
    load >= 0 &&
    load <= rolls;
  const groups = valid && capacity >= minimum;
  const mass = valid && load >= minimum && load <= capacity;
  const ok = groups && mass;
  const summary = `${count} floats support ${capacity} kg.`;
  return {
    ok,
    skills: { mass, groups },
    feedback: ok
      ? `${summary} ${load} kg of canvas floats safely; there is ${capacity - load} kg of spare support.`
      : `${summary} ${load > capacity ? `The stripe sinks below water. Unload ${load - capacity} kg or fit another float.` : load < minimum ? `Milo still needs ${minimum - load} kg of canvas.` : 'Check the cargo and float sockets.'}`,
  };
}
function canvasRoll(parent: T.Object3D, x: number, y: number, z: number, i: number, width = 0.55) {
  const roll = group(parent, x, y, z);
  cylinder(roll, i % 3 === 0 ? '#dfbb76' : '#eee0b8', 0, 0, 0, 0.145, width, 0.145, 16).rotation.x =
    Math.PI / 2;
  for (const p of [-1, 1])
    cylinder(roll, '#947550', 0, 0, p * width * 0.29, 0.15, 0.07).rotation.x = Math.PI / 2;
  cylinder(roll, '#9c845f', 0, 0, width / 2 + 0.005, 0.063, 0.018).rotation.x = Math.PI / 2;
  return roll;
}
function buoy(parent: T.Object3D, x: number, z: number) {
  const b = group(parent, x, 0, z);
  cylinder(b, cream, 0, 0.19, 0, 0.32, 0.22, 0.26);
  cylinder(b, red, 0, 0.38, 0, 0.26, 0.18, 0.18);
  cylinder(b, navy, 0, 0.58, 0, 0.045, 0.33);
  box(b, brass, 0.16, 0.72, 0, 0.3, 0.17, 0.04);
  return b;
}
function raftFrame(bench: Bench): PlaceFrame {
  const scene = quay(true);
  const { support, minimum, rolls } = cargo(bench.round, bench.level);
  const count = floatCount(bench.plan),
    load = bench.plan.rolls ?? 0,
    capacity = count * support;
  const overloaded = load > capacity;
  const sailSelected = bench.complete && bench.use === 2;
  const boat = group(scene, 0, 0.32, -0.75);
  box(boat, darkWood, 0, -0.03, 0, 3.36, 0.15, 1.92);
  for (let i = 0; i < 10; i++)
    box(boat, i % 3 ? wood : '#d0a674', (i - 4.5) * 0.33, 0.074, 0, 0.31, 0.12, 2.02);
  for (const x of [-1.63, 1.63]) box(boat, overloaded ? red : cream, x, -0.06, 0, 0.05, 0.07, 1.95);
  box(boat, overloaded ? red : cream, 0, -0.06, 1.03, 3.31, 0.07, 0.06);
  // Four visible sockets accept a float in any arrangement. This model only checks capacity.
  const actions: Action[] = [];
  const positions = [
    [-1.95, -0.55],
    [1.95, -0.55],
    [-1.95, 0.55],
    [1.95, 0.55],
  ] as const;
  const firstEmptySocket = positions.findIndex((_, i) => bench.plan[`f${i}`] === 0);
  positions.forEach(([x, z], i) => {
    const attached = bench.plan[`f${i}`] === 1;
    const socket = group(boat, x, -0.02, z);
    for (const xx of [-0.19, 0.19]) {
      box(socket, brass, xx, 0.16, 0, 0.1, 0.12, 0.85);
      box(socket, navy, xx, 0.19, 0, 0.06, 0.075, 0.44);
    }
    if (attached) {
      box(socket, teal, 0, -0.1, 0, 0.64, 0.31, 1.02);
      for (const zz of [-0.38, 0.38])
        cylinder(socket, '#d5b16a', 0, -0.1, zz, 0.35, 0.12).rotation.x = Math.PI / 2;
      board(socket, 0, 0.1, 0, support, 0.29, navy);
    } else {
      box(socket, '#758685', 0, 0.03, 0, 0.48, 0.1, 0.85);
      const spare = group(scene, i % 2 ? 3.45 : -3.45, 0.28, 1.6 + Math.floor(i / 2) * 1.05);
      box(spare, teal, 0, 0.12, 0, 0.52, 0.24, 0.8);
      for (const end of [-1, 1])
        cylinder(spare, brass, 0, 0.12, end * 0.31, 0.28, 0.1).rotation.x = Math.PI / 2;
      board(spare, 0, 0.26, 0, support, 0.25);
    }
    if (!bench.complete)
      actions.push(
        instant(
          `bu06-float-${i}`,
          `${attached ? 'Unclip' : 'Clip'} ${support} kg float ${i + 1}`,
          () => bench.edit({ [`f${i}`]: attached ? 0 : 1 }, bench.direct ? 'direct position' : 'floats'),
          socket,
          !bench.direct && i === (firstEmptySocket < 0 ? 0 : firstEmptySocket) ? 0.29 : undefined,
        ),
      );
  });
  const deckRolls = group(boat, 0, 0.23, 0);
  const bankRolls = group(scene, 0, 0.3, 2.14);
  box(bankRolls, wood, 0, -0.075, 0, 3.1, 0.13, 1.59);
  // An unloaded stack remains visible beside the boat and each roll represents 1 kg.
  const columns = Math.ceil(rolls / 2);
  for (let i = 0; i < rolls; i++) {
    const x = ((i % columns) - (columns - 1) / 2) * 0.35;
    const z = (Math.floor(i / columns) - 0.5) * 0.69;
    const roll = canvasRoll(i < load ? deckRolls : bankRolls, x, 0.14, z, i);
    if (sailSelected && i === load - 1) roll.visible = false;
  }
  const mast = group(boat, 0, 0.1, -0.82);
  cylinder(mast, darkWood, 0, 0.83, 0, 0.055, 1.62);
  const cloth = group(mast, 0.07, 0.77, 0);
  for (let i = 0; i < 6; i++)
    box(cloth, i % 2 ? '#ebce83' : cream, 0.16 + i * 0.17, 0.15, 0, 0.19, 1.12 - i * 0.13, 0.05);
  mast.visible = sailSelected;
  const target = buoy(scene, 2.6, -2.75);
  const bankFlag = group(scene, -2.75, 0.3, 2.04);
  cylinder(bankFlag, darkWood, 0, 0.65, 0, 0.065, 1.3);
  box(bankFlag, teal, 0.3, 1.12, 0, 0.6, 0.37, 0.06);
  if (!bench.complete) {
    actions.push({
      ...instant(
        'bu06-add-roll',
        `Load 1 kg canvas (${rolls - load} rolls left)`,
        () => bench.edit({ rolls: load + 1 }, bench.direct ? 'direct quantities' : 'canvas'),
        bankRolls,
        0.48,
      ),
      disabled: load >= rolls,
    });
    // A small board remains clickable even with no canvas in the hold.
    box(deckRolls, navy, 0, -0.035, 0.78, 0.65, 0.04, 0.32);
    numberMark(deckRolls, load, 0, -0.005, 0.78, 0.24);
    actions.push({
      ...instant(
        'bu06-return-roll',
        `Unload 1 kg (${load} kg on deck)`,
        () => bench.edit({ rolls: load - 1 }, bench.direct ? 'direct quantities' : 'canvas'),
        deckRolls,
        0.55,
      ),
      disabled: load <= 0,
    });
    if (bench.direct) {
      for (const delta of [-1, 1]) {
        const knob = group(scene, delta * 2.22, 0.29, 2.35);
        cylinder(knob, delta > 0 ? teal : red, 0, 0.09, 0, 0.31, 0.19);
        box(knob, cream, 0, 0.195, 0, 0.31, 0.025, 0.07);
        if (delta > 0) box(knob, cream, 0, 0.195, 0, 0.07, 0.025, 0.31);
        const index = positions.findIndex((_, i) => bench.plan[`f${i}`] === (delta > 0 ? 0 : 1));
        actions.push({
          ...instant(
            delta > 0 ? 'bu06-more-float' : 'bu06-less-float',
            `${delta > 0 ? 'Add' : 'Remove'} float (${count} fitted)`,
            () => bench.edit({ [`f${index}`]: delta > 0 ? 1 : 0 }, 'direct quantities'),
            knob,
            0.29,
          ),
          disabled: index < 0,
        });
      }
    }
  } else {
    actions.push(instant('bu06-steer', 'Steer to the buoy', () => bench.play(1), target, 0.7));
    actions.push(instant('bu06-rig-sail', 'Rig a canvas sail', () => bench.play(2), bankFlag, 1.3));
  }
  const waterline = overloaded ? -0.03 : 0.23 - 0.065 * (load / Math.max(1, capacity));
  const sailing = bench.complete && bench.use === 1;
  const rigging = sailSelected;
  function afloat(p: number) {
    boat.position.set(sailing ? 1.4 * p : 0, waterline, sailing ? -0.75 - 1.75 * p : -0.75);
    boat.rotation.y = sailing ? p * 0.43 : 0;
    boat.rotation.z = overloaded ? 0.035 : 0;
    if (rigging) {
      cloth.scale.x = Math.max(0.04, p);
      cloth.rotation.y = Math.sin(p * Math.PI) * 0.28;
    }
  }
  afloat(1);
  return {
    scene,
    actions,
    focus: [0, 0, 6.9, 5.6],
    job: 'Float the canvas',
    message: bench.complete
      ? sailing
        ? 'Your cargo has reached the buoy.'
        : rigging
          ? 'The canvas catches the wind.'
          : 'Canvas safely aboard. Sail or rig a new sail.'
      : `Each float supports ${support} kg of cargo. Carry at least ${minimum} of the ${rolls} one-kg rolls. ${bench.direct ? `${count} floats, ${load} kg loaded.` : 'Clip floats, then tap canvas to load.'}`,
    animate(seconds) {
      const p = ease(seconds / (sailing ? 2.1 : 0.8));
      afloat(p);
      if (!overloaded) boat.position.y += Math.sin(seconds * 2.3) * 0.017;
    },
  };
}

export const mass: Record<string, Brief> = {
  BU04: {
    title: 'Steady the crane',
    skill: 'mass',
    initial: () => ({ w1: 0, w2: 0, w5: 0, adjustable: 0 }),
    check: craneCheck,
    hint: () =>
      'Match the stone tray’s kilograms with the total on the opposite pan. A tray of 6 kg could balance 5 kg and 1 kg.',
    frame: craneFrame,
  },
  BU05: {
    title: 'Two trips for stone',
    skill: 'mass',
    initial: () => ({ s0: 0, s1: 0, s2: 0, s3: 0 }),
    check: trolleyCheck,
    hint: (bench) =>
      `Each stone must travel in one piece. The limit is ${shipment(bench.round, bench.level).limit} kg per trolley. Try pairing a heavy stone with a lighter one.`,
    frame: trolleyFrame,
  },
  BU06: {
    title: 'Float the canvas',
    skill: 'mass',
    initial: () => ({ f0: 0, f1: 0, f2: 0, f3: 0, rolls: 0 }),
    check: raftCheck,
    hint: (bench) =>
      `Add ${cargo(bench.round, bench.level).support} kg of support for every float you clip on. Your cargo can be less than the support and must still meet Milo’s order.`,
    frame: raftFrame,
  },
};
