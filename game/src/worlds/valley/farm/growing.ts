import * as T from 'three';
import type { Action, PlaceFrame } from '../contract';
import type { Bench, Brief, Plan } from '../bay/glasshouse/types';
import {
  farmScene,
  animal,
  neighbour,
  action,
  ease,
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
  stone,
  soil,
  leaf,
  metres,
  plaque,
  rod,
  wagon,
  seedPot,
  tray,
  bowl,
  gold,
  blue,
  pink,
  green,
  flowers,
  gardenFlower,
  basket,
  coin,
  crop,
  gardenCell,
  bee,
  stall,
} from './growing-art';

function pick<T>(round: number, level: number, examples: readonly T[]): T {
  return examples[(round + (level - 1) * 2) % examples.length]!;
}
function count(x: number | undefined, max: number, def = 0) {
  return Number.isSafeInteger(x) && x! >= 0 && x! <= max ? x! : def;
}
function dateProblem(round: number, level: number) {
  return pick(round, level, [
    { picnic: 6, sow: 0, nights: 3 },
    { picnic: 0, sow: 3, nights: 4 },
    { picnic: 8, sow: 0, nights: 4 },
  ]);
}
function dateResult(plan: Plan, round: number, level: number) {
  const p = dateProblem(round, level);
  const chosen = count(plan.day, 9);
  const sow = p.sow || chosen;
  const opening = sow + p.nights;
  const target = p.picnic || chosen;
  return { ...p, chosen, sow, opening, target, ok: chosen > 0 && opening === target };
}
function dateCheck(plan: Plan, round: number, level: number) {
  const r = dateResult(plan, round, level);
  return {
    ok: r.ok,
    skills: { time: r.ok },
    feedback: r.ok
      ? `The flowers first open on day ${r.opening}, after ${r.nights} complete nights.`
      : !r.chosen
        ? 'Move the wooden day peg to choose a date.'
        : r.picnic && r.opening > r.picnic
          ? `Only ${Math.max(0, r.picnic - r.sow)} complete nights pass before the picnic. The flowers are still buds.`
          : `The first blooms arrive on day ${r.opening}. Count the complete nights between the dated pegs.`,
  };
}
function dateFrame(bench: Bench): PlaceFrame {
  const r = dateResult(bench.plan, bench.round, bench.level);
  const scene = farmScene('Picnic flower calendar');
  const actions: Action[] = [];
  const dayCount = Math.min(9, Math.max(7, r.picnic + 1, r.sow + r.nights + 1));
  const width = Math.min(8.25, dayCount * 1.34),
    step = width / dayCount;
  const xAt = (day: number) => (day - (dayCount + 1) / 2) * step;
  const board = group(scene, 0, 0.12, 1.62);
  box(board, darkWood, 0, 0.13, 0, width + 0.22, 0.25, 1.35);
  for (let day = 1; day <= dayCount; day++) {
    const tile = group(board, xAt(day), 0.27, 0);
    box(tile, r.chosen === day ? '#bad0a8' : cream, 0, 0.07, 0, step - 0.045, 0.14, 1.23);
    metres(tile, day, 0, 0.16, 0.21, 0.35);
    if (day === r.picnic && r.picnic) plaque(tile, 'Picnic', 0, 0.18, -0.38, step - 0.08);
    else if (day === r.sow && r.sow) plaque(tile, 'Sow', 0, 0.18, -0.38, step - 0.08);
    if (!bench.complete)
      actions.push(
        action(
          `FA07-day-${day}`,
          `${r.picnic ? 'Sow' : 'Predict first blooms on'} day ${day}`,
          tile,
          () => bench.edit({ day }, bench.direct ? 'day number' : 'day peg'),
          false,
          false,
          r.chosen === day,
        ),
      );
  }
  const active = bench.tested || bench.complete;
  const intervals = active ? Math.max(0, Math.min(r.nights, r.target - r.sow)) : 0;
  if (active && r.sow)
    for (let i = 0; i < intervals; i++) {
      const mark = group(scene, xAt(r.sow + i + 0.5), 0.13, 0.86);
      cylinder(mark, blue, 0, 0.09, 0, 0.23, 0.1);
      cylinder(mark, cream, 0.09, 0.15, -0.06, 0.21, 0.07);
    }
  const garden = group(scene, 0, 0.12, -1.43);
  box(garden, darkWood, 0, 0.11, 0, 5.1, 0.21, 1.62);
  box(garden, soil, 0, 0.24, 0, 4.94, 0.06, 1.46);
  const blossoms: T.Group[] = [];
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.92;
    const plant = flowers(garden, x, 0, 0.52);
    plant.position.y = 0.27;
    plant.scale.setScalar(active ? 0.22 + (0.78 * intervals) / r.nights : 0.25);
    blossoms.push(plant);
  }
  const picnic = group(scene, 3.53, 0.12, -2.4);
  box(picnic, pink, 0, 0.085, 0, 1.8, 0.11, 1.41);
  for (let i = -1; i <= 1; i++) box(picnic, cream, i * 0.48, 0.15, 0, 0.19, 0.025, 1.34);
  plaque(picnic, r.picnic ? 'Picnic day ' + r.picnic : 'Bloom day?', 0, 0.19, 0.57, 1.53);
  const sun = group(scene, xAt(r.sow || 1), 1.12, 0.7);
  cylinder(sun, gold, 0, 0, 0, 0.33, 0.1, undefined, 18);
  const moon = group(sun, 0, 0.12, 0);
  cylinder(moon, cream, 0.08, 0, 0, 0.22, 0.07);
  moon.visible = false;
  const chicken = animal(scene, 'chicken', 0, -3.5, -0.18, 0.77);
  const insect = bee(scene, -1.1, -1.46);
  insect.root.visible = bench.complete && bench.use === 2;
  if (bench.complete) {
    const bouquet = basket(scene, -2.6, 3.02, 0.95);
    if (bench.use === 1) for (let i = 0; i < 5; i++) crop(bouquet, 2, (i - 2) * 0.14, 0.35, 0, 0.9);
    actions.push(action('FA07-cut-bouquet', 'Cut a table bouquet', bouquet, () => bench.play(1), true));
    actions.push(
      action('FA07-bee-border', 'Keep the flowers as a bee border', garden, () => bench.play(2), true),
    );
    if (bench.use === 2) flowers(scene, 2.28, 2.92, 0.68);
  }
  let began: number | undefined;
  return {
    scene,
    actions,
    focus: [0, -0.1, 10.55, 7.8],
    tools:
      bench.direct && !bench.complete
        ? [1, 2, 3, 4, 5].map((n) => {
            const day = r.picnic ? r.picnic - n : r.sow + n;
            return {
              id: 'FA07-jump-' + n,
              label: n + (n === 1 ? ' night' : ' nights') + (r.picnic ? ' back' : ' on'),
              instant: true,
              disabled: day < 1 || day > 9,
              run: () => bench.edit({ day }, 'elapsed nights'),
            };
          })
        : [],
    message: bench.complete
      ? 'The flowers open on the planned day. Cut a bouquet or leave a bee border.'
      : r.picnic
        ? `The flowers need ${r.nights} complete nights. Choose sowing day so they first open on day ${r.picnic}.`
        : `Flowers were sown on day ${r.sow}. They need ${r.nights} complete nights. Set their opening day.`,
    animate(t) {
      began ??= t;
      const elapsed = t - began;
      if (active && !bench.plays && r.sow) {
        const progress = Math.min(intervals, elapsed * 0.92);
        sun.position.x = xAt(r.sow + progress);
        moon.visible = progress % 1 > 0.5;
        blossoms.forEach((plant) => plant.scale.setScalar(0.22 + (0.78 * progress) / r.nights));
      }
      chicken.pose(t, 'idle');
      if (insect.root.visible) {
        insect.root.position.x = Math.sin(t * 1.4) * 2.1;
        insect.root.position.z = -1.43 + 0.47 * Math.cos(t);
        insect.animate(t);
      }
    },
  };
}

function shadeProblem(round: number, level: number) {
  return pick(round, level, [
    {
      wide: 3,
      deep: 2,
      target: 4,
      shapes: [
        [2, 2],
        [1, 4],
        [4, 1],
      ],
    },
    {
      wide: 4,
      deep: 3,
      target: 6,
      shapes: [
        [2, 3],
        [3, 2],
        [1, 6],
      ],
    },
    {
      wide: 3,
      deep: 3,
      target: 6,
      shapes: [
        [3, 2],
        [2, 3],
        [1, 6],
      ],
    },
  ]);
}
function shadeResult(plan: Plan, round: number, level: number) {
  const p = shadeProblem(round, level);
  const w = count(plan.w, 6),
    h = count(plan.h, 6),
    x = count(plan.x, p.wide - 1),
    y = count(plan.y, p.deep - 1);
  const area = w * h === p.target;
  const fits = w > 0 && h > 0 && x + w <= p.wide && y + h <= p.deep;
  return { ...p, w, h, x, y, area, fits, ok: area && fits };
}
function shadeCheck(plan: Plan, round: number, level: number) {
  const r = shadeResult(plan, round, level);
  return {
    ok: r.ok,
    skills: { area: r.ok },
    feedback: r.ok
      ? `The cloth covers ${r.target} square metres inside the bed. All trial lettuce plants have shade.`
      : !r.area
        ? `This cloth covers ${r.w * r.h} square metres. The lettuce needs ${r.target}.`
        : 'The cloth has the right area, but it hangs past the edge. Change its shape or anchor.',
  };
}
function shadeFrame(bench: Bench): PlaceFrame {
  const r = shadeResult(bench.plan, bench.round, bench.level);
  const scene = farmScene('The movable lettuce shade');
  const actions: Action[] = [];
  const unit = 1.31;
  const at = (x: number, y: number): [number, number] => [
    (x - (r.wide - 1) / 2) * unit,
    (y - (r.deep - 1) / 2) * unit - 0.65,
  ];
  for (let y = 0; y < r.deep; y++)
    for (let x = 0; x < r.wide; x++) {
      const [px, pz] = at(x, y);
      const cell = gardenCell(scene, px, pz, unit);
      const covered = x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
      if (covered) {
        box(cell, '#65815e', 0, 0.18, 0, unit - 0.19, 0.027, unit - 0.19);
        crop(cell, 1, 0, 0.22, 0, 0.94);
      } else crop(cell, 1, 0, 0.22, 0, 0.66);
      if (!bench.complete)
        actions.push(
          action(
            `FA08-anchor-${x + 1}-${y + 1}`,
            `Place cloth top corner at column ${x + 1}, row ${y + 1}`,
            cell,
            () => bench.edit({ x, y }, bench.direct ? 'named anchor' : 'shade corner'),
          ),
        );
    }
  const cloth = group(scene, ...([0, 0.12, 0] as const));
  if (r.w && r.h) {
    const [px, pz] = at(r.x + (r.w - 1) / 2, r.y + (r.h - 1) / 2);
    cloth.position.set(px, 0.12, pz);
    const panel = box(cloth, blue, 0, 1.55, 0, r.w * unit, 0.08, r.h * unit);
    panel.material.transparent = true;
    panel.material.opacity = 0.34;
    panel.material.depthWrite = false;
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        cylinder(cloth, wood, (sx * r.w * unit) / 2, 0.78, (sz * r.h * unit) / 2, 0.045, 1.55);
    for (const s of [-1, 1]) box(cloth, cream, 0, 1.48, (s * r.h * unit) / 2, r.w * unit, 0.13, 0.06);
  }
  if (!bench.complete) {
    for (const [i, shape] of r.shapes.entries()) {
      const [w, h] = shape;
      const grip = group(scene, (i - 1) * 1.91, 0.12, 2.65);
      box(grip, r.w === w && r.h === h ? teal : wood, 0, 0.13, 0, 1.75, 0.26, 1.31);
      box(grip, blue, 0, 0.32, -0.14, w! * 0.18, 0.055, h! * 0.16);
      plaque(grip, `${w} × ${h} m`, 0, 0.29, 0.47, 1.49);
      actions.push(
        action(
          `FA08-shape-${w}-${h}`,
          `${bench.direct ? 'Set dimensions to' : 'Stretch cloth to'} ${w} by ${h} metres`,
          grip,
          () => bench.edit({ w: w!, h: h! }, bench.direct ? 'dimensions' : 'cloth corners'),
          false,
          false,
          r.w === w && r.h === h,
        ),
      );
    }
    const rotate = group(scene, 3.61, 0.12, 2.57);
    box(rotate, navy, 0, 0.13, 0, 1.28, 0.27, 1.09);
    plaque(rotate, 'Rotate', 0, 0.3, 0, 1.14);
    actions.push(
      action(
        'FA08-rotate',
        'Rotate the rectangular cloth',
        rotate,
        () => bench.edit({ w: r.h, h: r.w }, 'cloth rotation'),
        true,
      ),
    );
  } else {
    const rug = group(scene, 2.64, 0.12, 2.15);
    box(rug, pink, 0, 0.08, 0, 1.92, 0.15, 1.4);
    for (let i = -1; i <= 1; i++) box(rug, cream, i * 0.53, 0.163, 0, 0.16, 0.025, 1.34);
    const vane = group(scene, -3.44, 0.12, 1.18);
    cylinder(vane, wood, 0, 0.57, 0, 0.06, 1.13);
    box(vane, teal, 0.23, 1.13, 0, 0.55, 0.24, 0.085);
    actions.push(
      action('FA08-afternoon', 'Move the shade as the afternoon comes', vane, () => bench.play(1), true),
    );
    actions.push(
      action('FA08-picnic', 'Pitch the cloth over the picnic rug', rug, () => bench.play(2), true),
    );
    if (bench.use === 2) cloth.position.set(2.6, 0.12, 2.15);
  }
  const visitor = neighbour(scene, 37, -3.45, -1.85, 0.85);
  return {
    scene,
    actions,
    focus: [0, -0.08, 10.5, 8.1],
    tools:
      bench.direct && !bench.complete
        ? ['w', 'h'].flatMap((key) =>
            [-1, 1].map((delta) => {
              const value = (key === 'w' ? r.w : r.h) + delta;
              return {
                id: 'FA08-' + key + delta,
                label: (delta > 0 ? '+' : '−') + (key === 'w' ? ' column' : ' row'),
                instant: true,
                disabled: value < 0 || value > 6,
                run: () => bench.edit({ [key]: value }, 'row by column'),
              };
            }),
          )
        : [],
    message: bench.complete
      ? 'The shade fits the lettuce. Move it with the sun or picnic under the cloth.'
      : `Cover ${r.target} lettuce squares with one rectangular cloth inside the ${r.wide} × ${r.deep} metre bed.${bench.direct ? ' Now ' + r.w + ' columns by ' + r.h + ' rows.' : ''}`,
    animate(t) {
      if (bench.complete && bench.use === 1) cloth.rotation.y = 0.13 * Math.sin(t * 0.6);
      visitor.gesture(t, bench.complete ? 'wave' : 'idle');
    },
  };
}

function pollinationProblem(round: number, level: number) {
  return pick(round, level, [
    { bean: 4, base: 8, bonus: 2, target: 2 },
    { bean: 0, base: 6, bonus: 3, target: 2 },
    { bean: 1, base: 8, bonus: 2, target: 3 },
  ]);
}
function pollinationResult(plan: Plan, round: number, level: number) {
  const p = pollinationProblem(round, level);
  const mask = count(plan.flowers, 63);
  const neighbours: number[] = [];
  const flowers: number[] = [];
  for (let cell = 0; cell < 6; cell++) {
    if (cell === p.bean || !(mask & (1 << cell))) continue;
    flowers.push(cell);
    if (Math.abs((cell % 3) - (p.bean % 3)) + Math.abs(Math.floor(cell / 3) - Math.floor(p.bean / 3)) === 1)
      neighbours.push(cell);
  }
  const harvest = p.base + neighbours.length * p.bonus;
  const layout = flowers.length === p.target && neighbours.length === p.target;
  const data = plan.prediction === harvest;
  return { ...p, mask, neighbours, flowers, harvest, data, layout, ok: data && layout };
}
function pollinationCheck(plan: Plan, round: number, level: number) {
  const r = pollinationResult(plan, round, level);
  return {
    ok: r.ok,
    skills: { data: r.data, direction: r.layout },
    feedback: r.ok
      ? `The bees crossed ${r.target} edges and harvested ${r.harvest} beans, just as you predicted.`
      : !r.layout
        ? `Only ${r.neighbours.length} flower patches share an edge with the bean. The harvest is ${r.harvest}; a diagonal is not a shared edge.`
        : `The notebook predicts ${r.harvest} beans for this layout. Adjust the harvest peg.`,
  };
}
function pollinationFrame(bench: Bench): PlaceFrame {
  const r = pollinationResult(bench.plan, bench.round, bench.level);
  const scene = farmScene('Bee notebook and seed plan');
  const actions: Action[] = [];
  const unit = 1.56;
  const at = (cell: number): [number, number] => [
    ((cell % 3) - 1) * unit,
    (Math.floor(cell / 3) - 0.5) * unit - 0.87,
  ];
  for (let cell = 0; cell < 6; cell++) {
    const [x, z] = at(cell);
    const plot = gardenCell(scene, x, z, unit);
    if (cell === r.bean) {
      for (let i = -1; i <= 1; i++) crop(plot, 0, i * 0.37, 0.23, 0, 1.08);
    } else if (r.flowers.includes(cell)) gardenFlower(plot, 0, 0);
    if (!bench.complete && cell !== r.bean)
      actions.push(
        action(
          `FA09-flower-${cell}`,
          `${r.flowers.includes(cell) ? 'Lift' : 'Plant'} flowers at ${['A', 'B', 'C'][cell % 3]}${Math.floor(cell / 3) + 1}`,
          plot,
          () => bench.edit({ flowers: r.mask ^ (1 << cell) }, bench.direct ? 'named patches' : 'seed tile'),
          false,
          false,
          r.flowers.includes(cell),
        ),
      );
  }
  const notebook = group(scene, -3.43, 0.12, -0.79);
  box(notebook, darkWood, 0, 0.18, 0, 1.7, 0.35, 1.92);
  box(notebook, cream, 0, 0.39, 0, 1.57, 0.09, 1.81);
  plaque(notebook, '0 edges', 0, 0.47, -0.6, 1.38);
  metres(notebook, r.base, 0, 0.47, -0.26, 0.29);
  plaque(notebook, '1 edge', 0, 0.47, 0.12, 1.38);
  metres(notebook, r.base + r.bonus, 0, 0.47, 0.52, 0.29);
  const active = bench.tested || bench.complete;
  if (active) {
    const [bx, bz] = at(r.bean);
    for (const i of r.neighbours) {
      const [fx, fz] = at(i);
      rod(scene, gold, new T.Vector3(bx, 0.36, bz), new T.Vector3(fx, 0.36, fz), 0.034);
    }
    const harvest = tray(scene, 3.24, -0.87, 1.5, 1.56);
    for (let i = 0; i < r.harvest; i++)
      crop(harvest, 0, ((i % 4) - 1.5) * 0.31, 0.25, (Math.floor(i / 4) - 1.4) * 0.28, 0.64);
    plaque(harvest, r.harvest + ' beans', 0, 0.27, 0.95, 1.4);
  }
  if (!bench.complete) {
    for (let i = 0; i < 4; i++) {
      const value = r.base + i * r.bonus;
      const peg = group(scene, (i - 1.5) * 1.49, 0.13, 2.51);
      box(peg, bench.plan.prediction === value ? teal : wood, 0, 0.12, 0, 1.39, 0.26, 1.23);
      metres(peg, value, 0, 0.29, 0.1, 0.39);
      actions.push(
        action(
          `FA09-predict-${value}`,
          `Predict a harvest of ${value} beans`,
          peg,
          () => bench.edit({ prediction: value }, bench.direct ? 'bean count' : 'notebook peg'),
          false,
          false,
          bench.plan.prediction === value,
        ),
      );
    }
  } else {
    const book = group(scene, 2.57, 0.13, 2.12);
    box(book, navy, 0, 0.13, 0, 1.55, 0.26, 1.12);
    plaque(book, 'Keep plan', 0, 0.3, 0, 1.42);
    actions.push(
      action(
        'FA09-replay-flights',
        'Replay the bee flights between your patches',
        notebook,
        () => bench.play(1),
        true,
      ),
    );
    actions.push(
      action('FA09-save-seeds', 'Keep the layout as next time’s seed plan', book, () => bench.play(2), true),
    );
    if (bench.use === 2) basket(scene, -2.62, 2.11, 0.8);
  }
  const bug = bee(scene, ...at(r.bean));
  const hen = animal(scene, 'chicken', 1, 3.75, 1.18, 0.72);
  return {
    scene,
    actions,
    focus: [0, -0.1, 10.55, 7.8],
    tools:
      bench.direct && !bench.complete
        ? [-3, 3, -1, 1, -4, -2, 2, 4].flatMap((offset) => {
            const cell = r.bean + offset;
            if (cell < 0 || cell > 5 || Math.abs((cell % 3) - (r.bean % 3)) > 1) return [];
            const direction =
              (Math.floor(cell / 3) < Math.floor(r.bean / 3)
                ? 'North '
                : Math.floor(cell / 3) > Math.floor(r.bean / 3)
                  ? 'South '
                  : '') + (cell % 3 < r.bean % 3 ? 'west' : cell % 3 > r.bean % 3 ? 'east' : '');
            return [
              {
                id: 'FA09-side-' + cell,
                label: direction.trim() + ' of bean',
                instant: true,
                selected: !!(r.mask & (1 << cell)),
                run: () => bench.edit({ flowers: r.mask ^ (1 << cell) }, 'relative bearings'),
              },
            ];
          })
        : [],
    message: bench.complete
      ? 'The notebook matches the harvest. Replay the bee flights or keep this seed plan.'
      : `Use ${r.target} edge-sharing flower patches. Notebook: 0 neighbours gave ${r.base}; 1 gave ${r.base + r.bonus}. Predict the harvest.`,
    animate(t) {
      bug.animate(t);
      hen.pose(t, 'idle');
      if (active && r.neighbours.length) {
        const target = r.neighbours[Math.floor(t / 2) % r.neighbours.length]!;
        const a = at(r.bean),
          b = at(target);
        const f = (1 - Math.cos(t * Math.PI)) / 2;
        bug.root.position.set(
          T.MathUtils.lerp(a[0], b[0], f),
          0.9 + 0.26 * Math.sin(t * Math.PI),
          T.MathUtils.lerp(a[1], b[1], f),
        );
      }
    },
  };
}

const goods = ['beans', 'lettuces', 'flowers'] as const;
function basketProblem(round: number, level: number) {
  return pick(round, level, [
    { stock: [14, 3, 8], recipe: [4, 1, 2] },
    { stock: [17, 5, 5], recipe: [3, 1, 2] },
    { stock: [13, 4, 7], recipe: [3, 1, 2] },
  ]);
}
function basketResult(plan: Plan, round: number, level: number) {
  const p = basketProblem(round, level);
  const baskets = count(plan.baskets, 6);
  const maximum = Math.min(...p.stock.map((stock, i) => Math.floor(stock / p.recipe[i]!)));
  const remaining = p.stock.map((stock, i) => stock - baskets * p.recipe[i]!);
  const remainders = goods.every((key, i) => plan[key] === -1 || plan[key] === remaining[i]);
  return { ...p, baskets, maximum, remaining, remainders, ok: baskets === maximum && remainders };
}
function basketCheck(plan: Plan, round: number, level: number) {
  const r = basketResult(plan, round, level);
  const missing = r.remaining.findIndex((n) => n < 0);
  return {
    ok: r.ok,
    skills: { groups: r.ok },
    feedback: r.ok
      ? `${r.baskets} complete baskets are ready. Left: ${r.remaining[0]} beans, ${r.remaining[1]} lettuces and ${r.remaining[2]} flowers.`
      : missing >= 0
        ? `The next basket lacks ${-r.remaining[missing]!} ${goods[missing]}. Only whole baskets can leave the stall.`
        : !r.remainders
          ? 'Check the leftovers against all three stock rows.'
          : 'There are enough goods to make another complete basket.',
  };
}
function basketFrame(bench: Bench): PlaceFrame {
  const r = basketResult(bench.plan, bench.round, bench.level);
  const scene = farmScene('Saturday basket packing stall');
  const actions: Action[] = [];
  const table = stall(scene, 0, -2.85, 5.8);
  for (let key = 0; key < 3; key++) {
    const x = (key - 1) * 1.88;
    const stock = group(table, x, 0.74, 0);
    box(stock, cream, 0, 0.09, 0, 1.64, 0.15, 1.08);
    for (let i = 0; i < Math.max(0, r.remaining[key]!); i++) {
      crop(
        stock,
        key,
        ((i % 4) - 1.5) * 0.33,
        0.2 + Math.floor(i / 12) * 0.15,
        ((Math.floor(i / 4) % 3) - 1) * 0.29,
        0.68,
      );
    }
    plaque(stock, goods[key]! + ' ' + Math.max(0, r.remaining[key]!), 0, 0.19, 0.73, 1.49);
  }
  const trays: T.Group[] = [];
  const countSlots = Math.max(4, r.baskets);
  for (let i = 0; i < countSlots; i++) {
    const x = (i - (countSlots - 1) / 2) * Math.min(1.5, 7.2 / countSlots);
    const pocket = group(scene, x, 0.13, -0.28);
    box(pocket, i < r.baskets ? wood : '#baa485', 0, 0.12, 0, 1.32, 0.23, 1.14);
    if (i < r.baskets) {
      basket(pocket, 0, 0, 0.64);
      let slot = 0;
      for (let key = 0; key < 3; key++) {
        for (let q = 0; q < r.recipe[key]!; q++) {
          const cx = ((slot % 4) - 1.5) * 0.25,
            cz = (Math.floor(slot / 4) - 0.5) * 0.39;
          if (i * r.recipe[key]! + q < r.stock[key]!) crop(pocket, key, cx, 0.37, cz, 0.57);
          else box(pocket, red, cx, 0.28, cz, 0.18, 0.05, 0.23);
          slot++;
        }
      }
    }
    plaque(pocket, 'Basket ' + (i + 1), 0, 0.26, 0.64, 1.2);
    trays.push(pocket);
    if (!bench.complete)
      actions.push(
        action(
          `FA10-basket-${i + 1}`,
          `${bench.direct ? 'Set basket count to' : 'Fold and pack'} ${i + 1} baskets`,
          pocket,
          () => bench.edit({ baskets: i + 1 }, bench.direct ? 'basket count' : 'recipe pockets'),
          false,
          false,
          r.baskets === i + 1,
        ),
      );
  }
  const recipe = group(scene, -3.54, 0.13, 1.58);
  box(recipe, navy, 0, 0.12, 0, 1.49, 0.24, 1.79);
  for (let i = 0; i < 3; i++) {
    crop(recipe, i, -0.38, 0.29, -0.53 + i * 0.52, 0.72);
    metres(recipe, r.recipe[i]!, 0.36, 0.29, -0.53 + i * 0.52, 0.29);
  }
  if (!bench.complete && bench.direct) {
    for (let key = 0; key < 3; key++) {
      const field = goods[key]!;
      const dock = group(scene, (key - 1) * 2.01, 0.13, 2.28);
      box(dock, cream, 0, 0.14, 0, 1.86, 0.26, 1.19);
      plaque(dock, field + ' left', 0, 0.3, -0.38, 1.69);
      metres(dock, Math.max(0, bench.plan[field] ?? 0), 0, 0.3, 0.13, 0.36);
      for (const sign of [-1, 1]) {
        const button = group(dock, sign * 0.62, 0.28, 0.28);
        cylinder(button, sign > 0 ? teal : red, 0, 0.08, 0, 0.24, 0.16);
        box(button, cream, 0, 0.17, 0, 0.25, 0.025, 0.054);
        if (sign > 0) box(button, cream, 0, 0.17, 0, 0.054, 0.025, 0.25);
        actions.push(
          action(
            `FA10-${field}-${sign > 0 ? 'more' : 'less'}`,
            `Predict ${field} left: ${Math.max(0, (bench.plan[field] ?? 0) + sign)}`,
            button,
            () => bench.edit({ [field]: Math.max(0, (bench.plan[field] ?? 0) + sign) }, 'remainder count'),
          ),
        );
      }
    }
  }
  if (bench.complete) {
    const seeds = group(scene, -1.3, 0.14, 2.19);
    basket(seeds, 0, 0, 0.86);
    const vase = group(scene, 2.05, 0.13, 2.19);
    cylinder(vase, blue, 0, 0.38, 0, 0.28, 0.76, 0.16);
    if (bench.use === 1)
      for (let i = 0; i < r.remaining[0]!; i++) crop(seeds, 0, ((i % 4) - 1.5) * 0.21, 0.36, 0, 0.67);
    if (bench.use === 2)
      for (let i = 0; i < r.remaining[2]!; i++)
        crop(vase, 2, (i - (r.remaining[2]! - 1) / 2) * 0.14, 0.79, 0, 0.83);
    actions.push(
      action('FA10-save-seeds', 'Save the leftover beans for seed', seeds, () => bench.play(1), true),
    );
    actions.push(
      action(
        'FA10-flower-vase',
        'Put the leftover flowers in the neighbour’s vase',
        vase,
        () => bench.play(2),
        true,
      ),
    );
  }
  const shopper = neighbour(scene, 14, -3.64, -0.35, 0.9);
  return {
    scene,
    actions,
    focus: [0, -0.13, 10.5, 8.05],
    message: bench.complete
      ? 'The complete baskets are ready. Save seeds or put leftover flowers in a vase.'
      : `Shelf: ${r.stock.join(', ')} beans, lettuces, flowers. Recipe: ${r.recipe.join(', ')}. Make as many whole baskets as possible.`,
    animate(t) {
      if (bench.complete && bench.plays) {
        shopper.root.position.x = T.MathUtils.lerp(-3.64, -0.8, Math.min(1, t * 0.4));
        shopper.gesture(t, t < 2.5 ? 'walk' : 'wave');
      } else shopper.gesture(t, 'idle');
    },
  };
}

function priceProblem(round: number, level: number) {
  return pick(round, level, [
    { purse: 8, count: 2, fixed: 2 },
    { purse: 14, count: 3, fixed: 2 },
    { purse: 12, count: 2, fixed: 4 },
  ]);
}
function priceCheck(plan: Plan, round: number, level: number) {
  const p = priceProblem(round, level);
  const cost = (plan.price ?? 0) * p.count + p.fixed;
  const ok = cost === p.purse;
  return {
    ok,
    skills: { sharing: ok },
    feedback: ok
      ? `Each bunch costs £${plan.price}. The customer pays exactly £${p.purse} for the whole order.`
      : cost > p.purse
        ? `The bunches and fixed purchase cost £${cost}, which is £${cost - p.purse} too much.`
        : `The customer still has £${p.purse - cost} left. Use all the pretend money with equal bunch prices.`,
  };
}
function priceFrame(bench: Bench): PlaceFrame {
  const p = priceProblem(bench.round, bench.level);
  const price = count(bench.plan.price, 8),
    total = price * p.count + p.fixed;
  const scene = farmScene('The flower bundle price barrow');
  const actions: Action[] = [];
  const table = stall(scene, 0, -2.73, 5.17);
  for (let i = 0; i < p.count; i++) {
    const x = (i - (p.count - 1) / 2) * 1.19 - 0.63;
    const bunch = group(table, x, 0.77, 0);
    for (let j = -1; j <= 1; j++) crop(bunch, 2, j * 0.14, 0.09, 0, 1.24);
    box(bunch, cream, 0, 0.14, 0, 0.52, 0.12, 0.36);
    plaque(bunch, '£' + price, 0, 0.24, 0.56, 0.84);
  }
  crop(table, 1, 1.9, 0.79, 0, 1.3);
  plaque(table, 'Fixed: £' + p.fixed, 1.74, 0.88, 0.66, 1.39);
  const till = tray(scene, -2.56, 0.11, 2.47, 1.77);
  for (let i = 0; i < p.purse; i++)
    coin(till, ((i % 5) - 2) * 0.39, (Math.floor(i / 5) - 0.8) * 0.42, 1).position.y = 0.25;
  plaque(till, '£' + p.purse + ' purse', 0, 0.26, 1.12, 2.1);
  const active = bench.tested || bench.complete;
  if (active) {
    const spent = tray(scene, 2.05, 0.11, 2.6, 1.67);
    const units = Math.min(total, p.purse);
    for (let i = 0; i < units; i++)
      coin(spent, ((i % 5) - 2) * 0.4, (Math.floor(i / 5) - 0.7) * 0.43, 1).position.y = 0.25;
    plaque(spent, 'Total £' + total, 0, 0.26, 1.09, 2.13);
    if (total > p.purse) box(spent, red, 0, 0.29, 0.77, 2.31, 0.07, 0.1);
  }
  if (!bench.complete) {
    for (let amount = 1; amount <= 6; amount++) {
      const pad = group(scene, (amount - 3.5) * 1.35, 0.13, 2.65);
      box(pad, price === amount ? teal : wood, 0, 0.12, 0, 1.27, 0.24, 1.18);
      plaque(pad, '£' + amount, 0, 0.29, 0.02, 1.07);
      actions.push(
        action(
          `FA11-price-${amount}`,
          `Price each bunch at £${amount}`,
          pad,
          () => bench.edit({ price: amount }, bench.direct ? 'pounds' : 'matching price tags'),
          false,
          false,
          price === amount,
        ),
      );
    }
  } else {
    const board = group(scene, -2.42, 0.13, 2.1);
    box(board, navy, 0, 0.19, 0, 1.87, 0.38, 1.17);
    plaque(board, 'Bunches £' + price, 0, 0.43, 0, 1.69);
    const order = basket(scene, 2.68, 2.17, 0.97);
    actions.push(
      action('FA11-print-board', 'Print and display the price board', board, () => bench.play(1), true),
    );
    actions.push(
      action('FA11-new-order', 'Invent a new exact-spend order', order, () => bench.play(2), true),
    );
    if (bench.use === 2) for (let i = 0; i < 3; i++) crop(order, 2, (i - 1) * 0.22, 0.35, 0, 0.9);
  }
  const visitor = neighbour(scene, 83, 3.54, -0.55, 0.87);
  return {
    scene,
    actions,
    focus: [0, -0.12, 10.45, 7.9],
    tools:
      bench.direct && !bench.complete
        ? [-1, 1].map((delta) => ({
            id: 'FA11-share-' + delta,
            label: (delta > 0 ? 'Deal £1' : 'Take £1 back') + ' per bunch',
            instant: true,
            disabled: price + delta < 0 || price + delta > 8,
            run: () => bench.edit({ price: price + delta }, 'equal rounds'),
          }))
        : [],
    message: bench.complete
      ? 'The equal bundle price fits. Print the board or invent the next order.'
      : `The customer has £${p.purse} for ${p.count} equal-price bunches and a £${p.fixed} fixed purchase. No change needed. ${bench.direct ? ' After the fixed item and ' + price + ' rounds, £' + (p.purse - p.fixed - p.count * price) + ' remains.' : 'Set each bunch price.'}`,
    animate(t) {
      if (bench.complete && bench.plays) {
        visitor.root.position.x = 3.54 - Math.min(2, t * 0.7);
        visitor.gesture(t, t < 2.8 ? 'walk' : 'wave');
      } else visitor.gesture(t, bench.tested ? 'point' : 'idle');
    },
  };
}

function changeProblem(round: number, level: number) {
  return pick(round, level, [
    { paid: 10, cost: 6, next: 1, two: 2, one: 4 },
    { paid: 8, cost: 5, next: 2, two: 2, one: 3 },
    { paid: 10, cost: 5, next: 1, two: 2, one: 4 },
  ]);
}
function changeResult(plan: Plan, round: number, level: number) {
  const p = changeProblem(round, level);
  const a2 = count(plan.a2, p.two),
    a1 = count(plan.a1, p.one),
    b2 = count(plan.b2, p.two),
    b1 = count(plan.b1, p.one);
  const fits = a2 + b2 <= p.two && a1 + b1 <= p.one;
  const first = a2 * 2 + a1,
    second = b2 * 2 + b1,
    need = p.paid - p.cost;
  const correct = first === need && second === p.next;
  return { ...p, a2, a1, b2, b1, fits, first, second, need, ok: fits && correct };
}
function changeCheck(plan: Plan, round: number, level: number) {
  const r = changeResult(plan, round, level);
  return {
    ok: r.ok,
    skills: { sums: r.ok },
    feedback: r.ok
      ? `The first visitor receives £${r.need}, and £${r.next} is ready for the next visitor.`
      : !r.fits
        ? 'That plan uses more coins than the till holds.'
        : r.first !== r.need
          ? `The first visitor needs £${r.need} change, but the return pocket has £${r.first}.`
          : `The second visitor needs £${r.next}. The reserve pocket currently has £${r.second}. Exchange coins to keep that change ready.`,
  };
}
function changeFrame(bench: Bench): PlaceFrame {
  const r = changeResult(bench.plan, bench.round, bench.level);
  const scene = farmScene('Farm stall till and change reserve');
  const actions: Action[] = [];
  const table = stall(scene, 0, -2.85, 4.94);
  plaque(table, 'Pays £' + r.paid, -1.17, 0.91, 0, 1.58);
  plaque(table, 'Cost £' + r.cost, 1.04, 0.91, 0, 1.55);
  const pocket = (x: number, key: 'a' | 'b', twos: number, ones: number, label: string) => {
    const root = group(scene, x, 0.13, -0.34);
    box(root, darkWood, 0, 0.14, 0, 3.45, 0.26, 1.48);
    box(root, key === 'a' ? '#a8bf93' : '#d7c294', 0, 0.28, 0, 3.25, 0.075, 1.29);
    const placed = [...Array(twos).fill(2), ...Array(ones).fill(1)];
    for (const [i, value] of placed.entries()) {
      const token = coin(root, ((i % 5) - 2) * 0.53, (Math.floor(i / 5) - 0.5) * 0.49, value);
      token.position.y = 0.35;
      if (!bench.complete)
        actions.push(
          action(
            `FA12-${key}-remove-${value}-${i}`,
            `Return £${value} coin from the ${key === 'a' ? 'first' : 'reserve'} pocket`,
            token,
            () => bench.edit({ [key + value]: (bench.plan[key + value] ?? 0) - 1 }, 'coin return'),
          ),
        );
    }
    plaque(root, label, 0, 0.35, 0.95, 2.84);
    return root;
  };
  const first = pocket(-2.04, 'a', r.a2, r.a1, 'First visitor');
  const second = pocket(2.04, 'b', r.b2, r.b1, 'Reserve £' + r.next);
  const stock = tray(scene, 0, 1.75, 6.13, 1.29);
  for (let i = 0; i < r.two - r.a2 - r.b2; i++) coin(stock, -2.21 + i * 0.55, -0.16, 2).position.y = 0.3;
  for (let i = 0; i < r.one - r.a1 - r.b1; i++) coin(stock, 0.21 + i * 0.55, -0.16, 1).position.y = 0.3;
  for (const [key, x] of [
    ['a', -2.08],
    ['b', 2.08],
  ] as const) {
    for (const value of [2, 1]) {
      const add = group(scene, x + (value === 2 ? -0.79 : 0.79), 0.12, 3.06);
      box(add, key === 'a' ? teal : wood, 0, 0.12, 0, 1.44, 0.26, 1.13);
      plaque(add, (key === 'a' ? 'First ' : 'Reserve ') + '£' + value, 0, 0.3, 0, 1.34);
      const free = value === 2 ? r.two - r.a2 - r.b2 : r.one - r.a1 - r.b1;
      if (!bench.complete)
        actions.push(
          action(
            `FA12-${key}-${value}`,
            `Move a £${value} coin into the ${key === 'a' ? 'first' : 'reserve'} pocket`,
            add,
            () =>
              bench.edit(
                { [key + value]: (bench.plan[key + value] ?? 0) + 1 },
                bench.direct ? 'coin counts' : 'coin transfer',
              ),
            false,
            free <= 0,
          ),
        );
    }
  }
  if (bench.complete) {
    const receipt = group(scene, -2.28, 0.13, 3.02);
    box(receipt, cream, 0, 0.12, 0, 1.76, 0.25, 1.12);
    plaque(receipt, 'Receipts', 0, 0.29, 0, 1.54);
    const till = group(scene, 2.28, 0.13, 3.02);
    box(till, wood, 0, 0.14, 0, 1.74, 0.28, 1.13);
    plaque(till, 'Restock', 0, 0.32, 0, 1.48);
    actions.push(action('FA12-stamp', 'Stamp both successful receipts', receipt, () => bench.play(1), true));
    actions.push(
      action('FA12-restock', 'Restock the practice till for another pair', till, () => bench.play(2), true),
    );
    if (bench.use === 1) plaque(receipt, 'PAID', 0, 0.36, -0.3, 0.9);
    if (bench.use === 2)
      for (let i = 0; i < 5; i++) coin(till, (i - 2) * 0.29, 0.06, (i % 2) + 1).position.y = 0.36;
  }
  const visitorA = neighbour(scene, 41, -3.3, -1.7, 0.84),
    visitorB = neighbour(scene, 62, 3.3, -1.7, 0.84);
  if (bench.tested || bench.complete) {
    plaque(first, '£' + r.first, 0, 0.36, -0.79, 1.26);
    plaque(second, '£' + r.second, 0, 0.36, -0.79, 1.26);
  }
  return {
    scene,
    actions,
    focus: [0, -0.08, 10.55, 8.05],
    tools:
      bench.direct && !bench.complete
        ? [1, -1].map((delta) => ({
            id: 'FA12-swap-' + delta,
            label: delta === 1 ? 'Two £1 → one £2' : 'One £2 → two £1',
            instant: true,
            disabled:
              r.a1 - 2 * delta < 0 ||
              r.a2 + delta < 0 ||
              r.a1 + r.b1 - 2 * delta > r.one ||
              r.a2 + r.b2 + delta > r.two,
            run: () => bench.edit({ a1: r.a1 - 2 * delta, a2: r.a2 + delta }, 'equivalent coins'),
          }))
        : [],
    message: bench.complete
      ? 'Both visitors’ change is ready. Stamp receipts or restock the pretend till.'
      : `Pays £${r.paid} for £${r.cost}; next visitor needs £${r.next}. Till: ${r.two} two-pound coins and ${r.one} one-pound coins. ${bench.direct ? ' Swap equal values in the first pocket to free coins for the next.' : 'Keep both returns ready.'}`,
    animate(t) {
      if (bench.complete && bench.plays) {
        visitorA.root.position.z = -1.7 + Math.min(1, t * 0.4);
        visitorB.root.position.z = -1.7 + Math.min(1, Math.max(0, t - 0.8) * 0.4);
        visitorA.gesture(t, 'wave');
        visitorB.gesture(t, 'wave');
      } else {
        visitorA.gesture(t, bench.tested ? 'point' : 'idle');
        visitorB.gesture(t, bench.tested ? 'point' : 'idle');
      }
    },
  };
}

export const growing: Record<string, Brief> = {
  FA07: {
    title: 'Flowers for the picnic',
    skill: 'time',
    initial: () => ({ day: 0 }),
    check: dateCheck,
    hint: (bench) =>
      `Count the ${dateProblem(bench.round, bench.level).nights} complete gaps between the sowing peg and opening day. A night is between two days.`,
    frame: dateFrame,
  },
  FA08: {
    title: 'Make a moving shade patch',
    skill: 'area',
    initial: () => ({ x: 0, y: 0, w: 0, h: 0 }),
    check: shadeCheck,
    hint: () =>
      'Count the squares covered by the cloth and look for any part that goes past the bed. Try another rectangular shape.',
    frame: shadeFrame,
  },
  FA09: {
    title: 'Follow the bee notebook',
    skill: 'data',
    initial: () => ({ flowers: 0, prediction: 0 }),
    check: pollinationCheck,
    hint: (bench) => {
      const r = pollinationProblem(bench.round, bench.level);
      return `Only an edge beside the bean counts. Start with ${r.base} beans, then add ${r.bonus} for each qualifying flower patch.`;
    },
    frame: pollinationFrame,
  },
  FA10: {
    title: 'Promise only whole baskets',
    skill: 'groups',
    initial: () => ({ baskets: 0, beans: -1, lettuces: -1, flowers: -1 }),
    check: basketCheck,
    hint: () =>
      'Give each basket its whole recipe. Stop when any one of the three ingredients cannot fill another pocket, even if the other goods remain.',
    frame: basketFrame,
  },
  FA11: {
    title: 'Name a fair bundle price',
    skill: 'sharing',
    initial: () => ({ price: 0 }),
    check: priceCheck,
    hint: (bench) => {
      const p = priceProblem(bench.round, bench.level);
      return `Set aside £${p.fixed} first. Share the remaining pound coins equally over the ${p.count} bunches.`;
    },
    frame: priceFrame,
  },
  FA12: {
    title: 'Keep change for the next visitor',
    skill: 'sums',
    initial: () => ({ a1: 0, a2: 0, b1: 0, b2: 0 }),
    check: changeCheck,
    hint: (bench) => {
      const p = changeProblem(bench.round, bench.level);
      return `Keep £${p.next} ready for the next visitor. Use the remaining coins to make the difference between £${p.paid} paid and £${p.cost} spent.`;
    },
    frame: changeFrame,
  },
};
