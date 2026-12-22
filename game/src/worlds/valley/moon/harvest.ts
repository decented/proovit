import * as T from 'three';
import type { Bench } from '../bay/glasshouse/types';
import type { Action } from '../contract';
import { plaque } from '../bay/glasshouse/measure-art';
import { ball, box, cyl, group } from './art';
import { action, colours as c, ease, int, knob, plate } from './mission-art';

// Free-play supply flow for MO06. Masks use one bit per crop.
type Supplies = {
  day: number;
  aboard: number;
  landed: number;
  at: number;
  from: number;
  since: number;
  fresh: number;
  sent: number;
};
interface Week {
  days: number;
  sizes: readonly number[];
  lengths: readonly number[];
}
const names = ['lettuce', 'radish', 'strawberry'];
const bands = [c.green, 0xb95e8d, 0xdf684f];
const crops = [0, 1, 2];
const AT_LANDER = 9;
const RADIUS = 0.13;
const RAIL_TOP = 0.1775;
const TRACK_Z = -2.98;
const HOME_X = 2.98;
const LANDER_X = -3;
const MOVE = 0.7;
const UNLOAD = 1.45;
const bayX = (i: number) => (i - 1) * 1.65;

const has = (mask: number, i: number) => (mask & (1 << i)) !== 0;
const ripe = (finish: readonly number[], day: number) =>
  crops.reduce((mask, i) => (finish[i]! <= day ? mask | (1 << i) : mask), 0);

function read(b: Bench, finish: readonly number[], days: number): Supplies {
  const empty = { day: 0, aboard: 0, landed: 0, at: 0, from: 0, since: 0, fresh: 0, sent: 0 };
  if (!b.complete || !b.use || int(b.plays) < 1) return empty;
  const raw = b.supplies;
  const small = (v: number | undefined) => T.MathUtils.clamp(int(v), 0, 1440);
  if (raw && Number.isSafeInteger(raw.day)) {
    const day = Math.min(days, small(raw.day));
    const landed = small(raw.landed) & ripe(finish, day);
    const aboard = small(raw.aboard) & ripe(finish, day) & ~landed;
    const station = (v: number | undefined) => (small(v) === AT_LANDER ? AT_LANDER : Math.min(days, small(v)));
    return {
      day,
      landed,
      aboard,
      at: station(raw.at),
      from: station(raw.from),
      since: Math.min(day, small(raw.since)),
      fresh: small(raw.fresh) & (aboard | landed),
      sent: small(raw.sent) & landed,
    };
  }
  // Saves made before supplies existed only record the last use and play count.
  if (b.use === 2) return { ...empty, day: days, since: days, landed: 7, at: AT_LANDER, from: AT_LANDER };
  const day = ((b.plays - 1) % days) + 1;
  return { ...empty, day, since: day, aboard: ripe(finish, day), at: day, from: day };
}

function advance(s: Supplies, finish: readonly number[], days: number): Supplies | null {
  const replant = s.day >= days;
  if (replant && s.aboard) return null;
  const day = replant ? 1 : s.day + 1;
  const landed = replant ? 0 : s.landed;
  const fresh = ripe(finish, day) & ~(landed | s.aboard);
  return { day, landed, aboard: s.aboard | fresh, fresh, sent: 0, at: day, from: s.at, since: replant ? 0 : s.day };
}

function deliver(s: Supplies, days: number): Supplies {
  const trip = { aboard: 0, at: AT_LANDER, from: s.at };
  if (s.aboard)
    return { ...trip, day: s.day, since: s.day, landed: s.landed | s.aboard, sent: s.aboard, fresh: 0 };
  const replant = s.landed === 7;
  const fresh = 7 & ~(replant ? 0 : s.landed);
  return { ...trip, day: days, since: replant ? 0 : s.day, landed: 7, sent: fresh, fresh };
}

function produce(scene: T.Group, i: number, count: number) {
  const bundle = group(scene);
  bundle.name = `mo06-bundle-${i}`;
  bundle.userData = { crop: names[i], count };
  // Travelling bundle: one big vegetable behind an upright tab with a pip per space.
  const g = group(bundle);
  g.name = 'mo06-packed';
  box(g, 0, 0.02, 0, 0.24, 0.04, 0.3, [0xd4f04a, 0xff72b0, 0xff7a3d][i]!);
  const veg = group(g, 0, 0, -0.04);
  veg.name = `mo06-veg-${names[i]}`;
  if (i === 0) {
    cyl(veg, 0, 0.14, 0, 0.05, 0.07, 0.2, 0x8dca69, 8);
    for (const [x, z] of [[-0.06, 0], [0.06, 0], [0, -0.05], [0, 0.05]] as const)
      ball(veg, x, 0.27, z, 0.06, 0xb5e83f, 10).scale.y = 0.8;
    ball(veg, 0, 0.32, 0, 0.09, 0xe8ff8a, 10);
  }
  if (i === 1) {
    cyl(veg, 0, 0.085, 0, 0.06, 0.012, 0.09, 0xfff4e8, 8);
    ball(veg, 0, 0.22, 0, 0.11, 0xff4f9a, 12);
    for (const side of [-1, 1]) box(veg, side * 0.05, 0.38, 0, 0.055, 0.17, 0.05, 0x2f7d46).rotation.z = -side * 0.4;
  }
  if (i === 2) {
    cyl(veg, 0, 0.19, 0, 0.115, 0.02, 0.3, 0xff3b30, 12);
    cyl(veg, 0, 0.355, 0, 0.07, 0.12, 0.035, 0x3f9b52, 6);
    box(veg, 0, 0.4, 0, 0.035, 0.07, 0.035, 0x3f9b52);
    for (const [x, y] of [[-0.04, 0.29], [0.04, 0.29], [0, 0.24]] as const)
      box(veg, x, y, 0.09, 0.022, 0.022, 0.022, 0xffe36a);
  }
  box(g, 0, 0.14, 0.125, 0.24, 0.2, 0.03, c.cream);
  const rows = Math.ceil(count / 3);
  const gap = Math.min(0.07, 0.14 / rows);
  for (let j = 0; j < count; j++) {
    const row = Math.floor(j / 3);
    const inRow = Math.min(3, count - row * 3);
    const x = ((j % 3) - (inRow - 1) / 2) * 0.075;
    const y = 0.15 + ((rows - 1) / 2 - row) * gap;
    box(g, x, y, 0.145, 0.052, gap * 0.72, 0.02, c.navy).name = 'mo06-pip';
  }
  // Unpack the small travelling bundle into one visible item per growing space.
  const loose = group(bundle);
  for (let j = 0; j < count; j++) {
    const x = (j % 3 - 1) * .4, z = Math.floor(j / 3) * .39 - .34;
    const fruit = ball(loose, x, .16, z, .17, [0x86c847, 0xda5283, 0xf14433][i]!, 12);
    fruit.name = 'unpacked crop';
    fruit.scale.y = i === 0 ? .93 : 1.09;
    for (const side of [-1, 1]) {
      const leaf = ball(loose, x + side * .066, i ? .335 : .235, z, .08, i ? 0x428860 : 0x579638, 8);
      leaf.scale.set(1.06, .48, 1.42);
      leaf.rotation.z = side * .45;
    }
  }
  plate(loose, count, 0, .06, .48, .32);
  return { bundle, packed: g, loose };
}

function harvestWagon(scene: T.Group) {
  const g = group(scene, HOME_X, RAIL_TOP, TRACK_Z);
  g.name = 'mo06-wagon';
  box(g, 0, 0.2, 0, 0.92, 0.1, 0.56, c.dark);
  box(g, 0, 0.27, 0, 0.9, 0.04, 0.56, c.teal).name = 'mo06-deck';
  for (const side of [-1, 1]) {
    box(g, 0, 0.34, side * 0.27, 0.9, 0.11, 0.04, c.teal);
    box(g, side * 0.43, 0.34, 0, 0.04, 0.11, 0.58, c.silver);
  }
  // Bridge the gap between both wheel hubs and the floor of the crate.
  for (const x of [-0.3, 0.3]) {
    const shaft = cyl(g, x, RADIUS, 0, 0.04, 0.04, 0.72, c.dark, 10);
    shaft.rotation.x = Math.PI / 2;
    shaft.name = 'mo06-axle';
  }
  const wheels: T.Group[] = [];
  for (const x of [-0.3, 0.3])
    for (const side of [-1, 1]) {
      const wheel = group(g, x, RADIUS, side * 0.36);
      wheel.name = 'mo06-wheel';
      cyl(wheel, 0, 0, 0, RADIUS, RADIUS, 0.08, c.navy, 24).rotation.x = Math.PI / 2;
      box(wheel, 0, 0, side * 0.045, 0.2, 0.03, 0.012, c.silver);
      box(wheel, 0, 0, side * 0.045, 0.03, 0.2, 0.012, c.silver);
      wheels.push(wheel);
    }
  return { g, wheels };
}

function landerBay(scene: T.Group, complete: boolean) {
  for (const side of [-1, 1]) {
    const rail = box(scene, 0, 0.155, TRACK_Z + side * 0.36, 6.9, 0.045, 0.07, c.silver);
    rail.name = 'mo06-rail';
  }
  for (let x = -3.25; x <= 3.25; x += 0.5) box(scene, x, 0.144, TRACK_Z, 0.12, 0.022, 0.84, c.metal);
  if (complete) {
    box(scene, 0, .19, 2.21, 4.89, .115, 1.52, c.navy).name = 'mo06-shelf';
    for (const i of crops) {
      box(scene, bayX(i), .27, 2.21, 1.45, .05, 1.46, bands[i]!);
      box(scene, bayX(i), .32, 2.21, 1.33, .05, 1.36, c.dark);
    }
  }
  const lander = group(scene, -3.25, 0.14, 2.21);
  lander.visible = complete;
  lander.name = 'mo06-lander';
  cyl(lander, 0, 0.42, 0, 0.18, 0.29, 0.45, c.silver, 12);
  box(lander, 0, 0.45, 0.245, 0.2, 0.15, 0.04, 0x80ccd1);
  cyl(lander, 0, 0.72, 0, 0.02, 0.02, 0.18, c.gold, 8);
  for (const x of [-0.25, 0.25])
    for (const z of [-0.22, 0.22]) box(lander, x, 0.12, z, 0.07, 0.24, 0.07, c.gold);
  return lander;
}

// A sibling of the wagon that follows it, so the wagon keeps its own bounds.
function manifestSign(scene: T.Group, sizes: readonly number[]) {
  const g = group(scene, HOME_X, 0, TRACK_Z);
  g.name = 'mo06-manifest';
  const foot = new T.Vector3(0, RAIL_TOP + 0.3, -0.28);
  const head = new T.Vector3(0, 1.8, -0.55);
  const span = head.clone().sub(foot);
  const mid = foot.clone().add(head).multiplyScalar(0.5);
  const mast = cyl(g, mid.x, mid.y, mid.z, 0.025, 0.025, span.length(), c.dark, 8);
  mast.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), span.normalize());
  const board = group(g, 0, 1.85, -0.5);
  board.rotation.x = Math.PI / 4;
  const rows = crops.map((i) => {
    const row = group(board);
    row.name = `mo06-manifest-row-${i}`;
    const text = `${names[i]} × ${sizes[i]}`;
    row.userData = { text };
    box(row, 0, -0.05, 0, 4.1, 0.04, 0.82, c.navy);
    plaque(row, text, 0, 0, 0, 4, 560, 0.78);
    return row;
  });
  // Active lines close up, with the lowest one always at the head of the mast.
  const place = (x: number) => {
    g.position.x = x;
    const shown = rows.filter((row) => row.visible);
    shown.forEach((row, k) => (row.position.z = -(shown.length - 1 - k) * 0.82));
    g.visible = shown.length > 0;
  };
  return { rows, place };
}

export function nurseryDelivery(scene: T.Group, b: Bench, week: Week, dayX: (day: number) => number, dayWidth: number) {
  const finish = crops.map((i) => T.MathUtils.clamp(int(b.plan[`s${i}`]) + week.lengths[i]! - 1, 1, week.days));
  const state = read(b, finish, week.days);
  const lander = landerBay(scene, b.complete);
  const wagon = harvestWagon(scene);

  // Plants on a finish day are the only ones picked. Earlier days stay as history.
  scene.updateMatrixWorld(true);
  const plants = crops.map((i) => {
    const found: T.Object3D[] = [];
    scene.traverse((o) => {
      if (o.name === `mo06-plant-${i}-${finish[i]}`) found.push(o);
    });
    return found;
  });
  const sources = crops.map((i) => {
    const sum = new T.Vector3();
    for (const plant of plants[i]!) sum.add(plant.getWorldPosition(new T.Vector3()));
    if (!plants[i]!.length) return new T.Vector3(dayX(finish[i]!), 0.65, -0.65);
    return sum.divideScalar(plants[i]!.length).add(new T.Vector3(0, 0.1, 0));
  });
  const stubs = crops.map((i) =>
    plants[i]!.map((plant) => {
      const p = plant.getWorldPosition(new T.Vector3());
      return box(scene, p.x, p.y + 0.02, p.z, 0.2, 0.025, 0.035, c.cream);
    }),
  );
  const bundles = crops.map((i) => produce(scene, i, week.sizes[i]!));
  const manifest = manifestSign(scene, week.sizes);

  // The calendar is the plan: dashed columns are still ahead, gold rails are today.
  const today = group(scene, 0, 0.55, -0.65);
  today.name = 'mo06-today';
  for (const side of [-1, 1]) box(today, side * (dayWidth / 2 - 0.065), 0, 0, 0.1, 0.035, 3.24, c.gold);
  const planned = Array.from({ length: week.days }, (_, d) => {
    const g = group(scene, dayX(d + 1), 0.545, -0.65);
    for (const side of [-1, 1])
      for (let j = 0; j < 5; j++)
        box(g, side * (dayWidth / 2 - 0.065), 0, (j - 2) * 0.62, 0.085, 0.015, 0.25, c.navy);
    return g;
  });

  const stationX = (at: number) => (at === AT_LANDER ? LANDER_X : at ? dayX(at) : HOME_X);
  const legs: { start: number; length: number; a: number; z: number; day: number }[] = [];
  const picks: (number | undefined)[] = [];
  const drops: (number | undefined)[] = [];
  let clock = 0;
  let x = stationX(state.from);
  const drive = (to: number, day: number) => {
    const length = to === x ? 0 : Math.max(0.6, Math.abs(to - x) / 2.2);
    legs.push({ start: clock, length, a: x, z: to, day });
    clock += length;
    x = to;
  };
  const pick = (i: number) => {
    picks[i] = clock;
    clock += MOVE;
  };
  const fresh = crops.filter((i) => has(state.fresh, i)).sort((i, j) => finish[i]! - finish[j]!);
  if (state.at === AT_LANDER) {
    for (const i of fresh) {
      drive(dayX(finish[i]!), finish[i]!);
      pick(i);
    }
    drive(LANDER_X, state.day);
    for (const i of crops)
      if (has(state.sent, i)) {
        drops[i] = clock;
        clock += UNLOAD;
      }
  } else {
    drive(stationX(state.at), state.day);
    fresh.forEach(pick);
  }
  const duration = clock;
  scene.userData.duration = duration;

  const crate = new T.Vector3();
  const shelf = new T.Vector3();
  const apply = (t: number) => {
    let cart = stationX(state.from);
    let day = state.since;
    for (const leg of legs) {
      if (t < leg.start) break;
      const u = leg.length ? ease((t - leg.start) / leg.length) : 1;
      cart = T.MathUtils.lerp(leg.a, leg.z, u);
      if (t >= leg.start + leg.length) day = leg.day;
    }
    wagon.g.position.x = cart;
    for (const wheel of wagon.wheels) wheel.rotation.z = -cart / RADIUS;
    today.visible = b.complete && day > 0;
    if (day > 0) today.position.x = dayX(day);
    planned.forEach((g, d) => (g.visible = b.complete && d + 1 > day));
    // Room taken on the deck. It opens early, so it is clear before a new crop lands.
    const room = crops.map((i) => {
      if (!has(state.aboard | state.sent, i)) return 0;
      const start = picks[i];
      return start === undefined ? 1 : ease(T.MathUtils.clamp((t - start) / (MOVE / 2), 0, 1));
    });
    for (const i of crops) {
      const start = picks[i];
      const drop = drops[i];
      const { bundle: item, packed, loose } = bundles[i]!;
      loose.visible = has(state.landed, i) && (drop === undefined || t >= drop + UNLOAD);
      packed.visible = !loose.visible;
      const picked = has(state.aboard | state.landed, i) && (start === undefined || t >= start);
      item.visible = picked;
      manifest.rows[i]!.visible = b.complete && picked && !loose.visible;
      for (const plant of plants[i]!) plant.visible = !picked;
      for (const stub of stubs[i]!) stub.visible = picked;
      let left = 0;
      let right = 0;
      for (const j of crops) {
        if (j < i) left += room[j]!;
        if (j > i) right += room[j]!;
      }
      const load = 1 + left + right;
      const fit = (one: number, two: number, three: number) =>
        load < 2 ? T.MathUtils.lerp(one, two, load - 1) : T.MathUtils.lerp(two, three, load - 2);
      const offset = (left - right) * T.MathUtils.lerp(0.21, 0.14, T.MathUtils.clamp(load - 2, 0, 1));
      packed.scale.set(fit(1.9, 1.45, 1), fit(1.5, 1.25, 1), fit(1.6, 1.3, 1));
      crate.set(cart + offset, RAIL_TOP + 0.29, TRACK_Z);
      shelf.set(bayX(i), .345, 2.21);
      let u = 1;
      if (start !== undefined && t < start + MOVE) {
        u = ease((t - start) / MOVE);
        item.position.lerpVectors(sources[i]!, crate, u);
      } else if (has(state.landed, i) && (drop === undefined || t >= drop)) {
        u = drop === undefined ? 1 : ease((t - drop) / UNLOAD);
        item.position.lerpVectors(crate.setX(LANDER_X + offset), shelf, u);
      } else item.position.copy(crate);
      item.position.y += Math.sin(u * Math.PI) * 1.05;
    }
    manifest.place(cart);
  };
  // Build in the finished pose, so reduced motion needs no animation.
  apply(duration);

  const actions: Action[] = [];
  if (b.complete) {
    const next = advance(state, finish, week.days);
    const control = knob(scene, 3.25, 2.21, true);
    actions.push(
      action(
        'mo06-harvest',
        !next ? 'Deliver before replanting' : state.day >= week.days ? 'Replant: day 1' : 'Next day + pick',
        () => {
          const value = advance(read(b, finish, week.days), finish, week.days);
          if (value) b.play(1, value);
        },
        control,
        true,
        !next,
      ),
      action(
        'mo06-deliver',
        state.aboard ? 'Deliver crate' : state.landed === 7 ? 'Next week + deliver' : 'Finish week + deliver',
        () => b.play(2, deliver(read(b, finish, week.days), week.days)),
        lander,
        true,
      ),
    );
  }
  const list = (mask: number) =>
    crops
      .filter((i) => has(mask, i))
      .map((i) => `${names[i]} (${week.sizes[i]} spaces)`)
      .join(', ');
  const status = !state.day
    ? 'The week fits. Pick day by day, or finish the whole week and deliver.'
    : state.aboard
      ? `Day ${state.day}. Ripe for pickup: ${list(state.aboard)}.`
      : state.at === AT_LANDER
        ? `Day ${state.day}. For the lander: ${list(state.landed)}.`
        : `Day ${state.day}. The crate is empty.`;
  return {
    actions,
    message: `${status} Trays show deliveries.`,
    animate: (t: number) => apply(Math.max(0, t)),
  };
}
