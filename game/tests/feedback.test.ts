/**
 * Diagnosis engine + feedback planner acceptance tests (misconceptions brief).
 * Headless; fixture tasks and results only.
 */

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import type {
  ActivityResult,
  AtomLearnerState,
  LearnerState,
  MisconceptionRule,
  Representation,
  TaskInstance,
  ValidatedTaskInstance,
} from '@core/types';
import { learning } from '@tuning/index';
import {
  COUNTEREXAMPLE_PREFIX,
  buildEnv,
  createDiagnosisEngine,
  evaluateCondition,
} from '@core/feedback/diagnosis';
import { createFeedbackPlanner } from '@core/feedback/planner';
import { misconceptionRules } from '@content/misconceptions';
import { feedbackStrings } from '@content/strings/en-GB/feedback';

const F = learning.feedback;

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function makeInstance(o: Partial<TaskInstance> = {}): ValidatedTaskInstance {
  const base: TaskInstance = {
    instanceId: 'tpl-share:1:42',
    templateId: 'tpl-share',
    templateVersion: '1',
    generatorBuild: 'test',
    seed: 42,
    intent: {
      cueItemId: 'div.share.12by3#story',
      atomId: 'div.share.12by3',
      familyId: 'fam.div.12x3x4',
      promptForm: 'story',
      targetRepresentation: 'animal-manipulative',
      stage: 'M1',
      purpose: 'choreRequired',
      schedulerReason: 'fixture',
      selectionReasonCodes: [],
      predictedRecall: null,
      previousIntervalSeconds: null,
      contextNovelty: 'practised',
      isBridgeItem: false,
      isDelayedCheck: false,
    },
    locale: 'en-GB',
    variables: { total: 12, groupCount: 3, amountEach: 4 },
    canonicalExpression: '12 / 3',
    canonicalAnswer: 4,
    acceptedEquivalents: [],
    representation: 'animal-manipulative',
    symbolicAlongside: false,
    unknownSlot: 'amountEach',
    promptTextKey: 'minigames.equal-sharing.prompt',
    promptSlots: {},
    scenarioBinding: { onScreenCounts: { 'carrot-piece': 12 } },
    minigameId: 'equal-sharing',
    divisionSemantics: 'sharing',
    demands: { motor: 2 },
    interactionDemand: 'drag',
    difficultyBand: 1,
    predictedDifficulty: { value: 0.5, se: 1, provisional: true },
    contextFamily: 'rabbit-run-feeding',
    contentHash: 'hash',
    countVisible: false,
  };
  return { ...base, ...o, intent: { ...base.intent, ...(o.intent ?? {}) } } as ValidatedTaskInstance;
}

function makeResult(o: Partial<ActivityResult> = {}): ActivityResult {
  return {
    taskInstanceId: 'tpl-share:1:42',
    minigameId: 'equal-sharing',
    firstResponse: 3,
    finalResponse: 3,
    mathematicallyCorrect: false,
    selfCorrected: false,
    independentlyCorrect: false,
    assistLevel: 0,
    hints: [],
    errorCodes: [],
    misconceptionCode: null,
    repaired: false,
    workedSolutionShown: false,
    randomSearch: false,
    representationRevealCount: 0,
    latency: {
      decisionMs: 4000,
      executionMs: 3000,
      excludedMs: 0,
      interactionDemand: 'drag',
      renderReadyAt: 0,
      firstActionAt: 4000,
      submittedAt: 7000,
      interrupted: false,
      backgroundMs: 0,
    },
    misdropCount: 0,
    undoCount: 0,
    instructionReplays: 0,
    dragCancellations: 0,
    nearMissCount: 0,
    inputModesUsed: ['drag'],
    strategyObservations: [],
    usedManipulative: true,
    stateSnapshots: [],
    completionState: 'completed',
    ...o,
  };
}

/** makeInstance() with just its intent.atomId swapped — for the strategy-key
 *  tests, where only the atom under test matters. */
function makeInstanceWithAtomId(atomId: string): ValidatedTaskInstance {
  const base = makeInstance();
  return makeInstance({ intent: { ...base.intent, atomId } });
}

function emptyLearner(): LearnerState {
  return {
    schemaVersion: 1,
    profileId: 'p1',
    atoms: {},
    strategies: {},
    access: {},
    latencyBaselines: {},
    discoveryComplete: false,
  };
}

function learnerWithAtom(atom: Partial<AtomLearnerState>): LearnerState {
  return {
    ...emptyLearner(),
    atoms: {
      'div.share.12by3': {
        channels: {},
        support: { minimumHelpfulHint: null, independentSuccesses: 0, scaffoldedSuccesses: 0 },
        misconceptions: {},
        stage: 'M1',
        recentContextFamilies: [],
        ...atom,
      },
    },
  };
}

const engine = createDiagnosisEngine({ rules: misconceptionRules });
const planner = createFeedbackPlanner({ rules: misconceptionRules });

// ---------------------------------------------------------------------------
// Safe expression evaluator
// ---------------------------------------------------------------------------

describe('safe expression evaluator', () => {
  it('evaluates arithmetic, comparison and boolean composition', () => {
    expect(evaluateCondition('answer == groupCount + 1', { answer: 4, groupCount: 3 })).toBe(true);
    expect(evaluateCondition('a * b >= 10 && a < b', { a: 2, b: 6 })).toBe(true);
    expect(evaluateCondition("unknownSlot == 'total'", { unknownSlot: 'total' })).toBe(true);
    expect(evaluateCondition("unknownSlot == 'total'", { unknownSlot: 'amountEach' })).toBe(false);
    expect(evaluateCondition('(a + b) % 2 == 1', { a: 3, b: 4 })).toBe(true);
  });

  it('never matches on unbound variables or malformed input', () => {
    expect(evaluateCondition('mystery == 3', { answer: 3 })).toBe(false);
    expect(evaluateCondition('answer ==', { answer: 3 })).toBe(false);
    expect(evaluateCondition('(((', {})).toBe(false);
  });

  it('uses no eval or Function constructor', () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const src = readFileSync(join(here, '..', 'src/core/feedback/diagnosis.ts'), 'utf8');
    expect(/\beval\s*\(/.test(src)).toBe(false);
    expect(/new\s+Function/.test(src)).toBe(false);
  });

  it('builds error-code and strategy counts into the environment', () => {
    const env = buildEnv(
      makeResult({ errorCodes: ['UNEQUAL_SHARE', 'UNEQUAL_SHARE'], strategyObservations: ['cyclic-dealing'] }),
      makeInstance(),
    );
    expect(env.errUnequalShare).toBe(2);
    expect(env.stratCyclicDealing).toBe(1);
    expect(env.expected).toBe(4);
    expect(env.semantics).toBe('sharing');
  });

  it('distinguishes a first attempt with no single value from a genuine zero', () => {
    const repair = { firstResponse: null, finalResponse: 4, selfCorrected: true };
    const env = buildEnv(makeResult(repair), makeInstance());
    expect(env).not.toHaveProperty('first');
    expect(env.answer).toBe(4);
    expect(buildEnv(makeResult({ ...repair, firstResponse: 0 }), makeInstance()).first).toBe(0);
    expect(buildEnv(makeResult({ finalResponse: null }), makeInstance())).not.toHaveProperty('answer');
  });
});

// ---------------------------------------------------------------------------
// Restraint: probe before intervene
// ---------------------------------------------------------------------------

describe('probe-before-intervene', () => {
  // finalResponse 3 == groupCount on an amountEach unknown: matches
  // group_count_size_reversal exactly.
  const reversalResult = makeResult({ finalResponse: 3, firstResponse: 3 });

  it('one matching error never intervenes and caps the posterior', () => {
    const dx = engine.diagnose(reversalResult, makeInstance(), emptyLearner());
    expect(dx.recommendation).not.toBe('intervene');
    expect(dx.recommendation).not.toBe('probe');
    expect(dx.posterior.misconception ?? 0).toBeLessThan(F.misconceptionProbableThreshold);
    expect(dx.matchedErrorRules).toContain('group_count_size_reversal');
  });

  it('the second matching error requests a probe, not remediation', () => {
    const learner = learnerWithAtom({
      misconceptions: { group_count_size_reversal: { evidence: 1, lastSeenDay: 1 } },
    });
    const dx = engine.diagnose(reversalResult, makeInstance(), learner);
    expect(dx.recommendation).toBe('probe');
    expect(dx.probeRequest?.ruleId).toBe('group_count_size_reversal');
    expect(dx.probeRequest?.taskFamilies.length).toBeGreaterThan(0);
  });

  it('intervention needs accumulated varied evidence AND a high posterior', () => {
    const learner = learnerWithAtom({
      misconceptions: { group_count_size_reversal: { evidence: 3, lastSeenDay: 1 } },
      recentContextFamilies: ['goat-pen-feeding', 'rabbit-run-feeding'],
    });
    const dx = engine.diagnose(reversalResult, makeInstance(), learner);
    expect(dx.recommendation).toBe('intervene');
    expect(dx.topMisconceptionId).toBe('group_count_size_reversal');
    expect(dx.interventionId).toBe('int-array-transpose');
    expect(dx.posterior.misconception ?? 0).toBeGreaterThanOrEqual(F.misconceptionProbableThreshold);
  });

  it('diagnosis never writes learner state (layering D3)', () => {
    const learner = learnerWithAtom({
      misconceptions: { group_count_size_reversal: { evidence: 3, lastSeenDay: 1 } },
    });
    const before = JSON.stringify(learner);
    engine.diagnose(reversalResult, makeInstance(), learner);
    expect(JSON.stringify(learner)).toBe(before);
  });
});

// ---------------------------------------------------------------------------
// Counterexamples, slips, guesses, interface
// ---------------------------------------------------------------------------

describe('competing explanations', () => {
  it('a correct discriminating response marks the counterexample for reduction', () => {
    const dx = engine.diagnose(
      makeResult({ mathematicallyCorrect: true, finalResponse: 4 }),
      makeInstance(),
      emptyLearner(),
    );
    expect(dx.recommendation).toBe('proceed');
    expect(dx.matchedErrorRules).toContain(
      `${COUNTEREXAMPLE_PREFIX}group_count_size_reversal`,
    );
  });

  it('high prior mastery + self-correction reads as a slip: light retry only', () => {
    const learner = learnerWithAtom({
      channels: {
        conceptInteractive: { alpha: 17, beta: 1, lastObservedDay: 1, effectiveEvidence: 16 },
      },
    });
    const dx = engine.diagnose(
      makeResult({ finalResponse: 5, selfCorrected: true }),
      makeInstance(),
      learner,
    );
    expect(dx.recommendation).toBe('lightRetry');
    const plan = planner.plan(
      makeResult({ finalResponse: 5, selfCorrected: true }),
      dx,
      'learning',
      makeInstance(),
    );
    expect(plan.ladderStage).toBe(0);
    expect(plan.stringKeys).toEqual(['feedback.slip.restore']);
    expect(plan.followUps).toHaveLength(0);
  });

  it('motor evidence reads as interface difficulty: reduce friction, never maths', () => {
    const dx = engine.diagnose(
      makeResult({ finalResponse: 5, misdropCount: 3, errorCodes: ['MOTOR_MISDROP'] }),
      makeInstance(),
      emptyLearner(),
    );
    expect(dx.recommendation).toBe('reduceFriction');
    const plan = planner.plan(makeResult({ finalResponse: 5 }), dx, 'learning', makeInstance());
    expect(plan.stringKeys).toContain('feedback.friction.another-way');
  });

  it('rapid + random search reads as guessing; one fast error alone never does', () => {
    const rapid = makeResult({
      finalResponse: 9,
      randomSearch: true,
      latency: { ...makeResult().latency, decisionMs: 400 },
    });
    expect(engine.diagnose(rapid, makeInstance(), emptyLearner()).recommendation).toBe(
      'reduceFriction',
    );
    const singleFast = makeResult({
      finalResponse: 9,
      latency: { ...makeResult().latency, decisionMs: 400 },
    });
    const dx = engine.diagnose(singleFast, makeInstance(), emptyLearner());
    expect(dx.recommendation).not.toBe('reduceFriction');
  });

  it('interrupted attempts discard evidence', () => {
    const dx = engine.diagnose(
      makeResult({ completionState: 'interrupted' }),
      makeInstance(),
      emptyLearner(),
    );
    expect(dx.recommendation).toBe('discardEvidence');
  });
});

// ---------------------------------------------------------------------------
// Tier routing (acceptance check 6: tiered consequences differ by mastery tier)
// ---------------------------------------------------------------------------

describe('tier routing', () => {
  const settlementInstance = makeInstance({
    intent: {
      cueItemId: 'money.total.grouped#settlement',
      atomId: 'money.total.grouped',
      familyId: 'fam.money.total',
      promptForm: 'settlement',
      targetRepresentation: 'neutral-manipulative',
      stage: 'R1',
      purpose: 'settlement',
      schedulerReason: 'fixture',
      selectionReasonCodes: [],
      predictedRecall: null,
      previousIntervalSeconds: null,
      contextNovelty: 'practised',
      isBridgeItem: false,
      isDelayedCheck: false,
    },
    minigameId: 'settlement',
    unknownSlot: 'total',
    variables: {},
    canonicalAnswer: 1240,
    representation: 'neutral-manipulative' as Representation,
  });
  const wrongTotal = makeResult({ finalResponse: 1230, firstResponse: 1230 });
  const dx = engine.diagnose(wrongTotal, settlementInstance, emptyLearner());

  it('the same wrong settlement total produces three distinct plans by tier', () => {
    const learningPlan = planner.plan(wrongTotal, dx, 'learning', settlementInstance);
    const consolidatingPlan = planner.plan(wrongTotal, dx, 'consolidating', settlementInstance);
    const fluentPlan = planner.plan(wrongTotal, dx, 'fluent', settlementInstance);

    expect(learningPlan.timing).toBe('immediate');
    expect(learningPlan.ladderStage).toBeGreaterThanOrEqual(1);
    expect(learningPlan.consequence).toBeUndefined();

    expect(consolidatingPlan.timing).toBe('deferredWorldNudge');
    expect(consolidatingPlan.consequence?.kind).toBe('callback');
    expect(consolidatingPlan.consequence?.afterActivities).toBe(
      F.consolidatingNudgeAfterActivities,
    );

    expect(fluentPlan.timing).toBe('standsUntilNoticed');
    expect(fluentPlan.consequence?.kind).toBe('walletDiscrepancy');
    expect(fluentPlan.consequence?.walletDeltaMinor).toBe(1230 - 1240);
    expect(fluentPlan.stringKeys).toContain('feedback.settle.surface');

    const timings = new Set([learningPlan.timing, consolidatingPlan.timing, fluentPlan.timing]);
    expect(timings.size).toBe(3);
  });

  it('wholesaler fluent errors stand as a surplus stack, not a wallet hole', () => {
    const wholesaler = makeInstance({
      intent: { ...settlementInstance.intent, purpose: 'wholesaler' },
      minigameId: 'wholesaler',
    });
    const plan = planner.plan(wrongTotal, dx, 'fluent', wholesaler);
    expect(plan.consequence?.kind).toBe('surplusStack');
    expect(plan.stringKeys).toContain('feedback.discover.hay-stacking');
  });
});

// ---------------------------------------------------------------------------
// Ladder behaviour
// ---------------------------------------------------------------------------

describe('feedback ladder', () => {
  const dxNotYet = engine.diagnose(makeResult({ finalResponse: 5 }), makeInstance(), emptyLearner());

  it('escalates one stage past the highest support already used, capped at 6', () => {
    const fresh = planner.plan(makeResult({ finalResponse: 5 }), dxNotYet, 'learning', makeInstance());
    expect(fresh.ladderStage).toBe(1);
    const afterStage2 = planner.plan(
      makeResult({
        finalResponse: 5,
        assistLevel: 2,
        hints: [{ stage: 2, atMs: 100, requested: false, kind: 'attentionCue' }],
      }),
      dxNotYet,
      'learning',
      makeInstance(),
    );
    expect(afterStage2.ladderStage).toBe(3);
    const afterStage6 = planner.plan(
      makeResult({ finalResponse: 5, assistLevel: 6 }),
      dxNotYet,
      'learning',
      makeInstance(),
    );
    expect(afterStage6.ladderStage).toBe(6);
  });

  it('wheel-spin exits via representation change, never just new numbers', () => {
    const spinning = makeResult({
      finalResponse: 5,
      errorCodes: ['UNEQUAL_SHARE', 'UNEQUAL_SHARE', 'GROUP_SIZE_WRONG'],
    });
    const plan = planner.plan(spinning, dxNotYet, 'learning', makeInstance());
    expect(plan.followUps.some((f) => f.kind === 'representationChange')).toBe(true);
    expect(plan.ladderStage).toBeGreaterThanOrEqual(5);
  });

  it('an accepted correction schedules the full post-correction sequence', () => {
    const plan = planner.plan(
      makeResult({ mathematicallyCorrect: true, finalResponse: 4, repaired: true }),
      { posterior: {}, recommendation: 'proceed', matchedErrorRules: [], topMisconceptionId: 'unequal_groups_unmonitored' },
      'learning',
      makeInstance(),
    );
    expect(plan.followUps.map((f) => f.kind)).toEqual([
      'guidedReconstruction',
      'independentContrast',
      'nextSessionVaried',
      'representationChange',
      'mixedTempting',
      'delayedTransfer',
    ]);
    expect(plan.followUps.every((f) => f.misconceptionId === 'unequal_groups_unmonitored')).toBe(
      true,
    );
  });

  it('misconception interventions name the thinking via the rule string family', () => {
    const learner = learnerWithAtom({
      misconceptions: { group_count_size_reversal: { evidence: 3, lastSeenDay: 1 } },
      recentContextFamilies: ['goat-pen-feeding', 'rabbit-run-feeding'],
    });
    const result = makeResult({ finalResponse: 3 });
    const dx = engine.diagnose(result, makeInstance(), learner);
    const plan = planner.plan(result, dx, 'learning', makeInstance());
    expect(plan.stringKeys).toContain('feedback.mc.groups-vs-size.notice');
    expect(plan.stringKeys).toContain('feedback.mc.groups-vs-size.prompt');
  });
});

// ---------------------------------------------------------------------------
// Per-strategy stage-4 hints
// ---------------------------------------------------------------------------

describe('per-strategy stage-4 hints', () => {
  // Stage 4 needs assistLevel 3 already used (ladderStepPerError 1 → next stage 4).
  const resultAtStage4 = makeResult({ finalResponse: 5, assistLevel: 3 });
  const dxNoMisconception = engine.diagnose(resultAtStage4, makeInstance(), emptyLearner());

  it("a fact atom tagged with a strategyId resolves that strategy's own key", () => {
    const strategyAwarePlanner = createFeedbackPlanner({
      rules: misconceptionRules,
      strategyIdsForAtom: (atomId) =>
        atomId === 'add.fact.8plus5' ? ['strategy.bridge-ten'] : [],
    });
    const instance = makeInstanceWithAtomId('add.fact.8plus5');
    const dx = engine.diagnose(resultAtStage4, instance, emptyLearner());
    const plan = strategyAwarePlanner.plan(resultAtStage4, dx, 'learning', instance);
    expect(plan.ladderStage).toBe(4);
    expect(plan.stringKeys).toContain('feedback.ladder.strategy.bridge-ten');
    expect(plan.stringKeys).not.toContain('feedback.ladder.strategic-hint');
  });

  it("a task whose OWN atom is a strategy atom resolves that strategy's key, with no injected lookup needed", () => {
    const instance = makeInstanceWithAtomId('strategy.double');
    const dx = engine.diagnose(resultAtStage4, instance, emptyLearner());
    const plan = planner.plan(resultAtStage4, dx, 'learning', instance);
    expect(plan.ladderStage).toBe(4);
    expect(plan.stringKeys).toContain('feedback.ladder.strategy.double');
  });

  it('an atom with no strategy tag still gets the generic stage-4 key', () => {
    // makeInstance()'s default atom (div.share.12by3) carries no strategyIds
    // and is not itself a strategy atom; no strategyIdsForAtom is injected.
    const plan = planner.plan(resultAtStage4, dxNoMisconception, 'learning', makeInstance());
    expect(plan.ladderStage).toBe(4);
    expect(plan.stringKeys).toContain('feedback.ladder.strategic-hint');
  });

  it('multiple strategyIds: the first one wins', () => {
    const multiPlanner = createFeedbackPlanner({
      rules: misconceptionRules,
      strategyIdsForAtom: () => ['strategy.double', 'strategy.near-double'],
    });
    const instance = makeInstance();
    const dx = engine.diagnose(resultAtStage4, instance, emptyLearner());
    const plan = multiPlanner.plan(resultAtStage4, dx, 'learning', instance);
    expect(plan.stringKeys).toContain('feedback.ladder.strategy.double');
    expect(plan.stringKeys).not.toContain('feedback.ladder.strategy.near-double');
  });

  it('a tagged strategyId with no authored key falls back to the generic key', () => {
    const unknownStrategyPlanner = createFeedbackPlanner({
      rules: misconceptionRules,
      strategyIdsForAtom: () => ['strategy.not-a-real-strategy'],
    });
    const instance = makeInstance();
    const dx = engine.diagnose(resultAtStage4, instance, emptyLearner());
    const plan = unknownStrategyPlanner.plan(resultAtStage4, dx, 'learning', instance);
    expect(plan.stringKeys).toContain('feedback.ladder.strategic-hint');
  });

  it('all 8 strategy atoms in the content catalogue have an authored stage-4 key', () => {
    const STRATEGY_KEY_SUFFIXES = [
      'strategy.count-on',
      'strategy.double',
      'strategy.near-double',
      'strategy.bridge-ten',
      'strategy.skip-count',
      'strategy.mult.distribute',
      'strategy.bonds.derive-tens',
      'strategy.change.count-up',
    ];
    for (const strategyId of STRATEGY_KEY_SUFFIXES) {
      const instance = makeInstanceWithAtomId(strategyId);
      const dx = engine.diagnose(resultAtStage4, instance, emptyLearner());
      const plan = planner.plan(resultAtStage4, dx, 'learning', instance);
      expect(plan.stringKeys, strategyId).toContain(`feedback.ladder.${strategyId}`);
      expect(feedbackStrings[`feedback.ladder.${strategyId}`], strategyId).toBeDefined();
    }
  });
});

// ---------------------------------------------------------------------------
// Registry & string hygiene
// ---------------------------------------------------------------------------

describe('registry and strings', () => {
  it('every rule declares a string family with a notice and prompt, and an intervention', () => {
    for (const rule of misconceptionRules) {
      expect(rule.stringFamily.length, rule.id).toBeGreaterThan(0);
      expect(rule.interventionId.length, rule.id).toBeGreaterThan(0);
      expect(feedbackStrings[`${rule.stringFamily}.notice`], rule.id).toBeDefined();
      expect(feedbackStrings[`${rule.stringFamily}.prompt`], rule.id).toBeDefined();
      expect(rule.probeTaskFamilies.length, rule.id).toBeGreaterThan(0);
    }
  });

  it('adding a fixture rule requires zero engine changes', () => {
    const fixtureRule: MisconceptionRule = {
      id: 'fixture_half_confusion',
      appliesTo: ['fractions'],
      predictionRules: [{ condition: 'answer == total * 2', predictedAnswer: 'total * 2' }],
      counterevidence: ['answer == expected'],
      probeTaskFamilies: ['fixture-family'],
      requiredContexts: ['pictorial'],
      interventionId: 'int-fixture',
      stringFamily: 'feedback.mc.fixture',
    };
    const custom = createDiagnosisEngine({ rules: [fixtureRule] });
    const dx = custom.diagnose(
      makeResult({ finalResponse: 24 }),
      makeInstance(),
      emptyLearner(),
    );
    expect(dx.matchedErrorRules).toContain('fixture_half_confusion');
  });

  it('feedback strings contain no banned lexemes and no school register', () => {
    const banned = [
      /\bwrong\b/i,
      /\bincorrect\b/i,
      /\boops\b/i,
      /try again/i,
      /\bhurry\b/i,
      /\bquick/i,
      /\bstreak\b/i,
      /missed you/i,
      /waiting for you/i,
      /don'?t go/i,
      /\blonely\b/i,
      /sad because/i,
      /last chance/i,
      /\bexpire/i,
      /\bclever\b/i,
      /\bgenius\b/i,
      /\bquestion/i,
      /\banswer/i,
      /\bcorrect/i,
      /\btest\b/i,
      /\bscore/i,
      /\blevel\b/i,
      /\bcareless\b/i,
      /\blazy\b/i,
      /\bslow\b/i,
      /\bbehind\b/i,
      /\bfailed\b/i,
    ];
    for (const [key, entry] of Object.entries(feedbackStrings)) {
      for (const re of banned) {
        expect(re.test(entry.text), `${key}: "${entry.text}" matches ${re}`).toBe(false);
        if (entry.audioText) {
          expect(re.test(entry.audioText), `${key} audio matches ${re}`).toBe(false);
        }
      }
    }
  });

  it('every planner-reachable generic key exists in the catalogue', () => {
    const keys = [
      'feedback.ladder.natural-consequence',
      'feedback.ladder.restate',
      'feedback.ladder.attention-cue',
      'feedback.ladder.conceptual-prompt',
      'feedback.ladder.strategic-hint',
      'feedback.ladder.partial-demo',
      'feedback.ladder.worked-demo',
      'feedback.outcome.settled',
      'feedback.slip.restore',
      'feedback.friction.another-way',
      'feedback.nudge.shopkeeper-callback',
      'feedback.nudge.short-delivery',
      'feedback.discover.wallet-short',
      'feedback.discover.hay-stacking',
      'feedback.settle.surface',
      'feedback.emergency.top-up',
    ];
    for (const key of keys) {
      expect(feedbackStrings[key], key).toBeDefined();
    }
  });
});
