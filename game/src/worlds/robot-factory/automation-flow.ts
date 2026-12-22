import * as T from 'three';
import type { Bench, Brief, Plan } from '../valley/bay/glasshouse/types';
import type { Action, PlaceFrame } from '../valley/contract';
import {
  action,
  box,
  brass,
  centred,
  choose,
  cream,
  cylinder,
  darkWood,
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
  warmRed,
  wood,
} from './automation-art';
import { cog } from './mechanism-art';

interface Timing {
  travel: number;
  closes: number;
  window: number;
}
const timings: readonly (readonly Timing[])[] = [
  [
    { travel: 3, closes: 8, window: 10 },
    { travel: 4, closes: 9, window: 11 },
    { travel: 2, closes: 7, window: 9 },
  ],
  [
    { travel: 5, closes: 12, window: 14 },
    { travel: 4, closes: 11, window: 13 },
    { travel: 6, closes: 13, window: 15 },
  ],
  [
    { travel: 7, closes: 16, window: 18 },
    { travel: 8, closes: 17, window: 19 },
    { travel: 6, closes: 15, window: 17 },
  ],
];
const timing = (r: number, l: number) => choose(r, l, timings);
function timingCheck(p: Plan, r: number, l: number) {
  const h = timing(r, l),
    release = int(p.release, -1),
    arrival = release + h.travel,
    ok = release >= 0 && release <= h.closes && arrival === h.closes;
  return {
    ok,
    skills: { time: ok },
    feedback: ok
      ? `The parcel arrives at second ${arrival}, as the claw closes.`
      : release < 0
        ? 'Place a release peg on the timing roll.'
        : `Release ${release}, arrival ${arrival}. At second ${h.closes} the parcel is ${arrival > h.closes ? 'still short of' : 'past'} the claw.`,
  };
}
function wagonCart(p: T.Group, x: number, z: number) {
  const g = group(p, x, 0.14, z);
  box(g, navy, 0, 0.21, 0, 1.0, 0.25, 0.71);
  box(g, teal, 0, 0.39, 0, 1.02, 0.13, 0.78);
  for (const wx of [-0.34, 0.34])
    for (const side of [-1, 1]) {
      cylinder(g, navy, wx, 0.18, side * 0.4, 0.17, 0.12).rotation.x = Math.PI / 2;
      cylinder(g, brass, wx, 0.18, side * 0.48, 0.075, 0.045).rotation.x = Math.PI / 2;
    }
  return g;
}
function beltFrame(b: Bench): PlaceFrame {
  const h = timing(b.round, b.level),
    release = int(b.plan.release, -1),
    scene = hall('Workshop timing roll, belt and closing claw'),
    actions: Action[] = [];
  const belt = group(scene, 0, 0.13, -1.1);
  box(belt, navy, 0, 0.28, 0, 6.8, 0.52, 1.35);
  box(belt, '#354b55', 0, 0.58, 0, 6.48, 0.13, 1.13);
  for (const z of [-0.65, 0.65]) box(belt, steel, 0, 0.67, z, 6.65, 0.17, 0.1);
  const rollers: T.Mesh[] = [];
  for (let i = 0; i < 15; i++) {
    const x = (i - 7) * 0.44;
    const r = cylinder(belt, i % 2 ? steel : '#849b9e', x, 0.67, 0, 0.16, 1.14);
    r.rotation.x = Math.PI / 2;
    rollers.push(r);
  }
  for (const x of [-2.76, 2.76])
    for (const z of [-0.43, 0.43]) box(belt, steel, x, 0.14, z, 0.17, 0.29, 0.15);
  const clamp = group(belt, 2.2, 0.77, 0);
  for (const z of [-0.59, 0.59]) box(clamp, steel, 0, 0.71, z, 0.18, 1.43, 0.17);
  box(clamp, red, 0, 1.43, 0, 0.95, 0.17, 1.38);
  const head = group(clamp, 0, 1.02, 0);
  cylinder(head, brass, 0, 0.25, 0, 0.11, 0.48);
  box(head, teal, 0, 0, 0, 0.55, 0.23, 0.54);
  const claws = [-1, 1].map((side) => {
    const q = group(head, side * 0.24, -0.12, 0);
    box(q, steel, 0, -0.22, 0, 0.115, 0.47, 0.36);
    box(q, brass, -side * 0.07, -0.43, 0, 0.25, 0.11, 0.36);
    return q;
  });
  const item = parcel(belt, -2.98, 0.75, 0);
  const cart = wagonCart(scene, 2.7, 1.41);
  cart.rotation.y = Math.PI / 2;
  const timingRoll = panel(scene, 0, 1.93, 7.05, 1.52, '#d6bd8d');
  const unit = 6.55 / h.window,
    px = (i: number) => -3.275 + i * unit;
  for (let i = 0; i <= h.window; i++) {
    const x = px(i),
      peg = group(timingRoll, x, 0.26, 0.02);
    box(
      peg,
      i === h.closes ? red : i === release ? teal : navy,
      0,
      0.065,
      0,
      Math.max(0.18, unit - 0.035),
      0.13,
      0.38,
    );
    metres(peg, i, 0, 0.139, 0, Math.min(.31,unit*.59), cream);
    if (i === release || i === h.closes) {
      cylinder(peg, i === h.closes ? red : teal, 0, 0.29, -0.14, 0.05, 0.42);
      box(peg, i === h.closes ? red : teal, 0.14, 0.49, -0.14, 0.28, 0.18, 0.045);
    }
    if (!b.complete && !b.direct)
      actions.push(
        action(
          `RO10-release-${i}`,
          `Release at second ${i}`,
          peg,
          () => b.edit({ release: i }, 'release peg'),
          false,
          false,
          i === release,
        ),
      );
  }
  if (b.tested || b.complete) {
    const start = release >= 0 ? release : 0,
      end = Math.min(h.window, start + h.travel);
    for (let i = start; i < end; i++)
      box(timingRoll, gold, (px(i) + px(i + 1)) / 2, 0.31, -0.42, unit - 0.035, 0.055, 0.14);
  }
  if (!b.complete && b.direct) {
    const current = Math.max(0, release);
    const calc = panel(scene, 0, 3.04, 2.85, 1.05, navy);
    plaque(calc, `${h.closes} − ${h.travel} = ${release < 0 ? '?' : release} s`, 0, .27, 0, 2.65);
    for (const [i, amount] of [-5, -1, 1, 5].entries()) {
      const g = panel(scene, (i < 2 ? -1 : 1) * (i === 0 || i === 3 ? 3.35 : 2.05), 3.04, 1.14, 1.05, amount < 0 ? red : teal);
      plaque(g, (amount > 0 ? '+' : '') + amount, 0, .27, 0, 1.02);
      const next = current + amount;
      actions.push(action(`RO10-calc-${amount}`, `Change release answer by ${amount} seconds (${release < 0 ? 'unset' : release})`, g,
        () => b.edit({ release: next }, 'subtraction calculation'), true, next < 0 || next > h.window));
    }
    // Zero releases are legal on any draft, including a fresh one.
    actions.push(action('RO10-calc-zero', 'Set release answer to zero', calc,
      () => b.edit({ release: 0 }, 'subtraction calculation')));
  } else if (!b.complete)
    for (const delta of [-1, 1]) {
      const g = knob(scene, delta * 1.0, 3.05, delta > 0);
      actions.push(
        action(
          delta > 0 ? 'RO10-more' : 'RO10-less',
          `${delta > 0 ? '+' : '−'}1 second (${Math.max(0, release)})`,
          g,
          () =>
            b.edit({ release: Math.max(0, release) + delta }, b.direct ? 'direct start time' : 'release peg'),
          true,
          Math.max(0, release) + delta < 0 || Math.max(0, release) + delta > h.window,
        ),
      );
    }
  if (b.complete) {
    actions.push(action('RO10-wagons', 'Load a toy wagon', cart, () => b.play(1), true));
    actions.push(action('RO10-speed', 'Change belt speed and rehearse', clamp, () => b.play(2), true));
  }
  const simulate = b.tested || b.complete,
    modified = b.complete && b.use === 2,
    travel = modified ? h.travel + 1 : h.travel,
    start = modified ? h.closes - travel : release;
  function draw(t: number) {
    const tick = simulate ? Math.min(h.closes + 1, t * 2.5) : 0,
      progress = start < 0 ? 0 : T.MathUtils.clamp((tick - start) / travel, 0, 1.17),
      at = -2.98 + progress * 5.18;
    item.position.x = at;
    item.position.y = 0.75;
    item.position.z = 0;
    const shut = ease((tick - (h.closes - 0.4)) / 0.48),
      correct = start + travel === h.closes;
    head.position.y = 1.02 - 0.45 * shut;
    claws.forEach((g, i) => (g.rotation.z = (i ? -1 : 1) * (0.37 - 0.31 * shut)));
    if (correct && tick >= h.closes) {
      item.position.x = 2.2;
      item.position.y = 0.77;
    }
    if (b.complete && b.use === 1 && tick >= h.closes) {
      const p = ease(t * 2.5 - h.closes);
      item.position.set(2.2, 0.75 + Math.sin(p * Math.PI) * 0.6 - 0.31 * p, p * 2.83);
      cart.position.z = 1.41 + p * 0.35;
    }
    rollers.forEach((g, i) => (g.rotation.y = t * 4 + i * 0.04));
  }
  draw(simulate ? (h.closes + 1) / 2.5 : 0);
  return {
    scene,
    actions,
    focus: [0, 0.1, 8.2, 6.6],
    job: 'Meet the parcel',
    message: b.complete
      ? modified
        ? 'The slower belt starts earlier and still meets the claw.'
        : b.use === 1
          ? 'The claw lowers its parcel into a wagon.'
          : 'The parcel meets the claw. Load a wagon or change the belt speed.'
      : `Belt travel ${h.travel} seconds. Claw closes at second ${h.closes}. Choose the release second.`,
    animate: draw,
  };
}

interface Beats {
  bell: number;
  drum: number;
}
const beats: readonly (readonly Beats[])[] = [
  [
    { bell: 3, drum: 4 },
    { bell: 2, drum: 4 },
    { bell: 2, drum: 3 },
  ],
  [
    { bell: 4, drum: 6 },
    { bell: 3, drum: 5 },
    { bell: 4, drum: 5 },
  ],
  [
    { bell: 6, drum: 8 },
    { bell: 4, drum: 8 },
    { bell: 5, drum: 6 },
  ],
];
const beatProblem = (r: number, l: number) => choose(r, l, beats);
function firstMeet(h: Beats) {
  let beat = 1;
  while (beat % h.bell || beat % h.drum) beat++;
  return beat;
}
function beatCheck(p: Plan, r: number, l: number) {
  const h = beatProblem(r, l),
    beat = int(p.beat, -1),
    first = firstMeet(h),
    drumBeat = int(p.drumBeat, -1),
    paired = drumBeat < 0 || drumBeat === beat,
    ok = paired && beat === first;
  return {
    ok,
    skills: { pattern: ok },
    feedback: ok
      ? `The bell and drum first ring together on beat ${beat}.`
      : !paired
        ? `The bell counter lands at ${beat} and the drum counter at ${drumBeat}. Choose equal totals.`
        : beat <= 0
        ? 'Choose a beat after the start.'
        : beat % h.bell === 0 && beat % h.drum === 0
          ? 'They ring together there, but find the first shared beat after zero.'
          : `At beat ${beat}, ${beat % h.bell === 0 ? 'only the bell rings' : beat % h.drum === 0 ? 'only the drum plays' : 'neither instrument sounds'}. Look for a shared beat.`,
  };
}
function instrument(parent: T.Group, x: number, z: number, bell: boolean, alt: boolean) {
  const g = group(parent, x, 0.13, z);
  box(g, navy, 0, 0.12, 0, 1.56, 0.25, 1.28);
  if (bell) {
    for (const s of [-1, 1]) box(g, wood, s * 0.54, 0.79, 0, 0.14, 1.32, 0.15);
    box(g, wood, 0, 1.43, 0, 1.18, 0.12, 0.2);
    cylinder(g, brass, 0, 0.99, 0, 0.24, 0.58, 0.68, 24);
    cylinder(g, alt ? teal : gold, 0, 0.67, 0, 0.58, 0.09, 0.58, 24);
    cylinder(g, navy, 0, 0.61, 0, 0.09, 0.16);
  } else {
    cylinder(g, alt ? red : teal, 0, 0.62, 0, 0.48, 0.7, 0.48, 24);
    for (const y of [0.28, 0.95]) cylinder(g, brass, 0, y, 0, 0.5, 0.09, 0.5, 24);
    cylinder(g, cream, 0, 0.99, 0, 0.48, 0.055, 0.48, 30);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      box(g, cream, 0.5 * Math.sin(a), 0.61, 0.5 * Math.cos(a), 0.05, 0.62, 0.05).rotation.z = 0.15;
    }
  }
  const striker = group(g, 0.64, 0.74, 0);
  box(striker, darkWood, 0, 0.27, 0, 0.09, 0.56, 0.1);
  cylinder(striker, brass, 0, 0.58, 0, 0.13, 0.2).rotation.z = Math.PI / 2;
  return { g, striker };
}
function beatFrame(b: Bench): PlaceFrame {
  const h = beatProblem(b.round, b.level),
    meet = firstMeet(h),
    horizon = Math.max(16, meet + Math.max(h.bell, h.drum)),
    scene = hall('Mechanical band and punched timing roll'),
    actions: Action[] = [],
    selected = int(b.plan.beat, -1);
  const bell = instrument(scene, -2.72, -1.71, true, b.complete && b.use === 2),
    drum = instrument(scene, 2.72, -1.71, false, b.complete && b.use === 2);
  const wheels = [
    cog(scene, -1.04, 1.0, -2.14, gold, 0.56, h.bell * 2),
    cog(scene, 1.04, 1.0, -2.14, teal, 0.56, h.drum * 2),
  ];
  labelNum(scene, h.bell, -1.04, 0.31, -1.31, 0.27);
  labelNum(scene, h.drum, 1.04, 0.31, -1.31, 0.27);
  const roll = panel(scene, 0, 0.94, 7.35, 2.78, '#d6bd95');
  const drumPrediction = int(b.plan.drumBeat, -1);
  const cols = Math.ceil((horizon + 1) / 2),
    step = 6.8 / cols;
  for (let n = 0; n <= horizon; n++) {
    const lineIndex = Math.floor(n / cols),
      i = n % cols,
      x = centred(i, cols, step),
      z = 0.04 + lineIndex * 1.27;
    const g = group(scene, x, 0.28, z);
    box(g, n === selected ? gold : navy, 0, 0.08, 0, Math.max(0.12, step - 0.027), 0.16, 0.36);
    metres(g, n, 0, 0.17, 0, Math.min(.30,step*.60), cream);
    if (b.direct && n === drumPrediction)
      box(g, teal, 0, 0.17, 0.29, Math.max(.10, step - .042), .07, .13);
    if (b.tested || b.complete) {
      if (n % h.bell === 0) cylinder(g, gold, 0, 0.17, -0.25, 0.07, 0.09);
      if (n % h.drum === 0) cylinder(g, teal, 0, 0.17, 0.25, 0.07, 0.09);
      if (n > 0 && n % h.bell === 0 && n % h.drum === 0) box(g, cream, 0, 0.21, 0, step - 0.04, 0.045, 0.07);
    }
    if (!b.complete && !b.direct && n > 0)
      actions.push(
        action(
          `RO11-beat-${n}`,
          `Pin beat ${n}`,
          g,
          () => b.edit({ beat: n, drumBeat: -1 }, 'timing pin'),
          false,
          false,
          selected === n,
        ),
      );
  }
  if (!b.complete && b.direct) {
    const drumBeat = drumPrediction;
    for (const [i, item] of [
      { name: 'bell', period: h.bell, field: 'beat', value: selected },
      { name: 'drum', period: h.drum, field: 'drumBeat', value: drumBeat },
    ].entries()) {
      const count = Math.max(0, Math.floor(item.value / item.period));
      const x = i ? 1.96 : -1.96;
      const g = panel(scene, x, 3.12, 2.04, .92, navy);
      plaque(g, `${item.name}: ${count} × ${item.period} = ${count * item.period}`, 0, .28, 0, 1.88);
      for (const delta of [-1, 1]) {
        const pad = panel(scene, x + delta * 1.43, 3.12, .76, .92, delta > 0 ? teal : red);
        plaque(pad, delta > 0 ? '+' : '−', 0, .27, 0, .59);
        const next = count + delta;
        actions.push(action(`RO11-${item.name}-${delta > 0 ? 'more' : 'less'}`,
          `${delta > 0 ? 'Add' : 'Remove'} ${item.name} cycle (${count} currently)`,
          pad, () => b.edit({
            beat: Math.max(0, Math.floor(selected / h.bell)) * h.bell,
            drumBeat: Math.max(0, drumBeat),
            [item.field]: next * item.period,
          }, 'common multiples'),
          true, next < 0 || next * item.period > horizon));
      }
    }
  } else if (!b.complete)
    for (const delta of [-1, 1]) {
      const g = knob(scene, delta * 0.84, 3.0, delta > 0);
      actions.push(
        action(
          delta > 0 ? 'RO11-more' : 'RO11-less',
          `${delta > 0 ? '+' : '−'}1 beat (${Math.max(0, selected)})`,
          g,
          () => b.edit({ beat: Math.max(0, selected) + delta, drumBeat: -1 }, 'timing pin'),
          true,
          Math.max(0, selected) + delta < 1 || Math.max(0, selected) + delta > horizon,
        ),
      );
    }
  const performer = pip(scene, 0, -0.55, 0.68),
    baton = group(scene, 0, 0.13, 2.95);
  box(baton, teal, 0, 0.11, 0, 1.32, 0.24, 0.58);
  rod(baton, brass, new T.Vector3(-0.42, 0.28, 0), new T.Vector3(0.41, 0.52, 0), 0.044);
  if (b.direct && !b.complete) baton.visible = false;
  if (b.complete) {
    actions.push(action('RO11-bow', 'Cue a mechanical bow', performer, () => b.play(1), true));
    actions.push(action('RO11-parade', 'Change instruments for the parade', baton, () => b.play(2), true));
  }
  function play(t: number) {
    const current = Math.min(b.complete ? meet : Math.max(0, selected), t * 2.15);
    const phase = (period: number) =>
      Math.max(0, 1 - Math.abs(current - Math.round(current / period) * period) * 4);
    bell.striker.rotation.z = phase(h.bell) * 0.72;
    drum.striker.rotation.z = -phase(h.drum) * 0.72;
    wheels[0]!.rotation.z = (-current / h.bell) * 2 * Math.PI;
    wheels[1]!.rotation.z = (current / h.drum) * 2 * Math.PI;
    if (b.complete && b.use === 1)
      performer.rotation.x = Math.sin(ease((t * 2.15 - meet) / 1.2) * Math.PI) * 0.22;
    if (b.complete && b.use === 2) {
      performer.position.x = Math.sin(t * 0.8) * 0.83;
      performer.rotation.y = Math.sin(t * 0.8) * 0.45;
    }
  }
  if (b.tested || b.complete) play((b.complete ? meet : Math.max(0, selected)) / 2.15);
  return {
    scene,
    actions,
    focus: [0, b.direct && !b.complete ? .35 : 0, 8.0, b.direct && !b.complete ? 7.0 : 6.3],
    job: 'Ring together',
    message: b.complete
      ? b.use === 2
        ? 'The instruments play for your parade.'
        : 'Both instruments meet and the performer bows.'
      : b.direct
        ? `Bell every ${h.bell} beats. Drum every ${h.drum} beats. Choose the number of each cycle so their beat totals first match above zero.`
        : `Bell every ${h.bell} beats. Drum every ${h.drum} beats. Pin the first shared beat after zero.`,
    animate(t) {
      if (b.tested || b.complete) play(t);
    },
  };
}

interface Grain {
  strips: number;
  per: number;
  capacity: number;
}
const fields: readonly (readonly Grain[])[] = [
  [
    { strips: 6, per: 2, capacity: 6 },
    { strips: 5, per: 2, capacity: 6 },
    { strips: 6, per: 3, capacity: 9 },
  ],
  [
    { strips: 8, per: 2, capacity: 8 },
    { strips: 7, per: 3, capacity: 12 },
    { strips: 8, per: 3, capacity: 12 },
  ],
  [
    { strips: 9, per: 3, capacity: 15 },
    { strips: 10, per: 2, capacity: 10 },
    { strips: 8, per: 4, capacity: 16 },
  ],
];
const field = (r: number, l: number) => choose(r, l, fields);
function harvest(p: Plan, h: Grain) {
  const stop = int(p.stop, -1),
    counts = [0];
  let tank = 0,
    unloaded = 0,
    collected = 0,
    overflow = 0;
  for (let i = 1; i <= h.strips; i++) {
    if (tank + h.per > h.capacity) {
      overflow = i;
      break;
    }
    tank += h.per;
    collected = i;
    if (i === stop && i < h.strips) {
      unloaded = tank;
      tank = 0;
    }
    counts.push(tank);
  }
  const valid = stop >= 1 && stop < h.strips,
    expected = p.mode !== 1 || int(p.expected, -1) === tank,
    ok = valid && !overflow && collected === h.strips && expected;
  return { stop, tank, unloaded, collected, overflow, counts, valid, expected, ok };
}
function harvestCheck(p: Plan, r: number, l: number) {
  const h = field(r, l),
    s = harvest(p, h);
  return {
    ok: s.ok,
    skills: { capacity: s.ok },
    feedback: s.ok
      ? `${s.unloaded} sacks transferred after strip ${s.stop}. ${s.tank} sacks aboard at the end.`
      : !s.valid
        ? 'Place one rendezvous flag between field strips.'
        : s.overflow
          ? `Before strip ${s.overflow} there is not enough tank room. Grain remains in the field.`
          : `The final tank holds ${s.tank}, so check your prediction.`,
  };
}
function harvester(parent: T.Group, x: number, z: number) {
  const g = group(parent, x, 0.13, z);
  box(g, navy, 0, 0.34, 0, 1.2, 0.31, 1.65);
  box(g, warmRed, 0, 0.69, 0, 1.24, 0.62, 1.38);
  const wheels: T.Mesh[] = [];
  for (const side of [-1, 1])
    for (const w of [-0.5, 0.55]) {
      const r = w > 0 ? 0.34 : 0.26;
      const tyre = cylinder(g, navy, side * 0.65, r, w, r, 0.22, r, 20);
      tyre.rotation.z = Math.PI / 2;
      wheels.push(tyre);
      cylinder(g, brass, side * 0.78, r, w, r * 0.42, 0.06).rotation.z = Math.PI / 2;
    }
  box(g, steel, 0, 1.09, 0.49, 0.88, 0.55, 0.68);
  box(g, '#7ea5af', 0, 1.14, 0.86, 0.74, 0.42, 0.065);
  box(g, cream, 0, 1.41, 0.48, 0.98, 0.11, 0.76);
  box(g, navy, 0, 1.12, -0.38, 1.04, 0.56, 0.77);
  box(g, brass, 0, 1.44, -0.38, 1.15, 0.1, 0.91);
  for (const s of [-1, 1]) {
    box(g, cream, s * 0.43, 0.82, -0.78, 0.1, 0.5, 0.07);
    box(g, cream, s * 0.43, 1.39, -0.78, 0.1, 0.06, 0.07);
  }
  const tank = group(g, 0, 0.97, -0.81);
  box(tank, '#879b98', 0, -0.05, 0, 0.9, 0.12, 0.13);
  for (const s of [-1, 1]) box(tank, steel, s * 0.46, 0.25, 0, 0.07, 0.58, 0.1);
  rod(g, steel, new T.Vector3(0.56, 1.32, -0.4), new T.Vector3(1.11, 1.49, -0.46), 0.065);
  rod(g, brass, new T.Vector3(1.11, 1.49, -0.46), new T.Vector3(1.19, 1.09, -0.46), 0.065);
  const header = group(g, 0, 0.35, 1.13);
  box(header, red, 0, 0.02, 0, 1.72, 0.17, 0.4);
  for (const s of [-1, 1]) box(header, steel, s * 0.84, 0.29, 0, 0.13, 0.6, 0.44);
  const reel = group(header, 0, 0.31, 0.15);
  cylinder(reel, navy, 0, 0, 0, 0.095, 1.62).rotation.z = Math.PI / 2;
  for (let i = 0; i < 5; i++) {
    const arm = group(reel);
    arm.rotation.x = (i * Math.PI * 2) / 5;
    box(arm, brass, 0, 0.21, 0, 1.56, 0.065, 0.07);
    for (const s of [-1, 1]) box(arm, steel, s * 0.71, 0.11, 0, 0.06, 0.22, 0.06);
  }
  return { g, wheels, tank, reel };
}
function grainSack(p: T.Group, x: number, y: number, z: number) {
  const g = group(p, x, y, z);
  const body = new T.Mesh(
    new T.DodecahedronGeometry(0.11, 1),
    new T.MeshStandardMaterial({ color: '#e4c67e', roughness: 0.9 }),
  );
  body.scale.set(0.85, 1.25, 0.83);
  g.add(body);
  cylinder(g, darkWood, 0, 0.13, 0, 0.045, 0.045, 0.05);
  return g;
}
function fieldFrame(b: Bench): PlaceFrame {
  const h = field(b.round, b.level),
    s = harvest(b.plan, h),
    scene = hall('Harvester strips, tank and trailer rendezvous', true),
    actions: Action[] = [],
    step = 6.5 / h.strips;
  panel(scene, 0, -1.12, 6.92, 3.06, '#936d45');
  const strips: T.Group[] = [];
  for (let i = 0; i < h.strips; i++) {
    const x = centred(i, h.strips, step),
      strip = group(scene, x, 0.23, -1.12);
    strips.push(strip);
    box(strip, '#ae8659', 0, 0.03, 0, step - 0.025, 0.06, 2.81);
    for (let j = 0; j < 8; j++) {
      const wheat = group(strip, ((j % 2) - 0.5) * step * 0.45, 0.09, centred(Math.floor(j / 2), 4, 0.63));
      cylinder(wheat, '#a9994c', 0, 0.22, 0, 0.019, 0.43, undefined, 8);
      cylinder(wheat, gold, 0, 0.48, 0, 0.057, 0.17, 0.041, 8);
    }
    const flag = group(scene, x, 0.13, 1.02);
    box(flag, navy, 0, 0.1, 0, step - 0.035, 0.18, 0.41);
    labelNum(flag, i + 1, 0, 0.21, 0, 0.2);
    if (s.stop === i + 1) {
      cylinder(flag, brass, 0, 0.47, 0, 0.055, 0.65);
      box(flag, teal, 0.2, 0.75, 0, 0.4, 0.25, 0.05);
    }
    if (!b.complete && !b.direct && i + 1 < h.strips)
      actions.push(
        action(
          `RO12-stop-${i + 1}`,
          `Flag after strip ${i + 1}`,
          flag,
          () => b.edit({ stop: i + 1, mode: 0 }, 'rendezvous flag'),
          false,
          false,
          s.stop === i + 1,
        ),
      );
  }
  const machine = harvester(scene, centred(0, h.strips, step), -2.82);
  machine.g.scale.setScalar(Math.min(0.76, step / 1.78));
  const trailer = wagonCart(scene, 2.7, 2.29),
    bags: T.Group[] = [],
    trailerBags: T.Group[] = [];
  for (let i = 0; i < h.capacity; i++) {
    bags.push(grainSack(machine.tank, ((i % 4) - 1.5) * 0.21, 0.08 + Math.floor(i / 4) * 0.2, 0));
    trailerBags.push(grainSack(trailer, ((i % 4) - 1.5) * 0.2, 0.49 + Math.floor(i / 4) * 0.18, 0));
  }
  const tankBoard = panel(scene, -1.28, 2.62, 3.25, 0.84, steel);
  const tankCells: T.Mesh[] = [];
  for (let i = 0; i < h.capacity; i++) {
    const x = centred(i % 8, Math.min(h.capacity, 8), 0.36),
      z = (Math.floor(i / 8) - 0.35) * 0.31;
    tankCells.push(box(tankBoard, navy, x, 0.26, z, 0.29, 0.1, 0.26));
  }
  labelNum(tankBoard, h.capacity, 1.78, 0.25, 0, 0.26);
  if (b.direct && !b.complete) {
    for (const [axis, key] of [
      [-1, 'stop'],
      [1, 'expected'],
    ] as const)
      for (const delta of [-1, 1]) {
        const g = knob(scene, axis * 2.6 + delta * 0.55, 3.14, delta > 0);
        const value = int(b.plan[key], key === 'stop' ? 0 : 0);
        const next = value + delta;
        actions.push(
          action(
            `RO12-${key}-${delta > 0 ? 'more' : 'less'}`,
            `${key === 'stop' ? 'Rendezvous strip' : 'Final sacks'} ${delta > 0 ? '+' : '−'}1 (${Math.max(0, value)})`,
            g,
            () => b.edit({ [key]: next, mode: 1 }, 'direct tank plan'),
            true,
            next < (key === 'stop' ? 1 : 0) || next > (key === 'stop' ? h.strips - 1 : h.capacity),
          ),
        );
      }
  }
  const mill = group(scene, -3.95, 2.15);
  box(mill, wood, 0, 0.45, 0, 0.78, 0.82, 0.72);
  box(mill, red, 0, 1.03, 0, 0.84, 0.28, 0.8);
  const millWheel = cog(mill, 0, 0.7, 0.43, brass, 0.36, 10);
  if (b.complete) {
    actions.push(action('RO12-trailer', 'Drive the trailer alongside', trailer, () => b.play(1), true));
    actions.push(action('RO12-mill', 'Tip grain into the mill', mill, () => b.play(2), true));
  }
  const show = b.tested || b.complete;
  let previous: T.Vector2 | undefined;
  const timeline: { kind: 'cut' | 'tip' | 'turn'; strip: number; duration: number }[] = [];
  for (let i = 0; i < s.collected; i++) {
    timeline.push({ kind: 'cut', strip: i, duration: 0.95 });
    if (i + 1 === s.stop && s.unloaded) timeline.push({ kind: 'tip', strip: i, duration: 0.83 });
    if (i + 1 < s.collected) timeline.push({ kind: 'turn', strip: i, duration: 0.42 });
  }
  const duration = timeline.reduce((total, step) => total + step.duration, 0);
  function draw(t: number) {
    let elapsed = show ? Math.min(t, duration) : 0,
      completed = 0,
      unloadProgress = 0,
      x = centred(0, h.strips, step),
      z = -2.64,
      heading = 0;
    for (const part of timeline) {
      const progress = ease(elapsed / part.duration),
        idx = part.strip,
        baseX = centred(idx, h.strips, step),
        start = idx % 2 ? 0.48 : -2.64,
        end = idx % 2 ? -2.64 : 0.48;
      x = baseX;
      heading = idx % 2 ? Math.PI : 0;
      if (part.kind === 'cut') {
        z = T.MathUtils.lerp(start, end, progress);
        if (elapsed >= part.duration) completed = idx + 1;
      } else if (part.kind === 'tip') {
        completed = idx + 1;
        z = end;
        unloadProgress = progress;
      } else {
        completed = idx + 1;
        x = baseX + step * progress;
        // Turn around the end of this strip without cutting the standing crop beside it.
        z = end + (idx % 2 ? -1 : 1) * Math.sin(progress * Math.PI) * step * 0.52;
        heading += (idx % 2 ? -1 : 1) * Math.PI * progress;
      }
      if (elapsed < part.duration) break;
      elapsed -= part.duration;
    }
    machine.g.position.set(x, 0.13, z);
    machine.g.rotation.y = heading;
    if (previous) {
      const distance = Math.hypot(x - previous.x, z - previous.y);
      machine.wheels.forEach((w) => (w.rotation.x += distance / 0.34));
    }
    previous = new T.Vector2(x, z);
    machine.reel.rotation.x = -t * 2.4;
    strips.forEach((strip, i) =>
      strip.children.forEach((child, j) => {
        if (j > 0) child.visible = !(show && i < completed);
      }),
    );
    const current = show
      ? (s.counts[completed] ?? 0) +
        (completed === s.stop ? Math.round(s.unloaded * (1 - unloadProgress)) : 0)
      : 0;
    bags.forEach((g, i) => (g.visible = i < current));
    tankCells.forEach((g, i) => {
      if (g.material instanceof T.MeshStandardMaterial) g.material.color.set(i < current ? gold : navy);
    });
    trailerBags.forEach(
      (g, i) =>
        (g.visible =
          show &&
          completed >= s.stop &&
          s.stop > 0 &&
          i < Math.round(s.unloaded * (completed > s.stop ? 1 : unloadProgress))),
    );
    if (show && completed >= s.stop && s.stop > 0) {
      trailer.position.x = T.MathUtils.lerp(
        2.7,
        centred(s.stop - 1, h.strips, step) + 0.83,
        completed > s.stop ? 1 : unloadProgress,
      );
      trailer.position.z = 1.6;
    }
    if (b.complete && b.use === 1) {
      trailer.position.x = T.MathUtils.lerp(2.7, centred(s.stop - 1, h.strips, step) + 0.83, ease(t / 1.6));
      trailer.position.z = 2.29;
    }
    if (b.complete && b.use === 2) {
      trailer.position.x = T.MathUtils.lerp(2.7, -3.25, ease(t / 2.35));
      trailer.position.z = 2.29;
      millWheel.rotation.z = t * 1.8;
    }
  }
  draw(show ? duration : 0);
  previous = undefined;
  return {
    scene,
    actions,
    focus: [0, 0, 8.6, 6.8],
    job: 'Keep the grain flowing',
    message: b.complete
      ? b.use === 1
        ? 'Your trailer drives to the rendezvous.'
        : b.use === 2
          ? 'Grain goes to the working mill.'
          : 'The whole field fits into one trailer stop.'
      : `${h.per} sacks per strip, ${h.strips} strips. Tank holds ${h.capacity}. Flag one emptying stop between strips.`,
    animate: draw,
  };
}

export const flowAutomation: Record<string, Brief> = {
  RO10: {
    title: 'Meet the parcel',
    skill: 'time',
    initial: () => ({ release: -1 }),
    check: timingCheck,
    hint: () => 'Work backwards from when the claw closes. Allow the whole travel time for the parcel.',
    frame: beltFrame,
  },
  RO11: {
    title: 'Ring together',
    skill: 'pattern',
    initial: () => ({ beat: -1 }),
    optionalFields: { drumBeat: -1 },
    check: beatCheck,
    hint: () =>
      'Compare each instrument’s repeated beats. Look for the first beat where both sound after zero.',
    frame: beatFrame,
  },
  RO12: {
    title: 'Keep the grain flowing',
    skill: 'capacity',
    initial: () => ({ stop: 0, expected: 0, mode: 0 }),
    check: harvestCheck,
    hint: () =>
      'Count the sacks before the trailer and after it. Neither part can exceed the tank’s capacity.',
    frame: fieldFrame,
  },
};
