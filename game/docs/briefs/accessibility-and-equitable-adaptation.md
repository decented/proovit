# Implementation brief: Accessibility floor & equitable adaptation

**Basis:** the design research summarised in research/vision-and-roadmap.md section 2 (the underlying report is an internal document, not published here; "the report" below means that report). Where this brief and the report differ, this brief reflects what was built; the product design documents in research/animal-care-game/ (farm-park-game-design.md, platform-and-reach-strategy.md, game-specification.md) take precedence over the research.

**Scope of this subsystem:** the accessibility floor as a
cross-cutting layer, and the equitable-adaptation logic that keeps the
learning engine from under-serving slower or atypical responders. The report
was written against a Godot/Android target; this build is web/TypeScript/DOM
(the web/TypeScript platform decision), so all mechanisms below are translated to web equivalents.
WCAG 2.2 AA is the technical baseline.

---

## Decisions

Every decision below is binding on the build unless the module owner
records a documented override in `docs/decisions.md`.

**D1 — Accessibility is one cross-cutting service, not per-minigame code.**
A single `accessibility` module owns preferences, observations, the audio
prompt service, the input adapter, and the adaptation policy. Minigames and
shell consume it; they never reimplement captions, hold-to-hear, or input
alternatives locally. (Report: "cross-cutting service rather than embedded
separately inside each minigame".)

**D2 — No diagnosis, ever.** The system never asks for, infers, stores or
displays a diagnostic label. No "dyslexia mode", no "autism mode", no
"ADHD preset", no visual/auditory/kinaesthetic learner profiles. State
variables use functional names (`dragAccessDifficulty`, never anything like
`motorDisabilityProbability`). The parent summary never suggests a condition.

**D3 — Functional observations, not profiles.** The learner's accessibility
state is (a) explicit preferences, authoritative until the user changes them,
and (b) uncertain functional observations, each with confidence, evidence
count and last-updated date. The two are stored separately from proficiency
data in the save (same IndexedDB profile record, distinct top-level keys).

**D4 — Three adaptation classes; v1 implements them asymmetrically.**
- *Safe universal* (always on, no evidence needed): forgiving hit areas,
  replayable instructions, hold-to-hear audio on every label, captions/visual
  equivalents for meaningful sounds, redundant non-colour cues, undo in
  minigames, interruption recovery (silent save/resume), no time limits.
- *Reversible convenience* (offered after repeated evidence; child can
  decline or reverse in one tap): exactly two in v1 — offer tap-select/
  tap-place after repeated failed drags, and offer a demonstration replay
  after repeated instruction replays. Offers are dismissible and respect a
  cooldown (see constants).
- *Construct-sensitive* (explicit setting only, never automatic in v1):
  none are auto-applied. Read-aloud, reduced motion, easier-reading
  typography etc. exist as settings the child/parent turns on.

**D5 — Explicit settings outrank inference.** An adaptation the child turned
off is never silently re-applied and is not re-offered before
`OFFER_COOLDOWN_DAYS`. Adaptations are offered, not imposed (safe-universal
class excepted, which changes nothing about the maths route).

**D6 — Typography (dyslexia-aware, per the evidence).** Ordinary, highly
legible sans-serif chosen by the style guide (no specialised "dyslexia font"
shipped in v1 — the report classes those as weak-evidence optional
preference; the evidence-backed benefit is spacing, which we ship). Body text:
left-aligned, base 18px, line-height 1.5, short sentences, minimal text.
An **"Easier reading"** setting applies WCAG 1.4.12 spacing (line-height 1.7,
letter-spacing 0.06em, word-spacing 0.16em, paragraph spacing 2×) plus one
text-scale step. Text scale setting: 1.0 / 1.25 / 1.5, applied via root
`rem` scaling so all DOM UI reflows.

**D7 — Audio prompt for every instruction.** One `AudioPrompt` service keyed
by string-catalogue ID. Engine: Web Speech `speechSynthesis`, en-GB voice
preferred, rate `TTS_RATE`; per-key recorded audio clips override TTS when
present in the asset manifest (so core instructions can be upgraded to
recordings without code change — also the offline-reliability hedge the
report demands). **Press-and-hold ≥ `HOLD_TO_HEAR_MS` on any label or the
contextual interaction button speaks it** (accessibility floor). Every
instruction panel carries a persistent replay control. Speech is never the
only route: the text and an icon are always present too.

**D8 — Icons with every label.** Player-facing strings that name an action or
object render through a shared `<IconLabel>` component that enforces:
icon + short text + hold-to-hear. The string catalogue schema requires an
`iconId` and permits an `audioClipId`; the accessibility audit fails the
build if an instruction string lacks an icon.

**D9 — Captions and visual equivalents.** Every meaningful non-speech sound
(correct chime, gentle-retry, purchase, animal reactions) has a visual
counterpart (animation, emote, or caption chip). Spoken instructions always
have their text visible or one tap away. Colour is never the only signal —
pair colour with shape/icon/position everywhere.

**D10 — Reduced motion.** A settings toggle, defaulting ON when
`prefers-reduced-motion` matches. When on: no particle effects, static (not
animated) celebrations, UI transitions become fades, camera follow smoothing
increased and dolly speed reduced, idle world animation slowed. Gameplay
outcomes are identical. Independently of the toggle: **no flashing content
anywhere, ever** (nothing over 3 flashes/sec; in practice, no flash effects
at all), calm palette per the style guide.

**D11 — Targets and pointer forgiveness.** All interactive targets ≥
`MIN_TARGET_PX` hard floor, `DEFAULT_TARGET_PX` as the design default, with
≥ `TARGET_SPACING_PX` between adjacent targets, in every control mode
(accessibility floor: finger-sized regardless of mode). 3D world interactions get
raycast padding (`WORLD_PICK_RADIUS_PX`) so near-taps on an animal or the
value box still land. Pointer cancellation: actions fire on release, and
dragging out of a control cancels it. Motor slips are never penalised: a
dropped drag returns the piece; nothing destructive happens from one tap
(destructive actions need a confirm).

**D12 — No drag-only, no timed-only.** Every drag interaction in every
minigame has a first-class tap-select → tap-place equivalent, and full
keyboard operation (Tab/arrow focus, Enter/Space activate) across all 2D UI
and minigames. Mathematical logic consumes abstract actions from the
`InputAdapter` (`selectItem`, `placeItem`, `confirmAnswer`, `adjustQuantity`),
never raw pointer events. There are no response deadlines anywhere in v1; no
mechanic may fail a task on elapsed time.

**D13 — Private latency, measured fairly.** No visible timer, ever. The
latency clock starts only when the prompt is fully rendered and any
non-skipped narration has finished; it stops at the first meaningful answer
action (first drag-start / first keypad digit / selection), with total
interaction time recorded separately (spec §5.4). Latency is normalised
against *that child's* own recent baseline *per interaction type* (EWMA per
`(interactionType)` pair) — never compared across children or across
interaction types.

**D14 — Equity rules binding the learning core.** These are the heart of the
"equitable adaptation" binding and must be unit-tested:
1. A slow-but-correct response never reduces stability or mastery; latency
   only scales the *size of a successful* update (adaptive-retrieval
   binding), using the child-relative z-score, not absolute time.
2. When a credible access hypothesis exists for an error (e.g. high
   `dragAccessDifficulty` confidence and the task's `motorPrecision` demand
   ≥ 2), the negative maths-evidence weight is discounted by up to
   `ACCESS_DISCOUNT_MAX` — the error is partially attributed to access, per
   the learner-model binding ("competing explanations for errors, never as
   maths failure").
3. Access observations never lower the mathematical difficulty served, never
   gate content, and never feed competence gates. The maths ceiling is
   identical for every child (ceiling preservation).
4. Evidence for an observation requires ≥ `ACCESS_EVIDENCE_MIN_TASKS`
   distinct tasks over ≥ `ACCESS_EVIDENCE_MIN_OCCASIONS` occasions before
   any adaptation is offered; single events never trigger anything. Old
   evidence decays (`ACCESS_EVIDENCE_DECAY_HALFLIFE_DAYS`); contradicting
   recent evidence overrides stale evidence.

**D15 — Task access-demand tagging.** Every task template carries an
`AccessDemandProfile` (shape below): the full 12 report dimensions exist in
the type, all defaulting to 0, so authors only tag non-negligible demands;
each non-zero demand carries a `constructRole` (essential / supporting /
incidental). The task generator refuses to serve a task whose known barrier
(high-confidence observation) meets a demand ≥ 2 with no alternative route
available — in v1 this effectively means: every template must declare its
tap/keyboard route, which D12 guarantees, so the check is a safety net.

**D16 — Adaptation reasons are logged.** Every accessibility change carries a
reason from the closed set below and is written into evidence records, so a
future pilot can distinguish child-chosen speech from engine-offered speech.

**D17 — First-session discovery is diegetic and modest.** No settings
onboarding wall. The first instruction panel visibly demonstrates the replay
button; the first label hold speaks (and a one-time hint chip mentions
hold-to-hear); settings with live previews (sample text for text size, a
sample animation for reduced motion) sit in the pause menu and Parent Area.
Child-reachable settings are concrete and reversible, not buried.

**D18 — Telemetry stays local and derived.** No raw pointer traces persisted:
derive near-miss counts, drag cancellations, replay counts locally and
discard coordinates. No audio/video capture, no emotion inference, no device
fingerprinting, no export. (Local-first rule; ICO Children's Code alignment.)

**D19 — Out of v1 scope** (recorded so nobody "helpfully" adds them):
localisation/RTL mirroring, sign-language video, screen-reader semantic
tree for the 3D canvas (2D DOM UI must still be semantically correct HTML
with visible focus states — that we do ship), switch-scanning input,
crossed micro-probe scheduler (the *evidence record shape* supports probes;
no probe engine is built), dyslexia-font asset.

---

## Constants

All live in the central tuning/config registry, in an `accessibility` group,
clearly separated from feel values. **Every constant below is a tunable
hypothesis** unless marked (floor) — floors are hard limits, not tunable
downward.

| Constant | Initial value | Rationale |
|---|---|---|
| `MIN_TARGET_PX` | 48 (floor) | WCAG 2.2 / platform minimum; never reduced. |
| `DEFAULT_TARGET_PX` | 64 | Children's touch accuracy needs more than the adult floor; tunable hypothesis pending device playtest. |
| `TARGET_SPACING_PX` | 8 | Prevents adjacent-target mis-taps. Tunable hypothesis. |
| `WORLD_PICK_RADIUS_PX` | 24 | Raycast padding for 3D interactables. Tunable hypothesis. |
| `HOLD_TO_HEAR_MS` | 400 | Long enough to not fire on taps, short enough to discover. Tunable hypothesis. |
| `TTS_RATE` | 0.9 | Slightly slower than default adult rate for 7–9s. Tunable hypothesis. |
| `TEXT_BASE_PX` | 18 | Legible body floor on tablets. Tunable hypothesis. |
| `TEXT_SCALE_STEPS` | [1.0, 1.25, 1.5] | Settings-exposed text sizes. Tunable hypothesis. |
| `EASIER_READING_LINE_HEIGHT` | 1.7 | WCAG 1.4.12-derived spacing set. Tunable hypothesis. |
| `EASIER_READING_LETTER_SPACING_EM` | 0.06 | Spacing, not font shape, carries the dyslexia-reading evidence. Tunable hypothesis. |
| `EASIER_READING_WORD_SPACING_EM` | 0.16 | Ditto. Tunable hypothesis. |
| `CONTRAST_MIN_TEXT` | 4.5 (floor) | WCAG AA text contrast; style-guide tokens must pass. |
| `CONTRAST_MIN_UI` | 3.0 (floor) | WCAG AA non-text/UI component contrast. |
| `ACCESS_EVIDENCE_MIN_TASKS` | 2 | Report: never infer from one event; across ≥2 tasks. Tunable hypothesis. |
| `ACCESS_EVIDENCE_MIN_OCCASIONS` | 2 | …and ≥2 occasions (sessions). Tunable hypothesis. |
| `ACCESS_EVIDENCE_DECAY_HALFLIFE_DAYS` | 14 | Old barrier evidence fades; children change fast. Tunable hypothesis. |
| `DRAG_NEARMISS_OFFER_THRESHOLD` | 3 | Failed/cancelled drags (within the evidence-count rule) before offering tap-to-place. Tunable hypothesis. |
| `REPLAY_OFFER_THRESHOLD` | 2 | Instruction replays on one task before offering a demonstration. Tunable hypothesis. |
| `OFFER_COOLDOWN_DAYS` | 7 | A declined offer is not repeated sooner; respects child agency. Tunable hypothesis. |
| `ACCESS_DISCOUNT_MAX` | 0.5 | Max fraction of a negative maths update attributable to a credible access barrier. Tunable hypothesis. |
| `ACCESS_CONFIDENCE_CREDIBLE` | 0.7 | Observation confidence needed before it discounts evidence or triggers route changes. Tunable hypothesis. |
| `LATENCY_BASELINE_EWMA_ALPHA` | 0.2 | Weight of newest latency in the per-child, per-interaction baseline. Tunable hypothesis. |
| `SLOW_RESPONSE_Z` | 1.5 | Child-relative z-score above which a correct answer counts as "effortful" (scales update size only). Tunable hypothesis. |

---

## Data shapes & interfaces

TypeScript-ish; exact module layout is the module owner's call.

```ts
// ——— Preferences (explicit; authoritative) ———
interface AccessibilityPreferences {
  schemaVersion: number;
  instructionSpeech: boolean;      // default true (available, not forced)
  captions: boolean;               // default true
  textScale: 1.0 | 1.25 | 1.5;     // default 1.0
  easierReading: boolean;          // default false (D6 spacing set)
  highContrast: boolean;           // default false
  reducedMotion: boolean;          // default = prefers-reduced-motion
  musicVolume: number;             // 0..1
  effectsVolume: number;
  speechVolume: number;
  inputMode: 'auto' | 'touch' | 'keyboardMouse'; // shared with Control Mode
  tapToPlace: boolean;             // default false; the offerable alternative
  muteAll: boolean;
}

// ——— Observations (functional, uncertain, non-diagnostic) ———
type AccessObservationKey =
  | 'readingDemandSensitivity'
  | 'spokenInstructionDifficulty'
  | 'visualCrowdingSensitivity'
  | 'dragAccessDifficulty'
  | 'smallTargetDifficulty'
  | 'multiStepInstructionDifficulty'
  | 'distractorSensitivity'
  | 'interfaceNovelty';

interface AccessObservation {
  probability: number;      // 0..1, broad non-diagnostic prior
  confidence: number;       // 0..1
  evidenceCount: number;
  distinctTasks: number;
  distinctOccasions: number;
  lastUpdated: string;      // ISO date; used for decay
}
type AccessObservations = Partial<Record<AccessObservationKey, AccessObservation>>;

// ——— Task tagging (authored on every task template; defaults 0) ———
type DemandLevel = 0 | 1 | 2 | 3;
type ConstructRole = 'essential' | 'supporting' | 'incidental';
interface AccessDemandProfile {
  readingDecoding?: DemandLevel;      linguisticComplexity?: DemandLevel;
  listening?: DemandLevel;            visualPerception?: DemandLevel;
  visualSpatial?: DemandLevel;        motorPrecision?: DemandLevel;
  temporal?: DemandLevel;             workingMemory?: DemandLevel;
  distractorLoad?: DemandLevel;       interfaceNovelty?: DemandLevel;
  expressive?: DemandLevel;           sensoryIntensity?: DemandLevel;
  constructRoles?: Partial<Record<keyof AccessDemandProfile, ConstructRole>>;
}

// ——— Route resolution (called by minigame launcher / task presenter) ———
interface AccessRoute {
  inputMode: 'drag' | 'tapToPlace' | 'keyboard';   // preferred; all remain available
  useSpeech: boolean;
  useCaptions: boolean;
  reducedMotion: boolean;
  offerDemonstration: boolean;
  offers: AdaptationOffer[];        // pending reversible-convenience offers
}
function chooseAccessRoute(
  demand: AccessDemandProfile,
  prefs: AccessibilityPreferences,
  obs: AccessObservations,
): AccessRoute;

// ——— Adaptation bookkeeping ———
type AdaptationReason =
  | 'explicitPreference' | 'universalDefault' | 'childSelectedOffer'
  | 'repeatedInteractionEvidence' | 'parentConfiguration';
interface AdaptationOffer {
  id: string;                       // e.g. 'tapToPlace', 'showDemonstration'
  reason: AdaptationReason;
  declinedUntil?: string;           // cooldown bookkeeping
}

// ——— Evidence-record fields this subsystem REQUIRES on every attempt ———
// (merged into the learning core's EvidenceRecord; measuring-durable-learning
// binding owns the rest of the shape)
interface AccessEvidenceContext {
  demandProfileVersion: string;
  presentationModesOffered: string[];   // e.g. ['text','speech','icon','demo']
  presentationModesUsed: string[];
  inputMode: 'drag' | 'tapToPlace' | 'keyboard';
  instructionReplays: number;
  nearMissCount: number;                // derived; raw coordinates discarded
  dragCancellations: number;
  helpRequests: number;
  adaptationReasonsActive: AdaptationReason[];
  accessDiscountApplied: number;        // 0..ACCESS_DISCOUNT_MAX, for audit
  latency: {
    promptReadyToFirstAction: number;   // ms, the "thinking" figure
    totalInteraction: number;           // ms, recorded separately
    interactionType: string;            // normalisation key
    childRelativeZ: number | null;      // null until baseline exists
  };
}

// ——— Audio prompt service ———
interface AudioPromptService {
  speak(stringId: string): Promise<void>;   // recorded clip if manifest has one, else TTS
  cancel(): void;
  attachHoldToHear(el: HTMLElement, stringId: string): void; // ≥HOLD_TO_HEAR_MS
}

// ——— Input adapter (minigames consume abstract actions only) ———
type AbstractAction =
  | { kind: 'selectItem'; itemId: string }
  | { kind: 'placeItem'; itemId: string; targetId: string }
  | { kind: 'adjustQuantity'; delta: number }
  | { kind: 'confirmAnswer' }
  | { kind: 'requestHint' }
  | { kind: 'replayInstruction' };
```

**Interface obligations on other subsystems** (the module owner must carry
these into the architecture):
- **Learner model:** accepts an evidence weight/attribution parameter so
  access-credible errors are discounted (D14.2); maintains access hypotheses
  as competing explanations per its own binding.
- **Scheduler:** consumes only child-relative latency z-scores; correct-slow
  never decreases stability (D14.1); task selection reads nothing from
  `AccessObservations` (D14.3).
- **Task generator/registry:** every template carries `AccessDemandProfile`;
  serving is blocked when a credible barrier meets demand ≥ 2 with no
  alternative route (D15).
- **Minigames:** implement drag AND tap-to-place AND keyboard against
  `AbstractAction`; report replays/near-misses/cancellations upward.
- **Shell/UI:** all labels via `<IconLabel>` (icon + text + hold-to-hear);
  semantic HTML with visible focus; settings store shared with Control Mode.
- **World renderer:** honours `reducedMotion` (particles, celebrations,
  camera smoothing) from the same settings store.
- **Tuning registry:** hosts the constants table above under `accessibility`.

---

## Acceptance checks

Preferred as automated tests; *(device)*/*(playtest)* per the project's verification checklist.

1. **Audit script (CI):** every string-catalogue instruction entry has an
   `iconId`; every meaningful sound-cue ID maps to a visual counterpart;
   every style-guide colour token pair used for text passes 4.5:1 (3:1 UI);
   no interactive DOM element renders under 48×48 px at default scale; no
   task template declares `temporal` > 0 (no timed tasks exist in v1).
2. **No-timer proof:** grep-level and runtime check — no player-visible
   countdown/clock element exists; no code path fails a task on elapsed time.
3. **Scheduler equity (unit):** for a correct answer with latency z = +3,
   stability delta ≥ 0 and ≤ the fast-correct delta; never negative.
4. **Learner-model equity (unit):** identical error on a `motorPrecision: 2`
   task yields a smaller negative maths update when `dragAccessDifficulty`
   has confidence ≥ 0.7 than when observations are empty; discount never
   exceeds `ACCESS_DISCOUNT_MAX`.
5. **Ceiling preservation (unit):** task selection output is identical for
   two learners with identical maths state and different access observations/
   preferences.
6. **Evidence gating (unit):** no adaptation offer fires below
   `ACCESS_EVIDENCE_MIN_TASKS`/`MIN_OCCASIONS`; a declined offer does not
   reappear within `OFFER_COOLDOWN_DAYS`; explicit setting changes always win
   over inference.
7. **Latency hygiene (unit):** the thinking clock starts only after
   prompt-ready (+ narration end unless skipped) and stops at first
   meaningful action; z-scores computed per interaction type only.
8. **Input completeness (browser automation):** each of the five minigames
   completes end-to-end three times — pointer-drag only, tap-to-place only,
   keyboard only.
9. **Hold-to-hear (browser automation):** press-and-hold ≥ 400 ms on the
   contextual button and on an instruction label triggers `speak()` with the
   correct string ID; a short tap does not.
10. **Reduced motion (browser automation):** with the setting on, no particle
    systems active, celebrations render static, UI transitions are fades;
    with `prefers-reduced-motion` emulated, the setting defaults on.
11. **Data hygiene (unit):** persisted records contain no raw pointer
    coordinates; `AccessEvidenceContext` fields are present on every attempt
    record; preferences/observations serialize separately from proficiency.
12. **Language check (audit):** parent-summary strings contain no diagnostic
    terms and never present support usage as ability (reviewed in the string
    review against a banned-terms list: diagnosis names, "slow",
    "behind", "failed").
13. *(device)* Targets comfortable on a mid-range tablet; TTS voice available
    offline on Chromebook/tablet. *(playtest)* hold-to-hear is discoverable.

---

## Traps

Things the report explicitly warns against — the build must NOT:

- **Infer or imply a diagnosis** from gameplay, or tell parents gameplay
  indicates dyslexia/dyscalculia/ADHD/autism/hearing loss. Not in code, not
  in strings, not in variable names.
- **Ship diagnosis-specific presets** ("autism mode") or fixed visual/
  auditory/kinaesthetic learner profiles — the report marks these
  do-not-implement / prohibited.
- **Auto-enable or market a dyslexia font as a treatment.** Spacing and
  legibility carry the evidence; a specialised font is at most a preference
  (and is out of v1).
- **Serve easier mathematics because of an access signal.** Accessibility
  adapts route, representation, language, control and sensory environment —
  never the mathematical goal. Low-confidence access estimates must not
  lower difficulty.
- **Let support needs read as low ability** anywhere a child or parent looks
  — no scores tied to support usage, no comparisons.
- **Ship any drag-only or timed-only interaction**, or any colour-only or
  audio-only signal.
- **Adapt from a single event**, or silently replace a route the child was
  using — offer, don't impose; keep automatic changes reversible; don't
  repeatedly override a child who turned something off.
- **Penalise motor slips or raw movement speed** — input speed must never
  feed mastery/fluency estimates; latency is child-relative and per
  interaction type, never cross-child or cross-interaction-type.
- **Collect raw pointer traces, audio, video, or emotion estimates.** Derive
  counts locally, discard coordinates; nothing leaves the device.
- **Freeze scaffolds into permanent representation caps** — accessibility
  removes barriers to representations; it must not permanently block the
  path to symbolic maths (concreteness fading still applies to everyone).
- **Treat improved completion as proof the adaptation is valid** — record
  the data (evidence shape above) so pilots can test construct equivalence;
  make no effectiveness claims in-product.
