# The construct layer (G-1) — design history

**Implemented on 18 December 2026.** The generator now has separate [relations](../../game/src/core/generator/relations.ts), [farm adapter](../../game/src/core/generator/farmAdapter.ts) and [mission binding](../../game/src/core/generator/constructs.ts). Original template ids and question hashes survive. See N-96 in [the decision log](../../game/docs/decisions.md).

The following is the original 6 August survey of `2a13646`. Its estimates, sequencing proposal and references describe that historical snapshot. The [current roadmap](../vision-and-roadmap.md#6-the-roadmap) supersedes its scheduling advice.

**What this is:** everything a future implementer needs to start the G-1 work
("task content generates from world-independent templates") without repeating
roughly a day of code archaeology: the complete farm-coupling map, the
factoring of all 95 templates into ~11 mathematical constructs, the seams
where the cut falls, the governing decisions and briefs the design must
respect, and the approach analysis — including the rule for choosing between
approaches, which depends on a playtest outcome that had not happened when
this was written.

---

## 1. Why this is shelved

The strongest rule in abstraction design: do not build the abstraction until
the concrete thing it abstracts is stable. When this was written, the single
biggest open question in the project was G-5 — whether the farm formula works
with a real child at all. A playtest is likely to mutate exactly what the
construct layer would sit under: which minigames survive, how prompts are
worded, which quantities feel right, possibly whole task families. Every such
mutation made through two layers instead of one is double work.

Sharper still: **the playtest outcome decides which approach is right.**

- If the playtest forces a big content rework, the big-bang approach becomes
  nearly free — the templates are being rewritten anyway, so rewrite them as
  constructs.
- If the content survives contact with children largely intact, the
  factor-and-seam approach (§7, approach B) is the safe choice: keep every
  template id stable and introduce the layer underneath.

Choosing between them before the playtest is choosing blind. This is what the
gap register's original "scope it as the first task of Phase 1, not a
retrofit" was encoding, and it was right.

**Trigger to un-shelve:** the Phase 0 playtest gates ("children voluntarily
re-enter", "the maths feels like part of the game") are closed, or close
enough that the content is judged stable. Then read §7, look at how much
content the playtest changed, and pick the approach accordingly.

---

## 2. What is already world-agnostic (do not touch)

The maths core needs no G-1 work at all:

- **Expression engine** — `src/core/generator/expression.ts`: parser/evaluator
  serving constraints, solution models and the reference solver from one
  grammar.
- **Reference solver** — `src/core/generator/solver.ts`: `solve()`,
  `enumerateAccepted()`, `semanticallyEqual()`, `errorModelCandidates()`
  (`off_by_one`, `ones_slip`, `operation_confusion`, `count_by_wrong_group`,
  `no_regrouping`, `partial_result_concatenation`).
- **Constraint engine mechanics** — `constraints.ts`: `splitConstraints`
  (assignments vs checks), range/step handling, `checkBinding`,
  `sampleVariables` with its derivation chain. Only the `$`-binding block and
  two magic variable names are farm-specific (§3c).
- **Fact-operand pinning** — `pinOperandRanges` (constraints.ts) and
  `parseFactOperands` (authoring.ts): pure atom-id arithmetic.
- **Validator scaffolding** — `template-live`, `solver-agreement`,
  `distractors`, `non-drag-route`, `answer-leakage`, `currency-aware`,
  `completeness` checks are all world-neutral. Only `scenario-consistency`
  and the species lookup are not.
- **Determinism/variety machinery** — ranking penalties, seed choice,
  contentHash, the provenance triple `(templateId, templateVersion, seed)`.
  The only farm hook is `contextKey = familyId:speciesId`.
- **Ports and scheduler interface** — `TaskIntent`, `TaskGenerator`,
  `SessionPlan`, `ValidationResult`, the `ValidatedTaskInstance` brand.
  `TaskRequest` is neutral except its `world` and `scenarioTag` fields.
- **Currency** — `CurrencyDef` with injected `format`; GBP and SATS both
  exercised in tests. **This is the existing proof the adapter pattern works:**
  money is already a swappable registry with an engine-side convention
  (`denom*` variables sample from the active currency's denominations).

Also load-bearing evidence: the runtime task builders
`src/core/economy/settlementTask.ts` and `produceTask.ts` construct
`AuthoredTemplate`s from live world state and pass `animals: []` — the engine
already runs species-free. They are hand-written adapters in all but name.

---

## 3. The farm-coupling map

### 3a. Fields on `AuthoredTemplate` (src/core/generator/authoring.ts)

| Field | Read at |
|---|---|
| `speciesPool` | generator.ts:205 (candidate filter), :296–309 (`eligibleSpecies`) |
| `itemKind` | generator.ts:399 (`template.itemKind ?? species.care.feedItemKind`), constraints.ts:182–192 |
| `fallbackSpecies` | generator.ts:359 (curated-fallback species lookup) |
| `moneySlots` | generator.ts:426–430 (currency formatting), validator.ts:306–317 |
| `countVisible` | generator.ts:536, constraints.ts:187, validator.ts:275, ui shared/view-common.ts:41 |
| `familyId` | generator.ts:232–238, 271, 535, 571 |
| `operandBinding` | constraints.ts:134–157 — world-agnostic (pure fact-atom pinning) |

### 3b. Fields on the frozen `TaskTemplate` (src/core/types.ts)

- `scenarioTags` (types.ts:403) — read by generator.ts:227
  (`SCENARIO_MISMATCH_PENALTY`, a *soft* penalty per decision I-2) and by the
  app at `src/app/game.ts:316` (`choreMinigames`) and `:341`
  (`choreOwnsTemplate`). Vocabulary is the farm chore set
  (`'feeding' | 'water' | 'mucking-out' | 'egg-collection'` = `ChoreId`).
- `intrinsicIntegrationNote` (types.ts:414) — **never read at runtime.**
  Authoring prose; free to move wholesale into an adapter.
- `difficultyFeatures` (types.ts:415) — also never read at runtime.
- `promptPatterns` (types.ts:409) — keys are farm-named string-catalogue ids
  (`tasks.feeding.share.each`, `tasks.tensFrame.eggBox.missing`). Read at
  generator.ts:417, 488, validator.ts:206–211, 279–289.

### 3c. Hard-coded farm semantics inside the engine (the worst offenders)

These are not data; they would have to become adapter hooks:

1. **`buildConstraintContext` species block** — constraints.ts:74–100. Binds
   16 `$`-variables straight off `AnimalDef.care`/`.plausibility`:
   `$speciesCount`, `$onScreenMin/Max`, `$quantityPerAnimalMin/Max`,
   `$feedPerAnimalMin/Max`, `$troughCapacity`, `$eggsPerNestMin/Max`,
   `$herdFeedMin/Max`, `$nestYieldMax`, `$herdBagsPerDay`,
   `$beddingPerAnimalMin/Max`, `$herdBeddingMax`, `$unitsPerBag`. Only
   `$settlementCapMinor` and `$denomMin/$denomMax` are world-neutral.
2. **Magic variable names** — constraints.ts:106–115: a variable literally
   named `animalCount` is intersected with `onScreenCountRange`;
   `amountEach`/`perAnimal` with `quantityPerAnimalRange`.
3. **`denom*` prefix convention** — constraints.ts:278–281, 322–326 (this one
   is fine — it keys off the currency registry, not the farm).
4. **Habitat filter** — generator.ts:307–308
   (`a.habitat === world.locationId`), with the "reopen to the whole farm"
   recovery at :107–113 (decision N-9).
5. **`deriveOnScreenCounts`** — constraints.ts:173–194: keys counts by
   `species.speciesId` and `itemKind`; special-cases `itemKind === 'coin'`.
6. **`scenarioConsistencyFailures`** — constraints.ts:363–392: written
   entirely in species counts vs `world.animals`.
7. **Prompt-slot minting** — generator.ts:409–425: hard-codes slot names
   `animals`/`animal`/`items`/`item`, key shapes
   `animal.species.<id>[.plural]` / `tasks.item.<kind>[.plural]`, and the
   English pluralisation regex `/\{(\w+)\}\s*\{items\}/`.
8. **`ScenarioBinding` assembly** — generator.ts:435–450; the shape itself is
   farm-named (types.ts:421–435: `animalSpecies`, `animalNames`,
   `animalCount`, `itemKind`, `locationId`).
9. **`GeneratorRegistries`** — authoring.ts:129–140: injection points *named*
   generically but *typed* to the farm (`AnimalDef` carries
   `care.feedItemKind`, `feedPerAnimalRange`, `troughCapacity`,
   `producesEggs`, `eggsPerNestRange`, `beddingPerAnimalRange`).
10. **`WorldSnapshot`** — src/core/ports.ts:118–124:
    `{ animals, unlockedSpecies, supplies, currencyCode, locationId }` —
    three of five fields are farm nouns. Built at src/app/game.ts:1201–1209.
11. **Curriculum-level leak** — `AtomDef.scenarioTags` (types.ts:103),
    populated throughout `src/content/atoms.ts` and pinned to a farm
    vocabulary by `tests/curriculum.test.ts:150–165`
    (`feeding|water|mucking|eggs|settlement|wholesaler|shop`). Note the
    drift: atoms say `mucking`/`eggs`, templates say
    `mucking-out`/`egg-collection`.
12. **UI-layer farm vocabulary** — `src/ui/minigames/shared/view-common.ts:19–31`
    hard-codes `KNOWN_PIECES` (scoop, water-scoop, jug, carrot-piece,
    grain-handful, egg, straw-bundle, bedding-bale, dropping) and
    `KNOWN_ANIMALS` (goat, rabbit, chicken, duck), with `'goat'` fallbacks at
    :83–86. Also `shared/task-config.ts:39` (`animalCount` alias chain,
    pinned by `tests/task-config-bindings.test.ts` per decision P-1).

### 3d. Downstream consumers of `scenarioBinding`/`contextFamily`

- **Evidence** — `src/core/evidence/assemble.ts:187–191` (contextTags from
  `contextFamily` + `animalSpecies` + `itemKind`), :220 (`contextFamily`),
  :229–232 (`scenarioTag: animalSpecies ?? itemKind ?? contextFamily`). The
  evidence schema records farm nouns.
- **Learner model** — `learnerModel.ts:387–388`: `recentContextFamilies`
  ring per atom.
- **Stage engine** — `stageEngine.ts:56, 183`: counts distinct
  `contextFamily` values as variation "variants". The *number* of context
  families is load-bearing for progression.
- **Views** — nine files read `scenarioBinding.itemKind`/`animalSpecies`/
  `animalNames` (balance-scale.ts:283, sharing-room.ts:104/135,
  stepping-stones.ts:154 — `itemKind === 'stone'` selects the pond skin —
  tens-frame.ts:178, egg-room.ts:104, fact-triangle.ts:166,
  crate-packing.ts:110, plus shared/view-common.ts:55–95 and
  shared/task-config.ts:39).
- **App** — game.ts:1076 (`contextFamily` into a trial snapshot).

### 3e. Embedded runtime task generation (outside the registry)

Both build an `AuthoredTemplate` at runtime and pass it through the ordinary
generator + validator (no bypass — the brand is still minted only in
`validate()`): `settlementTask.ts` (`settlement-takings`,
`settlement-compare`) and `produceTask.ts` (`stall-eggs`). Farm coupling is
thin: a scenario tag, an `itemKind`, prompt keys. There is no
`wholesalerTask.ts`; wholesaler tasks are the three registry templates
selected via the `purpose → minigameId` map (generator.ts:192–197).

---

## 4. The construct factoring: 95 templates ≈ 11 constructs

95 live templates (48 base in `src/content/templates.ts` + 47 in
`templates-ext/`), plus 3 runtime-built. Farm-field density: `speciesPool` on
46, `fallbackSpecies` 39, `itemKind` 42 base + all ext, `countVisible` 5,
`moneySlots` 9.

| # | Construct | Canonical solution | Count | Representative templates |
|---|---|---|---|---|
| A | Equal sharing (partitive) | `amountEach = total/n` | 4 | feed-share-equal, muck-share-bedding, water-share-scoops, egg-share-nests |
| B | Equal groups / quotition | `groupCount = total/groupSize` | 15 | group-making ×4, basket-planner ×4, muck-clear-trips, stepping-jumps ×4, wholesale-jugs, wholesale-days-left |
| C | Rate / repeated addition | `total = count × per` | 11 | feed/water/muck/egg `-order`, wholesale-rate-days, stepping-land ×4, money-tray-total, settle-count-coins |
| D | Array / commutative product (3-way unknown) | `total = rows × cols`, … | 12 | array-builder ×4, fact-triangle mult ×4 / div ×4 |
| E | Number bond to a capacity (missing addend) | `missing = capacity − have` | 16 | fill-to-capacity ×8, tens-frame ×4, balance-makeEqual ×4 |
| F | Addition of two parts | `total = a + b` | 4 | water-add-buckets, muck-add-stalls, feed-add-more, egg-add-nests |
| G | Take-away | `left = start − taken` | 5 | feed-eaten-left, water-drunk-left, muck-bales-left, egg-take-away, muck-clear-left |
| H | Comparison / difference | `a − b` | 9 | settle-compare, balance-compare ×4, tray-tens-compare ×4 |
| I | Count a visible set | `total = total` (`countVisible`) | 5 | water-count-scoops, muck-count-bales, count-eggs, count-carrot-pieces, muck-clear-count |
| J | Place value / unitising in tens | `total = trays×10 + loose` | 8 | tray-tens-pack ×4, tray-tens-teens ×4 |
| K | Money: make / change / unit swap | `price/denomA`, `paid − price`, … | 6 | money-make-price, money-change-back, money-swap-units, settle-grouped, purchase-pay-coins, purchase-check-change |

An ~8.6× skin multiplier. Aggressive factoring lands at 5–6: part-part-whole
(E,F,G,H), equal-groups/array (B,C,D), equal-sharing (A), counting (I),
unitising (J), money-exchange (K). K is the one family whose maths genuinely
depends on a registry (denominations) rather than a world — and it is already
adapter-shaped via `CurrencyDef`.

The skin-family tests already assert *skin symmetry* (identical template
count and `representationModes` across the four chores —
`minigame-tray-tens.test.ts:205–232`, `minigame-stepping-stones.test.ts:195–210`,
`minigame-balance-scale.test.ts:230–245`). A construct/adapter split makes
that invariant structural instead of tested.

---

## 5. The seams — where the cut falls

- **Seam 0 (exists; do not reuse directly):** `TaskTemplate` (frozen
  contract) vs `AuthoredTemplate` (extension). That is a contract-freeze
  seam, not a construct/world seam — the extension holds both neutral fields
  (`solution`, `familyId`, `baseDifficultyBand`, `operandBinding`) and farm
  fields.
- **Seam 1 — Construct** = `{ variables, world-neutral constraints, solution,
  unknownSlots, distractorModels, representationModes, interactionDemand,
  demands, atomSelectors, baseDifficultyBand, operandBinding,
  divisionSemantics, curatedFallbacks }`. All already expressed in neutral
  algebra; `atomSelectors`/`operandBinding` bind to the curriculum, not the
  world.
- **Seam 2 — Adapter/binding** = `{ scenarioTags, promptPatterns, itemKind,
  speciesPool, fallbackSpecies, moneySlots, countVisible,
  intrinsicIntegrationNote, familyId }`. **`familyId` belongs to the world**,
  not the construct — the stage engine wants *contextual* variety, so the
  family must stay world-scoped (see §6, the transfer trap).
- **Seam 3 — `buildConstraintContext` → injected `ContextVarProvider`.**
  constraints.ts splits cleanly at line ~105: the `$`-binding block goes to
  the world adapter; range intersection stays in the engine once the two
  magic names become adapter-declared aliases.
- **Seam 4 — `ScenarioBinding` becomes opaque/neutral:**
  `{ subjectId?, subjectNames?, subjectCount?, itemKind?, locationId?,
  onScreenCounts }`. `onScreenCounts` (a `Record<string, number>`) is already
  world-agnostic and is the right advisory contract for renderers. The rename
  touches evidence assembly and nine view files, and needs a save-rehydration
  shim (task resume persists `TaskInstance`s).
- **Seam 5 — `WorldSnapshot` →** `{ actors: {kindId, name}[], unlockedKinds,
  supplies, currencyCode, locationId }`. `speciesCountInWorld` and
  `scenarioConsistencyFailures` then generalise unchanged.
- **Seam 6 — prompt-slot minting** moves behind an adapter method
  (`slotsFor(construct, binding, vars) → Record<string, string|number>`): the
  `{items}` agreement regex and the `animal.species.*` key shapes are
  English-plus-farm. Grammar stays in the string catalogue per decision I-3.
- **Seam 7 — `src/app/game.ts:310–341`** (chore→minigame derivation from
  template tags) is the one world-code consumer of `scenarioTags`; a
  per-world adapter should own that mapping — but note decision S-1 requires
  it stay *derived from the templates*, never hand-listed.

---

## 6. Governing constraints the design must respect

**The transfer trap (sharpest constraint of all).** The same briefs that
demand world-portable content forbid counting a re-skin as transfer:
`digital-manipulatives-and-transfer.md` D9 — "a skin swap alone is recorded
as `surface-variant`, never as transfer evidence (unit-tested)"; and
`measuring-durable-learning-and-transfer.md` D8's `contextNovelty` markers
(`practised`/`new-values`/`new-surface`/`new-representation`/`new-structure`)
key off surface identity. In code, `contextFamily = template.familyId`
(generator.ts:535) feeds stage-engine variant counting, the learner model's
`recentContextFamilies`, and evidence contextTags. **A construct layer that
makes `familyId` world-neutral collapses farm and Starbase variants into one
family and silently destroys `new-surface` detection.** Construct identity
(`constructId`) must be a *separate, new* axis on task coding — it is exactly
the "cross-world task equivalence metadata" the Starbase phase requires —
while `contextFamily` stays world-scoped. Related: the AIG brief's
`maxFamilyShareRecent` cap is already worded per *construct* ("No template
family supplies more than 10% of recent opportunities for a construct").

**Decision-log entries (game/docs/decisions.md):**

- **A-8** — id conventions: kebab-case registry ids; don't re-namespace atoms.
- **A-1** — one `EvidenceRecord`; no parallel record, no fork.
- **A-11** — money constructs stay currency-parameterised, never unit-free.
- **I-2** — `scenarioTags` is a *soft* selection penalty; a construct layer
  must not turn it into a hard filter.
- **S-1** — chore gate derived from live templates carrying the chore's tag;
  keep the derivation (three tests in `tests/chore-scenario.test.ts`,
  including a >75% retention floor and the chore-parity rule).
- **N-9** — chore fiction is about the pen the child stands in
  (`world.locationId` habitat constraint, whole-farm recovery).
- **N-16** — a place, not a worksheet: `chrome: true` everywhere; no generic
  bordered card, no second commit button.
- **N-17** — grounding: registry claims are pinned (`$herd*`, `$nest*`,
  `$bedding*`, `$trough*`); the equipment rule (bowls/bins/barrels/barrows/
  baskets/crates come in whatever size the fact needs). The tension to hold:
  the construct stays free of world scale, while the binding is constrained
  by whichever world's registry it lands in. Pinned by
  `tests/grounding.test.ts` property sweeps — those are farm-adapter tests
  and must migrate to the adapter's own suite, not the construct's.
- **N-10** — the debrief states the relationship the child's hands built,
  same direction, never leading with an unstated quantity
  (`equation-bridge.ts`); and the precedent that *words follow rendered
  props*, not the construct ("if a chore gets its own container art later,
  the noun changes with it, not before").
- **I-3** — plural agreement is resolved from the raw prompt pattern at
  generation time; grammar lives in the catalogue, not in code.
- **P-1** — setup helpers are driven from the template catalogue
  (`tests/task-config-bindings.test.ts`); renamed/indirected variables must
  keep that test green.
- **N-12/N-13/N-14/N-15** — decline evidence, settlement mastery gates,
  session-plan-drawn money moments, stretch probes: all key off atom ids and
  intent purpose, so they survive a construct split only if the construct
  keeps carrying atom ids and intent.

**AIG brief (automated-item-generation-and-qa.md):** D1 no LLM anywhere; D2
no instance reaches a child without `validate()` (branded-type no-bypass,
acceptance check 8); D3 deterministic from seed — `instanceId =
${templateId}:${templateVersion}:${seed}` must stay reproducible through any
indirection; D4 curated fallbacks or quarantine; D5 independent reference
solver; D6/D7 scenario validity machine-checked once, credible quantities
from registries not templates; D10 difficulty is provisional metadata —
template siblings are never psychometrically identical; D13 accessibility
metadata travels with the template (≥1 non-drag route); D15 locale variants
separate from item logic. The brief's own `TaskTemplate` shape already
separates the abstract item from `scenarioBinding` — the leakage is in
`promptPatterns`, `scenarioTags`, `intrinsicIntegrationNote`, and the
farm-named field names, not in the constraint/solution machinery.

**Style guide:** a construct-level prompt string ("distribute 18 among 6")
can never be shown to a child — concrete nouns only, no school-test register.
The construct owns *structure*; every player-facing word stays in a per-world
string catalogue keyed `area.moment.slug`. A second world's tone is its own
(vision §5.1: "a world's tone follows its audience").

**Architecture layer rules:** constructs are DATA → `src/content/`; core
imports content only via injected registries; `core` never imports
world/ui/app; adding an entry never touches engine code.

**Representation ladder wrinkle:** the ladder's first rung is *farm-named*
(`animal-manipulative`) in `Representation` — a G-1 design has to face that
enum (likely `subject-manipulative` with a persisted-value alias).

---

## 7. Approach analysis

**A. Big-bang** — delete the 95 farm templates; regenerate all task content
from constructs × a farm binding table. Cleanest end state; churns template
ids/versions, curated fallbacks, saved task-resume state and evidence
continuity at once. Right choice **only if** the playtest forces a big
content rework anyway.

**B. Factor-and-seam** — keep the frozen contract and every template id
stable; land in stages, each committed green: (1) construct registry +
template factoring with a load-time composer emitting byte-identical
`TaskTemplate`s (golden test on `(templateId, seed) → contentHash`); (2) the
`WorldAdapter` engine seam (context vars, magic names, habitat, prompt
minting, on-screen counts, scenario consistency, chore mapping) with
`FarmAdapter` reproducing today's behaviour verbatim; (3) neutral shapes
(`ScenarioBinding`/`WorldSnapshot` renames with save-rehydration shim; view
vocabulary becomes adapter data; atom scenario-tag affinity moves to the
farm); (4) proof — a second-world *fixture* adapter in tests generating
valid, solver-agreeing tasks from the same constructs (closes the exit
criterion honestly without promising Starbase); (5) docs (gap register,
decision log, architecture.md). Right choice if the content survives the
playtest largely intact.

**C. Metadata-only** — tag templates with `constructId` and document the
mapping. Rejected: the engine still hard-codes `$feedPerAnimalMin`, farm
prompt-key shapes and species filters, so "world-independent" would be a
label, not a fact.

**Known risks (either A or B):** save/evidence compatibility across renames
(shim + test); generator determinism (golden-hash before touching anything);
the three runtime-built templates migrate to the same construct+binding
split; S-1's chore-gate derivation keeps working; `tests/curriculum.test.ts`'s
farm-tag vocabulary lock becomes world-parameterised.

---

## 8. Relationship to the roadmap

The six-world roadmap's shared-architecture list requires items 1 ("mathematical
task schema — construct, parameters, representation and success state") and 2
("world adapter layer") **before expansion begins** — not before the farm's
playtest. Starbase's own deliverables (cross-world equivalence metadata,
transfer probes, shared authoring pipeline) sit on top of this seam; the
`constructId` axis in §6 is the foundation of that metadata. The vision
document's gap register row G-1 records the scheduling decision; this file
records the design.
