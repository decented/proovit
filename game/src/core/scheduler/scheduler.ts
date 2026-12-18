/**
 * SpacedScheduler — implements the `Scheduler` port (adaptive-retrieval brief
 * D5, D10, D12–D14; session shares per decisions.md A-3).
 *
 * Headless and deterministic: injected Clock + Rng only, data arrives via
 * constructor (no persistence imports). The scheduler picks the maths; the
 * task generator supplies the scenario (item first, context second — D6.8 of
 * the curriculum brief).
 *
 * Latency never reaches UI from here: TaskIntent carries no time-pressure
 * fields; RT baselines are private instrumentation.
 */

import type {
  Clock,
  CueItemId,
  DiagnosisResult,
  EvidenceRecord,
  FollowUpRequest,
  AtomId,
  GameDayState,
  ItemState,
  LearnerState,
  ProfileId,
  Rng,
  SessionPlan,
  SessionPlanSlot,
  TaskIntent,
  TaskPurpose,
  Representation,
} from '@core/types';
import type { CurriculumGraph, Scheduler } from '@core/ports';
import { DAY_MS } from '@core/clock';
import { isIndependentSuccess } from '@core/evidence/independence';
import { learning } from '@tuning/index';
import { representationForStage } from '@core/curriculum/stageEngine';
import { factOpen, isOneTimesFact, isRetiredAtom, ladderFactsFirst, tableProbeFacts, tableStatus, tablesOf, type TableStatus } from '@core/curriculum/tableLadder';
import {
  applyOutcome as applyStabilityOutcome,
  createRtBaselines,
  eligibleLnRt,
  nextIntervalDays as stabilityNextIntervalDays,
  observeRt,
  predictRecall as stabilityPredictRecall,
  recallIntervalSeconds,
  recentRates,
  rtKeyFor,
  rtZ,
  type RtBaselines,
} from './stability';
import {
  curriculumTuning,
  evidenceTuning,
  schedulerTuning,
  sessionTuning,
  type CurriculumTuning,
  type EvidenceTuning,
  type SchedulerTuning,
  type SessionTuning,
} from './config';

/**
 * Default pace estimate (minutes per learning activity) used until enough
 * history exists. Local structural constant (belongs in the tuning registry).
 */
const DEFAULT_ACTIVITY_MINUTES = schedulerTuning.defaultActivityMinutes;
/** Difficulty prior the new-item difficultyFit score centres on (D13). */
const NEW_ITEM_TARGET_DIFFICULTY = schedulerTuning.newItemTargetDifficulty;

export interface SchedulerDataSource {
  itemStates(profileId: ProfileId): readonly ItemState[];
  learnerState(profileId: ProfileId): LearnerState | null;
}

export interface SchedulerOptions {
  clock: Clock;
  rng: Rng;
  curriculum: CurriculumGraph;
  data: SchedulerDataSource;
  flags?: { lowStressMode?: boolean };
  config?: SchedulerTuning;
  curriculumConfig?: CurriculumTuning;
  evidenceConfig?: EvidenceTuning;
  sessionConfig?: SessionTuning;
  /**
   * The order tables open in (content `tableSteps`, injected: core never
   * imports content). Absent: no ladder gating — 1× facts are still never
   * offered either way.
   */
  tableSteps?: readonly (readonly number[])[];
  /**
   * N-63: whether a job the child can do today can pose this atom (the app
   * asks its templates against the day's chores; core never imports
   * content). N-82: this guard also covers reviews and probes. A job that
   * cannot arrive today must not take a place or add to the review load.
   * Absent: every atom counts as posable.
   */
  canPoseNew?: (atomId: AtomId) => boolean;
}

interface Remediation {
  cueItemId: CueItemId;
  atomId: string;
  familyId: string;
  promptForm: string;
  erroredAtUtc: number;
  activityCountAtError: number;
  scoredCountAtError: number;
  relatedDone: boolean;
  retestIssued: boolean;
}

interface PlanRuntime {
  pending: SessionPlanSlot[];
  /** Cues a scoped pull (nextTaskIntentWhere) already served — the ordinary
   *  walk skips them so a slot is never served twice (G-14). */
  taken?: Set<string>;
}

function emptyLearner(profileId: ProfileId): LearnerState {
  return {
    schemaVersion: 1,
    profileId,
    atoms: {},
    strategies: {},
    access: {},
    latencyBaselines: {},
    discoveryComplete: false,
  };
}

function promptFormOf(cueItemId: CueItemId): string {
  const i = cueItemId.indexOf('#');
  return i >= 0 ? cueItemId.slice(i + 1) : 'default';
}

function midpoint([lo, hi]: readonly [number, number]): number {
  return (lo + hi) / 2;
}

export class SpacedScheduler implements Scheduler {
  private readonly clock: Clock;
  private readonly rng: Rng;
  private readonly curriculum: CurriculumGraph;
  private readonly data: SchedulerDataSource;
  private readonly cfg: SchedulerTuning;
  private readonly curCfg: CurriculumTuning;
  private readonly evCfg: EvidenceTuning;
  private readonly sesCfg: SessionTuning;
  private lowStress: boolean;
  private readonly tableSteps: readonly (readonly number[])[] | null;
  private readonly canPose: (atomId: AtomId) => boolean;
  private tableProbesIssued = 0;

  // Private instrumentation & session runtime (reset by buildSessionPlan).
  private readonly baselines: RtBaselines = createRtBaselines();
  private activityCount = 0;
  /** Set from the learner at plan time; drives D10 placement credit. */
  private discovering = false;
  private scoredCount = 0;
  private attemptsByCue = new Map<CueItemId, number>();
  private remediations: Remediation[] = [];
  private probeQueue: NonNullable<DiagnosisResult['probeRequest']>[] = [];
  private followUpQueue: FollowUpRequest[] = [];
  private nextSessionFollowUps: FollowUpRequest[] = [];
  private consecutiveErrors = 0;
  private independentRun = 0;
  private frustrationInsertsPending = 0;
  private stretchProbesIssued = 0;
  private overloadedSessions = 0; // consecutive sessions over the review-load cap
  private paceSamplesMs: number[] = [];
  private lastNewAtomDomain: string | null = null;
  private readonly planRuntime = new WeakMap<SessionPlan, PlanRuntime>();
  private activeProfile: ProfileId | null = null;

  constructor(opts: SchedulerOptions) {
    this.clock = opts.clock;
    this.rng = opts.rng;
    this.curriculum = opts.curriculum;
    this.data = opts.data;
    this.cfg = opts.config ?? schedulerTuning;
    this.curCfg = opts.curriculumConfig ?? curriculumTuning;
    this.evCfg = opts.evidenceConfig ?? evidenceTuning;
    this.sesCfg = opts.sessionConfig ?? sessionTuning;
    this.lowStress = opts.flags?.lowStressMode ?? false;
    this.tableSteps = opts.tableSteps ?? null;
    this.canPose = (id) => !isRetiredAtom(id) && (opts.canPoseNew?.(id) ?? true);
  }

  /** The learner's items that can still be served: a retired unit fact's record stays, but it rests. */
  private servableStates(profileId: ProfileId): ItemState[] {
    return this.data.itemStates(profileId).filter((s) => !isRetiredAtom(s.atomId));
  }

  /** The table ladder for this learner (null when no ladder was injected). */
  /** Critical prerequisites of the facts in the open tables and the next step
   *  (all facts without a ladder), so they are ready when the step opens. */
  private factBlockers(ladder: TableStatus | null): Set<AtomId> {
    const out = new Set<AtomId>();
    for (const a of this.curriculum.allAtoms()) {
      if (a.kind !== 'fact' || !/^(mult|div)\.fact\./.test(a.id) || isOneTimesFact(a.id)) continue;
      if (ladder && !factOpen(a.id, ladder) && !tablesOf(a.id).some((t) => ladder.probeTables.includes(t))) continue;
      for (const p of a.prerequisites) if (p.critical) out.add(p.atomId);
    }
    return out;
  }

  tableStatusFor(learner: LearnerState, states: readonly ItemState[]): TableStatus | null {
    if (!this.tableSteps) return null;
    return tableStatus(learner, states, { steps: this.tableSteps, ...learning.tables });
  }

  setLowStressMode(on: boolean): void {
    this.lowStress = on;
  }

  // -------------------------------------------------------------------------
  // Port: model functions
  // -------------------------------------------------------------------------

  predictRecall(state: ItemState, nowUtc: number): number {
    return stabilityPredictRecall(state, nowUtc, this.cfg);
  }

  nextIntervalDays(state: ItemState, lowStress: boolean, nowUtc: number): number {
    return stabilityNextIntervalDays(state, lowStress, nowUtc, this.cfg);
  }

  /**
   * Pure state update (caller persists atomically alongside the evidence
   * append) plus private session bookkeeping: RT baselines, remediation
   * queues (D10), frustration tracking, pace estimate.
   */
  applyOutcome(state: ItemState, record: EvidenceRecord): ItemState {
    // z against the child's own baseline BEFORE this observation joins it.
    const lnRt = eligibleLnRt(record);
    const z = lnRt == null ? null : rtZ(this.baselines, rtKeyFor(record), lnRt, this.cfg);
    observeRt(this.baselines, record, this.cfg);

    const updated = applyStabilityOutcome(state, record, {
      rtZ: z,
      lowStressMode: this.lowStress,
      cfg: this.cfg,
      evCfg: this.evCfg,
      discovering: this.discovering,
    });

    // Session bookkeeping.
    this.activityCount += 1;
    const latency = record.interaction.latency;
    const durationMs = latency.decisionMs + latency.executionMs + latency.excludedMs;
    if (Number.isFinite(durationMs) && durationMs > 0) {
      this.paceSamplesMs.push(durationMs);
      if (this.paceSamplesMs.length > this.cfg.paceSampleWindow) this.paceSamplesMs.shift();
    }
    this.independentRun = isIndependentSuccess(record) ? this.independentRun + 1 : 0;
    if (record.response.scored) {
      this.scoredCount += 1;
      this.attemptsByCue.set(
        state.cueItemId,
        (this.attemptsByCue.get(state.cueItemId) ?? 0) + 1,
      );
      if (record.response.correct) {
        this.consecutiveErrors = 0;
        if (record.response.postErrorRetest) {
          for (const r of this.remediations) {
            if (r.cueItemId === state.cueItemId) r.retestIssued = true;
          }
          this.remediations = this.remediations.filter(
            (r) => r.cueItemId !== state.cueItemId,
          );
        }
      } else if (record.selection.purpose !== 'discovery') {
        this.consecutiveErrors += 1;
        if (this.consecutiveErrors >= this.curCfg.frustrationErrorCount) {
          this.frustrationInsertsPending = this.curCfg.frustrationSuccessInserts;
          this.consecutiveErrors = 0;
        }
        if (!this.remediations.some((r) => r.cueItemId === state.cueItemId)) {
          this.remediations.push({
            cueItemId: state.cueItemId,
            atomId: state.atomId,
            familyId: state.familyId,
            promptForm: promptFormOf(state.cueItemId),
            erroredAtUtc: record.timestamp,
            activityCountAtError: this.activityCount,
            scoredCountAtError: this.scoredCount,
            relatedDone: false,
            retestIssued: false,
          });
        }
      }
      // A missed discovery/stretch probe was above level BY DESIGN: it is
      // information about the frontier, never a remediation debt and never a
      // frustration count against the child.
    }
    return updated;
  }

  masteryState(cueItemId: CueItemId, profileId: ProfileId): ItemState['masteryState'] {
    const state = this.data.itemStates(profileId).find((s) => s.cueItemId === cueItemId);
    return state?.masteryState ?? 'unseen';
  }

  requestProbe(req: NonNullable<DiagnosisResult['probeRequest']>): void {
    if (isOneTimesFact(req.atomId)) return; // never offered
    this.probeQueue.push(req);
  }

  requestFollowUp(req: FollowUpRequest): void {
    if (isOneTimesFact(req.atomId)) return; // never offered
    if (req.kind === 'nextSessionVaried' || req.kind === 'delayedTransfer') {
      this.nextSessionFollowUps.push(req);
    } else {
      this.followUpQueue.push(req);
    }
  }

  // -------------------------------------------------------------------------
  // Session plan (D12–D14)
  // -------------------------------------------------------------------------

  buildSessionPlan(profileId: ProfileId, minutes: number, nowUtc: number): SessionPlan {
    // New session: reset per-session runtime (queued next-session follow-ups
    // and RT/pace baselines survive).
    this.activityCount = 0;
    this.scoredCount = 0;
    this.independentRun = 0;
    this.attemptsByCue = new Map();
    this.remediations = [];
    this.consecutiveErrors = 0;
    this.frustrationInsertsPending = 0;
    this.stretchProbesIssued = 0;
    this.tableProbesIssued = 0;
    this.activeProfile = profileId;

    // A job unavailable today still counts towards prerequisites and table
    // evidence. It rests in the history, outside today's review budgets.
    const history = this.servableStates(profileId);
    const states = history.filter((s) => this.canPose(s.atomId));
    const learner = this.data.learnerState(profileId) ?? emptyLearner(profileId);
    const cfg = this.cfg;

    // D6 personalisation must survive relaunches: the learner state carries
    // the persisted RT baselines and pace samples (written by the learner
    // model from the same evidence stream) — rehydrate before capacity.
    this.rehydrateBaselines(learner);

    // Capacity from the child's own historical pace, never a fixed count.
    const paceMinutes =
      this.paceSamplesMs.length >= 5
        ? this.paceSamplesMs.reduce((a, b) => a + b, 0) / this.paceSamplesMs.length / 60_000
        : DEFAULT_ACTIVITY_MINUTES;
    const capacity = Math.round(
      Math.min(
        this.sesCfg.mathsDecisionsPerDayMax,
        Math.max(this.sesCfg.mathsDecisionsPerDayMin, minutes / paceMinutes),
      ),
    );

    const used = new Set<CueItemId>();
    const recallOf = (s: ItemState) => stabilityPredictRecall(s, nowUtc, cfg);

    // ---- Warm-ups: near-certain successes (D12) ----
    const warmupPool = states
      .filter((s) => !s.teachingMode && s.reviewCount > 0 && recallOf(s) >= cfg.warmupRecallThreshold)
      // Every item here is a near-certain success, so rest the one seen most
      // lately: highest-recall-first served the same fact every morning.
      .sort((a, b) => (a.lastScoredReviewAt ?? 0) - (b.lastScoredReviewAt ?? 0)
        || recallOf(b) - recallOf(a) || a.cueItemId.localeCompare(b.cueItemId));
    const warmups = warmupPool.slice(0, cfg.warmupCount);
    for (const w of warmups) used.add(w.cueItemId);

    const n = Math.max(0, capacity - warmups.length);

    // ---- Due pool (D14 backlog cap: value-ranked, rest silently rescheduled) ----
    const dueAll = states.filter(
      (s) =>
        !used.has(s.cueItemId) &&
        !s.teachingMode &&
        s.nextDueAt != null &&
        s.nextDueAt <= nowUtc,
    );
    const duePool = dueAll
      .sort((a, b) => {
        const va = ((nowUtc - (a.nextDueAt ?? nowUtc)) / DAY_MS) * (1 + a.difficulty);
        const vb = ((nowUtc - (b.nextDueAt ?? nowUtc)) / DAY_MS) * (1 + b.difficulty);
        return vb - va || a.cueItemId.localeCompare(b.cueItemId);
      })
      .slice(0, cfg.backlogDueItemCap)
      // Prefer due items whose predicted recall is nearest the target (D5).
      .sort((a, b) => {
        const da = Math.abs(recallOf(a) - cfg.targetRecall);
        const db = Math.abs(recallOf(b) - cfg.targetRecall);
        return da - db || a.cueItemId.localeCompare(b.cueItemId);
      });

    // ---- New-cue budget (D12, D10.5, review-load gate D6.2) ----
    const rates = states.map((s) => recentRates(s));
    const totalScored = rates.reduce((a, r) => a + r.scoredCount, 0);
    const totalErrors = rates.reduce((a, r) => a + r.errorRate * r.scoredCount, 0);
    const overallErrorRate = totalScored > 0 ? totalErrors / totalScored : 0;
    const teachingItems = states.filter((s) => s.teachingMode).length;
    let newCueBudget = cfg.maxNewCuesPerSession;
    if (overallErrorRate > cfg.errorRateThreshold) newCueBudget -= 1;
    newCueBudget = Math.max(0, newCueBudget - teachingItems);
    // Review-load gate (progression readiness rule 2): when due DEMAND —
    // measured before the backlog cap, else a deep backlog reads the same
    // as a shallow one — would consume more than the cap's share of the
    // learning portion for reviewLoadSessions consecutive sessions, new
    // FACT items pause and the child consolidates. Concepts and strategies
    // keep flowing (the rule is about fact load, not all learning), and the
    // run length is seeded from the persisted learner state so "consecutive
    // sessions" survives app relaunches.
    this.overloadedSessions = learner.overloadedSessions ?? 0;
    const reviewLoad = n > 0 ? dueAll.length / n : 0;
    if (reviewLoad > this.curCfg.reviewLoadCap) this.overloadedSessions += 1;
    else this.overloadedSessions = 0;
    const newFactsPaused = this.overloadedSessions >= this.curCfg.reviewLoadSessions;

    // ---- Share counts (A-3: D12 midpoints) ----
    // The new share is reserved FIRST so that rounding of the review shares
    // can never starve new content to zero at small n (D12 gives new content
    // 10–20% of the session whenever the budget and the review-load gate
    // allow it). Review pools are then selected in due → fragile → transfer
    // order, each pool excluding cues already picked, so the pools are
    // disjoint per cue within one plan.
    const reservedNew =
      newCueBudget > 0 && n > 0
        ? Math.min(newCueBudget, n, Math.max(1, Math.round(n * midpoint(cfg.sessionShareNew))))
        : 0;
    const reviewBudget = n - reservedNew;

    const dueCount = Math.min(
      duePool.length,
      Math.round(n * midpoint(cfg.sessionShareDue)),
      reviewBudget,
    );
    const dueSlots = duePool.slice(0, dueCount);
    for (const s of dueSlots) used.add(s.cueItemId);

    // ---- Fragile / relearning pool (disjoint from the due picks) ----
    // Teaching-mode items re-enter through this pool as relearn tasks
    // (D10.5): scored testing stays suspended (nextTaskIntent flags the
    // intent TEACHING_MODE), but the item keeps being presented so a correct
    // reconstruction can clear the flag and the new-item budget can recover.
    const fragilePool = states
      .filter((s) => {
        if (used.has(s.cueItemId)) return false;
        if (s.teachingMode) return true;
        const last = [...s.recentOutcomes].reverse().find((o) => o.scored);
        const lapsed = last != null && !last.correct;
        const wobbly = s.masteryState === 'learning' && recallOf(s) < cfg.targetRecallBand[0];
        return lapsed || wobbly;
      })
      .sort((a, b) => recallOf(a) - recallOf(b) || a.cueItemId.localeCompare(b.cueItemId));
    const fragileCount = Math.min(
      fragilePool.length,
      Math.round(n * midpoint(cfg.sessionShareFragile)),
      reviewBudget - dueCount,
    );
    const fragileSlots = fragilePool.slice(0, fragileCount);
    for (const s of fragileSlots) used.add(s.cueItemId);

    // ---- Concepts still being acquired (progression slice 1) ----
    // A concept already met but not yet ConceptSecure is no longer "new", and
    // spaced review spaced it out like a fact, so it starved: notation waited
    // days between looks and every times table behind it stayed shut for a
    // child who never took a "have a go?". Keep a few in every session until
    // they are secure, those standing between the child and an open table's
    // facts first (whatever their own gate says: they are already met), then
    // the one rested longest.
    const ladder = this.tableStatusFor(learner, history);
    const ready = this.curriculum.getReadyAtoms(learner, history);
    const blockers = this.factBlockers(ladder);
    const acquiring = new Set(ready.filter((a) => a.kind !== 'fact').map((a) => a.id));
    for (const id of blockers) {
      const st = this.curriculum.deriveAtomState?.(id, learner, history);
      if (st === 'Introduced' || st === 'Acquiring') acquiring.add(id);
    }
    const acquiringSlots: ItemState[] = [];
    for (const s of states
      .filter((x) => !used.has(x.cueItemId) && !x.teachingMode && acquiring.has(x.atomId))
      .sort((a, b) => Number(blockers.has(b.atomId)) - Number(blockers.has(a.atomId))
        || (a.lastScoredReviewAt ?? 0) - (b.lastScoredReviewAt ?? 0) || a.cueItemId.localeCompare(b.cueItemId))) {
      if (acquiringSlots.length >= Math.min(cfg.acquiringConceptsPerSession, reviewBudget - dueCount - fragileCount)) break;
      if (acquiringSlots.some((x) => x.atomId === s.atomId)) continue;
      acquiringSlots.push(s);
      used.add(s.cueItemId);
    }
    // A prerequisite already due cannot take a second place above. Use
    // any remaining acquisition priority to bring it forward in the same
    // due share, so a short morning can still reach it.
    const acquiringPrerequisite = (id: AtomId) => blockers.has(id) && acquiring.has(id);
    const priorityDue = dueSlots.filter((s) => acquiringPrerequisite(s.atomId))
      .slice(0, cfg.acquiringConceptsPerSession - acquiringSlots.length);

    // ---- Transfer / variation pool (disjoint from due and fragile picks) ----
    const transferPool = states
      .filter(
        (s) =>
          !used.has(s.cueItemId) &&
          !s.teachingMode &&
          (s.masteryState === 'consolidating' ||
            s.masteryState === 'secure' ||
            s.masteryState === 'durable' ||
            s.masteryState === 'maintenance'),
      )
      // Rest the one varied most lately, as with warm-ups (no daily repeat).
      .sort((a, b) => (a.lastScoredReviewAt ?? 0) - (b.lastScoredReviewAt ?? 0)
        || b.stabilityDays - a.stabilityDays || a.cueItemId.localeCompare(b.cueItemId));
    const transferCount = Math.min(
      transferPool.length,
      Math.round(n * midpoint(cfg.sessionShareTransfer)),
      reviewBudget - dueCount - fragileCount - acquiringSlots.length,
    );
    const transferSlots = transferPool.slice(0, transferCount);
    for (const s of transferSlots) used.add(s.cueItemId);

    // Unused review capacity flows to new content, still bounded by the
    // budget and the D12 share ceiling.
    const reviewSlack = reviewBudget - dueCount - fragileCount - acquiringSlots.length - transferCount;
    let newCount = Math.min(
      newCueBudget,
      reservedNew + Math.max(0, reviewSlack),
      Math.max(reservedNew, Math.round(n * cfg.sessionShareNew[1])),
    );

    // ---- New-item selection (D13), or placement probes while discovering ----
    //
    // D10: a new profile is placed by playing, never by being asked its age.
    // Until the learner model has seen enough to call discovery complete, new
    // material comes from the probe frontier — anchors spread across the whole
    // graph, walking down on structural errors and up on fluent successes —
    // rather than from the prerequisite gate, which for an empty learner opens
    // onto the two floor atoms alone.
    this.discovering = !learner.discoveryComplete;
    // N-63: an atom only ever met unscored (a declined "have a go?") has no
    // review schedule, so it would never come back as due; it still counts
    // as unseen here, or a declined probe would strand the fact for good.
    const metScored = new Set(history
      .filter((s) => s.lastScoredReviewAt != null || s.nextDueAt != null || s.teachingMode || s.reviewCount > 0)
      .map((s) => s.atomId));
    const unseen = (as: readonly import('@core/types').AtomDef[]) =>
      as.filter((a) => !metScored.has(a.id));
    const frontier = this.discovering
      ? this.orderForDiscovery(unseen(this.curriculum.getProbeFrontier(learner)).filter((a) => this.canPose(a.id)))
      : [];
    // Probed out (every anchor already carries evidence) → fall back to the
    // ordinary gate, so a session is never starved while the observation
    // target is still short.
    // The table ladder gates UNSEEN facts only: a closed table's facts wait,
    // 1× facts never come (progression slice 1).
    // N-63: nor anything no job today can pose (a new item that cannot
    // arrive would only hold a place).
    const allowed = (a: import('@core/types').AtomDef) =>
      (!ladder || factOpen(a.id, ladder)) && this.canPose(a.id);
    const ordered =
      frontier.length > 0
        ? frontier
        : ladderFactsFirst(
            this.scoreNewCandidates(unseen(ready).filter(allowed), history, nowUtc),
            ladder,
            learning.tables.ladderNewFactsPerSession,
            { firstTries: learner.firstTryFamilies ?? [], items: history, cfg: learning.tables },
          );
    const newAtoms = ordered
      .slice(0, newCount)
      // Curriculum new-fact limit (D6.3) applies to fact atoms — and the
      // review-load pause removes them entirely for this session.
      .filter((a, i, arr) => {
        if (a.kind !== 'fact') return true;
        if (newFactsPaused) return false;
        const factIndex = arr.slice(0, i + 1).filter((x) => x.kind === 'fact').length;
        return factIndex <= this.curCfg.newFactItemsPerSession;
      });
    newCount = newAtoms.length;
    if (newAtoms.length > 0) {
      this.lastNewAtomDomain = newAtoms[newAtoms.length - 1]!.domain;
    }

    // No backfill beyond the due share: when other pools run dry the session
    // is simply shorter — surplus backlog is silently rescheduled (D14),
    // never flooded into the day.

    // ---- Assemble slots: warm-ups, then interleaved shares ----
    const slots: SessionPlanSlot[] = [];
    for (const w of warmups) {
      slots.push({
        share: 'warmup',
        intent: this.intentForState(w, learner, 'warmup', nowUtc, ['WARMUP']),
      });
    }
    const queues: { share: SessionPlanSlot['share']; items: (ItemState | null)[]; code?: string; missingRep?: boolean }[] = [
      { share: 'due', items: [...priorityDue, ...dueSlots.filter((s) => !priorityDue.includes(s))] },
      { share: 'due', items: [...acquiringSlots], code: 'ACQUIRING', missingRep: true },
      { share: 'new', items: newAtoms.map(() => null) },
      { share: 'fragile', items: [...fragileSlots] },
      { share: 'transfer', items: [...transferSlots] },
    ];
    let newIdx = 0;
    let emitted = true;
    while (emitted) {
      emitted = false;
      for (const q of queues) {
        const item = q.items.shift();
        if (item === undefined) continue;
        emitted = true;
        if (q.share === 'new') {
          const atom = newAtoms[newIdx++]!;
          slots.push({ share: 'new', intent: this.intentForNewAtom(atom, learner) });
        } else {
          const purpose: TaskPurpose =
            q.share === 'due' ? 'due' : q.share === 'fragile' ? 'relearn' : 'transfer';
          const codes = [q.code ?? q.share.toUpperCase()];
          let intent = this.intentForState(item!, learner, purpose, nowUtc, codes);
          // A concept is secure only on evidence in two representations; ask
          // for the one it lacks (the stage engine still owns the stage).
          const lacking = q.missingRep ? missingRepresentation(learner, item!.atomId) : null;
          if (lacking) intent = { ...intent, targetRepresentation: lacking };
          // D6.5 representation sampling for transfer slots.
          if (
            q.share === 'transfer' &&
            this.rng.fork(`rep/${item!.cueItemId}`).next() < this.curCfg.representationSamplingRate
          ) {
            intent = { ...intent, contextNovelty: 'new-representation' };
          }
          slots.push({ share: q.share, intent });
        }
      }
    }

    // Queued next-session follow-ups become transfer slots (feedback integration).
    for (const f of this.nextSessionFollowUps.splice(0)) {
      const atom = this.tryAtom(f.atomId);
      if (!atom || !this.canPose(f.atomId)) continue;
      slots.push({
        share: 'transfer',
        intent: this.bareIntent({
          cueItemId: `${f.atomId}#${atom.problemForms[0] ?? 'default'}`,
          atomId: f.atomId,
          familyId: atom.factFamilyId ?? `fam.${atom.domain}.${f.atomId}`,
          purpose: 'transfer',
          reason: `follow-up:${f.kind}`,
          codes: ['FOLLOW_UP', f.kind.toUpperCase()],
          learner,
          contextNovelty: 'new-surface',
          isDelayedCheck: f.kind === 'delayedTransfer',
        }),
      });
    }

    // End on a likely success (D12). Keep warm-ups and acquiring table
    // prerequisites in reach. A familiar cue may have high recall while the
    // concept still needs practice, and the last slot can fall past the chores.
    let bestIdx = -1;
    let bestRecall = -1;
    for (let i = 0; i < slots.length; i++) {
      const { share, intent } = slots[i]!;
      if (share === 'warmup' || acquiringPrerequisite(intent.atomId)) continue;
      const r = intent.predictedRecall;
      if (r != null && r > bestRecall) {
        bestRecall = r;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0 && bestIdx !== slots.length - 1) {
      const [closer] = slots.splice(bestIdx, 1);
      slots.push(closer!);
    }

    return {
      profileId,
      builtAtUtc: nowUtc,
      slots: slots.filter((slot) => !isRetiredAtom(slot.intent.atomId)),
      newCueBudget,
      overloadedSessions: this.overloadedSessions,
      newFactsPaused,
    };
  }

  /**
   * Restore persisted RT/pace baselines (D6) from the learner state so
   * per-child latency personalisation and the pace estimate survive app
   * relaunches. The learner model appends the same samples the scheduler
   * observes in-memory, so replacing wholesale is idempotent within a
   * sitting; profiles saved before the fields existed keep the in-memory
   * baselines untouched.
   */
  private rehydrateBaselines(learner: LearnerState): void {
    if (learner.rtSamples) {
      this.baselines.samples.clear();
      for (const [key, samples] of Object.entries(learner.rtSamples)) {
        this.baselines.samples.set(key, samples.slice(-this.cfg.rtSampleCap));
      }
    }
    if (learner.paceSamplesMs) {
      this.paceSamplesMs = learner.paceSamplesMs.slice(-this.cfg.paceSampleWindow);
    }
  }

  /**
   * Discovery probe order (D10): shallowest anchor first, so escalation
   * happens across the opening sessions instead of starting mid-graph. Ties
   * break on atom id to keep the order deterministic.
   */
  private orderForDiscovery(
    candidates: readonly import('@core/types').AtomDef[],
  ): import('@core/types').AtomDef[] {
    const graph = this.curriculum as CurriculumGraph & {
      prerequisiteDepth?(atomId: string): number;
    };
    const topo = this.curriculum.topologicalOrder();
    const depth = (id: string) => graph.prerequisiteDepth?.(id) ?? topo.indexOf(id);
    return [...candidates].sort(
      (a, b) => depth(a.id) - depth(b.id) || a.id.localeCompare(b.id),
    );
  }

  /**
   * A "have a go?" table probe, or null. Offered only after a clean run of
   * unaided successes, at most `learning.tables.probesPerSession` a day, and
   * only once the tables have begun: an equal-groups job or a times-table
   * fact has been answered right without help, or the multiplication facts'
   * prerequisites pass the gate. Placement days included — that is when a
   * child who already knows a table is found (proposal §1).
   */
  private nextTableProbe(
    learner: LearnerState,
    states: readonly ItemState[],
    day: GameDayState,
    available: (id: AtomId) => boolean,
  ): TaskIntent | null {
    if (this.tableProbesIssued >= learning.tables.probesPerSession) return null;
    if (this.independentRun < learning.learner.stretchProbeMinScored) return null;
    const ladder = this.tableStatusFor(learner, states);
    if (!ladder) return null;
    const begun =
      (learner.firstTryFamilies?.length ?? 0) > 0 ||
      (learner.atoms['mult.concept.equal-groups']?.support.independentSuccesses ?? 0) > 0 ||
      states.some((s) => /^mult\.fact\./.test(s.atomId) && s.unhintedSuccessDates.length > 0) ||
      ((this.curriculum as CurriculumGraph & {
        gatePasses?(atom: import('@core/types').AtomDef, l: LearnerState, s: readonly ItemState[]): boolean;
      }).gatePasses?.(this.curriculum.getAtom('mult.fact.2x10'), learner, states) ?? false);
    if (!begun) return null;
    const candidate = tableProbeFacts(ladder, states, learning.tables).find(
      (id) => learner.atoms[id]?.declines?.lastDay !== day.dayNumber && available(id) && this.tryAtom(id),
    );
    if (!candidate) return null;
    const atom = this.tryAtom(candidate)!;
    this.tableProbesIssued += 1;
    this.independentRun = 0;
    return this.bareIntent({
      cueItemId: `${candidate}#${atom.problemForms[0] ?? 'default'}`,
      atomId: candidate,
      familyId: atom.factFamilyId ?? `fam.${atom.domain}.${candidate}`,
      purpose: 'discovery',
      reason: 'table probe: have a go at a table further on',
      codes: ['TABLE_PROBE'],
      learner,
      contextNovelty: 'new-values',
    });
  }

  /** D13 scoring over eligible curriculum candidates. */
  private scoreNewCandidates(
    candidates: readonly import('@core/types').AtomDef[],
    states: readonly ItemState[],
    nowUtc: number,
  ): import('@core/types').AtomDef[] {
    const w = this.cfg.newItemScoreWeights;
    const graph = this.curriculum as CurriculumGraph & {
      clusterRank?(atomId: string): { rank: number; of: number };
      dependentCount?(atomId: string): number;
    };
    const topo = this.curriculum.topologicalOrder();
    const maxDeps = Math.max(
      1,
      ...candidates.map((a) => graph.dependentCount?.(a.id) ?? 0),
    );
    const scored = candidates.map((atom) => {
      const prereqStates = states.filter((s) =>
        atom.prerequisites.some((p) => p.critical && p.atomId === s.atomId),
      );
      const prereqReadiness =
        prereqStates.length === 0
          ? 1
          : prereqStates.reduce((a, s) => a + stabilityPredictRecall(s, nowUtc, this.cfg), 0) /
            prereqStates.length;
      const structural = (graph.dependentCount?.(atom.id) ?? 0) / maxDeps;
      const cluster = graph.clusterRank?.(atom.id);
      const curriculumPriority = cluster
        ? 1 - cluster.rank / cluster.of
        : 1 - topo.indexOf(atom.id) / Math.max(1, topo.length);
      const difficultyFit =
        1 - Math.abs(atom.difficultyDefault - NEW_ITEM_TARGET_DIFFICULTY);
      const novelty = this.lastNewAtomDomain && atom.domain !== this.lastNewAtomDomain ? 1 : 0;
      const score =
        w.prereq * prereqReadiness +
        w.structural * structural +
        w.curriculum * curriculumPriority +
        w.difficultyFit * difficultyFit +
        w.novelty * novelty;
      return { atom, score };
    });
    return scored
      .sort((a, b) => b.score - a.score || a.atom.id.localeCompare(b.atom.id))
      .map((s) => s.atom);
  }

  // -------------------------------------------------------------------------
  // Live selection (D10 wrong-answer flow, frustration inserts, queues)
  // -------------------------------------------------------------------------

  nextTaskIntent(plan: SessionPlan, day: GameDayState, match?: (id: AtomId) => boolean): TaskIntent | null {
    const available = (id: AtomId) => this.canPose(id) && (match?.(id) ?? true);
    const runtime = this.planRuntime.get(plan) ?? { pending: [...plan.slots] };
    this.planRuntime.set(plan, runtime);
    const profileId = plan.profileId;
    const states = this.servableStates(profileId);
    const learner = this.data.learnerState(profileId) ?? emptyLearner(profileId);
    const now = this.clock.nowUtcMs();

    // 1) Exact post-error retest once ripe (D10.3): 3–7 scored items AND ≥ 2 min.
    for (const r of this.remediations) {
      if (r.retestIssued) continue;
      const scoredSince = this.scoredCount - r.scoredCountAtError;
      const elapsed = now - r.erroredAtUtc;
      const ripe =
        (scoredSince >= this.cfg.remediationExactGapItems[0] &&
          elapsed >= this.cfg.remediationExactMinDelayMs) ||
        scoredSince > this.cfg.remediationExactGapItems[1];
      const state = states.find((s) => s.cueItemId === r.cueItemId);
      if (ripe && state && available(state.atomId)) {
        r.retestIssued = true;
        if (state.teachingMode) {
          // Scored retesting is suspended (D10.5): present a supported
          // relearn task instead — a correct outcome clears teaching mode.
          return this.intentForState(state, learner, 'relearn', now, ['TEACHING_MODE']);
        }
        return this.intentForState(state, learner, 'postErrorRetest', now, [
          'POST_ERROR_RETEST',
        ]);
      }
    }

    // 2) Related supported cue after 1–3 intervening activities (D10.2).
    for (const r of this.remediations) {
      if (r.relatedDone) continue;
      const since = this.activityCount - r.activityCountAtError;
      if (since >= this.cfg.remediationRelatedGap[0]) {
        r.relatedDone = true;
        const related = this.relatedCueFor(r, states, learner, available);
        if (related) return related;
      }
    }

    // 3) Frustration inserts: high-probability successes as ordinary chores
    //    (D6.6 — never framed as consolation; framing is a later concern).
    if (this.frustrationInsertsPending > 0) {
      const candidate = states
        .filter(
          (s) =>
            !s.teachingMode &&
            s.reviewCount > 0 &&
            available(s.atomId) &&
            !this.blockedCue(s.cueItemId) &&
            !this.remediations.some((r) => r.cueItemId === s.cueItemId),
        )
        .sort(
          (a, b) =>
            stabilityPredictRecall(b, now, this.cfg) - stabilityPredictRecall(a, now, this.cfg) ||
            a.cueItemId.localeCompare(b.cueItemId),
        )[0];
      if (candidate) {
        this.frustrationInsertsPending -= 1;
        return this.intentForState(candidate, learner, 'due', now, ['FRUSTRATION_INSERT']);
      }
      this.frustrationInsertsPending = 0;
    }

    // 4) Probe requests from the diagnosis engine.
    const probeIndex = this.probeQueue.findIndex((p) => available(p.atomId));
    const probe = probeIndex >= 0 ? this.probeQueue.splice(probeIndex, 1)[0] : undefined;
    if (probe) {
      const atom = this.tryAtom(probe.atomId);
      if (atom) {
        return this.bareIntent({
          cueItemId: `${probe.atomId}#${atom.problemForms[0] ?? 'default'}`,
          atomId: probe.atomId,
          familyId: atom.factFamilyId ?? `fam.${atom.domain}.${probe.atomId}`,
          purpose: 'discovery',
          reason: `probe:${probe.ruleId}`,
          codes: ['PROBE', probe.ruleId],
          learner,
          contextNovelty: 'new-values',
        });
      }
    }

    // 5) In-session follow-ups from the feedback planner.
    const followUpIndex = this.followUpQueue.findIndex((f) => available(f.atomId));
    const followUp = followUpIndex >= 0 ? this.followUpQueue.splice(followUpIndex, 1)[0] : undefined;
    if (followUp) {
      const source = this.tryAtom(followUp.atomId);
      if (source) {
        const support = followUp.kind === 'guidedReconstruction';
        const rule = followUp.misconceptionId;
        const evidence = rule ? learner.atoms[source.id]?.misconceptions[rule]?.evidence ?? 0 : 0;
        const target = support && rule && evidence >= this.curCfg.repairTriggerConceptErrors
          ? this.curriculum.rollbackTarget(source.id, rule)
          : source;
        const atom = available(target.id) ? target : source;
        const codes = ['FOLLOW_UP', followUp.kind.toUpperCase()];
        if (support) codes.push('TEACHING_MODE');
        if (atom.id !== source.id) codes.push('PREREQUISITE_REPAIR');
        return this.bareIntent({
          cueItemId: `${atom.id}#${atom.problemForms[0] ?? 'default'}`,
          atomId: atom.id,
          familyId: atom.factFamilyId ?? `fam.${atom.domain}.${atom.id}`,
          purpose: support ? 'relearn' : 'transfer',
          reason: `follow-up:${followUp.kind}`,
          codes,
          learner,
          contextNovelty:
            followUp.kind === 'representationChange' ? 'new-representation' : 'new-surface',
        });
      }
    }

    // 5b) Stretch probe (P3): after a clean run, ONE look past the frontier —
    //     purpose 'discovery', so a miss is information, never a debt, and
    //     the minigame's "Not today" is a fine answer (declining a discovery
    //     item classifies as not-ready, G-13). Never during placement
    //     discovery, never after an error, never more than the session cap.
    if (
      !this.discovering &&
      this.stretchProbesIssued < learning.learner.maxStretchProbesPerSession &&
      this.independentRun >= learning.learner.stretchProbeMinScored
    ) {
      const introduced = new Set(states.map((s) => s.atomId));
      const stretchLadder = this.tableStatusFor(learner, states);
      const frontier = this.curriculum
        .getProbeFrontier(learner)
        .filter(
          (a) =>
            !introduced.has(a.id) &&
            available(a.id) &&
            // The ladder's own "have a go?" probes look ahead at tables;
            // a stretch never reaches a closed table's facts.
            (!stretchLadder || factOpen(a.id, stretchLadder)) &&
            learner.atoms[a.id]?.declines?.lastDay !== day.dayNumber,
        );
      const candidate = frontier[frontier.length - 1]; // deepest: genuinely a stretch
      if (candidate) {
        this.stretchProbesIssued += 1;
        this.independentRun = 0;
        return this.bareIntent({
          cueItemId: `${candidate.id}#${candidate.problemForms[0] ?? 'default'}`,
          atomId: candidate.id,
          familyId: candidate.factFamilyId ?? `fam.${candidate.domain}.${candidate.id}`,
          purpose: 'discovery',
          reason: 'stretch probe: a look past the frontier after a clean run',
          codes: ['STRETCH_PROBE'],
          learner,
          contextNovelty: 'new-values',
        });
      }
    }

    // 5c) "Have a go?" table probe (progression slice 1): after a clean run,
    //     a first sight of a fact from the table the child is on or the next
    //     one, so a child who already knows a table can skip ahead. Purpose
    //     'discovery': "Not today" is a fine answer and a miss is never
    //     counted against them. Only once the tables have begun.
    const tableProbe = this.nextTableProbe(learner, states, day, available);
    if (tableProbe) return tableProbe;

    // A sustained clean run can bring forward a transfer task already in
    // the plan. Its normal cue budget, due items and stop offer still apply.
    if (!this.discovering && this.independentRun >= this.sesCfg.boredomFluentRunThreshold) {
      const transfer = this.nextTaskIntentWhere(plan, day,
        (id) => learner.atoms[id]?.declines?.lastDay !== day.dayNumber && available(id), 'transfer');
      if (transfer) {
        this.independentRun = 0;
        return { ...transfer, selectionReasonCodes: [...transfer.selectionReasonCodes, 'FLUENT_RUN_TRANSFER'] };
      }
    }

    // 6) Next plan slot, honouring the never-immediately-identical rule and
    //    the per-cue scored-attempt cap.
    const deferredCues = new Set(day.deferredCues);
    // Respecting a "not today" (G-13): an atom the child declined TODAY steps
    // to the back of the queue — once, like a deferred cue, so it is rested,
    // never starved.
    const restedAtoms = new Set(
      Object.entries(learner.atoms)
        .filter(([, a]) => a.declines?.lastDay != null && a.declines.lastDay === day.dayNumber)
        .map(([atomId]) => atomId),
    );
    // Keep slots this place cannot pose in their original order for the
    // next matching chore or shop. Only a child's deferral moves one back.
    for (let i = 0; i < runtime.pending.length;) {
      const slot = runtime.pending[i]!;
      if (match && !match(slot.intent.atomId)) {
        i++;
        continue;
      }
      runtime.pending.splice(i, 1);
      const cue = slot.intent.cueItemId;
      if (runtime.taken?.has(cue)) continue; // served by a scoped pull
      if (this.blockedCue(cue)) continue;
      if (!this.canPose(slot.intent.atomId)) continue;
      if (this.remediations.some((r) => r.cueItemId === cue && !r.retestIssued)) {
        continue; // the retest path owns this cue now
      }
      if (deferredCues.has(cue)) {
        runtime.pending.push(slot);
        deferredCues.delete(cue); // avoid infinite defer loops
        continue;
      }
      if (restedAtoms.has(slot.intent.atomId)) {
        runtime.pending.push(slot);
        restedAtoms.delete(slot.intent.atomId);
        continue;
      }
      const state = this.data
        .itemStates(this.activeProfile ?? plan.profileId)
        .find((s) => s.cueItemId === cue);
      if (state?.teachingMode) {
        // Scored testing suspended → teaching-mode relearn intent instead.
        return {
          ...slot.intent,
          purpose: 'relearn',
          schedulerReason: 'teaching mode: scored testing suspended',
          selectionReasonCodes: [...slot.intent.selectionReasonCodes, 'TEACHING_MODE'],
        };
      }
      return slot.intent;
    }
    return null;
  }

  /**
   * Scoped pull (G-14): an embedded moment (wholesaler, shop, stall) draws a
   * MATCHING due/new slot from the same session plan the chores use — so
   * spacing, recall targets and share allocation govern money atoms too —
   * without consuming anything the chore flow is still owed. Serves plan
   * slots only; the remediation/probe/follow-up queues stay with the
   * ordinary walk.
   */
  nextTaskIntentWhere(
    plan: SessionPlan,
    day: GameDayState,
    match: (atomId: AtomId) => boolean,
    share?: SessionPlanSlot['share'],
  ): TaskIntent | null {
    const runtime = this.planRuntime.get(plan) ?? { pending: [...plan.slots] };
    this.planRuntime.set(plan, runtime);
    const taken = (runtime.taken ??= new Set<string>());
    const deferredCues = new Set(day.deferredCues);
    const teachingCues = new Set(this.data.itemStates(plan.profileId)
      .filter((state) => state.teachingMode).map((state) => state.cueItemId));
    for (const slot of runtime.pending) {
      const cue = slot.intent.cueItemId;
      if (taken.has(cue) || (share && slot.share !== share)) continue;
      if (share && teachingCues.has(cue)) continue;
      if (!match(slot.intent.atomId) || !this.canPose(slot.intent.atomId)) continue;
      if (this.blockedCue(cue)) continue;
      if (deferredCues.has(cue)) continue;
      if (this.remediations.some((r) => r.cueItemId === cue && !r.retestIssued)) continue;
      taken.add(cue);
      if (teachingCues.has(cue)) {
        return { ...slot.intent, purpose: 'relearn',
          selectionReasonCodes: [...slot.intent.selectionReasonCodes, 'TEACHING_MODE'] };
      }
      return slot.intent;
    }
    return null;
  }

  // -------------------------------------------------------------------------
  // Intent helpers
  // -------------------------------------------------------------------------

  private blockedCue(cueItemId: CueItemId): boolean {
    return (this.attemptsByCue.get(cueItemId) ?? 0) >= this.cfg.maxScoredAttemptsPerCue;
  }

  private tryAtom(atomId: string): import('@core/types').AtomDef | null {
    try {
      return this.curriculum.getAtom(atomId);
    } catch {
      return null;
    }
  }

  private relatedCueFor(
    r: Remediation,
    states: readonly ItemState[],
    learner: LearnerState,
    available: (id: AtomId) => boolean,
  ): TaskIntent | null {
    // Prefer a sibling cue in the same family, then a critical prerequisite,
    // then the same atom under a different prompt form — never the identical cue.
    const sibling = states.find(
      (s) => s.familyId === r.familyId && s.cueItemId !== r.cueItemId && !s.teachingMode && available(s.atomId),
    );
    if (sibling) {
      return this.intentForState(sibling, learner, 'relatedSupport', this.clock.nowUtcMs(), [
        'RELATED_SUPPORT',
        'FAMILY_SIBLING',
      ]);
    }
    const atom = this.tryAtom(r.atomId);
    if (atom) {
      const options = atom.prerequisites.filter((p) => available(p.atomId));
      const prereq = options.find((p) => p.critical) ?? options[0];
      if (prereq) {
        const prereqAtom = this.tryAtom(prereq.atomId);
        if (prereqAtom) {
          return this.bareIntent({
            cueItemId: `${prereq.atomId}#${prereqAtom.problemForms[0] ?? 'default'}`,
            atomId: prereq.atomId,
            familyId: prereqAtom.factFamilyId ?? `fam.${prereqAtom.domain}.${prereq.atomId}`,
            purpose: 'relatedSupport',
            reason: 'related support: prerequisite',
            codes: ['RELATED_SUPPORT', 'PREREQUISITE'],
            learner,
            contextNovelty: 'practised',
          });
        }
      }
      const otherForm = atom.problemForms.find((f) => f !== r.promptForm);
      if (otherForm && available(r.atomId)) {
        return this.bareIntent({
          cueItemId: `${r.atomId}#${otherForm}`,
          atomId: r.atomId,
          familyId: r.familyId,
          purpose: 'relatedSupport',
          reason: 'related support: varied form',
          codes: ['RELATED_SUPPORT', 'VARIED_FORM'],
          learner,
          contextNovelty: 'new-surface',
        });
      }
    }
    return null;
  }

  private intentForState(
    state: ItemState,
    learner: LearnerState,
    purpose: TaskPurpose,
    nowUtc: number,
    codes: readonly string[],
  ): TaskIntent {
    const stage = learner.atoms[state.atomId]?.stage ?? 'M0';
    const recall = stabilityPredictRecall(state, nowUtc, this.cfg);
    return {
      cueItemId: state.cueItemId,
      atomId: state.atomId,
      familyId: state.familyId,
      promptForm: promptFormOf(state.cueItemId),
      targetRepresentation: representationForStage(stage),
      stage,
      purpose,
      schedulerReason: `${purpose}: R=${recall.toFixed(2)}, S=${state.stabilityDays.toFixed(2)}d`,
      selectionReasonCodes: codes,
      predictedRecall: recall,
      previousIntervalSeconds: recallIntervalSeconds(state, nowUtc),
      contextNovelty: 'practised',
      isBridgeItem: false,
      isDelayedCheck: false,
    };
  }

  private intentForNewAtom(
    atom: import('@core/types').AtomDef,
    learner: LearnerState,
  ): TaskIntent {
    // First contact is always concrete (manipulatives D2: M0/M1, never symbol-first).
    const stage = learner.atoms[atom.id]?.stage ?? 'M0';
    const promptForm = atom.problemForms[0] ?? 'default';
    return {
      cueItemId: `${atom.id}#${promptForm}`,
      atomId: atom.id,
      familyId: atom.factFamilyId ?? `fam.${atom.domain}.${atom.id}`,
      promptForm,
      targetRepresentation: representationForStage(stage === 'M0' || stage === 'M1' ? stage : 'M0'),
      stage: stage === 'M0' || stage === 'M1' ? stage : 'M0',
      purpose: 'new',
      schedulerReason: 'new item: curriculum-ready, D13-scored',
      selectionReasonCodes: ['NEW_ITEM'],
      predictedRecall: null,
      previousIntervalSeconds: null,
      contextNovelty: 'new-values',
      isBridgeItem: false,
      isDelayedCheck: false,
    };
  }

  private bareIntent(args: {
    cueItemId: CueItemId;
    atomId: string;
    familyId: string;
    purpose: TaskPurpose;
    reason: string;
    codes: readonly string[];
    learner: LearnerState;
    contextNovelty: TaskIntent['contextNovelty'];
    isDelayedCheck?: boolean;
  }): TaskIntent {
    const stage = args.learner.atoms[args.atomId]?.stage ?? 'M0';
    return {
      cueItemId: args.cueItemId,
      atomId: args.atomId,
      familyId: args.familyId,
      promptForm: promptFormOf(args.cueItemId),
      targetRepresentation: representationForStage(stage),
      stage,
      purpose: args.purpose,
      schedulerReason: args.reason,
      selectionReasonCodes: args.codes,
      predictedRecall: null,
      previousIntervalSeconds: null,
      contextNovelty: args.contextNovelty,
      isBridgeItem: false,
      isDelayedCheck: args.isDelayedCheck ?? false,
    };
  }
}

/**
 * The representation a concept still needs for ConceptSecure (evidence in at
 * least two of hands-on, pictures and symbols), or null when it has two.
 */
function missingRepresentation(learner: LearnerState, atomId: AtomId): Representation | null {
  const ch = learner.atoms[atomId]?.channels ?? {};
  const has = (c: 'conceptInteractive' | 'conceptVisual' | 'conceptSymbolic') => (ch[c]?.effectiveEvidence ?? 0) > 0;
  const seen = [has('conceptInteractive'), has('conceptVisual'), has('conceptSymbolic')].filter(Boolean).length;
  if (seen >= 2) return null;
  return has('conceptVisual') ? 'animal-manipulative' : 'pictorial';
}

export function createScheduler(opts: SchedulerOptions): SpacedScheduler {
  return new SpacedScheduler(opts);
}
