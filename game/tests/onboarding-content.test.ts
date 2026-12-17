/**
 * Onboarding content tests — the beats are well-formed, every line they name
 * exists in the catalogue, and the new strings pass the same voice lint as
 * every other player-facing string.
 */

import { describe, expect, it } from 'vitest';

import { onboardingBeats } from '@content/onboarding';
import { onboarding as onboardingStrings } from '@content/strings/en-GB/onboarding';
import { catalogue } from '@content/strings/index';
import { defaultLintConfig, lintCatalogue } from '@core/session/stringLint';
import { advance, initialOnboarding, isUnlocked } from '@core/session/onboarding';

describe('onboarding beats', () => {
  it('has unique beat ids', () => {
    const ids = onboardingBeats.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('names only string keys that exist in the catalogue', () => {
    for (const beat of onboardingBeats) {
      for (const key of beat.lines) {
        expect(catalogue[key], `missing string: ${key}`).toBeDefined();
      }
    }
  });

  it('gives every beat at least one line', () => {
    for (const beat of onboardingBeats) {
      expect(beat.lines.length, `beat ${beat.id} has no lines`).toBeGreaterThan(0);
    }
  });

  it('supplies the field each trigger kind requires', () => {
    for (const beat of onboardingBeats) {
      if (beat.trigger === 'phase') expect(beat.phase, `beat ${beat.id}`).toBeDefined();
      if (beat.trigger === 'afterBeat') expect(beat.afterBeat, `beat ${beat.id}`).toBeDefined();
      if (beat.trigger === 'arrive') expect(beat.anchor, `beat ${beat.id}`).toBeDefined();
    }
  });

  it('references only beats that exist in afterBeat', () => {
    const ids = new Set(onboardingBeats.map((b) => b.id));
    for (const beat of onboardingBeats) {
      if (beat.afterBeat) expect(ids.has(beat.afterBeat), `beat ${beat.id}`).toBe(true);
    }
  });

  // The care board must be introduced before chores are askable — this is the
  // whole point of the tour.
  it('unlocks chores only after the care board beat', () => {
    let state = advance(initialOnboarding(), { kind: 'start' }, onboardingBeats);
    for (const beat of onboardingBeats) {
      const before = isUnlocked(state, onboardingBeats, 'chores');
      state = advance(state, { kind: 'beatComplete', beatId: beat.id }, onboardingBeats);
      const after = isUnlocked(state, onboardingBeats, 'chores');
      if (!before && after) {
        expect(beat.id).toBe('care-board');
        return;
      }
    }
    throw new Error('no beat ever unlocked chores');
  });
});

describe('onboarding strings', () => {
  it('passes the voice lint', () => {
    const issues = lintCatalogue(onboardingStrings, defaultLintConfig);
    expect(issues, JSON.stringify(issues, null, 2)).toEqual([]);
  });

  it('is merged into the shipped catalogue', () => {
    for (const key of Object.keys(onboardingStrings)) {
      expect(catalogue[key]).toBeDefined();
    }
  });
});
