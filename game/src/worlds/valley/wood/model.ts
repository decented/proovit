export const directions = ['north', 'east', 'south', 'west'] as const;
export type Direction = (typeof directions)[number];
export type Cell = [column: number, row: number];
export type Leg = { direction: Direction; steps: number };
export type Trail = { start: Cell; legs: Leg[]; leg: number; steps: number; path: Cell[]; guided?: true };
export type Nest = { birds: number; capacity: number; fixed: number; boxes: boolean[]; guided?: true };
export type Pool = { target: number; larger: number; pours: number[]; guided?: true };
export type WoodJob = 'trail' | 'nest' | 'pool';
export const habitatJobs: readonly WoodJob[] = ['trail', 'nest', 'pool'];
export const plantingSpots = 3;
export type WoodSave = {
  works?: unknown;
  version: 1;
  visits: Record<WoodJob, number>;
  trail: Trail | null;
  trailDraft: Trail | null;
  nest: Nest | null;
  nestDraft: Nest | null;
  pool: Pool | null;
  poolDraft: Pool | null;
  lilies: boolean[];
  perch: number;
  frogSpot: number;
  outing: number;
  foxStop: number;
  leafBoat: boolean;
  plantings: Record<WoodJob, boolean[]>;
};
export const trailColumns = 5;
export const trailRows = 4;
export const nestStands = 5;
export const lilySpots = 6;

// Every completed outing leaves one native plant for the child's woodland.
// Children can use it at any restored habitat, or keep it for another day.
export function seedsAvailable(save: WoodSave): number {
  const earned = habitatJobs.reduce((sum, job) => sum + Math.max(save.visits[job], save[job] ? 1 : 0), 0);
  const planted = habitatJobs.reduce((sum, job) => sum + save.plantings[job].filter(Boolean).length, 0);
  return Math.max(0, earned - planted);
}

export function plantHabitat(save: WoodSave, job: WoodJob, spot: number): WoodSave {
  if (
    !save[job] ||
    !Number.isInteger(spot) ||
    spot < 0 ||
    spot >= plantingSpots ||
    save.plantings[job][spot] ||
    !seedsAvailable(save)
  )
    return save;
  return {
    ...save,
    plantings: { ...save.plantings, [job]: save.plantings[job].map((planted, i) => i === spot || planted) },
  };
}

export const neighbours: Record<Direction, Cell> = {
  north: [0, -1],
  east: [1, 0],
  south: [0, 1],
  west: [-1, 0],
};
export function step(cell: Cell, direction: Direction): Cell {
  const [x, z] = neighbours[direction];
  return [cell[0] + x, cell[1] + z];
}
export function inTrail([column, row]: Cell): boolean {
  return column >= 0 && column < trailColumns && row >= 0 && row < trailRows;
}
export function sameCell(a: Cell, b: Cell): boolean {
  return a[0] === b[0] && a[1] === b[1];
}

const routes: Record<number, { start: Cell; legs: Leg[] }[]> = {
  1: [
    {
      start: [1, 3],
      legs: [
        { direction: 'north', steps: 2 },
        { direction: 'east', steps: 2 },
      ],
    },
    {
      start: [4, 3],
      legs: [
        { direction: 'west', steps: 3 },
        { direction: 'north', steps: 1 },
      ],
    },
    {
      start: [0, 1],
      legs: [
        { direction: 'east', steps: 2 },
        { direction: 'south', steps: 2 },
      ],
    },
  ],
  2: [
    {
      start: [0, 3],
      legs: [
        { direction: 'north', steps: 2 },
        { direction: 'east', steps: 3 },
        { direction: 'north', steps: 1 },
      ],
    },
    {
      start: [4, 1],
      legs: [
        { direction: 'west', steps: 4 },
        { direction: 'south', steps: 2 },
        { direction: 'east', steps: 2 },
      ],
    },
    {
      start: [1, 0],
      legs: [
        { direction: 'east', steps: 2 },
        { direction: 'south', steps: 3 },
        { direction: 'west', steps: 3 },
      ],
    },
  ],
  3: [
    {
      start: [4, 3],
      legs: [
        { direction: 'west', steps: 4 },
        { direction: 'north', steps: 3 },
        { direction: 'east', steps: 3 },
        { direction: 'south', steps: 2 },
      ],
    },
    {
      start: [0, 0],
      legs: [
        { direction: 'south', steps: 3 },
        { direction: 'east', steps: 4 },
        { direction: 'north', steps: 2 },
        { direction: 'west', steps: 3 },
      ],
    },
    {
      start: [3, 3],
      legs: [
        { direction: 'north', steps: 3 },
        { direction: 'west', steps: 3 },
        { direction: 'south', steps: 2 },
        { direction: 'east', steps: 4 },
      ],
    },
  ],
};
export function newTrail(level: 1 | 2 | 3, visits: number): Trail {
  const choices = routes[level]!;
  const chosen = choices[visits % choices.length]!;
  return { ...chosen, leg: 0, steps: 0, path: [chosen.start] };
}
export function trailPosition(trail: Trail): Cell {
  return trail.path.at(-1)!;
}
export function follow(trail: Trail, direction: Direction): Trail {
  const leg = trail.legs[trail.leg];
  if (!leg || leg.direction !== direction) return trail;
  const next = step(trailPosition(trail), direction);
  if (!inTrail(next)) return trail;
  const turn = trail.steps + 1 === leg.steps;
  return {
    ...trail,
    leg: turn ? trail.leg + 1 : trail.leg,
    steps: turn ? 0 : trail.steps + 1,
    path: [...trail.path, next],
  };
}

export function newNest(level: 1 | 2 | 3, visits: number): Nest {
  const capacity = level === 1 ? 1 : level === 2 ? 2 : 3;
  const count = 3 + (visits % 3);
  const fixed = (visits % 2) + 1;
  return {
    birds: count * capacity,
    capacity,
    fixed,
    boxes: Array.from({ length: nestStands }, (_, i) => i < fixed),
  };
}
export const boxCount = (nest: Nest) => nest.boxes.filter(Boolean).length;
export const spaces = (nest: Nest) => boxCount(nest) * nest.capacity;
export function toggleBox(nest: Nest, index: number): Nest {
  if (!Number.isInteger(index) || index < nest.fixed || index >= nestStands) return nest;
  return { ...nest, boxes: nest.boxes.map((value, i) => (i === index ? !value : value)) };
}

export function newPool(level: 1 | 2 | 3, visits: number): Pool {
  const targets = level === 1 ? [4, 5, 6] : level === 2 ? [7, 8, 10] : [11, 13, 14];
  return { target: targets[visits % targets.length]!, larger: level + 1, pours: [] };
}
export const water = (pool: Pool) => pool.pours.reduce((sum, volume) => sum + volume, 0);
export function pour(pool: Pool, volume: number): Pool {
  if ((volume !== 1 && volume !== pool.larger) || water(pool) > pool.target) return pool;
  return { ...pool, pours: [...pool.pours, volume] };
}
export function undoPour(pool: Pool): Pool {
  return { ...pool, pours: pool.pours.slice(0, -1) };
}

function integer(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}
function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}
function boolList(value: unknown, count: number): value is boolean[] {
  return Array.isArray(value) && value.length === count && value.every((item) => typeof item === 'boolean');
}
function parseCell(value: unknown): Cell | null {
  if (
    !Array.isArray(value) ||
    value.length !== 2 ||
    !integer(value[0], 0, trailColumns - 1) ||
    !integer(value[1], 0, trailRows - 1)
  )
    return null;
  return [value[0], value[1]];
}
function parseTrail(value: unknown, complete: boolean): Trail | null {
  const raw = record(value);
  const start = parseCell(raw.start);
  if (!start || !Array.isArray(raw.legs) || raw.legs.length < 2 || raw.legs.length > 4) return null;
  const legs: Leg[] = [];
  for (const entry of raw.legs) {
    const { direction, steps } = record(entry);
    if (!directions.includes(direction as Direction) || !integer(steps, 1, 4)) return null;
    legs.push({ direction: direction as Direction, steps });
  }
  // Reconstruct from the step count so a saved path cannot jump off the trail.
  const length = legs.reduce((count, leg) => count + leg.steps, 0);
  if (!Array.isArray(raw.path) || !integer(raw.path.length, 1, length + 1)) return null;
  let trail: Trail = {
    start, legs, leg: 0, steps: 0, path: [start], ...(raw.guided === true ? { guided: true } : {}),
  };
  for (let i = 1; i < raw.path.length; i++) {
    const next = follow(trail, trail.legs[trail.leg]!.direction);
    const cell = parseCell(raw.path[i]);
    if (next === trail || !cell || !sameCell(cell, trailPosition(next))) return null;
    trail = next;
  }
  if (complete !== (trail.leg === legs.length)) return null;
  // A partial route also has to end somewhere on the actual grid.
  let tail = trail;
  while (tail.leg < tail.legs.length) {
    const next = follow(tail, tail.legs[tail.leg]!.direction);
    if (next === tail) return null;
    tail = next;
  }
  return trail;
}
function parseNest(value: unknown, complete: boolean): Nest | null {
  const { birds, capacity, fixed, boxes, guided } = record(value);
  if (
    !integer(capacity, 1, 3) ||
    !integer(birds, 3 * capacity, nestStands * capacity) ||
    birds % capacity ||
    !integer(fixed, 1, 2) ||
    !boolList(boxes, nestStands) ||
    boxes.slice(0, fixed).some((box) => !box)
  )
    return null;
  const nest: Nest = { birds, capacity, fixed, boxes: [...boxes], ...(guided === true ? { guided: true } : {}) };
  return !complete || spaces(nest) === birds ? nest : null;
}
function parsePool(value: unknown, complete: boolean): Pool | null {
  const { target, larger, pours, guided } = record(value);
  if (
    !integer(target, 4, 14) ||
    !integer(larger, 2, 4) ||
    !Array.isArray(pours) ||
    pours.length > target + 1 ||
    !pours.every((p) => p === 1 || p === larger)
  )
    return null;
  const pool: Pool = { target, larger, pours: [...pours], ...(guided === true ? { guided: true } : {}) };
  if (water(pool) > target + larger || (complete && water(pool) !== target)) return null;
  return pool;
}
export function restoreWood(value: unknown): WoodSave {
  const raw = record(value);
  const visits = record(raw.visits);
  const plantings = record(raw.plantings);
  const habitats = {
    trail: parseTrail(raw.trail, true),
    nest: parseNest(raw.nest, true),
    pool: parsePool(raw.pool, true),
  };
  const bed = (job: WoodJob) => {
    const planted = plantings[job];
    return habitats[job] && boolList(planted, plantingSpots)
      ? [...planted]
      : Array<boolean>(plantingSpots).fill(false);
  };
  const count = (job: WoodJob) => (integer(visits[job], 0, 1_000_000) ? visits[job] : 0);
  const lilies = boolList(raw.lilies, lilySpots) ? [...raw.lilies] : [true, false, true, false, false, false];
  const frogSpot =
    integer(raw.frogSpot, 0, lilySpots - 1) && lilies[raw.frogSpot]
      ? raw.frogSpot
      : lilies.findIndex(Boolean);
  return {
    version: 1,
    works: raw.works,
    visits: { trail: count('trail'), nest: count('nest'), pool: count('pool') },
    trail: habitats.trail,
    trailDraft: parseTrail(raw.trailDraft, false),
    nest: habitats.nest,
    nestDraft: parseNest(raw.nestDraft, false),
    pool: habitats.pool,
    poolDraft: parsePool(raw.poolDraft, false),
    lilies,
    frogSpot,
    perch: integer(raw.perch, 0, 2) ? raw.perch : 1,
    outing: integer(raw.outing, 0, 2) ? raw.outing : 0,
    foxStop: integer(raw.foxStop, 0, 3) ? raw.foxStop : 0,
    leafBoat: raw.leafBoat === true,
    plantings: { trail: bed('trail'), nest: bed('nest'), pool: bed('pool') },
  };
}
