/**
 * Produce — what the farm MAKES, as opposed to what visitors leave.
 *
 * Egg collection was the one chore with no consequence: the child arranged
 * the eggs in the coop and the eggs then vanished. This module gives them
 * somewhere to go — a basket, and a stall that buys the basket — closing the
 * "care, maintenance, visitors, production and trading" loop the six-world
 * roadmap names as Little Acres' core.
 *
 * The invariants this had to respect (motivation brief D7 and the
 * economy rules) shape every function here:
 *
 *  - **Income is never a maths reward.** The basket's size is a pure function
 *    of the farm's state — how many laying animals live here and how much
 *    they trust the keeper — never of whether the arranging was right. A
 *    wrong answer costs no eggs; a right one earns no extra.
 *  - **Grinding is structurally capped.** Laying happens once per habitat per
 *    day (the chore is once per day) and the basket has a ceiling, so no
 *    amount of repetition manufactures money.
 *  - **The price is legible, never a slot machine.** It is chosen
 *    deterministically from the day's seed out of a tiny set of friendly
 *    prices, so the sale is always a multiplication a child can actually do.
 *
 * Pure module: state in, state out; registries injected; no clock, no rng
 * beyond the day's own stored seed, no DOM.
 */

import { credit } from './wallet';
import type { AnimalDef, GameDayState, Minor, WorldSave } from '@core/types';
import { createRng } from '@core/rng';
import { feel } from '@tuning/index';

/** Inventory supply kind for collected eggs (shares the supplies map). */
export const EGG_ITEM_KIND = 'egg';

/** How many eggs are in the basket right now. */
export function basketCount(save: WorldSave): number {
  return save.inventory.supplies[EGG_ITEM_KIND] ?? 0;
}

/**
 * What today's collection yields from one habitat.
 *
 * Each laying animal gives somewhere in its registry `eggsPerNestRange`,
 * placed by TRUST: an animal that barely knows you sits at the bottom of its
 * range, one that has been cared for daily sits at the top. Deterministic and
 * legible — the same farm always gives the same basket.
 */
export function eggsLaidBy(
  save: WorldSave,
  habitat: string,
  animals: readonly AnimalDef[],
): number {
  let eggs = 0;
  for (const animal of save.animals) {
    const def = animals.find((d) => d.speciesId === animal.speciesId);
    if (!def || def.habitat !== habitat || !def.care.producesEggs) continue;
    const [lo, hi] = def.care.eggsPerNestRange ?? [1, 1];
    eggs += Math.round(lo + (hi - lo) * clamp01(animal.trust));
  }
  return eggs;
}

/**
 * A completed egg-collection chore: the eggs go in the basket (up to its
 * ceiling) and the birds trust the keeper a little more, exactly as the other
 * three chores do. Never returns fewer eggs than were there before.
 */
export function applyEggCollection(
  save: WorldSave,
  habitat: string,
  animals: readonly AnimalDef[],
): WorldSave {
  const laid = eggsLaidBy(save, habitat, animals);
  if (laid <= 0) return save;
  const current = basketCount(save);
  const next = Math.min(feel.produce.basketCapacity, current + laid);
  return {
    ...save,
    inventory: {
      ...save.inventory,
      supplies: { ...save.inventory.supplies, [EGG_ITEM_KIND]: next },
    },
  };
}

/**
 * Today's stall price per egg. Deterministic from the day's own visitor seed,
 * drawn from `feel.produce.eggPricesMinor` — a small set of round prices, so
 * "12 eggs at 10p each" is always a multiplication the child can reach for
 * rather than an arbitrary sum.
 */
export function eggPriceMinorFor(visitorSeed: number): Minor {
  const prices = feel.produce.eggPricesMinor;
  return createRng(visitorSeed, 'stall-price').pick(prices);
}

/** What the stall pays for the whole basket. */
export function basketValueMinor(eggs: number, priceMinor: Minor): Minor {
  return Math.max(0, Math.round(eggs)) * priceMinor;
}

export const EGG_BOXES = [6, 12] as const;
export type EggBox = (typeof EGG_BOXES)[number];

/** Take exactly one full box and pay for those eggs. Loose eggs carry over. */
export function sellEggBox(save: WorldSave, size: EggBox, priceMinor: Minor): WorldSave {
  const left = basketCount(save) - size;
  if (!EGG_BOXES.includes(size) || left < 0 || priceMinor <= 0) return save;
  const supplies = { ...save.inventory.supplies };
  if (left) supplies[EGG_ITEM_KIND] = left;
  else delete supplies[EGG_ITEM_KIND];
  return {
    ...save, wallet: credit(save.wallet, basketValueMinor(size, priceMinor)),
    inventory: { ...save.inventory, supplies },
  };
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

/** Optional packing jobs. One batch stays on the shelf until the keeper
 * sells it. Only care and farm days affect supply, never a maths result. */
export const goods = ['milk', 'wool'] as const;
export type Goods = typeof goods[number];
export interface Batch {
  day: number;
  quantity: number;
  packed: number;
  sold?: boolean;
}

export function batchFor(save: WorldSave, day: GameDayState, kind: Goods): Batch | undefined {
  const previous = save.batches?.[kind];
  const recipe = feel.produce[kind];
  if (previous) {
    if (!previous.sold) return previous;
    if (day.dayNumber < previous.day + recipe.interval) return;
  }
  const herd = save.animals.filter(a => a.speciesId === recipe.species);
  const care = day.chores.filter(c => c.habitat === recipe.habitat);
  if (!herd.length || !care.length || !care.every(c => c.status === 'done')) return;
  return { day: day.dayNumber, quantity: herd.length * recipe.units, packed: 0 };
}

export function packOne(save: WorldSave, day: GameDayState, kind: Goods): WorldSave {
  const batch = batchFor(save, day, kind);
  if (!batch || batch.packed >= batch.quantity) return save;
  const next = { ...batch, packed: batch.packed + 1 };
  return { ...save, batches: { ...save.batches, [kind]: next } };
}

export function sellBatch(save: WorldSave, kind: Goods): WorldSave {
  const batch = save.batches?.[kind];
  if (!batch || batch.sold || batch.packed !== batch.quantity || !batch.quantity) return save;
  return {
    ...save,
    batches: { ...save.batches, [kind]: { ...batch, sold: true } },
    wallet: credit(save.wallet, batch.quantity * feel.produce[kind].priceMinor),
  };
}
