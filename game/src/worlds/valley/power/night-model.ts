import type { Check, Plan } from '../bay/glasshouse/types';

export const bankCapacity = 6;
function variant<T>(round: number, level: number, table: readonly (readonly T[])[]): T {
  const tier = table[Math.min(table.length - 1, Math.max(0, level - 1))]!;
  return tier[round % tier.length]!;
}
const integer = (n: number | undefined, min: number, max: number) =>
  Number.isInteger(n) && n! >= min && n! <= max;

export interface ChargeSpec {
  start: number;
  production: number;
  house: number;
  fountain: number;
}
const chargeCases: readonly (readonly ChargeSpec[])[] = [
  [
    { start: 4, production: 5, house: 2, fountain: 1 },
    { start: 3, production: 7, house: 2, fountain: 2 },
    { start: 2, production: 8, house: 3, fountain: 1 },
  ],
  [
    { start: 3, production: 8, house: 3, fountain: 2 },
    { start: 5, production: 6, house: 3, fountain: 2 },
    { start: 2, production: 9, house: 3, fountain: 2 },
  ],
  [
    { start: 1, production: 9, house: 2, fountain: 2 },
    { start: 4, production: 7, house: 3, fountain: 2 },
    { start: 2, production: 9, house: 4, fountain: 1 },
  ],
];
export const chargeSpec = (round: number, level: number) => variant(round, level, chargeCases);
export function chargeRun(p: Plan, spec: ChargeSpec) {
  const surplus = spec.production - spec.house;
  const room = bankCapacity - spec.start;
  const charge = p.charge!,
    fountain = p.fountain!;
  const valid = integer(charge, 0, surplus) && (fountain === 0 || fountain === spec.fountain);
  const spill = Math.max(0, surplus - charge - fountain) + Math.max(0, charge - room);
  const short = Math.max(0, charge + fountain - surplus);
  const stored = spec.start + Math.min(Math.max(0, charge), room, Math.max(0, surplus - fountain));
  const energy = valid && charge + fountain === surplus;
  const storage = valid && charge === room;
  return { surplus, room, spill, short, stored, energy, storage, ok: energy && storage };
}
export function chargeCheck(p: Plan, round: number, level: number): Check {
  const spec = chargeSpec(round, level);
  const run = chargeRun(p, spec);
  let feedback = `The house uses ${spec.house}, ${p.charge} enter the bank and the fountain uses ${p.fountain}. All six cells are full.`;
  if (!run.ok) {
    if (p.charge! > run.room)
      feedback = `The bank had room for ${run.room}. ${p.charge! - run.room} ${p.charge! - run.room === 1 ? 'unit spills' : 'units spill'} past the full marker.`;
    else if (run.short)
      feedback = `The two branches ask for ${run.short} more ${run.short === 1 ? 'unit' : 'units'} than the roof supplies.`;
    else if (run.stored < bankCapacity)
      feedback = `${bankCapacity - run.stored} empty ${bankCapacity - run.stored === 1 ? 'cell remains' : 'cells remain'} in the store.`;
    else
      feedback = `${run.spill} unused ${run.spill === 1 ? 'unit' : 'units'} curls away. Route the remaining energy to the fountain.`;
  }
  return { ok: run.ok, feedback, skills: { energy: run.energy, storage: run.storage } };
}

export interface RideSpec {
  start: number;
  ride: number;
  lamps: number;
}
const rideCases: readonly (readonly RideSpec[])[] = [
  [
    { start: 6, ride: 2, lamps: 2 },
    { start: 5, ride: 2, lamps: 1 },
    { start: 6, ride: 1, lamps: 2 },
  ],
  [
    { start: 6, ride: 2, lamps: 3 },
    { start: 5, ride: 1, lamps: 2 },
    { start: 6, ride: 3, lamps: 2 },
  ],
  [
    { start: 6, ride: 1, lamps: 3 },
    { start: 5, ride: 2, lamps: 2 },
    { start: 6, ride: 2, lamps: 1 },
  ],
];
export const rideSpec = (round: number, level: number) => variant(round, level, rideCases);
export function rideRun(p: Plan, spec: RideSpec) {
  const max = Math.floor((spec.start - spec.lamps) / spec.ride);
  const reserve = p.reserve!,
    requested = p.rides!;
  const legal = integer(reserve, 0, spec.start) && integer(requested, 0, 6);
  const charge = [spec.start];
  let stored = spec.start,
    completed = 0;
  for (let i = 0; legal && i < requested; i++) {
    if (stored - reserve < spec.ride) break;
    stored -= spec.ride;
    charge.push(stored);
    completed++;
  }
  const lamps = legal && completed === requested && stored >= spec.lamps;
  if (lamps) {
    stored -= spec.lamps;
    charge.push(stored);
  }
  const energy = legal && reserve === spec.lamps && lamps;
  const groups = legal && requested === max;
  return { ok: energy && groups, energy, groups, max, stored, charge, completed, lamps, legal };
}
export function rideCheck(p: Plan, round: number, level: number): Check {
  const spec = rideSpec(round, level);
  const r = rideRun(p, spec);
  let feedback = `${r.completed} rides finished. The walkers use ${spec.lamps} units and ${r.stored} remain.`;
  if (!r.legal) feedback = 'Choose whole tickets and a reserve inside the stored charge.';
  else if (r.completed < p.rides!)
    feedback = `Ride ${r.completed + 1} stops at the reserve hatch. Only ${Math.max(0, r.stored - p.reserve!)} free units remain.`;
  else if (!r.lamps)
    feedback = `The wheel has run, but ${spec.lamps - r.stored} more ${spec.lamps - r.stored === 1 ? 'unit is' : 'units are'} needed for the walk.`;
  else if (p.reserve !== spec.lamps)
    feedback = `Hold exactly ${spec.lamps} units for the ${spec.lamps} one-unit lamps.`;
  else if (!r.groups) feedback = 'There is still enough unreserved energy for another complete ride.';
  return { ok: r.ok, feedback, skills: { energy: r.energy, groups: r.groups } };
}

export interface WalkSpec {
  start: number;
  shared: number;
  north: number;
  south: number;
  direct: number;
  shortcut: number;
}
const walkCases: readonly (readonly WalkSpec[])[] = [
  [
    { start: 5, shared: 2, north: 2, south: 2, direct: 3, shortcut: 1 },
    { start: 6, shared: 2, north: 2, south: 2, direct: 3, shortcut: 1 },
    { start: 4, shared: 1, north: 2, south: 2, direct: 3, shortcut: 1 },
  ],
  [
    { start: 5, shared: 1, north: 3, south: 2, direct: 3, shortcut: 1 },
    { start: 6, shared: 2, north: 3, south: 2, direct: 4, shortcut: 1 },
    { start: 5, shared: 2, north: 2, south: 3, direct: 3, shortcut: 1 },
  ],
  [
    { start: 6, shared: 3, north: 2, south: 3, direct: 4, shortcut: 1 },
    { start: 5, shared: 1, north: 2, south: 3, direct: 3, shortcut: 2 },
    { start: 6, shared: 2, north: 3, south: 3, direct: 4, shortcut: 1 },
  ],
];
export const walkSpec = (round: number, level: number) => variant(round, level, walkCases);
const keys = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => `${prefix}${i}`);
export function walks(p: Plan, spec: WalkSpec) {
  const common = keys('C', spec.shared);
  const north =
    p.north === 1 ? keys('N', spec.direct) : p.north === 2 ? [...common, ...keys('NF', spec.north)] : [];
  const south =
    p.south === 1
      ? keys('S', spec.direct)
      : p.south === 2
        ? [...common, ...keys(p.shortcut === 1 ? 'Q' : 'SF', p.shortcut === 1 ? spec.shortcut : spec.south)]
        : [];
  const routeOrder = p.order === 1 ? [...south, ...north] : [...north, ...south];
  const distinct = [...new Set(routeOrder)];
  const legal =
    integer(p.north, 0, 2) && integer(p.south, 0, 2) && integer(p.shortcut, 0, 1) && integer(p.order, 0, 1);
  const direction = legal && north.length > 0 && south.length > 0;
  const sums = direction && distinct.length <= spec.start;
  const powered = distinct.slice(0, spec.start);
  return {
    north,
    south,
    distinct,
    powered,
    direction,
    sums,
    ok: direction && sums,
    stored: spec.start - powered.length,
  };
}
export function walkCheck(p: Plan, round: number, level: number): Check {
  const w = walks(p, walkSpec(round, level));
  const feedback = !w.direction
    ? 'Trace a continuous lane from the bandstand to each gate.'
    : !w.sums
      ? `There are ${w.distinct.length} different arches, but only ${w.powered.length} can be lit. Try sharing the fork or opening the shortcut.`
      : `${w.distinct.length} distinct arches light both paths. ${w.stored} ${w.stored === 1 ? 'unit is' : 'units are'} left in the store.`;
  return { ok: w.ok, feedback, skills: { sums: w.sums, direction: w.direction } };
}

export interface ShiftSpec {
  demand: readonly number[];
  sockets: number;
}
const shiftCases: readonly (readonly ShiftSpec[])[] = [
  [
    { demand: [3, 5, 4], sockets: 3 },
    { demand: [2, 4, 3], sockets: 3 },
    { demand: [4, 2, 3], sockets: 3 },
  ],
  [
    { demand: [5, 4, 6], sockets: 3 },
    { demand: [3, 4, 1], sockets: 3 },
    { demand: [4, 3, 5, 2], sockets: 3 },
  ],
  [
    { demand: [4, 6, 2, 3], sockets: 3 },
    { demand: [3, 2, 4, 4], sockets: 3 },
    { demand: [3, 5, 2, 6], sockets: 3 },
  ],
];
export const shiftSpec = (round: number, level: number) => variant(round, level, shiftCases);
export function steadyRun(p: Plan, spec: ShiftSpec) {
  const rings = p.rings!;
  const supply = rings * 2;
  const minimum = Math.ceil(Math.max(...spec.demand) / 2);
  const legal = integer(rings, 0, spec.sockets);
  const stopped = spec.demand.findIndex((need) => need > supply);
  const groups = legal && minimum === rings;
  const data = legal && stopped === -1;
  return {
    supply,
    minimum,
    stopped,
    groups,
    data,
    ok: groups && data,
    spare: spec.demand.map((need) => Math.max(0, supply - need)),
  };
}
export function steadyCheck(p: Plan, round: number, level: number): Check {
  const spec = shiftSpec(round, level);
  const run = steadyRun(p, spec);
  let feedback = `${p.rings} rings provide ${run.supply} every hour. The whole shift can run.`;
  if (run.stopped >= 0)
    feedback = `The press waits in hour ${run.stopped + 1}. It needs ${spec.demand[run.stopped]! - run.supply} more ${spec.demand[run.stopped]! - run.supply === 1 ? 'unit' : 'units'} in that hour.`;
  else if (!run.groups) feedback = 'The shift runs, but try taking away a ring. Fit as few as needed.';
  return { ok: run.ok, feedback, skills: { groups: run.groups, data: run.data } };
}

export interface BeltSpec {
  hours: number;
  supply: number;
  press: number;
  dry: number;
}
const beltCases: readonly (readonly BeltSpec[])[] = [
  [
    { hours: 3, supply: 4, press: 3, dry: 1 },
    { hours: 4, supply: 4, press: 3, dry: 2 },
    { hours: 4, supply: 4, press: 2, dry: 2 },
  ],
  [
    { hours: 4, supply: 6, press: 4, dry: 2 },
    { hours: 4, supply: 4, press: 3, dry: 2 },
    { hours: 5, supply: 6, press: 4, dry: 3 },
  ],
  [
    { hours: 5, supply: 6, press: 4, dry: 3 },
    { hours: 4, supply: 4, press: 3, dry: 2 },
    { hours: 5, supply: 4, press: 3, dry: 1 },
  ],
];
export const beltSpec = (round: number, level: number) => variant(round, level, beltCases);
export function beltRun(p: Plan, spec: BeltSpec) {
  const valid = integer(p.first, 1, spec.hours - 1) && integer(p.second, 1, spec.hours - 1);
  const loads = Array.from({ length: spec.hours }, (_, index) => {
    const hour = index + 1;
    return [p.first, p.second].reduce<number>(
      (sum, start) => sum + (start === hour ? spec.press : start && start + 1 === hour ? spec.dry : 0),
      0,
    );
  });
  const stopped = loads.findIndex((load) => load > spec.supply);
  const energy = valid && stopped === -1;
  const time = energy; // The linked stages must both fit the shared hour intervals.
  return { valid, time, energy, stopped, loads, ok: valid && energy };
}
export function beltCheck(p: Plan, round: number, level: number): Check {
  const spec = beltSpec(round, level);
  const run = beltRun(p, spec);
  const feedback = !run.valid
    ? 'Both orders need a pressing hour and the hour after it to dry.'
    : run.stopped >= 0
      ? `Hour ${run.stopped + 1} jams. Need ${run.loads[run.stopped]}, have ${spec.supply}.`
      : `The belts use ${run.loads.join(', ')} units across the shift. Both orders finish.`;
  return { ok: run.ok, feedback, skills: { time: run.time, energy: run.energy } };
}

export interface RestSpec {
  demand: readonly number[];
  start: number;
  minimum: number;
}
const restCases: readonly (readonly RestSpec[])[] = [
  [
    { demand: [4, 3, 3], start: 1, minimum: 1 },
    { demand: [3, 4, 2], start: 1, minimum: 2 },
    { demand: [4, 3, 2], start: 1, minimum: 2 },
  ],
  [
    { demand: [3, 3, 4], start: 2, minimum: 1 },
    { demand: [4, 3, 2], start: 2, minimum: 3 },
    { demand: [3, 4, 3], start: 2, minimum: 2 },
  ],
  [
    { demand: [3, 3, 2], start: 0, minimum: 1 },
    { demand: [3, 4, 2], start: 1, minimum: 2 },
    { demand: [4, 3, 3], start: 2, minimum: 2 },
  ],
];
export const restSpec = (round: number, level: number) => variant(round, level, restCases);
export interface RestHour {
  hour: number;
  generation: number;
  demand: number;
  before: number;
  after: number;
  short: number;
  spill: number;
}
export function restRun(p: Plan, spec: RestSpec) {
  const valid = integer(p.rest, 1, 2) && integer(p.connected, 0, 1);
  let stored = spec.start;
  const hours: RestHour[] = [];
  for (const [index, demand] of spec.demand.entries()) {
    const hour = index + 1;
    const generation = p.rest === hour ? 2 : 4;
    const delta = generation - demand;
    const available = p.connected === 1 ? stored : 0;
    const short = Math.max(0, -delta - available);
    const before = stored;
    if (!short && p.connected === 1) stored = Math.min(bankCapacity, Math.max(0, stored + delta));
    hours.push({
      hour,
      generation,
      demand,
      before,
      after: stored,
      short,
      spill: Math.max(0, delta - (stored - before)),
    });
    if (short) break; // No partial payment for a stalled machine.
  }
  const energy = valid && hours.length === spec.demand.length && hours.every((h) => h.short === 0);
  const storage = valid && p.connected === 1 && energy && stored >= spec.minimum;
  return { hours, stored, energy, storage, ok: energy && storage };
}
export function restCheck(p: Plan, round: number, level: number): Check {
  const spec = restSpec(round, level);
  const run = restRun(p, spec);
  const stop = run.hours.find((h) => h.short);
  const feedback = !integer(p.rest, 1, 2)
    ? 'Place the service shutter in hour 1 or hour 2.'
    : stop
      ? `Hour ${stop.hour} stops, short by ${stop.short} ${stop.short === 1 ? 'unit' : 'units'}. ${stop.before} stored before that hour.`
      : !run.storage
        ? `The bank must be connected and finish with at least ${spec.minimum}. It now holds ${run.stored}.`
        : `Stored charge after each hour: ${run.hours.map((h) => h.after).join(', ')}. The ring has rested and the shift is complete.`;
  return { ok: run.ok, feedback, skills: { energy: run.energy, storage: run.storage } };
}
