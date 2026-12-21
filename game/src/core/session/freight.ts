import type { Relation } from '../../worlds/contract';

// The four slots are separate from the old tray move history. Do not interpret
// a partially played tray puzzle as a newly packed wagon.
const format = -4101;
export function freightLimit(relation: Relation, v: Record<string, number>) {
  const range = relation === 'equal-groups' ? v.groups! * v.perGroup! : Math.max(...Object.values(v));
  return range <= 20 ? 6 : range <= 48 ? 12 : range <= 96 ? 24 : 36;
}
export function freightDraft(pieces: readonly number[] | undefined, limit: number) {
  return pieces?.length === 5 &&
    pieces[0] === format &&
    pieces.slice(1).every((n) => Number.isInteger(n) && n >= 0 && n <= limit)
    ? pieces.slice(1)
    : [0, 0, 0, 0];
}
export function freightSnapshot(bays: number[]) {
  return [format, ...bays];
}
export function loadedBays(bays: readonly number[]) {
  return bays.filter((n) => n > 0);
}
export function freightTotal(bays: readonly number[]) {
  return bays.reduce((a, b) => a + b, 0);
}
export function validManifest(loads: number[] | undefined, units: number, count: number) {
  return (
    Array.isArray(loads) &&
    loads.length === count &&
    count >= 1 &&
    count <= 4 &&
    Array.from(loads).every((n) => Number.isInteger(n) && n > 0 && n <= 36) &&
    freightTotal(loads) === units
  );
}
export function freightMove(bays: number[], index: number, amount: number, limit: number) {
  const old = bays[index];
  if (
    old === undefined ||
    !Number.isInteger(amount) ||
    amount === 0 ||
    old + amount < 0 ||
    old + amount > limit
  )
    return bays;
  const result = [...bays];
  result[index] = old + amount;
  return result;
}
