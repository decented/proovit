import type { Part, Yard } from './factoryYard';

export const places = ['orchard', 'pond', 'camp'] as const;
export type Place = (typeof places)[number];
export const clearings: Record<Place, readonly [number, number]> = {
  orchard: [-6, -5],
  pond: [6, -5],
  camp: [6, 5],
};
export const home = [-6, 5] as const;
export interface Trail {
  x: number;
  z: number;
  trip: number;
  helped: Place[];
}
export function trailState(saved?: Trail): Trail {
  if (
    saved &&
    Number.isSafeInteger(saved.trip) &&
    saved.trip >= 0 &&
    Number.isFinite(saved.x) &&
    Math.abs(saved.x) <= 8 &&
    Number.isFinite(saved.z) &&
    Math.abs(saved.z) <= 7 &&
    Array.isArray(saved.helped) &&
    new Set(saved.helped).size === saved.helped.length &&
    saved.helped.every((p) => places.includes(p))
  )
    return saved;
  return { x: home[0], z: home[1], trip: 0, helped: [] };
}
export function needed(trail: Trail, place: Place): Part {
  return (['bolt', 'cog', 'lamp'] as const)[(places.indexOf(place) + trail.trip) % 3]!;
}
export function nearPlace(t: Trail) {
  return places.find((p) => Math.hypot(t.x - clearings[p][0], t.z - clearings[p][1]) <= 1.45);
}
export function repair(yard: Yard): Yard {
  const trail = trailState(yard.trail);
  const at = nearPlace(trail);
  if (!at || trail.helped.includes(at) || needed(trail, at) !== yard.cargo) return yard;
  return { ...yard, cargo: undefined, trail: { ...trail, helped: [...trail.helped, at] } };
}
export function nextTrip(yard: Yard): Yard {
  const trail = trailState(yard.trail);
  return trail.helped.length === places.length
    ? { ...yard, trail: { ...trailState(), trip: trail.trip + 1 } }
    : yard;
}
