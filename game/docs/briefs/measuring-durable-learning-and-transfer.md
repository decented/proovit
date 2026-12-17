# Implementation brief: Evidence instrumentation

**Basis:** the design research summarised in research/vision-and-roadmap.md section 2 (the underlying report is an internal document, not published here; "the report" below means that report). Where this brief and the report differ, this brief reflects what was built; the product design documents in research/animal-care-game/ (farm-park-game-design.md, platform-and-reach-strategy.md, game-specification.md) take precedence over the research.

**Binding requirement:** Local, private evidence records structured so
retention and transfer can later be evaluated in pilots (delayed-recall
opportunities, context-shift markers). No external analytics — data stays
on-device. This binding is about record **shape**, not about running studies.

**Scope note:** The report describes a full validation framework (trials,
comparison groups, external assessment batteries). None of that is built in v1.
What v1 builds is the *record shape and recording discipline* that makes those
pilots possible later without re-instrumenting the game. The report's references
to a "Godot implementation" are superseded by the web/TypeScript/PWA platform decision.

---

## Decisions

1. **Append-only evidence log, separate from learner-model state.** Every
   meaningful learning interaction produces exactly one `EvidenceRecord`,
   appended to a per-profile IndexedDB object store. Learner-model state is a
   *derived cache*; the evidence log is the ground truth. This also satisfies
   the Full-Hybrid roadmap binding ("keep the evidence-record format rich enough
   that it could be trained on later").

2. **Record shape = report's minimum event schema merged with spec §5.3.**
   Fields (see Data shapes below) cover: identifiers, versions, sequence, task
   template, atoms and prerequisites, representation/context tags,
   language/interaction demand, numerical parameters, first meaningful response,
   final response, correctness, latency components, hint/scaffold history,
   strategy observations, interface-error flags, learner-state before/after,
   and content-selection reason.

3. **Data inventory rule.** Every field in the record maps to a named
   instructional or validation purpose (documented as a comment block beside the
   type). Fields with no mapped purpose are rejected in review. Explicitly
   **never** stored in evidence records: child name/display name, date of birth,
   location, contact details, advertising identifiers, audio recordings, raw
   continuous touch/pointer traces.

4. **Pseudonymous identity.** Evidence records carry the profile UUID only.
   `displayName` lives solely in the profile record. Deleting a profile deletes
   its evidence log (parent-area control).

5. **Timestamps: full local epoch-ms, on-device only.** The scheduler needs real
   intervals for stability maths, and the data never leaves the device, so we
   store real timestamps. Any *future* export layer (not built now) is
   responsible for coarsening/aggregating; the record shape must not require
   identity or precise time to remain interpretable (session + sequence numbers
   reconstruct order independently).

6. **Five-dimension task coding on every record** (the report's separability
   requirement): mathematical concept (atom IDs), numerical difficulty band,
   representation, language demand, interaction demand. The **task generator**
   supplies this coding on the task object — the recorder never guesses. This is
   what lets a pilot distinguish "interaction problem" from "reading barrier"
   from "representation-transfer gap".

7. **Representation ladder enum**, mapped from the report's transfer ladder to
   what v1 actually contains:
   `animal-manipulative → neutral-manipulative → pictorial → diagram → oral → symbolic`.
   Every task template declares one primary representation. Symbolic notation
   shown *alongside* a manipulative (concreteness fading) is recorded as
   `symbolicAlongside: true`, not as representation `symbolic`.

8. **Context-shift markers computed at generation time.** When the scheduler
   selects a task, it compares the task's coding to the child's recent history
   for the atom (last `CONTEXT_HISTORY_LENGTH` contexts, from player-atom
   state's `recentContextIds`) and stamps a `contextNovelty` value:
   `practised` (same surface + representation), `new-values` (same template,
   new numbers), `new-surface` (new scenario/objects, same representation),
   `new-representation` (representation shifted along the ladder),
   `new-structure` (e.g. grouping vs sharing for the same relation). This is the
   core "context-shift marker" of the binding.

9. **Delayed-recall opportunity markers.** Each record stores
   `previousIntervalSeconds` (time since the atom was last attempted) and the
   scheduler's `predictedRecall` at ask time. A boolean
   `delayedRecallOpportunity` is stamped true when
   `previousIntervalSeconds >= DELAYED_RECALL_MIN_INTERVAL_S`. Analysis (curves,
   endpoints) happens **offline in pilots**, never in the runtime — v1 stores
   inputs, it does not compute retention statistics.

10. **First meaningful response vs final response are both recorded.** Repeated
    tapping is one attempt, not many. Timing starts only when the prompt is
    fully visible, narration is complete or skipped, and interaction is enabled
    (spec §5.4).

11. **Latency as components, never a single number, never visible.**
    `decisionMs` (prompt-interactive → first meaningful action), `executionMs`
    (first action → final response), `excludedMs` (animation/narration time
    excluded from both). Latency is only treated as evidence on correct or
    meaningfully-attempted responses and is normalised per interaction type
    against the child's own recent baseline (scheduler concern; recorder stores
    raw components + interaction type so normalisation can be recomputed).

12. **Hint/scaffold history is an ordered list of events**, each with hint-ladder
    level and phase. `unassisted` is derivable (empty hint list, no manipulative
    forced open by the system). Supported success is recorded as success *with
    support level*, never as failure.

13. **Interface-error flags separate access from mathematics** (ties to the
    learner-model binding on competing explanations). Flag, don't score:
    drops outside any valid target, immediate self-correction within
    `SELF_CORRECT_WINDOW_MS`, input on a disabled control, pointer-mode
    mismatch events. Flagged actions are excluded from mathematical correctness
    and recorded separately.

14. **Misconception evidence follows the ≥2 rule.** The recorder stores the
    per-attempt diagnosed `errorType` (taxonomy from the misconceptions brief /
    spec §13). A *recurrent misconception* marker is only derivable when the
    same discriminating pattern appears in at least
    `MISCONCEPTION_MIN_OBSERVATIONS` differently-presented tasks — this
    derivation lives in the learner model, but the record shape preserves the
    presentation coding that makes "differently presented" checkable.

15. **Learner-state audit trail.** Each record embeds a compact before/after
    snapshot of the affected atoms' state (stability, difficulty, dimension
    scores, support level) plus `selectionReason` — why the scheduler chose this
    task (`due-review`, `introduction`, `interleave`, `consolidation`,
    `chore-required`, `settlement`, `purchase`). This makes adaptation auditable
    and makes a future adaptive-vs-non-adaptive comparison analysable.

16. **Confidence prompts: OFF in v1.** The report classes confidence calibration
    as secondary/exploratory and warns against per-problem prompts changing the
    character of play. The schema reserves an optional `confidence` field
    (`'not-sure' | 'a-little-sure' | 'very-sure'`); no UI asks for it in v1.

17. **The transfer-gap index G_c is not computed at runtime.** It is an
    implementation hypothesis for pilots. The record shape makes it computable
    offline (matched representation tags + difficulty band + correctness). No
    in-game behaviour keys off it in v1; representation bridging is driven by
    the learner model per the digital-manipulatives brief.

18. **Engagement data stays out of learning records.** Session length, phase
    completions and voluntary-return facts live in the session/save data, not in
    `EvidenceRecord`. Nothing in the app combines engagement and learning into a
    single score, and the parent summary presents learner-model descriptions
    ("secure / growing"), never efficacy claims, scores or comparisons.

19. **Versioning and durability.** Every record carries `schemaVersion` and
    `appVersion`. Migrations are forward-only; records with unknown fields or
    newer versions are preserved untouched, never dropped. Evidence appends are
    asynchronous and non-blocking (a slow disk must never stall gameplay);
    failed appends retry from an in-memory queue flushed on save points.

20. **No network paths.** The evidence subsystem has no fetch/beacon/WebSocket
    code at all. Research-data *export* (file download, parent-initiated) is a
    designed-for later feature; v1 ships only per-profile delete.

## Constants

All live in the central tuning/config registry, in the learning-core section,
clearly separated from feel values. All are **tunable hypotheses** unless noted.

| Constant | Initial value | Rationale |
|---|---|---|
| `EVIDENCE_SCHEMA_VERSION` | `1` | Migration anchor. Not a hypothesis — bump on shape change. |
| `DELAYED_RECALL_MIN_INTERVAL_S` | `86400` (1 day) | Minimum gap for an attempt to count as a delayed-recall opportunity; one game-session-per-day cadence makes 1 day the smallest meaningful delay. Tunable hypothesis. |
| `LONG_DELAY_MARKER_S` | `604800` (7 days) | Secondary marker aligned with the report's ~1-week early-consolidation point; stamps `longDelay: true`. Tunable hypothesis. |
| `IMMEDIATE_REPEAT_WINDOW_S` | `120` | Same-atom repeats inside this window get `lowEvidentialWeight: true` (repetition ≠ retention, spec §21). Tunable hypothesis. |
| `SELF_CORRECT_WINDOW_MS` | `2000` | Change-of-answer within this window after first action is a self-correction, candidate interface slip, not a settled error. Tunable hypothesis. |
| `MISCONCEPTION_MIN_OBSERVATIONS` | `2` | Report: an error pattern is only meaningful after more than one discriminating observation. Tunable hypothesis. |
| `CONTEXT_HISTORY_LENGTH` | `10` | Recent contexts kept per atom for novelty stamping. Tunable hypothesis. |
| `LATENCY_BASELINE_WINDOW` | `20` | Recent attempts per interaction type used for a child's own latency baseline. Tunable hypothesis. |
| `CONFIDENCE_PROMPT_ENABLED` | `false` | Report: secondary/exploratory; per-problem prompts risk changing play. Flag exists so a pilot build can switch it on. |
| `EVIDENCE_LOG_SOFT_CAP` | `100000` records/profile | Guard rail only; at ~0.5 KB/record this is ~50 MB. On breach: warn in console + parent area, never silently delete. Tunable. |
| `EVIDENCE_FLUSH_BATCH` | `20` | Queued records flushed per IndexedDB transaction; keeps appends off the interaction path. Tunable. |

## Data shapes & interfaces

TypeScript-ish; final naming bows to the style guide, shapes bow to
this brief and the report.

```ts
type Representation =
  | 'animal-manipulative' | 'neutral-manipulative'
  | 'pictorial' | 'diagram' | 'oral' | 'symbolic';

type ContextNovelty =
  | 'practised' | 'new-values' | 'new-surface'
  | 'new-representation' | 'new-structure';

type SelectionReason =
  | 'due-review' | 'introduction' | 'interleave'
  | 'consolidation' | 'chore-required' | 'settlement' | 'purchase';

/** Supplied BY the task generator ON every task object. */
interface TaskCoding {
  taskTemplateId: string;
  atomIds: string[];              // primary + exercised prerequisites
  representation: Representation;
  symbolicAlongside: boolean;     // concreteness-fading overlay present
  contextTags: string[];          // scenario, species, object type, framing
  numericalParams: Record<string, number>;
  difficultyBand: number;         // template-declared, 0..4
  languageDemand: 'none' | 'icon-label' | 'spoken' | 'written';
  interactionDemand: 'tap' | 'drag' | 'multi-drag' | 'number-entry' | 'ordering';
}

interface LatencyComponents {
  decisionMs: number;    // prompt-interactive -> first meaningful action
  executionMs: number;   // first meaningful action -> final response
  excludedMs: number;    // narration/animation time excluded
  interactionDemand: TaskCoding['interactionDemand']; // normalisation key
}

interface HintEvent { level: number; atMs: number; kind: string; }

interface AtomStateSnapshot {
  atomId: string;
  stabilitySeconds: number;
  difficulty: number;
  conceptScore: number;
  memoryStrength: number;
  automaticityScore: number;
  transferScore: number;
  supportLevel: number;
}

interface EvidenceRecord {
  recordId: string;              // uuid
  profileId: string;             // pseudonymous uuid — never a name
  schemaVersion: number;
  appVersion: string;
  sessionId: string;
  gameDay: number;
  dayPhase: 'morning' | 'open' | 'settlement' | 'spend';
  seq: number;                   // monotonic within profile
  timestamp: number;             // epoch ms, on-device only
  coding: TaskCoding;            // decision 6 — copied, not referenced
  contextNovelty: ContextNovelty;
  selectionReason: SelectionReason;
  predictedRecall: number | null;      // scheduler estimate at ask time
  previousIntervalSeconds: number | null;
  delayedRecallOpportunity: boolean;
  longDelay: boolean;
  lowEvidentialWeight: boolean;        // immediate repeat
  firstResponse: unknown;              // first meaningful answer action
  finalResponse: unknown;
  correct: boolean;
  errorType: string | null;            // misconception taxonomy id
  latency: LatencyComponents;
  hints: HintEvent[];                  // empty = unassisted
  usedManipulative: boolean;
  strategyObservations: string[];      // e.g. 'counted-one-by-one','grouped'
  interfaceErrorFlags: string[];       // e.g. 'drop-outside-target','self-correct'
  stateBefore: AtomStateSnapshot[];
  stateAfter: AtomStateSnapshot[];
  confidence?: 'not-sure' | 'a-little-sure' | 'very-sure'; // reserved, unused v1
}

/** Exposed by this subsystem. */
interface EvidenceRecorder {
  record(partial: EvidenceInput): void;   // sync enqueue, async flush
  flush(): Promise<void>;                 // called at save points
  countForProfile(profileId: string): Promise<number>;
  deleteForProfile(profileId: string): Promise<void>; // parent area
}

/** Required FROM minigames via the common minigame interface. */
interface EvidenceFragment {
  firstResponse: unknown; finalResponse: unknown; correct: boolean;
  latency: LatencyComponents; hints: HintEvent[];
  usedManipulative: boolean; strategyObservations: string[];
  interfaceErrorFlags: string[]; errorType: string | null;
}

/** Required FROM the scheduler at task selection. */
interface SelectionContext {
  selectionReason: SelectionReason;
  predictedRecall: number | null;
  previousIntervalSeconds: number | null;
  contextNovelty: ContextNovelty;
}
```

Storage: IndexedDB object store `evidence`, key `[profileId, seq]`, versioned
with the save schema; append-only in v1.

## Acceptance checks

Unit-testable unless marked otherwise.

1. Completing any task produces exactly one `EvidenceRecord`; repeated taps on
   the same answer produce one record with distinct `firstResponse`/`finalResponse`.
2. Schema whitelist test: record keys are a subset of the declared shape; no
   record ever contains `displayName`, name-like, DOB, or location fields.
3. `delayedRecallOpportunity` is true iff
   `previousIntervalSeconds >= DELAYED_RECALL_MIN_INTERVAL_S`; `longDelay`
   likewise against `LONG_DELAY_MARKER_S`.
4. Seeded history test: given an atom practised as goat-context sharing, a
   rabbit-context sharing task stamps `new-surface`; a diagram task stamps
   `new-representation`; a grouping task stamps `new-structure`; same template
   with new numbers stamps `new-values`.
5. Same-atom attempt within `IMMEDIATE_REPEAT_WINDOW_S` sets
   `lowEvidentialWeight: true`.
6. Latency components exclude narration/animation time (simulated clock test),
   and no latency value is ever bound into player-facing DOM (static check +
   integration assertion that no UI component imports latency fields).
7. Hint-supported correct answers record `correct: true` with non-empty `hints`;
   unassisted derivation matches `hints.length === 0`.
8. A drop outside any valid target adds an interface-error flag and does not set
   `correct: false` on its own or feed `errorType`.
9. Every record embeds `stateBefore`/`stateAfter` for all atoms in `coding.atomIds`
   and a valid `selectionReason`; a replayed evidence log deterministically
   reproduces the learner-model state deltas (audit property).
10. Round-trip: records survive IndexedDB close/reopen and an `appVersion` bump;
    a record with `schemaVersion + 1` is preserved unmodified.
11. Static/network check: the evidence and persistence modules contain no
    `fetch`, `XMLHttpRequest`, `sendBeacon` or WebSocket usage; the built bundle
    makes zero network requests after load (verifiable in a browser verification run).
12. `deleteForProfile` removes all and only that profile's records.
13. Recorder enqueue is synchronous and non-throwing when IndexedDB is briefly
    unavailable; queued records flush at the next save point.
14. All constants above resolve from the tuning registry, not literals in code.

## Traps

Things the report explicitly warns against — the build must NOT:

- **Treat in-game success as proof of learning.** No screen, parent summary or
  README claim may present mastery estimates as learning outcomes or diagnoses.
  Parent summary language stays descriptive ("secure / growing").
- **Collapse accuracy and speed.** Never derive a single "fluency score" from
  raw latency; never compare latency across interaction types; never interpret
  latency on incorrect/abandoned attempts as evidence.
- **Count every wrong answer as a misconception.** Diagnosed patterns require
  ≥ `MISCONCEPTION_MIN_OBSERVATIONS` discriminating, differently-presented
  observations before anything downstream treats them as real.
- **Let immediate repetition masquerade as retention.** In-window repeats are
  flagged low-weight; the scheduler must not launder them into stability gains.
- **Prompt for confidence after every problem.** No confidence UI in v1 at all.
- **Record indiscriminately.** No raw pointer traces, no audio, no advertising
  or cross-service identifiers, no fields without a documented purpose.
- **Ship any external analytics or telemetry endpoint.** There is no server;
  there is no "just crash reporting" exception.
- **Blend engagement into learning evidence.** Voluntary returns and session
  stats are reported beside, never inside, learning records.
- **Use the learner model's own estimates as the outcome measure.** The evidence
  log exists precisely so pilots can use independent, external assessment; the
  in-app model audits adaptation, nothing more.
- **Show or imply timers.** Latency capture is invisible end to end (project
  non-negotiable; spec §1.5, §5.4).
