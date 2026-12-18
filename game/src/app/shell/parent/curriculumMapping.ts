import { atoms } from '@content/atoms';
import { isRetiredAtom } from '@core/curriculum/tableLadder';
import { parseFactOperands } from '@core/generator/authoring';
import type { PracticeSet } from '@core/scheduler/tablePractice';
import type { StringKey } from '@core/types';

// England's statutory mathematics programme, checked 18 December 2026.
// The national programme names its sections but gives no official objective
// codes. The keys below are local names for the specific parts we cover.
const programme = 'https://www.gov.uk/government/publications/national-curriculum-in-england-mathematics-programmes-of-study/national-curriculum-in-england-mathematics-programmes-of-study';
const sections = {
  number: 'number---number-and-place-value',
  addsub: 'number---addition-and-subtraction',
  multdiv: 'number---multiplication-and-division',
  fractions: 'number---fractions',
  measurement: 'measurement',
} as const;

export interface CurriculumReference {
  readonly year: 1 | 2 | 3 | 4;
  readonly topic: StringKey;
  readonly anchor: string;
  readonly url: string;
  readonly objective: StringKey;
  /** A precursor or illustration, not direct practice of that requirement. */
  readonly related: boolean;
}

function statement(year: CurriculumReference['year'], topic: keyof typeof sections, key: string,
  related = false): CurriculumReference {
  // The DfE HTML repeats the same section headings, appending -1 for Year 2
  // and so on. The Year 4 fractions heading changes to include decimals.
  const anchor = year === 4 && topic === 'fractions' ? 'number---fractions-including-decimals'
    : sections[topic] + (year === 1 ? '' : '-' + (year - 1));
  return Object.freeze({
    year, topic: 'parent.curriculum.topic.' + topic, objective: 'parent.curriculum.objective.' + key,
    anchor, url: programme + '#' + anchor, related,
  });
}

const refs = {
  objects: statement(1, 'number', 'objects'),
  numerals: statement(1, 'number', 'numerals'),
  bonds1: statement(1, 'addsub', 'bonds1'),
  arithmetic: statement(1, 'addsub', 'arithmetic'),
  missing: statement(1, 'addsub', 'missing'),
  half: statement(1, 'fractions', 'half'),
  quarter: statement(1, 'fractions', 'quarter'),
  coins: statement(1, 'measurement', 'coins'),

  tens: statement(2, 'number', 'tens'),
  compare: statement(2, 'number', 'compare'),
  bonds2: statement(2, 'addsub', 'bonds2'),
  derive: statement(2, 'addsub', 'derive'),
  inverse: statement(2, 'addsub', 'inverse'),
  tables2: statement(2, 'multdiv', 'tables2'),
  groups: statement(2, 'multdiv', 'groups'),
  notation: statement(2, 'multdiv', 'notation', true),
  order: statement(2, 'multdiv', 'order', true),
  quarters: statement(2, 'fractions', 'quarters'),
  total: statement(2, 'measurement', 'total'),
  exchange: statement(2, 'measurement', 'exchange'),
  sameUnit: statement(2, 'measurement', 'sameUnit'),

  tables3: statement(3, 'multdiv', 'tables3'),
  factor: statement(3, 'multdiv', 'factor'),
  // Year 3 includes practical division problems. It does not single out
  // interpreting remainders as a statutory Year 3 requirement.
  leftover: statement(3, 'multdiv', 'leftover', true),
  change: statement(3, 'measurement', 'change'),
  groupedMoney: statement(3, 'measurement', 'groupedMoney', true),

  tables4: statement(4, 'multdiv', 'tables4'),
  distribute: statement(4, 'multdiv', 'distribute', true),
  decimal: statement(4, 'fractions', 'decimal', true),
};

export const curriculumStatements: readonly CurriculumReference[] = Object.values(refs);

/** A concept may appear in more than one section. Strategy links describe
 * possible methods. No pupil record is read and no method use is inferred. */
const concepts: Readonly<Record<string, readonly CurriculumReference[]>> = {
  'counting.subitise.to5': [refs.objects],
  'counting.cardinality.to5': [refs.objects],
  'counting.cardinality.to10': [refs.objects],
  'counting.numeral.to10': [refs.numerals],
  'counting.compare.to10': [refs.objects],
  'counting.compose.within10': [refs.bonds1, refs.missing],
  'bonds.partwhole': [refs.bonds1, refs.missing, refs.inverse],
  'strategy.bonds.derive-tens': [refs.derive],
  'strategy.count-on': [refs.arithmetic],
  'strategy.double': [refs.arithmetic, refs.bonds2],
  'strategy.near-double': [refs.bonds2],
  'strategy.bridge-ten': [refs.bonds2],
  'mult.concept.equal-groups': [refs.groups],
  'mult.concept.repeated-addition': [refs.groups],
  'strategy.skip-count': [refs.groups],
  'mult.concept.array': [refs.groups],
  'mult.concept.notation': [refs.notation],
  'mult.concept.commutativity': [refs.order],
  'mult.concept.missing-factor': [refs.factor],
  'strategy.mult.distribute': [refs.distribute],
  'div.concept.sharing': [refs.groups],
  'div.concept.grouping': [refs.groups],
  'div.concept.remainder': [refs.leftover],
  'money.concept.coin-values': [refs.coins],
  'money.count.mixed': [refs.total],
  'money.make.amounts': [refs.total],
  'money.total.grouped': [refs.groupedMoney],
  'strategy.change.count-up': [refs.sameUnit, refs.change],
  'money.change.give': [refs.sameUnit, refs.change],
  'money.unitise.pounds-pence': [refs.exchange],
  'money.notation.decimal': [refs.decimal],
  'place.tens.compose': [refs.objects, refs.tens],
  'place.tens.decompose': [refs.tens],
  'place.value.teens': [refs.objects, refs.tens],
  'place.value.2digit': [refs.tens],
  'place.partition.2digit': [refs.tens],
  'place.compare.2digit': [refs.compare],
  'fractions.of.half': [refs.half],
  'fractions.of.quarter': [refs.quarter, refs.quarters],
  'fractions.of.three-quarters': [refs.quarters],
};

function tablesFor(...factors: number[]): CurriculumReference[] {
  const matches: CurriculumReference[] = [];
  if (factors.some(n => [2, 5, 10].includes(n))) matches.push(refs.tables2);
  if (factors.some(n => [3, 4, 8].includes(n))) matches.push(refs.tables3);
  matches.push(refs.tables4);
  return matches;
}

export function referencesFor(set: PracticeSet): readonly CurriculumReference[] {
  return typeof set === 'string' ? [refs.bonds1, refs.bonds2] : tablesFor(set);
}

const offered = new Set(atoms.filter(atom => !isRetiredAtom(atom.id)).map(atom => atom.id));

/** The year belongs to the published requirement, independent of when
 * the game introduces a fact. Unknown, retired and synthetic ids fail closed. */
export function referencesForAtom(atomId: string): readonly CurriculumReference[] {
  if (!offered.has(atomId)) return [];
  const fact = parseFactOperands(atomId);
  if (!fact) return concepts[atomId] ?? [];
  // Products are canonical unordered pairs. Quotients are ordered, so
  // e.g. 18 ÷ 6 belongs to the six table even though the answer is three.
  if (atomId.startsWith('mult.fact.')) return tablesFor(fact.a, fact.b);
  if (atomId.startsWith('div.fact.')) return tablesFor(fact.b);
  if (atomId.startsWith('bonds.to')) {
    return fact.result === 100 ? [refs.derive] : [refs.bonds1, refs.bonds2, refs.inverse];
  }
  if (atomId.startsWith('sub.fact.') && fact.a === 100) return [refs.derive];
  if (atomId.startsWith('sub.fact.') || atomId.startsWith('add.fact.')) return [refs.arithmetic, refs.bonds2];
  return [];
}
