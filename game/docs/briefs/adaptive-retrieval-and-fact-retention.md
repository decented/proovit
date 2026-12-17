# Implementation brief: Spaced-retrieval scheduler

**Basis:** the design research summarised in research/vision-and-roadmap.md section 2 (the underlying report is an internal document, not published here; "the report" below means that report). Where this brief and the report differ, this brief reflects what was built; the product design documents in research/animal-care-game/ (farm-park-game-design.md, platform-and-reach-strategy.md, game-specification.md) take precedence over the research. Where the web/IndexedDB platform decision or another product requirement overrides the report, it is noted inline.

Subsystem: the **spaced-retrieval scheduler** inside the headless learning core.
Binding requirement: the custom
response-time-aware exponential stability model — per-cue stability/difficulty/
retrievability, reviews scheduled at ~0.86 predicted recall, accuracy-dominant
updates where latency only scales the size of a successful update. **All
constants are tunable hypotheses** and live in the central tuning/config
registry, versioned.

---

## Decisions

### D1. Model: performance-based exponential stability (not Leitner, not SM-2, not BKT/ACT-R/HLR)
Deterministic, continuous-time, offline, interpretable. Leitner/SM-2 rejected
(coarse states, subjective grades, punitive resets); ACT-R/HLR rejected for v1
(unfittable with sparse local data). SM-2 may exist only as a test baseline in
unit tests, never child-facing.

### D2. Memory unit: cue-specific items under a fact family
Every retrieval cue (`3×4=?`, `4×3=?`, `12÷3=?`, `3×?=12`, "three groups of
four", array form, animal-feeding story form…) has its **own** state
(`S`, `D`, evidence counts). The fact family links them for representation
choice and progression, never as a substitute for cue-specific evidence.
**Limited prior transfer:** when a new cue is introduced into a family that
already has a sibling at Secure or better, start it at `S₀ = siblingPriorStabilityDays`
(0.75) instead of the normal encoding start, and skip one same-session encoding
repetition. Never copy mastery wholesale. (Concrete rule chosen here; the
report requires "limited prior", magnitude is ours and tunable.)

### D3. Forgetting curve and interval inversion
```
R(Δdays, S) = 0.9 ^ (Δdays / max(S, minStabilityDays)),  clamped to [0.01, 0.999]
interval    = S × ln(target) / ln(0.9)
```
Stability `S` is stored in **fractional days** (`stabilityDays: number`).
This overrides spec §20.3's `stability_seconds` field name — the model and all
constants are day-denominated; persistence stores days as a float.

### D4. Time base: real wall-clock time, not game-days
Elapsed time uses real UTC timestamps (with a monotonic clock for latency).
"Next suitable day" = the next real-world session. One game-day per session
means sessions approximate days, but the model never counts game-days.

### D5. Scheduling target
`targetRecall = 0.86` (operating band 0.82–0.90). Raised to
`elevatedTargetRecall = 0.92` when the item is new, its recent error rate
> 0.35, its recent hint rate > 0.40, or the learner's low-stress mode is on.
(Report gives 0.91–0.93; 0.92 chosen as the single value.) After a wrong
answer, next interval = min(computed, 1 day). Intervals clamp to
[minimum, 90 days] and get **deterministic** jitter in [0.90, 1.10] — seeded
hash of (profileId, itemId, reviewCount), never `Math.random`. Reviews align
gently to session boundaries: an item is due when `now ≥ nextDueAt`; the
session builder prefers due items whose predicted recall is nearest the target.

### D6. Response-time handling — accuracy dominates, always
Latency is captured **privately** (no visible timers, ever; no
speed mode in v1 — the report's optional speed mode is out of scope
and is not built). Rules:
- Timing starts when the prompt is **fully interactive** (not when animation
  starts); required narration completes or is skipped first (spec §5.4).
- Timing is invalidated on backgrounding/interruption (Page Visibility API).
- Baselines are per-child, per input mode and item class: median and MAD of
  `ln(rt_ms)` over **eligible** responses (correct, unhinted, uninterrupted,
  stable prompt format). `z = (log_rt − median) / max(0.12, 1.4826 × MAD)`.
- **Cold start:** until 8 eligible observations exist for that input mode +
  item class, the RT factor is neutral (1.0).
- RT only scales a **successful** update: `rtFactor = clamp(1 − 0.08·max(0,z)
  + 0.02·max(0,−z), 0.80, 1.04)`. Max 20% reduction, tiny speed bonus.
- Correctness is **never** reversed or downgraded to failure by speed. A slow
  correct answer is a success.
- Never compare raw times across unlike interfaces (drag vs type vs tap).

### D7. Quality of evidence
```
correct, unhinted             → baseQuality 1.00
correct after self-correction → 0.85
correct with hint             → 0.55
wrong                         → 0.00
finalQuality = baseQuality × rtFactor   (RT factor applies to successes only)
```

### D8. Stability and difficulty update (the report's update, verbatim)
On every scored review, with `R` = predicted recall at event time, `q` = final
quality:
```
D_new = clamp(D + 0.08 × ((1−q) − (1−R)) + 0.015 × max(0, rt_z), 0.05, 0.95)

if correct:
    challenge = clamp((1−R) / max(0.05, 1−target), 0.50, 1.50)
    growth    = 1 + q × (0.65 + 0.55 × (1 − D_new)) × challenge^0.35
    growth    = clamp(growth, 1.05, 2.40)
    if post-error retest: growth = 1 + 0.70 × (growth − 1)
    S_new = clamp(S × growth, 0.15, 365)
else:
    S_new = max(0.15, S × clamp(0.55 − 0.25 × R, 0.28, 0.52))
```
No single response can cause an extreme state change (the clamps guarantee it).
No SM-2-style reset to zero on failure.

### D9. Initial encoding — teaching first, never cold flashcards
New facts enter via meaningful representation (manipulative + context), one
supported retrieval, then the same cue after 3–5 intervening items. First
independent correct → `S = 0.50` days. After **two separated unhinted
successes** → `S = 0.75` days, first real delayed review next day. Same-session
repetitions establish access; they must **not** confer secure/durable status.

### D10. Wrong-answer flow (scheduler's side of the feedback contract)
The misconceptions/feedback subsystem owns the wording and representations;
the scheduler owns the timing:
1. Immediate neutral correction + representation, logged as **teaching**, not
   scored retrieval.
2. Related supported cue after 1–3 intervening activities.
3. Exact cue again after 3–7 scored items **and** ≥ 2 minutes, flagged
   `postErrorRetest` (damped growth per D8).
4. Item scheduled no later than the next session (interval ≤ 1 day).
5. **Two failures within three exposures** → suspend scored testing for that
   item, enter teaching mode, reduce the session's new-item budget.
6. Never present the identical scored cue immediately after the error.

### D11. Mastery states and the consequence-tier mapping
Seven states with the report's evidence thresholds (see Constants). Mapping to
the design doc's per-skill consequence tiers (farm-park-game-design.md §4.5):
- **Learning tier** = Unseen / Encoding / Learning
- **Consolidating tier** = Consolidating
- **Fluent tier** = Secure / Durable / Maintenance
The tier is exposed per-skill (per relevant atom/cue cluster), never per-child.
No permanent "mastered" flag; items stay eligible for maintenance review, and a
lapse after mastery is framed as normal refreshing, never loss of status.

### D12. Session composition (the scheduler builds the day's task plan)
For a 10–15 minute game-day: due retrieval 55–65%, fragile/relearning 15–20%,
new encoding 10–20%, family-transfer/conceptual variation 10–15%. Start with
2–3 warm-ups at predicted recall ≥ 0.92; end on a likely success. Max ~4 new
atomic cues per session, reduced when recent error/hint rates rise. Max 2
scored attempts per exact cue per session. Capacity is estimated from the
child's historical pace — never a fixed question count (a drag task ≠ a keypad
answer). Enforce representation and family variety and post-error spacing.

### D13. New-item selection
Candidates come from the curriculum dependency graph (developmental-progression
brief owns ordering and gates). Among eligible candidates the scheduler scores:
`0.35·prereqReadiness + 0.25·structuralUsefulness + 0.20·curriculumPriority
+ 0.15·difficultyFit + 0.05·novelty`. Introduction is blocked briefly at first
contact, then interleaved across operations, cues and representations.

### D14. Backlog recovery — no flooding after absence
On return after a gap, the session builder still honours the D12 budgets: due
items compete for the due share (cap `backlogDueItemCap` per session), chosen
by highest scheduling value (most overdue × importance); the rest are silently
rescheduled with no penalty, no guilt copy, no decay events. Nothing decays
in-fiction while the child is away.

### D15. Persistence: append-only events + derived state, atomic, in IndexedDB
The report says SQLite; the platform decision mandates versioned
IndexedDB saves — **IndexedDB wins**. Implement an append-only `ReviewEvent`
object store and a derived `ItemState` store, committed **atomically in one
IndexedDB transaction** per scored response. Every event carries schema,
model-parameter and event version IDs so state can be rebuilt and audited, and
historic events remain interpretable after parameter changes. Replay of the
event log with the same parameters, time and seed must reproduce the same
states and schedule (deterministic core). Nostr encrypted backup is **not
built** in v1 (local-first, no backend); the record shape must not preclude it.

### D16. Scope exclusions (deliberate)
Not built in v1: speed mode, leaderboards, visible streaks, nostr sync,
SM-2/Leitner as child-facing options, confidence prompts as a required step
(optional field only). Delayed-probe experiment arms are not built, but the
evidence-record shape supports them (measuring-durable-learning brief).

---

## Constants

All live in the central tuning/config registry under a `scheduler` namespace,
each tagged **tunable hypothesis** unless noted. Parameter set is versioned
(`modelVersion`) and stamped on every event.

| Constant | Initial value | Rationale |
|---|---|---|
| `decayBase` | 0.9 | Definition of S: recall 0.9 after S days (fixed by model definition, still versioned) |
| `targetRecall` | 0.86 | Desirable-difficulty sweet-spot hypothesis; binding value |
| `targetRecallBand` | [0.82, 0.90] | Ordinary operating band around target |
| `elevatedTargetRecall` | 0.92 | New items, error/hint-heavy items, low-stress mode |
| `errorRateThreshold` | 0.35 | Recent error rate that triggers elevated target |
| `hintRateThreshold` | 0.40 | Recent hint rate that triggers elevated target |
| `minStabilityDays` | 0.15 | Floor for S; avoids degenerate intervals |
| `maxStabilityDays` | 365 | Ceiling for S |
| `maxIntervalDays` | 90 | Cap until 30/90-day calibration is known |
| `postErrorMaxIntervalDays` | 1 | Wrong answers come back by next session |
| `intervalJitterRange` | [0.90, 1.10] | Deterministic jitter, seeded hash — never random |
| `recallClamp` | [0.01, 0.999] | Numeric safety on R |
| `qualityUnhinted` | 1.00 | Full-strength evidence |
| `qualitySelfCorrected` | 0.85 | Slightly weaker evidence |
| `qualityHinted` | 0.55 | Scaffolded success is weak evidence |
| `qualityWrong` | 0.00 | Failure |
| `rtPenaltySlope` | 0.08 | Per-z reduction for slow success |
| `rtBonusSlope` | 0.02 | Tiny fast bonus |
| `rtFactorClamp` | [0.80, 1.04] | RT capped at −20% / +4%; accuracy dominates |
| `rtMinObservations` | 8 | Cold-start guard per input mode + item class |
| `rtMadFloor` | 0.12 | MAD floor for z computation |
| `rtMadScale` | 1.4826 | MAD→σ consistency constant (fixed, mathematical) |
| `difficultyErrorRate` | 0.08 | D update weight on (observed − expected) error |
| `difficultyRtRate` | 0.015 | D update weight on slow-success z |
| `difficultyClamp` | [0.05, 0.95] | D bounds |
| `growthBase` | 0.65 | Base of growth term |
| `growthDifficultyWeight` | 0.55 | Easier learner–item pairs grow faster |
| `challengeExponent` | 0.35 | Sub-linear challenge scaling |
| `challengeClamp` | [0.50, 1.50] | Bounds on challenge factor |
| `growthClamp` | [1.05, 2.40] | Bounds on per-review S growth |
| `postErrorDamping` | 0.70 | Damped growth on post-error retest |
| `lapseBase` | 0.55 | Lapse multiplier intercept |
| `lapseRecallWeight` | 0.25 | High-R failures cut S harder |
| `lapseClamp` | [0.28, 0.52] | Bounds on lapse multiplier |
| `initialStabilityFirstSuccessDays` | 0.50 | S after first independent correct |
| `initialStabilityEncodedDays` | 0.75 | S after two separated unhinted successes |
| `siblingPriorStabilityDays` | 0.75 | Limited prior for new cue with Secure+ sibling (D2) |
| `encodingIntervening` | [3, 5] | Items between teach and same-session retrieval |
| `remediationRelatedGap` | [1, 3] | Activities before related supported cue |
| `remediationExactGapItems` | [3, 7] | Scored items before exact-cue retest |
| `remediationExactMinDelayMs` | 120000 | ≥ 2 minutes before exact-cue retest |
| `teachingModeFailures` | 2 within 3 exposures | Switch from testing to teaching |
| `sessionShareDue` | [0.55, 0.65] | Due-retrieval share |
| `sessionShareFragile` | [0.15, 0.20] | Fragile/relearning share |
| `sessionShareNew` | [0.10, 0.20] | New-encoding share |
| `sessionShareTransfer` | [0.10, 0.15] | Family-transfer/variation share |
| `maxNewCuesPerSession` | 4 | New-cue budget for a 10–15 min day |
| `maxScoredAttemptsPerCue` | 2 | Per exact cue per session |
| `warmupCount` | 2 | Warm-up items at session start (2–3 allowed) |
| `warmupRecallThreshold` | 0.92 | Warm-ups are near-certain successes |
| `backlogDueItemCap` | 20 | Max due items considered per session after absence |
| `masteryLearningMaxStabilityDays` | 7 | Learning→Consolidating S threshold |
| `masterySecureStabilityDays` | 14 | Secure S threshold |
| `masteryDurableStabilityDays` | 45 | Durable S threshold |
| `masteryMaintenanceStabilityDays` | 120 | Maintenance S threshold (or a 90-day probe success) |
| `newItemScoreWeights` | {prereq: 0.35, structural: 0.25, curriculum: 0.20, difficultyFit: 0.15, novelty: 0.05} | New-item selection (D13) |

Mastery evidence requirements (constants too): Consolidating = S ≥ 7d + 3
delayed successes on ≥ 2 dates; Secure = S ≥ 14d + 4 unhinted delayed successes
across ≥ 7 days + ≤ 1 failure in last 5 reviews; Durable = S ≥ 45d + 6 unhinted
delayed successes across ≥ 30 days + ≥ 1 success after a ≥ 14-day interval.

## Data shapes & interfaces

```ts
// ---- State (derived, rebuildable from events) ----
interface ItemState {
  profileId: string;
  cueItemId: string;           // cue-specific, e.g. "mul.3x4.symbolic-axb"
  familyId: string;            // e.g. "fam.3x4x12"
  atomId: string;              // knowledge-atom registry key
  stabilityDays: number;       // S, clamped [0.15, 365]
  difficulty: number;          // D, clamped [0.05, 0.95]
  masteryState: 'unseen'|'encoding'|'learning'|'consolidating'|'secure'|'durable'|'maintenance';
  lastScoredReviewAt: number | null;  // UTC ms
  nextDueAt: number | null;           // UTC ms
  reviewCount: number;                // scored reviews (jitter seed input)
  unhintedSuccessDates: number[];     // distinct dates, for mastery evidence
  recentOutcomes: OutcomeSummary[];   // rolling window for error/hint rates
  teachingMode: boolean;
}

// ---- Evidence (append-only; one per scored OR teaching interaction) ----
interface ReviewEvent {
  eventId: string; schemaVersion: string; modelVersion: string;
  profileId: string; sessionId: string; cueItemId: string; familyId: string;
  atUtc: number; monotonicMs: number;
  promptForm: string;            // symbolic | array | groups | story | ...
  representation: string; inputMode: 'touch'|'mouse'|'keyboard';
  operands: number[]; operation: string; expected: number | string;
  response: number | string | null;
  correct: boolean; selfCorrected: boolean; edits: number;
  hintCount: number; hintTypes: string[];
  renderReadyAt: number; firstActionAt: number | null; submittedAt: number;
  interrupted: boolean; backgroundMs: number;
  predictedRecallBefore: number;               // calibration
  stabilityBefore: number; stabilityAfter: number;
  difficultyBefore: number; difficultyAfter: number;
  schedulerReason: string;       // why this item appeared
  scored: boolean;               // false = teaching, never counts as retention
  postErrorRetest: boolean;
  contextShift: boolean;         // new context vs prior successes (transfer marker)
  confidence?: number;           // optional, never required
}

// ---- Scheduler API (headless, deterministic, unit-tested) ----
interface Scheduler {
  predictRecall(state: ItemState, nowUtc: number): number;
  nextIntervalDays(state: ItemState, learner: LearnerFlags, nowUtc: number): number;
  recordOutcome(ev: ReviewEvent): ItemState;        // pure update + atomic persist via port
  buildSessionPlan(profileId: string, minutes: number, nowUtc: number): SessionPlan;
  nextTaskIntent(plan: SessionPlan, liveContext: SessionContext): TaskIntent | null;
  masteryTier(atomOrSkillId: string, profileId: string): 'learning'|'consolidating'|'fluent';
}

interface TaskIntent {            // scheduler picks the maths; game supplies the scenario
  cueItemId: string; atomId: string; familyId: string;
  promptForm: string; targetRepresentation: string;
  purpose: 'warmup'|'due'|'relearn'|'new'|'transfer'|'postErrorRetest'|'relatedSupport';
  schedulerReason: string;
}

interface LearnerFlags { lowStressMode: boolean; }
```

**Requirements on other subsystems:**
- **Minigames / interaction layer** must supply `renderReadyAt`, `firstActionAt`,
  `submittedAt` (monotonic), `inputMode`, `interrupted`/`backgroundMs`, hint
  usage and self-correction — the RT model is unusable without them.
- **Task generator** consumes `TaskIntent` and returns a scenario-valid task
  (spec §12); it must preserve `cueItemId` and `promptForm` unchanged.
- **Feedback subsystem** reports remediation completions as `scored: false`
  teaching events and hands back control for D10 retest timing.
- **Learner model** shares the same `ReviewEvent` stream (single append per
  interaction, both models read it).
- **Economy/consequences** query `masteryTier()` per skill to pick the tier.
- **Persistence** must offer an atomic append(event)+put(state) transaction and
  versioned migration of both stores.

## Acceptance checks

Unit-testable, from the report's test list plus the project's non-negotiable constraints:
1. `R(0, S) ≈ 1` and `R(S, S) ≈ 0.9` for a range of S.
2. `predictRecall(state after nextIntervalDays, S) ≈ target` (inverse identity, pre-jitter).
3. Success at R = 0.86 grows S more than success at R = 0.98 (desirable difficulty).
4. Failure at predicted R = 0.90 cuts S more than failure at R = 0.50.
5. Hinted success grows S less than unhinted; post-error success is damped by 0.70.
6. Correctness is never reversed or reduced to failure by response time.
7. With < 8 eligible RT observations for a mode+class, rtFactor = 1.0 exactly.
8. rtFactor never leaves [0.80, 1.04]; growth never leaves [1.05, 2.40]; no
   single event moves S outside its clamps.
9. A wrong item is never the next identical scored item; exact retest occurs
   only after 3–7 scored items AND ≥ 2 minutes, flagged `postErrorRetest`.
10. Two failures within three exposures → `teachingMode = true`, new-item
    budget reduced.
11. Twenty same-day successes cannot produce Secure (mastery needs separated
    dates and delayed successes).
12. Replaying the same event log with the same parameters, time and seed
    reproduces identical states and due dates (determinism, incl. jitter).
13. One scored response = exactly one appended event + one atomic state update.
14. 10- and 15-minute session simulations stay within the D12 share budgets;
    ≤ 4 new cues; warm-ups have predicted R ≥ 0.92; sessions end on a likely success.
15. Simulated 4-week absence: session plan contains ≤ `backlogDueItemCap` due
    items and still honours share budgets (no flood).
16. `3×4`, `4×3`, `12÷3`, story and array cues hold separate states; evidence
    on one never directly mutates another (only the bounded sibling prior at introduction).
17. No code path renders latency or a countdown to the child; grep-level check
    that scheduler outputs contain no time-pressure fields for UI.
18. Every constant above is read from the tuning registry, not hard-coded;
    changing `targetRecall` in the registry changes computed intervals with no
    engine edit. Events carry `modelVersion`.
19. All scheduling works offline; no network access in the learning core.
20. Interval outputs always within [minimum, 90 days]; post-wrong ≤ 1 day.

## Traps

Things the report (and the project's non-negotiables) explicitly forbid:
- **No visible timers, countdowns, ticking sounds, shrinking bars or speed
  leaderboards — ever.** Latency is silent instrumentation only.
- **Never let speed overrule accuracy.** A slow correct answer is a success;
  RT influence is capped and applies only to successful updates.
- **Never compare raw response times across input modes or task types**
  (drag vs type vs tap measure different things).
- **No immediate identical scored retry after an error** — immediate re-answer
  measures working memory, not retention. Correct immediately, re-test after
  interference, verify after a real delay.
- **Same-session repetitions must never confer secure/durable status.**
  Mastery requires successes separated across days.
- **No SM-2-style hard resets** on failure, and no subjective child-facing
  grading ("easy/hard").
- **Don't copy mastery across cues in a family** — commutativity earns only a
  small bounded prior, not shared state.
- **Don't flood a returning child with the whole backlog**, and never attach
  guilt to absence.
- **No punitive or scary consequences for errors:** no hunger, illness, crying
  animals, permanent harm, lost animals or confiscated earned cosmetics.
  Consequences follow the tiered model and are always same-session recoverable.
- **Don't import adult flashcard settings as truth** — 0.86 and every update
  constant are hypotheses; keep them versioned, logged and falsifiable
  (predicted recall stamped on every event for calibration).
- **Don't collapse concept/memory/automaticity/transfer into one mastery
  percentage**, and no permanent "mastered" flag.
- **No random jitter** — reproducibility requires deterministic scheduling.
- **Never start the RT clock during animation or narration**, and never keep
  it running through interruptions.
- **No data leaves the device.** No analytics, no backend; the evidence store
  exists for on-device audit and future pilot evaluation only.
