import { atoms } from '@content/atoms';
import { gbp } from '@content/currencies';
import { catalogue, t } from '@content/strings';
import { createLearnerModel } from '@core/learner/learnerModel';
import type { AudioPromptService } from '@core/ports';
import { practiceFacts } from '@core/scheduler/tablePractice';
import { sessionsInLastDays } from '@core/session/playHistory';
import type { EvidenceRecord, WorldSave } from '@core/types';
import { feel } from '@tuning/index';
import { button, h, panel } from '@ui/overlays/dom';
import { readMathsMap } from '../shell/parent/mathsMap';
import { createProgressPanel } from '../shell/parent/progressPanel';
import { createPurchasesPanel } from '../shell/parent/purchasesPanel';
import { createTimePanel } from '../shell/parent/timePanel';
import { weeklyObservations, weekStart } from '../shell/parent/weeklyNote';
import { activityWorld, appendWorldPractice, worldPractice } from '../shell/parent/worldPractice';
import type { KeeperSnapshot } from './snapshot';

// Keep the shared panels readable as ordinary text. File contents must never
// reach the device's prompt or speech services, even on a long press.
const audio: AudioPromptService = {
  async speak() {}, async speakText() {}, cancel() {}, attachHoldToHear() {},
};
const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const count = (n: number) => Number.isSafeInteger(n) && n >= 0;
const line = (key: string) => h('p', 'la-quiet-line', t('parent.files.' + key));

function readable(row: EvidenceRecord) {
  const q = row.task.question;
  if (!activityWorld(row)) return false;
  if (!q) return true; // Versioned legacy arithmetic is checked by observedQuestion.
  return Object.hasOwn(catalogue, q.key) && !/^(parent|everyday|desk)\./.test(q.key)
    && Number.isFinite(q.answer) && (!q.answerLabel || typeof q.answerLabel === 'string')
    && Object.values(q.slots).every(v => Number.isFinite(v) || typeof v === 'string');
}

function exampleText(example: { timestamp: number; world?: string; question: string; description: string }) {
  return [date.format(example.timestamp), example.world, example.question + ' ' + example.description]
    .filter(Boolean).join(' · ');
}

async function examples(s: KeeperSnapshot) {
  const { madeAt, keeper: { profileId }, practice } = s;
  const rows = s.evidence.filter(r => r.profileId === profileId && r.timestamp <= madeAt && readable(r));
  const start = weekStart(madeAt);
  const weekly = panel('la-stack');
  weekly.append(h('h3', '', t('parent.files.week')),
    h('p', 'la-quiet-line', date.format(start) + ' – ' + date.format(madeAt)));
  const { examples } = weeklyObservations(rows, profileId, madeAt);
  if (examples.length) {
    const list = h('ul');
    for (const example of examples) list.append(h('li', '', exampleText(example)));
    weekly.append(list);
  } else weekly.append(h('p', '', t('parent.note.empty')));
  appendWorldPractice(weekly, worldPractice(rows, profileId, start, madeAt));

  weekly.append(h('h4', '', t('parent.files.focus')));
  if (practice === null) {
    weekly.append(line('noFocus'));
  } else {
    weekly.append(h('p', '', typeof practice === 'number'
      ? t('parent.files.table', { n: practice })
      : t('parent.files.bonds', { n: Number(practice.slice(6)) })));
    // A scheduled fact can differ from the one actually asked. Match the
    // delivered question just as in the local maths map.
    const map = await readMathsMap(rows, profileId, madeAt);
    const last = practiceFacts(practice).flatMap(id => map.get(id) ?? [])
      .sort((a, b) => b.timestamp - a.timestamp || b.seq - a.seq)[0];
    if (!last) weekly.append(line('noneYet'));
    else if (!examples.some(e => e.timestamp === last.timestamp && e.question === last.question)) {
      weekly.append(line('recent'), h('p', '', exampleText(last)));
    }
  }
  return weekly;
}

function economy(farm: WorldSave, madeAt: number) {
  const purchases = createPurchasesPanel({ audio, formatMoney: gbp.format });
  const log = (Array.isArray(farm.purchaseLog) ? farm.purchaseLog : []).filter(p => p && count(p.atUtc) && p.atUtc <= madeAt
    && count(p.priceMinor) && typeof p.itemId === 'string' && ['shop', 'expansion', 'wholesaler'].includes(p.kind))
    .slice(-feel.parentDetail.purchaseLogMax);
  purchases.render(log, farm.wallet.balanceMinor);
  const list = purchases.el.querySelector('ul');
  const latest = Array.isArray(farm.totalsHistory) ? farm.totalsHistory.at(-1) : undefined;
  if (latest && count(latest.day) && count(latest.totalMinor)) {
    purchases.el.insertBefore(h('p', '', t('parent.files.takings', {
      day: latest.day, amount: gbp.format(latest.totalMinor),
    })), list);
  }
  if (list && list.children.length > 3) {
    const more = h('details');
    const earlier = h('ul');
    earlier.append(...Array.from(list.children).slice(3));
    more.append(h('summary', '', t('parent.files.older')), earlier);
    purchases.el.append(more);
  }
  purchases.el.append(line('coins'));
  return purchases.el;
}

/** Read-only projection of an authenticated, parsed file. The only action
 * returns to its preview. There is no store, live clock or restore callback. */
export async function keeperReport(s: KeeperSnapshot, onBack: () => void): Promise<HTMLElement> {
  const { madeAt, keeper, farm, learner } = s;
  const report = h('article', 'keeper-report la-stack');
  const title = h('h2', '', t('parent.files.report', { keeper: keeper.displayName }));
  title.id = 'keeper-report-title';
  title.tabIndex = -1;
  report.setAttribute('aria-labelledby', title.id);
  report.append(title, h('p', '', t('parent.files.asOf', { date: date.format(madeAt) })),
    button({ key: 'parent.files.backPreview', onPress: onBack }));

  const history = (Array.isArray(farm?.playHistory) ? farm.playHistory : [])
    .filter(p => p && count(p.dayNumber) && count(p.startedUtc) && p.startedUtc <= madeAt
      && count(p.endedUtc) && p.endedUtc >= p.startedUtc)
    .map(p => ({ ...p, endedUtc: Math.min(p.endedUtc, madeAt, p.startedUtc + feel.parentDetail.sessionCapMs) }));
  const a = farm?.playAggregates;
  const aggregates = a && [a.bankedDaysPlayed, a.bankedPlayMs, a.lastBankedDayNumber].every(count) ? a : undefined;
  const time = createTimePanel({ audio });
  time.render(history, madeAt, aggregates, s.journeys);

  const progress = createProgressPanel({ audio });
  const durable = new Set(s.items.filter(item => !item.teachingMode &&
    (item.masteryState === 'durable' || item.masteryState === 'maintenance')).map(item => item.atomId));
  const model = createLearnerModel({ atoms, schedulerState: id => durable.has(id) ? 'durable' : null });
  const summary = learner ? model.summariseProgress(learner) : null;
  if (!summary?.perDomain.length && s.evidence.length) {
    progress.el.append(h('h3', '', t('parent.section.progress')), line('building'));
  } else {
    progress.render(summary && { ...summary,
      sessionsThisWeek: sessionsInLastDays(history, feel.parentDetail.weekWindowDays, madeAt) });
  }
  report.append(time.el, await examples(s), progress.el);
  if (farm) report.append(economy(farm, madeAt));
  return report;
}
