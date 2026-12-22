import type { Level } from '@core/session/practicalSkills';

export const gardenRows = 4,
  gardenCols = 5;
export const cropKinds = ['lettuce', 'radish', 'strawberry'] as const;
export type Crop = (typeof cropKinds)[number];
export const sites = ['base', 'ridge', 'crater', 'ice'] as const;
export type Site = (typeof sites)[number];
export type Job = 'orbit' | 'garden' | 'energy';
export interface OrbitPlan {
  sectors: 4 | 6 | 8;
  start: number;
  target: number;
  clockwise: boolean;
  pulses: number;
  fired: number | null;
  guided?: true;
}
export interface GardenPlan {
  rows: number;
  cols: number;
  cells: number[];
  guided?: true;
}
export interface EnergyPlan {
  panelYield: number;
  packYield: number;
  demand: number;
  panels: number;
  packs: number;
  guided?: true;
}
export interface MoonSave {
  works?:import('../bay/glasshouse/workshop').Works;
  visits: Record<Job, number>;
  orbit: OrbitPlan | null;
  planting: GardenPlan | null;
  energy: EnergyPlan | null;
  grid: EnergyPlan | null;
  relay: number;
  relaySectors: 4 | 6 | 8;
  plants: Array<Crop | null>;
  harvest: number;
  crop: Crop;
  light: boolean;
  backup: boolean;
  rover: Site;
  samples: Site[];
  scoutChecks: number;
}
const whole = (value: unknown, min: number, max: number): value is number =>
  Number.isInteger(value) && Number(value) >= min && Number(value) <= max;
const count = (value: unknown) => (whole(value, 0, Number.MAX_SAFE_INTEGER) ? value : 0);
const isCrop = (value: unknown): value is Crop => cropKinds.includes(value as Crop);
const isSite = (value: unknown): value is Site => sites.includes(value as Site);
function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object';
}
const distinct = (values: number[]) => [...new Set(values)];

function restoreOrbit(value: unknown): OrbitPlan | null {
  if (!isObject(value)) return null;
  const { sectors, start, target, clockwise, pulses, fired } = value;
  if (
    (sectors !== 4 && sectors !== 6 && sectors !== 8) ||
    !whole(start, 0, sectors - 1) ||
    !whole(target, 0, sectors - 1) ||
    target === start ||
    typeof clockwise !== 'boolean' ||
    !whole(pulses, 0, sectors - 1) ||
    (fired !== null && !whole(fired, 0, sectors - 1))
  )
    return null;
  return {
    sectors, start, target, clockwise, pulses, fired,
    ...(value.guided === true || (fired !== null && fired !== target) ? { guided: true } : {}),
  };
}
function restoreGarden(value: unknown): GardenPlan | null {
  if (!isObject(value)) return null;
  const { rows, cols, cells } = value;
  if (!whole(rows, 1, gardenRows) || !whole(cols, 1, gardenCols) || !Array.isArray(cells)) return null;
  return {
    rows, cols, cells: distinct(cells.filter((cell) => whole(cell, 0, gardenRows * gardenCols - 1))),
    ...(value.guided === true ? { guided: true } : {}),
  };
}
function restoreEnergy(value: unknown): EnergyPlan | null {
  if (!isObject(value)) return null;
  const { panelYield, packYield, demand, panels, packs } = value;
  if (
    !whole(panelYield, 1, 3) ||
    !whole(packYield, 1, 2) ||
    !whole(demand, 2, 14) ||
    !whole(panels, 0, 7) ||
    !whole(packs, 0, 7)
  )
    return null;
  const result: EnergyPlan = {
    panelYield, packYield, demand, panels, packs,
    ...(value.guided === true ? { guided: true } : {}),
  };
  // Old/corrupt drafts must remain solvable with the six available switches.
  for (let p = 0; p <= 3; p++)
    for (let b = 0; b <= 3; b++) if (p * panelYield + b * packYield === demand) return result;
  return null;
}
export function restoreMoon(value: unknown): MoonSave {
  const s = isObject(value) ? value : {};
  const visits = isObject(s.visits) ? s.visits : {};
  const plants = Array.isArray(s.plants) ? s.plants : [];
  const relaySectors =
    s.relaySectors === 4 || s.relaySectors === 6 || s.relaySectors === 8 ? s.relaySectors : 8;
  return {
    ...(isObject(s.works)?{works:s.works as unknown as MoonSave['works']}:{}),
    visits: { orbit: count(visits.orbit), garden: count(visits.garden), energy: count(visits.energy) },
    orbit: restoreOrbit(s.orbit),
    planting: restoreGarden(s.planting),
    energy: restoreEnergy(s.energy),
    grid: restoreEnergy(s.grid),
    relaySectors,
    relay: whole(s.relay, 0, relaySectors - 1) ? s.relay : 0,
    plants: Array.from({ length: gardenRows * gardenCols }, (_, i) => (isCrop(plants[i]) ? plants[i] : null)),
    harvest: count(s.harvest),
    crop: isCrop(s.crop) ? s.crop : 'lettuce',
    light: s.light === true,
    backup: s.backup === true,
    rover: isSite(s.rover) ? s.rover : 'base',
    samples: Array.isArray(s.samples)
      ? [...new Set(s.samples.filter(isSite).filter((site) => site !== 'base'))]
      : [],
    scoutChecks: count(s.scoutChecks),
  };
}

export function newOrbit(level: Level, visit: number): OrbitPlan {
  const sectors = ([4, 6, 8] as const)[level - 1]!;
  const start = level === 1 ? 0 : (visit + level) % sectors;
  const distance = level === 1 ? 2 + (visit % 2) : level === 2 ? 2 + (visit % 3) : 3 + (visit % 4);
  const clockwise = level < 3 || visit % 2 === 0;
  return {
    sectors,
    start,
    target: (start + (clockwise ? distance : -distance) + sectors) % sectors,
    clockwise,
    pulses: 0,
    fired: null,
  };
}
export function landing(plan: OrbitPlan, pulses = plan.pulses) {
  return (plan.start + (plan.clockwise ? pulses : -pulses) + plan.sectors) % plan.sectors;
}
export function requiredPulses(plan: OrbitPlan) {
  return (
    (plan.sectors + (plan.clockwise ? plan.target - plan.start : plan.start - plan.target)) % plan.sectors
  );
}
export function setPulses(plan: OrbitPlan, pulses: number): OrbitPlan {
  return { ...plan, pulses: Math.min(plan.sectors - 1, Math.max(0, pulses)), fired: null };
}
export function fire(plan: OrbitPlan): OrbitPlan {
  return { ...plan, fired: landing(plan) };
}

export function newGarden(level: Level, visit: number): GardenPlan {
  const choices =
    level === 1
      ? [
          [2, 2],
          [2, 3],
        ]
      : level === 2
        ? [
            [3, 3],
            [2, 4],
            [3, 4],
          ]
        : [
            [3, 4],
            [4, 4],
            [4, 3],
            [3, 5],
          ];
  const [rows, cols] = choices[visit % choices.length]!;
  return { rows: rows!, cols: cols!, cells: [] };
}
export function gardenCells(plan: GardenPlan): number[] {
  const shape = Array.from({ length: plan.rows }, (_, r) =>
    Array.from({ length: plan.cols }, (_, c) => r * gardenCols + c),
  ).flat();
  // Keep hints and correction counts aligned with the closest legal planting.
  const planted = new Set(plan.cells);
  let best = shape,
    matches = 0;
  for (let row = 0; row <= gardenRows - plan.rows; row++) {
    for (let col = 0; col <= gardenCols - plan.cols; col++) {
      const candidate = shape.map((i) => i + row * gardenCols + col);
      const count = candidate.filter((i) => planted.has(i)).length;
      if (count > matches) {
        best = candidate;
        matches = count;
      }
    }
  }
  return best;
}
export function toggleCell(plan: GardenPlan, index: number): GardenPlan {
  if (!whole(index, 0, gardenRows * gardenCols - 1)) return plan;
  return {
    ...plan,
    cells: plan.cells.includes(index) ? plan.cells.filter((cell) => cell !== index) : [...plan.cells, index],
  };
}
export function assessGarden(plan: GardenPlan) {
  const target = gardenCells(plan);
  return {
    missing: target.filter((c) => !plan.cells.includes(c)).length,
    extra: plan.cells.filter((c) => !target.includes(c)).length,
  };
}
export function newEnergy(level: Level, visit: number): EnergyPlan {
  const panelYield = level === 1 ? 1 : level === 2 ? 2 : 3;
  const packYield = level === 3 ? 2 : 1;
  const choices = level === 1 ? [3, 4, 5] : level === 2 ? [4, 5, 7] : [7, 8, 10, 11];
  return { panelYield, packYield, demand: choices[visit % choices.length]!, panels: 0, packs: 0 };
}
export function switches(mask: number) {
  return [0, 1, 2].filter((i) => mask & (1 << i));
}
export function supplied(plan: EnergyPlan) {
  return switches(plan.panels).length * plan.panelYield + switches(plan.packs).length * plan.packYield;
}
export function switchEnergy(plan: EnergyPlan, kind: 'panels' | 'packs', i: number): EnergyPlan {
  if (!whole(i, 0, 2)) return plan;
  return { ...plan, [kind]: plan[kind] ^ (1 << i) };
}
export function mayVisit(save: MoonSave, site: Site) {
  return site !== 'ice' || save.visits.energy > 0;
}
