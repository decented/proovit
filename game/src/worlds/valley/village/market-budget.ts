import * as T from 'three';
import type { Bench, Brief, Plan } from '../bay/glasshouse/types';
import type { Action, PlaceFrame } from '../contract';
import {
  action,
  box,
  brass,
  centred,
  chair,
  choose,
  coin,
  cream,
  cylinder,
  darkWood,
  ease,
  gold,
  group,
  int,
  knob,
  linen,
  marketSquare,
  metres,
  navy,
  neighbour,
  plaque,
  plate,
  red,
  rod,
  sage,
  teal,
  wagon,
  wood,
  worktable,
} from './market-art';

interface Hire {
  purse: number;
  reserve: number;
  prices: readonly number[];
}
const hires: readonly (readonly Hire[])[] = [
  [
    { purse: 60, reserve: 10, prices: [30, 35, 20, 15] },
    { purse: 65, reserve: 15, prices: [25, 35, 20, 15] },
    { purse: 75, reserve: 20, prices: [35, 40, 20, 15] },
  ],
  [
    { purse: 90, reserve: 25, prices: [45, 50, 20, 15] },
    { purse: 100, reserve: 30, prices: [40, 50, 30, 20] },
    { purse: 85, reserve: 20, prices: [40, 45, 20, 25] },
  ],
  [
    { purse: 120, reserve: 30, prices: [65, 70, 25, 20] },
    { purse: 110, reserve: 25, prices: [60, 65, 25, 20] },
    { purse: 135, reserve: 40, prices: [65, 75, 30, 20] },
  ],
];
const hire = (r: number, l: number) => choose(r, l, hires);
function spending(p: Plan, h: Hire) {
  const tune = int(p.tune, -1),
    decor = int(p.decor, -1),
    selected = (tune === 0 || tune === 1) && (decor === 2 || decor === 3),
    total = (h.prices[tune] ?? 0) + (h.prices[decor] ?? 0),
    left = h.purse - total;
  return { tune, decor, selected, total, left };
}
function hireCheck(p: Plan, r: number, l: number) {
  const h = hire(r, l),
    s = spending(p, h),
    ok = s.selected && s.left >= h.reserve && (p.mode !== 1 || p.total === s.total);
  return {
    ok,
    skills: { sums: ok },
    feedback: ok
      ? `Hire costs ${s.total}p. The hall envelope has its ${h.reserve}p, with ${s.left - h.reserve}p spare.`
      : !s.selected
        ? 'Hire one tune and one decoration.'
        : s.left < h.reserve
          ? `Hire costs ${s.total}p. Only ${s.left}p is left for the hall; swap an item.`
          : `Add the two prices again. The hire costs ${s.total}p.`,
  };
}
function prop(p: T.Group, x: number, z: number, i: number) {
  const g = group(p, x, 0.14, z);
  if (i === 0) {
    cylinder(g, red, 0, 0.38, 0, 0.35, 0.59, 0.35, 20);
    for (const y of [0.09, 0.68]) cylinder(g, brass, 0, y, 0, 0.37, 0.075, 0.37, 20);
    cylinder(g, cream, 0, 0.735, 0, 0.33, 0.05, 0.33, 20);
    for (const s of [-1, 1])
      rod(g, darkWood, new T.Vector3(s * 0.16, 0.76, -0.18), new T.Vector3(s * 0.31, 0.86, 0.36), 0.03);
  } else if (i === 1) {
    const flute = group(g, 0, 0.3, 0);
    cylinder(flute, cream, 0, 0, 0, 0.085, 0.85).rotation.z = Math.PI / 2;
    for (let j = 0; j < 5; j++) cylinder(flute, navy, (j - 2) * 0.13, 0.083, 0, 0.032, 0.025);
  } else if (i === 2) {
    cylinder(g, brass, 0, 0.12, 0, 0.24, 0.19, 0.24, 12);
    for (const x of [-0.17, 0.17])
      for (const z of [-0.17, 0.17]) box(g, darkWood, x, 0.43, z, 0.065, 0.6, 0.065);
    box(g, gold, 0, 0.43, 0, 0.34, 0.5, 0.32);
    box(g, navy, 0, 0.76, 0, 0.51, 0.13, 0.51);
    cylinder(g, brass, 0, 0.87, 0, 0.075, 0.14);
  } else {
    for (const s of [-1, 1]) cylinder(g, darkWood, s * 0.4, 0.43, 0, 0.055, 0.86);
    rod(g, navy, new T.Vector3(-0.4, 0.78, 0), new T.Vector3(0.4, 0.78, 0), 0.02);
    for (let j = 0; j < 4; j++) box(g, j % 2 ? teal : gold, centred(j, 4, 0.18), 0.61, 0, 0.13, 0.28, 0.035);
  }
  return g;
}
function hireFrame(b: Bench): PlaceFrame {
  const h = hire(b.round, b.level),
    s = spending(b.plan, h),
    scene = marketSquare('Village bandstand hire'),
    actions: Action[] = [],
    stage = worktable(scene, 0, -1.47, 4.0, 1.95, 0.36, wood);
  const musician = neighbour(scene, 821, -2.11, -2.25, 0.94);
  musician.root.rotation.y = 0.5;
  const attendant = neighbour(scene, 89, 2.72, -2.17, 0.88);
  attendant.root.rotation.y = -0.45;
  const names = ['Drum', 'Flute', 'Lantern', 'Ribbons'],
    objects: T.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const picked = i === s.tune || i === s.decor,
      x = picked ? (i < 2 ? -1.05 : 1.05) : centred(i, 4, 1.48),
      z = picked ? -1.45 : 1.02;
    const g = prop(scene, x, z, i);
    objects.push(g);
    if (picked) g.position.y = 0.61;
    plaque(g, `${names[i]} ${h.prices[i]}p`, 0, 0.27, 0.58, 1.25);
    if (!b.complete)
      actions.push(
        action(
          `VI04-item-${i}`,
          `${names[i]} ${h.prices[i]}p`,
          g,
          () =>
            b.edit(
              i < 2 ? { tune: i, mode: b.direct ? 1 : 0 } : { decor: i, mode: b.direct ? 1 : 0 },
              b.direct ? 'direct item code' : 'hire tag',
            ),
          true,
          false,
          picked,
        ),
      );
  }
  const purse = worktable(scene, -2.47, 2.45, 1.57, 0.92, 0.29, teal),
    envelope = group(scene, 2.39, 0.18, 2.45);
  box(envelope, darkWood, 0, 0.07, 0, 1.55, 0.14, 0.8);
  box(envelope, linen, 0, 0.17, 0, 1.33, 0.075, 0.66);
  box(envelope, wood, 0, 0.22, -0.13, 1.15, 0.035, 0.23);
  plaque(envelope, `Hall ${h.reserve}p`, 0, 0.255, 0, 1.2);
  const visible = b.tested || b.complete ? Math.max(0, s.left) : h.purse;
  function purseCoins(amount: number, parent: T.Group, max: number) {
    let value = amount,
      index = 0;
    for (const n of [50, 20, 10, 5, 2, 1])
      while (value >= n && index < max) {
        coin(parent, centred(index % 4, 4, 0.28), 0.4, centred(Math.floor(index / 4), 2, 0.27), n);
        value -= n;
        index++;
      }
  }
  purseCoins(visible, purse, 8);
  if (b.tested || b.complete) purseCoins(Math.min(h.reserve, Math.max(0, s.left)), envelope, 4);
  if (b.direct && !b.complete)
    for (const delta of [-5, 5]) {
      const g = knob(scene, delta * 0.15, 2.71, delta > 0);
      actions.push(
        action(
          delta > 0 ? 'VI04-total-more' : 'VI04-total-less',
          `${delta > 0 ? '+' : '−'}5p total (${int(b.plan.total)}p)`,
          g,
          () => b.edit({ total: int(b.plan.total) + delta, mode: 1 }, 'direct pence'),
          true,
          int(b.plan.total) + delta < 0 || int(b.plan.total) + delta > h.purse + 20,
        ),
      );
    }
  if (b.complete) {
    actions.push(action('VI04-conduct', 'Conduct your hired tune', objects[s.tune]!, () => b.play(1), true));
    actions.push(action('VI04-decor', 'Remount your decorations', objects[s.decor]!, () => b.play(2), true));
    if (b.use === 2) objects[s.decor]!.position.x = 2.25;
  }
  return {
    scene,
    actions,
    focus: [0, 0, 7.9, 6.5],
    job: 'Hire the band',
    message: b.complete
      ? b.use === 1
        ? 'Your musician plays the chosen tune.'
        : b.use === 2
          ? 'The decoration is mounted beside the stall.'
          : 'Your band and hall money fit the purse.'
      : `${h.purse}p purse. Leave at least ${h.reserve}p for the hall. Choose one tune and one decoration.${b.direct ? ' Enter hire total.' : ''}`,
    animate(t) {
      musician.gesture(t, b.complete && b.use === 1 ? 'cheer' : 'idle');
      attendant.gesture(t, b.tested ? 'point' : b.complete ? 'wave' : 'idle');
      if (b.complete && b.use === 1) {
        objects[s.tune]!.rotation.y = Math.sin(t * 3.5) * 0.09;
      }
      if (b.complete && b.use === 2)
        objects[s.decor]!.position.x = T.MathUtils.lerp(1.05, 2.25, ease(t / 1.4));
    },
  };
}

interface Tea {
  price: number;
  paid: number;
}
const teas: readonly (readonly Tea[])[] = [
  [
    { price: 35, paid: 50 },
    { price: 25, paid: 40 },
    { price: 18, paid: 30 },
  ],
  [
    { price: 45, paid: 70 },
    { price: 35, paid: 80 },
    { price: 42, paid: 75 },
  ],
  [
    { price: 68, paid: 100 },
    { price: 57, paid: 100 },
    { price: 35, paid: 100 },
  ],
];
const tea = (r: number, l: number) => choose(r, l, teas);
const denominations = [1, 2, 5, 10, 20, 50] as const,
  stock = [8, 5, 4, 4, 3, 2] as const;
function physical(p: Plan) {
  return denominations.reduce((n, d, i) => n + d * Math.max(0, int(p[`c${i}`])), 0);
}
function distribute(amount: number) {
  let remaining = amount;
  const coins = Array(denominations.length).fill(0) as number[];
  for (let i = denominations.length - 1; i >= 0; i--) {
    const d = denominations[i]!,
      n = Math.min(stock[i]!, Math.floor(remaining / d));
    coins[i] = n;
    remaining -= n * d;
  }
  return { coins, possible: remaining === 0 };
}
function teaCheck(p: Plan, r: number, l: number) {
  const h = tea(r, l),
    value = p.mode === 1 ? int(p.amount) : physical(p),
    valid =
      p.mode === 1
        ? distribute(value).possible
        : denominations.every((_, i) => int(p[`c${i}`]) >= 0 && int(p[`c${i}`]) <= stock[i]!),
    ok = valid && value === h.paid - h.price;
  return {
    ok,
    skills: { sums: ok },
    feedback: ok
      ? `${h.price}p plus ${value}p returns to ${h.paid}p. The change is right.`
      : !valid
        ? 'Use coins available in the till.'
        : `The return strip reaches ${h.price + value}p. ${h.price + value > h.paid ? 'It runs past' : 'It stops short of'} the visitor’s ${h.paid}p.`,
  };
}
function teapot(p: T.Object3D, x: number, y: number, z: number) {
  const g = group(p, x, y, z),
    m = new T.Mesh(
      new T.SphereGeometry(0.29, 16, 12),
      new T.MeshStandardMaterial({ color: '#8eb9a9', roughness: 0.75 }),
    );
  m.scale.set(1, 0.75, 0.89);
  m.position.y = 0.26;
  g.add(m);
  cylinder(g, cream, 0, 0.48, 0, 0.21, 0.09, 0.25, 16);
  cylinder(g, brass, 0, 0.56, 0, 0.07, 0.08);
  rod(g, teal, new T.Vector3(0.22, 0.29, 0), new T.Vector3(0.43, 0.44, 0), 0.075);
  const handle = new T.Mesh(
    new T.TorusGeometry(0.21, 0.04, 8, 20),
    new T.MeshStandardMaterial({ color: teal }),
  );
  handle.position.set(-0.28, 0.28, 0);
  g.add(handle);
  return g;
}
function teaLabel(p: T.Object3D, name: string, x: number, y: number, z: number, width: number) {
  const sign = group(p, x, y, z);
  sign.scale.z = 1.65;
  plaque(sign, name, 0, 0, 0, width);
}
function teaFrame(b: Bench): PlaceFrame {
  const h = tea(b.round, b.level),
    value = b.plan.mode === 1 ? int(b.plan.amount) : physical(b.plan),
    coins =
      b.plan.mode === 1
        ? distribute(value).coins
        : denominations.map((_, i) => Math.max(0, int(b.plan[`c${i}`]))),
    scene = marketSquare('Tea stall till and return strip'),
    actions: Action[] = [];
  const visitor = neighbour(scene, 72, -3.18, -3.14, 0.96);
  visitor.root.rotation.y = 0.62;
  const seller = neighbour(scene, 74, 3.18, -3.14, 0.91);
  seller.root.rotation.y = -0.6;
  worktable(scene, 0, -0.69, 6.72, 1.94, 0.59, teal);
  worktable(scene, -2.56, -2.30, 1.68, 1.22, 0.59, wood);
  worktable(scene, 2.56, -2.30, 1.68, 1.22, 0.59, wood);
  teapot(scene, -2.56, 0.76, -2.52);
  teaLabel(scene, `${h.price}p pot`, -2.56, 0.76, -1.89, 1.58);
  const paid = group(scene, 2.56, 0.76, -2.46);
  box(paid, wood, 0, 0.04, 0, 1.10, 0.08, 0.82);
  coin(paid, 0, 0.1, -0.15, h.paid).scale.setScalar(1.38);
  teaLabel(paid, `${h.paid}p paid`, 0, 0.12, 0.5, 1.58);
  // One open compartment per denomination, with room for both the coin
  // and a large painted value. The whole compartment is a tap target.
  const stockRack = group(scene, 0, 0.76, -0.69);
  box(stockRack, darkWood, 0, 0.03, 0, 6.38, 0.1, 1.66);
  for (let i = 0; i < denominations.length; i++) {
    const d = denominations[i]!,
      g = group(stockRack, centred(i, 6, 1.04), 0.11, 0);
    box(g, linen, 0, 0.04, 0, 0.96, 0.08, 1.51);
    coin(g, 0, 0.1, -0.32, d).scale.setScalar(1.62);
    teaLabel(g, `${d}p`, 0, 0.12, 0.42, 0.94);
    if (!b.complete && !b.direct)
      actions.push(
        action(
          `VI05-coin-${d}`,
          `Return a ${d}p coin`,
          g,
          () => b.edit({ [`c${i}`]: coins[i]! + 1, mode: 0, amount: value + d }, 'coin slot'),
          false,
          coins[i]! >= stock[i]!,
        ),
      );
  }
  const strip = group(scene, 0, 0.14, 1.18);
  box(strip, navy, 0, 0.1, 0, 6.53, 0.2, 1.15);
  box(strip, cream, 0, 0.23, 0, 6.33, 0.08, 1.03);
  const max = h.paid - h.price + Math.max(10, Math.floor((h.paid - h.price) / 3)),
    u = 5.3 / max,
    start = -2.65;
  const end = start + (h.paid - h.price) * u;
  box(strip, teal, end, 0.31, 0, 0.04, 0.1, 0.68);
  teaLabel(strip, `${h.paid}p`, end, 0.37, -0.55, 1.0);
  teaLabel(strip, `${h.price}p`, start, 0.37, -0.55, 1.0);
  teaLabel(strip, `Change ${value}p`, 0, 0.32, 0.72, 1.8);
  let current = 0;
  const returned: T.Group[] = [];
  for (let i = denominations.length - 1; i >= 0; i--)
    for (let j = 0; j < coins[i]!; j++) {
      const d = denominations[i]!,
        x = start + Math.min(5.2, (current + d * 0.5) * u),
        g = coin(strip, x, 0.31, ((j % 2) - 0.5) * 0.26, d);
      g.scale.setScalar(1.23);
      returned.push(g);
      box(
        strip,
        current + d > h.paid - h.price ? red : teal,
        start + Math.min(max, current + d / 2) * u,
        0.28,
        0.25,
        Math.min(d * u * 0.95, 0.9),
        0.028,
        0.055,
      );
      current += d;
      if (!b.complete && !b.direct)
        actions.push(
          action(`VI05-back-${d}-${j}`, `Put back ${d}p`, g, () =>
            b.edit({ [`c${i}`]: coins[i]! - 1, mode: 0, amount: value - d }, 'return coin'),
          ),
        );
    }
  if (b.direct && !b.complete)
    for (const delta of [-5, -1, 1, 5]) {
      const g = knob(
        scene,
        centred(delta === -5 ? 0 : delta === -1 ? 1 : delta === 1 ? 2 : 3, 4, 1.4),
        2.83,
        delta > 0,
      );
      teaLabel(g, `${delta > 0 ? '+' : '−'}${Math.abs(delta)}p`, 0, 0.13, 0.52, 1.05);
      actions.push(
        action(
          `VI05-amount-${delta > 0 ? 'plus' : 'minus'}-${Math.abs(delta)}`,
          `${delta > 0 ? '+' : '−'}${Math.abs(delta)}p (${value}p)`,
          g,
          () => {
            const next = value + delta,
              dist = distribute(next);
            const p: Plan = { amount: next, mode: 1 };
            dist.coins.forEach((n, i) => (p[`c${i}`] = n));
            b.edit(p, 'direct change');
          },
          false,
          value + delta < 0 || value + delta > h.paid,
        ),
      );
    }
  const serve = group(scene, 2.7, 0.13, 2.52);
  teapot(serve, 0, 0.17, 0);
  for (const side of [-1, 1]) cylinder(serve, cream, side * 0.38, 0.14, 0, 0.13, 0.25, 0.1, 14);
  if (b.complete) {
    actions.push(action('VI05-serve', 'Serve tea at a table', serve, () => b.play(1), true));
    actions.push(
      action('VI05-restock', 'Restock till with new denominations', stockRack, () => b.play(2), true),
    );
    if (b.use === 2)
      for (let i = 1; i <= 4; i++) {
        coin(stockRack, centred(i, 6, 1.04), 0.34, -0.32, denominations[i]!).scale.setScalar(1.62);
      }
  }
  return {
    scene,
    actions,
    focus: [0, 0.0, 7.95, 6.85],
    // Each coin remains pickable on the till. The short row is sized for
    // fingers so that labels for six adjacent slots never cover one another.
    tools: actions.filter((a) => /^VI05-(coin|amount)-/.test(a.id)).map((a) => ({
      ...a,
      label: a.id.includes('-coin-') ? `${a.id.slice(10)}p` : a.label.split(' ')[0]!,
    })),
    job: 'Make change at the tea stall',
    message: b.complete
      ? b.use === 1
        ? 'Tea is on its way to the tables.'
        : 'The till is open for the next visitor.'
      : `A ${h.price}p pot is paid for with ${h.paid}p. Give the change. ${b.direct ? 'Choose the return amount.' : 'Tap a coin. The strip holds '+value+'p.'}`,
    animate(t) {
      visitor.gesture(t, b.complete ? 'cheer' : b.tested ? 'point' : 'idle');
      seller.gesture(t, b.complete ? 'wave' : 'idle');
      if (b.complete && b.use === 1) serve.position.x = T.MathUtils.lerp(2.7, -2.7, ease(t / 1.8));
    },
  };
}

interface Seats {
  guests: number;
  size: number;
  bundle: number;
  single: number;
  budget: number;
}
const seats: readonly (readonly Seats[])[] = [
  [
    { guests: 9, size: 4, bundle: 16, single: 6, budget: 40 },
    { guests: 7, size: 4, bundle: 16, single: 6, budget: 34 },
    { guests: 6, size: 3, bundle: 13, single: 5, budget: 28 },
  ],
  [
    { guests: 11, size: 5, bundle: 20, single: 6, budget: 47 },
    { guests: 10, size: 4, bundle: 17, single: 6, budget: 46 },
    { guests: 13, size: 5, bundle: 22, single: 7, budget: 66 },
  ],
  [
    { guests: 15, size: 6, bundle: 25, single: 7, budget: 75 },
    { guests: 13, size: 4, bundle: 18, single: 7, budget: 65 },
    { guests: 18, size: 6, bundle: 26, single: 8, budget: 82 },
  ],
];
const seatProblem = (r: number, l: number) => choose(r, l, seats);
function seatResult(p: Plan, h: Seats) {
  const bundles = Math.max(0, int(p.bundles)),
    singles = Math.max(0, int(p.singles)),
    chairs = bundles * h.size + singles,
    cost = bundles * h.bundle + singles * h.single,
    groups = chairs >= h.guests,
    sums = cost <= h.budget;
  return { bundles, singles, chairs, cost, groups, sums, ok: groups && sums };
}
function seatCheck(p: Plan, r: number, l: number) {
  const h = seatProblem(r, l),
    s = seatResult(p, h);
  return {
    ok: s.ok,
    skills: { groups: s.groups, sums: s.sums },
    feedback: s.ok
      ? `${s.chairs} seats for ${h.guests} visitors, costing ${s.cost}p. ${h.budget - s.cost}p spare.`
      : !s.groups
        ? `${h.guests - s.chairs} visitors have no seat yet.`
        : `There are enough seats, but ${s.cost}p is ${s.cost - h.budget}p over the purse.`,
  };
}
function seatingFrame(b: Bench): PlaceFrame {
  const h = seatProblem(b.round, b.level),
    s = seatResult(b.plan, h),
    scene = marketSquare('Village folding chair hire and puppet stage'),
    actions: Action[] = [],
    chairs: T.Group[] = [],
    count = Math.min(s.chairs, 24);
  const stage = worktable(scene, 0, -2.34, 3.52, 1.26, 0.52, wood);
  for (const side of [-1, 1]) {
    box(stage, darkWood, side * 1.53, 0.89, 0, 0.12, 1.7, 0.14);
    box(stage, red, side * 1.13, 0.99, 0.0, 0.78, 1.06, 0.07);
  }
  box(stage, navy, 0, 1.78, 0, 3.25, 0.16, 0.22);
  plaque(stage, 'Puppet show', 0, 1.92, 0.08, 2.1);
  const cols = 6,
    rows = Math.ceil(Math.max(h.guests, count) / cols),
    spacing = 0.79;
  for (let i = 0; i < Math.max(h.guests, count); i++) {
    const x = centred(i % cols, cols, spacing),
      z = -0.82 + Math.floor(i / cols) * 0.76;
    if (i < count) {
      const g = chair(scene, x, z, i < s.bundles * h.size ? teal : wood, Math.PI);
      g.scale.setScalar(0.82);
      chairs.push(g);
    } else if (i < h.guests) {
      box(scene, red, x, 0.12, z, 0.46, 0.04, 0.46);
      box(scene, cream, x, 0.146, z, 0.36, 0.028, 0.06).rotation.y = Math.PI / 4;
    }
  }
  const bundle = group(scene, -2.73, 0.13, 2.37);
  box(bundle, darkWood, 0, 0.12, 0, 1.23, 0.24, 0.93);
  for (let i = 0; i < h.size; i++) {
    const g = chair(bundle, centred(i % 3, 3, 0.21), -0.17 + Math.floor(i / 3) * 0.19, teal, 0);
    g.scale.setScalar(0.52);
  }
  for (const side of [-1, 1]) box(bundle, brass, side * 0.37, 0.58, 0, 0.06, 0.08, 0.82);
  plaque(bundle, `${h.size} seats · ${h.bundle}p`, 0, 0.28, 0.63, 1.55);
  const single = chair(scene, 2.68, 2.35, wood, 0);
  plaque(single, `${h.single}p each`, 0, 0.12, 0.6, 1.23);
  if (!b.complete) {
    actions.push(
      action(
        'VI06-bundle',
        'Hire one bundle',
        bundle,
        () => b.edit({ bundles: s.bundles + 1 }, b.direct ? 'direct bundle count' : 'chair bundle'),
        true,
        s.bundles >= 7,
      ),
    );
    actions.push(
      action(
        'VI06-single',
        'Hire one single chair',
        single,
        () => b.edit({ singles: s.singles + 1 }, b.direct ? 'direct single count' : 'loose chair'),
        true,
        s.singles >= 24,
      ),
    );
    for (const [key, x] of [
      ['bundles', -1.43],
      ['singles', 1.42],
    ] as const) {
      const g = knob(scene, x, 2.7, false);
      actions.push(
        action(
          `VI06-return-${key}`,
          `Return ${key === 'bundles' ? 'a bundle' : 'one chair'}`,
          g,
          () => b.edit({ [key]: s[key] - 1 }, 'return chair'),
          true,
          s[key] <= 0,
        ),
      );
    }
  }
  const guests = [
    neighbour(scene, 41, -3.17, -0.6, 0.85),
    neighbour(scene, 92, 3.15, -0.6, 0.86),
    neighbour(scene, 36, -3.08, 1.3, 0.76),
  ];
  guests[0]!.root.rotation.y = 0.75;
  guests[1]!.root.rotation.y = -0.75;
  if (b.direct && !b.complete) {
    // Keep the chosen seating total fixed while exchanging individual seats
    // for whole bundles. This lets the child work from a division of the total.
    const order = group(scene, 0, 0.13, 2.23);
    box(order, darkWood, 0, 0.11, 0, 3.22, 0.22, 1.38);
    box(order, linen, 0, 0.23, 0, 3.1, 0.04, 1.28);
    for (const [row, total] of [[0, s.chairs], [1, s.bundles * h.size]] as const) {
      const z = (row - 0.5) * 0.66;
      plaque(order, row === 0 ? `Seats: ${total}` : `Bundle seats: ${total}`, 0, 0.27, z, 1.65);
      for (const delta of [-1, 1]) {
        const step = knob(order, delta * 1.2, z, delta > 0);
        step.scale.setScalar(0.74);
        const bundles = s.bundles + delta;
        const next = row === 0 ? s.singles + delta : s.chairs - bundles * h.size;
        actions.push(action(
          `VI06-${row === 0 ? 'total-seats' : 'bundle-seats'}-${delta > 0 ? 'more' : 'less'}`,
          row === 0 ? `Change the total to ${s.chairs + delta} seats`
            : `Exchange seats to put ${bundles * h.size} into bundles, keeping ${s.chairs} total`,
          step,
          () => b.edit(row === 0 ? { singles: next } : { bundles, singles: next }, 'seat total partition'),
          false,
          next < 0 || next > 24 || (row === 0 ? s.chairs + delta > 24 : bundles < 0 || bundles > 7),
        ));
      }
    }
  }
  const receipt = group(scene, 0, 0.13, b.direct && !b.complete ? 3.36 : 2.79);
  box(receipt, linen, 0, 0.11, 0, 1.64, 0.04, 1.01);
  plaque(receipt, `Budget ${h.budget}p`, 0, 0.16, -0.3, 1.5);
  if (b.tested || b.complete) plaque(receipt, `Hire ${s.cost}p`, 0, 0.16, 0.14, 1.5);
  if (b.complete) {
    actions.push(action('VI06-puppets', 'Seat visitors for the puppet show', stage, () => b.play(1), true));
    actions.push(action('VI06-stories', 'Make a story circle', receipt, () => b.play(2), true));
    if (b.use === 2)
      chairs.forEach((g, i) => {
        const a = (i * 2 * Math.PI) / chairs.length;
        g.position.set(2.15 * Math.sin(a), 0.1, -0.25 + 1.8 * Math.cos(a));
        g.rotation.y = a + Math.PI;
      });
  }
  return {
    scene,
    actions,
    focus: [0, 0.0, 8.0, 6.65],
    job: 'Rent enough seats',
    message: b.complete
      ? b.use === 2
        ? 'Your seats make a circle for stories.'
        : 'The visitors have seats at the puppet show.'
      : `Seat ${h.guests} visitors for at most ${h.budget}p. Bundle of ${h.size}: ${h.bundle}p. Single chair: ${h.single}p.${b.direct ? ' Set the total seats, then exchange loose seats for whole bundles on the order form.' : ''}`,
    animate(t) {
      guests.forEach((g, i) => {
        g.gesture(t, b.complete ? (i === 0 ? 'wave' : 'cheer') : b.tested ? 'point' : 'idle');
      });
      if (b.complete && b.use === 2)
        chairs.forEach((g, i) => {
          const a = (i * 2 * Math.PI) / chairs.length,
            p = ease((t - i * 0.035) / 1.4);
          g.position.set(
            T.MathUtils.lerp(centred(i % cols, cols, spacing), 2.15 * Math.sin(a), p),
            0.1,
            T.MathUtils.lerp(-0.82 + Math.floor(i / cols) * 0.76, -0.25 + 1.8 * Math.cos(a), p),
          );
          g.rotation.y = Math.PI + a * p;
        });
    },
  };
}

export const budgetMarket: Record<string, Brief> = {
  VI04: {
    title: 'Hire the band',
    skill: 'sums',
    initial: () => ({ tune: -1, decor: -1, total: 0, mode: 0 }),
    check: hireCheck,
    hint: () =>
      'Keep the hall’s share aside first. Compare the prices of one tune and one decoration with the money left.',
    frame: hireFrame,
  },
  VI05: {
    title: 'Make change at the tea stall',
    skill: 'sums',
    initial: () => ({ amount: 0, mode: 0, ...Object.fromEntries(denominations.map((_, i) => [`c${i}`, 0])) }),
    check: teaCheck,
    hint: () => 'Count on from the pot’s price to the visitor’s payment. The gap is the change.',
    frame: teaFrame,
  },
  VI06: {
    title: 'Rent enough seats',
    skill: 'groups',
    initial: () => ({ bundles: 0, singles: 0 }),
    check: seatCheck,
    hint: () =>
      'Count the places in the bundles first. Add enough singles, then check both the seats and the price.',
    frame: seatingFrame,
  },
};
