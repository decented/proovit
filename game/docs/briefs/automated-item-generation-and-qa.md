# Implementation brief: Task generator (automated item generation and QA)

**Basis:** the design research summarised in research/vision-and-roadmap.md section 2 (the underlying report is an internal document, not published here; "the report" below means that report). Where this brief and the report differ, this brief reflects what was built; the product design documents in research/animal-care-game/ (farm-park-game-design.md, platform-and-reach-strategy.md, game-specification.md) take precedence over the research.

**Governs:** the task generator. **Binding:** constrained template-based
generation with validity rules (credible quantities, scenario-consistent
contexts per spec §12) and automated QA checks on generated items before they
reach a child.

**Scope note.** The report was written for a Godot build with telemetry,
psychometric calibration, DIF monitoring and remote kill switches. This build
is local-first TypeScript with **no backend, no analytics, no remote anything**
(project non-negotiables). Everything below translates the report's
production model into that reality: the report's *deterministic* machinery
(templates, constraints, solver, validators, property tests, provenance) ships
in v1; its *empirical* machinery (child-response calibration, DIF, telemetry
monitoring) is out of scope, but evidence records carry enough provenance that
it could run later on pilot data (the measuring-durable-learning binding owns
that record shape).

## Decisions

1. **Generation method: parameterised, curriculum-linked templates with
   declarative constraints — nothing else.** Templates are expert-authored
   data in the maths-content registry: fixed fields, variable
   definitions with ranges, generation constraints, prompt patterns, solution
   model, error models. No free-form generation. **No LLM anywhere in the
   runtime or the content pipeline of this build** — the report permits LLMs
   only in a quarantined authoring environment with human approval, which an
   automated build cannot provide, so the option is closed.

2. **Two-stage QA: exhaustive build-time validation plus a cheap runtime
   validator.** (a) *Build time / CI:* property-based tests sweep each
   template's parameter space (boundary, adversarial, stratified-random
   samples per the report's sampling strategy) and must pass before content
   ships — this is where the expensive checks live. (b) *Runtime:* every
   generated instance passes a `RuntimeItemValidator` before display —
   solver/key agreement, uniqueness, constraint satisfaction, scenario
   consistency with the live world state. **No instance reaches a child
   without a passing validation result. No bypass path.**

3. **Runtime generation, deterministic from seed.** Instances are generated
   on demand (offline-safe, no server bank) from
   `(templateId, templateVersion, seed)`; regenerating with the same triple
   yields an identical instance and content hash. Each instance is an
   immutable value object with full provenance (template version, generator
   build, seed, variables, hash). Rationale: local-first rules out a served
   bank; determinism preserves the report's reproducibility requirement.

4. **Runtime rejection is recoverable, silently.** If the validator rejects
   an instance, regenerate with a fresh seed up to
   `maxRuntimeRegenAttempts`; if still failing, fall back to a curated
   known-good instance for that atom (every template ships at least
   `curatedFallbacksPerTemplate` pre-validated instances in content data).
   Rejections are logged to a local, developer-facing defect log (IndexedDB,
   never shown to the child, never transmitted). The child never sees an
   error state from generation.

5. **Independent reference solver.** The solver is a separate module from the
   generator; it recomputes the canonical answer from the canonical
   expression and must agree with the generator's key (the report's
   two-implementation agreement check, done as generator-vs-solver). The
   solver also enumerates the full accepted-answer set so multi-valid prompts
   are caught (e.g. "a number between 4 and 8" style defects are rejected at
   template-test time).

6. **Scenario validity rules (spec §12.1) are machine-checkable
   constraints**, encoded once in the constraint engine, not re-implemented
   per template: correct answer exists; sufficient information; quantities
   fit the objects; no implausible animal-care claims; reading level held to
   the controlled prompt-pattern vocabulary; solvable by the intended
   concept; unknown position rotates; no accidental count clues unless the
   representation is intentionally concrete.

7. **Credible quantities come from the animal/object registries, not from
   templates.** Each species and object definition declares plausibility
   ranges (e.g. goats on screen 2–8, scoops per goat 1–4, eggs per nest 0–6,
   coin denominations per currency). The constraint engine intersects the
   template's variable ranges with the registry ranges for whatever is
   actually in the scene. A task about the child's four goats must say four
   goats; the world-state filter (spec §12 step 3) is an input to
   generation, and a QA check asserts rendered object counts equal the
   task's stated quantities.

8. **Distractors only from named error models.** Most tasks are
   constructed-response (drag, count, numeric entry) and have no
   distractors. Where options are displayed (feed order at the vendor,
   settlement choices), every wrong option must be produced by a named error
   transformation (`no_regrouping`, `ones_slip`, `off_by_one`,
   `operation_confusion`, `partial_result_concatenation`, `count_by_wrong_
   group`…) drawn from the misconceptions-report taxonomy (shared registry
   with the feedback subsystem). Checks: distractor ≠ key under semantic
   equivalence (1/2 vs 2/4, 4 vs 4.0, unit conversions), options pairwise
   distinct, each transformation reproduces its stated rationale, option
   order never affects scoring. **Never random near-miss numbers.**

9. **Error-model matches are hypotheses, not diagnoses.** When a child's
   response matches an error model, the evidence record stores "consistent
   with error model X" with competing explanations left open (access
   difficulty, slip). This feeds the feedback ladder and learner model; it
   is never surfaced as a label.

10. **Difficulty is provisional, feature-based metadata.** Each instance
    carries a predicted difficulty derived from declared features (operand
    magnitude, regrouping, unknown position, representation, step count),
    flagged `provisional: true`. The scheduler may use it for ordering but
    must never treat template siblings as psychometrically identical (the
    report's strongest warning). No IRT/Rasch in v1; the GLMM/IRT ladder is
    future pilot work enabled by the evidence-record provenance.

11. **Variety and exposure control, simplified.** Track recent scenario
    usage per profile: same atom must vary context (animal, item, wording,
    layout, unknown position, representation, chore category — spec §12.2);
    cap consecutive same-context presentations and cap any template family's
    share of recent opportunities. Randomise among near-equivalent
    candidates. This replaces the report's full selection-score formula with
    penalty terms the scheduler applies (interface below).

12. **Human review is replaced, for now, by layered machine review.**
    The report's review panels are not available for this project.
    Substitutes: templates are small, reviewable data files in the repo
    (review-friendly by construction); CI property tests are the
    deterministic gate; automated adversarial review
    independently exercises the generator; and the playtest feedback
    cycle is where human eyes land. The report's authority
    stands: before any *public* release beyond this proof of concept,
    template families should get human maths/pedagogy/accessibility review.

13. **Accessibility metadata travels with the template.** Every template
    declares its interaction spec including at least one non-drag input
    route, and its non-maths demands (reading, motor, memory). A QA check
    fails any template that is drag-only or that lacks audio-prompt text.
    Enforcement of targets/contrast is the accessibility subsystem's job;
    supplying the metadata is this one's.

14. **Leakage checks at the level v1 can support.** Deterministic checks:
    answer-bearing information must not appear in prompt text, object
    labels, or option ordering (correct option position randomised per
    presentation); concrete representations that intentionally show the
    count are tagged `representation: concrete` so the scheduler/learner
    model treats them as supported, not fluent recall. Screenshot-diff
    leakage detection is out of scope for v1; manual screenshot review
    covers it.

15. **Localisation discipline from day one.** Prompt patterns, units,
    currency formatting and number conventions live in locale-aware content
    (en-GB only shipped, but the template schema separates locale variants
    from item logic so translation never mutates the maths). Currency-aware
    amount generation: decimal money for £/$/€ (settlement/shop totals to
    2 dp), integer sats.

## Constants

All live in the central tuning/config registry, clearly separated from feel
values. **Every row is a tunable hypothesis** unless marked structural.

| Constant | Initial value | Rationale |
|---|---|---|
| `maxRuntimeRegenAttempts` | 3 | Bounded retry before curated fallback; keeps task delivery instant. |
| `curatedFallbacksPerTemplate` | 2 | Guarantees a validated instance always exists per template. (structural minimum) |
| `propertyTestCasesPerTemplate` | 500 | CI sweep size per template per run; report recommends thousands overall — boundary + adversarial cases are additionally exhaustive. |
| `recentScenarioWindow` | 10 | How many recent presentations are remembered per profile for variety checks. |
| `maxSameContextStreak` | 2 | Same atom may not appear in the same scenario context more than twice running (spec §12.2). |
| `maxFamilyShareRecent` | 0.10 | No template family supplies more than 10% of recent opportunities for a construct (report's exposure alert, applied preventively) over `familyShareWindow`. |
| `familyShareWindow` | 50 | Rolling window (opportunities) for the family-share cap. |
| `unknownPositionMaxRepeat` | 2 | Rotate position of the unknown; never more than 2 consecutive tasks with the unknown in the same slot (spec §12.1). |
| `optionCount` | 3 | Displayed options where a task is choice-based: 1 key + 2 error-model distractors; small count suits ages 7–9 and SEN decluttering. |
| `numericDistractorMinGap` | 1 | Distractors must differ from key and each other by at least this after semantic normalisation. (structural) |
| `provisionalDifficultySE` | 1.0 | Wide uncertainty attached to all feature-predicted difficulties; scheduler must not over-trust them. |
| `defectLogMaxEntries` | 200 | Local ring buffer of runtime validator rejections for developers. |
| `settlementAmountMaxCore` | £20 total / day | Credible-magnitude cap for core-tier settlement arithmetic; keeps grouped totals inside taught number range. |
| `quantityRangesPerObject` | in content registry | Plausibility ranges (goats 2–8, scoops/goat 1–4, eggs/nest 0–6, etc.) live with species/object definitions, referenced — not duplicated — here. (structural pointer) |

## Data shapes & interfaces

TypeScript-ish; final names are the module owner's call. The learning core
is headless — none of these types import rendering code.

```ts
// Content registry (data, not code) ------------------------------------
interface TaskTemplate {
  templateId: string;            // stable, e.g. "feed_equal_amount_each"
  templateVersion: string;       // semver; bump on any change
  status: "live" | "quarantined";
  atomSelectors: AtomSelector[]; // which knowledge atoms it can serve
  scenarioTags: string[];        // "feeding" | "bedding" | "settlement" | ...
  representationModes: ("concrete" | "visual" | "symbolic")[];
  unknownSlots: ("total" | "amountEach" | "groupCount")[];
  variables: VariableDef[];      // name, integer/decimal, range, step
  constraints: ConstraintExpr[]; // declarative; evaluated by constraint engine
  promptPatterns: LocaleMap<PromptPattern>; // controlled language + audio text
  solution: SolutionModel;       // canonical expression builder
  distractorModels?: ErrorModelRef[]; // only for choice-based tasks
  interaction: InteractionSpec;  // must include a non-drag route
  nonMathDemands: { reading: 0|1|2; motor: 0|1|2; memory: 0|1|2 };
  provisionalDifficultyFeatures: DifficultyFeature[];
}

// Immutable generated instance -----------------------------------------
interface TaskInstance {
  instanceId: string;            // `${templateId}:${templateVersion}:${seed}`
  templateId: string;
  templateVersion: string;
  generatorBuild: string;
  seed: number;
  atomId: string;
  locale: string;
  variables: Record<string, number>;
  canonicalExpression: string;   // e.g. "4 * 3"
  canonicalAnswer: string;
  acceptedEquivalents: string[];
  distractors?: { value: string; errorModel: string }[];
  representation: "concrete" | "visual" | "symbolic";
  unknownSlot: string;
  scenarioBinding: ScenarioBinding; // which animals/objects on screen, counts
  predictedDifficulty: { value: number; se: number; provisional: true };
  contentHash: string;           // sha256 of the above
}

interface ValidationResult {
  ok: boolean;
  checks: { name: string; pass: boolean; detail?: string }[];
}

// API exposed to the scheduler / chore system ---------------------------
interface TaskGenerator {
  generate(req: TaskRequest): TaskInstance;      // throws only on registry corruption
  validate(inst: TaskInstance, world: WorldSnapshot): ValidationResult;
  candidates(req: TaskRequest): TemplateCandidate[]; // with exposure penalties applied
}

interface TaskRequest {
  profileId: string;
  atomId: string;
  supportLevel: "concrete" | "visual" | "symbolic"; // from learner model
  world: WorldSnapshot;          // live animals, objects, unlocked content
  recentHistory: RecentExposure; // for variety rules
  currency: CurrencyDef;         // for money tasks
}

// Contribution to evidence records (owned by measuring-durable-learning)
interface TaskProvenanceFields {
  instanceId: string; templateId: string; templateVersion: string;
  seed: number; contentHash: string; scenarioTag: string;
  representation: string; unknownSlot: string;
  matchedErrorModel?: { id: string; confidence: "possible" | "likely" };
}
```

**Interface requirements on other subsystems:**
- *Scheduler* passes `TaskRequest` (atom + support level + world snapshot) and
  must apply the exposure penalties returned by `candidates()`; it must not
  treat instances of one family as interchangeable in difficulty.
- *Minigames* receive a `TaskInstance` and return raw response + interaction
  events (task in → evidence out, per the common minigame interface); they
  never compute correctness — the solver's accepted set is the single truth.
- *Feedback subsystem* consumes `matchedErrorModel` via the shared error-model
  registry (IDs must be the same registry as the misconceptions brief).
- *World/renderer* must render exactly `scenarioBinding` counts; the runtime
  validator asserts agreement and the world exposes actual counts for it.
- *Evidence records* embed `TaskProvenanceFields` verbatim.

## Acceptance checks

Unit-testable, headless (the learning-core test requirements):

1. **Determinism:** same `(templateId, templateVersion, seed)` ⇒ identical
   instance and identical `contentHash`. Different template version ⇒
   different hash.
2. **Property suite over every shipped template** (report's property list):
   solver answer ∈ acceptedEquivalents; every distractor not semantically
   equivalent to any accepted answer; all displayed option pairs distinct;
   all quantities satisfy context/unit constraints and registry plausibility
   ranges; option order never changes the scored answer; every interaction
   spec has a non-drag route.
3. **Defect injection:** a deliberately broken template (stale key; two
   equivalent options; drag-only interaction; quantity outside species
   range) is rejected by `validate()` and never returned by `generate()`.
4. **Fallback path:** with the validator forced to reject, `generate()`
   returns a curated fallback within `maxRuntimeRegenAttempts` and logs the
   defect locally; no exception reaches the caller.
5. **Scenario consistency:** for a world snapshot with N goats, every
   generated feeding task states N goats, and `validate()` fails if the
   snapshot count differs from `scenarioBinding`.
6. **Variety:** over a simulated 20-task run on one atom, no context repeats
   more than `maxSameContextStreak` consecutively, the unknown slot rotates,
   and no family exceeds `maxFamilyShareRecent` of the window.
7. **Currency awareness:** money amounts are 2-dp decimals for £/$/€ and
   integers for sats; denominations come from the currency registry.
8. **No-bypass:** grep-level/architectural test that the only path from
   scheduler to minigame passes through `validate()` (e.g. the minigame
   interface accepts only a `ValidatedTaskInstance` branded type).
9. **Provenance in evidence:** an end-to-end headless play of one task
   yields an evidence record containing all `TaskProvenanceFields`.
10. **README binding pointer:** the README architecture overview names where
    the AIG+QA recommendations live in code (documentation requirement).

## Traps — things the build must NOT do

- **No LLM generation of child-facing content**, at build time or runtime.
  Report: not production-safe without deterministic checking and human
  approval; neither exists in this run.
- **Never assume template siblings have identical difficulty** — provisional
  difficulty is a distribution with wide uncertainty, not a label.
- **No random distractors.** Every wrong option needs a named error model;
  a wrong-but-uninformative option (the report's `103` for 34+28) is a
  defect.
- **Do not diagnose children from distractor choices** — record consistency
  with an error model, with competing explanations (access, slip) intact.
- **Do not use speed as a quality or mastery criterion** — latency is
  private, noisy, and scheduler-owned; the generator never branches on it.
- **Do not lower mathematical challenge when an access barrier is
  suspected** — vary language, input route, narration or representation
  first, preserving the construct.
- **Do not let visuals or audio leak the answer** when the assessed skill is
  producing it: no flashing empty cells in a "how many more" frame, no
  narration that counts the objects in a counting task, no correct option
  always in the same position or under the biggest group.
- **Never translate strings independently of item logic** — quantities,
  units, currency and conventions belong to a locale variant of the item.
- **Do not treat every remainder the same way** (spec §13.5) — remainder
  handling is contextual and template-declared.
- **No telemetry, no external transmission, no identity** — the report's
  monitoring service is replaced by a local defect log; item behaviour data
  stays on-device in the evidence store.
- **No bypass path around the release/validation gate**, ever — including
  "temporary" debug paths.
- **Do not ship a template without its curated fallbacks and property tests**
  — an untested template is quarantined by default (`status`), and the
  generator ignores quarantined templates.
