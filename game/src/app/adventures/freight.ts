import { t } from '@content/strings';
import { h } from '@ui/overlays/dom';
import type { BenchContext, Workbench } from '../../worlds/contract';
import {
  freightDraft,
  freightLimit,
  freightMove,
  freightSnapshot,
  freightTotal,
  loadedBays,
} from '@core/session/freight';
import './freight.css';

function parcel() {
  const mark = h('i', 'fr-parcel');
  mark.setAttribute('aria-hidden', 'true');
  return mark;
}

// A picture of the known quantities on the consignment note. The note stays
// visible as the player changes their load. Never print the unknown total.
function consignment(ctx: BenchContext) {
  const v = ctx.values;
  const paper = h('div', 'fr-paper');
  paper.setAttribute('aria-label', t('freight.note'));
  function group(amount: number, mode = '') {
    const row = h('span', 'fr-group ' + mode);
    if (ctx.relation !== 'count') {
      row.setAttribute('role', 'img');
      row.setAttribute('aria-label', t('freight.row', { n: paper.children.length + 1, amount }));
    }
    for (let i = 0; i < amount; i++) {
      const piece = parcel();
      if (ctx.relation === 'count') {
        piece.setAttribute('role', 'img');
        piece.removeAttribute('aria-hidden');
        piece.setAttribute('aria-label', t('freight.piece'));
      }
      row.append(piece);
    }
    paper.append(row);
  }
  switch (ctx.relation) {
    case 'count':
      group(v.total!);
      break;
    case 'addition':
      group(v.a!);
      group(v.b!);
      break;
    case 'subtraction':
      group(v.start!);
      Array.from(paper.firstElementChild!.children)
        .slice(0, v.taken)
        .forEach((p) => p.classList.add('fr-held'));
      break;
    case 'missing-part':
      group(v.capacity!);
      Array.from(paper.firstElementChild!.children)
        .slice(v.have)
        .forEach((p) => p.classList.add('fr-missing'));
      break;
    case 'equal-groups':
      for (let i = 0; i < v.groups!; i++) group(v.perGroup!);
      break;
    case 'equal-sharing':
    case 'grouping':
      // Do not give away the quotient by already sorting the visible items.
      for (let left = v.total!; left > 0; left -= 10) group(Math.min(left, 10), 'fr-stock');
      break;
  }
  if (paper.querySelectorAll('i').length > 40) paper.classList.add('fr-large');
  return paper;
}
export function freightBench(ctx: BenchContext): Workbench {
  const limit = freightLimit(ctx.relation, ctx.values);
  let bays = freightDraft(ctx.saved, limit),
    lift = 1;
  const undo: number[][] = [];
  const el = h('div', 'freight');
  const guide = h('p', 'fr-guide', t('freight.guide', { limit }));
  ctx.audio.attachHoldToHear(guide, 'freight.guide', { limit });
  const controls = h('div', 'fr-controls');
  const wagon = h('div', 'fr-wagon');
  const actions = h('div', 'fr-actions');
  const tally = h('strong', 'fr-tally');
  const message = h('div', 'fr-message');
  message.setAttribute('role', 'status');
  tally.setAttribute('role', 'status');
  el.append(consignment(ctx), guide, controls, wagon, message, actions);
  function button(
    parent: HTMLElement,
    key: string,
    text: string,
    fn: (event: MouseEvent) => void,
    slots?: Record<string, number>,
  ) {
    const b = h('button', '', text);
    b.type = 'button';
    b.dataset.key = key;
    b.setAttribute('aria-label', t(key, slots));
    ctx.audio.attachHoldToHear(b, key, slots);
    b.onclick = fn;
    parent.append(b);
    return b;
  }
  const amounts = [...new Set([1, 2, 5, 10, ctx.relation === 'equal-groups' ? ctx.values.perGroup! : 0])]
    .filter((n) => n > 0 && n <= limit)
    .sort((a, b) => a - b);
  const lifts = amounts.map((amount) => {
    const b = button(
      controls,
      'freight.amount',
      '+' + amount,
      () => {
        lift = amount;
        message.textContent = '';
        paint();
      },
      { amount },
    );
    b.dataset.lift = String(amount);
    return b;
  });
  controls.append(tally);
  function move(index: number, n: number, event: MouseEvent) {
    const next = freightMove(bays, index, n, limit);
    if (next === bays) {
      const space = limit - bays[index]!;
      message.textContent = t(space ? 'freight.space' : 'freight.full', { n: space });
      return;
    }
    undo.push(bays);
    bays = next;
    ctx.change(freightSnapshot(bays), event.detail ? 'tapToPlace' : 'keyboard');
    message.textContent = '';
    paint();
  }
  const bins = bays.map((_, index) => {
    const column = h('div', 'fr-bay');
    wagon.append(column);
    const plus = h('button', 'fr-bin');
    plus.type = 'button';
    plus.dataset.bay = String(index);
    plus.onclick = (e) => move(index, lift, e);
    const stack = h('span', 'fr-stack'),
      tag = h('span', 'fr-tag');
    plus.append(stack, tag);
    column.append(plus);
    const minus = button(column, 'freight.less', '−', (e) => move(index, -1, e), { n: index + 1 });
    minus.dataset.remove = String(index);
    return { plus, minus, stack, tag };
  });
  const undoButton = button(actions, 'freight.undo', t('freight.undo'), () => {
    if (!undo.length) return;
    bays = undo.pop()!;
    ctx.change(freightSnapshot(bays), 'undo');
    message.textContent = '';
    paint();
  });
  const send = button(actions, 'freight.check', t('freight.check'), () => ctx.answer(freightTotal(bays)));
  function paint() {
    lifts.forEach((btn, i) => btn.setAttribute('aria-pressed', String(amounts[i] === lift)));
    undoButton.disabled = !undo.length;
    const loads = loadedBays(bays);
    tally.textContent = loads.length
      ? t('freight.loaded', {
          sum: loads.length > 1 ? loads.join(' + ') + ' = ' + freightTotal(bays) : String(loads[0]),
        })
      : t('freight.empty');
    bins.forEach(({ plus, minus, stack, tag }, i) => {
      const used = bays[i]!;
      plus.setAttribute('aria-label', t('freight.add', { n: i + 1, amount: lift, used }));
      plus.classList.toggle('fr-filled', used > 0);
      tag.textContent = used ? String(used) : '+';
      minus.disabled = !used;
      stack.style.setProperty('--across', String(limit <= 6 ? 3 : limit <= 12 ? 4 : 6));
      stack.replaceChildren(...Array.from({ length: used }, parcel));
    });
  }
  paint();
  return {
    el,
    solve() {
      el.classList.add('fr-complete');
      send.disabled = true;
    },
    destroy() {},
  };
}
