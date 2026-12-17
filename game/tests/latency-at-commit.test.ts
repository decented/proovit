/**
 * N-82 (review S1): recorded answer latency stops at the child's commit.
 *
 * The play-out after a stated answer, the hold, the bridge and the payoff
 * all ran before `finalize` built the latency, so the same child actions
 * recorded different latencies with different play-out pacing, and about
 * two seconds less under reduced motion. Decision and execution now stop at
 * the commit, on the typed and the manual route alike. The time after the
 * commit is booked as excluded time, so the pace sample (decision +
 * execution + excluded) still measures the whole activity.
 *
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ActivityResult, ValidatedTaskInstance } from '@core/types';
import type { MinigameHost } from '@ui/minigames/contract';
import { countingBenchMinigame } from '@ui/minigames/views/counting-bench';
import { LatencyRecorder } from '@ui/minigames/shared/latency';
import { t } from '@content/strings/index';

const N = 20; // a long play-out: 20 pieces, one per step (the most a counted scene shows)

function task(): ValidatedTaskInstance {
  return {
    instanceId: 'count-carrots:1.0.0:1', templateId: 'count-carrots', templateVersion: '1.0.0',
    generatorBuild: 'test', seed: 1,
    intent: {
      cueItemId: 'counting.cardinality.to20#story', atomId: 'counting.cardinality.to20', familyId: 'fam.count',
      promptForm: 'story', targetRepresentation: 'pictorial', stage: 'R0', purpose: 'due', schedulerReason: 'test',
      selectionReasonCodes: [], predictedRecall: null, previousIntervalSeconds: null, contextNovelty: 'practised',
      isBridgeItem: false, isDelayedCheck: false,
    },
    locale: 'en-GB', variables: { total: N }, canonicalExpression: String(N), canonicalAnswer: N,
    acceptedEquivalents: [String(N)], representation: 'pictorial', symbolicAlongside: false, unknownSlot: 'total',
    countVisible: true, promptTextKey: undefined, promptSlots: {},
    scenarioBinding: { itemKind: 'carrot-piece', onScreenCounts: {} }, minigameId: 'numeric',
    demands: { load: 1 }, interactionDemand: 'tap', difficultyBand: 1,
    predictedDifficulty: { value: 0.3, se: 1, provisional: true }, contextFamily: 'count-carrots', contentHash: 'x',
  } as unknown as ValidatedTaskInstance;
}

function makeHost(reducedMotion: boolean): MinigameHost {
  const root = document.createElement('div');
  document.body.appendChild(root);
  const noop = () => undefined;
  return {
    root,
    audio: { speak: () => Promise.resolve(), speakText: () => Promise.resolve(), cancel: noop, attachHoldToHear: noop },
    cues: new Proxy({}, { get: () => noop }) as MinigameHost['cues'],
    t, reducedMotion, tapToPlace: false,
  } as unknown as MinigameHost;
}

/** Mount, act at fixed times, commit at 5 s, and let everything after the commit run out. */
async function play(route: 'typed' | 'manual', reducedMotion: boolean): Promise<ActivityResult> {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  const host = makeHost(reducedMotion);
  const onCommit = vi.fn<(r: ActivityResult) => void>();
  const handle = countingBenchMinigame.mount(task(), host, {
    onCommit, onErrorClassified: () => undefined, onHintRequested: () => undefined,
    onExit: () => undefined, onDecline: () => undefined,
  });
  try {
    // The prompt is read at once here (the fake voice resolves), so the clock starts at mount.
    await vi.advanceTimersByTimeAsync(1000);
    if (route === 'typed') {
      await vi.advanceTimersByTimeAsync(2000);
      const form = host.root.querySelector<HTMLFormElement>('form.mg-answer')!;
      const input = form.querySelector('input')!;
      input.value = String(N);
      input.dispatchEvent(new Event('input')); // first action at 3 s
      await vi.advanceTimersByTimeAsync(2000);
      form.requestSubmit(); // commit at 5 s
    } else {
      await vi.advanceTimersByTimeAsync(2000);
      const items = [...host.root.querySelectorAll<HTMLButtonElement>('.cb-item')];
      expect(items.length).toBe(N);
      items[0]!.click(); // first action at 3 s
      await vi.advanceTimersByTimeAsync(1000);
      for (const item of items.slice(1)) item.click();
      await vi.advanceTimersByTimeAsync(1000);
      const commit = [...host.root.querySelectorAll<HTMLButtonElement>('button')]
        .find((b) => b.textContent?.includes(t('minigame.counting.pinUp')) && !b.disabled)!;
      commit.click(); // commit at 5 s
    }
    await vi.advanceTimersByTimeAsync(40_000);
    expect(onCommit).toHaveBeenCalledTimes(1);
    return onCommit.mock.calls[0]![0];
  } finally {
    handle.destroy?.();
    host.root.remove();
    vi.useRealTimers();
  }
}

describe('latency stops at the commit (N-82)', () => {
  afterEach(() => vi.useRealTimers());

  for (const route of ['typed', 'manual'] as const) {
    it(`${route}: the same actions record the same latency, with or without reduced motion`, async () => {
      const calm = await play(route, false);
      const reduced = await play(route, true);
      for (const r of [calm, reduced]) {
        expect(r.mathematicallyCorrect).toBe(true);
        const active = r.latency.decisionMs + r.latency.executionMs;
        // Clock from mount, commit at 5 s: five seconds of the child's own time.
        expect(active).toBeGreaterThanOrEqual(4900);
        expect(active).toBeLessThanOrEqual(5100);
        expect(r.latency.submittedAt - r.latency.renderReadyAt).toBeLessThanOrEqual(5100);
      }
      expect(reduced.latency.decisionMs).toBe(calm.latency.decisionMs);
      expect(reduced.latency.executionMs).toBe(calm.latency.executionMs);
      // What came after the commit is excluded, not lost: the pace sample is the whole activity.
      expect(calm.latency.excludedMs).toBeGreaterThan(2000);
      if (route === 'typed') expect(calm.latency.excludedMs).toBeGreaterThan(reduced.latency.excludedMs);
    });
  }
});

describe('the recorder freezes at the commit', () => {
  it('a hidden or paused span after the commit is excluded once and changes nothing else', () => {
    let clock = 0;
    const rec = new LatencyRecorder(() => clock, 'tap');
    rec.markRenderReady();
    clock = 1000; rec.markFirstAction();
    clock = 1500; rec.onHidden(); clock = 1700; rec.onVisible(); // 200 ms hidden before the commit
    clock = 3000; rec.markCommitted();
    clock = 4000; rec.onHidden(); clock = 6000; rec.onVisible(); // hidden during the play-out
    clock = 6500; rec.pause(); clock = 7000; rec.resume();
    clock = 9000;
    const l = rec.build();
    expect(l.decisionMs).toBe(1000);
    expect(l.executionMs).toBe(1800);
    expect(l.submittedAt).toBe(3000);
    // 200 ms before the commit, then the whole 6 s after it, counted once.
    expect(l.excludedMs).toBe(6200);
    expect(l.decisionMs + l.executionMs + l.excludedMs).toBe(9000);
    // Only what happened before the commit can mark the answer interrupted.
    expect(l.backgroundMs).toBe(200);
    expect(l.interrupted).toBe(true);
    const clean = new LatencyRecorder(() => clock, 'tap');
    clock = 0; clean.markRenderReady(); clock = 500; clean.markFirstAction(); clock = 900; clean.markCommitted();
    clock = 2000; clean.onHidden(); clock = 3000; clean.onVisible();
    expect(clean.build()).toMatchObject({ decisionMs: 500, executionMs: 400, excludedMs: 2100, interrupted: false, backgroundMs: 0 });
  });
});
