import type { PracticeSet } from '@core/scheduler/tablePractice';
import { h } from '@ui/overlays/dom';
import { t } from '@content/strings';

// Section anchors in the Department for Education's England programme of study.
// These references describe the practice available, independently of a keeper's results.
const programme = 'https://www.gov.uk/government/publications/national-curriculum-in-england-mathematics-programmes-of-study/national-curriculum-in-england-mathematics-programmes-of-study';
const references = {
  bonds1: {year:1, topic:'parent.curriculum.topic.addsub', anchor:'number---addition-and-subtraction',
    objective:'parent.curriculum.objective.bonds1'},
  bonds2: {year:2, topic:'parent.curriculum.topic.addsub', anchor:'number---addition-and-subtraction-1',
    objective:'parent.curriculum.objective.bonds2'},
  tables2: {year:2, topic:'parent.curriculum.topic.multdiv', anchor:'number---multiplication-and-division-1',
    objective:'parent.curriculum.objective.tables2'},
  tables3: {year:3, topic:'parent.curriculum.topic.multdiv', anchor:'number---multiplication-and-division-2',
    objective:'parent.curriculum.objective.tables3'},
  tables4: {year:4, topic:'parent.curriculum.topic.multdiv', anchor:'number---multiplication-and-division-3',
    objective:'parent.curriculum.objective.tables4'},
};

export function referencesFor(set: PracticeSet) {
  if (typeof set === 'string') return [references.bonds1, references.bonds2];
  if ([2,5,10].includes(set)) return [references.tables2, references.tables4];
  if ([3,4,8].includes(set)) return [references.tables3, references.tables4];
  return [references.tables4];
}

export function renderPracticeReference(set: PracticeSet): HTMLElement {
  const section = h('section', 'la-stack');
  section.append(h('h4', undefined, t('parent.curriculum.heading')));
  for (const ref of referencesFor(set)) {
    const p = h('p', 'la-quiet-line', t(ref.objective) + ' ');
    const link = h('a', undefined, t('parent.curriculum.link', { year: ref.year, topic: t(ref.topic) }));
    link.href = programme + '#' + ref.anchor;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    p.append(link);
    section.append(p);
  }
  return section;
}
