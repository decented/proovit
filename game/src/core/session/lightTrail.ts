// Three rows in the unobstructed strip between the machines and stores.
export const tiles = Array.from({ length: 15 }, (_, id) => id);
export const challenges = [
  { start: 5, end: 9, stars: [2], steps: 6 },
  { start: 10, end: 4, stars: [0, 12], steps: 10 },
  { start: 0, end: 10, stars: [4, 9, 12], steps: 10 },
  { start: 5, end: 7, stars: [0, 14, 11], steps: 12 },
];
export type LightTrail = { route: number[]; stage: number; free: boolean; lit: number[] };
export const tilePoint = (id: number) => ({ x: -7.5 + (id % 5) * 1.5, z: (Math.floor(id / 5) - 1) * 1.5 });
export const distance = (a: number, b: number) =>
  Math.abs((a % 5) - (b % 5)) + Math.abs(Math.floor(a / 5) - Math.floor(b / 5));
export function blankTrail(stage = 0, free = false): LightTrail {
  return { stage, free, route: free ? [] : [challenges[stage]!.start], lit: [] };
}
export function validTrail(value: LightTrail) {
  if (!value || typeof value.free !== 'boolean' || !Number.isInteger(value.stage) || !challenges[value.stage])
    return false;
  const valid = (r: number[]) =>
    Array.isArray(r) &&
    r.length <= 15 &&
    new Set(r).size === r.length &&
    Array.from(r).every((id, i) => tiles.includes(id) && (!i || distance(id, r[i - 1]!) === 1));
  return (
    valid(value.route) &&
    valid(value.lit) &&
    (value.free || value.route[0] === challenges[value.stage]!.start)
  );
}
export function extendTrail(route: number[], id: number) {
  const last = route.at(-1);
  if (!tiles.includes(id) || route.includes(id)) return route;
  if (last === undefined) return [id];
  const step = id % 5 === last % 5 ? 5 : Math.floor(id / 5) === Math.floor(last / 5) ? 1 : 0;
  if (!step) return route;
  const line = Array.from(
    { length: distance(last, id) },
    (_, i) => last + (i + 1) * step * Math.sign(id - last),
  );
  return line.some((n) => route.includes(n)) ? route : [...route, ...line];
}
export function trailResult(trail: LightTrail) {
  const { route, stage, free } = trail;
  const { stars, end, steps } = challenges[stage]!;
  if (route.length < 2) return 'start';
  if (free) return 'painted';
  if (route.length - 1 > steps) return 'long';
  if (stars.some((s) => !route.includes(s))) return 'stars';
  if (route.at(-1) !== end) return 'finish';
  if (route.length - 1 < steps) return 'short';
  return 'success';
}
