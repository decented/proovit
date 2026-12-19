import { emptyBorder, flowering, tendBorder, validBorder, type Border, type BorderAction } from './border';
import { validLunch, type Lunch } from './lunch';
import type { HintEvent } from '../types';

export const crops = ['beans', 'lettuce', 'flowers'] as const;
export type Crop = typeof crops[number];
export type Produce = Record<Crop, number>;
export const destinations = ['pantry', 'picnic', 'neighbour'] as const;
export type Destination = typeof destinations[number];
export type Bed = (Crop | null)[];

export interface GardenDraft {
  reviewGap: number | null;
  input: string;
  filled: number[];
  usedBaskets: boolean;
  keyboard: boolean;
  tapped: boolean;
  firstWrong: number | null;
  misses: number;
  hints: HintEvent[];
  undos: number;
  replays: number;
}

export interface Garden {
  bed: Bed;
  comparison?: Bed;
  bedding?: number;
  border?: Border;
  inBorder?: boolean;
  // Keep just the last delivery at each destination, even across new plantings.
  deliveries: Partial<Record<Destination, Produce>>;
  stage: 'plant' | 'bloom' | 'harvest' | 'pack' | 'share' | 'done';
  bouquets?: boolean;
  // Older orders take the largest feasible number of baskets.
  requestedBaskets?: number;
  // Only the pretend £1 coins on the tray. Never posted to the wallet.
  changeCoins?: number[];
  lunch?: Lunch;
  draft?: GardenDraft;
  destination?: Destination;
  savedSeed?: boolean;
  savedFlower?: boolean;
  // Set during the two-household preview and retained for its receipt.
  oddTo?: 'pantry' | 'neighbour';
  neighbourFlowers?: boolean;
  // The neighbour's latest delivery is a dated picture, never spendable stock.
  neighbourGrowing?: boolean;
}

export function newGarden(previous?: Garden): Garden {
  const bed: Bed = Array(6).fill(null);
  if (previous?.stage === 'done' && previous.savedSeed) bed[1] = 'beans';
  if (previous?.stage === 'done' && previous.savedFlower) bed[0] = 'flowers';
  const deliveries = previous?.deliveries ?? {};
  // A cut border is replanted next time. Uncut blooms and unfinished pots stay.
  const border = previous?.border?.cut ? undefined : previous?.border;
  return { bed, stage: 'plant', deliveries, neighbourGrowing: !!deliveries.neighbour?.beans,
    neighbourFlowers: !!deliveries.neighbour?.flowers,
    bedding: previous?.bedding, border };
}

export function storeBedding(previous?: Garden): Garden {
  const g = previous ?? newGarden();
  return { ...g, bedding: Math.min(6, (g.bedding ?? 0) + 1) };
}

export function tend(g: Garden, action: BorderAction): Garden {
  if (g.stage !== 'plant') return g;
  const bedding = g.bedding ?? 0;
  const border = tendBorder(g.border ?? emptyBorder(), action, bedding);
  const exchanged = !g.border?.source && border.source === 'bedding';
  return { ...g, border, bedding: bedding - Number(exchanged) };
}

export function plant(g: Garden, index: number, crop: Crop): Garden {
  if (g.stage !== 'plant' || !Number.isInteger(index) || index < 0 || index >= 6) return g;
  const bed = [...g.bed];
  bed[index] = bed[index] === crop ? null : crop;
  return { ...g, bed };
}

/** One edge is a short flight. No diagonal or wrapping from patch 3 to 4.
 * These yields belong to the game, not a prediction for real gardens. */
export function harvest(bed: Bed, border?: Border) {
  const flights: { from: number; to: number }[] = [];
  const stock: Produce = { beans: 0, lettuce: 0, flowers: 0 };
  const patches = bed.map((crop, index) => {
    if (!crop) return 0;
    if (crop === 'lettuce') return 2;
    if (crop === 'flowers') return 4;
    let beans = 8;
    bed.forEach((other, from) => {
      if (other !== 'flowers') return;
      const distance = Math.abs(index % 3 - from % 3) + Math.abs(Math.floor(index / 3) - Math.floor(from / 3));
      if (distance === 1) {
        flights.push({ from, to: index });
        beans += 2;
      }
    });
    return beans;
  });
  bed.forEach((crop, i) => { if (crop) stock[crop] += patches[i]!; });
  // Extra cut flowers enter the stall only once. The bed itself still
  // needs a bean/flower pair and all three crops to open the order.
  const cutFlowers = border?.cut && flowering(border) ? 2 : 0;
  stock.flowers += cutFlowers;
  const baskets = Math.min(4, stock.lettuce, stock.flowers / 2, Math.floor(stock.beans / 4));
  const left = afterBaskets(stock, baskets);
  return { stock, baskets, flights, left, patches, cutFlowers };
}

export function forecast(bed: Bed, border?: Border) {
  const { stock, flights, baskets } = harvest(bed, border);
  return { ...stock, visits: flights.length, baskets: flights.length ? baskets : 0 };
}

export function compareBeds(g: Garden, action: 'remember' | 'swap' | 'forget'): Garden {
  if (g.stage !== 'plant') return g;
  if (action === 'forget') return { ...g, comparison: undefined };
  if (action === 'swap') return g.comparison ? { ...g, bed: g.comparison, comparison: g.bed } : g;
  return { ...g, comparison: [...g.bed] };
}

function afterBaskets(stock: Produce, baskets: number): Produce {
  return { lettuce: stock.lettuce - baskets, flowers: stock.flowers - 2 * baskets, beans: stock.beans - 4 * baskets };
}

export function chooseBaskets(g: Garden, count: number): Garden {
  if (g.stage !== 'harvest' || !Number.isInteger(count) || count < 2 || count > harvest(g.bed, g.border).baskets) return g;
  return { ...g, requestedBaskets: count };
}

export function marketOrder(g: Garden) {
  const { stock, baskets } = harvest(g.bed, g.border);
  const groups = g.requestedBaskets ?? baskets;
  return g.bouquets
    ? { groups: stock.flowers / 2, answer: stock.flowers / 2, left: { ...stock, flowers: 0 } }
    : { groups, answer: groups * 4, left: afterBaskets(stock, groups) };
}

export function startPacking(g: Garden, reviewGap: number | null = null, bouquets = false): Garden {
  if (g.stage !== 'harvest') return g;
  return { ...g, bouquets, requestedBaskets: bouquets ? undefined : g.requestedBaskets, stage: 'pack', draft: {
    reviewGap, input: '', filled: [], usedBaskets: false, tapped: false, keyboard: false,
    misses: 0, firstWrong: null, hints: [], replays: 0, undos: 0,
  } };
}

export function pack(d: GardenDraft, index: number, keyboard: boolean, bouquets = false): GardenDraft {
  const undo = d.filled.includes(index);
  const filled = undo ? d.filled.filter(i => i !== index) : [...d.filled, index];
  return { ...d, filled, input: filled.length ? String(filled.length * (bouquets ? 1 : 4)) : '',
    usedBaskets: true, undos: d.undos + Number(undo), keyboard: d.keyboard || keyboard, tapped: d.tapped || !keyboard };
}

export function gardenHint(d: GardenDraft, atMs: number, requested: boolean, bouquets = false): GardenDraft {
  if (d.hints.length >= 2) return d;
  const hint = d.hints.length
    ? { stage: 6, kind: bouquets ? 'worked-pairs' : 'worked-baskets', requested, atMs }
    : { stage: 3, kind: bouquets ? 'make-pairs' : 'count-in-fours', requested, atMs };
  return { ...d, hints: [...d.hints, hint] };
}

export function checkOrder(g: Garden, atMs: number): Garden {
  const d = g.draft;
  if (g.stage !== 'pack' || !d || !/^\d{1,2}$/.test(d.input)) return g;
  if (Number(d.input) === marketOrder(g).answer) return { ...g, draft: undefined, stage: 'share' };
  const retry = { ...d, firstWrong: d.firstWrong ?? Number(d.input), misses: d.misses + 1 };
  return { ...g, draft: retry.misses >= 2 ? gardenHint(retry, atMs, false, g.bouquets) : retry };
}

export function surplus(g: Garden): Produce {
  const { left } = marketOrder(g);
  return { ...left, flowers: left.flowers - Number(!!g.savedFlower), beans: left.beans - Number(!!g.savedSeed) };
}

/** A read-only account of the last planting. Old delivery pictures never supply this order. */
export function cropStory(g: Garden, crop: Crop) {
  const { patches, flights, stock, cutFlowers } = harvest(g.bed, g.border);
  const { left } = marketOrder(g);
  const sources = patches.flatMap((amount, i) => g.bed[i] === crop ? [{ patch: i + 1, amount }] : []);
  const remaining = surplus(g)[crop];
  return { sources, total: stock[crop], extra: crop === 'beans' ? flights.length * 2 : 0,
    border: crop === 'flowers' ? cutFlowers : 0, packed: stock[crop] - left[crop],
    saved: left[crop] - remaining, remaining };
}

export function reserveFlower(g: Garden): Garden {
  if (g.stage !== 'share' || g.oddTo || !marketOrder(g).left.flowers) return g;
  return { ...g, savedFlower: !g.savedFlower };
}

export function reserveSeed(g: Garden): Garden {
  if (g.stage !== 'share' || g.oddTo || !marketOrder(g).left.beans) return g;
  return { ...g, savedSeed: !g.savedSeed };
}

export function pairedShares(g: Garden) {
  const all = surplus(g);
  if (!crops.some(crop => all[crop] >= 2)) return null;
  const pantry = { ...all };
  const neighbour = { ...all };
  for (const crop of crops) {
    const half = all[crop] / 2;
    pantry[crop] = g.oddTo === 'neighbour' ? Math.floor(half) : Math.ceil(half);
    neighbour[crop] = all[crop] - pantry[crop];
  }
  return { pantry, neighbour, hasOdd: crops.some(crop => all[crop] % 2 !== 0) };
}

export function deliverPair(g: Garden): Garden {
  if (g.stage !== 'share' || !g.oddTo) return g;
  const pair = pairedShares(g);
  if (!pair) return g;
  return { ...g, stage: 'done', destination: 'neighbour', neighbourFlowers: false, neighbourGrowing: false,
    deliveries: { ...g.deliveries, pantry: pair.pantry, neighbour: pair.neighbour } };
}

export function deliver(g: Garden, destination: Destination): Garden {
  if (g.stage !== 'share' || g.oddTo) return g;
  return {
    ...g, stage: 'done', destination, deliveries: { ...g.deliveries, [destination]: surplus(g) },
    neighbourFlowers: destination === 'neighbour' ? false : g.neighbourFlowers,
    neighbourGrowing: destination === 'neighbour' ? false : g.neighbourGrowing,
  };
}

export const pretendPayment = 5;

export function toggleChange(g: Garden, coin: number): Garden {
  const coins = g.changeCoins;
  if (!coins || g.stage !== 'done' || g.bouquets || !Number.isInteger(coin) || coin < 0 || coin >= pretendPayment) return g;
  return { ...g, changeCoins: coins.includes(coin) ? coins.filter(i => i !== coin) : [...coins, coin] };
}

/** Older farms have no garden. Once present, a bed and its unspent order
 * must agree, including when restoring a keeper from another browser. */
export function validGarden(value: unknown): value is Garden {
  if (!value || typeof value !== 'object') return false;
  const g = value as Garden;
  const isBed = (bed: Bed) => Array.isArray(bed) && bed.length === 6 && [...bed].every(c => c === null || crops.includes(c));
  if (!isBed(g.bed) || (g.comparison !== undefined && (g.stage !== 'plant' || !isBed(g.comparison)))) return false;
  if (g.bedding !== undefined && (!Number.isInteger(g.bedding) || g.bedding < 0 || g.bedding > 6)) return false;
  if (g.inBorder !== undefined && (typeof g.inBorder !== 'boolean' || (g.inBorder && g.stage !== 'plant'))) return false;
  if (g.border !== undefined && !validBorder(g.border)) return false;
  if (!g.deliveries || typeof g.deliveries !== 'object' || Array.isArray(g.deliveries)) return false;
  for (const [key, stock] of Object.entries(g.deliveries)) {
    if (!destinations.includes(key as Destination) || !stock || !crops.every(c => Number.isInteger(stock[c]) && stock[c] >= 0 && stock[c] <= 48)) return false;
  }
  if (!['plant', 'bloom', 'harvest', 'pack', 'share', 'done'].includes(g.stage)) return false;
  const coins = g.changeCoins;
  if (g.lunch !== undefined && (g.stage !== 'done' || !validLunch(g.lunch) ||
      (g.lunch.open && coins !== undefined))) return false;
  if (coins !== undefined && (g.stage !== 'done' || g.bouquets || !Array.isArray(coins) ||
      coins.length > pretendPayment || new Set(coins).size !== coins.length ||
      ![...coins].every(i => Number.isInteger(i) && i >= 0 && i < pretendPayment))) return false;
  if (g.bouquets !== undefined && (typeof g.bouquets !== 'boolean' || !['pack', 'share', 'done'].includes(g.stage))) return false;
  const { baskets, flights } = harvest(g.bed, g.border);
  if (g.requestedBaskets !== undefined && (g.bouquets || !['harvest', 'pack', 'share', 'done'].includes(g.stage) ||
      !Number.isInteger(g.requestedBaskets) || g.requestedBaskets < 2 || g.requestedBaskets > baskets)) return false;
  const { groups, left } = marketOrder(g);
  if (g.stage !== 'plant' && (!baskets || !flights.length)) return false;
  if (g.savedFlower !== undefined && (typeof g.savedFlower !== 'boolean' || !left.flowers ||
      (g.stage !== 'share' && g.stage !== 'done'))) return false;
  if (g.neighbourFlowers !== undefined && typeof g.neighbourFlowers !== 'boolean') return false;
  if (g.neighbourFlowers && (!g.deliveries.neighbour?.flowers || g.destination === 'neighbour')) return false;
  if (g.savedSeed !== undefined && typeof g.savedSeed !== 'boolean') return false;
  if (g.savedSeed && (!left.beans || (g.stage !== 'share' && g.stage !== 'done'))) return false;
  if (g.neighbourGrowing !== undefined && typeof g.neighbourGrowing !== 'boolean') return false;
  if (g.neighbourGrowing && !g.deliveries.neighbour?.beans) return false;
  if (g.oddTo !== undefined) {
    if ((g.oddTo !== 'pantry' && g.oddTo !== 'neighbour') || (g.stage !== 'share' && g.stage !== 'done')) return false;
    const pair = pairedShares(g);
    if (!pair || (g.oddTo === 'neighbour' && !pair.hasOdd)) return false;
    if (g.stage === 'done') {
      if (g.destination !== 'neighbour' || g.neighbourGrowing ||
          !crops.every(c => g.deliveries.neighbour?.[c] === pair.neighbour[c] && g.deliveries.pantry?.[c] === pair.pantry[c])) return false;
    } else if (g.destination !== undefined) return false;
  } else if (g.stage === 'done') {
    if (!g.destination || !destinations.includes(g.destination)) return false;
    const delivery = g.deliveries[g.destination];
    const sent = surplus(g);
    if (!delivery || !crops.every(c => sent[c] === delivery[c])) return false;
  } else if (g.destination !== undefined) return false;
  const d = g.draft;
  if (g.stage !== 'pack') return d === undefined;
  if (!d || typeof d.input !== 'string' || !/^\d{0,2}$/.test(d.input)) return false;
  if (!Array.isArray(d.filled) || d.filled.length > groups || new Set(d.filled).size !== d.filled.length ||
      !d.filled.every(i => Number.isInteger(i) && i >= 0 && i < groups)) return false;
  if (d.filled.length && (!d.usedBaskets || Number(d.input) !== d.filled.length * (g.bouquets ? 1 : 4))) return false;
  return [d.tapped, d.keyboard, d.usedBaskets].every(flag => typeof flag === 'boolean') &&
    (d.reviewGap === null || (Number.isFinite(d.reviewGap) && d.reviewGap >= 0)) &&
    [d.undos, d.replays, d.misses].every(n => Number.isSafeInteger(n) && n >= 0) &&
    (d.misses ? Number.isInteger(d.firstWrong) && d.firstWrong !== null && d.firstWrong >= 0 && d.firstWrong <= 99 : d.firstWrong === null) &&
    Array.isArray(d.hints) && d.hints.length <= 2 && d.hints.every((hint, i) =>
      hint?.stage === (i ? 6 : 3) && typeof hint.requested === 'boolean' && Number.isFinite(hint.atMs));
}
