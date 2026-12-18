/**
 * CurriculumGraph — the prerequisite DAG over the injected atom registry
 * (developmental-progression brief D1, D4–D7, D9, D10).
 *
 * Core never imports content: the registry (atoms, cluster order, probe
 * anchors) arrives via constructor arguments, so the graph is testable with
 * fixture data (architecture import rule). Headless, deterministic; the
 * clock is injected for predicted-recall gates.
 *
 * Age/year `curriculumTags` are METADATA ONLY: no method here reads them —
 * an acceptance requirement ("ages are not gates"), verified by test.
 */

import type {
  AtomDef,
  AtomId,
  Clock,
  CurriculumMasteryState,
  ItemState,
  LearnerState,
  MilestoneDef,
} from '@core/types';
import type { CurriculumGraph } from '@core/ports';
import { DAY_MS } from '@core/clock';
import { isIndependentOutcome } from '@core/evidence/independence';
import { predictRecall } from '@core/scheduler/stability';
import {
  curriculumTuning,
  schedulerTuning,
  type CurriculumTuning,
  type SchedulerTuning,
} from '@core/scheduler/config';

/** Curriculum mastery ladder for ordering comparisons ('Repair' sits outside). */
const LADDER: readonly CurriculumMasteryState[] = [
  'NotIntroduced',
  'Introduced',
  'ConceptSecure',
  'Acquiring',
  'Fluent',
  'Durable',
];

export function ladderIndex(state: CurriculumMasteryState): number {
  if (state === 'Repair') return LADDER.indexOf('Introduced'); // repair gates like not-yet-secure
  return LADDER.indexOf(state);
}

/** D6 readiness rule data the scheduler consumes (frustration inserts etc.). */
export interface ReadinessRules {
  reviewLoadCap: number;
  reviewLoadSessions: number;
  newFactItemsPerSession: number;
  newFactItemsPerSessionMax: number;
  interleaveAccuracyGate: number;
  representationSamplingRate: number;
  frustrationErrorCount: number;
  frustrationSuccessInserts: number;
  criticalPrereqReviewTarget: number;
  prereqRecallFloor: number;
}

export interface CurriculumGraphOptions {
  atoms: readonly AtomDef[];
  clusterOrder: Readonly<Record<AtomDef['domain'], readonly string[]>>;
  probeAnchorAtomIds: readonly AtomId[];
  clock: Clock;
  config?: CurriculumTuning;
  schedulerConfig?: SchedulerTuning;
}

export class CurriculumGraphImpl implements CurriculumGraph {
  private readonly byId = new Map<AtomId, AtomDef>();
  private readonly dependents = new Map<AtomId, AtomId[]>();
  private readonly depthMemo = new Map<AtomId, number>();
  private readonly clusterOrderByDomain: Readonly<Record<AtomDef['domain'], readonly string[]>>;
  private readonly anchors: readonly AtomId[];
  private readonly clock: Clock;
  private readonly cfg: CurriculumTuning;
  private readonly schedCfg: SchedulerTuning;
  private topoCache: readonly AtomId[] | null = null;

  constructor(opts: CurriculumGraphOptions) {
    this.clusterOrderByDomain = opts.clusterOrder;
    this.anchors = opts.probeAnchorAtomIds;
    this.clock = opts.clock;
    this.cfg = opts.config ?? curriculumTuning;
    this.schedCfg = opts.schedulerConfig ?? schedulerTuning;
    for (const atom of opts.atoms) {
      if (this.byId.has(atom.id)) {
        throw new Error(`curriculum: duplicate atom id ${atom.id}`);
      }
      this.byId.set(atom.id, atom);
    }
    for (const atom of opts.atoms) {
      for (const p of atom.prerequisites) {
        if (!this.byId.has(p.atomId)) {
          throw new Error(`curriculum: ${atom.id} requires unknown atom ${p.atomId}`);
        }
        const deps = this.dependents.get(p.atomId) ?? [];
        deps.push(atom.id);
        this.dependents.set(p.atomId, deps);
      }
    }
  }

  getAtom(id: AtomId): AtomDef {
    const atom = this.byId.get(id);
    if (!atom) throw new Error(`curriculum: unknown atom ${id}`);
    return atom;
  }

  allAtoms(): readonly AtomDef[] {
    return [...this.byId.values()];
  }

  /** Kahn's algorithm; throws if the registry is not a DAG. */
  topologicalOrder(): readonly AtomId[] {
    if (this.topoCache) return this.topoCache;
    const inDegree = new Map<AtomId, number>();
    for (const atom of this.byId.values()) {
      inDegree.set(atom.id, atom.prerequisites.length);
    }
    const queue: AtomId[] = [];
    for (const [id, deg] of inDegree) if (deg === 0) queue.push(id);
    queue.sort(); // deterministic
    const order: AtomId[] = [];
    while (queue.length > 0) {
      const id = queue.shift()!;
      order.push(id);
      for (const dep of this.dependents.get(id) ?? []) {
        const d = inDegree.get(dep)! - 1;
        inDegree.set(dep, d);
        if (d === 0) queue.push(dep);
      }
    }
    if (order.length !== this.byId.size) {
      const stuck = [...inDegree.entries()].filter(([, d]) => d > 0).map(([id]) => id);
      throw new Error(`curriculum: cycle detected involving ${stuck.slice(0, 5).join(', ')}`);
    }
    this.topoCache = order;
    return order;
  }

  // -------------------------------------------------------------------------
  // Derived per-atom curriculum state (used only for gating — the learner
  // model owns the public atomMasteryState API; this derivation exists so the
  // graph stays decoupled from the learner-model implementation).
  // -------------------------------------------------------------------------

  deriveAtomState(
    atomId: AtomId,
    learner: LearnerState,
    itemStates: readonly ItemState[],
  ): CurriculumMasteryState {
    const atomLearner = learner.atoms[atomId];
    const cues = itemStates.filter((s) => s.atomId === atomId);

    // Repair: repeated conceptual-error evidence outranks everything (D5).
    if (atomLearner) {
      for (const m of Object.values(atomLearner.misconceptions)) {
        if (m.evidence >= this.cfg.repairTriggerConceptErrors) return 'Repair';
      }
    }

    // Concept-side evidence from the learner model's Beta channels. The brief
    // makes ConceptSecure unreachable without evidence in at least
    // `minRepresentations` distinct representations (acceptance test 5) —
    // mirrored from learnerModel.atomMasteryState.
    let conceptState: CurriculumMasteryState = 'NotIntroduced';
    if (atomLearner) {
      const channels = ['conceptInteractive', 'conceptVisual', 'conceptSymbolic'] as const;
      let alpha = 0;
      let beta = 0;
      let evidence = 0;
      let observedRepresentations = 0;
      for (const c of channels) {
        const b = atomLearner.channels[c];
        if (!b) continue;
        alpha += b.alpha;
        beta += b.beta;
        evidence += b.effectiveEvidence;
        if (b.effectiveEvidence > 0) observedRepresentations += 1;
      }
      if (evidence > 0) conceptState = 'Introduced';
      if (
        observedRepresentations >= this.cfg.minRepresentations &&
        evidence >= this.cfg.conceptIntroducedSuccesses &&
        alpha + beta > 0 &&
        alpha / (alpha + beta) >= this.cfg.conceptSecureAccuracy
      ) {
        conceptState = 'ConceptSecure';
      }
    }

    // Retrieval-side ladder from the scheduler's per-cue states. Concept
    // evidence gates concepts and retrieval stability gates facts (D6.1):
    //  - fact atoms count as ≥ ConceptSecure only from delayed-recall
    //    evidence ('consolidating' and above), never from a first-day
    //    'learning' state (two quick unhinted successes);
    //  - concept/strategy atoms cap their retrieval ladder at 'Introduced'
    //    until the concept-side evidence itself reaches ConceptSecure, so
    //    fast retrieval can never substitute for understanding.
    const isFact = this.byId.get(atomId)?.kind === 'fact';
    let cueState: CurriculumMasteryState = 'NotIntroduced';
    for (const cue of cues) {
      const mapped: CurriculumMasteryState =
        cue.masteryState === 'durable' || cue.masteryState === 'maintenance'
          ? 'Durable'
          : cue.masteryState === 'secure'
            ? 'Fluent'
            : cue.masteryState === 'consolidating'
              ? 'Acquiring'
              : cue.masteryState === 'learning'
                ? isFact
                  ? 'Introduced'
                  : 'Acquiring'
                : cue.masteryState === 'encoding'
                  ? 'Introduced'
                  : 'NotIntroduced';
      if (ladderIndex(mapped) > ladderIndex(cueState)) cueState = mapped;
    }
    if (
      !isFact &&
      ladderIndex(conceptState) < ladderIndex('ConceptSecure') &&
      ladderIndex(cueState) > ladderIndex('Introduced')
    ) {
      cueState = 'Introduced';
    }

    return ladderIndex(cueState) >= ladderIndex(conceptState) ? cueState : conceptState;
  }

  /** Min predicted recall across an atom's scored cues (1 when it has none). */
  private atomRecall(atomId: AtomId, itemStates: readonly ItemState[], nowUtc: number): number {
    const cues = itemStates.filter((s) => s.atomId === atomId && s.reviewCount > 0);
    if (cues.length === 0) return 1;
    let min = 1;
    for (const cue of cues) {
      const r = predictRecall(cue, nowUtc, this.schedCfg);
      if (r < min) min = r;
    }
    return min;
  }

  /** D6.1 prerequisite gate: every critical prereq ConceptSecure+ AND recall ≥ floor. */
  gatePasses(atom: AtomDef, learner: LearnerState, itemStates: readonly ItemState[]): boolean {
    const now = this.clock.nowUtcMs();
    for (const p of atom.prerequisites) {
      if (!p.critical) continue;
      const state = this.deriveAtomState(p.atomId, learner, itemStates);
      if (ladderIndex(state) < ladderIndex('ConceptSecure')) return false;
      if (this.atomRecall(p.atomId, itemStates, now) < this.cfg.prereqRecallFloor) return false;
    }
    return true;
  }

  /**
   * Atoms the scheduler MAY introduce or keep acquiring: prerequisite gate
   * passed and not yet beyond acquisition. The remaining D6 rules
   * (review-load, new-item limits, interleaving, representation sampling,
   * frustration inserts) are session-level and enforced by the scheduler
   * using `readinessRules()`.
   */
  getReadyAtoms(learner: LearnerState, itemStates: readonly ItemState[]): readonly AtomDef[] {
    const ready: AtomDef[] = [];
    for (const id of this.topologicalOrder()) {
      const atom = this.byId.get(id)!;
      const state = this.deriveAtomState(atom.id, learner, itemStates);
      if (state === 'Repair') continue;
      if (ladderIndex(state) >= ladderIndex('ConceptSecure')) continue;
      if (!this.gatePasses(atom, learner, itemStates)) continue;
      ready.push(atom);
    }
    return ready;
  }

  /**
   * D10 probe frontier for new-profile discovery: anchored at the 7–9 entry
   * atoms, walking DOWN the graph on weak/negative evidence and UP on secure
   * evidence. Deliberately takes no item states and no age — placement is
   * structural inference through play, never a question.
   */
  getProbeFrontier(learner: LearnerState): readonly AtomDef[] {
    const frontier = new Map<AtomId, AtomDef>();
    const visited = new Set<AtomId>();
    const queue: AtomId[] = [...this.anchors];
    while (queue.length > 0) {
      const id = queue.shift()!;
      if (visited.has(id)) continue;
      visited.add(id);
      const atom = this.byId.get(id);
      if (!atom) continue;
      const state = this.deriveAtomState(id, learner, []);
      const atomLearner = learner.atoms[id];
      const negative =
        state === 'Repair' ||
        (atomLearner != null &&
          (() => {
            let alpha = 0;
            let beta = 0;
            for (const b of Object.values(atomLearner.channels)) {
              if (!b) continue;
              alpha += b.alpha;
              beta += b.beta;
            }
            return alpha + beta >= 3 && alpha / (alpha + beta) < 0.4;
          })());
      if (ladderIndex(state) >= ladderIndex('ConceptSecure')) {
        for (const dep of this.dependents.get(id) ?? []) queue.push(dep); // walk up
      } else if (negative) {
        for (const p of atom.prerequisites) queue.push(p.atomId); // walk down
      } else {
        frontier.set(id, atom); // uncertain → probe here
      }
    }
    return [...frontier.values()];
  }

  /**
   * Nearest relevant prerequisite for Repair rollback (D5): prefer critical
   * prerequisites whose problem forms mention the error type, then critical,
   * then any; the atom itself when it has no prerequisites (graph root).
   */
  rollbackTarget(atomId: AtomId, errorType: string): AtomDef {
    const atom = this.getAtom(atomId);
    const prereqs = atom.prerequisites.map((p) => ({
      def: this.getAtom(p.atomId),
      critical: p.critical,
    }));
    if (prereqs.length === 0) return atom;
    const needle = errorType.toLowerCase();
    const matches = (def: AtomDef) =>
      def.problemForms.some((f) => needle.includes(f)) || needle.includes(def.domain);
    const critical = prereqs.filter((p) => p.critical);
    const pool = critical.length > 0 ? critical : prereqs;
    const matched = pool.filter((p) => matches(p.def));
    const chosen = (matched.length > 0 ? matched : pool)
      .map((p) => p.def)
      .sort((a, b) => this.topoIndex(b.id) - this.topoIndex(a.id))[0]!; // nearest = latest prereq
    return chosen;
  }

  private topoIndex(id: AtomId): number {
    return this.topologicalOrder().indexOf(id);
  }

  /**
   * D4 default introduction order: ordered clusters for a domain, each with
   * its FULL membership — a tables cluster contains multiplication AND
   * inverse-division atoms so division unlocks with, never after, its tables.
   */
  clusterIntroductionOrder(domain: AtomDef['domain']): readonly (readonly AtomId[])[] {
    const order = this.clusterOrderByDomain[domain] ?? [];
    return order.map((clusterId) =>
      [...this.byId.values()].filter((a) => a.cluster === clusterId).map((a) => a.id),
    );
  }

  /** 0-based position of an atom's cluster in its domain order (for priority scoring). */
  clusterRank(atomId: AtomId): { rank: number; of: number } {
    const atom = this.getAtom(atomId);
    const order = this.clusterOrderByDomain[atom.domain] ?? [];
    const rank = atom.cluster ? order.indexOf(atom.cluster) : -1;
    return { rank: rank < 0 ? 0 : rank, of: Math.max(1, order.length) };
  }

  /** Structural usefulness input for D13 scoring: how many atoms build on this one. */
  dependentCount(atomId: AtomId): number {
    return (this.dependents.get(atomId) ?? []).length;
  }

  /**
   * Prerequisite layers between this atom and the floor of the graph.
   *
   * Discovery orders its probes by this so the first thing a new keeper meets
   * is the shallowest anchor, not the deepest: the frontier only walks DOWN
   * once it has seen a structural error, so opening mid-graph would hand the
   * youngest children a task well over their heads before any evidence exists.
   */
  prerequisiteDepth(atomId: AtomId): number {
    const memo = this.depthMemo;
    const walk = (id: AtomId, onPath: ReadonlySet<AtomId>): number => {
      const cached = memo.get(id);
      if (cached !== undefined) return cached;
      if (onPath.has(id)) return 0; // defensive: topologicalOrder() already rejects cycles
      const atom = this.byId.get(id);
      if (!atom || atom.prerequisites.length === 0) return 0;
      const next = new Set(onPath).add(id);
      const depth = 1 + Math.max(...atom.prerequisites.map((p) => walk(p.atomId, next)));
      memo.set(id, depth);
      return depth;
    };
    return walk(atomId, new Set());
  }

  /** D6 session-level readiness rule data (the scheduler consumes this). */
  readinessRules(): ReadinessRules {
    return {
      reviewLoadCap: this.cfg.reviewLoadCap,
      reviewLoadSessions: this.cfg.reviewLoadSessions,
      newFactItemsPerSession: this.cfg.newFactItemsPerSession,
      newFactItemsPerSessionMax: this.cfg.newFactItemsPerSessionMax,
      interleaveAccuracyGate: this.cfg.interleaveAccuracyGate,
      representationSamplingRate: this.cfg.representationSamplingRate,
      frustrationErrorCount: this.cfg.frustrationErrorCount,
      frustrationSuccessInserts: this.cfg.frustrationSuccessInserts,
      criticalPrereqReviewTarget: this.cfg.criticalPrereqReviewTarget,
      prereqRecallFloor: this.cfg.prereqRecallFloor,
    };
  }

  /**
   * D9 milestone check. Opens only when, for EVERY atom in the named
   * clusters: state ≥ minState; ≥ milestoneUnhintedSpacedSuccesses unhinted
   * delayed successes spread over ≥ milestoneMinSessions distinct dates;
   * ≥ 1 transfer-context success (when required); no unresolved
   * high-severity misconception; and all of that already held
   * ≥ milestoneConfirmDelayDays ago (confirmation delay).
   */
  checkMilestone(
    milestone: MilestoneDef,
    learner: LearnerState,
    itemStates: readonly ItemState[],
  ): { open: boolean; missing: readonly string[] } {
    const missing: string[] = [];
    const now = this.clock.nowUtcMs();
    // Per-milestone reachability overrides (MilestoneDef): defaults keep the
    // brief's strict bar; a world-unlock milestone may set a lighter one.
    const requiredSuccesses =
      milestone.minUnhintedSuccesses ?? this.cfg.milestoneUnhintedSpacedSuccesses;
    const requiredSessions = milestone.minSessions ?? this.cfg.milestoneMinSessions;
    const confirmDelayDays = milestone.confirmDelayDays ?? this.cfg.milestoneConfirmDelayDays;
    const coverageShare = milestone.coverageShare ?? 1;
    const confirmCutoff = now - confirmDelayDays * DAY_MS;
    const targets = [...this.byId.values()].filter(
      (a) => a.cluster != null && milestone.atomClusterIds.includes(a.cluster),
    );
    if (targets.length === 0) {
      return { open: false, missing: ['no-atoms-in-clusters'] };
    }
    const minIdx = ladderIndex(milestone.minState);
    for (const atom of targets) {
      const state = this.deriveAtomState(atom.id, learner, itemStates);
      if (state === 'Repair') {
        missing.push(`${atom.id}:repair`);
        continue;
      }
      if (ladderIndex(state) < minIdx) {
        missing.push(`${atom.id}:state`);
        continue;
      }
      // Spaced unhinted successes across sessions. The brief asks for N
      // unhinted successes spread over ≥ milestoneMinSessions sessions —
      // dates (deduplicated per day) carry the SPREAD requirement, while the
      // success COUNT also admits multiple unhinted successes within a day
      // (recentOutcomes), so the check is never stricter than specified.
      // The same evidence must already have been sufficient at the
      // confirmation cutoff.
      const dates = new Set<number>();
      const confirmedDates = new Set<number>();
      let successes = 0;
      let confirmedSuccesses = 0;
      for (const cue of itemStates) {
        if (cue.atomId !== atom.id) continue;
        for (const d of cue.unhintedSuccessDates) {
          dates.add(d);
          if (d <= confirmCutoff) confirmedDates.add(d);
        }
        for (const o of cue.recentOutcomes) {
          if (isIndependentOutcome(o)) {
            successes += 1;
            if (o.atUtc <= confirmCutoff) confirmedSuccesses += 1;
          }
        }
      }
      if (
        Math.max(dates.size, successes) < requiredSuccesses ||
        dates.size < requiredSessions
      ) {
        missing.push(`${atom.id}:spaced-successes`);
        continue;
      }
      if (
        Math.max(confirmedDates.size, confirmedSuccesses) < requiredSuccesses ||
        confirmedDates.size < requiredSessions
      ) {
        missing.push(`${atom.id}:confirm-delay`);
        continue;
      }
      const atomLearner = learner.atoms[atom.id];
      if (milestone.requireTransfer) {
        const near = atomLearner?.channels.transferNear;
        const novel = atomLearner?.channels.transferNovel;
        const transferSuccess =
          (near != null && near.alpha > 1 && near.effectiveEvidence > 0) ||
          (novel != null && novel.alpha > 1 && novel.effectiveEvidence > 0);
        if (!transferSuccess) {
          missing.push(`${atom.id}:transfer`);
          continue;
        }
      }
      if (atomLearner) {
        for (const [code, m] of Object.entries(atomLearner.misconceptions)) {
          if (m.evidence >= this.cfg.repairTriggerConceptErrors) {
            missing.push(`${atom.id}:misconception:${code}`);
          }
        }
      }
    }
    // Coverage semantics: each entry in `missing` names one failing atom (an
    // atom fails at its FIRST unmet condition, misconceptions excepted, which
    // can add at most a handful of extra entries for atoms already listed).
    // With coverageShare < 1 the milestone opens once enough atoms pass.
    const failingAtoms = new Set(missing.map((m) => m.split(':')[0]!)).size;
    const passed = targets.length - Math.min(failingAtoms, targets.length);
    const open = passed >= Math.ceil(coverageShare * targets.length);
    return { open, missing: open ? [] : missing };
  }
}

export function createCurriculumGraph(opts: CurriculumGraphOptions): CurriculumGraphImpl {
  return new CurriculumGraphImpl(opts);
}
