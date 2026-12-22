import * as T from 'three';
import type { Bench, Brief, Plan } from '../bay/glasshouse/types';
import type { Action, PlaceFrame } from '../contract';
import {
  action,
  animal,
  bowl,
  box,
  brass,
  carrot,
  centred,
  choose,
  cream,
  cylinder,
  darkWood,
  ease,
  enamel,
  farmScene,
  grain,
  group,
  int,
  knob,
  metres,
  navy,
  plaque,
  red,
  rod,
  teal,
  tray,
  wagon,
  wheat,
  wood,
} from './care-art';

interface Rations {
  animals: number;
  ration: number;
}
const rations: readonly (readonly Rations[])[] = [
  [
    { animals: 2, ration: 4 },
    { animals: 3, ration: 2 },
    { animals: 2, ration: 3 },
  ],
  [
    { animals: 3, ration: 4 },
    { animals: 4, ration: 3 },
    { animals: 3, ration: 5 },
  ],
  [
    { animals: 4, ration: 5 },
    { animals: 3, ration: 6 },
    { animals: 4, ration: 4 },
  ],
];
const rationProblem = (r: number, l: number) => choose(r, l, rations);
function rationCheck(p: Plan, r: number, l: number) {
  const h = rationProblem(r, l),
    ration = int(p.ration),
    bowls = int(p.bowls),
    total = ration * bowls,
    groups = ration === h.ration && bowls === h.animals,
    ok = groups && (p.mode !== 1 || int(p.total) === total);
  return {
    ok,
    skills: { groups: ok },
    feedback: ok
      ? `${bowls} bowls of ${ration} scoops each: ${total} scoops. Every goat has breakfast.`
      : !groups
        ? `You set ${bowls} bowls of ${ration} scoops. There are ${h.animals} goats needing ${h.ration} each. Match the bowls to the goats.`
        : `The cart holds ${total} scoops. Check the total.`,
  };
}
function rationFrame(b: Bench): PlaceFrame {
  const h = rationProblem(b.round, b.level),
    ration = Math.max(0, int(b.plan.ration)),
    bowls = Math.max(0, int(b.plan.bowls)),
    scene = farmScene('Breakfast cart and visiting goats'),
    actions: Action[] = [],
    goats = [] as ReturnType<typeof animal>[],
    bowlGroups: T.Group[] = [],
    gap = Math.min(1.6, 5.6 / h.animals);
  for (let i = 0; i < h.animals; i++) {
    const x = centred(i, h.animals, gap),
      g = animal(scene, 'goat', i, x, -2.05, 0.86);
    goats.push(g);
    g.root.rotation.y = 0;
    plaque(scene, `Goat ${i + 1}`, x, 0.14, -0.91, 0.82);
  }
  const cart = group(scene, 0, 0.12, 0.66);
  box(cart, navy, 0, 0.18, 0, 6.42, 0.26, 1.26);
  box(cart, wood, 0, 0.36, 0, 6.36, 0.16, 1.38);
  for (const x of [-2.65, 2.65])
    for (const z of [-0.65, 0.65]) {
      cylinder(cart, navy, x, 0.16, z, 0.24, 0.14).rotation.x = Math.PI / 2;
      cylinder(cart, brass, x, 0.16, z * 1.12, 0.1, 0.06).rotation.x = Math.PI / 2;
    }
  const visible = b.tested || b.complete ? bowls : bowls;
  for (let i = 0; i < Math.min(visible, 6); i++) {
    const x = centred(
        i,
        Math.max(1, visible),
        visible === h.animals ? gap : Math.min(1.0, 5.6 / Math.max(1, visible)),
      ),
      g = bowl(cart, x, 0.46, 0, enamel, 0.34);
    bowlGroups.push(g);
    for (let j = 0; j < Math.min(ration, 8); j++)
      grain(g, ((j % 3) - 1) * 0.13, 0.257, (Math.floor(j / 3) - 1) * 0.13, 0.067);
  }
  const feedWheel = group(scene, -2.69, 0.13, 2.43);
  cylinder(feedWheel, navy, 0, 0.1, 0, 0.51, 0.2);
  cylinder(feedWheel, teal, 0, 0.28, 0, 0.44, 0.16);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    box(feedWheel, brass, 0.2 * Math.cos(a), 0.38, 0.2 * Math.sin(a), 0.11, 0.1, 0.11);
  }
  metres(feedWheel, ration, 0, 0.4, 0, 0.29, cream);
  plaque(feedWheel, 'Scoops per bowl', 0, 0.18, 0.65, 1.48);
  const divider = group(scene, 0, 0.13, 2.4);
  box(divider, wood, 0, 0.11, 0, 1.42, 0.24, 0.75);
  for (let i = 0; i < 6; i++)
    box(divider, i < bowls ? teal : navy, centred(i, 6, 0.19), 0.27, 0, 0.14, 0.12, 0.53);
  plaque(divider, 'Bowl stop', 0, 0.27, 0.48, 1.22);
  if (!b.complete) {
    for (const [key, x, max] of [
      ['ration', -2.69, 8],
      ['bowls', 0, 6],
    ] as const)
      for (const delta of [-1, 1]) {
        const obj = knob(scene, x + delta * 0.66, 3.11, delta > 0);
        const n = int(b.plan[key]) + delta;
        actions.push(
          action(
            `FA01-${key}-${delta > 0 ? 'more' : 'less'}`,
            `${delta > 0 ? '+' : '−'}1 ${key === 'ration' ? 'scoop' : 'bowl'} (${int(b.plan[key])})`,
            obj,
            () =>
              b.edit(
                { [key]: n, mode: b.direct ? 1 : 0 },
                b.direct ? 'direct quantity' : key === 'ration' ? 'ration wheel' : 'bowl stop',
              ),
            true,
            n < 0 || n > max,
          ),
        );
      }
    if (b.direct)
      for (const delta of [-1, 1]) {
        const obj = knob(scene, 2.54 + delta * 0.65, 2.6, delta > 0);
        const next = int(b.plan.total) + delta;
        actions.push(
          action(
            delta > 0 ? 'FA01-total-more' : 'FA01-total-less',
            `${delta > 0 ? '+' : '−'}1 total scoop (${int(b.plan.total)})`,
            obj,
            () => b.edit({ total: next, mode: 1 }, 'direct total'),
            true,
            next < 0 || next > 48,
          ),
        );
      }
  } else {
    actions.push(action('FA01-cart', 'Run the cart along the fence', cart, () => b.play(1), true));
    actions.push(action('FA01-extra', 'Fit another bowl for tomorrow', divider, () => b.play(2), true));
    if (b.use === 2) {
      const extra = bowl(cart, 2.7, 0.46, 0, '#c5a575', 0.33);
      for (let j = 0; j < ration; j++)
        grain(extra, ((j % 3) - 1) * 0.13, 0.26, (Math.floor(j / 3) - 1) * 0.13, 0.067);
    }
  }
  const testing = b.tested || b.complete;
  if (testing && b.use !== 2) cart.position.z = -1.12;
  return {
    scene,
    actions,
    focus: [0, 0.0, 8.0, 6.55],
    job: 'Set the cart wheel',
    message: b.complete
      ? b.use === 1
        ? 'The feed cart rolls along the fence.'
        : b.use === 2
          ? 'An extra bowl is ready for another round.'
          : 'Breakfast fits. Take the cart out or fit another bowl.'
      : `${h.animals} goats need ${h.ration} scoops each. Set the ration wheel and number of bowls.${b.direct ? ' Enter the total scoops too.' : ''}`,
    animate(t) {
      if (testing && b.use !== 2) cart.position.z = T.MathUtils.lerp(0.66, -1.12, ease(t / 1.2));
      goats.forEach((g, i) => g.pose(t, testing && t > 1.2 && i < bowls && ration > 0 ? 'eat' : 'idle'));
      if (b.complete && b.use === 1 && t > 1.2)
        cart.position.x = Math.sin(ease((t - 1.2) / 2.2) * Math.PI) * 0.2;
      if (testing && !b.complete)
        bowlGroups.forEach((g, i) => {
          g.position.y = 0.46 + Math.sin(ease((t - i * 0.07) / 0.8) * Math.PI) * 0.1;
        });
    },
  };
}

interface Baskets {
  counts: readonly number[];
}
const baskets: readonly (readonly Baskets[])[] = [
  [{ counts: [6, 2, 1] }, { counts: [4, 1, 1] }, { counts: [2, 5, 2] }],
  [{ counts: [8, 3, 1] }, { counts: [2, 9, 4] }, { counts: [7, 1, 4] }],
  [{ counts: [9, 2, 7] }, { counts: [11, 5, 5] }, { counts: [6, 1, 8] }],
];
const basketProblem = (r: number, l: number) => choose(r, l, baskets);
function basketsCheck(p: Plan, r: number, l: number) {
  const h = basketProblem(r, l),
    counts = h.counts.map((_, i) => int(p[`b${i}`], -1)),
    total = h.counts.reduce((a, v) => a + v, 0),
    kept = counts.reduce((a, v) => a + v, 0) === total && counts.every((n) => n >= 0),
    ok = kept && counts.every((n) => n === total / counts.length);
  return {
    ok,
    skills: { sharing: ok },
    feedback: ok
      ? `${counts[0]} carrot pieces each, all ${total} conserved.`
      : !kept
        ? `Keep all ${total} original pieces. The total has changed.`
        : `The baskets have ${counts.join(', ')} pieces. Move a piece from a larger pile to a smaller pile.`,
  };
}
function basketFrame(b: Bench): PlaceFrame {
  const h = basketProblem(b.round, b.level),
    counts = h.counts.map((_, i) => Math.max(0, int(b.plan[`b${i}`]))),
    total = h.counts.reduce((a, v) => a + v, 0),
    held = int(b.plan.held, -1),
    scene = farmScene('Rabbit carrot baskets'),
    actions: Action[] = [],
    rabbits: ReturnType<typeof animal>[] = [],
    bins: T.Group[] = [],
    lids: T.Group[] = [];
  for (let i = 0; i < h.counts.length; i++) {
    const x = centred(i, h.counts.length, 2.04),
      rabbit = animal(scene, 'rabbit', i, x, -1.92, 1.2);
    rabbits.push(rabbit);
    const bin = tray(scene, x, 0.0, 1.76, 1.64, i === held ? '#d5bc7d' : wood);
    bins.push(bin);
    for (let j = 0; j < counts[i]!; j++)
      carrot(
        bin,
        centred(j % 3, 3, 0.33),
        0.27,
        centred(Math.floor(j / 3), Math.max(1, Math.ceil(counts[i]! / 3)), 0.37),
      );
    const lid = group(scene, x, 0.13, 0.81);
    box(lid, wood, 0, 0.08, 0, 1.65, 0.12, 0.66);
    box(lid, darkWood, 0, 0.18, 0, 0.35, 0.11, 0.1);
    lid.visible = b.complete && b.use === 2;
    lids.push(lid);
    plaque(scene, `Rabbit ${i + 1}`, x, 0.19, 1.05, 1.3);
    if (!b.complete && !b.direct) {
      actions.push(
        action(
          `FA02-basket-${i}`,
          held >= 0 && held !== i
            ? `Move a piece to basket ${i + 1}`
            : held === i
              ? 'Cancel the held piece'
              : `Pick a piece from basket ${i + 1}`,
          bin,
          () => {
            if (held < 0) {
              if (counts[i]! > 0) b.edit({ held: i }, 'pick carrot piece');
            } else if (held === i) b.edit({ held: -1 }, 'cancel transfer');
            else if (counts[held]! > 0)
              b.edit(
                { held: -1, [`b${held}`]: counts[held]! - 1, [`b${i}`]: counts[i]! + 1 },
                'move carrot piece',
              );
          },
          true,
          held < 0 && counts[i] === 0,
          held === i,
        ),
      );
    }
    if (b.direct && !b.complete)
      for (const delta of [-1, 1]) {
        const g = knob(scene, x + delta * 0.55, 2.27, delta > 0);
        const n = counts[i]! + delta;
        actions.push(
          action(
            `FA02-${i}-${delta > 0 ? 'more' : 'less'}`,
            `${delta > 0 ? '+' : '−'}1 in basket ${i + 1} (${counts[i]})`,
            g,
            () => b.edit({ [`b${i}`]: n, held: -1 }, 'direct basket count'),
            true,
            n < 0 || n > total,
          ),
        );
      }
  }
  if (b.complete) {
    actions.push(action('FA02-tunnel', 'Set out baskets along the tunnel', bins[0]!, () => b.play(1), true));
    actions.push(action('FA02-hide', 'Hide baskets under lifting lids', bins[1]!, () => b.play(2), true));
    if (b.use === 1) {
      for (let i = 0; i < bins.length; i++) bins[i]!.position.z = i % 2 ? 0.22 : -0.37;
    }
    if (b.use === 2)
      lids.forEach((g, i) => {
        g.position.z = -0.02;
        g.position.y = 0.48;
        g.rotation.x = -0.2;
      });
  }
  if (b.tested || b.complete) rabbits.forEach((g, i) => (g.root.position.z = bins[i]!.position.z - 1.16));
  return {
    scene,
    actions,
    focus: [0, 0, 7.6, 6.2],
    job: 'Rescue the mixed-up baskets',
    message: b.complete
      ? b.use === 1
        ? 'The rabbit tunnel has equal carrot baskets.'
        : b.use === 2
          ? 'The rabbits lift their lids to find breakfast.'
          : 'All rabbits have the same share. Race to the tunnel or play hide-and-find.'
      : `Keep all ${total} carrot pieces and make ${h.counts.length} equal baskets. ${b.direct ? 'Set the finishing quantities.' : held >= 0 ? `Piece held from basket ${held + 1}. Tap a different basket.` : 'Pick from a basket, then place in another.'}`,
    animate(t) {
      if (b.complete && b.use === 1)
        bins.forEach(
          (g, i) => (g.position.z = T.MathUtils.lerp(0, i % 2 ? 0.22 : -0.37, ease((t - i * 0.07) / 1.0))),
        );
      rabbits.forEach((g, i) => {
        const feeding = b.tested || b.complete;
        if (feeding) g.root.position.z = T.MathUtils.lerp(-1.92, bins[i]!.position.z - 1.16, ease(t / 1.1));
        g.pose(t, feeding ? (t < 1.1 ? 'walk' : 'eat') : 'idle', 0.76);
      });
      if (b.complete && b.use === 2)
        lids.forEach((g, i) => (g.rotation.x = -0.2 - Math.sin(ease((t - i * 0.18) / 1.0) * Math.PI) * 0.72));
    },
  };
}

interface Weight {
  target: number;
  bags: readonly number[];
}
const weights: readonly (readonly Weight[])[] = [
  [
    { target: 500, bags: [150, 250, 300] },
    { target: 400, bags: [100, 250, 200] },
    { target: 350, bags: [100, 150, 250] },
  ],
  [
    { target: 750, bags: [250, 400, 450] },
    { target: 650, bags: [200, 300, 450] },
    { target: 850, bags: [350, 450, 500] },
  ],
  [
    { target: 1000, bags: [250, 600, 500] },
    { target: 900, bags: [350, 550, 650] },
    { target: 1100, bags: [300, 750, 450] },
  ],
];
const weightProblem = (r: number, l: number) => choose(r, l, weights);
function measured(p: Plan, h: Weight) {
  return h.bags.reduce((n, v, i) => n + (p[`b${i}`] === 1 ? v : 0), 0);
}
function minimum(h: Weight) {
  let best = Infinity;
  for (let b = 0; b < 8; b++) {
    const total = h.bags.reduce((n, v, i) => n + ((b >> i) & 1 ? v : 0), 0);
    if (total >= h.target) best = Math.min(best, total);
  }
  return best;
}
function weightCheck(p: Plan, r: number, l: number) {
  const h = weightProblem(r, l),
    total = measured(p, h),
    best = minimum(h),
    spare = int(p.spare),
    ok = total === best && spare === total - h.target;
  return {
    ok,
    skills: { mass: ok },
    feedback: ok
      ? `${total} g meets the target with the smallest spare, ${spare} g. Seal the reserve tin.`
      : total < h.target
        ? `${total} g is ${h.target - total} g short of the hopper line.`
        : total > best
          ? `${total - h.target} g left over. Find a bag combination leaving less.`
          : `The hopper needs ${h.target} g. Mark the remaining ${total - h.target} g for the tin.`,
  };
}
function weightLabel(p: T.Object3D, name: string, x: number, y: number, z: number, width: number) {
  const sign = group(p, x, y, z);
  sign.scale.z = 1.65;
  // Short tags have room to paint the digits across the whole face.
  plaque(sign, name, 0, 0, 0, width, name.length <= 6 ? 222 : 388);
}
function bag(p: T.Object3D, x: number, y: number, z: number, mass: number) {
  const g = group(p, x, y, z),
    s = new T.Mesh(
      new T.DodecahedronGeometry(0.44, 1),
      new T.MeshStandardMaterial({ color: '#dbbd86', roughness: 0.92 }),
    );
  s.scale.set(0.8, 0.75 + mass / 1200, 0.72);
  s.position.y = 0.38;
  g.add(s);
  cylinder(g, darkWood, 0, 0.81, 0, 0.12, 0.08);
  box(g, darkWood, 0, 0.025, 0.18, 1.12, 0.07, 1.48);
  box(g, wood, 0, 0.071, 0.18, 1.06, 0.04, 1.42);
  weightLabel(g, `${mass} g`, 0, 0.11, 0.64, 1.15);
  return g;
}
function weightFrame(b: Bench): PlaceFrame {
  const h = weightProblem(b.round, b.level),
    total = measured(b.plan, h),
    spare = int(b.plan.spare),
    scene = farmScene('Feed mixer spring scale and bags'),
    actions: Action[] = [],
    scale = group(scene, -0.54, 0.13, -0.66);
  box(scale, navy, 0, 0.14, 0, 3.8, 0.28, 2.05);
  const y = 0.54 - Math.min(0.2, (total / (h.target * 1.5)) * 0.2),
    pan = group(scale, 0, y, 0);
  box(pan, enamel, 0, 0, 0, 3.69, 0.16, 1.91);
  for (const sx of [-1, 1])
    for (let j = 0; j < 4; j++) cylinder(scale, brass, sx * 1.65, 0.29 + j * 0.045, 0.86, 0.1, 0.035);
  let packed = 0;
  for (let i = 0; i < h.bags.length; i++) {
    const chosen = b.plan[`b${i}`] === 1,
      g = chosen
        ? bag(pan, (packed++ - 1) * 1.18, 0.12, 0, h.bags[i]!)
        : bag(scene, centred(i, 3, 1.5), 0.13, 1.37, h.bags[i]!);
    if (!b.complete)
      actions.push(
        action(
          `FA03-bag-${i}`,
          `${chosen ? 'Remove' : 'Weigh'} ${h.bags[i]} g bag`,
          g,
          () => b.edit({ [`b${i}`]: chosen ? 0 : 1 }, b.direct ? 'direct bag labels' : 'sealed weight'),
          false,
          false,
          chosen,
        ),
      );
  }
  // The raised register stays visible behind the bags, even when the pan fills.
  box(scale, navy, 0, 0.43, -1.19, 1.94, 0.86, 0.35);
  box(scale, navy, 0, 0.05, -1.19, 2.1, 0.12, 0.78);
  weightLabel(scale, `Weighed ${total} g`, 0, 0.9, -1.19, 2.06);
  const dial = group(scene, 2.57, 0.13, -0.85);
  cylinder(dial, navy, 0, 0.12, 0, 0.83, 0.25, 0.87, 40);
  cylinder(dial, cream, 0, 0.28, 0, 0.75, 0.075, 0.75, 40);
  const max = h.bags.reduce((n, v) => n + v, 0);
  for (let i = 0; i <= 10; i++) {
    let a = (-0.65 + (1.3 * i) / 10) * Math.PI;
    const g = group(dial, 0.63 * Math.sin(a), 0.33, -0.63 * Math.cos(a));
    g.rotation.y = -a;
    box(g, navy, 0, 0, 0, 0.028, 0.025, 0.1);
  }
  const targetAngle = (-0.65 + (1.3 * h.target) / max) * Math.PI,
    mark = group(dial, 0.62 * Math.sin(targetAngle), 0.34, -0.62 * Math.cos(targetAngle));
  mark.rotation.y = -targetAngle;
  box(mark, red, 0, 0, 0, 0.06, 0.06, 0.16);
  const ang = (-0.65 + (1.3 * total) / max) * Math.PI,
    needle = group(dial, 0, 0.38, 0);
  needle.rotation.y = -ang;
  box(needle, teal, 0, 0, -0.3, 0.08, 0.05, 0.63);
  weightLabel(dial, `Target ${h.target} g`, 0, 0.21, 1.05, 1.58);
  const tin = group(scene, -2.65, 0.13, 2.92);
  cylinder(tin, enamel, 0, 0.33, 0, 0.36, 0.65, 0.34, 20);
  cylinder(tin, cream, 0, 0.69, 0, 0.39, 0.075, 0.39, 20);
  weightLabel(tin, `Spare ${spare} g`, 0, 0.75, 0.39, 1.48);
  if (!b.complete)
    for (const delta of [-50, 50]) {
      const g = knob(scene, delta < 0 ? -1.08 : 0.3, 2.95, delta > 0);
      const next = spare + delta;
      weightLabel(g, `${delta > 0 ? '+' : '−'}50 g`, 0, 0.13, 0.58, 1.14);
      actions.push(
        action(
          delta > 0 ? 'FA03-spare-more' : 'FA03-spare-less',
          `${delta > 0 ? '+' : '−'}50 g spare (${spare} g)`,
          g,
          () => b.edit({ spare: next }, b.direct ? 'direct spare mass' : 'reserve tin'),
          false,
          next < 0 || next > max,
        ),
      );
    }
  const mixer = group(scene, 2.8, 0.12, 2.18);
  cylinder(mixer, teal, 0, 0.46, 0, 0.45, 0.75, 0.32, 18);
  cylinder(mixer, cream, 0, 0.86, 0, 0.49, 0.12, 0.49, 18);
  const agitator = group(mixer, 0, 0.95, 0);
  box(agitator, brass, 0, 0.13, 0, 0.68, 0.12, 0.11);
  box(mixer, navy, 0, 0.29, 0.33, 0.36, 0.15, 0.13);
  if (b.complete) {
    actions.push(action('FA03-seal', 'Seal the reserve tin', tin, () => b.play(1), true));
    actions.push(action('FA03-mixer', 'Run the mixer to fill a feeder', mixer, () => b.play(2), true));
    if (b.use === 1) box(tin, red, 0, 0.746, 0, 0.38, 0.03, 0.38);
    if (b.use === 2) {
      const feeder = bowl(scene, 1.82, 0.13, 2.12, wood, 0.33);
      for (let i = 0; i < 6; i++)
        grain(feeder, centred(i % 3, 3, 0.12), 0.27, centred(Math.floor(i / 3), 2, 0.15));
    }
  }
  return {
    scene,
    actions,
    focus: [0, 0.55, 7.15, 7.8],
    job: 'Choose a bag for the hopper',
    tools:
      b.direct && !b.complete
        ? h.bags.map((weight, i) => ({
            id: 'FA03-omit-' + i,
            label: 'All except ' + weight + ' g',
            instant: true,
            run: () => b.edit({ b0: +(i !== 0), b1: +(i !== 1), b2: +(i !== 2) }, 'mass by subtraction'),
          }))
        : [],
    message: b.complete
      ? b.use === 1
        ? 'The measured spare feed has a sealed tin.'
        : 'The mixer sends feed to the bowl.'
      : `Hopper needs ${h.target} g. ${b.direct ? 'All bags weigh ' + h.bags.reduce((a, v) => a + v, 0) + ' g. Leave one out or choose bags.' : 'Tap a bag to weigh it.'} Minimise leftovers. Tin: ${spare} g.`,
    animate(t) {
      if (b.tested) needle.rotation.y = -ang + Math.sin(t * 10) * 0.07 * Math.max(0, 1 - t);
      if (b.complete && b.use === 2) agitator.rotation.y = t * 2.4;
    },
  };
}
export const feedCare: Record<string, Brief> = {
  FA01: {
    title: 'Set the cart wheel',
    skill: 'groups',
    initial: () => ({ ration: 0, bowls: 0, total: 0, mode: 0 }),
    check: rationCheck,
    hint: () => 'Each named goat needs its own bowl. Count the scoops in one bowl, then how many bowls.',
    frame: rationFrame,
  },
  FA02: {
    title: 'Rescue the mixed-up baskets',
    skill: 'sharing',
    initial: (r, l) => ({
      held: -1,
      ...Object.fromEntries(basketProblem(r, l).counts.map((n, i) => [`b${i}`, n])),
    }),
    check: basketsCheck,
    hint: () => 'Move a piece from the longest pile to the shortest. Keep the original total.',
    frame: basketFrame,
  },
  FA03: {
    title: 'Choose a bag for the hopper',
    skill: 'mass',
    initial: () => ({ b0: 0, b1: 0, b2: 0, spare: 0 }),
    check: weightCheck,
    hint: () => 'Try combinations just above the target line. Subtract the hopper’s need to find the spare.',
    frame: weightFrame,
  },
};
