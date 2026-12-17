/**
 * Onboarding — the first-run tour as a pure, deterministic state machine.
 *
 * The beats themselves are DATA (src/content/onboarding.ts) and are passed in
 * on every call, so this module never imports content and stays testable with
 * fixture beats. No DOM, no clock, no randomness.
 *
 * Two rules shape the whole thing:
 *  - Refusal is always fine (style guide §3.6). Skipping is available in every
 *    beat and unlocks everything at once — a child who declines the tour must
 *    never be locked out of their own farm.
 *  - Unlocks are monotonic. Re-entering the tour never re-gates anything that
 *    was already open.
 */

import type { DayPhase, OnboardingState, StringKey } from '../types';

export type { OnboardingState } from '../types';

export type BeatId = string;

/** What a beat opens up. `all` is every unlock at once (skip / final beat). */
export type UnlockId = 'chores' | 'gate' | 'all';

export type BeatTrigger = 'immediate' | 'arrive' | 'interact' | 'phase' | 'afterBeat';

export interface Beat {
  id: BeatId;
  /**
   * Where the guide leads for this beat — an `InteractableId` string. Left to
   * the world layer to resolve; core treats it as an opaque label.
   */
  anchor?: string;
  /** Spoken/read one at a time, in order. */
  lines: readonly StringKey[];
  trigger: BeatTrigger;
  /** Required when `trigger === 'phase'`. */
  phase?: DayPhase;
  /** Required when `trigger === 'afterBeat'`. */
  afterBeat?: BeatId;
  unlocks?: UnlockId;
}

export type OnboardingEvent =
  | { kind: 'start' }
  | { kind: 'beatComplete'; beatId: BeatId }
  | { kind: 'skip' }
  | { kind: 'restart' };

const ALL_UNLOCKS: readonly UnlockId[] = ['chores', 'gate', 'all'];

export function initialOnboarding(): OnboardingState {
  return { status: 'notStarted', beatIndex: 0, seenBeats: [] };
}

/**
 * Signals a caller (game.ts) can read off a save to tell a genuinely new
 * farm from an established one — used only when `onboarding` is itself
 * absent (see `rehydrateOnboarding`). Kept as primitives, not `WorldSave`,
 * so core never depends on the persistence shape.
 */
export interface EstablishedSaveSignals {
  /** The persisted day number, or 0 for a save with no day yet started. */
  dayNumber: number;
  /** How many days this farm has fully settled at least once. */
  totalsHistoryLength: number;
  /** The value-for-value talk has already been given (first gate open). */
  valueTalkSeen: boolean;
}

/** Any sign of prior play at all — see `rehydrateOnboarding` for why this matters. */
export function looksEstablished(signals: EstablishedSaveSignals): boolean {
  return signals.dayNumber > 1 || signals.totalsHistoryLength > 0 || signals.valueTalkSeen;
}

/**
 * Backfill for a save with no `onboarding` field at all — saves written
 * before this feature existed (the same "absent means not yet" pattern as
 * `valueTalkSeen`; no schema bump needed). A brand-new farm keeps the
 * seeded `initialOnboarding()` so the tour still runs on its first morning.
 * An established farm — `looksEstablished` found some other sign of prior
 * play — must not suddenly get Pip's introduction every morning forever: it
 * starts `skipped`, which unlocks everything at once while leaving her free
 * to offer the tour again if the keeper ever approaches her (style guide
 * §3.6: refusal is fine, and so is asking for it again later).
 */
export function rehydrateOnboarding(established: boolean): OnboardingState {
  return established ? { status: 'skipped', beatIndex: 0, seenBeats: [] } : initialOnboarding();
}

/** The beat awaiting its trigger, or null when the tour is not running. */
export function currentBeat(state: OnboardingState, beats: readonly Beat[]): Beat | null {
  if (state.status !== 'running') return null;
  return beats[state.beatIndex] ?? null;
}

export function advance(
  state: OnboardingState,
  event: OnboardingEvent,
  beats: readonly Beat[],
): OnboardingState {
  switch (event.kind) {
    case 'start':
      if (state.status !== 'notStarted') return state;
      return { ...state, status: 'running', beatIndex: 0 };

    case 'restart':
      // Seen beats are deliberately retained: unlocks are monotonic, so
      // watching the tour again never takes the farm away.
      return { ...state, status: 'running', beatIndex: 0 };

    case 'skip':
      if (state.status === 'complete') return state;
      // When skipping, preserve unlocks by marking all unlock-bearing beats as seen
      const seenBeats = Array.from(new Set([
        ...state.seenBeats,
        ...beats.filter(b => b.unlocks).map(b => b.id),
      ]));
      return { ...state, status: 'skipped', seenBeats };

    case 'beatComplete': {
      if (state.status !== 'running') return state;
      const beat = beats[state.beatIndex];
      // A stale or out-of-order completion is ignored rather than trusted.
      if (!beat || beat.id !== event.beatId) return state;
      const seenBeats = state.seenBeats.includes(beat.id)
        ? state.seenBeats
        : [...state.seenBeats, beat.id];
      const beatIndex = state.beatIndex + 1;
      return beatIndex >= beats.length
        ? { status: 'complete', beatIndex: beats.length, seenBeats }
        : { status: 'running', beatIndex, seenBeats };
    }

    default:
      return state;
  }
}

/** Everything opened so far. Skipped and complete both open the lot. */
export function unlocked(
  state: OnboardingState,
  beats: readonly Beat[],
): ReadonlySet<UnlockId> {
  if (state.status === 'notStarted') return new Set();
  if (state.status === 'skipped' || state.status === 'complete') {
    return new Set(ALL_UNLOCKS);
  }
  const open = new Set<UnlockId>();
  for (const id of state.seenBeats) {
    const unlock = beats.find((b) => b.id === id)?.unlocks;
    if (!unlock) continue;
    if (unlock === 'all') for (const u of ALL_UNLOCKS) open.add(u);
    else open.add(unlock);
  }
  return open;
}

export function isUnlocked(
  state: OnboardingState,
  beats: readonly Beat[],
  unlock: UnlockId,
): boolean {
  const open = unlocked(state, beats);
  return open.has(unlock) || open.has('all');
}
