/**
 * Exponential stability model — pure functions over ItemState + EvidenceRecord.
 *
 * Implements the adaptive-retrieval brief D2–D9 verbatim:
 *   R(Δdays, S) = decayBase ^ (Δdays / max(S, minStabilityDays))
 *   interval    = S × ln(target) / ln(decayBase)
 * with the quality ladder (D7), the RT factor over per-child median/MAD
 * baselines of ln(rt) per input-mode × interaction class (D6, cold-start
 * neutral), the difficulty/stability update with growth/lapse clamps (D8),
 * post-error damping, initial encoding (D9) and the bounded sibling prior (D2).
 *
 * Headless and deterministic: no Date, no Math.random — time comes from the
 * evidence record / caller, jitter from a seeded hash (`deterministicJitter`).
 * All constants flow from the tuning registry via the default config args.
 */

import type { EvidenceRecord, ItemState, OutcomeSummary, SchedulerMasteryState } from '@core/types';
import { DAY_MS, dateStamp } from '@core/clock';
import { isIndependentOutcome, isIndependentSuccess } from '@core/evidence/independence';
import { deterministicJitter } from '@core/rng';
import {
  evidenceTuning,
  schedulerTuning,
  type EvidenceTuning,
  type SchedulerTuning,
} from './config';

/**
 * Rolling recent-outcome window per item. Local structural constant: the
 * tuning registry has no entry for it. 20 is the smallest window that lets the
 * durable-mastery evidence (6 delayed successes) and the last-5 failure check
 * both be computed from the window.
 */
export const RECENT_OUTCOMES_WINDOW = schedulerTuning.recentOutcomesWindow;

export function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

/** Seeing a worked answer or completing guided practice shortens the next
 * recall gap, without moving the scored review, due date or stability.
 * Older saves also distinguish successful assisted work from a decline. */
function lastExposureAt(state: ItemState): number | null {
  let last = state.lastScoredReviewAt;
  if (state.lastTeachingAt != null && Number.isFinite(state.lastTeachingAt)) {
    return Math.max(last ?? 0, state.lastTeachingAt);
  }
  for (let i = state.recentOutcomes.length - 1; i >= 0; i--) {
    const outcome = state.recentOutcomes[i]!;
    if (outcome.scored) break;
    if (outcome.correct && outcome.hinted && Number.isFinite(outcome.atUtc)) last = Math.max(last ?? 0, outcome.atUtc);
  }
  return last;
}

/** Take this snapshot when the question opens and recheck it at commit. */
export function recallIntervalSeconds(state: ItemState | undefined, now: number): number | null {
  const at = state && lastExposureAt(state);
  return at == null ? null : Math.max(0, (now - at) / 1000);
}

// ---------------------------------------------------------------------------
// Recall & intervals (D3, D5)
// ---------------------------------------------------------------------------

export function predictRecall(
  state: ItemState,
  nowUtc: number,
  cfg: SchedulerTuning = schedulerTuning,
): number {
  const s = Math.max(state.stabilityDays, cfg.minStabilityDays);
  const last = state.lastScoredReviewAt;
  const elapsedDays = last == null ? 0 : Math.max(0, (nowUtc - last) / DAY_MS);
  const r = Math.pow(cfg.decayBase, elapsedDays / s);
  return clamp(r, cfg.recallClamp[0], cfg.recallClamp[1]);
}

export interface RecentRates {
  errorRate: number;
  hintRate: number;
  scoredCount: number;
}

export function recentRates(state: ItemState): RecentRates {
  const scored = state.recentOutcomes.filter((o) => o.scored);
  if (scored.length === 0) return { errorRate: 0, hintRate: 0, scoredCount: 0 };
  const errors = scored.filter((o) => !o.correct).length;
  const hinted = scored.filter((o) => o.hinted).length;
  return {
    errorRate: errors / scored.length,
    hintRate: hinted / scored.length,
    scoredCount: scored.length,
  };
}

/** D5: the per-item review target, elevated for new/error-heavy items or low-stress mode. */
export function targetRecallFor(
  state: ItemState,
  lowStress: boolean,
  cfg: SchedulerTuning = schedulerTuning,
): number {
  const isNew = state.masteryState === 'unseen' || state.masteryState === 'encoding';
  const rates = recentRates(state);
  if (
    lowStress ||
    isNew ||
    rates.errorRate > cfg.errorRateThreshold ||
    rates.hintRate > cfg.hintRateThreshold
  ) {
    return cfg.elevatedTargetRecall;
  }
  return cfg.targetRecall;
}

/** Interval inversion (D3), pre-jitter and pre post-error cap — for the identity tests. */
export function rawIntervalDays(
  state: ItemState,
  lowStress: boolean,
  cfg: SchedulerTuning = schedulerTuning,
): number {
  const target = targetRecallFor(state, lowStress, cfg);
  const s = Math.max(state.stabilityDays, cfg.minStabilityDays);
  const interval = (s * Math.log(target)) / Math.log(cfg.decayBase);
  return clamp(interval, cfg.minStabilityDays, cfg.maxIntervalDays);
}

function lastScoredOutcome(state: ItemState): OutcomeSummary | null {
  for (let i = state.recentOutcomes.length - 1; i >= 0; i--) {
    const o = state.recentOutcomes[i]!;
    if (o.scored) return o;
  }
  return null;
}

/**
 * Full next interval: inversion + post-error cap (D10.4) + deterministic
 * jitter seeded from (profileId, cueItemId, reviewCount) — never Math.random.
 */
export function nextIntervalDays(
  state: ItemState,
  lowStress: boolean,
  _nowUtc: number,
  cfg: SchedulerTuning = schedulerTuning,
): number {
  let interval = rawIntervalDays(state, lowStress, cfg);
  const last = lastScoredOutcome(state);
  if (last && !last.correct) {
    interval = Math.min(interval, cfg.postErrorMaxIntervalDays);
  }
  const jitter = deterministicJitter(
    `${state.profileId}|${state.cueItemId}|${state.reviewCount}`,
    cfg.intervalJitterRange,
  );
  return clamp(interval * jitter, cfg.minStabilityDays, cfg.maxIntervalDays);
}

// ---------------------------------------------------------------------------
// Response-time baselines (D6) — per-child median/MAD of ln(rt) per
// input-mode × interaction-demand class. Accuracy always dominates.
// ---------------------------------------------------------------------------


export interface RtBaselines {
  /** key `${inputMode}|${interactionDemand}` → ln(rt_ms) samples, oldest first */
  samples: Map<string, number[]>;
}

export function createRtBaselines(): RtBaselines {
  return { samples: new Map() };
}

export function rtKeyFor(record: EvidenceRecord): string {
  return `${record.interaction.adaptation.inputMode}|${record.interaction.latency.interactionDemand}`;
}

/** Active response time in ms (decision + execution; exclusions already applied upstream). */
export function activeRtMs(record: EvidenceRecord): number {
  return record.interaction.latency.decisionMs + record.interaction.latency.executionMs;
}

/**
 * Eligibility (D6): uninterrupted, independent first tries only.
 * Returns ln(rt) or null.
 */
export function eligibleLnRt(record: EvidenceRecord): number | null {
  if (!isIndependentSuccess(record) || record.interaction.latency.interrupted) return null;
  const rt = activeRtMs(record);
  if (!Number.isFinite(rt) || rt <= 0) return null;
  return Math.log(rt);
}

function median(sorted: readonly number[]): number {
  const n = sorted.length;
  const mid = n >> 1;
  return n % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * z for this response against the child's own baseline, or null while the
 * baseline is cold (< rtMinObservations eligible samples for this key).
 */
export function rtZ(
  baselines: RtBaselines,
  key: string,
  lnRt: number,
  cfg: SchedulerTuning = schedulerTuning,
): number | null {
  const samples = baselines.samples.get(key);
  if (!samples || samples.length < cfg.rtMinObservations) return null;
  const sorted = [...samples].sort((a, b) => a - b);
  const med = median(sorted);
  const deviations = sorted.map((v) => Math.abs(v - med)).sort((a, b) => a - b);
  const mad = median(deviations);
  const scale = Math.max(cfg.rtMadFloor, cfg.rtMadScale * mad);
  return (lnRt - med) / scale;
}

/** Record an eligible observation (call AFTER computing z for the same record). */
export function observeRt(
  baselines: RtBaselines,
  record: EvidenceRecord,
  cfg: SchedulerTuning = schedulerTuning,
): void {
  const lnRt = eligibleLnRt(record);
  if (lnRt == null) return;
  const key = rtKeyFor(record);
  const list = baselines.samples.get(key) ?? [];
  list.push(lnRt);
  if (list.length > cfg.rtSampleCap) list.shift();
  baselines.samples.set(key, list);
}

/** RT factor for a SUCCESSFUL update only (D6). Neutral 1.0 when z is null. */
export function rtFactorFor(z: number | null, cfg: SchedulerTuning = schedulerTuning): number {
  if (z == null) return 1.0;
  const f = 1 - cfg.rtPenaltySlope * Math.max(0, z) + cfg.rtBonusSlope * Math.max(0, -z);
  return clamp(f, cfg.rtFactorClamp[0], cfg.rtFactorClamp[1]);
}

// ---------------------------------------------------------------------------
// Item creation (D2 sibling prior, D9 encoding start)
// ---------------------------------------------------------------------------

export function initItemState(
  args: {
    profileId: string;
    cueItemId: string;
    familyId: string;
    atomId: string;
    difficultyDefault: number;
    /** D2: a sibling cue in the same family is already Secure+ → bounded prior. */
    siblingSecure?: boolean;
  },
  cfg: SchedulerTuning = schedulerTuning,
): ItemState {
  return {
    profileId: args.profileId,
    cueItemId: args.cueItemId,
    familyId: args.familyId,
    atomId: args.atomId,
    stabilityDays: args.siblingSecure ? cfg.siblingPriorStabilityDays : cfg.minStabilityDays,
    difficulty: clamp(args.difficultyDefault, cfg.difficultyClamp[0], cfg.difficultyClamp[1]),
    masteryState: 'unseen',
    lastScoredReviewAt: null,
    nextDueAt: null,
    reviewCount: 0,
    unhintedSuccessDates: [],
    recentOutcomes: [],
    teachingMode: false,
  };
}

// ---------------------------------------------------------------------------
// Mastery states (D11) — evidence thresholds from tuning
// ---------------------------------------------------------------------------

interface ScoredEvent {
  atUtc: number;
  correct: boolean;
  independent: boolean;
  gapMs: number | null; // time since the previous scored outcome (null for the first in window)
}

function scoredEvents(outcomes: readonly OutcomeSummary[]): ScoredEvent[] {
  const events: ScoredEvent[] = [];
  let prev: number | null = null;
  for (const o of outcomes) {
    if (!o.scored) continue;
    events.push({
      atUtc: o.atUtc,
      correct: o.correct,
      independent: isIndependentOutcome(o),
      gapMs: prev == null ? null : Math.min(o.atUtc - prev, o.recallGapMs ?? Infinity),
    });
    prev = o.atUtc;
  }
  return events;
}

function spanDays(dates: readonly number[]): number {
  if (dates.length < 2) return 0;
  return (Math.max(...dates) - Math.min(...dates)) / DAY_MS;
}

/**
 * D11 mastery-state derivation. Same-day massed successes can never reach
 * Consolidating or above: the evidence requires DELAYED successes (gap ≥ the
 * delayed-recall threshold) across distinct dates.
 */
export function computeMasteryState(
  state: Pick<
    ItemState,
    'stabilityDays' | 'masteryState' | 'unhintedSuccessDates' | 'recentOutcomes'
  >,
  cfg: SchedulerTuning = schedulerTuning,
  evCfg: EvidenceTuning = evidenceTuning,
): SchedulerMasteryState {
  if (state.masteryState === 'unseen' || state.masteryState === 'encoding') {
    return state.masteryState;
  }
  const s = state.stabilityDays;
  const delayedMs = evCfg.delayedRecallMinIntervalS * 1000;
  const events = scoredEvents(state.recentOutcomes);

  // Window-derived delayed successes (hinted allowed — Consolidating evidence).
  const delayedSuccesses = events.filter(
    (e) => e.correct && e.gapMs != null && e.gapMs >= delayedMs,
  );
  const delayedDates = new Set(delayedSuccesses.map((e) => dateStamp(e.atUtc)));

  // Persistent unhinted delayed-success dates (distinct) — Secure/Durable evidence.
  const unhintedDates = state.unhintedSuccessDates;

  const lastFive = events.slice(-5);
  const recentFailures = lastFive.filter((e) => !e.correct).length;

  const longGapSuccess = events.some(
    (e) => e.independent && e.gapMs != null && e.gapMs >= cfg.durableLongGapDays * DAY_MS,
  );

  const consolidating =
    s >= cfg.masteryLearningMaxStabilityDays &&
    delayedSuccesses.length >= cfg.consolidatingDelayedSuccesses &&
    delayedDates.size >= cfg.consolidatingDistinctDates;

  const secure =
    s >= cfg.masterySecureStabilityDays &&
    unhintedDates.length >= cfg.secureUnhintedDelayedSuccesses &&
    spanDays(unhintedDates) >= cfg.secureSpanDays &&
    recentFailures <= cfg.secureMaxRecentFailures;

  const durable =
    secure &&
    s >= cfg.masteryDurableStabilityDays &&
    unhintedDates.length >= cfg.durableUnhintedDelayedSuccesses &&
    spanDays(unhintedDates) >= cfg.durableSpanDays &&
    longGapSuccess;

  const maintenance = durable && s >= cfg.masteryMaintenanceStabilityDays;

  if (maintenance) return 'maintenance';
  if (durable) return 'durable';
  if (secure) return 'secure';
  if (consolidating) return 'consolidating';
  return 'learning';
}

// ---------------------------------------------------------------------------
// The update (D7–D10) — pure ItemState × EvidenceRecord → ItemState
// ---------------------------------------------------------------------------

export interface ApplyOptions {
  /** RT z from the child's own baseline; null = cold start / not eligible → neutral. */
  rtZ?: number | null;
  lowStressMode?: boolean;
  cfg?: SchedulerTuning;
  evCfg?: EvidenceTuning;
  /** Learner model still placing this profile (D10) — see the encoding branch. */
  discovering?: boolean;
}

function pushOutcome(
  outcomes: readonly OutcomeSummary[],
  o: OutcomeSummary,
): readonly OutcomeSummary[] {
  const next = [...outcomes, o];
  return next.length > RECENT_OUTCOMES_WINDOW ? next.slice(-RECENT_OUTCOMES_WINDOW) : next;
}

function isHinted(record: EvidenceRecord): boolean {
  return (
    record.support.hints.length > 0 ||
    record.support.assistLevel > 0 ||
    record.support.workedSolutionShown
  );
}

/**
 * Apply one evidence record to one item state. Pure: returns a fresh state,
 * never mutates the input; the caller persists atomically alongside the
 * evidence append (brief D15 / SaveStore.commitOutcome).
 */
export function applyOutcome(
  state: ItemState,
  record: EvidenceRecord,
  options: ApplyOptions = {},
): ItemState {
  const cfg = options.cfg ?? schedulerTuning;
  const evCfg = options.evCfg ?? evidenceTuning;
  const now = record.timestamp;
  const hinted = isHinted(record);
  const correct = record.response.correct;
  const independent = isIndependentSuccess(record);

  // ---- Teaching interaction (scored: false): never a retention event (D10.1) ----
  if (!record.response.scored) {
    // A teaching-mode label alone need not mean any help was shown.
    // Count actual assistance even if the guided answer was incorrect.
    const assisted = hinted || record.support.representationRevealCount > 0;
    const next: ItemState = {
      ...state,
      ...(record.response.completionState === 'completed' && assisted ? { lastTeachingAt: now } : {}),
      masteryState: state.masteryState === 'unseen' ? 'encoding' : state.masteryState,
      recentOutcomes: pushOutcome(state.recentOutcomes, {
        atUtc: now,
        correct,
        hinted,
        scored: false,
      }),
      // Local decision (D10.5 exit rule unspecified by the brief): a correct
      // supported reconstruction ends teaching mode; the item re-enters the
      // scored flow via the normal post-error retest timing.
      teachingMode: state.teachingMode && correct ? false : state.teachingMode,
    };
    return next;
  }

  // ---- Scored review ----
  // A saved question can be answered days after it was first seen. A pause
  // must not manufacture a delayed review or a durable long-gap success.
  // Older records have no interval limit and keep their original treatment.
  const delayedMs = evCfg.delayedRecallMinIntervalS * 1000;
  const last = state.lastScoredReviewAt;
  const elapsed = last == null ? 0 : Math.max(0, now - last);
  const exposure = lastExposureAt(state);
  const available = exposure == null ? 0 : Math.max(0, now - exposure);
  const planned = record.selection.previousIntervalSeconds;
  const gap = Math.min(elapsed, available, planned == null ? Infinity : Math.max(0, planned * 1000));
  const crossed = (ms: number) => gap < ms && elapsed >= ms;
  const capped = gap < elapsed && (available < elapsed || record.interaction.latency.interrupted ||
    crossed(delayedMs) || crossed(cfg.durableLongGapDays * DAY_MS));
  const R = predictRecall(state, capped && last != null ? last + gap : now, cfg);
  const z = options.rtZ ?? null;
  const zPos = correct && z != null ? Math.max(0, z) : 0;
  const rtFactor = correct ? rtFactorFor(z, cfg) : 1;

  // D7 quality ladder; RT factor applies to successes only.
  const baseQuality = !correct
    ? cfg.qualityWrong
    : hinted
      ? cfg.qualityHinted
      : record.response.selfCorrected
        ? cfg.qualitySelfCorrected
        : cfg.qualityUnhinted;
  const q = correct ? baseQuality * rtFactor : cfg.qualityWrong;

  // D8 difficulty update.
  const dNew = clamp(
    state.difficulty + cfg.difficultyErrorRate * ((1 - q) - (1 - R)) + cfg.difficultyRtRate * zPos,
    cfg.difficultyClamp[0],
    cfg.difficultyClamp[1],
  );

  // D8/D9 stability update.
  const inEncoding = state.masteryState === 'unseen' || state.masteryState === 'encoding';
  let sNew = state.stabilityDays;
  let masteryState: SchedulerMasteryState = inEncoding ? 'encoding' : state.masteryState;

  if (inEncoding) {
    if (independent) {
      // D10 placement credit: while the model is still discovering, an
      // unaided success at ordinary speed is evidence the child already had
      // this — so it enters with an estimated stability rather than climbing
      // the encoding ladder from zero. Hesitation, hints and self-corrections
      // are all excluded: they read as working it out, not recalling it.
      const fluent =
        options.discovering === true &&
        z != null &&
        z <= cfg.discoveryFluentRtZMax;
      if (fluent) {
        sNew = Math.max(sNew, cfg.discoveryFluentStabilityDays);
        masteryState = 'learning';
      } else if (state.recentOutcomes.some(isIndependentOutcome)) {
        // Second independent success → encoded; first delayed review next day.
        sNew = Math.max(sNew, cfg.initialStabilityEncodedDays);
        masteryState = 'learning';
      } else {
        sNew = Math.max(sNew, cfg.initialStabilityFirstSuccessDays);
      }
    }
    // Hinted or repaired successes and failures during encoding leave S alone.
  } else if (correct && record.support.workedSolutionShown) {
    // The answer was fully shown before the success: copying, not retrieval
    // (research telemetry rule — "avoid counting copying as retention").
    // A partial hint still earns damped growth below; the reveal earns none,
    // and it is not a lapse either, so S simply stands.
  } else if (correct) {
    const challenge = clamp(
      (1 - R) / Math.max(0.05, 1 - cfg.targetRecall),
      cfg.challengeClamp[0],
      cfg.challengeClamp[1],
    );
    let growth =
      1 +
      q *
        (cfg.growthBase + cfg.growthDifficultyWeight * (1 - dNew)) *
        Math.pow(challenge, cfg.challengeExponent);
    growth = clamp(growth, cfg.growthClamp[0], cfg.growthClamp[1]);
    if (record.response.postErrorRetest) {
      growth = 1 + cfg.postErrorDamping * (growth - 1);
    }
    sNew = clamp(state.stabilityDays * growth, cfg.minStabilityDays, cfg.maxStabilityDays);
  } else {
    const lapse = clamp(
      cfg.lapseBase - cfg.lapseRecallWeight * R,
      cfg.lapseClamp[0],
      cfg.lapseClamp[1],
    );
    sNew = Math.max(cfg.minStabilityDays, state.stabilityDays * lapse);
  }

  // Delayed unhinted success dates (distinct) — mastery evidence.
  const delayed = last != null && gap >= delayedMs;
  let unhintedSuccessDates = state.unhintedSuccessDates;
  if (independent && delayed) {
    const stamp = dateStamp(now);
    if (!unhintedSuccessDates.includes(stamp)) {
      unhintedSuccessDates = [...unhintedSuccessDates, stamp];
    }
  }

  const recentOutcomes = pushOutcome(state.recentOutcomes, {
    atUtc: now,
    correct,
    hinted,
    independent,
    ...(capped ? { recallGapMs: gap } : {}),
    scored: true,
  });

  // D10.5 teaching mode: N failures within the last `teachingModeWindow` scored exposures.
  // Scored exit path: the scheduler re-presents teaching-mode items only as
  // relearn tasks (fragile pool / remediation), and a correct relearn outcome
  // returns the item to the scored flow — mirroring the unscored teaching
  // exit above, so items can never be orphaned in teaching mode.
  const windowScored = recentOutcomes.filter((o) => o.scored).slice(-cfg.teachingModeWindow);
  const failures = windowScored.filter((o) => !o.correct).length;
  const relearnSuccess = correct && record.selection.purpose === 'relearn';
  const teachingMode = relearnSuccess
    ? false
    : state.teachingMode || failures >= cfg.teachingModeFailures;

  let next: ItemState = {
    ...state,
    stabilityDays: sNew,
    difficulty: dNew,
    masteryState,
    lastScoredReviewAt: now,
    reviewCount: state.reviewCount + 1,
    unhintedSuccessDates,
    recentOutcomes,
    teachingMode,
    nextDueAt: state.nextDueAt,
  };
  next = { ...next, masteryState: computeMasteryState(next, cfg, evCfg) };
  const intervalDays = nextIntervalDays(next, options.lowStressMode ?? false, now, cfg);
  return { ...next, nextDueAt: now + intervalDays * DAY_MS };
}
