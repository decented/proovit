import type { Check, Plan } from '../valley/bay/glasshouse/types';

export const integer = (value: number | undefined, min: number, max: number) =>
  Math.min(max, Math.max(min, Number.isSafeInteger(value) ? value! : min));
const valid = (value: number | undefined, min: number, max: number) =>
  Number.isInteger(value) && value! >= min && value! <= max;
const pick = <T>(round: number, level: number, tiers: readonly (readonly T[])[]) =>
  tiers[Math.min(2, Math.max(0, level - 1))]![round % 3]!;

export const loopSpec = (round: number, level: number) => ({ start: (round + level - 1) % 2 === 0 ? 1 : 2 });
export const loopName = (n: number) => (n === 1 ? 'Factory' : n === 2 ? 'Farm' : 'choose loop');
export const exitName = (n: number) =>
  n === 1 ? 'toward the farm' : n === 2 ? 'toward the factory' : 'choose exit';
export function loopRun(p: Plan, round: number, level: number) {
  const { start } = loopSpec(round, level),
    far = 3 - start;
  // The exit after each balloon must face the opposite end. No reversing.
  const checks = [p.first === start, p.exit1 === start, p.second === far, p.exit2 === far];
  const firstWrong = checks.indexOf(false);
  return { start, far, firstWrong, ok: firstWrong < 0 };
}
export function loopCheck(p: Plan, round: number, level: number): Check {
  const r = loopRun(p, round, level);
  const feedback = r.ok
    ? 'The locomotive leads through both turns. It can return facing its original way.'
    : [
        `The nose is at the ${loopName(r.start)} points. Start with that loop.`,
        `After the first turn the nose must face ${exitName(r.start)}.`,
        `The second turn is at the ${loopName(r.far)} end.`,
        `Choose the final exit ${exitName(r.far)}.`,
      ][r.firstWrong]!;
  return { ok: r.ok, feedback, skills: { direction: r.ok } };
}

interface TailSpec {
  length: number;
  nose: number;
}
const tailCases: readonly (readonly TailSpec[])[] = [
  [
    { length: 12, nose: 8 },
    { length: 10, nose: 6 },
    { length: 8, nose: 9 },
  ],
  [
    { length: 14, nose: 9 },
    { length: 13, nose: 7 },
    { length: 11, nose: 11 },
  ],
  [
    { length: 16, nose: 9 },
    { length: 15, nose: 11 },
    { length: 18, nose: 12 },
  ],
];
export const tailSpec = (round: number, level: number) => pick(round, level, tailCases);
export function tailRun(p: Plan, spec: TailSpec) {
  const needed = Math.max(0, spec.length - spec.nose);
  const advance = p.advance!;
  const tail = spec.nose + advance - spec.length;
  const legal = valid(advance, 0, needed + 3);
  const clear = legal && tail >= 0;
  return { needed, tail, clear, ok: clear && advance === needed };
}
export function tailCheck(p: Plan, round: number, level: number): Check {
  const r = tailRun(p, tailSpec(round, level));
  const feedback = r.ok
    ? 'Last axle reaches the white line. The points are free.'
    : !r.clear
      ? `Last axle is ${Math.max(0, -r.tail)} m short. The lever stays locked.`
      : `The train is clear, but you passed the first safe marker by ${p.advance! - r.needed} m.`;
  return { ok: r.ok, feedback, skills: { length: r.ok } };
}

interface PassingSpec {
  farm: number;
  mail: number;
}
const passCases: readonly (readonly PassingSpec[])[] = [
  [
    { farm: 15, mail: 20 },
    { farm: 20, mail: 25 },
    { farm: 20, mail: 15 },
  ],
  [
    { farm: 15, mail: 25 },
    { farm: 25, mail: 15 },
    { farm: 20, mail: 30 },
  ],
  [
    { farm: 25, mail: 35 },
    { farm: 30, mail: 20 },
    { farm: 35, mail: 25 },
  ],
];
export const passingSpec = (round: number, level: number) => pick(round, level, passCases);
export function passingRun(p: Plan, spec: PassingSpec) {
  const farmFirst = spec.farm <= spec.mail;
  const early = Math.min(spec.farm, spec.mail),
    late = Math.max(spec.farm, spec.mail);
  const direction = p.farmTrack === (farmFirst ? 2 : 1) && p.mailTrack === (farmFirst ? 1 : 2);
  const time = valid(p.release, early, late + 10) && p.release! >= late;
  return { farmFirst, early, late, direction, time, ok: direction && time };
}
export function passingCheck(p: Plan, round: number, level: number): Check {
  const r = passingRun(p, passingSpec(round, level));
  const feedback = !r.direction
    ? `Send the earlier ${r.farmFirst ? 'farm train' : 'mail engine'} into the siding and the later one into the other platform.`
    : !r.time
      ? `The far block is still occupied for ${Math.max(0, r.late - (p.release ?? 0))} minutes. Hold the lever until the arrival stamp.`
      : `Both trains have separate platforms and free blocks. Release at 09.${String(p.release).padStart(2, '0')}.`;
  return { ok: r.ok, feedback, skills: { time: r.time, direction: r.direction } };
}

export const seatKey = (i: number) => `s${i}`;
interface SeatSpec {
  a: number;
  b: number;
  opposite: boolean;
}
const seatCases: readonly (readonly SeatSpec[])[] = [
  [
    { a: 0, b: 2, opposite: false },
    { a: 1, b: 3, opposite: false },
    { a: 0, b: 1, opposite: true },
  ],
  [
    { a: 0, b: 3, opposite: true },
    { a: 0, b: 2, opposite: false },
    { a: 1, b: 2, opposite: true },
  ],
  [
    { a: 3, b: 0, opposite: false },
    { a: 3, b: 2, opposite: true },
    { a: 1, b: 0, opposite: false },
  ],
];
export const seatSpec = (round: number, level: number) => pick(round, level, seatCases);
export function seatInitial(round: number, level: number): Plan {
  const spec = seatSpec(round, level);
  const p = { s0: 0, s1: 0, s2: 0, s3: 0, selected: 0 } as Plan;
  p[seatKey(spec.a)] = 1;
  p[seatKey(spec.b)] = 2;
  return p;
}
export function placePerson(p: Plan, person: number, seat: number): Plan {
  const seats = Array.from({ length: 4 }, (_, i) => p[seatKey(i)]);
  const former = seats.indexOf(person),
    occupant = seats[seat]!;
  const next: Plan = { selected: 0, [seatKey(seat)]: person };
  if (former >= 0 && former !== seat) next[seatKey(former)] = occupant;
  return next;
}
export function seatRun(p: Plan, spec: SeatSpec) {
  const seats = Array.from({ length: 4 }, (_, i) => p[seatKey(i)]);
  const all = [1, 2, 3, 4].every((person) => seats.includes(person));
  const a = seats.indexOf(3),
    b = seats.indexOf(4);
  const together =
    a >= 0 && b >= 0 && (spec.opposite ? Math.abs(a - b) === 2 : Math.floor(a / 2) === Math.floor(b / 2));
  return { seats, all, together, ok: all && together };
}
export function seatCheck(p: Plan, round: number, level: number): Check {
  const spec = seatSpec(round, level),
    r = seatRun(p, spec);
  const feedback = !r.all
    ? 'Give each of the four travellers a place.'
    : !r.together
      ? spec.opposite
        ? 'The friends want facing seats. Shuffle one solo traveller.'
        : 'The friends are on different benches. Invite a solo traveller to swap.'
      : 'All four have seats, and the two friends have their chosen arrangement.';
  return { ok: r.ok, feedback, skills: { direction: r.ok } };
}

export const baySpec = (round: number, level: number) => ({ side: (round + level - 1) % 2 ? 2 : 1 });
export function accessibleRun(p: Plan, round: number, level: number) {
  const spec = baySpec(round, level);
  const travellers = [p.wheel, p.companion, p.other, p.extra].filter((n) => n === 1).length;
  const legal =
    [p.wheel, p.companion, p.other, p.extra, p.plate].every((n) => valid(n, 0, 1)) && valid(p.folded, 0, 2);
  const capacity = legal && p.folded === spec.side && p.wheel === 1 && p.companion === 1 && travellers === 3;
  const fit = legal && p.folded === spec.side && p.plate === 1;
  return { travellers, capacity, fit, ok: capacity && fit, side: spec.side };
}
export function accessibleCheck(p: Plan, round: number, level: number): Check {
  const r = accessibleRun(p, round, level);
  const feedback =
    p.folded !== r.side
      ? `Fold bench ${r.side} beside the boarding door for the accessible bay.`
      : !r.capacity
        ? r.travellers > 3
          ? 'The folded bench is one bay, leaving two seats. Invite the remaining guest onto the next service.'
          : 'Board the wheelchair user, companion and one more traveller.'
        : !r.fit
          ? 'Extend the level boarding plate across the gap.'
          : 'The bay and two seats carry three travellers. The plate reaches the platform.';
  return { ok: r.ok, feedback, skills: { capacity: r.capacity, fit: r.fit } };
}

interface BandSpec {
  groups: readonly number[];
}
const bandCases: readonly (readonly BandSpec[])[] = [
  [{ groups: [3, 2, 2] }, { groups: [3, 3, 2] }, { groups: [4, 2, 1] }],
  [{ groups: [2, 3, 2] }, { groups: [4, 3, 1] }, { groups: [3, 3, 3] }],
  [{ groups: [4, 3, 2] }, { groups: [3, 2, 3] }, { groups: [4, 4, 1] }],
];
export const bandSpec = (round: number, level: number) => pick(round, level, bandCases);
export function bandRun(p: Plan, spec: BandSpec) {
  const loads = [0, 0, 0];
  let waiting = 0;
  spec.groups.forEach((count, i) => {
    const trip = p[`g${i}`];
    if (trip && trip >= 1 && trip <= 3 && Number.isInteger(trip)) loads[trip - 1] = loads[trip - 1]! + count;
    else waiting += count;
  });
  const sum = spec.groups.reduce((a, b) => a + b, 0);
  const min = sum <= 4 ? 1 : spec.groups.some((n) => n <= 4 && sum - n <= 4) ? 2 : 3;
  const used = loads.filter((n) => n > 0).length;
  const ok = waiting === 0 && loads.every((n) => n <= 4) && used === min;
  return { loads, waiting, min, used, ok };
}
export function bandCheck(p: Plan, round: number, level: number): Check {
  const r = bandRun(p, bandSpec(round, level));
  const heavy = r.loads.findIndex((n) => n > 4);
  const feedback = r.waiting
    ? `${r.waiting} musicians still wait. Assign every whole group.`
    : heavy >= 0
      ? `Departure ${heavy + 1} has ${r.loads[heavy]} musicians, but four places. Move a whole group.`
      : r.used !== r.min
        ? `Everyone fits, but ${r.min} departures are enough. Combine groups that fit together.`
        : `${r.used} departures carry the whole band without splitting a group.`;
  return { ok: r.ok, feedback, skills: { sharing: r.ok } };
}
