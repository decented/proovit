# Little Acres — a Proovit game

Run a small farm park. Care for the goats, rabbits and chickens; open the
gates; watch visitors potter; total the value box; spend or save what they
leave. **Free, open source (MIT), offline-first, no accounts, no ads, no
analytics — ever.**

Underneath the farm is an invisible adaptive maths engine for children aged
roughly 7–9 (stretching down and up): every chore, settlement and purchase
embeds a task chosen by a spaced-retrieval scheduler and a Bayesian learner
model. Nothing on the surface says maths practice. It's a farm, and the farm
needs you.

**Why this exists and what comes next:** `../research/vision-and-roadmap.md` —
the vision, the decisions of principle, the phase gates, and the live gap
register. Little Acres is Phase 0 of six worlds; the exit criteria for
starting the second one are in §6.

## Run it

```bash
npm ci
npm run dev        # development server
npm test           # headless learning-core unit tests (vitest)
npm run test:play  # isolated Chromium playthroughs of the packaged offline game
npm run build      # static bundle in dist/ (PWA: manifest + service worker)
npm run preview    # serve the built bundle
```

The browser checks use local Chrome. Set `CHROME_PATH` to use another Chromium executable. Each run starts its own loopback server and disposable farms. To run the same checks on Firefox, install its test browser with `npx playwright-core install firefox` and pass `--firefox` to `scripts/playtest.mjs` after building. Pass `--slow-touch` on Chromium to repeat the touch journey at 3× CPU throttling. Add `--stall` to finish the farm morning, open the gate and verify two successive visitor collections.

The build output in `dist/` is a fully static, hostable bundle — no
server-side component. Serve it from any static host; it installs as a PWA
and plays fully offline after first load.

## Architecture

See `docs/architecture.md` (layer rules, data flow, save format) and
`docs/style-guide.md` (visual language and voice — a living document all
future content must follow). The decision log, with the reasoning behind
each choice, is in `docs/decisions.md`.

```
src/tuning/    Every tunable constant: learning hypotheses + feel values
src/core/      Headless learning core & game logic (no DOM, no Three.js,
               deterministic — this is what the unit tests prove)
src/content/   Data-driven registries: atoms, task templates, misconception
               rules, animals, shop, wholesaler, currencies, strings
src/world/     Three.js farm world (renders state, owns none)
src/ui/        DOM overlays: HUD, thirteen activity types, settlement, shop, ...
src/app/       Shell, persistence (IndexedDB), audio, accessibility, PWA
```

### Where each research binding lives

Each area of design research governs a subsystem, and its implementation
brief is in `docs/briefs/`. (The long-form reports behind the briefs are not
published; see `../research/vision-and-roadmap.md` section 2.)

| Research area | Code |
|---|---|
| Adaptive retrieval & fact retention | `src/core/scheduler/` — response-time-aware exponential stability model; reviews at ~0.86 predicted recall; accuracy-dominant updates. Constants: `tuning.learning.scheduler`. |
| Adaptive learner discovery (lightweight hybrid) | `src/core/learner/` — weighted Bayesian evidence accumulators; no age input, no single level; access difficulties as competing explanations. |
| Adaptive learner discovery (full hybrid) | Roadmap only — deliberately **no** MIRT/BKT code exists. Its doors: `LearnerModel`/`Scheduler` interfaces in `src/core/ports.ts`, the rich `EvidenceRecord` in `src/core/types.ts`. |
| Developmental progression | `src/content/atoms.ts` (dependency graph, cluster order) + `src/core/curriculum/` (gates, readiness, milestones). |
| Digital manipulatives & transfer | `src/ui/minigames/` (the manipulatives, equation bridge, concreteness fading) + `src/core/curriculum/stageEngine.ts`. |
| Misconceptions & corrective feedback | `src/core/feedback/` (diagnosis engine, hint ladder, tier routing) + `src/content/misconceptions.ts`. |
| Motivation & session structure | `src/core/session/` (game-day director, EthicsGuard, string lint) + `tuning.learning.session`. |
| Accessibility & equitable adaptation | `src/app/accessibility/` (floor services) + equity rules inside scheduler/learner (latency never punishes; access never lowers the maths ceiling). |
| Automated item generation & QA | `src/core/generator/` (constraints, independent solver, no-bypass validator) + `src/content/templates.ts`. |
| Measuring durable learning & transfer | `src/core/evidence/` + the `EvidenceRecord` shape (delayed-recall and context-shift markers; local only). |

## How to extend it

These are data changes — no engine code.

### 1. Add an animal

1. Add an `AnimalDef` to `src/content/animals.ts` (species, habitat, care
   rates, plausibility ranges, moods, `modelId`, `unlockRequirements`).
2. Add a procedural model builder under `src/world/models/` registered under
   that `modelId` (copy `duck` as the worked example), plus a sound patch id
   in `src/app/audio/cues.ts`.
3. Add its strings (name, chore lines) to the string catalogue.
The shipped **duck** (pond expansion plot) is exactly this recipe — see the
`duck` entries end to end.

### 2. Add a maths domain

1. Add atoms to `src/content/atoms.ts` (ids, prerequisites, representations,
   problem forms, scenario tags). The scheduler, learner model and curriculum
   gates pick them up automatically.
2. Add task templates to `src/content/templates.ts` whose `atomSelectors`
   match the new ids, with constraints, prompts and curated fallbacks.
3. Run `npm test` — the generator property suite sweeps new templates.

### 2b. Add a produce line

`src/content/animals.ts` already carries `care.producesEggs` and
`eggsPerNestRange`; `src/core/economy/produce.ts` turns those into a basket
sized by animal trust, and `produceTask.ts` builds the sale's multiplication
from the real basket and the day's price board. A new laying species needs
only its registry entry.

Milk and wool use `batchFor`, `packOne` and `sellBatch`. Each recipe in
`feel.produce` sets the species, habitat, units per animal, interval in farm
days and unit price in pence. The keeper can pack a batch once that pen is
cared for. A partly packed or unsold batch stays in the save. All three
products use the same price calculation and validated sale task.

### 2c. Plan a new home

`src/world/layout.ts` maps the species in a save to their actual homes.
Give each new species compatible meadows and a default. The selection map,
fences, visitor routes and keeper movement all read the resulting plan.
Only the chosen meadow identifiers are stored. A planned home appears
when the animal arrives. See `tests/farm-growth.test.ts` for layout and
overnight cleanup checks.

### 3. Add a shop item

Add a `ShopItemDef` to `src/content/shop.ts` (price in minor units,
category, `visitorAppeal`, world slot for decorations) and, for decorations,
a small model builder registered under its id. Strings in
`src/content/strings/en-GB/economy.ts`.

### 4. Add a minigame

Implement the `MinigameModule` contract (`src/ui/minigames/contract.ts`):
a pure headless model (unit-tested) + a DOM view, register it in the
minigame registry, and reference it from task templates. The scheduler and
feedback ladder work unchanged — task in → evidence out.

## Responding to playtest feedback

The first thorough playtest happens with real people on real devices.
Feedback lands in three layers (cheapest first):

| Likely feedback | Where the fix lives |
|---|---|
| "Text is too small" / "hard to read" | Setting: text size, Easier reading (Settings) |
| "Too much motion" / "makes me dizzy" | Setting: Reduced motion |
| "Can't hear the instructions" | Setting: speech volume; hold any label to hear it |
| "Dragging is fiddly on the tablet" | Setting: tap-to-place; `tuning.learning.manipulatives.motorSnapRadiusPx` |
| "Wrong control mode on my device" | Setting: Control Mode (Auto / Touch / Keyboard & Mouse) |
| "The camera is too close / too far" | `tuning.feel.camera.minDistance/maxDistance/startDistance` |
| "Zoom is too twitchy" | `tuning.feel.camera.wheelZoomSpeed/pinchZoomSpeed/zoomSmoothing` |
| "The keeper walks too slowly" | `tuning.feel.movement.walkSpeed` |
| "The goats move too slowly" | `tuning.feel.animation.*`, `tuning.feel.visitors.walkSpeed` |
| "The day drags in the middle" | `tuning.feel.dayPhases.*`, `tuning.learning.session.choresPerDay`, `mathsDecisionsPerDay*` |
| "Too few / too many visitors" | `tuning.feel.visitors.countByReputation` |
| "Payments feel stingy / random" | `tuning.feel.payments.*` (deterministic — see economy docs) |
| "Too many / too few visitors pay nothing" | `tuning.feel.payments.firstVisitShare`, `returnVisitShare`, `minGiversPerDay` |
| "The eggs are worth too much / too little" | `tuning.feel.produce.eggPricesMinor`, `basketCapacity` |
| "The colours are too loud" | `tuning.feel.palette` + `tuning.feel.lighting` (design tokens) |
| "Sounds are annoying" | Settings: volumes/mute; `tuning.feel.sound.*` |
| "Hints come too fast / too slow" | `tuning.learning.feedback.hintOfferInactivityMs` |
| "Tasks are too hard / too easy" | `tuning.learning.scheduler.targetRecall`, `tuning.learning.curriculum.*` (these are the tunable hypotheses) |
| "It nags me to come back" | It must never — that's a bug against `EthicsGuard`; file it |
| "That minigame is fiddly" / redesign requests | Code, localised: the minigame's model+view under `src/ui/minigames/` |
| Laggy on a specific device | `tuning.feel.quality.*` tiers; then `src/world/` budgets |
| "The value-for-value talk is too long / too soon" | `src/ui/overlays/gateWelcome.ts` (paced lines) + `gates.welcome.*` strings |

Learning-core constants are hypotheses awaiting calibration — they live in
`src/tuning/index.ts` under `learning.*`, clearly separated from feel
values, and every evidence record carries the `modelVersion` so records stay
interpretable across tuning changes.

## Privacy & principles (non-negotiable)

Local-first: all data stays on this device (IndexedDB). No sign-in, no Proovit
backend, no telemetry, no ads. **The one optional exception** is the
bring-your-own-key AI extras, which are off until a grown-up adds their own
key in the grown-ups' area (behind the PIN), and then only when they switch an
extra on:

- **Better voice** sends the game's own lines, as they would be read aloud
  (which can include a name that was chosen for an animal), to the provider
  the grown-up chose, to be spoken in a more natural voice.
- **Spoken hints** sends the hint text and the child's mastery tier (one word:
  how well they are doing on that skill) to the provider the grown-up chose,
  to be reworded before it is read aloud.

Both go straight from the device to that provider with the grown-up's own key,
which is stored only on the device. Nothing goes to Proovit. The code lives in
`src/app/ai/`; the consent wording is in
`src/content/strings/en-GB/ai.ts`, and the public explanation is on the site's
safety page. Two further features, a typed "ask Pip" question
(`guideChat.ts`) and push-to-talk (`pushToTalk.ts`), are built and tested but
not connected to any screen, and the settings screen offers no switch for
them, so they cannot send anything today (decision B-9). The transport
allowlist (`transport.ts`) permits ten providers' addresses, while the
settings screen offers two (OpenAI and Groq); the others are inherited from
the transport this was ported from and are not reachable from the UI.

**Spoken labels** use the browser's speech feature (`src/app/audio/prompt.ts`),
which prefers a voice installed on the device. If there is none, the browser may
use its maker's online voice service, which then receives the words being read.
Turning off "Read things out loud" in Settings avoids this.

**Value-for-value:** the game is free and stays free. A household sets what
it is worth in the grown-ups' area, it builds up as the farm is played, and
nothing is ever taken automatically. The payment rails are placeholders that
say so on their face; there is no real-money code path, no in-app purchase,
and zero is always a real answer. No visible timers, ever: latency is
measured privately for the learner model only. Errors are safe: consequences
are tiered by per-skill mastery, always recoverable in-session, and no animal
ever suffers for a maths mistake. Nothing decays while the child is away.

## Licence

Code is MIT (`LICENSE` in this folder and at the repository root). Art,
images and writing are CC BY 4.0 (`../LICENSE-CONTENT`). See the repository
root README for the full map.

## Status

A proof of concept, built and unit-tested, awaiting the direct-feedback cycle
with real children on real hardware. The roadmap's gap register
(`../research/vision-and-roadmap.md`, section 7) lists what only real devices
and real playtests can close. Contributions are welcome; see
`../CONTRIBUTING.md`.
