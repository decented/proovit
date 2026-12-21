import { dockPoint, safePoint, type Point } from './drivePaths';
import {
  yardState,
  yardStations,
  machines,
  parts,
  fit,
  collect,
  produce,
  plant,
  plants,
  toggleMachine,
  beds,
  type Yard,
  type Station,
  type Machine,
  type Part,
} from './factoryYard';

export type Target = Station | 'loose';
export const loose = { x: -7.65, z: -0.75 };
export const start = { x: -9, z: 1.65 };
export function newDrive(saved?: Yard) {
  const yard = yardState(saved);
  if (saved) return yard;
  // This mill was running yesterday. Only its drive gear has fallen out.
  return { ...yard, at: 'mill' as const, installed: { ...yard.installed, mill: ['bolt', 'lamp'] as Part[] } };
}
export function location(yard: Yard, id: Target): Point {
  return id === 'loose' ? loose : dockPoint(yardStations(yard).indexOf(id));
}
export function initialPosition(yard: Yard) {
  const p = yard.position;
  if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) return safePoint(p);
  return looseGear(yard) ? start : location(yard, yard.at);
}
export function looseGear(y: Yard) {
  return (
    !y.cargo &&
    !y.installed.mill.includes('cog') &&
    y.installed.mill.length === 2 &&
    yardStations(y)[0] === 'mill'
  );
}
export function asMachine(t: Target) {
  return machines.find((m) => m === t);
}
export function asPart(t: Target) {
  return parts.find((p) => p === t);
}
export function firstMissing(y: Yard, m: Machine) {
  return parts.find((p) => !y.installed[m].includes(p));
}
export function workHere(y: Yard, m: Machine) {
  return (y.order === 'grown' && m === 'garden') || produce({ ...y, at: m }).order !== y.order;
}
export function suggested(y: Yard): Target {
  if (looseGear(y)) return 'loose';
  const desired = y.order === 'packed' ? 'train' : y.order ? 'garden' : 'mill';
  const m = y.guide && firstMissing(y, y.guide) ? y.guide : desired;
  if (y.cargo) {
    const part = y.cargo;
    return [m, ...machines].find((k) => !y.installed[k].includes(part)) ?? m;
  }
  return firstMissing(y, m) ?? m;
}
export function act(y: Yard, id: Target): Yard {
  if (id === 'loose') return looseGear(y) ? { ...y, guide: 'mill', cargo: 'cog' } : y;
  const moved = { ...y, at: id };
  const p = asPart(id);
  if (p) return collect(moved, p);
  const m = asMachine(id)!;
  if (y.cargo && !y.installed[m].includes(y.cargo)) {
    const fixed = fit(moved, m);
    return { ...fixed, guide: firstMissing(fixed, m) ? m : undefined };
  }
  if (firstMissing(y, m)) return { ...moved, guide: m };
  if (m === 'garden' && y.order === 'grown') {
    const index = Array.from({ length: beds }, (_, i) => i).find((i) => !y.border?.[i]) ?? y.nextBed ?? 0;
    return { ...plant(moved, index, plants[index % plants.length]!), nextBed: (index + 1) % beds };
  }
  if (workHere(y, m)) return produce(moved);
  return toggleMachine(moved, m);
}
