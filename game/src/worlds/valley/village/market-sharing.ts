import * as T from 'three';
import type { Bench, Brief, Plan } from '../bay/glasshouse/types';
import type { Action, PlaceFrame } from '../contract';
import {
  action,
  apple,
  bean,
  bowl,
  box,
  brass,
  centred,
  chair,
  choose,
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
  vine,
  wagon,
  wood,
  worktable,
} from './market-art';

interface Seeds {
  total: number;
  beds: number;
}
const seeds: readonly (readonly Seeds[])[] = [
  [
    { total: 12, beds: 3 },
    { total: 6, beds: 2 },
    { total: 8, beds: 4 },
  ],
  [
    { total: 15, beds: 3 },
    { total: 16, beds: 4 },
    { total: 14, beds: 2 },
  ],
  [
    { total: 20, beds: 4 },
    { total: 18, beds: 3 },
    { total: 24, beds: 4 },
  ],
];
const seedProblem = (r: number, l: number) => choose(r, l, seeds);
function seedCounts(p: Plan, h: Seeds) {
  return Array.from({ length: h.beds }, (_, i) => Math.max(0, int(p[`b${i}`])));
}
function seedCheck(p: Plan, r: number, l: number) {
  const h = seedProblem(r, l),
    counts = seedCounts(p, h),
    sum = counts.reduce((a, v) => a + v, 0),
    left = h.total - sum,
    ok = counts.every((n) => n === h.total / h.beds) && left === 0;
  return {
    ok,
    skills: { sharing: ok },
    feedback: ok
      ? `${counts[0]} seeds in every bed. All ${h.total} have a place.`
      : sum < h.total
        ? `${left} ${left === 1 ? 'seed is' : 'seeds are'} still in the tray. Compare each furrow.`
        : sum > h.total
          ? 'There are only the seeds in the tray.'
          : `The furrows have ${counts.join(', ')} seeds. Move a seed from a longer row to a shorter one.`,
  };
}
function seedFrame(b: Bench): PlaceFrame {
  const h = seedProblem(b.round, b.level),
    counts = seedCounts(b.plan, h),
    sum = counts.reduce((a, v) => a + v, 0),
    scene = marketSquare('Market gardener’s bean beds'),
    actions: Action[] = [],
    beds: T.Group[] = [],
    sprouts: T.Group[][] = [],
    spacing = Math.min(1.52, 5.65 / h.beds);
  const gardener = neighbour(scene, 159, -3.1, -1.92, 0.93);
  gardener.root.rotation.y = 0.55;
  const tray = bowl(scene, 0, 0.18, 2.17, wood, 0.6);
  for (let i = 0; i < h.total - sum; i++)
    bean(
      tray,
      ((i % 5) - 2) * 0.16,
      0.23,
      (Math.floor(i / 5) - (Math.ceil((h.total - sum) / 5) - 1) / 2) * 0.14,
    );
  for (let i = 0; i < h.beds; i++) {
    const x = centred(i, h.beds, spacing),
      bed = group(scene, x, 0.1, -0.75);
    beds.push(bed);
    box(bed, darkWood, 0, 0.19, 0, spacing - 0.09, 0.38, 2.77);
    box(bed, '#916945', 0, 0.4, 0, spacing - 0.22, 0.08, 2.54);
    for (const s of [-1, 1]) box(bed, wood, s * (spacing / 2 - 0.1), 0.44, 0, 0.12, 0.14, 2.66);
    const amount = counts[i]!,
      rowSpace = 2.23 / Math.max(h.total / h.beds + 2, amount, 1);
    sprouts.push([]);
    for (let j = 0; j < amount; j++) {
      const z = -1.03 + j * rowSpace;
      if (b.tested || b.complete) {
        const g = vine(bed, 0, 0.455, z, 0.32);
        sprouts[i]!.push(g);
        if (!b.complete && !b.direct)
          actions.push(
            action(`VI01-return-${i}-${j}`, `Return seed from bed ${i + 1}`, g, () =>
              b.edit({ [`b${i}`]: amount - 1 }, 'seed transfer'),
            ),
          );
      } else {
        const token = bean(bed, 0, 0.44, z);
        if (!b.direct)
          actions.push(
            action(`VI01-return-${i}-${j}`, `Return seed from bed ${i + 1}`, token, () =>
              b.edit({ [`b${i}`]: amount - 1 }, 'seed transfer'),
            ),
          );
      }
    }
    plaque(bed, `Bed ${i + 1}`, 0, 0.49, 1.22, spacing - 0.14);
    if (!b.complete)
      actions.push(
        action(
          `VI01-bed-${i}`,
          `Put one seed in bed ${i + 1}`,
          bed,
          () => b.edit({ [`b${i}`]: amount + 1 }, b.direct ? 'direct allocation' : 'seed transfer'),
          true,
          sum >= h.total,
        ),
      );
    if (b.direct && !b.complete) {
      const g = knob(scene, x, 1.35, false);
      g.scale.setScalar(0.72);
      actions.push(
        action(
          `VI01-less-${i}`,
          `Remove one from bed ${i + 1}`,
          g,
          () => b.edit({ [`b${i}`]: amount - 1 }, 'direct allocation'),
          false,
          amount <= 0,
        ),
      );
    }
    if (b.complete && b.use === 1) {
      for (const end of [-1, 1])
        rod(bed, sage, new T.Vector3(-0.52, 0.47, end * 0.99), new T.Vector3(-0.44, 1.3, end * 0.99), 0.049);
      for (const end of [-1, 1])
        rod(bed, sage, new T.Vector3(0.52, 0.47, end * 0.99), new T.Vector3(0.44, 1.3, end * 0.99), 0.049);
      for (const end of [-1, 1])
        rod(bed, wood, new T.Vector3(-0.44, 1.3, end * 0.99), new T.Vector3(0.44, 1.3, end * 0.99), 0.05);
      sprouts[i]!.forEach((g) => g.scale.setScalar(1.95));
    }
  }
  const cart = wagon(scene, coralColour(), false);
  cart.position.set(2.83, 0.1, 2.13);
  if (b.complete) {
    actions.push(action('VI01-arches', 'Train the vines up arches', beds[0]!, () => b.play(1), true));
    actions.push(action('VI01-arrange', 'Arrange beds by the stalls', cart, () => b.play(2), true));
  }
  if (b.complete && b.use === 2)
    beds.forEach((g, i) => {
      g.position.z = -0.75 + (i % 2 ? 0.45 : -0.45);
      g.rotation.y = i % 2 ? 0.18 : -0.18;
    });
  return {
    scene,
    actions,
    focus: [0, 0.0, 7.4, 6.1],
    job: 'Beds with the same start',
    tools:
      b.direct && !b.complete
        ? [-1, 1].map((delta) => {
            const perBed = Math.min(...counts) + delta;
            return {
              id: 'VI01-each-' + delta,
              label: delta > 0 ? 'One more per bed' : 'One less per bed',
              instant: true,
              disabled: perBed < 0 || perBed * h.beds > h.total,
              run: () => b.edit(Object.fromEntries(counts.map((_, i) => ['b' + i, perBed])), 'seeds per bed'),
            };
          })
        : [],
    message: b.complete
      ? b.use === 1
        ? 'Your vines climb their new arches.'
        : b.use === 2
          ? 'The planted beds brighten the stalls.'
          : 'Every bed has the same start. Train vines or rearrange them.'
      : `Share ${h.total} bean seeds equally among ${h.beds} beds. ${b.direct ? 'Set all beds together or tap one. Now ' + counts.join(', ') + ' seeds.' : 'Tap a furrow to add a seed.'}`,
    animate(t) {
      gardener.gesture(t, b.complete ? 'cheer' : b.tested ? 'point' : 'idle');
      if (b.complete && b.use === 2)
        beds.forEach((g, i) => {
          const p = ease((t - i * 0.09) / 1.1);
          g.position.z = -0.75 + (i % 2 ? 0.45 : -0.45) * p;
          g.rotation.y = (i % 2 ? 0.18 : -0.18) * p;
        });
      if (b.tested || b.complete)
        sprouts.forEach((row, i) =>
          row.forEach((g, j) =>
            g.scale.setScalar(
              (b.complete && b.use === 1 ? 1.95 : 1) *
                (0.65 + 0.35 * ease((t - i * 0.12 - j * 0.045) / 0.85)),
            ),
          ),
        );
    },
  };
}
function coralColour() {
  return '#c9785d';
}

// Whole bread loaves are units of four identical quarter pieces. A half is two quarters, regardless of the cutter used.
interface Bread {
  loaves: number;
  people: number;
}
const breads: readonly (readonly Bread[])[] = [
  [
    { loaves: 3, people: 4 },
    { loaves: 2, people: 4 },
    { loaves: 3, people: 6 },
  ],
  [
    { loaves: 5, people: 4 },
    { loaves: 3, people: 3 },
    { loaves: 4, people: 8 },
  ],
  [
    { loaves: 7, people: 4 },
    { loaves: 6, people: 8 },
    { loaves: 5, people: 5 },
  ],
];
const bread = (r: number, l: number) => choose(r, l, breads);
function portions(p: Plan, h: Bread) {
  return Array.from(
    { length: h.people },
    (_, i) => 2 * Math.max(0, int(p[`h${i}`])) + Math.max(0, int(p[`q${i}`])),
  );
}
function breadCheck(p: Plan, r: number, l: number) {
  const h = bread(r, l),
    q = portions(p, h),
    total = q.reduce((a, v) => a + v, 0),
    ok = q.every((n) => n === (h.loaves * 4) / h.people) && total === h.loaves * 4;
  return {
    ok,
    skills: { fraction: ok },
    feedback: ok
      ? `Everyone has ${q[0]} quarters of a loaf and there is no bread left.`
      : q.some((n) => n !== q[0])
        ? 'The plates hold different amounts. Move a piece to a smaller portion.'
        : total < h.loaves * 4
          ? `${h.loaves * 4 - total} quarters of a loaf remain in the basket.`
          : 'The portions must use exactly the original loaves.',
  };
}
function breadPiece(
  parent: T.Object3D,
  x: number,
  y: number,
  z: number,
  quarters: number,
  colour = '#dca86b',
) {
  const g = group(parent, x, y, z);
  const angle = (Math.PI / 2) * quarters;
  const shape = new T.Shape();
  shape.moveTo(0, 0);
  shape.absarc(0, 0, 0.28, 0, angle, false);
  shape.lineTo(0, 0);
  const g1 = new T.ExtrudeGeometry(shape, {
    depth: 0.115,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.012,
    bevelSegments: 1,
    curveSegments: 10,
  });
  g1.rotateX(-Math.PI / 2);
  const mesh = new T.Mesh(g1, new T.MeshStandardMaterial({ color: colour, roughness: 0.9 }));
  g.add(mesh);
  return g;
}
function breadFrame(b: Bench): PlaceFrame {
  const h = bread(b.round, b.level),
    q = portions(b.plan, h),
    total = q.reduce((a, v) => a + v, 0),
    selected = b.plan.cutter === 1 ? 1 : 2,
    scene = marketSquare('Baker’s picnic cutting bench'),
    actions: Action[] = [];
  const baker = neighbour(scene, 111, -3.0, -1.98, 0.92);
  baker.root.rotation.y = 0.48;
  const table = worktable(scene, 0, -0.7, 5.82, 2.58, 0.56, wood);
  const tray = group(scene, 0, 0.13, 2.3);
  box(tray, darkWood, 0, 0.08, 0, 3.22, 0.16, 1.17);
  box(tray, linen, 0, 0.18, 0, 3.01, 0.07, 1.02);
  const rest = Math.max(0, h.loaves * 4 - total);
  for (let i = 0; i < Math.ceil(rest / 4); i++) {
    const p = breadPiece(tray, centred(i, Math.ceil(rest / 4), 0.48), 0.25, -0.14, Math.min(4, rest - i * 4));
  }
  const cols = Math.ceil(h.people / 2),
    rows = h.people > 4 ? 2 : 1,
    plates: T.Group[] = [];
  for (let i = 0; i < h.people; i++) {
    const x = rows === 1 ? centred(i, h.people, 1.32) : centred(i % cols, cols, 1.36),
      z = rows === 1 ? -0.7 : -1.28 + Math.floor(i / cols) * 1.27;
    const setting = plate(scene, x, 0.75, z, cream, 0.4);
    plates.push(setting);
    plaque(setting, `Place ${i + 1}`, 0, 0.1, 0.52, 0.68);
    const halves = Math.max(0, int(b.plan[`h${i}`])),
      quarters = Math.max(0, int(b.plan[`q${i}`]));
    for (let j = 0; j < halves; j++) {
      const p = breadPiece(setting, (j % 2) * 0.12, 0.09 + Math.floor(j / 2) * 0.11, -0.09, 2);
      p.rotation.y = j * Math.PI;
      if (!b.complete && !b.direct)
        actions.push(
          action(`VI02-half-back-${i}-${j}`, `Return half from place ${i + 1}`, p, () =>
            b.edit({ [`h${i}`]: halves - 1 }, 'bread cutter'),
          ),
        );
    }
    for (let j = 0; j < quarters; j++) {
      const p = breadPiece(setting, -0.17 + (j % 2) * 0.16, 0.2 + Math.floor(j / 2) * 0.1, 0.12, 1);
      p.rotation.y = (j * Math.PI) / 2;
      if (!b.complete && !b.direct)
        actions.push(
          action(`VI02-quarter-back-${i}-${j}`, `Return quarter from place ${i + 1}`, p, () =>
            b.edit({ [`q${i}`]: quarters - 1 }, 'bread cutter'),
          ),
        );
    }
    if (!b.complete && !b.direct)
      actions.push(
        action(
          `VI02-place-${i}`,
          `Put ${selected === 2 ? 'half' : 'quarter'} on place ${i + 1}`,
          setting,
          () =>
            b.edit(
              {
                [`${selected === 2 ? 'h' : 'q'}${i}`]: (selected === 2 ? halves : quarters) + 1,
              },
              'bread plate',
            ),
          true,
          total + selected > h.loaves * 4,
        ),
      );
  }
  if (!b.complete && !b.direct)
    for (const n of [2, 1]) {
      const obj = group(scene, n === 2 ? -2.55 : 2.55, 0.14, 2.29);
      box(obj, selected === n ? teal : wood, 0, 0.12, 0, 0.95, 0.23, 0.92);
      const sample = breadPiece(obj, 0, 0.26, 0, n);
      plaque(obj, n === 2 ? 'Half' : 'Quarter', 0, 0.27, 0.44, 0.93);
      actions.push(
        action(
          n === 2 ? 'VI02-half' : 'VI02-quarter',
          `${n === 2 ? 'Half' : 'Quarter'} cutter`,
          obj,
          () => b.edit({ cutter: n }, 'cutter choice'),
          true,
          false,
          selected === n,
        ),
      );
    }
  if (b.direct && !b.complete) {
    const direct = int(b.plan.direct);
    for (const delta of [-1, 1]) {
      const g = knob(scene, delta * 2.43, 2.37, delta > 0);
      const next = direct + delta;
      actions.push(
        action(
          delta > 0 ? 'VI02-more' : 'VI02-less',
          `${delta > 0 ? '+' : '−'}1 quarter each (${direct})`,
          g,
          () => {
            const p: Plan = { direct: next };
            for (let i = 0; i < h.people; i++) {
              p[`h${i}`] = Math.floor(next / 2);
              p[`q${i}`] = next % 2;
            }
            b.edit(p, 'direct fraction');
          },
          true,
          next < 0 || next * h.people > h.loaves * 4,
        ),
      );
    }
  }
  const picnic = wagon(scene, red, false);
  picnic.position.set(2.93, 0.12, 1.4);
  if (b.complete) {
    actions.push(action('VI02-fillings', 'Choose picnic fillings', table, () => b.play(1), true));
    actions.push(action('VI02-picnic', 'Carry the picnic to the musicians', picnic, () => b.play(2), true));
    if (b.use === 1)
      for (const p of plates) for (const i of [-1, 0, 1]) apple(p, i * 0.12, 0.16, -0.13, gold);
  }
  return {
    scene,
    actions,
    focus: [0, 0.0, 7.5, 6.2],
    job: 'Bread for the bench',
    message: b.complete
      ? b.use === 1
        ? 'Your equal portions have tasty fillings.'
        : b.use === 2
          ? 'The picnic is heading to the musicians.'
          : 'Equal bread for everyone. Choose fillings or take the basket out.'
      : `Share ${h.loaves} identical loaves equally among ${h.people} people, with none left. ${b.direct ? 'Set equal quarter shares.' : 'Choose half or quarter, then tap a plate.'}`,
    animate(t) {
      baker.gesture(t, b.complete ? 'cheer' : b.tested ? 'point' : 'idle');
      if (b.complete && b.use === 2) {
        picnic.position.x = T.MathUtils.lerp(2.93, -2.93, ease(t / 2.1));
        picnic.rotation.y = Math.PI;
      }
    },
  };
}

interface Apples {
  guests: readonly [number, number];
  total: number;
  extra: number;
}
const apples: readonly (readonly Apples[])[] = [
  [
    { guests: [3, 5], total: 10, extra: 2 },
    { guests: [2, 4], total: 8, extra: 2 },
    { guests: [4, 3], total: 9, extra: 2 },
  ],
  [
    { guests: [5, 6], total: 14, extra: 3 },
    { guests: [4, 6], total: 12, extra: 2 },
    { guests: [3, 7], total: 13, extra: 3 },
  ],
  [
    { guests: [6, 8], total: 17, extra: 3 },
    { guests: [4, 8], total: 16, extra: 3 },
    { guests: [7, 5], total: 16, extra: 3 },
  ],
];
const appleProblem = (r: number, l: number) => choose(r, l, apples);
function appleCheck(p: Plan, r: number, l: number) {
  const h = appleProblem(r, l),
    n = [int(p.a), int(p.b)],
    sum = n[0]! + n[1]!,
    needs = n.every((v, i) => v >= h.guests[i]!),
    spares = n.every((v, i) => v <= h.guests[i]! + h.extra),
    ok = sum === h.total && needs && spares;
  return {
    ok,
    skills: { sharing: ok },
    feedback: ok
      ? `All ${h.total} apples are shared. Every guest can eat, and both reserve bowls fit.`
      : !needs
        ? `The ${n[0]! < h.guests[0] ? 'first' : 'second'} table has an empty setting.`
        : !spares
          ? `A reserve bowl may keep at most ${h.extra} extra apples.`
          : `${h.total - sum} apples still need a table.`,
  };
}
function appleFrame(b: Bench): PlaceFrame {
  const h = appleProblem(b.round, b.level),
    counts = [int(b.plan.a), int(b.plan.b)],
    sum = counts[0]! + counts[1]!,
    scene = marketSquare('Two picnic tables and apple cart'),
    actions: Action[] = [],
    tables: T.Group[] = [],
    reservoir: T.Group[] = [];
  const people = [neighbour(scene, 31, -3.25, -2.38, 0.86), neighbour(scene, 43, 3.25, -2.38, 0.86)];
  people[0]!.root.rotation.y = 0.6;
  people[1]!.root.rotation.y = -0.6;
  for (let i = 0; i < 2; i++) {
    const x = i === 0 ? -1.6 : 1.6,
      t = worktable(scene, x, -0.75, 2.75, 2.72, 0.54, i ? blueWood() : wood);
    tables.push(t);
    const guests = h.guests[i]!,
      n = counts[i]!;
    for (let j = 0; j < guests; j++) {
      const xx = x + ((j % 2) - 0.5) * 1.17,
        z = -0.75 + centred(Math.floor(j / 2), Math.ceil(guests / 2), 0.63);
      const dish = plate(scene, xx, 0.74, z, cream, 0.24);
      if (j < n && (b.tested || b.complete)) apple(dish, 0, 0.09, 0, j % 2 ? gold : coralColour());
      else if (b.tested && j >= n) box(dish, red, 0, 0.085, 0, 0.24, 0.026, 0.05);
      chair(
        scene,
        xx + (j % 2 ? 1 : -1) * 0.82,
        z,
        i ? teal : wood,
        j % 2 ? -Math.PI / 2 : Math.PI / 2,
      ).scale.setScalar(0.65);
    }
    const reserve = bowl(scene, x, 0.8, 0.93, wood, 0.43);
    reservoir.push(reserve);
    const inBowl = b.tested || b.complete ? Math.max(0, n - guests) : n;
    for (let j = 0; j < inBowl; j++)
      if (!(b.complete && b.use === 2))
        apple(
          reserve,
          ((j % 3) - 1) * 0.17,
          0.23 + Math.floor(j / 6) * 0.12,
          ((Math.floor(j / 3) % 2) - 0.5) * 0.18,
          j % 2 ? gold : coralColour(),
        );
    if (!b.complete) {
      actions.push(
        action(
          `VI03-table-${i}`,
          `Send apple to table ${i + 1} (${guests} guests)`,
          reserve,
          () => b.edit({ [i === 0 ? 'a' : 'b']: n + 1 }, b.direct ? 'direct allocation' : 'apple bowl'),
          true,
          sum >= h.total,
        ),
      );
      const g = knob(scene, x + 0.64 * (i ? 1 : -1), 2.24, false);
      actions.push(
        action(
          `VI03-return-${i}`,
          `Return an apple from table ${i + 1}`,
          g,
          () => b.edit({ [i === 0 ? 'a' : 'b']: n - 1 }, 'return apple'),
          true,
          n <= 0,
        ),
      );
    }
  }
  const basket = bowl(scene, 0, 0.15, 2.3, wood, 0.6);
  for (let i = 0; i < h.total - sum; i++)
    apple(
      basket,
      ((i % 4) - 1.5) * 0.16,
      0.24,
      ((Math.floor(i / 4) % 2) - 0.5) * 0.19,
      i % 3 ? coralColour() : gold,
    );
  if (b.complete) {
    actions.push(action('VI03-serve', 'Hand out the apples', tables[0]!, () => b.play(1), true));
    actions.push(action('VI03-bake', 'Bake with the extra apples', reservoir[1]!, () => b.play(2), true));
    if (b.use === 2) {
      const p = group(scene, 0, 0.18, 2.3);
      cylinder(p, darkWood, 0, 0.09, 0, 0.49, 0.17, 0.44, 24);
      cylinder(p, gold, 0, 0.21, 0, 0.46, 0.08, 0.46, 24);
      for (let i = 0; i < 5; i++) box(p, linen, (i - 2) * 0.16, 0.264, 0, 0.05, 0.027, 0.77);
    }
  }
  return {
    scene,
    actions,
    focus: [0, 0.1, 7.8, 6.35],
    job: 'Enough for each table',
    tools:
      b.direct && !b.complete
        ? [-1, 1].map((delta) => {
            const first = counts[0]! + delta;
            return {
              id: 'VI03-split-' + delta,
              label: delta > 0 ? 'More for table 1' : 'More for table 2',
              instant: true,
              disabled: first < 0 || first > h.total,
              run: () => b.edit({ a: first, b: h.total - first }, 'complementary shares'),
            };
          })
        : [],
    message: b.complete
      ? b.use === 2
        ? 'The extras are in a pie basket.'
        : 'Every guest has fruit.'
      : `Table 1 has ${h.guests[0]} guests, table 2 has ${h.guests[1]}. Share all ${h.total} apples, up to ${h.extra} extras per table.${b.direct ? ' Split the whole basket. Now ' + counts.join(' and ') + '.' : ''}`,
    animate(t) {
      people.forEach((v) => v.gesture(t, b.complete ? 'cheer' : b.tested ? 'point' : 'idle'));
      if (b.complete && b.use === 1)
        reservoir.forEach((g, i) => (g.rotation.z = Math.sin(ease((t - i * 0.13) / 0.8) * Math.PI) * 0.12));
    },
  };
}
function blueWood() {
  return '#9bada2';
}

export const sharingMarket: Record<string, Brief> = {
  VI01: {
    title: 'Beds with the same start',
    skill: 'sharing',
    initial: (r, l) =>
      Object.fromEntries(Array.from({ length: seedProblem(r, l).beds }, (_, i) => [`b${i}`, 0])),
    check: seedCheck,
    hint: () => 'Give one seed to each bed, then start another round. Compare the rows side by side.',
    frame: seedFrame,
  },
  VI02: {
    title: 'Bread for the bench',
    skill: 'fraction',
    initial: (r, l) => ({
      cutter: 2,
      direct: 0,
      ...Object.fromEntries(
        Array.from({ length: bread(r, l).people * 2 }, (_, i) => [
          `${i % 2 ? 'q' : 'h'}${Math.floor(i / 2)}`,
          0,
        ]),
      ),
    }),
    check: breadCheck,
    hint: () => 'A half is two quarters of the same loaf. Give everyone equal pieces and count what remains.',
    frame: breadFrame,
  },
  VI03: {
    title: 'Enough for each table',
    skill: 'sharing',
    initial: () => ({ a: 0, b: 0 }),
    check: appleCheck,
    hint: () =>
      'First cover every place setting with one apple. Then share the extras between the reserve bowls.',
    frame: appleFrame,
  },
};
