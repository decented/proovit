# Implementation brief: Learner model (Adaptive Learner Discovery — Lightweight Hybrid v0.1)

**Basis:** the design research summarised in research/vision-and-roadmap.md section 2 (the underlying report is an internal document, not published here; "the report" below means that report). Where this brief and the report differ, this brief reflects what was built; the product design documents in research/animal-care-game/ (farm-park-game-design.md, platform-and-reach-strategy.md, game-specification.md) take precedence over the research.

**Governs:** the learner model inside the headless learning core.
**Binding requirement:** weighted Bayesian evidence accumulators; no age-based placement and no single "level"; multidimensional per-atom state with uncertainty; access difficulties (reading, motor, interface) treated as competing explanations for errors, never as maths failure.

Note: the report's Godot/Android storage section is superseded by the platform strategy — this build is TypeScript, persisted via the persistence layer to versioned IndexedDB saves. Everything else in the report carries over unchanged.

## Decisions

### D1. Estimator: fractional Beta accumulators per atom-channel
Every tracked state is a Beta distribution stored as `{alpha, beta}` floats, updated with **fractional** (weighted) pseudo-counts, never whole-trial increments unless the observation is a clean independent trial. Mean = α/(α+β); variance per the standard Beta formula. No BKT, no IRT/MIRT, no Bayesian-network inference, no contextual bandit in v1 (decision log: lightweight v0.1 now, full hybrid is roadmap only — keep evidence records rich enough to train on later, implement none of the machinery).

### D2. No age input, no single level — enforced structurally
- The learning core's public API takes **no age parameter anywhere**. The spec §20.1 profile fields `approximate_age` and `curriculum_start_point` are **not implemented**; profiles carry no age and no start-point override. (Superseded by the binding requirement above and the decision log.)
- There is no `overallLevel`, `mathsAge`, or aggregate mastery percentage in any type, save file, or parent-facing screen. Aggregation for the parent summary is per-domain plain language only (D12).
- Cold start for every atom: `Beta(1,1)`. The only prior adjustment allowed: when an atom is introduced and a *directly prerequisite* atom has conservative lower bound ≥ `relatedPriorThreshold`, add `relatedPriorBoost` to α — a nudge, never mastery.

### D3. Channels per atom
Per knowledge atom, per child, separate Beta states for:
- `conceptInteractive`, `conceptVisual`, `conceptSymbolic` (representation split — manipulative success must never imply symbolic mastery)
- `procedural`
- `transferNear`, `transferNovel`
Plus non-Beta structures: `support` (independent vs scaffolded success counts, minimum helpful hint level), `misconceptions` (per error-signature: evidence, recency), and a **reference** to the retrieval scheduler's record — the scheduler owns memory strength, stability, automaticity and due dates outright (spec §5.2's "memory strength" and "automaticity" dimensions live there; the learner model never duplicates forgetting maths).
Separate top-level state families: strategy atoms (observed-use Beta), access profile (D8), session state (D9).

### D4. Evidence enters only through task evidence rules
Tasks declare an **evidence vector** (which observables contribute what weight to which atom-channel). The runtime never assumes a correct answer proves everything tagged on the task. Minigames/chores emit observables (`emitObservable`), the evidence classifier turns raw events + access classification into `EvidenceObservation`s, and only then are Beta updates applied. Effective update weight = `contribution.weight × observation.baseReliability × mathInterpretability × scaffoldIndependence(hintLevel) × interruptionAdjustment`.

### D5. Evidential weights (all tunable hypotheses — see Constants)
Clean independent correct: 1.0. Correct after general prompt: 0.55 (plus strong support-response evidence). Correct after specific/procedural hint: 0.25. Correct after answer-revealing support: **0.0 mastery evidence** — record instructional exposure only. Clean mathematical error: negative 0.85 scaled by task reliability. Ambiguous error: no maths update; raise uncertainty / queue diagnostic. Interface-classified error: **zero mathematical update**, updates access profile only. Transfer-context successes update transfer channels strongly and concept moderately; retrieval events route to the scheduler.

### D6. Decisions use conservative bounds, and one difficulty dimension at a time
- Decision statistic: `lower = mean − 1.28σ`, `upper = mean + 1.28σ`.
- Increase exactly **one** difficulty dimension (number range, steps, representation, language demand, interaction complexity, context novelty, scaffold withdrawal) when: ≥ `cleanSuccessesForStepUp` clean independent observations, conservative lower bound ≥ `stepUpLowerBound`, evidence spans ≥ 2 surface contexts, and access reliability is sufficient to interpret the performance. Never bundle a bigger number range with new text, a new gesture, and symbols in one move.
- Restore scaffolding when: 2 recent high-reliability mathematical failures, or explicit help request, or strategy impasse, or session frustration rising, or delayed retention failing despite strong immediate performance.
- Hint ladder is owned by the feedback subsystem (spec §13.6); the learner model consumes `hintLevel` and maps it to scaffold-independence weights.

### D7. Prerequisite propagation: directional and conservative
On a **clean independent success** on an advanced task: add `prereqPropagationWeight` positive fractional evidence to each prerequisite that was actually required and **not substituted by an active scaffold** (tasks declare `substitutedByScaffoldLevels`). On advanced-task failure: **never** propagate negative evidence to prerequisites; if uncertainty is high, schedule a discriminating prerequisite task. Success on a prerequisite never updates a dependent atom. The curriculum dependency graph (developmental-progression brief) supplies reachability; the learner model supplies uncertain evidence, not binary locked/unlocked flags.

### D8. Access profile: competing explanations, never diagnoses
Per modality/action family (`tap`, `drag`, `multiDrag`, `textInstruction`, `spokenInstruction`, `symbolReading`): a Beta success state plus own-history latency baselines. Populated by triangulation:
- Reading/language: failure on text task + success on mathematically equivalent spoken/low-text task ⇒ update text-access, not maths.
- Motor/drag: mis-drops, repeated acquisition, release-outside-target on a mathematically valid construction ⇒ drag-access evidence, trial not a maths failure. First-session warm-up includes a mathematically trivial tap/drag calibration beat.
- Interface unfamiliarity: rapid improvement across repeated non-mathematical interactions ⇒ familiarisation, not learning.
- Guessing: very short decision latency + inconsistency across equivalents + weak strategy trace — never inferred from one fast error.
- Slow-but-deliberate: long planning + accurate coherent work ⇒ never penalised.
- Distraction: idle/backgrounding discontinuities excluded from timing; reliability reduced.
No label strings like "dyslexia"/"dyscalcemia"/"ADHD" may exist anywhere in code, data, or UI. Access states are keyed by modality enum only. When access confidence for a modality is low, the selector prefers task variants that avoid it (`accessRisk` penalty) and the presentation layer leans on audio/demonstration. **Explicit accessibility settings always override inferred preferences.**

### D9. Session state is ephemeral
Fatigue proxy, repeated-failure count, help requests, disengagement signals, recent activity mix — reset each game-day, used only for pacing/scaffold decisions, **never persisted as traits** and never surfaced.

### D10. Latency: decomposed, private, own-baseline only
Decompose into `instructionExposureMs, planningMs, activeManipulationMs, idleOrInterruptedMs, postCompletionMs` (aligned with spec §5.4 start/stop rules). Only planning + active manipulation are educationally interpretable, normalised against the child's own EWMA baseline per (interaction family × task family). Raw or population-normed time never feeds mastery. Normalised latency is forwarded to the scheduler, where (per the adaptive-retrieval binding) it only scales the size of a *successful* update. No timer is ever rendered.

### D11. Task selection inputs (the learner model's contribution to the shared selector)
The learner model exposes, per candidate task: `informationValue` (uncertainty, discrimination tags, unobserved representations), `learningValue` (via `predictTaskSuccess` — a conservative weighted-minimum / noisy-AND over required atom-channels, ignoring prerequisites a declared scaffold substitutes for), `transferNeed`, `representationNeed`, and `accessRisk`. The selector combines these with scheduler urgency, engagement, variety, repetition and frustration terms using the policy weights, under constraints: avoid same atom too often, avoid multiple new demands, guarantee periodic lower anchor and upper stretch probe, honour player choice. Session mix in ordinary play ≈ 70% instructional/due-retrieval, 20% uncertainty-resolution/transfer, 10% stretch/anchor. Selector must return an inspectable `selectionReason`.

### D12. First-session discovery mode
Day 1 morning runs the report's broad-to-narrow discovery script in farm dress: interaction warm-up (trivial maths, calibrates tap/drag) → non-verbal quantity comparison → exact quantity/counting → composition → equal sharing → arrays → capacity → representation bridge → at most **one** stretch probe → closing care reward. Discovery mode raises `infoWeight` (see Constants), targets 12–20 useful *observations* (one activity may yield several), is fully skippable, shows no score or result screen, and hands over to the normal 70/20/10 mix from day 2. Discovery never ends against the child — it simply continues across sessions.

### D13. Mastery tiers for the economy (consequence tiering, design doc §4.5)
The economy asks the learner model "what tier is this child at for this skill?" Tier is **per skill-tag** (e.g. `totalling`, `giving-change`), computed from the atoms tagged to it:
- **Fluent:** conservative lower bound ≥ `fluentLowerBound` AND independent successes ≥ `fluentMinIndependent` AND the scheduler reports stable retrieval for the tagged fact atoms.
- **Learning:** lower bound < `learningUpperBound` OR independent successes < `learningMinIndependent`.
- **Consolidating:** everything between.
Never displayed to the child; consumed only by the consequence system and settlement scaffolding tier.

### D14. Recovery guarantees (built in, not bolted on)
No atom is ever permanently locked. One success or failure cannot cause a large jump (bounded by max fractional weight 1.0 against accumulated evidence). Contradictory evidence schedules a discriminating task pair. Free exploration of any care activity creates evidence outside the recommended route and can reopen advanced content. Inactivity reduces *confidence* (evidence decay toward the prior via `staleEvidenceDecay`) before it ever reduces conceptual mastery; forgetting of facts is the scheduler's job alone.

### D15. Persistence and determinism
Learner state serialises to a versioned JSON document stored by the persistence layer (IndexedDB, atomic write-then-swap with last-valid checkpoint — persistence subsystem's contract). Event records append to a local buffer, periodically compacted into sufficient statistics; the model must not depend on unbounded history. The core is a pure module: injected clock and seeded RNG; identical (state, policyVersion, event sequence) ⇒ identical output state, offline. Evidence records keep the rich shape of the report's telemetry schema (task version, representation, instruction modes, latency decomposition, interaction summary, hint level, error class, model delta, selection reason) so the measuring-durable-learning binding is satisfied and the full-hybrid model could later be trained — **no export, no analytics; data never leaves the device**.

## Constants

All live in the central tuning/config registry, in the learning-core section, clearly separated from feel values. **Every constant below is a tunable hypothesis** unless marked structural.

| Constant | Initial value | Rationale |
|---|---|---|
| `priorAlpha`, `priorBeta` | 1.0, 1.0 | Weak neutral cold-start prior; no age input. Structural choice, values tunable. |
| `relatedPriorBoost` | 0.5 | Weak head-start on atoms whose prerequisite is demonstrated; must not look like mastery. |
| `relatedPriorThreshold` | 0.7 | Prerequisite lower bound needed before the boost applies. |
| `conservativeZ` | 1.28 | ~80% one-sided bound; decisions weigh estimate AND uncertainty. |
| `weightCleanIndependent` | 1.0 | Full-trial evidence for clean unaided success. |
| `weightAfterGeneralPrompt` | 0.55 | Moderate credit; prompt helped. |
| `weightAfterSpecificHint` | 0.25 | Weak credit; not independent mastery. |
| `weightAfterReveal` | 0.0 | Teaching occurred; no mastery claim. |
| `weightCleanErrorNegative` | 0.85 | Mid report range 0.7–1.0, scaled by task reliability. |
| `prereqPropagationWeight` | 0.2 | Mid report range 0.15–0.30; upward-only propagation. |
| `stepUpLowerBound` | 0.75 | Conservative bound required before raising a difficulty dimension. |
| `cleanSuccessesForStepUp` | 3 | Several clean independent observations, not one lucky answer. |
| `stepUpContextSpread` | 2 | Success must not be confined to one surface pattern. |
| `scaffoldRestoreFailures` | 2 | Recent high-reliability failures that restore scaffolding. |
| `learningUpperBound` | 0.55 | Below this (or low independents) ⇒ learning tier. |
| `learningMinIndependent` | 3 | Minimum independents to leave learning tier. |
| `fluentLowerBound` | 0.85 | Conservative bound for fluent-tier consequences. |
| `fluentMinIndependent` | 5 | Fluency requires repeated independent evidence. |
| `mixInstructional` / `mixUncertainty` / `mixStretch` | 0.70 / 0.20 / 0.10 | Report's illustrative ongoing mix; selector may adapt it. |
| `discoveryInfoWeightMultiplier` | 2.0 | Information value dominates during first-session discovery. |
| `discoveryObservationTarget` | 16 (range 12–20) | Experience budget for session one, not a question count. |
| `maxStretchProbesPerSession` | 1 | Stop after one difficult experience; play must not feel like testing. |
| `guessLatencyFloorMs` | 800 | Below own-baseline floor for guess triangulation (never from a single event). |
| `latencyBaselineEwma` | 0.3 | Own-history smoothing per interaction × task family. |
| `staleEvidenceDecay` | 0.02 /game-day idle | Inactivity widens uncertainty toward the prior; never drops mastery directly. |
| `maxAtomChannelsPerEvent` | 6 | Engineering budget; keeps updates O(affected atoms). |
| `maxCandidateTasksScored` | 100 | Pre-filter by frontier/location/session before scoring. |
| `modelUpdateBudgetMs` | 5 | Low-end device budget per event. |
| `taskSelectionBudgetMs` | 20 | Post-filter selection budget. |
| `learnerStateSizeBudget` | 1 MB/profile | Compaction target. |
| `eventBufferSizeBudget` | 5 MB/profile | Compact to sufficient statistics beyond this. |

## Data shapes & interfaces

```ts
// ---- Core state ----
interface BetaState { alpha: number; beta: number; lastObservedDay: number | null; effectiveEvidence: number; }

type ConceptChannel = "conceptInteractive" | "conceptVisual" | "conceptSymbolic"
                    | "procedural" | "transferNear" | "transferNovel";

interface AtomLearnerState {
  channels: Partial<Record<ConceptChannel, BetaState>>;
  support: { minimumHelpfulHint: number | null; independentSuccesses: number; scaffoldedSuccesses: number; };
  misconceptions: Record<ErrorSignatureId, { evidence: number; lastSeenDay: number }>;
  // memory strength / automaticity / due dates: scheduler-owned, referenced by atomId — never duplicated here
}

type AccessModality = "tap" | "drag" | "multiDrag" | "textInstruction" | "spokenInstruction" | "symbolReading";
interface AccessState { success: BetaState; medianActiveMs?: number; }   // observed task access, never a diagnosis

interface LearnerState {
  schemaVersion: number;
  profileId: string;                       // no age, no curriculum start point
  atoms: Record<AtomId, AtomLearnerState>;
  strategies: Record<StrategyAtomId, BetaState>;
  access: Record<AccessModality, AccessState>;
  latencyBaselines: Record<string /* interactionFamily:taskFamily */, { ewmaMs: number; n: number }>;
}

interface SessionState {                    // ephemeral — reset per game-day, never persisted as traits
  repeatedFailures: number; helpRequests: number; frustrationProxy: number;
  recentActivityMix: TaskFamilyId[]; recentAtomExposure: Record<AtomId, number>;
}

// ---- Task contract (content registry) ----
interface TaskDefinition {
  taskId: string; taskVersion: number; taskFamily: TaskFamilyId;
  presentation: { spokenInstruction: boolean; textInstruction: boolean; symbolicNotation: boolean; context: ScenarioTag };
  accessDemands: Partial<Record<AccessModality, number>>;      // 0..1
  evidenceRules: EvidenceRule[];
  prerequisites: { atomId: AtomId; required: boolean; substitutedByScaffoldLevels: number[] }[];
  errorSignatures: ErrorSignatureId[];
  discriminationTags: string[];            // which competing explanations this task can separate
}
interface EvidenceRule {
  observable: ObservableType;
  contributions: { atomId: AtomId; channel: ConceptChannel | "strategyUse" | "factApplication"; weight: number }[];
}

// ---- Evidence flow ----
interface RawActivityEvents {
  taskId: string; taskVersion: number; representation: "interactive" | "visual" | "symbolic";
  observables: { type: ObservableType; value: unknown; atMs: number }[];
  latency: { instructionExposureMs: number; planningMs: number; activeManipulationMs: number;
             idleOrInterruptedMs: number; postCompletionMs: number };
  interactionSummary: { placements: number; misdrops: number; reversals: number; meanReleaseErrorPx: number };
  hintLevel: number;                        // 0 = independent
  outcome: { completed: boolean; mathematicallyCorrect: boolean; selfCorrected: boolean };
}

interface AccessEvidence { mathInterpretability: number /* 0..1 */; modalityUpdates: Partial<Record<AccessModality, { positive: number; negative: number }>>;
  errorClass: "none" | "interface" | "ambiguous" | "mathematical"; }

interface EvidenceObservation {
  atomContributions: { atomId: AtomId; channel: string; score: number; weight: number }[];
  isCleanIndependentSuccess: boolean; isRetrievalEvent: boolean;
  errorSignature?: ErrorSignatureId; strategyObservations: StrategyAtomId[];
  normalisedLatency?: number;
}

// ---- Learner model API (headless, deterministic, unit-tested) ----
function processActivityResult(task: TaskDefinition, events: RawActivityEvents,
  state: LearnerState, session: SessionState, scheduler: SchedulerPort, day: number): ModelDelta;

function predictTaskSuccess(task: TaskDefinition, state: LearnerState): number;   // noisy-AND / weighted min
function conservativeBounds(s: BetaState): { mean: number; lower: number; upper: number };
function selectorInputs(task: TaskDefinition, state: LearnerState, session: SessionState):
  { informationValue: number; learningValue: number; transferNeed: number; representationNeed: number; accessRisk: number };
function masteryTier(skillTag: SkillTagId, state: LearnerState, scheduler: SchedulerPort):
  "learning" | "consolidating" | "fluent";                                       // consumed by economy/settlement
function summariseProgress(state: LearnerState): ParentSummary;                  // plain language, per domain,
                                                                                 // "secure / growing" — no scores, no ages, no comparisons

// ---- Ports to other subsystems ----
interface SchedulerPort {   // scheduler owns forgetting/stability/due — learner model only routes retrieval events
  submitRetrievalResult(factId: AtomId, correct: boolean, elapsedSinceLast: number,
    normalisedLatency: number, hintLevel: number, responseReliability: number): void;
  isStable(factId: AtomId): boolean; urgency(task: TaskDefinition): number;
}
interface CurriculumPort {  // dependency graph subsystem
  getCandidateAtoms(prereqBounds: Record<AtomId, number>, uncertainFrontier: AtomId[], allowedProbeDistance: number): AtomId[];
}
// Minigames emit observables only — they never mutate mastery:
//   emitObservable(taskId, observableType, value, timestamp, interactionContext)
```

Evidence records persist in the telemetry-event shape of the report (schemaVersion, sessionIndex, monotonic times, task version, atoms, outcome, latency decomposition, interaction summary, strategy observations, error classification with `mathInterpretability`, model delta, selection reason with policy version) — local only, satisfying the measuring-durable-learning binding.

## Acceptance checks

Unit-testable, headless; each maps to the report's acceptance table:

1. **Age independence (structural):** the learning core compiles with no age parameter; grep-level check that no learner-model code path reads any age/year field; identical event streams ⇒ identical state for any profile metadata.
2. **Single-error restraint:** an atom at (α=9, β=1) receives one clean error ⇒ conservative lower bound still ≥ consolidating range; no tier drop to learning from one event.
3. **Lucky-answer restraint:** from Beta(1,1), one clean success ⇒ `masteryTier` still "learning"; no dependent-chain unlock; `predictTaskSuccess` on dependents stays low.
4. **Reading separation:** fail(text task) then succeed(equivalent spoken task) ⇒ `textInstruction` access β increases more than any maths channel β; maths estimate change bounded near zero.
5. **Motor separation:** events with correct construction + misdrop-classified release ⇒ `errorClass === "interface"`, zero negative maths update, drag access updated.
6. **Response-time safety:** slow-but-correct (high planningMs, coherent actions) ⇒ mastery update positive; latency affects only scheduler success-update scaling, never a penalty.
7. **Scaffold accounting:** correct at hintLevel ≥ specific ⇒ atom update weight ≤ `weightAfterSpecificHint`; at reveal level ⇒ 0 mastery evidence and `independentSuccesses` unchanged.
8. **Transfer separation:** repeated `conceptInteractive` successes leave `conceptSymbolic` and `transferNovel` at prior; `representationNeed` rises instead.
9. **Prerequisite directionality:** clean advanced success adds ≤ `prereqPropagationWeight` to required unscaffolded prerequisites only; advanced failure changes no prerequisite state.
10. **Misclassification recovery (both directions):** scripted false-low state + repeated clean advanced evidence ⇒ tier rises without reset; scripted false-high + reliable failures ⇒ scaffolding restored and easier anchors selected.
11. **Scheduler ownership:** a delayed retrieval event calls `SchedulerPort.submitRetrievalResult` and does not modify any Beta channel's stability analogue; no forgetting computation exists in the learner model.
12. **Offline determinism:** (state, policyVersion, seeded RNG, event sequence) replayed twice ⇒ deep-equal states; no network access anywhere in the core.
13. **Persistence integrity:** simulated interrupted write ⇒ previous valid checkpoint loads (with persistence subsystem).
14. **Privacy baseline:** serialized state and event records contain no name, age, diagnosis label, free text, or raw touch coordinates; core runs with all network APIs stubbed to throw.
15. **No visible timer:** no learner-model value drives any on-screen countdown/timer element (integration check with shell).
16. **Constants registry:** every constant in the table above is read from the tuning registry, changeable without touching engine code.
17. **One-dimension step-up:** the difficulty policy cannot emit a task raising more than one difficulty dimension versus the child's last success profile.
18. **Discovery budget:** first-session script yields ≥ 12 distinct evidence observations in simulation and schedules ≤ `maxStretchProbesPerSession` stretch probes.

## Traps — things the build must NOT do

- **Never** infer a level from age, school year, or a placement test; never store or display a single overall level or mastery percentage (spec §5.2: "must not be collapsed").
- **Never** treat raw response time as ability, compare a child against population speed norms, or compare drag tasks against tap tasks. No visible timers, ever.
- **Never** emit, store, or infer diagnosis/personality labels (dyslexia, dyscalculia, autism, ADHD, "slow learner", "unmotivated"). Access states describe observed task access only. Persistence/frustration affect pacing, never become stable scores.
- **Never** count an interface-classified or ambiguous error as mathematical failure; never let one fast wrong answer be classed as guessing.
- **Never** collapse scaffolded success into either failure or full mastery — record support level and weight accordingly; reveal-level help earns zero mastery credit.
- **Never** let manipulative (interactive) success stand in for visual/symbolic/transfer mastery — channels are separate by construction.
- **Never** propagate negative evidence downward to prerequisites, or upward from a prerequisite success to a dependent atom.
- **Never** raise multiple difficulty dimensions at once, permanently lock an atom, or allow one observation to cause a large jump in either direction.
- **Never** duplicate forgetting/stability computation in the learner model — the retrieval scheduler is the sole authority.
- **Never** implement the contextual bandit, MIRT, BKT, or any on-device statistical fitting in v1; local posterior updates only. Keep the evidence-record shape rich instead.
- **Never** over-probe: information gathering is capped and disguised; play must not feel like testing. Player choice and explicit accessibility settings always override the selector and inferred preferences.
- **Never** collect or retain name, date of birth, location, contacts, audio/camera, free text, or raw touch paths for the model; aggregate interaction summaries only; no telemetry export, no analytics, no network requirement.
