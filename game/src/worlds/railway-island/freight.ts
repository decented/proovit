import * as T from 'three';
import type { Action, PlaceFrame } from '../valley/contract';
import type { Bench, Brief, Plan } from '../valley/bay/glasshouse/types';
import {
  railLand,
  straightRail,
  loadBed,
  engineOnly,
  rollBed,
  cratePackets,
  clock,
  miniatureRail,
  box,
  cylinder,
  group,
  cream,
  navy,
  red,
  brass,
  darkWood,
  wood,
  teal,
  quayCrate,
  metres,
  plaque,
  deckLine,
  rod,
  seedPot,
  railGreen,
  slate,
  yellow,
} from './freight-art';

function pick<T>(round: number, level: number, examples: readonly T[]): T {
  return examples[(round + (level - 1) * 2) % examples.length]!;
}
function safe(n: number | undefined, max: number, def = 0) {
  return Number.isSafeInteger(n) && n! >= 0 && n! <= max ? n! : def;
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
function time(n: number) {
  return String(Math.floor(n / 60) % 24).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
}
const bays = ['a', 'b', 'c', 'd'] as const;
function seedsProblem(round: number, level: number) {
  return pick(round, level, [
    { total: 17, cap: 5 },
    { total: 13, cap: 4 },
    { total: 22, cap: 6 },
  ]);
}
function seedsResult(plan: Plan, round: number, level: number) {
  const p = seedsProblem(round, level);
  const loads = bays.map((k) => plan[k] ?? 0);
  const filled = loads.filter((n) => n > 0);
  const sum = loads.reduce((a, b) => a + b, 0);
  const valid = loads.every((n) => Number.isSafeInteger(n) && n >= 0 && n <= p.cap);
  const packed = valid && filled.length > 0 && filled.slice(0, -1).every((n) => n === p.cap);
  return { ...p, loads, sum, packed, ok: packed && sum === p.total };
}
function seedsCheck(plan: Plan, round: number, level: number) {
  const r = seedsResult(plan, round, level);
  return {
    ok: r.ok,
    skills: { groups: r.ok },
    feedback: r.ok
      ? 'Every seed packet is secured. Only the last crate is part full.'
      : r.sum < r.total
        ? `${r.total - r.sum} seed packets are still waiting on the dock. Bring another crate.`
        : r.sum > r.total
          ? `The crates ask for ${r.sum - r.total} packets more than the seed order contains.`
          : 'Only the last occupied crate may be part full. Fill the earlier crates.',
  };
}
function seedsFrame(bench: Bench): PlaceFrame {
  const r = seedsResult(bench.plan, bench.round, bench.level);
  const scene = railLand('Seed freight shed', true);
  const actions: Action[] = [];
  straightRail(scene, -1.6);
  const consist = group(scene, 0, 0, -1.6);
  const wagon = loadBed(consist, 4, 5.65);
  const engine = engineOnly(consist, 0.54);
  engine.position.set(4.08, 0, 0);
  const stop = safe(bench.plan.stop, r.cap, r.cap);
  for (const [i, key] of bays.entries()) {
    const dock = group(wagon, (i - 1.5) * 1.4, 0.82, 0);
    if (r.loads[i]) dock.add(cratePackets(dock, r.loads[i]!, r.cap));
    else {
      box(dock, '#dcc697', 0, 0.08, 0, 1.12, 0.14, 0.79);
      for (const s of [-1, 1]) box(dock, cream, s * 0.49, 0.17, 0, 0.05, 0.08, 0.7);
    }
    metres(dock, r.loads[i]!, 0, 0.17, 0.58, 0.3);
    if (!bench.complete && !bench.direct)
      actions.push(
        action(
          `RA01-bay-${i + 1}`,
          r.loads[i]
            ? `Unload crate ${i + 1} with ${r.loads[i]} packets`
            : `${bench.direct ? 'Enter' : 'Load crate with'} ${stop} packets in bay ${i + 1}`,
          dock,
          () =>
            bench.edit({ [key]: r.loads[i] ? 0 : stop }, bench.direct ? 'crate manifest' : 'packing stop'),
          r.loads[i]! > 0,
        ),
      );
  }
  const seedStack = group(scene, -3.2, 0, 0.51);
  box(seedStack, darkWood, 0, 0.12, 0, 2.35, 0.22, 0.98);
  box(seedStack, wood, 0, 0.27, 0, 2.25, 0.09, 0.92);
  const remaining = Math.max(0, r.total - r.sum);
  for (let i = 0; i < remaining; i++) {
    const x = ((i % 6) - 2.5) * 0.32,
      z = ((Math.floor(i / 6) % 3) - 1) * 0.27;
    box(seedStack, '#d5b770', x, 0.39 + Math.floor(i / 18) * 0.11, z, 0.27, 0.16, 0.23);
    box(seedStack, '#6c995c', x, 0.48 + Math.floor(i / 18) * 0.11, z, 0.09, 0.025, 0.13);
  }
  plaque(seedStack, remaining + ' waiting', 0, 0.38, 0.74, 1.46);
  if (!bench.complete && bench.direct) {
    const full = r.loads.filter((n) => n === r.cap).length;
    const part = r.loads.find((n) => n > 0 && n < r.cap) ?? 0;
    function setManifest(count: number, remainder: number) {
      const patch: Plan = {};
      for (const [i, key] of bays.entries()) patch[key] = i < count ? r.cap : i === count ? remainder : 0;
      bench.edit(patch, 'quotient and remainder');
    }
    for (const [i, row] of [
      { id: 'full', caption: 'Full crates', value: full, limit: part ? 3 : 4 },
      { id: 'part', caption: 'Last crate', value: part, limit: full < 4 ? r.cap - 1 : 0 },
    ].entries()) {
      const z = 1.53 + i * 1.27;
      const display = group(scene, 0, .12, z);
      box(display, navy, 0, .13, 0, 2.56, .25, 1.04);
      plaque(display, row.caption + ' ' + row.value, 0, .28, 0, 2.36);
      for (const delta of [-1, 1]) {
        const pad = group(scene, delta * 2.02, .12, z);
        box(pad, delta > 0 ? railGreen : red, 0, .13, 0, 1.2, .25, 1.04);
        plaque(pad, delta > 0 ? '+1' : '−1', 0, .28, 0, 1.04);
        actions.push(action(`RA01-${row.id}-${delta > 0 ? 'more' : 'less'}`,
          `${delta > 0 ? 'Add' : 'Remove'} ${i ? 'a packet in the last crate' : 'a full crate'} (${row.value})`, pad, () => {
            const next = row.value + delta;
            if (next < 0 || next > row.limit) return;
            if (i === 0) setManifest(next, part);
            else setManifest(full, next);
          }, undefined, true, row.value + delta < 0 || row.value + delta > row.limit));
      }
    }
    plaque(scene, `${full} × ${r.cap} + ${part} packets`, 0, .24, 3.56, 3.2);
  } else if (!bench.complete) {
    for (let n = 1; n <= r.cap; n++) {
      const dial = group(scene, (n - (r.cap + 1) / 2) * 1.34, 0.12, 2.4);
      box(dial, n === stop ? '#b9d2aa' : wood, 0, 0.12, 0, 1.24, 0.25, 1.19);
      for (let j = 0; j < n; j++) box(dial, yellow, (j - (n - 1) / 2) * 0.17, 0.29, -0.16, 0.14, 0.08, 0.31);
      metres(dial, n, 0, 0.26, 0.39, 0.31);
      actions.push(
        action(
          `RA01-stop-${n}`,
          `${bench.direct ? 'Set crate quantity to' : 'Stop the packer at'} ${n} packets`,
          dial,
          () => bench.edit({ stop: n }, bench.direct ? 'number' : 'packer stop'),
          n === stop,
        ),
      );
    }
  } else {
    const garden = group(scene, 2.28, 0, 0.68);
    box(garden, darkWood, 0, 0.13, 0, 2.13, 0.25, 1.1);
    box(garden, '#806240', 0, 0.26, 0, 1.94, 0.055, 0.93);
    if (bench.use === 1)
      for (let i = 0; i < r.loads.at(-1)!; i++)
        seedPot(garden, ((i % 3) - 1) * 0.49, (Math.floor(i / 3) - 0.5) * 0.35, 0.29).scale.setScalar(0.78);
    actions.push(
      action(
        'RA01-drive-farm',
        'Drive this exact load to the farm',
        engine,
        () => bench.play(1),
        undefined,
        true,
      ),
    );
    actions.push(
      action(
        'RA01-return-load',
        'Invent a return load using the empty wagon',
        garden,
        () => bench.play(2),
        undefined,
        true,
      ),
    );
    if (bench.use === 2)
      for (let i = 0; i < 4; i++) quayCrate(garden, (i - 1.5) * 0.49, 0.29, 0, 0.34, '#c6a372');
    if (bench.plays) {
      consist.scale.setScalar(0.67);
      consist.position.set(1.15, 0, -1.6);
    }
  }
  let began: number | undefined;
  return {
    scene,
    actions,
    focus: [0, bench.direct && !bench.complete ? .2 : -0.13, 10.4, 7.7],
    message: bench.complete
      ? 'The order is packed. Drive to the farm or plan a return load.'
      : bench.direct
        ? `Pack ${r.total} packets, ${r.cap} per full crate. Enter how many full crates and how many packets remain in the last crate.`
        : `Pack ${r.total} seed packets. Each crate holds ${r.cap}; only the last may be part full. Set the stop and tap the wagon bays.`,
    animate(t) {
      began ??= t;
      if (bench.complete && bench.plays) {
        const f = Math.min(1, (t - began) / 3);
        consist.position.x = -1.9 + 3.05 * f;
        rollBed(wagon, 3.05 * f);
        engine.traverse((obj) => {
          if (obj.name === 'Wheel') obj.rotation.x = (3.05 * f) / 0.31;
        });
      }
    },
  };
}

function massProblem(round: number, level: number) {
  return pick(round, level, [
    { limit: 30, body: 12, motor: 8, castings: [4, 6, 9] },
    { limit: 34, body: 12, motor: 9, castings: [3, 7, 10] },
    { limit: 40, body: 14, motor: 10, castings: [5, 8, 11] },
  ]);
}
function massResult(plan: Plan, round: number, level: number) {
  const p = massProblem(round, level);
  const mask = safe(plan.mask, 7);
  const extra = p.castings.reduce((sum, n, i) => sum + (mask & (1 << i) ? n : 0), 0);
  const gross = p.body + p.motor + extra;
  const possible = Array.from({ length: 8 }, (_, candidate) =>
    p.castings.reduce((sum, n, i) => sum + (candidate & (1 << i) ? n : 0), 0),
  );
  const best = Math.max(...possible.filter((n) => p.body + p.motor + n <= p.limit));
  const predicted = plan.gross === 0 || plan.gross === gross;
  const mass = gross <= p.limit && extra === best && predicted;
  return { ...p, mask, extra, gross, best, predicted, mass, ok: mass };
}
function massCheck(plan: Plan, round: number, level: number) {
  const r = massResult(plan, round, level);
  return {
    ok: r.ok,
    skills: { mass: r.mass },
    feedback: r.ok
      ? `The scale reads ${r.gross} kg gross. You carried the greatest possible extra mass.`
      : r.gross > r.limit
        ? `The needle reaches ${r.gross} kg. It is ${r.gross - r.limit} kg over the wagon limit.`
        : !r.predicted
          ? `The scale reads ${r.gross} kg, including the empty wagon and fixed motor.`
          : `This is safe, but there is ${r.limit - r.gross} kg unused. Try a heavier combination within the limit.`,
  };
}
function casting(parent: T.Group, mass: number) {
  const root = group(parent);
  const size = 0.39 + mass * 0.035;
  box(root, slate, 0, size * 0.32, 0, size, size * 0.64, size);
  cylinder(root, '#9eb5b8', 0, size * 0.68, 0, size * 0.43, 0.07);
  cylinder(root, navy, 0, size * 0.73, 0, size * 0.16, 0.06);
  plaque(root, mass + ' kg', 0, size * 0.81, 0, size + 0.13);
  return root;
}
function massFrame(bench: Bench): PlaceFrame {
  const r = massResult(bench.plan, bench.round, bench.level);
  const scene = railLand('Freight weighbridge and depot castings', true);
  const actions: Action[] = [];
  straightRail(scene, -1.55);
  const consist = group(scene, 0, 0, -1.55);
  const wagon = loadBed(consist, 4, 5.35);
  const motor = group(wagon, -1.83, 0.83, 0);
  box(motor, navy, 0, 0.27, 0, 0.76, 0.54, 0.75);
  cylinder(motor, steelColour(), 0, 0.57, 0, 0.22, 0.16);
  plaque(motor, r.motor + ' kg motor', 0, 0.7, 0, 1.08);
  const engine = engineOnly(consist, 0.52);
  engine.position.set(3.87, 0, 0);
  for (let i = 0; i < 3; i++) {
    const n = r.castings[i]!;
    const aboard = Boolean(r.mask & (1 << i));
    const dock = group(
      aboard ? wagon : scene,
      aboard ? -0.66 + i * 1.09 : (i - 1) * 1.86,
      aboard ? 0.83 : 0.13,
      aboard ? 0 : 1.17,
    );
    box(dock, aboard ? '#c8ad81' : wood, 0, 0.055, 0, 1.24, 0.11, 1.08);
    dock.add(casting(dock, n));
    if (!bench.complete)
      actions.push(
        action(
          `RA02-casting-${i}`,
          `${aboard ? 'Lift off' : 'Hoist on'} the ${n} kg casting`,
          dock,
          () => bench.edit({ mask: r.mask ^ (1 << i) }, bench.direct ? 'mass choices' : 'crane'),
          aboard,
        ),
      );
  }
  const scale = group(scene, 3.5, 0.12, 1.16);
  box(scale, navy, 0, 0.36, 0, 1.36, 0.7, 0.97);
  const dial = group(scale, 0, 0.92, 0);
  cylinder(dial, cream, 0, 0, 0, 0.7, 0.18, undefined, 32);
  const needle = group(dial, 0, 0.13, 0);
  box(needle, red, 0.25, 0, 0, 0.55, 0.055, 0.065);
  for (let i = 0; i <= 5; i++) {
    const a = -Math.PI * 0.8 + i * Math.PI * 0.32;
    metres(dial, Math.round((r.limit * i) / 4), Math.cos(a) * 0.52, 0.115, Math.sin(a) * 0.52, 0.15);
  }
  const visibleGross = bench.tested || bench.complete ? r.gross : r.body + r.motor;
  needle.rotation.y = -Math.PI * 0.8 + (Math.PI * 1.6 * visibleGross) / (r.limit * 1.25);
  plaque(
    scale,
    bench.tested || bench.complete ? visibleGross + ' kg' : 'Limit ' + r.limit + ' kg',
    0,
    0.78,
    0.59,
    1.29,
  );
  plaque(scene, 'Empty wagon: ' + r.body + ' kg', -1.95, 0.14, 2.73, 2.44);
  if (!bench.complete && bench.direct) {
    for (const n of [-1, 1]) {
      const pad = group(scene, n * 0.77, 0.13, 3.11);
      box(pad, railGreen, 0, 0.13, 0, 1.39, 0.26, 1.01);
      plaque(pad, n === 1 ? '+1 kg' : '−1 kg', 0, 0.3, 0, 1.28);
      actions.push(
        action(
          `RA02-gross-${n > 0 ? 'more' : 'less'}`,
          `Set gross prediction ${(bench.plan.gross || r.body + r.motor) + n} kg`,
          pad,
          () => bench.edit({ gross: Math.max(0, (bench.plan.gross || r.body + r.motor) + n) }, 'kilograms'),
        ),
      );
    }
  }
  if (bench.complete) {
    const display = group(scene, -2.4, 0.12, 2.28);
    box(display, darkWood, 0, 0.14, 0, 1.52, 0.28, 1.07);
    const wheel = group(display, 0, 0.7, 0);
    cylinder(wheel, steelColour(), 0, 0, 0, 0.43, 0.16).rotation.x = Math.PI / 2;
    for (let i = 0; i < 4; i++) box(wheel, brass, 0, 0, 0.1, 0.085, 0.7, 0.06).rotation.z = (i * Math.PI) / 4;
    wheel.visible = bench.use === 1;
    actions.push(
      action(
        'RA02-factory',
        'Run to the factory and build the wheel display',
        engine,
        () => bench.play(1),
        undefined,
        true,
      ),
    );
    actions.push(
      action(
        'RA02-bridge-test',
        'Try the loaded wagon on the model bridge',
        display,
        () => bench.play(2),
        undefined,
        true,
      ),
    );
    if (bench.use === 2) {
      for (const s of [-1, 1]) box(scene, '#aaa28d', 0, 0.09, -1.55 + s * 0.65, 2.3, 0.19, 0.19);
    }
    if (bench.plays) {
      consist.scale.setScalar(0.67);
      consist.position.x = 1.25;
    }
  }
  let began: number | undefined;
  return {
    scene,
    actions,
    focus: [0, -0.05, 10.6, 7.8],
    message: bench.complete
      ? 'The load is safe and full. Run to the factory or try the model bridge.'
      : `Limit ${r.limit} kg. Empty wagon ${r.body} kg, fixed motor ${r.motor} kg. Hoist on the greatest extra mass that fits.`,
    animate(t) {
      began ??= t;
      const elapsed = t - began;
      if (bench.complete && bench.plays) {
        consist.position.x = -1.6 + Math.min(1, elapsed / 2.9) * 2.85;
        rollBed(wagon, 2.85 * Math.min(1, elapsed / 2.9));
        engine.traverse((obj) => {
          if (obj.name === 'Wheel') obj.rotation.x = elapsed * 3.1;
        });
      }
    },
  };
}
function steelColour() {
  return '#7b9ca2';
}

function fishProblem(round: number, level: number) {
  return pick(round, level, [
    { deck: 6, fish: 4 },
    { deck: 7, fish: 5 },
    { deck: 8, fish: 6 },
  ]);
}
function fishResult(plan: Plan, round: number, level: number) {
  const p = fishProblem(round, level);
  const start = safe(plan.fish, p.deck),
    a = safe(plan.a, p.deck),
    b = safe(plan.b, p.deck);
  const end = start + p.fish - 1;
  const fish = start > 0 && end <= p.deck;
  const boxes = a > 0 && b > 0 && a !== b;
  const clear = boxes && fish && (a < start || a > end) && (b < start || b > end);
  return { ...p, start, a, b, end, clear, ok: clear };
}
function fishCheck(plan: Plan, round: number, level: number) {
  const r = fishResult(plan, round, level);
  return {
    ok: r.ok,
    skills: { length: r.ok },
    feedback: r.ok
      ? 'The padded cradle supports the whole fish and both boxes have room.'
      : !r.a || !r.b || !r.start
        ? 'Place the fish and both produce boxes on the wagon.'
        : r.end > r.deck
          ? 'The fish hangs past the end of the flatbed. Move its start.'
          : 'The fish needs one uninterrupted stretch. Move the produce boxes away from its cradle.',
  };
}
function carnivalFish(parent: T.Group, length: number, reverse = false) {
  const root = group(parent);
  const fish = new T.Mesh(
    new T.SphereGeometry(1, 18, 12),
    new T.MeshStandardMaterial({ color: reverse ? '#d5b55c' : '#66a7a5', roughness: 0.73 }),
  );
  fish.scale.set(length * 0.43, 0.17, 0.36);
  fish.position.set(-length * 0.045, 0.23, 0);
  root.add(fish);
  const tail = group(root, length * 0.36, 0.23, 0);
  for (const s of [-1, 1])
    box(tail, reverse ? teal : yellow, 0.11, 0, s * 0.2, length * 0.17, 0.13, 0.25).rotation.y = s * 0.56;
  cylinder(root, cream, -length * 0.32, 0.39, 0.1, 0.073, 0.055);
  cylinder(root, navy, -length * 0.32, 0.43, 0.1, 0.036, 0.038);
  for (let i = -1; i <= 1; i++)
    box(root, cream, i * length * 0.19, 0.37, 0, 0.03, 0.045, 0.48).rotation.y = 0.35;
  return root;
}
function fishFrame(bench: Bench): PlaceFrame {
  const r = fishResult(bench.plan, bench.round, bench.level);
  const scene = railLand('The carnival flatbed', true);
  const actions: Action[] = [];
  const unit = 5.7 / r.deck;
  straightRail(scene, -1.6);
  const consist = group(scene, 0, 0, -1.6);
  const wagon = loadBed(consist, r.deck, 5.7);
  const engine = engineOnly(consist, 0.54);
  engine.position.x = 4.06;
  const selected = safe(bench.plan.selected, 3, 1);
  const loc = (n: number) => -2.85 + (n - 0.5) * unit;
  const fish = carnivalFish(wagon, r.fish * unit, bench.plan.reverse === 1);
  fish.position.set(
    r.start ? loc(r.start) + ((r.fish - 1) * unit) / 2 : 0,
    r.start ? 0.82 : 0.94,
    r.start ? 0 : 2.98,
  );
  const crateA = quayCrate(
    wagon,
    r.a ? loc(r.a) : -2.8,
    r.a ? 0.83 : 0.14,
    r.a ? 0 : 2.98,
    unit * 0.78,
    '#dfbd77',
  );
  const crateB = quayCrate(
    wagon,
    r.b ? loc(r.b) : 2.8,
    r.b ? 0.83 : 0.14,
    r.b ? 0 : 2.98,
    unit * 0.78,
    '#b7c97a',
  );
  if (!bench.complete && bench.direct) {
    for (const [i, item] of [
      { key: 'fish', title: 'Fish start', value: r.start },
      { key: 'a', title: 'Box 1', value: r.a },
      { key: 'b', title: 'Box 2', value: r.b },
    ].entries()) {
      const x = (i - 1) * 2.72;
      const display = group(scene, x, .13, 2.04);
      box(display, navy, 0, .13, 0, 2.53, .25, 1.16);
      plaque(display, item.title + ': ' + (item.value || '?'), 0, .28, -.28, 2.25);
      if (i === 0) plaque(display, 'End: ' + (r.start ? r.end : '?'), 0, .28, .27, 2.24);
      else plaque(display, '1 m panel', 0, .28, .27, 2.24);
      for (const delta of [-1, 1]) {
        const pad = group(scene, x + delta * .62, .13, 3.26);
        box(pad, delta < 0 ? red : railGreen, 0, .13, 0, 1.08, .25, 1.02);
        plaque(pad, delta > 0 ? '+1' : '−1', 0, .28, 0, .91);
        actions.push(action(`RA03-${item.key}-${delta > 0 ? 'more' : 'less'}`,
          `${delta > 0 ? 'Increase' : 'Decrease'} ${item.title} panel number (${item.value || 'unset'})`, pad,
          () => bench.edit({ [item.key]: Math.max(0, Math.min(r.deck, item.value + delta)) }, 'interval coordinates'),
          undefined, true, item.value + delta < 0 || item.value + delta > r.deck));
      }
    }
    // An interval representation below the wagon keeps collision consequences visible.
    for (let n = 1; n <= r.deck; n++) {
      const occupied = Number(r.start > 0 && n >= r.start && n <= r.end) + Number(r.a === n) + Number(r.b === n);
      const cell = group(scene, loc(n), .13, -.43);
      box(cell, occupied > 1 ? red : occupied ? railGreen : cream, 0, .10, 0, unit - .045, .19, .72);
      metres(cell, n, 0, .25, 0, .27);
    }
  } else if (!bench.complete) {
    for (const [i, obj] of [fish, crateA, crateB].entries()) {
      const id = i + 1;
      actions.push(
        action(
          `RA03-select-${id}`,
          `Select ${id === 1 ? 'the rigid fish' : 'produce box ' + (id - 1)} for placement`,
          obj,
          () => bench.edit({ selected: id }, 'cargo placement'),
          selected === id,
          true,
        ),
      );
    }
    for (let n = 1; n <= r.deck; n++) {
      const cell = group(scene, loc(n), 0.13, -0.58);
      box(cell, cream, 0, 0.1, 0, unit - 0.035, 0.19, 0.86);
      metres(cell, n, 0, 0.22, 0, 0.27);
      const key = selected === 1 ? 'fish' : selected === 2 ? 'a' : 'b';
      const occupied =
        (r.start && n >= r.start && n <= r.end ? 1 : 0) + Number(r.a === n) + Number(r.b === n);
      if (bench.tested && occupied > 1) box(cell, red, 0, 0.27, 0.32, unit - 0.06, 0.055, 0.16);
      actions.push(
        action(
          `RA03-panel-${n}`,
          `Place ${selected === 1 ? 'fish start' : selected === 2 ? 'box 1' : 'box 2'} at panel ${n}`,
          cell,
          () => bench.edit({ [key]: n }, bench.direct ? 'named panels' : 'cradle placement'),
          bench.plan[key] === n,
        ),
      );
    }
    const painter = group(scene, 3.36, 0.13, 2.72);
    cylinder(painter, railGreen, 0, 0.12, 0, 0.43, 0.24);
    plaque(painter, 'Turn cradle', 0, 0.27, 0, 1.2);
    actions.push(
      action('RA03-rotate', 'Rotate the padded fish cradle', painter, () =>
        bench.edit({ reverse: bench.plan.reverse ? 0 : 1 }, 'cradle rotation'),
      ),
    );
  } else {
    const sign = group(scene, 2.6, 0.13, 1.67);
    for (const s of [-1, 1]) cylinder(sign, wood, s * 0.79, 0.75, 0, 0.045, 1.5);
    if (bench.use === 2) {
      const painted = carnivalFish(sign, 1.95, true);
      painted.position.y = 1.23;
    }
    actions.push(
      action(
        'RA03-parade',
        'Deliver the carnival fish to lead the parade',
        engine,
        () => bench.play(1),
        undefined,
        true,
      ),
    );
    actions.push(
      action(
        'RA03-sign',
        'Use the painted reverse as a platform sign',
        sign,
        () => bench.play(2),
        undefined,
        true,
      ),
    );
    if (bench.plays) {
      consist.scale.setScalar(0.67);
      consist.position.x = 1.15;
      if (bench.use === 1) {
        const paradeFish = carnivalFish(scene, 2.0);
        paradeFish.position.set(1.6, 0.56, 1.52);
      }
    }
  }
  let began: number | undefined;
  return {
    scene,
    actions,
    focus: [0, bench.direct && !bench.complete ? .22 : -0.1, 10.6, 8.0],
    message: bench.complete
      ? 'The fish is secured. Deliver it to the parade or make a platform sign.'
      : bench.direct
        ? `${r.deck} m flatbed, ${r.fish} m rigid fish, two 1 m boxes. Set the start panel and box numbers. Keep both boxes outside the fish's interval.`
        : `${r.deck} m flatbed, ${r.fish} m rigid fish and two 1 m boxes. Select a load and choose its panel.`,
    animate(t) {
      began ??= t;
      if (bench.complete && bench.plays) {
        const f = Math.min(1, (t - began) / 3);
        consist.position.x = -1.75 + 2.9 * f;
        rollBed(wagon, 2.9 * f);
        engine.traverse((o) => {
          if (o.name === 'Wheel') o.rotation.x = (2.9 * f) / 0.3;
        });
      }
    },
  };
}

function arrivalProblem(round: number, level: number) {
  return pick(round, level, [
    { departure: 8 * 60 + 45, travel: 25, from: 'Depot', to: 'Factory' },
    { departure: 9 * 60 + 40, travel: 35, from: 'Depot', to: 'Farm' },
    { departure: 10 * 60 + 55, travel: 25, from: 'Factory', to: 'Depot' },
  ]);
}
function arrivalCheck(plan: Plan, round: number, level: number) {
  const p = arrivalProblem(round, level);
  const expected = p.departure + p.travel;
  const ok = plan.arrival === expected;
  return {
    ok,
    skills: { time: ok },
    feedback: ok
      ? `The train arrives at ${time(expected)}, just as you predicted.`
      : `The train actually arrives at ${time(expected)}. Your peg marks ${time(plan.arrival ?? p.departure)}. Count past the hour while the minute hand moves.`,
  };
}
function timeControls(
  scene: T.Group,
  actions: Action[],
  bench: Bench,
  id: string,
  field: string,
  current: number,
  x = 2.85,
  z = 1.2,
) {
  for (const amount of [-5, 5]) {
    const pad = group(scene, x + Math.sign(amount) * 0.77, 0.12, z);
    box(pad, railGreen, 0, 0.13, 0, 1.46, 0.26, 1.08);
    plaque(pad, amount > 0 ? '+5 min' : '−5 min', 0, 0.29, 0, 1.25);
    actions.push(
      action(
        `${id}-${amount > 0 ? 'later' : 'earlier'}`,
        `${amount > 0 ? 'Advance' : 'Return'} ${field} by five minutes`,
        pad,
        () =>
          bench.edit(
            { [field]: Math.max(0, Math.min(1435, current + amount)) },
            bench.direct ? 'clock digits' : 'minute hand',
          ),
      ),
    );
  }
  if (bench.direct) {
    for (const amount of [-60, 60]) {
      const pad = group(scene, x + Math.sign(amount) * 0.77, 0.12, z + 1.29);
      box(pad, navy, 0, 0.13, 0, 1.46, 0.26, 1.08);
      plaque(pad, amount > 0 ? '+1 hour' : '−1 hour', 0, 0.29, 0, 1.31);
      actions.push(
        action(
          `${id}-${amount > 0 ? 'hour-up' : 'hour-down'}`,
          `${amount > 0 ? 'Advance' : 'Return'} ${field} one hour`,
          pad,
          () => bench.edit({ [field]: Math.max(0, Math.min(1435, current + amount)) }, 'clock digits'),
        ),
      );
    }
  }
}
function station(scene: T.Group, x: number, z: number, label: string, colour = railGreen) {
  const root = group(scene, x, 0, z);
  box(root, brickColour(), 0, 0.22, 0, 1.1, 0.44, 0.82);
  box(root, cream, 0, 0.73, 0, 0.94, 0.95, 0.75);
  box(root, colour, 0, 0.69, 0.4, 0.49, 0.6, 0.065);
  for (const s of [-1, 1]) box(root, '#c18b66', s * 0.26, 1.29, 0, 0.65, 0.125, 0.98).rotation.z = -s * 0.34;
  plaque(root, label, 0, 0.28, 0.66, 1.2);
  return root;
}
function brickColour() {
  return '#bd8868';
}
function timetableLand(name: string, from: string, to: string) {
  const scene = railLand(name);
  const rail = miniatureRail(scene, -2.18);
  // The river passes under the straight main line between the villages.
  box(scene, '#75adbc', 0.2, 0.011, -2.15, 0.83, 0.023, 5.3);
  for (const side of [-1, 1]) box(scene, '#aca88f', 0.2, 0.066, -2.18 + side * 0.28, 1.07, 0.11, 0.1);
  const origin = station(scene, -1.91, -3.02, from);
  const destination = station(scene, 1.88, -3.02, to);
  return { scene, rail, origin, destination };
}
function clockCards(scene: T.Group, departure: number, actual: number, predicted: number, active: boolean) {
  const card = group(scene, 2.79, 0.12, -0.16);
  box(card, navy, 0, 0.12, 0, 2.89, 0.24, 1.73);
  plaque(card, 'Leaves ' + time(departure), 0, 0.29, -0.55, 2.64);
  plaque(card, 'Your peg ' + time(predicted), 0, 0.29, 0, 2.64);
  plaque(card, active ? 'Arrives ' + time(actual) : 'Arrival covered', 0, 0.29, 0.55, 2.64);
  return card;
}
function arrivalFrame(bench: Bench): PlaceFrame {
  const p = arrivalProblem(bench.round, bench.level);
  const current = safe(bench.plan.arrival, 1435, p.departure);
  const actual = p.departure + p.travel;
  const { scene, rail, destination } = timetableLand('Depot teaching clock and river line', p.from, p.to);
  const actions: Action[] = [];
  const dial = clock(scene, -1.77, 1.36, current, 1.48);
  plaque(dial.root, time(current), 0, 0.31, 1.75, 1.54);
  const card = clockCards(scene, p.departure, actual, current, bench.tested || bench.complete);
  const active = bench.tested || bench.complete;
  if (!bench.complete && bench.direct) {
    const hour = Math.floor(current / 60), minute = current % 60;
    for (const [i, item] of [
      { key: 'hour', value: hour, step: 1, max: 23 },
      { key: 'tens', value: Math.floor(minute / 10), step: 10, max: 5 },
      { key: 'ones', value: minute % 10, step: 5, max: 5 },
    ].entries()) {
      const x = 1.46 + i * 1.28;
      const display = group(scene, x, .13, 1.34);
      box(display, navy, 0, .13, 0, 1.2, .25, .91);
      plaque(display, item.key === 'hour' ? String(item.value).padStart(2, '0') : String(item.value),
        0, .28, 0, 1.02);
      for (const delta of [-1, 1]) {
        const pad = group(scene, x, .13, 2.23 + (delta < 0 ? .88 : 0));
        box(pad, delta < 0 ? red : railGreen, 0, .13, 0, 1.12, .25, .78);
        plaque(pad, delta > 0 ? '+' : '−', 0, .28, 0, .97);
        actions.push(action(`RA04-digit-${item.key}-${delta > 0 ? 'up' : 'down'}`,
          `${delta > 0 ? 'Increase' : 'Decrease'} ${item.key} digit (${item.value})`, pad, () => {
            const change = item.key === 'ones' ? 5 : 1;
            const value = (item.value + delta * change + item.max + change) % (item.max + change);
            const weight = item.key === 'hour' ? 60 : item.key === 'tens' ? 10 : 1;
            bench.edit({ arrival: current + (value - item.value) * weight }, 'independent clock digits');
          }, undefined, true));
      }
    }
  } else if (!bench.complete) timeControls(scene, actions, bench, 'RA04', 'arrival', current, 2.71, 1.31);
  else {
    actions.push(
      action(
        'RA04-river',
        'Run the special along the river and loops',
        destination,
        () => bench.play(1),
        undefined,
        true,
      ),
    );
    actions.push(
      action(
        'RA04-window-replay',
        'Replay from the window seat with the two stamps',
        card,
        () => bench.play(2),
        undefined,
        true,
      ),
    );
    if (bench.use === 2) {
      const window = group(scene, 2.72, 0.14, 2.09);
      box(window, navy, 0, 0.31, 0, 2.43, 0.62, 0.53);
      box(window, '#9ecbc5', 0, 0.34, 0.29, 2.21, 0.45, 0.07);
      box(window, cream, 0, 0.34, 0.35, 0.07, 0.45, 0.045);
    }
  }
  if (active) rail.pose(4.1);
  let began: number | undefined;
  return {
    scene,
    actions,
    focus: [0, -0.28, 10.6, 8.2],
    message: bench.complete
      ? 'The arrival stamped correctly. Ride the river line or replay from a window.'
      : bench.direct
        ? `The train leaves ${time(p.departure)} and takes ${p.travel} minutes. Calculate the arrival, then enter the hour, tens and ones separately without moving the other digits.`
        : `The ${p.from.toLowerCase()} special leaves at ${time(p.departure)} and takes ${p.travel} minutes. Set the predicted arrival before running.`,
    animate(t) {
      began ??= t;
      const elapsed = t - began;
      if (bench.complete && bench.use === 1) rail.pose(1.4 + elapsed * 1.18, true);
      else if (active) rail.pose(1.4 + Math.min(1, elapsed / 2.2) * (4.1 - 1.4), true);
    },
  };
}

function lastProblem(round: number, level: number) {
  return pick(round, level, [
    { concert: 10 * 60, ride: 15, walk: 5 },
    { concert: 11 * 60 + 5, ride: 20, walk: 10 },
    { concert: 12 * 60, ride: 25, walk: 10 },
  ]);
}
function lastCheck(plan: Plan, round: number, level: number) {
  const p = lastProblem(round, level);
  const latest = p.concert - p.ride - p.walk;
  const departure = plan.departure ?? p.concert;
  const arrived = departure + p.ride + p.walk;
  const ok = departure === latest;
  return {
    ok,
    skills: { time: ok },
    feedback: ok
      ? `Leaving at ${time(departure)} gets the choir to the bandstand just as it opens.`
      : arrived < p.concert
        ? `They can take this train and have ${p.concert - arrived} minutes spare. Find the last workable departure.`
        : `They reach the bandstand at ${time(arrived)}, ${arrived - p.concert} minutes after the music starts. Allow time for both legs.`,
  };
}
function singer(parent: T.Group, x: number, z: number, colour: string, y = 0.12) {
  const person = group(parent, x, y, z);
  box(person, colour, 0, 0.37, 0, 0.23, 0.44, 0.22);
  cylinder(person, '#ddbc9c', 0, 0.69, 0, 0.13, 0.22, undefined, 12);
  cylinder(person, '#6d594b', 0, 0.81, 0, 0.14, 0.09, undefined, 12);
  for (const s of [-1, 1]) box(person, navy, s * 0.065, 0.12, 0, 0.09, 0.22, 0.1);
  box(person, cream, 0, 0.37, 0.17, 0.28, 0.23, 0.08).rotation.x = -0.25;
  return person;
}
function lastFrame(bench: Bench): PlaceFrame {
  const p = lastProblem(bench.round, bench.level);
  const departure = safe(bench.plan.departure, 1435, p.concert);
  const arrival = departure + p.ride + p.walk;
  const { scene, rail, destination } = timetableLand('Village choir departure board', 'Farm', 'Village');
  const actions: Action[] = [];
  const dial = clock(scene, -1.73, 1.45, departure, 1.44);
  plaque(dial.root, 'Leave ' + time(departure), 0, 0.31, 1.72, 1.76);
  const band = group(scene, 3.12, 0.13, -0.25);
  box(band, '#b48f69', 0, 0.16, 0, 1.78, 0.32, 1.18);
  for (const s of [-1, 1]) cylinder(band, wood, s * 0.72, 0.84, -0.35, 0.05, 1.37);
  box(band, red, 0, 1.56, -0.35, 1.68, 0.17, 0.75);
  plaque(band, 'Concert ' + time(p.concert), 0, 0.36, 0.76, 1.82);
  const groupOfSingers = [
    singer(scene, -3.62, -0.35, teal),
    singer(scene, -3.3, -0.18, red),
    singer(scene, -3.0, -0.41, yellow),
  ];
  const walk = group(scene, 2.79, 0.12, 0.97);
  box(walk, wood, 0, 0.14, 0, 2.94, 0.28, 0.92);
  plaque(walk, 'Walk ' + p.walk + ' minutes', 0, 0.32, 0, 2.61);
  const ride = group(scene, 2.79, 0.12, 2.07);
  box(ride, railGreen, 0, 0.14, 0, 2.94, 0.28, 0.93);
  plaque(ride, 'Train ' + p.ride + ' minutes', 0, 0.32, 0, 2.61);
  const active = bench.tested || bench.complete;
  if (!bench.complete) {
    if (!bench.direct) {
      actions.push(
        action('RA05-walk-back', 'Slide the walking strip backwards', walk, () =>
          bench.edit({ departure: Math.max(0, departure - p.walk) }, 'walking strip'),
        ),
      );
      actions.push(
        action('RA05-ride-back', 'Slide the train strip backwards', ride, () =>
          bench.edit({ departure: Math.max(0, departure - p.ride) }, 'train strip'),
        ),
      );
      const restore = group(scene, 2.75, 0.12, 3.25);
      box(restore, cream, 0, 0.13, 0, 1.94, 0.25, 0.81);
      plaque(restore, 'Move 5 min later', 0, 0.3, 0, 1.82);
      actions.push(
        action('RA05-later', 'Move the departure peg five minutes later', restore, () =>
          bench.edit({ departure: departure + 5 }, 'clock peg'),
        ),
      );
    } else timeControls(scene, actions, bench, 'RA05', 'departure', departure, 2.76, 1.16);
    if (active) plaque(scene, 'Bandstand ' + time(arrival), 0, 0.14, -0.58, 2.23);
  } else {
    actions.push(
      action(
        'RA05-pin-special',
        'Hang this special on the concert board',
        ride,
        () => bench.play(1),
        undefined,
        true,
      ),
    );
    actions.push(
      action(
        'RA05-follow-choir',
        'Accompany the singers to the bandstand',
        destination,
        () => bench.play(2),
        undefined,
        true,
      ),
    );
    if (bench.use === 1) plaque(scene, time(departure) + ' special', 2.7, 0.31, 3.12, 2.23);
  }
  if (active) {
    rail.pose(4.07);
    groupOfSingers.forEach((a, i) => a.position.set(2.72 + i * 0.39, 0.43, 0.04));
  }
  let began: number | undefined;
  return {
    scene,
    actions,
    focus: [0, -0.26, 10.7, 8.25],
    message: bench.complete
      ? 'The choir has a timed special. Pin the departure or follow the singers.'
      : `Sing at ${time(p.concert)}. Ride ${p.ride} minutes, then walk ${p.walk}. Find the latest departure.`,
    animate(t) {
      began ??= t;
      const elapsed = t - began;
      if (active) {
        rail.pose(1.4 + Math.min(1, elapsed / 2.1) * (4.07 - 1.4), true);
        groupOfSingers.forEach((person, i) => {
          const f = Math.max(0, Math.min(1, (elapsed - 2.1) / 1.1));
          person.position.set(
            T.MathUtils.lerp(1.93 + i * 0.12, 2.72 + i * 0.39, f),
            0.13 + 0.3 * f,
            0.4 * (1 - f),
          );
        });
      }
      if (bench.complete && bench.use === 2)
        groupOfSingers.forEach((person, i) => (person.rotation.z = 0.08 * Math.sin(elapsed * 3 + i)));
    },
  };
}

function waterProblem(round: number, level: number) {
  return pick(round, level, [
    { departure: 9 * 60 + 30, legs: [25, 20, 15], deadline: 10 * 60 + 45, options: [5, 10, 20] },
    { departure: 9 * 60 + 30, legs: [25, 15, 15], deadline: 10 * 60 + 45, options: [5, 10, 20] },
    { departure: 10 * 60, legs: [30, 20, 15], deadline: 11 * 60 + 20, options: [10, 15, 20] },
  ]);
}
function waterResult(plan: Plan, round: number, level: number) {
  const p = waterProblem(round, level);
  const stop = plan.stop ?? 0;
  const running = p.legs.reduce((a, b) => a + b, 0);
  const arrival = p.departure + running + stop;
  const longest = Math.max(...p.options.filter((n) => p.departure + running + n <= p.deadline));
  const prediction = plan.arrival === 0 || plan.arrival === arrival;
  return { ...p, stop, running, arrival, longest, prediction, ok: stop === longest && prediction };
}
function waterCheck(plan: Plan, round: number, level: number) {
  const r = waterResult(plan, round, level);
  return {
    ok: r.ok,
    skills: { time: r.ok },
    feedback: r.ok
      ? `A ${r.stop}-minute water stop gets the special to the fair at ${time(r.arrival)}.`
      : !r.options.includes(r.stop)
        ? 'Choose a water stop at the depot.'
        : r.arrival > r.deadline
          ? `The train reaches the fair at ${time(r.arrival)}, ${r.arrival - r.deadline} minutes late. Choose a shorter stop.`
          : !r.prediction
            ? `The actual arrival is ${time(r.arrival)}. Adjust the arrival peg.`
            : `This stop fits. Can you stay at the water tower longer and still arrive by ${time(r.deadline)}?`,
  };
}
function waterFrame(bench: Bench): PlaceFrame {
  const r = waterResult(bench.plan, bench.round, bench.level);
  const { scene, rail, destination } = timetableLand(
    'Water tower and special-service timeline',
    'Factory',
    'Farm',
  );
  const actions: Action[] = [];
  const tower = group(scene, -0.12, 0, -3.1);
  for (const s of [-1, 1])
    for (const z of [-0.24, 0.24]) box(tower, wood, s * 0.35, 0.49, z, 0.12, 0.98, 0.12);
  cylinder(tower, railGreen, 0, 1.36, 0, 0.57, 0.73, 0.55);
  cylinder(tower, navy, 0, 1.78, 0, 0.64, 0.12, 0.49);
  const spout = rod(tower, slate, new T.Vector3(0.49, 1.24, 0.14), new T.Vector3(0.83, 0.78, 0.14), 0.06);
  const droplets: T.Group[] = [];
  for (let i = 0; i < 5; i++) {
    const drop = group(tower, 0.83, 0.72 - i * 0.11, 0.14);
    cylinder(drop, '#a4d9e1', 0, 0, 0, 0.035, 0.11, 0.025);
    drop.visible = false;
    droplets.push(drop);
  }
  const stations = ['Factory', 'Depot', 'Village', 'Farm'];
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 2.11;
    const post = group(scene, x, 0.12, 0.3);
    box(post, navy, 0, 0.13, 0, 1.52, 0.25, 0.88);
    plaque(post, stations[i]!, 0, 0.29, 0, 1.46);
    if (i < 3) {
      const next = x + 2.11;
      deckLine(scene, slate, [x, 0.82], [next, 0.82], 0.11, 0.16, 0.13);
      plaque(scene, r.legs[i] + ' min', (x + next) / 2, 0.18, 1.08, 1.04);
    }
  }
  const active = bench.tested || bench.complete;
  plaque(scene, 'Leave ' + time(r.departure), -3.1, 0.16, -0.48, 2.25);
  plaque(scene, 'Fair ' + time(r.deadline), 3.1, 0.16, -0.48, 2.25);
  if (!bench.complete) {
    for (const [i, n] of r.options.entries()) {
      const pad = group(scene, (i - 1) * 1.77, 0.12, 2.07);
      box(pad, n === r.stop ? '#b0d0b9' : railGreen, 0, 0.13, 0, 1.62, 0.26, 1.19);
      cylinder(pad, slate, 0, 0.38, -0.14, 0.16, 0.34);
      plaque(pad, n + ' min', 0, 0.3, 0.39, 1.38);
      actions.push(
        action(
          `RA06-stop-${n}`,
          `${bench.direct ? 'Choose' : 'Insert'} ${n}-minute water stop`,
          pad,
          () => bench.edit({ stop: n }, bench.direct ? 'stop minutes' : 'stop strip'),
          r.stop === n,
        ),
      );
    }
    if (bench.direct) {
      timeControls(
        scene,
        actions,
        bench,
        'RA06',
        'arrival',
        safe(bench.plan.arrival, 1435) || r.departure,
        2.71,
        3.18,
      );
    }
  } else {
    actions.push(
      action(
        'RA06-fill-water',
        'Fill the tower and run the special',
        tower,
        () => bench.play(1),
        undefined,
        true,
      ),
    );
    actions.push(
      action(
        'RA06-scenic-trip',
        'Move the fair flag for a longer scenic trip',
        destination,
        () => bench.play(2),
        undefined,
        true,
      ),
    );
    if (bench.use === 2) plaque(scene, 'Later fair', 3.2, 0.17, 2.19, 1.8);
  }
  if (active) plaque(scene, 'Arrival ' + time(r.arrival), 0, 0.15, 3.36, 2.24);
  const actualStopScale = 0.7 + r.stop * 0.035;
  let began: number | undefined;
  return {
    scene,
    actions,
    focus: [0, -0.16, 10.7, 8.4],
    message: bench.complete
      ? 'The special reaches the fair on time. Fill the tower or choose a longer scenic service.'
      : `Leave ${time(r.departure)}, fair opens ${time(r.deadline)}. Choose the longest water stop that still fits the three running legs.`,
    animate(t) {
      began ??= t;
      const elapsed = t - began;
      if (!active) return;
      const f =
        elapsed < 1 ? elapsed : elapsed < 1 + actualStopScale ? 1 : Math.min(2.7, elapsed - actualStopScale);
      rail.pose(1.4 + f, true);
      for (const [i, drop] of droplets.entries()) {
        drop.visible = (elapsed >= 1 && elapsed < 1 + actualStopScale) || (bench.complete && bench.use === 1);
        if (drop.visible) drop.position.y = 0.72 - ((elapsed * 0.7 + i / 5) % 1) * 0.46;
      }
      if (bench.complete && bench.use === 2 && elapsed > 1 + actualStopScale)
        rail.pose(1.4 + elapsed - actualStopScale, true);
      if (spout) spout.rotation.z = 0;
    },
  };
}

export const freight: Record<string, Brief> = {
  RA01: {
    title: 'Pack the seed order',
    skill: 'groups',
    initial(round, level) {
      const p = seedsProblem(round, level);
      return { a: 0, b: 0, c: 0, d: 0, stop: p.cap };
    },
    check: seedsCheck,
    hint: (bench) => {
      const p = seedsProblem(bench.round, bench.level);
      return `Try filling each crate with ${p.cap} packets from the ${p.total}. Put any remaining packets in one more crate.`;
    },
    frame: seedsFrame,
  },
  RA02: {
    title: 'Lift the heavy castings',
    skill: 'mass',
    initial: () => ({ mask: 0, gross: 0 }),
    check: massCheck,
    hint: (bench) => {
      const r = massProblem(bench.round, bench.level);
      return `The scale includes the ${r.body} kg wagon and ${r.motor} kg motor. Count how much mass is still allowed, then try combinations.`;
    },
    frame: massFrame,
  },
  RA03: {
    title: 'Carry the carnival fish',
    skill: 'length',
    initial: () => ({ fish: 0, a: 0, b: 0, selected: 1, reverse: 0 }),
    check: fishCheck,
    hint: (bench) =>
      `The whole fish needs ${fishProblem(bench.round, bench.level).fish} consecutive panels. Move the boxes to leave one clear stretch.`,
    frame: fishFrame,
  },
  RA04: {
    title: 'Beat the next hour',
    skill: 'time',
    initial(round, level) {
      return { arrival: arrivalProblem(round, level).departure };
    },
    check: arrivalCheck,
    hint: (bench) => {
      const p = arrivalProblem(bench.round, bench.level);
      return `Count ${p.travel} minutes in five-minute ticks from ${time(p.departure)}. When the minute hand goes past twelve, move to the next hour.`;
    },
    frame: arrivalFrame,
  },
  RA05: {
    title: 'Find the last departure',
    skill: 'time',
    initial(round, level) {
      return { departure: lastProblem(round, level).concert };
    },
    check: lastCheck,
    hint: (bench) => {
      const p = lastProblem(bench.round, bench.level);
      return `Start at the concert opening. Take away the ${p.walk}-minute walk and the ${p.ride}-minute train ride to find the departure.`;
    },
    frame: lastFrame,
  },
  RA06: {
    title: 'Can we stop for water?',
    skill: 'time',
    initial: () => ({ stop: 0, arrival: 0 }),
    check: waterCheck,
    hint: (bench) => {
      const p = waterProblem(bench.round, bench.level);
      return `Compare the whole train journey with the time between ${time(p.departure)} and ${time(p.deadline)}. How much extra stop time can fit?`;
    },
    frame: waterFrame,
  },
};
