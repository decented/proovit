# Implementation brief: Curriculum structure (developmental progression)

**Basis:** the design research summarised in research/vision-and-roadmap.md section 2 (the underlying report is an internal document, not published here; "the report" below means that report). Where this brief and the report differ, this brief reflects what was built; the product design documents in research/animal-care-game/ (farm-park-game-design.md, platform-and-reach-strategy.md, game-specification.md) take precedence over the research.

**Binding requirement:** this subsystem supplies the
dependency-graph ordering of knowledge atoms (not a rigid age list),
mastery-based gates, and readiness signals for introducing new content. It
drives what the scheduler may introduce next and when animal-unlock
competence gates open. v1 content scope: counting, number bonds,
addition/subtraction facts, multiplication/division concepts and facts
(arrays, sharing, grouping), and money — anchored at ages 7–9, adapting down
and up.

**Boundaries with sibling subsystems.** This brief owns the curriculum
registry (atoms, prerequisites, clusters, gates, milestones) and the
readiness/unlock rules. It does NOT own: the stability/recall model and
review timing (adaptive-retrieval brief), the Bayesian evidence accumulators
(learner-model brief), hint-ladder wording and misconception diagnosis
(misconceptions brief), or the session arc and chore pacing (motivation
brief). Where this report proposes stability multipliers or a recall formula,
the adaptive-retrieval brief wins; where it proposes hint text, the
misconceptions brief wins. What crosses the boundary from here is: gates,
graph queries, evidence-quality rules ("what counts toward mastery"), and
the priority-score weighting.

## Decisions

### D1. Prerequisite graph, not an age ladder
The curriculum is a data-driven directed acyclic graph of knowledge atoms.
Each atom carries `prerequisites: {atomId, critical}[]`. England-year and
age-band labels are **content metadata only** (`curriculumTags`) — used for
authoring sanity and the parent-area summary, never for unlocking. A Year 4
child with weak composition gets foundation repair in the same farm chores;
a younger child with secure multiplicative understanding advances. There is
no age-based placement anywhere (this also honours the learner-model
binding).

### D2. Atom taxonomy: three kinds
`atomKind: "concept" | "strategy" | "fact"`.
- **Concept atoms** — e.g. `mult.equal-groups`, `div.sharing`, `div.grouping`,
  `mult.array-structure`, `mult.commutativity`, `money.coin-values.gbp`.
- **Strategy atoms** — e.g. `strategy.double-4s-for-8s`,
  `strategy.distribute-7x8-as-5x8-plus-2x8`, `strategy.bridge-ten`,
  `strategy.change-by-counting-up`.
- **Fact atoms** — individual retrievable facts. Multiplication fact atoms
  are **canonical unordered pairs** (`mult.fact.6x7` covers 6×7 and 7×6; the
  two orientations are sampled as presentation variants of one atom —
  commutativity is a concept atom, and canonicalising halves the fact
  count). Division facts are separate atoms (`div.fact.42by6`,
  `div.fact.42by7`) linked to the multiplication atom by `factFamilyId`.
  Addition/subtraction fact families work the same way
  (`add.fact.6plus4` canonical; `sub.fact.10minus6`, `sub.fact.10minus4`).
Evidence propagation within a family (success on one is partial evidence for
the others, per spec §7) is the learner model's job; the registry supplies
the family links.

### D3. v1 content scope (exactly the binding, nothing more)
Domains shipped as content data:
1. **Quantity foundations (adapt-down)** — counting/cardinality, subitising
   to 5, numeral–quantity mapping, magnitude/comparison, composition and
   partitioning within 10.
2. **Number bonds** — bonds to 5, 10, 20; complements to multiples of 10;
   derived bonds to 100 (needed for pence/change).
3. **Addition/subtraction facts** — within 10, within 20, doubles and near
   doubles, bridging ten, missing-part forms, additive inverse; derived
   facts to 100 (e.g. 60+40 from 6+4).
4. **Multiplicative concepts** — equal groups, repeated addition, skip
   counting, arrays (rows/columns), multiplication notation, commutativity,
   distributivity (as strategy), sharing division, grouping division,
   missing factor, remainders in context (needed by the wholesaler:
   "12 litres, 3-litre jug — how many jugs?").
5. **Multiplication/division fact families through 12×12** — see D4.
6. **Money** — coin/note recognition and values (per active currency's
   denomination registry), counting mixed coins, making an amount several
   ways, totalling grouped payments (n×amount summed — the settlement core
   tier), giving change (complement strategies), 100p = £1 unitising,
   decimal money notation. Money atoms take prerequisites from bonds,
   derived facts and multiplication atoms.
**Explicitly NOT in v1 content data:** fractions, decimals beyond money
notation, percentages, measurement, factors/multiples/primes, place value as
a standalone domain (only the unitising atoms money and derived facts need).
The graph schema must accept these later domains without change (new domains slot into the same scheduler).

### D4. Table-family cluster order
Fact families are introduced in clusters, each cluster containing the
multiplication atoms AND their inverse-division atoms together (division is
never postponed until tables are memorised — report principle 3, spec §6.G):

```text
cluster 1: ×10, ×5, ×2   (counting/place-value/halving structure; England Y2 set)
cluster 2: ×4, ×8        (repeated doubling from ×2)
cluster 3: ×3, ×6, ×9    (double 3s for 6s; 10s-minus-one-group for 9s)
cluster 4: ×7            (distributive decomposition, e.g. 5×n + 2×n)
cluster 5: ×11, ×12      (pattern + tens-plus-twos)
```
Rationale: merges the report's DfE-aligned family order with spec §6.F's
non-rigid list; both agree the graph and the child's evidence, not the list,
have the final say. ×1 facts ride along with multiplication-notation
introduction, not as a cluster. Structure before facts: `equal-groups`,
`arrays`, `notation`, `sharing`, `grouping` must be conceptually secure
before cluster 1 fact atoms unlock.

### D5. Mastery is multidimensional; states are an explicit machine
No single percentage, no permanent binary "mastered" flag. Per-atom mastery
state (derived from the learner model's per-dimension estimates):

```text
NotIntroduced → Introduced → ConceptSecure → Acquiring → Fluent → Durable
                     ↑ ______________ Repair ______________ ↓
```
- **Introduced:** ≥ `conceptIntroducedSuccesses` of `conceptIntroducedWindow`
  supported constructions correct (structural cues available).
- **ConceptSecure:** ≥ `conceptSecureAccuracy` over a rolling
  `conceptSecureWindow`, with **no answer-revealing hints**, across ≥
  `minRepresentations` representations and ≥ `minProblemForms` problem
  forms (e.g. both sharing and grouping — five near-identical sharing
  questions do not qualify).
- **Acquiring → fact acquired:** ≥ `factAcquiredAccuracy` over the last
  `factAcquiredWindow` eligible (unhinted) attempts, distributed across
  sessions, not massed.
- **Fluent:** ≥ `fluentAccuracy`; median active latency ≤
  `fluentMedianLatencyMs` and P90 ≤ `fluentP90LatencyMs` for familiar basic
  facts; no counting-based reconstruction pattern. **Latency is advisory
  only and is disabled as a gate whenever a profile's access-needs flags
  (motor, reading, attention, interface) are set** — equitable-adaptation
  binding. No latency criterion at all on quantity-foundation atoms.
- **Durable:** predicted recall ≥ `durableRecallAt21d` at a 21-day horizon
  plus unhinted successes after real gaps of ≥ 7 and ≥ 21 calendar days,
  including ≥ 1 symbolic retrieval and ≥ 1 contextual application.
- **Repair:** triggered by `repairTriggerConceptErrors` conceptual errors in
  the last `repairProbeWindow` probes, or the same misconception across 2
  sessions → roll back to nearest prerequisite / concrete representation.
  A simple retrieval lapse is NOT repair — it just tightens review.
Forgetting a previously Durable atom re-enters Acquiring and is framed as
normal refreshing, never loss of status.

### D6. Readiness signals — what the scheduler may introduce
The curriculum exposes these rules; the scheduler must obey them:
1. **Prerequisite gate.** An atom unlocks only when every `critical`
   prerequisite is ≥ ConceptSecure with predicted recall ≥
   `prereqRecallFloor`. Critical prerequisites of an atom in acquisition get
   a raised review target (`criticalPrereqReviewTarget`) handed to the
   scheduler as a per-atom override of its normal ~0.86 target.
2. **Review-load gate.** No new fact atoms while due review would consume >
   `reviewLoadCap` of the learning portion for `reviewLoadSessions`
   consecutive sessions.
3. **New-item limit.** ≤ `newFactItemsPerSession` new fact atoms per session
   (default 3; may rise to `newFactItemsPerSessionMax` for secure learners).
4. **Interleaving gate.** A new fact family practises coherently until
   accuracy ≥ `interleaveAccuracyGate`, then interleaves with prior
   families and varied question forms.
5. **Representation sampling.** ≥ 1 in 5 eligible encounters uses a
   non-default representation or context until Transfer evidence is secure.
6. **Frustration control.** After 2 difficult errors, insert 1–2
   high-probability successes — presented as ordinary chores, never as
   consolation.
7. **No false inflation.** Hinted, massed-repeat, or answer-revealed
   responses never advance a mastery state or open a gate.
8. **Item first, context second.** The scheduler selects the mathematical
   item, then a compatible animal/chore context — world availability must
   not distort the learning sequence.

### D7. Session selection mix and priority score
Curriculum hands the scheduler the target mix
`60% due retrieval / 25% current acquisition / 15% transfer-diagnostic-choice`
(tunable) and the candidate priority score:
```text
priority = 0.45·retrievalRisk + 0.25·prereqUrgency + 0.15·misconceptionRisk
         + 0.10·transferNeed + 0.05·learnerChoiceBonus
```
where retrievalRisk = 1 − predictedRecall, prereqUrgency = 1 if blocking
current progression else 0–0.7, misconceptionRisk = weighted recent
conceptual-error rate, transferNeed = 1 − normalised transfer evidence.

### D8. Scaffold levels and hint treatment (evidence quality)
Every relevant atom supports four scaffold levels:
`A` enacted/drag action → `B` completed visual, predict result → `C` symbolic
with optional representation button → `D` unscaffolded retrieval/application.
Symbolic notation appears **alongside** the manipulative as mastery grows
(concreteness fading), never symbol-first at first contact (manipulatives
binding). Fading is evidence-driven (varied accurate successes), never a
fixed demonstration count, and is **bidirectional**: a conceptual error
brings the scaffold back; an accidental tap or input slip does not.
Evidence-quality rule handed to the learner model/scheduler: orientation
hint = small reduction; structural cue = moderate; strategy cue = large;
partial completion = very large; **answer reveal = instructed exposure, not
a success** (and per spec §5.6, an input/motor error carries no memory
penalty at all).

### D9. Animal-unlock competence gates (milestones)
Milestones are registry data (`MilestoneDef`), per spec §14.3 + design doc
§7: an animal unlock requires **both** wallet savings (economy subsystem)
and a competence milestone. A milestone names a set of atom clusters and
requires: every named atom ≥ `minState` (default ConceptSecure), ≥
`milestoneUnhintedSpacedSuccesses` unhinted successes spread over ≥
`milestoneMinSessions` sessions, ≥ 1 transfer-context success, no
unresolved high-severity misconception, and confirmation after ≥
`milestoneConfirmDelayDays`. Animals are never one table's embodiment
(spec §14.2) — milestones reference broad clusters, e.g. the v1 stretch
duck unlock: `{bonds-to-20, tables-cluster-1, division-concepts}`. The
mechanism ships in v1 even though only the stretch animal consumes it; the
animal registry's `unlockRequirements` field references milestone IDs.

### D10. New-profile placement: probe through play, no age question
First game-days sample probe items across the graph — counting → bonds →
equal groups/sharing → cluster-1 facts → money — through ordinary chores
(the learner model does the inference; report order #1 "diagnostic quantity
profile" realised as stealth probes, never a test screen). The probe
frontier starts at the 7–9 anchor entry atoms with wide uncertainty and
walks down on structural errors, up on fluent successes. Exit condition per
foundation atom: same small quantity demonstrated across ≥ 3
representations. Previously-known atoms identified this way enter the
scheduler with diagnostic-estimated stability, not from zero.

### D11. Latency measurement contract
Active response latency runs from the complete prompt being available (and
required narration finished, unless skipped) to the first deliberate answer
action; record both `timeToFirstActionMs` and `timeToFinalSubmissionMs`
(separates knowing from interface struggle). Excluded: scene transitions,
animation, narration playback, app backgrounding, accessibility pauses,
correcting an obvious accidental input. Never compare latency across
interaction types (a drag task vs a single tap); normalise against the
child's own recent baseline per interaction type. Never visible. Ever.

### D12. Single curriculum profile in v1
England-aligned defaults only. `curriculumTags` keep the schema ready for
other profiles (Common Core, Singapore) later; no profile-switching UI or
data is built now (not in scope).

## Constants

All live in the central tuning registry, clearly separated from feel values.
**Every row below is a tunable hypothesis** — product-development starting
values requiring calibration against real retention data, not validated
norms.

| Constant | Initial value | Rationale |
|---|---|---|
| `prereqRecallFloor` | 0.85 | Min predicted recall of critical prereqs before an atom unlocks |
| `criticalPrereqReviewTarget` | 0.90 | Raised review target for prereqs of an atom in acquisition |
| `conceptIntroducedSuccesses` / `conceptIntroducedWindow` | 4 / 5 | Supported constructions to count an atom as introduced |
| `conceptSecureAccuracy` | 0.80 | Rolling accuracy for ConceptSecure |
| `conceptSecureWindow` | 12 | Rolling window (report: 10–15 attempts) |
| `minRepresentations` | 2 | Variety requirement for ConceptSecure |
| `minProblemForms` | 2 | e.g. sharing AND grouping, not one form repeated |
| `factAcquiredAccuracy` | 0.90 | Accuracy over eligible attempts for fact acquired |
| `factAcquiredWindow` | 20 | Latest eligible (unhinted, distributed) attempts |
| `fluentAccuracy` | 0.95 | Fluency accuracy bar |
| `fluentMedianLatencyMs` | 3500 | Report's 3–4 s familiar-fact target; advisory only |
| `fluentP90LatencyMs` | 6000 | MTC 6 s as external compatibility reference, not mastery |
| `durableRecallAt21d` | 0.90 | Predicted recall at 21-day horizon for Durable |
| `durableGapDays` | [7, 21] | Real-gap unhinted successes required for Durable |
| `transferSecureAccuracy` | 0.80 | Over ≥ `transferSecureInstances` unfamiliar instances |
| `transferSecureInstances` | 4 | Different representation or problem structure |
| `repairTriggerConceptErrors` / `repairProbeWindow` | 2 / 3 | Conceptual errors triggering rollback |
| `repairMisconceptionSessions` | 2 | Same misconception across N sessions → repair |
| `sessionMixDue` / `sessionMixAcquisition` / `sessionMixTransfer` | 0.60 / 0.25 / 0.15 | Scheduler selection mix |
| `reviewLoadCap` | 0.60 | Max share of learning portion consumed by due review |
| `reviewLoadSessions` | 3 | Consecutive sessions over cap before new content pauses |
| `newFactItemsPerSession` | 3 | Default new fact atoms per session |
| `newFactItemsPerSessionMax` | 6 | Ceiling for secure, older learners |
| `interleaveAccuracyGate` | 0.80 | Family accuracy before interleaving begins |
| `representationSamplingRate` | 0.20 | ≥ 1 in 5 encounters off-default until transfer secure |
| `frustrationErrorCount` / `frustrationSuccessInserts` | 2 / 2 | High-probability successes after hard errors |
| `priorityWeights` | 0.45/0.25/0.15/0.10/0.05 | retrievalRisk / prereqUrgency / misconceptionRisk / transferNeed / learnerChoice |
| `learnerChoiceBonusMax` | 0.05 | Cap on chosen-animal/chore boost |
| `milestoneUnhintedSpacedSuccesses` | 6 | Per-atom spaced successes for an unlock milestone |
| `milestoneMinSessions` | 3 | Sessions the successes must span |
| `milestoneConfirmDelayDays` | 2 | Confirmation delay before the gate opens |

## Data shapes & interfaces

```ts
type AtomKind = "concept" | "strategy" | "fact";
type MasteryState = "NotIntroduced" | "Introduced" | "ConceptSecure"
                  | "Acquiring" | "Fluent" | "Durable" | "Repair";
type ScaffoldLevel = "A" | "B" | "C" | "D";

interface AtomDef {                       // registry data, never code
  id: string;                             // e.g. "mult.fact.6x7"
  kind: AtomKind;
  domain: string;                         // "counting" | "bonds" | "addsub" | "mult" | "div" | "money"
  cluster?: string;                       // e.g. "tables-cluster-1"
  prerequisites: { atomId: string; critical: boolean }[];
  factFamilyId?: string;                  // links 6x7, 42/6, 42/7
  operands?: number[]; result?: number;   // fact atoms
  strategyIds?: string[];                 // derivation routes when recall fails
  representations: string[];              // supported representation ids
  problemForms: string[];                 // e.g. ["sharing","grouping","missing-factor"]
  scenarioTags: string[];                 // task-generator compatibility (spec §12)
  difficultyDefault: number;              // 0..1 prior
  curriculumTags: { englandYear?: number; ageBand?: [number, number] }; // metadata ONLY
}

interface MilestoneDef {
  id: string;
  atomClusterIds: string[];
  minState: MasteryState;                 // default "ConceptSecure"
  requireTransfer: boolean;
  // thresholds resolved from tuning registry, overridable per milestone
}

interface CurriculumGraph {
  getAtom(id: string): AtomDef;
  topologicalOrder(): string[];                        // throws if not a DAG
  getReadyAtoms(p: ProfileId): AtomDef[];              // all D6 gates applied
  isUnlocked(p: ProfileId, atomId: string): boolean;
  getProbeFrontier(p: ProfileId): AtomDef[];           // D10 placement probes
  rollbackTarget(atomId: string, errorType: string): AtomDef; // nearest relevant prereq
  clusterIntroductionOrder(domain: string): string[][]; // D4 ordering
  checkMilestone(p: ProfileId, milestoneId: string): MilestoneResult;
  scaffoldFor(atomState: PlayerAtomState): ScaffoldLevel;
  priorityScore(atomState: PlayerAtomState): number;   // D7 weights
}
```

Interfaces this subsystem imposes on others:
- **Evidence records** (learner model / measuring binding) must carry:
  `atomId`, `representation`, `problemStructure`, `scaffoldLevel`,
  `hintLevel`, `errorType`, `timeToFirstActionMs`,
  `timeToFinalSubmissionMs`, `sessionId`, spacing gap — otherwise the D5
  gates and D8 evidence-quality rules cannot be evaluated.
- **Scheduler** must call `getReadyAtoms` before introducing anything, honour
  the per-atom `criticalPrereqReviewTarget` override, and select item first,
  context second (D6.8).
- **Task generator** may only bind an atom to scenarios listed in its
  `scenarioTags`.
- **Animal registry** `unlockRequirements` references `MilestoneDef.id` plus
  a wallet price (economy).
- **Parent area** consumes `MasteryState` per domain for the plain-language
  summary (what's secure / what's growing; no scores or comparisons).

## Acceptance checks

Unit-testable unless noted:
1. Curriculum lives entirely in data files; grep shows no atom IDs
   hard-coded in engine modules; adding an atom touches no engine code.
2. `topologicalOrder()` succeeds (DAG); every v1 atom is reachable from the
   graph roots; all v1 domains of D3 are present and no out-of-scope domain
   (fractions/decimals/percentages/measurement) has content entries.
3. Cluster order test: default introduction sequence yields
   {10,5,2} → {4,8} → {3,6,9} → {7} → {11,12}, and each cluster's division
   atoms unlock with (not after) its multiplication atoms.
4. Gate test: an atom with an insecure critical prerequisite is never in
   `getReadyAtoms`, regardless of the profile's age metadata; a profile with
   secure prerequisites unlocks it regardless of a younger age — proving
   ages are not gates.
5. Evidence-quality test: sequences of hinted or answer-revealed successes
   never advance MasteryState; ConceptSecure is unreachable without ≥ 2
   representations and ≥ 2 problem forms even at 100% accuracy.
6. Repair test: 2 conceptual errors in 3 probes moves the atom to Repair and
   `rollbackTarget` returns a prerequisite with a concrete/visual scaffold;
   a retrieval lapse (concept intact) does not trigger Repair.
7. Readiness tests: review-load gate, new-item limit, interleave gate and
   frustration insertion all fire at their constant thresholds; changing the
   constants in the tuning registry changes behaviour with no code edit.
8. Latency test: with access-needs flags set, Fluent is reachable with any
   latency; no code path renders latency or a timer to the child (assert
   the evidence pipeline is the only consumer).
9. Milestone test: `checkMilestone` opens only when state, spaced-success,
   transfer, misconception and delay conditions all hold; the stretch duck
   unlock demands milestone AND wallet price.
10. Scheduler integration test: a full simulated session draws ~60/25/15 mix
    and never introduces an atom absent from `getReadyAtoms`.
11. README architecture overview points to where this binding lives in code
    (documentation requirement).

## Traps — must NOT do

- **No rigid age ladder.** Year/age labels never lock or unlock anything;
  no "fixed weeks per atom", no attempt-count promotion. The report's
  acquisition windows are exposure estimates, not timers.
- **Never postpone division** until multiplication tables are memorised;
  never imply division or subtraction is commutative.
- **No single mastery percentage or global level** — concept, memory,
  automaticity, transfer stay separate (spec §5.2); no permanent binary
  "mastered" flag; a returning forgotten fact is "refreshing", never
  demotion or loss.
- **Hinted success must not inflate mastery** — answer reveals are
  instructed exposure; massed same-session repeats are capped evidence
  (scheduler enforces the cap; this registry must not count them toward
  gates).
- **No hard speed criterion** on quantity-foundation atoms, and none at all
  where access needs affect motor/reading speed; the MTC 6-second window is
  a compatibility reference, not a definition of mastery. Latency is never
  visible (project non-negotiable).
- **Do not let the world drive the maths**: item first, context second —
  cosmetic availability of animals/chores must not distort the sequence.
- **Do not bind an animal to one times table** (goats ≠ ×2) — milestones
  reference broad clusters.
- **Scaffold fading is not one-way removal**: it returns after conceptual
  errors, but not after accidental taps; symbols never replace the
  manipulative at first contact.
- **No infantile remediation** for older children working on foundations —
  same farm contexts, larger quantities, efficient interactions.
- **Consequence language stays factual and repairable** ("Two bowls still
  need feed"), never blaming ("You made the goat ill"); no lasting harm,
  lost possessions, broken streaks or shame from any maths error.
- **No consolation framing** of the post-frustration easy items.
- **Ignore the report's §"Offline Android architecture"** (Godot, APKs,
  isometric 2.5D) — superseded by the web/Three.js/PWA platform decision;
  keep only its module-separation spirit (curriculum data, pure
  deterministic scheduler service, assets by stable ID).
