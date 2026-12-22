import * as T from 'three';
import type { Bench, Brief, Plan } from '../bay/glasshouse/types';
import type { Action, PlaceFrame } from '../contract';
import {
  action,
  animal,
  box,
  bowl,
  brass,
  centred,
  choose,
  copper,
  cream,
  cylinder,
  darkWood,
  ease,
  enamel,
  farmScene,
  glass,
  group,
  int,
  jug,
  knob,
  leaf,
  metres,
  navy,
  plaque,
  red,
  rod,
  seedPot,
  soil,
  teal,
  tray,
  water,
  wood,
} from './care-art';

interface Rain {
  capacity: number;
  start: number;
  rain: number;
}
const showers: readonly (readonly Rain[])[] = [
  [
    { capacity: 10, start: 7, rain: 5 },
    { capacity: 9, start: 6, rain: 4 },
    { capacity: 10, start: 8, rain: 6 },
  ],
  [
    { capacity: 12, start: 9, rain: 7 },
    { capacity: 15, start: 10, rain: 8 },
    { capacity: 11, start: 8, rain: 5 },
  ],
  [
    { capacity: 18, start: 14, rain: 9 },
    { capacity: 20, start: 13, rain: 11 },
    { capacity: 16, start: 12, rain: 10 },
  ],
];
const rainProblem = (r: number, l: number) => choose(r, l, showers);
function rainCheck(p: Plan, r: number, l: number) {
  const h = rainProblem(r, l),
    draw = int(p.draw),
    required = Math.max(0, h.start + h.rain - h.capacity),
    end = h.start - draw + h.rain,
    ok = draw === required;
  return {
    ok,
    skills: { capacity: ok },
    feedback: ok
      ? `Draw ${draw} L. Rain fills the butt to ${h.capacity} L without spilling.`
      : draw < required
        ? `${end - h.capacity} L spills into the catch dish. Make a little more room.`
        : `There is ${h.capacity - end} L of unused space. Draw off only as much as needed.`,
  };
}
function butt(parent: T.Group, x: number, z: number, capacity: number, volume: number) {
  const root = group(parent, x, 0.12, z),
    height = 2.0,
    width = 1.72;
  box(root, darkWood, 0, 0.1, 0, width + 0.25, 0.2, 1.4);
  for (const sx of [-1, 1]) box(root, teal, sx * (width / 2 + 0.04), 1.21, 0, 0.12, 2.1, 1.27);
  box(root, enamel, 0, 1.24, -0.62, width, 2.12, 0.1);
  box(root, navy, 0, 2.27, 0, width + 0.17, 0.13, 1.4);
  glass(root, 0, 1.26, 0.63, width, 2.1, 0.06);
  const liquid = box(
    root,
    water,
    0,
    0.23 + (height * volume) / capacity / 2,
    0,
    width - 0.11,
    (height * volume) / capacity,
    1.12,
  );
  liquid.material.transparent = true;
  liquid.material.opacity = 0.76;
  for (let i = 0; i <= capacity; i++) {
    const y = 0.23 + (i * height) / capacity;
    box(root, cream, 0.76, y, 0.7, i % 5 === 0 ? 0.22 : 0.1, 0.025, 0.035);
    if (i === 0 || i === capacity || i % 5 === 0) {
      const mark = group(root, 0.98, y, 0.66);
      mark.rotation.x = Math.PI / 2;
      metres(mark, i, 0, 0.022, 0, 0.16, navy);
    }
  }
  rod(root, brass, new T.Vector3(0.95, 0.3, 0), new T.Vector3(1.15, 0.3, 0), 0.06);
  cylinder(root, brass, 1.14, 0.24, 0, 0.07, 0.12);
  return {
    root,
    liquid,
    set(value: number) {
      const h = height * Math.max(0.002, value / capacity);
      liquid.scale.y = h / Math.max(0.002, (height * volume) / capacity);
      liquid.position.y = 0.23 + h / 2;
    },
  };
}
function rainFrame(b: Bench): PlaceFrame {
  const h = rainProblem(b.round, b.level),
    draw = T.MathUtils.clamp(int(b.plan.draw), 0, h.start),
    scene = farmScene('Rainwater butt and garden pots'),
    actions: Action[] = [];
  const tested = b.tested || b.complete,
    ending = Math.min(h.capacity, h.start - draw + h.rain),
    stored = tested ? ending : h.start - draw;
  const tank = butt(scene, -1.22, -0.93, h.capacity, stored);
  const roof = group(scene, -1.22, 0, -2.67);
  for (const x of [-1.2, 1.2]) box(roof, darkWood, x, 1.79, 0, 0.17, 3.58, 0.16);
  const tiles = box(roof, red, 0, 3.33, 0, 2.74, 0.16, 1.45);
  tiles.rotation.x = 0.14;
  for (let i = 0; i < 8; i++)
    box(roof, i % 2 ? '#b77c5c' : '#a66a52', centred(i, 8, 0.31), 3.46, 0, 0.28, 0.07, 1.4).rotation.x = 0.14;
  rod(roof, enamel, new T.Vector3(1.27, 3.15, 0.52), new T.Vector3(1.27, 2.32, 0.55), 0.095);
  const shower = group(scene, 0, 0.12, 1.98);
  box(shower, wood, 0, 0.12, 0, 1.15, 0.25, 0.75);
  rod(shower, brass, new T.Vector3(-0.35, 0.3, 0), new T.Vector3(0.31, 0.58, 0), 0.07);
  cylinder(shower, red, 0.33, 0.6, 0, 0.14, 0.13);
  plaque(shower, `${h.rain} L rain`, 0, 0.28, 0.47, 1.24);
  const drawn = jug(scene, -2.65, 2.26, draw > 0);
  plaque(drawn, `${draw} L saved`, 0, 0.08, 0.49, 1.22);
  const catchDish = bowl(scene, 0.55, 0.13, -0.68, wood, 0.45),
    overflow = Math.max(0, h.start - draw + h.rain - h.capacity);
  const spill = box(catchDish, water, 0, 0.252, 0, 0.63, 0.035 + overflow * 0.03, 0.63);
  spill.visible = tested && overflow > 0;
  const pots: T.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const g = seedPot(scene, centred(i, 3, 0.58) + 2.34, -0.25, 0.1, '#edce65');
    pots.push(g);
  }
  const drain = group(scene, 2.53, 0.13, 2.08);
  box(drain, darkWood, 0, 0.055, 0, 2.05, 0.11, 0.72);
  box(drain, water, 0, 0.13, 0, 1.91, 0.055, 0.52);
  const leafBoat = group(drain, -0.68, 0.22, 0);
  const l = new T.Mesh(new T.SphereGeometry(0.2, 10, 7), new T.MeshStandardMaterial({ color: leaf }));
  l.scale.set(1, 0.1, 0.55);
  leafBoat.add(l);
  leafBoat.visible = b.complete && b.use === 2;
  if (!b.complete) {
    actions.push(
      action(
        'FA04-draw',
        'Draw one litre into the jug',
        drawn,
        () => b.edit({ draw: draw + 1 }, b.direct ? 'direct litres' : 'one litre jug'),
        true,
        draw >= h.start,
      ),
    );
    const g = knob(scene, -1.62, 2.29, false);
    actions.push(
      action(
        'FA04-return',
        'Return one litre to the butt',
        g,
        () => b.edit({ draw: draw - 1 }, b.direct ? 'direct litres' : 'return jug'),
        true,
        draw <= 0,
      ),
    );
  } else {
    actions.push(action('FA04-water', 'Water the garden pots', pots[1]!, () => b.play(1), true));
    actions.push(action('FA04-boat', 'Float a leaf down the drain', drain, () => b.play(2), true));
    if (b.use === 2) leafBoat.position.x = 0.68;
  }
  const falling = rod(
    scene,
    water,
    new T.Vector3(-0.03, 2.79, -2.01),
    new T.Vector3(-0.03, 2.35, -1.3),
    0.055,
  )!;
  falling.visible = tested && !b.complete;
  return {
    scene,
    actions,
    focus: [0, 0.15, 7.8, 6.7],
    job: 'Catch the next shower',
    tools:
      b.direct && !b.complete
        ? [-2, -1, 1, 2].map((delta) => ({
            id: 'FA04-level-' + delta,
            label: (delta > 0 ? '+' : '−') + Math.abs(delta) + ' L in tank',
            instant: true,
            disabled: draw < delta || draw - delta > h.start,
            run: () => b.edit({ draw: draw - delta }, 'target tank level'),
          }))
        : [],
    message: b.complete
      ? b.use === 1
        ? 'Saved water goes to the thirsty pots.'
        : b.use === 2
          ? 'The leaf boat follows the drain.'
          : 'No rainwater spills. Use the saved water or explore the drain.'
      : `${h.start} L in a ${h.capacity} L butt; ${h.rain} L of rain coming. ${b.direct ? 'Keep as much as fits before rain. Tank now ' + (h.start - draw) + ' L.' : 'Draw the least water to prevent a spill.'}`,
    animate(t) {
      if (tested) {
        const p = ease(t / 1.6);
        tank.set(T.MathUtils.lerp(h.start - draw, ending, p));
        falling.visible = !b.complete && p < 0.99;
        spill.visible = overflow > 0 && p > 0.68;
      }
      if (b.complete && b.use === 1) {
        drawn.position.x = T.MathUtils.lerp(-2.65, 2.34, ease(t / 1.6));
        drawn.rotation.z = Math.sin(ease((t - 1.2) / 1.0) * Math.PI) * 0.66;
      }
      if (b.complete && b.use === 2) leafBoat.position.x = T.MathUtils.lerp(-0.68, 0.68, ease(t / 1.5));
    },
  };
}

interface Slope {
  inlet: number;
  outlet: number;
  length: number;
}
const slopes: readonly (readonly Slope[])[] = [
  [
    { inlet: 80, outlet: 60, length: 4 },
    { inlet: 70, outlet: 50, length: 4 },
    { inlet: 90, outlet: 60, length: 4 },
  ],
  [
    { inlet: 100, outlet: 60, length: 6 },
    { inlet: 95, outlet: 65, length: 4 },
    { inlet: 110, outlet: 50, length: 6 },
  ],
  [
    { inlet: 125, outlet: 75, length: 8 },
    { inlet: 140, outlet: 80, length: 8 },
    { inlet: 115, outlet: 45, length: 6 },
  ],
];
const slopeProblem = (r: number, l: number) => choose(r, l, slopes);
function slopeCheck(p: Plan, r: number, l: number) {
  const h = slopeProblem(r, l),
    height = int(p.height, h.inlet),
    a = h.inlet - height,
    b = height - h.outlet,
    ok = a === b && a > 0;
  return {
    ok,
    skills: { length: ok },
    feedback: ok
      ? `Both sections drop ${a} cm. The water can run evenly to the bed.`
      : a <= 0
        ? 'The first section does not slope down. Water pools near the inlet.'
        : b <= 0
          ? 'The second section does not slope down. Water stops at the middle support.'
          : `Water runs, but the drops are ${a} cm and ${b} cm. Try the same drop on both sides.`,
  };
}
function gutter(parent: T.Group, a: T.Vector3, b: T.Vector3) {
  const g = group(parent),
    distance = a.distanceTo(b),
    middle = a.clone().lerp(b, 0.5);
  g.position.copy(middle);
  g.quaternion.setFromUnitVectors(new T.Vector3(1, 0, 0), b.clone().sub(a).normalize());
  box(g, navy, 0, 0, 0, distance, 0.095, 0.51);
  for (const side of [-1, 1]) box(g, enamel, 0, 0.12, side * 0.23, distance, 0.25, 0.075);
  return g;
}
function slopeFrame(b: Bench): PlaceFrame {
  const h = slopeProblem(b.round, b.level),
    height = int(b.plan.height, h.inlet),
    scene = farmScene('Hinged gutter and round bed'),
    actions: Action[] = [];
  const x0 = -2.85,
    x1 = 0,
    x2 = 2.85,
    y = (cm: number) => 0.19 + cm * 0.014,
    z = -0.62;
  const p0 = new T.Vector3(x0, y(h.inlet), z),
    p1 = new T.Vector3(x1, y(height), z),
    p2 = new T.Vector3(x2, y(h.outlet), z);
  gutter(scene, p0, p1);
  gutter(scene, p1, p2);
  for (const [x, cm] of [
    [x0, h.inlet],
    [x1, height],
    [x2, h.outlet],
  ] as const) {
    cylinder(scene, darkWood, x, y(cm) / 2, z, 0.085, y(cm));
    cylinder(scene, brass, x, y(cm) - 0.08, z, 0.13, 0.12);
    box(scene, wood, x, 0.12, z, 0.62, 0.19, 0.61);
    plaque(scene, `${cm} cm`, x, 0.23, z + 0.75, 1.13);
  }
  const ruler = group(scene, -0.76, 0.13, 1.52);
  box(ruler, wood, 0, 0.11, 0, 1.27, 0.24, 1.08);
  const low = Math.max(0, Math.min(h.outlet - 10, h.inlet - 20)),
    high = h.inlet + 10,
    steps = (high - low) / 5;
  for (let i = 0; i <= steps; i++) {
    const cm = low + i * 5,
      x = centred(i, steps + 1, Math.min(0.55, 5.7 / (steps + 1))),
      g = group(scene, x, 0.13, 1.66);
    box(g, cm === height ? teal : navy, 0, 0.1, 0, Math.min(0.48, 5.4 / (steps + 1)), 0.19, 0.67);
    metres(g, cm, 0, 0.21, 0, 0.17, cream);
    if (!b.complete && !b.direct)
      actions.push(
        action(
          `FA05-height-${cm}`,
          `Set support to ${cm} cm`,
          g,
          () => b.edit({ height: cm }, 'support tick'),
          false,
          false,
          cm === height,
        ),
      );
  }
  if (!b.complete)
    for (const delta of [-5, 5]) {
      const g = knob(scene, delta * 0.31, 2.62, delta > 0);
      const next = height + delta;
      actions.push(
        action(
          delta > 0 ? 'FA05-more' : 'FA05-less',
          `${delta > 0 ? '+' : '−'}5 cm (${height} cm)`,
          g,
          () => b.edit({ height: next }, b.direct ? 'direct centimetres' : 'support slider'),
          true,
          next < low || next > high,
        ),
      );
    }
  const round = group(scene, 3.18, 0.1, -0.52);
  cylinder(round, wood, 0, 0.17, 0, 0.76, 0.33, 0.66, 24);
  cylinder(round, soil, 0, 0.35, 0, 0.68, 0.1, 0.68, 24);
  for (let i = 0; i < 5; i++)
    seedPot(
      round,
      0.4 * Math.cos((i * Math.PI * 2) / 5),
      0.4 * Math.sin((i * Math.PI * 2) / 5),
      0.07,
      '#e4ca60',
    ).scale.setScalar(0.65);
  const wheel = group(scene, 2.75, 0.17, 2.23);
  const rotor = group(wheel, 0, 0.63, 0);
  cylinder(rotor, wood, 0, 0, 0, 0.44, 0.17, 0.44, 20).rotation.x = Math.PI / 2;
  for (let i = 0; i < 6; i++) {
    const g = group(rotor);
    g.rotation.z = (i * Math.PI) / 3;
    box(g, cream, 0, 0.42, 0, 0.12, 0.29, 0.3);
  }
  const duckBath = bowl(scene, -2.62, 0.14, 2.2, enamel, 0.55);
  box(duckBath, water, 0, 0.252, 0, 0.82, 0.045, 0.75);
  const duck = animal(scene, 'duck', 0, -2.62, 2.26, 0.76);
  duck.root.visible = b.complete && b.use === 2;
  if (b.complete) {
    actions.push(action('FA05-wheel', 'Turn a waterwheel', wheel, () => b.play(1), true));
    actions.push(action('FA05-duck', 'Fill the duck bath', duckBath, () => b.play(2), true));
  }
  const wet = b.tested || b.complete,
    first = h.inlet > height,
    second = height > h.outlet;
  const streamGroups: T.Mesh[] = [];
  if (wet) {
    streamGroups.push(
      rod(
        scene,
        water,
        p0.clone().add(new T.Vector3(0, 0.075, 0)),
        (first ? p1 : p0.clone().lerp(p1, 0.22)).clone().add(new T.Vector3(0, 0.075, 0)),
        0.08,
      )!,
    );
    if (first && second)
      streamGroups.push(
        rod(
          scene,
          water,
          p1.clone().add(new T.Vector3(0, 0.075, 0)),
          p2.clone().add(new T.Vector3(0, 0.075, 0)),
          0.08,
        )!,
      );
    else if (first)
      streamGroups.push(
        rod(
          scene,
          water,
          p1.clone().add(new T.Vector3(0, 0.075, 0)),
          p1
            .clone()
            .lerp(p2, 0.18)
            .add(new T.Vector3(0, 0.075, 0)),
          0.08,
        )!,
      );
  }
  return {
    scene,
    actions,
    focus: [0, 0.1, 8.0, 6.65],
    job: 'Reach the round bed',
    tools:
      b.direct && !b.complete
        ? [5, 10, 15, 20, 25, 30, 35].map((drop) => ({
            id: 'FA05-drop-' + drop,
            label: 'Drop ' + drop + ' cm',
            instant: true,
            disabled: drop > h.inlet - h.outlet,
            run: () => b.edit({ height: h.inlet - drop }, 'first drop'),
          }))
        : [],
    message: b.complete
      ? b.use === 1
        ? 'The gutter turns your little waterwheel.'
        : b.use === 2
          ? 'The duck bath is ready.'
          : 'Water runs down equal slopes. Choose where it goes.'
      : `Inlet ${h.inlet} cm, outlet ${h.outlet} cm, ${h.length} m gutter. ${b.direct ? 'Set the first drop to match the second. Drops now ' + (h.inlet - height) + ' and ' + (height - h.outlet) + ' cm.' : 'Set the halfway support for two equal drops.'}`,
    animate(t) {
      streamGroups.forEach((g, i) => (g.visible = t > i * 0.38 + 0.13));
      if (b.complete && b.use === 1) rotor.rotation.z = -t * 1.8;
      if (b.complete && b.use === 2) duck.pose(t, 'happy');
    },
  };
}

interface Sharing {
  units: number;
  herbs: number;
  beans: number;
  herbName: string;
  beanName: string;
}
const shares: readonly (readonly Sharing[])[] = [
  [
    { units: 8, herbs: 2, beans: 4, herbName: 'a quarter', beanName: 'half' },
    { units: 8, herbs: 4, beans: 2, herbName: 'half', beanName: 'a quarter' },
    { units: 12, herbs: 3, beans: 6, herbName: 'a quarter', beanName: 'half' },
  ],
  [
    { units: 16, herbs: 2, beans: 8, herbName: 'an eighth', beanName: 'half' },
    { units: 12, herbs: 6, beans: 3, herbName: 'half', beanName: 'a quarter' },
    { units: 16, herbs: 4, beans: 8, herbName: 'a quarter', beanName: 'half' },
  ],
  [
    { units: 24, herbs: 3, beans: 12, herbName: 'an eighth', beanName: 'half' },
    { units: 20, herbs: 5, beans: 10, herbName: 'a quarter', beanName: 'half' },
    { units: 24, herbs: 12, beans: 6, herbName: 'half', beanName: 'a quarter' },
  ],
];
const shareProblem = (r: number, l: number) => choose(r, l, shares),
  litres = (units: number) => `${units / 2} L`;
function sectionCheck(p: Plan, r: number, l: number) {
  const h = shareProblem(r, l),
    a = int(p.first),
    z = int(p.second),
    herbs = a,
    beans = z - a,
    flowers = h.units - z,
    valid = a >= 0 && z >= a && z <= h.units,
    ok = valid && herbs === h.herbs && beans === h.beans;
  return {
    ok,
    skills: { fraction: ok },
    feedback: ok
      ? `Herbs ${litres(herbs)}, beans ${litres(beans)}, flowers ${litres(flowers)}. All shares use the original can.`
      : !valid
        ? 'Keep both partitions in order inside the can.'
        : `Herbs ${litres(herbs)}, beans ${litres(beans)}, flowers ${litres(flowers)}. Compare each with the whole ${litres(h.units)} can.`,
  };
}
function sharingFrame(b: Bench): PlaceFrame {
  const h = shareProblem(b.round, b.level),
    a = T.MathUtils.clamp(int(b.plan.first), 0, h.units),
    z = T.MathUtils.clamp(int(b.plan.second), a, h.units),
    select = b.plan.selected === 2 ? 2 : 1,
    scene = farmScene('Clear water sharing tank and three seedlings'),
    actions: Action[] = [],
    span = 6.05,
    unit = span / h.units,
    at = (i: number) => -span / 2 + i * unit;
  const tank = group(scene, 0, 0.14, -0.65);
  box(tank, darkWood, 0, 0.08, 0, 6.38, 0.16, 1.54);
  box(tank, water, 0, 0.45, 0, span, 0.6, 1.23);
  glass(tank, 0, 0.52, 0.65, span + 0.1, 0.82, 0.08);
  glass(tank, 0, 0.52, -0.65, span + 0.1, 0.82, 0.08);
  for (const sx of [-1, 1]) glass(tank, (sx * span) / 2, 0.52, 0, 0.08, 0.82, 1.31);
  const first = group(tank, at(a), 0.5, 0),
    second = group(tank, at(z), 0.5, 0);
  for (const [i, g] of [first, second].entries()) {
    box(g, i === 0 ? teal : brass, 0, 0, 0, 0.11, 0.8, 1.35);
    box(g, cream, 0, 0.46, 0, 0.31, 0.14, 0.24);
    if (!b.complete)
      actions.push(
        action(
          `FA06-partition-${i + 1}`,
          `Select partition ${i + 1}`,
          g,
          () => b.edit({ selected: i + 1 }, 'partition selection'),
          true,
          false,
          select === i + 1,
        ),
      );
  }
  for (let i = 0; i <= h.units; i++) {
    const mark = group(scene, at(i), 0.17, 0.38);
    box(mark, navy, 0, 0.1, 0, Math.max(0.11, unit - 0.025), 0.12, 0.29);
    if (i % 2 === 0) metres(mark, i / 2, 0, 0.17, 0, 0.14, cream);
    if (!b.complete && !b.direct) {
      const enabled = select === 1 ? i <= z : i >= a;
      actions.push(
        action(
          `FA06-mark-${i}`,
          `Place partition ${select} at ${litres(i)}`,
          mark,
          () => b.edit(select === 1 ? { first: i } : { second: i }, 'tank partition'),
          false,
          !enabled,
        ),
      );
    }
  }
  const amounts = [a, z - a, h.units - z],
    plants = ['Herbs', 'Beans', 'Flowers'],
    pots: T.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const x = centred(i, 3, 1.88),
      g = tray(scene, x, 1.93, 1.58, 1.18, soil);
    pots.push(g);
    for (let j = 0; j < 3; j++)
      seedPot(g, centred(j, 3, 0.38), 0, 0.23, i === 2 ? '#dfb65d' : '#7da75e').scale.setScalar(0.64);
    plaque(g, `${plants[i]} ${litres(amounts[i]!)}`, 0, 0.23, 0.75, 1.44);
    rod(scene, [leaf, teal, brass][i]!, new T.Vector3(x, 0.26, 0.02), new T.Vector3(x, 0.3, 1.34), 0.07);
  }
  if (!b.complete)
    for (const delta of [-1, 1]) {
      const g = knob(scene, delta * 0.78, 2.95, delta > 0),
        now = select === 1 ? a : z,
        next = now + delta,
        valid = select === 1 ? next >= 0 && next <= z : next >= a && next <= h.units;
      actions.push(
        action(
          delta > 0 ? 'FA06-more' : 'FA06-less',
          `${delta > 0 ? '+' : '−'}0.5 L at partition ${select}`,
          g,
          () =>
            b.edit(
              select === 1 ? { first: next } : { second: next },
              b.direct ? 'direct outlet measure' : 'partition slider',
            ),
          true,
          !valid,
        ),
      );
    }
  const stream: T.Mesh[] = amounts.map((n, i) => {
    const x = centred(i, 3, 1.88),
      g = box(scene, water, x, 0.3, 0.89, 0.1, 0.04, 1.19);
    g.visible = (b.tested || b.complete) && n > 0;
    return g;
  });
  if (b.complete) {
    actions.push(action('FA06-taps', 'Choose the order of the taps', pots[0]!, () => b.play(1), true));
    actions.push(action('FA06-streams', 'Rearrange the little streams', pots[2]!, () => b.play(2), true));
    if (b.use === 2) pots.forEach((g, i) => (g.position.z = 1.93 + (i % 2 ? 0.4 : -0.12)));
  }
  return {
    scene,
    actions,
    focus: [0, 0, 7.9, 6.6],
    job: 'Give the seedlings a share',
    tools:
      b.direct && !b.complete
        ? [2, 4, 8]
            .filter((n) => h.units % n === 0)
            .flatMap((n) =>
              ['herbs', 'flowers'].map((plant) => ({
                id: 'FA06-' + plant + '-' + n,
                label: plant + ' 1/' + n,
                instant: true,
                disabled: plant === 'herbs' ? h.units / n > z : h.units - h.units / n < a,
                run: () =>
                  b.edit(
                    plant === 'herbs' ? { first: h.units / n } : { second: h.units - h.units / n },
                    'outside fractions',
                  ),
              })),
            )
        : [],
    message: b.complete
      ? b.use === 1
        ? 'The taps open in your chosen order.'
        : b.use === 2
          ? 'The little streams irrigate the rearranged pots.'
          : 'All water shares add to the original can.'
      : `${litres(h.units)} full can. ${h.herbName} for herbs, ${h.beanName} for beans, the rest for flowers. ${b.direct ? 'Set the outer shares. Beans get the middle.' : 'Move both partitions.'}`,
    animate(t) {
      if (b.complete && b.use === 1)
        stream.forEach((g, i) => (g.visible = (Math.floor(t / 0.6) + b.plays) % 3 === i));
      if (b.complete && b.use === 2)
        pots.forEach((g, i) => (g.position.z = 1.93 + (i % 2 ? 0.4 : -0.12) * ease((t - i * 0.08) / 1.15)));
    },
  };
}
export const waterCare: Record<string, Brief> = {
  FA04: {
    title: 'Catch the next shower',
    skill: 'capacity',
    initial: () => ({ draw: 0 }),
    check: rainCheck,
    hint: () => 'Compare the empty room in the butt with the incoming rain. Draw just the missing space.',
    frame: rainFrame,
  },
  FA05: {
    title: 'Reach the round bed',
    skill: 'length',
    initial: (r, l) => ({ height: slopeProblem(r, l).inlet }),
    check: slopeCheck,
    hint: () =>
      'Compare how far each end is above the ground. Match the two vertical drops from the support.',
    frame: slopeFrame,
  },
  FA06: {
    title: 'Give the seedlings a share',
    skill: 'fraction',
    initial: (r, l) => ({
      first: 0,
      second: shareProblem(r, l).units,
      selected: 1,
    }),
    check: sectionCheck,
    hint: () => 'Find each fraction of the original full can before moving either partition.',
    frame: sharingFrame,
  },
};
