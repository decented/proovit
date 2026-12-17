# Architecture — Proovit Farm Park ("Little Acres")

The scaffold document. Every contributor is bound by this, by
`src/core/types.ts`, `src/core/ports.ts`, `src/ui/minigames/contract.ts`,
`src/tuning/index.ts`, and by `docs/style-guide.md`. Where these documents and the implementation briefs in `docs/briefs/` differ, the
product design documents in
`../../research/animal-care-game/` (farm-park-game-design.md first) win; reconciliations are in `docs/decisions.md`.

## Layers

```
src/
  tuning/        The tuning registry: learning constants + feel values. No imports.
  core/          HEADLESS learning core + game logic. Imports: tuning only.
                 No DOM, no Three.js, no IndexedDB, no Math.random, no Date.now
                 (Clock/Rng injected). Deterministic; unit-tested via vitest.
    types.ts     Shared contract types (this is the single source of shapes).
    ports.ts     Subsystem interfaces (Scheduler, LearnerModel, ...).
    rng.ts       Seeded deterministic RNG + stable hash. clock.ts: Clock impls.
    scheduler/   Stability model, session planning, mastery states.
    learner/     Beta accumulators, access model, tiers, parent summary.
    curriculum/  CurriculumGraph over content data. StageEngine (fading).
    generator/   Constraint engine, solver, validator, generator, fallbacks.
    feedback/    DiagnosisEngine, FeedbackPlanner, hint ladder logic.
    economy/     Wallet, payments (pure/seeded), settlement builder, consequences.
    session/     SessionDirector (game-day state machine), EthicsGuard, string lint.
    evidence/    EvidenceRecord assembly from ActivityResult + TaskIntent + states.
  content/       DATA ONLY (typed TS data modules): atoms, templates, misconception
                 rules, animals, shop, wholesaler, currencies, milestones, strings.
                 Adding an entry never touches engine code.
  world/         Three.js layer. Renders state, owns no learning state.
                 Sculpted models, camera dolly, tap-to-walk input,
                 animals/visitors/keeper behaviour views, contextual button anchor.
  ui/            DOM layer: HUD, minigames (contract.ts), settlement, shop,
                 wholesaler, care board, pause, day-complete. Semantic HTML,
                 IconLabel everywhere, keyboard operable.
  app/           Shell & wiring: main.ts, lobby, parent area, settings,
                 persistence (IndexedDB SaveStore/EvidenceStore), audio
                 (WebAudio cues + TTS AudioPrompt), PWA (sw registration,
                 install, fullscreen), game orchestrator (connects everything).
```

Import rules (enforced by review + a grep check):
`tuning ← core ← content? — no:` content imports **types** from core; core
imports **data** from content only via injected registries (constructor
arguments), so core stays testable with fixture data. `world`, `ui`, `app`
import core/content freely. **Nothing imports app except main.ts.** `core`
never imports world/ui/app.

## Data flow of one learning interaction

```
SessionDirector.currentOffers → child picks chore (world: walk + contextual button)
  → Scheduler.nextTaskIntent(plan) → TaskIntent
  → TaskGenerator.generate({intent, scaffold, world, rng}) → ValidatedTaskInstance
  → diegetic seam (world: pick up bucket, walk to pen) → minigame overlay mounts
  → child acts; model classifies interaction errors; hints via FeedbackPlanner
  → onCommit(ActivityResult)
  → DiagnosisEngine.diagnose → FeedbackPlanner.plan (tier from LearnerModel.masteryTier)
  → evidence/assemble → ONE EvidenceRecord
  → Scheduler.applyOutcome(itemState, record) → SaveStore.commitOutcome (atomic)
  → LearnerModel.processEvidence(record) → saveLearner
  → world shows the outcome (goats eat; caption `12 ÷ 3 = 4` per fading rules)
  → SessionDirector.onActivityResolved
```

## The game-day loop (fixed order, motivation brief D1)

`morning` (chores from care board, each = one scheduler task) → `gatesOpen`
(visitors potter; optional tasks; moments counted) → `settlement` (value box:
scaffolded totalling at counting/grouped/stretch tier) → `spendSave` (shop +
wholesaler) → `dayComplete` (stop and next-day equally weighted). Quitting
anywhere saves a `ResumePoint` silently.

## Persistence (IndexedDB, versioned)

Database `little-acres` (IDB version = save schema version):

| Store | Key | Content |
|---|---|---|
| `profiles` | profileId | `Profile` (displayName lives ONLY here) |
| `worlds` | profileId | `WorldSave` + embedded previous-good recovery copy |
| `learners` | profileId | `LearnerState` |
| `items` | [profileId, cueItemId] | `ItemState` |
| `evidence` | [profileId, seq] | `EvidenceRecord`, append-only |
| `meta` | key | settings-wide values, schema versions, defect log ring |

Writes: world/learner saves are write-then-swap with the previous valid copy
retained; `commitOutcome` appends the evidence record and puts the item state
in **one transaction**. Persistent storage is requested gently once a profile
has ≥ 3 game-days (never a wall). Multi-tab: `navigator.locks` (or a
BroadcastChannel fallback) makes the first tab authoritative; later tabs get
a friendly read-only notice.

## PWA

- `public/manifest.webmanifest` — name, icons (generated SVG→PNG), landscape
  preference, standalone display.
- `sw.js` at root scope — hand-rolled precache (decisions.md A-7):
  `scripts/build-sw-manifest.mjs` injects the dist file list after build.
  Cache-first for precached assets, no runtime network dependency; new SW
  activates on next launch (never mid-session), keeping saves safe.
- Fullscreen: explicit toggle; `fullscreenchange` listener shows the quiet
  "return to fullscreen" chip (shell).

## The world (sculpted models)

Models are sculpted by the Python scripts in `art/`, built with Blender, and
saved as data in `world/sculpt/data/` (N-44; `art/ART.md` is the guide).
Playing, building and testing the game never needs Blender. `world/sculpt/`
unpacks the data at once and synchronously, so builders stay plain functions
that work offline and in headless tests. Geometry is cached and shared: never
dispose of it or edit it in place. `disposeSculpts` clears it with the world.

Builders in `world/models/` keep one function per thing and return its moving
parts. Still things are merged into one mesh, so a whole pen fence is one draw
call; grass and flowers are instanced. Animals and people are skinned meshes,
moved by `AnimalMotion` (`sculpt/motion.ts`) and `personMotion.ts`: calm cycles
that cross-fade, and hold still poses under reducedMotion. Ground is flat and
painted from the layout (`models/groundPaint.ts`); feet rest at `FEET_Y`.

Every model has a full and a light version. `applyFarmTier` in `world/index.ts`
is the one place Full and Simple graphics differ in the farm: model detail, sun
shadows and the amount of grass. On Full, people and animals further than
`feel.quality.fullDetailWithinM` from the camera use their light versions.
Bounded scene, no physics engine; movement is nav-free point-to-point with
obstacle-circle avoidance.

Camera: third-person dolly arc per `feel.camera` (pinch / two-finger scroll /
wheel). Input: pointer-events-based ground tap-to-walk + WASD; Control Mode
auto/touch/kbm; contextual interaction button is DOM, anchored by projecting
the target's world position.

## Research-binding → code map (README must reproduce this)

| Report | Lives in |
|---|---|
| Adaptive retrieval | `src/core/scheduler/` + `tuning.learning.scheduler` |
| Learner discovery (lightweight) | `src/core/learner/` + `tuning.learning.learner` |
| Learner discovery (full hybrid) | interfaces in `src/core/ports.ts`, record shape in `types.ts` (roadmap only — no MIRT/BKT code exists) |
| Developmental progression | `src/content/atoms.ts` + `src/core/curriculum/` |
| Digital manipulatives | `src/ui/minigames/` + `src/core/curriculum/stageEngine.ts` + `tuning.learning.manipulatives` |
| Misconceptions & feedback | `src/core/feedback/` + `src/content/misconceptions.ts` |
| Motivation & session | `src/core/session/` + `tuning.learning.session` |
| Accessibility & equity | `src/app/accessibility/` + equity rules inside scheduler/learner + `tuning.learning.accessibility` |
| Item generation & QA | `src/core/generator/` + `src/content/templates.ts` |
| Measuring durable learning | `src/core/evidence/` + `EvidenceRecord` in `types.ts` |

## Testing

`tests/` (vitest, node environment — the core must run headless):
scheduler, learner, curriculum/stage engine, generator (property sweeps),
feedback/diagnosis, economy/wallet/settlement, session director + ethics
guard + string lint, evidence assembly/round-trip. Browser verification
uses Playwright MCP against `vite preview`.

## What mechanism code must NOT decide

Tone, wording, pacing values, palette changes, art direction, transitions,
sound character — anything "feel" — is decided in the feel and voice pass, not in
mechanism code. If unsure whether a decision is function or feel, implement the mechanism, take values from
`tuning.feel`, and leave a `// TODO(feel):` comment rather than guessing.
All player-facing text goes through `src/content/strings/en-GB.ts` keys —
never literals in components — so the voice review happens in one file.
