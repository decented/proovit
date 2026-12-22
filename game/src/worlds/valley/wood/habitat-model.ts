import type { Check, Plan } from '../bay/glasshouse/types';
import { pick } from './field-art';

const whole = (n: number | undefined, min: number, max: number) =>
  Number.isInteger(n) && n! >= min && n! <= max;
export const clamp = (n: number | undefined, min: number, max: number) =>
  Math.max(min, Math.min(max, Number.isSafeInteger(n) ? n! : min));
export const cellKey = (i: number) => `c${i}`;

export interface FillSpec {
  start: number;
  target: number;
  rim: number;
  can: number;
  firstMark: number;
}
const fillCases: readonly (readonly FillSpec[])[] = [
  [
    { start: 2, target: 9, rim: 10, can: 3, firstMark: 0 },
    { start: 4, target: 11, rim: 12, can: 4, firstMark: 3 },
    { start: 3, target: 8, rim: 10, can: 2, firstMark: 2 },
  ],
  [
    { start: 5, target: 12, rim: 14, can: 3, firstMark: 4 },
    { start: 3, target: 12, rim: 14, can: 4, firstMark: 2 },
    { start: 7, target: 13, rim: 15, can: 4, firstMark: 5 },
  ],
  [
    { start: 6, target: 14, rim: 16, can: 5, firstMark: 4 },
    { start: 9, target: 15, rim: 17, can: 4, firstMark: 6 },
    { start: 4, target: 13, rim: 15, can: 5, firstMark: 3 },
  ],
];
export const fillSpec = (round: number, level: number) => pick(round, level, fillCases);
export function fillRun(plan: Plan, spec: FillSpec) {
  const added = plan.added!;
  const valid = whole(added, 0, spec.rim + spec.can - spec.start);
  const total = spec.start + added;
  const filled = Math.min(spec.rim, total);
  const excess = Math.max(0, total - spec.rim);
  const ok = valid && total === spec.target;
  return { valid, total, filled, excess, ok };
}
export function fillCheck(plan: Plan, round: number, level: number): Check {
  const spec = fillSpec(round, level);
  const run = fillRun(plan, spec);
  let feedback = `Exactly ${spec.target} L. The leaf can slip through the mooring.`;
  if (!run.valid) feedback = 'Choose whole litres from the cans or dipper.';
  else if (run.excess)
    feedback = `At the rim, ${run.excess} L is in the return dish. The boat is above its slot. Scoop water back.`;
  else if (run.total < spec.target)
    feedback = `The boat is ${spec.target - run.total} L below the release mark. Add a little more.`;
  else if (run.total > spec.target)
    feedback = `The boat is above the release mark by ${run.total - spec.target} L. Scoop some back.`;
  return { ok: run.ok, feedback, skills: { capacity: run.ok } };
}

export interface StreamSpec {
  upper: number;
  lower: number;
  upperMin: number;
  lowerMin: number;
}
const streamCases: readonly (readonly StreamSpec[])[] = [
  [
    { upper: 10, lower: 2, upperMin: 5, lowerMin: 6 },
    { upper: 11, lower: 3, upperMin: 6, lowerMin: 7 },
    { upper: 9, lower: 1, upperMin: 4, lowerMin: 5 },
  ],
  [
    { upper: 12, lower: 2, upperMin: 7, lowerMin: 7 },
    { upper: 13, lower: 3, upperMin: 6, lowerMin: 8 },
    { upper: 10, lower: 4, upperMin: 6, lowerMin: 7 },
  ],
  [
    { upper: 14, lower: 1, upperMin: 8, lowerMin: 7 },
    { upper: 15, lower: 3, upperMin: 9, lowerMin: 8 },
    { upper: 12, lower: 5, upperMin: 7, lowerMin: 9 },
  ],
];
export const streamSpec = (round: number, level: number) => pick(round, level, streamCases);
export function streamRun(plan: Plan, spec: StreamSpec) {
  const movement = plan.moved!;
  const valid = whole(movement, 0, spec.upper) && whole(plan.channel, 0, 1);
  const upper = spec.upper - movement,
    lower = spec.lower + movement;
  const upperOk = valid && upper >= spec.upperMin;
  const lowerOk = valid && lower >= spec.lowerMin;
  return { valid, upper, lower, upperOk, lowerOk, ok: upperOk && lowerOk };
}
export function streamCheck(plan: Plan, round: number, level: number): Check {
  const spec = streamSpec(round, level);
  const run = streamRun(plan, spec);
  const feedback = !run.valid
    ? 'Transfer whole litres from the water available above.'
    : run.ok
      ? `${run.upper} L above and ${run.lower} L below. Both ledges are covered.`
      : !run.upperOk
        ? `Only ${run.upper} L remain above; the ${spec.upperMin} L ledge is exposed. Return some water.`
        : `The lower pool has ${run.lower} L. It needs ${spec.lowerMin - run.lower} L more to reach the ledge.`;
  return { ok: run.ok, feedback, skills: { capacity: run.ok } };
}

export interface ShadeSpec {
  start: number;
  loss: number;
  saving: number;
  rim: number;
}
const shadeCases: readonly (readonly ShadeSpec[])[] = [
  [
    { start: 8, loss: 2, saving: 1, rim: 10 },
    { start: 7, loss: 3, saving: 1, rim: 10 },
    { start: 9, loss: 2, saving: 1, rim: 11 },
  ],
  [
    { start: 11, loss: 4, saving: 2, rim: 13 },
    { start: 10, loss: 4, saving: 1, rim: 12 },
    { start: 12, loss: 5, saving: 2, rim: 14 },
  ],
  [
    { start: 14, loss: 5, saving: 3, rim: 16 },
    { start: 12, loss: 6, saving: 2, rim: 14 },
    { start: 15, loss: 5, saving: 2, rim: 17 },
  ],
];
export const shadeSpec = (round: number, level: number) => pick(round, level, shadeCases);
export function shadeRun(plan: Plan, spec: ShadeSpec) {
  const shaded = plan.shade === 1;
  const open = spec.start - spec.loss;
  const shadedLevel = open + spec.saving;
  const actual = shaded ? shadedLevel : open;
  const valid = whole(plan.shade, 0, 1) && whole(plan.prediction, 0, spec.rim);
  const capacity = valid && plan.prediction === actual;
  const data = valid && shaded;
  return { actual, open, shadedLevel, capacity, data, ok: capacity && data };
}
export function shadeCheck(plan: Plan, round: number, level: number): Check {
  const spec = shadeSpec(round, level);
  const run = shadeRun(plan, spec);
  const feedback = !run.capacity
    ? `The water finishes at ${run.actual} L. Your peg says ${plan.prediction} L. Compare with the ${spec.start} L starting mark.`
    : !run.data
      ? 'Your open-tub prediction matches. Try the shade screen to keep more water.'
      : `The open tub would finish at ${run.open} L. With shade it keeps ${run.actual} L, ${spec.saving} L more.`;
  return { ok: run.ok, feedback, skills: { capacity: run.capacity, data: run.data } };
}

export interface PathSpec {
  width: number;
  height: number;
  start: number;
  end: number;
}
const pathCases: readonly (readonly PathSpec[])[] = [
  [
    { width: 4, height: 3, start: 4, end: 7 },
    { width: 4, height: 3, start: 0, end: 6 },
    { width: 4, height: 3, start: 8, end: 1 },
  ],
  [
    { width: 4, height: 3, start: 3, end: 10 },
    { width: 4, height: 3, start: 6, end: 8 },
    { width: 4, height: 3, start: 1, end: 10 },
  ],
  [
    { width: 5, height: 3, start: 6, end: 9 },
    { width: 5, height: 3, start: 4, end: 13 },
    { width: 5, height: 3, start: 10, end: 7 },
  ],
];
export const pathSpec = (round: number, level: number) => pick(round, level, pathCases);
export function cellName(index: number, width: number) {
  return index < 0 ? 'none' : `${'ABCDEF'[index % width]}${Math.floor(index / width) + 1}`;
}
export function adjacent(a: number, b: number, width: number) {
  return Math.abs((a % width) - (b % width)) + Math.abs(Math.floor(a / width) - Math.floor(b / width)) === 1;
}
export function pathRun(plan: Plan, spec: PathSpec) {
  const plugs = [plan.a!, plan.b!];
  const validPlugs = plugs.filter(
    (n) => whole(n, 0, spec.width * spec.height - 1) && n !== spec.start && n !== spec.end,
  );
  const valid = validPlugs.length === 2 && validPlugs[0] !== validPlugs[1];
  const tiles = [...new Set([spec.start, ...validPlugs, spec.end])];
  const queue: number[][] = [[spec.start]];
  const reached = new Set<number>([spec.start]);
  let path = queue[0]!;
  let connected = false;
  while (queue.length) {
    const trial = queue.shift()!;
    const current = trial.at(-1)!;
    if (trial.length > path.length) path = trial;
    if (current === spec.end) {
      connected = true;
      path = trial;
      break;
    }
    for (const tile of tiles) {
      if (!reached.has(tile) && adjacent(tile, current, spec.width)) {
        reached.add(tile);
        queue.push([...trial, tile]);
      }
    }
  }
  return {
    ok: valid && connected && path.length === 4,
    valid,
    path,
    reached: [...reached],
    plugs: validPlugs,
  };
}
export function pathCheck(plan: Plan, round: number, level: number): Check {
  const spec = pathSpec(round, level);
  const run = pathRun(plan, spec);
  const feedback = !run.valid
    ? 'Plant both plugs in different empty cells.'
    : run.ok
      ? 'The butterfly can follow the flower edges all the way.'
      : `The butterfly stops at ${cellName(run.path.at(-1)!, spec.width)}. Join the next flower along a whole edge.`;
  return { ok: run.ok, feedback, skills: { direction: run.ok } };
}

export interface TurfSpec {
  shade: readonly number[];
  trunk: number;
}
const turfCases: readonly (readonly TurfSpec[])[] = [
  [
    { shade: [0, 1, 2, 3, 4, 5, 6, 8, 9], trunk: 5 },
    { shade: [1, 2, 3, 4, 5, 6, 7, 10, 11], trunk: 6 },
    { shade: [0, 1, 2, 4, 5, 8, 9, 10], trunk: 5 },
  ],
  [
    { shade: [0, 1, 2, 3, 5, 6, 8, 9, 10, 11], trunk: 6 },
    { shade: [0, 1, 4, 5, 6, 7, 8, 9, 10], trunk: 5 },
    { shade: [1, 2, 4, 5, 6, 8, 9, 10, 11], trunk: 4 },
  ],
  [
    { shade: [0, 1, 3, 4, 5, 6, 8, 9, 11], trunk: 6 },
    { shade: [0, 1, 2, 4, 6, 7, 8, 10, 11], trunk: 4 },
    { shade: [0, 2, 3, 4, 5, 7, 8, 9, 10], trunk: 5 },
  ],
];
export const turfSpec = (round: number, level: number) => pick(round, level, turfCases);
export function turfInitial(): Plan {
  return Object.assign(
    { order: 0, exclude: -1 },
    ...Array.from({ length: 12 }, (_, i) => ({ [cellKey(i)]: 0 })),
  );
}
export function turfAllocation(order: number, exclude: number, spec: TurfSpec): Plan {
  const next = turfInitial();
  const fill = spec.shade.filter((cell) => cell !== exclude).slice(0, order);
  for (const cell of fill) next[cellKey(cell)] = 1;
  next.order = order;
  next.exclude = exclude;
  return next;
}
export function turfRun(plan: Plan, spec: TurfSpec) {
  const expected = spec.shade.filter((cell) => cell !== spec.trunk);
  const placed = Array.from({ length: 12 }, (_, i) => i).filter((i) => plan[cellKey(i)] === 1);
  const valid =
    whole(plan.order, 0, 12) &&
    whole(plan.exclude, -1, 11) &&
    Array.from({ length: 12 }, (_, i) => whole(plan[cellKey(i)], 0, 1)).every(Boolean);
  const area = valid && plan.order === expected.length;
  const fit = valid && placed.length === expected.length && expected.every((cell) => placed.includes(cell));
  const excess = valid ? Math.max(0, plan.order! - placed.length) : 0;
  return { expected, placed, area, fit, excess, ok: area && fit };
}
export function turfCheck(plan: Plan, round: number, level: number): Check {
  const spec = turfSpec(round, level);
  const run = turfRun(plan, spec);
  let feedback = `${run.expected.length} square metres cover the shade around the trunk.`;
  if (run.placed.includes(spec.trunk) || run.excess)
    feedback = 'A square cannot fit over the trunk. Lift it or reduce the turf order.';
  else if (!run.area)
    feedback = `Your order is ${plan.order} m². Count each shaded row, leaving out the occupied trunk square.`;
  else if (!run.fit)
    feedback = 'The amount may be right, but some shade is bare or turf is in the sun. Move those squares.';
  return { ok: run.ok, feedback, skills: { area: run.area, fit: run.fit } };
}

export interface ClearingSpec {
  width: number;
  height: number;
  fn: number;
  fd: number;
  hn: number;
  hd: number;
}
const clearingCases: readonly (readonly ClearingSpec[])[] = [
  [
    { width: 4, height: 3, fn: 1, fd: 2, hn: 1, hd: 4 },
    { width: 4, height: 2, fn: 1, fd: 2, hn: 1, hd: 4 },
    { width: 4, height: 4, fn: 1, fd: 2, hn: 1, hd: 4 },
  ],
  [
    { width: 4, height: 3, fn: 1, fd: 4, hn: 1, hd: 2 },
    { width: 5, height: 4, fn: 1, fd: 2, hn: 1, hd: 4 },
    { width: 6, height: 4, fn: 1, fd: 3, hn: 1, hd: 4 },
  ],
  [
    { width: 6, height: 4, fn: 3, fd: 8, hn: 1, hd: 4 },
    { width: 4, height: 4, fn: 3, fd: 4, hn: 1, hd: 8 },
    { width: 6, height: 4, fn: 1, fd: 4, hn: 1, hd: 3 },
  ],
];
export const clearingSpec = (round: number, level: number) => pick(round, level, clearingCases);
export function clearingInitial(spec: ClearingSpec): Plan {
  return Object.assign(
    { layout: 0, tool: 1 },
    ...Array.from({ length: spec.width * spec.height }, (_, i) => ({ [cellKey(i)]: 0 })),
  );
}
export function clearingRun(plan: Plan, spec: ClearingSpec) {
  const total = spec.width * spec.height;
  const expectedFlowers = (total * spec.fn) / spec.fd,
    expectedHazels = (total * spec.hn) / spec.hd;
  const selected = Array.from({ length: total }, (_, i) => plan[cellKey(i)]);
  const legal = selected.every((n) => whole(n, 0, 2)) && whole(plan.layout, 0, 2) && whole(plan.tool, 0, 2);
  const flowers = selected.filter((n) => n === 1).length,
    hazels = selected.filter((n) => n === 2).length;
  const open = selected.filter((n) => n === 0).length;
  const ok = legal && flowers === expectedFlowers && hazels === expectedHazels;
  return { legal, flowers, hazels, open, total, expectedFlowers, expectedHazels, ok };
}
export function clearingLayout(spec: ClearingSpec, flowers: number, hazels: number, layout: number): Plan {
  const plan = clearingInitial(spec);
  plan.layout = layout;
  const order: number[] = [];
  if (layout === 1) {
    for (let col = 0; col < spec.width; col++)
      for (let row = 0; row < spec.height; row++) order.push(row * spec.width + col);
  } else {
    for (let row = 0; row < spec.height; row++)
      for (let col = 0; col < spec.width; col++)
        order.push(row * spec.width + (layout === 2 && row % 2 ? spec.width - 1 - col : col));
  }
  for (const [i, cell] of order.entries())
    plan[cellKey(cell)] = i < flowers ? 1 : i < flowers + hazels ? 2 : 0;
  return plan;
}
export function clearingCheck(plan: Plan, round: number, level: number): Check {
  const spec = clearingSpec(round, level);
  const run = clearingRun(plan, spec);
  const feedback = run.ok
    ? `${run.flowers} flower spaces, ${run.hazels} hazels and ${run.open} open. Explore your planting.`
    : `${run.flowers} flowers, ${run.hazels} hazels and ${run.open} open. Count ${spec.fn}/${spec.fd} of the whole clearing for flowers and ${spec.hn}/${spec.hd} for hazels.`;
  return { ok: run.ok, feedback, skills: { fraction: run.ok } };
}
