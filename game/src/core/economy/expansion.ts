/**
 * Expansion unlock state machine (duck capstone).
 *
 * A bought home opens on SAVINGS ALONE (progression slice 1): no animal,
 * pen or companion ever waits on maths results. The wallet must cover the
 * registry `priceMinor`. A legacy `milestoneId` on a def is still honoured
 * if one is set, but the registry sets none.
 *
 * An older farm whose promised starter hutch is still to be built builds
 * that first (a farm-order rule, not a maths one).
 *
 * Pure module: state in, state out; the registry def is injected. The
 * orchestrator owns the offer UI, the coin payment and persistence.
 */

import type { AnimalDef, CurrencyDef, WorldSave } from '@core/types';
import { feel } from '@tuning/index';
import { purchase } from './wallet';

/**
 * What the plot may show for a locked species:
 *  - 'hidden'      — the starter hutch comes first: the plot explains the
 *                    price before a purchase can be offered;
 *  - 'saving'      — wallet short: may gently mention saving;
 *  - 'purchasable' — both gates met: the build offer is available;
 *  - 'unlocked'    — the species already lives here.
 */
export type ExpansionOfferState = 'hidden' | 'saving' | 'purchasable' | 'unlocked';

export function expansionOfferState(
  save: Pick<WorldSave, 'unlockedSpecies' | 'openMilestones' | 'wallet' | 'starterHutch'>,
  def: AnimalDef,
): ExpansionOfferState {
  const req = def.unlockRequirements;
  if (!req) return 'hidden';
  if (save.unlockedSpecies.includes(def.speciesId)) return 'unlocked';
  if (save.starterHutch === 'planned') return 'hidden';
  if (req.milestoneId && !(save.openMilestones ?? []).includes(req.milestoneId)) return 'hidden';
  return save.wallet.balanceMinor >= req.priceMinor ? 'purchasable' : 'saving';
}

export interface ExpansionPurchaseOutcome {
  ok: boolean;
  save: WorldSave;
}

/**
 * Applies the expansion purchase: debits exactly the registry price, adds the
 * species to `unlockedSpecies`, moves the first arrivals in (named from the
 * registry's `defaultNames`) and seeds the new habitat's cleanliness. Refuses
 * (state unchanged) unless the offer is currently 'purchasable' — so it can
 * never double-charge, never fire for a fresh profile, and never runs the
 * wallet negative.
 */
export function applyExpansionPurchase(
  save: WorldSave,
  def: AnimalDef,
  currency: CurrencyDef,
): ExpansionPurchaseOutcome {
  if (expansionOfferState(save, def) !== 'purchasable') return { ok: false, save };
  const req = def.unlockRequirements;
  if (!req) return { ok: false, save };
  const outcome = purchase(save.wallet, req.priceMinor, currency);
  if (!outcome.ok) return { ok: false, save };

  const count = Math.min(feel.expansion.arrivalCount, def.count, def.defaultNames.length);
  const arrivals = def.defaultNames.slice(0, count).map((name, i) => ({
    animalId: `${def.speciesId}-${i}`,
    speciesId: def.speciesId,
    name,
    trust: feel.expansion.arrivalTrust,
    mood: 'content',
    fedToday: false,
    wateredToday: false,
  }));

  return {
    ok: true,
    save: {
      ...save,
      wallet: outcome.wallet,
      unlockedSpecies: [...save.unlockedSpecies, def.speciesId],
      animals: [...save.animals, ...arrivals],
      habitatCleanliness: {
        ...save.habitatCleanliness,
        [def.habitat]: feel.expansion.arrivalCleanliness,
      },
    },
  };
}
