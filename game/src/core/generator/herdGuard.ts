/**
 * The big-herd guard (progression slice 1). A herd-tied story takes its
 * numbers from the live farm: four goats who each eat four scoops is 4 × 4
 * whether or not the child has reached their fours. When the herd would
 * force a times-table fact the child has not reached (and was not asked
 * for), the job must be swapped for a different one — the farm growing must
 * never push a sum above the child's level.
 */

import type { ItemState, TaskInstance } from '@core/types';
import { factOpen, factorsOf, familyStates, type TableStatus } from '@core/curriculum/tableLadder';
import { deliveredFact } from './deliveredFact';

const HERD_VARS = ['$speciesCount', '$herdBagsPerDay', '$herdFeed', '$herdBedding', '$nestYield'];

/** Whether a template's numbers come from the size of the live herd. */
export function isHerdTied(template: { constraints: readonly string[] }): boolean {
  return template.constraints.some((c) => HERD_VARS.some((v) => c.includes(v)));
}

export function herdForcedAboveLevel(
  task: Pick<TaskInstance, 'canonicalExpression' | 'canonicalAnswer'> & Partial<Pick<TaskInstance, 'unknownSlot'>>,
  template: { constraints: readonly string[] },
  requestedAtomId: string,
  ladder: Pick<TableStatus, 'open'> | null,
  itemStates: readonly ItemState[],
): boolean {
  if (!ladder || !isHerdTied(template)) return false;
  const fact = deliveredFact(task, requestedAtomId);
  if (!fact || fact === requestedAtomId) return false; // asked for exactly this
  const f = factorsOf(fact);
  if (!f || f[0] === 1) return false; // one animal: counting, never above level
  if (factOpen(fact, ladder)) return false;
  return familyStates(fact, itemStates).length === 0; // already met: within reach
}
