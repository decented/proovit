/**
 * The egg stall front — where the morning's basket becomes money.
 *
 * This panel is the DECISION, not the maths: countable eggs (never just a
 * numeral), today's price on the board, and a choice of boxes. Packing one steps
 * into the sale itself, which the orchestrator mounts as an ordinary in-world
 * task — the same way every other maths moment on this farm is played, and
 * the reason this panel deliberately has no task slot of its own to be
 * covered up by one.
 *
 * Leaving without selling is always safe — the basket keeps until tomorrow.
 */

import { EGG_BOXES, type EggBox } from '@core/economy/produce';
import type { CurrencyDef } from '@core/types';
import type { AudioPromptService } from '@core/ports';
import { h, iconLabel, button, overlay } from './dom';
import { itemArt } from '@ui/minigames/shared/item-art';

export interface FarmStallDeps {
  eggs: number;
  pricePerEggMinor: number;
  currency: CurrencyDef;
  audio: AudioPromptService;
  /** Step into the sale — the maths, then the money. */
  onSell: (size: EggBox) => void;
  /** Leaving keeps the basket — nothing is lost by walking away. */
  onExit: () => void;
}

export interface FarmStallApi {
  el: HTMLElement;
  destroy(): void;
}

/** How many eggs are drawn before the basket switches to a counted row. */
const MAX_DRAWN_EGGS = 24;

export function createFarmStall(deps: FarmStallDeps): FarmStallApi {
  const parts = overlay({
    titleKey: 'stall.title',
    audio: deps.audio,
    onExit: deps.onExit,
    wide: true,
  });

  // ——— The basket, countable ———
  parts.body.appendChild(
    iconLabel({
      key: 'stall.basket',
      slots: { count: deps.eggs },
      audio: deps.audio,
      tag: 'p',
    }),
  );
  const basket = h('div', 'la-stall-basket');
  basket.setAttribute('role', 'img');
  basket.setAttribute('aria-label', `${deps.eggs}`);
  // Show countable half-dozens. Any loose eggs sit outside the cartons.
  const count = Math.min(deps.eggs, MAX_DRAWN_EGGS);
  const half = EGG_BOXES[0];
  for (let i = 0; i < count; i += half) {
    const n = Math.min(half, count - i);
    const row = h('div', n === half ? 'la-stall-carton' : 'la-stall-loose');
    row.innerHTML = itemArt('egg', { size: 30 }).repeat(n);
    basket.appendChild(row);
  }
  parts.body.appendChild(basket);

  // ——— Today's price board ———
  parts.body.appendChild(
    iconLabel({
      key: 'stall.price',
      slots: { price: deps.currency.format(deps.pricePerEggMinor) },
      audio: deps.audio,
      tag: 'p',
    }),
  );

  // Own row: an IconLabel paragraph is inline-flex, so a bare button after
  // one sits beside the sentence instead of under it.
  const actions = h('div', 'la-row');
  for (const size of EGG_BOXES) {
    const sell = button({
      key: size === 6 ? 'stall.action.half' : 'stall.action.dozen',
      kind: 'equal',
      audio: deps.audio,
      onPress: () => deps.onSell(size),
    });
    sell.disabled = deps.eggs < size;
    actions.appendChild(sell);
  }
  parts.body.appendChild(actions);

  return {
    el: parts.root,
    destroy() {
      parts.root.remove();
    },
  };
}
