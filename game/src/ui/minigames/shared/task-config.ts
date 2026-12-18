/**
 * Tolerant extraction of model configs from a ValidatedTaskInstance.
 *
 * The task generator owns variable naming; until the canonical names are
 * documented on the contract each game accepts the aliases below and falls back to deriving
 * quantities from `canonicalAnswer` + structure, so a well-formed task can
 * never mount an inconsistent tray.
 */

import type { ValidatedTaskInstance } from '@core/types';

function pick(
  vars: Record<string, number>,
  names: readonly string[],
): number | null {
  for (const n of names) {
    const v = vars[n];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
  }
  return null;
}

export interface SharingSetup {
  total: number;
  recipients: number;
  expectedEach: number;
  expectedRemainder: number;
  allowRemainder: boolean;
}

export function sharingSetup(task: ValidatedTaskInstance): SharingSetup {
  const v = task.variables;
  // `animalCount` is what the sharing templates call it. Without it the helper
  // fell through to the scenario binding and, failing that, to a bare 3 — so
  // the number of bowls depended on a field the task did not have to carry.
  const recipients =
    pick(v, ['recipients', 'groupCount', 'groups', 'animals', 'animalCount']) ??
    task.scenarioBinding.animalCount ??
    3;
  const remainder = pick(v, ['remainder', 'leftOver']) ?? 0;
  let each = pick(v, ['each', 'quotient', 'amountEach']);
  let total = pick(v, ['total', 'dividend']);
  if (each === null) {
    each =
      task.unknownSlot === 'amountEach' || task.unknownSlot === 'each'
        ? task.canonicalAnswer
        : total !== null
          ? Math.floor((total - remainder) / recipients)
          : 2;
  }
  if (total === null) total = recipients * each + remainder;
  return {
    total,
    recipients,
    expectedEach: each,
    expectedRemainder: remainder,
    allowRemainder: remainder > 0,
  };
}

export interface GroupingSetup {
  total: number;
  groupSize: number;
  expectedGroups: number;
  expectedLeftover: number;
  allowRemainder: boolean;
}

export function groupingSetup(task: ValidatedTaskInstance): GroupingSetup {
  const v = task.variables;
  const groupSize = pick(v, ['groupSize', 'perGroup', 'each']) ?? 3;
  const leftover = pick(v, ['remainder', 'leftOver']) ?? 0;
  let groups = pick(v, ['groups', 'groupCount', 'crates', 'quotient']);
  let total = pick(v, ['total', 'dividend']);
  if (groups === null) {
    groups =
      task.unknownSlot === 'groupCount' || task.unknownSlot === 'groups'
        ? task.canonicalAnswer
        : total !== null
          ? Math.floor((total - leftover) / groupSize)
          : 3;
  }
  if (total === null) total = groups * groupSize + leftover;
  return {
    total,
    groupSize,
    expectedGroups: groups,
    expectedLeftover: leftover,
    allowRemainder: leftover > 0,
  };
}

export interface ArraySetup {
  rows: number;
  cols: number;
  total: number;
  asked: 'rows' | 'cols' | 'total';
  /** N-81: the words name the rows ("3 rows", "3 in each row"), so the
   *  array must be built that way round, not turned. */
  orientationFixed: boolean;
}

export function arraySetup(task: ValidatedTaskInstance): ArraySetup {
  const v = task.variables;
  let rows = pick(v, ['rows', 'a', 'factorA']);
  let cols = pick(v, ['cols', 'columns', 'b', 'factorB']);
  let total = pick(v, ['total', 'product']);
  if (rows === null && cols !== null && total !== null) rows = Math.floor(total / cols);
  if (cols === null && rows !== null && total !== null) cols = Math.floor(total / rows);
  rows = rows ?? 3;
  cols = cols ?? 4;
  if (total === null) {
    total = task.unknownSlot === 'total' ? task.canonicalAnswer : rows * cols;
  }
  const asked = task.unknownSlot === 'rows' || task.unknownSlot === 'cols' ? task.unknownSlot : 'total';
  const orientationFixed = asked !== 'total' || (typeof v.rows === 'number' && typeof v.cols === 'number');
  return { rows, cols, total, asked, orientationFixed };
}

export interface FillSetup {
  capacity: number;
  startLevel: number;
  targetLevel: number;
}

export function fillSetup(task: ValidatedTaskInstance): FillSetup {
  const v = task.variables;
  const capacity = pick(v, ['capacity', 'total']) ?? 10;
  // 'have' is what EVERY fill-to-capacity template in content/templates.ts
  // actually calls the starting amount, and it was the one alias missing here.
  // So the trough was always drawn empty: the prompt said "it has 2 in it now,
  // add what it needs", the child added the 8 that asks for, and the tap said
  // the water was not at the line — the task could only be "finished" by
  // ignoring its own wording and pouring in a full 10.
  const start = pick(v, ['have', 'current', 'start', 'startLevel', 'holds']) ?? 0;
  const target = pick(v, ['target', 'targetLevel']) ?? capacity;
  return { capacity, startLevel: start, targetLevel: target };
}

export interface OrderSetup {
  requiredTotal: number;
  packSize: number;
  /** All offered tile sizes: 1, the pack, plus distractor packs. */
  tileSizes: number[];
}

export function orderSetup(task: ValidatedTaskInstance): OrderSetup {
  const v = task.variables;
  const required =
    pick(v, ['total', 'required', 'requiredTotal']) ??
    (task.unknownSlot === 'total' ? task.canonicalAnswer : 12);
  const packSize = pick(v, ['packSize', 'unitsPerBag', 'perPack']) ?? 5;
  const sizes = new Set<number>([1, packSize]);
  // Distractor pack options come ONLY from named error models upstream.
  for (const d of task.distractors ?? []) {
    if (d.value > 1 && d.value < required) sizes.add(d.value);
  }
  return { requiredTotal: required, packSize, tileSizes: [...sizes].sort((a, b) => a - b) };
}
