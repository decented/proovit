# Implementation brief: Misconceptions and corrective feedback (feedback & error handling)

**Basis:** the design research summarised in research/vision-and-roadmap.md section 2 (the underlying report is an internal document, not published here; "the report" below means that report). Where this brief and the report differ, this brief reflects what was built; the product design documents in research/animal-care-game/ (farm-park-game-design.md, platform-and-reach-strategy.md, game-specification.md) take precedence over the research.

**Binding requirement:** the error-diagnosis taxonomy and misconception-specific
responses behind the hint ladder — feedback names what the child was thinking, not
just that the answer was wrong; errors trigger informative, reversible correction
per the tiered-consequence model (learning/consolidating/fluent tiers).

**Prime directive (report):** *Do not remediate the last wrong answer. Diagnose the
most plausible cause, test that cause with a contrasting task, and intervene only as
strongly as the evidence warrants.*

---

## Decisions

### D1 — Wrong ≠ misconception: nine competing hypotheses per error event
Every incorrect (and notably anomalous correct) response is explained by a posterior
over competing hypotheses, never a label: `mastered_slip`, `not_yet_established`,
`misconception(id)`, `procedural_bug(id)`, `guess`, `interface_difficulty`,
`language_barrier`, `retrieval_weak`, `fluency_gap`. Stored as probabilities that
decay; never as identity ("careless", "low ability" are banned everywhere,
including code comments and parent-facing strings).

### D2 — Transparent rule-matcher + Bayesian update, no learned model in v1
Diagnosis = (a) a curated, data-driven **misconception rule registry** whose entries
predict exact wrong values/actions, plus (b) Bayesian updates over the D1 hypotheses
with **hand-written lookup-rule likelihoods** (report v0.1). No DKT, no trained
detectors, no server. The report's full multidimensional Bayesian network is scoped
down to per-atom hypothesis posteriors consistent with the lightweight-hybrid
learner-model brief, which owns mastery state; likelihood functions consider the
whole event (answer value, action summary, latency band, hints, representation,
demands, recent history), not just correctness.

### D3 — The diagnosis engine never moves the curriculum
It only emits evidence and recommendations (`proceed | lightRetry | probe |
intervene | reduceFriction | discardEvidence`) to the learner model and scheduler.
The learner model decides continuation/prerequisite moves. This is a hard layering
rule, unit-tested.

### D4 — v1 misconception rule library (filtered to v1 maths scope)
Ship these rules as registry data (IDs are canonical). Counting: `unstable_count_sequence`,
`one_to_one_coordination`, `cardinality_not_established`, `order_dependence`,
`perceptual_matching`. Early number: `counting_all_dependence`, `fixed_decomposition`,
`numeral_without_magnitude`, `operation_cue_dependence`. Add/sub & equals:
`operational_equals_sign`, `add_all_response`, `smaller_from_larger_always`,
`subtraction_takeaway_only`, `weak_inverse`, `regrouping_bug` (two-digit settlement
totals). Mult/div: `group_count_size_reversal`, `sharing_grouping_conflation`,
`repeated_addition_only`, `commutativity_extended_to_division`,
`remainder_discarded_or_appended`, `unequal_groups_unmonitored`,
`mult_fact_weakness_not_division_misunderstanding`. Money (project-derived
instances of the above, flagged for calibration): `coin_count_equals_value`
(counts coins, ignores denominations), `change_direction_error`.
Fraction/proportional rules from the report are **out of v1 scope** but the registry
schema must accept them unchanged (data-driven, no engine fork).

### D5 — Unified feedback ladder (merges spec §13.6 with the report's hierarchy)
One ladder, stages 0–6, plus scheduled follow-ups. Stage 0 is always present.

| Stage | Name | Behaviour |
|---|---|---|
| 0 | `naturalConsequence` | World state visibly fails the goal (a goat still waiting; piles unequal). Never harm, never shame. |
| 1 | `restate` | Repeat/simplify wording, audio replay. |
| 2 | `attentionCue` | Highlight/pulse the relevant structure or quantities, no answer given. |
| 3 | `conceptualPrompt` | Targeted question naming the relation ("Do all the goats have the same amount?"). |
| 4 | `strategicHint` | Suggest a productive action or a known related fact ("Give one to each goat in turn"). |
| 5 | `partialDemonstration` | Demonstrate one step / open the manipulative, return control. |
| 6 | `workedDemonstration` | Show the full relationship on a matched example; child completes the final step. |

Follow-ups (scheduled, not ladder stages): `guidedReconstruction` on a matched item,
`independentContrast` (changed surface, no help), then per D9 the delayed sequence.
Escalation: +1 stage per repeated error on the same state or per explicit help
request; after `hintOfferInactivityMs` of inactivity the next stage is **offered**
(dismissible chip), never forced. Hints carry no child-facing penalty ever; hint
events are recorded as evidence only.

### D6 — Feedback names the thinking, diegetically
Every misconception rule maps to a **misconception-specific response**: string
family + intervention (see intervention table below). Child-facing feedback states
the mathematical relationship in world terms, never "wrong"/"incorrect"/"no":
"These two rabbits don't have the same number yet", "There are two pellets left —
can they be shared equally?". All strings are keys into the string table and go
through the string review. Symbol connection appears alongside the resolved
action (e.g. caption `12 ÷ 3 = 4`), per concreteness-fading rules from the
manipulatives brief.

### D7 — v1 intervention mappings (misconception → first intervention → follow-up)
Implement from the report's table, restricted to v1 domains:
- `cardinality_not_established` → count with each object visibly entering the pen; freeze; ask "how many?" without recounting → child creates same quantity from a new set.
- `operational_equals_sign` → two feeding trays must balance to equal totals → non-standard forms (`□ = 3+4`, `3+4 = 5+□`, `7 = 7`).
- `sharing_grouping_conflation` → matched stories, same numbers, different unknown → child picks which action matches which expression.
- `group_count_size_reversal` → array builder with rows-as-groups made explicit → transpose the array; compare 3 groups of 4 vs 4 groups of 3.
- `unequal_groups_unmonitored` → attention cue on group counts; cyclic-dealing strategic hint → independent share with a new quantity.
- `remainder_discarded_or_appended` → contextual remainder handling (store the spare, extra carrier) — never one fixed rule (spec §13.5).
- `fact_retrieval` weaknesses → derive from a known neighbour/array, then spaced retrieval (hand to scheduler) → delayed untimed retrieval + inverse task.
- `interface_difficulty` → switch drag→tap-to-place, enlarge targets → equivalent maths task at low motor demand.

### D8 — Disambiguation by contrast, embedded in play
When a rule reaches probe level (see constants), the engine requests a **probe task**
from the scheduler drawn from the rule's `probeTaskFamilies`/task `contrastSet` —
a task that maximally discriminates between the top hypotheses (structure varied,
language/motor demands controlled), presented as an ordinary chore. Max
`maxProbesPerMisconceptionPerSession`; probes are low-pressure and indistinguishable
from normal play. Task selection keeps `explorationRate` non-greedy so an early
wrong profile cannot self-confirm.

### D9 — Post-correction schedule (misconception recurrence)
After a correction is accepted, request from the scheduler: (1) immediate
independent contrast; (2) same-day or next-session item with different surface;
(3) representation-change probe; (4) a mixed item where the old rule would be
tempting; (5) delayed transfer after several sessions. Discriminating examples,
never a repeat of the original item.

### D10 — Timing policy
Immediate feedback when: the state is invalid and blocks progress; a procedural
error would be practised; concept/interface is unfamiliar; the cue is brief.
End-of-sequence when: the child is constructing/comparing several groups; the
full trace is needed to infer strategy; self-correction is likely (spontaneous
correction is strong slip evidence — leave room for it).

### D11 — Tier routing (design doc §4.5 is the frame; ladder lives inside it)
Consequence realism is gated by the learner model's **per-atom** mastery tier:
- **Learning tier** → caught kindly in the moment: ladder stages 1–6, `lightRetry`, nothing lost.
- **Consolidating tier** → error goes through; the world nudges within the same phase (shopkeeper calls the child back; delivery visibly short) after `consolidatingNudgeAfterActivities` completed activities; then the ladder is available on the retry.
- **Fluent tier** → error stands until noticed (wallet short, hay stacking up); discoverable cues only; if unnoticed by settlement, the settlement screen surfaces the discrepancy neutrally (`fluentSurfaceAtSettlement`). Always recoverable in-session; the emergency same-day top-up guarantees no animal ever goes hungry.
Tier is read via `getMasteryTier(atomId)` — thresholds are owned by the learner-model brief, exposed in the shared tuning registry.

### D12 — Slips, guesses, interface anomalies
- **Slip** (high prior mastery + correct strategy trace + isolated error, or spontaneous correction): restore state, allow silent correction, **no remediation**, no ladder escalation.
- **Guessing/gaming** (rapid repeats, option cycling, hint cycling): never moralise or punish; respond by reducing friction — simplify presentation, change representation, offer a meaningful choice, or briefly demonstrate. Treated as evidence about the task as much as the child.
- **Input anomaly** (dropped drag, boundary tap, double tap): the observation contributes ~zero mathematical evidence (`inputAnomalyEvidenceWeight`); accessibility-difficulty hypotheses are handled by the accessibility/learner-model briefs — access difficulty must never read as maths failure.
- **Supported success** updates scaffold-dependence, not independent mastery.

### D13 — Incorrect worked examples: OUT of v1
Evidence is mixed (meta-analysis favours correct examples). v1 uses correct worked
examples with evidence-driven fading only (fade on independent success; return to
the last level where structure was visible on collapse). Error-explanation is
**enacted**, not verbal: the child repairs the group / moves the pellet. The
intervention registry keeps a slot for incorrect-example interventions so they can
be added later under the report's guard conditions.

### D14 — Trace summarisation
Raw action traces are summarised at observation close into strategy descriptors
("cyclic dealing", "one-group-at-a-time", "counting-all", "3 target misses",
"2 spontaneous corrections") and the raw trace is discarded. The summary lives in
the local evidence record (shape shared with the measuring-durable-learning brief).
Local-first: nothing leaves the device; no analytics.

---

## Constants

All live in the central tuning registry under `feedback.*`; every one is a
**tunable hypothesis** (the report is explicit that no threshold is
literature-derived) unless marked structural.

| Constant | Initial | Rationale |
|---|---|---|
| `probeAfterMatchingErrors` | 2 | Two errors matching one rule trigger a diagnostic probe, not remediation. Tunable hypothesis. |
| `misconceptionProbableMinTasks` | 3 | "Probable" needs matching evidence across ≥3 structurally varied tasks. Tunable hypothesis. |
| `misconceptionProbableMinContexts` | 2 | High confidence needs ≥2 representations/contexts. Tunable hypothesis. |
| `misconceptionProbableThreshold` | 0.70 | Posterior needed before a misconception-specific intervention fires. Tunable hypothesis. |
| `counterexampleReductionFactor` | 0.4 | Multiplier applied to a misconception posterior on a strong correct counterexample (sharp reduction). Tunable hypothesis. |
| `misconceptionDecayHalfLifeSessions` | 6 | Evidence decays when the pattern stops reappearing; never permanent. Tunable hypothesis. |
| `slipPriorMasteryFloor` | 0.80 | Prior mastery above which an isolated inconsistent error defaults to slip handling. Tunable hypothesis. |
| `rapidGuessLatencyMs` | 1000 | Below this, an answer counts toward guess evidence (private; never shown). Tunable hypothesis. |
| `rapidGuessRepeatCount` | 3 | Consecutive rapid answers before friction-reduction response. Tunable hypothesis. |
| `hintOfferInactivityMs` | 10000 | Inactivity before the next ladder stage is *offered* (dismissible; no visible timer). Tunable hypothesis; lives with hint-ladder timing per the tuning-registry split. |
| `ladderStepPerError` | 1 | Escalate one stage per repeated error on the same state. Structural default. |
| `wheelSpinAttemptLimit` | 3 | Unproductive attempts before support/representation/prerequisite changes — never just new numbers. Tunable hypothesis. |
| `maxProbesPerMisconceptionPerSession` | 2 | Keeps diagnosis low-pressure and invisible. Tunable hypothesis. |
| `explorationRate` | 0.10 | Non-greedy share of task selection so early misprofiles can't self-confirm. Tunable hypothesis. |
| `inputAnomalyEvidenceWeight` | 0.0 | Anomalous-input observations contribute no mathematical evidence. Structural (report acceptance criterion). |
| `consolidatingNudgeAfterActivities` | 1 | Consolidating-tier world nudge lands after one completed activity ("soon after"). Tunable hypothesis. |
| `fluentSurfaceAtSettlement` | true | Safety net: unnoticed fluent-tier discrepancies surface neutrally at settlement so recovery is always same-session. Structural (design doc §4.5). |
| `symbolCaptionMinConceptMastery` | (defer to manipulatives brief) | Symbolic caption alongside resolved action gated by concreteness-fading rules. |

---

## Data shapes & interfaces

```ts
// ---- shared with evidence instrumentation (measuring-durable-learning brief) ----
type Representation = 'interactive' | 'visual' | 'symbolic' | 'verbal' | 'novel_context';
type MasteryTier = 'learning' | 'consolidating' | 'fluent';

interface ObservationRecord {                 // immutable, append-only, local
  id: string; taskId: string; atomIds: string[]; timestamp: number;
  representation: Representation; contextFamily: string;
  answer: unknown; expected: unknown; correct: boolean;
  latencyMs: number; interactionMs: number;   // private, never displayed
  hintStageReached: number;                   // 0..6, ladder stage
  hintEvents: { stage: number; atMs: number; requested: boolean }[];
  actionSummary: string[];                    // e.g. ['cyclic_dealing','2_spontaneous_corrections']
  inputAnomaly: boolean; spontaneousCorrection: boolean;
  scaffoldLevel: number;                      // fading level in force
  demands: { reading: number; motor: number; workingMemory: number };
  matchedErrorRules: string[];                // filled by diagnosis engine
}

// ---- misconception registry entry (content data, JSON; no engine fork to extend) ----
interface MisconceptionRule {
  id: string;
  appliesTo: string[];                        // atom ids or domain tags
  predictionRules: { condition: string; predictedAnswer: string }[]; // declarative exprs
  counterevidence: string[];
  probeTaskFamilies: string[];
  requiredContexts: Representation[];
  interventionId: string;
  stringFamily: string;                       // voice-reviewed feedback string keys
}

// ---- required task metadata (imposed on task generator / content registry) ----
interface DiagnosticTaskMeta {
  taskId: string; atomIds: string[];
  semanticStructure: string;                  // e.g. 'partitive_division'
  knowns: Record<string, number>; unknown: string;
  representation: Representation;
  demands: { reading: number; motor: number; workingMemory: number };
  candidateErrorRules: string[];              // rules this task can discriminate
  contrastSet: string[];                      // task ids for disambiguation probes
}

// ---- diagnosis engine (headless, unit-tested) ----
type ErrorHypothesis =
  | 'mastered_slip' | 'not_yet_established' | 'misconception' | 'procedural_bug'
  | 'guess' | 'interface_difficulty' | 'language_barrier' | 'retrieval_weak' | 'fluency_gap';

interface DiagnosisResult {
  posterior: Partial<Record<ErrorHypothesis, number>>;
  topMisconceptionId?: string;                // only if 'misconception' leads
  recommendation: 'proceed' | 'lightRetry' | 'probe' | 'intervene'
                | 'reduceFriction' | 'discardEvidence';
  probeRequest?: { atomId: string; ruleId: string; taskFamilies: string[] };
  interventionId?: string;
}
interface DiagnosisEngine {
  diagnose(obs: ObservationRecord, meta: DiagnosticTaskMeta,
           state: AtomStateView): DiagnosisResult;   // AtomStateView from learner model
}

// ---- feedback planner ----
type FeedbackStage = 0 | 1 | 2 | 3 | 4 | 5 | 6;  // see ladder table D5
interface FeedbackPlan {
  timing: 'immediate' | 'endOfSequence' | 'deferredWorldNudge' | 'standsUntilNoticed';
  ladderStage: FeedbackStage;
  stringKeys: string[];                       // never raw strings; string review
  showSymbolCaption: boolean;                 // per concreteness-fading gate
  consequence?: ConsequenceEvent;
  followUps: FollowUpRequest[];
}
interface FollowUpRequest {
  kind: 'guidedReconstruction' | 'independentContrast' | 'nextSessionVaried'
      | 'representationChange' | 'mixedTempting' | 'delayedTransfer';
  atomId: string; misconceptionId?: string;
}
interface FeedbackPlanner {
  plan(obs: ObservationRecord, dx: DiagnosisResult, tier: MasteryTier): FeedbackPlan;
}

// ---- consumed interfaces (imposed on other subsystems) ----
interface LearnerModelPort {                  // learner model owns state; we only submit
  getMasteryTier(atomId: string): MasteryTier;
  getAtomStateView(atomId: string): AtomStateView;
  submitEvidence(obs: ObservationRecord, dx: DiagnosisResult): void;
}
interface SchedulerPort {                     // scheduler owns sequencing
  requestProbe(req: NonNullable<DiagnosisResult['probeRequest']>): void;
  requestFollowUp(req: FollowUpRequest): void;
}
interface MinigameFeedbackHooks {             // required on the common minigame interface
  highlight(targetIds: string[]): void;       // stage 2 attention cue
  promptAudio(stringKey: string): void;       // stages 1,3,4; press-and-hold replay
  demonstrateStep(stepId: string): Promise<void>;  // stage 5, returns control
  demonstrateAll(finalStepForChild: true): Promise<void>; // stage 6
  setScaffoldLevel(level: number): void;      // fading
  restoreState(): void;                       // slip handling: silent reset
}
interface EconomyConsequencePort {            // tiered consequences in the world
  enqueueNudge(e: { kind: 'callback' | 'shortDelivery'; afterActivities: number }): void;
  applyStandingDiscrepancy(e: { walletDelta?: number; inventoryDelta?: Record<string, number> }): void;
  surfaceAtSettlement(discrepancyId: string): void;
  emergencyTopUp(feedType: string): void;     // guarantee: no animal goes hungry
}
```

---

## Acceptance checks

Unit-testable claims (learning core runs headless):

1. **No single-error labels:** one incorrect observation never raises any misconception posterior above `misconceptionProbableThreshold` and never yields `recommendation: 'intervene'`.
2. **Probe before remediation:** exactly `probeAfterMatchingErrors` rule-matching errors yield `'probe'`, not `'intervene'`; intervention requires ≥ `misconceptionProbableMinTasks` varied tasks across ≥ `misconceptionProbableMinContexts` contexts AND posterior ≥ threshold.
3. **Counterexample recovery:** a correct answer on a strong counterexample multiplies the misconception posterior by ≤ `counterexampleReductionFactor`; a seeded false classification is recoverable within a bounded number of observations (deliberate-misclassification recovery test).
4. **Anomaly isolation:** an observation with `inputAnomaly: true` changes mastery-relevant evidence by 0 (± float epsilon) and can never decrease mastery.
5. **Layering:** the diagnosis engine has no write access to curriculum position or mastery state (type-level: only `submitEvidence`); test that no scheduler state changes except via `SchedulerPort`.
6. **Tier routing differs demonstrably:** the same wrong settlement total at learning/consolidating/fluent tiers produces three distinct `FeedbackPlan`s (`immediate` + ladder / `deferredWorldNudge` / `standsUntilNoticed` + settlement surfacing) — this is also the project checklist item "tiered consequences demonstrably differ by mastery tier".
7. **Ladder monotone and complete:** stages escalate by `ladderStepPerError`, never skip from ≤2 to 6, always start at the natural consequence; hint use produces no reward reduction, no score, no child-facing penalty anywhere.
8. **Feedback names the thinking:** every `MisconceptionRule` in the registry has a non-empty `stringFamily` and `interventionId`; string-table lint proves no child-facing feedback string contains "wrong", "incorrect", "no!", or learner-quality words ("careless", "lazy", "slow").
9. **Wheel-spin exit:** after `wheelSpinAttemptLimit` unproductive attempts the next presented task differs in scaffold level, representation, or prerequisite atom — never only in numbers; the child is never trapped in remediation (play can always continue).
10. **Slip path:** high-prior-mastery isolated error (or `spontaneousCorrection: true`) yields `lightRetry` with `restoreState()`, no ladder escalation, no follow-up probes.
11. **Safety invariants:** no visible timer element exists in any feedback UI; `emergencyTopUp` guarantees the hunger state is unreachable from any maths error (property test over consequence sequences); every fluent-tier discrepancy is discoverable and correctable in the same session.
12. **Post-correction schedule:** an accepted correction enqueues the D9 follow-up sequence with the scheduler (immediate contrast … delayed transfer), targeting discriminating examples, not the original item id.
13. **Registry extensibility:** adding a new `MisconceptionRule` JSON entry (e.g. a fraction rule) requires zero engine-code changes (load-and-diagnose test against a fixture rule).

---

## Traps — things the build must NOT do

- **Do not remediate the last wrong answer.** Diagnose, probe with contrast, intervene only as strongly as evidence warrants.
- **Never equate wrong with misconception** — slips, guesses, interface, language, fatigue and exploration are competing explanations; store probabilities, never labels. The profile must never say what kind of learner the child *is*.
- **No fixed thresholds treated as science.** Every constant above is a reversible product hypothesis to be calibrated in the direct-feedback cycle.
- **Speed must not be required as misconception evidence** (some misconceptions are slow), and **time pressure must never be a diagnostic tool** — no visible timers, ever; latency is private and normalised per child/interaction type (spec §5.4).
- **Do not moralise or punish guessing/gaming** — it usually means the task is unreadable, boring, or blocking play; reduce friction instead.
- **Interface/access difficulty must never lower inferred maths ability** without corroborating evidence; anomalous-input trials contribute no maths evidence.
- **"That's wrong" / "try again" feedback is banned** — feedback identifies the mathematical relationship needing attention, in world terms, without doing the work for the child.
- **Do not snap manipulatives into correctness** — preserve mathematical consequences so the natural-consequence stage exists.
- **No incorrect worked examples in v1** (mixed evidence); no broad "explain your answer" prompts where language demands mask maths — error explanation is enacted, not verbal.
- **Do not present many near-identical failures**; after the wheel-spin limit, change support/representation/prerequisite, or return later after other play.
- **Do not teach one fixed remainder rule** — remainders are contextual (spec §13.5).
- **No animal ever suffers, no permanent loss, no shame, no harsh fail states, no repeated negative sounds** for a maths error (spec §1.7; project non-negotiables).
- **No clinical or neurodevelopmental inference** (dyslexia, dyscalculia, ADHD…), no emotion recognition, no biometrics; local-first, minimal data, resettable profile; adaptations explainable in plain language.
- The report's GDScript is **conceptual structure, not production syntax** — the build is TypeScript per the platform decision; keep the semantics, not the code.
