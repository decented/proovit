/**
 * Subsystem ports — the seams the architecture is built around.
 *
 * Implementations live in their subsystem folders; consumers depend only on
 * these interfaces. `LearnerModel` and `Scheduler` are deliberately interfaces
 * so the lightweight v1 bindings can later be swapped for the full hybrid
 * behind the same seams (full-hybrid brief D8).
 */

import type {
  ActivityResult,
  AtomDef,
  AtomId,
  ChoiceOffer,
  Clock,
  ConsequenceEvent,
  CueItemId,
  CurriculumMasteryState,
  DayPhase,
  DiagnosisResult,
  EvidenceRecord,
  FeedbackPlan,
  FollowUpRequest,
  GameDayState,
  ItemState,
  LearnerState,
  MasteryTier,
  MilestoneDef,
  Minor,
  ParentSummary,
  Profile,
  ProfileId,
  Rng,
  ScaffoldLevel,
  SessionMotivationState,
  SessionPlan,
  SkillTagId,
  StringKey,
  TaskIntent,
  TaskInstance,
  ValidatedTaskInstance,
  ValidationResult,
  WorldSave,
} from './types';

// ---------------------------------------------------------------------------
// Scheduler (headless, deterministic — adaptive-retrieval brief)
// ---------------------------------------------------------------------------

export interface Scheduler {
  predictRecall(state: ItemState, nowUtc: number): number;
  nextIntervalDays(state: ItemState, lowStress: boolean, nowUtc: number): number;
  /** Pure state update; caller persists atomically alongside the evidence append. */
  applyOutcome(state: ItemState, record: EvidenceRecord): ItemState;
  buildSessionPlan(profileId: ProfileId, minutes: number, nowUtc: number): SessionPlan;
  nextTaskIntent(plan: SessionPlan, day: GameDayState, match?: (atomId: AtomId) => boolean): TaskIntent | null;
  /** Scoped pull for embedded moments (G-14): the first matching plan slot,
   *  without consuming anything the ordinary walk is still owed. */
  nextTaskIntentWhere(
    plan: SessionPlan,
    day: GameDayState,
    match: (atomId: AtomId) => boolean,
  ): TaskIntent | null;
  masteryState(cueItemId: CueItemId, profileId: ProfileId): ItemState['masteryState'];
  requestProbe(req: NonNullable<DiagnosisResult['probeRequest']>): void;
  requestFollowUp(req: FollowUpRequest): void;
}

// ---------------------------------------------------------------------------
// Learner model (lightweight-hybrid brief)
// ---------------------------------------------------------------------------

export interface LearnerModel {
  /** Routes a completed activity's evidence into Beta/access updates. */
  processEvidence(record: EvidenceRecord, state: LearnerState): LearnerState;
  predictTaskSuccess(instance: TaskInstance, state: LearnerState): number;
  /** The single public tier API (decisions.md A-4); economy consumes this. */
  masteryTier(skillTag: SkillTagId, state: LearnerState): MasteryTier;
  atomMasteryState(atomId: AtomId, state: LearnerState): CurriculumMasteryState;
  scaffoldFor(atomId: AtomId, state: LearnerState): ScaffoldLevel;
  selectorInputs(
    instance: TaskInstance,
    state: LearnerState,
    session: SessionMotivationState,
  ): {
    informationValue: number;
    learningValue: number;
    transferNeed: number;
    representationNeed: number;
    accessRisk: number;
  };
  summariseProgress(state: LearnerState): ParentSummary;
}

// ---------------------------------------------------------------------------
// Curriculum graph (developmental-progression brief)
// ---------------------------------------------------------------------------

export interface CurriculumGraph {
  getAtom(id: AtomId): AtomDef;
  allAtoms(): readonly AtomDef[];
  topologicalOrder(): readonly AtomId[]; // throws if not a DAG
  getReadyAtoms(learner: LearnerState, itemStates: readonly ItemState[]): readonly AtomDef[];
  /** The curriculum state of one atom (optional: older stubs omit it). */
  deriveAtomState?(atomId: AtomId, learner: LearnerState, itemStates: readonly ItemState[]): CurriculumMasteryState;
  getProbeFrontier(learner: LearnerState): readonly AtomDef[];
  rollbackTarget(atomId: AtomId, errorType: string): AtomDef;
  clusterIntroductionOrder(domain: AtomDef['domain']): readonly (readonly AtomId[])[];
  checkMilestone(
    milestone: MilestoneDef,
    learner: LearnerState,
    itemStates: readonly ItemState[],
  ): { open: boolean; missing: readonly string[] };
}

// ---------------------------------------------------------------------------
// Task generation (automated-item-generation brief)
// ---------------------------------------------------------------------------

export interface WorldSnapshot {
  animals: readonly { speciesId: string; name: string }[];
  unlockedSpecies: readonly string[];
  supplies: Record<string, number>;
  currencyCode: string;
  locationId: string | null;
}

export interface TaskRequest {
  profileId: ProfileId;
  intent: TaskIntent;
  scaffold: ScaffoldLevel;
  world: WorldSnapshot;
  recentContextFamilies: readonly string[];
  rng: Rng;
  /** Chore/scene context — templates carrying this scenarioTag are preferred
   *  (intrinsic integration: the maths belongs to the work on screen). */
  scenarioTag?: string;
  /** N-57: the answers the child has just met, oldest first. When a template
   *  leaves the generator a choice of numbers it steers away from these. */
  recentAnswers?: readonly number[];
  /** N-63: true while only the ladder's first step (the tens) is open. A
   *  multiplication or division CONCEPT job (equal groups, arrays, sharing…)
   *  then stays small: a group of 2, 5 or 10 and a whole of at most 20
   *  (tuning: `tables.firstStepGroupSizes`, `tables.firstStepMaxTotal`). */
  smallGroups?: boolean;
}

export interface TaskGenerator {
  /** Generates and validates; falls back to curated instances; never throws to gameplay. */
  generate(req: TaskRequest): ValidatedTaskInstance;
  validate(inst: TaskInstance, world: WorldSnapshot): ValidationResult;
}

// ---------------------------------------------------------------------------
// Diagnosis & feedback (misconceptions brief)
// ---------------------------------------------------------------------------

export interface DiagnosisEngine {
  diagnose(
    result: ActivityResult,
    instance: ValidatedTaskInstance,
    learner: LearnerState,
  ): DiagnosisResult;
}

export interface FeedbackPlanner {
  plan(
    result: ActivityResult,
    dx: DiagnosisResult,
    tier: MasteryTier,
    instance: ValidatedTaskInstance,
  ): FeedbackPlan;
}

// ---------------------------------------------------------------------------
// Session direction (motivation brief)
// ---------------------------------------------------------------------------

export interface SessionDirector {
  /** `calendarDate` (YYYY-MM-DD) is stamped on the day it begins (N-56). */
  startDay(profileId: ProfileId, calendarDate?: string): GameDayState;
  currentOffers(day: GameDayState): readonly ChoiceOffer[];
  onActivityResolved(day: GameDayState, record: EvidenceRecord): GameDayState;
  advancePhase(day: GameDayState): GameDayState; // only at phase completion, never by timer
  shouldOfferClosure(day: GameDayState, motivation: SessionMotivationState): boolean;
}

export interface EthicsRules {
  readonly animalHarmFromAbsence: false;
  readonly careDebtWhileClosed: false;
  readonly affectionContingentOnScore: false;
  readonly lossBasedStreaks: false;
  readonly randomRewardSchedules: false;
  readonly publicRankingsOrLeaderboards: false;
  readonly rewardForDecliningStop: false;
  readonly postStopRetentionPrompt: false;
  readonly guiltOrUrgencyDialogue: false;
  readonly notificationsOrReEngagement: false;
  readonly timeLimitedEvents: false;
  readonly visibleTimers: false;
  readonly remoteTelemetry: false;
  readonly currencyLossForWrongAnswer: false;
  /**
   * Whether any child-originated content may leave the device, BY POLICY.
   * Always false in this frozen constant — the live, effective permission
   * (set by a grown-up switching on Ask Pip or Talk Back) is exposed on
   * EthicsGuard.remoteInferenceOptIn instead, never here.
   */
  readonly remoteInferenceOptIn: false;
}

export interface EthicsGuard {
  readonly rules: Readonly<EthicsRules>; // frozen
  /**
   * The EFFECTIVE remote-inference permission — a live capability flag the
   * orchestrator constructs the guard with. Distinct from
   * rules.remoteInferenceOptIn, which is always false by policy; this can be
   * true once a grown-up has opted in. Better-voice TTS does not set this:
   * it sends the game's own catalogue strings and no child data.
   */
  readonly remoteInferenceOptIn: boolean;
  vetoDialogue(key: StringKey): boolean; // backs the string lint at runtime
  /**
   * Lint free text that never came from the catalogue — model output. The
   * catalogue rule is "nothing unreviewed ships"; generated text is
   * unreviewed by definition, so it faces the same lint before display.
   */
  vetoText(text: string): boolean;
  vetoClosureOffer(day: GameDayState): boolean;
}

// ---------------------------------------------------------------------------
// Economy
// ---------------------------------------------------------------------------

export interface EconomyPort {
  /** Pure, seeded, deterministic (motivation D7). */
  computeVisitorPayments(day: GameDayState, save: WorldSave): readonly Minor[];
  enqueueConsequence(day: GameDayState, e: ConsequenceEvent): GameDayState;
  /** Guarantee: no animal ever goes hungry for a maths error. */
  emergencyTopUp(save: WorldSave, feedKind: string): WorldSave;
}

// ---------------------------------------------------------------------------
// Persistence (platform strategy §Storage; adaptive-retrieval D15)
// ---------------------------------------------------------------------------

export interface EvidenceStore {
  append(record: EvidenceRecord): void; // sync enqueue, async flush
  flush(): Promise<void>; // called at save points
  iterate(profileId: ProfileId, fromSeq?: number): AsyncIterable<EvidenceRecord>;
  countForProfile(profileId: ProfileId): Promise<number>;
  deleteForProfile(profileId: ProfileId): Promise<void>;
}

/** A local reading, never included in a keeper's saved progress. An
 * unsupported or blocked persistence check is distinct from a refusal. */
export interface StorageHealth {
  local: 'available' | 'readOnly' | 'unavailable';
  persistent: boolean | null;
  canRequest: boolean;
  estimateBytes: number | null;
  quotaBytes: number | null;
}

export interface SaveStore {
  listProfiles(): Promise<readonly Profile[]>;
  putProfile(profile: Profile): Promise<void>;
  deleteProfile(profileId: ProfileId): Promise<void>; // cascades: save, learner, items, evidence
  loadWorld(profileId: ProfileId): Promise<WorldSave | null>;
  saveWorld(save: WorldSave): Promise<void>; // atomic, keeps previous recovery point
  loadLearner(profileId: ProfileId): Promise<LearnerState | null>;
  saveLearner(state: LearnerState): Promise<void>;
  loadItemStates(profileId: ProfileId): Promise<readonly ItemState[]>;
  /** Atomic append(evidence) + put(itemState) in one transaction. */
  commitOutcome(record: EvidenceRecord, state: ItemState | null): Promise<void>;
  storageHealth(): Promise<StorageHealth>;
  requestPersistence(): Promise<boolean>;
}

// ---------------------------------------------------------------------------
// Shared services
// ---------------------------------------------------------------------------

export interface AudioPromptService {
  speak(key: StringKey, slots?: Record<string, string | number>): Promise<void>;
  /**
   * Speaks already-resolved text with no catalogue key behind it (e.g. an
   * AI-generated rephrasing) — same speech/caption contract as `speak`,
   * minus the key lookup.
   */
  speakText(text: string): Promise<void>;
  cancel(): void;
  attachHoldToHear(el: HTMLElement, key: StringKey, slots?: Record<string, string | number>): void;
}

export interface SoundCues {
  correct(): void;
  gentleRetry(): void;
  purchase(): void;
  animal(patchId: string): void;
  ui(): void;
}

export interface CoreServices {
  clock: Clock;
  rng: Rng;
}
