/**
 * Learner-model acceptance tests (lightweight-hybrid brief; accessibility
 * brief D14 equity rules). Headless — fixture data only, no DOM, no clock.
 */

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import type {
  AtomDef,
  AtomLearnerState,
  EvidenceRecord,
  HintEvent,
  LearnerState,
  Representation,
  TransferDistance,
} from '@core/types';
import { learning } from '@tuning/index';
import {
  betaMean,
  conservativeBounds,
  decayTowardPrior,
  makeBeta,
  updateBeta,
} from '@core/learner/beta';
import {
  classifyDecline,
  createEmptyLearnerState,
  createLearnerModel,
} from '@core/learner/learnerModel';
import type { LearnerModelDeps } from '@core/learner/learnerModel';

const L = learning.learner;

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const atoms: AtomDef[] = [
  {
    id: 'count.to10',
    kind: 'concept',
    domain: 'counting',
    prerequisites: [],
    representations: ['animal-manipulative', 'pictorial'],
    problemForms: ['count'],
    scenarioTags: ['feeding'],
    skillTags: ['counting'],
    difficultyDefault: 0.2,
  },
  {
    id: 'div.share.12by3',
    kind: 'concept',
    domain: 'div',
    prerequisites: [{ atomId: 'count.to10', critical: true }],
    representations: ['animal-manipulative', 'symbolic'],
    problemForms: ['sharing'],
    scenarioTags: ['feeding'],
    skillTags: ['sharing'],
    difficultyDefault: 0.5,
  },
  {
    id: 'money.total.grouped',
    kind: 'strategy',
    domain: 'money',
    prerequisites: [],
    representations: ['neutral-manipulative', 'symbolic'],
    problemForms: ['totalling'],
    scenarioTags: ['settlement'],
    skillTags: ['totalling'],
    difficultyDefault: 0.5,
  },
  {
    id: 'bonds.to10.7plus3',
    kind: 'fact',
    domain: 'bonds',
    prerequisites: [],
    representations: ['symbolic'],
    problemForms: ['bond'],
    scenarioTags: ['settlement'],
    skillTags: ['totalling'],
    difficultyDefault: 0.3,
  },
];

interface RecordOpts {
  atomIds?: string[];
  gameDay?: number;
  correct?: boolean;
  errorClass?: EvidenceRecord['response']['errorClass'];
  errorType?: string | null;
  matchedErrorRules?: string[];
  scored?: boolean;
  assistLevel?: number;
  hints?: HintEvent[];
  workedSolutionShown?: boolean;
  representation?: Representation;
  transferDistance?: TransferDistance;
  languageDemand?: EvidenceRecord['task']['languageDemand'];
  interactionDemand?: EvidenceRecord['task']['interactionDemand'];
  contextFamily?: string;
  completionState?: EvidenceRecord['response']['completionState'];
  lowEvidentialWeight?: boolean;
  misdropCount?: number;
  dragCancellations?: number;
  instructionReplays?: number;
  strategyObservations?: string[];
  ghostSlots?: 'full' | 'boundaries' | 'off';
  /** Emit `scaffolds: null` (app records without an explicit profile). */
  nullScaffolds?: boolean;
  stage?: EvidenceRecord['task']['stage'];
  contextNovelty?: EvidenceRecord['selection']['contextNovelty'];
}

let seqCounter = 0;

function makeRecord(o: RecordOpts = {}): EvidenceRecord {
  seqCounter += 1;
  const atomIds = o.atomIds ?? ['div.share.12by3'];
  const correct = o.correct ?? true;
  return {
    recordId: `rec-${seqCounter}`,
    schemaVersion: 1,
    appVersion: '0.1.0',
    modelVersion: 'lm-1.0.0',
    contentVersion: '1',
    profileId: 'p1',
    sessionId: 's1',
    seq: seqCounter,
    timestamp: 1_700_000_000_000,
    gameDay: o.gameDay ?? 1,
    dayPhase: 'morning',
    task: {
      instanceId: `inst-${seqCounter}`,
      templateId: 'tpl-share',
      templateVersion: '1',
      seed: seqCounter,
      contentHash: `h${seqCounter}`,
      atomIds,
      cueItemId: `${atomIds[0]}#story`,
      familyId: `fam.${atomIds[0]}`,
      promptForm: 'story',
      representation: o.representation ?? 'animal-manipulative',
      symbolicAlongside: false,
      stage: o.stage ?? 'M1',
      contextTags: ['feeding'],
      contextFamily: o.contextFamily ?? 'goat-pen-feeding',
      numericalParams: { total: 12, groupCount: 3 },
      difficultyBand: 1,
      languageDemand: o.languageDemand ?? 'icon-label',
      interactionDemand: o.interactionDemand ?? 'drag',
      demands: { motor: 2 },
      transferDistance: o.transferDistance ?? 'none',
      unknownSlot: 'amountEach',
      divisionSemantics: 'sharing',
      scenarioTag: 'feeding',
    },
    selection: {
      purpose: 'choreRequired',
      schedulerReason: 'fixture',
      reasonCodes: ['fixture'],
      predictedRecall: null,
      previousIntervalSeconds: null,
      contextNovelty: o.contextNovelty ?? 'practised',
      delayedRecallOpportunity: false,
      longDelay: false,
      lowEvidentialWeight: o.lowEvidentialWeight ?? false,
      isBridgeItem: false,
      isDelayedCheck: false,
    },
    response: {
      firstResponse: correct ? 4 : 3,
      finalResponse: correct ? 4 : 3,
      correct,
      selfCorrected: false,
      evidenceCredit: correct ? 1 : 0,
      errorType: o.errorType ?? null,
      matchedErrorRules: o.matchedErrorRules ?? [],
      errorClass: o.errorClass ?? (correct ? 'none' : 'mathematical'),
      strategyObservations: o.strategyObservations ?? [],
      scored: o.scored ?? true,
      postErrorRetest: false,
      completionState: o.completionState ?? 'completed',
    },
    support: {
      hints: o.hints ?? [],
      assistLevel: o.assistLevel ?? 0,
      scaffoldLevel: 'B',
      scaffolds: o.nullScaffolds
        ? null
        : {
            ghostSlots: o.ghostSlots ?? 'off',
            snapMode: 'soft',
            overlay: 'on_commit',
            progressiveAffordance: false,
            goalPrompt: 'text_audio',
            workedActionAvailable: false,
          },
      workedSolutionShown: o.workedSolutionShown ?? false,
      usedManipulative: true,
      representationRevealCount: 0,
    },
    interaction: {
      latency: {
        decisionMs: 3000,
        executionMs: 2500,
        excludedMs: 0,
        interactionDemand: o.interactionDemand ?? 'drag',
        renderReadyAt: 0,
        firstActionAt: 3000,
        submittedAt: 5500,
        interrupted: false,
        backgroundMs: 0,
      },
      misdropCount: o.misdropCount ?? 0,
      undoCount: 0,
      nearMissCount: 0,
      dragCancellations: o.dragCancellations ?? 0,
      instructionReplays: o.instructionReplays ?? 0,
      randomSearch: false,
      adaptation: {
        presentationModesOffered: ['text', 'speech', 'icon'],
        presentationModesUsed: ['icon'],
        inputMode: 'drag',
        adaptationReasonsActive: [],
        accessDiscountApplied: 0,
        childRelativeLatencyZ: null,
      },
    },
    stateBefore: [],
    stateAfter: [],
    modelDeltaSummary: {},
  };
}

function makeModel(deps?: Partial<LearnerModelDeps>) {
  return createLearnerModel({ atoms, ...deps });
}

function withAtom(
  state: LearnerState,
  atomId: string,
  atom: Partial<AtomLearnerState>,
): LearnerState {
  return {
    ...state,
    atoms: {
      ...state.atoms,
      [atomId]: {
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

function beta(alpha: number, betaV: number, evidence: number, day = 1) {
  return { alpha, beta: betaV, lastObservedDay: day, effectiveEvidence: evidence };
}

// ---------------------------------------------------------------------------
// Beta maths
// ---------------------------------------------------------------------------

describe('beta accumulator', () => {
  it('orders bounds and stays in [0,1]', () => {
    const s = beta(9, 1, 8);
    const b = conservativeBounds(s);
    expect(b.lower).toBeLessThan(b.mean);
    expect(b.mean).toBeLessThan(b.upper);
    expect(b.lower).toBeGreaterThanOrEqual(0);
    expect(b.upper).toBeLessThanOrEqual(1);
  });

  it('caps a single fractional update at weight 1 (no large jumps)', () => {
    const updated = updateBeta(makeBeta(), true, 5, 1);
    expect(updated.alpha).toBe(L.priorAlpha + 1);
  });

  it('idle decay shrinks evidence toward the prior, widening uncertainty', () => {
    const s = beta(11, 1, 10, 0);
    const decayed = decayTowardPrior(s, 10);
    expect(decayed.alpha).toBeLessThan(s.alpha);
    expect(decayed.alpha).toBeGreaterThan(L.priorAlpha);
    expect(decayed.effectiveEvidence).toBeLessThan(s.effectiveEvidence);
  });
});

// ---------------------------------------------------------------------------
// Restraint
// ---------------------------------------------------------------------------

describe('restraint', () => {
  it('single clean error never drops a strong skill to learning tier', () => {
    const model = makeModel();
    let state = withAtom(createEmptyLearnerState('p1'), 'div.share.12by3', {
      channels: { conceptInteractive: beta(10, 1, 9) },
      support: { minimumHelpfulHint: null, independentSuccesses: 8, scaffoldedSuccesses: 0 },
    });
    expect(model.masteryTier('sharing', state)).toBe('consolidating');
    state = model.processEvidence(makeRecord({ correct: false }), state);
    expect(model.masteryTier('sharing', state)).toBe('consolidating');
    const ch = state.atoms['div.share.12by3']?.channels.conceptInteractive;
    expect(conservativeBounds(ch!).lower).toBeGreaterThanOrEqual(L.learningUpperBound);
  });

  it('one lucky answer never unlocks: tier stays learning, dependents stay low', () => {
    const model = makeModel();
    const state = model.processEvidence(
      makeRecord({ correct: true }),
      createEmptyLearnerState('p1'),
    );
    expect(model.masteryTier('sharing', state)).toBe('learning');
    const p = model.predictTaskSuccess(
      {
        ...makeInstanceLike('div.share.12by3'),
      },
      state,
    );
    expect(p).toBeLessThan(0.5);
  });
});

/** Minimal TaskInstance-shaped fixture for prediction/selector calls. */
function makeInstanceLike(atomId: string, representation: Representation = 'animal-manipulative') {
  return {
    instanceId: 'i1',
    templateId: 'tpl',
    templateVersion: '1',
    generatorBuild: 'test',
    seed: 1,
    intent: {
      cueItemId: `${atomId}#story`,
      atomId,
      familyId: `fam.${atomId}`,
      promptForm: 'story',
      targetRepresentation: representation,
      stage: 'M1' as const,
      purpose: 'choreRequired' as const,
      schedulerReason: 'fixture',
      selectionReasonCodes: [],
      predictedRecall: null,
      previousIntervalSeconds: null,
      contextNovelty: 'practised' as const,
      isBridgeItem: false,
      isDelayedCheck: false,
    },
    locale: 'en-GB',
    variables: { total: 12, groupCount: 3, amountEach: 4 },
    canonicalExpression: '12 / 3',
    canonicalAnswer: 4,
    acceptedEquivalents: [],
    representation,
    symbolicAlongside: false,
    unknownSlot: 'amountEach',
    promptTextKey: 'minigames.equal-sharing.prompt',
    promptSlots: {},
    scenarioBinding: { onScreenCounts: {} },
    minigameId: 'equal-sharing' as const,
    divisionSemantics: 'sharing' as const,
    demands: { motor: 2 as const },
    interactionDemand: 'drag' as const,
    difficultyBand: 1,
    predictedDifficulty: { value: 0.5, se: 1, provisional: true as const },
    contextFamily: 'goat-pen-feeding',
    contentHash: 'hash',
    countVisible: false,
  };
}

// ---------------------------------------------------------------------------
// Access separation (equity rules)
// ---------------------------------------------------------------------------

describe('access separation', () => {
  it('interface-classified error produces zero maths delta and a motor access update', () => {
    const model = makeModel();
    const state = model.processEvidence(
      makeRecord({ correct: false, errorClass: 'interface', misdropCount: 2 }),
      createEmptyLearnerState('p1'),
    );
    const atom = state.atoms['div.share.12by3'];
    expect(Object.keys(atom?.channels ?? {})).toHaveLength(0);
    expect(state.access.drag).toBeDefined();
    expect(state.access.drag!.evidenceCount).toBeGreaterThan(0);
  });

  it('reading trouble updates text access, not maths; the spoken success carries the maths', () => {
    const model = makeModel();
    let state = createEmptyLearnerState('p1');
    state = model.processEvidence(
      makeRecord({ correct: false, errorClass: 'interface', languageDemand: 'written' }),
      state,
    );
    expect(Object.keys(state.atoms['div.share.12by3']?.channels ?? {})).toHaveLength(0);
    expect(state.access.textInstruction).toBeDefined();
    state = model.processEvidence(
      makeRecord({ correct: true, languageDemand: 'spoken' }),
      state,
    );
    const ch = state.atoms['div.share.12by3']?.channels.conceptInteractive;
    expect(ch).toBeDefined();
    expect(ch!.alpha).toBeGreaterThan(L.priorAlpha);
  });
});

// ---------------------------------------------------------------------------
// Scaffold accounting
// ---------------------------------------------------------------------------

describe('scaffold accounting', () => {
  it('reveal-stage help earns zero mastery evidence and no independent credit', () => {
    const model = makeModel();
    const state = model.processEvidence(
      makeRecord({
        correct: true,
        assistLevel: 6,
        hints: [{ stage: 6, atMs: 100, requested: true, kind: 'workedDemonstration' }],
        workedSolutionShown: true,
      }),
      createEmptyLearnerState('p1'),
    );
    const atom = state.atoms['div.share.12by3'];
    expect(Object.keys(atom?.channels ?? {})).toHaveLength(0);
    expect(atom?.support.independentSuccesses).toBe(0);
    expect(atom?.support.scaffoldedSuccesses).toBe(1);
  });

  it('specific-hint success earns at most the specific-hint weight', () => {
    const model = makeModel();
    const state = model.processEvidence(
      makeRecord({
        correct: true,
        assistLevel: 4,
        hints: [{ stage: 4, atMs: 100, requested: true, kind: 'strategicHint' }],
      }),
      createEmptyLearnerState('p1'),
    );
    const ch = state.atoms['div.share.12by3']?.channels.conceptInteractive;
    expect(ch!.alpha - L.priorAlpha).toBeCloseTo(L.weightAfterSpecificHint, 5);
  });
});

// ---------------------------------------------------------------------------
// Channel separation
// ---------------------------------------------------------------------------

describe('transfer & representation channels', () => {
  it('interactive successes leave symbolic and novel-transfer channels at prior', () => {
    const model = makeModel();
    let state = createEmptyLearnerState('p1');
    for (let i = 0; i < 5; i++) {
      state = model.processEvidence(makeRecord({ correct: true, gameDay: i + 1 }), state);
    }
    const atom = state.atoms['div.share.12by3']!;
    expect(atom.channels.conceptInteractive!.alpha).toBeGreaterThan(4);
    expect(atom.channels.conceptSymbolic).toBeUndefined();
    expect(atom.channels.transferNovel).toBeUndefined();
    const inputs = model.selectorInputs(
      makeInstanceLike('div.share.12by3', 'symbolic'),
      state,
      {
        repeatedFailures: 0,
        helpRequests: 0,
        frustrationProxy: 0,
        boredomProxy: 0,
        healthyStopReadiness: 0,
        recentActivityKinds: [],
      },
    );
    expect(inputs.representationNeed).toBeGreaterThan(0.3);
  });
});

// ---------------------------------------------------------------------------
// Prerequisite propagation
// ---------------------------------------------------------------------------

describe('prerequisite propagation', () => {
  it('clean advanced success propagates at most the propagation weight, upward only', () => {
    const model = makeModel();
    const state = model.processEvidence(
      makeRecord({ correct: true }),
      createEmptyLearnerState('p1'),
    );
    const prereq = state.atoms['count.to10']?.channels.conceptInteractive;
    expect(prereq).toBeDefined();
    const gained = prereq!.alpha - L.priorAlpha;
    expect(gained).toBeGreaterThan(0);
    expect(gained).toBeLessThanOrEqual(L.prereqPropagationWeight);
  });

  it('advanced failure never touches prerequisites', () => {
    const model = makeModel();
    const state = model.processEvidence(
      makeRecord({ correct: false }),
      createEmptyLearnerState('p1'),
    );
    expect(state.atoms['count.to10']).toBeUndefined();
  });

  it('full ghost scaffolding suppresses propagation', () => {
    const model = makeModel();
    const state = model.processEvidence(
      makeRecord({ correct: true, ghostSlots: 'full' }),
      createEmptyLearnerState('p1'),
    );
    expect(state.atoms['count.to10']).toBeUndefined();
  });

  it('with no recorded scaffold profile, the stage profile stands in: M0 suppresses propagation, M1 allows it', () => {
    const model = makeModel();
    const m0 = model.processEvidence(
      makeRecord({ correct: true, nullScaffolds: true, stage: 'M0' }),
      createEmptyLearnerState('p1'),
    );
    expect(m0.atoms['count.to10']).toBeUndefined(); // full-ghost stage: no credit leak
    const m1 = model.processEvidence(
      makeRecord({ correct: true, nullScaffolds: true, stage: 'M1' }),
      createEmptyLearnerState('p1'),
    );
    expect(m1.atoms['count.to10']).toBeDefined();
  });

  it('a prerequisite updated as a primary atom in the same record keeps that update when propagation lands on it', () => {
    const model = makeModel();
    const state = model.processEvidence(
      makeRecord({ atomIds: ['count.to10', 'div.share.12by3'] }),
      createEmptyLearnerState('p1'),
    );
    const prereq = state.atoms['count.to10']?.channels.conceptInteractive;
    expect(prereq).toBeDefined();
    // Primary success (weight 1) PLUS the propagated credit (0.2) — reading
    // the stale pre-record snapshot used to overwrite the primary update.
    expect(prereq!.alpha - L.priorAlpha).toBeCloseTo(
      L.weightCleanIndependent + L.prereqPropagationWeight,
      6,
    );
  });
});

// ---------------------------------------------------------------------------
// Misconception evidence lifecycle
// ---------------------------------------------------------------------------

describe('misconception evidence', () => {
  it('accumulates on matching errors and decays over idle sessions', () => {
    const model = makeModel();
    let state = createEmptyLearnerState('p1');
    state = model.processEvidence(
      makeRecord({ correct: false, errorType: 'unequal_groups_unmonitored', gameDay: 1 }),
      state,
    );
    state = model.processEvidence(
      makeRecord({ correct: false, errorType: 'unequal_groups_unmonitored', gameDay: 1 }),
      state,
    );
    const ev1 = state.atoms['div.share.12by3']!.misconceptions['unequal_groups_unmonitored'];
    expect(ev1!.evidence).toBeCloseTo(2, 5);
    // Idle days halve the evidence per configured half-life.
    state = model.processEvidence(
      makeRecord({ correct: true, gameDay: 1 + learning.feedback.misconceptionDecayHalfLifeSessions }),
      state,
    );
    const ev2 = state.atoms['div.share.12by3']!.misconceptions['unequal_groups_unmonitored'];
    expect(ev2!.evidence).toBeCloseTo(1, 5);
  });

  it('a correct counterexample sharply reduces standing evidence', () => {
    const model = makeModel();
    let state = withAtom(createEmptyLearnerState('p1'), 'div.share.12by3', {
      misconceptions: { unequal_groups_unmonitored: { evidence: 2, lastSeenDay: 1 } },
    });
    state = model.processEvidence(
      makeRecord({
        correct: true,
        gameDay: 1,
        matchedErrorRules: ['counter:unequal_groups_unmonitored'],
      }),
      state,
    );
    const ev = state.atoms['div.share.12by3']!.misconceptions['unequal_groups_unmonitored'];
    expect(ev!.evidence).toBeCloseTo(2 * learning.feedback.counterexampleReductionFactor, 5);
  });
});

// ---------------------------------------------------------------------------
// Mastery tier (D13) & mastery states
// ---------------------------------------------------------------------------

describe('mastery tier', () => {
  const strongAtom = {
    channels: { conceptInteractive: beta(40, 1, 39), conceptVisual: beta(40, 1, 39) },
    support: { minimumHelpfulHint: null, independentSuccesses: 6, scaffoldedSuccesses: 2 },
  };

  it('fluent requires stable scheduler retrieval for tagged fact atoms', () => {
    let state = withAtom(createEmptyLearnerState('p1'), 'money.total.grouped', strongAtom);
    state = withAtom(state, 'bonds.to10.7plus3', strongAtom);
    const stable = makeModel({ schedulerState: () => 'secure' });
    const unstable = makeModel({ schedulerState: () => 'learning' });
    const unknown = makeModel();
    expect(stable.masteryTier('totalling', state)).toBe('fluent');
    expect(unstable.masteryTier('totalling', state)).toBe('consolidating');
    expect(unknown.masteryTier('totalling', state)).toBe('consolidating');
  });

  it('unknown skill tags default to the safest tier', () => {
    const model = makeModel();
    expect(model.masteryTier('unheard-of', createEmptyLearnerState('p1'))).toBe('learning');
  });
});

describe('atom mastery state mapping', () => {
  it('walks NotIntroduced → Introduced → ConceptSecure and flags Repair', () => {
    const model = makeModel();
    const empty = createEmptyLearnerState('p1');
    expect(model.atomMasteryState('div.share.12by3', empty)).toBe('NotIntroduced');

    const introduced = withAtom(empty, 'div.share.12by3', {
      channels: { conceptInteractive: beta(3, 1, 2) },
      support: { minimumHelpfulHint: 2, independentSuccesses: 1, scaffoldedSuccesses: 1 },
    });
    expect(model.atomMasteryState('div.share.12by3', introduced)).toBe('Introduced');

    const secure = withAtom(empty, 'div.share.12by3', {
      channels: { conceptInteractive: beta(12, 1, 11), conceptVisual: beta(12, 1, 11) },
      support: { minimumHelpfulHint: null, independentSuccesses: 6, scaffoldedSuccesses: 2 },
    });
    expect(model.atomMasteryState('div.share.12by3', secure)).toBe('ConceptSecure');

    const repair = withAtom(empty, 'div.share.12by3', {
      channels: { conceptInteractive: beta(12, 1, 11) },
      support: { minimumHelpfulHint: null, independentSuccesses: 6, scaffoldedSuccesses: 2 },
      misconceptions: { unequal_groups_unmonitored: { evidence: 2.5, lastSeenDay: 1 } },
    });
    expect(model.atomMasteryState('div.share.12by3', repair)).toBe('Repair');
  });
});

// ---------------------------------------------------------------------------
// Parent summary
// ---------------------------------------------------------------------------

describe('parent summary', () => {
  it('reports the content ceiling only with evidence across the curriculum and durable facts', () => {
    const model = makeModel({ schedulerState: () => 'maintenance' });
    let state = createEmptyLearnerState('p1');
    for (const atom of atoms) {
      expect(model.summariseProgress(state).currentContentSecure).toBe(false);
      state = withAtom(state, atom.id, {
        channels: { conceptInteractive: beta(12, 1, 11), conceptVisual: beta(12, 1, 11) },
        support: { minimumHelpfulHint: null, independentSuccesses: 6, scaffoldedSuccesses: 0 },
      });
    }
    expect(model.summariseProgress(state).currentContentSecure).toBe(true);
    expect(makeModel({ schedulerState: () => 'learning' })
      .summariseProgress(state).currentContentSecure).toBe(false);
    const repair = withAtom(state, atoms[0]!.id, {
      ...state.atoms[atoms[0]!.id], misconceptions: { regroup: { evidence: 3, lastSeenDay: 1 } },
    });
    expect(model.summariseProgress(repair).currentContentSecure).toBe(false);
  });

  it('emits plain-language keys per domain, no numbers, no comparisons', () => {
    const model = makeModel();
    const state = withAtom(createEmptyLearnerState('p1'), 'div.share.12by3', {
      channels: { conceptInteractive: beta(3, 1, 2) },
      support: { minimumHelpfulHint: null, independentSuccesses: 1, scaffoldedSuccesses: 1 },
    });
    const summary = model.summariseProgress(state);
    expect(summary.perDomain.length).toBeGreaterThan(0);
    for (const domain of summary.perDomain) {
      for (const key of [
        domain.labelKey,
        ...domain.secure,
        ...domain.growing,
        ...domain.findingHard,
        ...domain.secureExamples,
        ...domain.growingExamples,
        ...domain.findingHardExamples,
      ]) {
        expect(key).toMatch(
          /^parent\.((summary|example)\.(counting|bonds|addsub|mult|div|place|money|fractions)\.(secure|growing|findingHard)|domain\.(counting|bonds|addsub|mult|div|place|money|fractions))$/,
        );
      }
      // Every example is paired 1:1 with its label — no orphan examples,
      // and never more examples than labels.
      expect(domain.secureExamples.length).toBe(domain.secure.length);
      expect(domain.growingExamples.length).toBe(domain.growing.length);
      expect(domain.findingHardExamples.length).toBe(domain.findingHard.length);
    }
  });

  it('interprets a decline from its context, never by asking the child', () => {
    // Struggled first (support was delivered), then put it down: not-confident.
    expect(
      classifyDecline(
        makeRecord({
          correct: false,
          scored: false,
          completionState: 'declined',
          hints: [{ stage: 1, atMs: 0, requested: true, kind: 'ladder' }],
        }),
      ),
    ).toBe('notConfident');
    // Put down cold on something unfamiliar: not ready for it yet.
    expect(
      classifyDecline(
        makeRecord({
          correct: false,
          scored: false,
          completionState: 'declined',
          contextNovelty: 'new-values',
        }),
      ),
    ).toBe('notReady');
    // Put down cold on practised ground: not interested right now.
    expect(
      classifyDecline(
        makeRecord({ correct: false, scored: false, completionState: 'declined' }),
      ),
    ).toBe('notInterested');
  });

  it('accumulates declines on the atom without touching its concept evidence', () => {
    const model = makeModel();
    let state = createEmptyLearnerState('p1');
    state = model.processEvidence(
      makeRecord({ correct: false, scored: false, completionState: 'declined', gameDay: 2 }),
      state,
    );
    state = model.processEvidence(
      makeRecord({
        correct: false,
        scored: false,
        completionState: 'declined',
        gameDay: 3,
        hints: [{ stage: 1, atMs: 0, requested: true, kind: 'ladder' }],
      }),
      state,
    );
    const atom = state.atoms['div.share.12by3'];
    expect(atom?.declines).toEqual({
      total: 2,
      notConfident: 1,
      notReady: 0,
      notInterested: 1,
      lastDay: 3,
    });
    // The decline never moves the maths evidence: no channel got an update.
    expect(Object.keys(atom?.channels ?? {})).toEqual([]);
  });

  it('lists a domain as resting when its atom was recently declined', () => {
    const model = makeModel();
    let state = createEmptyLearnerState('p1');
    state = model.processEvidence(
      makeRecord({ correct: false, scored: false, completionState: 'declined', gameDay: 3 }),
      state,
    );
    const summary = model.summariseProgress(state);
    expect(summary.restingDomains).toContain('parent.domain.div');
  });

  it('an atom in Repair reports as finding-hard, not as growing', () => {
    const model = makeModel();
    const repair = withAtom(createEmptyLearnerState('p1'), 'div.share.12by3', {
      channels: { conceptInteractive: beta(12, 1, 11) },
      support: { minimumHelpfulHint: null, independentSuccesses: 6, scaffoldedSuccesses: 2 },
      misconceptions: { unequal_groups_unmonitored: { evidence: 2.5, lastSeenDay: 1 } },
    });
    const summary = model.summariseProgress(repair);
    const div = summary.perDomain.find((d) => d.domain === 'div');
    expect(div).toBeDefined();
    expect(div!.findingHard).toContain('parent.summary.div.findingHard');
    expect(div!.findingHardExamples).toContain('parent.example.div.findingHard');
    // Repair is a distinct message to the grown-up — it must not double-count
    // as "growing", or the tricky signal disappears into the optimistic one.
    expect(div!.growing).not.toContain('parent.summary.div.growing');
  });
});

// ---------------------------------------------------------------------------
// Determinism & hygiene
// ---------------------------------------------------------------------------

describe('determinism & hygiene', () => {
  it('replaying the same evidence stream yields deep-equal state', () => {
    const model = makeModel();
    const records = [
      makeRecord({ correct: true, gameDay: 1 }),
      makeRecord({ correct: false, gameDay: 2, errorType: 'unequal_groups_unmonitored' }),
      makeRecord({ correct: true, gameDay: 3, representation: 'symbolic' }),
    ];
    const run = () =>
      records.reduce((s, r) => model.processEvidence(r, s), createEmptyLearnerState('p1'));
    expect(JSON.parse(JSON.stringify(run()))).toEqual(JSON.parse(JSON.stringify(run())));
  });

  it('processEvidence never mutates its input state', () => {
    const model = makeModel();
    const state = createEmptyLearnerState('p1');
    const snapshot = JSON.stringify(state);
    model.processEvidence(makeRecord({ correct: true }), state);
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it('owned source files contain no diagnosis-label substrings', () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const files = [
      'src/core/learner/beta.ts',
      'src/core/learner/learnerModel.ts',
      'src/core/learner/accessModel.ts',
      'src/core/feedback/diagnosis.ts',
      'src/core/feedback/planner.ts',
      'src/content/misconceptions.ts',
      'src/content/strings/en-GB/feedback.ts',
    ];
    // Assembled from parts so this test file itself stays clean.
    const banned = ['dys' + 'lexia', 'dys' + 'calculia', 'ad' + 'hd', 'aut' + 'ism', 'maths' + 'Age', 'overall' + 'Level'];
    for (const file of files) {
      const src = readFileSync(join(here, '..', file), 'utf8').toLowerCase();
      for (const term of banned) {
        expect(src.includes(term.toLowerCase()), `${file} contains ${term}`).toBe(false);
      }
    }
  });

  it('scaffoldFor fades A → D with evidence', () => {
    const model = makeModel();
    const empty = createEmptyLearnerState('p1');
    expect(model.scaffoldFor('div.share.12by3', empty)).toBe('A');
    const strong = withAtom(empty, 'div.share.12by3', {
      channels: { conceptInteractive: beta(20, 1, 19) },
      support: { minimumHelpfulHint: null, independentSuccesses: 5, scaffoldedSuccesses: 0 },
    });
    expect(model.scaffoldFor('div.share.12by3', strong)).toBe('D');
  });

  it('betaMean of the prior is one half — no head start for anyone', () => {
    expect(betaMean(makeBeta())).toBeCloseTo(0.5, 10);
  });
});

// ---------------------------------------------------------------------------
// Scheduler baseline persistence (adaptive-retrieval D6)
// ---------------------------------------------------------------------------

describe('scheduler baseline persistence (D6)', () => {
  it('accumulates eligible RT samples and pace samples into the learner state', () => {
    const model = makeModel();
    let state = createEmptyLearnerState('p1');
    state = model.processEvidence(makeRecord({}), state);
    // Clean scored success: eligible for the RT baseline; pace always counts.
    expect(state.rtSamples?.['drag|drag']).toHaveLength(1);
    expect(state.rtSamples?.['drag|drag']?.[0]).toBeCloseTo(Math.log(5500), 10);
    expect(state.paceSamplesMs).toEqual([5500]);
    // Hinted success: pace sample yes, RT baseline no (D6 eligibility).
    state = model.processEvidence(makeRecord({ assistLevel: 2 }), state);
    expect(state.rtSamples?.['drag|drag']).toHaveLength(1);
    expect(state.paceSamplesMs).toHaveLength(2);
  });

  it('caps the rolling windows at the tuning sizes', () => {
    const model = makeModel();
    let state = createEmptyLearnerState('p1');
    for (let i = 0; i < 60; i++) {
      state = model.processEvidence(makeRecord({ gameDay: 1 + (i % 5) }), state);
    }
    expect(state.rtSamples?.['drag|drag']).toHaveLength(learning.scheduler.rtSampleCap);
    expect(state.paceSamplesMs).toHaveLength(learning.scheduler.paceSampleWindow);
  });
});
