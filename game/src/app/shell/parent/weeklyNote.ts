import type { EvidenceRecord, Profile } from '@core/types';
import { deliveredFact } from '@core/generator/deliveredFact';
import { substitute } from '@core/generator/expression';
import { solve } from '@core/generator/solver';
import { templates } from '@content/templates';
import { t } from '@content/strings';
import { h } from '@ui/overlays/dom';

const templateById = new Map(templates.map((template) => [template.templateId, template]));
const formatDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

export function weekStart(now: number): number {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - 6);
  return start.getTime();
}

export function observedQuestion(record: EvidenceRecord) {
  if (record.task.unknownSlot === 'moreSide') {
    const template = templateById.get(record.task.templateId);
    if (!record.task.question && (!template || template.templateVersion !== record.task.templateVersion)) return null;
    const {leftCount:left, rightCount:right} = record.task.numericalParams;
    if (left === undefined || right === undefined) return null;
    const side = left === right ? 'equal' : left > right ? 'left' : 'right';
    return {
      text:t('parent.note.compareQuestion', {left,right}), expression:'',
      answer:side === 'equal' ? 0 : side === 'left' ? 1 : 2,
      label:'“' + t('minigame.balanceScale.choice.' + side) + '”',
    };
  }
  if (record.task.question) {
    const q = record.task.question;
    return { text: t(q.key, q.slots), expression: q.expression, answer: q.answer, label:q.answer };
  }
  // Before question text was saved, only reconstruct arithmetic from the
  // recorded variables and the same version of its authored solution.
  const template = templateById.get(record.task.templateId);
  const formula = template?.solution[record.task.unknownSlot];
  if (!formula || template?.templateVersion !== record.task.templateVersion) return null;
  try {
    const expression = substitute(formula, record.task.numericalParams);
    if (!/^\d+\s*[+*/-]\s*\d+$/.test(expression)) return null;
    const text = expression.replace('*', '×').replace('/', '÷').replace('-', '−') + ' = ?';
    const answer = solve(expression);
    return { expression, text, answer, label:answer };
  } catch {
    return null;
  }
}

export function observedOutcome(r: EvidenceRecord, answer: number) {
  if (!r.response.scored || !r.response.correct || r.interaction.randomSearch) return 'practice';
  if (r.support.workedSolutionShown || r.support.hints.length || r.support.assistLevel > 0)
    return 'help';
  const first = r.response.firstResponse;
  if (r.response.selfCorrected || (first !== null && String(first) !== String(answer))) return 'retry';
  if (first === null) return 'practice';
  return r.support.usedManipulative ? 'pieces' : 'direct';
}

export function weeklyObservations(records: readonly EvidenceRecord[], profileId: string, now: number) {
  const start = weekStart(now);
  const examples = new Map<
    string,
    { question: string; outcome: string; description: string; answer: number; timestamp: number }
  >();
  const seen = new Set<string>();
  const focusExamples = new Map<string, { question: string; description: string }>();
  for (const r of [...records].sort((a, b) => b.timestamp - a.timestamp || b.seq - a.seq)) {
    if (
      r.profileId !== profileId ||
      r.timestamp < start ||
      r.timestamp > now ||
      r.response.completionState !== 'completed'
    )
      continue;
    const q = observedQuestion(r);
    if (!q) continue;
    const group = /[*/]/.test(q.expression)
      ? 'groups'
      : deliveredFact({canonicalExpression:q.expression, canonicalAnswer:q.answer}, 'bonds.')?.startsWith('bonds.to10.')
        ? 'ten'
        : 'other';
    seen.add(group);
    const outcome = observedOutcome(r, q.answer);
    const description = t('parent.note.' + outcome, { amount: q.label });
    const observed = {
      question: q.text,
      answer: q.answer,
      outcome,
      description,
      timestamp: r.timestamp,
    };
    if (!examples.has(outcome)) examples.set(outcome, observed);
    const four = /^(?:4\s*\*\s*\d+|\d+\s*[*/]\s*4)$/.test(q.expression);
    if ((group === 'ten' || (group === 'groups' && four)) && !focusExamples.has(group))
      focusExamples.set(group, observed);
  }
  return { examples: [...examples.values()].slice(0, 3), seen, focusExamples };
}

export function printNote(article: HTMLElement): void {
  // An isolated document prints only this keeper's note, even with the full
  // grown-up dashboard (and sibling profiles) open behind it.
  document.querySelector('iframe.la-note-print')?.remove();
  const frame = document.createElement('iframe');
  frame.className = 'la-note-print';
  frame.title = t('parent.note.print');
  frame.style.cssText =
    'position:fixed;width:1px;height:1px;bottom:0;border:0;opacity:0;pointer-events:none';
  document.body.append(frame);
  const doc = frame.contentDocument,
    win = frame.contentWindow;
  if (!doc || !win) {
    frame.remove();
    return;
  }
  doc.documentElement.lang = 'en-GB';
  doc.title = article.querySelector('h3')?.textContent ?? t('parent.note.print');
  const style = doc.createElement('style');
  style.textContent =
    '@page{margin:20mm}body{font:12pt/1.5 sans-serif;color:#242c26;max-width:46em}h3{font-size:20pt}li{margin:.8em 0}table{width:100%;border-collapse:collapse}th,td{padding:.35em;text-align:left;border-bottom:1px solid #bbb}tr{break-inside:avoid}td small{display:block}';
  doc.head.append(style);
  doc.body.append(article.cloneNode(true));
  win.addEventListener('afterprint', () => frame.remove(), { once: true });
  win.focus();
  win.print();
}

export function renderWeeklyNote(
  host: HTMLElement,
  child: Profile,
  records: readonly EvidenceRecord[],
  now: number,
): void {
  const note = h('article', 'la-stack');
  const { examples, seen } = weeklyObservations(records, child.profileId, now);
  note.append(
    h('h3', undefined, t('parent.note.title', { name: child.displayName })),
    h('p', 'la-quiet-line', formatDate.format(weekStart(now)) + ' – ' + formatDate.format(now)),
  );
  const list = h('ul');
  for (const example of examples) {
    list.append(
      h(
        'li',
        undefined,
        formatDate.format(example.timestamp) + ' · ' + example.question + ' ' + example.description,
      ),
    );
  }
  if (examples.length) note.append(list);
  else note.append(h('p', undefined, t('parent.note.empty')));
  for (const family of ['ten', 'groups']) {
    if (!seen.has(family)) note.append(h('p', 'la-quiet-line', t('parent.note.unseen.' + family)));
  }
  note.append(
    h('p', undefined, t(seen.has('groups') ? 'parent.note.home.groups' : 'parent.note.home.ten')),
  );
  const print = h('button', 'la-btn la-btn--secondary', t('parent.note.print'));
  print.type = 'button';
  print.onclick = () => printNote(note);
  host.replaceChildren(note, print);
}
