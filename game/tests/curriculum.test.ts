/**
 * Curriculum graph + atom registry acceptance tests
 * (developmental-progression brief §Acceptance checks).
 */

import { describe, expect, it } from 'vitest';
import type { AtomDef, AtomId, ItemState, LearnerState } from '@core/types';
import { DAY_MS, fixedClock } from '@core/clock';
import { createCurriculumGraph } from '@core/curriculum/graph';
import { curriculumTuning } from '@core/scheduler/config';
import { atoms, clusterOrder, probeAnchorAtomIds, bondAtomId, multAtomId } from '@content/atoms';
import { milestones, duckMilestone } from '@content/milestones';

const T0 = Date.UTC(2026, 0, 5, 9, 0, 0);
const P = 'p-test';

function makeGraph(over?: {
  atoms?: readonly AtomDef[];
  config?: Partial<typeof curriculumTuning>;
}) {
  return createCurriculumGraph({
    atoms: over?.atoms ?? atoms,
    clusterOrder,
    probeAnchorAtomIds,
    clock: fixedClock(T0),
    config: over?.config ? { ...curriculumTuning, ...over.config } : undefined,
  });
}

function emptyLearner(): LearnerState {
  return {
    schemaVersion: 1,
    profileId: P,
    atoms: {},
    strategies: {},
    access: {},
    latencyBaselines: {},
    discoveryComplete: false,
  };
}

/**
 * Learner with strong concept-channel evidence for the given atoms — across
 * two representations, because ConceptSecure is unreachable without evidence
 * in ≥ minRepresentations distinct representations (brief acceptance test 5).
 */
function learnerSecureOn(atomIds: readonly AtomId[], extra?: Partial<LearnerState>): LearnerState {
  const base = emptyLearner();
  for (const id of atomIds) {
    base.atoms[id] = {
      channels: {
        conceptInteractive: { alpha: 6, beta: 1, lastObservedDay: 1, effectiveEvidence: 6 },
        conceptVisual: { alpha: 5, beta: 1, lastObservedDay: 1, effectiveEvidence: 5 },
      },
      support: { minimumHelpfulHint: null, independentSuccesses: 5, scaffoldedSuccesses: 1 },
      misconceptions: {},
      stage: 'R0',
      recentContextFamilies: [],
    };
  }
  return { ...base, ...extra };
}

function itemStateFor(atomId: AtomId, over?: Partial<ItemState>): ItemState {
  return {
    profileId: P,
    cueItemId: `${atomId}#default`,
    familyId: `fam.test.${atomId}`,
    atomId,
    stabilityDays: 20,
    difficulty: 0.3,
    masteryState: 'secure',
    lastScoredReviewAt: T0 - DAY_MS,
    nextDueAt: T0 + 10 * DAY_MS,
    reviewCount: 8,
    unhintedSuccessDates: [],
    recentOutcomes: [],
    teachingMode: false,
    ...over,
  };
}

// ---------------------------------------------------------------------------
// Registry integrity
// ---------------------------------------------------------------------------

describe('atom registry (D3)', () => {
  it('is a DAG: topological order covers every atom', () => {
    const graph = makeGraph();
    const order = graph.topologicalOrder();
    expect(order.length).toBe(atoms.length);
    // Prereqs always precede their dependents.
    const pos = new Map(order.map((id, i) => [id, i]));
    for (const atom of atoms) {
      for (const p of atom.prerequisites) {
        expect(pos.get(p.atomId)!).toBeLessThan(pos.get(atom.id)!);
      }
    }
  });

  it('rejects cycles and duplicate ids', () => {
    const a: AtomDef = {
      id: 'x.a',
      kind: 'concept',
      domain: 'counting',
      prerequisites: [{ atomId: 'x.b', critical: true }],
      representations: ['oral'],
      problemForms: ['count'],
      scenarioTags: ['feeding'],
      difficultyDefault: 0.1,
    };
    const b: AtomDef = { ...a, id: 'x.b', prerequisites: [{ atomId: 'x.a', critical: true }] };
    expect(() => makeGraph({ atoms: [a, b] }).topologicalOrder()).toThrow(/cycle/);
    expect(() => makeGraph({ atoms: [a, { ...a }] })).toThrow(/duplicate/);
  });

  it('keeps the original domains and reserves fractions for the picnic', () => {
    const domains = new Set(atoms.map((a) => a.domain));
    for (const d of ['counting', 'bonds', 'addsub', 'mult', 'div', 'place', 'money', 'fractions']) {
      expect(domains.has(d as AtomDef['domain'])).toBe(true);
    }
    expect(domains.size).toBe(8);
    const picnic = atoms.filter((a) => a.domain === 'fractions');
    expect(picnic.map((a) => a.id)).toEqual([
      'fractions.of.half', 'fractions.of.quarter', 'fractions.of.three-quarters',
    ]);
    for (const atom of atoms) {
      expect(atom.id).not.toMatch(/percent|measurement/);
      if (atom.domain === 'fractions') expect(atom.scenarioTags).toEqual(['picnic']);
      else expect(atom.id).not.toMatch(/fraction/);
    }
  });

  it('covers the fact ranges: bonds to 5/10/20/100, tables through 12×12, linked division', () => {
    const ids = new Set(atoms.map((a) => a.id));
    expect(ids.has(bondAtomId(5, 2, 3))).toBe(true);
    expect(ids.has(bondAtomId(10, 3, 7))).toBe(true);
    expect(ids.has(bondAtomId(20, 7, 13))).toBe(true);
    expect(ids.has(bondAtomId(100, 30, 70))).toBe(true);
    expect(ids.has(multAtomId(12, 12))).toBe(true);
    expect(ids.has(multAtomId(7, 8))).toBe(true);
    expect(ids.has('div.fact.56by7')).toBe(true);
    expect(ids.has('div.fact.56by8')).toBe(true);
    expect(ids.has('sub.fact.10minus6')).toBe(true);
    expect(ids.has('sub.fact.10minus4')).toBe(true);
    // Division atoms share the multiplication family.
    const graph = makeGraph();
    expect(graph.getAtom('div.fact.56by7').factFamilyId).toBe(
      graph.getAtom(multAtomId(7, 8)).factFamilyId,
    );
    // Money skill tags for the economy's consequence tiers.
    expect(graph.getAtom('money.total.grouped').skillTags).toContain('totalling');
    expect(graph.getAtom('money.change.give').skillTags).toContain('giving-change');
  });

  it('every scenario tag uses the fixed shared vocabulary', () => {
    const allowed = new Set([
      'feeding',
      'water',
      'mucking',
      'eggs',
      'settlement',
      'wholesaler',
      'shop',
      'picnic',
    ]);
    for (const atom of atoms) {
      expect(atom.scenarioTags.length).toBeGreaterThan(0);
      for (const tag of atom.scenarioTags) {
        expect(allowed.has(tag)).toBe(true);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Cluster order (D4)
// ---------------------------------------------------------------------------

describe('cluster introduction order (D4)', () => {
  it('yields {10,5,2} → {4,8} → {3,6,9} → {7} → {11,12} after the concept cluster', () => {
    expect(clusterOrder.mult).toEqual([
      'mult-concepts',
      'tables-cluster-1',
      'tables-cluster-2',
      'tables-cluster-3',
      'tables-cluster-4',
      'tables-cluster-5',
    ]);
    const graph = makeGraph();
    const groups = graph.clusterIntroductionOrder('mult');
    const c1 = new Set(groups[1]);
    expect(c1.has(multAtomId(2, 7))).toBe(true);
    expect(c1.has(multAtomId(5, 5))).toBe(true);
    expect(c1.has(multAtomId(10, 12))).toBe(true);
    expect(c1.has(multAtomId(4, 8))).toBe(false); // 4×8 belongs to cluster 2
    expect(new Set(groups[2]).has(multAtomId(4, 8))).toBe(true);
    expect(new Set(groups[3]).has(multAtomId(3, 3))).toBe(true); // {3,6,9}
    expect(new Set(groups[4]).has(multAtomId(7, 7))).toBe(true); // {7}
    expect(new Set(groups[5]).has(multAtomId(11, 12))).toBe(true); // {11,12}
  });

  it("each cluster's division atoms unlock WITH its multiplication atoms, never after", () => {
    const graph = makeGraph();
    const groups = graph.clusterIntroductionOrder('mult');
    for (let gi = 1; gi < groups.length; gi++) {
      const group = groups[gi]!;
      const multFacts = group.filter((id) => id.startsWith('mult.fact.'));
      const divFacts = group.filter((id) => id.startsWith('div.fact.'));
      expect(multFacts.length).toBeGreaterThan(0);
      expect(divFacts.length).toBeGreaterThan(0);
      // Every mult fact in the cluster has a linked div atom in the SAME cluster.
      for (const m of multFacts) {
        const fam = graph.getAtom(m).factFamilyId!;
        expect(divFacts.some((d) => graph.getAtom(d).factFamilyId === fam)).toBe(true);
      }
    }
    // Division order mirrors multiplication's tables clusters.
    const divGroups = graph.clusterIntroductionOrder('div');
    expect(clusterOrder.div.slice(1)).toEqual(clusterOrder.mult.slice(1));
    expect(divGroups.length).toBe(clusterOrder.div.length);
  });

  it('×1 facts ride with notation, not a tables cluster', () => {
    const graph = makeGraph();
    const atom = graph.getAtom(multAtomId(1, 6));
    expect(atom.cluster).toBeUndefined();
    expect(atom.prerequisites.some((p) => p.atomId === 'mult.concept.notation')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Gates (D6) — mastery-based, never age-based
// ---------------------------------------------------------------------------

const FACT_GATE_CONCEPTS: readonly AtomId[] = [
  'mult.concept.equal-groups',
  'mult.concept.array',
  'mult.concept.notation',
];

describe('prerequisite gates (D6.1)', () => {
  it('an atom with an insecure critical prerequisite is never ready', () => {
    const graph = makeGraph();
    const ready = graph.getReadyAtoms(emptyLearner(), []);
    const ids = new Set(ready.map((a) => a.id));
    expect(ids.has('counting.subitise.to5')).toBe(true); // roots open
    expect(ids.has(multAtomId(2, 5))).toBe(false); // concepts not secure yet
    expect(ids.has('div.fact.10by2')).toBe(false);
  });

  it('secure critical prerequisites open the atom — and structure precedes facts', () => {
    const graph = makeGraph();
    const learner = learnerSecureOn(FACT_GATE_CONCEPTS);
    const ids = new Set(graph.getReadyAtoms(learner, []).map((a) => a.id));
    expect(ids.has(multAtomId(2, 5))).toBe(true);
    // Division facts still gated behind sharing/grouping concepts.
    expect(ids.has('div.fact.10by2')).toBe(false);
    const learner2 = learnerSecureOn([
      ...FACT_GATE_CONCEPTS,
      'div.concept.sharing',
      'div.concept.grouping',
    ]);
    const ids2 = new Set(graph.getReadyAtoms(learner2, []).map((a) => a.id));
    expect(ids2.has('div.fact.10by2')).toBe(true);
  });

  it('age metadata NEVER gates: identical evidence gives identical readiness whatever the tags say', () => {
    const learner = learnerSecureOn(FACT_GATE_CONCEPTS);
    const normal = makeGraph();
    const retagged = makeGraph({
      atoms: atoms.map((a) => ({
        ...a,
        curriculumTags: { englandYear: 6, ageBand: [10, 11] as const },
      })),
    });
    const untagged = makeGraph({
      atoms: atoms.map((a) => {
        const { curriculumTags: _drop, ...rest } = a;
        return rest as AtomDef;
      }),
    });
    const idsOf = (g: ReturnType<typeof makeGraph>) =>
      g.getReadyAtoms(learner, []).map((a) => a.id);
    expect(idsOf(retagged)).toEqual(idsOf(normal));
    expect(idsOf(untagged)).toEqual(idsOf(normal));
  });

  it('a critical prerequisite below the recall floor blocks the dependent atom', () => {
    const graph = makeGraph();
    const learner = learnerSecureOn(FACT_GATE_CONCEPTS);
    // Notation has a scored cue whose predicted recall has decayed far below the floor.
    const weakPrereq = itemStateFor('mult.concept.notation', {
      stabilityDays: 1,
      lastScoredReviewAt: T0 - 20 * DAY_MS,
      masteryState: 'learning',
    });
    const ids = new Set(graph.getReadyAtoms(learner, [weakPrereq]).map((a) => a.id));
    expect(ids.has(multAtomId(3, 4))).toBe(false);
  });

  it("scheduler 'learning' retrieval on a concept never satisfies the ConceptSecure gate by itself", () => {
    const graph = makeGraph();
    // 'mult.concept.notation' has only a retrieval cue in 'learning' — the
    // state two quick unhinted successes on one representation reach on day
    // one — with fresh, high predicted recall (so the recall floor passes).
    const learner = learnerSecureOn(
      FACT_GATE_CONCEPTS.filter((id) => id !== 'mult.concept.notation'),
    );
    const learningCue = itemStateFor('mult.concept.notation', {
      masteryState: 'learning',
      stabilityDays: 0.75,
      lastScoredReviewAt: T0 - 60_000,
    });
    const ids = new Set(graph.getReadyAtoms(learner, [learningCue]).map((a) => a.id));
    expect(ids.has(multAtomId(3, 4))).toBe(false); // no concept evidence → gate holds
    // Concept evidence across two representations then opens it.
    const withConcept = learnerSecureOn(FACT_GATE_CONCEPTS);
    const ids2 = new Set(graph.getReadyAtoms(withConcept, [learningCue]).map((a) => a.id));
    expect(ids2.has(multAtomId(3, 4))).toBe(true);
  });

  it('concept evidence in a single representation never reaches ConceptSecure', () => {
    const graph = makeGraph();
    const learner = learnerSecureOn(FACT_GATE_CONCEPTS);
    // Strip one gate concept down to a single (strong) representation.
    learner.atoms['mult.concept.notation'] = {
      ...learner.atoms['mult.concept.notation']!,
      channels: {
        conceptInteractive: { alpha: 11, beta: 1, lastObservedDay: 1, effectiveEvidence: 11 },
      },
    };
    const ids = new Set(graph.getReadyAtoms(learner, []).map((a) => a.id));
    expect(ids.has(multAtomId(3, 4))).toBe(false);
  });

  it('arrays and the × sign are learnt alongside the tens, fives and twos, and gate from the fours on (N-63)', () => {
    const graph = makeGraph();
    const learner = learnerSecureOn(FACT_GATE_CONCEPTS.filter((id) => id !== 'mult.concept.notation'));
    const ids = new Set(graph.getReadyAtoms(learner, []).map((a) => a.id));
    for (const [a, b] of [[2, 10], [2, 5], [2, 7], [5, 9], [4, 5]] as const) expect(ids.has(multAtomId(a, b)), `${a}x${b}`).toBe(true);
    for (const [a, b] of [[3, 4], [4, 8], [6, 7]] as const) expect(ids.has(multAtomId(a, b)), `${a}x${b}`).toBe(false);
    // Arrays likewise; equal groups still gates them all.
    const noArrays = new Set(graph.getReadyAtoms(learnerSecureOn(FACT_GATE_CONCEPTS.filter((id) => id !== 'mult.concept.array')), []).map((a) => a.id));
    expect(noArrays.has(multAtomId(2, 5))).toBe(true);
    expect(noArrays.has(multAtomId(3, 4))).toBe(false);
    const noGroups = new Set(graph.getReadyAtoms(learnerSecureOn(FACT_GATE_CONCEPTS.filter((id) => id !== 'mult.concept.equal-groups')), []).map((a) => a.id));
    expect(noGroups.has(multAtomId(2, 5))).toBe(false);
  });

  it("fact retrieval maps by stability: 'learning' stays Introduced, 'consolidating' reaches Acquiring", () => {
    const graph = makeGraph();
    const factId = multAtomId(2, 5);
    expect(
      graph.deriveAtomState(factId, emptyLearner(), [
        itemStateFor(factId, { masteryState: 'learning' }),
      ]),
    ).toBe('Introduced');
    expect(
      graph.deriveAtomState(factId, emptyLearner(), [
        itemStateFor(factId, { masteryState: 'consolidating' }),
      ]),
    ).toBe('Acquiring');
  });

  it('the recall floor flows from the tuning registry (spot-check by injection)', () => {
    const learner = learnerSecureOn(FACT_GATE_CONCEPTS);
    const strict = makeGraph({ config: { prereqRecallFloor: 1.01 } }); // impossible floor
    const ids = new Set(strict.getReadyAtoms(learner, []).map((a) => a.id));
    expect(ids.has(multAtomId(2, 5))).toBe(false); // blocked purely by the injected constant
  });
});

// ---------------------------------------------------------------------------
// Rollback (D5 Repair)
// ---------------------------------------------------------------------------

describe('rollbackTarget', () => {
  it('returns a critical prerequisite for a fact atom', () => {
    const graph = makeGraph();
    const target = graph.rollbackTarget(multAtomId(2, 5), 'equal-groups confusion');
    expect(FACT_GATE_CONCEPTS).toContain(target.id);
  });

  it('respects the error type when choosing among prerequisites', () => {
    const graph = makeGraph();
    const target = graph.rollbackTarget('div.fact.10by2', 'sharing error: unequal piles');
    expect(target.id).toBe('div.concept.sharing');
  });

  it('returns the atom itself at a graph root', () => {
    const graph = makeGraph();
    expect(graph.rollbackTarget('counting.subitise.to5', 'anything').id).toBe(
      'counting.subitise.to5',
    );
  });
});

// ---------------------------------------------------------------------------
// Probe frontier (D10) — no age input anywhere
// ---------------------------------------------------------------------------

describe('probe frontier (D10)', () => {
  it('starts at the 7–9 anchor entry atoms for a blank profile', () => {
    const graph = makeGraph();
    const frontier = graph.getProbeFrontier(emptyLearner()).map((a) => a.id);
    expect(new Set(frontier)).toEqual(new Set(probeAnchorAtomIds));
  });

  it('walks UP past secure anchors and DOWN from struggling ones', () => {
    const graph = makeGraph();
    // Secure on equal-groups → frontier moves to its dependents.
    const up = graph.getProbeFrontier(learnerSecureOn(['mult.concept.equal-groups']));
    const upIds = up.map((a) => a.id);
    expect(upIds).not.toContain('mult.concept.equal-groups');
    expect(upIds.length).toBeGreaterThan(probeAnchorAtomIds.length - 1);
    // Struggling on equal-groups → frontier includes its prerequisites.
    const struggling = emptyLearner();
    struggling.atoms['mult.concept.equal-groups'] = {
      channels: {
        conceptInteractive: { alpha: 1, beta: 5, lastObservedDay: 1, effectiveEvidence: 6 },
      },
      support: { minimumHelpfulHint: 3, independentSuccesses: 0, scaffoldedSuccesses: 2 },
      misconceptions: {},
      stage: 'M0',
      recentContextFamilies: [],
    };
    const down = graph.getProbeFrontier(struggling).map((a) => a.id);
    expect(down).not.toContain('mult.concept.equal-groups');
    expect(
      down.includes('counting.cardinality.to10') || down.includes('counting.compose.within10'),
    ).toBe(true);
  });

  it('takes no age input: the signature and data are purely structural', () => {
    // The anchors are fixed atom ids; nothing in LearnerState carries age.
    const learner = emptyLearner();
    expect('age' in learner).toBe(false);
    expect(JSON.stringify(probeAnchorAtomIds)).not.toMatch(/age|year/i);
  });
});

// ---------------------------------------------------------------------------
// Milestones (D9)
// ---------------------------------------------------------------------------

describe('milestones (D9)', () => {
  const clusterAtoms = atoms.filter((a) => a.cluster === 'division-concepts');
  const testMilestone = {
    id: 'milestone.test',
    atomClusterIds: ['division-concepts'],
    minState: 'ConceptSecure',
    requireTransfer: true,
  } as const;

  function passingEvidence() {
    const learner = learnerSecureOn(clusterAtoms.map((a) => a.id));
    for (const a of clusterAtoms) {
      learner.atoms[a.id]!.channels.transferNear = {
        alpha: 3,
        beta: 1,
        lastObservedDay: 5,
        effectiveEvidence: 3,
      };
    }
    // 6 distinct unhinted delayed-success dates, all older than the confirm delay.
    const dates = [40, 32, 25, 18, 10, 4].map((d) => T0 - d * DAY_MS);
    const itemStates = clusterAtoms.map((a) =>
      itemStateFor(a.id, { unhintedSuccessDates: dates }),
    );
    return { learner, itemStates };
  }

  it('opens only when state, spaced-success, transfer and confirm-delay conditions all hold', () => {
    const graph = makeGraph();
    const { learner, itemStates } = passingEvidence();
    const result = graph.checkMilestone(testMilestone, learner, itemStates);
    expect(result.missing).toEqual([]);
    expect(result.open).toBe(true);
  });

  it('stays closed when one atom lacks transfer evidence', () => {
    const graph = makeGraph();
    const { learner, itemStates } = passingEvidence();
    delete learner.atoms[clusterAtoms[0]!.id]!.channels.transferNear;
    const result = graph.checkMilestone(testMilestone, learner, itemStates);
    expect(result.open).toBe(false);
    expect(result.missing.some((m) => m.endsWith(':transfer'))).toBe(true);
  });

  it('stays closed until the confirmation delay has passed', () => {
    const graph = makeGraph();
    const { learner, itemStates } = passingEvidence();
    // All qualifying dates inside the confirm-delay window.
    const recent = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6].map((d) => T0 - d * DAY_MS);
    const rushed = itemStates.map((s) => ({ ...s, unhintedSuccessDates: recent }));
    const result = graph.checkMilestone(testMilestone, learner, rushed);
    expect(result.open).toBe(false);
    expect(result.missing.some((m) => m.includes('confirm-delay'))).toBe(true);
  });

  it('stays closed with an unresolved high-severity misconception', () => {
    const graph = makeGraph();
    const { learner, itemStates } = passingEvidence();
    learner.atoms[clusterAtoms[0]!.id]!.misconceptions['div.share-unequal'] = {
      evidence: 2,
      lastSeenDay: 9,
    };
    const result = graph.checkMilestone(testMilestone, learner, itemStates);
    expect(result.open).toBe(false);
    // Repeated misconception evidence puts the atom in Repair, which blocks
    // the milestone (reported as `:repair`, or `:misconception:` when the
    // atom is otherwise above the Repair trigger).
    expect(
      result.missing.some((m) => m.includes('misconception') || m.endsWith(':repair')),
    ).toBe(true);
  });

  it('the duck milestone names broad clusters, never one table', () => {
    expect(milestones).toContain(duckMilestone);
    expect(duckMilestone.atomClusterIds).toEqual([
      'bonds-to-20',
      'tables-cluster-1',
      'division-concepts',
    ]);
    // Every referenced cluster exists in the registry.
    const clusters = new Set(atoms.map((a) => a.cluster).filter(Boolean));
    for (const c of duckMilestone.atomClusterIds) {
      expect(clusters.has(c)).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------
// Readiness rule data for the scheduler
// ---------------------------------------------------------------------------

describe('readiness rules', () => {
  it('exposes the D6 session-rule constants straight from the tuning registry', () => {
    const graph = makeGraph();
    const rules = graph.readinessRules();
    expect(rules.frustrationErrorCount).toBe(curriculumTuning.frustrationErrorCount);
    expect(rules.newFactItemsPerSession).toBe(curriculumTuning.newFactItemsPerSession);
    expect(rules.reviewLoadCap).toBe(curriculumTuning.reviewLoadCap);
    // Injection changes the exposed data with no code edit.
    const tuned = makeGraph({ config: { newFactItemsPerSession: 1 } });
    expect(tuned.readinessRules().newFactItemsPerSession).toBe(1);
  });
});
