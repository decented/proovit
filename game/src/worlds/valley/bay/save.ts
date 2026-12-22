export type Job = 'bridge' | 'crane' | 'boat';
export const yardStops = ['bridge', 'crane', 'boat'] as const;
export type DeliveryCounts = Record<Job, number>;
export type Level = 1 | 2 | 3;
export const paints = ['red', 'teal', 'gold'] as const;
export type Paint = (typeof paints)[number];
export type LoadSite = 'village' | 'yard';
export type SailSite = 'market' | 'buoy';

export interface BridgeDraft {
  target: number;
  pieces: number[];
  guided?: true;
}
export interface CraneDraft {
  load: number;
  weights: number[];
  guided?: true;
}
export interface BoatDraft {
  rows: number;
  columns: number;
  tiles: number[];
  guided?: true;
}
export interface Bridge {
  pieces: number[];
  colour: Paint;
  trips: number;
}
export interface Crane {
  load: number;
  weights: number[];
  site: LoadSite;
  moves: number;
}
export interface Boat extends BoatDraft {
  colour: Paint;
  trips: number;
  site: SailSite;
}

export interface BaySave {
  works?: import('./glasshouse/workshop').Works;
  bridge?: BridgeDraft;
  crane?: CraneDraft;
  boat?: BoatDraft;
  bridges: Bridge[];
  loads: Crane[];
  boats: Boat[];
  bellRings: number;
  carrying?: Job;
  deliveries: DeliveryCounts;
  rounds: number;
}

export function freshBay(): BaySave {
  return {
    bridges: [],
    loads: [],
    boats: [],
    bellRings: 0,
    deliveries: { bridge: 0, crane: 0, boat: 0 },
    rounds: 0,
  };
}

const sum = (pieces: number[]) => pieces.reduce((total, piece) => total + piece, 0);
export const bridgeLength = (draft: BridgeDraft | Bridge) => sum(draft.pieces);
export const craneWeight = (draft: CraneDraft | Crane) => sum(draft.weights);

function integers(value: unknown, min: number, max: number, length = 20): number[] | null {
  if (
    !Array.isArray(value) ||
    value.length > length ||
    !value.every((n) => typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max)
  )
    return null;
  return value;
}

function integer(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}
function count(value: unknown): number {
  return integer(value, 0, Number.MAX_SAFE_INTEGER) ? value : 0;
}
function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}
function paint(value: unknown): Paint {
  return value === 'teal' || value === 'gold' ? value : 'red';
}
function bridgeDraft(value: unknown): BridgeDraft | undefined {
  const obj = record(value);
  const pieces = integers(obj.pieces, 1, 4, 12);
  if (integer(obj.target, 3, 11) && pieces)
    return { target: obj.target, pieces, ...(obj.guided === true ? { guided: true } : {}) };
}
function craneDraft(value: unknown): CraneDraft | undefined {
  const obj = record(value);
  const weights = integers(obj.weights, 1, 4, 16);
  if (integer(obj.load, 2, 12) && weights)
    return { load: obj.load, weights, ...(obj.guided === true ? { guided: true } : {}) };
}
function boatDraft(value: unknown): BoatDraft | undefined {
  const obj = record(value);
  const tiles = integers(obj.tiles, 0, 11, 12);
  if (integer(obj.rows, 1, 3) && integer(obj.columns, 2, 4) && tiles) {
    return {
      rows: obj.rows, columns: obj.columns, tiles: [...new Set(tiles)],
      ...(obj.guided === true ? { guided: true } : {}),
    };
  }
}
function entries<T>(value: unknown, parse: (value: unknown) => T | undefined): T[] {
  if (!Array.isArray(value)) return [];
  const output: T[] = [];
  for (const item of value) {
    const entry = parse(item);
    if (entry) output.push(entry);
  }
  return output;
}

export function restoreBay(value: unknown): BaySave {
  const obj = record(value);
  const save: BaySave = {
    ...(obj.works && typeof obj.works==='object'?{works:obj.works as BaySave['works']}:{}),
    bridge: bridgeDraft(obj.bridge),
    crane: craneDraft(obj.crane),
    boat: boatDraft(obj.boat),
    bridges: entries(obj.bridges, (entry) => {
      const b = record(entry);
      const pieces = integers(b.pieces, 1, 4, 12);
      if (pieces && sum(pieces) >= 3 && sum(pieces) <= 11) {
        return { pieces, colour: paint(b.colour), trips: count(b.trips) };
      }
    }),
    loads: entries(obj.loads, (entry) => {
      const c = record(entry);
      const draft = craneDraft(c);
      if (draft && craneWeight(draft) === draft.load) {
        return { ...draft, site: c.site === 'yard' ? 'yard' : 'village', moves: count(c.moves) };
      }
    }),
    boats: entries(obj.boats, (entry) => {
      const b = record(entry);
      const draft = boatDraft(b);
      if (draft && boatReady(draft)) {
        return {
          ...draft,
          colour: paint(b.colour),
          trips: count(b.trips),
          site: b.site === 'market' ? 'market' : 'buoy',
        };
      }
    }),
    bellRings: count(obj.bellRings),
    deliveries: { bridge: 0, crane: 0, boat: 0 },
    rounds: count(obj.rounds),
  };
  const deliveries = record(obj.deliveries);
  for (const job of yardStops)
    save.deliveries[job] = Math.min(count(deliveries[job]), preparedCargo(save, job));
  const carrying = yardStops.find((j) => j === obj.carrying);
  if (carrying && waitingCargo(save, carrying)) save.carrying = carrying;
  return save;
}

// Only moving a finished creation towards its delivery bank prepares cargo. Driving it
// back is always possible and makes room for the next delivery. Existing trip counts
// provide compatible progress for yards from before the delivery round was introduced.
export function preparedCargo(save: BaySave, job: Job): number {
  const trips =
    job === 'bridge'
      ? save.bridges.map((bridge) => bridge.trips)
      : job === 'crane'
        ? save.loads.map((load) => load.moves)
        : save.boats.map((boat) => boat.trips);
  return Math.min(
    Number.MAX_SAFE_INTEGER,
    trips.reduce((total, n) => total + Math.ceil(n / 2), 0),
  );
}

export function waitingCargo(save: BaySave, job: Job): number {
  return Math.max(0, preparedCargo(save, job) - save.deliveries[job]);
}

export function nextStop(save: BaySave): Job {
  const start = save.rounds % yardStops.length;
  const stops = [...yardStops.slice(start), ...yardStops.slice(0, start)];
  const built = { bridge: save.bridges.length, crane: save.loads.length, boat: save.boats.length };
  return stops.find((job) => waitingCargo(save, job)) ?? stops.find((job) => !built[job]) ?? stops[0]!;
}

export function collectCargo(save: BaySave, job: Job): BaySave {
  const deliveries = { ...save.deliveries };
  if (waitingCargo(save, job)) deliveries[job]++;
  return { ...save, deliveries, rounds: Math.min(save.rounds + 1, Number.MAX_SAFE_INTEGER) };
}

const targetLengths = [
  [3, 4, 5],
  [6, 7, 8],
  [9, 10, 11],
] as const;
const targetLoads = [
  [2, 3, 4],
  [5, 6, 8],
  [9, 11, 12],
] as const;
const boatShapes = [
  [
    [1, 3],
    [2, 2],
    [2, 3],
  ],
  [
    [2, 3],
    [3, 2],
    [2, 4],
  ],
  [
    [3, 3],
    [3, 4],
    [2, 4],
  ],
] as const;

export function beginBay(save: BaySave, job: Job, level: Level): BaySave {
  if (save[job]) return save;
  if (job === 'bridge') {
    return { ...save, bridge: { target: targetLengths[level - 1]![save.bridges.length % 3]!, pieces: [] } };
  }
  if (job === 'crane') {
    return { ...save, crane: { load: targetLoads[level - 1]![save.loads.length % 3]!, weights: [] } };
  }
  const [rows, columns] = boatShapes[level - 1]![save.boats.length % 3]!;
  return { ...save, boat: { rows, columns, tiles: [] } };
}

export function addSpan(draft: BridgeDraft, length: number): BridgeDraft {
  if (!integer(length, 1, 4) || draft.pieces.length >= 12) return draft;
  // A long bridge still fits on the workbench; the spare part cannot be laid in thin air.
  if (bridgeLength(draft) >= draft.target + 3) return draft;
  return { ...draft, pieces: [...draft.pieces, length] };
}
export function removeSpan(draft: BridgeDraft, index: number): BridgeDraft {
  return { ...draft, pieces: draft.pieces.filter((_, i) => i !== index) };
}
export function bridgeFeedback(draft: BridgeDraft): string {
  const length = bridgeLength(draft);
  const difference = draft.target - length;
  if (difference > 0)
    return `There ${difference === 1 ? 'is' : 'are'} still ${difference} ${difference === 1 ? 'space' : 'spaces'} of water to cross. Try a timber that fills the gap.`;
  if (difference < 0)
    return `The bridge sticks out ${-difference} ${difference === -1 ? 'space' : 'spaces'} over the bank. Try swapping a long timber for a shorter one.`;
  return 'The cart can cross! The timbers fit between both banks.';
}
export function finishBridge(save: BaySave): BaySave {
  if (!save.bridge || bridgeLength(save.bridge) !== save.bridge.target) return save;
  return {
    ...save,
    bridge: undefined,
    bridges: [...save.bridges, { pieces: save.bridge.pieces, colour: 'red', trips: 0 }],
  };
}

export function addWeight(draft: CraneDraft, weight: number): CraneDraft {
  if (!integer(weight, 1, 4) || draft.weights.length >= 16 || craneWeight(draft) >= draft.load + 4)
    return draft;
  return { ...draft, weights: [...draft.weights, weight] };
}
export function removeWeight(draft: CraneDraft, index: number): CraneDraft {
  return { ...draft, weights: draft.weights.filter((_, i) => i !== index) };
}
export function craneFeedback(draft: CraneDraft): string {
  const difference = draft.load - craneWeight(draft);
  if (difference > 0)
    return `The stones pull down. Add ${difference} more ${difference === 1 ? 'unit' : 'units'} to the other side.`;
  if (difference < 0) return `The weights pull down. Remove or swap weights to take away ${-difference}.`;
  return 'Both sides match. The crane can lift the stones safely!';
}
export function finishCrane(save: BaySave): BaySave {
  if (!save.crane || craneWeight(save.crane) !== save.crane.load) return save;
  return {
    ...save,
    crane: undefined,
    loads: [...save.loads, { ...save.crane, site: 'village', moves: 0 }],
  };
}

export function toggleFloat(draft: BoatDraft, cell: number): BoatDraft {
  if (!integer(cell, 0, 11)) return draft;
  return {
    ...draft,
    tiles: draft.tiles.includes(cell)
      ? draft.tiles.filter((tile) => tile !== cell)
      : [...draft.tiles, cell].sort((a, b) => a - b),
  };
}

function occupiedBounds(tiles: number[]) {
  const rows = tiles.map((t) => Math.floor(t / 4));
  const columns = tiles.map((t) => t % 4);
  return {
    rows: Math.max(...rows) - Math.min(...rows) + 1,
    columns: Math.max(...columns) - Math.min(...columns) + 1,
  };
}
export function boatReady(draft: BoatDraft): boolean {
  if (draft.tiles.length !== draft.rows * draft.columns) return false;
  const bounds = occupiedBounds(draft.tiles);
  return bounds.rows === draft.rows && bounds.columns === draft.columns;
}
export function boatFeedback(draft: BoatDraft): string {
  const capacity = draft.rows * draft.columns;
  const difference = capacity - draft.tiles.length;
  if (difference > 0)
    return `There are ${difference} crates still waiting on the quay. The deck needs ${capacity} spaces.`;
  if (difference < 0)
    return `There are ${-difference} spare spaces. The boat needs a deck of exactly ${capacity} spaces.`;
  if (!boatReady(draft))
    return `All ${capacity} crates fit, but the deck is uneven. Make ${draft.rows} matching ${draft.rows === 1 ? 'row' : 'rows'} of ${draft.columns}, joined together.`;
  return 'The deck is joined in even rows. The raft is ready to sail!';
}
export function finishBoat(save: BaySave): BaySave {
  if (!save.boat || !boatReady(save.boat)) return save;
  return {
    ...save,
    boat: undefined,
    boats: [...save.boats, { ...save.boat, colour: 'red', trips: 0, site: 'buoy' }],
  };
}
