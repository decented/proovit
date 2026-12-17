/**
 * Wholesaler overlay — the farm-office supplies order form (farm-park-game-design.md §4.6).
 * Quantities, not prices: rows with steppers, a rate-maths task slot the
 * orchestrator mounts the scheduler-chosen task into, and the
 * delivery-next-day note. Over/under-ordering consequences are computed by
 * the economy subsystem, never here.
 */

import type { WholesalerItemDef } from '@core/types';
import type { AudioPromptService } from '@core/ports';
import { t } from '@content/strings/index';
import { h, svgIcon, iconLabel, button, overlay } from './dom';

export interface WholesalerOrderLine {
  itemKind: string;
  quantity: number;
}

export interface WholesalerDeps {
  items: readonly WholesalerItemDef[];
  audio: AudioPromptService;
  /** Upper bound per line so steppers stay sensible; tuning-free structural cap. */
  maxPerLine?: number;
  onCommitOrder: (lines: readonly WholesalerOrderLine[]) => void;
  onExit: () => void;
}

export interface WholesalerApi {
  el: HTMLElement;
  /** Orchestrator mounts the rate-maths task interaction here. */
  taskSlot: HTMLElement;
  getOrder(): readonly WholesalerOrderLine[];
  setQuantity(itemKind: string, quantity: number): void;
  destroy(): void;
}

function bagsLabel(n: number): string {
  return n === 1 ? t('wholesaler.bags.one') : t('wholesaler.bags', { n });
}

export function createWholesalerOverlay(deps: WholesalerDeps): WholesalerApi {
  const maxPerLine = deps.maxPerLine ?? 20;
  const parts = overlay({
    titleKey: 'wholesaler.title',
    audio: deps.audio,
    onExit: deps.onExit,
    exitKey: 'wholesaler.leave',
    wide: true,
  });

  const quantities = new Map<string, number>();
  const quantityEls = new Map<string, HTMLElement>();

  const list = h('div', 'la-stack');
  for (const item of deps.items) {
    quantities.set(item.itemKind, 0);
    const row = h('div', 'la-setting-row');

    const label = h('div', 'la-iconlabel');
    label.appendChild(svgIcon(item.iconId));
    label.appendChild(iconLabel({ key: item.nameKey, audio: deps.audio }));
    row.appendChild(label);

    const stepper = h('div', 'la-row');
    const fewer = button({
      key: 'wholesaler.fewer',
      iconId: 'minus',
      kind: 'quiet',
      audio: deps.audio,
      onPress: () => bump(item.itemKind, -1),
    });
    const count = h('span', 'la-numeral', bagsLabel(0));
    count.setAttribute('aria-live', 'polite');
    const more = button({
      key: 'wholesaler.more',
      iconId: 'plus',
      kind: 'quiet',
      audio: deps.audio,
      onPress: () => bump(item.itemKind, 1),
    });
    stepper.appendChild(fewer);
    stepper.appendChild(count);
    stepper.appendChild(more);
    row.appendChild(stepper);
    quantityEls.set(item.itemKind, count);
    list.appendChild(row);
  }
  parts.body.appendChild(list);

  function bump(itemKind: string, delta: number): void {
    const current = quantities.get(itemKind) ?? 0;
    const next = Math.max(0, Math.min(maxPerLine, current + delta));
    quantities.set(itemKind, next);
    const el = quantityEls.get(itemKind);
    if (el) el.textContent = bagsLabel(next);
  }

  // Rate-maths task slot ("four goats eat two bags a day…") — mounted by the
  // orchestrator from the generator's wholesaler template.
  const taskSlot = h('div', 'la-stack');
  parts.body.appendChild(taskSlot);

  parts.body.appendChild(
    iconLabel({ key: 'wholesaler.deliveryNote', audio: deps.audio, tag: 'p', className: 'la-quiet-line' }),
  );

  const orderBtn = button({
    key: 'wholesaler.order',
    kind: 'primary',
    audio: deps.audio,
    onPress: () => deps.onCommitOrder(currentOrder()),
  });
  parts.body.appendChild(orderBtn);

  function currentOrder(): readonly WholesalerOrderLine[] {
    return [...quantities.entries()]
      .filter(([, quantity]) => quantity > 0)
      .map(([itemKind, quantity]) => ({ itemKind, quantity }));
  }

  return {
    el: parts.root,
    taskSlot,
    getOrder: currentOrder,
    setQuantity(itemKind, quantity) {
      quantities.set(itemKind, Math.max(0, Math.min(maxPerLine, Math.round(quantity))));
      const el = quantityEls.get(itemKind);
      if (el) el.textContent = bagsLabel(quantities.get(itemKind) ?? 0);
    },
    destroy() {
      parts.root.remove();
    },
  };
}
