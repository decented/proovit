/**
 * Core shared types — the contract that every subsystem builds against.
 *
 * Layering rule (platform strategy, "Core Architectural Rule"): nothing in
 * src/core imports from src/world, src/ui or src/app, and nothing here may
 * reference a Three.js or DOM type. The learning core runs headless; the
 * renderer displays application state, it never owns it.
 *
 * Naming and id conventions: docs/decisions.md A-8.
 */

import type { GroupFocus } from './scheduler/groupFocus';
import type { PracticeDay } from './scheduler/practiceDay';
import type { PlayAggregates, PlaySession } from './session/playHistory';
import type { PurchaseRecord } from './economy/purchaseLog';

// ---------------------------------------------------------------------------
// Identifiers
// ---------------------------------------------------------------------------

export type ProfileId = string; // random local uuid — never derived from identity
export type SessionId = string;
export type AtomId = string; // e.g. "mult.fact.6x7"
export type CueItemId = string; // e.g. "mult.fact.6x7#symbolic"
export type FamilyId = string; // e.g. "fam.mult.6x7x42"
export type SkillTagId = string; // e.g. "totalling", "giving-change"
export type StringKey = string; // string-catalogue key, e.g. "chore.feeding.invite"
export type MinigameId =
  | 'equal-sharing'
  | 'group-making'
  | 'array-builder'
  | 'fill-to-capacity'
  | 'feed-order'
  // The newer minigames (one registry entry each; see
  // src/ui/minigames/index.ts and docs/decisions.md).
  | 'muck-clearing'
  | 'basket-planner'
  | 'tens-frame'
  | 'tray-tens'
  | 'stepping-stones'
  | 'fact-triangle'
  | 'balance-scale'
  // Pack pictures for tables up to 12 (progression slice 3, N-70).
  | 'pack-shelf'
  | 'derivation';

// ---------------------------------------------------------------------------
// Time & determinism
// ---------------------------------------------------------------------------

/** Injected clock — the core never reads Date directly. */
export interface Clock {
  nowUtcMs(): number;
  monotonicMs(): number;
  /** The device's local calendar date, YYYY-MM-DD — the keeper's own day. */
  localDate(): string;
}

/** Deterministic seeded RNG — the core never calls Math.random. */
export interface Rng {
  /** [0, 1) */ next(): number;
  int(minInclusive: number, maxInclusive: number): number;
  pick<T>(items: readonly T[]): T;
  fork(label: string): Rng;
}

// ---------------------------------------------------------------------------
// Money & currency (decisions.md A-11: integer minor units everywhere)
// ---------------------------------------------------------------------------

export interface CurrencyDef {
  code: string; // "GBP" | "USD" | "EUR" | "SATS" | ...
  name: string;
  symbol: string; // "£"
  minorPerMajor: number; // 100 for £/$/€; 1 for sats
  decimalDisplay: boolean; // true → 2-dp display; false → integers
  denominationsMinor: readonly number[]; // coins/notes for money tasks, ascending
  format(amountMinor: number): string;
  /**
   * A coin or note named by its face, as a child names the one in their
   * hand: "50p", "£2" (N-82). Amounts keep `format`. Absent: `format`.
   */
  faceLabel?(amountMinor: number): string;
}

/** All wallet amounts are integer minor units of the active currency. */
export type Minor = number;

// ---------------------------------------------------------------------------
// Curriculum registry (developmental-progression brief)
// ---------------------------------------------------------------------------

export type AtomKind = 'concept' | 'strategy' | 'fact';
export type CurriculumMasteryState =
  | 'NotIntroduced'
  | 'Introduced'
  | 'ConceptSecure'
  | 'Acquiring'
  | 'Fluent'
  | 'Durable'
  | 'Repair';
export type ScaffoldLevel = 'A' | 'B' | 'C' | 'D';

export interface AtomDef {
  id: AtomId;
  kind: AtomKind;
  domain: 'counting' | 'bonds' | 'addsub' | 'mult' | 'div' | 'place' | 'money' | 'fractions';
  cluster?: string; // e.g. "tables-cluster-1"
  prerequisites: readonly { atomId: AtomId; critical: boolean }[];
  factFamilyId?: FamilyId;
  operands?: readonly number[];
  result?: number;
  strategyIds?: readonly AtomId[];
  representations: readonly Representation[];
  problemForms: readonly string[]; // e.g. ["sharing","grouping","missing-factor"]
  scenarioTags: readonly string[]; // task-generator compatibility (spec §12)
  skillTags?: readonly SkillTagId[]; // economy consequence tiers key off these
  difficultyDefault: number; // 0..1 prior
  curriculumTags?: { englandYear?: number; ageBand?: readonly [number, number] }; // metadata ONLY, never gates
}

export interface MilestoneDef {
  id: string;
  atomClusterIds: readonly string[];
  minState: CurriculumMasteryState; // default "ConceptSecure"
  requireTransfer: boolean;
  /**
   * Share (0..1] of the clusters' atoms that must individually pass for the
   * milestone to open. Defaults to 1 (every atom). A milestone that gates a
   * world unlock can set this below 1 so "these ideas are growing" opens the
   * gate rather than "every last fact is fully evidenced" — otherwise a
   * broad-cluster gate is months away and reads as a wall, not a path.
   */
  coverageShare?: number;
  /** Per-milestone override of `milestoneUnhintedSpacedSuccesses`. */
  minUnhintedSuccesses?: number;
  /** Per-milestone override of `milestoneMinSessions`. */
  minSessions?: number;
  /** Per-milestone override of `milestoneConfirmDelayDays`. */
  confirmDelayDays?: number;
}

// ---------------------------------------------------------------------------
// Representations, stages, transfer (manipulatives + measuring briefs)
// ---------------------------------------------------------------------------

/** Representation ladder (measuring brief D7). */
export type Representation =
  | 'animal-manipulative'
  | 'neutral-manipulative'
  | 'pictorial'
  | 'diagram'
  | 'oral'
  | 'symbolic';

/** Concreteness-fading stage ladder per atom (manipulatives brief D2). */
export type RepresentationStage = 'M0' | 'M1' | 'R0' | 'R1' | 'S0' | 'S1';

export type TransferDistance =
  | 'none'
  | 'bridge'
  | 'near'
  | 'spatial'
  | 'linguistic'
  | 'unknown-position'
  | 'cross-context'
  | 'far';

export type ContextNovelty =
  | 'practised'
  | 'new-values'
  | 'new-surface'
  | 'new-representation'
  | 'new-structure';

// ---------------------------------------------------------------------------
// Scheduler (adaptive-retrieval brief)
// ---------------------------------------------------------------------------

export type SchedulerMasteryState =
  | 'unseen'
  | 'encoding'
  | 'learning'
  | 'consolidating'
  | 'secure'
  | 'durable'
  | 'maintenance';

/** Per-skill consequence tier (farm-park-game-design.md §4.5). */
export type MasteryTier = 'learning' | 'consolidating' | 'fluent';

export interface OutcomeSummary {
  atUtc: number;
  correct: boolean;
  hinted: boolean;
  scored: boolean;
  /** Scored first-try success, distinct from a repair with no hint. */
  independent?: boolean;
  /** Shorter recall interval when an opened question was answered later. */
  recallGapMs?: number;
}

export interface ItemState {
  profileId: ProfileId;
  cueItemId: CueItemId;
  familyId: FamilyId;
  atomId: AtomId;
  stabilityDays: number; // S, clamped per tuning
  difficulty: number; // D, clamped per tuning
  masteryState: SchedulerMasteryState;
  lastScoredReviewAt: number | null; // UTC ms
  /** Most recent completed unscored turn with help or a worked example. */
  lastTeachingAt?: number;
  nextDueAt: number | null; // UTC ms
  reviewCount: number; // scored reviews; jitter seed input
  unhintedSuccessDates: readonly number[]; // distinct local-date stamps (ms at midnight)
  recentOutcomes: readonly OutcomeSummary[]; // rolling window
  teachingMode: boolean;
}

export type TaskPurpose =
  | 'warmup'
  | 'due'
  | 'relearn'
  | 'new'
  | 'transfer'
  | 'postErrorRetest'
  | 'relatedSupport'
  | 'choreRequired'
  | 'settlement'
  | 'purchase'
  | 'wholesaler'
  | 'discovery';

/** The scheduler picks the maths; the generator supplies the scenario. */
export interface TaskIntent {
  practiceFocus?: GroupFocus;
  cueItemId: CueItemId;
  atomId: AtomId;
  familyId: FamilyId;
  promptForm: string; // symbolic | array | groups | story | ...
  targetRepresentation: Representation;
  stage: RepresentationStage;
  purpose: TaskPurpose;
  schedulerReason: string; // human-readable why (selection audit)
  selectionReasonCodes: readonly string[]; // machine codes (full-hybrid door)
  predictedRecall: number | null;
  previousIntervalSeconds: number | null;
  contextNovelty: ContextNovelty;
  isBridgeItem: boolean;
  isDelayedCheck: boolean;
}

export interface SessionPlanSlot {
  intent: TaskIntent;
  share: 'due' | 'fragile' | 'new' | 'transfer' | 'warmup';
}

export interface SessionPlan {
  profileId: ProfileId;
  builtAtUtc: number;
  slots: readonly SessionPlanSlot[];
  newCueBudget: number;
  /**
   * Consecutive plans (this one included) whose due demand exceeded the
   * review-load cap. The caller persists it on LearnerState so "three
   * consecutive sessions" survives app relaunches.
   */
  overloadedSessions: number;
  /** True when the overload run has reached the pause threshold: no new
   *  FACT atoms this session (concepts and strategies still flow). */
  newFactsPaused: boolean;
}

// ---------------------------------------------------------------------------
// Learner model (lightweight-hybrid brief)
// ---------------------------------------------------------------------------

export interface BetaState {
  alpha: number;
  beta: number;
  lastObservedDay: number | null; // game-day number
  effectiveEvidence: number;
}

export type ConceptChannel =
  | 'conceptInteractive'
  | 'conceptVisual'
  | 'conceptSymbolic'
  | 'procedural'
  | 'transferNear'
  | 'transferNovel';

export interface AtomLearnerState {
  channels: Partial<Record<ConceptChannel, BetaState>>;
  support: {
    minimumHelpfulHint: number | null;
    independentSuccesses: number;
    scaffoldedSuccesses: number;
  };
  misconceptions: Record<string, { evidence: number; lastSeenDay: number }>;
  stage: RepresentationStage; // concreteness-fading stage (StageEngine-owned)
  recentContextFamilies: readonly string[]; // for novelty stamping
  /**
   * Rolling window of recent scorable trials for this atom — the StageEngine's
   * decision input (concreteness fading, manipulatives brief D7). Written by
   * the orchestrator after each recorded activity; optional so saves made
   * before the field existed rehydrate cleanly. Structurally identical to
   * `StageTrial` in core/curriculum/stageEngine.ts.
   */
  stageTrials?: readonly StageTrialSnapshot[];
  /**
   * "Not today" put-downs for this atom (G-13), interpreted from context —
   * never by asking the child. notConfident: support was already delivered
   * before the put-down. notReady: put down cold on unfamiliar ground.
   * notInterested: put down cold on practised ground. The scheduler respects
   * a same-day decline by stepping the atom to the back of the queue.
   * Optional so pre-feature saves rehydrate cleanly.
   */
  declines?: {
    total: number;
    notConfident: number;
    notReady: number;
    notInterested: number;
    lastDay: number | null;
  };
}

/** One persisted StageEngine trial (see AtomLearnerState.stageTrials). */
export interface StageTrialSnapshot {
  stage: RepresentationStage;
  correct: boolean;
  /** Absent in saves from before corrected answers were tracked here. */
  selfCorrected?: boolean;
  assistLevel: number;
  workedSolutionShown: boolean;
  randomSearch: boolean;
  misconceptionCode: string | null;
  activeResponseMs: number | null;
  isBridgeItem: boolean;
  contextFamily: string;
  transferDistance: TransferDistance;
  sessionId: string;
}

export type AccessModality =
  | 'tap'
  | 'drag'
  | 'multiDrag'
  | 'textInstruction'
  | 'spokenInstruction'
  | 'symbolReading';

export interface AccessObservation {
  probability: number; // 0..1 functional observation — NEVER a diagnosis
  confidence: number;
  evidenceCount: number;
  distinctTasks: number;
  distinctOccasions: number;
  lastUpdatedDay: number;
}

export interface LearnerState {
  practiceDay?: PracticeDay;
  schemaVersion: number;
  profileId: ProfileId; // no age, no curriculum start point — structural
  atoms: Record<AtomId, AtomLearnerState>;
  strategies: Record<AtomId, BetaState>;
  access: Partial<Record<AccessModality, AccessObservation>>;
  latencyBaselines: Record<string /* interactionFamily */, { ewmaMs: number; n: number }>;
  /**
   * Scheduler RT baselines (adaptive-retrieval D6), persisted with the learner
   * state so per-child latency personalisation survives relaunches: ln(rt-ms)
   * samples per `${inputMode}|${interactionDemand}` key. Written by the
   * learner model from the same evidence stream the scheduler observes; the
   * scheduler rehydrates from here when it builds a session plan. Optional —
   * absent on saves made before this field existed.
   */
  rtSamples?: Record<string, readonly number[]>;
  /** Rolling completed-activity durations (ms) feeding the session pace estimate. */
  paceSamplesMs?: readonly number[];
  /**
   * Consecutive session plans whose due demand exceeded the review-load cap
   * (progression readiness rule 2). Persisted so the "three consecutive
   * sessions" rule means sessions, not app launches. Optional — absent on
   * older saves, which reads as 0.
   */
  overloadedSessions?: number;
  /**
   * The answers to the child's most recent tasks, oldest first (N-57), so a
   * fresh task's numbers can steer away from them across reloads. Optional —
   * absent on older saves, which reads as no memory yet.
   */
  recentAnswers?: readonly number[];
  /**
   * Times-table families (fam.mult.AxBxP) whose very first scored answer was
   * right without help: "answered straight off". A few of a table's, a hard
   * one among them, mark that table known for now (progression slice 1).
   * Optional: absent on older saves, which reads as none.
   */
  firstTryFamilies?: readonly string[];
  discoveryComplete: boolean;
}

/** Ephemeral — reset each game-day, never persisted as traits. */
export interface SessionMotivationState {
  repeatedFailures: number;
  helpRequests: number;
  frustrationProxy: number; // 0..1
  boredomProxy: number; // 0..1
  healthyStopReadiness: number; // 0..1
  recentActivityKinds: readonly string[];
}

// ---------------------------------------------------------------------------
// Task templates & instances (automated-item-generation brief)
// ---------------------------------------------------------------------------

export type DemandLevel = 0 | 1 | 2 | 3;

/** The six full-hybrid demand axes + access-demand extensions (defaults 0). */
export interface AccessDemandProfile {
  reading?: DemandLevel;
  spoken?: DemandLevel;
  motor?: DemandLevel;
  visualSpatial?: DemandLevel;
  load?: DemandLevel; // working memory
  novelty?: DemandLevel;
  distractorLoad?: DemandLevel;
  temporal?: 0; // structurally zero: no timed tasks exist in v1
}

export type InteractionDemand = 'tap' | 'drag' | 'multi-drag' | 'number-entry' | 'ordering';

export interface VariableDef {
  name: string;
  kind: 'integer' | 'minor'; // minor = money minor units
  min: number;
  max: number;
  step?: number;
}

export interface PromptPattern {
  textKey: StringKey; // controlled-language template key with {slots}
  audioKey?: StringKey; // defaults to textKey
  iconId: string;
}

export interface TaskTemplate {
  templateId: string;
  templateVersion: string;
  status: 'live' | 'quarantined';
  atomSelectors: readonly string[]; // atom-id patterns it can serve, e.g. "mult.fact.*"
  scenarioTags: readonly string[];
  minigameId: MinigameId | 'numeric' | 'settlement' | 'wholesaler' | 'purchase' | 'world-mission';
  representationModes: readonly Representation[];
  unknownSlots: readonly string[]; // e.g. ["total","amountEach","groupCount"]
  variables: readonly VariableDef[];
  constraints: readonly string[]; // declarative exprs for the constraint engine
  promptPatterns: Record<string /* unknownSlot */, PromptPattern>;
  distractorModels?: readonly string[]; // named error-model ids (shared registry)
  demands: AccessDemandProfile;
  divisionSemantics?: 'sharing' | 'grouping';
  interactionDemand: InteractionDemand;
  intrinsicIntegrationNote: string; // what world outcome the maths determines (motivation D2)
  difficultyFeatures: readonly string[];
  curatedFallbacks: readonly Record<string, number>[]; // pre-validated variable bindings
  qLoadings?: Record<AtomId, number>; // calibration metadata (full-hybrid door)
  evidenceRuleId?: string;
}

export interface ScenarioBinding {
  animalSpecies?: string;
  animalNames?: readonly string[];
  animalCount?: number;
  itemKind?: string; // "scoop" | "carrot" | "egg" | "bag" | "coin" | ...
  /** The vessel the prompt names ("bowl", "trough", "barrow", …) — the
   *  container the view draws, so the props follow the words (N-10). */
  containerKind?: string;
  locationId?: string;
  /**
   * The counts the task ASSUMES are in the scene, minted by the generator's
   * deriveOnScreenCounts and validated for agreement with the instance's own
   * variables and the world snapshot. Advisory to renderers: views/world code
   * should derive rendered counts from these (or from the same validated
   * task.variables) — no runtime check inspects the rendered scene itself.
   */
  onScreenCounts: Record<string, number>;
}

/** A specific independent attempt with the same knowns, unknown and atom.
 * Reference local evidence by sequence without copying personal details. */
export interface ProbeSource {
  seq: number;
  worldId: string;
  mechanicId: string;
  equivalenceKey: string;
  representation: Representation;
  usedManipulative: boolean;
}

/** Optional on pre-platform tasks. The mathematical identity and the way
 * the player acted on it are deliberately separate. */
export interface TaskOrigin {
  worldId?: string;
  mechanicId?: string;
  constructId?: string;
  equivalenceKey?: string;
  probeSource?: ProbeSource;
}

export interface TaskInstance extends TaskOrigin {
  instanceId: string; // `${templateId}:${templateVersion}:${seed}`
  templateId: string;
  templateVersion: string;
  generatorBuild: string;
  seed: number;
  intent: TaskIntent;
  locale: string;
  variables: Record<string, number>;
  canonicalExpression: string; // e.g. "4 * 3"
  canonicalAnswer: number;
  acceptedEquivalents: readonly string[];
  distractors?: readonly { value: number; errorModel: string }[];
  representation: Representation;
  symbolicAlongside: boolean;
  unknownSlot: string;
  promptTextKey: StringKey;
  promptSlots: Record<string, string | number>;
  scenarioBinding: ScenarioBinding;
  minigameId: TaskTemplate['minigameId'];
  divisionSemantics?: 'sharing' | 'grouping';
  demands: AccessDemandProfile;
  interactionDemand: InteractionDemand;
  difficultyBand: number; // 0..4 template-declared
  predictedDifficulty: { value: number; se: number; provisional: true };
  contextFamily: string;
  contentHash: string;
  /**
   * The objects the answer counts are deliberately on screen (early counting
   * work, where seeing them IS the task). Authored per template; views must
   * read this rather than infer a counting task from its id.
   */
  countVisible: boolean;
  /**
   * N-82: the unknown is an amount of money and the prompt shows the major
   * unit (£), so the answer is typed in the wallet's currency, as at the
   * shop and the till. Absent: a plain number (a count of coins, or pence
   * under a prompt that shows only pence).
   */
  answerInCurrency?: true;
  /** Wallet amount for family examples, even when answering in pence or sats. */
  answerLabel?: string;
}

/** Branded type: only the validator can mint one — the no-bypass gate. */
export type ValidatedTaskInstance = TaskInstance & { readonly __validated: unique symbol };

export interface ValidationResult {
  ok: boolean;
  checks: readonly { name: string; pass: boolean; detail?: string }[];
}

// ---------------------------------------------------------------------------
// Minigames (manipulatives brief) — registry contract: task in → evidence out
// ---------------------------------------------------------------------------

export type ManipulativeErrorCode =
  | 'MOTOR_MISDROP'
  | 'UNEQUAL_SHARE'
  | 'GROUP_SIZE_WRONG'
  | 'TOTAL_MISMATCH'
  | 'GAP_OVERLAP'
  | 'SCALE_INTERVAL'
  | 'COUNT_SKIP'
  | 'COUNT_DOUBLE'
  | 'RANDOM_SEARCH'
  | 'INCOMPLETE';

export interface ScaffoldProfile {
  ghostSlots: 'full' | 'boundaries' | 'off';
  snapMode: 'hard' | 'soft' | 'free';
  overlay: 'on_commit' | 'off'; // never 'continuous'
  progressiveAffordance: boolean;
  goalPrompt: 'text_audio' | 'audio' | 'off';
  workedActionAvailable: boolean;
}

export interface HintEvent {
  stage: number; // feedback ladder stage 0..6
  atMs: number; // monotonic
  requested: boolean; // true = child asked; false = offered after inactivity
  kind: string;
}

export interface LatencyComponents {
  decisionMs: number; // prompt-interactive → first meaningful action
  executionMs: number; // first action → final response
  excludedMs: number; // narration/animation/backgrounded time excluded
  interactionDemand: InteractionDemand; // normalisation key
  renderReadyAt: number; // monotonic ms
  firstActionAt: number | null;
  submittedAt: number;
  interrupted: boolean;
  backgroundMs: number;
}

/** What a minigame reports on completion (evidence out). */
export interface ActivityResult {
  taskInstanceId: string;
  minigameId: TaskTemplate['minigameId'];
  firstResponse: number | string | null;
  finalResponse: number | string | null;
  mathematicallyCorrect: boolean;
  selfCorrected: boolean;
  independentlyCorrect: boolean; // per manipulatives D8
  assistLevel: number; // 0..6 max ladder stage used
  hints: readonly HintEvent[];
  errorCodes: readonly ManipulativeErrorCode[];
  misconceptionCode: string | null; // classified by feedback subsystem
  repaired: boolean;
  workedSolutionShown: boolean;
  randomSearch: boolean;
  representationRevealCount: number;
  latency: LatencyComponents;
  misdropCount: number;
  undoCount: number;
  instructionReplays: number;
  dragCancellations: number;
  nearMissCount: number; // derived; raw coordinates discarded
  inputModesUsed: readonly ('drag' | 'tapToPlace' | 'keyboard')[];
  strategyObservations: readonly string[]; // e.g. "cyclic-dealing"
  usedManipulative: boolean;
  stateSnapshots: readonly unknown[]; // semantic state at commit and at each error
  // 'declined' is the child's own "not today" (gap G-13) — a dignified
  // put-down recorded as evidence, never scored, never a silent pause.
  completionState: 'completed' | 'exited' | 'interrupted' | 'declined';
  /**
   * Embedded-assessment evidence for in-world chores, where there is no
   * explicit answer button to mark. The first arrangement the child holds
   * still is the most diagnostically useful signal; the commitment is a farm
   * action rather than a submit press.
   *
   * Optional while only crate-packing is in-world — tighten to required once
   * the remaining chores convert.
   */
  firstStableState?: unknown | null; // held still for feel.interaction.stableStateMs
  commitmentType?: string; // 'cart-lever' | 'feed-bell' | 'gate'
  revisionsBeforeCommit?: number;
}

// ---------------------------------------------------------------------------
// Feedback & diagnosis (misconceptions brief)
// ---------------------------------------------------------------------------

export type ErrorHypothesis =
  | 'mastered_slip'
  | 'not_yet_established'
  | 'misconception'
  | 'procedural_bug'
  | 'guess'
  | 'interface_difficulty'
  | 'language_barrier'
  | 'retrieval_weak'
  | 'fluency_gap';

export interface MisconceptionRule {
  id: string;
  appliesTo: readonly string[]; // atom ids or domain tags
  predictionRules: readonly { condition: string; predictedAnswer: string }[];
  counterevidence: readonly string[];
  probeTaskFamilies: readonly string[];
  requiredContexts: readonly Representation[];
  interventionId: string;
  stringFamily: string; // voice-reviewed feedback string-key prefix
}

export interface DiagnosisResult {
  posterior: Partial<Record<ErrorHypothesis, number>>;
  topMisconceptionId?: string;
  recommendation:
    | 'proceed'
    | 'lightRetry'
    | 'probe'
    | 'intervene'
    | 'reduceFriction'
    | 'discardEvidence';
  probeRequest?: { atomId: AtomId; ruleId: string; taskFamilies: readonly string[] };
  interventionId?: string;
  matchedErrorRules: readonly string[];
}

export type FeedbackStage = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface FollowUpRequest {
  kind:
    | 'guidedReconstruction'
    | 'independentContrast'
    | 'nextSessionVaried'
    | 'representationChange'
    | 'mixedTempting'
    | 'delayedTransfer';
  atomId: AtomId;
  misconceptionId?: string;
}

export interface ConsequenceEvent {
  kind: 'callback' | 'shortDelivery' | 'walletDiscrepancy' | 'surplusStack' | 'careNudge';
  tier: MasteryTier;
  afterActivities?: number;
  walletDeltaMinor?: Minor;
  inventoryDelta?: Record<string, number>;
  discrepancyId?: string;
  /** careNudge only: which chore's world state gets the later mention. */
  choreId?: ChoreId;
}

export interface FeedbackPlan {
  timing: 'immediate' | 'endOfSequence' | 'deferredWorldNudge' | 'standsUntilNoticed';
  ladderStage: FeedbackStage;
  stringKeys: readonly StringKey[]; // never raw strings; open to a voice review
  showSymbolCaption: boolean;
  consequence?: ConsequenceEvent;
  followUps: readonly FollowUpRequest[];
}

// ---------------------------------------------------------------------------
// The unified evidence record (decisions.md A-1)
// ---------------------------------------------------------------------------

export type DayPhase = 'morning' | 'gatesOpen' | 'settlement' | 'spendSave' | 'dayComplete';

export interface AtomStateSnapshot {
  atomId: AtomId;
  cueItemId?: CueItemId;
  stabilityDays: number | null;
  difficulty: number | null;
  masteryState: SchedulerMasteryState | null;
  channelMeans: Partial<Record<ConceptChannel, number>>;
  stage: RepresentationStage | null;
  supportLevel: number | null;
}

export interface AdaptationContext {
  presentationModesOffered: readonly string[];
  presentationModesUsed: readonly string[];
  inputMode: 'drag' | 'tapToPlace' | 'keyboard' | 'mixed';
  adaptationReasonsActive: readonly string[];
  accessDiscountApplied: number; // 0..accessDiscountMax, for audit
  childRelativeLatencyZ: number | null; // null until baseline exists
}

/**
 * One record per completed learning interaction. Append-only, per-profile,
 * local-only. Ground truth for both models; rich enough for the full-hybrid
 * roadmap. Nothing here may ever reach player-facing UI.
 */
export interface EvidenceRecord {
  // Identity & versions
  recordId: string;
  schemaVersion: number;
  appVersion: string;
  modelVersion: string;
  contentVersion: string;
  profileId: ProfileId; // pseudonymous uuid — never a name
  sessionId: SessionId;
  seq: number; // monotonic per profile
  timestamp: number; // epoch ms, on-device only (decisions.md A-2)
  gameDay: number; // Shared learning-day count. The farm's calendar remains on WorldSave.
  dayPhase: DayPhase | 'adventure' | 'everyday';

  // Task (coding + provenance — copied, not referenced)
  task: TaskOrigin & {
    contextChange?: 'surface-variant' | 'changed-action' | 'changed-representation';
    instanceId: string;
    templateId: string;
    templateVersion: string;
    seed: number;
    contentHash: string;
    atomIds: readonly AtomId[];
    cueItemId: CueItemId;
    familyId: FamilyId;
    promptForm: string;
    representation: Representation;
    symbolicAlongside: boolean;
    stage: RepresentationStage;
    contextTags: readonly string[];
    contextFamily: string;
    numericalParams: Record<string, number>;
    /** Question the keeper actually saw. Older records contain only the parameters. */
    question?: { key: StringKey; slots: Record<string, string | number>; answer: number; expression: string; answerLabel?: string };
    difficultyBand: number;
    languageDemand: 'none' | 'icon-label' | 'spoken' | 'written';
    interactionDemand: InteractionDemand;
    demands: AccessDemandProfile;
    transferDistance: TransferDistance;
    unknownSlot: string;
    divisionSemantics?: 'sharing' | 'grouping';
    scenarioTag: string;
  };

  // Selection (audit trail)
  selection: {
    purpose: TaskPurpose;
    schedulerReason: string;
    reasonCodes: readonly string[];
    predictedRecall: number | null;
    previousIntervalSeconds: number | null;
    contextNovelty: ContextNovelty;
    delayedRecallOpportunity: boolean;
    longDelay: boolean;
    lowEvidentialWeight: boolean; // immediate repeat
    isBridgeItem: boolean;
    isDelayedCheck: boolean;
  };

  // Response & outcome — raw AND interpreted, both kept (full-hybrid D4)
  response: {
    firstResponse: number | string | null;
    finalResponse: number | string | null;
    correct: boolean;
    selfCorrected: boolean;
    evidenceCredit: number; // 0..1 discounted credit — derived, raw fields retained
    errorType: string | null; // misconception taxonomy id (≥2-rule applies downstream)
    matchedErrorRules: readonly string[];
    errorClass: 'none' | 'interface' | 'ambiguous' | 'mathematical';
    strategyObservations: readonly string[];
    scored: boolean; // false = teaching event, never counts as retention
    postErrorRetest: boolean;
    // 'declined' is the child's own "not today" (gap G-13) — a dignified
  // put-down recorded as evidence, never scored, never a silent pause.
  completionState: 'completed' | 'exited' | 'interrupted' | 'declined';
  };

  // Support & scaffolding
  support: {
    hints: readonly HintEvent[]; // empty = unassisted
    assistLevel: number;
    scaffoldLevel: ScaffoldLevel;
    scaffolds: ScaffoldProfile | null;
    workedSolutionShown: boolean;
    usedManipulative: boolean;
    representationRevealCount: number;
  };

  // Interaction & access (private — no UI consumer, ever)
  interaction: {
    latency: LatencyComponents;
    misdropCount: number;
    undoCount: number;
    nearMissCount: number;
    dragCancellations: number;
    instructionReplays: number;
    randomSearch: boolean;
    adaptation: AdaptationContext;
  };

  // Learner-state audit
  stateBefore: readonly AtomStateSnapshot[];
  stateAfter: readonly AtomStateSnapshot[];
  modelDeltaSummary: Record<string, number>;

  confidence?: 'not-sure' | 'a-little-sure' | 'very-sure'; // reserved; no UI asks in v1
}

// ---------------------------------------------------------------------------
// Session / game-day (motivation brief)
// ---------------------------------------------------------------------------

/** `headcount`: counting the brooder's chicks (progression slice 2). */
export type ChoreId = 'feeding' | 'water' | 'mucking-out' | 'egg-collection' | 'headcount';

export interface ChoreState {
  choreId: ChoreId;
  habitat: string; // species id the chore targets today
  status: 'available' | 'inProgress' | 'done';
  invitationsShown: number;
}

export interface VisitorTurnPlan {
  ids: string[];
  total: number;
  shared: number;
  misses: number;
  planned: boolean;
  paused?: boolean;
  elapsed: number;
}

export interface GameDayState {
  /**
   * The local calendar date (YYYY-MM-DD, device clock) this farm day began
   * on. A day is resumed exactly as it was until the date moves on (N-56).
   * Optional: saves from before it have `visitDate` or nothing.
   */
  calendarDate?: string;
  /** Legacy (read-only): local date of the latest visit, as YYYYMMDD. */
  visitDate?: number;
  /**
   * Coins still in the value box from earlier days that ended before the
   * box was counted (N-56). They join this day's count; never paid out on
   * their own. Absent on most days.
   */
  boxCarryMinor?: Minor[];
  guineaTurns?: VisitorTurnPlan;
  rabbitTurns?: VisitorTurnPlan;
  groupFocusDone?: boolean;
  tableFacts?: AtomId[];
  restTablePractice?: boolean;
  dayNumber: number;
  phase: DayPhase;
  chores: ChoreState[];
  visitorSeed: number; // deterministic visitor/payment generation
  /**
   * The keeper's entrance-gate latch during the trading day. Open, visitors
   * trickle in; closed, nobody new arrives and anyone still inside lets
   * themselves out. Optional so older saves need no migration — absent reads
   * as open, which is what every day before this behaviour existed did.
   */
  gateOpen?: boolean;
  gateReminderSeen?: boolean;
  deferredCues: CueItemId[];
  mathsDecisionsMade: number;
  momentsEnjoyed: number; // active care moments counted for payments
  cleanliness: number; // 0..1 today
  gateVisit?: {
    turnout: VisitorTurnout;
    expectedMinor: Minor;
    careScore: number;
    openMs: number;
    openedUtc: number | null;
  };
  visitorWaterDone?: boolean;
  volunteerWater?: boolean;
  /** Disposed of before reaching the ground. Keep these out of the sweep on reload. */
  pathBinned?: import('./session/paths').ScrapId[];
  /** Pieces dropped during the visit, including those already swept up. */
  pathDrops?: import('./session/paths').ScrapId[];
  pathSites?: Partial<Record<import('./session/paths').ScrapId, import('./session/paths').DropSite>>;
  heldScrap?: import('./session/paths').ScrapId;
  pathLitterInPan?: string[];
  pathTidied?: boolean;
  optionalTasksDone: number;
  closureOffersMade: number;
  pendingConsequences: ConsequenceEvent[];
  settlement: SettlementState | null;
  resumePoint: ResumePoint | null;
}

export interface ResumePoint {
  project?: 'egg-stall';
  kind: 'chore' | 'minigame' | 'settlement' | 'shop' | 'wholesaler';
  taskInstance?: ValidatedTaskInstance;
  /** The scheduling intent the task was generated for — required to remount
   *  and record the SAME task on resume rather than regenerating a new one. */
  intent?: TaskIntent;
  answerProgress?: {
    draft: string;
    misses: number;
    /** Submitted direct answer that selected the current worked clue. */
    retryClueAnswer?: number;
    firstResponse: number | string | null;
    directUsed: boolean;
    directModes?: ('keyboard' | 'tapToPlace')[];
    /** Piece placements are distinct from entering the final answer. */
    placementModes?: ActivityResult['inputModesUsed'];
    workingGroups?: number[];
    representationReveals?: number;
    workedSolutionShown?: boolean;
    hints: HintEvent[];
    errors: ManipulativeErrorCode[];
  };
  minigameState?: unknown; // MinigameHandle.serialize()
  /** Support already delivered on this task before it was paused. */
  ladderEvents?: HintEvent[];
  choreId?: ChoreId;
  /** The pen the interrupted chore was for — resumes the SAME card, not the
   *  first card sharing its choreId. Optional so older saves rehydrate. */
  choreHabitat?: string;
}

export interface ChoiceOffer {
  kind: 'chore' | 'optionalTask' | 'freePlay' | 'stop';
  choreId?: ChoreId;
  /** Which pen the chore offer is for (chore matrix: one card per pen per chore). */
  habitat?: string;
  activityId?: string;
  labelKey: StringKey;
  utility: number; // selector score — logged, never shown
  declinable: true; // structural: every offer is declinable
}

// ---------------------------------------------------------------------------
// Economy (farm-park-game-design.md §4)
// ---------------------------------------------------------------------------

export interface HusbandryScore {
  happiness: number; // 0..1 across animals
  cleanliness: number; // 0..1
  decorations: number; // 0..1 (diminishing returns applied by economy)
  momentsEnjoyed: number; // count, capped by tuning
  reputationStars: 1 | 2 | 3 | 4 | 5;
}

export interface VisitorPayment {
  visitorId: string;
  amountMinor: Minor;
}

/**
 * What one visitor did today — the in-world face of value for value.
 * `first-visit` visitors leave nothing and go home; `came-back` visitors are
 * the ones who left nothing before and have returned to put something in the
 * box for both days. Only `amountMinor > 0` contributions reach the value box.
 */
export interface VisitorContribution {
  visitorId: string;
  amountMinor: Minor;
  kind: 'first-visit' | 'left-something' | 'came-back';
}

export interface VisitorTurnout {
  contributions: readonly VisitorContribution[];
  /** Came through the gates (paying or not). */
  cameCount: number;
  gaveCount: number;
  firstVisitCount: number;
  cameBackCount: number;
}

export interface SettlementState {
  payments: readonly VisitorPayment[];
  totalMinor: Minor;
  /** Scaffolding tier chosen from the child's money-skill mastery. */
  tier: 'counting' | 'grouped' | 'stretch';
  /** Grouped view for the core tier: n visitors left amount a. */
  groups: readonly { count: number; amountMinor: Minor }[];
  completed: boolean;
  yesterdayTotalMinor: Minor | null;
}

export interface WalletState {
  currencyCode: string;
  balanceMinor: Minor;
  /** Standing discrepancies awaiting discovery (fluent-tier consequences). */
  discrepancies: readonly { id: string; amountMinor: Minor; noticed: boolean }[];
}

export interface InventoryState {
  /** Supplies by kind (feedBags per species, bedding, ...). */
  supplies: Record<string, number>;
  /** One id per purchased item. Repeatable goods can occur more than once. */
  owned: readonly string[];
  /** Legacy placed decorations: itemId → world slot. Migrated into
   *  `placedItems` on load; kept so older saves rehydrate cleanly. */
  placedDecorations: Record<string, string>;
  /** Legacy single-costume field — migrated into `equippedOutfit`. */
  equippedCostume: string | null;
  /**
   * What the keeper is wearing, per costume slot. Optional so older saves
   * rehydrate cleanly (absent → derive from `equippedCostume`).
   */
  equippedOutfit?: Partial<Record<CostumeSlot, string | null>>;
  /**
   * Freely placed farm items (decorations/activities): where the child put
   * them. Positions are world metres; items can be picked up and moved.
   * Optional so older saves rehydrate cleanly (absent → derive from
   * `placedDecorations` slot coordinates).
   */
  placedItems?: readonly PlacedItem[];
  /** A stored sweeper keeps its program when placed again. */
  programmedSweepers?: readonly string[];
  pendingDeliveries: readonly { itemKind: string; quantity: number; arrivesDay: number }[];
}

/** One placed decoration/activity in the world, where the child chose. */
export interface PlacedItem {
  instanceId: string;
  itemId: string;
  x: number;
  z: number;
  /** Yaw in radians. */
  rot: number;
}

/** Keeper-made edits in farm metres. Only explicit positions and extra
 * path sections are stored. The farm joins gates to the main walk itself. */
export interface FarmLayout {
  version: 1;
  homes: Record<string, { x: number; z: number }>;
  paths: { from: { x: number; z: number }; to: { x: number; z: number } }[];
}

// ---------------------------------------------------------------------------
// Value for value — the REAL-money side (no in-game currency touches this)
// ---------------------------------------------------------------------------

/** How often the household is invited to settle up. */
export type PledgePeriod = 'weekly' | 'monthly' | 'quarterly';

/** Placeholder rails: nothing is wired to a payment processor yet. */
export type PaymentMethodId = 'card' | 'paypal' | 'bank' | 'lightning' | 'none';

export interface ValuePeriodRecord {
  startedUtc: number;
  endedUtc: number;
  /** The per-period amount that was set while this period ran. */
  pledgedMinor: Minor;
  /** Pocket money earned by the time it was settled. */
  accruedMinor: Minor;
  /** Pocket money handed to the child. Household business; never ours. */
  handedToChildMinor: Minor;
  /** What the grown-up chose to give us — may be more, less or nothing. */
  settledMinor: Minor;
  method: PaymentMethodId;
  currencyCode: string;
  daysPlayed: number;
}

/**
 * The household's standing pocket-money note. Household-wide, not per-child
 * (one user type for now), stored in profile-independent meta.
 *
 * `amountMinor`/`currencyCode` are REAL money in the grown-up's own currency
 * — never converted from, or into, the farm wallet's GBP pence. It is money
 * the household may give its own child; it is not, and never was, a figure
 * owed to us. What a household gives us is recorded per period in `history`
 * and has no standing amount at all.
 */
export interface ValuePledge {
  schemaVersion: number;
  amountMinor: Minor;
  currencyCode: string;
  period: PledgePeriod;
  periodStartUtc: number;
  daysPlayed: number;
  /** UTC 'YYYY-MM-DD' of the last day a farm day was completed. */
  lastAccrualDayKey: string | null;
  /** Farm-wallet pence the child chose to spend in the farm shop this period. */
  childShopSpendMinor: Minor;
  /** Farm-wallet pence the farm took this period — what the GUESTS left. */
  childTakingsMinor: Minor;
  /**
   * What a typical farm day is worth in the value box, averaged over the days
   * actually played this period. The yardstick `childTakingsMinor` is measured
   * against, so a full period of play earns about the whole amount and half a
   * period earns about half — with the guests' own randomness riding on top.
   */
  expectedDailyTakingsMinor: Minor;
  history: readonly ValuePeriodRecord[];
}

// ---------------------------------------------------------------------------
// World & animal registries (data, never code forks)
// ---------------------------------------------------------------------------

export interface AnimalDef {
  speciesId: string; // "goat" | "rabbit" | "chicken" | (later: "duck" ...)
  nameKey: StringKey;
  habitat: string; // "goat-pen" | "rabbit-run" | "chicken-coop" | "duck-pond"
  count: number; // animals of this species in the starter farm
  defaultNames: readonly string[];
  care: {
    feedItemKind: string; // "scoop" | "carrot" | "grain"
    feedPerAnimalRange: readonly [number, number];
    bagsPerDayPerAnimal: number; // wholesaler rate maths
    troughCapacity: number;
    producesEggs: boolean;
    eggsPerNestRange?: readonly [number, number];
    /** Bundles of fresh bedding one animal's stall takes (N-17) — grounds
     *  the mucking-out maths the same way feedPerAnimalRange grounds feeding.
     *  Optional so pre-feature fixtures stay valid. */
    beddingPerAnimalRange?: readonly [number, number];
    /** What one animal eats every day, the same every day (progression
     *  slice 1). Every herd-tied feed story uses it instead of a per-question
     *  amount, so "Bramble eats 4 scoops a day" stays true all week. */
    dailyRation: number;
    /** The pen's own morning jobs, when they are not the usual feed, water
     *  and muck out (the brooder: feed the chicks and count them). */
    jobs?: readonly ChoreId[];
  };
  plausibility: {
    onScreenCountRange: readonly [number, number];
    quantityPerAnimalRange: readonly [number, number];
  };
  moods: readonly string[]; // "content" | "curious" | "peckish" | ...
  soundCue: string; // WebAudio synth patch id
  modelId: string; // procedural model builder id
  /** A bought home. `milestoneId` is legacy: no animal waits on maths, so
   *  the registry no longer sets it, but an older custom def may. */
  unlockRequirements: null | { milestoneId?: string; priceMinor: Minor };
}

export interface ShopItemDef {
  itemId: string;
  category: 'costume' | 'decoration' | 'activity';
  nameKey: StringKey;
  iconId: string;
  priceMinor: Minor; // in GBP minor; converted for display currency
  visitorAppeal: number; // 0..1 decoration effect on payments
  repeatable?: boolean;
  unlockStars?: number;
  detailKey?: StringKey;
  worldSlot?: string; // legacy fixed slot (pre-free-placement saves only)
  modelId?: string;
  /**
   * Which part of the keeper a costume dresses. Costumes in different slots
   * compose (a hat AND wellies AND a scarf together); within a slot, wearing
   * one replaces another. Absent on non-costume items.
   */
  costumeSlot?: CostumeSlot;
}

/** The keeper's dressable slots — the wardrobe is organised by these. */
export type CostumeSlot = 'hat' | 'boots' | 'neck' | 'outfit';

export interface WholesalerItemDef {
  itemKind: string; // "feed-bag-goat" | "feed-bag-rabbit" | "grain-bag" | "bedding"
  nameKey: StringKey;
  iconId: string;
  unitsPerBag: number; // scoops per bag etc. — rate maths
  species?: string;
}

// ---------------------------------------------------------------------------
// Onboarding (first-run tour)
// ---------------------------------------------------------------------------

/**
 * The first-run tour's persisted shape. Defined here (rather than in
 * core/session/onboarding.ts, which owns the tour's behaviour) because
 * onboarding.ts imports `DayPhase`/`StringKey` from this file — declaring the
 * shape here and having onboarding.ts import it back avoids a cycle, and
 * keeps this file the single source of shapes.
 */
export interface OnboardingState {
  status: 'notStarted' | 'running' | 'skipped' | 'complete';
  beatIndex: number;
  seenBeats: readonly string[];
}

// ---------------------------------------------------------------------------
// Profiles, settings, saves (shell + persistence)
// ---------------------------------------------------------------------------

export interface AccessibilityPreferences {
  schemaVersion: number;
  instructionSpeech: boolean; // default true (available, not forced)
  captions: boolean; // default true
  textScale: 1.0 | 1.25 | 1.5;
  easierReading: boolean;
  highContrast: boolean;
  reducedMotion: boolean; // default = prefers-reduced-motion
  musicVolume: number;
  effectsVolume: number;
  speechVolume: number;
  inputMode: 'auto' | 'touch' | 'keyboardMouse'; // Control Mode
  virtualJoystick: boolean; // off by default
  tapToPlace: boolean;
  muteAll: boolean;
  /** Farm music off. Optional so older saves load unchanged; absent = playing. */
  musicMuted?: boolean;
  /** Sound effects (the cue channel) off; voice is separate. Absent = playing. */
  effectsMuted?: boolean;
  lowStressMode: boolean;
  /** Visual richness: 'auto' lets the fps probe decide (and remember);
   *  'full'/'simple' are explicit and always win (brief D5). Effects
   *  degrade before gameplay — never target size or legibility (G-4). */
  visualQuality: 'auto' | 'full' | 'simple';
}

/**
 * How the child chose their keeper to look (N-79): ids of entries in
 * `feel.keeperLook`, never colours. Every part is optional and a missing or
 * unknown id reads as the keeper every farm has had so far.
 */
export interface KeeperLook {
  skin?: string;
  hairStyle?: string;
  hairColour?: string;
  eyes?: string;
  jumper?: string;
  trousers?: string;
  glasses?: string;
}

/** The radio's stations (N-84), all generated like the farm music. */
export type RadioStationId = 'farm' | 'dance' | 'chill' | 'hoedown' | 'bedtime';
/** What the radio is set to: a station, or off. */
export type RadioChoice = RadioStationId | 'off';

export interface Profile {
  profileId: ProfileId;
  displayName: string; // lives ONLY here — never in evidence records
  farmName: string;
  avatarSeed: number;
  /** Optional so older profiles read as the usual keeper. */
  keeperLook?: KeeperLook;
  /**
   * The radio station this child last chose (N-84), or 'off'. Optional so
   * older profiles load unchanged; absent (or an id this build does not
   * know) reads as the farm tune.
   */
  radioStation?: RadioChoice;
  createdAtUtc: number;
  settings: AccessibilityPreferences;
  // NOTE deliberately absent: age, school year, curriculum start point.
}

export interface EggStallProject {
  boxSize?: import('./economy/produce').EggBox;
  ordersCollected?: number;
  sign: 'sun' | 'clover';
  orderResume?: ResumePoint;
  stage: 'signed' | 'packed' | 'stocked' | 'collected';
}

export interface WorldSave {
  shopChange?: import('./session/shopChange').ShopChange;
  garden?: import('./session/garden').Garden;
  picnic?: import('./session/picnic').PicnicProject;
  /** New keeper project. Older farms retain their established arrival schedule. */
  starterHutch?: 'planned' | { builtAfterVisits: number };
  /** Farm map spot by resident species. Older farms keep their original locations. */
  homeSites?: Record<string, string>;
  /** Absent on earlier farms. Opening one never moves its pens. */
  farmLayout?: FarmLayout;
  batches?: Partial<Record<import('./economy/produce').Goods, import('./economy/produce').Batch>>;
  /**
   * Arrivals through mornings of care (progression slice 1): the visit count
   * at which the last animal arrived, so the next one is counted from it.
   * Optional: set on the first load after the update, from that day's
   * count, so an older farm gets no flood of overdue animals. Counted in
   * mornings of care (`careMornings.count`, N-63), despite the field's name.
   */
  arrivals?: { lastArrivalAfterVisits: number };
  /**
   * Mornings of care (N-63): calendar dates on which every pen job of the day
   * was done, whether or not the value box was counted. `lastDate` is the
   * last date counted (YYYY-MM-DD), so a date counts once. Arrivals and the
   * homes countdown run on this. Optional: set on the first load after the
   * update from the settled-day count (`migrateArrivals`).
   */
  careMornings?: { count: number; lastDate: string | null };
  eggStall?: EggStallProject;
  schemaVersion: number;
  profileId: ProfileId;
  dayState: GameDayState;
  wallet: WalletState;
  inventory: InventoryState;
  animals: readonly {
    animalId: string;
    speciesId: string;
    name: string;
    careDays?: number;
    lastCareDay?: number;
    /** The player chose this name (set when they name the animal). Optional: older saves lack it. */
    named?: true;
    trust: number; // 0..1
    mood: string;
    fedToday: boolean;
    wateredToday: boolean;
  }[];
  habitatCleanliness: Record<string, number>;
  reputationStars: 1 | 2 | 3 | 4 | 5;
  reputationRolling: number;
  unlockedSpecies: readonly string[];
  /**
   * Milestones the curriculum graph has confirmed open (checkMilestone at
   * day end). Persisted so unlock gating survives relaunches; optional so
   * older saves rehydrate cleanly. A species unlock needs BOTH its milestone
   * here AND its wallet price (animal registry unlockRequirements).
   */
  openMilestones?: readonly string[];
  /**
   * The value-for-value talk has been had on this farm (shown once, the
   * first time the child opens the gates). Optional so older saves rehydrate
   * cleanly — an absent flag simply means it is still to come.
   */
  valueTalkSeen?: boolean;
  hideGateReminder?: boolean;
  hideActivityHintOffers?: boolean;
  /**
   * How far the first-run tour has got on this farm. Optional so older saves
   * rehydrate cleanly — an absent field simply means the tour is still to
   * come, exactly as for `valueTalkSeen`.
   */
  onboarding?: OnboardingState;
  /**
   * Play sessions, for the grown-ups' area. Optional so older saves rehydrate
   * cleanly — an absent field simply means none have been recorded yet.
   */
  playHistory?: readonly PlaySession[];
  /**
   * Banked totals from trimmed play sessions (gap G-12): `playHistory` is a
   * WINDOW, not a ledger — what a parent is told comes from these aggregates
   * plus the window, so trimming never changes a figure they read. Optional
   * so older saves rehydrate cleanly (absent → nothing banked yet).
   */
  playAggregates?: PlayAggregates;
  /**
   * Completed game-days, as its own counter (gap G-12): the day number no
   * longer depends on `totalsHistory.length`, so that array can be trimmed
   * to a recent window without silently resetting the farm's calendar.
   * Optional so older saves rehydrate cleanly (absent → derive from length).
   */
  daysCompleted?: number;
  /**
   * What was bought, and when — for the grown-ups' area. Optional so older
   * saves rehydrate cleanly, exactly as for `playHistory`.
   */
  purchaseLog?: readonly PurchaseRecord[];
  /**
   * Playtime after the jobs (N-78): how much active play this farm has had
   * since the last pen job of the farm day `date` was done. Only that day's
   * record is kept; another date reads as none. The phase (day, sunset,
   * night) is worked out from this and the setting below, never stored.
   * Optional so older saves rehydrate cleanly.
   */
  evening?: EveningRecord;
  /**
   * The grown-ups' choice of how long the farm stays open after the jobs
   * (N-78). Absent means the default; `minutes: null` means no limit.
   */
  playtimeAfterChores?: PlaytimeSetting;
  totalsHistory: readonly { day: number; totalMinor: Minor }[];
  lastPlayedUtc: number;
}

/** Active play counted after the jobs on one farm day (N-78). */
export interface EveningRecord {
  /** The farm day's calendar date, `YYYY-MM-DD` (N-56). */
  date: string;
  playedMs: number;
}

/** How long the farm stays open after the jobs: minutes, or null for no limit (N-78). */
export interface PlaytimeSetting {
  minutes: number | null;
}

// ---------------------------------------------------------------------------
// Parent summary (spec §17 tone — no scores, no comparisons)
// ---------------------------------------------------------------------------

export interface ParentSummary {
  /** All currently authored concepts/strategies are secure and facts have delayed retrieval evidence. */
  currentContentSecure?: boolean;
  perDomain: readonly {
    domain: AtomDef['domain'];
    labelKey: StringKey;
    secure: readonly StringKey[]; // plain-language "what's secure"
    growing: readonly StringKey[]; // "what's growing"
    // "What they're finding tricky just now" — atoms in Repair, worded as
    // opportunity, never deficit (spec §17). Distinct from `growing` so the
    // signal doesn't disappear into the optimistic bucket.
    findingHard: readonly StringKey[];
    // Concrete "what they can now do" statements, index-paired with `secure`
    // / `growing` / `findingHard` above — still string keys
    // only, so no number, score or comparison can enter through this door
    // either.
    secureExamples: readonly StringKey[];
    growingExamples: readonly StringKey[];
    findingHardExamples: readonly StringKey[];
  }[];
  sessionsThisWeek: number;
  /** Domain labels the child recently said "not today" to — shown to the
   *  grown-up as "set aside for now", a fact, never a fault. */
  restingDomains: readonly StringKey[];
  // Deliberately absent: percentages, ages, comparisons, speed.
}
