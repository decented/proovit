/**
 * Evidence assembly — acceptance checks from the measuring-durable-learning
 * brief (record shape, stamps, credit-vs-correctness separation, privacy).
 */
import { describe, expect, it } from 'vitest';
import {
  assembleEvidence,
  deriveErrorClass,
  deriveEvidenceCredit,
  deriveModelDeltaSummary,
  type AssembleInput,
  type SessionContext,
} from '@core/evidence/assemble';
import { createDiagnosisEngine } from '@core/feedback/diagnosis';
import { createFeedbackPlanner } from '@core/feedback/planner';
import { createEmptyLearnerState, createLearnerModel } from '@core/learner/learnerModel';
import { createMotivationState, updateMotivation } from '@core/session/director';
import { applyOutcome, eligibleLnRt, initItemState } from '@core/scheduler/stability';
import { isIndependentSuccess } from '@core/evidence/independence';
import { noteFirstTry, tableStatus } from '@core/curriculum/tableLadder';
import { misconceptionRules } from '@content/misconceptions';
import { atoms } from '@content/atoms';
import { gbp } from '@content/currencies';
import { catalogue } from '@content/strings';
import { buildProduceSaleTask } from '@core/economy/produceTask';
import { buildSettlement } from '@core/economy/settlement';
import { buildSettlementSlotTask } from '@core/economy/settlementTask';
import { weeklyObservations, weekStart } from '../src/app/shell/parent/weeklyNote';
import { readMathsMap } from '../src/app/shell/parent/mathsMap';
import { activeFocus } from '../src/app/shell/parent/practiceGroup';
import { DAY_MS, fixedClock } from '@core/clock';
import { learning } from '@tuning/index';
import type {
  ActivityResult,
  DiagnosisResult,
  TaskIntent,
  ValidatedTaskInstance,
} from '@core/types';

const intent: TaskIntent = {
  cueItemId: 'mult.fact.3x4#story',
  atomId: 'mult.fact.3x4',
  familyId: 'fam.mult.3x4x12',
  promptForm: 'story',
  targetRepresentation: 'animal-manipulative',
  stage: 'M1',
  purpose: 'due',
  schedulerReason: 'due review near target recall',
  selectionReasonCodes: ['due', 'near-target'],
  predictedRecall: 0.85,
  previousIntervalSeconds: null,
  contextNovelty: 'practised',
  isBridgeItem: false,
  isDelayedCheck: false,
};

const instance = {
  instanceId: 'feed-equal-share:1.0.0:42',
  templateId: 'feed-equal-share',
  templateVersion: '1.0.0',
  generatorBuild: 'test',
  seed: 42,
  intent,
  locale: 'en-GB',
  variables: { total: 12, recipients: 4, each: 3 },
  canonicalExpression: '12 / 4',
  canonicalAnswer: 3,
  acceptedEquivalents: ['3'],
  representation: 'animal-manipulative',
  symbolicAlongside: false,
  unknownSlot: 'each',
  promptTextKey: 'tasks.feeding.share.each',
  promptSlots: { total: 12, count: 4 },
  scenarioBinding: { animalSpecies: 'goat', animalCount: 4, itemKind: 'scoop', onScreenCounts: { goat: 4 } },
  minigameId: 'equal-sharing',
  divisionSemantics: 'sharing',
  demands: { motor: 1 },
  interactionDemand: 'drag',
  difficultyBand: 1,
  predictedDifficulty: { value: 0.4, se: 1, provisional: true },
  contextFamily: 'feeding-goats-share',
  contentHash: 'abc123',
} as unknown as ValidatedTaskInstance;

function makeResult(over: Partial<ActivityResult> = {}): ActivityResult {
  return {
    taskInstanceId: instance.instanceId,
    minigameId: 'equal-sharing',
    firstResponse: 3,
    finalResponse: 3,
    mathematicallyCorrect: true,
    selfCorrected: false,
    independentlyCorrect: true,
    assistLevel: 0,
    hints: [],
    errorCodes: [],
    misconceptionCode: null,
    repaired: false,
    workedSolutionShown: false,
    randomSearch: false,
    representationRevealCount: 0,
    latency: {
      decisionMs: 2100,
      executionMs: 4000,
      excludedMs: 900,
      interactionDemand: 'drag',
      renderReadyAt: 1000,
      firstActionAt: 3100,
      submittedAt: 7100,
      interrupted: false,
      backgroundMs: 0,
    },
    misdropCount: 0,
    undoCount: 0,
    instructionReplays: 0,
    dragCancellations: 0,
    nearMissCount: 0,
    inputModesUsed: ['drag'],
    strategyObservations: ['cyclic-dealing'],
    usedManipulative: true,
    stateSnapshots: [],
    completionState: 'completed',
    ...over,
  };
}

const session: SessionContext = {
  profileId: 'p-1',
  sessionId: 's-1',
  seq: 7,
  gameDay: 3,
  dayPhase: 'morning',
  appVersion: '0.1.0',
  contentVersion: 'c1',
};

function assemble(over: Partial<AssembleInput> = {}) {
  return assembleEvidence({
    instance,
    result: makeResult(),
    intent,
    diagnosis: null,
    stateBefore: [],
    stateAfter: [],
    adaptation: {
      presentationModesOffered: ['text', 'speech', 'icon'],
      presentationModesUsed: ['text'],
      inputMode: 'drag',
      adaptationReasonsActive: [],
      accessDiscountApplied: 0,
      childRelativeLatencyZ: null,
    },
    session,
    clock: fixedClock(1_754_000_000_000),
    scaffoldLevel: 'A',
    scaffolds: null,
    scored: true,
    ...over,
  });
}

describe('evidence assembly (measuring-durable-learning binding)', () => {
  it('produces exactly one complete record with every required group', () => {
    const rec = assemble();
    expect(rec.recordId).toBe('s-1:7');
    expect(rec.schemaVersion).toBe(learning.evidence.schemaVersion);
    expect(rec.task.cueItemId).toBe(intent.cueItemId);
    expect(rec.task.numericalParams).toEqual(instance.variables);
    expect(rec.selection.purpose).toBe('due');
    expect(rec.response.scored).toBe(true);
    expect(rec.interaction.latency.decisionMs).toBe(2100);
    expect(rec.support.hints).toEqual([]);
  });

  it('never contains identity fields (privacy whitelist)', () => {
    const flat = JSON.stringify(assemble()).toLowerCase();
    for (const banned of ['displayname', 'birth', '"dob"', 'location', '"name":', 'email']) {
      expect(flat).not.toContain(banned);
    }
  });

  it('stamps delayed-recall and long-delay markers from the interval', () => {
    const day = { ...intent, previousIntervalSeconds: learning.evidence.delayedRecallMinIntervalS };
    const rec = assemble({ intent: day });
    expect(rec.selection.delayedRecallOpportunity).toBe(true);
    expect(rec.selection.longDelay).toBe(false);
    const week = { ...intent, previousIntervalSeconds: learning.evidence.longDelayMarkerS };
    expect(assemble({ intent: week }).selection.longDelay).toBe(true);
  });

  it('flags immediate repeats as low evidential weight', () => {
    const rpt = { ...intent, previousIntervalSeconds: 30 };
    expect(assemble({ intent: rpt }).selection.lowEvidentialWeight).toBe(true);
  });

  it('keeps raw correctness beside discounted credit: hinted success is correct but weaker', () => {
    const rec = assemble({ result: makeResult({ assistLevel: 3, hints: [{ stage: 3, atMs: 1, requested: true, kind: 'conceptualPrompt' }] }) });
    expect(rec.response.correct).toBe(true);
    expect(rec.response.scored).toBe(true);
    expect(rec.response.evidenceCredit).toBe(learning.learner.weightAfterSpecificHint);
    const clean = assemble();
    expect(clean.response.evidenceCredit).toBeGreaterThan(rec.response.evidenceCredit);
  });

  it.each([{ workedSolutionShown: true }, { assistLevel: 6 }])('prevents a full demonstration from supplying a third delayed success (%o)', help => {
    const rec = assemble({ result: makeResult(help), scored: true });
    expect(rec.response).toMatchObject({ scored: false, correct: true });
    expect(rec.response.evidenceCredit).toBe(learning.learner.weightAfterReveal);
    const learner = createLearnerModel({ atoms }).processEvidence(rec, createEmptyLearnerState(session.profileId));
    expect(learner.atoms[intent.atomId]?.channels.procedural).toBeUndefined();
    const previous = [3, 2, 1].map(days => ({
      atUtc: rec.timestamp - days * DAY_MS, scored: true, correct: true, independent: true, hinted: false,
    }));
    const lastScoredReviewAt = previous.at(-1)!.atUtc;
    const next = applyOutcome({
      ...initItemState({ profileId: session.profileId, cueItemId: intent.cueItemId, atomId: intent.atomId,
        familyId: intent.familyId, difficultyDefault: 0.3 }),
      recentOutcomes: previous, masteryState: 'learning', stabilityDays: 8, reviewCount: 3, lastScoredReviewAt,
    }, rec);
    expect(next).toMatchObject({ masteryState: 'learning', reviewCount: 3, lastScoredReviewAt,
      lastTeachingAt: rec.timestamp, unhintedSuccessDates: [] });
  });

  it('classifies motor-only failures as interface, never mathematical, credit never negative', () => {
    const motor = makeResult({ mathematicallyCorrect: false, errorCodes: ['MOTOR_MISDROP'] });
    expect(deriveErrorClass(motor, null)).toBe('interface');
    expect(deriveEvidenceCredit(motor, 'interface')).toBe(0);
    const rec = assemble({ result: motor });
    expect(rec.response.errorClass).toBe('interface');
    expect(rec.response.evidenceCredit).toBe(0);
  });

  it('routes diagnosis top-hypothesis interface/guess into errorClass', () => {
    const dx: DiagnosisResult = {
      posterior: { interface_difficulty: 0.7, not_yet_established: 0.2 },
      recommendation: 'proceed',
      matchedErrorRules: [],
    };
    const wrong = makeResult({ mathematicallyCorrect: false, errorCodes: ['UNEQUAL_SHARE'] });
    expect(deriveErrorClass(wrong, dx)).toBe('interface');
    const guess: DiagnosisResult = {
      posterior: { guess: 0.8 },
      recommendation: 'proceed',
      matchedErrorRules: [],
    };
    expect(deriveErrorClass(wrong, guess)).toBe('ambiguous');
    expect(deriveErrorClass(wrong, null)).toBe('mathematical');
  });

  it('carries a repeated sharing error from play into a guided follow-up', () => {
    const atomId = 'div.fact.12by3';
    const shareIntent = { ...intent, atomId, cueItemId: atomId + '#sharing' };
    const result = makeResult({
      mathematicallyCorrect: false, independentlyCorrect: false, firstResponse: 3, finalResponse: 3,
    });
    const model = createLearnerModel({ atoms });
    const engine = createDiagnosisEngine({ rules: misconceptionRules });
    const planner = createFeedbackPlanner({ rules: misconceptionRules });
    let learner = createEmptyLearnerState(session.profileId);
    const recommendations = [];
    for (const contextFamily of ['feeding-goats', 'feeding-rabbits', 'feeding-hens', 'feeding-ducks']) {
      const task = { ...instance, intent: shareIntent, contextFamily, unknownSlot: 'amountEach' as const,
        variables: { total: 12, groupCount: 3, amountEach: 4 }, canonicalAnswer: 4 };
      const dx = engine.diagnose(result, task, learner);
      const record = assemble({ result, diagnosis: dx, instance: task, intent: shareIntent });
      learner = model.processEvidence(record, learner);
      expect(record.response.errorType).toBe('group_count_size_reversal');
      recommendations.push(dx.recommendation);
      if (dx.recommendation === 'intervene') {
        expect(planner.plan(result, dx, 'learning', task).followUps).toContainEqual({
          kind: 'guidedReconstruction', atomId, misconceptionId: 'group_count_size_reversal',
        });
      }
    }
    expect(recommendations[0]).toBe('lightRetry');
    expect(recommendations[1]).toBe('probe');
    expect(recommendations).toContain('intervene');
  });

  it('marks postErrorRetest from the intent purpose and teaching events as unscored', () => {
    const retest = assemble({ intent: { ...intent, purpose: 'postErrorRetest' } });
    expect(retest.response.postErrorRetest).toBe(true);
    const teaching = assemble({ scored: false });
    expect(teaching.response.scored).toBe(false);
  });

  it('a TEACHING_MODE intent is never scored, whatever the caller passes', () => {
    // Research D10.5: "suspend ordinary testing… log this as teaching, not
    // scored retrieval." The scheduler flags the intent; the record honours
    // it here so no call site can accidentally score a reconstruction.
    const teaching = assemble({
      intent: {
        ...intent,
        purpose: 'relearn' as const,
        selectionReasonCodes: ['TEACHING_MODE'],
      },
      scored: true,
    });
    expect(teaching.response.scored).toBe(false);
    const ordinaryRelearn = assemble({
      intent: { ...intent, purpose: 'relearn' as const, selectionReasonCodes: ['relearn'] },
      scored: true,
    });
    expect(ordinaryRelearn.response.scored).toBe(true);
  });

  it('requires a matched earlier task and a new physical action to code a cross-world attempt', () => {
    const probeSource = { worldId: 'little-acres', mechanicId: 'equal-sharing', representation: instance.representation,
      equivalenceKey: 'same', seq: 4, usedManipulative: true };
    const linked = { ...instance, probeSource, worldId: 'starbase', mechanicId: 'habitat',
      equivalenceKey: 'same', constructId: 'equal-sharing' };
    const handsOn = makeResult({ usedManipulative: true });
    expect(assemble({ instance: linked, result: handsOn }).task).toMatchObject({
      probeSource, worldId: 'starbase', contextChange: 'changed-action', transferDistance: 'cross-context',
    });
    for (const [task, result] of [
      [linked, makeResult({ usedManipulative: false })],
      [{ ...linked, mechanicId: 'equal-sharing' }, handsOn],
      [{ ...linked, worldId: 'little-acres' }, handsOn],
      [{ ...linked, equivalenceKey: 'other' }, handsOn],
      [{ ...linked, probeSource: { ...probeSource, seq: session.seq } }, handsOn],
    ] as const) {
      expect(assemble({ instance: task, result }).task).toMatchObject({ contextChange: 'surface-variant', transferDistance: 'none' });
    }
  });

  it('keeps a change of surface out of transfer, bridge wins', () => {
    expect(assemble().task.transferDistance).toBe('none');
    const surface = { ...intent, contextNovelty: 'new-surface' as const };
    expect(assemble({ intent: surface }).task).toMatchObject({ contextChange: 'surface-variant', transferDistance: 'none' });
    const bridge = { ...intent, isBridgeItem: true };
    expect(assemble({ intent: bridge }).task.transferDistance).toBe('bridge');
  });

  it('summarises model deltas from before/after snapshots', () => {
    const before = [{ atomId: 'a', cueItemId: 'a#x', stabilityDays: 1, difficulty: 0.4, masteryState: 'learning' as const, channelMeans: {}, stage: 'M1' as const, supportLevel: 1 }];
    const after = [{ ...before[0]!, stabilityDays: 1.6, difficulty: 0.38 }];
    const delta = deriveModelDeltaSummary(before, after);
    expect(delta['stabilityDays.a']).toBeCloseTo(0.6);
    expect(delta['difficulty.a']).toBeCloseTo(-0.02);
  });
});


describe('a keeper’s maths map', () => {
  const base = assemble();
  const now = base.timestamp + 100;
  it('uses the actual operands, keeping division and same-product multiplication separate', async () => {
    const task = {...base.task, question:undefined, templateId:'egg-box-groups', templateVersion:'1.0.0',
      unknownSlot:'groupCount', numericalParams:{groupSize:5, groupCount:3, total:15}, atomIds:['div.fact.24by4']};
    const multiplied = {...base.task, atomIds:['mult.fact.4x6'], question:{...base.task.question!, expression:'8 * 3', answer:24}};
    const map = await readMathsMap([{...base,task}, {...base,task:multiplied}], base.profileId, now);
    expect([...map.keys()].sort()).toEqual(['div.fact.15by5', 'mult.fact.3x8']);
    expect(map.get('div.fact.15by5')?.question).toBe('15 ÷ 5 = ?');
    expect((await readMathsMap([{...base, task:{...task, templateVersion:'unknown'}}],base.profileId,now)).size).toBe(0);
  });
  it('uses the last completed observation for this keeper, even with unordered records', async () => {
    const helped = {...base, seq:base.seq+1, support:{...base.support, assistLevel:2}};
    const map = await readMathsMap([helped, base, {...base, seq:99, profileId:'another'},
      {...base,timestamp:now+1}, {...base, timestamp:now, response:{...base.response, completionState:'declined'}}],base.profileId,now);
    expect(map.size).toBe(1);
    expect(map.get('div.fact.12by4')?.description).toBe('Reached 3 with in-game help.');
  });
  it('recognises parts of ten in an addition job with the same actual numbers', async () => {
    const r = {...base, task:{...base.task,atomIds:['add.fact.2plus8'],question:{...base.task.question!,expression:'8 + 2',answer:10}}};
    const map = await readMathsMap([r],r.profileId,now);
    expect(map.has('bonds.to10.2plus8')).toBe(true);
    expect(weeklyObservations([r],r.profileId,now).focusExamples.has('ten')).toBe(true);
  });
  it('records a pan comparison as a choice and gives no subtraction credit for it', async () => {
    const compared = {...base, task:{...base.task, unknownSlot:'moreSide', numericalParams:{leftCount:9,rightCount:5},
      question:{...base.task.question!,expression:'9 - 5',answer:4}, atomIds:['counting.compare.to10']},
      response:{...base.response,firstResponse:1, finalResponse:1}};
    const map = await readMathsMap([compared],base.profileId,now);
    expect([...map.keys()]).toEqual(['counting.compare.to10']);
    expect(map.get('counting.compare.to10')?.description).toContain('“The left pan” on the first try');
    expect(map.get('counting.compare.to10')?.question).toContain('left pan held 9');
    const legacy = {...compared, task:{...compared.task, templateId:'balance-compare-eggs', templateVersion:'1.0.0', question:undefined}};
    expect((await readMathsMap([legacy],base.profileId,now)).get('counting.compare.to10')).toEqual(map.get('counting.compare.to10'));
  });
  it('shows the maths asked by historical count and division jobs, without their earlier comparison or remainder labels', async () => {
    const count = {...base, task:{...base.task, unknownSlot:'total', atomIds:['counting.compare.to10'],
      question:{...base.task.question!, expression:'7', answer:7}}};
    const grouped = {...base, task:{...base.task, unknownSlot:'groupCount', atomIds:['div.concept.remainder'],
      question:{...base.task.question!,expression:'12 / 3',answer:4}}};
    const map = await readMathsMap([count,grouped],base.profileId,now);
    expect([...map.keys()]).toEqual(['div.fact.12by3']);
    const remainder = {...base, task:{...base.task, unknownSlot:'remainder', atomIds:['div.concept.remainder'],
      question:{key:'tasks.eggs.groups.remainder',slots:{total:14,groupSize:3},expression:'14 % 3',answer:2}},
      response:{...base.response,firstResponse:2,finalResponse:2}};
    const current = await readMathsMap([remainder],base.profileId,now);
    expect([...current.keys()]).toEqual(['div.concept.remainder']);
    expect(current.get('div.concept.remainder')?.question).toContain('14 eggs');
    expect(current.get('div.concept.remainder')?.description).toContain('2 on the first try');
    expect(weeklyObservations([remainder],base.profileId,now).seen.has('groups')).toBe(true);
  });
  it('reports a later first try only for a fresh question after a genuine gap in device records', async () => {
    const day = 86_400_000;
    const previous = {...base,timestamp:now-8*day,seq:10,task:{...base.task,instanceId:'earlier'}};
    const returned = {...base,timestamp:now,seq:12};
    const description = async (rows: typeof base[]) =>
      (await readMathsMap(rows,base.profileId,now)).get('div.fact.12by4')?.description;
    expect(await description([returned,previous])).toContain('8 days earlier');
    const declined = {...previous,seq:11,timestamp:now-day,response:{...previous.response,completionState:'declined' as const}};
    expect(await description([returned,previous,declined])).not.toContain('days earlier');
    expect(await description([previous,{...returned,task:previous.task}])).not.toContain('days earlier');
    expect(await description([previous,{...returned,support:{...base.support,assistLevel:2}}])).not.toContain('days earlier');
  });
  it('keeps teaching and random search out of first-try evidence', async () => {
    for (const r of [{...base,response:{...base.response,scored:false}}, {...base,interaction:{...base.interaction,randomSearch:true}}]) {
      expect((await readMathsMap([r],base.profileId,now)).get('div.fact.12by4')?.description).toBe('Worked on this farm job.');
    }
  });
});

describe('corrected answers', () => {
  const share = { ...intent, atomId: 'div.fact.12by4', cueItemId: 'div.fact.12by4#story' };
  const corrected = assemble({ intent: share, result: makeResult({ firstResponse: 2, selfCorrected: true,
    independentlyCorrect: false, repaired: true, errorCodes: ['TOTAL_MISMATCH'] }) });
  const clean = assemble({ intent: share });
  const empty = initItemState({ profileId: session.profileId, atomId: share.atomId,
    cueItemId: share.cueItemId, familyId: share.familyId, difficultyDefault: 0.3 });

  it('keeps partial credit without a hint, first-try success or prerequisite credit', () => {
    const learner = createLearnerModel({ atoms }).processEvidence(corrected, createEmptyLearnerState(session.profileId));
    const atom = learner.atoms[share.atomId]!;
    expect(corrected.response).toMatchObject({ correct: true, scored: true, selfCorrected: true,
      evidenceCredit: learning.scheduler.qualitySelfCorrected });
    expect(atom.support).toMatchObject({ independentSuccesses: 0, minimumHelpfulHint: null });
    expect(atom.channels.procedural?.effectiveEvidence).toBeCloseTo(corrected.response.evidenceCredit);
    expect(Object.keys(learner.atoms)).toEqual([share.atomId]);
    expect(noteFirstTry(learner, share.atomId, [], isIndependentSuccess(corrected))).toBe(learner);
    expect(noteFirstTry(learner, share.atomId, [], isIndependentSuccess(clean)).firstTryFamilies).toEqual(['3x4']);
    expect(eligibleLnRt(corrected)).toBeNull();
    expect(updateMotivation(createMotivationState(), corrected).recentActivityKinds).toEqual(['worked']);
  });

  it('keeps the repair out of encoding, spaced successes, the table ladder and the weekly report’s first tries', async () => {
    const first = applyOutcome(empty, clean);
    const later = { ...corrected, seq: corrected.seq + 1, timestamp: corrected.timestamp + 8 * 86_400_000,
      task: { ...corrected.task, instanceId: 'later' } };
    const item = applyOutcome(first, later);
    expect(item.recentOutcomes.at(-1)).toMatchObject({ correct: true, scored: true, hinted: false, independent: false });
    expect(item.masteryState).toBe('encoding');
    expect(item.unhintedSuccessDates).toEqual([]);
    const cfg = { ...learning.tables, steps: [[3]], secureShare: 1 / 11 };
    expect(tableStatus({}, [item], cfg).secured.has(3)).toBe(false);
    const bothClean = applyOutcome(first, { ...clean, timestamp: later.timestamp });
    expect(tableStatus({}, [bothClean], cfg).secured.has(3)).toBe(true);
    const retryFirst = applyOutcome(empty, corrected);
    expect(applyOutcome(retryFirst, { ...clean, timestamp: later.timestamp }).masteryState).toBe('encoding');
    const observations = await readMathsMap([clean, later], session.profileId, later.timestamp);
    expect(observations.get('div.fact.12by4')?.description).not.toMatch(/first try|days earlier/);
    expect(weeklyObservations([later], session.profileId, later.timestamp).examples[0]?.outcome).toBe('retry');
  });

  it('respects unhinted successes from saves that predate the independent flag', () => {
    const first = applyOutcome(empty, clean);
    const legacy = { ...first, recentOutcomes: [{ atUtc: clean.timestamp, correct: true, scored: true, hinted: false }] };
    const later = { ...clean, timestamp: clean.timestamp + 86_400_000 };
    expect(applyOutcome(legacy, later).masteryState).toBe('learning');
    legacy.recentOutcomes[0]!.hinted = true;
    expect(applyOutcome(legacy, later).masteryState).toBe('encoding');
  });
});

describe('a keeper’s printable week', () => {
  const now = new Date(2026, 11, 7, 12).getTime();
  it('prints the actual sale, takings and difference amounts in the weekly note and maths map', async () => {
    const deps = {
      world: { animals: [], unlockedSpecies: [], supplies: {}, currencyCode: 'GBP', locationId: null },
      currencies: { GBP: gbp }, dayNumber: 4, generatorBuild: 'test',
      resolveString: (key: string) => catalogue[key]?.text ?? key,
    };
    const sales = (['eggs', 'milk', 'wool'] as const).map(kind => buildProduceSaleTask({
      ...deps, kind, quantity: 3, priceMinor: 20,
      intent: { ...intent, atomId: 'mult.concept.repeated-addition', purpose: 'wholesaler' },
    })!);
    const tills = [null, 150, 250].map(yesterday => buildSettlementSlotTask({
      ...deps, settlement: buildSettlement([50, 50, 100], yesterday ? 'stretch' : 'grouped', yesterday),
      yesterdayTotalMinor: yesterday, intent: { ...intent, atomId: 'money.total.grouped', purpose: 'settlement' },
    })!);
    for (const task of [...sales, ...tills]) {
      const amount = task.canonicalAnswer;
      const result = makeResult({ firstResponse: amount, finalResponse: amount, usedManipulative: false });
      const row = { ...assemble({ instance: task, intent: task.intent, result }), timestamp: now };
      const week = weeklyObservations([row], row.profileId, now);
      expect(week.examples[0]).toMatchObject({ answer: amount,
        description: 'Answered ' + gbp.format(amount) + ' on the first try without an in-game hint.' });
      const map = await readMathsMap([row], row.profileId, now);
      expect(map.get(task.intent.atomId)?.description).toBe(week.examples[0]!.description);
    }
  });

  it('shows actual change in the wallet currency and omits old receipts with unrelated questions', async () => {
    const base = assemble({
      instance: { ...instance, minigameId: 'purchase', canonicalAnswer: 75, canonicalExpression: '200 - 125',
        unknownSlot: 'change', promptTextKey: 'shop.change.prompt', promptSlots: { paid: '£2.00', price: '£1.25' } },
      intent: { ...intent, atomId: 'money.change.give', purpose: 'purchase' },
      result: makeResult({ firstResponse: 75, finalResponse: 75, usedManipulative: false }),
      answerLabel: '£0.75',
    });
    const change = { ...base, timestamp: now };
    const receipt = { ...change, response: { ...change.response, firstResponse: '500|200', finalResponse: '500|200' } };
    const week = weeklyObservations([receipt, change], base.profileId, now);
    expect(week.examples).toHaveLength(1);
    expect(week.examples[0]).toMatchObject({ question: 'It costs £1.25. You paid £2.00. How much change should you get?',
      answer: 75, description: 'Answered £0.75 on the first try without an in-game hint.' });
    expect((await readMathsMap([receipt], base.profileId, now)).size).toBe(0);
  });

  it('separates a first answer, help and a retry using only this keeper and these dates', () => {
    const base = {...assemble(), timestamp:now};
    const helped = {...base, support:{...base.support, assistLevel:3}};
    const retried = {...base, response:{...base.response, selfCorrected:true, firstResponse:2}};
    const result = weeklyObservations([
      base, helped, retried, {...base, profileId:'sibling'}, {...base, timestamp:weekStart(now) - 1},
    ], base.profileId, now);
    expect(result.examples.map(e=>e.outcome)).toEqual(['pieces', 'help', 'retry']);
    expect(result.focusExamples.has('groups')).toBe(true);
    expect(weeklyObservations([helped], 'sibling', now).examples).toEqual([]);
    expect(weeklyObservations([{...base,timestamp:weekStart(now)-1}], base.profileId, now).examples).toEqual([]);
  });
  it('reads the arithmetic from an older saved task independently of its historical label', () => {
    const r = assemble();
    const task = {...r.task, question:undefined, templateId:'egg-box-groups', templateVersion:'1.0.0',
      unknownSlot:'groupCount', numericalParams:{groupSize:5, groupCount:3, total:15}, atomIds:['div.fact.24by4']};
    const result = weeklyObservations([{...r, timestamp:now, task}],r.profileId, now);
    expect(result.examples[0]?.question).toBe('15 ÷ 5 = ?');
    expect(result.focusExamples.has('groups')).toBe(false);
  });
  it('applies a group focus only to its members and within its saved interval', () => {
    const group = {keeperIds:['p-1'], focus:'groups' as const, until:now};
    expect(activeFocus(group, 'p-1', now - 1)).toBe('groups');
    expect(activeFocus(group, 'p-1', now)).toBeNull();
    expect(activeFocus(group, 'sibling', now - 1)).toBeNull();
  });
});
