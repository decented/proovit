/**
 * Purchases panel — grown-ups' area (spec §17): what the child chose to
 * buy, most recent first, naming the item and the price actually paid,
 * alongside the farm wallet's current total. This is the panel that makes
 * "in-game purchases save the parent money" checkable rather than merely
 * claimed (see core/economy/purchaseLog.ts).
 *
 * Item names resolve through the shop and animal registries (both DATA-only
 * content modules — see docs/architecture.md's layer rules: `app` may
 * import `content` freely) so a raw itemId never reaches a parent's eyes.
 * Amounts arrive already-formatted (`formatMoney`, the shell's display-
 * currency conversion — @app/shell/displayMoney) — no new money computation
 * happens here.
 */

import type { AudioPromptService } from '@core/ports';
import type { Minor, StringKey } from '@core/types';
import type { PurchaseRecord } from '@core/economy/purchaseLog';
import { getShopItem } from '@content/shop';
import { getAnimalDef } from '@content/animals';
import { t } from '@content/strings/index';
import { h, clear, svgIcon, iconLabel, panel } from '@ui/overlays/dom';

/** Resolves a purchase record to the name key of what was bought. */
function nameKeyFor(record: PurchaseRecord): StringKey {
  if (record.kind === 'expansion') {
    return getAnimalDef(record.itemId)?.nameKey ?? 'parent.purchases.unknownItem';
  }
  return getShopItem(record.itemId)?.nameKey ?? 'parent.purchases.unknownItem';
}

export interface PurchasesPanelDeps {
  audio: AudioPromptService;
  /** The shell's display-currency formatter — GBP minor in, formatted text out. */
  formatMoney(amountMinor: Minor): string;
}

export interface PurchasesPanelApi {
  el: HTMLElement;
  render(purchaseLog: readonly PurchaseRecord[] | undefined, walletMinor: Minor): void;
}

export function createPurchasesPanel(deps: PurchasesPanelDeps): PurchasesPanelApi {
  const el = panel('la-stack');

  function render(purchaseLog: readonly PurchaseRecord[] | undefined, walletMinor: Minor): void {
    clear(el);
    el.appendChild(iconLabel({ key: 'parent.section.purchases', tag: 'h3', audio: deps.audio }));
    el.appendChild(
      iconLabel({
        key: 'parent.purchases.walletTotal',
        slots: { amount: deps.formatMoney(walletMinor) },
        tag: 'p',
        className: 'la-quiet-line',
        audio: deps.audio,
      }),
    );
    const log = purchaseLog ?? [];
    if (log.length === 0) {
      el.appendChild(
        iconLabel({ key: 'parent.purchases.empty', tag: 'p', className: 'la-quiet-line', audio: deps.audio }),
      );
      return;
    }
    const list = h('ul');
    // Log entries append oldest-first (a ring buffer, core/economy/
    // purchaseLog.ts); reversing shows the child's most recent choice first.
    for (const record of [...log].reverse()) {
      const nameKey = nameKeyFor(record);
      const li = h('li', 'la-row');
      li.appendChild(h('span', undefined, t(nameKey)));
      const price = h('span', 'la-price-chip');
      price.appendChild(svgIcon('coin', 16));
      price.appendChild(h('span', undefined, deps.formatMoney(record.priceMinor)));
      li.appendChild(price);
      deps.audio.attachHoldToHear(li, nameKey);
      list.appendChild(li);
    }
    el.appendChild(list);
  }

  return { el, render };
}
