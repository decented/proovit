import { t } from '@content/strings';
import { linkedExample } from '@core/evidence/transfer';
import type { EvidenceRecord } from '@core/types';
import { h } from '@ui/overlays/dom';

import { placeLabel } from '@content/worldNames';
export { placeLabel } from '@content/worldNames';

/** Older records came from Little Acres. Never display an unrecognised
 * internal activity or world identifier on a family report. */
export function activityWorld(record: EvidenceRecord): string {
  return placeLabel(record.task.worldId ?? 'little-acres');
}

export function worldPractice(rows: readonly EvidenceRecord[], profileId: string, start: number, now: number) {
  const names = new Set<string>();
  const own = rows.filter(row => row.profileId === profileId && row.timestamp <= now);
  const indexed = new Map(own.map(row => [row.seq, row]));
  const applications: { from: string; to: string; fact: string; kind: string; seq: number }[] = [];
  for (const row of own.sort((a, b) => b.seq - a.seq)) {
    if (row.timestamp < start || row.response.completionState !== 'completed') continue;
    const to = activityWorld(row);
    if (to) names.add(to);
    const link = linkedExample(row, indexed);
    if (!link || !to || !row.task.question) continue;
    const { source, independent } = link;
    const from = activityWorld(source);
    if (!from || from === to) continue;
    const kind = !independent ? 'practice'
      : row.selection.lowEvidentialWeight ? 'immediate'
      : row.selection.delayedRecallOpportunity ? 'later' : 'different';
    const question = row.task.question;
    const fact = row.task.constructId === 'count' ? t('parent.worlds.count', { n: question.answer })
      : question.expression.replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−') + ' = ' + question.answer;
    applications.push({ from, to, fact, kind, seq: row.seq });
  }
  return { names: [...names], applications };
}

export function appendWorldPractice(note: HTMLElement, summary: ReturnType<typeof worldPractice>) {
  if (summary.names.length < 2 && !summary.applications.length) return;
  const section = h('section', 'la-stack');
  section.append(h('h4', '', t('parent.worlds.title')));
  if (summary.names.length) section.append(h('p', '', t('parent.worlds.places', { names: summary.names.join(' · ') })));
  const application = summary.applications[0];
  if (application) {
    section.append(h('p', '', t('parent.worlds.' + application.kind, {
      from: application.from, to: application.to, fact: application.fact,
    })));
  }
  section.append(h('p', 'la-quiet-line', t('parent.worlds.limit')));
  note.append(section);
}
