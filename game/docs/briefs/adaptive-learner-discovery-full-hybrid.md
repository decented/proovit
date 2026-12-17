# Implementation brief: Adaptive Learner Discovery — Full Hybrid (roadmap binding)

**Basis:** the design research summarised in research/vision-and-roadmap.md section 2 (the underlying report is an internal document, not published here; "the report" below means that report). Where this brief and the report differ, this brief reflects what was built; the product design documents in research/animal-care-game/ (farm-park-game-design.md, platform-and-reach-strategy.md, game-specification.md) take precedence over the research. This brief's v1 scope (roadmap and record shape only) stands.

**Binding requirement:** this report governs **nothing in v1** — it is
roadmap only. The build must NOT implement MIRT/BKT machinery now. What v1 must
take from it is exactly two things:

1. An **evidence-record format rich enough** that the full-hybrid model (multidimensional
   logistic prediction, BKT-style variants, offline MIRT calibration, constrained bandits)
   could later be trained/calibrated on the locally stored records.
2. **Architectural doors left open** so that the lightweight v1 learner model can be
   replaced by the full hybrid without restructuring the game.

The v1 learner model itself is governed by the *lightweight-hybrid* brief. The record
shape below must be the **single shared evidence type** also used by the
measuring-durable-learning instrumentation (one type, two briefs constraining it).

## Decisions

1. **No heavy machinery in v1.** No MIRT fitting, no BKT update code, no deep knowledge
   tracing, no knowledge-space enumeration, no contextual bandit. None of these modules
   exist in the v1 codebase, even behind flags. (Decision log: "Learner Model:
   Lightweight v0.1, Full Hybrid as Roadmap".)
2. **One evidence record per completed learning interaction.** Every task resolution
   (minigame completion, settlement answer, purchase/change check, wholesaler order)
   appends exactly one `EvidenceRecord` to a per-profile append-only event log. This
   merges spec §5.3 attempt data with the report's evidence-event schema; where they
   differ, the union is stored (the report's schema adds the fields future training needs:
   demand vector, evidence credit, scaffold events, strategy/representation codes,
   reason codes, model-delta summary).
3. **Task definitions carry calibration metadata now, even though v1 barely uses it.**
   Every task template in the content registry declares `qLoadings` (atom loadings),
   a six-dimension `demands` vector, `representation`, `transferClass` and
   `evidenceRuleId`. v1's lightweight model reads only a subset; the fields exist and are
   authored so that offline MIRT-style calibration is possible later from log + registry
   alone. Unpopulated metadata would make the stored logs untrainable — so authoring
   these fields is mandatory, not optional.
4. **Evidence credit is stored separately from raw correctness.** The record keeps both
   the raw `outcome` and the discounted `evidenceCredit` (hint/confound-adjusted), plus
   the inputs to that discount (scaffold events, motor error count, interface novelty).
   A future model must be able to *re-derive its own* credit from raw fields — never
   store only the derived number.
5. **Confounds are recorded, never folded in.** Motor errors, first-action hesitation,
   interruption/backgrounding, interface novelty and the task's reading/audio demands are
   separate fields. An interface failure is recorded as an interface failure; the record
   never collapses it into a maths-wrong outcome.
6. **Timestamps: coarse wall-clock, fine durations.** Per-record wall-clock time is
   stored at minute granularity (enough for the day-scale stability scheduler and
   delayed-recall analysis); all latencies are stored as millisecond *durations* measured
   privately (`activeTimeMs`, `firstActionTimeMs`), with paused/backgrounded time
   excluded. No exact per-action timestamps. No latency is ever shown anywhere.
7. **Storage:** per-profile IndexedDB object store, append-only, `schemaVersion` on every
   record, monotonic `eventSequence` within a profile. (The report's Godot `user://`
   layout is superseded by the web/IndexedDB platform decision; the *write pattern* —
   append log + validated snapshot + previous-good retained — carries over.) Records are
   retained locally until profile deletion, size-capped by compaction of oldest events
   into summaries. Data never leaves the device; a future training export is
   adult-controlled and explicitly out of v1 scope.
8. **Doors left open (architecture):**
   - `LearnerModel` and `Scheduler` are interfaces consumed by the game; the lightweight
     implementations are one binding of them. A future full-hybrid implementation swaps
     in behind the same interfaces, fed by the same `EvidenceRecord` stream.
   - The task selector records `reasonCodes` on every selection (explainability is a
     full-hybrid release gate; the codes must exist from day one).
   - Selection is deterministic given (state, seed) — the report's offline-determinism
     test — so future policy comparisons can replay logs.
   - Evidence rules live in the content registry as data (`evidenceRuleId` →
     weights/discounts), not hard-coded in minigames.
   - Prerequisites are probabilistic readiness signals in the curriculum data, never
     hard locks — so a future model can reinterpret them without content changes.
9. **Not collected, by design:** raw touch trajectories, audio, child name or personal
   identifiers, exact birth date, precise timestamps, diagnostic labels. Profile IDs are
   random local identifiers.

## Constants

All live in the central tuning/config registry, clearly separated from feel values.
Every one is a **tunable hypothesis**.

| Constant | Initial value | Rationale |
|---|---|---|
| `evidenceSchemaVersion` | `1` | Migration and reproducibility; bump on any shape change (tunable hypothesis only in the sense that migrations are expected) |
| `eventTimestampGranularityMs` | `60000` | Minute-level wall clock: sufficient for day-scale scheduling and retention analysis, avoids fine-grained surveillance. Tunable hypothesis |
| `eventRetentionMaxPerProfile` | `20000` | Report's rotation bound; oldest events compact to summaries beyond this. Tunable hypothesis |
| `eventStorageBudgetMB` | `10` | Report's local-storage target after compaction. Tunable hypothesis |
| `demandDimensions` | `["reading","spoken","motor","visualSpatial","load","novelty"]` | The six non-mathematical demand axes every task must declare; fixed list for v1 so vectors are comparable across the whole log |
| `snapshotWriteBudgetMs` | `100` | Report's async snapshot budget; never frame-blocking. Tunable hypothesis |

## Data shapes & interfaces

The canonical evidence record (TypeScript-ish; the module owner owns final naming, this
brief owns *presence* of fields):

```ts
interface EvidenceRecord {
  schemaVersion: number;
  profileId: string;            // random local id
  sessionId: string;
  eventSequence: number;        // monotonic per profile
  coarseTimestamp: number;      // ms epoch, minute granularity
  contentVersion: string;       // registry version that produced the task

  taskId: string;
  variantId: string;            // exact representation/wording variant
  targetAtoms: string[];
  demands: DemandVector;        // the six declared demand values, copied at emit time
  representation: "concrete" | "visual" | "symbolic" | "verbal";
  transferClass: string;        // e.g. "familiar" | "near" | "far"
  novelContext: boolean;

  scaffoldBefore: number;
  scaffoldEvents: string[];     // ordered hint/prompt codes actually delivered
  outcome: "correct" | "partial" | "incorrect" | "abandoned";
  evidenceCredit: number;       // discounted mathematical credit (0..1)
  errorType?: string;           // misconception taxonomy code (feedback brief)
  strategyCode: string;         // observed strategy or "unknown"

  activeTimeMs: number;         // private; pause/animation/narration excluded
  firstActionTimeMs: number;    // private; hesitation / interface access
  actionCount: number;
  motorErrorCount: number;      // missed drags, invalid drops, off-target taps
  interfaceNovelty: boolean;
  interrupted: boolean;         // backgrounded/paused mid-task
  completionState: "completed" | "exited" | "interrupted";

  confidenceChoice?: "ready" | "notSure" | "helpPlease"; // optional, child-provided
  selectorReasonCodes: string[]; // why the scheduler chose this task
  modelDeltaSummary: Record<string, number>; // which states moved, by how much
}

type DemandVector = Record<"reading"|"spoken"|"motor"|"visualSpatial"|"load"|"novelty", number>;
```

Task-registry fields this brief requires (owned by the content/task-generation brief,
constrained here):

```ts
interface TaskDefinitionCalibrationMeta {
  qLoadings: Record<string, number>;   // atomId -> loading
  demands: DemandVector;
  representation: string;
  transferClass: string;
  evidenceRuleId: string;              // data-driven weights/discounts
  guessProbability?: number;
}
```

Store API exposed by persistence:

```ts
interface EvidenceStore {
  append(record: EvidenceRecord): Promise<void>;      // append-only, per profile
  iterate(profileId: string, fromSequence?: number): AsyncIterable<EvidenceRecord>;
  compactOldest(profileId: string): Promise<void>;    // summaries beyond retention cap
  deleteProfile(profileId: string): Promise<void>;    // removes every record
}
```

Swappability seams (owned by the module owner, required here): `LearnerModel` and
`Scheduler` interfaces whose only evidence input is `EvidenceRecord` (plus registry
data), so the full hybrid can later replace the lightweight bindings unchanged.

## Acceptance checks

1. **No heavy machinery:** repository contains no MIRT/BKT/DKT/bandit implementation —
   a repository grep for such modules and finds none; the README's architecture overview
   states this report is honoured as roadmap + record shape.
2. **One record per interaction:** unit test — completing any minigame/settlement/
   purchase task headlessly yields exactly one `EvidenceRecord` with every non-optional
   field populated and `schemaVersion === evidenceSchemaVersion`.
3. **Trainability round-trip:** unit test — from the event log plus the content registry
   *alone*, a test consumer reconstructs, for a chosen atom, the ordered sequence of
   (demand vector, scaffold events, raw outcome, latency durations, strategy,
   representation, transferClass). No information needed for future calibration is
   derivable only from live in-memory state.
4. **Credit ≠ correctness:** unit test — a correct-after-strong-hint record stores
   `outcome: "correct"` with `evidenceCredit` lower than an unhinted success on the same
   task; a motor-confounded failure stores the motor evidence without a full-weight
   incorrect credit.
5. **Privacy of latency:** a review confirms no UI code path reads `activeTimeMs` /
   `firstActionTimeMs`, and no visible timer exists anywhere.
6. **Profile isolation and deletion:** unit tests — records never mix across profiles;
   `deleteProfile` leaves zero records; store works fully offline.
7. **Determinism:** unit test — same learner state and seed produce the same task
   selection, and every selection writes non-empty `selectorReasonCodes`.
8. **Migration path:** a `schemaVersion` field is checked on read and a versioned
   migration hook exists (test with a synthetic v0 record).

## Traps

- **Do not build the full hybrid "while we're at it".** The report itself recommends the
  lightweight core for v0.1; MIRT/BKT calibration needs data that does not exist yet.
- **Do not store only derived values.** A log holding just `evidenceCredit` without raw
  outcome, scaffold events and confound fields cannot train a future model.
- **Do not let raw counts masquerade as evidence** — and do not let interface failure be
  recorded as mathematical failure. Keep both raw and interpreted fields.
- **Do not collect** raw touch trajectories, audio, exact per-action timestamps, real
  names, birth dates, or anything resembling analytics export. Local-first is absolute.
- **Do not surface any of this to the child** — no timers, no scores, no "the model
  thinks". Reason codes and deltas are for debugging and the future parent view only.
- **Do not treat the report's Godot/Android storage layout as binding** — platform is
  web/TypeScript/IndexedDB per the platform decision; only the write-pattern principles carry.
- **Do not hard-gate on prerequisites** or on age; the record format must not contain an
  age field beyond the optional coarse band held in profile settings, never per-event.
