import type { PracticeSet } from '@core/scheduler/tablePractice';
import { h, svgIcon } from '@ui/overlays/dom';
import { t } from '@content/strings';
import { curriculumStatements, referencesFor, type CurriculumReference } from './curriculumMapping';

export { referencesFor, referencesForAtom, type CurriculumReference } from './curriculumMapping';

const checkFramework = 'https://www.gov.uk/government/publications/multiplication-tables-check-validity-framework/multiplication-tables-check-validity-framework';

function externalLink(text: string, url: string): HTMLAnchorElement {
  const link = h('a', undefined, text);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function source(ref: CurriculumReference) {
  return externalLink(t('parent.curriculum.link', { year: ref.year, topic: t(ref.topic) }), ref.url);
}

export function renderPracticeReference(set: PracticeSet): HTMLElement {
  const section = h('section', 'la-stack');
  section.append(h('h4', undefined, t('parent.curriculum.heading')));
  for (const ref of referencesFor(set)) {
    const p = h('p', 'la-quiet-line', t(ref.objective) + ' ');
    p.append(source(ref));
    section.append(p);
  }
  return section;
}

// printNote clones the article into an isolated document. Keep these styles
// inside it. A collapsed screen disclosure always prints the whole list.
const style = `
.la-curriculum h4, .la-curriculum h5, .la-curriculum p { margin: 0; }
.la-curriculum .la-year { border-top: 1px solid currentColor; }
.la-curriculum .la-year h5 { font-size: 1em; }
.la-curriculum .la-year-toggle {
  display: flex; width: 100%; align-items: center; justify-content: space-between;
  min-height: 48px; font: inherit; font-weight: bold; color: inherit; cursor: pointer;
  padding: 8px 6px; background: transparent; border: 0; text-align: left;
}
.la-curriculum .la-year-toggle[aria-expanded=true] svg { transform: rotate(90deg); }
.la-curriculum .la-year-toggle:focus-visible { outline: 3px solid currentColor; outline-offset: 2px; }
.la-curriculum .la-year-body { margin: 0 0 12px; }
.la-curriculum dt { margin-top: 8px; font-weight: 700; }
.la-curriculum dd { margin: 0; }
.la-curriculum ul { padding-inline-start: 1.3em; margin: 0; }
.la-curriculum li { margin: .3em 0; }
.la-curriculum .la-related { display: inline-block; border: 1px solid currentColor;
  padding: 0 .5em; font-size: .9em; border-radius: .5em; font-weight: 650; }
.la-curriculum a { color: inherit; text-underline-offset: .15em; overflow-wrap: anywhere; }
.la-curriculum .la-year[data-open=false] .la-year-body { display: none; }
@media print {
  .la-curriculum .la-year[data-open=false] .la-year-body { display: block; }
  .la-curriculum .la-year-toggle { padding: 0; min-height: 0; }
  .la-curriculum .la-year-toggle svg { display: none; }
  .la-curriculum .la-year { padding-top: .45em; }
  .la-curriculum p { margin: .45em 0; }
  .la-curriculum h4, .la-curriculum h5, .la-curriculum dt { break-after: avoid; }
  .la-curriculum li { margin: .12em 0; break-inside: avoid; }
}`;

let instance = 0;

function yearGroup(year: number, items: readonly CurriculumReference[], expanded: boolean) {
  const group = h('div', 'la-year');
  const heading = h('h5');
  const toggle = h('button', 'la-year-toggle', t('parent.curriculum.year', { year }));
  toggle.type = 'button';
  toggle.append(svgIcon('arrow-right', 22));
  const body = h('dl', 'la-year-body');
  body.id = 'la-curriculum-' + (++instance);
  toggle.setAttribute('aria-controls', body.id);

  function show(open: boolean) {
    group.dataset.open = String(open);
    toggle.setAttribute('aria-expanded', String(open));
  }

  toggle.addEventListener('click', () => show(group.dataset.open !== 'true'));
  show(expanded);
  heading.append(toggle);
  group.append(heading, body);

  // One link per source section. Each bullet is a distinct part practised.
  const lists = new Map<string, HTMLUListElement>();
  for (const ref of items) {
    let list = lists.get(ref.url);
    if (!list) {
      const topic = h('dt');
      topic.append(source(ref));
      const content = h('dd');
      list = h('ul');
      content.append(list);
      body.append(topic, content);
      lists.set(ref.url, list);
    }
    const item = h('li');
    if (ref.related) item.append(h('span', 'la-related', t('parent.curriculum.practice')), ' ');
    item.append(t(ref.objective));
    list.append(item);
  }
  return group;
}

/** Use DfE source years, not the year a game activity first appears. */
export function renderCurriculumReference(selectedYear: string | number = 'all'): HTMLElement {
  const section = h('section', 'la-stack la-curriculum');
  const heading = h('h4', undefined, t('parent.curriculum.index'));
  heading.id = 'la-curriculum-title-' + (++instance);
  section.setAttribute('aria-labelledby', heading.id);
  section.append(h('style', '', style), heading, h('p', 'la-quiet-line', t('parent.curriculum.guide')));
  const all = selectedYear === 'all';
  const selected = curriculumStatements.filter(ref => all || ref.year === Number(selectedYear));
  if (selected.some(ref => ref.topic === 'parent.curriculum.topic.measurement')) {
    section.append(h('p', 'la-quiet-line', t('parent.curriculum.currency')));
  }
  const details = h('div');
  for (const year of new Set(selected.map(ref => ref.year))) {
    details.append(yearGroup(year, selected.filter(ref => ref.year === year), !all));
  }
  section.append(details);
  if (all || Number(selectedYear) === 4) {
    const note = h('p', 'la-quiet-line', t('parent.curriculum.mtc') + ' ');
    note.append(externalLink(t('parent.curriculum.framework'), checkFramework));
    section.append(note);
  }
  return section;
}
