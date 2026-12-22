import * as T from 'three';
import type { Brief, Bench, Plan } from '../bay/glasshouse/types';
import type { Action, PlaceFrame } from '../contract';
import { plaque } from './lunar-art';
import { antenna, ball, box, cyl, group, line, pad, probe, ring, rocket, scoutBot, seedling } from './art';
import {
  action,
  choose,
  colours as c,
  comms,
  crate,
  ease,
  int,
  knob,
  labDeck,
  mark,
  plate,
  rail,
  ripple,
  trolley,
} from './mission-art';

// The launch clock has separate flight and arrival-check bands. The receiver opens at a fixed time.
interface Handover {
  opens: number;
  flight: number;
  checks: number;
  window: number;
}
const handovers: readonly (readonly Handover[])[] = [
  [
    { opens: 600, flight: 25, checks: 10, window: 10 },
    { opens: 615, flight: 20, checks: 10, window: 10 },
    { opens: 665, flight: 15, checks: 10, window: 15 },
  ],
  [
    { opens: 660, flight: 35, checks: 20, window: 10 },
    { opens: 570, flight: 40, checks: 15, window: 15 },
    { opens: 685, flight: 30, checks: 25, window: 10 },
  ],
  [
    { opens: 700, flight: 45, checks: 25, window: 10 },
    { opens: 615, flight: 50, checks: 30, window: 15 },
    { opens: 650, flight: 40, checks: 35, window: 10 },
  ],
];
const handover = (r: number, l: number) => choose(r, l, handovers);
function time(m: number) {
  const hours = Math.floor(m / 60) % 12 || 12;
  return `${hours}.${String(m % 60).padStart(2, '0')} ${m < 720 ? 'am' : 'pm'}`;
}
function clockText(m: number) {
  return `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')}`;
}
function handoverCheck(p: Plan, r: number, l: number) {
  const h = handover(r, l),
    departure = int(p.departure, -1),
    ready = departure + h.flight + h.checks;
  const valid = departure >= 0 && departure <= 1435 && departure % 5 === 0;
  const ok = valid && ready === h.opens;
  return {
    ok,
    skills: { time: ok },
    feedback: ok
      ? `Arrival ${time(departure + h.flight)}. Checks finish at ${time(ready)}, just as the receiver opens!`
      : !valid
        ? 'Choose a departure time in five-minute steps.'
        : `Arrival ${time(departure + h.flight)}; checks finish ${time(ready)}. ${ready > h.opens ? 'The receiver opened before checks finished.' : 'The shutters are still closed.'}`,
  };
}
function clockArc(parent: T.Group, start: number, duration: number, r: number, y: number, colour: number) {
  // Each section is five minutes. Leave fine engraved gaps between sections.
  for (let i = 0; i < duration / 5; i++) {
    const a = ((start + i * 5 + 0.45) / 60) * 2 * Math.PI,
      b = ((start + (i + 1) * 5 - 0.45) / 60) * 2 * Math.PI;
    line(
      parent,
      new T.Vector3(r * Math.sin(a), y, -r * Math.cos(a)),
      new T.Vector3(r * Math.sin(b), y, -r * Math.cos(b)),
      0.064,
      colour,
    );
  }
}
function clockHand(p: T.Group, angle: number, length: number, y: number, colour: number) {
  const g = group(p, 0, y, 0);
  g.rotation.y = -angle;
  box(g, 0, 0, -length / 2, 0.1, 0.06, length, colour);
  const arrow = box(g, 0, 0, -length + 0.045, 0.19, 0.07, 0.19, colour);
  arrow.rotation.y = Math.PI / 4;
  return g;
}
function receiver(p: T.Group, connected: boolean, x: number, z: number, face: boolean) {
  const g = group(p, x, 0.1025, z);
  // The plug slides into the receiver on a floor-mounted sled.
  box(g, 0, 0.0625, 0.62, 0.3, 0.065, 0.7, c.dark);
  box(g, 0, 0.72, 0, 1.38, 1.38, 0.58, c.silver);
  box(g, 0, 0.88, 0.32, 1.15, 0.83, 0.08, c.navy);
  box(g, 0, 0.9, 0.375, 0.97, 0.61, 0.045, connected ? 0x85d2bd : 0x657085, connected ? 0x58a78f : 0);
  if (!connected) for (let i = 0; i < 5; i++) box(g, 0, 0.63 + i * 0.135, 0.41, 1.03, 0.09, 0.06, c.blue);
  else if (face) {
    ball(g, -0.29, 0.94, 0.43, 0.1, c.dark, 12);
    ball(g, 0.29, 0.94, 0.43, 0.1, c.dark, 12);
    box(g, 0, 0.73, 0.44, 0.34, 0.045, 0.02, c.dark);
  }
  cyl(g, 0, 1.54, 0, 0.095, 0.095, 0.22, connected ? c.gold : c.red, 12);
  const plug = group(g, 0, 0.22, 0.63);
  plug.name = 'receiver-plug';
  box(plug, 0, 0, 0, 0.39, 0.25, 0.35, c.teal);
  for (const x of [-0.11, 0.11]) box(plug, x, 0, -0.22, 0.055, 0.055, 0.19, c.gold);
  return { g, plug };
}
// Direct entry: a departure board with hour and minute columns, each above its own controls.
function departureBoard(parent: T.Group, departure: number, h: Handover) {
  const g = group(parent, -0.8, 0.1325, -0.1);
  g.name = 'departure-board';
  box(g, 0, 0.08, 0, 4.8, 0.16, 2.7, c.dark);
  const [hour, minute] = clockText(departure).split(':') as [string, string];
  for (const [x, digits, name] of [
    [-1.5, hour, 'board-hour'],
    [1.5, minute, 'board-minute'],
  ] as const) {
    box(g, x, 0.2, -0.45, 1.9, 0.08, 1.35, c.navy);
    mark(g, digits, x, 0.248, -0.45, 0.8).name = name;
  }
  for (const z of [-0.65, -0.25]) box(g, 0, 0.18, z, 0.18, 0.04, 0.18, c.cream);
  // Flight (blue) and checks (gold) durations, in the same colours as the clock bands.
  box(g, -1.5, 0.2, 0.75, 1.2, 0.08, 0.7, c.blue);
  mark(g, h.flight, -1.5, 0.248, 0.75, 0.45, c.cream).name = 'board-flight';
  box(g, 1.5, 0.2, 0.75, 1.2, 0.08, 0.7, c.gold);
  mark(g, h.checks, 1.5, 0.248, 0.75, 0.45, c.dark).name = 'board-checks';
  meridiem(g, departure >= 720);
}
// AM or PM in stroked letters, between the two duration tiles.
function meridiem(parent: T.Group, pm: boolean) {
  box(parent, 0, 0.2, 0.75, 1.4, 0.08, 0.7, c.cream);
  const g = group(parent, 0, 0.255, 0.75);
  g.name = 'board-meridiem';
  g.userData.text = pm ? 'PM' : 'AM';
  // x, z, width, depth, turn
  const stroke = ([x, z, w, d, turn = 0]: readonly number[]) => {
    box(g, x!, 0, z!, w!, 0.03, d!, c.dark).rotation.y = turn;
  };
  const first: number[][] = [
    [-0.51, 0, 0.09, 0.5],
    [-0.33, -0.205, 0.36, 0.09],
    [-0.33, 0.02, 0.36, 0.09],
    // P closes its bowl; A runs its right leg to the foot.
    pm ? [-0.15, -0.09, 0.09, 0.32] : [-0.15, 0, 0.09, 0.5],
  ];
  const m: number[][] = [
    [0.11, 0, 0.09, 0.5],
    [0.51, 0, 0.09, 0.5],
    [0.21, -0.1, 0.08, 0.34, 0.63],
    [0.41, -0.1, 0.08, 0.34, -0.63],
  ];
  [...first, ...m].forEach(stroke);
}
function handoverFrame(b: Bench): PlaceFrame {
  const h = handover(b.round, b.level),
    departure = T.MathUtils.clamp(int(b.plan.departure, h.opens - h.flight), 0, 1435);
  const arrival = departure + h.flight,
    ready = arrival + h.checks;
  const scene = labDeck(true),
    actions: Action[] = [];
  scene.name = 'Moon launchpad station clock';
  // Holds the dial in analogue mode; the rear readout stays in both modes.
  const clock = group(scene, -0.85, 0.15, 0.0);
  const dial = () => {
  cyl(clock, 0, 0.065, 0, 2.0, 2.08, 0.13, c.dark, 60);
  cyl(clock, 0, 0.16, 0, 1.91, 1.91, 0.1, c.silver, 60);
  cyl(clock, 0, 0.225, 0, 1.58, 1.58, 0.05, c.cream, 60);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6,
      tick = group(clock, 1.27 * Math.sin(a), 0.265, -1.27 * Math.cos(a));
    const selected = departure % 60 === i * 5,
      quarter = i % 3 === 0;
    // Broad upright tiles carry large numerals; the quarters are picked out in gold on dark.
    box(tick, 0, 0.02, 0, 0.52, 0.05, 0.38, selected ? c.teal : quarter ? c.dark : c.navy);
    mark(tick, i || 12, 0, 0.058, 0, 0.29, quarter && !selected ? c.gold : c.cream).name = 'numeral';
    if (!b.complete && !b.direct)
      actions.push(
        action(
          `mo01-tick-${i}`,
          `${String(i * 5).padStart(2, '0')} minutes`,
          () => b.edit({ departure: Math.floor(departure / 60) * 60 + i * 5 }, 'clock mark'),
          tick,
          false,
          false,
          selected,
        ),
      );
  }
  // Separate lanes: flight plus checks can pass a full hour without covering each other.
  const arcs = group(clock, 0, 0, 0);
  arcs.name = 'clock-arcs';
  clockArc(arcs, departure, h.flight, 1.665, 0.274, c.blue);
  clockArc(arcs, arrival, h.checks, 1.795, 0.274, c.gold);
  clockArc(arcs, h.opens, h.window, 1.925, 0.274, c.teal);
  // Both hands stop short of the numeral tiles.
  clockHand(clock, ((departure % 60) * Math.PI) / 30, 0.8, 0.37, c.tealDark).name = 'minute-hand';
  clockHand(clock, ((departure % 720) * Math.PI) / 360, 0.58, 0.42, c.dark).name = 'hour-hand';
  cyl(clock, 0, 0.46, 0, 0.13, 0.13, 0.15, c.orange, 20);
  };
  if (b.direct) departureBoard(scene, departure, h);
  else dial();
  // The readout stands behind the dial, clear of both hands.
  const readout = group(clock, 0.5, 0, -2.65);
  readout.name = 'clock-readout';
  box(readout, 0, 0.0825, 0, 1.9, 0.2, 0.66, c.silver);
  plate(readout, clockText(departure), 0, 0.215, 0, 0.42, c.dark).name = 'departure-time';
  const rx = 2.75,
    rz = -0.78;
  const station = receiver(scene, b.complete, rx, rz, !(b.complete && b.use === 2));
  station.g.name = 'receiver';
  const ship = rocket(scene, 2.65, 0.11, -2.55, 0.53);
  ship.p.name = 'rocket';
  const launchPad = pad(scene, 2.65, -2.55);
  launchPad.scale.setScalar(0.48);
  launchPad.name = 'pad';
  // Behind the dial, away from the captions that float over the front of the deck.
  const board = group(scene, -3.05, 0.0425, -2.22);
  board.name = 'board';
  box(board, 0, 0.19, 0, 1.78, 0.2, 1.2, c.dark);
  plate(board, clockText(h.opens), 0, 0.35, -0.3, 0.4, c.tealDark).name = 'opens-time';
  plate(board, clockText(h.opens + h.window), 0, 0.35, 0.3, 0.4, c.navy).name = 'closes-time';
  const scout = scoutBot(scene, 3.35, 2.65, c.gold);
  scout.dock.scale.setScalar(0.5);
  scout.dock.position.y = 0.1325;
  scout.dock.name = 'scout';
  const photo = group(scene, 0, 0, 0);
  photo.name = 'garden-picture';
  photo.scale.setScalar(0.8);
  // p = 0 lies beside Scout; p = 1 stands on the receiver screen.
  const showPhoto = (p: number) => {
    photo.position.set(
      T.MathUtils.lerp(2.35, rx, p),
      T.MathUtils.lerp(0.1325, 1.0025, p) + Math.sin(p * Math.PI) * 1.2,
      T.MathUtils.lerp(2.57, rz + 0.4, p),
    );
    photo.rotation.x = (p * Math.PI) / 2;
  };
  showPhoto(1);
  box(photo, 0, 0.08, 0, 1.1, 0.16, 0.7, c.silver);
  box(photo, 0, 0.19, 0, 0.91, 0.05, 0.55, 0x466a7c);
  for (let i = 0; i < 3; i++) {
    const seed = seedling(photo, 'lettuce', 0.43);
    seed.position.set((i - 1) * 0.25, 0.23, 0);
  }
  photo.visible = b.complete && b.use === 2;
  const pulse = ripple(scene, rx, rz, c.teal);
  pulse.forEach((o) => {
    o.visible = b.complete && b.use === 1;
    o.position.y = 0.157;
  });
  if (!b.complete) {
    const hour = Math.floor(departure / 60);
    for (const delta of [-1, 1]) {
      const x = b.direct ? (delta < 0 ? -3.1 : -1.45) : -0.85 + delta * 0.75;
      const object = knob(scene, x, 2.66, delta > 0),
        label = b.direct ? (delta > 0 ? '+1 h' : '−1 h') : delta > 0 ? 'Hour +1' : 'Hour −1';
      actions.push(
        action(
          `mo01-hour-${delta > 0 ? 'more' : 'less'}`,
          label,
          () => b.edit({ departure: departure + delta * 60 }, b.direct ? 'direct time' : 'clock hour'),
          object,
          true,
          hour + delta < 0 || hour + delta > 23,
        ),
      );
    }
    if (b.direct)
      for (const delta of [-5, 5]) {
        // In front of the minute column.
        const object = knob(scene, delta > 0 ? 1.9 : 0.25, 2.66, delta > 0);
        actions.push(
          action(
            `mo01-${delta > 0 ? 'later' : 'earlier'}`,
            delta > 0 ? '+5 min' : '−5 min',
            () => b.edit({ departure: departure + delta }, 'direct time'),
            object,
            true,
            departure + delta < 0 || departure + delta > 1435,
          ),
        );
      }
    if (!b.direct) {
      // The hand points at the minute; the minute marks and the hour knobs change the same setting.
      const guide = group(scene, -2.82, 0.1325, 2.48);
      guide.name = 'wind-back';
      box(guide, 0, 0.05, 0, 1.18, 0.1, 0.48, c.silver);
      plate(guide, clockText(departure), 0, 0.1325, 0, 0.25);
      actions.push(
        action(
          'mo01-back-five',
          'Wind back 5 min',
          () => b.edit({ departure: departure - 5 }, 'clock winding'),
          guide,
          true,
          departure < 5,
        ),
      );
    }
  } else {
    actions.push(action('mo01-call', 'Call Scout', () => b.play(1), station.g, true));
    actions.push(action('mo01-picture', 'Send garden picture', () => b.play(2), scout.dock, true));
  }
  if (b.complete) station.plug.position.z = 0.465;
  else if (b.tested) station.plug.position.z = 0.75;
  return {
    scene,
    actions,
    focus: [0.35, 0, 7.8, 6.6],
    job: 'Catch the handover',
    message: b.complete
      ? b.use === 1
        ? 'Scout replies through the live receiver.'
        : b.use === 2
          ? 'The garden picture is on the station screen.'
          : 'The receiver is connected. Call Scout or send a picture.'
      : `Ready at ${time(h.opens)}. Flight ${h.flight} min (blue), checks ${h.checks} min (gold). Departure: ${time(departure)}.`,
    animate(seconds) {
      if (b.tested && !b.complete) {
        const p = ease(seconds / 1.8);
        ship.p.position.y = 0.11 + Math.sin(p * Math.PI) * 0.7;
        station.plug.position.z = 0.63 + 0.12 * p;
      }
      if (b.complete && b.use === 0)
        station.plug.position.z = T.MathUtils.lerp(0.63, 0.465, ease(seconds / 0.8));
      if (b.complete && b.use === 1) {
        for (let i = 0; i < pulse.length; i++) {
          const q = (seconds * 0.7 + i / 3) % 1;
          pulse[i]!.scale.setScalar(seconds < 2.4 ? 0.7 + q * 0.8 : 1);
        }
        scout.head.rotation.x = Math.sin(seconds * 7) * 0.18 * Math.max(0, 1 - seconds / 1.8);
      }
      if (b.complete && b.use === 2) {
        showPhoto(ease(seconds / 1.6));
        scout.head.rotation.y = Math.sin(seconds * 3) * 0.2 * Math.max(0, 1 - seconds / 2);
      }
    },
  };
}

// Cargo mass and best combination are separate observations. Pods remain indivisible.
interface Cargo {
  limit: number;
  weights: readonly number[];
}
const cargoProblems: readonly (readonly Cargo[])[] = [
  [
    { limit: 10, weights: [4, 5, 3, 3] },
    { limit: 11, weights: [4, 5, 4, 3] },
    { limit: 9, weights: [3, 5, 3, 3] },
  ],
  [
    { limit: 14, weights: [5, 7, 5, 4] },
    { limit: 13, weights: [4, 7, 4, 5] },
    { limit: 15, weights: [5, 8, 5, 5] },
  ],
  [
    { limit: 19, weights: [7, 10, 6, 6] },
    { limit: 21, weights: [8, 11, 7, 6] },
    { limit: 20, weights: [7, 11, 7, 6] },
  ],
];
const cargoProblem = (r: number, l: number) => choose(r, l, cargoProblems);
const cargoNames = ['Antenna', 'Tank', 'Lamp', 'Tray'];
const cargoColours = [c.silver, c.teal, c.gold, 0xb38c60];
function packed(p: Plan, h: Cargo) {
  return h.weights.reduce((n, w, i) => n + (p[`p${i}`] === 1 ? w : 0), 0);
}
function bestLoad(h: Cargo) {
  let best = h.weights[0]!;
  for (let mask = 0; mask < 8; mask++) {
    let w = h.weights[0]!;
    for (let i = 0; i < 3; i++) if ((mask >> i) & 1) w += h.weights[i + 1]!;
    if (w <= h.limit) best = Math.max(best, w);
  }
  return best;
}
function cargoCheck(p: Plan, r: number, l: number) {
  const h = cargoProblem(r, l),
    w = packed(p, h),
    valid = h.weights.every((_, i) => p[`p${i}`] === 0 || p[`p${i}`] === 1);
  const mass = valid && p.p0 === 1 && w <= h.limit,
    sums = mass && w === bestLoad(h),
    ok = mass && sums;
  return {
    ok,
    decisions: {mass:[h.limit,...h.weights.filter((_,i)=>p['p'+i]===1).sort((x,y)=>x-y)],sums:[h.limit,w]},
    skills: { mass, sums },
    feedback: ok
      ? `${w} kg packed, with the antenna. Your best kit fits in one flight.`
      : p.p0 !== 1
        ? 'The antenna must travel on this flight.'
        : w > h.limit
          ? `${w} kg is ${w - h.limit} kg over the limit. The cart brake holds.`
          : `${w} kg leaves ${h.limit - w} kg free. Exchange pods and see which combination uses more space.`,
  };
}
// Large stamped kilograms lying flat: seven-segment digits, then a drawn k and g.
function kgLabel(parent: T.Group, kg: number, x: number, y: number, z: number) {
  const g = group(parent, x, y, z);
  g.name = 'kg-label';
  g.userData.kg = kg;
  const digits = String(kg),
    width = digits.length * 0.4 + 0.64;
  box(g, 0, 0, 0, width, 0.04, 0.6, c.dark);
  let at = -width / 2 + 0.23;
  for (const digit of digits) {
    mark(g, digit, at, 0.028, 0, 0.5, c.cream);
    at += 0.4;
  }
  const stroke = (x1: number, z1: number, x2: number, z2: number) => {
    const s = box(g, (x1 + x2) / 2, 0.028, (z1 + z2) / 2, Math.hypot(x2 - x1, z2 - z1) + 0.04, 0.015, 0.06, c.cream);
    s.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
  };
  const k = at - 0.13;
  stroke(k, -0.24, k, 0.17);
  stroke(k, 0.05, k + 0.17, -0.09);
  stroke(k + 0.05, 0.02, k + 0.18, 0.17);
  const l = k + 0.27,
    r = l + 0.16;
  stroke(l, -0.09, r, -0.09);
  stroke(l, -0.09, l, 0.11);
  stroke(l, 0.11, r, 0.11);
  stroke(r, -0.09, r, 0.24);
  stroke(l, 0.24, r, 0.24);
  return g;
}
function cargoPod(parent: T.Group, i: number, x: number, z: number, mass: number) {
  const p = group(parent, x, 0.14, z);
  p.name = `cargo-${i}`;
  box(p, 0, 0.11, 0, 1.03, 0.17, 0.92, c.navy);
  box(p, 0, 0.22, 0, 0.91, 0.08, 0.82, c.silver);
  // The weight tag is the front lip of the skid, so it travels with its pod.
  box(p, 0, 0.11, 0.76, String(mass).length * 0.4 + 0.7, 0.17, 0.64, c.gold);
  kgLabel(p, mass, 0, 0.215, 0.76);
  const art = group(p, 0, 0, 0);
  art.name = 'cargo-art';
  if (i === 0) {
    const a = antenna(art, 0, -0.05, 0.38);
    // Seat the antenna's lowest part on the skid.
    p.updateWorldMatrix(true, true);
    const low = new T.Box3().setFromObject(a).min.y - p.getWorldPosition(new T.Vector3()).y;
    a.position.y += 0.26 - low;
  } else if (i === 1) {
    cyl(art, 0, 0.64, 0, 0.35, 0.35, 0.76, c.teal, 24);
    cyl(art, 0, 1.06, 0, 0.2, 0.31, 0.1, c.silver);
    cyl(art, 0, 1.14, 0, 0.12, 0.12, 0.1, c.navy);
    for (const y of [0.29, 0.9]) cyl(art, 0, y, 0, 0.36, 0.36, 0.06, c.silver, 24);
  } else if (i === 2) {
    cyl(art, 0, 0.57, 0, 0.09, 0.14, 0.62, c.metal);
    box(art, 0, 0.91, 0, 0.8, 0.14, 0.6, c.dark);
    box(art, 0, 0.84, 0, 0.71, 0.04, 0.53, c.gold, c.gold);
  } else {
    for (let j = 0; j < 3; j++) {
      box(art, 0, 0.32 + j * 0.135, 0, 0.72, 0.12, 0.68, j % 2 ? c.silver : 0xb78a64);
      box(art, 0, 0.3825 + j * 0.135, 0, 0.61, 0.025, 0.56, c.soil);
    }
  }
  // Pale tie-down straps on cargo skids communicate individual indivisible pods.
  for (const s of [-1, 1]) box(p, s * 0.39, 0.29, 0, 0.055, 0.055, 0.81, c.gold);
  return p;
}
function cargoFrame(b: Bench): PlaceFrame {
  const h = cargoProblem(b.round, b.level),
    total = packed(b.plan, h),
    scene = labDeck(true),
    actions: Action[] = [];
  scene.name = 'Rocket baggage scales';
  // Each item keeps one column: front shelf when waiting, straight back onto the scale.
  const slotX = (i: number) => -0.5 + (i - 1.5) * 1.5,
    shelfZ = 0.95;
  const scale = group(scene, -0.5, 0.12, -0.6);
  box(scale, 0, 0.09, 0, 6.1, 0.22, 1.8, c.dark).name = 'scale-base';
  box(scale, 0, 0.22, 0, 6.02, 0.1, 1.74, c.metal).name = 'scale-base';
  // After fitting the kit, only the antenna's weight is left on the scales.
  const resting = b.complete && b.use === 1 ? h.weights[0]! : total;
  const deckAt = (w: number) => 0.56 - Math.min(0.2, (w / h.limit) * 0.16);
  const deckY = deckAt(resting),
    deck = group(scale, 0, deckY, 0);
  deck.name = 'scale-deck';
  box(deck, 0, 0, 0, 6.0, 0.15, 1.7, c.tealDark);
  for (let i = 0; i < 12; i++)
    box(deck, (i - 5.5) * 0.495, 0.085, 0, 0.45, 0.05, 1.62, i % 2 ? c.silver : c.metal);
  for (const x of [-2.9, 2.9])
    for (let j = 0; j < 4; j++)
      cyl(scale, x, 0.29 + (j * (deckY - 0.27)) / 4, 0.92, 0.09, 0.09, 0.033, c.gold, 12);
  // The dial stands behind the scale, tipped towards the player, and is wired to it.
  const stand = group(scene, -0.5, 0.1325, -2.7);
  stand.name = 'dial';
  cyl(stand, 0, 0.05, 0, 0.5, 0.58, 0.1, c.navy);
  cyl(stand, 0, 0.5, 0, 0.14, 0.18, 0.9, c.metal);
  line(scene, new T.Vector3(-0.5, 0.22, -1.45), new T.Vector3(-0.5, 0.22, -2.6), 0.045, c.dark);
  const dial = group(stand, 0, 0.95, 0);
  dial.rotation.x = 0.55;
  cyl(dial, 0, 0.1, 0, 0.79, 0.86, 0.2, c.navy);
  cyl(dial, 0, 0.235, 0, 0.72, 0.72, 0.06, c.cream);
  for (let i = 0; i <= h.limit + 3; i++) {
    const theta = (-0.72 + (i / (h.limit + 3)) * 1.44) * Math.PI;
    const g = group(dial, 0.58 * Math.sin(theta), 0.29, -0.58 * Math.cos(theta));
    g.rotation.y = -theta;
    box(g, 0, 0, 0, 0.035, 0.028, 0.1, i > h.limit ? c.red : c.tealDark);
  }
  const angleAt = (w: number) => (-0.72 + Math.min(1, w / (h.limit + 3)) * 1.44) * Math.PI;
  const ang = angleAt(resting),
    needle = clockHand(dial, ang, 0.52, 0.32, total > h.limit ? c.red : c.tealDark);
  cyl(dial, 0, 0.37, 0, 0.065, 0.065, 0.1, c.orange, 16);
  // The fixed limit: a red stop peg on the rim and its weight on a red-framed board.
  needle.name = 'live-needle';
  box(needle, 0, 0.04, -0.34, 0.24, 0.09, 0.16, total > h.limit ? c.red : c.tealDark);
  const stopAt = angleAt(h.limit);
  cyl(dial, 0.73 * Math.sin(stopAt), 0.4, -0.73 * Math.cos(stopAt), 0.07, 0.07, 0.34, c.red, 12).name = 'limit-stop';
  box(dial, 0, 0.18, -1.08, 1.64, 0.12, 0.78, c.red);
  kgLabel(dial, h.limit, 0, 0.26, -1.08);
  // A painted shelf mat, flush with the deck.
  const rack = group(scene, -0.5, 0, 1.25);
  box(rack, 0, 0.059, 0, 6.1, 0.15, 1.7, c.navy);
  rack.name = 'rack';
  let manifest: T.Group | undefined;
  if (b.direct && !b.complete) {
    manifest = group(scene, 0, 0.14, 3.4);
    box(manifest, 0, 0.07, 0, 6.2, 0.15, 2.5, c.navy);
    // The manifest rack overhangs the deck, so give it feet.
    for (const x of [-2.9, 2.9]) box(manifest, x, -0.07, 1.15, 0.25, 0.14, 0.2, c.dark);
  }
  const objects: T.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const included = b.plan[`p${i}`] === 1;
    const obj = included
      ? cargoPod(deck, i, slotX(i) + 0.5, -0.3, h.weights[i]!)
      : cargoPod(scene, i, slotX(i), shelfZ, h.weights[i]!);
    obj.position.y = included ? 0.085 : 0.11;
    objects.push(obj);
    if (!b.complete && !b.direct)
      actions.push({
        ...action(
          `mo02-pod-${i}`,
          `${included ? 'Unload' : 'Roll'} ${cargoNames[i]} ${h.weights[i]} kg`,
          () => b.edit({ [`p${i}`]: included ? 0 : 1 }, 'cargo scale'),
          obj,
          // One caption only; every pod stays tappable and listed under Actions.
          i === 0,
          false,
          included,
          // High above the antenna, with the leader ending at its dish, clear of the mass tag.
          2.4,
        ),
        pinLeaderHeight: 1.1,
      });
  }
  if (b.direct && !b.complete) {
    // Choose a complete manifest in one decision. The scale still reacts to
    // that load, but the cards do not give the calculated combined weight.
    for (let mask = 0; mask < 8; mask++) {
      const patch: Plan = { p0: 1 };
      const extras: string[] = [];
      for (let i = 1; i < 4; i++) {
        patch['p' + i] = Number(Boolean(mask & (1 << (i - 1))));
        if (patch['p' + i]) extras.push(cargoNames[i]!);
      }
      const chosen = Object.keys(patch).every((key) => b.plan[key] === patch[key]);
      const card = group(manifest!, (mask % 4 - 1.5) * 1.53, 0.22, (Math.floor(mask / 4) - .5) * 1.28);
      box(card, 0, 0, 0, 1.44, .12, 1.19, chosen ? c.teal : c.silver);
      plaque(card, extras.length ? extras.map(item => item === 'Tray' ? 'G' : item[0]).join(' ') : 'None', 0, .08, 0, 1.35, 235, .88);
      actions.push(action('mo02-manifest-' + mask, 'Manifest: antenna' + (extras.length ? ', ' + extras.join(', ') : ' only'), () => b.edit(patch, 'manifest combinations'), card, false, false, chosen));
    }
  }
  rocket(scene, 2.54, 0.11, -2.5, 0.62).p.name = 'rocket';
  // The cart has its own lane to the right of the dial and rocket.
  const cart = trolley(scene, 3.2, 1.05, c.orange);
  cart.name = 'cart';
  cart.position.y = 0.1625;
  cart.rotation.y = Math.PI / 2;
  const lock = group(cart, 0, 0.12, 0.4);
  lock.position.set(0.47, 0.37, 0);
  lock.name = 'brake-light';
  box(lock, 0, 0.04, 0, 0.14, 0.16, 0.2, total > h.limit ? c.red : c.teal);
  const install = comms(scene, -2.7, -2.85, b.complete && b.use === 1);
  install.scale.setScalar(0.7);
  install.position.y = 0.1115;
  install.name = 'garden-comms';
  if (b.complete) {
    // Below the comms, so the caption stays off the dial's limit board.
    actions.push({ ...action('mo02-install', 'Fit the garden kit', () => b.play(1), install, true), pinBelow: true });
    actions.push(action('mo02-spare', 'Fly spare kit later', () => b.play(2), cart, true));
  }
  // Fitted kit: the screen and the other pods are set out on the now-free shelf.
  if (b.complete && b.use === 1) install.position.set(slotX(0), 0.1115, shelfZ + 0.2);
  const delivered = group(scene, 0, 0, 0);
  const flights: { o: T.Group; from: T.Vector3; to: T.Vector3; mass: number }[] = [];
  if (b.complete && b.use === 1) {
    scene.updateMatrixWorld(true);
    for (let i = 0; i < objects.length; i++)
      if (b.plan[`p${i}`] === 1 && i !== 0) {
        const o = cargoPod(delivered, i, slotX(i), shelfZ, h.weights[i]!);
        o.position.y = 0.11;
        const from = delivered.worldToLocal(objects[i]!.getWorldPosition(new T.Vector3()));
        flights.push({ o, from, to: o.position.clone(), mass: h.weights[i]! });
        objects[i]!.visible = false;
      }
  }
  const spare = b.complete && b.use === 2;
  let loading: { o: T.Group; from: T.Vector3 } | undefined;
  // Set back on the cart so the skid and its tag are centred over the wheels.
  const seat = new T.Vector3(0.3, 0.31, 0);
  if (spare) {
    for (let i = 0; i < objects.length; i++)
      if (b.plan[`p${i}`] === 0) {
        const o = objects[i]!;
        cart.updateWorldMatrix(true, false);
        loading = { o, from: cart.worldToLocal(o.position.clone()) };
        o.name = 'spare';
        cart.add(o);
        o.position.copy(seat);
        // Keep the tag facing the player while the cart is turned.
        o.rotation.y = -Math.PI / 2;
        break;
      }
    cart.position.z = -1.2;
  }
  return {
    scene,
    actions,
    focus: b.direct ? [0,.42,7.35,8.5] : [0, 0, 7.6, 6.6],
    job: 'Take the best kit',
    message: b.complete
      ? b.use === 1
        ? 'The packed equipment is fitted beside the garden.'
        : b.use === 2
          ? 'The spare kit is going home on a free cargo run.'
          : 'Antenna and the best kit fit. Choose where they go.'
      : `Limit ${h.limit} kg including the ${h.weights[0]} kg antenna. Pack the most kit.${b.direct ? ` T tank ${h.weights[1]} kg, L lamp ${h.weights[2]} kg, G growing tray ${h.weights[3]} kg.` : ''}`,
    animate(t) {
      const p = ease(t / 1.8);
      if (b.complete && b.use === 1) {
        // One pod at a time: lift clear of the antenna, carry across, then set down.
        const progress = flights.map((_, k) => ease((t - k * 1.2) / 1.8));
        const w = flights.reduce((n, f, k) => n - f.mass * ease(progress[k]! / 0.2), total);
        deck.position.y = deckAt(w);
        needle.rotation.y = -angleAt(w);
        flights.forEach((f, k) => {
          const q = progress[k]!,
            carry = ease((q - 0.2) / 0.5);
          f.o.position.lerpVectors(f.from, f.to, carry);
          // Waiting pods ride the deck as it springs up.
          f.o.position.y += (deck.position.y - deckY) * (1 - carry) + Math.min(1, Math.sin(q * Math.PI) * 2.2) * 2.1;
        });
      }
      if (spare) {
        // Load the spare first, then roll.
        if (loading) {
          const q = ease(t / 0.7);
          loading.o.position.lerpVectors(loading.from, seat, q);
          loading.o.position.y += Math.sin(q * Math.PI) * 1.5;
          if (q === 1) loading.o.position.copy(seat);
        }
        cart.position.z = T.MathUtils.lerp(1.05, -1.2, ease((t - 0.7) / 1.8));
      }
      if (b.tested) {
        needle.rotation.y = -ang + Math.sin(t * 10) * 0.09 * Math.max(0, 1 - t);
        cart.position.z = 1.05 - Math.sin(p * Math.PI) * (total > h.limit ? 0.05 : 0.35);
      }
    },
  };
}

// A numbered relay hoop with a real seam. The start post never counts as a gap.
interface Relay {
  stations: number;
  start: number;
  target: number;
  direction: 1 | -1;
}
const relays: readonly (readonly Relay[])[] = [
  [
    { stations: 8, start: 7, target: 2, direction: 1 },
    { stations: 8, start: 2, target: 7, direction: -1 },
    { stations: 6, start: 5, target: 2, direction: 1 },
  ],
  [
    { stations: 10, start: 9, target: 4, direction: 1 },
    { stations: 9, start: 2, target: 7, direction: -1 },
    { stations: 10, start: 3, target: 9, direction: -1 },
  ],
  [
    { stations: 12, start: 10, target: 5, direction: 1 },
    { stations: 12, start: 3, target: 9, direction: -1 },
    { stations: 11, start: 8, target: 3, direction: 1 },
  ],
];
const relay = (r: number, l: number) => choose(r, l, relays);
function stationAt(h: Relay, n: number) {
  return ((((h.start - 1 + h.direction * n) % h.stations) + h.stations) % h.stations) + 1;
}
function relayCheck(p: Plan, r: number, l: number) {
  const h = relay(r, l),
    n = int(p.pulses, -1),
    valid = n >= 0 && n < h.stations,
    land = stationAt(h, n),
    ok = valid && land === h.target;
  return {
    ok,
    skills: { direction: ok },
    feedback: ok
      ? `Probe heard station ${h.target}. ${n} pulses crossed ${n} gaps.`
      : !valid
        ? `Use fewer than ${h.stations} pulses.`
        : `The probe stopped at station ${land}. It needs station ${h.target}. Count gaps from ${h.start}, ${h.direction > 0 ? 'clockwise' : 'anticlockwise'}.`,
  };
}
const orbitAngle = (station: number, count: number) => ((station - 1) * Math.PI * 2) / count;
function relayFrame(b: Bench): PlaceFrame {
  const h = relay(b.round, b.level),
    n = T.MathUtils.clamp(int(b.plan.pulses), 0, h.stations - 1),
    scene = labDeck(),
    actions: Action[] = [];
  scene.name = 'Moon relay hoop and probe';
  const cx = -0.65,
    cz = -0.25,
    r = 2.18;
  const hoop = group(scene, cx, 0.13, cz);
  cyl(hoop, 0, 0.07, 0, r + 0.35, r + 0.38, 0.14, c.navy, 60);
  cyl(hoop, 0, 0.145, 0, r + 0.2, r + 0.2, 0.06, 0x8998ac, 60);
  ring(hoop, 0, 0.2, 0, r, 0.05, c.cream);
  ring(hoop, 0, 0.19, 0, r - 0.16, 0.025, c.tealDark);
  for (let i = 1; i <= h.stations; i++) {
    const a = orbitAngle(i, h.stations),
      x = r * Math.sin(a),
      z = -r * Math.cos(a),
      g = group(hoop, x, 0.18, z);
    cyl(g, 0, 0.07, 0, 0.19, 0.22, 0.15, i === h.target ? c.gold : i === h.start ? c.orange : c.navy, 16);
    plate(g, i, 0, 0.17, 0, 0.24, i === h.target ? c.tealDark : c.dark);
    if (i === h.target) {
      cyl(g, 0, 0.34, 0, 0.034, 0.034, 0.38, c.gold, 10);
      ball(g, 0, 0.56, 0, 0.075, c.gold, 10);
    }
    const aa = orbitAngle(i + h.direction * 0.51, h.stations),
      arrow = group(hoop, (r - 0.36) * Math.sin(aa), 0.21, -(r - 0.36) * Math.cos(aa));
    arrow.rotation.y = -aa;
    box(arrow, 0, 0, 0, 0.24, 0.025, 0.05, c.blue);
    for (const side of [-1, 1])
      box(arrow, h.direction * 0.1, 0, side * 0.045, 0.125, 0.025, 0.04, c.blue).rotation.y =
        side * h.direction * 0.67;
  }
  const body = antenna(hoop, 0, 0, 0.76, b.complete),
    sat = probe(hoop, 0, 0, 0.48);
  const result = b.complete || b.tested;
  const activeStation =
    b.complete && b.use === 1
      ? ((h.target - 1 + b.plays) % h.stations) + 1
      : result
        ? stationAt(h, n)
        : h.start;
  function putStation(station: number) {
    const a = orbitAngle(station, h.stations);
    sat.position.set((r - 0.25) * Math.sin(a), 0.38, -(r - 0.25) * Math.cos(a));
    sat.rotation.y = -a;
    body.rotation.y = -a;
  }
  putStation(activeStation);
  if (result)
    for (let i = 1; i <= n; i++) {
      const a = orbitAngle(h.start + h.direction * (i - 0.75), h.stations),
        aa = orbitAngle(h.start + h.direction * (i - 0.25), h.stations);
      line(
        hoop,
        new T.Vector3(r * Math.sin(a), 0.27, -r * Math.cos(a)),
        new T.Vector3(r * Math.sin(aa), 0.27, -r * Math.cos(aa)),
        0.034,
        c.gold,
      );
    }
  const control = group(scene, 2.71, 0.13, 0.42);
  box(control, 0, 0.1, 0, 1.18, 0.2, 3.24, c.dark);
  box(control, 0, 0.225, 0, 1.04, 0.05, 3.1, c.silver);
  const rows = Math.ceil((h.stations - 1) / 2);
  for (let i = 0; i < h.stations - 1; i++) {
    const tab = group(control, ((i % 2) - 0.5) * 0.44, 0.28, (Math.floor(i / 2) - (rows - 1) / 2) * 0.43);
    box(tab, 0, 0.06, 0, 0.36, 0.13, 0.34, i < n ? c.teal : c.navy);
    if (i < n) box(tab, 0, 0.14, 0, 0.14, 0.04, 0.15, c.gold, c.gold);
    if (!b.complete && !b.direct)
      actions.push(
        action(
          `mo03-tab-${i + 1}`,
          i < n ? `Keep ${i + 1} pulse${i ? 's' : ''}` : `Set ${i + 1} pulse${i ? 's' : ''}`,
          () => b.edit({ pulses: i + 1 }, 'pulse tabs'),
          tab,
          false,
          false,
          i < n,
        ),
      );
  }
  if (!b.complete && b.direct) {
    // Key in the number of gaps after working out the wrapped station difference.
    control.visible = false;
    const keypad = group(scene, 2.7, 0.14, 0.4);
    box(keypad, 0, 0.09, 0, 1.9, .18, 3.1, c.dark);
    const rows = Math.ceil(h.stations / 3);
    for (let pulses = 0; pulses < h.stations; pulses++) {
      const key = group(keypad, (pulses % 3 - 1) * .58, .19, (Math.floor(pulses / 3) - (rows - 1) / 2) * .65);
      box(key, 0, .03, 0, .50, .13, .56, n === pulses ? c.teal : c.metal);
      plate(key, pulses, 0, .115, 0, .25, c.navy);
      actions.push(action('mo03-count-' + pulses, 'Enter ' + pulses + ' pulses', () => b.edit({ pulses }, 'wrapped station difference'), key, false, false, n === pulses));
    }
  } else if (!b.complete) {
    const add = knob(scene, 2.71, 2.52, true),
      remove = knob(scene, 1.38, 2.52, false);
    actions.push(
      action(
        'mo03-add',
        `Add pulse (${n})`,
        () => b.edit({ pulses: n + 1 }, 'pulse tabs'),
        add,
        true,
        n >= h.stations - 1,
      ),
    );
    actions.push(
      action(
        'mo03-remove',
        'Remove pulse',
        () => b.edit({ pulses: n - 1 }, 'pulse tabs'),
        remove,
        true,
        n === 0,
      ),
    );
  } else {
    actions.push(action('mo03-tune', 'Tune next station', () => b.play(1), hoop, true));
    actions.push(action('mo03-send', 'Send station picture', () => b.play(2), control, true));
  }
  const pulses = ripple(scene, cx, cz, c.teal);
  pulses.forEach((o) => (o.visible = b.complete && b.use === 2));
  return {
    scene,
    actions,
    focus: [0.3, 0.1, 7.4, 6.5],
    spaceSuit: true,
    job: 'Reply past station one',
    message: b.complete
      ? b.use === 1
        ? `Dish tuned to station ${activeStation}.`
        : b.use === 2
          ? `Station ${activeStation} picture sent to the launchpad.`
          : 'The probe heard its target. Tune the dish or send a picture.'
      : `From station ${h.start} to ${h.target}, ${h.direction > 0 ? 'clockwise' : 'anticlockwise'}. One pulse crosses one gap. ${b.direct ? `There are ${h.stations} stations. Enter the wrapped difference on the number pad. ` : ''}${n} pulse${n === 1 ? '' : 's'} set.`,
    animate(t) {
      if ((b.tested && !b.complete) || (b.complete && b.use === 0)) {
        putStation(h.start + h.direction * n * ease(t / Math.max(0.6, n * 0.32)));
      } else if (b.complete && b.use === 1) {
        putStation(T.MathUtils.lerp(activeStation - 1, activeStation, ease(t / 0.75)));
      } else if (b.complete && b.use === 2) {
        for (let i = 0; i < pulses.length; i++)
          pulses[i]!.scale.setScalar(0.8 + ((t * 0.7 + i / 3) % 1) * 1.2);
      }
    },
  };
}

export const launchMissions: Record<string, Brief> = {
  MO01: {
    title: 'Catch the handover',
    skill: 'time',
    initial: (r, l) => ({ departure: handover(r, l).opens - handover(r, l).flight }),
    check: handoverCheck,
    hint: (b) =>
      `Work back from ${time(handover(b.round, b.level).opens)}. Allow time for the checks and the flight.`,
    frame: handoverFrame,
  },
  MO02: {
    title: 'Take the best kit',
    skill: 'mass',
    initial: () => ({ p0: 0, p1: 0, p2: 0, p3: 0 }),
    check: cargoCheck,
    hint: () =>
      'Start with the compulsory antenna. Compare two light pods with one heavy pod, checking what room remains.',
    frame: cargoFrame,
  },
  MO03: {
    title: 'Reply past station one',
    skill: 'direction',
    initial: () => ({ pulses: 0 }),
    check: relayCheck,
    hint: () =>
      'Stand on the starting post. The first pulse takes the probe to the next post, and the numbers wrap round.',
    frame: relayFrame,
  },
};
