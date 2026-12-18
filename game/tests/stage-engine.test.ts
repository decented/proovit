/**
 * StageEngine acceptance tests (digital-manipulatives brief D6–D8):
 * table-driven advance/regress thresholds, scaffold profiles per stage,
 * constants flowing from the tuning registry.
 */

import { describe, expect, it } from 'vitest';
import type { RepresentationStage } from '@core/types';
import {
  STAGE_ORDER,
  decideStage,
  independentlyCorrect,
  nextStage,
  previousStage,
  representationForStage,
  scaffoldProfileFor,
  type StageTrial,
} from '@core/curriculum/stageEngine';
import { manipulativesTuning } from '@core/scheduler/config';

function trial(over: Partial<StageTrial> = {}): StageTrial {
  return {
    stage: 'M0',
    correct: true,
    assistLevel: 0,
    workedSolutionShown: false,
    randomSearch: false,
    misconceptionCode: null,
    activeResponseMs: 2000,
    isBridgeItem: false,
    contextFamily: 'ctx-a',
    transferDistance: 'none',
    sessionId: 's1',
    ...over,
  };
}

/** A window that satisfies every advancement condition at M0. */
function passingWindow(): StageTrial[] {
  return [
    trial({ contextFamily: 'ctx-a' }),
    trial({ contextFamily: 'ctx-b' }),
    trial({ contextFamily: 'ctx-a', isBridgeItem: true }),
    trial({ contextFamily: 'ctx-b' }),
    trial({ contextFamily: 'ctx-a' }),
    trial({ contextFamily: 'ctx-b' }),
  ];
}

describe('stage ladder', () => {
  it('orders M0 → M1 → R0 → R1 → S0 → S1', () => {
    expect(STAGE_ORDER).toEqual(['M0', 'M1', 'R0', 'R1', 'S0', 'S1']);
    expect(nextStage('M0')).toBe('M1');
    expect(nextStage('S1')).toBeNull();
    expect(previousStage('M0')).toBeNull();
    expect(previousStage('S1')).toBe('S0');
  });

  it('maps stages to representations (manipulative → pictorial → diagram → symbolic)', () => {
    expect(representationForStage('M0')).toBe('animal-manipulative');
    expect(representationForStage('M1')).toBe('animal-manipulative');
    expect(representationForStage('R0')).toBe('pictorial');
    expect(representationForStage('R1')).toBe('diagram');
    expect(representationForStage('S0')).toBe('symbolic');
    expect(representationForStage('S1')).toBe('symbolic');
  });
});

describe('advancement (D7)', () => {
  it('advances when every condition holds, flagged for a delayed check', () => {
    const decision = decideStage('M0', passingWindow(), 2000);
    expect(decision).toEqual({ kind: 'advance', to: 'M1', pendingDelayedCheck: true });
  });

  it('holds with fewer than stageWindowTrials scorable trials', () => {
    expect(decideStage('M0', passingWindow().slice(0, 5), 2000)).toEqual({ kind: 'hold' });
  });

  it('holds without enough surface variants (anti skin-memorisation)', () => {
    const oneContext = passingWindow().map((t) => ({ ...t, contextFamily: 'ctx-a' }));
    expect(decideStage('M0', oneContext, 2000)).toEqual({ kind: 'hold' });
  });

  it('holds without a passed bridge item', () => {
    const noBridge = passingWindow().map((t) => ({ ...t, isBridgeItem: false }));
    expect(decideStage('M0', noBridge, 2000)).toEqual({ kind: 'hold' });
  });

  it('retains the stage for repaired answers, including a repaired bridge', () => {
    expect(independentlyCorrect(trial({ selfCorrected: true }))).toBe(false);
    for (const window of [passingWindow().map(t => ({ ...t, selfCorrected: true })),
      passingWindow().map(t => ({ ...t, selfCorrected: t.isBridgeItem }))]) {
      expect(decideStage('M0', window, 2000)).toEqual({ kind: 'hold' });
    }
  });

  it('holds when the stage median latency exceeds the child’s OWN baseline ratio', () => {
    const slow = passingWindow().map((t) => ({ ...t, activeResponseMs: 3000 }));
    expect(decideStage('M0', slow, 2000)).toEqual({ kind: 'hold' }); // 3000 > 1.25 × 2000
    // Never a population norm: with no personal baseline the check passes.
    expect(decideStage('M0', slow, null).kind).toBe('advance');
  });

  it('never advances past S1', () => {
    const atTop = passingWindow().map((t) => ({ ...t, stage: 'S1' as RepresentationStage }));
    expect(decideStage('S1', atTop, 2000)).toEqual({ kind: 'hold' });
  });

  it('worked solutions and random search never count as independent (D8)', () => {
    expect(independentlyCorrect(trial({ workedSolutionShown: true }))).toBe(false);
    expect(independentlyCorrect(trial({ randomSearch: true }))).toBe(false);
    expect(
      independentlyCorrect(
        trial({ assistLevel: manipulativesTuning.independentMaxAssistLevel + 1 }),
      ),
    ).toBe(false);
    expect(independentlyCorrect(trial())).toBe(true);
    // A window of worked-solution "successes" can never advance.
    const worked = passingWindow().map((t) => ({ ...t, workedSolutionShown: true }));
    expect(decideStage('M0', worked, 2000).kind).not.toBe('advance');
  });
});

describe('regression / support restoration (D6–D7)', () => {
  it('two errors within three trials restores the smallest supports first', () => {
    const trials = [...passingWindow(), trial({ correct: false }), trial({ correct: false })];
    const d = decideStage('M0', trials, 2000);
    expect(d.kind).toBe('restore');
    if (d.kind === 'restore') {
      expect(d.supports).toContain('overlay');
      expect(d.supports).not.toContain('stageRegression');
    }
  });

  it('the same misconception twice in one session regresses the stage', () => {
    const trials = [
      ...passingWindow(),
      trial({ correct: false, misconceptionCode: 'UNEQUAL_SHARE', sessionId: 's2' }),
      trial({ correct: true, sessionId: 's2' }),
      trial({ correct: true, sessionId: 's2' }),
      trial({ correct: false, misconceptionCode: 'UNEQUAL_SHARE', sessionId: 's2' }),
    ];
    const d = decideStage('M0', trials, 2000);
    expect(d.kind).toBe('restore');
    if (d.kind === 'restore') expect(d.supports).toContain('stageRegression');
  });

  it('strong assistance twice within four trials restores support', () => {
    const strong = manipulativesTuning.independentMaxAssistLevel + 2;
    const trials = [
      ...passingWindow(),
      trial({ assistLevel: strong }),
      trial(),
      trial({ assistLevel: strong }),
    ];
    const d = decideStage('M0', trials, 2000);
    expect(d.kind).toBe('restore');
  });

  it('a correct answer after random search restores rather than advances', () => {
    const trials = [...passingWindow(), trial({ correct: true, randomSearch: true })];
    const d = decideStage('M0', trials, 2000);
    expect(d.kind).toBe('restore');
  });

  it('familiar-context success plus repeated transfer failure restores support', () => {
    const trials = [
      trial({ correct: true, transferDistance: 'none' }),
      trial({ correct: false, transferDistance: 'near' }),
      trial({ correct: true, transferDistance: 'none' }),
      trial({ correct: false, transferDistance: 'cross-context' }),
      trial({ correct: true, transferDistance: 'none' }),
    ];
    const d = decideStage('M1', trials, 2000);
    expect(d.kind).toBe('restore');
    if (d.kind === 'restore') expect(d.supports).toContain('stageRegression');
  });

  it('an accidental single error does not regress (bidirectional but not twitchy)', () => {
    const trials = [...passingWindow(), trial({ correct: false }), trial({ correct: true })];
    const d = decideStage('M0', trials, 2000);
    expect(d.kind).not.toBe('restore');
  });
});

describe('scaffold profiles (D6)', () => {
  it('fades one dimension at a time down the ladder', () => {
    const m0 = scaffoldProfileFor('M0');
    expect(m0.ghostSlots).toBe('full');
    expect(m0.snapMode).toBe('hard');
    expect(m0.workedActionAvailable).toBe(true);
    const m1 = scaffoldProfileFor('M1');
    expect(m1.ghostSlots).toBe('boundaries'); // ghost slots fade first
    expect(m1.workedActionAvailable).toBe(false);
    const r1 = scaffoldProfileFor('R1');
    expect(r1.ghostSlots).toBe('off');
    expect(r1.overlay).toBe('off');
    const s1 = scaffoldProfileFor('S1');
    expect(s1.snapMode).toBe('free');
    expect(s1.goalPrompt).toBe('off');
  });

  it('the overlay is never continuous — on_commit or off only', () => {
    for (const stage of STAGE_ORDER) {
      expect(['on_commit', 'off']).toContain(scaffoldProfileFor(stage).overlay);
    }
  });

  it('constants flow from the tuning registry (spot-check by injection)', () => {
    // Raising the window requirement makes a previously-advancing window hold.
    const tuned = { ...manipulativesTuning, stageWindowTrials: 7 };
    expect(decideStage('M0', passingWindow(), 2000, tuned)).toEqual({ kind: 'hold' });
    // Loosening the latency ratio lets a slower window advance.
    const slow = passingWindow().map((t) => ({ ...t, activeResponseMs: 3000 }));
    const loose = { ...manipulativesTuning, latencyAdvanceRatio: 2 };
    expect(decideStage('M0', slow, 2000, loose).kind).toBe('advance');
  });
});
