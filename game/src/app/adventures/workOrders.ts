import { freightBench } from './freight';
import { freightDraft, freightLimit, loadedBays } from '@core/session/freight';
import type { Adventure, Mission, Relation } from '../../worlds/contract';
import { orderPieces } from './orderPieces';
import { playMission } from './play';
import type { JourneySession } from './session';
import { h } from '@ui/overlays/dom';
import { t } from '@content/strings';
import './workOrders.css';

const jobs = {
  mill: 'bolt',
  train: 'bolt',
  garden: 'bolt',
  pack: 'seed',
  parts: 'parcel',
  seeds: 'seed',
  produce: 'parcel',
  tickets: 'ticket',
} as const;
type Job = keyof typeof jobs;
type Effect = NonNullable<Parameters<JourneySession['finish']>[3]>;
export type OpenOrder = (
  job: Job,
  effect: (quantity: number, loads?: number[]) => Effect,
  apply: (effect: Effect) => void,
) => void;
const actions: Record<Relation, string> = {
  count: 'mark-each',
  addition: 'fill-spaces',
  subtraction: 'remove-each',
  'missing-part': 'fill-spaces',
  'equal-groups': 'connect-banks',
  'equal-sharing': 'one-to-each',
  grouping: 'route-full-loads',
};
export function jobMission(job: Job): Mission {
  const kind = jobs[job];
  const freight = job === 'parts' || job === 'produce' || job === 'seeds';
  const keys = (prefix: string) => Object.fromEntries(Object.keys(actions).map((r) => [r, prefix + r]));
  return {
    id: 'order-' + job,
    nameKey: 'work.' + job,
    summaryKey: 'work.' + job,
    successKey: 'work.continue',
    itemKind: kind,
    containerKind: freight ? 'crate' : 'tray',
    iconId: kind === 'bolt' ? 'gear' : 'box',
    actions: freight ? Object.fromEntries(Object.keys(actions).map((r) => [r, 'load-wagon'])) : actions,
    prompts: keys(freight ? 'freight.' : 'work.' + kind + '.'),
    hints: keys('work.hint.'),
  };
}
type Context = Pick<Parameters<typeof playMission>[0], 'audio' | 'clock' | 'prefs' | 'session'>;
export function workOrders(el: HTMLElement, base: Adventure, ctx: Context) {
  const { session } = ctx;
  let current: ReturnType<typeof playMission> | undefined;
  let dialog: HTMLDialogElement | undefined;
  function close() {
    current?.destroy();
    current = undefined;
    dialog?.close();
    dialog?.remove();
    dialog = undefined;
  }
  const open: OpenOrder = (job, effect, apply) => {
    if (dialog) return;
    const mission = jobMission(job);
    const freight = mission.containerKind === 'crate';
    const world: Adventure = {
      ...base,
      orderId: mission.id,
      missions: [mission],
      bench: freight ? freightBench : orderPieces,
      advance: undefined,
    };
    const prior = session.resume(world);
    const question = prior ?? session.create(world, mission);
    if (!question) {
      el.querySelector('[role=alert]')!.textContent = t('worlds.loadFailed');
      return;
    }
    const sheet = (dialog = h('dialog', 'work-order'));
    sheet.setAttribute('aria-label', t(mission.nameKey));
    sheet.dataset.job = job;
    sheet.classList.toggle('freight-order', freight);
    el.append(sheet);
    sheet.showModal();
    sheet.oncancel = (e) => {
      e.preventDefault();
      if (sheet.querySelector('.journey-answer')) close();
      else void current?.pause();
    };
    function begin() {
      if (dialog !== sheet || !question) return;
      const v = question.draft.variables;
      const amount = v.taken || v.capacity || v.total || question.task.canonicalAnswer;
      const limit = freightLimit(question.draft.relation, v);
      const wanted = question.task.canonicalAnswer;
      current = playMission({
        ...ctx,
        world,
        question,
        resumed: !!prior,
        onBack: close,
        onDone: close,
        order: {
          freight,
          effect: (pieces) =>
            freight ? effect(wanted, loadedBays(freightDraft(pieces, limit))) : effect(amount),
          applied: (result) => {
            apply(result);
            const cargo = result.railway?.cargo,
              tickets = result.railway?.tickets;
            const receipt = h('div', 'work-receipt');
            receipt.setAttribute('role', 'status');
            if (job === 'tickets' && tickets) {
              receipt.append(t('work.sales', { n: tickets.count, spare: result.railway?.spareTickets ?? 0 }));
            } else if (freight) {
              receipt.append(
                cargo?.units
                  ? t('freight.receipt', { n: cargo.units, crates: cargo.count })
                  : t('freight.zero'),
              );
            } else if (job === 'pack') receipt.append(t('work.packets', { n: amount }));
            else receipt.append(t('work.fastened', { n: amount }));
            sheet.querySelector('.journey-answer')?.after(receipt);
          },
        },
      });
      sheet.replaceChildren(current.el);
      if (job === 'tickets' || job === 'pack') {
        current.el
          .querySelector('.journey-heading')
          ?.after(h('p', 'work-context', t(job === 'tickets' ? 'work.visitors' : 'work.harvest')));
      }
      const title = current.el.querySelector('h1')!;
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    }
    function checkpoint() {
      if (!question) return;
      sheet.replaceChildren();
      void session.draft(world, question.draft).then(begin, () => {
        if (dialog !== sheet) return;
        const again = h('button', '', t('worlds.retry'));
        again.onclick = checkpoint;
        sheet.append(h('p', '', t('worlds.failed')), again);
        const cancel = h('button', '', t('worlds.pause'));
        cancel.onclick = close;
        sheet.append(cancel);
      });
    }
    checkpoint();
  };
  return { open, close };
}
