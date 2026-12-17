# Implementation brief: Digital manipulatives and transfer (the five minigames)

**Basis:** the design research summarised in research/vision-and-roadmap.md section 2 (the underlying report is an internal document, not published here; "the report" below means that report). Where this brief and the report differ, this brief reflects what was built; the product design documents in research/animal-care-game/ (farm-park-game-design.md, platform-and-reach-strategy.md, game-specification.md) take precedence over the research. The web/TypeScript/DOM platform decision outranks the report's Godot/Android framing: the report's *design* rules carry over; its *platform* recommendations do not.

Binding honoured: large uncluttered draggable pieces; action-concept alignment;
symbolic notation bridged in **alongside** the manipulative as mastery grows
(concreteness fading); **never symbol-first at first contact**.

---

## Decisions

### D1. Minigame roster and report mapping

The build ships exactly five minigames (the five-minigame scope decision). Each adopts the mechanics of
the report's corresponding specification:

| Build minigame id | Report design | Atoms (primary) | Division semantics |
|---|---|---|---|
| `equal-sharing` | Fair Feed | equal groups, partitive division, remainders | `sharing` |
| `group-making` | Crate the Feed | grouping division, inverse relationships | `grouping` |
| `array-builder` | Build the Feed Grid | multiplication, arrays, commutativity | n/a |
| `fill-to-capacity` | Fill the Water Trough mechanics, retargeted per spec §11.6 | number bonds, missing addend, subtraction | n/a |
| `feed-order` | Vendor collection (spec §11.4) with report fidelity rules | totals retrieval, pack decomposition | n/a |

`fill-to-capacity` keeps the report's measurement fidelity (one scoop = exactly one
unit; fill level derived from a single quantity value + container geometry, never a
free visual tween) but its curriculum target is number bonds ("capacity 10, holds 6 —
add the missing 4"), per spec §11.6. Report minigames not in the five (Mix the
Medicine, Count the Herd, Clean the Pens) are **out of scope**; the minigame registry
must accept them later without engine changes.

`equal-sharing` and `group-making` are **not interchangeable skins**. Every division
task object carries `divisionSemantics: 'sharing' | 'grouping'` and the goal wording,
validation and bridge differ accordingly ("how many each?" vs "how many groups?").

### D2. Representation stage model (concreteness fading)

Adopt the report's stage ladder per **atom**, stored in learner state and owned by the
learning core; minigames render whatever stage the task specifies:

`M0` guided manipulation → `M1` independent manipulation → `R0` dynamic visual
(objects morph to dots/boxes/bars) → `R1` static visual-only → `S0` symbolic with
optional visual reveal → `S1` symbolic-only. Transfer (`T0`/`T1`) and delayed checks
(`D`) are **evidence markers on tasks**, not separate renderers.

- First contact with any atom is always `M0` or `M1`. A task at `M0`/`M1` shows **no
  equation before commit**. This is the "never symbol-first" rule, enforced in code.
- No single "mastered" flag anywhere: stage evidence is per-atom, per-stage.
- The stage ladder is a **fading order**, not a one-way ratchet: regression restores
  support in the report's order (see D6).

### D3. The symbolic bridge (the moment notation appears)

On a correct commit at stages `M0`–`R0`, the bridge sequence runs, in order:
groups freeze → an outline appears around each group → themed scene art dims
(pieces stay fully visible) → pieces morph into uniform dots, containers into plain
boxes/bars → quantity labels appear ("3 groups, 4 in each") → the equation appears
**while the visual groups remain on screen, aligned with its numbers**. Never an
abrupt scene cut to a symbols-only screen.

- Under reduced motion the morph becomes a stepped cross-fade of the same states —
  the mapping is still shown, only the animation is removed.
- At `S0`, the equation is the prompt and a "show me" control reveals the dot/box
  representation; every reveal is recorded as `representationReveal` evidence.
- The bridge is a shared component (`EquationBridge`) used by all five minigames, so
  pellets→dots→symbols always looks and behaves the same.

### D4. Piece and workspace design (large and uncluttered)

- Minigames are DOM overlays over the blurred 3D world (design doc §6). The
  manipulative lives on a **flat work tray** — no perspective, no occlusion, no
  depth-scaled sizes; countable pieces never overlap and never hide behind art.
- Pieces are at least `piecesSizePx` square; every drop target's semantic hit region
  is at least `minTargetPx` and may extend beyond visible artwork where that creates
  no overlap.
- During active reasoning: idle animal animation pauses/dims, HUD wallet and
  inventory are hidden, no unrelated motion. Rewards and animal reactions play
  **after** commit, never during.
- Equal units look equal: pellets are uniform size; array cells identical; fraction-
  free at v1. Decorative variation between pieces of the same class is banned in
  learning mode.
- On-screen complexity respects the novice/secure interaction budget (see constants
  `maxDragClasses*`, `maxAnswerOptions*`); one new learning objective per task, and
  never a new concept and a new control scheme together.

### D5. Action-concept alignment (per minigame invariant)

Each minigame's core gesture must embody its operation; the invariant is what
validation checks:

| Minigame | Required action | Invariant enforced |
|---|---|---|
| equal-sharing | distribute items among recipients (rounds allowed) | total conserved; recipient counts equal at commit |
| group-making | pack a fixed number per crate; crate completes at group size | group size fixed; group count emerges; leftovers stay visible |
| array-builder | construct equal rows and columns; rotate to show commutativity | no ragged/incomplete arrays accepted; `rows × cols = total`; rotation preserves total |
| fill-to-capacity | add discrete unit scoops toward a marked capacity | one scoop = one unit; level derived from the quantity; intervals (not marks) are counted |
| feed-order | compose the required total from units and packs | order total must match requirement; impossible pack choice prompts decomposition, not rejection |

No rubbing/mashing dexterity mechanics. Validation always checks **quantity or
measure, never visual area or position aesthetics**.

### D6. Scaffolds and their fading

Per-task `ScaffoldProfile` with independently fadeable dimensions (each toggleable
and testable on its own — an acceptance requirement): orientation pulse, ghost
slots, snap mode (`hard`→`soft`→`free`), equality/structure overlay (`on_commit`,
never continuous during independent practice), progressive affordance (next row/
crate appears on completion), goal prompt, worked action (one step only, then
control returns).

- Fade **one support dimension at a time**.
- Ghost slots fade opacity → group boundaries only → gone (permanent ghost slots
  turn division into shape-matching — banned beyond early `M0`).
- Restoration order after difficulty (smallest first): relation overlay → labels/
  group boundaries → optional visual representation → soft snap → dynamic visual
  manipulation → guided manipulation. Never jump straight back to guided mode for a
  minor symbolic error.

### D7. Stage advancement and regression rules

Implemented as a pure, unit-tested function in the learning core (StageEngine),
using report v0.1 thresholds (all constants, all tunable hypotheses). Advance one
stage only when **all** hold over the recent window:

≥ `stageWindowTrials` scorable trials at the stage; ≥ `stageAdvanceCorrectOf6` of
the last 6 correct; ≥ `stageAdvanceUnassistedOf5` of the last 5 without assistance
at `independentMaxAssistLevel`+1 or stronger; no misconception code repeated more
than `maxRepeatMisconceptionOf5` times in the last 5; median active response time
≤ `latencyAdvanceRatio` × the child's own median for comparable successes (own
baseline — never a population norm, per the equitable-adaptation binding);
≥ `bridgeItemsRequired` bridge item passed; evidence from ≥ `surfaceVariantsRequired`
surface variants. Stage is provisional until a delayed check after
`delayedCheckMinHours`–`delayedCheckMaxHours` (or next session if play is sparse).

Regress/restore support when: 2 comparable errors within 3 trials; same
misconception twice in a session; strong assistance twice within 4 trials; a correct
answer follows random-search behaviour; success in the familiar context but failure
on 2 matched transfer items; a delayed check reveals conceptual difficulty.

### D8. Performance vs mastery separation

- `independentlyCorrect = correct && assistLevel <= independentMaxAssistLevel &&
  !randomSearch && !workedSolutionShown`. Only independently-correct trials feed
  stage advancement and mastery accumulators.
- A full worked solution (strongest hint) **never** grants mastery and always
  queues a fresh reconstruction item with less support.
- Random-search detection: ≥ `rapidPlacementCount` rejected placements within
  `rapidPlacementWindowMs` sets `randomSearch`; acceptance pauses and the child is
  asked for a prediction before continuing.

### D9. Transfer is engineered, not assumed

- The task generator must vary `contextFamily` (animal, item, wording, layout,
  unknown position) per spec §12.2; a **skin swap alone is recorded as
  `surface-variant`, never as transfer evidence** (unit-tested).
- Every task carries `transferDistance`: `none | bridge | near | spatial |
  linguistic | unknown-position | cross-context | far`. This is the context-shift
  marker the measuring-durable-learning binding needs in evidence records.
- Unknown position rotates (total unknown / group size unknown / group count
  unknown) once the base form is secure.

### D10. Errors, input forgiveness and safety

- Interaction-level error classification happens in the minigame **model** and is
  emitted as an `errorCode` for the feedback subsystem (which owns wording and the
  hint ladder per the misconceptions binding). Codes: `MOTOR_MISDROP`,
  `UNEQUAL_SHARE`, `GROUP_SIZE_WRONG`, `TOTAL_MISMATCH`, `GAP_OVERLAP`,
  `SCALE_INTERVAL`, `COUNT_SKIP`, `COUNT_DOUBLE`, `RANDOM_SEARCH`, `INCOMPLETE`.
- A release within `motorSnapRadiusPx` of a clearly intended target snaps in and is
  logged as motor accommodation — **never a maths error**.
- The child's state is always preserved on error: unequal shares stay visible for
  comparison and repair; leftovers/remainders never disappear; persistent undo
  restores exact semantic and visual state.
- Check/commit is disabled until all items are assigned, unless the task explicitly
  teaches remainders (`allowRemainder: true`).
- Input parity: drag, **tap-object-then-tap-destination**, and keyboard (sequential
  focus + arrow placement) all work for every minigame. Pouring has +/- stepper
  alternative. No multi-touch required. No state communicated by colour alone.
- No visible timers, ever. Timing never gates conceptual progression. Latency is
  measured privately as *active response time*, excluding narration playback, an
  in-progress drag's settle animation, pauses, and tab-hidden time (monotonic clock,
  `visibilitychange`-aware).

### D11. Architecture seams

- Strict model/view split: each minigame has a pure TypeScript **model** (quantities,
  transitions, validation — headless, unit-tested) and a DOM **view** that renders it.
  Animation can never change mathematical state.
- Minigames register in the minigame registry against the common interface
  (task in → evidence out); the scheduler/learner model chooses atom, stage and
  scaffold profile; the minigame executes and reports. Minigames make **no**
  mastery decisions.
- All constants below live in the central tuning registry under a
  `manipulatives` namespace, separated from feel values.

## Constants

All values are **tunable hypotheses** (report v0.1) unless noted; initial values below.

| Constant | Initial | Rationale |
|---|---|---|
| `stageWindowTrials` | 6 | Report fade rule: minimum scorable trials per stage. tunable hypothesis |
| `stageAdvanceCorrectOf6` | 5 | ≥5 of last 6 correct to advance. tunable hypothesis |
| `stageAdvanceUnassistedOf5` | 4 | ≥4 of last 5 without strategy-level+ help. tunable hypothesis |
| `independentMaxAssistLevel` | 2 | Hint-ladder level above which success is "scaffolded", not independent (≈ report H3). tunable hypothesis |
| `maxRepeatMisconceptionOf5` | 1 | Same misconception code at most once in last 5. tunable hypothesis |
| `latencyAdvanceRatio` | 1.25 | Median active RT vs child's own baseline for advancement. tunable hypothesis |
| `bridgeItemsRequired` | 1 | Bridge items linking adjacent representations before advance. tunable hypothesis |
| `surfaceVariantsRequired` | 2 | Distinct surface variants before advance (anti skin-memorisation). tunable hypothesis |
| `delayedCheckMinHours` / `delayedCheckMaxHours` | 24 / 72 | Delayed-retention window; falls back to next session. tunable hypothesis |
| `regressErrorsWindow` | 2 in 3 | Comparable errors triggering support restoration. tunable hypothesis |
| `regressStrongAssistWindow` | 2 in 4 | H4+ uses triggering restoration. tunable hypothesis |
| `scaffoldRemovalMaxAccuracyDropPct` | 15 | Larger drop after removing one support auto-restores it. tunable hypothesis |
| `rapidPlacementCount` / `rapidPlacementWindowMs` | 4 / 5000 | Random-search detection threshold. tunable hypothesis |
| `motorSnapRadiusPx` | 32 | Near-miss releases snap to intended target as motor accommodation. tunable hypothesis |
| `minTargetPx` | 48 | Minimum semantic hit target (48dp guidance mapped to CSS px). floor, not tunable downward |
| `pieceSizePx` | 64 | Default draggable piece size — larger than the floor for small hands. tunable hypothesis |
| `maxDragClassesNovice` / `maxDragClassesSecure` | 2 / 4 | Salient draggable object classes on screen. tunable hypothesis |
| `maxAnswerOptionsNovice` / `maxAnswerOptionsSecure` | 3 / 6 | Visible answer options before constructed response. tunable hypothesis |
| `bridgeMorphMs` | 2400 | Total pellets→dots→boxes→equation morph duration (stepped fade under reduced motion). tunable hypothesis |
| `inactivityPromptBaseMs` | 15000 | Base inactivity before a goal prompt; paused during drag/narration/animation; personalised per child. tunable hypothesis |
| `equalityOverlayMode` | `on_commit` | Overlay appears after commit or help request, never continuously. A/B candidate |

## Data shapes & interfaces

```ts
type RepresentationStage = 'M0'|'M1'|'R0'|'R1'|'S0'|'S1';
type TransferDistance = 'none'|'bridge'|'near'|'spatial'|'linguistic'
                      | 'unknown-position'|'cross-context'|'far';
type ManipulativeErrorCode =
  'MOTOR_MISDROP'|'UNEQUAL_SHARE'|'GROUP_SIZE_WRONG'|'TOTAL_MISMATCH'
 |'GAP_OVERLAP'|'SCALE_INTERVAL'|'COUNT_SKIP'|'COUNT_DOUBLE'
 |'RANDOM_SEARCH'|'INCOMPLETE';

interface ScaffoldProfile {
  ghostSlots: 'full'|'boundaries'|'off';
  snapMode: 'hard'|'soft'|'free';
  overlay: 'on_commit'|'off';            // never 'continuous'
  progressiveAffordance: boolean;
  goalPrompt: 'text_audio'|'audio'|'off';
  workedActionAvailable: boolean;
}

interface MinigameTask {                  // task in (from scheduler + generator)
  taskInstanceId: string;
  minigameId: 'equal-sharing'|'group-making'|'array-builder'
            | 'fill-to-capacity'|'feed-order';
  atomIds: string[];
  stage: RepresentationStage;
  structure: Record<string, number> & {   // e.g. { total:12, recipients:3, quotient:4, remainder:0 }
  };
  divisionSemantics?: 'sharing'|'grouping';
  unknown: string;                        // which quantity the child produces
  context: { animal: string; item: string; contextFamily: string; wordingVariant: string };
  transferDistance: TransferDistance;
  isBridgeItem: boolean;
  isDelayedCheck: boolean;
  scaffolds: ScaffoldProfile;
  validation: { requireAllAssigned: boolean; allowRemainder: boolean };
}

interface ManipulativeEvidence {          // evidence out (to learner model + local store)
  taskInstanceId: string; minigameId: string; atomIds: string[];
  stage: RepresentationStage;
  mathematicallyCorrect: boolean;
  independentlyCorrect: boolean;          // see D8
  assistLevel: number;                    // 0..6, from feedback subsystem
  errorCodes: ManipulativeErrorCode[];
  misconceptionCode?: string;             // classified by feedback subsystem
  repaired: boolean;                      // error fixed before worked solution
  workedSolutionShown: boolean;
  randomSearch: boolean;
  representationRevealCount: number;      // S0 visual reveals
  activeResponseMs: number;               // exclusions applied (D10)
  firstInteractionMs: number;
  misdropCount: number; undoCount: number;
  stateSnapshots: unknown[];              // semantic state at commit and at each error
  transferDistance: TransferDistance;
  contextFamily: string;
  isBridgeItem: boolean; isDelayedCheck: boolean;
  retentionIntervalHours?: number;
}

interface Minigame {                      // registry contract
  id: string;
  supportedAtoms: string[];
  mount(task: MinigameTask, host: HTMLElement, cb: MinigameCallbacks): MinigameHandle;
}
interface MinigameCallbacks {
  onCommit(evidence: ManipulativeEvidence): void;
  onErrorClassified(code: ManipulativeErrorCode, state: unknown): void; // feedback subsystem responds
  requestHint(): void;                    // feedback subsystem owns ladder + wording
}
interface MinigameHandle { pause(): void; resume(): void; destroy(): void;
  serialize(): unknown; /* mid-day save */ }

// Learning-core StageEngine (pure, headless, unit-tested)
interface StageEngine {
  currentStage(childId: string, atomId: string): RepresentationStage;
  record(childId: string, ev: ManipulativeEvidence): StageDecision;
  scaffoldProfileFor(childId: string, atomId: string,
                     stage: RepresentationStage): ScaffoldProfile;
}
type StageDecision =
  { kind: 'hold' } | { kind: 'advance'; to: RepresentationStage; pendingDelayedCheck: true }
| { kind: 'restore'; supports: (keyof ScaffoldProfile | 'stageRegression')[] };
```

Interface requirements on other subsystems: the **scheduler/task generator** must
supply `stage`, `divisionSemantics`, `contextFamily`, `transferDistance`,
`isBridgeItem`, `isDelayedCheck` and honour scenario validity (spec §12); the
**feedback subsystem** consumes `errorCodes` + state snapshots and returns
`assistLevel`/`misconceptionCode`; **evidence storage** persists
`ManipulativeEvidence` unmodified (this is the shape the measuring-durable-learning
binding evaluates); the **tuning registry** hosts every constant above; the
**learner model** treats `MOTOR_MISDROP`-only trials as access evidence, never maths
failure.

## Acceptance checks

Unit/integration-testable claims an automated check can run:

1. **Never symbol-first:** for every atom, the first generated task is stage `M0`
   or `M1`; rendering an `M0`/`M1` task produces no equation/notation element in the
   DOM before commit. (DOM assertion + generator test.)
2. **Alongside, not instead:** whenever the equation element is visible at
   `R0`/`S0`-reveal, the visual representation element is simultaneously visible and
   its group counts equal the equation operands. (Bridge component test.)
3. **Conservation:** property tests on each minigame model — no sequence of moves,
   undos, rapid taps or audio replays creates or destroys pieces, units or volume;
   `fill-to-capacity` level is a pure function of the stored quantity.
4. **Validation by quantity:** equal-share validation passes/fails purely on counts,
   never on layout; ragged arrays are rejected; scale answers count intervals.
5. **Mastery integrity:** `workedSolutionShown` or `randomSearch` forces
   `independentlyCorrect=false`; StageEngine never advances on such trials; a worked
   solution enqueues a reconstruction item.
6. **Fade rules:** StageEngine is pure; table-driven tests reproduce every advance
   and regression threshold from the constants table; changing a constant in the
   tuning registry changes behaviour with no code edit.
7. **Skin-swap is not transfer:** two tasks differing only in `context.animal/item`
   share a `contextFamily` class such that they cannot both count toward
   `surfaceVariantsRequired`'s transfer evidence, and `transferDistance` stays `none`.
8. **Motor forgiveness:** a drop within `motorSnapRadiusPx` of the intended target
   registers the placement and emits `MOTOR_MISDROP` accommodation with no maths
   error recorded.
9. **No timers:** no countdown/clock element exists in any minigame DOM; grep-level
   check plus a UI snapshot review; `activeResponseMs` excludes narration and
   hidden-tab time (simulated `visibilitychange` test).
10. **Input parity & floor:** every minigame completable via drag, tap-tap, and
    keyboard in automated playthroughs; all interactive targets ≥ 48 CSS px;
    reduced-motion mode still shows the full bridge mapping as stepped states.
11. **Error safety:** after an unequal commit, the child's arrangement is unchanged
    in the model and DOM; undo restores exact prior state; mid-day quit/resume
    round-trips `serialize()`.

## Traps

- **Draggable ≠ educational.** Benefits come from constrained interaction and
  representation linking, not virtuality. No mechanic ships without a stated
  invariant it reveals.
- **No decorative competition during reasoning:** no bouncing pellets, animated
  outfits, background motion or visible currency while a task is active.
- **No abrupt concrete→symbol jump:** the bridge morph is mandatory; a scene cut to
  symbols is a defect, not a simplification.
- **Permanent ghost slots** turn sharing into shape-matching; **permanent equality
  overlays** suppress independent judgement — both must fade.
- **No auto-solve affordances** (e.g. "pour solution" button) before mastery.
- **No perspective/occlusion on countable items**; manipulation happens on the flat
  tray, not in the isometric/3D scene.
- **Sharing and grouping are different structures**, not interchangeable labels.
- **Leftovers never disappear**; remainders are contextual, never uniformly handled.
- **No single mastered flag**; stage evidence stays per-atom, per-stage.
- **Slow ≠ confused:** inactivity prompts pause during deliberate action; latency
  gates nothing conceptually and is compared only to the child's own baseline.
- **Reading/motor load must not masquerade as maths failure:** minimal text, audio
  everywhere, misdrops classified as motor.
- **Governing principle:** the child knows the maths only when the relationship
  survives removal of the game action, the animal artwork and the original wording.
