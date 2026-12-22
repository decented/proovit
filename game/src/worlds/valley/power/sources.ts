import { strokeStatus, type StrokeStatus } from './strokeStatus';
import * as T from 'three';
import type { Action, PlaceFrame } from '../contract';
import type { Bench, Brief, Plan } from '../bay/glasshouse/types';
import {
  box,
  brass,
  cream,
  cylinder,
  darkWood,
  group,
  navy,
  red,
  teal,
  wood,
  metres,
  plaque,
  deckLine,
  rod,
  seedPot,
  sourceLand,
  energyTile,
  forecast,
  cable,
  panel,
  cottage,
  clothesline,
  washer,
  turbine,
  pump,
  tank,
  solarGold,
  wetBlue,
  electricity,
  mint,
  steel,
  stone,
} from './sources-art';

function choice(
  id: string,
  label: string,
  object: T.Group,
  run: () => void,
  selected?: boolean,
  pin = false,
): Action {
  return { id, label, object, run, selected, pin, instant: true };
}
function count(value: number | undefined, max: number) {
  return Number.isSafeInteger(value) && value! >= 0 && value! <= max ? value! : 0;
}
function pick<T>(examples: readonly T[], round: number, level: number): T {
  return examples[(round + (level - 1) * 2) % examples.length]!;
}
function hour(n: number) {
  return (n > 12 ? n - 12 : n) + (n >= 12 ? ' pm' : ' am');
}
function energyReading(n: number) {
  return n + (n === 1 ? ' energy unit' : ' energy units');
}
function bit(mask: number, index: number) {
  return Boolean(mask & (1 << index));
}
function bits(mask: number, length: number) {
  return Array.from({ length }, (_, i) => Number(bit(mask, i))).reduce((a, b) => a + b, 0);
}
function maskValid(value: number | undefined, length: number) {
  return Number.isSafeInteger(value) && value! >= 0 && value! < 2 ** length;
}
const hourStart = 9;
function setting(
  scene: T.Group, actions: Action[], id: string, caption: string,
  current: number, min: number, max: number, z: number, edit: (n: number) => void,
  display: (n: number) => string = String,
) {
  const stand = group(scene, 0, 0.12, z);
  if (id === 'PO05-level') stand.scale.set(1.32, 1, 1.55);
  box(stand, darkWood, 0, 0.12, 0, 6.58, 0.24, 1.32);
  plaque(stand, caption + ' ' + display(current), 0, 0.26, 0, 3.25, 508, 0.8);
  for (const delta of [-1, 1]) {
    const key = group(stand, delta * 2.45, 0.25, 0);
    box(key, cream, 0, 0, 0, 1.38, 0.12, 1.18);
    plaque(key, delta === 1 ? '+' : '−', 0, 0.08, 0, 1.16, 138, 0.94);
    const next = current + delta;
    actions.push({
      ...choice(id + (delta === 1 ? '-more' : '-less'),
        caption + ' ' + (delta === 1 ? 'increase' : 'decrease') + ' (now ' + display(current) + ')',
        key, () => edit(next)),
      disabled: next < min || next > max,
    });
  }
}
// The same hours as the peg board, grouped by available energy. The noon
// cutoff stays separate even when an earlier hour has the same wind.
function programme(
  scene: T.Group, actions: Action[], id: string, values: number[], chosen: number,
  water: number, edit: (mask: number) => void, results?: StrokeStatus[], deadline = Infinity,
) {
  const sets = new Map<string, { energy: number; mask: number; hours: string[] }>();
  values.forEach((energy, i) => {
    const time = hourStart + i;
    const key = energy + (time >= deadline ? '-late' : '');
    const set = sets.get(key) ?? { energy, mask: 0, hours: [] };
    set.mask |= 1 << i;
    set.hours.push(hour(time));
    sets.set(key, set);
  });
  const rows = [...sets.entries()].sort(([, a], [, b]) => a.energy - b.energy);
  const rack = group(scene, 0, 0, id === 'PO04' ? 1.53 : 3.65);
  const step = rows.length > 3 ? 1.25 : 1.45;
  rows.forEach(([key, {energy, mask, hours}], i) => {
    const row = group(rack, 0, 0, step * i);
    const selected = (chosen & mask) === mask;
    const some = (chosen & mask) !== 0;
    const setting = selected ? 'On' : some ? 'Part' : 'Off';
    const times = hours.join(' & ');
    const litres = bits(chosen & mask, values.length) * water;
    const failed = results?.find((result, j) => bit(mask, j) && (result === 'Stop' || result === 'Skip'));
    const reading = failed ?? setting + (some && water ? ' ' + litres + ' L' : '');
    box(row, darkWood, 0, 0.12, 0, 8.35, 0.23, step - 0.06);
    plaque(row, energy + ' energy', -2.93, .29, 0, 2.28, 378, step - .24);
    plaque(row, times, -.01, .29, 0, 3.33, 552, step - .24);
    box(row, failed === 'Stop' ? red : failed === 'Skip' ? brass : selected ? mint : some ? brass : wood, 2.92, .31, 0, 2.32, .17, step - .14);
    plaque(row, reading, 2.92, .45, 0, 2.06, 322, step - .35);
    actions.push(choice(id + '-energy-' + key,
      (selected ? 'Switch off ' : 'Switch on ') + times + ', ' + energyReading(energy) + ' each, ' + setting +
      (failed === 'Stop' ? ', stopped before delivery' : failed === 'Skip' ? ', skipped after earlier stop' : some && water ? ', planned ' + litres + ' litres' : ''),
      row, () => edit(selected ? chosen & ~mask : chosen | mask), selected));
  });
}

function washProblem(round: number, level: number) {
  return pick(
    [
      { yields: [1, 2, 1, 0], needs: [2, 1] },
      { yields: [2, 1, 0, 2], needs: [2, 1] },
      { yields: [0, 1, 3, 2], needs: [3, 2] },
    ],
    round,
    level,
  );
}
function washResult(plan: Plan, round: number, level: number) {
  const { yields, needs } = washProblem(round, level);
  const start = plan.start ?? 0;
  const time =
    Number.isSafeInteger(start) && start >= hourStart && start - hourStart + needs.length <= yields.length;
  let completed = 0;
  if (time) {
    for (let stage = 0; stage < needs.length; stage++) {
      if (yields[start - hourStart + stage]! < needs[stage]!) break;
      completed++;
    }
  }
  const energy = time && completed === needs.length;
  return { time, energy, completed, start, yields, needs };
}
function washCheck(plan: Plan, round: number, level: number) {
  const r = washResult(plan, round, level);
  return {
    ok: r.energy,
    skills: { time: r.time, energy: r.energy },
    feedback: r.energy
      ? `The rinse finishes at ${hour(r.start + 2)}. The fair flags are clean.`
      : !r.time
        ? 'The wash and rinse need two consecutive forecast hours. Choose where to start.'
        : `At ${hour(r.start + r.completed)} the ${r.completed ? 'rinse' : 'wash'} stops: it needs ${energyReading(r.needs[r.completed]!)} but the roof makes ${r.yields[r.start - hourStart + r.completed]}.`,
  };
}
function washFrame(bench: Bench): PlaceFrame {
  const r = washResult(bench.plan, bench.round, bench.level);
  const scene = sourceLand('The solar laundry cottage');
  const actions: Action[] = [];
  const house = cottage(scene, -0.1, -2.4, 4.4, 2.2);
  panel(house, -1.0, 2.37, -0.75, 1.58, 1.02, 0.29);
  panel(house, 1.0, 2.37, -0.75, 1.58, 1.02, -0.29);
  const wash = washer(house, 0, 0.27);
  const machine = wash.machine;
  const line = clothesline(scene, 0.25, -0.16, bench.complete, bench.use === 1 ? bench.plays % 5 : 0, 3.8);
  const fair = clothesline(scene, 3.45, -2.2, bench.complete && bench.use === 2, bench.plays % 5, 2.0);
  if (bench.use !== 2) fair.line.visible = false;
  const shelf = group(scene, -3.55, 0, -0.6);
  box(shelf, darkWood, 0, 0.28, 0, 1.12, 0.55, 0.74);
  box(shelf, wood, 0, 0.6, 0, 1.25, 0.12, 0.85);
  plaque(shelf, 'Wash', -0.04, 0.71, -0.18, 0.85);
  plaque(shelf, 'Rinse', -0.04, 0.71, 0.26, 0.85);
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < r.needs[i]!; j++)
      energyTile(shelf, -0.29 + j * 0.22, -0.15 + i * 0.44, 0.8, true, electricity, 0.17);
  }
  const cols = forecast(
    scene,
    r.yields,
    r.yields.map((_, i) => r.start === hourStart + i),
    hourStart,
    1.75,
    'Solar',
  );
  const linked = group(scene, 0, 0, 0.7);
  const selected = r.start >= hourStart && r.start < hourStart + cols.length;
  if (selected) {
    const spacing = cols[1]!.position.x - cols[0]!.position.x;
    linked.position.set(cols[r.start - hourStart]!.position.x, 0.58, 0.35);
    for (let i = 0; i < 2; i++) {
      const drum = group(linked, i * spacing, 0, 0);
      box(drum, i === 0 ? '#9cbeca' : '#bed5b3', 0, 0, 0, 1.1, 0.18, 0.48);
      box(drum, steel, 0, 0.11, 0, 1.14, 0.12, 0.52);
      plaque(drum, i === 0 ? 'Wash' : 'Rinse', 0, 0.21, 0, 0.98);
      if (i === 0) box(linked, brass, spacing / 2, 0, 0, spacing - 1.03, 0.09, 0.12);
      if ((bench.tested || bench.complete) && i >= r.completed) {
        box(drum, red, 0, 0.1, -0.28, 1.08, 0.12, 0.11);
      }
    }
  }
  if (!bench.complete && bench.direct) {
    const current = selected ? r.start : hourStart - 1;
    setting(scene, actions, 'PO01-timer', 'Start time', current, hourStart - 1, hourStart + 3, 3.6,
      (start) => bench.edit({ start: start === hourStart - 1 ? 0 : start }, 'digital timer'),
      (n) => n < hourStart ? 'unset' : hour(n));
  } else if (!bench.complete) {
    // Touching a forecast sill moves the joined wash-and-rinse strips together.
    cols.forEach((col, i) =>
      actions.push(
        choice(
          `PO01-start-${hourStart + i}`,
          `Slide wash to ${hour(hourStart + i)}, ${energyReading(r.yields[i]!)}`,
          col,
          () => bench.edit({ start: hourStart + i }, 'drums'),
          r.start === hourStart + i,
        ),
      ),
    );
  } else {
    actions.push(
      choice(
        'PO01-hang-flags',
        'Hoist and reorder the flags',
        line.line,
        () => bench.play(1),
        undefined,
        true,
      ),
    );
    const post = group(scene, 3.57, 0, -0.34);
    box(post, teal, 0, 0.26, 0, 0.84, 0.38, 0.63);
    box(post, cream, 0, 0.49, 0, 0.86, 0.12, 0.65);
    plaque(post, 'Fair', 0, 0.58, 0, 0.75);
    actions.push(
      choice(
        'PO01-send-flags',
        'Send the flags to dress the fair',
        post,
        () => bench.play(2),
        undefined,
        true,
      ),
    );
  }
  const working = bench.complete || (bench.tested && r.completed > 0);
  cable(
    scene,
    [
      [-2.3, -2.0],
      [-2.3, -1],
      [-0.2, -1],
    ],
    working,
  );
  return {
    scene,
    actions,
    focus: bench.direct && !bench.complete ? [0.15, 0.18, 10, 8.4] : [0.15, -0.2, 10, 7.6],
    message: bench.complete
      ? 'The flags are clean. Hoist them or send them to the night fair.'
      : `Wash with ${r.needs[0]} energy units. Rinse with ${r.needs[1]} ${r.needs[1] === 1 ? 'unit' : 'units'} the next hour. No battery. ${bench.direct ? 'Set the start time under the forecast.' : 'Choose the start.'}`,
    animate(t) {
      line.animate(t);
      fair.animate(t);
      if (working && !bench.plays) wash.drum.rotation.z = -Math.min(t, (r.completed || 2) * 1.3) * 4.7;
      if (bench.complete && bench.use === 2) {
        // A second line rises at the fair stall as the keeper sends the flags.
        fair.line.position.y = -0.5 * Math.max(0, 1 - t);
      }
    },
  };
}

const faces = ['East', 'Dormer', 'West'];
function roofProblem(round: number, level: number) {
  return pick(
    [
      {
        readings: [
          [2, 0],
          [1, 1],
          [0, 2],
        ],
        need: 2,
      },
      {
        readings: [
          [2, 1],
          [0, 2],
          [1, 0],
        ],
        need: 2,
      },
      {
        readings: [
          [1, 2],
          [2, 1],
          [0, 3],
        ],
        need: 3,
      },
    ],
    round,
    level,
  );
}
function roofResult(plan: Plan, round: number, level: number) {
  const { readings, need } = roofProblem(round, level);
  const selected = count(plan.faces, 7);
  const totals = [0, 0];
  for (let face = 0; face < 3; face++) {
    if (!bit(selected, face)) continue;
    totals[0]! += readings[face]![0]!;
    totals[1]! += readings[face]![1]!;
  }
  const pair = maskValid(plan.faces, 3) && bits(selected, 3) === 2;
  const success = pair && totals.every((value) => value >= need);
  return { readings, need, selected, totals, pair, success };
}
function roofCheck(plan: Plan, round: number, level: number) {
  const r = roofResult(plan, round, level);
  const short = r.totals.findIndex((n) => n < r.need);
  return {
    ok: r.success,
    skills: { data: r.success },
    feedback: r.success
      ? 'Both sunny hours keep the dryer moving.'
      : !r.pair
        ? 'The rack has exactly two panels. Clip one onto each of two roof faces.'
        : `The ${short === 0 ? 'morning' : 'afternoon'} dryer stops at ${energyReading(r.totals[short]!)}. It needs ${r.need}.`,
  };
}
function roofFrame(bench: Bench): PlaceFrame {
  const r = roofResult(bench.plan, bench.round, bench.level);
  const scene = sourceLand('Solar cottage with moving shade');
  const actions: Action[] = [];
  const house = cottage(scene, 0, -2.15, 5.4, 2.55, false);
  box(house, '#a97859', 0, 2.18, 0, 5.45, 0.12, 2.51);
  const roofSpots: [number, number, number, number][] = [
    [-1.83, 2.58, -0.04, 0.25],
    [0, 2.91, 0.12, 0],
    [1.83, 2.58, -0.04, -0.25],
  ];
  for (const [i, spot] of roofSpots.entries()) {
    const [x, y, z, tilt] = spot;
    const place = panel(house, x, y, z, 1.55, 1.53, tilt, bit(r.selected, i));
    plaque(place, faces[i]!, 0, 0.12, 1.02, 1.18);
    if (!bench.complete && !bench.direct)
      actions.push(
        choice(
          `PO02-face-${i}`,
          `${bit(r.selected, i) ? 'Lift panel from' : 'Fit panel to'} ${faces[i]} face`,
          place,
          () => bench.edit({ faces: r.selected ^ (1 << i) }, 'roof panels'),
          bit(r.selected, i),
        ),
      );
  }
  // Light prints record each roof face separately, with two adjacent hour slots.
  const afternoonShade: T.Mesh[] = [];
  const morningShade: T.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 2.15;
    const print = group(scene, x, 0, 1.33);
    box(print, darkWood, 0, 0.11, 0, 1.92, 0.22, 1.8);
    box(print, cream, 0, 0.25, 0, 1.86, 0.08, 1.73);
    plaque(print, faces[i]!, 0, 0.32, -0.61, 1.62);
    for (let j = 0; j < 2; j++) {
      const cx = (j - 0.5) * 0.86;
      plaque(print, j ? 'PM' : 'AM', cx, 0.32, -0.15, 0.77);
      if (bench.direct && !bench.complete) metres(print, r.readings[i]![j]!, cx, 0.32, 0.37, 0.38);
      for (let k = 0; k < (bench.direct && !bench.complete ? 0 : r.readings[i]![j]!); k++)
        energyTile(
          print,
          cx + (k - (r.readings[i]![j]! - 1) / 2) * 0.19,
          0.62,
          0.36,
          true,
          electricity,
          0.16,
        );
      const shadow = box(
        house,
        '#536777',
        roofSpots[i]![0],
        roofSpots[i]![1] + 0.14,
        -0.15,
        1.55,
        0.025,
        1.63,
      );
      shadow.material.transparent = true;
      shadow.material.opacity = r.readings[i]![j] === 0 ? 0.64 : r.readings[i]![j] === 1 ? 0.25 : 0.05;
      (j ? afternoonShade : morningShade).push(shadow);
    }
    if (!bench.complete && bench.direct)
      actions.push(
        choice(
          `PO02-print-${i}`,
          `${faces[i]} reads ${r.readings[i]![0]} in morning and ${r.readings[i]![1]} in afternoon. ${bit(r.selected, i) ? 'Lift' : 'Fit'} panel`,
          print,
          () => bench.edit({ faces: r.selected ^ (1 << i) }, 'numeric readings'),
          bit(r.selected, i),
        ),
      );
  }
  const dryer = group(scene, -3.55, 0, -0.3);
  box(dryer, steel, 0, 0.56, 0, 0.94, 1.04, 0.85);
  for (let row = 0; row < 2; row++) {
    box(dryer, cream, 0, 0.3 + row * 0.48, 0.06, 0.8, 0.07, 0.77);
    const dried =
      bench.complete || (bench.tested && r.pair && r.totals.slice(0, row + 1).every((n) => n >= r.need));
    for (let i = -1; i <= 1; i++)
      seedPot(dryer, i * 0.22, 0.12, 0.34 + row * 0.48, dried ? '#dda14d' : '#799ea8').scale.setScalar(0.51);
  }
  const sun = group(scene, 3.55, 0, -0.25);
  cylinder(sun, stone, 0, 0.18, 0, 0.48, 0.36);
  const dial = group(sun, 0, 0.42, 0);
  cylinder(dial, solarGold, 0, 0, 0, 0.39, 0.16, 0.39, 24);
  box(dial, steel, 0.14, 0.11, 0, 0.37, 0.06, 0.075);
  const afternoon = bench.use === 2 || (bench.tested && r.pair && r.totals[0]! >= r.need);
  morningShade.forEach((mesh) => (mesh.visible = !afternoon));
  afternoonShade.forEach((mesh) => (mesh.visible = afternoon));
  dial.rotation.y = afternoon ? Math.PI : 0;
  if (bench.complete) {
    actions.push(
      choice('PO02-dry-seeds', 'Swap the seeds in the dryer', dryer, () => bench.play(1), undefined, true),
    );
    actions.push(
      choice(
        'PO02-winter-sun',
        'Turn the sun dial to inspect moving shade',
        sun,
        () => bench.play(2),
        undefined,
        true,
      ),
    );
    if (bench.use === 1) {
      for (let i = -1; i <= 1; i++)
        seedPot(dryer, i * 0.23, 0.22, 1.16, bench.plays % 2 ? '#b66148' : '#e9d05d').scale.setScalar(0.61);
    }
  }
  return {
    scene,
    actions,
    focus: [0, -0.25, 10.2, 7.4],
    message: bench.complete
      ? 'The roof keeps both trays warm. Swap the seeds or explore the moving shade.'
      : `Fit two roof panels. The dryer needs ${r.need} energy units in each test hour, without storage. ${bench.direct ? 'Compare the AM/PM reading cards and choose two faces.' : r.readings.map((pair, i) => faces[i] + ' makes ' + pair.join(' and ')).join('; ') + '.'}`,
    animate(t) {
      if (bench.complete && bench.use === 2) {
        const turn = Math.min(t / 1.8, 1);
        dial.rotation.y = Math.PI * turn;
        morningShade.forEach((mesh) => (mesh.visible = turn < 0.5));
        afternoonShade.forEach((mesh) => (mesh.visible = turn >= 0.5));
      }
    },
  };
}

function meterProblem(round: number, level: number) {
  return pick(
    [
      { generation: 6, lights: 2, start: 1, end: 2, options: [2, 3, 4] },
      { generation: 7, lights: 1, start: 2, end: 4, options: [2, 3, 4] },
      { generation: 9, lights: 2, start: 3, end: 5, options: [4, 5, 6] },
    ],
    round,
    level,
  );
}
function meterResult(plan: Plan, round: number, level: number) {
  const p = meterProblem(round, level);
  const draw = plan.draw ?? 0;
  const spare = p.generation - p.lights - (p.end - p.start) - draw;
  const valid = Number.isSafeInteger(draw) && draw > 0 && draw <= p.generation;
  return { ...p, draw, spare, valid, ok: valid && spare === 0 };
}
function meterCheck(plan: Plan, round: number, level: number) {
  const r = meterResult(plan, round, level);
  return {
    ok: r.ok,
    skills: { sums: r.ok, energy: r.ok },
    feedback: r.ok
      ? `All the energy is accounted for. The sewing machine uses ${r.draw} units.`
      : !r.valid
        ? 'Set a positive draw for the hidden machine.'
        : r.spare > 0
          ? `${r.spare} energy ${r.spare === 1 ? 'unit is' : 'units are'} loose beyond the meter. Find a larger plug.`
          : `The plug asks for ${-r.spare} more than the cable has left. Find a smaller plug.`,
  };
}
function cellBank(parent: T.Object3D, x: number, z: number, stored: number) {
  const bank = group(parent, x, 0, z);
  box(bank, steel, 0, 0.16, 0, 3.4, 0.32, 0.8);
  for (let i = 0; i < 6; i++) {
    const at = (i - 2.5) * 0.49;
    box(bank, i < stored ? mint : '#b8bdb0', at, 0.53, 0, 0.4, 0.68, 0.55);
    box(bank, cream, at, 0.9, 0, 0.24, 0.11, 0.3);
    metres(bank, i + 1, at, 0.32, 0.44, 0.17);
  }
  return bank;
}
function meterFrame(bench: Bench): PlaceFrame {
  const r = meterResult(bench.plan, bench.round, bench.level);
  const scene = sourceLand('The cottage meter cupboard');
  const actions: Action[] = [];
  const house = cottage(scene, -0.1, -2.85, 4.6, 1.7);
  for (let i = -1; i <= 1; i++) panel(house, i * 1.43, 2.36, -0.46, 1.18, 1.02, i * -0.16);
  const incoming = group(scene, -3.5, 0, -1.2);
  box(incoming, steel, 0, 0.13, 0, 1.76, 0.26, 1.42);
  plaque(incoming, 'Made', 0, 0.33, -0.48, 1.5);
  for (let i = 0; i < r.generation; i++)
    energyTile(incoming, ((i % 3) - 1) * 0.37, 0.13 + Math.floor(i / 3) * 0.29, 0.37);
  const lamps = group(scene, 3.45, 0, -1.05);
  plaque(lamps, 'Lights: ' + r.lights, 0, 0.3, 0.56, 1.5);
  for (let i = 0; i < r.lights; i++) {
    cylinder(lamps, steel, (i - (r.lights - 1) / 2) * 0.45, 0.49, 0, 0.04, 0.94);
    cylinder(lamps, electricity, (i - (r.lights - 1) / 2) * 0.45, 1.02, 0, 0.14, 0.24, 0.1);
    cylinder(lamps, red, (i - (r.lights - 1) / 2) * 0.45, 1.21, 0, 0.18, 0.12, 0.05);
  }
  cellBank(scene, -1.75, -0.91, r.start);
  cellBank(scene, 1.75, -0.91, r.end);
  plaque(scene, 'Before: ' + r.start, -1.75, 0.39, -0.29, 2.4);
  plaque(scene, 'After: ' + r.end, 1.75, 0.39, -0.29, 2.4);
  cable(
    scene,
    [
      [-3.5, -0.4],
      [-3.5, 0.45],
      [3.45, 0.45],
      [3.45, -0.52],
    ],
    true,
  );
  cable(
    scene,
    [
      [0, 0.45],
      [0, 1.1],
    ],
    bench.complete || (bench.tested && r.valid),
  );
  const hidden = group(scene, 0, 0, 1.04);
  box(hidden, steel, 0, 0.53, 0, 1.34, 0.9, 0.91);
  if (bench.complete) {
    box(hidden, '#eadfc2', 0, 1.0, 0, 1.3, 0.14, 0.9);
    box(hidden, teal, 0.22, 1.29, 0, 0.75, 0.45, 0.3);
    box(hidden, teal, 0.47, 1.15, 0, 0.2, 0.37, 0.34);
    cylinder(hidden, brass, -0.08, 1.11, 0, 0.035, 0.23);
    const fabric = group(hidden, -0.25, 1.1, 0.19);
    box(
      fabric,
      bench.use === 1 ? ['#d27e50', '#d6b847', '#6f9c90'][bench.plays % 3]! : '#b5b2a2',
      0,
      0,
      0,
      0.47,
      0.035,
      0.57,
    );
    for (let i = -1; i <= 1; i++)
      box(fabric, cream, i * 0.12, 0.025, -i * 0.11, 0.045, 0.02, 0.13).rotation.y = 0.7;
    actions.push(
      choice(
        'PO03-stitch',
        'Stitch new motifs on the fair flags',
        hidden,
        () => bench.play(1),
        undefined,
        true,
      ),
    );
    const cupboard = group(scene, 3.5, 0, 1.4);
    box(cupboard, darkWood, 0, 0.55, 0, 0.9, 1.1, 0.69);
    box(cupboard, bench.use === 2 ? teal : wood, 0, 0.55, 0.38, 0.81, 1.0, 0.07);
    plaque(cupboard, 'Switch', 0, 1.16, 0, 0.9);
    actions.push(
      choice(
        'PO03-rewire',
        'Switch the cupboard to a display lamp',
        cupboard,
        () => bench.play(2),
        undefined,
        true,
      ),
    );
    if (bench.use === 2) {
      cable(
        scene,
        [
          [0.68, 1.1],
          [3.5, 1.1],
        ],
        true,
      );
      cylinder(cupboard, electricity, 0, 1.35, 0, 0.24, 0.26, 0.11);
    }
  } else {
    plaque(hidden, '?', 0, 1.03, 0, 1.1);
    if (bench.direct) {
      setting(scene, actions, 'PO03-ledger', 'Hidden draw', count(r.draw, r.generation), 0, r.generation, 2.5,
        (draw) => bench.edit({ draw }, 'energy subtraction'));
    } else for (let i = 0; i < r.options.length; i++) {
      const n = r.options[i]!;
      const plug = group(scene, (i - 1) * 1.58, 0, 2.5);
      box(plug, r.draw === n ? mint : wood, 0, 0.17, 0, 1.46, 0.34, 1.0);
      box(plug, steel, 0, 0.43, -0.08, 0.69, 0.27, 0.65);
      for (const side of [-1, 1]) box(plug, brass, side * 0.17, 0.43, -0.5, 0.07, 0.09, 0.25);
      metres(plug, n, 0, 0.36, 0.29, 0.34);
      actions.push(
        choice(
          `PO03-plug-${n}`,
          `Fit the plug labelled ${energyReading(n)}`,
          plug,
          () => bench.edit({ draw: n }, 'plug'),
          r.draw === n,
        ),
      );
    }
    if (bench.tested && r.valid && r.spare !== 0) {
      const n = Math.abs(r.spare);
      for (let i = 0; i < n; i++) energyTile(scene, 0.95 + i * 0.29, 0.77, 0.18, r.spare > 0, electricity);
    }
  }
  return {
    scene,
    actions,
    focus: [0, -0.25, 10.2, 7.5],
    message: bench.complete
      ? 'The hidden machine stitches fair flags. Make a pattern or switch to the cupboard lamp.'
      : `Roof makes ${r.generation}, lights use ${r.lights}. Bank rises from ${r.start} to ${r.end}.  ${bench.direct ? 'Set the ledger draw after subtracting the lights and the change in the bank.' : 'Find the hidden draw.'}`,
    animate(t) {
      if (bench.complete && bench.use === 1) hidden.position.y = Math.sin(t * 20) * 0.009;
    },
  };
}

function strokeProblem(round: number, level: number) {
  return pick(
    [
      { winds: [1, 2, 3, 0], cost: 2, water: 3, target: 6, deadline: 12 },
      { winds: [3, 0, 2, 3], cost: 2, water: 2, target: 4, deadline: 12 },
      { winds: [2, 3, 3, 1], cost: 3, water: 4, target: 8, deadline: 12 },
    ],
    round,
    level,
  );
}
function strokeResult(plan: Plan, round: number, level: number) {
  const p = strokeProblem(round, level);
  const mask = count(plan.hours, 15);
  const valid = maskValid(plan.hours, p.winds.length);
  const scheduled = p.winds.map((_, i) => bit(mask, i));
  const groups = valid && bits(mask, 4) * p.water === p.target;
  const time =
    valid && scheduled.some(Boolean) && scheduled.every((yes, i) => !yes || i + hourStart < p.deadline);
  const energy =
    valid && scheduled.some(Boolean) && scheduled.every((yes, i) => !yes || p.winds[i]! >= p.cost);
  const stop = p.winds.findIndex(
    (yielded, i) => scheduled[i] && (yielded < p.cost || i + hourStart >= p.deadline),
  );
  const done = scheduled.reduce((sum, yes, i) => sum + Number(yes && (stop < 0 || i < stop)), 0);
  return { ...p, mask, scheduled, groups, time, energy, stop, done, ok: groups && time && energy };
}
function strokeCheck(plan: Plan, round: number, level: number) {
  const r = strokeResult(plan, round, level);
  return {
    ok: r.ok,
    skills: { groups: r.groups, time: r.time, energy: r.energy },
    feedback: r.ok
      ? `The trough holds ${r.target} litres before noon.`
      : r.stop >= 0
        ? r.stop + hourStart >= r.deadline
          ? 'The noon stroke would be after the promise. Move its peg to an earlier hour.'
          : `At ${hour(r.stop + hourStart)} the piston has only ${energyReading(r.winds[r.stop]!)}. It needs ${r.cost} for one full stroke.`
        : r.done * r.water < r.target
          ? `${r.done * r.water} litres reach the trough. Plan more whole strokes.`
          : 'The trough would overflow. Remove an extra stroke.',
  };
}
function troughPool(scene: T.Group, x: number, z: number, litres: number, target: number, externalGauge = false) {
  const trough = group(scene, x, 0, z);
  box(trough, stone, 0, 0.15, 0, 2.15, 0.31, 1.38);
  for (const s of [-1, 1]) {
    box(trough, '#ddd5bc', s * 1.02, 0.36, 0, 0.14, 0.25, 1.37);
    box(trough, '#ddd5bc', 0, 0.36, s * 0.62, 2.02, 0.25, 0.15);
  }
  const fluid = box(trough, wetBlue, 0, 0.245, 0, 1.9, 0.09, 1.04);
  function fill(n: number) {
    fluid.visible = n > 0;
    fluid.position.y = 0.24 + (Math.min(target, Math.max(0, n)) / target) * 0.17;
  }
  fill(litres);
  if (!externalGauge) plaque(trough, target + ' litres', 0, 0.48, 0.53, 1.5);
  return { trough, fill };
}
// A duckling floats inside the filled trough. Its bill reaches the surface
// before it lifts its head. The whole model remains part of the trough hit area.
function duck(trough: T.Group, plays: number) {
  const water = 0.455;
  const root = group(trough, 0, water, 0);
  root.name = 'Trough duckling';
  function oval(parent: T.Group, colour: string, x: number, y: number, z: number,
    rx: number, ry: number, rz: number) {
    const piece = new T.Mesh(new T.SphereGeometry(1, 18, 12), new T.MeshStandardMaterial({ color: colour }));
    piece.position.set(x, y, z);
    piece.scale.set(rx, ry, rz);
    parent.add(piece);
    return piece;
  }
  oval(root, '#ffc452', -.09, .16, 0, .46, .285, .29);
  oval(root, '#ffe48c', -.46, .26, 0, .19, .095, .14).rotation.z = -.42;
  const neck = group(root, .17, .29, 0);
  oval(neck, '#ffda62', .06, .23, 0, .265, .26, .255);
  const bill = oval(neck, '#f17b22', .365, .16, 0, .154, .065, .133);
  bill.name = 'Duckling bill';
  const eyes = [-1, 1].map(side => {
    oval(root, '#ffea9b', -.145, .21, side * .248, .28, .15, .074).rotation.z = -.21;
    const eye = group(neck, .19, .28, side * .218);
    oval(eye, navy, 0, 0, 0, .044, .054, .035);
    oval(eye, cream, .012, .018, side * .026, .014, .014, .012);
    return eye;
  });
  const ring = new T.Mesh(new T.RingGeometry(.965, 1, 48),
    new T.MeshBasicMaterial({ color: '#c5fcff', transparent: true, opacity: 0 }));
  ring.name = 'Duckling sip ripple';
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, water + .004, 0);
  ring.visible = false;
  trough.add(ring);
  const tip = new T.Vector3();
  // Alternate short drinks with longer pauses to look about. The first sip
  // is always close to arrival, but the order changes on repeat visits.
  const routines = [
    { duration: 5.9, wait: 1.25, hold: .34, look: .48 },
    { duration: 7.5, wait: 1.08, hold: .42, look: -.42 },
    { duration: 6.7, wait: 1.33, hold: .26, look: .22 },
    { duration: 8.2, wait: 1.12, hold: .34, look: -.34 },
    { duration: 6.3, wait: 1.20, hold: .40, look: .42 },
  ];
  const first = Math.max(0, plays - 1) % routines.length;
  const order = [...routines.slice(first), ...routines.slice(0, first)];
  const total = order.reduce((sum, routine) => sum + routine.duration, 0);
  const smooth = (v: number) => {
    const u = T.MathUtils.clamp(v, 0, 1);
    return u * u * (3 - 2 * u);
  };
  const pulse = (phase: number, start: number, rise: number, hold: number, fall: number) =>
    smooth((phase - start) / rise) - smooth((phase - start - rise - hold) / fall);
  return (t: number) => {
    // Use elapsed time, keeping pose continuous even if a display skips frames.
    let phase = t % total;
    let routine = order[0]!;
    for (const next of order) {
      routine = next;
      if (phase < next.duration) break;
      phase -= next.duration;
    }
    const dip = pulse(phase, routine.wait, .67, routine.hold, .52);
    const liftStart = routine.wait + .67 + routine.hold + .24;
    const lift = pulse(phase, liftStart, .5, .13, .62);
    const glance = pulse(phase, liftStart + 1.32, .45, .37, .62);
    const drift = first * .79;
    root.position.x = -.06 + .125 * Math.sin(t * 1.04 + drift) + .025 * Math.sin(t * 2.09);
    root.position.y = water + (1 - dip) * .016 * Math.sin(t * 3);
    root.rotation.y = -.32 + .21 * Math.sin(t * 1.07 + drift);
    neck.rotation.z = -.904 * dip + .35 * lift + .075 * glance;
    neck.rotation.y = routine.look * glance;
    const blink = pulse(phase, liftStart + .58, .08, .02, .12);
    const idleBlink = pulse(phase, routine.duration - .63, .08, .02, .12);
    for (const eye of eyes) eye.scale.y = 1 - .93 * Math.max(blink, idleBlink);
    const spread = (phase - routine.wait - .55) / (.68 + routine.hold);
    ring.visible = spread >= 0 && spread <= 1;
    if (ring.visible) {
      tip.copy(bill.position).applyAxisAngle(axisZ, neck.rotation.z).add(neck.position)
        .applyAxisAngle(axisY, root.rotation.y).add(root.position);
      ring.position.x = tip.x;
      ring.position.z = tip.z;
      ring.scale.setScalar(.085 + .15 * spread);
      ring.material.opacity = .87 * smooth(spread * 12) * (1 - spread);
    }
  };
}
const axisY = new T.Vector3(0, 1, 0);
const axisZ = new T.Vector3(0, 0, 1);
function windLandscape(name: string) {
  const scene = sourceLand(name, true);
  for (const side of [-1, 1]) {
    box(scene, stone, side * 4.45, 0.13, -2.5, 0.44, 0.26, 3.3);
    for (let i = -2; i <= 2; i++)
      box(scene, i % 2 ? '#a6a68e' : '#d7cdb0', side * 4.45, 0.28, -2.5 + i * 0.61, 0.48, 0.12, 0.52);
  }
  return scene;
}
// Integrate full forecast intervals as well as the current one. A slow
// display can cross several hours between draws without skipping their wind.
function rotorAngle(winds: number[], step: number, elapsed: number, period: number) {
  let windSeconds = (elapsed - step * period) * winds[step]!;
  for (let i = 0; i < step; i++) windSeconds += period * winds[i]!;
  return -0.9 * windSeconds;
}

function strokeFrame(bench: Bench): PlaceFrame {
  const r = strokeResult(bench.plan, bench.round, bench.level);
  const scene = windLandscape('Wind turbine and trough pump');
  const actions: Action[] = [];
  const wind = turbine(scene, -2.9, -2.45);
  const machine = pump(scene, -0.75, -1.8, true);
  const troughX = bench.complete && bench.use === 2 ? 3.0 : 1.97;
  const active = bench.tested || bench.complete;
  const water = active ? r.done * r.water : 0;
  const pool = troughPool(scene, troughX, -1.45, water, r.target);
  const gauge = tank(scene, 3.52, -2.75, r.target, water, 1.1);
  cable(
    scene,
    [
      [-2.9, -2.0],
      [-2.9, -1.35],
      [-0.75, -1.35],
    ],
    true,
  );
  cable(
    scene,
    [
      [-0.75, -1.35],
      [-0.75, -0.7],
      [troughX, -0.7],
      [troughX, -1.45],
    ],
    active && water > 0,
    true,
  );
  const playing = bench.complete && bench.use !== 0;
  const cols = playing || (bench.direct && !bench.complete)
    ? []
    : forecast(scene, r.winds, r.scheduled, hourStart, 2.53, 'Wind', true);
  if (bench.direct && !bench.complete) programme(scene, actions, 'PO04', r.winds, r.mask, r.water,
    (hours) => bench.edit({ hours }, 'energy groups'),
    bench.tested ? r.scheduled.map((_, i) => strokeStatus(r.scheduled, r.stop, i)) : undefined, r.deadline);
  for (const [i, col] of cols.entries()) {
    if (r.scheduled[i]) {
      const peg = group(col, 0.62, 0.45, 0.76);
      cylinder(peg, i === r.stop && active ? red : mint, 0, 0.03, 0, 0.12, 0.18);
      box(peg, cream, 0, 0.15, 0, 0.09, 0.15, 0.26);
      if (i === r.stop && active) box(col, red, 0, 0.36, 1.03, 1.18, 0.06, 0.085);
    }
    if (!active) {
      box(col, r.scheduled[i] ? teal : darkWood, 0, .23, 1.59, 1.68, .21, 1);
      plaque(col, r.scheduled[i] ? 'On' : 'Off', 0, .39, 1.58, 1.5, 218, .8);
    } else {
      const status = strokeStatus(r.scheduled, r.stop, i);
      plaque(col, status, 0, .39, 1.58, 1.59, 260, .88);
    }
    if (!bench.complete)
      actions.push(
        choice(
          `PO04-hour-${hourStart + i}`,
          `${r.scheduled[i] ? 'Remove' : 'Schedule'} one pump stroke at ${hour(hourStart + i)}, ${energyReading(r.winds[i]!)}` +
            (active ? ', ' + strokeStatus(r.scheduled, r.stop, i) : ''),
          col,
          () => bench.edit({ hours: r.mask ^ (1 << i) }, 'stroke pegs'),
          r.scheduled[i],
        ),
      );
  }
  const leaf = group(scene, troughX, 0.5, -1.45);
  leaf.visible = bench.complete && bench.use === 1;
  // The full water surface is at 0.455. Keep the blade and vein above it.
  const blade = new T.Mesh(new T.SphereGeometry(.32, 12, 8),
    new T.MeshStandardMaterial({color: bench.plays % 2 ? '#fc9f17' : '#b3ec47'}));
  blade.scale.set(1.28, .12, .78);
  leaf.add(blade);
  box(leaf, '#6b471b', -.06, .04, 0, .74, .028, .033);
  for (const side of [-1, 1]) box(leaf, cream, -.04, .042, side * .08, .23, .02, .03).rotation.y = -side * .64;
  const swim = bench.complete && bench.use === 2 ? duck(pool.trough, bench.plays) : undefined;
  const rail = group(scene, 3.6, 0, 0.2);
  box(rail, stone, 0, 0.11, 0, 0.97, 0.22, 0.65);
  plaque(rail, 'Trough', 0, 0.26, 0, 0.92);
  if (bench.complete) {
    const float = choice(
      'PO04-float-leaf',
      'Float a leaf through the full trough',
      pool.trough,
      () => bench.play(1),
      undefined,
      true,
    );
    // Leave room for the crown as the duck raises its bill after a sip.
    if (swim) float.pinHeight = 1.72;
    actions.push(float);
    const move = choice('PO04-move-trough', 'Move the trough for the ducks', rail, () => bench.play(2), undefined, true);
    move.pinHeight = .28;
    move.pinBelow = true;
    actions.push(move);
  } else leaf.visible = false;
  let began: number | undefined;
  return {
    scene,
    actions,
    stableRows: !bench.complete,
    focus: playing
      ? [swim ? 2.87 : 2.15, -1.25, swim ? 4.1 : 5.1, 4.1]
      : bench.direct ? [0, 1.2, 9.8, 11.6] : [0, .68, 10, 10.4],
    message: bench.complete
      ? bench.use === 1 ? 'Your leaf is floating. Tap again to change its colour or invite the ducks.'
        : swim ? 'The duckling is drinking. Tap the water to float a leaf.'
          : 'The trough is full. Float a leaf or move the trough for the ducks.'
      : `Fill ${r.target} litres before noon. Each stroke uses ${r.cost} energy and lifts ${r.water} litres. ${bench.direct ? 'Switch on the energy rows you want.' : 'Tap Off under an hour to turn it on.'}`,
    animate(t) {
      began ??= t;
      const elapsed = t - began;
      const period = 1.15;
      const step = Math.min(r.stop >= 0 ? r.stop : r.winds.length - 1, Math.floor(elapsed / period));
      wind.rotor.rotation.z = rotorAngle(r.winds, step, elapsed, period);
      wind.sock.rotation.z = -0.4 + r.winds[step]! * 0.12;
      if (active && (!bench.complete || !bench.plays)) {
        const progress = Math.min(period, elapsed - step * period) / period;
        const powered = r.scheduled[step] && (r.stop < 0 || step < r.stop);
        machine.piston.position.y = 1.23 + (powered ? 0.35 * Math.sin(progress * Math.PI) : 0);
        const completed = r.scheduled.reduce(
          (sum, yes, i) =>
            sum + Number(yes && (r.stop < 0 || i < r.stop) && (i < step || (i === step && progress >= 1))),
          0,
        );
        pool.fill(completed * r.water);
        gauge.fill(completed * r.water);
      }
      if (bench.complete && bench.use === 1) {
        leaf.position.x = troughX + 0.53 * Math.sin(elapsed * 1.3);
        leaf.position.z = -1.5 + 0.16 * Math.cos(elapsed * 1.3);
        leaf.rotation.y = elapsed * .75;
      }
      swim?.(elapsed);
    },
  };
}

function releaseProblem(round: number, level: number) {
  return pick(
    [
      { upper: 5, capacity: 6, inflow: 3, pond: 4 },
      { upper: 4, capacity: 6, inflow: 3, pond: 4 },
      { upper: 7, capacity: 8, inflow: 4, pond: 5 },
    ],
    round,
    level,
  );
}
function releaseResult(plan: Plan, round: number, level: number) {
  const p = releaseProblem(round, level);
  const release = plan.release ?? 0;
  const valid = Number.isSafeInteger(release) && release >= 0 && release <= p.upper && release <= p.pond;
  const total = p.upper - release + p.inflow;
  const spill = Math.max(0, total - p.capacity);
  const after = Math.min(p.capacity, Math.max(0, total));
  return { ...p, release, valid, spill, after, ok: valid && spill === 0 && after === p.capacity };
}
function releaseCheck(plan: Plan, round: number, level: number) {
  const r = releaseResult(plan, round, level);
  return {
    ok: r.ok,
    skills: { capacity: r.ok },
    feedback: r.ok
      ? `All the water is kept. Upper tank: ${r.capacity} litres. Pond: ${r.release} litres.`
      : !r.valid
        ? 'The lower pond cannot take that release.'
        : r.spill
          ? `${r.spill} ${r.spill === 1 ? 'litre spills' : 'litres spill'} into the measuring jug. Leave more room before the stroke.`
          : `The upper tank has ${r.after} of ${r.capacity} litres. You let too much water down.`,
  };
}
// The raised scale has one face per integer reading. Only expose a new
// whole litre once it reaches the vessel, even during a fractional stroke.
function litreScale(parent: T.Object3D, x: number, y: number, z: number, limit: number,
  width: number, text: (n: number) => string) {
  const sign = group(parent, x, y, z);
  sign.rotation.x = .55;
  box(sign, darkWood, 0, 0, 0, width, .17, 1.16);
  const faces = Array.from({ length: limit + 1 }, (_, n) => {
    const face = group(sign);
    face.name = text(n);
    plaque(face, face.name, 0, .14, 0, width - .14, Math.round(width * 130), 1.03);
    return face;
  });
  return (amount: number) => {
    const reading = Math.max(0, Math.min(limit, Math.floor(amount + 1e-6)));
    faces.forEach((face, n) => { face.visible = n === reading; });
  };
}

function releaseFrame(bench: Bench): PlaceFrame {
  const r = releaseResult(bench.plan, bench.round, bench.level);
  const scene = windLandscape('The upper tank and lower reed pond');
  const actions: Action[] = [];
  const active = bench.tested || bench.complete;
  const chosen = count(bench.plan.release, r.pond);
  const upper = tank(scene, -1.18, -2.28, r.capacity, r.upper, 1.72, true);
  upper.container.position.y = .68;
  box(scene, stone, -1.18, .34, -2.28, 2.05, .68, 1.34);
  const wind = turbine(scene, -3.55, -2.56);
  const machine = pump(scene, .87, -2.27, true);
  const jug = tank(scene, 3.16, -2.28, r.inflow, 0, 1.27, true);
  // Route overflow above the pump rather than silently filling an unconnected jug.
  box(scene, steel, 1.43, 2.38, -2.28, 3.62, .16, .29);
  box(scene, steel, 3.16, 2.21, -2.28, .22, .44, .29);
  const overflow = group(scene);
  overflow.name = 'Spillway';
  box(overflow, wetBlue, 1.43, 2.48, -2.28, 3.62, .08, .22);
  box(overflow, wetBlue, 3.16, 1.35, -2.28, .15, 2.22, .16);
  const pond = troughPool(scene, -1.92, 1.65, 0, r.pond, true);
  pond.trough.scale.set(2.12, 1.3, 1.99);
  const level = litreScale(scene, -1.18, 3.15, -2.74, r.capacity, 3.17, n => n + ' / ' + r.capacity + ' L');
  const spill = litreScale(scene, 3.16, 2.57, -2.74, r.inflow, 3.42, n => 'Spill ' + n + ' L');
  const saved = litreScale(scene, -1.92, .67, 3.05, r.pond, 3.86, n => 'Pond ' + n + '/' + r.pond + ' L');
  function fill(tankL: number, pondL: number) {
    const lost = Math.max(0, tankL - r.capacity);
    overflow.visible = lost > 0;
    upper.fill(tankL);
    pond.fill(pondL);
    jug.fill(lost);
    level(tankL);
    saved(pondL);
    spill(lost);
  }
  fill(active ? r.upper - chosen + r.inflow : r.upper, active ? chosen : 0);
  cable(scene, [[-3.55, -2.99], [-3.55, -3.59], [.87, -3.59], [.87, -2.73]], true);
  cable(scene, [[.87, -1.9], [.87, -1.36], [-1.18, -1.36], [-1.18, -1.7]], active, true);
  cable(scene, [[-1.18, -1.7], [-1.18, .5]], active && chosen > 0, true);
  const gate = group(scene, -1.18, 0, -.38);
  cylinder(gate, brass, 0, .43, 0, .08, .66);
  box(gate, red, 0, .8, 0, .68, .16, .19);
  plaque(scene, '+' + r.inflow + ' L', .94, .35, -.59, 1.9, 226, 1.05);
  if (bench.direct && !bench.complete) {
    setting(scene, actions, 'PO05-level', 'Leave (L)', r.upper - chosen, r.upper - Math.min(r.pond, r.upper), r.upper, 5.49,
      (level) => bench.edit({ release: r.upper - level }, 'target tank volume'));
  } else if (!bench.complete) {
    const collar = group(scene, 0, 0, 5.43);
    const step = 8.95 / (r.pond + 1);
    box(collar, darkWood, 0, .12, 0, 9.08, .24, 1.72);
    plaque(collar, 'Release litres', 0, .32, -1.39, 5.67, 692, 1.06);
    for (let n = 0; n <= r.pond; n++) {
      const mark = group(collar, (n - r.pond / 2) * step, .27, 0);
      box(mark, chosen === n ? '#b6d6bd' : cream, 0, 0, 0, step - .09, .16, 1.52);
      metres(mark, n, 0, .1, .08, .76);
      if (chosen === n) box(mark, teal, 0, .13, -.62, step - .22, .09, .16);
      actions.push(choice('PO05-release-' + n, 'Set the sluice collar to ' + n + ' litres', mark,
        () => bench.edit({ release: n }, 'collar'), chosen === n));
    }
  }

  const raft = group(pond.trough, -.53, .285 + chosen / r.pond * .17, 0);
  raft.name = 'Reed raft';
  for (let i = -2; i <= 2; i++) box(raft, i % 2 ? wood : brass, i * .096, .013, 0, .088, .058, .38);
  for (const z of [-.13, .13]) box(raft, darkWood, 0, .05, z, .49, .024, .035);
  cylinder(raft, darkWood, 0, .37, 0, .019, .73);
  for (let i = 0; i < 5; i++) {
    const width = .24 - .04 * i;
    box(raft, i === 2 ? cream : red, width / 2, .24 + .089 * i, 0, width, .09, .032);
  }
  raft.visible = bench.complete && bench.use === 1;
  const bed = group(scene, 2.48, 0, 1.78);
  const watering = bench.complete && bench.use === 2;
  box(bed, darkWood, 0, .15, 0, 3.32, .3, 2.4);
  box(bed, watering ? '#53784e' : '#896844', 0, .29, 0, 3.14, .12, 2.24);
  for (const row of [-.49, .49]) for (let i = -1; i <= 1; i++)
    seedPot(bed, i * .95, row, .35).scale.setScalar(watering ? 1.7 : 1.15);
  const runnels = group(scene);
  runnels.visible = watering;
  // Each arrow grows at the inlet and vanishes at the far end before
  // wrapping. Half-cycle spacing keeps a full-size arrow in both channels.
  const arrows: { mark: T.Group; sign: number; offset: number }[] = [];
  for (const [i, z] of [1.03, 2.52].entries()) {
    const sign = i ? -1 : 1;
    box(runnels, navy, .49, .565, z, 1.63, .21, .84);
    box(runnels, '#135678', .49, .69, z, 1.57, .05, .73);
    for (const offset of [.25, .75]) {
      const mark = group(runnels, .49, .77, z);
      mark.name = (i ? 'Return current' : 'Watering current') + (offset > .5 ? ' second' : '');
      for (const edge of [-1, 1]) {
        const arm = box(mark, '#fff4a6', 0, 0, edge * .128, .41, .07, .145);
        arm.rotation.y = edge * sign * .79;
      }
      arrows.push({ mark, sign, offset });
    }
  }
  function current(seconds: number) {
    for (const { mark, sign, offset } of arrows) {
      const phase = (seconds * .63 + offset) % 1;
      mark.position.x = .49 + sign * 1.42 * (phase - .5);
      const size = Math.min(1, 4 * Math.min(phase, 1 - phase));
      mark.scale.set(size, 1, size);
    }
  }
  current(0);
  if (bench.complete) {
    actions.push(
      choice('PO05-raft-pond', 'Float a reed raft in the pond', pond.trough, () => bench.play(1), raft.visible),
      choice('PO05-water-beds', 'Divert pond water through Bumble’s beds and back', bed, () => bench.play(2), watering),
    );
  }
  let began: number | undefined;
  return {
    scene,
    actions,
    stableRows: !bench.complete,
    focus: [0, .85, 10.25, 10.9],
    message: bench.complete
      ? 'Tap the pond to sail a raft or the beds to water the flowers.'
      : `Tank ${r.upper} of ${r.capacity} L. A ${r.inflow} L stroke is coming. Pond holds ${r.pond} L. ${bench.direct ? 'Set how much to leave in the tank.' : 'How much to release first?'}`,
    animate(t) {
      began ??= t;
      const elapsed = t - began;
      wind.rotor.rotation.z = -t * 1.5;
      if (active && (!bench.complete || !bench.plays)) {
        const down = Math.min(elapsed / 1.1, 1);
        const up = Math.max(0, Math.min((elapsed - 1.1) / 1.3, 1));
        fill(r.upper - chosen * down + r.inflow * up, chosen * down);
        gate.rotation.y = Math.PI * .4 * Math.sin(Math.PI * down);
        machine.piston.position.y = 1.23 + .32 * Math.sin(up * Math.PI);
      }
      if (raft.visible) {
        raft.position.x = -.55 * Math.cos(elapsed * .9);
        raft.position.z = .17 * Math.sin(elapsed * .9);
        raft.rotation.y = .14 * Math.sin(elapsed * .9);
      }
      if (watering) current(elapsed);
    },
  };
}

type Head = { cost: number; water: number };
function headProblem(round: number, level: number) {
  return pick(
    [
      {
        winds: [1, 1, 3],
        heads: [
          { cost: 1, water: 2 },
          { cost: 3, water: 5 },
        ],
        target: 6,
      },
      {
        winds: [3, 3, 0],
        heads: [
          { cost: 1, water: 2 },
          { cost: 3, water: 5 },
        ],
        target: 10,
      },
      {
        winds: [2, 2, 3],
        heads: [
          { cost: 2, water: 3 },
          { cost: 3, water: 7 },
        ],
        target: 9,
      },
    ],
    round,
    level,
  );
}
function headResult(plan: Plan, round: number, level: number) {
  const p = headProblem(round, level);
  const head = count(plan.head, 2);
  const selected: Head | undefined = p.heads[head - 1];
  const actualMask = selected
    ? p.winds.reduce((mask, n, i) => (n >= selected.cost ? mask | (1 << i) : mask), 0)
    : 0;
  const actualStrokes = bits(actualMask, p.winds.length);
  const forecastMask = count(plan.strokes, 7);
  const valid = !!selected && maskValid(plan.strokes, p.winds.length);
  const groups = valid && bits(forecastMask, p.winds.length) === actualStrokes;
  const water = actualStrokes * (selected?.water ?? 0);
  const data = valid && forecastMask === actualMask && water >= p.target;
  return {
    ...p,
    head,
    selected,
    actualMask,
    actualStrokes,
    forecastMask,
    water,
    valid,
    groups,
    data,
    ok: groups && data,
  };
}
function headCheck(plan: Plan, round: number, level: number) {
  const r = headResult(plan, round, level);
  return {
    ok: r.ok,
    skills: { data: r.data, groups: r.groups },
    feedback: r.ok
      ? `${r.actualStrokes} strokes × ${r.selected!.water} litres = ${r.water} litres.`
      : !r.selected
        ? 'Fit a pump head for the shift.'
        : r.forecastMask !== r.actualMask
          ? 'Compare each hour’s wind with the energy a full stroke needs. Move the stroke marks to the hours that can run.'
          : `This head pumps ${r.water} litres by the end. The tank needs ${r.target}. Try the other head.`,
  };
}
// A redraw after a diversion replaces the meshes, but the completed plan
// retains its identity. Keep motion local to it without writing to a save.
type Shaft = { angle: number; speed: number };
const shafts = new WeakMap<Plan, [Shaft, Shaft]>();

// An underslung catch pool and two mirror-image chutes. The water hits
// the inner paddles, so the two shafts turn in opposite directions.
function waterwheel(parent: T.Group, side: number, colour: string, running: boolean, shaft: Shaft) {
  const base = group(parent, side * 2.12, 0, 2.4);
  const wheel = group(base, 0, 1.32, 0);
  wheel.name = side < 0 ? 'Green runner' : 'Red runner';
  for (const z of [-.62, .62]) {
    box(base, stone, 0, .21, z, .8, .42, .44);
    box(base, darkWood, 0, .86, z, .29, 1.19, .25);
    const rim = new T.Mesh(new T.TorusGeometry(.89, .08, 6, 32), new T.MeshStandardMaterial({ color: darkWood }));
    rim.position.z = Math.sign(z) * .22;
    wheel.add(rim);
  }
  for (let i = 0; i < 10; i++) {
    const vane = group(wheel);
    vane.rotation.z = i * Math.PI / 5;
    box(vane, wood, 0, .49, 0, .1, .93, .13);
    box(vane, i === 0 ? cream : colour, 0, 1, 0, .17, .24, .63);
    if (i === 0) cylinder(vane, cream, 0, .86, .32, .125, .1).rotation.x = Math.PI / 2;
    box(vane, i === 0 ? cream : brass, 0, 1.115, 0, .18, .045, .65);
  }
  cylinder(base, brass, 0, 1.32, 0, .16, 1.56).rotation.x = Math.PI / 2;
  const flow = group(parent);
  flow.name = wheel.name + ' flow';
  flow.visible = running;
  const x = side * 1.12;
  // Stop the fixed channel behind the paddles. Only the jet crosses the gap.
  const chute = group(parent, x, 0, .56);
  chute.name = wheel.name + ' chute';
  box(chute, darkWood, 0, 1.65, 0, .6, .12, 2.74);
  for (const edge of [-.27, .27]) box(chute, wood, edge, 1.77, 0, .09, .28, 2.74);
  box(flow, wetBlue, x, 1.77, .56, .45, .14, 2.76);
  box(flow, wetBlue, x, 1.71, 2.17, .42, .14, .54).rotation.x = .24;
  box(flow, wetBlue, x, .97, 2.4, .42, 1.46, .22).name = wheel.name + ' jet';
  const ripples = Array.from({ length: 6 }, () => box(flow, '#defaff', x, 1.85, 0, .32, .045, .06));
  const drops = Array.from({ length: 5 }, () => box(flow, '#defaff', x, .31, 2.56, .09, .09, .09));
  const start = { ...shaft };
  const target = running ? side * 1.82 : 0;
  function drive(seconds: number) {
    const t = Math.max(0, seconds);
    // Integrate an exponential approach to the driven speed (or rest).
    const decay = Math.exp(-t / .32);
    shaft.speed = target + (start.speed - target) * decay;
    shaft.angle = start.angle + target * t + (start.speed - target) * .32 * (1 - decay);
    wheel.rotation.z = shaft.angle;
    if (!running) return;
    ripples.forEach((mark, i) => {
      const d = (t * 2 + i * .75) % 4.5;
      const fall = Math.max(0, d - 3.23);
      mark.position.set(x, 1.85 - .24 * Math.max(0, Math.min(d, 3.23) - 2.62) - fall * fall, -.69 + Math.min(d, 3.23));
    });
    drops.forEach((drop, i) => {
      const u = (t * 2.1 + i / drops.length) % 1;
      drop.position.set(x + side * u * (.34 + i * .08), .26 + 1.35 * u * (1 - u), 2.58 + u * .47);
    });
  }
  drive(0);
  return { base, drive };
}

function headFrame(bench: Bench): PlaceFrame {
  const r = headResult(bench.plan, bench.round, bench.level);
  const scene = windLandscape('Wind pump heads and test tank');
  const actions: Action[] = [];
  const active = bench.tested || bench.complete;
  const wind = turbine(scene, -3.1, -2.8);
  const machine = pump(scene, -1.62, -3.12, r.head === 2);
  const upper = tank(scene, 2.35, -2.25, r.target, 0, 1.66, true);
  // Mount the gauge above the glass so neither the outlet nor a moving
  // piston can cover it. Keep just the achievable readings for this head.
  const litres = r.selected?.water ?? 0;
  const gauges = new Map<number, T.Group>();
  box(scene, steel, 2.35, 2.16, -2.73, .14, .65, .14);
  for (let i = 0; i <= r.actualStrokes; i++) {
    const amount = Math.min(r.target, litres * i);
    const face = group(scene, 2.35, 2.65, -2.73);
    face.name = 'Gauge ' + amount;
    face.rotation.x = .55;
    box(face, darkWood, 0, 0, 0, 3.4, .17, 1.17);
    plaque(face, amount + ' / ' + r.target + ' L', 0, .14, 0, 3.23, 445, 1.05);
    gauges.set(amount, face);
  }
  function fill(amount: number) {
    upper.fill(amount);
    for (const [value, face] of gauges) face.visible = value === Math.min(amount, r.target);
  }
  fill(active ? r.water : 0);
  cable(
    scene,
    [
      [-3.1, -2.32],
      [-3.1, -1.62],
      [-1.62, -1.62],
      [-1.62, -2.6],
    ],
    r.head > 0,
  );
  cable(
    scene,
    [
      [-1.62, -2.6],
      [-1.28, -2.6],
      [-1.28, -1.13],
      [2.35, -1.13],
      [2.35, -1.73],
    ],
    active && r.water > 0,
    true,
  );
  let drive: ((seconds: number) => void) | undefined;
  if (!bench.complete) {
    for (const [i, head] of r.heads.entries()) {
      const part = group(scene, i ? 2.26 : -2.26, 0, .84);
      box(part, r.head === i + 1 ? '#bdd4ba' : wood, 0, .15, 0, 4.38, .29, 3.7);
      // A real removable piston head with two engraved readings, kept separate.
      const radius = i ? 0.31 : 0.2;
      cylinder(part, i ? steel : mint, 0, 0.43, -1.53, radius, 0.37);
      cylinder(part, brass, 0, 0.67, -1.53, radius * 0.37, 0.25);
      plaque(part, head.cost + ' energy', 0, 0.34, -.46, 4.17, 428, 1.44);
      plaque(part, head.water + ' litres', 0, 0.34, 1.02, 4.17, 428, 1.44);
      actions.push(
        choice(
          `PO06-head-${i + 1}`,
          `Fit ${i === 0 ? 'small' : 'large'} head: ${energyReading(head.cost)} for ${head.water} litres per stroke`,
          part,
          () => bench.edit({ head: i + 1 }, bench.direct ? 'head readings' : 'pump head'),
          r.head === i + 1,
        ),
      );
    }
  }
  const cols = bench.direct || bench.complete ? [] : forecast(
    scene,
    r.winds,
    r.winds.map((_, i) => bit(r.forecastMask, i)),
    hourStart,
    4.57,
    'Wind',
    true,
  );
  if (bench.direct && !bench.complete) programme(scene, actions, 'PO06', r.winds, r.forecastMask, r.selected?.water ?? 0,
    (strokes) => bench.edit({ strokes }, 'energy groups'), bench.tested ? r.winds.map((_, i) =>
      !bit(r.forecastMask, i) ? 'Off' : bit(r.actualMask, i) ? 'Pump' : 'Stop') : undefined);
  for (const [i, col] of cols.entries()) {
    if (bit(r.forecastMask, i)) cylinder(col, mint, 0.62, 0.45, 0.76, 0.12, 0.22);
    if (!active) {
      const on = bit(r.forecastMask, i);
      box(col, on ? teal : darkWood, 0, .23, 1.59, 1.9, .21, 1);
      plaque(col, on ? 'On' : 'Off', 0, .39, 1.58, 1.65, 228, .8);
    } else {
      const ran = bit(r.actualMask, i);
      box(col, ran ? teal : red, 0, 0.32, 1.03, 0.94, 0.09, 0.12);
      plaque(col, ran ? 'Pump' : 'Wait', 0, 0.39, 1.58, 1.84, 284, .88);
    }
    if (!bench.complete)
      actions.push(
        choice(
          `PO06-stroke-${i + hourStart}`,
          `${bit(r.forecastMask, i) ? 'Remove' : 'Mark'} a predicted stroke at ${hour(i + hourStart)}, ${energyReading(r.winds[i]!)}`,
          col,
          () =>
            bench.edit(
              { strokes: r.forecastMask ^ (1 << i) },
              'stroke track',
            ),
          bit(r.forecastMask, i),
        ),
      );
  }
  if (bench.complete) {
    box(scene, stone, 0, .08, 2.58, 7.52, .16, 2.68);
    box(scene, wetBlue, 0, .17, 2.58, 7.21, .08, 2.35);
    for (const x of [-1.12, 1.12]) box(scene, darkWood, x, .81, -.7, .26, 1.62, .28);
    rod(scene, steel, new T.Vector3(2.35, 1.64, -1.82), new T.Vector3(2.35, 1.64, -.73), .16);
    box(scene, steel, .61, 1.64, -.73, 3.62, .36, .39);
    const pair = shafts.get(bench.plan) ?? [{ angle: 0, speed: 0 }, { angle: 0, speed: 0 }];
    shafts.set(bench.plan, pair);
    const left = waterwheel(scene, -1, teal, bench.use === 1, pair[0]);
    const right = waterwheel(scene, 1, red, bench.use === 2, pair[1]);
    actions.push(
      choice('PO06-race-left-wheel', 'Send the water round the green wheel', left.base, () => bench.play(1), bench.use === 1),
      choice('PO06-race-right-wheel', 'Race the water round the red wheel', right.base, () => bench.play(2), bench.use === 2),
    );
    drive = (elapsed) => {
      left.drive(elapsed);
      right.drive(elapsed);
    };
  }
  let began: number | undefined;
  return {
    scene,
    actions,
    stableRows: !bench.complete,
    focus: bench.direct ? [0, .75, 9.8, 10.5] : [0, .98, 10, 10.8],
    message: bench.complete
      ? 'Tap either wheel to send water over its paddles.'
      : `Fill a ${r.target} litre tank. Fit one pump head and ${bench.direct ? 'switch on each energy row it can use.' : 'mark the hours when it can make a full stroke.'}`,
    animate(t) {
      began ??= t;
      const elapsed = t - began;
      const period = 1.35;
      const step = Math.min(r.winds.length - 1, Math.floor(elapsed / period));
      const progress = Math.min(1, (elapsed - step * period) / period);
      wind.rotor.rotation.z = rotorAngle(r.winds, step, elapsed, period);
      wind.sock.rotation.z = (r.winds[step]! - 2) * 0.2;
      if (active && (!bench.complete || !bench.plays)) {
        const powered = bit(r.actualMask, step);
        machine.piston.position.y = 1.23 + (powered ? 0.39 * Math.sin(progress * Math.PI) : 0);
        const strokes = r.winds.reduce(
          (sum, _, i) => sum + Number(bit(r.actualMask, i) && (i < step || (i === step && progress >= 1))),
          0,
        );
        fill(strokes * litres);
      }
      drive?.(elapsed);
    },
  };
}

export const sources: Record<string, Brief> = {
  PO01: {
    title: 'Get the flags dry',
    skill: 'time',
    initial: () => ({ start: 0 }),
    check: washCheck,
    hint: (bench) => {
      const { needs } = washProblem(bench.round, bench.level);
      return `Find two adjacent hours. The first must make at least ${needs[0]} energy units and the next at least ${needs[1]}.`;
    },
    frame: washFrame,
  },
  PO02: {
    title: 'A roof with moving shade',
    skill: 'data',
    initial: () => ({ faces: 0 }),
    check: roofCheck,
    hint: (bench) => {
      const { need } = roofProblem(bench.round, bench.level);
      return `Compare both readings for your chosen pair. Together they need at least ${need} in the morning and the same in the afternoon.`;
    },
    frame: roofFrame,
  },
  PO03: {
    title: 'Find the missing energy',
    skill: 'sums',
    initial: () => ({ draw: 0 }),
    check: meterCheck,
    hint: (bench) => {
      const { generation, lights, start, end } = meterProblem(bench.round, bench.level);
      return `Only the new bank cells are charged this hour. Count from ${start} to ${end}, then account for the ${lights} units at the lamps from ${generation} made.`;
    },
    frame: meterFrame,
  },
  PO04: {
    title: 'Pump before noon',
    skill: 'time',
    initial: () => ({ hours: 0 }),
    check: strokeCheck,
    hint: (bench) => {
      const { target, water, cost } = strokeProblem(bench.round, bench.level);
      return `Which hours before noon have at least ${cost} energy? Count in ${water}s to ${target}.`;
    },
    frame: strokeFrame,
  },
  PO05: {
    title: 'Make room before a gust',
    skill: 'capacity',
    initial: () => ({ release: 0 }),
    check: releaseCheck,
    hint: (bench) => {
      const { capacity, upper, inflow } = releaseProblem(bench.round, bench.level);
      return `Look at the empty spaces in the ${capacity} litre tank. It contains ${upper}, and a ${inflow} litre stroke is coming. How much extra space do you need?`;
    },
    frame: releaseFrame,
  },
  PO06: {
    title: 'Choose a pump head',
    skill: 'data',
    initial: () => ({ head: 0, strokes: 0 }),
    check: headCheck,
    hint: (bench) => {
      const { target } = headProblem(bench.round, bench.level);
      return `Which head has enough full strokes to supply ${target} litres?`;
    },
    frame: headFrame,
  },
};
