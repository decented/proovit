/**
 * SessionDirector — the game-day state machine (motivation brief D1–D6,
 * D10–D11; architecture "game-day loop").
 *
 * One session = one game-day = four phases in FIXED order:
 *   morning → gatesOpen → settlement → spendSave → dayComplete
 *
 * Structural guarantees encoded here, not left to callers:
 *  - Phases advance ONLY on completion, never by timer (no clock input).
 *  - Every offer menu has ≥ choiceMenuMinCandidates and every offer is
 *    declinable; stop is present in every phase and always wins instantly.
 *  - Chores cannot be failed: completion is recorded regardless of the
 *    maths outcome (the hint ladder resolves the maths — brief D3).
 *  - Quit-anywhere: GameDayState is plain JSON-serialisable data; the
 *    ResumePoint travels inside it.
 *  - Nothing decays with absence: startDay builds a fresh day from the day
 *    number alone; there is no "time since last play" input at all. The
 *    calendar date it is handed is only a label for WHICH day this is (a
 *    new day starts when the date moves on, N-56, see calendarDay.ts) —
 *    never a measure of how long anyone was away.
 *
 * All state transitions are pure (state in → state out); the orchestrator
 * owns persistence.
 */

import type {
  AnimalDef,
  ChoiceOffer,
  ChoreId,
  ChoreState,
  DayPhase,
  EvidenceRecord,
  GameDayState,
  ProfileId,
  ResumePoint,
  SessionMotivationState,
  SettlementState,
  StringKey,
} from '@core/types';
import { readyForVisitors, unswept } from './paths';
import type { SessionDirector } from '@core/ports';
import { hash32 } from '@core/rng';
import { isIndependentSuccess } from '@core/evidence/independence';
import { learning } from '@tuning/index';
import { tickConsequencesAfterActivity } from '../economy/consequences';

// TODO(feel): healthyStopReadiness level at which a closure offer feels right is
// a pacing decision — mechanism here, value to move into tuning.
const CLOSURE_READINESS_THRESHOLD = 0.5;

// TODO(feel): how clean the farm feels at wake-up is a feel decision.
const MORNING_CLEANLINESS_BASELINE = 0.7;

/** Fixed care-chore vocabulary — every pen needs each of these, every day. */
const CARE_CHORES: readonly ChoreId[] = ['feeding', 'water', 'mucking-out'];

/**
 * Starter habitats. These are the REAL habitat ids the world and app layers
 * key on (`habitat:<id>` interactables, cleanliness map, animal registry
 * `habitat` field) — never species ids. The orchestrator passes the full
 * unlocked list once the pond is built.
 */
// A new farm opens with two pens (progression slice 1); later pens join the
// matrix as their animals arrive.
const STARTER_HABITATS: readonly string[] = ['goat-pen', 'chicken-coop'];

/** Habitats whose birds lay — egg collection happens here every day. */
const STARTER_EGG_HABITATS: readonly string[] = ['chicken-coop'];

/**
 * The full morning matrix: every habitat needs feeding, water and mucking
 * out every day, and every laying habitat has eggs to collect every day.
 * Habitat-major order (all of one pen's work together), with the starting
 * pen rotating by day so the board doesn't always open on the goats.
 */
export function buildChores(
  dayNumber: number,
  penList: readonly string[] = STARTER_HABITATS,
  eggHabitats: readonly string[] = STARTER_EGG_HABITATS,
  /** A pen's own jobs in place of feed, water and muck out (the brooder). */
  ownJobs: Readonly<Record<string, readonly ChoreId[]>> = {},
): ChoreState[] {
  // Two kinds of animal in one pen (hens and the cockerel) are one row of jobs.
  const habitats = [...new Set(penList)];
  const start = (dayNumber - 1) % Math.max(1, habitats.length);
  const ordered = [...habitats.slice(start), ...habitats.slice(0, start)];
  const chores: ChoreState[] = [];
  for (const habitat of ordered) {
    for (const choreId of ownJobs[habitat] ?? CARE_CHORES) {
      chores.push({ choreId, habitat, status: 'available', invitationsShown: 0 });
    }
    if (eggHabitats.includes(habitat)) {
      chores.push({ choreId: 'egg-collection', habitat, status: 'available', invitationsShown: 0 });
    }
  }
  return chores;
}

/** An occupied home has the same jobs whether it opened today or earlier. */
export function choresForResidents(dayNumber: number, residents: readonly AnimalDef[]): ChoreState[] {
  const habitats = residents.map(def => def.habitat);
  const layers = residents.filter(def => def.care.producesEggs).map(def => def.habitat);
  const ownJobs = Object.fromEntries(residents.flatMap(def => def.care.jobs ? [[def.habitat, def.care.jobs]] : []));
  return buildChores(dayNumber, habitats, layers, ownJobs);
}

/** Keep work already done. Once the gates are ready, new jobs wait until tomorrow. */
export function addHomeChores(day: GameDayState, def: AnimalDef): GameDayState {
  if (day.phase !== 'morning' || readyForVisitors(day) || day.chores.some(c => c.habitat === def.habitat)) return day;
  return { ...day, chores: [...day.chores, ...choresForResidents(day.dayNumber, [def])] };
}

export interface SessionDirectorDeps {
  /** Last completed day number for the profile (0 for a new farm). */
  lastDayNumber?: (profileId: ProfileId) => number;
}

export function createSessionDirector(deps: SessionDirectorDeps = {}): SessionDirector {
  const lastDay = deps.lastDayNumber ?? (() => 0);

  return {
    startDay(profileId: ProfileId, calendarDate?: string): GameDayState {
      const dayNumber = lastDay(profileId) + 1;
      return {
        ...(calendarDate ? { calendarDate } : {}),
        dayNumber,
        phase: 'morning',
        chores: buildChores(dayNumber),
        // Deterministic per profile+day: payments are reproducible (D7).
        visitorSeed: hash32(`${profileId}:day:${dayNumber}`),
        // The keeper opens the visitor gate after morning care.
        gateOpen: false,
        deferredCues: [],
        mathsDecisionsMade: 0,
        momentsEnjoyed: 0,
        cleanliness: MORNING_CLEANLINESS_BASELINE,
        optionalTasksDone: 0,
        closureOffersMade: 0,
        pendingConsequences: [],
        settlement: null,
        resumePoint: null,
      };
    },

    currentOffers(day: GameDayState): readonly ChoiceOffer[] {
      return offersFor(day);
    },

    onActivityResolved(day: GameDayState, record: EvidenceRecord): GameDayState {
      const scored = record.response.scored ? 1 : 0;
      // Nudge delays count down per completed activity (feedback D11).
      const ticked = tickConsequencesAfterActivity(day);
      return {
        ...ticked,
        mathsDecisionsMade: day.mathsDecisionsMade + scored,
      };
    },

    advancePhase(day: GameDayState): GameDayState {
      if (!phaseComplete(day)) return day;
      const next = nextPhase(day.phase);
      if (next === day.phase) return day;
      return { ...day, phase: next };
    },

    shouldOfferClosure(day: GameDayState, motivation: SessionMotivationState): boolean {
      // Phase boundaries only (callers invoke at boundaries); capped per day.
      if (day.closureOffersMade >= learning.session.closureOffersPerDayMax) return false;
      if (day.phase === 'dayComplete') return false; // day-complete IS the closure
      return motivation.healthyStopReadiness >= CLOSURE_READINESS_THRESHOLD;
    },
  };
}

// ---------------------------------------------------------------------------
// Phase machinery
// ---------------------------------------------------------------------------

const PHASES: readonly DayPhase[] = [
  'morning',
  'gatesOpen',
  'settlement',
  'spendSave',
  'dayComplete',
];

export function nextPhase(phase: DayPhase): DayPhase {
  const i = PHASES.indexOf(phase);
  return PHASES[Math.min(i + 1, PHASES.length - 1)]!;
}

/**
 * Completion conditions (structural, never a timer):
 *  - morning: every pen cared for and yesterday’s litter cleared. Chores always complete once engaged (hint
 *    ladder), so this is engagement, never a maths gate.
 *  - gatesOpen / spendSave: child-driven — leaving is the completion.
 *  - settlement: the value box has been totalled.
 *  - dayComplete: terminal.
 */
export function phaseComplete(day: GameDayState): boolean {
  switch (day.phase) {
    case 'morning':
      return readyForVisitors(day);
    case 'gatesOpen':
      return true;
    case 'settlement':
      return day.settlement?.completed === true;
    case 'spendSave':
      return true;
    case 'dayComplete':
      return false;
  }
}

// ---------------------------------------------------------------------------
// Choice offers (D5: the optimiser selects the menu, the child selects)
// ---------------------------------------------------------------------------

const STOP_OFFER: ChoiceOffer = {
  kind: 'stop',
  labelKey: 'common.action.stop',
  utility: 0.2,
  declinable: true,
};

const FREE_PLAY_OFFER: ChoiceOffer = {
  kind: 'freePlay',
  labelKey: 'session.freeplay.label',
  utility: 0.3,
  declinable: true,
};

function offersFor(day: GameDayState): readonly ChoiceOffer[] {
  const offers: ChoiceOffer[] = [];

  if (day.phase === 'morning') {
    for (const [i, chore] of day.chores.entries()) {
      if (chore.status === 'done') continue;
      // Soft invitations with a strict re-offer limit; the chore stays
      // available on the care board even when no longer offered (D3).
      if (chore.invitationsShown > learning.session.invitationReofferMax) continue;
      offers.push({
        kind: 'chore',
        choreId: chore.choreId,
        habitat: chore.habitat,
        labelKey: `chore.${chore.choreId}.invite`,
        utility: 0.9 - i * 0.02, // simple order preference — logged, never shown
        declinable: true,
      });
    }
  }

  if (day.phase === 'gatesOpen') {
    const capped = day.optionalTasksDone >= learning.session.optionalTaskExperienceCap;
    // Beyond the cap the tasks remain (world consequence only) but the
    // selector stops promoting them — grinding is structurally pointless.
    if (unswept(day).length) offers.push(
      {
        kind: 'optionalTask',
        activityId: 'tidy-paths',
        labelKey: 'session.optional.tidy',
        utility: capped ? 0.25 : 0.7,
        declinable: true,
      },
    );
    if (!day.visitorWaterDone && !day.volunteerWater) offers.push(
      {
        kind: 'optionalTask',
        activityId: 'top-up-water',
        labelKey: 'session.optional.water',
        utility: capped ? 0.25 : 0.65,
        declinable: true,
      },
    );
  }

  if (day.phase === 'settlement') {
    offers.push({
      kind: 'optionalTask',
      activityId: 'open-value-box',
      labelKey: 'settlement.open.invite',
      utility: 0.9,
      declinable: true,
    });
  }

  if (day.phase === 'spendSave') {
    offers.push(
      {
        kind: 'optionalTask',
        activityId: 'visit-shop',
        labelKey: 'shop.visit.invite',
        utility: 0.6,
        declinable: true,
      },
      {
        kind: 'optionalTask',
        activityId: 'visit-wholesaler',
        labelKey: 'wholesaler.visit.invite',
        utility: 0.6,
        declinable: true,
      },
    );
  }

  if (day.phase === 'dayComplete') {
    // Stop and staying to play are equally weighted, structurally (D11).
    // There is no next-day offer: a new farm day starts only when the
    // calendar date moves on (N-56).
    return [
      { ...STOP_OFFER, labelKey: 'session.daycomplete.stop', utility: 0.5 },
      { ...FREE_PLAY_OFFER, utility: 0.5 },
    ];
  }

  // Free play and stop are legitimate in every phase (D3/D6); they also
  // guarantee the ≥ choiceMenuMinCandidates floor structurally.
  offers.push(FREE_PLAY_OFFER, STOP_OFFER);
  return offers;
}

/** Record that a set of offers was actually shown (invitation counting). */
export function noteOffersShown(day: GameDayState, offers: readonly ChoiceOffer[]): GameDayState {
  const offered = new Set(
    offers.filter((o) => o.kind === 'chore').map((o) => `${o.choreId}@${o.habitat ?? ''}`),
  );
  if (offered.size === 0) return day;
  return {
    ...day,
    chores: day.chores.map((c) =>
      offered.has(`${c.choreId}@${c.habitat}`) || offered.has(`${c.choreId}@`)
        ? { ...c, invitationsShown: c.invitationsShown + 1 }
        : c,
    ),
  };
}

// ---------------------------------------------------------------------------
// Day-state helpers (pure; used by the orchestrator)
// ---------------------------------------------------------------------------

export function startChore(day: GameDayState, choreId: ChoreId, habitat?: string): GameDayState {
  return setChoreStatus(day, choreId, 'inProgress', habitat);
}

/**
 * Chores cannot be failed (D3): completion is recorded regardless of the
 * maths path taken — hinted, demonstrated, or clean.
 */
export function completeChore(day: GameDayState, choreId: ChoreId, habitat?: string): GameDayState {
  return setChoreStatus(day, choreId, 'done', habitat);
}

/**
 * A day's chores are keyed by (choreId, habitat) — the matrix has one card
 * per pen per chore. Omitting the habitat touches every pen's card for that
 * chore (legacy callers and tests).
 */
function setChoreStatus(
  day: GameDayState,
  choreId: ChoreId,
  status: ChoreState['status'],
  habitat?: string,
): GameDayState {
  return {
    ...day,
    chores: day.chores.map((c) =>
      c.choreId === choreId && (habitat === undefined || c.habitat === habitat)
        ? { ...c, status }
        : c,
    ),
  };
}

export function setResumePoint(day: GameDayState, resumePoint: ResumePoint | null): GameDayState {
  return { ...day, resumePoint };
}

/**
 * Self-heal for persisted day states (run on every resume).
 *
 * Older builds advanced to 'settlement' on opening the value box, so a save
 * could be stranded mid-settlement with no overlay to finish it — a one-way
 * trap. The phase now advances only on confirm, and any stranded save is
 * returned to a playable state here:
 *  - phase 'settlement' without a totalled box → back to 'gatesOpen' (the
 *    value box rebuilds the settlement deterministically from the day seed);
 *  - phase 'settlement' with a totalled box → forward to 'spendSave'.
 */
export function healDayState(day: GameDayState): GameDayState {
  if (day.phase !== 'settlement') return day;
  if (day.settlement?.completed === true) return { ...day, phase: 'spendSave' };
  return { ...day, phase: 'gatesOpen', settlement: null };
}

export function attachSettlement(day: GameDayState, settlement: SettlementState): GameDayState {
  return { ...day, settlement };
}

export function recordMoment(day: GameDayState): GameDayState {
  return { ...day, momentsEnjoyed: day.momentsEnjoyed + 1 };
}

export function recordOptionalTask(day: GameDayState): GameDayState {
  return { ...day, optionalTasksDone: day.optionalTasksDone + 1 };
}

export function setCleanliness(day: GameDayState, cleanliness: number): GameDayState {
  return { ...day, cleanliness: Math.min(1, Math.max(0, cleanliness)) };
}

export function noteClosureOffered(day: GameDayState): GameDayState {
  return { ...day, closureOffersMade: day.closureOffersMade + 1 };
}

/**
 * The day's handwork card (G-16): ONE morning job that is pure doing — no
 * maths task mounts for it, ever, whatever the day's mood. The morning stops
 * being ten maths tasks in a row without the curriculum losing anything.
 *
 * v1 policy: the mucking-out card, rotating across pens by day, because its
 * physical act (the shovel in the pen, the straw after) already exists and
 * is already fun. Widening handwork to other chores is a playtest question,
 * not a code question — the designation is a pure function of the day, so
 * the policy can change without touching a save.
 */
export function handworkChoreFor(
  day: GameDayState,
): { choreId: ChoreId; habitat: string } | null {
  const muck = day.chores.filter((c) => c.choreId === 'mucking-out');
  if (muck.length === 0) return null;
  const pick = muck[(day.dayNumber - 1) % muck.length]!;
  return { choreId: pick.choreId, habitat: pick.habitat };
}

/** True when (choreId, habitat) is the day's designated handwork card. */
export function isHandworkChore(
  day: GameDayState,
  choreId: ChoreId,
  habitat: string,
): boolean {
  const hand = handworkChoreFor(day);
  return hand != null && hand.choreId === choreId && hand.habitat === habitat;
}

/** The director may postpone a due retrieval when friction is unresolved (D4). */
export function deferCue(day: GameDayState, cueItemId: string): GameDayState {
  if (day.deferredCues.includes(cueItemId)) return day;
  return { ...day, deferredCues: [...day.deferredCues, cueItemId] };
}

/** Should the next chore skip its maths decision for now? Pattern-based. */
export function shouldDeferMaths(
  day: GameDayState,
  motivation: SessionMotivationState,
): boolean {
  if (day.mathsDecisionsMade >= learning.session.mathsDecisionsPerDayMax) return true;
  return motivation.frustrationProxy >= 1;
}

/**
 * A hands-only chore settles the frustration pattern (G-16): the child just
 * did calm, capable work with nothing to get wrong, so the failure RUN is
 * over and the counter starts fresh. This keeps the deferral one chore's
 * worth of breathing room — never a maths-free rest of the day; a fresh
 * pattern of struggle re-opens it. Help history and the activity window are
 * kept ('worked', not 'clean-success': physical work is not fluency
 * evidence, so it also breaks any boredom run).
 */
export function settleAfterHandwork(m: SessionMotivationState): SessionMotivationState {
  const recentActivityKinds = [...m.recentActivityKinds, 'worked' as const].slice(-10);
  return {
    ...m,
    repeatedFailures: 0,
    frustrationProxy: 0,
    boredomProxy: 0,
    healthyStopReadiness: 0,
    recentActivityKinds,
  };
}

export interface StopResult {
  ok: true;
  day: GameDayState;
}

/**
 * Stop always wins, instantly (D11): no prompt, no dialogue, no closure
 * event may follow. The day state is returned unchanged for silent saving;
 * the greeting on return never references the gap (see greetingKey).
 */
export function requestStop(day: GameDayState): StopResult {
  return { ok: true, day };
}

/**
 * Greeting on return — deliberately IGNORES how long the child was away.
 * One warm-neutral key for a day, a week, a month (absence-safety check).
 */
export function greetingKey(
  _lastPlayedUtc: number | null,
  _nowUtc: number,
): StringKey {
  return 'common.welcome.back';
}

// ---------------------------------------------------------------------------
// Motivation state (D10: minimal, transient, pattern-based, never a trait)
// ---------------------------------------------------------------------------

export function createMotivationState(): SessionMotivationState {
  return {
    repeatedFailures: 0,
    helpRequests: 0,
    frustrationProxy: 0,
    boredomProxy: 0,
    healthyStopReadiness: 0,
    recentActivityKinds: [],
  };
}

/**
 * Updates from EVENT PATTERNS, never single events: a lone error or a long
 * thoughtful pause changes nothing. Reset each game-day, never persisted.
 */
export function updateMotivation(
  m: SessionMotivationState,
  record: EvidenceRecord,
): SessionMotivationState {
  const exitedAfterError =
    record.response.completionState === 'exited' && !record.response.correct;
  // A decline (G-13) is frustration only when support had already been
  // delivered — the child was struggling and put it down. A cold decline is
  // not-confident or not-interested: the learner model's question, not the
  // frustration proxy's.
  const declinedAfterStruggle =
    record.response.completionState === 'declined' && record.support.hints.length > 0;
  const repeatedFailures =
    m.repeatedFailures + (exitedAfterError || declinedAfterStruggle ? 1 : 0);

  const requestedHints = record.support.hints.filter((h) => h.requested).length;
  const helpRequests = m.helpRequests + requestedHints;

  const declined = record.response.completionState === 'declined';
  const clean = isIndependentSuccess(record);
  const recentActivityKinds = [
    ...m.recentActivityKinds,
    declined ? 'declined' : clean ? 'clean-success' : 'worked',
  ].slice(-10);
  let cleanRun = 0;
  for (let i = recentActivityKinds.length - 1; i >= 0; i--) {
    if (recentActivityKinds[i] === 'clean-success') cleanRun++;
    else break;
  }

  const frustrationProxy = Math.min(
    1,
    repeatedFailures / learning.session.frustrationExitThreshold,
  );
  const boredomProxy = Math.min(1, cleanRun / learning.session.boredomFluentRunThreshold);
  // TODO(feel): blend weights are a pacing-feel decision; pattern logic stands.
  const healthyStopReadiness = Math.min(1, 0.5 * frustrationProxy + 0.5 * boredomProxy);

  return {
    repeatedFailures,
    helpRequests,
    frustrationProxy,
    boredomProxy,
    healthyStopReadiness,
    recentActivityKinds,
  };
}
