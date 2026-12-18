/**
 * The v1 knowledge-atom registry (developmental-progression brief D2–D4).
 *
 * DATA ONLY: plain typed data plus generation loops — no engine logic, no
 * clocks, no randomness. The curriculum graph receives this registry by
 * injection (architecture import rule); adding an atom here never touches
 * engine code.
 *
 * Conventions (decisions.md A-8): dotted atom ids (`mult.fact.6x7`),
 * fact families `fam.<domain>.<a>x<b>x<result>`, kebab-case cluster ids.
 * Multiplication fact atoms are canonical unordered pairs (6x7 covers 7x6);
 * division facts are separate atoms linked by `factFamilyId`. England-year
 * tags are METADATA ONLY and never gate anything (D1).
 */

import type { AtomDef, AtomId, Representation } from '@core/types';

// ---------------------------------------------------------------------------
// Shared vocab
// ---------------------------------------------------------------------------

const REP_CONCRETE: readonly Representation[] = [
  'animal-manipulative',
  'neutral-manipulative',
  'pictorial',
  'oral',
];
const REP_FULL: readonly Representation[] = [
  'animal-manipulative',
  'neutral-manipulative',
  'pictorial',
  'diagram',
  'oral',
  'symbolic',
];
const REP_FACT: readonly Representation[] = [
  'animal-manipulative',
  'pictorial',
  'oral',
  'symbolic',
];

const crit = (atomId: AtomId) => ({ atomId, critical: true });
const soft = (atomId: AtomId) => ({ atomId, critical: false });

const list: AtomDef[] = [];
function add(def: AtomDef): void {
  list.push(def);
}

// ---------------------------------------------------------------------------
// 1. Quantity foundations (adapt-down) — domain "counting"
// ---------------------------------------------------------------------------

add({
  id: 'counting.subitise.to5',
  kind: 'concept',
  domain: 'counting',
  cluster: 'quantity-foundations',
  prerequisites: [],
  representations: REP_CONCRETE,
  problemForms: ['count', 'compare'],
  scenarioTags: ['feeding', 'eggs'],
  difficultyDefault: 0.1,
  curriculumTags: { englandYear: 1, ageBand: [4, 6] },
});
add({
  id: 'counting.cardinality.to5',
  kind: 'concept',
  domain: 'counting',
  cluster: 'quantity-foundations',
  prerequisites: [],
  representations: REP_CONCRETE,
  problemForms: ['count', 'count-out'],
  scenarioTags: ['feeding', 'eggs'],
  difficultyDefault: 0.1,
  curriculumTags: { englandYear: 1, ageBand: [4, 6] },
});
add({
  id: 'counting.cardinality.to10',
  kind: 'concept',
  domain: 'counting',
  cluster: 'quantity-foundations',
  prerequisites: [crit('counting.cardinality.to5')],
  representations: REP_CONCRETE,
  problemForms: ['count', 'count-out'],
  scenarioTags: ['feeding', 'eggs', 'water'],
  difficultyDefault: 0.15,
  curriculumTags: { englandYear: 1, ageBand: [4, 6] },
});
add({
  id: 'counting.numeral.to10',
  kind: 'concept',
  domain: 'counting',
  cluster: 'quantity-foundations',
  prerequisites: [crit('counting.cardinality.to5')],
  representations: REP_FULL,
  problemForms: ['match', 'count'],
  scenarioTags: ['feeding', 'eggs'],
  difficultyDefault: 0.15,
  curriculumTags: { englandYear: 1, ageBand: [4, 6] },
});
add({
  id: 'counting.compare.to10',
  kind: 'concept',
  domain: 'counting',
  cluster: 'quantity-foundations',
  prerequisites: [crit('counting.cardinality.to10'), soft('counting.numeral.to10')],
  representations: REP_CONCRETE,
  problemForms: ['compare', 'order'],
  scenarioTags: ['feeding', 'eggs'],
  difficultyDefault: 0.2,
  curriculumTags: { englandYear: 1, ageBand: [5, 7] },
});
add({
  id: 'counting.compose.within10',
  kind: 'concept',
  domain: 'counting',
  cluster: 'quantity-foundations',
  prerequisites: [crit('counting.cardinality.to10')],
  representations: REP_CONCRETE,
  problemForms: ['compose', 'partition'],
  scenarioTags: ['feeding', 'water', 'eggs'],
  difficultyDefault: 0.2,
  curriculumTags: { englandYear: 1, ageBand: [5, 7] },
});

// ---------------------------------------------------------------------------
// 2. Number bonds — domain "bonds"
// ---------------------------------------------------------------------------

add({
  id: 'bonds.partwhole',
  kind: 'concept',
  domain: 'bonds',
  cluster: 'bonds-concepts',
  prerequisites: [crit('counting.compose.within10')],
  representations: REP_FULL,
  problemForms: ['compose', 'missing-part'],
  scenarioTags: ['water', 'feeding'],
  difficultyDefault: 0.2,
  curriculumTags: { englandYear: 1, ageBand: [5, 7] },
});
add({
  id: 'strategy.bonds.derive-tens',
  kind: 'strategy',
  domain: 'bonds',
  cluster: 'bonds-concepts',
  prerequisites: [crit('bonds.partwhole')],
  representations: REP_FULL,
  problemForms: ['derive', 'missing-part'],
  scenarioTags: ['settlement', 'shop'],
  difficultyDefault: 0.4,
  curriculumTags: { englandYear: 2, ageBand: [6, 8] },
});

interface BondSpec {
  total: number;
  step: number;
  cluster: string;
  year: number;
  difficulty: number;
  includeZero: boolean;
  scenarioTags: readonly string[];
}

const bondSpecs: readonly BondSpec[] = [
  {
    total: 5,
    step: 1,
    cluster: 'bonds-to-5',
    year: 1,
    difficulty: 0.2,
    includeZero: true,
    scenarioTags: ['water', 'feeding'],
  },
  {
    total: 10,
    step: 1,
    cluster: 'bonds-to-10',
    year: 1,
    difficulty: 0.25,
    includeZero: true,
    scenarioTags: ['water', 'feeding'],
  },
  {
    total: 20,
    step: 1,
    cluster: 'bonds-to-20',
    year: 2,
    difficulty: 0.35,
    includeZero: false,
    scenarioTags: ['water', 'feeding', 'settlement'],
  },
  {
    total: 100,
    step: 10,
    cluster: 'bonds-to-100',
    year: 2,
    difficulty: 0.4,
    includeZero: false,
    scenarioTags: ['settlement', 'shop', 'water'],
  },
];

/** Bond atom id for the canonical (a ≤ b) pair summing to `total`. */
export function bondAtomId(total: number, a: number, b: number): AtomId {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  return `bonds.to${total}.${lo}plus${hi}`;
}

for (const spec of bondSpecs) {
  const start = spec.includeZero ? 0 : spec.step;
  for (let a = start; a <= spec.total / 2; a += spec.step) {
    const b = spec.total - a;
    const prerequisites = [crit('bonds.partwhole')];
    if (spec.total === 20) {
      // 13 + 7 = 20 leans on 3 + 7 = 10.
      const a10 = Math.min(a % 10 === 0 ? 10 : a % 10, 10);
      prerequisites.push(crit(bondAtomId(10, a10, 10 - a10)));
    }
    if (spec.total === 100) {
      prerequisites.push(crit(bondAtomId(10, a / 10, b / 10)), soft('strategy.bonds.derive-tens'));
    }
    const familyId = `fam.bonds.${a}x${b}x${spec.total}`;
    add({
      id: bondAtomId(spec.total, a, b),
      kind: 'fact',
      domain: 'bonds',
      cluster: spec.cluster,
      prerequisites,
      factFamilyId: familyId,
      operands: [a, b],
      result: spec.total,
      representations: REP_FACT,
      problemForms: ['aggregation', 'missing-part', 'story'],
      scenarioTags: spec.scenarioTags,
      difficultyDefault: spec.difficulty,
      curriculumTags: { englandYear: spec.year },
    });
    // Inverse subtraction atoms in the same family (skip degenerate 0-families).
    if (a > 0) {
      const subs = a === b ? [[spec.total, a, b]] : [[spec.total, b, a], [spec.total, a, b]];
      for (const [whole, taken, left] of subs) {
        add({
          id: `sub.fact.${whole}minus${taken}`,
          kind: 'fact',
          domain: 'addsub',
          cluster: spec.cluster,
          prerequisites: [crit('counting.compose.within10'), soft(bondAtomId(spec.total, a, b))],
          factFamilyId: familyId,
          operands: [whole!, taken!],
          result: left!,
          representations: REP_FACT,
          problemForms: ['take-away', 'missing-part', 'comparison', 'story'],
          scenarioTags: spec.scenarioTags,
          difficultyDefault: spec.difficulty + 0.05,
          curriculumTags: { englandYear: spec.year },
        });
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 3. Addition/subtraction facts — domain "addsub"
// ---------------------------------------------------------------------------

add({
  id: 'strategy.count-on',
  kind: 'strategy',
  domain: 'addsub',
  cluster: 'addsub-strategies',
  prerequisites: [crit('counting.cardinality.to10')],
  representations: REP_CONCRETE,
  problemForms: ['aggregation'],
  scenarioTags: ['feeding', 'eggs'],
  difficultyDefault: 0.2,
  curriculumTags: { englandYear: 1 },
});
add({
  id: 'strategy.double',
  kind: 'strategy',
  domain: 'addsub',
  cluster: 'addsub-strategies',
  prerequisites: [crit('counting.compose.within10')],
  representations: REP_FULL,
  problemForms: ['aggregation', 'derive'],
  scenarioTags: ['feeding', 'eggs'],
  difficultyDefault: 0.25,
  curriculumTags: { englandYear: 1 },
});
add({
  id: 'strategy.near-double',
  kind: 'strategy',
  domain: 'addsub',
  cluster: 'addsub-strategies',
  prerequisites: [crit('strategy.double')],
  representations: REP_FULL,
  problemForms: ['derive'],
  scenarioTags: ['feeding', 'eggs'],
  difficultyDefault: 0.35,
  curriculumTags: { englandYear: 2 },
});
add({
  id: 'strategy.bridge-ten',
  kind: 'strategy',
  domain: 'addsub',
  cluster: 'addsub-strategies',
  prerequisites: [crit('bonds.partwhole')],
  representations: REP_FULL,
  problemForms: ['derive', 'aggregation'],
  scenarioTags: ['feeding', 'water'],
  difficultyDefault: 0.4,
  curriculumTags: { englandYear: 2 },
});

/** Canonical add-fact atom id (a ≤ b ordering). */
export function addAtomId(a: number, b: number): AtomId {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  return `add.fact.${lo}plus${hi}`;
}

function addFamily(a: number, b: number, cluster: string, year: number, difficulty: number): void {
  const sum = a + b;
  const familyId = `fam.add.${a}x${b}x${sum}`;
  const strategyIds: AtomId[] = [];
  if (a === b) strategyIds.push('strategy.double');
  if (Math.abs(a - b) === 1) strategyIds.push('strategy.near-double');
  const prerequisites = [crit('counting.compose.within10')];
  if (sum > 10) {
    strategyIds.push('strategy.bridge-ten');
    // Bridging 8 + 5 leans on the complement bond 2 + 8 = 10.
    const complement = 10 - Math.max(a, b);
    prerequisites.push(crit(bondAtomId(10, complement, 10 - complement)));
  }
  add({
    id: addAtomId(a, b),
    kind: 'fact',
    domain: 'addsub',
    cluster,
    prerequisites,
    factFamilyId: familyId,
    operands: [a, b],
    result: sum,
    strategyIds,
    representations: REP_FACT,
    problemForms: ['aggregation', 'missing-part', 'comparison', 'story'],
    scenarioTags: ['feeding', 'eggs', 'water'],
    difficultyDefault: difficulty,
    curriculumTags: { englandYear: year },
  });
  const subs = a === b ? [[sum, a, b]] : [[sum, b, a], [sum, a, b]];
  for (const [whole, taken, left] of subs) {
    add({
      id: `sub.fact.${whole}minus${taken}`,
      kind: 'fact',
      domain: 'addsub',
      cluster,
      prerequisites: [crit('counting.compose.within10'), soft(addAtomId(a, b))],
      factFamilyId: familyId,
      operands: [whole!, taken!],
      result: left!,
      representations: REP_FACT,
      problemForms: ['take-away', 'missing-part', 'comparison', 'story'],
      scenarioTags: ['feeding', 'eggs', 'water'],
      difficultyDefault: difficulty + 0.05,
      curriculumTags: { englandYear: year },
    });
  }
}

// Within 10 (sums 2..9; sums of exactly 5/10 live in the bonds clusters).
for (let a = 1; a <= 9; a++) {
  for (let b = a; a + b <= 9; b++) {
    if (a + b === 5) continue;
    addFamily(a, b, 'addsub-within-10', 1, 0.25 + (a + b) / 100);
  }
}
// Within 20 (sums 11..19, addends ≤ 10; sum 20 lives in bonds-to-20).
for (let a = 1; a <= 10; a++) {
  for (let b = a; b <= 10; b++) {
    const sum = a + b;
    if (sum < 11 || sum > 19) continue;
    addFamily(a, b, 'addsub-within-20', 2, 0.35 + sum / 200);
  }
}

// ---------------------------------------------------------------------------
// 4. Multiplicative concepts — domains "mult" / "div"
// ---------------------------------------------------------------------------

add({
  id: 'mult.concept.equal-groups',
  kind: 'concept',
  domain: 'mult',
  cluster: 'mult-concepts',
  prerequisites: [crit('counting.cardinality.to10'), crit('counting.compose.within10')],
  representations: REP_FULL,
  problemForms: ['equal-groups', 'story'],
  scenarioTags: ['feeding', 'eggs', 'wholesaler'],
  difficultyDefault: 0.3,
  curriculumTags: { englandYear: 2, ageBand: [6, 8] },
});
add({
  id: 'mult.concept.repeated-addition',
  kind: 'concept',
  domain: 'mult',
  cluster: 'mult-concepts',
  prerequisites: [crit('mult.concept.equal-groups')],
  representations: REP_FULL,
  problemForms: ['equal-groups', 'story'],
  scenarioTags: ['feeding', 'wholesaler'],
  difficultyDefault: 0.32,
  curriculumTags: { englandYear: 2 },
});
add({
  id: 'strategy.skip-count',
  kind: 'strategy',
  domain: 'mult',
  cluster: 'mult-concepts',
  prerequisites: [crit('mult.concept.equal-groups')],
  representations: REP_FULL,
  problemForms: ['equal-groups'],
  scenarioTags: ['feeding', 'eggs'],
  difficultyDefault: 0.3,
  curriculumTags: { englandYear: 2 },
});
add({
  id: 'mult.concept.array',
  kind: 'concept',
  domain: 'mult',
  cluster: 'mult-concepts',
  prerequisites: [crit('mult.concept.equal-groups')],
  representations: REP_FULL,
  problemForms: ['array', 'story'],
  scenarioTags: ['feeding', 'eggs', 'mucking'],
  difficultyDefault: 0.33,
  curriculumTags: { englandYear: 2 },
});
add({
  id: 'mult.concept.notation',
  kind: 'concept',
  domain: 'mult',
  cluster: 'mult-concepts',
  prerequisites: [crit('mult.concept.equal-groups'), crit('mult.concept.array')],
  representations: REP_FULL,
  problemForms: ['equal-groups', 'array'],
  scenarioTags: ['feeding', 'wholesaler'],
  difficultyDefault: 0.35,
  curriculumTags: { englandYear: 2 },
});
add({
  id: 'mult.concept.commutativity',
  kind: 'concept',
  domain: 'mult',
  cluster: 'mult-concepts',
  prerequisites: [crit('mult.concept.array'), crit('mult.concept.notation')],
  representations: REP_FULL,
  problemForms: ['array', 'equal-groups'],
  scenarioTags: ['feeding', 'eggs'],
  difficultyDefault: 0.38,
  curriculumTags: { englandYear: 2 },
});
add({
  id: 'mult.concept.missing-factor',
  kind: 'concept',
  domain: 'mult',
  cluster: 'mult-concepts',
  prerequisites: [crit('mult.concept.notation')],
  representations: REP_FULL,
  problemForms: ['missing-factor', 'story'],
  scenarioTags: ['feeding', 'wholesaler'],
  difficultyDefault: 0.42,
  curriculumTags: { englandYear: 3 },
});
add({
  id: 'strategy.mult.distribute',
  kind: 'strategy',
  domain: 'mult',
  cluster: 'mult-concepts',
  prerequisites: [crit('mult.concept.notation'), crit('mult.concept.array')],
  representations: REP_FULL,
  problemForms: ['array', 'derive'],
  scenarioTags: ['feeding', 'wholesaler'],
  difficultyDefault: 0.5,
  curriculumTags: { englandYear: 4 },
});
add({
  id: 'div.concept.sharing',
  kind: 'concept',
  domain: 'div',
  cluster: 'division-concepts',
  prerequisites: [crit('mult.concept.equal-groups')],
  representations: REP_FULL,
  problemForms: ['sharing', 'story'],
  scenarioTags: ['feeding', 'wholesaler'],
  difficultyDefault: 0.35,
  curriculumTags: { englandYear: 2 },
});
add({
  id: 'div.concept.grouping',
  kind: 'concept',
  domain: 'div',
  cluster: 'division-concepts',
  prerequisites: [crit('mult.concept.equal-groups'), soft('div.concept.sharing')],
  representations: REP_FULL,
  problemForms: ['grouping', 'story'],
  scenarioTags: ['feeding', 'wholesaler'],
  difficultyDefault: 0.38,
  curriculumTags: { englandYear: 2 },
});
add({
  id: 'div.concept.remainder',
  kind: 'concept',
  domain: 'div',
  cluster: 'division-concepts',
  prerequisites: [crit('div.concept.grouping')],
  representations: REP_FULL,
  problemForms: ['grouping', 'sharing', 'story'],
  scenarioTags: ['feeding', 'wholesaler'],
  difficultyDefault: 0.45,
  curriculumTags: { englandYear: 3 },
});

// ---------------------------------------------------------------------------
// 5. Multiplication/division fact families through 12×12 — cluster order D4
// ---------------------------------------------------------------------------

/** Table → cluster index (1-based). ×1 rides with notation, not a cluster. */
const TABLE_CLUSTER: Readonly<Record<number, number>> = {
  10: 1,
  5: 1,
  2: 1,
  4: 2,
  8: 2,
  3: 3,
  6: 3,
  9: 3,
  7: 4,
  11: 5,
  12: 5,
};

/**
 * The order the tables open in (project decision, progression slice 1):
 * 10; 5 and 2; 4 then 8; 3 then 6 and 9; 7; 12 and 11. Tables in one step
 * open together and may be learnt in either order. There is no 1× table:
 * its facts are never offered or practised. Each step opens on evidence
 * (`@core/curriculum/tableLadder`), never on days played or animals owned.
 */
export const tableSteps: readonly (readonly number[])[] = [
  [10], [5, 2], [4], [8], [3], [6, 9], [7], [12, 11],
];

const CLUSTER_STRATEGY: Readonly<Record<number, AtomId | null>> = {
  1: 'strategy.skip-count',
  2: 'strategy.double',
  3: 'strategy.double',
  4: 'strategy.mult.distribute',
  5: 'strategy.mult.distribute',
};

export function multAtomId(a: number, b: number): AtomId {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  return `mult.fact.${lo}x${hi}`;
}

const clusterIndexFor = (a: number, b: number): number | null => {
  if (a === 1) return null; // ×1 facts ride along with notation introduction
  const ca = TABLE_CLUSTER[a];
  const cb = TABLE_CLUSTER[b];
  const candidates = [ca, cb].filter((c): c is number => c != null);
  return candidates.length ? Math.min(...candidates) : null;
};

for (let a = 1; a <= 12; a++) {
  for (let b = a; b <= 12; b++) {
    const product = a * b;
    const ci = clusterIndexFor(a, b);
    const cluster = ci == null ? undefined : `tables-cluster-${ci}`;
    const familyId = `fam.mult.${a}x${b}x${product}`;
    const strategyIds: AtomId[] = [];
    if (ci != null) {
      const s = CLUSTER_STRATEGY[ci];
      if (s) strategyIds.push(s);
    }
    const sizeBump = (a + b) / 60;
    const baseDifficulty =
      ci == null ? 0.25 : [0, 0.3, 0.42, 0.5, 0.6, 0.55][ci]! ;
    add({
      id: multAtomId(a, b),
      kind: 'fact',
      domain: 'mult',
      ...(cluster ? { cluster } : {}),
      // The tens come first, straight from bonds and counting in tens, and the
      // × sign arrives with them (progression slice 1). The tens, fives and
      // twos need equal groups; arrays and the × sign are learnt alongside,
      // since practising those facts, always shown with real groups, is how
      // they become familiar (N-63). From the fours on, a fact needs all three.
      prerequisites: [10, 5, 2].includes(a) || [10, 5, 2].includes(b)
        ? [crit('mult.concept.equal-groups'), soft('mult.concept.array'), soft('mult.concept.notation')]
        : [crit('mult.concept.equal-groups'), crit('mult.concept.array'), crit('mult.concept.notation')],
      factFamilyId: familyId,
      operands: [a, b],
      result: product,
      strategyIds,
      representations: REP_FACT,
      problemForms: ['equal-groups', 'array', 'missing-factor', 'story'],
      scenarioTags: ['feeding', 'wholesaler', 'eggs'],
      difficultyDefault: Math.min(0.9, baseDifficulty + sizeBump),
      curriculumTags: { englandYear: ci == null ? 2 : [0, 2, 3, 3, 4, 4][ci]! },
    });
    // Linked division atoms — introduced WITH the multiplication atoms, never after.
    const divisors = a === b ? [a] : [a, b];
    for (const d of divisors) {
      const quotient = product / d;
      add({
        id: `div.fact.${product}by${d}`,
        kind: 'fact',
        domain: 'div',
        ...(cluster ? { cluster } : {}),
        prerequisites: [
          crit('div.concept.sharing'),
          crit('div.concept.grouping'),
          soft(multAtomId(a, b)),
        ],
        factFamilyId: familyId,
        operands: [product, d],
        result: quotient,
        representations: REP_FACT,
        problemForms: ['sharing', 'grouping', 'missing-factor', 'story'],
        scenarioTags: ['feeding', 'wholesaler'],
        difficultyDefault: Math.min(0.92, baseDifficulty + sizeBump + 0.06),
        curriculumTags: { englandYear: ci == null ? 2 : [0, 2, 3, 3, 4, 4][ci]! },
      });
    }
  }
}

// ---------------------------------------------------------------------------
// 6. Money — domain "money" (per active currency's denomination registry)
// ---------------------------------------------------------------------------

add({
  id: 'money.concept.coin-values',
  kind: 'concept',
  domain: 'money',
  cluster: 'money-foundations',
  prerequisites: [crit('counting.numeral.to10'), soft('counting.compare.to10')],
  representations: REP_FULL,
  problemForms: ['match', 'compare', 'story'],
  scenarioTags: ['settlement', 'shop'],
  difficultyDefault: 0.25,
  curriculumTags: { englandYear: 1, ageBand: [5, 7] },
});
add({
  id: 'money.count.mixed',
  kind: 'concept',
  domain: 'money',
  cluster: 'money-foundations',
  prerequisites: [crit('money.concept.coin-values'), soft('strategy.skip-count')],
  representations: REP_FULL,
  problemForms: ['totalling', 'story'],
  scenarioTags: ['settlement', 'shop'],
  difficultyDefault: 0.35,
  curriculumTags: { englandYear: 2 },
});
add({
  id: 'money.make.amounts',
  kind: 'concept',
  domain: 'money',
  cluster: 'money-foundations',
  prerequisites: [crit('money.count.mixed'), crit('bonds.partwhole')],
  representations: REP_FULL,
  problemForms: ['making-amounts', 'missing-part', 'story'],
  scenarioTags: ['shop', 'settlement'],
  difficultyDefault: 0.4,
  curriculumTags: { englandYear: 2 },
});
add({
  id: 'money.total.grouped',
  kind: 'concept',
  domain: 'money',
  cluster: 'money-settlement',
  prerequisites: [crit('money.count.mixed'), crit('mult.concept.equal-groups')],
  representations: REP_FULL,
  problemForms: ['totalling', 'equal-groups', 'story'],
  scenarioTags: ['settlement'],
  skillTags: ['totalling'],
  difficultyDefault: 0.45,
  curriculumTags: { englandYear: 3 },
});
add({
  id: 'strategy.change.count-up',
  kind: 'strategy',
  domain: 'money',
  cluster: 'money-settlement',
  prerequisites: [crit('money.make.amounts')],
  representations: REP_FULL,
  problemForms: ['giving-change'],
  scenarioTags: ['shop'],
  difficultyDefault: 0.45,
  curriculumTags: { englandYear: 3 },
});
add({
  id: 'money.change.give',
  kind: 'concept',
  domain: 'money',
  cluster: 'money-settlement',
  prerequisites: [
    crit('money.make.amounts'),
    soft('strategy.change.count-up'),
    soft('strategy.bonds.derive-tens'),
  ],
  strategyIds: ['strategy.change.count-up'],
  representations: REP_FULL,
  problemForms: ['giving-change', 'missing-part', 'story'],
  scenarioTags: ['shop', 'settlement'],
  skillTags: ['giving-change'],
  difficultyDefault: 0.55,
  curriculumTags: { englandYear: 3 },
});
add({
  id: 'money.unitise.pounds-pence',
  kind: 'concept',
  domain: 'money',
  cluster: 'money-settlement',
  prerequisites: [crit('money.count.mixed'), soft(bondAtomId(100, 50, 50))],
  representations: REP_FULL,
  problemForms: ['unitising', 'match'],
  scenarioTags: ['settlement', 'shop', 'wholesaler'],
  difficultyDefault: 0.45,
  curriculumTags: { englandYear: 3 },
});
add({
  id: 'money.notation.decimal',
  kind: 'concept',
  domain: 'money',
  cluster: 'money-settlement',
  prerequisites: [crit('money.unitise.pounds-pence')],
  representations: REP_FULL,
  problemForms: ['match', 'totalling'],
  scenarioTags: ['settlement', 'shop'],
  difficultyDefault: 0.5,
  curriculumTags: { englandYear: 4 },
});

// ---------------------------------------------------------------------------
// 8. Place value — domain "place" (trays of ten; tens and ones)
//
// The farm fiction is packing: eggs go in trays of 10, feed scoops in bags
// of 10, cups in crates of 10 — so "34" is 3 full trays and 4 loose before
// it is ever a numeral. Served by the tray-tens minigame (and reachable in
// all four chores per the parity rule).
// ---------------------------------------------------------------------------

add({
  id: 'place.tens.compose',
  kind: 'concept',
  domain: 'place',
  cluster: 'place-value',
  prerequisites: [crit('counting.cardinality.to10'), soft('bonds.partwhole')],
  representations: REP_FULL,
  problemForms: ['unitising', 'compose', 'count'],
  scenarioTags: ['eggs', 'feeding', 'water', 'mucking'],
  difficultyDefault: 0.25,
  curriculumTags: { englandYear: 1, ageBand: [5, 7] },
});
add({
  id: 'place.tens.decompose',
  kind: 'concept',
  domain: 'place',
  cluster: 'place-value',
  prerequisites: [crit('place.tens.compose')],
  representations: REP_FULL,
  problemForms: ['partition', 'take-away'],
  scenarioTags: ['eggs', 'feeding', 'mucking'],
  difficultyDefault: 0.3,
  curriculumTags: { englandYear: 2, ageBand: [5, 7] },
});
add({
  id: 'place.value.teens',
  kind: 'concept',
  domain: 'place',
  cluster: 'place-value',
  prerequisites: [crit('place.tens.compose')],
  representations: REP_FULL,
  problemForms: ['compose', 'partition', 'match'],
  scenarioTags: ['eggs', 'feeding', 'water'],
  difficultyDefault: 0.3,
  curriculumTags: { englandYear: 1, ageBand: [5, 7] },
});
add({
  id: 'place.value.2digit',
  kind: 'concept',
  domain: 'place',
  cluster: 'place-value',
  prerequisites: [crit('place.tens.compose'), soft('place.value.teens')],
  representations: REP_FULL,
  problemForms: ['compose', 'partition', 'match'],
  scenarioTags: ['eggs', 'feeding', 'water', 'mucking'],
  difficultyDefault: 0.35,
  curriculumTags: { englandYear: 2, ageBand: [6, 8] },
});
add({
  id: 'place.partition.2digit',
  kind: 'concept',
  domain: 'place',
  cluster: 'place-value',
  prerequisites: [crit('place.value.2digit')],
  representations: REP_FULL,
  problemForms: ['partition', 'missing-part'],
  scenarioTags: ['eggs', 'feeding', 'mucking'],
  difficultyDefault: 0.4,
  curriculumTags: { englandYear: 2, ageBand: [6, 8] },
});
add({
  id: 'place.compare.2digit',
  kind: 'concept',
  domain: 'place',
  cluster: 'place-value',
  prerequisites: [crit('place.value.2digit'), soft('counting.compare.to10')],
  representations: REP_FULL,
  problemForms: ['compare', 'order'],
  scenarioTags: ['eggs', 'feeding', 'water'],
  difficultyDefault: 0.45,
  curriculumTags: { englandYear: 2, ageBand: [6, 8] },
});

// The picnic is optional. The regular care jobs have no fraction prompts.
for (const [fraction, before, difficulty, year] of [
  ['half', 'div.concept.sharing', 0.25, 1],
  ['quarter', 'fractions.of.half', 0.35, 1],
  ['three-quarters', 'fractions.of.quarter', 0.45, 2],
] as const) {
  add({
    id: 'fractions.of.' + fraction,
    kind: 'concept',
    domain: 'fractions',
    cluster: 'picnic-fractions',
    prerequisites: [crit(before)],
    representations: ['neutral-manipulative', 'pictorial', 'diagram', 'oral', 'symbolic'],
    problemForms: ['fraction-of-quantity'],
    scenarioTags: ['picnic'],
    difficultyDefault: difficulty,
    curriculumTags: { englandYear: year, ageBand: year === 1 ? [5, 7] : [6, 8] },
  });
}

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

export const atoms: readonly AtomDef[] = list;

/**
 * Default cluster introduction order per domain (D4). Division's tables
 * clusters are the SAME clusters as multiplication's — each cluster contains
 * both the multiplication atoms and their inverse-division atoms, so division
 * unlocks with (never after) its tables.
 */
export const clusterOrder: Readonly<Record<AtomDef['domain'], readonly string[]>> = {
  counting: ['quantity-foundations'],
  bonds: ['bonds-concepts', 'bonds-to-5', 'bonds-to-10', 'bonds-to-20', 'bonds-to-100'],
  addsub: ['addsub-strategies', 'addsub-within-10', 'addsub-within-20'],
  mult: [
    'mult-concepts',
    'tables-cluster-1',
    'tables-cluster-2',
    'tables-cluster-3',
    'tables-cluster-4',
    'tables-cluster-5',
  ],
  div: [
    'division-concepts',
    'tables-cluster-1',
    'tables-cluster-2',
    'tables-cluster-3',
    'tables-cluster-4',
    'tables-cluster-5',
  ],
  place: ['place-value'],
  money: ['money-foundations', 'money-settlement'],
  fractions: ['picnic-fractions'],
};

/**
 * Probe-frontier anchors (developmental-progression D10): the 7–9 entry
 * atoms where new-profile discovery starts, walking down on structural
 * errors and up on fluent successes. NO age input exists anywhere — these
 * are fixed structural entry points, not a placement by age.
 */
export const probeAnchorAtomIds: readonly AtomId[] = [
  'counting.compare.to10',
  bondAtomId(10, 3, 7),
  addAtomId(5, 8),
  'mult.concept.equal-groups',
  multAtomId(2, 5),
  'div.concept.sharing',
  'money.concept.coin-values',
];
