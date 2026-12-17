/**
 * The answer-leakage guard.
 *
 * A crate moulded with exactly three scoop-shaped depressions tells the child
 * the group size before they have reasoned about it — the 3D equivalent of the
 * old `appendGhostSlots` ghost slots. Every capacity cue on the stage must pass
 * through `affordancesFor`, and every new affordance must be checked here
 * before it ships.
 */

import { describe, expect, it } from 'vitest';
import { affordancesFor } from '@world/stage/affordances';
import type { ScaffoldProfile } from '@core/types';

const base: ScaffoldProfile = {
  ghostSlots: 'full',
  snapMode: 'hard',
  overlay: 'on_commit',
  progressiveAffordance: false,
  goalPrompt: 'text_audio',
  workedActionAvailable: true,
};

describe('scaffold to stage affordances', () => {
  it('shows capacity slots at full scaffolding', () => {
    const a = affordancesFor(base);
    expect(a.capacityCue).toBe('slots');
    expect(a.showFillCount).toBe(true);
  });

  it('shows the container but not the capacity at boundaries', () => {
    const a = affordancesFor({ ...base, ghostSlots: 'boundaries' });
    expect(a.capacityCue).toBe('walls');
    expect(a.showFillCount).toBe(false);
  });

  it('leaks nothing when scaffolding is off', () => {
    const a = affordancesFor({ ...base, ghostSlots: 'off' });
    expect(a.capacityCue).toBe('none');
    expect(a.showFillCount).toBe(false);
  });

  it('only ever reveals the capacity at the fullest scaffold level', () => {
    // Exhaustive over ghostSlots, so a new level cannot be added without
    // deciding what it leaks.
    const levels: ScaffoldProfile['ghostSlots'][] = ['full', 'boundaries', 'off'];
    const leaking = levels.filter((ghostSlots) => {
      const a = affordancesFor({ ...base, ghostSlots });
      return a.capacityCue === 'slots' || a.showFillCount;
    });
    expect(leaking).toEqual(['full']);
  });

  it('carries the snap mode through unchanged', () => {
    expect(affordancesFor({ ...base, snapMode: 'hard' }).snap).toBe('hard');
    expect(affordancesFor({ ...base, snapMode: 'soft' }).snap).toBe('soft');
    expect(affordancesFor({ ...base, snapMode: 'free' }).snap).toBe('free');
  });

  it('ignores scaffold fields that say nothing about capacity', () => {
    const a = affordancesFor({ ...base, ghostSlots: 'off', goalPrompt: 'off', overlay: 'off' });
    expect(a.capacityCue).toBe('none');
  });
});
