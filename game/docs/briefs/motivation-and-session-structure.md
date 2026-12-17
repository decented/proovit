# Implementation brief: Motivation and session structure (the game-day loop)

**Basis:** the design research summarised in research/vision-and-roadmap.md section 2 (the underlying report is an internal document, not published here; "the report" below means that report). Where this brief and the report differ, this brief reflects what was built; the product design documents in research/animal-care-game/ (farm-park-game-design.md, platform-and-reach-strategy.md, game-specification.md) take precedence over the research. Where this brief departs from the report, it says so explicitly.

**Governs:** the game-day loop — session shape, phase sequencing, pacing,
choice offering, reward policy, closure, and the ethical guardrails that bind
every other subsystem's player-facing behaviour.

---

## Decisions

### D1. Session unit: one game-day, four phases, fixed order

The report proposes a free-form session state machine with adaptive session
modes (micro/short/standard/extended). The product design overrides this with a
concrete structure: **one session = one game-day = a 10–15 minute arc of four
phases in fixed order** — Morning (gates closed) → Gates Open → Settlement →
Spend/Save. We keep the fixed phase order and absorb the report's session
modes as follows:

- The **micro-session** mechanism is *quit-anywhere*: quitting mid-day saves
  silently and resumes exactly where the child left off. No separate mode.
- The **extended session** mechanism is *free play after Spend/Save*: the
  child may start the next day or stay in the world. The day-complete screen
  offers "stop" and "another day" as visually equal choices.
- We do **not** implement adaptive session-length selection in v1. Pacing is
  content-count driven (see D4), not clock driven.

### D2. Intrinsic integration is enforced, not aspirational

Every chore, minigame and economic moment must pass the report's design test:

> If the numerals and conventional school language were removed, would the
> child still have to enact the relevant mathematical relationship to achieve
> the game goal?

Concretely: the maths relation must *determine the world outcome* (bowls
match, trough fills, change is correct), never merely *trigger an animation*.
This is a QA gate: each chore/minigame registration includes an
`intrinsicIntegrationNote` string explaining what world outcome the maths
determines; verification reviews these against the running mechanic. A chore
whose maths could be swapped for an unrelated quiz without changing the world
behaviour fails the build.

### D3. Gating model: structural phases, never maths gates

The design's morning phase (chores before gates open) is a *narrative
structure*, and it must never become the report's rejected "care-first gate"
or "hard gate". Reconciliation, binding on implementers:

- **Chores cannot be failed.** Every chore resolves to success through the
  hint ladder (misconceptions brief). A maths error delays nothing beyond the
  scaffolded resolution; it never blocks gates opening.
- **Free interaction is available in every phase**, including Morning: the
  child can walk, pet, groom and look around before, between and during
  chores. Chores are offered on the care board; the child picks the order.
- **Declining is accepted.** If the child ignores a chore invitation, the
  world does not nag. One gentle re-offer per chore per day maximum
  (`invitationReofferMax`), phrased as availability, not need. Gates open
  when the chores are done — and since chores always complete once engaged,
  the only "gate" is engaging with farm work that is itself the game.
- **Basic relationship access is unconditional:** animals are warm, greet
  the keeper, and accept petting regardless of any performance, in every
  phase, forever. Competence changes *what can be done together* (unlocks,
  projects), never whether the animal likes the child.

### D4. Pacing: content counts and private state, no clocks on screen

- Morning targets `choresPerDay` chores (default 4: feeding, water, mucking
  out, egg collection), each embedding one scheduler-chosen task; total
  mathematical decisions per day stay within `mathsDecisionsPerDayMin..Max`
  (spec §9.2: the number of decisions matters more than clock duration).
- At most `newIdeasPerDayMax` (1) genuinely new concept per day, and only
  when the developmental-progression readiness signals allow.
- Phase target durations exist **only as tuning-registry values** used to
  size content (visitor counts, chore counts) — they are never displayed,
  never enforced, and no countdown or clock ever appears (project
  non-negotiable: no visible timers).
- The SessionDirector may **defer a due retrieval** when the motivation
  state shows unresolved friction or recent frustration (report: the
  scheduler proposes, the director disposes). It surfaces the deferred atom
  later in the same day or leaves it for the next day.

### D5. Choice architecture: the optimiser selects the menu, not the activity

At every meaningful choice point (which chore next, optional gates-open
activities, spend-or-save) the game presents **at least two acceptable
candidates** and lets the child choose. The activity selector scores
candidates with the report's utility model (learning value + preference match
+ variety − frustration − friction − repetition − grinding risk) but its
output is a *menu*. Refusal of all candidates is legitimate: the child can
always just play, or stop.

### D6. Self-determination support, made concrete

- **Autonomy:** chore order is chosen by the child; "look around first" is
  always legitimate; stop is always one tap away and always wins over any
  optimiser; purpose is explained ("the rabbits each need the same amount —
  how could we make it fair?"), never commanded.
- **Competence:** feedback names the strategy or relationship ("You made two
  groups of five and added one to each"), never the child's identity ("maths
  genius") and never mere praise; growth is visible as world change and the
  parent-area summary, not scores.
- **Relatedness:** animal affection is unconditional (D3); animals respond
  to care with participation and interest, not evaluation; visitor emotes
  react to the *farm's* state, never to the child's answers.

### D7. Reward policy: hierarchy, determinism, caps, two states

Reward priority order (highest first): (1) direct world consequence,
(2) strategy/competence information, (3) expanded agency (unlocks of things
to *do*), (4) relational response, (5) creative assets, (6) money.

- **No random reward schedules, anywhere.** Visitor payments are a
  **deterministic pure function** of legible husbandry inputs (animal
  happiness, cleanliness, decorations, moments enjoyed) plus a per-visitor
  variation drawn from a seed stored in the day's state — reproducible,
  bounded by `paymentVariationBand`, and never a slot machine. No loot
  boxes, no mystery rewards, no published-or-unpublished odds mechanics.
- **Grinding is capped structurally:** income arrives only at settlement,
  sized by farm state, so repeating a mastered task cannot farm currency.
  Optional gates-open tasks improve visitor experience up to
  `optionalTaskExperienceCap` per day; beyond it they give their normal
  world consequence and nothing more.
- **Two reward states only in v1** (report launch scope): *supported*
  (strategy feedback frequent, small predictable celebrations for new atoms)
  and *faded* (world + relational consequence only; strategy feedback
  returns on new strategy, transfer, or misconception correction). Fading is
  per-atom, driven by the learner model's mastery tier; fading is silent —
  never announced as a loss.
- Badges/celebrations: rare, interpretable milestones only (first animal
  unlock, first full week explored) — never per-session, never per-answer.

### D8. Bans (EthicsGuard): rule-based, immutable, tested

A rule-based `EthicsGuard` module encodes the prohibitions as constants no
optimiser or content entry can override:

```text
animalHarmFromAbsence        = false   // nothing decays while closed
careDebtWhileClosed          = false   // no accumulated chores on return
affectionContingentOnScore   = false
lossBasedStreaks             = false   // no streaks of any kind in v1
randomRewardSchedules        = false
publicRankingsOrLeaderboards = false
rewardForDecliningStop       = false
postStopRetentionPrompt      = false
guiltOrUrgencyDialogue       = false   // enforced by string lint, D9
notificationsOrReEngagement  = false   // no Notification API, no nudges
timeLimitedEvents            = false
visibleTimers                = false
remoteTelemetry              = false   // local-first, no analytics
currencyLossForWrongAnswer   = false   // consequences per tiered model only
```

"No punitive streaks" is implemented as **no streak mechanics at all** in v1
(the report permits an optional non-breaking "days explored" history; the
product design doesn't ask for it — leave it out, note it as a possible later
parent-area feature).

### D9. Voice constraints for the game-day loop (input to the style guide)

Final copy belongs to the string review, but these constraints bind it.
Required registers and banned patterns, from the report's script table:

| Moment | Register required | Banned |
|---|---|---|
| Return after a gap | Warm, neutral: "Welcome back. Everyone has been resting." | "We missed you", "they've been waiting", any absence reference with emotional weight |
| Chore invitation | Purpose + bounded choice | Commands, "before you can play", need/pleading |
| Correct answer | Name the relation/strategy | Identity praise ("genius", "the best"), comparison |
| Error | Refer to the arrangement; offer choices | Blame, animal sadness/hunger caused by the answer |
| Refusal | "All right. We can do something else." | "Are you sure? Your animal needs this." |
| Day end / closure | "The animals are settled." Stop and continue equally weighted | Streak language, "don't go", loss framing |
| App close | "Everything is saved. See you another time." | Any come-back-tomorrow inducement |

A **string lint** (unit-testable) scans all player-facing strings for banned
lexemes (miss/missed you, streak, hurry, quick, don't go, waiting for you,
lonely, sad because, last chance, expires) and fails the build on a hit;
false positives are whitelisted explicitly in the lint config.

### D10. Motivation state: minimal, transient, uncertain

Implement a lightweight `MotivationState` (subset of the report's rolling
values, per its restrained launch scope): `sessionEnergy`,
`frustrationProbability`, `boredomProbability`, `interfaceFrictionProbability`,
`healthyStopReadiness` — each 0..1 with an `uncertainty` field, updated from
event patterns (not single events), reset per session, never persisted as a
trait, never shown to the child, and surfaced to the parent area only as
plain-language observations if at all. Pattern→response rules follow the
report's dynamic-pacing table (e.g. two task exits after errors → offer free
play or closure; repeated rapid inaccurate taps → pause input, change
representation; long latency alone → do nothing). Errors from access
difficulties must route to the learner model's competing explanations, never
to "reduce maths level" (accessibility brief owns the adaptation).

### D11. Closure and stopping

- A visible **stop/save control exists in every phase** (pause menu → exit to
  lobby via silent save).
- The natural closure point is the end of Spend/Save: a settled, positive
  day-complete moment offering stop and next-day equally. No reward for
  continuing, no penalty for stopping, ever.
- If `healthyStopReadiness` is high mid-day (fatigue pattern), the world
  offers a soft natural stop ("the animals are settled — you can stop now or
  choose one more thing") at the next phase boundary — never mid-task, never
  more than `closureOffersPerDayMax` times.
- Pressing stop always wins instantly: save, no dialogue, no "are you sure
  your animal…", no retention prompt on next open.

### D12. Telemetry contribution (shape only, local only)

This subsystem emits **Session, Choice, and Closure** event families into the
shared local evidence store (whose overall shape is governed by the
measuring-durable-learning binding): session start/end/child-initiated-stop,
choices shown/selected/declined with pre-choice latency band, closure offers
and their outcomes, plus the reward-policy version active. Raw events roll up
to aggregates after `rawEventRetentionDays`; storage failure never blocks
play; deletion is parent-gated.

---

## Constants

All live in the central tuning registry, learning-side constants separated
from feel-side per the tuning-registry split. **Every value below is a tunable
hypothesis** unless marked structural.

| Constant | Initial value | Rationale |
|---|---|---|
| `dayPhaseTargetMinutes` | morning 6, gatesOpen 4, settlement 2.5, spendSave 2.5 | Sizes content to land the 10–15 min arc; internal only, never displayed. Tunable hypothesis. |
| `choresPerDay` | 4 | Build goal's four chores; spec §9.2 allows 3–6 sequences. Tunable hypothesis. |
| `mathsDecisionsPerDayMin` / `Max` | 6 / 12 | Decision count, not clock, is the pacing unit (spec §9.2). Tunable hypothesis. |
| `newIdeasPerDayMax` | 1 | Spec §9.2: one new idea at most, readiness permitting. Tunable hypothesis. |
| `choiceMenuMinCandidates` | 2 | Report: optimiser picks the menu, child picks the activity. Structural. |
| `invitationReofferMax` | 1 | Soft invitations with strict frequency limits; refusal accepted. Tunable hypothesis. |
| `closureOffersPerDayMax` | 2 | Neutral stop invitations at natural boundaries without nagging. Tunable hypothesis. |
| `visitorCountRange` (by reputation tier) | 3–10 | Husbandry visibly tracks visitor numbers; feel value. Tunable hypothesis. |
| `paymentVariationBand` | ±20% of computed base | Per-visitor texture without a random reward schedule; seeded, reproducible. Tunable hypothesis. |
| `paymentGenerosityBase` | tier-scaled table | Settlement magnitudes must fit the child's current number range (task-generation brief). Tunable hypothesis. |
| `optionalTaskExperienceCap` | 3 effective tasks/day | Caps grinding of visitor-experience boosts. Tunable hypothesis. |
| `strategyFeedbackFadeThreshold` | mastery tier ≥ fluent AND 2 voluntary selections | Per-atom supported→faded transition. Tunable hypothesis. |
| `celebrationMilestonesOnly` | true | Badges rare and interpretable, never per-session. Structural. |
| `frustrationExitThreshold` | 2 task exits after errors | Triggers free-play/closure offer per pacing table. Tunable hypothesis. |
| `boredomFluentRunThreshold` | 3 fluent no-hint responses | Triggers offered (not forced) challenge/representation step-up. Tunable hypothesis. |
| `rawEventRetentionDays` | 7 (aggregates 90) | Report's conservative local storage policy. Tunable hypothesis. |
| `ethicsGuardRules` | all `false` flags of D8 | Immutable prohibitions. Structural — not tunable, by design. |

---

## Data shapes & interfaces

```ts
type DayPhase = 'morning' | 'gatesOpen' | 'settlement' | 'spendSave' | 'dayComplete';

interface GameDayState {
  dayNumber: number;
  phase: DayPhase;
  choresCompleted: ChoreId[];
  choresRemaining: ChoreId[];
  visitorSeed: number;              // deterministic payment/visitor generation
  deferredAtoms: AtomId[];          // due retrievals the director postponed
  resumePoint: SerializedActivityState | null; // quit-anywhere resume
}

interface MotivationState {
  sessionEnergy: Estimate;          // { value: 0..1, uncertainty: 0..1 }
  frustrationProbability: Estimate;
  boredomProbability: Estimate;
  interfaceFrictionProbability: Estimate;
  healthyStopReadiness: Estimate;
}                                    // transient; reset per session; never persisted as trait

interface SessionDirector {
  startDay(profile: ProfileId): GameDayState;
  currentOffers(): ChoiceOffer[];          // >= choiceMenuMinCandidates when possible
  onActivityResolved(evidence: EvidenceRecord): DirectorAction;
  advancePhase(): DayPhase;                // only at phase completion, never by timer
  requestStop(): SaveResult;               // always succeeds immediately, no prompt
  shouldOfferClosure(): boolean;           // phase boundaries only
}

interface ChoiceOffer {
  kind: 'chore' | 'optionalTask' | 'freePlay' | 'stop';
  activityId?: string;
  utility: number;                  // selector score — for logging, never shown
  declinable: true;                 // structural: every offer is declinable
}

interface RewardPolicy {
  rewardFor(evidence: EvidenceRecord, atomState: AtomState):
    { world: WorldConsequence; strategyFeedback?: string; celebration?: MilestoneId };
  state(atom: AtomId): 'supported' | 'faded';
}

interface EthicsGuard {                    // rule-based; consulted, never learned
  vetoDialogue(s: StringKey): boolean;     // backs the string lint at runtime
  vetoAction(a: DirectorAction): boolean;  // e.g. a third closure offer, a re-engagement nudge
  readonly rules: Readonly<EthicsRules>;   // the D8 flags, frozen
}

// Deterministic economy hook (economy subsystem implements; this brief constrains it):
function computeVisitorPayment(farm: HusbandryScore, visitor: VisitorArchetype,
                               seed: number, currency: CurrencyDef): Money; // pure

// Event families emitted to the local evidence store:
interface SessionEvent  { type: 'start'|'end'|'childStop'; dayNumber: number; phase: DayPhase; ts: number }
interface ChoiceEvent   { offered: ChoiceOffer[]; selected?: string; declined: boolean; latencyBand: LatencyBand }
interface ClosureEvent  { offered: boolean; accepted: boolean; phase: DayPhase }
```

Interface obligations on other subsystems:
- **Scheduler** exposes due atoms as *proposals*; the director may defer.
- **Chore/minigame registry** entries carry `intrinsicIntegrationNote`,
  `freePlayFollowUp` and estimated decision count (for pacing).
- **Economy** implements `computeVisitorPayment` as a pure seeded function.
- **All player-facing strings** flow through the lint-checked string table.
- **Save system** supports mid-activity `resumePoint` serialization.

## Acceptance checks

Unit-testable unless marked (manual):

1. **Absence safety:** advance system clock 1 day / 1 week / 1 month; load
   the save → identical world state, no accumulated chores, greeting string
   is from the warm-neutral set, zero references to absence duration.
2. **Quit-anywhere:** serialize/deserialize `GameDayState` mid-chore,
   mid-minigame, mid-settlement → resume at the exact `resumePoint`; no loss
   dialogue on reopen.
3. **Stop always wins:** `requestStop()` during every phase and activity
   state returns a successful save with no intervening prompt; no
   `ClosureEvent` or dialogue fires after it.
4. **No maths gate:** simulated player who answers every task wrong still
   completes every chore via the hint ladder and reaches gates-open,
   settlement and spend/save; free interactions are invocable in all phases.
5. **Deterministic payments:** `computeVisitorPayment` returns identical
   output for identical (farm, visitor, seed, currency); variation stays
   within `paymentVariationBand`; no `Math.random()` in the payment path.
6. **Grinding cap:** repeating a mastered optional task beyond
   `optionalTaskExperienceCap` yields world consequence but zero further
   experience/payment effect.
7. **String lint:** banned-lexeme scan over the full string table passes;
   test fixtures prove the lint catches seeded violations.
8. **EthicsGuard immutability:** rules object is frozen; `vetoAction` blocks
   a third closure offer, any notification-scheduling action, and any
   dialogue key flagged by the lint.
9. **No timers:** no player-facing DOM/canvas element renders elapsed or
   remaining time; latency capture exists only in evidence records. (Static
   check + screenshot review in phase 4–5.)
10. **Reward fade:** drive an atom to fluent + 2 voluntary selections →
    `RewardPolicy.state` becomes 'faded'; no "you no longer get X" string is
    emitted; world consequence unchanged.
11. **Menu not mandate:** every `currentOffers()` call during normal play
    returns ≥ 2 candidates (or free play + stop at minimum); all offers have
    `declinable: true`.
12. **Choice/closure telemetry:** declining all offers, accepting a closure,
    and child-stop each produce correctly shaped local events; disabling the
    event store does not block play.
13. **Pacing envelope** (manual/playtest per the verification checklist): a full day
    lands in 10–15 minutes with `mathsDecisionsPerDayMin..Max` decisions.

## Traps

Things the report explicitly forbids — do not do these, even "just for v1":

- **No disguised worksheet:** never bolt a quiz onto a fun action; if the
  maths could be removed and the animation still makes sense, the mechanic
  is wrong (D2 test).
- **No care-first hard gate:** never lock petting/interaction behind chore
  completion; never let "gates closed" become "fun withheld until sums done".
- **No guilt or need decay:** animals never sick/sad/hungry/gone because the
  child was away; no care debt accumulates while the app is closed; no
  "the animals missed you".
- **No coercive re-engagement:** no notifications, no expiring rewards, no
  time-limited events, no come-back-tomorrow inducements, no retention
  prompt after stop is pressed.
- **No random reward schedules:** no loot boxes, no variable-ratio payouts,
  no mystery rewards; payments are legible consequences of visible care.
- **No streaks:** no loss-based streaks at all; no daily-open pressure.
- **No affection contingent on performance:** correctness changes activities
  and consequences, never warmth.
- **No engagement maximisation:** never tune or optimise for session length
  or daily opens; time-on-task is not a success metric — voluntary return,
  recovery and healthy stopping are.
- **No identity praise or comparison:** feedback names strategies and
  arrangements, not "clever"/"best"; no leaderboards or rankings ever.
- **No trait labels from state estimates:** motivation values are transient
  interaction states with uncertainty, never "this child is unmotivated",
  never a diagnosis, never persisted as personality.
- **No treating every pause or error as distress:** respond to patterns
  (two-plus signals), never single events; long thoughtful latency must not
  auto-simplify the task.
- **No punishing the stop control:** the child pressing stop is a preference
  to honour, not a churn signal to fight.
