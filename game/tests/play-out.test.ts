/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { feel } from '@tuning/index';
import { playOutDelayMs, playOutDelays } from '@ui/minigames/shared/play-out';
import { attachCommitFlow } from '@ui/minigames/shared/commit-flow';
import type { MinigameShell } from '@ui/minigames/shared/overlay-shell';
import type { MinigameHost } from '@ui/minigames/contract';
import { sharingPlayOut } from '@ui/minigames/views/sharing-room';
import { tripsPlayOut } from '@ui/minigames/views/muck-clearing';

const pace = feel.minigamesExt.playOut;

describe('the play-out pace', () => {
  it('starts calm, never speeds up then slows, and stops at the floor', () => {
    const d = playOutDelays(144);
    expect(d[0]).toBe(pace.startMs);
    for (let i = 1; i < d.length; i++) expect(d[i]!).toBeLessThanOrEqual(d[i - 1]!);
    expect(Math.min(...d)).toBe(pace.floorMs);
    for (const ms of d) expect(ms).toBeGreaterThanOrEqual(pace.floorMs);
    expect(playOutDelayMs(10_000)).toBe(pace.floorMs);
  });

  it('eases smoothly: no step shrinks by more than the ease allows', () => {
    const d = playOutDelays(60);
    for (let i = 1; i < d.length; i++) {
      expect(d[i]!).toBeGreaterThanOrEqual(Math.floor(d[i - 1]! * pace.ease) - 1);
    }
  });

  it('a long fill of 144 still finishes in under 7 seconds', () => {
    const total = playOutDelays(144).reduce((a, b) => a + b, 0);
    expect(total).toBeLessThan(7000);
    // ...and a short one is not rushed: the first five steps take over a second.
    expect(playOutDelays(6).reduce((a, b) => a + b, 0)).toBeGreaterThan(1000);
  });

  it('a counted beat stays steady, and reduced motion keeps the floor', () => {
    expect(new Set(playOutDelays(12, { steadyMs: 900 }))).toEqual(new Set([900]));
    expect(new Set(playOutDelays(12, { reduced: true }))).toEqual(new Set([pace.floorMs]));
  });
});

/** The smallest shell the commit flow needs for a stated answer. */
function fakeShell(): MinigameShell & { finalized: number } {
  const s = {
    active: true,
    misses: 0,
    stage: 'S2',
    expectedAnswer: 7,
    finalized: 0,
    bridgeLayer: document.createElement('div'),
    scene: document.createElement('div'),
    direct: null as null | ((v: number) => void),
    recordAttempt: () => undefined,
    recordError: () => undefined,
    beginCommitResolution: () => undefined,
    showAnswerFeedback: () => undefined,
    showRetryStep: () => undefined,
    finalize: () => { s.finalized++; },
    onCommit: () => undefined,
    onDirectAnswer: (fn: (v: number) => void) => { s.direct = fn; },
  };
  return s as unknown as MinigameShell & { finalized: number };
}

describe('the stated-answer play-out', () => {
  afterEach(() => vi.useRealTimers());

  async function run(pieces: number, opts: { reduced?: boolean; steadyMs?: number } = {}) {
    vi.useFakeTimers();
    const shell = fakeShell();
    const times: number[] = [];
    const start = Date.now();
    attachCommitFlow({
      shell,
      host: { reducedMotion: !!opts.reduced } as MinigameHost,
      stepIntervalMs: opts.steadyMs,
      *complete() {
        for (let i = 0; i < pieces; i++) {
          times.push(Date.now() - start);
          yield;
        }
      },
      classify: () => ({ commitable: true, correct: true, errorCodes: [], producedValue: 7, snapshot: {} }),
      onIncorrectFirst: () => undefined,
      bridge: () => null,
    });
    (shell as unknown as { direct: (v: number) => void }).direct(7);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(shell.finalized).toBe(1);
    return times;
  }

  it('places exactly one piece per step, each after its own eased pause', async () => {
    const times = await run(40);
    expect(times).toHaveLength(40);
    const gaps = times.slice(1).map((t, i) => t - times[i]!);
    expect(gaps).toEqual(playOutDelays(40));
    // No two pieces ever land together.
    expect(new Set(times).size).toBe(times.length);
  });

  it('a counted beat keeps its own steady interval', async () => {
    const times = await run(6, { steadyMs: 900 });
    expect(times.slice(1).map((t, i) => t - times[i]!)).toEqual([900, 900, 900, 900, 900]);
  });

  it('reduced motion still goes one piece at a time, at the floor', async () => {
    const times = await run(20, { reduced: true });
    expect(times.slice(1).map((t, i) => t - times[i]!)).toEqual(playOutDelays(20, { reduced: true }));
  });
});

describe('the sharing play-out fills bowl by bowl', () => {
  it('finishes each bowl before starting the next, leaving leftovers in the pool', () => {
    const order = sharingPlayOut(3, 2);
    expect(order.map((o) => o.target)).toEqual([0, 0, 1, 1, 2, 2]);
    expect(order.map((o) => o.piece)).toEqual([0, 1, 2, 3, 4, 5]);
    // 7 shared between 3 is 2 each with 1 over: only six are placed.
    expect(sharingPlayOut(3, 2)).toHaveLength(6);
  });
});

describe('the barrow trips play-out', () => {
  it('counts the trips up one at a time from what is already set, never from a blank beat', () => {
    expect(tripsPlayOut(0, 4)).toEqual([1, 2, 3, 4]);
    expect(tripsPlayOut(2, 4)).toEqual([3, 4]);
    expect(tripsPlayOut(4, 4)).toEqual([]);
    expect(tripsPlayOut(7, 4)).toEqual([1, 2, 3, 4]);
  });
});
