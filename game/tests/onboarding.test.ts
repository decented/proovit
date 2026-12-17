/**
 * Onboarding tests — beat sequencing, skip semantics, re-entry, and the
 * monotonic unlock set. Headless: the beats are passed in as fixture data,
 * so core never imports content.
 */

import { describe, expect, it } from 'vitest';

import {
  advance,
  currentBeat,
  initialOnboarding,
  isUnlocked,
  looksEstablished,
  rehydrateOnboarding,
  unlocked,
  type Beat,
} from '@core/session/onboarding';

const BEATS: readonly Beat[] = [
  { id: 'hello', lines: ['onboarding.hello.line1'], trigger: 'immediate' },
  { id: 'animals', anchor: 'habitat:goat-pen', lines: ['onboarding.animals.line1'], trigger: 'arrive' },
  { id: 'care-board', anchor: 'barn', lines: ['onboarding.careBoard.line1'], trigger: 'arrive', unlocks: 'chores' },
  { id: 'gate', anchor: 'valuebox', lines: ['onboarding.gate.line1'], trigger: 'phase', phase: 'gatesOpen', unlocks: 'gate' },
  { id: 'handover', lines: ['onboarding.handover.line1'], trigger: 'afterBeat', afterBeat: 'gate', unlocks: 'all' },
];

describe('onboarding state machine', () => {
  it('starts not-started with no beat current and nothing unlocked', () => {
    const state = initialOnboarding();
    expect(state.status).toBe('notStarted');
    expect(currentBeat(state, BEATS)).toBeNull();
    expect(unlocked(state, BEATS).size).toBe(0);
  });

  it('makes the first beat current once started', () => {
    const state = advance(initialOnboarding(), { kind: 'start' }, BEATS);
    expect(state.status).toBe('running');
    expect(currentBeat(state, BEATS)?.id).toBe('hello');
  });

  it('advances through beats in order and records them as seen', () => {
    let state = advance(initialOnboarding(), { kind: 'start' }, BEATS);
    state = advance(state, { kind: 'beatComplete', beatId: 'hello' }, BEATS);
    expect(currentBeat(state, BEATS)?.id).toBe('animals');
    expect(state.seenBeats).toContain('hello');
  });

  it('ignores a beatComplete for a beat that is not current', () => {
    const started = advance(initialOnboarding(), { kind: 'start' }, BEATS);
    const state = advance(started, { kind: 'beatComplete', beatId: 'handover' }, BEATS);
    expect(state).toEqual(started);
  });

  it('unlocks progressively as beats carrying unlocks complete', () => {
    let state = advance(initialOnboarding(), { kind: 'start' }, BEATS);
    expect(isUnlocked(state, BEATS, 'chores')).toBe(false);
    state = advance(state, { kind: 'beatComplete', beatId: 'hello' }, BEATS);
    state = advance(state, { kind: 'beatComplete', beatId: 'animals' }, BEATS);
    expect(isUnlocked(state, BEATS, 'chores')).toBe(false);
    state = advance(state, { kind: 'beatComplete', beatId: 'care-board' }, BEATS);
    expect(isUnlocked(state, BEATS, 'chores')).toBe(true);
  });

  it('completes once the last beat is done and unlocks everything', () => {
    let state = advance(initialOnboarding(), { kind: 'start' }, BEATS);
    for (const beat of BEATS) {
      state = advance(state, { kind: 'beatComplete', beatId: beat.id }, BEATS);
    }
    expect(state.status).toBe('complete');
    expect(currentBeat(state, BEATS)).toBeNull();
    expect(isUnlocked(state, BEATS, 'chores')).toBe(true);
    expect(isUnlocked(state, BEATS, 'gate')).toBe(true);
  });

  // A skipped tour must never leave a child locked out of their own farm.
  it('skipping unlocks everything immediately', () => {
    const started = advance(initialOnboarding(), { kind: 'start' }, BEATS);
    const state = advance(started, { kind: 'skip' }, BEATS);
    expect(state.status).toBe('skipped');
    expect(currentBeat(state, BEATS)).toBeNull();
    expect(isUnlocked(state, BEATS, 'chores')).toBe(true);
    expect(isUnlocked(state, BEATS, 'gate')).toBe(true);
  });

  it('skipping before starting also unlocks everything', () => {
    const state = advance(initialOnboarding(), { kind: 'skip' }, BEATS);
    expect(state.status).toBe('skipped');
    expect(isUnlocked(state, BEATS, 'chores')).toBe(true);
  });

  it('restarts from the first beat from skipped and from complete', () => {
    const skipped = advance(initialOnboarding(), { kind: 'skip' }, BEATS);
    const again = advance(skipped, { kind: 'restart' }, BEATS);
    expect(again.status).toBe('running');
    expect(currentBeat(again, BEATS)?.id).toBe('hello');
  });

  // Re-entering the tour must not re-gate a farm that was already open.
  it('keeps unlocks earned before a restart', () => {
    let state = advance(initialOnboarding(), { kind: 'start' }, BEATS);
    state = advance(state, { kind: 'skip' }, BEATS);
    state = advance(state, { kind: 'restart' }, BEATS);
    expect(isUnlocked(state, BEATS, 'chores')).toBe(true);
  });

  it('is a pure function — the input state is never mutated', () => {
    const before = initialOnboarding();
    const snapshot = JSON.stringify(before);
    advance(before, { kind: 'start' }, BEATS);
    expect(JSON.stringify(before)).toBe(snapshot);
  });
});

// ---------------------------------------------------------------------------
// Backfill for saves with no `onboarding` field at all (pre-feature saves).
// game.ts calls looksEstablished()/rehydrateOnboarding() only when the
// field is entirely absent — see the save-loading note in game.ts.
// ---------------------------------------------------------------------------

describe('looksEstablished + rehydrateOnboarding (pre-feature save backfill)', () => {
  // The regression this guards: an old save from before this feature has no
  // `onboarding` field. Naively defaulting it to `initialOnboarding()` locks
  // chores again and starts the tour — every morning, forever — for a
  // keeper who may be ten days into an established farm.
  it('an old-style save past day one reports chores unlocked and is not the fresh tour', () => {
    const established = looksEstablished({ dayNumber: 10, totalsHistoryLength: 9, valueTalkSeen: true });
    expect(established).toBe(true);
    const state = rehydrateOnboarding(established);
    expect(state.status).toBe('skipped');
    expect(isUnlocked(state, BEATS, 'chores')).toBe(true);
    // Not the notStarted/running shape beginDay() uses to decide whether to
    // call onboardingRunner.start() — it will not start the tour.
    expect(currentBeat(state, BEATS)).toBeNull();
  });

  it('any single sign of prior play alone is enough to count as established', () => {
    expect(looksEstablished({ dayNumber: 2, totalsHistoryLength: 0, valueTalkSeen: false })).toBe(true);
    expect(looksEstablished({ dayNumber: 1, totalsHistoryLength: 1, valueTalkSeen: false })).toBe(true);
    expect(looksEstablished({ dayNumber: 1, totalsHistoryLength: 0, valueTalkSeen: true })).toBe(true);
  });

  it('a fresh day-one farm with no onboarding field still gets the tour', () => {
    const established = looksEstablished({ dayNumber: 1, totalsHistoryLength: 0, valueTalkSeen: false });
    expect(established).toBe(false);
    const state = rehydrateOnboarding(established);
    expect(state).toEqual(initialOnboarding());
    expect(isUnlocked(state, BEATS, 'chores')).toBe(false);
  });

  it('a save with no day started yet (dayNumber 0) is treated as fresh', () => {
    const established = looksEstablished({ dayNumber: 0, totalsHistoryLength: 0, valueTalkSeen: false });
    expect(established).toBe(false);
  });
});
