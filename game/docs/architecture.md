# Proovit architecture

The same learning engine powers Little Acres, five illustrated worlds and Everyday maths.
The shared interfaces live in `src/core/types.ts`, `src/core/ports.ts` and
`src/ui/minigames/contract.ts`. See `src/tuning/index.ts` for the tuning registry
and `docs/style-guide.md` for presentation. When these documents and the briefs
in `docs/briefs/` differ, consult the product designs in
`../../research/animal-care-game/`, starting with `farm-park-game-design.md`.
The decisions are recorded in `docs/decisions.md`.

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
  worlds/        Illustrated scenes, tools and world-specific state transitions.
                 contract.ts describes a mission, its controls and its effect.
  ui/            DOM layer: HUD, minigames (contract.ts), settlement, shop,
                 wholesaler, care board, pause, day-complete. Semantic HTML,
                 IconLabel everywhere, keyboard operable.
  app/           Shell & wiring: main.ts, lobby, parent area, settings,
                 persistence (IndexedDB SaveStore/EvidenceStore), audio
                 (WebAudio cues + TTS AudioPrompt), PWA (sw registration,
                 install, fullscreen), game orchestrator (connects everything).
```

The headless core receives registries and services through interfaces. The content registry supplies data and translation keys. Farm rendering lives in `world/` and the other five destinations live in `worlds/`. Shell modules under `app/` own storage, lifecycle and navigation.

## Entry and world choice

The default route shows the keeper picker. A recognised `?world=` link opens the matching welcome sign and prepares the selected scene. The map and the five illustrated destinations do not require WebGL. The 3D renderer and sculpted models load on demand for the farm and appearance previews. A failed graphics context leaves the keeper and other destinations usable.

Each [world](../src/worlds/contract.ts) supplies a postcard, overview, missions, a workbench and optional saved consequences. [The host](../src/app/adventures/index.ts) provides controls, accessible prompts, retries, help, lifecycle and navigation. The scrapbook reads saved visits and rechecks linked examples.

`?practice=everyday` loads the [adult desk](../src/app/everyday/). The desk has six topics and fictional figures. Currency arithmetic uses integer pence. Its generated documents use the same learning interfaces and a separate topic registry.

## Data flow of one learning interaction

```
SessionDirector.currentOffers → child picks chore (world: walk + contextual button)
  → Scheduler.nextTaskIntent(plan, day, match) → TaskIntent
  → TaskGenerator.generate({intent, scaffold, world, rng}) → ValidatedTaskInstance
  → diegetic seam (world: pick up bucket, walk to pen) → minigame overlay mounts
  → child acts; model classifies interaction errors; hints via FeedbackPlanner
  → onCommit(ActivityResult)
  → DiagnosisEngine.diagnose → FeedbackPlanner.plan (tier from LearnerModel.masteryTier)
  → evidence/assemble → ONE EvidenceRecord
  → Scheduler.applyOutcome(itemState, record) + LearnerModel.processEvidence(record)
  → SaveStore.commitOutcome(record, item, snapshots) in one transaction
  → world shows the outcome (goats eat; caption `12 ÷ 3 = 4` per fading rules)
  → SessionDirector.onActivityResolved
```

The plan checks which items the day can offer. The optional `match` filter
leaves a slot for a later job if this chore cannot present it. The shop and
stall can also take a matching review for the actual purchase or sale.
Unavailable items retain their evidence and place in prerequisite decisions.

The requested fact is checked against the delivered operands, operation and
missing quantity, including on resume. The activity reports both its first
committed value and its final value. A repair can finish the job and earn
partial credit. `core/evidence/independence.ts` defines the stricter first-try
test shared by the learner, scheduler and grown-up reports. At the shop and
pond, `core/economy/purchaseTask.ts` binds the question to the actual price
and tender before sending it through the same validator.

[Common arithmetic](../src/core/generator/constructs.ts) fixes the operation, variables, unknown and division meaning before the world supplies objects. [Question binding](../src/app/adventures/questions.ts) checks what a location can actually show. [Farm authoring](../src/core/generator/farmAdapter.ts) retains existing template identities. Each save holds a seed, semantic pieces, first response, drafts and help. Resume rebuilds the question from these values.

[Assessment](../src/app/assess.ts) prepares one new learner state and item update. The caller publishes both only after the write succeeds. [Transfer checks](../src/core/evidence/transfer.ts) rejoin a new task to the original independent example by keeper, sequence, cue, family, calculation and action. A matching number or changed picture is insufficient. Immediate repeats stay low-weight. Restoring an old question cannot increase its original review gap.

The learning-day number follows dates with a completed or declined turn across all child worlds. Time away creates no extra practice days. The farm retains its own day, wallet, care and visitors. A focused group turn can be parked once per date across worlds. If the assignment expires, the pieces remain available as personal work.

## The game-day loop (fixed order, motivation brief D1)

`morning` (chores from care board, each = one scheduler task) → `gatesOpen`
(visitors potter; optional tasks; moments counted) → `settlement` (value box:
scaffolded totalling at counting/grouped/stretch tier) → `spendSave` (shop +
wholesaler) → `dayComplete` (stop and next-day equally weighted). Quitting
anywhere saves a `ResumePoint` silently.

## Persistence (IndexedDB, versioned)

The IndexedDB database remains `little-acres`, version 2. Record types carry their own version.

| Store | Key | Content |
|---|---|---|
| `profiles` | profileId | `Profile` (displayName lives ONLY here) |
| `worlds` | profileId | `WorldSave` + embedded previous-good recovery copy |
| `learners` | profileId | `LearnerState` |
| `items` | [profileId, cueItemId] | `ItemState` |
| `evidence` | [profileId, seq] | `EvidenceRecord`, append-only |
| `meta` | key | Device settings, `practiceGroup` register, per-keeper `journey.<id>`, `everyday:desk`, defect log |
| `ttsCache` | cache key | Optional speech cache on this device |

The store retains the previous valid envelope for recovery. [Outcome commits](../src/app/persistence/saveStore.ts) append one evidence row, an optional review item, learner state and any accompanying farm, journey or desk checkpoint together. Per-keeper edits are queued. The household register uses a revision check and one transaction for membership and new profiles. Its original single-group record remains readable. Deleting a keeper clears that keeper’s settings and group links. The reserved `local-everyday-v1` has no keeper profile. Clearing adult practice leaves all keepers intact.

[Encrypted backup](../src/app/backup/snapshot.ts) reads an explicit set of one keeper’s rows in a single transaction. The file reader checks record shapes, versions, IDs and evidence sequence. Preview and the dated report have no write path. Restore allocates a fresh ID and uses add-only writes in a single transaction. A duplicate key aborts the entire copy. Household preferences, PIN, group membership, AI configuration, shared desk and voice cache are excluded.

The browser requests persistent storage after three farm days. The first tab owns writes through `navigator.locks` or the BroadcastChannel fallback. Later tabs receive a read-only notice.

## PWA

- `public/manifest.webmanifest` — name, icons (generated SVG→PNG), both orientations and standalone display.
- `sw.js` controls the game directory, including a nested installation
  such as `/proovit/play/` (decisions.md A-7).
  `scripts/build-sw-manifest.mjs` injects the dist file list after build.
  It also puts the same build identifier in the loaded page so a device
  check can identify the version actually in use offline.
  Each installation has its own cache per build. During installation,
  pages and other stable filenames are fetched fresh. Hashed assets can
  use the browser cache. The new worker waits until the last game tab
  closes, then retires earlier caches belonging to this installation.
  An adult can ask the active worker to check every expected URL against
  the cache for the loaded build. Only the build and a completion flag
  come back through a local message channel. This reads no keeper data.
- Fullscreen: explicit toggle; `fullscreenchange` listener shows the quiet
  "return to fullscreen" chip (shell).

[Portable packaging](../scripts/stage-offline.mjs) verifies the stamped manifest, adds the site and emits an allow-listed loopback launcher. Its stable address keeps saves available after a folder move on the same computer and browser. The launcher serves only the files verified at startup. The website and game use relative URLs for installation below a host subdirectory.

## The farm and its sculpted models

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
The scene has fixed bounds. The keeper and Pip follow waypoints with
obstacle avoidance. Visitors follow the gate approaches and can take
connected shortcuts over paths drawn by the player.

Walking uses a third-person camera configured by `feel.camera`. Pinch or
scroll to zoom. Tap the ground or use WASD to move. Projecting the target's
world position anchors its contextual button in the DOM.

**Layout** pauses the walk and frames the same scene from above.
`world/farmView.ts` fits the orthographic camera to the space between
the controls. The map projects pointer and keyboard positions onto the
ground. `ui/overlays/farmEdits.ts` applies each change to a private
history. The preview and the saved farm use the same footprint and gate
access checks in `world/layout.ts`. New positions and paths rebuild the
scene while retaining the renderer and visitor progress. Returning to
the walk restores the keeper to clear ground.

The automatic graphics probe accumulates foreground play time. Pauses,
static overlays and hidden tabs break the interval. Movement uses a capped
step. If an adult has enabled a single visit check, the world also reports
the raw interval, current tier and scene to `app/deviceCheck.ts`. It keeps
up to six aggregate rows in the tab, outside saves and evidence. Returning
to the lobby ends the sample. Reloading or clearing discards the figures.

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
guard + string lint, evidence assembly/round-trip. The DOM audit in
`tests/home-fact-audit.test.ts` sends each selectable fact through every
starter card and compares the question, submitted answer and adult record.
`scripts/playtest.mjs` uses Playwright against a local preview of the
packaged site, including its service worker and printable pages.

## What mechanism code must NOT decide

Tone, wording, pacing values, palette changes, art direction, transitions,
sound character — anything "feel" — is decided in the feel and voice pass, not in
mechanism code. If unsure whether a decision is function or feel, implement the mechanism, take values from
`tuning.feel`, and leave a `// TODO(feel):` comment rather than guessing.
Player-facing text goes through the catalogue in `src/content/strings/en-GB/`.
