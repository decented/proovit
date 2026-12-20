/**
 * The tuning registry — every tunable constant in one discoverable place.
 *
 * Two clearly separated halves:
 *   - `learning`: learning-core constants. Each value is a TUNABLE HYPOTHESIS
 *     from the implementation briefs in docs/briefs/ (which cite the
 *     deep-research reports); none is a validated norm. Changing one is a
 *     one-line edit here, never an engine change.
 *   - `feel`: gameplay/presentation values — camera, movement, day pacing,
 *     visitors, payments, animation, palette, sound.
 *
 * The learning-model parameter set is versioned; `modelVersion` is stamped on
 * every evidence record so historic records stay interpretable after tuning.
 */

export const modelVersion = 'lm-1.1.0';

/** Hard floors — accessibility limits that must never be tuned downward. */
export const floors = {
  minTargetPx: 48, // WCAG 2.2 / platform minimum hit target
  contrastMinText: 4.5, // WCAG AA text contrast
  contrastMinUi: 3.0, // WCAG AA non-text contrast
} as const;

export const learning = {
  /** Spaced-retrieval scheduler (briefs/adaptive-retrieval-and-fact-retention.md) */
  scheduler: {
    decayBase: 0.9,
    targetRecall: 0.86,
    targetRecallBand: [0.82, 0.9] as const,
    elevatedTargetRecall: 0.92,
    errorRateThreshold: 0.35,
    hintRateThreshold: 0.4,
    minStabilityDays: 0.15,
    maxStabilityDays: 365,
    maxIntervalDays: 90,
    postErrorMaxIntervalDays: 1,
    intervalJitterRange: [0.9, 1.1] as const,
    recallClamp: [0.01, 0.999] as const,
    qualityUnhinted: 1.0,
    qualitySelfCorrected: 0.85,
    qualityHinted: 0.55,
    qualityWrong: 0.0,
    rtPenaltySlope: 0.08,
    rtBonusSlope: 0.02,
    rtFactorClamp: [0.8, 1.04] as const,
    rtMinObservations: 8,
    rtMadFloor: 0.12,
    rtMadScale: 1.4826, // MAD→σ consistency constant (mathematical, not a hypothesis)
    difficultyErrorRate: 0.08,
    difficultyRtRate: 0.015,
    difficultyClamp: [0.05, 0.95] as const,
    growthBase: 0.65,
    growthDifficultyWeight: 0.55,
    challengeExponent: 0.35,
    challengeClamp: [0.5, 1.5] as const,
    growthClamp: [1.05, 2.4] as const,
    postErrorDamping: 0.7,
    lapseBase: 0.55,
    lapseRecallWeight: 0.25,
    lapseClamp: [0.28, 0.52] as const,
    initialStabilityFirstSuccessDays: 0.5,
    initialStabilityEncodedDays: 0.75,
    siblingPriorStabilityDays: 0.75,
    // D10 placement: an atom demonstrated fluently while the learner model is
    // still discovering enters the scheduler with an estimated stability
    // instead of the encoding floor — otherwise a child is re-taught what they
    // just showed they knew. Deliberately modest: this is one observation, so
    // it buys a few days' delay, not mastery. A tunable hypothesis.
    discoveryFluentStabilityDays: 3,
    /** Response-time z above which a success reads as working it out, not recall. */
    discoveryFluentRtZMax: 0.5,
    encodingIntervening: [3, 5] as const,
    remediationRelatedGap: [1, 3] as const,
    remediationExactGapItems: [3, 7] as const,
    remediationExactMinDelayMs: 120_000,
    teachingModeFailures: 2, // within teachingModeWindow exposures
    teachingModeWindow: 3,
    sessionShareDue: [0.55, 0.65] as const,
    sessionShareFragile: [0.15, 0.2] as const,
    sessionShareNew: [0.1, 0.2] as const,
    sessionShareTransfer: [0.1, 0.15] as const,
    maxNewCuesPerSession: 4,
    maxScoredAttemptsPerCue: 2,
    warmupCount: 2,
    /** Concepts met but not yet secure, kept in every session until they are
     *  (progression slice 1): spaced review alone starved them. */
    acquiringConceptsPerSession: 2,
    warmupRecallThreshold: 0.92,
    backlogDueItemCap: 20,
    masteryLearningMaxStabilityDays: 7,
    masterySecureStabilityDays: 14,
    masteryDurableStabilityDays: 45,
    masteryMaintenanceStabilityDays: 120,
    // Mastery evidence requirements (see brief D11 / constants footnote)
    consolidatingDelayedSuccesses: 3,
    consolidatingDistinctDates: 2,
    secureUnhintedDelayedSuccesses: 4,
    secureSpanDays: 7,
    secureMaxRecentFailures: 1, // in last 5 reviews
    durableUnhintedDelayedSuccesses: 6,
    durableSpanDays: 30,
    durableLongGapDays: 14,
    newItemScoreWeights: {
      prereq: 0.35,
      structural: 0.25,
      curriculum: 0.2,
      difficultyFit: 0.15,
      novelty: 0.05,
    },
    recentOutcomesWindow: 20,
    rtSampleCap: 50, // rolling ln(rt) samples kept per D6 baseline key (memory bound)
    paceSampleWindow: 30, // rolling activity durations kept for the pace estimate
    defaultActivityMinutes: 1.25, // pace prior until per-child duration history exists
    newItemTargetDifficulty: 0.3, // centre of the D13 difficultyFit score
  },

  /** Learner model (briefs/adaptive-learner-discovery-lightweight-hybrid.md) */
  learner: {
    priorAlpha: 1.0,
    priorBeta: 1.0,
    /** How many game-days a "not today" keeps its domain listed as resting
     *  in the grown-up's summary (G-13). */
    restingWindowDays: 7,
    relatedPriorBoost: 0.5,
    relatedPriorThreshold: 0.7,
    conservativeZ: 1.28,
    weightCleanIndependent: 1.0,
    weightAfterGeneralPrompt: 0.55,
    weightAfterSpecificHint: 0.25,
    weightAfterReveal: 0.0,
    weightCleanErrorNegative: 0.85,
    prereqPropagationWeight: 0.2,
    stepUpLowerBound: 0.75,
    cleanSuccessesForStepUp: 3,
    stepUpContextSpread: 2,
    scaffoldRestoreFailures: 2,
    learningUpperBound: 0.55,
    learningMinIndependent: 3,
    fluentLowerBound: 0.85,
    fluentMinIndependent: 5,
    mixInstructional: 0.7,
    mixUncertainty: 0.2,
    mixStretch: 0.1,
    discoveryInfoWeightMultiplier: 2.0,
    discoveryObservationTarget: 16,
    maxStretchProbesPerSession: 1,
    /** Clean scored items before the session may offer its stretch probe —
     *  a look past the frontier is earned by cruising, never an opener. */
    stretchProbeMinScored: 3,
    guessLatencyFloorMs: 800,
    latencyBaselineEwma: 0.3,
    staleEvidenceDecayPerIdleDay: 0.02,
    maxAtomChannelsPerEvent: 6,
    maxCandidateTasksScored: 100,
    interruptedReliability: 0.5,
    immediateRepeatReliability: 0.25,
    transferConceptSpillover: 0.5,
    misconceptionFloor: 0.05,
  },

  /** Curriculum structure (briefs/developmental-progression.md) */
  curriculum: {
    prereqRecallFloor: 0.85,
    criticalPrereqReviewTarget: 0.9,
    conceptIntroducedSuccesses: 4,
    conceptIntroducedWindow: 5,
    conceptSecureAccuracy: 0.8,
    conceptSecureWindow: 12,
    minRepresentations: 2,
    minProblemForms: 2,
    factAcquiredAccuracy: 0.9,
    factAcquiredWindow: 20,
    fluentAccuracy: 0.95,
    fluentMedianLatencyMs: 3500, // advisory only; disabled when access-needs flags set
    fluentP90LatencyMs: 6000, // MTC compatibility reference, never a mastery definition
    durableRecallAt21d: 0.9,
    durableGapDays: [7, 21] as const,
    transferSecureAccuracy: 0.8,
    transferSecureInstances: 4,
    repairTriggerConceptErrors: 2,
    repairProbeWindow: 3,
    repairMisconceptionSessions: 2,
    sessionMixDue: 0.6,
    sessionMixAcquisition: 0.25,
    sessionMixTransfer: 0.15,
    reviewLoadCap: 0.6,
    reviewLoadSessions: 3,
    newFactItemsPerSession: 3,
    newFactItemsPerSessionMax: 6,
    interleaveAccuracyGate: 0.8,
    representationSamplingRate: 0.2,
    frustrationErrorCount: 2,
    frustrationSuccessInserts: 2,
    priorityWeights: {
      retrievalRisk: 0.45,
      prereqUrgency: 0.25,
      misconceptionRisk: 0.15,
      transferNeed: 0.1,
      learnerChoice: 0.05,
    },
    learnerChoiceBonusMax: 0.05,
    milestoneUnhintedSpacedSuccesses: 6,
    milestoneMinSessions: 3,
    milestoneConfirmDelayDays: 2,
  },

  /**
   * The times-table ladder (progression slice 1). The ORDER is curriculum
   * content (`tableSteps` in @content/atoms); these are the evidence bars.
   * Speed never counts anywhere here.
   */
  tables: {
    /** "Most" of the current table: the share of its facts (×2 to ×12) that
     *  must be right without help on `secureDays` different days before the
     *  next step opens. 2/3 of eleven is eight facts. */
    secureShare: 2 / 3,
    secureDays: 2,
    /** "Known for now": this many of a table's facts answered right, without
     *  help, the very first time they were met — a hard one among them. */
    knownFirstTries: 3,
    /** A fact is a hard one when its other factor is at least this (×10 is
     *  always easy: it is the first table). */
    hardFactorMin: 6,
    /** "Have a go?" table probes per day at most (each one has "Not today"). */
    probesPerSession: 2,
    /** New facts a day kept for the tables the next step waits on (open, not
     *  yet shown), ahead of other new facts such as addition within 20
     *  (N-63). Inside the daily new-fact limit and the review-load pause. */
    ladderNewFactsPerSession: 1,
    /** Until the tens are shown (only the ladder's first step open), an
     *  equal-groups, array or sharing job stays small: one of its numbers is
     *  a group of 2, 5 or 10 and the whole is at most 20 (N-63). Probes and
     *  facts the scheduler asks for are not touched. */
    firstStepGroupSizes: [2, 5, 10] as readonly number[],
    firstStepMaxTotal: 20,
  },

  /** Manipulatives / minigames (briefs/digital-manipulatives-and-transfer.md) */
  manipulatives: {
    stageWindowTrials: 6,
    stageAdvanceCorrectOf6: 5,
    stageAdvanceUnassistedOf5: 4,
    independentMaxAssistLevel: 2,
    maxRepeatMisconceptionOf5: 1,
    latencyAdvanceRatio: 1.25,
    bridgeItemsRequired: 1,
    surfaceVariantsRequired: 2,
    delayedCheckMinHours: 24,
    delayedCheckMaxHours: 72,
    regressErrorsCount: 2, // within regressErrorsWindow trials
    regressErrorsWindow: 3,
    regressStrongAssistCount: 2, // within regressStrongAssistWindow trials
    regressStrongAssistWindow: 4,
    scaffoldRemovalMaxAccuracyDropPct: 15,
    rapidPlacementCount: 4,
    rapidPlacementWindowMs: 5000,
    motorSnapRadiusPx: 32,
    pieceSizePx: 64,
    maxDragClassesNovice: 2,
    maxDragClassesSecure: 4,
    maxAnswerOptionsNovice: 3,
    maxAnswerOptionsSecure: 6,
    inactivityPromptBaseMs: 15_000,
    equalityOverlayMode: 'on_commit' as const,
    /** Double-tap guard on the commit control: presses closer together than
     *  this are one motor action, never a deliberate repeat commit. */
    commitDebounceMs: 600,
    /** Rolling StageEngine trial history kept per atom in the learner state
     *  (decideStage reads at most the last 8; extra headroom for filtering). */
    stageTrialHistoryCap: 12,
  },

  /** Feedback & misconceptions (briefs/misconceptions-and-corrective-feedback.md) */
  feedback: {
    probeAfterMatchingErrors: 2,
    misconceptionProbableMinTasks: 3,
    misconceptionProbableMinContexts: 2,
    misconceptionProbableThreshold: 0.7,
    counterexampleReductionFactor: 0.4,
    misconceptionDecayHalfLifeSessions: 6,
    slipPriorMasteryFloor: 0.8,
    rapidGuessLatencyMs: 1000,
    rapidGuessRepeatCount: 3,
    hintOfferInactivityMs: 10_000,
    ladderStepPerError: 1,
    wheelSpinAttemptLimit: 3,
    maxProbesPerMisconceptionPerSession: 2,
    explorationRate: 0.1,
    inputAnomalyEvidenceWeight: 0.0, // structural (report acceptance criterion)
    consolidatingNudgeAfterActivities: 1,
    fluentSurfaceAtSettlement: true, // structural (farm-park-game-design.md §4.5 safety net)
    /** Hand-written diagnosis likelihoods (misconceptions brief D2) — calibration pass pending. */
    diagnosis: {
      priors: {
        mastered_slip: 0.08,
        not_yet_established: 0.3,
        misconception: 0.12,
        procedural_bug: 0.05,
        guess: 0.08,
        interface_difficulty: 0.1,
        language_barrier: 0.05,
        retrieval_weak: 0.12,
        fluency_gap: 0.1,
      },
      slipBoost: 5,
      slipSelfCorrectBoost: 3,
      notYetShrinkOnMastery: 0.2,
      ruleMatchBoost: 8,
      ruleEvidenceBoostPerUnit: 4,
      interfaceBoost: 5,
      guessBoost: 5,
      languageBoost: 4,
      retrievalFactBoost: 2,
      minDragCancellationsForInterface: 2,
    },
  },

  /** Task generator (briefs/automated-item-generation-and-qa.md) */
  generator: {
    maxRuntimeRegenAttempts: 3,
    curatedFallbacksPerTemplate: 2, // structural minimum
    propertyTestCasesPerTemplate: 500,
    recentScenarioWindow: 10,
    maxSameContextStreak: 2,
    maxFamilyShareRecent: 0.1,
    familyShareWindow: 50,
    unknownPositionMaxRepeat: 2,
    // N-57: how many of the child's most recent answers the generator
    // remembers (persisted on the learner state) and steers new numbers away
    // from when a template leaves it a choice.
    recentAnswerWindow: 8,
    optionCount: 3,
    numericDistractorMinGap: 1, // structural
    provisionalDifficultySE: 1.0,
    defectLogMaxEntries: 200,
    settlementAmountMaxCoreMinor: 2000, // £20.00 in pence — core-tier daily cap
  },

  /** A world offers one optional fresh application, with a bounded local
   * look-back. No invitation needs the full evidence history. */
  adventures: {
    recentRecords: 80,
    maxLoosePieces: 20,
    seedTries: 8,
    planMinutes: 10,
    projectsBetweenFocus: 1,
    maxFocusedPerVisit: 3,
    revealAfterMisses: 3,
  },

  /** Evidence instrumentation (briefs/measuring-durable-learning-and-transfer.md
   *  + adaptive-learner-discovery-full-hybrid.md) */
  evidence: {
    schemaVersion: 1,
    delayedRecallMinIntervalS: 86_400,
    longDelayMarkerS: 604_800,
    immediateRepeatWindowS: 120,
    selfCorrectWindowMs: 2000,
    misconceptionMinObservations: 2,
    contextHistoryLength: 10,
    latencyBaselineWindow: 20,
    confidencePromptEnabled: false,
    evidenceLogSoftCap: 100_000,
    evidenceFlushBatch: 20,
    eventRetentionMaxPerProfile: 20_000,
    eventStorageBudgetMB: 10,
    snapshotWriteBudgetMs: 100,
  },

  /** Accessibility & equitable adaptation (briefs/accessibility-and-equitable-adaptation.md) */
  accessibility: {
    minTargetPx: floors.minTargetPx,
    defaultTargetPx: 64,
    targetSpacingPx: 8,
    worldPickRadiusPx: 24,
    holdToHearMs: 400,
    ttsRate: 0.9,
    /** Pause between cancelling one sentence and asking for the next, ms. */
    ttsRestartGapMs: 80,
    /** A voice that has not started by now is treated as broken, ms. */
    ttsStartTimeoutMs: 3000,
    /**
     * Backstop for browsers that never fire the end of a spoken line: the
     * request finishes anyway after base + per-character time (divided by
     * the rate), so the music never stays dipped (N-84).
     */
    ttsEndBackstopBaseMs: 4000,
    ttsEndBackstopMsPerChar: 120,
    /** Voices tried for one sentence before captions take over. */
    ttsMaxAttempts: 3,
    textBasePx: 18,
    textScaleSteps: [1.0, 1.25, 1.5] as const,
    easierReadingLineHeight: 1.7,
    easierReadingLetterSpacingEm: 0.06,
    easierReadingWordSpacingEm: 0.16,
    accessEvidenceMinTasks: 2,
    accessEvidenceMinOccasions: 2,
    accessEvidenceDecayHalfLifeDays: 14,
    dragNearMissOfferThreshold: 3,
    replayOfferThreshold: 2,
    offerCooldownDays: 7,
    accessDiscountMax: 0.5,
    accessConfidenceCredible: 0.7,
    latencyBaselineEwmaAlpha: 0.2,
    slowResponseZ: 1.5,
    /** Functional access-observation dynamics (accessModel). */
    accessModel: {
      priorDifficultyProbability: 0.2,
      difficultyStep: 0.3,
      easeStep: 0.15,
      confidencePerEvent: 0.15,
      ungatedConfidenceCap: 0.5,
    },
  },

  /** Session / motivation (briefs/motivation-and-session-structure.md) */
  session: {
    /**
     * The morning is a MATRIX now: every unlocked habitat needs feeding,
     * water and mucking out daily, plus egg collection in laying habitats
     * (starter farm, two pens: 2×3 + 1 = 7). This constant is the starter-farm total,
     * kept for sizing checks; the real list is built per day from the
     * unlocked habitats.
     */
    choresPerDay: 7,
    mathsDecisionsPerDayMin: 6,
    mathsDecisionsPerDayMax: 18,
    newIdeasPerDayMax: 1,
    choiceMenuMinCandidates: 2, // structural
    invitationReofferMax: 1,
    closureOffersPerDayMax: 2,
    optionalTaskExperienceCap: 3,
    strategyFeedbackFadeVoluntarySelections: 2,
    celebrationMilestonesOnly: true, // structural
    frustrationExitThreshold: 2,
    boredomFluentRunThreshold: 3,
    rawEventRetentionDays: 7,
    aggregateRetentionDays: 90,
  },

  /**
   * Bounds on the optional BYOK model features. These cap a household's bill
   * and keep Pip a farm hand rather than a chat app.
   */
  ai: {
    /** Questions Pip will answer in one game-day. */
    askTurnsPerDayMax: 12,
    /** Hard ceiling on generated reply length, in characters. */
    replyMaxChars: 220,
    maxTokens: 120,
    temperature: 0.4,
    requestTimeoutMs: 12_000,
  },
} as const;

export const feel = {
  factoryStepMs: 520,
  /** Camera (farm-park-game-design.md §5.2): dolly arc, no free orbit. */
  camera: {
    minDistance: 4, // over-the-shoulder end of the dolly
    maxDistance: 26, // near-overhead overview end
    startDistance: 9,
    minPitchDeg: 18, // pitch at closest zoom
    maxPitchDeg: 72, // pitch at furthest zoom
    followSmoothing: 0.08, // per-frame lerp factor toward target
    zoomSmoothing: 0.15,
    wheelZoomSpeed: 0.0022, // distance units per wheel delta
    pinchZoomSpeed: 0.02,
    reducedMotionFollowSmoothing: 0.045,
  },

  /** Keeper movement and input. */
  movement: {
    tapMaxMovePx: 9,
    tapMaxMs: 450,
    walkSpeed: 3.4, // m/s
    runThresholdDistance: 6, // tap further than this → brisk pace
    briskSpeed: 4.6,
    turnSmoothing: 0.18,
    arriveRadius: 0.35,
    joystickDeadZone: 0.18,
    tapMoveMarkerMs: 650, // ground marker visibility
    /**
     * People are solid to each other (N-55). A body is a circle: the keeper's
     * is `keeperRadiusM` (also what scenery is measured against), a visitor's a
     * little smaller so a family walking two abreast does not shove itself apart.
     */
    keeperRadiusM: 0.3,
    visitorRadiusM: 0.26,
    /**
     * Giving way. A visitor pinned for this long steps aside for a moment
     * and goes on; if the way is still no nearer after `giveWayGhostSeconds`
     * it walks through for `giveWayGhostHoldSeconds` so nobody ever freezes for
     * good. Nothing a visitor does moves the keeper.
     */
    giveWayStuckSeconds: 1.5,
    giveWaySidestepSeconds: 0.9,
    giveWayGhostSeconds: 4,
    giveWayGhostHoldSeconds: 1.2,
    /** A visitor making room for another keeps this far inside the path's edge (a boot is ~0.22m, and the gravel wanders). */
    visitorPathMarginM: 0.4,
    /**
     * Animals are solid too (N-83), but softly: they steer round each other
     * and are eased apart, never hard-blocked, so nobody jams at a trough.
     * Each species' body is a circle this big (metres). Two neighbours at a
     * trough stand 1.18m apart (big) or 0.78m (small), so a pair's radii
     * must add up to less than that.
     */
    animalRadiusM: {
      goat: 0.42, sheep: 0.42, donkey: 0.5, rabbit: 0.24, 'guinea-pig': 0.2,
      chicken: 0.2, cockerel: 0.22, duck: 0.22,
    } as Record<string, number>,
    /** Any other animal. */
    animalRadiusDefaultM: 0.3,
    /**
     * Against fences and props an animal measures no more than this: the
     * end places at a trough stand 0.85m from the fence line, and a goat's
     * circle is about its middle, not its nose.
     */
    animalSceneryRadiusMaxM: 0.3,
    /**
     * How readily an animal gives way when two overlap (0 never, 1 fully),
     * by what it is doing. The one walking somewhere on purpose (to the
     * trough) pushes the one standing about out of its way, so a trough is
     * never blocked.
     */
    animalGive: { idle: 1, wander: 1, greeting: 0.6, toTrough: 0.25, eating: 0.25 } as Record<string, number>,
    /**
     * Animals make way for the keeper, who is never stopped by them. Inside
     * this margin beyond touching, an animal drifts clear at this pace; in
     * front of a keeper on the move it goes mostly sideways (share), out of
     * the path rather than ahead of it.
     */
    animalYieldMarginM: 0.2,
    animalYieldSpeedMps: 1.4,
    animalYieldSideways: 0.75,
    /** A stroll that has got no nearer for this long is over where it stands. */
    animalStuckSeconds: 1.2,
    /** Nor does a stroll go on for ever, whatever is in the way. */
    animalWanderMaxSeconds: 12,
    /** A walk to the trough that is still blocked after this long eats where it is. */
    animalTroughMaxSeconds: 10,
  },

  /**
   * How a person's arm reaches for a point (N-83): the hand on the side of
   * the thing, kept in a cone in front of that shoulder, never too close to
   * the body, the elbow always bending out and down. Directions are in the
   * body's own frame: out to the hand's side, up, forward.
   */
  reach: {
    /** The middle of the cone the hand may go in (out, up, forward), and how wide it opens (degrees either side). */
    coneAxis: [0.35, -0.45, 1] as const,
    coneHalfDeg: 72,
    /** The hand comes no nearer the shoulder than this share of the arm's length. */
    minShare: 0.5,
    /** How far past the body's middle the hand may cross, as a share of the shoulder's distance from it. */
    crossShare: 0.35,
    /**
     * Where the elbow points (out, up, forward): out and down, never back,
     * so the forearm comes round in front of the body, not through it. The
     * solve always bends towards this, so the elbow never inverts.
     */
    elbowPole: [1, -0.85, 0.05] as const,
    /** The hand keeps this far (model units) outside the chest and the head. */
    bodyMargin: 0.035,
    /** A petting reach waits until the keeper faces within this many radians of the stance… */
    faceFirstRad: 0.35,
    /** …and eases the hand out over this long (seconds), rather than snapping to it. */
    easeInSeconds: 0.45,
  },

  /**
   * Direct-manipulation feel for in-world chore stages.
   *
   * Every value here is a versioned hypothesis to be changed from playtest
   * evidence and device profiling — never from folklore — EXCEPT the three
   * marked BINDING, which protect touch accuracy, perceived quantity and the
   * accessibility floor and are not tunable.
   */
  interaction: {
    dragSlopPx: 8, // movement before a press becomes a drag
    pickupScale: 1.06,
    pickupMs: 70,
    followSmoothing: 0, // precision objects track the pointer exactly
    softTargetExpansionPx: 12, // invisible drop-acceptance margin; art unchanged
    snapMs: 180,
    snapEase: [0.2, 0.8, 0.2, 1] as const,
    snapOvershoot: 0.02,
    rejectMs: 150,
    rejectBumpPx: 6,
    stableStateMs: 350, // stillness before an arrangement is recorded as evidence
    commitUndoGraceMs: 1000,
    resolveMs: 600, // causal closure, not a reward ceremony
    cameraMoveDuringManipulation: 0, // BINDING — protects touch accuracy
    shakeDuringReasoningPx: 0, // BINDING — never mathematically informative
    proxyMinTargetPx: 48, // BINDING — accessibility floor
    reducedMotionOutlineMs: 300,
  },

  /**
   * How each kind of piece HANDLES in the 3D job rooms: a carrot dangles and
   * swings, an egg wobbles as it settles, water sloshes, a scoop thuds.
   *
   * All of it is SECONDARY motion (rotation, squash, the water surface). The
   * carried piece's position still tracks the pointer exactly. Everything comes
   * to rest within `settleMaxMs` of the drop (snap and settle together; a carry
   * swing within that long of the hand stopping) and ends in exactly the resting
   * pose reduced motion reaches at once; none of it depends on right or wrong.
   * Hypotheses to tune from playtest and device evidence.
   *
   * Per class: `swing*` is the carry pendulum (tilt lags the pointer's
   * acceleration, bounded by `swingMaxDeg`), `squash`/`rock*` the landing
   * settle (squash peak as a fraction of height, rock peak in degrees, both as
   * damped oscillations with a frequency and a decay time constant), `slosh*`
   * the water surface (water only).
   */
  handling: {
    settleMaxMs: 450, // from the drop: the snap AND the settle are over by then; a carry swing is gone this long after the hand stops
    carryBlendMs: 90, // time for the carry pose to come on after a pickup
    pointerSmoothMs: 30, // low-pass on the pointer velocity the swing is driven by
    accelMax: 28, // m/s^2: a flick is clamped so the swing stays bounded
    containerNudgeScale: 0.985, // every landing dips its container by this, for every class alike
    containerNudgeMs: 120,
    classes: {
      // A carrot: carried by its greens so the root dangles; lands laid flat, rocking twice.
      root: {
        poseDeg: 55,
        swingMaxDeg: 28,
        swingHz: 1.9,
        swingDamping: 0.2,
        swingGain: 0.018,
        squash: 0.04,
        squashHz: 6,
        squashTauMs: 60,
        rockDeg: 14,
        rockHz: 8.5,
        rockTauMs: 85,
        rockAxisDeg: 90, // about the line of sight: the carrot rocks end to end on screen
        rockPivot: 1,
        settleMs: 240,
      },
      // An egg: upright and steady; a gentle wobble about its round base; no squash.
      shell: {
        poseDeg: 0,
        swingMaxDeg: 8,
        swingHz: 3,
        swingDamping: 0.5,
        swingGain: 0.008,
        squash: 0,
        squashHz: 4,
        squashTauMs: 60,
        rockDeg: 14,
        rockHz: 8,
        rockTauMs: 100,
        rockAxisDeg: 90,
        rockPivot: 1, // wobbles about the point of its round base
        settleMs: 250,
      },
      // The feed scoop: heavy, one clear squash, no rock.
      scoop: {
        poseDeg: 0,
        swingMaxDeg: 6,
        swingHz: 3.5,
        swingDamping: 0.7,
        swingGain: 0.004,
        squash: 0.14,
        squashHz: 4.5,
        squashTauMs: 40,
        rockDeg: 0,
        rockHz: 6,
        rockTauMs: 80,
        rockAxisDeg: 90,
        rockPivot: 1,
        settleMs: 180,
      },
      // A handful of grain: heavy and soft, one squash.
      grain: {
        poseDeg: 0,
        swingMaxDeg: 6,
        swingHz: 3.5,
        swingDamping: 0.7,
        swingGain: 0.004,
        squash: 0.13,
        squashHz: 4.3,
        squashTauMs: 45,
        rockDeg: 0,
        rockHz: 6,
        rockTauMs: 80,
        rockAxisDeg: 90,
        rockPivot: 1,
        settleMs: 190,
      },
      // A bundle or bale of straw: light, a moderate swing, a soft squash and a slight spring back.
      straw: {
        poseDeg: 0,
        swingMaxDeg: 16,
        swingHz: 2.5,
        swingDamping: 0.3,
        swingGain: 0.014,
        squash: 0.11,
        squashHz: 6.5,
        squashTauMs: 60,
        rockDeg: 0,
        rockHz: 6,
        rockTauMs: 80,
        rockAxisDeg: 90,
        rockPivot: 1,
        settleMs: 220,
      },
      // The dipper and the jug: the vessel stays nearly level; the WATER sloshes.
      water: {
        poseDeg: 0,
        swingMaxDeg: 5,
        swingHz: 3,
        swingDamping: 0.6,
        swingGain: 0.004,
        squash: 0.03,
        squashHz: 5,
        squashTauMs: 45,
        rockDeg: 0,
        rockHz: 6,
        rockTauMs: 80,
        rockAxisDeg: 90,
        rockPivot: 1,
        settleMs: 250,
        sloshMaxDeg: 11, // keeps the surface inside the rim
        sloshHz: 2.6,
        sloshDamping: 0.12,
        sloshGain: 0.02,
        sloshLandDeg: 11,
        sloshLandHz: 8.5,
        sloshLandTauMs: 90,
        sloshAxisDeg: 90,
      },
    },
  },

  /**
   * How the job room lays out its props so the pieces are the stars of the
   * screen. Pure feel: hypotheses to tune from playtest and device evidence.
   * Sizes are metres in the room; the piece scale is relative to the art at 1.
   */
  stageLayout: {
    pieceScale: 1.4, // the scale a piece is drawn at when the job is ordinary (12 or fewer)
    pieceReach: 0.33, // how far a piece reaches on screen at scale 1 is brought to this (pieces are scaled to match)
    pieceReachMin: 0.85,
    pieceReachMax: 1.8,
    pieceScaleBulkExp: 0.4, // how fast pieces shrink as the supply grows past 12: (12/n)^exp
    ordinarySupply: 12,
    containerScaleMin: 0.7, // containers shrink to the load they hold, between these
    containerScaleMax: 1.7,
    containerGap: 0.1, // clear space between neighbouring containers
    rowGap: 0.1, // clear space between rows of containers
    frontGap: 0.22, // between the last row and the source / lever strip
    oneRowAspect: 1.5, // at or above this shape the containers stand in one row
    pieceClearX: 0.03, // clear space round a piece's footprint, sideways
    pieceClearZ: 0.025, // ... and in depth
    pieceViewAngle: 43, // degrees above the bench the camera looks along, at its shallowest, when rows of pieces are spaced
    wellMarginX: 0.03, // slack between the pieces and the source's wall
    wellMarginZ: 0.03,
    heapAspects: [0.6, 0.85, 1.2, 1.6, 2.2, 3.2] as readonly number[], // the width : depth shapes a supply heap may take
    roundHeapAspectMax: 2.2, // the widest heap a round basket or barrel is stretched to hold
    wellRoundFit: 1.14, // how far a round vessel's mouth is stretched past the heap's corners (1.414 = corners just inside)
    rowBias: 0.03, // how much a bench is penalised per row away from what rowsForAspect says
    frameMargin: 0.1, // extra room round the props when the camera frames them
    containerHeight: 0.22, // how high a container stands, for choosing how to arrange the bench
    sourceHeight: 0.3,
    leverHeight: 1.0,
    minFrameW: 2.4, // the least bench (width, depth) the camera frames, so a tiny job is not blown up
    minFrameD: 1.8,
    fill: 0.96, // how much of the screen the framed props may cover, per axis
  },

  /** Day-phase pacing targets — internal sizing only, never displayed, never enforced. */
  dayPhases: {
    morningTargetMinutes: 13, // full chore matrix: ~10 short tasks

    gatesOpenTargetMinutes: 4,
    settlementTargetMinutes: 2.5,
    spendSaveTargetMinutes: 2.5,
  },

  /**
   * The front door (N-75): the gate picture the welcome sign hangs in front
   * of, and the moment the gate opens onto the farm.
   */
  frontDoor: {
    /** At least this wide AND wider than tall: the picture fills the screen and the sign hangs at the side. */
    wideMinWidthPx: 720,
    /** Where the gate stands across the wide picture, so a narrower screen crops the office, not the goat. */
    wideFocusX: 0.24,
    signMaxWidthPx: 460,
    /** One slow breath of the picture (scale up and back), seconds; none with reduced motion. */
    heroBreathSeconds: 40,
    heroBreathScale: 1.035,
    /** The gate picture leans in this far while the farm is being set out; none with reduced motion. */
    openingLeanScale: 1.06,
    /** The gate picture fades into the farm over this long once the farm has been drawn; instant with reduced motion. */
    openingFadeMs: 450,
  },

  /**
   * How the keeper looks (N-79): free choices the child makes for their own
   * keeper, nothing to buy. Each entry is an id the save stores plus the colour
   * it paints; the save never holds a colour, so a palette can be improved
   * later. The first entry of a list is the order it is shown in; `defaults`
   * is the keeper every farm has had until the child changes something. Names
   * are strings `shell.look.<part>.<id>`.
   */
  keeperLook: {
    defaults: {
      skin: 'golden',
      hairStyle: 'mop',
      hairColour: 'darkBrown',
      eyes: 'brown',
      jumper: 'meadow',
      trousers: 'brown',
      glasses: 'none',
    },
    /** Very light to very deep, cool and warm undertones. */
    skin: [
      { id: 'pale', hex: '#f6dccf' },
      { id: 'light', hex: '#efc6a4' },
      { id: 'rosy', hex: '#e2aa97' },
      { id: 'golden', hex: '#d9a074' },
      { id: 'olive', hex: '#c0925f' },
      { id: 'brown', hex: '#9c683f' },
      { id: 'deep', hex: '#744a2f' },
      { id: 'deepest', hex: '#4e3022' },
    ],
    /** Every sculpted style, in the order the wardrobe shows them (they must match `world/models/characters`). */
    hairStyles: ['mop', 'crop', 'curls', 'afro', 'puffs', 'bob', 'pony', 'bun', 'plaits', 'long', 'locs', 'thin', 'headscarf'],
    /** Natural colours first. */
    hairColour: [
      { id: 'black', hex: '#2e2623' },
      { id: 'darkBrown', hex: '#4f3424' },
      { id: 'brown', hex: '#6f4a30' },
      { id: 'chestnut', hex: '#8e5230' },
      { id: 'ginger', hex: '#c66d34' },
      { id: 'blonde', hex: '#d9b56c' },
      { id: 'lightBlonde', hex: '#ecd9a0' },
      { id: 'grey', hex: '#8f8984' },
      { id: 'white', hex: '#e6e1d8' },
      { id: 'blue', hex: '#4f7fc4' },
    ],
    eyes: [
      { id: 'brown', hex: '#8f5f34' },
      { id: 'darkBrown', hex: '#6d4527' },
      { id: 'hazel', hex: '#93763a' },
      { id: 'green', hex: '#6f9460' },
      { id: 'blue', hex: '#6b9ab8' },
    ],
    /** The everyday jumper (the costume outfits replace it while worn). */
    jumper: [
      { id: 'meadow', hex: '#7c9d73' },
      { id: 'red', hex: '#c65d4a' },
      { id: 'blue', hex: '#4fa3c4' },
      { id: 'yellow', hex: '#e8b23a' },
      { id: 'orange', hex: '#f08a2c' },
      { id: 'pink', hex: '#e08aa6' },
      { id: 'purple', hex: '#8a6bb0' },
      { id: 'grey', hex: '#9aa0a6' },
      { id: 'cream', hex: '#e9dcc3' },
    ],
    trousers: [
      { id: 'brown', hex: '#9a6b3f' },
      { id: 'denim', hex: '#38709b' },
      { id: 'darkGrey', hex: '#4a4f52' },
      { id: 'black', hex: '#2b2b2e' },
      { id: 'green', hex: '#4e7a45' },
      { id: 'navy', hex: '#2c3e63' },
    ],
    /** `hex` is the frame; null means no glasses. */
    glasses: [
      { id: 'none', hex: null },
      { id: 'dark', hex: '#2f3a34' },
      { id: 'light', hex: '#e9dcc3' },
    ],
    /** The wellies under the everyday clothes: not a choice, so the costume wellies can replace them. */
    bootsHex: '#8b6038',
    /** Swatch and picture size in the wardrobe and on the front door's new-keeper step, CSS px (44 is the floor). */
    swatchPx: 48,
    hairThumbPx: 64,
    /** The keeper's size on the front door's look step: small, so it stays in view while the choices scroll beneath. */
    stepPreviewPx: 168,
  },

  /** Shell services — quiet offers, never walls. */
  shell: {
    /**
     * Completed game-days before the lobby may show the quiet PWA install
     * offer (`app.install.offer`) — only after real progress exists, and only
     * when the browser captured an install prompt. Declining is final for the
     * session.
     */
    installOfferAfterGameDays: 3,
    /** A previous version of the offline worker may not recognise a check. */
    offlineCheckTimeoutMs: 5000,
    /** Cleanliness nudge from the gates-open 'tidy the paths' optional task. */
    optionalTidyCleanlinessGain: 0.1,
  },

  /** Visitors. */
  visitors: {
    minimumOpenMs: 30_000,
    binReachM: 4,
    countByReputation: [3, 4, 6, 8, 10] as const, // index = reputation stars 1..5
    walkSpeed: 1.6,
    pauseAtPenSecondsRange: [4, 9] as const,
    emoteIntervalSecondsRange: [6, 14] as const,
    leaveTrickleSeconds: 20, // spread of departures at settlement
    /**
     * Per-visitor lateral wander off the loop centreline. Must stay well
     * inside half the path width (PATH_WIDTH/2 = 0.85) or the wobble alone
     * puts visitors on the grass, whatever the route says.
     */
    pathOffsetM: 0.45,
    /** Gap between one party arriving and the next, while the gate is open. */
    arrivalGapSecondsRange: [2.5, 9] as const,
    /**
     * How parties are made up: index + 1 = party size, value = relative
     * weight. Singles and couples dominate; families of three or four are the
     * tail. Drawn from the day seed, so "random" to the child is deterministic
     * in code (motivation brief D7 — no random reward feel).
     */
    partySizeWeights: [0.45, 0.33, 0.15, 0.07] as const,
  },

  /** Value-for-value payments (pure, seeded — no random reward schedule). */
  payments: {
    baseByReputationMinor: [120, 180, 260, 380, 520] as const, // per visitor, pence-scale units
    happinessWeight: 0.4,
    cleanlinessWeight: 0.3,
    decorationsWeight: 0.15,
    momentsWeight: 0.15,
    variationBand: 0.2, // ±20%, deterministic from the day's seed
    momentValue: 1, // each enjoyed moment (watched feeding, petting) counts once
    maxMomentsCounted: 4,
    /**
     * Value for value, made visible in the world: not every visitor leaves
     * something on the day they come. This share walks out having paid
     * nothing — welcome all the same — and some of them come back later.
     */
    firstVisitShare: 0.25,
    /**
     * Of the visitors who DO leave something (from day 2 onward), this share
     * are returners settling up for a previous free visit too — they leave
     * double. That is the whole model in one arithmetic moment.
     */
    returnVisitShare: 0.25,
    /** The box is never empty: at least this many visitors always give. */
    minGiversPerDay: 2,
  },

  /**
   * The farm shop, priced as a SHARE of what the farm earns — never as loose
   * pence (decisions.md E-10). Retuning `payments` above retunes the shop.
   */
  shop: {
    /**
     * What a month of daily play is worth in the value box at a mid-reputation
     * farm (3 stars, well-kept, no decorations): the yardstick every shop
     * price is a share of. Measured from `expectedDailyTakingsMinor`, and
     * `tests/economy-balance.test.ts` fails if the two drift apart.
     */
    referenceMonthlyTakingsMinor: 49_500,
    /**
     * No price may exceed the magnitude the money tasks are allowed to reach
     * (`learning.generator.settlementAmountMaxCoreMinor`). Paying at the shop
     * is a coin-manipulative task, so an item the child cannot count out is
     * not a price — it is a wall. This is the real ceiling on how scarce the
     * catalogue can be made; see the decision log before raising it.
     */
    maxPriceShareOfCoreCap: 1,
  },

  /**
   * Produce — the eggs the farm makes and the stall that buys them
   * (economy/produce.ts). Income here is a consequence of CARE, never of
   * maths accuracy, and the basket ceiling is what stops it being farmable.
   */
  produce: {
    milk: { species: 'goat', habitat: 'goat-pen', units: 2, interval: 1, priceMinor: 10 },
    wool: { species: 'sheep', habitat: 'sheep-meadow', units: 2, interval: 3, priceMinor: 20 },
    /** Round prices the stall pays per egg — one is picked per day, by seed. */
    eggPricesMinor: [5, 10, 20] as const,
    /** Basket ceiling: keeps the sale's multiplication inside a child's range. */
    basketCapacity: 24,
  },

  /** Reputation stars from husbandry (1..5). */
  reputation: {
    happinessWeight: 0.45,
    cleanlinessWeight: 0.35,
    decorationsWeight: 0.2,
    smoothingDays: 3, // rolling blend so one day can't crater the stars
  },

  /** Animation & emote timing. */
  animation: {
    animalIdleBobHz: 0.6,
    animalEatSeconds: 2.2,
    animalHappySeconds: 2.76, // three jumps for joy after a meal
    animalReactSeconds: 1.2,
    emoteRiseSeconds: 1.4,
    uiTransitionMs: 220,
    bridgeMorphMs: 2400, // shared with learning.manipulatives — same value, feel alias
    celebrationMs: 1600,
    reducedMotionTransitionMs: 80,
  },

  /** Consequence pacing (feel side of the tiered model). */
  consequences: {
    nudgeDelayActivities: 1, // consolidating tier: world nudges after one activity
    hayStackVisibleAt: 3, // surplus bags before the barn visibly stacks up
    /** Fluent tier, care chores: the world mentions the stood error later still (G-16). */
    fluentCareNudgeDelayActivities: 3,
    /** Cleanliness a mucked pen settles at when the arranging error stood (vs 0.95 clean). */
    muckMissedCleanliness: 0.85,
  },

  /**
   * Expansion unlock (duck capstone): how the farm feels the
   * moment the pond is built. Counts/values only — the unlock GATING itself
   * (milestone + price) lives in the animal registry's unlockRequirements.
   */
  /**
   * Arrivals through mornings of care (progression slice 1). At most one
   * arrival a morning, each counted from the one before; the queue's order
   * is content (`@content/arrivals`), these are the waits. Maths results
   * never shorten or lengthen them.
   */
  arrivals: {
    /** Mornings of care between one arrival and the next. */
    gapMornings: 2,
    /** A longer wait before a bigger animal's home fills (sheep, donkeys). */
    largeGapMornings: 3,
  },

  expansion: {
    /** Animals that arrive with a freshly built habitat (names from the registry). */
    arrivalCount: 2,
    /** Starting trust for arrivals — same as the starter herd. */
    arrivalTrust: 0.4,
    /** Cleanliness a freshly built habitat starts at. */
    arrivalCleanliness: 0.85,
  },

  /**
   * Animal trust — the relationship that grows with care (farm-park-game-design.md §2).
   * Only ever nudged upward by care/petting; clamped; NEVER decays with
   * absence (ethics: nothing suffers because the child was away).
   */
  trust: {
    careGain: 0.03, // completed care chore for the animal's habitat
    petGain: 0.012, // a petting moment
    max: 0.95, // trust ceiling — animals stay animals, not meters
  },

  /**
   * Palette — design tokens (see docs/style-guide.md; duplicated there as the
   * human-readable reference; this object is the runtime source of truth).
   */
  palette: {
    // World
    meadow: '#7fb069',
    meadowDark: '#5e8c4f',
    path: '#d9b98c',
    soil: '#a97c50',
    sky: '#bfe3f2',
    skyHorizon: '#e8f6fb',
    water: '#7cc4d9',
    barnRed: '#c65d4a',
    barnRoof: '#8f4436',
    woodLight: '#d8b47f',
    woodDark: '#9a6b3f',
    straw: '#e8cf8a',
    // Animals
    goatCream: '#e9dcc3',
    goatBrown: '#8b6f52',
    rabbitGrey: '#b9b3ad',
    rabbitWhite: '#f2ede6',
    chickenWhite: '#f5efe2',
    chickenComb: '#d95c4a',
    // The brooder (progression slice 2): chick down, the heat lamp's red shade and its warm glow.
    chickYellow: '#f2c94c',
    chickDown: '#fbe27e',
    heatLamp: '#c94a32',
    lampGlow: '#ffb45c',
    // Piece art: the things a keeper handles in a job, coloured as themselves.
    carrot: '#f08a2c',
    carrotDark: '#d66f1a',
    carrotLeaf: '#5aa846',
    carrotLeafDark: '#3f8436',
    grain: '#e6b84a',
    grainDark: '#c79636',
    feedPellet: '#b98a55',
    feedPelletDark: '#96693c',
    scoopMetal: '#b9c4cc',
    scoopMetalDark: '#8e9aa3',
    enamel: '#f4f1e8',
    enamelTrim: '#3f7cab',
    waterDeep: '#4fa3c4',
    waterLight: '#c4e9f4',
    strawDark: '#c9ab5e',
    twine: '#8a6a3d',
    bowlEnamel: '#6fb3b8',
    bowlEnamelDark: '#4d8f95',
    // UI
    uiInk: '#2f3a34', // primary text on light panels
    uiPanel: '#fdf9ef', // warm paper panel
    uiPanelEdge: '#e5dcc8',
    uiGood: '#3d8b5f', // calm confirmation green
    uiGentle: '#c9873f', // warm amber for gentle-retry moments (never red)
    uiStar: '#e8b23a',
    uiCoin: '#d9a441',
    // The game's action colour: a deeper barn red, first used on the front
    // door (N-75) and, since N-76 and N-77, for every primary button,
    // selected state and focus ring, minigames included. Indigo is gone.
    // White on it is 5.1:1, and its focus ring (barn roof) is 6.5:1 on paper.
    uiDoorAction: '#b3503e',
    uiDoorFocus: '#8f4436',
  },

  /**
   * Chore-room colours (the job room's own backdrop). The bench top is a
   * cool, mid-dark colour on purpose: orange carrots, cream eggs, gold grain,
   * blue water and grey metal must all pop against it, and the warm floor must
   * read as clearly different from the bench. Never UI indigo.
   */
  rooms: {
    barn: {
      sky: '#f0e3c6',
      floorA: '#d2a66c',
      floorB: '#c79c62',
      wallA: '#b2703f',
      wallB: '#a46536',
      bench: '#3d6058',
      benchB: '#44685f',
      apron: '#6f4a2c',
    },
    coop: {
      sky: '#f2ecd9',
      floorA: '#f0dd9f',
      floorB: '#e7d391',
      wallA: '#f4ecd6',
      wallB: '#ece2c8',
      bench: '#50748a',
      benchB: '#587d93',
      apron: '#8b7656',
    },
    pen: {
      sky: '#cfe9f5',
      floorA: '#86b56f',
      floorB: '#79ab64',
      wallA: '#bfe3f2',
      wallB: '#b5dcec',
      bench: '#2f6c74',
      benchB: '#37767e',
      apron: '#4f3524',
    },
  },

  /** Lighting values (world). */
  lighting: {
    hemiSky: '#cfe8f5',
    hemiGround: '#8a9a6b',
    hemiIntensity: 2.0,
    sunColor: '#fff4dd',
    sunIntensity: 2.4,
    sunPosition: [18, 30, 12] as const,
    /** Sun shadows (Full graphics only) cover this far round the keeper, m. */
    shadowRadiusM: 17,
    shadowMapSize: 2048,
    /**
     * The light of each part of the day. The sun crosses from the right of the
     * screen to the left, dropping as it goes; every phase keeps enough fill
     * light that no corner of the farm turns gloomy. `haze` colours the horizon
     * and the far hills, `sky` the blue above, `cloud` the light on the clouds.
     */
    dayPhases: {
      // Fresh: a low lemon sun and a pale, rinsed sky.
      morning: { sun: 0.98, sunTint: '#ffeec2', sunFrom: [25, 24, 12], fill: 1.0, fillTint: '#d3ebf6', haze: '#fbf1da', sky: '#a5d8ee', cloud: '#fffaf0' },
      // Bright: high sun, clear blue, crisp short shadows.
      gatesOpen: { sun: 1.08, sunTint: '#fff6e2', sunFrom: [12, 33, 13], fill: 1.04, fillTint: '#cfe8f5', haze: '#e6f5fa', sky: '#7cc4ea', cloud: '#ffffff' },
      // Mellow: the sun has gone over, everything a shade warmer.
      settlement: { sun: 1.02, sunTint: '#ffe3b0', sunFrom: [-17, 29, 14], fill: 0.98, fillTint: '#dbe6ea', haze: '#fbe9c8', sky: '#97cde6', cloud: '#fff3dd' },
      // Golden: long shadows and honey-coloured hills.
      spendSave: { sun: 1.06, sunTint: '#ffd794', sunFrom: [-26, 21, 13], fill: 0.98, fillTint: '#e2e2e0', haze: '#ffdca6', sky: '#9cc6dc', cloud: '#ffe6bd' },
      // Sunset: rose and lilac, the last light on the fences.
      dayComplete: { sun: 0.95, sunTint: '#ffc49c', sunFrom: [-29, 17, 13], fill: 1.2, fillTint: '#dad8f0', haze: '#ffcdb8', sky: '#a5aee0', cloud: '#ffd9cf' },
    } as const,
    /**
     * The evening's own sunset (N-78), laid over the day on the way to night.
     * The camera looks down and seldom shows sky, so it is the LIGHT that has
     * to say "the sun is going down": a deep amber sun that drops low and
     * throws long shadows, rose and lilac fill, peach haze. Enough fill stays
     * that every pen and path can be seen. `ground` is the light thrown up
     * from the grass.
     */
    sunset: { sun: 1.2, sunTint: '#ff8a52', sunFrom: [-30, 8, 12], fill: 1.12, fillTint: '#f2b0d2', ground: '#b98a6a', haze: '#ffb08a', sky: '#f09aa0', cloud: '#ffc2a2' } as const,
    /**
     * Night (N-78): the farm asleep once the playtime after the jobs is used.
     * A cool deep-blue moonlight (never green-grey), a low sun standing in for
     * the moon, fill pushed to blue and the haze deep blue, with enough light
     * that every pen and path can still be seen. Not a part of the day: it is
     * laid over whichever part of the day the farm is in.
     */
    night: { sun: 0.46, sunTint: '#8fa8ff', sunFrom: [-30, 14, 16], fill: 1.55, fillTint: '#3a4a7a', ground: '#27336a', haze: '#1c2860', sky: '#141e4c', cloud: '#4a5890' } as const,
    /**
     * The screen wash (N-78): a gradient laid over the canvas only, under all
     * the buttons and cards, so the evening reads even when the camera never
     * shows the sky. Top to bottom, golden-peach fading to rose in the sunset;
     * a deep blue with a gentle vignette at night. Opacities are at full
     * strength; the evening level drives them.
     */
    wash: {
      sunsetTop: '#ffc46a',
      sunsetBottom: '#ff6f8a',
      sunsetBlend: 'soft-light',
      sunsetOpacity: 0.85,
      nightTop: '#223a9a',
      nightBottom: '#0f1c5c',
      nightBlend: 'soft-light',
      nightOpacity: 1,
      /** The night's vignette: transparent in the middle, this at the edges. */
      nightVignette: 'rgb(6 12 52 / 0.5)',
    } as const,
    /** Clouds go once round the horizon in this many seconds; not at all with less motion. */
    cloudLapSeconds: 2400,
    /** Trees lean this far in the breeze, in radians, and grass bends with them, once every so many seconds. */
    treeSwayRad: 0.007,
    breezeSeconds: 5.5,
    /** How the ground is painted (world/models/groundPaint.ts). */
    ground: {
      light: '#a3c46c', // sun-bleached grass
      dark: '#639a55', // lush grass
      /** 0 is one flat green; 1 reaches the two colours above fully. */
      contrast: 1.5,
      earth: '#d6ad78', // trodden paths and worn patches
      /** Width of the repeating tile of strokes and pebbles. */
      tileM: 2.6,
      /** The same for the leaves painted on trees and hedges, and how bold they are. */
      leafTileM: 1.5,
      leafStrength: 1.7,
      /** Grass further off than this (plus the camera's height) is not drawn. */
      grassReachM: 22,
      /** How far grass bends in the breeze: metres sideways at a height of one metre. */
      grassBendPerM: 0.7,
    },
  },

  /** Sound levels (defaults; user settings override). */
  sound: {
    masterDefault: 0.8,
    musicDefault: 0.35,
    effectsDefault: 0.7,
    speechDefault: 0.9,
    correctCueGainDb: -12,
    gentleRetryCueGainDb: -16, // quieter than the correct cue, never harsh
    purchaseCueGainDb: -12,
    animalCueGainDb: -14,
  },

  /**
   * Farm music (app/audio/music.ts). Generated, sparse and quiet: each voice
   * sits well under the cues (cues are about -12 dB on the effects channel).
   * Levels here are a first guess, not yet judged by ear.
   */
  music: {
    bpm: 72,
    /** Per-voice level in dB, before the music channel volume. */
    voiceGainDb: { melody: -24, bass: -26, pad: -31 },
    /** Chance that a whole four-bar phrase carries no melody (pad and bass only). */
    restPhraseChance: 0.25,
    /**
     * Level while something holds the screen that carries no music switch
     * (1 = full). Zero: where the music cannot be switched off, it does not
     * play (N-37). Chores and maths games now carry the switch and play the
     * chore mood instead (N-84).
     */
    taskLevel: 0,
    /** Fade in on start, seconds. */
    fadeInS: 2.5,
    /** Fade out on stop, seconds. */
    fadeOutS: 0.5,
    /** Ramp when ducking to or from the task level, seconds. */
    duckS: 0.9,
    /** The scheduler wakes this often and queues any bar starting inside the horizon. */
    schedulerIntervalMs: 100,
    horizonS: 0.6,
    /** Delay before the first bar after a start, seconds. */
    startDelayS: 0.1,
    /** Chance the bass adds the fifth on beat three. */
    bassFifthChance: 0.4,
    padAttackS: 0.5,
    padReleaseS: 0.7,
    /** Pad low-pass cutoff, Hz. */
    padCutoffHz: 1100,
    bassAttackS: 0.03,
    bassReleaseS: 0.4,
    bassCutoffHz: 420,
    melodyAttackS: 0.012,
    /** Marimba decay bounds, seconds. */
    melodyDecayS: [0.4, 0.9] as const,
    /** Level of the marimba's upper partial relative to the fundamental. */
    melodyPartialGain: 0.12,
    /** Chance a melody step repeats the note, and chance it leaps rather than steps. */
    melodyRepeatChance: 0.1,
    melodyLeapChance: 0.2,
    /** Slight detune between pad oscillators, cents. */
    padDetuneCents: 4,
    /** Whole-programme level for the farm tune, dB (the others set their own below). */
    trimDb: 0,

    // ---- N-84: moods, the radio, and speech -------------------------------
    // Defaults for the radio's extra voices; any programme may override them.
    /** Soft kick: a sine falling from this pitch to the next, dying away in kickDecayS. */
    kickStartHz: 120,
    kickEndHz: 46,
    kickDecayS: 0.3,
    /** Hats: noise high-passed here, gone in hatDecayS. */
    hatCutoffHz: 7500,
    hatDecayS: 0.04,
    /** Plucked string: low-pass, loss per pass (lower = shorter ring), longest ring. */
    pluckCutoffHz: 3400,
    pluckLoss: 0.994,
    pluckRingS: 1.2,
    /** Music-box tine ring, seconds. */
    boxDecayS: 1.8,
    /** Moving between moods or stations, seconds (never a hard cut). */
    crossfadeS: 1.8,
    /** While a spoken prompt plays, the music sits at this share of its level. */
    speechLevel: 0.35,
    /** How fast it dips under speech, and how slowly it comes back after. */
    speechDipS: 0.3,
    speechReturnS: 1.2,
    /**
     * The other programmes. Each names its tempo, its whole level (trimDb,
     * evening out loudness against the farm tune) and the voices it uses;
     * anything not named here is the farm tune's value. Levels were set by
     * rendering each for 20 s and matching RMS, not yet judged by ear.
     */
    programmes: {
      /**
       * Chore mood: the farm tune's key and chords, slower, softer and darker,
       * no bass and a sparse tune. "Take your time", never "hurry".
       */
      chore: {
        bpm: 58,
        beatsPerBar: 4,
        trimDb: -0.5,
        voiceGainDb: { melody: -25, pad: -30 },
        restPhraseChance: 0.4,
        padAttackS: 1.4,
        padReleaseS: 1.4,
        padCutoffHz: 620,
        melodyDecayS: [0.9, 1.6] as const,
        melodyPartialGain: 0.05,
      },
      /** Chill station: the chore mood with a soft held bass and a little more tune. */
      chill: {
        bpm: 60,
        beatsPerBar: 4,
        trimDb: 1.5,
        voiceGainDb: { melody: -24, pad: -30, bass: -29 },
        restPhraseChance: 0.15,
        padAttackS: 1.2,
        padReleaseS: 1.4,
        padCutoffHz: 800,
        bassAttackS: 0.4,
        bassReleaseS: 1,
        bassCutoffHz: 320,
        melodyDecayS: [0.9, 1.6] as const,
        melodyPartialGain: 0.07,
      },
      /** Dance beat: friendly, not harsh. Soft kick, hats, a bouncy bass. */
      dance: {
        bpm: 120,
        beatsPerBar: 4,
        trimDb: 0.5,
        voiceGainDb: { kick: -17, hat: -33, bass: -24, pad: -33, melody: -27 },
        bassAttackS: 0.01,
        bassReleaseS: 0.08,
        bassCutoffHz: 650,
        padCutoffHz: 1500,
        melodyDecayS: [0.2, 0.5] as const,
      },
      /** Hoedown: plucked banjo-like rolls over a boom-chick bass. */
      hoedown: {
        bpm: 104,
        beatsPerBar: 4,
        trimDb: 5,
        voiceGainDb: { pluck: -22, bass: -28 },
        bassAttackS: 0.01,
        bassReleaseS: 0.12,
        bassCutoffHz: 500,
        pluckLoss: 0.996,
      },
      /** Bedtime: a slow music-box lullaby in three time. */
      bedtime: {
        bpm: 66,
        beatsPerBar: 3,
        trimDb: 1.5,
        voiceGainDb: { box: -18, pad: -34 },
        padCutoffHz: 500,
        padAttackS: 1.5,
        padReleaseS: 1.5,
      },
    },
  },

  /**
   * The radio (N-84): it appears once the day's jobs are done. Station order
   * is the order of the buttons; each has a colour swatch beside its name.
   */
  radio: {
    stations: [
      { id: 'farm', swatchHex: '#7fae5b' },
      { id: 'dance', swatchHex: '#c65d4a' },
      { id: 'chill', swatchHex: '#6f9fc4' },
      { id: 'hoedown', swatchHex: '#d8b47f' },
      { id: 'bedtime', swatchHex: '#8a7fb8' },
    ],
    /**
     * Where it stands: on an upturned crate by the farm office door, beside
     * the office path, clear of the paddock fence and the egg stall, metres.
     */
    at: { x: 6.5, z: 21 },
    /** Where it tries instead, in order, if a placed item already stands on its spot. */
    fallbackOffsets: [{ x: 1.4, z: 0 }, { x: -1.4, z: 0 }, { x: 0, z: 1.4 }, { x: 0, z: -1.4 }, { x: 1.4, z: 1.4 }, { x: -1.4, z: 1.4 }],
    /** Facing, radians about y (0: the speaker faces the play camera). */
    yaw: -0.25,
    /** Its avoidance circle, and the walk-up range (must exceed the circle). */
    obstacleRadiusM: 0.55,
    interactRangeM: 1.9,
    /** The contextual button floats this high above the ground. */
    anchorHeightM: 1.3,
  },

  /** World feel — proximity, greeting, idle pacing, light grading (was worldFeel.ts). */
  world: {
    interactionRangeM: {
      animal: 1.8,
      habitat: 2.2,
      barn: 4.6, // must exceed the barn's 3.4m obstacle circle or proximity can never fire
      office: 3.0,
      valuebox: 2.2,
      // Slightly wider than the value box beside it, so walking up to the
      // gateway offers the gate rather than the box on its post.
      gate: 2.8,
      decoration: 1.8,
      'expansion-plot': 5.6, // plot obstacle circle is 4.5m — range must exceed it
    },
    greet: { radiusM: 3.2, cooldownS: 12, turnSeconds: 0.6, approachM: 0.9 },
    animalIdle: {
      wanderSpeed: 0.7,
      pauseSecondsRange: [2.5, 7] as const,
      peckIntervalSRange: [3, 8] as const,
      emoteIntervalSRange: [9, 20] as const,
    },
    gateSwingSeconds: 1.2,
    /**
     * A pen gate swings for the keeper alone, and only within reach of it.
     * Must exceed the habitat interaction range (2.2) or the gate would still
     * be closing while the contextual button says you can go in.
     */
    penGateOpenRadiusM: 2.6,
    /**
     * The entrance gate swings for a visitor passing through it while it is
     * latched shut. Wider than a pen gate: the doors are 3m apart and a
     * visitor should never appear to walk into them.
     */
    entranceGateOpenRadiusM: 3.4,
    coinArc: { seconds: 0.7, heightM: 1.2 },
    cameraAzimuthRad: 0,
    markerRadiusM: 0.45,
    emote: { sizeM: 0.55, riseM: 0.8, headroomM: 0.35 },
    /**
     * Physical mucking: poo piles and the shovel are
     * world interactables; the child fetches the shovel and scoops pile by
     * pile. TODO(feel): every value here is a feel hypothesis for playtest.
     */
    muck: {
      /** Contextual ranges — pile tighter than an animal so the button names
       *  the pile underfoot, shovel a little wider so it's easy to grab. */
      pileRangeM: 1.6,
      shovelRangeM: 2.0,
      /** Scatter: spacing between piles and the margin kept off the fence. */
      pileMinSpacingM: 1.15,
      penMarginM: 1.0,
      /** Clearance a pile keeps from any obstacle circle (troughs, posts). */
      obstacleClearanceM: 0.35,
      /** Duck pond: the pen's interior is water, so piles take the apron
       *  ring outside the water circle (r 4.5) instead. */
      apronInnerM: 5.0,
      apronOuterM: 6.4,
      /** Contextual-button anchor heights over pile / leaning shovel. */
      pileAnchorHeightM: 0.7,
      shovelAnchorHeightM: 1.3,
      /** The shovel leans this far outside the pen gate. */
      shovelFromGateM: 1.4,
    },
  },

  /**
   * Pip — the farm hand who hands the farm over. She walks a little slower
   * than the keeper (movement.walkSpeed 3.4) so a child is never chasing
   * her, and stops short of her target so she is beside the thing she is
   * naming rather than standing on it.
   */
  guide: {
    walkSpeed: 1.5, // m/s
    /** How far from the beat's anchor she stops. */
    standOffM: 1.8,
    /** Interaction range for walking up to her. */
    interactRangeM: 2.6,
    /** Height of the speech-bubble anchor above her origin. */
    bubbleHeightM: 2.1,
    /** Seconds to turn fully to face a new direction. */
    turnSeconds: 0.5,
  },

  /** Quality tiers (performance §1: degrade effects before gameplay). */
  quality: {
    autoTierFpsFloor: 45, // sustained below this → drop a tier
    tierProbeSeconds: 6,
    /** Cap movement after a stall. */
    maxStepMs: 100,
    /** One shader compilation cannot fill a whole probe window by itself. */
    maxProbeIntervalMs: 1000,
    /** Count gaps of at least this length in the optional device check. */
    longFrameMs: 100,
    maxPixelRatioHigh: 2,
    maxPixelRatioLow: 1,
    grassTuftsHigh: 2400,
    grassTuftsLow: 900,
    /** Patches of wild flowers started across the park; Simple graphics keeps this share of every plant. */
    flowerDrifts: 18,
    plantShareLow: 0.5,
    /** Beyond this from the camera, people and animals use their light models, m. */
    fullDetailWithinM: 13,
    // Chore-stage budgets. Lower tiers drop effects first and never reduce
    // target size, pointer sampling or mathematical legibility.
    particlesRoutinePlacementHigh: 6, // material crumbs on a placement
    particlesRoutinePlacementLow: 0,
    particlesChoreCompletionHigh: 12, // restrained closure, never confetti
    particlesChoreCompletionLow: 4,
    particlesGlobalCapHigh: 48,
    particlesGlobalCapLow: 16,
    choreSceneDrawCallTarget: 75,
    choreSceneDrawCallWarn: 100,
  },

  /**
   * The hop of a piece from where it was to where it goes (flat jobs): a short
   * cosmetic arc with a landing squash, never longer than `maxMs`. Hypotheses
   * to tune from playtest and device evidence.
   */
  hop: {
    maxMs: 420, // no hop ever runs longer than this
    defaultMs: 380,
    minMs: 120,
    arcBasePx: 22, // the arc's height is this plus arcPerPx of the distance, capped at arcMaxPx
    arcPerPx: 0.18,
    arcMaxPx: 70,
    squashX: 1.12, // the landing squash (wider, shorter), as scales
    squashY: 0.86,
    cueGapMs: 80, // at most one hop sound per this long
    dealMs: 360, // one item dealt into a basket
    dropFromPx: 90, // a basket or tray dropping onto its shelf starts this high
    /** Shelf sizes the basket planner tries, largest first, until every basket is in view. */
    shelfZooms: [1, 0.92, 0.85, 0.78, 0.7, 0.62] as const,
    /** Plank, legs and gap under each row of baskets, px. */
    shelfPlankPx: 30,
    /** Gaps between the planner's bench, shelf and controls, px. */
    shelfSparePx: 44,
    dropMs: 320,
    popMs: 300, // an item popping into a cell
    slideMs: 240, // a bead sliding along its rod
  },

  /**
   * The newer minigames: feel values shared by the seven
   * new modules (deal-out pacing, barrow trips, beam tilt) plus the keeper
   * preview turntable and free decoration placement. Every value is a
   * feel-tunable hypothesis.
   */
  minigamesExt: {
    /** A hands-only chore's diegetic beat (caption + outcome) before it completes (G-16). */
    handsOnlyBeatMs: 1100,
    /** One item flying into a basket/tray during an auto deal-out. */
    dealItemMs: 140,
    /** Pause between dealt items so the sharing reads as counting. */
    dealGapMs: 70,
    /** The wheelbarrow doing one trip across the scene. */
    barrowTripMs: 900,
    /** Balance beam tilt at full imbalance, in degrees (reduced motion: stepped). */
    beamMaxTiltDeg: 11,
    /** A steady beat between placements, for a play-out that keeps one (the pack shelf). */
    completionStepMs: 360,
    /**
     * The play-out after a stated answer: always one piece per step. The pause
     * starts calm and shrinks by `ease` each piece down to `floorMs`, so a long
     * fill speeds up piece by piece (144 pieces take about 6.5 s). Reduced
     * motion uses the floor throughout. A view with a counted beat (the hops
     * along the stepping stones) passes its own steady interval instead.
     */
    playOut: { startMs: 380, ease: 0.86, floorMs: 32 },
    /** Keep the completed work visible before the bridge or return to the farm. */
    completionHoldMs: 2400,
    /** One count along the track, including a pause on the landing stone. */
    stoneBeatMs: 900,
    stoneFlightMs: 480,
    /** Short movement transition for the balance beam. */
    hopMs: 260,
    /** Poo scoop arc into the barrow. */
    scoopMs: 320,
    /** Poos on the floor in the non-maths scooping flourish. */
    flourishPooCount: 6,
    /** Stalls that get fresh straw in the non-maths straw flourish. */
    strawSpots: 3,
  },

  /**
   * Pack pictures for tables up to 12 (pack-shelf view, N-70). Layout keeps
   * every pack countable on a 390 × 844 phone: rows of five packs, each pack
   * turned on its side when that lets five fit across. Motion is only ever
   * the child's own tap (a tray clicks down, a lid closes, a bag opens and
   * pours); reduced motion gives the same end states with none of it.
   */
  packs: {
    /** Packs per shelf row: twelve stand 5, 5, 2. */
    perRow: 5,
    /** One item's square, px: as large as fits, never below the minimum. */
    maxCellPx: 44,
    minCellPx: 12,
    /** Gap between items in a pack, and a pack's own padding, as parts of a cell. */
    cellGapRatio: 0.12,
    padRatio: 0.3,
    minPadPx: 5,
    /** Extra height for an open box's lid, a bag's neck, a week's day letters. */
    lidRatio: 0.5,
    neckRatio: 0.9,
    dayLabelRatio: 0.7,
    /** Space between packs on a shelf, and between shelves, px. */
    gapXPx: 8,
    gapYPx: 14,
    /** The bridge after the answer: dot size range, gap between groups, px, and
     *  the share of the overlay's height its groups may take (the caption,
     *  equation and words take the rest). */
    bridgeDotMaxPx: 14,
    bridgeDotMinPx: 6,
    bridgeGapPx: 8,
    bridgeShare: 0.55,
    /** A tray dropping into the rack, a lid swinging shut, a bag tipping. */
    settleMs: 220,
    lidMs: 260,
    pourMs: 320,
  },

  /**
   * "Fill it up" as a real pour (water-scene view): the item tips in, the
   * level rises, the surface sloshes and lies flat. All of it is cosmetic and
   * interruptible: the logical level changes on the tap, and everything here
   * is back at rest within `settleMs`. Every value is a feel-tunable
   * hypothesis. Reduced motion and the neutral rung use none of it.
   */
  /**
   * Measures pour into vessels (N-80). A scoop, dipper, jug or handful is a
   * tool, shown once; each count tips it into a vessel whose contents rise one
   * graduation and whose hung tag shows the running count. A bowl, bucket or
   * pail holds ten; beyond ten the full one is set aside and a new one starts.
   */
  measure: {
    /** Units an equipment vessel (bowl, bucket, pail) holds before the next one starts. */
    perVessel: 10,
    /** The tool's whole tip: over to the vessel, over the rim, back. */
    tipMs: 560,
    /** The contents rise this long, starting as the tool tips. */
    levelMs: 320,
    levelDelayMs: 220,
    /** The tool at rest, and a vessel's drawn width at its roomiest. */
    toolPx: 72,
    vesselPx: 168,
    /** Narrowest a vessel is drawn, so its graduations stay readable. */
    vesselMinPx: 112,
  },

  pour: {
    /** One whole gesture: item swings in, tips, swings away. */
    gestureMs: 520,
    /** Everything (item, stream, slosh) is gone by this long after the last tap. Must stay under 600. */
    settleMs: 540,
    /** The level starts to rise this long after the tap, over riseMs. */
    riseDelayMs: 60,
    riseMs: 300,
    /** The level starts to fall this long after the tap, over dropMs. */
    dropDelayMs: 140,
    dropMs: 260,
    /** Picture size of the item being tipped in, and how far above the rim its lip hangs. */
    itemPx: 68,
    /** Eggs in a basket: one per unit, each as tall as one step (times this), staggered left / centre / right at these % of the width. */
    eggStepFrac: 1.04,
    eggLeftPct: 30,
    eggRightPct: 70,
    lipRisePx: 34,
    /** Where along the vessel's width the lip (or the drop) sits, 0..1. */
    lipXFrac: 0.68,
    dropXFrac: 0.5,
    /** How far the item tips (negative is towards the vessel). */
    tiltDeg: -52,
    streamPx: 9,
    /** Water slosh: a damped wobble of the surface, two or three swings. */
    sloshDelayMs: 80,
    sloshMs: 440,
    sloshHz: 5.5,
    sloshDecayPerS: 6.5,
    sloshMoreDeg: 3,
    sloshLessDeg: 1.5,
    sloshMaxDeg: 4.5,
    /** Feed: one squash of the heap's top (fraction of height). */
    squashFeed: 0.05,
    squashMs: 240,
    /** Straw: the top springs a little then lies down (fraction of height). */
    springStraw: 0.035,
    springHz: 4.5,
    springDecayPerS: 7,
    /** Feed falling in: how many pellets/kernels, how long each falls, stagger. */
    bitCount: 7,
    bitFallMs: 230,
    bitStaggerMs: 22,
    bitPx: 11,
    /** At most one cue per this many ms, so rapid taps never become a drone. */
    cueMinGapMs: 120,
  },

  /**
   * The job rooms answer the hand and pay off a finished job. Two halves:
   * what the PRESS does (bell, lever, lid: the same for every arrangement), and
   * what happens only after the room's own finish (animals, cart, hen). All
   * times are milliseconds; every value is a feel-tunable hypothesis.
   * Reduced motion uses none of the motion: end states at once, one short hold.
   */
  payoff: {
    /** The bell: a damped swing of the bell and a livelier, lagging clapper. Must stay under 700. */
    bell: { settleMs: 640, hz: 4.4, swingRad: 0.46, clapperRad: 0.9, clapperLagRad: 0.5 },
    /** The lever: handle thrown over, held a beat, then back up. */
    lever: { throwMs: 140, holdMs: 40, backMs: 300, throwRad: 1.05 },
    /** Lids: a tray lid flips shut on its hinge; a crate lid drops from a raised hinge. */
    lid: { trayCloseMs: 360, trayOpenMs: 260, crateDropMs: 240, crateLiftMs: 180, crateRaiseRad: 1.15 },
    /** Animals visiting their bowls (sharing room). Total lands between 2.2 and 3 seconds. */
    visit: {
      enterMs: 1000,
      staggerMs: 70,
      turnFrac: 0.3, // the last share of the walk-in spent turning to face the child
      bites: 3,
      biteMs: 300,
      sips: 3,
      sipMs: 340,
      finishMs: 650,
      trotHz: 6.5,
      bobM: 0.035,
      dipRad: 0.78, // head down into the bowl
      chewRad: 0.14,
      hopM: 0.2, // a rabbit's hop and a hen's flutter, in rig units before scaling
      fit: 0.92, // how big an animal stands against its bowl's width
      sidePad: 0.7, // how far beyond the visible edge an animal starts, in metres
    },
    /** Straw fluffing out into a bed. */
    bedding: { shrinkMs: 380, fluffMs: 520, staggerMs: 90, holdMs: 500, overshoot: 1.12 },
    /** Hens settling on nests. */
    nest: { enterMs: 900, settleMs: 420, flutterMs: 480, holdMs: 260 },
    /** The cart: lids drop, crates gather on, it rolls off. About 2 seconds. */
    cart: { lidMs: 220, lidStaggerMs: 70, rollInMs: 380, rollOutMs: 780, holdMs: 60 },
    /** The egg room: the tray's one proud bounce, then a hen pops up behind it. */
    egg: { bounceMs: 420, bounceM: 0.16, bounceStretch: 0.07, henPopMs: 460, henHoldMs: 640, henFit: 0.9 },
    /** Reduced motion: animals simply there, bowls empty, held this long. */
    reducedHoldMs: 800,
    /** Nothing waits on a payoff longer than this; the job completes anyway. */
    capMs: 6500,
  },

  /**
   * Level-up props for the flat jobs (leap-fx): one hop, drop, swing or
   * settle is cosmetic, interruptible and never longer than ~480 ms. Reduced
   * motion uses none of it. Every value is a feel-tunable hypothesis.
   */
  leap: {
    /** A bag falling into a balance pan, a poo into the barrow, a sack onto the tray. */
    dropMs: 380,
    hopMs: 440,
    /** Arc height above the straight line for a scoop or sack hop (px). */
    scoopPeakPx: 46,
    sackPeakPx: 54,
    /** The duck or the boots between two stones: height of the arc (px). */
    stonePeakPx: 30,
    /** The slate's one gentle swing, in degrees, and how long it takes. */
    slateSwingDeg: 3.2,
    slateSwingMs: 460,
    /** The ripple ring under a landing. */
    ringMs: 460,
    /** The beam finding its angle after a bag lands. */
    beamSettleMs: 420,
    /** Gap above a balance pan a new bag falls from (px at design size). */
    bagFallPx: 70,
  },

  /** Keeper preview pane (wardrobe + shop try-on). */
  preview: {
    /** Seconds for one full slow turntable revolution. */
    turntableSeconds: 14,
    /** Canvas size in CSS px (square). */
    sizePx: 220,
    /** Camera distance and height for a full-body frame. */
    cameraDistance: 2.5,
    cameraHeight: 0.95,
    /**
     * The fitting room: the character fixed on the
     * left at this size; smaller when the layout stacks on narrow screens.
     */
    fitSizePx: 280,
    fitSizeNarrowPx: 132,
    /** Listing thumbnails: square CSS px (rendered at 2× for crispness). */
    thumbPx: 64,
    /**
     * Per-slot close-up framing for costume thumbnails — the camera looks
     * at the bit of the keeper the item dresses. {lookY, height, dist} in
     * metres on the preview rig. TODO(feel): framing is a feel value.
     */
    thumb: {
      hat: { lookY: 1.32, height: 1.42, dist: 1.15 },
      neck: { lookY: 1.0, height: 1.08, dist: 1.0 },
      boots: { lookY: 0.18, height: 0.42, dist: 1.05 },
      outfit: { lookY: 0.8, height: 0.95, dist: 1.9 },
    },
  },

  /** Free decoration placement (buy → place → move). */
  placement: {
    /** Minimum clearance from any obstacle circle, in metres. */
    obstacleClearanceM: 0.4,
    /** Minimum clearance from path ribbon centrelines, in metres. */
    pathClearanceM: 1.2,
    /** Margin inside the fence line the child can place within. */
    fenceMarginM: 1.0,
    /** Ghost preview opacity while choosing a spot. */
    ghostOpacity: 0.55,
    /** Interaction range for picking a placed item back up. */
    pickupRangeM: 2.0,
    /** Minimum spacing between two placed items. */
    minItemSpacingM: 1.2,
  },

  /**
   * Playtime after the jobs (N-78). Once the last pen job of the day is done
   * the farm stays open for this much ACTIVE play (farm on screen, tab
   * visible), then the sun sets and the farm sleeps until the next calendar
   * day. The grown-ups choose the length; the child sees only the sky.
   */
  evening: {
    /** Minutes when a grown-up has chosen nothing. */
    defaultMinutes: 15,
    /** The grown-ups' quick choices, in minutes (plus "no limit" and "other"). */
    presetMinutes: [10, 15, 20, 30, 45, 60] as const,
    /** Bounds on a typed-in "other" length, in minutes. */
    minMinutes: 5,
    maxMinutes: 240,
    /** The sunset fills the last this-many milliseconds of the allowance… */
    sunsetMs: 3 * 60 * 1000,
    /** …but never more than this share of a short allowance. */
    sunsetMaxShare: 0.4,
    /** Within the sunset, the share spent warming to the full sunset before it deepens to night (the sunset peaks here, so at 80% it is still plainly a sunset). */
    sunsetGlowShare: 0.75,
    /** How often the session counts play time, in milliseconds. */
    tickMs: 1000,
    /** Gaps between counts longer than this are not believed (a sleeping laptop, a frozen tab). */
    maxTickGapMs: 2500,
    /** The count is written to the save at least this often while playing. */
    persistEveryMs: 25 * 1000,
  },

  /** The grown-ups' area (spec §17): reporting. Its one enforced choice, the playtime after the jobs, is `evening` above (N-78). */
  parentDetail: {
    /** A session left open is capped rather than believed (parent detail). */
    sessionCapMs: 90 * 60 * 1000,
    /** Purchase log ring-buffer size — recent history, not an unbounded ledger. */
    purchaseLogMax: 200,
    /** The time panel's "this week" window, in days. */
    weekWindowDays: 7,
    /**
     * Bounded save arrays (gap G-12): the retained windows. Aggregates bank
     * everything trimmed, so no figure a grown-up reads ever changes.
     */
    totalsHistoryKeepEntries: 30,
    playHistoryKeepDays: 60,
    playHistoryKeepMax: 400,
    /** Rounds the weekly minutes figure so it reads as an estimate, never a
     *  precise number to chase. */
    minuteRoundingStep: 5,
  },

  /**
   * A pen's mood follows its jobs (N-53): mopey before any is done, a step
   * brighter with each, one burst of joy when the last is done, cheerful
   * after. Never sad or ill: a lower head, slower feet, a sigh now and then.
   */
  /**
   * The name tag floating over an animal the player named. DOM, so the text
   * stays crisp; colours come from the palette (uiPanel / uiInk / uiPanelEdge).
   */
  nameTag: {
    fontPx: 15,
    /** Gap between the top of the animal's head and the foot of the tag. */
    liftM: 0.14,
    /** A tag is hidden once its anchor is this far past the screen edge. */
    edgeMarginPx: 24,
    /** A very slight bob (skipped under reduced motion). */
    bobPx: 1.5,
    /** Tags shrink gently with distance: full size within nearM, minScale beyond farM. */
    scaleNearM: 9,
    scaleFarM: 40,
    minScale: 0.75,
    /** Gap kept between stacked tags, in px. */
    gapPx: 2,
    bobPerS: 1.1,
  },

  pens: {
    /** How fast the shown mood follows the pen's jobs (per second). */
    moodFollowPerS: 0.9,
    /** Walking pace at the mopiest and the cheeriest, against the usual. */
    mopeyPace: 0.6,
    cheerfulPace: 1.12,
    /** A mopey animal lingers by the trough: share of wanders that go there. */
    mopeyTroughShare: 0.7,
    /** Longer pauses when mopey (a multiplier on the idle pause). */
    mopeyPauseScale: 1.6,
    /** A huff or a sigh, only with the keeper this near, this often. */
    huffRadiusM: 4.5,
    huffIntervalSRange: [7, 13] as const,
    /** The burst of joy when the last job is done: its length, and how long
     *  it waits once the farm is on screen again. */
    joySeconds: 1.85,
    joyDelaySeconds: 0.5,
    /** A hen's little run during her joy (metres a second). */
    henJoyRunSpeed: 0.9,
  },

  /**
   * The brooder and its chicks (progression slice 2). The chicks are drawn
   * together in one call and move about the straw on their own; the mother
   * hen goes between the hen house and the brooder through her hatch.
   */
  brooder: {
    /** The warm pool of light on the straw under the lamp: size, strength, height. */
    glowRadiusM: 0.95,
    glowStrength: 0.5,
    glowHeightM: 0.08,
    /** Chicks stand this high, in the straw rather than under it. */
    chickFeetY: 0.03,
    /** How far each chick's yellow may differ from the next, lighter or darker. */
    chickToneSpread: 0.07,
    /** Pottering about: pace (m/s), pauses between walks (s), peeps (s apart, across the brood). */
    chickWalkSpeed: 0.3,
    chickPauseSecondsRange: [1.2, 4.5] as const,
    chickPeepIntervalSRange: [4, 9] as const,
    /** Peeps are heard only with the keeper this near the brooder's middle. */
    peepRadiusM: 5.5,
    /** Share of wanders that end under the lamp; more when the brood is mopey (N-53). */
    huddleShare: 0.45,
    mopeyHuddleShare: 0.85,
    /** How close round the warm spot a huddle packs, and how near the mother they gather. */
    huddleRadiusM: 0.42,
    /** After a job: the chicks scatter and peep for this long, at this pace. */
    scatterSeconds: 1.8,
    scatterSpeed: 0.9,
    /** Pecking at the feeder, once fed. */
    eatSeconds: 4,
    /** The mother hen: time in the hen house between visits, time in the brooder, and how often she settles under the lamp. */
    motherAwaySecondsRange: [16, 30] as const,
    motherStaySecondsRange: [14, 26] as const,
    motherSettleShare: 0.55,
    motherSettleSecondsRange: [6, 11] as const,
  },

  /**
   * Petting in the world (N-52): the keeper's hand rides a short rail over
   * the animal's head and back. The hand trails the pointer at a capped
   * speed, so a scribble still shows a slow, gentle stroke; a stroke is
   * counted by the distance the hand travels in contact, never by speed.
   */
  petting: {
    /** Hand speed along the rail, metres a second (the cap). */
    handSpeedMps: 0.42,
    /** Easing towards the pointer before the cap (per second). */
    handFollowPerS: 7,
    /** A stroke is this share of the rail travelled in contact. */
    strokeShare: 0.55,
    /** The automatic stroke covers this stretch of the rail. */
    autoFrom: 0.06,
    autoTo: 0.94,
    /** Arrow keys move the pointer target this share of the rail a second. */
    keyRailPerS: 0.9,
    /** The hand rests this far above the coat when lifted, and this far in contact. */
    handLiftM: 0.05,
    handContactM: 0.012,
    /** The animal sniffs the offered hand this long before it settles. */
    sniffSeconds: 1.3,
    /** Hearts and happy sounds stay sparse: every so many strokes. */
    heartEveryStrokes: 4,
    soundEveryStrokes: 3,
    /** Favourite spot: how near the hand must be, and the special sound's rest. */
    favouriteRadius: 0.14,
    favouriteSoundRestS: 5,
    /** Camera: the normal arc, zoomed in this close (metres), never nearer. */
    cameraMinDistanceM: 2.5,
    /** The pair spans at most this share of the screen width. */
    cameraFrameShare: 0.7,
    /** On a tall, narrow screen the pair may fill more of the width. */
    cameraFrameSharePortrait: 0.95,
    /** How far an arm may stretch to stay on the rail (1 = as modelled). */
    armStretchMax: 1.3,
    /**
     * The most the keeper steps in towards a coat just out of reach (metres).
     * The stand-off in `staging` leaves this much room, and no more, so the
     * step never takes the keeper into the animal (N-83).
     */
    stepInMaxM: 0.12,
    /**
     * Each species' rail, in its own model's metres: from the head (z) back
     * along the body (z), easing over by halfway to this share of the
     * half-width (negative: the side away from the keeper, towards the camera).
     */
    rails: {
      // A child's arm does not reach the top of a goat's or a donkey's head
      // (1.2m up) from anywhere clear of it, so theirs run from the withers
      // along the back, on the keeper's side of the spine (N-83).
      goat: [0.05, -0.3, 0.3],
      sheep: [0.3, -0.1, 0.3],
      donkey: [0, -0.3, 0],
      rabbit: [0.08, -0.22, -0.3],
      'guinea-pig': [0.13, -0.2, -0.3],
      chicken: [0.12, -0.12, -0.3],
      // The cockerel: along his back, under the comb and the tail.
      cockerel: [-0.03, -0.17, -0.3],
      duck: [0.14, -0.16, -0.3],
    } as Record<string, readonly [number, number, number]>,
    /**
     * Where the pair stand. The animal stands across the screen, facing
     * left and turned this far (radians) away from the camera; the keeper
     * stands beyond it (side, metres: negative is the far side), level with
     * its neck (along, metres ahead of its middle), facing the camera over its
     * back, turned this far more (face) so the right arm leads, and shuffles
     * this far towards its tail as the hand goes down the back.
     */
    staging: {
      // Far enough out that the keeper's big head and body stay clear of the
      // animal's (ears, horns and comb included) all along the stroke, and
      // near enough that the hand reaches the rail (petting-staging.test.ts).
      goat: { turn: 0.1, side: -0.46, along: -0.15, shuffle: 0.45, face: -0.8 },
      sheep: { turn: 0.1, side: -0.54, along: 0.3, shuffle: 0.45, face: -1 },
      donkey: { turn: 0.1, side: -0.46, along: 0.15, shuffle: 0.5, face: -0.8 },
      chicken: { turn: 0.1, side: -0.4, along: -0.15, shuffle: 0.2, face: -0.6 },
      cockerel: { turn: 0.1, side: -0.52, along: -0.1, shuffle: 0.2, face: -0.6 },
      duck: { turn: 0.1, side: -0.42, along: 0.15, shuffle: 0.25, face: -0.6 },
      rabbit: { turn: 0.1, side: -0.55, along: -0.05, shuffle: 0.3, face: -0.6 },
      'guinea-pig': { turn: 0.1, side: -0.35, along: 0, shuffle: 0.25, face: -0.6 },
    } as Record<string, { turn: number; side: number; along: number; shuffle: number; face?: number }>,
  },
} as const;

export type LearningTuning = typeof learning;
export type FeelTuning = typeof feel;
