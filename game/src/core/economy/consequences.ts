/**
 * Tiered consequence engine (farm-park-game-design.md §4.5; feedback brief D11).
 *
 * The realism of a money/quantity error's consequence follows the child's
 * mastery tier for the skill in play — per-skill, never per-child:
 *
 *   learning      → caught kindly in the moment. NO world-side event at all
 *                   (the hint ladder handles it); planConsequence → null.
 *   consolidating → the error goes through, then the world nudges soon
 *                   after: shopkeeper callback / visibly short delivery,
 *                   delivered after N completed activities.
 *   fluent        → the error genuinely stands until noticed: wallet
 *                   discrepancy in the ledger, hay stacking in the barn.
 *                   Always discoverable, always recoverable same-session.
 *
 * INVARIANT (tested as a property): no animal can ever go hungry from a
 * maths error — `emergencyTopUp` tops feed up to the day's need before any
 * feeding chore, at every tier, unconditionally.
 */

import type {
  AnimalDef,
  ChoreId,
  ConsequenceEvent,
  GameDayState,
  MasteryTier,
  Minor,
  ShopItemDef,
  WholesalerItemDef,
  WorldSave,
} from '@core/types';
import type { EconomyPort } from '@core/ports';
import { feel } from '@tuning/index';
import { addDiscrepancy } from './wallet';
import { computeVisitorPayments } from './payments';

/** What went numerically wrong, in world terms. */
export interface EconomyErrorContext {
  kind: 'overpayment' | 'underpayment' | 'over-order' | 'under-order' | 'miscount';
  /** Signed wallet effect if the error stood (negative = wallet short). */
  amountMinor?: Minor;
  /** Supply kind affected by an ordering error. */
  itemKind?: string;
  /** Signed bag delta if the error stood (positive = surplus stacking up). */
  quantityDelta?: number;
  /** Stable id for the discrepancy ledger. */
  discrepancyId: string;
}

/**
 * Plans the world-side consequence for an error at a given tier.
 * Returns null for the learning tier: the moment is caught kindly by the
 * feedback ladder and nothing in the world changes.
 */
export function planConsequence(
  tier: MasteryTier,
  ctx: EconomyErrorContext,
): ConsequenceEvent | null {
  if (tier === 'learning') return null;

  if (tier === 'consolidating') {
    // Nudge queue: the world calls the child back shortly afterwards.
    const kind: ConsequenceEvent['kind'] =
      ctx.kind === 'under-order' || ctx.kind === 'over-order' ? 'shortDelivery' : 'callback';
    return {
      kind,
      tier,
      afterActivities: feel.consequences.nudgeDelayActivities,
      discrepancyId: ctx.discrepancyId,
    };
  }

  // Fluent: the error stands, silently, until noticed.
  if (ctx.quantityDelta !== undefined && ctx.itemKind) {
    return {
      kind: 'surplusStack',
      tier,
      inventoryDelta: { [ctx.itemKind]: ctx.quantityDelta },
      discrepancyId: ctx.discrepancyId,
    };
  }
  return {
    kind: 'walletDiscrepancy',
    tier,
    walletDeltaMinor: ctx.amountMinor ?? 0,
    discrepancyId: ctx.discrepancyId,
  };
}

/**
 * Care-chore twin of planConsequence (G-16): when a care task's error was
 * LET THROUGH (second identical incorrect commit), the world may mention it
 * later — a diegetic observation about the vessel, never the animal, never
 * the child. Same tier rule as money: learning → nothing (the ladder caught
 * it kindly); consolidating → a nudge soon after; fluent → the world
 * mentions it later still, as something noticed rather than announced.
 * Care outcomes themselves never change — income is never a maths reward
 * and hunger is structurally unreachable; this is the farm *speaking*, not
 * the farm punishing.
 */
export function planCareConsequence(
  tier: MasteryTier,
  choreId: ChoreId,
): ConsequenceEvent | null {
  if (tier === 'learning') return null;
  return {
    kind: 'careNudge',
    tier,
    choreId,
    afterActivities:
      tier === 'consolidating'
        ? feel.consequences.nudgeDelayActivities
        : feel.consequences.fluentCareNudgeDelayActivities,
  };
}

/** Queue a planned consequence on the day (EconomyPort.enqueueConsequence). */
export function enqueueConsequence(day: GameDayState, e: ConsequenceEvent): GameDayState {
  return { ...day, pendingConsequences: [...day.pendingConsequences, e] };
}

/**
 * Called once per resolved activity: counts nudge delays down. Consequences
 * whose `afterActivities` reaches 0 become due (dueConsequences) and stay
 * queued until the orchestrator delivers them (takeConsequence).
 */
export function tickConsequencesAfterActivity(day: GameDayState): GameDayState {
  return {
    ...day,
    pendingConsequences: day.pendingConsequences.map((c) =>
      c.afterActivities !== undefined && c.afterActivities > 0
        ? { ...c, afterActivities: c.afterActivities - 1 }
        : c,
    ),
  };
}

/** Nudges ready to land in the world (shopkeeper callback, short delivery). */
export function dueConsequences(day: GameDayState): readonly ConsequenceEvent[] {
  return day.pendingConsequences.filter(
    (c) => c.afterActivities === undefined || c.afterActivities <= 0,
  );
}

/** Remove a delivered consequence from the queue. */
export function takeConsequence(day: GameDayState, e: ConsequenceEvent): GameDayState {
  const idx = day.pendingConsequences.indexOf(e);
  if (idx < 0) return day;
  const remaining = [...day.pendingConsequences];
  remaining.splice(idx, 1);
  return { ...day, pendingConsequences: remaining };
}

/**
 * Applies a standing fluent-tier consequence to the save: wallet effect goes
 * through the discrepancy ledger (discoverable + reversible); inventory
 * effect lands as surplus/shortfall on supplies (never below zero).
 */
export function applyStandingConsequence(save: WorldSave, e: ConsequenceEvent): WorldSave {
  let next = save;
  if (e.kind === 'walletDiscrepancy' && e.walletDeltaMinor !== undefined && e.discrepancyId) {
    next = { ...next, wallet: addDiscrepancy(next.wallet, e.discrepancyId, e.walletDeltaMinor) };
  }
  if (e.inventoryDelta) {
    const supplies = { ...next.inventory.supplies };
    for (const [kind, delta] of Object.entries(e.inventoryDelta)) {
      supplies[kind] = Math.max(0, (supplies[kind] ?? 0) + delta);
    }
    next = { ...next, inventory: { ...next.inventory, supplies } };
  }
  return next;
}

// ---------------------------------------------------------------------------
// Feed maths + the no-hunger guarantee
// ---------------------------------------------------------------------------

/** Whole bags for the residents on the farm, or a full pen for catalogue estimates. */
export function dailyBagsNeeded(def: AnimalDef, save?: WorldSave): number {
  const count = save ? save.animals.filter(a => a.speciesId === def.speciesId).length : def.count;
  return Math.ceil(count * def.care.bagsPerDayPerAnimal - 1e-9);
}

/** feedKind ("feed-bag-goat") → species def, via the wholesaler registry. */
function speciesForFeedKind(
  feedKind: string,
  animals: readonly AnimalDef[],
  wholesaler: readonly WholesalerItemDef[],
): AnimalDef | undefined {
  const item = wholesaler.find((w) => w.itemKind === feedKind);
  if (!item?.species) return undefined;
  return animals.find((a) => a.speciesId === item.species);
}

/**
 * The no-hunger guarantee, pure form: tops the feed store up to the day's
 * need before any feeding chore, at every tier, unconditionally. The
 * EconomyPort method and the care helpers both delegate here — one
 * implementation of the invariant, never two.
 */
export function emergencyTopUp(
  save: WorldSave,
  feedKind: string,
  animals: readonly AnimalDef[],
  wholesaler: readonly WholesalerItemDef[],
): WorldSave {
  const def = speciesForFeedKind(feedKind, animals, wholesaler);
  if (!def) return save;
  const needed = dailyBagsNeeded(def, save);
  const have = save.inventory.supplies[feedKind] ?? 0;
  if (have >= needed) return save;
  // The community tops the farm up, quietly, before any feeding chore:
  // hunger is structurally unreachable from a maths error.
  return {
    ...save,
    inventory: {
      ...save.inventory,
      supplies: { ...save.inventory.supplies, [feedKind]: needed },
    },
  };
}

/**
 * The barn visibly stacks up once surplus passes the feel threshold
 * (fluent-tier over-ordering made discoverable, never punished).
 */
export function isSurplusVisible(
  save: WorldSave,
  feedKind: string,
  animals: readonly AnimalDef[],
  wholesaler: readonly WholesalerItemDef[],
): boolean {
  const def = speciesForFeedKind(feedKind, animals, wholesaler);
  if (!def) return false;
  const have = save.inventory.supplies[feedKind] ?? 0;
  return have >= dailyBagsNeeded(def, save) + feel.consequences.hayStackVisibleAt;
}

/** True iff every unlocked species has enough feed bags for today. */
export function canFeedAllAnimals(
  save: WorldSave,
  animals: readonly AnimalDef[],
  wholesaler: readonly WholesalerItemDef[],
): boolean {
  for (const item of wholesaler) {
    if (!item.species) continue;
    if (!save.unlockedSpecies.includes(item.species)) continue;
    const def = animals.find((a) => a.speciesId === item.species);
    if (!def) continue;
    if ((save.inventory.supplies[item.itemKind] ?? 0) < dailyBagsNeeded(def, save)) return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// EconomyPort factory
// ---------------------------------------------------------------------------

export interface EconomyDeps {
  shopItems: readonly ShopItemDef[];
  animals: readonly AnimalDef[];
  wholesalerItems: readonly WholesalerItemDef[];
}

/**
 * Binds the content registries into the EconomyPort seam. Core never imports
 * content directly (architecture import rules) — the orchestrator constructs
 * this with the real registries; tests use fixtures.
 */
export function createEconomyPort(deps: EconomyDeps): EconomyPort {
  return {
    computeVisitorPayments(day, save) {
      return computeVisitorPayments(day, save, deps.shopItems);
    },
    enqueueConsequence,
    emergencyTopUp(save, feedKind) {
      return emergencyTopUp(save, feedKind, deps.animals, deps.wholesalerItems);
    },
  };
}
