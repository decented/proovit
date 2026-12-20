# Proovit

**Little Acres** is a 3D farm for children around 7–9. Look after Bramble and Marigold, finish a short visit after one job or open the gate, collect orders and count the value box. The optional picnic gives children halves and quarters to share. **Today’s jobs → Market garden** opens a [companion planting project](../research/animal-care-game/farm-park-game-design.md#a-companion-planted-market-garden). Pack groups of four beans or tie flowers in pairs and decide where the surplus goes. After any delivery, **Village lunch** lets you set a table for two, four or six guests.

**Choose a world** opens Little Acres. Six upcoming worlds have non-interactive cards. Only the local workshop (`npm run dev:worlds`) opens Starbase, Dragon Academy, Railway Island, Dinosaur Expedition, Monster Hotel and Robot Factory. All six are playable before the first farm day. The [25 projects](src/worlds/) have their own pieces, settings and consequences. One keeper carries a shared history of practice, help and review. The [scrapbook](src/app/adventures/scrapbook.ts) shows places visited and ideas used in more than one world.

**Everyday maths** uses fictional bills and payslips for adults. Open it at `?practice=everyday`. The browser has one shared adult practice space, with its own storage and clear button. The release supports `?world=little-acres`. Bookmarks for unfinished worlds go to the keeper screen.

The [roadmap](../research/vision-and-roadmap.md) separates the local software checks from open questions about learning, voluntary return and physical devices. The [verification record](docs/roadmap-verification.md) explains how to reproduce the checks.

## Robot Factory

Run `npm run dev:worlds`, select a keeper and open **Choose a world → Robot Factory**. The same keeper carries their maths history into three parts jobs. Free building, programming and sharing are unscored. The first course takes three forward steps, a right turn and two more forward steps. Fit the wheels before running. Choose **Use on my farm** to send the last tested design. See the [local guide](../site/guide/index.html#local-coop) for the optional group shelf.

## Run it

```bash
npm ci
npm run dev        # development server
npm test           # core, content, UI and headless farm tests (Vitest)
npm run test:pace  # progression and variety across 16 simulated histories per learner type
npm run test:play  # offline Chromium farm playthroughs
npm run test:worlds # map, round trip, 25 projects, school, adult desk and keeper files
npm run test:boards # play through the 25 projects with their onscreen objects
npm run test:release # packaged site, old bookmarks, scrapbook and farm entry
npm run test:factory # local workshop, water trips, siblings and shared robot
npm run site:art   # refresh the website after changing a world’s landscape
npm run build:site # game at play/ and website in dist-site/
node scripts/playtest-garden.mjs --lunch # change the guest list, resume offline and serve once
node scripts/playtest-garden.mjs --lunch --large # 150% text and reading aids including a 320px phone
node scripts/playtest-garden.mjs --compare # compare, restore and swap two planting plans
node scripts/playtest-garden.mjs --split # share pairs and assign odd items across two homes
node scripts/playtest-garden.mjs --story # trace crops from patches to a neighbour offline
node scripts/playtest-garden.mjs --change # check pretend coins, offline return and wallet
node scripts/playtest-garden.mjs --paper # follow both garden sheets offline and count the pieces
node scripts/playtest-garden.mjs --orders # compare family, bakery and café requests
node scripts/playtest-garden.mjs --seeds # seed saving and the cottage garden
node scripts/playtest-garden.mjs --market # tie bouquets, resume offline and share vegetables
node scripts/playtest-garden.mjs --border # pen to flower pots, rain, offline return and picnic
node scripts/playtest-garden.mjs # after build:site, check two harvests and offline return
npm run build:usb  # also create dist-usb/ with START.txt and start.mjs
npm run build:release # package the static site, offline launcher and A4/Letter guides
npm run build      # static bundle in dist/ (PWA: manifest + service worker)
npm run preview    # serve the built bundle
```

To check progression on a wider sample, run the same 120-day simulation on
two separate sets of 64 seeds per learner model. Both use the usual limits.

```bash
SIM_SEEDS=64 npx vitest run tests/progression-sim.test.ts
SIM_SEEDS=64 SIM_SEED_OFFSET=64 npx vitest run tests/progression-sim.test.ts
```

The browser checks use local Chrome. Set `CHROME_PATH` to use another Chromium executable. Each run starts its own loopback server and disposable farms. The [browser settings](scripts/playtest-browser.mjs) mute the tests without changing the keeper’s sound preferences. After `npm run build:site`, run any of these from `game/`.

```bash
npm run test:worlds -- --gpu
npm run test:boards --
npm run test:boards -- --phone
npm run test:worlds -- --map-only --large
npm run test:boards -- --phone --large --no-3d
node scripts/playtest-offline.mjs  # after npm run build:usb
node scripts/playtest-hosted.mjs   # after npm run build:usb, or pass the extracted site folder
node scripts/playtest.mjs --stall --slow-touch
node scripts/playtest.mjs --gpu --hybrid --stall --update
node scripts/playtest-layout.mjs
npx playwright-core install firefox
node scripts/playtest-layout.mjs --firefox
npm run test:worlds -- --firefox
node scripts/playtest.mjs --firefox --stall --update
```

`--stall` finishes the morning offline, checks two collections, inspects the
adult's frame timings and verifies the wallet after settlement and reload.
Chromium uses software rendering by default. `--gpu` lets Chrome choose
acceleration. `--hybrid` exercises pinch, keyboard, wheel and touch in the
same visit and checks that a blocked graphics context allows an offline
retry with the same keeper and draft. `--slow-touch` runs the phone-sized
visit at 3× CPU throttling.
`--update` simulates a deployment on a server that caches the launch page
for an hour. It checks that the current tab keeps its build and the same
keeper, jobs and wallet reopen offline on the new build.
Firefox needs WebGL. On Linux without a display, try `xvfb-run -a` before
each Firefox command.

The boards test uses the actual controls without typing an answer. It checks each project, a saved move, undo, independent credit and a repaired attempt. The worlds test can run one section with `--links-only`, `--map-only`, `--farm-only`, `--school-only`, `--practice-only` or `--backup-only`. Add `--large` to the map or boards check for a 320px screen with 150% text, easier reading and stronger colours. The portable test starts the actual loopback launcher in a temporary folder. It tests a cold browser restart without the server and a moved copy with the same profile.

For all three ZIPs, `npm run build:release` uses Chrome to print the guides and Python 3 to check the staged files, create the archives and write `SHA256SUMS`. Find them under `dist/proovit-<build>/` at the repository root. Only the computer building the ZIPs needs these tools. See [offline setup](docs/offline-start.txt) for the portable copy.

Open **Grown-ups → Sections → Activity sheets** for [Market day at the kitchen table](../site/home-education/market-day/index.html) and [Two more for lunch](../site/home-education/village-lunch/index.html). Both work offline after installation. The guides ZIP includes one-page PDFs in A4 and Letter.

For the [physical device check](../site/schools/field-notes/index.html#device),
open **Grown-ups → Check this device**. **Check offline files** asks the
browser whether it has every file for the loaded build. It works without
a connection. Choose **Check the next visit** to measure movement. Play, save
and return to Grown-ups to copy the build and scene figures **before**
reloading. This optional check lasts one visit and keeps only running
totals in memory. Use the same browser profile for the offline relaunch.
Separate sheets cover voluntary return, off-screen learning and group use.

The build output in `dist/` is a fully static, hostable bundle — no
server-side component. Use HTTPS or localhost for installation and offline
play. The 3D farm needs WebGL 2. Keep site data in the same browser profile
to retain progress between visits. An encrypted `.proovit` file backs up one keeper. Its separate code is needed to read or restore it. The household PIN, AI configuration, school register, household money preferences and Everyday maths are excluded. Restoring creates a new keeper with a new local ID.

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
src/worlds/    Five illustrated destinations and their shared contract
src/ui/        DOM overlays: HUD, fifteen farm activity types, settlement, shop, ...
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
`homeSites` holds meadow choices, including reservations. A planned home
appears when the animal arrives. See `tests/farm-growth.test.ts` for growth
and overnight cleanup checks.

### 2d. Arrange the farm

Open **Layout** on the first morning, or choose **Farm menu → Arrange the
farm**. Pick a pen or item, then choose a destination on the overhead map.
You can also drag a picture or move something already on the map. Draw a
path with two taps or a drag. The gate approaches follow the pens. **Group
pens** brings existing homes close together in one undoable step.

Use the wheel, a pinch or the zoom buttons. Drag empty ground to pan in
Pens or Items. A middle-button drag or Alt-drag pans even on a path.
Arrow keys move the cursor, Shift takes larger steps and Enter places.
R turns an item. Home fits the farm. Escape releases the selection, then
cancels. Ctrl/Cmd+Z undoes an edit and Shift+Ctrl/Cmd+Z redoes it.

New saves start with the goat pen and hen house by the green. Older saves
retain their original sites. The optional `farmLayout` stores explicit
centres and up to 80 drawn path sections. Items stay in the inventory.
`src/ui/overlays/farmEdits.ts` keeps the draft and undo history in memory.
**Done** or **Save and visit shop** commits the draft. Cancelling leaves
any purchases available in the shed. See `src/world/layout-editor.test.ts`,
`tests/farm-edits.test.ts` and `scripts/playtest-layout.mjs`.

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

## A shared activity without a network

Print [Our community greenhouse](docs/community-greenhouse.pdf) on one A4 sheet. Pass it round or cut it into three jobs for growers, engineers and railway planners. No device is required. The [print source](docs/community-greenhouse.html) opens offline.
