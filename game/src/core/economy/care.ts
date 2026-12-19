/**
 * Care effects — the pure world-state side of chores and petting.
 *
 * Feeding CONSUMES feed-bag supplies at the registry's daily rates (design
 * doc §4.6: the wholesaler order maths has real stakes), guarded by the
 * emergency top-up so no animal can ever go hungry from a maths error
 * (§4.5 invariant — the community quietly tops the store up first).
 * Care and petting also nudge animal TRUST upward (farm-park-game-design.md §2: the
 * relationship grows), bounded by `feel.trust.max` and clamped to 0..1.
 * Trust never decays — absence is always safe (ethics rules).
 *
 * Pure module: state in, state out; registries injected (core never imports
 * content). The orchestrator persists.
 */

import { storeBedding } from '../session/garden';
import type { AnimalDef, WholesalerItemDef, WorldSave } from '@core/types';
import { feel } from '@tuning/index';
import { dailyBagsNeeded, emergencyTopUp } from './consequences';

export interface CareDeps {
  animals: readonly AnimalDef[];
  wholesaler: readonly WholesalerItemDef[];
}

function clampTrust(t: number): number {
  return Math.min(feel.trust.max, Math.max(0, t));
}

/** The feed supply kind for a species, via the wholesaler registry. */
export function feedKindForSpecies(
  speciesId: string,
  wholesaler: readonly WholesalerItemDef[],
): string | undefined {
  return wholesaler.find((w) => w.species === speciesId)?.itemKind;
}

/** Raise trust for every animal of a habitat's species (bounded, pure). */
export function applyHabitatTrust(
  save: WorldSave,
  habitat: string,
  gain: number,
  deps: CareDeps,
): WorldSave {
  const speciesIds = new Set(
    deps.animals.filter((d) => d.habitat === habitat).map((d) => d.speciesId),
  );
  if (speciesIds.size === 0) return save;
  return {
    ...save,
    animals: save.animals.map((a) =>
      speciesIds.has(a.speciesId) ? { ...a, trust: clampTrust(a.trust + gain) } : a,
    ),
  };
}

/** A petting moment for one animal (bounded, pure). */
export function applyPetTrust(save: WorldSave, animalId: string): WorldSave {
  return {
    ...save,
    animals: save.animals.map((a) =>
      a.animalId === animalId
        ? { ...a, trust: clampTrust(a.trust + feel.trust.petGain) }
        : a,
    ),
  };
}

export interface FeedingOutcome {
  save: WorldSave;
  /** The community topped the store up before the feed (short supply found). */
  toppedUp: boolean;
  /** Bags consumed by this feed (0 when the habitat has no registry species). */
  bagsConsumed: number;
}

/**
 * Completed feeding chore for a habitat: animals are fed and happier, trust
 * rises, and the day's feed bags leave the store. The emergency top-up runs
 * FIRST, unconditionally: a short store (under-order, standing surplus error,
 * anything) is quietly refilled to today's need, so feeding never fails and
 * hunger is structurally unreachable.
 */
export function applyFeedingCare(
  save: WorldSave,
  habitat: string,
  deps: CareDeps,
): FeedingOutcome {
  const def = deps.animals.find((d) => d.habitat === habitat);
  let next: WorldSave = {
    ...save,
    animals: save.animals.map((a) =>
      deps.animals.find((d) => d.speciesId === a.speciesId)?.habitat === habitat
        ? {
            ...a,
            fedToday: true,
            mood: 'happy',
            trust: clampTrust(a.trust + feel.trust.careGain),
          }
        : a,
    ),
  };
  if (!def) return { save: next, toppedUp: false, bagsConsumed: 0 };
  const feedKind = feedKindForSpecies(def.speciesId, deps.wholesaler);
  if (!feedKind) return { save: next, toppedUp: false, bagsConsumed: 0 };

  const needed = dailyBagsNeeded(def, save);
  const have = next.inventory.supplies[feedKind] ?? 0;
  const toppedUp = have < needed;
  // The no-hunger invariant runs FIRST (single implementation, consequences.ts).
  next = emergencyTopUp(next, feedKind, deps.animals, deps.wholesaler);
  const stocked = next.inventory.supplies[feedKind] ?? 0;
  next = {
    ...next,
    inventory: {
      ...next.inventory,
      supplies: { ...next.inventory.supplies, [feedKind]: Math.max(0, stocked - needed) },
    },
  };
  return { save: next, toppedUp, bagsConsumed: needed };
}

/** A pen's water job cares for its residents. The whole-farm water visit
 * has no habitat and still waters everyone. */
export function applyWateringCare(save: WorldSave, pen?: { habitat: string; animals: readonly AnimalDef[] }): WorldSave {
  const residents = pen && new Set(pen.animals.filter(def => def.habitat === pen.habitat).map(def => def.speciesId));
  return {
    ...save,
    animals: save.animals.map(a => !residents || residents.has(a.speciesId)
      ? { ...a, wateredToday: true, trust: clampTrust(a.trust + feel.trust.careGain) }
      : a),
  };
}

/**
 * Completed mucking-out chore for a habitat: the pen is fresh, its animals'
 * trust rises, and one bedding bale is used (never below zero — bedding is
 * never a blocker). `cleanliness` lets a stood arranging error settle the
 * pen a shade lower (G-16: consequence, not punishment — always far cleaner
 * than it was, trust and bedding identical).
 */
export function applyMuckingCare(
  save: WorldSave,
  habitat: string,
  deps: CareDeps,
  cleanliness = 0.95,
): WorldSave {
  let next = applyHabitatTrust(save, habitat, feel.trust.careGain, deps);
  next = {
    ...next,
    garden: storeBedding(next.garden),
    habitatCleanliness: Object.fromEntries(
      Object.entries(next.habitatCleanliness).map(([h, v]) => [h, h === habitat ? cleanliness : v]),
    ),
  };
  const bales = next.inventory.supplies['bedding-bale'] ?? 0;
  if (bales > 0) {
    next = {
      ...next,
      inventory: {
        ...next.inventory,
        supplies: { ...next.inventory.supplies, 'bedding-bale': bales - 1 },
      },
    };
  }
  return next;
}
