/**
 * Headless tests for the minigame chrome's DOM-free gating logic
 * (commit-gate.ts): the double-tap debounce that keeps an accidental
 * second press from counting as a deliberate "stands by it" repeat
 * commit, and the resolution latch that makes commit presses inert while
 * a correct commit's equation bridge is in flight.
 */

import { describe, expect, it } from 'vitest';
import { createCommitGate } from '@ui/minigames/shared/commit-gate';
import { learning } from '@tuning/index';

const DEBOUNCE = learning.manipulatives.commitDebounceMs;

describe('commit gate — double-tap debounce', () => {
  it('accepts the first press', () => {
    const gate = createCommitGate(DEBOUNCE);
    expect(gate.acceptPress(1000)).toBe(true);
  });

  it('rejects a second press inside the debounce window (motor echo)', () => {
    const gate = createCommitGate(DEBOUNCE);
    expect(gate.acceptPress(1000)).toBe(true);
    expect(gate.acceptPress(1000 + 100)).toBe(false); // ~100ms double-tap
    expect(gate.acceptPress(1000 + DEBOUNCE - 1)).toBe(false);
  });

  it('accepts a deliberate second press after the debounce window', () => {
    const gate = createCommitGate(DEBOUNCE);
    expect(gate.acceptPress(1000)).toBe(true);
    expect(gate.acceptPress(1000 + DEBOUNCE)).toBe(true);
  });

  it('a rejected echo does not extend the window (no press-storm lockout)', () => {
    const gate = createCommitGate(DEBOUNCE);
    expect(gate.acceptPress(1000)).toBe(true);
    expect(gate.acceptPress(1000 + 100)).toBe(false);
    // The window is measured from the accepted press, not the echo.
    expect(gate.acceptPress(1000 + DEBOUNCE)).toBe(true);
  });

  it('debounces repeatedly across attempts', () => {
    const gate = createCommitGate(DEBOUNCE);
    let t = 0;
    for (let i = 0; i < 5; i++) {
      expect(gate.acceptPress(t)).toBe(true);
      expect(gate.acceptPress(t + 50)).toBe(false);
      t += DEBOUNCE + 200;
    }
  });
});

describe('commit gate — resolution latch (equation bridge)', () => {
  it('rejects every press once resolution begins', () => {
    const gate = createCommitGate(DEBOUNCE);
    expect(gate.acceptPress(1000)).toBe(true);
    gate.beginResolution();
    expect(gate.resolving).toBe(true);
    expect(gate.acceptPress(1000 + DEBOUNCE + 1)).toBe(false);
    expect(gate.acceptPress(1000 + 10 * DEBOUNCE)).toBe(false);
  });

  it('never re-opens — the shell finalizes exactly once and is torn down', () => {
    const gate = createCommitGate(DEBOUNCE);
    gate.beginResolution();
    gate.beginResolution(); // idempotent
    expect(gate.resolving).toBe(true);
    expect(gate.acceptPress(999_999)).toBe(false);
  });
});
