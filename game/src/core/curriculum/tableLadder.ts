/**
 * The times-table ladder (progression slice 1).
 *
 * Tables open in a fixed order of steps (content: `tableSteps`), each step
 * on EVIDENCE that the child understands the one before: most of its facts
 * right without help on two different days, or — for a child who already
 * knows a table — a few of its facts, a hard one among them, answered right
 * straight off ("known for now"). Speed never counts. Days played, money and
 * animals never count either.
 *
 * There is no 1× table. Its facts are never offered, never practised, and
 * old 1× evidence stays in the record but never counts towards a table.
 *
 * The gate only ever decides which UNSEEN facts may be introduced: a fact the
 * child has already met keeps its reviews whatever the ladder says, so no
 * learning level ever goes down.
 *
 * Pure: state in, answers out.
 */

import { dateStamp } from '@core/clock';
import { isIndependentOutcome } from '@core/evidence/independence';
import type { AtomId, ItemState, LearnerState } from '@core/types';

export interface TableLadderConfig {
  steps: readonly (readonly number[])[];
  secureShare: number;
  secureDays: number;
  knownFirstTries: number;
  hardFactorMin: number;
}

const MULT = /^mult\.fact\.(\d+)x(\d+)$/;
const DIV = /^div\.fact\.(\d+)by(\d+)$/;

/** The two factors of a multiplication or division fact atom, smaller first. */
export function factorsOf(atomId: AtomId): readonly [number, number] | null {
  const m = MULT.exec(atomId);
  if (m) {
    const a = Number(m[1]), b = Number(m[2]);
    return [Math.min(a, b), Math.max(a, b)];
  }
  const d = DIV.exec(atomId);
  if (d) {
    const product = Number(d[1]), divisor = Number(d[2]);
    if (divisor <= 0 || product % divisor !== 0) return null;
    const other = product / divisor;
    return [Math.min(divisor, other), Math.max(divisor, other)];
  }
  return null;
}

/** A fact from the 1× family (1 × n, n ÷ 1, n ÷ n). Never offered. */
export function isOneTimesFact(atomId: AtomId): boolean {
  const f = factorsOf(atomId);
  return f != null && f[0] === 1;
}

/**
 * An atom retired from scheduling: the 35 unit facts (1 × n, n ÷ 1, n ÷ n).
 * There is no 1× table (N-60). The ids stay in the registry so old saves and
 * old evidence still load, but a retired atom is never scheduled, probed,
 * offered as a new item, posed as support or asked of the generator, and
 * the grown-ups' views leave it out. A one-animal job that happens to come
 * out as 1 × n is still credited to counting (N-60); that is a delivered
 * fact, never a requested one.
 */
export function isRetiredAtom(atomId: AtomId): boolean {
  return isOneTimesFact(atomId);
}

function familyKey(a: number, b: number): string {
  return Math.min(a, b) + 'x' + Math.max(a, b);
}

/** The tables a fact belongs to: 3 × 10 is in the 3s and the 10s. None for 1×. */
export function tablesOf(atomId: AtomId): readonly number[] {
  const f = factorsOf(atomId);
  if (!f || f[0] === 1) return [];
  return f[0] === f[1] ? [f[0]] : [f[0], f[1]];
}

/** A table's facts as families: T × 2 to T × 12 (no T × 1). */
export function familiesOfTable(table: number): readonly string[] {
  const out: string[] = [];
  for (let k = 2; k <= 12; k++) out.push(familyKey(table, k));
  return out;
}

function otherFactor(table: number, family: string): number {
  const [a, b] = family.split('x').map(Number) as [number, number];
  return a === table ? b : a;
}

function isHardFamily(table: number, family: string, minimum: number): boolean {
  const other = otherFactor(table, family);
  return other >= minimum && other !== 10;
}

export interface TableStatus {
  /** Tables whose unseen facts may be introduced. */
  open: ReadonlySet<number>;
  /** Most facts right without help on two different days. */
  secured: ReadonlySet<number>;
  /** A few right straight off, a hard one among them: checked lightly later. */
  known: ReadonlySet<number>;
  /** Tables worth a "have a go?" probe now, in ladder order: the open ones
   *  not yet shown, then the first closed step's. */
  probeTables: readonly number[];
  /** How many steps are open (1 = the tens only). */
  openSteps: number;
}

/** Distinct days on which each family was answered right without help. */
function successDaysByFamily(itemStates: readonly ItemState[]): Map<string, Set<number>> {
  const days = new Map<string, Set<number>>();
  for (const s of itemStates) {
    const f = factorsOf(s.atomId);
    if (!f || f[0] === 1) continue;
    const key = familyKey(f[0], f[1]);
    const set = days.get(key) ?? new Set<number>();
    for (const d of s.unhintedSuccessDates) set.add(dateStamp(d));
    for (const o of s.recentOutcomes) {
      if (isIndependentOutcome(o)) set.add(dateStamp(o.atUtc));
    }
    days.set(key, set);
  }
  return days;
}

export function tableStatus(
  learner: Pick<LearnerState, 'firstTryFamilies'>,
  itemStates: readonly ItemState[],
  cfg: TableLadderConfig,
): TableStatus {
  const days = successDaysByFamily(itemStates);
  const firstTries = new Set(learner.firstTryFamilies ?? []);
  const secured = new Set<number>();
  const known = new Set<number>();
  for (const step of cfg.steps) {
    for (const t of step) {
      const families = familiesOfTable(t);
      const shown = families.filter((f) => (days.get(f)?.size ?? 0) >= cfg.secureDays).length;
      if (shown >= Math.ceil(cfg.secureShare * families.length)) secured.add(t);
      const straightOff = families.filter((f) => firstTries.has(f));
      if (
        straightOff.length >= cfg.knownFirstTries &&
        straightOff.some((f) => isHardFamily(t, f, cfg.hardFactorMin))
      ) {
        known.add(t);
      }
    }
  }
  const shownTable = (t: number) => secured.has(t) || known.has(t);
  const open = new Set<number>();
  let openSteps = 0;
  for (const step of cfg.steps) {
    openSteps += 1;
    for (const t of step) open.add(t);
    if (!step.every(shownTable)) break;
  }
  const probeTables: number[] = [];
  for (const [i, step] of cfg.steps.entries()) {
    if (i > openSteps) break; // the open steps, then the first closed one
    for (const t of step) if (!shownTable(t)) probeTables.push(t);
  }
  return { open, secured, known, probeTables, openSteps };
}

/** Whether a fact may be introduced now. Non-table atoms always may; 1× never. */
export function factOpen(atomId: AtomId, status: Pick<TableStatus, 'open'>): boolean {
  const f = factorsOf(atomId);
  if (!f) return true;
  if (f[0] === 1) return false;
  return tablesOf(atomId).some((t) => status.open.has(t));
}

/**
 * Record a family answered right, without help, the first time it was ever
 * met — the evidence behind "known for now". Returns the same learner when
 * nothing changes. `familyStates` are the family's item states BEFORE this
 * outcome was applied.
 */
export function noteFirstTry(
  learner: LearnerState,
  atomId: AtomId,
  familyStatesBefore: readonly ItemState[],
  independentCorrect: boolean,
): LearnerState {
  const f = factorsOf(atomId);
  if (!f || f[0] === 1 || !independentCorrect) return learner;
  if (familyStatesBefore.some((s) => s.reviewCount > 0)) return learner;
  const key = familyKey(f[0], f[1]);
  const list = learner.firstTryFamilies ?? [];
  if (list.includes(key)) return learner;
  return { ...learner, firstTryFamilies: [...list, key] };
}

/** Item states of the same times-table family as `atomId`. */
export function familyStates(atomId: AtomId, itemStates: readonly ItemState[]): ItemState[] {
  const f = factorsOf(atomId);
  if (!f) return [];
  const key = familyKey(f[0], f[1]);
  return itemStates.filter((s) => {
    const g = factorsOf(s.atomId);
    return g != null && familyKey(g[0], g[1]) === key;
  });
}

/**
 * "Have a go?" probe facts, in the order to offer them: for each probe table,
 * two easy facts then a hard one, skipping any family the child has already
 * met (a probe is a first sight, never a retest).
 */
export function tableProbeFacts(
  status: Pick<TableStatus, 'probeTables'>,
  itemStates: readonly ItemState[],
  cfg: Pick<TableLadderConfig, 'hardFactorMin'>,
): AtomId[] {
  const seen = new Set<string>();
  for (const s of itemStates) {
    const f = factorsOf(s.atomId);
    if (f) seen.add(familyKey(f[0], f[1]));
  }
  const out: AtomId[] = [];
  for (const t of status.probeTables) {
    const easy = [2, 5, 10].filter((k) => k !== t).slice(0, 2);
    const hard = [7, 8, 6, 9, 12].filter((k) => k !== t && k >= cfg.hardFactorMin).slice(0, 1);
    for (const k of [...easy, ...hard]) {
      const key = familyKey(t, k);
      if (seen.has(key)) continue;
      out.push('mult.fact.' + key);
    }
  }
  return out;
}

interface TableEvidence {
  firstTries: readonly string[];
  items: readonly ItemState[];
  cfg: Pick<TableLadderConfig, 'knownFirstTries' | 'hardFactorMin'>;
}

/** A child can decline every probe and still show a table in ordinary
 * work. Once the easy first tries are there, sample one eligible harder
 * family. A scored attempt in either direction, even a miss, ends that
 * priority. Leave declined families to ordinary selection. */
function untriedHardFamilies(waiting: readonly number[], evidence: TableEvidence): Set<string> {
  const { firstTries, items, cfg } = evidence;
  const eligible = new Set<string>();
  if (firstTries.length < cfg.knownFirstTries - 1) return eligible;
  const seen = new Set<string>();
  const attempted = new Set(firstTries);
  for (const s of items) {
    const factors = factorsOf(s.atomId);
    if (!factors) continue;
    const key = familyKey(...factors);
    seen.add(key);
    if (s.reviewCount > 0) attempted.add(key);
  }
  for (const t of waiting) {
    const families = familiesOfTable(t);
    if (families.filter((f) => firstTries.includes(f)).length < cfg.knownFirstTries - 1) continue;
    const hard = families.filter((f) => isHardFamily(t, f, cfg.hardFactorMin));
    if (hard.some((f) => attempted.has(f))) continue;
    for (const f of hard) if (!seen.has(f)) eligible.add(f);
  }
  return eligible;
}

/**
 * New-item order with the ladder's own facts first (N-63). The new-item
 * scorer ranks every ready atom together, so once addition within 20 or
 * bonds to 20 open, dozens of easier facts outrank the one unseen fact the
 * next step is waiting for, and a step could sit for weeks. Up to `perSession`
 * unseen facts of a table that is open but not yet shown move to the front,
 * sampling a harder family when needed, then in the scorer's order. The
 * curriculum's new-fact limit and the review-load pause still apply after
 * this, so the rule only decides WHICH new fact, never how many.
 */
export function ladderFactsFirst<A extends { readonly id: AtomId }>(
  ordered: readonly A[],
  status: Pick<TableStatus, 'open' | 'secured' | 'known'> | null,
  perSession: number,
  evidence?: TableEvidence,
): A[] {
  if (!status || perSession <= 0) return [...ordered];
  const waiting = [...status.open].filter((t) => !status.secured.has(t) && !status.known.has(t));
  if (waiting.length === 0) return [...ordered];
  const first: A[] = [];
  if (evidence) {
    const hard = untriedHardFamilies(waiting, evidence);
    const sample = ordered.find((a) => {
      const f = factorsOf(a.id);
      return f && hard.has(familyKey(...f));
    });
    if (sample) first.push(sample);
  }
  for (const a of ordered) {
    if (first.length >= perSession) break;
    if (first.includes(a) || !/^(mult|div)\.fact\./.test(a.id) || isOneTimesFact(a.id)) continue;
    if (tablesOf(a.id).some((t) => waiting.includes(t))) first.push(a);
  }
  return [...first, ...ordered.filter((a) => !first.includes(a))];
}

/**
 * A one-animal job (1 × n, n ÷ 1, n ÷ n) is counting, not multiplying or
 * dividing: the evidence it earns goes to counting a set of that size. Null
 * when the number is past what the counting atoms cover (no fact credit).
 */
export function countingAtomForOneTimes(atomId: AtomId): AtomId | null {
  const f = factorsOf(atomId);
  if (!f || f[0] !== 1) return null;
  const n = f[1];
  if (n <= 5) return 'counting.cardinality.to5';
  if (n <= 10) return 'counting.cardinality.to10';
  return null;
}
