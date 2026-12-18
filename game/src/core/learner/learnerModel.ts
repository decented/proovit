/**
 * The lightweight learner model (brief: adaptive-learner-discovery-lightweight
 * -hybrid). Weighted Bayesian Beta accumulators per atom-channel; no age input,
 * no single level, no MIRT/BKT/bandit machinery (full-hybrid brief: roadmap
 * only — the seams here are the door it later walks through).
 *
 * Headless, deterministic, pure: `processEvidence` returns a new LearnerState
 * and never mutates its input. All time comes from `record.gameDay`; no clock,
 * no RNG, no I/O. Scheduler owns forgetting/stability/due outright — nothing
 * here computes forgetting (brief D3/D14; decisions.md A-4 gives this module
 * the single public `masteryTier`).
 */

import type {
  AtomDef,
  AtomId,
  AtomLearnerState,
  AtomStateSnapshot,
  BetaState,
  ConceptChannel,
  CurriculumMasteryState,
  EvidenceRecord,
  LearnerState,
  MasteryTier,
  ParentSummary,
  ProfileId,
  Representation,
  ScaffoldLevel,
  SchedulerMasteryState,
  SessionMotivationState,
  SkillTagId,
  StringKey,
  TaskInstance,
  TransferDistance,
} from '../types';
import type { LearnerModel } from '../ports';
import { learning } from '@tuning/index';
import { eligibleLnRt, rtKeyFor } from '@core/scheduler/stability';
import { isIndependentSuccess } from '@core/evidence/independence';
import { scaffoldProfileFor } from '@core/curriculum/stageEngine';
import { isRetiredAtom } from '@core/curriculum/tableLadder';
import {
  betaMean,
  betaSigma,
  conservativeBounds,
  decayTowardPrior,
  makeBeta,
  updateBeta,
} from './beta';
import {
  accessRisk,
  applyAccessEvidence,
  credibleAccessDiscount,
} from './accessModel';

const L = learning.learner;
const F = learning.feedback;
const CUR = learning.curriculum;
const EV = learning.evidence;
const SCHED = learning.scheduler;

/**
 * Local structural constants not yet in the tuning registry. // TODO(feel): review values.
 */
const LOCAL = {
  ...learning.learner,
  /** matchedErrorRules prefix marking a satisfied counterexample. */
  counterexamplePrefix: 'counter:',
} as const;

export interface LearnerModelDeps {
  /** Injected curriculum registry (core never imports content directly). */
  atoms: readonly AtomDef[];
  /**
   * Optional scheduler mastery lookup for `masteryTier` D13 ("stable
   * scheduler retrieval"). When absent, fact-atom stability is unknown and
   * the tier stays conservatively below fluent.
   */
  schedulerState?: (atomId: AtomId) => SchedulerMasteryState | null;
}

export function createEmptyLearnerState(profileId: ProfileId): LearnerState {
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

function emptyAtomState(): AtomLearnerState {
  return {
    channels: {},
    support: { minimumHelpfulHint: null, independentSuccesses: 0, scaffoldedSuccesses: 0 },
    misconceptions: {},
    stage: 'M0',
    recentContextFamilies: [],
  };
}

/**
 * Interpret a "not today" (G-13) from its context — never by asking the
 * child. Support already delivered means they were struggling and put it
 * down (notConfident). A cold put-down on unfamiliar ground is notReady;
 * on practised ground, notInterested. A heuristic, not a verdict: the
 * counts accumulate per atom and the pattern is what gets read.
 */
export function classifyDecline(
  record: EvidenceRecord,
): 'notConfident' | 'notReady' | 'notInterested' {
  if (record.support.hints.length > 0 || record.response.errorType != null) {
    return 'notConfident';
  }
  if (
    record.selection.contextNovelty !== 'practised' ||
    record.selection.purpose === 'discovery'
  ) {
    return 'notReady';
  }
  return 'notInterested';
}

/** Scaffold-independence weight from the max assist level used (brief D5). */
export function scaffoldIndependenceWeight(assistLevel: number): number {
  if (assistLevel <= 0) return L.weightCleanIndependent;
  if (assistLevel <= 3) return L.weightAfterGeneralPrompt; // restate/attention/conceptual
  if (assistLevel === 4) return L.weightAfterSpecificHint; // strategic hint
  return L.weightAfterReveal; // demonstration/reveal: teaching, no mastery claim
}

/** Which channel a record's evidence lands in (brief D3 routing). */
export function channelFor(
  representation: Representation,
  transferDistance: TransferDistance,
  atomKind: AtomDef['kind'] | undefined,
): ConceptChannel {
  if (transferDistance === 'cross-context' || transferDistance === 'far') return 'transferNovel';
  if (
    transferDistance === 'near' ||
    transferDistance === 'spatial' ||
    transferDistance === 'linguistic' ||
    transferDistance === 'unknown-position'
  ) {
    return 'transferNear';
  }
  if (atomKind === 'fact') return 'procedural';
  if (representation === 'animal-manipulative' || representation === 'neutral-manipulative') {
    return 'conceptInteractive';
  }
  if (representation === 'symbolic') return 'conceptSymbolic';
  return 'conceptVisual'; // pictorial / diagram / oral
}

function baseConceptChannel(representation: Representation): ConceptChannel {
  if (representation === 'animal-manipulative' || representation === 'neutral-manipulative') {
    return 'conceptInteractive';
  }
  if (representation === 'symbolic') return 'conceptSymbolic';
  return 'conceptVisual';
}

function poolChannels(atom: AtomLearnerState): BetaState {
  let alpha = L.priorAlpha;
  let beta = L.priorBeta;
  let effective = 0;
  let lastDay: number | null = null;
  for (const s of Object.values(atom.channels)) {
    if (!s) continue;
    alpha += s.alpha - L.priorAlpha;
    beta += s.beta - L.priorBeta;
    effective += s.effectiveEvidence;
    if (s.lastObservedDay !== null && (lastDay === null || s.lastObservedDay > lastDay)) {
      lastDay = s.lastObservedDay;
    }
  }
  return { alpha, beta, lastObservedDay: lastDay, effectiveEvidence: effective };
}

function schedulerStable(s: SchedulerMasteryState | null): boolean {
  return s === 'secure' || s === 'durable' || s === 'maintenance';
}

export function createLearnerModel(deps: LearnerModelDeps): LearnerModel {
  const atomById = new Map<AtomId, AtomDef>(deps.atoms.map((a) => [a.id, a]));
  const atomsBySkillTag = new Map<SkillTagId, AtomDef[]>();
  for (const atom of deps.atoms) {
    for (const tag of atom.skillTags ?? []) {
      const list = atomsBySkillTag.get(tag) ?? [];
      list.push(atom);
      atomsBySkillTag.set(tag, list);
    }
  }

  function processEvidence(record: EvidenceRecord, state: LearnerState): LearnerState {
    const day = record.gameDay;
    const next: LearnerState = {
      ...state,
      atoms: { ...state.atoms },
      strategies: { ...state.strategies },
      latencyBaselines: { ...state.latencyBaselines },
    };

    // --- access observations + latency baseline (always, even on discard) ---
    next.access = applyAccessEvidence(state.access, record);
    const latencyKey = record.task.interactionDemand;
    const activeMs = record.interaction.latency.decisionMs + record.interaction.latency.executionMs;
    if (!record.interaction.latency.interrupted && activeMs > 0) {
      const baseline = next.latencyBaselines[latencyKey];
      next.latencyBaselines[latencyKey] = baseline
        ? {
            ewmaMs: baseline.ewmaMs + L.latencyBaselineEwma * (activeMs - baseline.ewmaMs),
            n: baseline.n + 1,
          }
        : { ewmaMs: activeMs, n: 1 };
    }

    // --- scheduler RT/pace baselines (adaptive-retrieval D6) ---
    // Mirrors the scheduler's in-memory observation rules exactly, so that
    // rehydrating from the persisted learner state reproduces the identical
    // baselines after a relaunch (per-child RT personalisation and the pace
    // estimate must survive across sessions).
    const lnRt = eligibleLnRt(record);
    if (lnRt != null) {
      const rtKey = rtKeyFor(record);
      const rtList = [...(state.rtSamples?.[rtKey] ?? []), lnRt].slice(-SCHED.rtSampleCap);
      next.rtSamples = { ...(state.rtSamples ?? {}), [rtKey]: rtList };
    }
    const paceMs =
      record.interaction.latency.decisionMs +
      record.interaction.latency.executionMs +
      record.interaction.latency.excludedMs;
    if (Number.isFinite(paceMs) && paceMs > 0) {
      next.paceSamplesMs = [...(state.paceSamplesMs ?? []), paceMs].slice(
        -SCHED.paceSampleWindow,
      );
    }

    // --- maths interpretability (brief D5): interface/ambiguous ⇒ zero maths ---
    const errorClass = record.response.errorClass;
    const mathInterpretability = errorClass === 'interface' || errorClass === 'ambiguous' ? 0 : 1;

    let reliability = 1;
    if (record.response.completionState === 'interrupted') {
      reliability *= LOCAL.interruptedReliability;
    }
    if (record.selection.lowEvidentialWeight) reliability *= LOCAL.immediateRepeatReliability;

    const correct = record.response.correct;
    const assistLevel = Math.max(
      record.support.assistLevel,
      ...record.support.hints.map((h) => h.stage),
      0,
    );
    const independence = record.support.workedSolutionShown
      ? L.weightAfterReveal : scaffoldIndependenceWeight(assistLevel);
    const scored = record.response.scored && record.response.completionState === 'completed';

    // A retry earns the same partial credit as in the evidence record.
    // When a hint was used its own lower weight already applies.
    const repairWeight = record.response.selfCorrected && assistLevel === 0
      ? SCHED.qualitySelfCorrected : 1;
    const successWeight = independence * mathInterpretability * reliability * repairWeight;
    const accessDiscount = correct
      ? 0
      : credibleAccessDiscount(next.access, record.task.demands, record.task.interactionDemand, day);
    const failureWeight =
      L.weightCleanErrorNegative * mathInterpretability * reliability * (1 - accessDiscount);

    const cleanIndependentSuccess = isIndependentSuccess(record) && mathInterpretability === 1;

    const primaryAtomIds = record.task.atomIds.slice(0, L.maxAtomChannelsPerEvent);
    let channelBudget = L.maxAtomChannelsPerEvent;

    for (const atomId of primaryAtomIds) {
      if (channelBudget <= 0) break;
      const def = atomById.get(atomId);
      const prev = state.atoms[atomId] ?? emptyAtomState();
      const atom: AtomLearnerState = {
        ...prev,
        channels: { ...prev.channels },
        support: { ...prev.support },
        misconceptions: { ...prev.misconceptions },
      };

      // Stage is StageEngine-owned — adopt the snapshot, never recompute.
      const snapshot = record.stateAfter.find((s: AtomStateSnapshot) => s.atomId === atomId);
      if (snapshot?.stage) atom.stage = snapshot.stage;

      const channel = channelFor(record.task.representation, record.task.transferDistance, def?.kind);
      const applyChannel = (ch: ConceptChannel, isSuccess: boolean, weight: number) => {
        if (channelBudget <= 0 || weight <= 0) return;
        const existing = decayTowardPrior(atom.channels[ch] ?? makeBeta(), day);
        atom.channels[ch] = updateBeta(existing, isSuccess, weight, day);
        channelBudget -= 1;
      };

      if (scored) {
        if (correct) {
          applyChannel(channel, true, successWeight);
          // Transfer successes also feed the base concept channel moderately
          // (brief D5) — transfer evidence never substitutes for it entirely.
          if (channel === 'transferNear' || channel === 'transferNovel') {
            applyChannel(
              baseConceptChannel(record.task.representation),
              true,
              successWeight * LOCAL.transferConceptSpillover,
            );
          }
        } else if (mathInterpretability === 1 && errorClass === 'mathematical') {
          applyChannel(channel, false, failureWeight);
        }
      }

      // --- support accounting (brief D5/D6) ---
      if (correct && mathInterpretability === 1 && record.response.completionState === 'completed') {
        if (cleanIndependentSuccess) {
          atom.support.independentSuccesses += 1;
        } else if (independence > 0 || record.support.workedSolutionShown || !record.response.scored) {
          atom.support.scaffoldedSuccesses += 1;
          if (assistLevel > 0) {
            atom.support.minimumHelpfulHint =
              atom.support.minimumHelpfulHint === null
                ? assistLevel
                : Math.min(atom.support.minimumHelpfulHint, assistLevel);
          }
        }
      }

      // --- misconception evidence with decay (brief D3; feedback tuning) ---
      for (const [id, entry] of Object.entries(atom.misconceptions)) {
        const idle = Math.max(0, day - entry.lastSeenDay);
        const kept = entry.evidence * Math.pow(0.5, idle / F.misconceptionDecayHalfLifeSessions);
        if (kept < LOCAL.misconceptionFloor) {
          delete atom.misconceptions[id];
        } else {
          atom.misconceptions[id] = { evidence: kept, lastSeenDay: entry.lastSeenDay };
        }
      }
      if (
        !correct &&
        errorClass === 'mathematical' &&
        record.response.errorType &&
        mathInterpretability === 1
      ) {
        const id = record.response.errorType;
        const prevEntry = atom.misconceptions[id];
        atom.misconceptions[id] = {
          evidence: (prevEntry?.evidence ?? 0) + reliability,
          lastSeenDay: day,
        };
      }
      // Counterexample recovery: a correct result on a discriminating task
      // sharply reduces the standing posterior (feedback brief D2/tuning).
      if (correct) {
        for (const marker of record.response.matchedErrorRules) {
          if (!marker.startsWith(LOCAL.counterexamplePrefix)) continue;
          const id = marker.slice(LOCAL.counterexamplePrefix.length);
          const entry = atom.misconceptions[id];
          if (entry) {
            const reduced = entry.evidence * F.counterexampleReductionFactor;
            if (reduced < LOCAL.misconceptionFloor) delete atom.misconceptions[id];
            else atom.misconceptions[id] = { evidence: reduced, lastSeenDay: entry.lastSeenDay };
          }
        }
      }

      // --- "not today" accounting (G-13): interpreted, accumulated, and
      // --- never a channel update — a decline moves no maths evidence.
      if (record.response.completionState === 'declined') {
        const kind = classifyDecline(record);
        const prevDeclines = atom.declines ?? {
          total: 0,
          notConfident: 0,
          notReady: 0,
          notInterested: 0,
          lastDay: null,
        };
        atom.declines = {
          ...prevDeclines,
          total: prevDeclines.total + 1,
          [kind]: prevDeclines[kind] + 1,
          lastDay: day,
        };
      }

      // --- context history for novelty stamping ---
      atom.recentContextFamilies = [
        ...atom.recentContextFamilies.filter((f) => f !== record.task.contextFamily),
        record.task.contextFamily,
      ].slice(-EV.contextHistoryLength);

      next.atoms[atomId] = atom;

      // --- prerequisite propagation: upward-only, conservative (brief D7) ---
      // Heavy scaffolding substitutes for prerequisites — no propagation when
      // the ghost layout was doing the structural work. When the record
      // carries no explicit scaffold profile, derive it from the stage the
      // task ran at (the profile the stage engine mounts for that stage), so
      // M0 full-ghost successes never leak prerequisite credit.
      const ghostSlots =
        record.support.scaffolds?.ghostSlots ?? scaffoldProfileFor(record.task.stage).ghostSlots;
      if (cleanIndependentSuccess && def && ghostSlots !== 'full') {
        for (const prereq of def.prerequisites) {
          if (channelBudget <= 0) break;
          // Prefer the atom state already updated within THIS record's
          // processing (primary update or an earlier atom's propagation) —
          // reading the pre-record snapshot would silently discard it.
          const prevPrereq =
            next.atoms[prereq.atomId] ?? state.atoms[prereq.atomId] ?? emptyAtomState();
          const target: AtomLearnerState = {
            ...prevPrereq,
            channels: { ...prevPrereq.channels },
            support: { ...prevPrereq.support },
            misconceptions: { ...prevPrereq.misconceptions },
          };
          const existing = decayTowardPrior(target.channels[channel] ?? makeBeta(), day);
          target.channels[channel] = updateBeta(
            existing,
            true,
            L.prereqPropagationWeight * successWeight,
            day,
          );
          next.atoms[prereq.atomId] = target;
          channelBudget -= 1;
        }
      }
      // Advanced-task FAILURE never propagates to prerequisites, and
      // prerequisite success never updates dependents — structurally absent.
    }

    // --- strategy observations (observed-use Beta, brief D3) ---
    for (const strategyId of record.response.strategyObservations) {
      const existing = decayTowardPrior(next.strategies[strategyId] ?? makeBeta(), day);
      next.strategies[strategyId] = updateBeta(existing, true, reliability, day);
    }

    // --- discovery completion bookkeeping (brief D12) ---
    if (!state.discoveryComplete) {
      const observed = Object.values(next.atoms).reduce(
        (sum, a) =>
          sum + Object.values(a.channels).reduce((s, c) => s + (c ? c.effectiveEvidence : 0), 0),
        0,
      );
      if (observed >= L.discoveryObservationTarget) next.discoveryComplete = true;
    }

    return next;
  }

  function relevantEstimate(atom: AtomLearnerState | undefined, channel: ConceptChannel): number {
    if (!atom) return betaMean(makeBeta());
    const s = atom.channels[channel];
    if (s) return betaMean(s);
    // Unobserved requested channel: conservative — prior mean, not transferred
    // credit from other channels (manipulative success never implies symbolic).
    return betaMean(makeBeta());
  }

  function predictTaskSuccess(instance: TaskInstance, state: LearnerState): number {
    // Noisy-AND over the required atoms' relevant channels (brief D11).
    let p = 1;
    for (const atomId of [instance.intent.atomId]) {
      const def = atomById.get(atomId);
      const channel = channelFor(instance.representation, 'none', def?.kind);
      p *= relevantEstimate(state.atoms[atomId], channel);
      // Critical prerequisites participate unless the scaffold substitutes.
      if (def) {
        for (const prereq of def.prerequisites) {
          if (!prereq.critical) continue;
          const pooled = state.atoms[prereq.atomId]
            ? betaMean(poolChannels(state.atoms[prereq.atomId] as AtomLearnerState))
            : betaMean(makeBeta());
          p *= Math.max(pooled, 0.5); // weak floor: uncertainty, not failure
        }
      }
    }
    return Math.max(0.01, Math.min(0.99, p));
  }

  function masteryTier(skillTag: SkillTagId, state: LearnerState): MasteryTier {
    const atoms = atomsBySkillTag.get(skillTag) ?? [];
    if (atoms.length === 0) return 'learning'; // unknown skill: caught kindly
    let worstLower = 1;
    let independents = 0;
    let anyEvidence = false;
    let factsStable = true;
    for (const def of atoms) {
      const atom = state.atoms[def.id];
      if (!atom) {
        worstLower = 0;
        continue;
      }
      anyEvidence = true;
      const pooled = poolChannels(atom);
      const bounds = conservativeBounds(pooled);
      worstLower = Math.min(worstLower, pooled.effectiveEvidence > 0 ? bounds.lower : 0);
      independents += atom.support.independentSuccesses;
      if (def.kind === 'fact') {
        const sched = deps.schedulerState ? deps.schedulerState(def.id) : null;
        if (!schedulerStable(sched)) factsStable = false;
      }
    }
    if (!anyEvidence) return 'learning';
    if (worstLower < L.learningUpperBound || independents < L.learningMinIndependent) {
      return 'learning';
    }
    if (worstLower >= L.fluentLowerBound && independents >= L.fluentMinIndependent && factsStable) {
      return 'fluent';
    }
    return 'consolidating';
  }

  function atomMasteryState(atomId: AtomId, state: LearnerState): CurriculumMasteryState {
    const atom = state.atoms[atomId];
    if (!atom) return 'NotIntroduced';
    const pooled = poolChannels(atom);
    if (pooled.effectiveEvidence <= 0) return 'NotIntroduced';

    // Repair: repeated conceptual-error evidence outweighs progress states
    // (developmental-progression D5; a retrieval lapse alone is NOT repair).
    const misconceptionLoad = Object.values(atom.misconceptions).reduce(
      (max, m) => Math.max(max, m.evidence),
      0,
    );
    if (misconceptionLoad >= CUR.repairTriggerConceptErrors) return 'Repair';

    const successes = atom.support.independentSuccesses + atom.support.scaffoldedSuccesses;
    if (successes < CUR.conceptIntroducedSuccesses) return 'Introduced';

    const conceptChannels: ConceptChannel[] = [
      'conceptInteractive',
      'conceptVisual',
      'conceptSymbolic',
    ];
    const observedConcept = conceptChannels.filter(
      (ch) => (atom.channels[ch]?.effectiveEvidence ?? 0) > 0,
    );
    const pooledBounds = conservativeBounds(pooled);
    const conceptSecure =
      observedConcept.length >= CUR.minRepresentations &&
      pooledBounds.mean >= CUR.conceptSecureAccuracy &&
      pooledBounds.lower >= L.learningUpperBound;
    if (!conceptSecure) return 'Introduced';

    const def = atomById.get(atomId);
    const proc = atom.channels.procedural;
    if (def?.kind === 'fact' || proc) {
      const procBounds = proc ? conservativeBounds(proc) : null;
      const fluent =
        procBounds !== null &&
        procBounds.mean >= CUR.fluentAccuracy &&
        procBounds.lower >= L.fluentLowerBound;
      // NOTE: latency is deliberately absent — advisory only per curriculum D5.
      if (fluent) {
        const sched = deps.schedulerState ? deps.schedulerState(atomId) : null;
        if (sched === 'durable' || sched === 'maintenance') return 'Durable';
        return 'Fluent';
      }
      return 'Acquiring';
    }
    return 'ConceptSecure';
  }

  function scaffoldFor(atomId: AtomId, state: LearnerState): ScaffoldLevel {
    // A = full support … D = independent (fading direction; manipulatives brief).
    const atom = state.atoms[atomId];
    if (!atom) return 'A';
    const pooled = poolChannels(atom);
    if (pooled.effectiveEvidence <= 0) return 'A';
    const bounds = conservativeBounds(pooled);
    if (
      bounds.lower >= L.stepUpLowerBound &&
      atom.support.independentSuccesses >= L.cleanSuccessesForStepUp
    ) {
      return 'D';
    }
    if (bounds.lower >= L.learningUpperBound) return 'C';
    if (bounds.mean >= L.learningUpperBound) return 'B';
    return 'A';
  }

  function selectorInputs(
    instance: TaskInstance,
    state: LearnerState,
    session: SessionMotivationState,
  ): {
    informationValue: number;
    learningValue: number;
    transferNeed: number;
    representationNeed: number;
    accessRisk: number;
  } {
    const atomId = instance.intent.atomId;
    const atom = state.atoms[atomId];
    const def = atomById.get(atomId);
    const channel = channelFor(instance.representation, 'none', def?.kind);

    // Information value: normalised uncertainty on the channel this task
    // exercises; a channel never observed is maximally informative.
    const channelState = atom?.channels[channel];
    const sigma = channelState ? betaSigma(channelState) : betaSigma(makeBeta());
    const maxSigma = betaSigma(makeBeta());
    let informationValue = Math.min(1, sigma / maxSigma);
    if (!state.discoveryComplete) {
      informationValue = Math.min(1, informationValue * L.discoveryInfoWeightMultiplier);
    }

    // Learning value: peak in the productive-struggle band around the
    // instructional mix's sweet spot. TODO(feel): shape is a feel-adjacent curve;
    // the mechanism (predictTaskSuccess-driven) is the contract.
    const p = predictTaskSuccess(instance, state);
    const learningValue = Math.max(0, 1 - Math.abs(p - L.mixInstructional) / L.mixInstructional);

    // Transfer need: concept established but transfer channels unobserved/weak.
    const conceptStrength = atom
      ? Math.max(
          ...(['conceptInteractive', 'conceptVisual', 'conceptSymbolic'] as ConceptChannel[]).map(
            (ch) => (atom.channels[ch] ? betaMean(atom.channels[ch] as BetaState) : 0),
          ),
        )
      : 0;
    const transferStrength = atom
      ? Math.max(
          ...(['transferNear', 'transferNovel'] as ConceptChannel[]).map((ch) =>
            atom.channels[ch] ? betaMean(atom.channels[ch] as BetaState) : 0,
          ),
        )
      : 0;
    const transferNeed = Math.max(0, conceptStrength - transferStrength);

    // Representation need: the requested representation's channel lags the
    // best-established one (manipulative success must not stand in for it).
    const requestedStrength = channelState
      ? betaMean(channelState) * Math.min(1, channelState.effectiveEvidence)
      : 0;
    const representationNeed = Math.max(0, conceptStrength - requestedStrength);

    // Frustration dampens stretch: prefer safer tasks when the session is hard.
    const frustrationDamp = 1 - session.frustrationProxy * 0.5;

    return {
      informationValue: informationValue * frustrationDamp,
      learningValue,
      transferNeed,
      representationNeed,
      accessRisk: accessRisk(
        state.access,
        instance.demands,
        instance.interactionDemand,
        latestObservedDay(state),
      ),
    };
  }

  function latestObservedDay(state: LearnerState): number {
    let day = 0;
    for (const atom of Object.values(state.atoms)) {
      for (const ch of Object.values(atom.channels)) {
        if (ch && ch.lastObservedDay !== null && ch.lastObservedDay > day) {
          day = ch.lastObservedDay;
        }
      }
    }
    return day;
  }

  function summariseProgress(state: LearnerState): ParentSummary {
    const domains: AtomDef['domain'][] = ['counting', 'bonds', 'addsub', 'mult', 'div', 'place', 'money', 'fractions'];
    const perDomain: ParentSummary['perDomain'][number][] = [];
    let currentContentSecure = deps.atoms.length > 0;
    // "Now" for recency: the latest day anything was observed OR declined —
    // declined atoms have no channel observations, so both clocks count.
    let latestDay = latestObservedDay(state);
    for (const a of Object.values(state.atoms)) {
      if (a.declines?.lastDay != null && a.declines.lastDay > latestDay) {
        latestDay = a.declines.lastDay;
      }
    }
    const restingDomains: StringKey[] = [];
    for (const domain of domains) {
      const rested = deps.atoms.some((a) => {
        if (a.domain !== domain) return false;
        const d = state.atoms[a.id]?.declines;
        return (
          d?.lastDay != null && latestDay - d.lastDay <= LOCAL.restingWindowDays
        );
      });
      if (rested) restingDomains.push(`parent.domain.${domain}`);
    }
    for (const domain of domains) {
      // A retired atom (the unit facts, N-60) is never posed, so it never
      // holds the grown-ups' summary back and never shows in it.
      const domainAtoms = deps.atoms.filter((a) => a.domain === domain && !isRetiredAtom(a.id));
      if (domainAtoms.length === 0) continue;
      const states = domainAtoms.map((a) => atomMasteryState(a.id, state));
      const domainSecure = domainAtoms.every((atom, i) => {
        const mastery = states[i];
        if (atom.kind === 'fact') {
          const retrieval = deps.schedulerState?.(atom.id);
          return mastery !== 'NotIntroduced' && mastery !== 'Repair' &&
            (retrieval === 'durable' || retrieval === 'maintenance');
        }
        return mastery === 'ConceptSecure' || mastery === 'Fluent' || mastery === 'Durable';
      });
      currentContentSecure &&= domainSecure;
      const anyEvidence = states.some((s) => s !== 'NotIntroduced');
      if (!anyEvidence) continue;
      const secure = states.some(
        (s) => s === 'ConceptSecure' || s === 'Fluent' || s === 'Durable',
      );
      // Repair is its own message to the grown-up ("finding tricky just
      // now"), not a shade of growing — folding it into the optimistic
      // bucket is how a struggle stays invisible.
      const growing = states.some((s) => s === 'Introduced' || s === 'Acquiring');
      const findingHard = states.some((s) => s === 'Repair');
      perDomain.push({
        domain,
        labelKey: `parent.domain.${domain}`,
        // Plain-language keys only — no scores, no ages, no comparisons.
        // These keys live in the shell's parent.ts.
        secure: secure ? [`parent.summary.${domain}.secure`] : [],
        growing: growing ? [`parent.summary.${domain}.growing`] : [],
        findingHard: findingHard ? [`parent.summary.${domain}.findingHard`] : [],
        // Concrete example paired 1:1 with the label above:
        // "what they can now do", not just a topic name.
        secureExamples: secure ? [`parent.example.${domain}.secure`] : [],
        growingExamples: growing ? [`parent.example.${domain}.growing`] : [],
        findingHardExamples: findingHard ? [`parent.example.${domain}.findingHard`] : [],
      });
    }
    return {
      currentContentSecure,
      perDomain,
      // Session counting lives with the shell/persistence layer; the learner
      // state deliberately holds no session log. The orchestrator fills the
      // real value when composing the parent screen (parentArea seam).
      sessionsThisWeek: 0,
      restingDomains,
    };
  }

  return {
    processEvidence,
    predictTaskSuccess,
    masteryTier,
    atomMasteryState,
    scaffoldFor,
    selectorInputs,
    summariseProgress,
  };
}
