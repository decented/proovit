import { t } from '@content/strings';
import { deliveredFact } from '@core/generator/deliveredFact';
import type { GroupFocus, NamedPracticeGroup } from '@core/scheduler/groupFocus';
import { practiceFacts, type PracticeSet } from '@core/scheduler/tablePractice';
import type { EvidenceRecord, Profile } from '@core/types';
import { h } from '@ui/overlays/dom';
import { renderPracticeReference } from './curriculumReference';
import { activityWorld } from './worldPractice';
import {
  describeOutcome, isDerivation, observedOutcome, observedQuestion, printNote, weekStart,
} from './weeklyNote';

export type GroupExample = {
  status: ReturnType<typeof observedOutcome>;
  world: string;
  timestamp: number;
  question: string;
  description: string;
} | { status: 'none' | 'some' | 'other' | 'unreadable' };

function focusSet(focus: GroupFocus): PracticeSet {
  return focus === 'ten' ? 'bonds-10' : focus === 'groups' ? 4 : focus;
}

/** Like the individual maths map, check the arithmetic actually presented.
 * A scheduled atom on its own cannot establish that a pupil met the focus. */
export function groupExample(
  group: NamedPracticeGroup, id: string, records: readonly EvidenceRecord[], now: number,
): GroupExample {
  if (!group.keeperIds.includes(id)) return {status: 'none'};
  const since = Math.max(weekStart(now), group.startedAt, group.joinedAt?.[id] ?? group.startedAt);
  const facts = new Set(practiceFacts(focusSet(group.focus)));
  const recent = records.filter(r => r.profileId === id && r.timestamp >= since && r.timestamp <= now && r.timestamp < group.until)
    .sort((a, b) => b.timestamp - a.timestamp || b.seq - a.seq);
  let attempted = false;
  for (const r of recent) {
    if (isDerivation(r)) continue;
    const question = observedQuestion(r);
    if (!question) continue;
    const fact = deliveredFact({
      canonicalExpression: question.expression,
      canonicalAnswer: question.answer,
      unknownSlot: r.task.unknownSlot,
      divisionSemantics: r.task.divisionSemantics,
    }, 'bonds.');
    if (!fact || !facts.has(fact)) continue;
    if (r.response.completionState !== 'completed') {
      attempted = true;
      continue;
    }
    const status = observedOutcome(r, question.answer);
    return {status, world: activityWorld(r), timestamp: r.timestamp, question: question.text,
      description: describeOutcome(r, status, question.label)};
  }
  return {status: attempted ? 'some' : recent.length ? 'other' : 'none'};
}

function nextStep(focus: GroupFocus) {
  if (typeof focus === 'number') return t('parent.register.nextTable', {factor: focus});
  if (focus === 'ten') return t('parent.register.nextTen');
  if (focus === 'groups') return t('parent.register.nextFour');
  return t('parent.register.nextBonds', {total: focus.slice(6)});
}

const date = new Intl.DateTimeFormat('en-GB', {day: 'numeric', month: 'short', year: 'numeric'});

export async function groupNote(
  group: NamedPracticeGroup, focusLabel: string, profiles: readonly Profile[], now: number,
  read: (id: string) => Promise<EvidenceRecord[]>, openKeeper: (id: string) => void,
  current: () => boolean,
): Promise<HTMLElement> {
  const host = h('div', 'la-stack');
  const members = group.keeperIds.map(id => profiles.find(p => p.profileId === id)).filter(p => p !== undefined);
  if (!members.length) {
    host.append(h('p', undefined, t('parent.register.empty')));
    return host;
  }
  if (group.individualPlans) {
    host.append(h('h3', undefined, t('parent.register.report')), h('p', undefined, t('factory.personal')));
    for (const keeper of members) {
      const open = h('button', 'la-keeper-note', keeper.displayName);
      open.type = 'button';
      open.onclick = () => openKeeper(keeper.profileId);
      host.append(open);
    }
    return host;
  }
  const report = h('article', 'la-group-note la-stack');
  report.append(
    h('h3', undefined, t('parent.register.report')),
    h('p', undefined, [group.name, focusLabel, date.format(group.startedAt) + ' – ' + date.format(group.until)].join(' · ')),
  );
  if (group.until <= now) report.append(h('p', undefined, t('parent.register.ended')));
  const table = h('table');
  const heading = table.createTHead().insertRow();
  for (const key of ['nameColumn', 'exampleColumn']) {
    const th = h('th', undefined, t('parent.register.' + key));
    th.scope = 'col';
    heading.append(th);
  }
  const body = table.createTBody();
  let completed = 0;
  let failed = 0;
  for (const keeper of members) {
    if (!current()) return host;
    const id = keeper.profileId;
    let example: GroupExample;
    try {
      example = groupExample(group, id, await read(id), now);
    } catch {
      example = {status: 'unreadable'};
      failed++;
    }
    const row = body.insertRow();
    const th = h('th');
    th.scope = 'row';
    const open = h('button', 'la-keeper-note', keeper.displayName);
    open.type = 'button';
    open.setAttribute('aria-label', t('parent.register.individual', {name: keeper.displayName}));
    open.onclick = () => openKeeper(id);
    th.append(open);
    row.append(th);
    const cell = row.insertCell();
    if ('question' in example) {
      completed++;
      th.append(h('small', undefined, [date.format(example.timestamp), example.world].filter(Boolean).join(' · ')));
      cell.append(h('strong', undefined, example.description), h('span', undefined, example.question));
    } else cell.textContent = t('parent.register.' + example.status);
  }
  const summary = h('p', 'la-register-count');
  summary.append(h('strong', undefined, t('parent.register.summary', {done: completed, total: members.length})));
  if (failed) summary.append(h('span', undefined, t('parent.register.missing', {failed})));
  const guide = h('p', 'la-quiet-line', t('parent.register.openNote'));
  const next = h('section');
  next.append(h('h4', undefined, t('parent.register.next')), h('p', undefined, nextStep(group.focus)));
  report.append(summary, h('p', 'la-quiet-line', t('parent.register.scope', {date: date.format(now)})),
    table, next, renderPracticeReference(focusSet(group.focus)));
  const print = h('button', 'la-btn la-btn--secondary', t('parent.register.print'));
  print.type = 'button';
  print.onclick = () => {
    const copy = report.cloneNode(true) as HTMLElement;
    for (const button of copy.querySelectorAll('button')) button.replaceWith(button.textContent ?? '');
    copy.append(h('style', undefined, `
      .la-group-note { font: 10.5pt/1.35 sans-serif; overflow-wrap: anywhere; }
      .la-group-note p { margin: .45em 0; }
      .la-group-note h4 { margin-bottom: .25em; }
      .la-group-note table { table-layout: fixed; }
      .la-group-note th:first-child { width: 30%; }
      .la-group-note strong, .la-group-note small { display: block; }
      .la-group-note section { break-inside: avoid; }`));
    printNote(copy);
  };
  host.append(report, guide, print);
  return host;
}
