import type { Gift } from '../scheduler/groupFocus';
import type { Workshop } from './factory';
import type { WorldSave } from '../types';
import type { Level } from './practicalSkills';

export const sites = ['seeds', 'parts', 'produce'] as const;
export type Site = (typeof sites)[number];
export type Crates = Record<Site, number>;
export interface Village {
  // These are reusable designs. Taking a display down never removes supplies.
  displays: Crates;
  site?: Site;
  projects?: Partial<Record<Site, VillageProject>>;
  festival?: Festival;
}

export const flagColours = ['red', 'blue', 'gold'] as const;
export type Flag = (typeof flagColours)[number];
export const festivalLength = 12;
type FlagLine = (Flag | null)[];
export interface Festival {
  round: number;
  added: FlagLine;
  done: boolean;
  /** The bunting that stays in the square between visits. */
  design: FlagLine;
}
const festivalPatterns: readonly (readonly Flag[])[] = [
  ['red', 'blue'],
  ['blue', 'blue', 'gold'],
  ['red', 'gold', 'blue'],
  ['gold', 'red', 'red', 'blue'],
];
export function festivalPattern(round: number) {
  const unit = festivalPatterns[round]!;
  return { unit, fixed: unit.length * 2, expected: Array.from({ length: festivalLength }, (_, i) => unit[i % unit.length]!) };
}
export function festivalState(v: Village): Festival {
  return v.festival ?? { round: 0, added: Array(festivalLength).fill(null), done: false, design: Array(festivalLength).fill(null) };
}
export function festivalLine(v: Village): FlagLine {
  const f = festivalState(v);
  const { fixed, expected } = festivalPattern(f.round);
  return expected.map((flag, i) => i < fixed ? flag : f.added[i] ?? null);
}
export function villageBunting(v: Village): FlagLine {
  return festivalState(v).design;
}
export function festivalMismatch(v: Village): number {
  const f = festivalState(v);
  return festivalLine(v).findIndex((flag, i) => flag !== festivalPattern(f.round).expected[i]);
}
export function placeFestivalFlag(v: Village, slot: number, flag: Flag | null, free: boolean): Village {
  if (!Number.isInteger(slot) || slot < 0 || slot >= festivalLength || (flag !== null && !flagColours.includes(flag))) return v;
  const f = festivalState(v);
  if (!free && (f.done || slot < festivalPattern(f.round).fixed)) return v;
  const line = [...(free ? f.design : f.added)];
  line[slot] = flag;
  return { ...v, festival: free ? { ...f, design: line } : { ...f, added: line } };
}
export function finishFestival(v: Village): Village {
  const f = festivalState(v);
  if (f.done || festivalMismatch(v) !== -1) return v;
  return { ...v, festival: { ...f, done: true, design: festivalLine(v) } };
}
export function nextFestival(v: Village, level?: number): Village {
  const f = festivalState(v);
  if (!f.done) return v;
  let round = (f.round + 1) % festivalPatterns.length;
  if (level === 1) round = f.round === 0 ? 1 : 0;
  if (level === 3) round = f.round === 3 ? 2 : 3;
  return { ...v, festival: { ...f, round, done: false, added: Array(festivalLength).fill(null) } };
}
function cleanFestival(f?: Festival): Festival | undefined {
  if (!f || !Number.isInteger(f.round) || f.round < 0 || f.round >= festivalPatterns.length) return undefined;
  function clean(line: FlagLine): FlagLine {
    return Array.from({ length: festivalLength }, (_, i) => flagColours.includes(line?.[i] as Flag) ? line[i]! : null);
  }
  const added = clean(f.added);
  const design = clean(f.design);
  const { fixed, expected } = festivalPattern(f.round);
  added.fill(null, 0, fixed);
  return { round: f.round, added, design, done: !!f.done && expected.slice(fixed).every((flag, i) => added[i + fixed] === flag) };
}

export interface VillageProject {
  serial?: number;
  round: number;
  /** Range selected when this order was made. Later practice may change the recommendation. */
  level?: Level;
  /** A strategy cue has been displayed for this order. Retain it across visits. */
  cueShown?: boolean;
  allocation: number[];
  done: boolean;
  /** Prepared groups are reusable, even while working on the next order. */
  prepared: number;
  /** Scene display choice. Delivered and shared stock stays in the store. */
  display?: number;
  lastEach?: number;
}

const orders = {
  seeds: [
    [2, 3],
    [3, 4],
    [2, 4],
    [3, 2],
  ],
  parts: [
    [2, 4],
    [3, 3],
    [2, 5],
    [3, 2],
  ],
  produce: [
    [2, 3],
    [3, 2],
    [3, 3],
    [2, 5],
  ],
} as const;

export function villageOrder(site: Site, p: VillageProject) {
  const [groups, each] = orders[site][p.round % orders[site].length]!;
  const sharing = site !== 'parts';
  return { sharing, groups, each, total: groups * each, targets: sharing ? groups : 3 };
}

// Keep the last finished pattern on display while the next order is in progress.
export function villagePattern(v: Village) {
  function count(site: 'seeds' | 'produce') {
    const p = v.projects?.[site];
    if (!p?.prepared) return 6;
    if (!p.done && p.lastEach) return p.lastEach;
    const rounds = orders[site].length;
    const round = p.done ? p.round : (p.round + rounds - 1) % rounds;
    return orders[site][round]![1];
  }
  return { seeds: count('seeds'), produce: count('produce') };
}

function emptyProject(site: Site, round = 0, level?: Level): VillageProject {
  const p = { round, ...(level ? { level } : {}), allocation: [], done: false, prepared: 0 };
  return { ...p, allocation: Array(villageOrder(site, p).targets).fill(0) };
}

export function villageProject(v: Village, site: Site): VillageProject {
  return v.projects?.[site] ?? emptyProject(site);
}

export function unallocated(site: Site, p: VillageProject): number {
  return villageOrder(site, p).total - p.allocation.reduce((sum, amount) => sum + amount, 0);
}

type ProjectFeedback = {
  kind: 'remaining' | 'unequal' | 'oversized' | 'unfinished' | 'ready';
  target?: number;
  other?: number;
};
export function villageProjectFeedback(site: Site, p: VillageProject): ProjectFeedback {
  const order = villageOrder(site, p);
  const oversized = p.allocation.findIndex((amount) => amount > order.each);
  if (!order.sharing && oversized >= 0) return { kind: 'oversized', target: oversized };
  if (unallocated(site, p)) return { kind: 'remaining' };
  if (!order.sharing) {
    const unfinished = p.allocation.findIndex((amount) => amount > 0 && amount !== order.each);
    return unfinished < 0 ? { kind: 'ready' } : { kind: 'unfinished', target: unfinished };
  }
  const smallest = p.allocation.indexOf(Math.min(...p.allocation));
  const largest = p.allocation.indexOf(Math.max(...p.allocation));
  return smallest === largest ? { kind: 'ready' } : { kind: 'unequal', target: largest, other: smallest };
}

function withProject(v: Village, site: Site, project: VillageProject): Village {
  return { ...v, site, projects: { ...v.projects, [site]: project } };
}

export function showVillageOrderCue(v: Village, site: Site): Village {
  const p = villageProject(v, site);
  if (p.done || p.cueShown) return v;
  return withProject(v, site, { ...p, cueShown: true });
}

export function allocateVillage(v: Village, site: Site, target: number, step: 1 | -1): Village {
  const p = villageProject(v, site);
  if (
    p.done ||
    !Number.isInteger(target) ||
    p.allocation[target] === undefined ||
    (step !== 1 && step !== -1) ||
    (step === 1 && !unallocated(site, p)) ||
    (step === -1 && !p.allocation[target])
  )
    return v;
  const allocation = [...p.allocation];
  allocation[target]! += step;
  return withProject(v, site, { ...p, allocation });
}

export function completeVillageOrder(v: Village, site: Site): Village {
  const p = villageProject(v, site);
  if (p.done || villageProjectFeedback(site, p).kind !== 'ready') return v;
  const prepared = p.allocation.filter((n) => n > 0).length;
  return withProject(v, site, { ...p, done: true, prepared, display: prepared });
}

function ordersBySize(site: Site) {
  return orders[site].map(([n, size], round) => ({ total: n * size, round })).sort((a,b) => a.total - b.total);
}

export function startVillageOrder(v: Village, site: Site, level: Level = 1): Village {
  if (v.projects?.[site]) return v;
  const ranked = ordersBySize(site);
  const round = level === 3 ? ranked.at(-1)!.round : level === 2 ? ranked[2]!.round : 0;
  return withProject(v, site, emptyProject(site, round, level));
}

export function nextVillageOrder(v: Village, site: Site, level?: Level): Village {
  const p = villageProject(v, site);
  if (!p.done) return v;
  const bySize = ordersBySize(site);
  const choices = level === 1 ? bySize.slice(0,2) : level === 3 ? bySize.slice(-2).reverse() : [];
  const round = choices.find(entry=>entry.round!==p.round)?.round ?? (p.round + 1) % orders[site].length;
  return withProject(v, site, {
    ...emptyProject(site, round, level),
    serial: (p.serial ?? 0) + 1,
    lastEach: villageOrder(site,p).each,
    prepared: p.prepared,
    ...(p.display !== undefined ? { display: p.display } : {}),
  });
}

export function arrangeVillageProject(v: Village, site: Site, size?: number): Village {
  const p = villageProject(v, site);
  if (!p.prepared || (size !== undefined && (!Number.isInteger(size) || size < 0 || size > 3))) return v;
  const { display: _previous, ...rest } = p;
  return withProject(v, site, size === undefined ? rest : { ...rest, display: size });
}

function cleanProject(site: Site, p?: VillageProject): VillageProject | undefined {
  if (!p || !Number.isInteger(p.round) || p.round < 0 || p.round >= orders[site].length) return undefined;
  const { targets, total } = villageOrder(site, p);
  if (
    !Array.isArray(p.allocation) ||
    p.allocation.length !== targets ||
    !Array.from(p.allocation).every((n) => Number.isInteger(n) && n >= 0) ||
    p.allocation.reduce((sum, n) => sum + n, 0) > total
  )
    return undefined;
  const prepared = p.prepared === 2 || p.prepared === 3 ? p.prepared : 0;
  const done =
    !!p.done &&
    prepared === p.allocation.filter((n) => n > 0).length &&
    villageProjectFeedback(site, p).kind === 'ready';
  const display = p.display;
  return {
    round: p.round,
    ...(Number.isSafeInteger(p.serial) && p.serial! > 0 ? {serial:p.serial} : {}),
    ...(p.level === 1 || p.level === 2 || p.level === 3 ? { level: p.level } : {}),
    ...(p.cueShown === true ? { cueShown: true } : {}),
    ...(orders[site].some(([,each])=>each===p.lastEach) ? {lastEach:p.lastEach} : {}),
    allocation: [...p.allocation],
    done,
    prepared,
    ...(prepared && typeof display === 'number' && Number.isInteger(display) && display >= 0 && display <= 3
      ? { display }
      : {}),
  };
}
export function villageState(value?: Village): Village {
  const displays: Crates = { seeds: 0, parts: 0, produce: 0 };
  for (const key of sites) {
    const n = value?.displays?.[key];
    if (typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 3) displays[key] = n;
  }
  const projects: Village['projects'] = {};
  const festival = cleanFestival(value?.festival);
  for (const site of sites) {
    const project = cleanProject(site, value?.projects?.[site]);
    if (project) projects[site] = project;
  }
  return {
    displays,
    site: sites.find((s) => s === value?.site),
    ...(Object.keys(projects).length ? { projects } : {}),
    ...(festival ? { festival } : {}),
  };
}
export function arrange(v: Village, site: Site, size: number): Village {
  if (!Number.isInteger(size) || size < 0 || size > 3) return v;
  return { ...v, site, displays: { ...v.displays, [site]: size } };
}
export function supplies(
  farm: WorldSave | null | undefined,
  workshop: Workshop,
  freight: Crates,
  shelf: readonly Gift[] = [],
) {
  const garden = farm?.garden;
  const local = {
    seeds: Number(!!garden?.savedSeed) + Number(!!garden?.savedFlower) + Number(!!workshop.yard?.order),
    parts:
      Number(!!workshop.tested) +
      Number(!!workshop.yard?.projects?.band?.installed) +
      Number(!!workshop.yard?.projects?.parade?.installed),
    produce:
      Number(!!farm?.eggStall) +
      Number(!!farm?.picnic?.served) +
      Number(!!Object.keys(workshop.yard?.border ?? {}).length),
  };
  const shared = { seeds: 0, parts: 0, produce: 0 };
  for (const gift of shelf) shared[gift === 'beans' || gift === 'flowers' ? 'seeds' : 'parts']++;
  return { local, shared, freight };
}
export function villageView(v: Village, inputs: ReturnType<typeof supplies>): Crates {
  const result = { ...v.displays };
  for (const site of sites) {
    const project = v.projects?.[site];
    result[site] =
      project?.display ??
      Math.min(
        3,
        result[site] +
          (project?.prepared ?? 0) +
          inputs.local[site] +
          inputs.shared[site] +
          inputs.freight[site],
      );
  }
  return result;
}
