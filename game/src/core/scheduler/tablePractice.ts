import type { AtomId, GameDayState, ItemState } from '../types';

/**
 * The other factor, in the order the tables open (10; 5 and 2; 4, 8; 3, 6
 * and 9; 7; 12 and 11), so a practised table meets its easy partners first.
 * No 1: the 1× facts are never practised (progression slice 1).
 */
export const practiceTableOrder = [10, 5, 2, 4, 8, 3, 6, 9, 7, 12, 11] as const;
const factors: readonly number[] = practiceTableOrder;

export type PracticeSet = number | 'bonds-5' | 'bonds-10' | 'bonds-20';

export function isPracticeSet(value: unknown): value is PracticeSet {
  return isPracticeTable(value) || value === 'bonds-5' || value === 'bonds-10' || value === 'bonds-20';
}

export function bondPairs(set: Exclude<PracticeSet, number>) {
  const total = Number(set.slice(6));
  const pairs = [];
  for (let a = total === 20 ? 1 : 0; a <= total / 2; a++) {
    pairs.push({a, b:total-a, id:'bonds.to' + total + '.' + a + 'plus' + (total-a)});
  }
  return pairs;
}

export function isPracticeTable(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 2 && value <= 12;
}

/** Leave ordinary jobs between focused questions. Prefer due facts, then unseen
 * ones, with the two directions interleaved so consecutive questions differ. */
export function nextPracticeFact(
  table: PracticeSet | null, day: GameDayState, items: ReadonlyMap<string, ItemState>, now: number,
): AtomId | null {
  const used = day.tableFacts ?? [];
  if (!isPracticeSet(table) || day.restTablePractice || used.length >= 3 ||
      day.chores.filter(job => job.status === 'done').length % 2 !== 0) return null;
  return choosePracticeFact(table, items, now, used);
}

export function practiceFacts(table: PracticeSet): AtomId[] {
  if (typeof table === 'string') {
    const pairs = bondPairs(table);
    // Introduce an ordinary pair before offering an empty-container case.
    return [...pairs.slice(1), pairs[0]!].map(pair => pair.id);
  }
  const facts: string[] = [];
  for (const [i, factor] of factors.entries()) {
    facts.push('mult.fact.' + Math.min(factor, table) + 'x' + Math.max(factor, table));
    const groups = factors[(i + 1) % factors.length]!;
    facts.push('div.fact.' + groups * table + 'by' + table);
  }
  return facts;
}

export function choosePracticeFact(set: PracticeSet, items: ReadonlyMap<string, ItemState>, now: number, used: readonly string[] = []): AtomId | null {
  let best: string | null = null;
  let bestPriority = Infinity;
  let oldest = Infinity;
  for (const id of practiceFacts(set)) {
    const state = items.get(id + '#story');
    if (used.includes(id) || state?.teachingMode) continue;
    const due = state?.nextDueAt;
    const last = state?.lastScoredReviewAt;
    const priority = due != null && due <= now ? 0 : last == null ? 1 : 2;
    const at = priority === 0 ? due! : (last ?? 0);
    if (priority < bestPriority || (priority === bestPriority && at < oldest)) {
      best = id;
      bestPriority = priority;
      oldest = at;
    }
  }
  return best;
}
