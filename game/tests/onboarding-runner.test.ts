/**
 * Runner tests — the loop between the beat machine, the world and the bubble,
 * with both driven by fakes. No DOM, no Three.js.
 */

import { describe, expect, it, vi } from 'vitest';

import { createOnboardingRunner } from '@app/onboardingRunner';
import type { Beat } from '@core/session/onboarding';
import { initialOnboarding } from '@core/session/onboarding';
import { onboardingBeats } from '@content/onboarding';

const BEATS: readonly Beat[] = [
  { id: 'hello', lines: ['onboarding.hello.line1'], trigger: 'immediate' },
  { id: 'care-board', anchor: 'barn', lines: ['onboarding.careBoard.line1'], trigger: 'arrive', unlocks: 'chores' },
];

function harness() {
  const shown: string[][] = [];
  let done: (() => void) | null = null;
  const world = {
    setGuideVisible: vi.fn(),
    guideLeadTo: vi.fn().mockResolvedValue(true),
    guideGoHome: vi.fn().mockResolvedValue(true),
    guideFaceKeeper: vi.fn(),
  };
  const bubble = {
    show: (lines: readonly string[], opts: { onDone: () => void }) => {
      shown.push([...lines]);
      done = opts.onDone;
    },
    hide: vi.fn(),
    setAnchor: vi.fn(),
  };
  let state = initialOnboarding();
  let proximity: string | null = null;
  const runner = createOnboardingRunner({
    beats: BEATS,
    world: world as never,
    bubble: bubble as never,
    getState: () => state,
    setState: (next) => {
      state = next;
    },
    getProximity: () => proximity as never,
  });
  // In real use the bubble's onSkip calls runner.skip(); here the tests call
  // runner.skip() directly, and finishBeat() stands in for pressing "Go on"
  // through the final line of a beat.
  return {
    runner,
    world,
    bubble,
    shown,
    finishBeat: () => done?.(),
    state: () => state,
    setProximity: (target: string | null) => {
      proximity = target;
    },
  };
}

describe('onboarding runner', () => {
  it('shows the first beat on start', () => {
    const h = harness();
    h.runner.start();
    expect(h.shown[0]).toEqual(['onboarding.hello.line1']);
  });

  it('makes the guide visible on start', () => {
    const h = harness();
    h.runner.start();
    expect(h.world.setGuideVisible).toHaveBeenCalledWith(true);
  });

  it('leads to the next beat anchor once the previous beat is read', async () => {
    const h = harness();
    h.runner.start();
    h.finishBeat();
    await Promise.resolve();
    expect(h.world.guideLeadTo).toHaveBeenCalledWith('barn');
  });

  it('does not show an arrive beat until the keeper arrives', async () => {
    const h = harness();
    h.runner.start();
    h.finishBeat();
    await Promise.resolve();
    expect(h.shown.length).toBe(1);
    h.runner.onArrive('barn');
    expect(h.shown.length).toBe(2);
  });

  // Round-3 finding: onProximity is edge-triggered — if the child reaches
  // the anchor before Pip's own walk resolves, that edge already fired
  // while the runner wasn't ready to act on it, and no later onArrive call
  // would ever come. The runner must check getProximity() itself once the
  // walk resolves, rather than dead-ending on an event that already happened.
  it('presents the beat when the walk resolves, if the child is already at the anchor', async () => {
    const h = harness();
    h.setProximity('barn'); // child reached the barn before Pip did
    h.runner.start();
    h.finishBeat(); // hello done -> leads to the barn
    await Promise.resolve();
    expect(h.shown.length).toBe(2); // presented without a further onArrive call
  });

  it('does not auto-present an interact beat just because the child is at the anchor', async () => {
    const interactBeats: readonly Beat[] = [
      { id: 'hello', lines: ['onboarding.hello.line1'], trigger: 'immediate' },
      {
        id: 'care-board',
        anchor: 'barn',
        lines: ['onboarding.careBoard.line1'],
        trigger: 'interact',
        unlocks: 'chores',
      },
    ];
    const shown: string[][] = [];
    let done: (() => void) | null = null;
    const world = {
      setGuideVisible: vi.fn(),
      guideLeadTo: vi.fn().mockResolvedValue(true),
      guideGoHome: vi.fn().mockResolvedValue(true),
      guideFaceKeeper: vi.fn(),
    };
    const bubble = {
      show: (lines: readonly string[], opts: { onDone: () => void }) => {
        shown.push([...lines]);
        done = opts.onDone;
      },
      hide: vi.fn(),
      setAnchor: vi.fn(),
    };
    let state = initialOnboarding();
    const runner = createOnboardingRunner({
      beats: interactBeats,
      world: world as never,
      bubble: bubble as never,
      getState: () => state,
      setState: (next) => {
        state = next;
      },
      getProximity: () => 'barn' as never, // already there
    });
    const finishBeat = () => done?.();
    runner.start();
    finishBeat(); // hello done -> leads to the barn
    await Promise.resolve();
    expect(shown.length).toBe(1); // still waiting for a real interact
    runner.onInteract('barn');
    expect(shown.length).toBe(2);
  });

  // The headline fix: chores are not askable before the board is introduced.
  it('reports chores locked until the care-board beat is read', async () => {
    const h = harness();
    h.runner.start();
    expect(h.runner.choresUnlocked()).toBe(false);
    h.finishBeat();
    await Promise.resolve();
    h.runner.onArrive('barn');
    h.finishBeat();
    expect(h.runner.choresUnlocked()).toBe(true);
  });

  it('unlocks everything and sends the guide home when skipped', () => {
    const h = harness();
    h.runner.start();
    h.runner.skip();
    expect(h.runner.choresUnlocked()).toBe(true);
    expect(h.world.guideGoHome).toHaveBeenCalled();
    expect(h.bubble.hide).toHaveBeenCalled();
  });

  it('restarts from the first beat without re-locking chores', () => {
    const h = harness();
    h.runner.start();
    h.runner.skip();
    h.runner.restart();
    expect(h.shown.at(-1)).toEqual(['onboarding.hello.line1']);
    expect(h.runner.choresUnlocked()).toBe(true);
  });

  it('isRunning is true only while a beat is actually current', () => {
    const h = harness();
    expect(h.runner.isRunning()).toBe(false); // not started
    h.runner.start();
    expect(h.runner.isRunning()).toBe(true);
    h.runner.skip();
    expect(h.runner.isRunning()).toBe(false); // skipped, not running
  });
});

// ---------------------------------------------------------------------------
// Wired against the REAL content (onboardingBeats), not the two-beat
// fixture above — pins two review findings directly against the shipped
// beat sequence rather than a simplified stand-in.
// ---------------------------------------------------------------------------

function realHarness() {
  const shown: { lines: readonly string[]; nextKey?: string; skipKey?: string }[] = [];
  let done: (() => void) | null = null;
  const world = {
    setGuideVisible: vi.fn(),
    guideLeadTo: vi.fn().mockResolvedValue(true),
    guideGoHome: vi.fn().mockResolvedValue(true),
    guideFaceKeeper: vi.fn(),
  };
  const bubble = {
    show: (
      lines: readonly string[],
      opts: { onDone: () => void; nextKey?: string; skipKey?: string },
    ) => {
      shown.push({ lines: [...lines], nextKey: opts.nextKey, skipKey: opts.skipKey });
      done = opts.onDone;
    },
    hide: vi.fn(),
    setAnchor: vi.fn(),
  };
  let state = initialOnboarding();
  let proximity: string | null = null;
  const runner = createOnboardingRunner({
    beats: onboardingBeats,
    world: world as never,
    bubble: bubble as never,
    getState: () => state,
    setState: (next) => {
      state = next;
    },
    getProximity: () => proximity as never,
  });
  return {
    runner,
    world,
    bubble,
    shown,
    finishBeat: () => done?.(),
    state: () => state,
    setProximity: (target: string | null) => {
      proximity = target;
    },
  };
}

describe('onboarding runner — against the real content', () => {
  // Spec §4.5: beat 1 is a real choice, not the generic controls.
  it('presents beat 1 with the showMeRound/lookMyself choice labels', () => {
    const h = realHarness();
    h.runner.start();
    expect(h.shown[0]?.nextKey).toBe('onboarding.action.showMeRound');
    expect(h.shown[0]?.skipKey).toBe('onboarding.action.lookMyself');
  });

  it('every beat after the first keeps the generic Go on / I can manage labels', async () => {
    const h = realHarness();
    h.runner.start();
    h.finishBeat(); // hello done -> leads to the goat pen
    await Promise.resolve();
    h.runner.onArrive('habitat:goat-pen');
    expect(h.shown[1]?.nextKey).toBeUndefined();
    expect(h.shown[1]?.skipKey).toBeUndefined();
  });

  // The browser-verification repro this pins: with
  // the real beat sequence, at beatIndex 2 ('care-board', unread,
  // seenBeats ['hello','animals']) chores must still read locked — this is
  // exactly the state game.ts's barn-tap gate checks before opening the
  // care board directly.
  it('reports chores locked with the real content until care-board is read', async () => {
    const h = realHarness();
    h.runner.start();
    h.finishBeat(); // hello -> animals
    await Promise.resolve();
    h.runner.onArrive('habitat:goat-pen'); // animals beat shown
    h.finishBeat(); // animals -> care-board
    await Promise.resolve();
    expect(h.state().beatIndex).toBe(2);
    expect(h.state().seenBeats).toEqual(['hello', 'animals']);
    expect(h.runner.choresUnlocked()).toBe(false);
  });
});
