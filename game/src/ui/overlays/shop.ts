/**
 * Shop overlay — catalogue cards with price chips, wallet visible, and a
 * coin-tray payment flow that mounts a 'purchase' TaskInstance interaction:
 * pay with mixed denominations, then a change check when the child pays over
 * (farm-park-game-design.md §4.3/§4.5). The shop reports an ActivityResult; consequences,
 * diagnosis and feedback belong to the core subsystems, never here.
 */

import type {
  ActivityResult,
  Clock,
  CurrencyDef,
  Minor,
  ShopItemDef,
  ValidatedTaskInstance,
} from '@core/types';
import type { AudioPromptService } from '@core/ports';
import { purchasePrompts, type PurchaseQuestion } from '@core/economy/purchaseTask';
import type { CostumeSlot } from '@core/types';
import { t } from '@content/strings/index';
import { h, clear, svgIcon, iconLabel, button, overlay, focusFirstIn } from './dom';
import { createPaymentAnswer } from './coinAnswer';
import { createCoinTray } from './coinTray';
import { createKeeperPreview, type KeeperPreviewApi } from '@world/keeperPreview';
import { itemThumbnail } from '@world/itemThumbnails';
import { feel } from '@tuning/index';

export interface ShopDeps {
  items: readonly ShopItemDef[];
  ownedIds: readonly string[];
  walletMinor: Minor;
  reputationStars?: number;
  currency: CurrencyDef;
  audio: AudioPromptService;
  clock: Clock;
  tapToPlace: boolean;
  /** Optional visitor change, independent of buying anything. */
  onCountChange?: () => void;
  /**
   * Orchestrator supplies the scheduler/generator-built 'purchase' task for
   * this item (or null when the generator has nothing — flow still runs).
   */
  requestPurchaseTask: (question: PurchaseQuestion) => ValidatedTaskInstance | null;
  onPurchase: (
    item: ShopItemDef,
    result: ActivityResult,
    task: ValidatedTaskInstance | null,
  ) => void;
  onExit: () => void;
  /** What the keeper is wearing now — the try-on preview dresses over it. */
  outfit?: Partial<Record<CostumeSlot, string | null>>;
  /** How the child chose their keeper to look (N-79): the preview shows the same person. */
  look?: unknown;
  reducedMotion?: boolean;
  /** Item ids currently standing in the world (placed decorations). */
  placedItemIds?: readonly string[];
  /** Owned decoration not currently placed → "Set it out" (placement flow). */
  arrange?: boolean;
  movableIds?: readonly string[];
  onMove?: (item: ShopItemDef) => void;
  onPlaceOwned?: (item: ShopItemDef) => void;
}

export interface ShopApi {
  el: HTMLElement;
  setWallet(minor: Minor): void;
  destroy(): void;
}

export function createShopOverlay(deps: ShopDeps): ShopApi {
  const { currency } = deps;
  let walletMinor = deps.walletMinor;
  // One entry per copy. A just-paid item stays locked until this panel closes
  // so a double click cannot buy a second copy before placement opens.
  const owned = [...deps.ownedIds];
  const paid = new Set<string>();
  const unlocked = (item: ShopItemDef) => owned.includes(item.itemId)
    || (deps.reputationStars ?? 0) >= (item.unlockStars ?? 0);
  const canBuy = (item: ShopItemDef) => unlocked(item) && !paid.has(item.itemId)
    && (item.repeatable || !owned.includes(item.itemId));
  const parts = overlay({
    titleKey: deps.arrange ? 'layout.shopTitle' : 'shop.title',
    audio: deps.audio,
    onExit: deps.onExit,
    exitKey: deps.arrange ? 'layout.shopBack' : 'shop.leave',
    wide: true,
  });
  // The fitting room: character fixed on the left,
  // only the catalogue column scrolls.
  parts.root.querySelector('.la-overlay__panel')?.classList.add('la-overlay__panel--fit');

  const walletChip = h('div', 'la-price-chip');
  const renderWallet = () => {
    clear(walletChip);
    walletChip.appendChild(svgIcon('coin', 18));
    walletChip.appendChild(h('span', undefined, t('shop.wallet', { balance: currency.format(walletMinor) })));
    deps.audio.attachHoldToHear(walletChip, 'shop.wallet', { balance: currency.format(walletMinor) });
  };
  renderWallet();

  const fit = h('div', 'la-fit');
  const left = h('div', 'la-fit__left');
  const right = h('div', 'la-fit__right');
  fit.append(left, right);
  parts.body.appendChild(fit);

  // The child's keeper, there from the first frame in what they're wearing
  // now — try-ons dress over it. Absent quietly where WebGL is unavailable.
  let preview: KeeperPreviewApi | null = null;
  if (deps.arrange) left.append(iconLabel({key:'layout.hint',audio:deps.audio,tag:'p'}));
  else try {
    preview = createKeeperPreview({
      reducedMotion: deps.reducedMotion ?? false,
      sizePx: feel.preview.fitSizePx,
      look: deps.look,
    });
    left.appendChild(preview.el);
    preview.setOutfit({ ...(deps.outfit ?? {}) });
    if (deps.reducedMotion) {
      const turnRow = h('div', 'la-row');
      turnRow.appendChild(
        button({ key: 'shell.wardrobe.turnLeft', kind: 'quiet', audio: deps.audio, onPress: () => preview?.turnBy(Math.PI / 4) }),
      );
      turnRow.appendChild(
        button({ key: 'shell.wardrobe.turnRight', kind: 'quiet', audio: deps.audio, onPress: () => preview?.turnBy(-Math.PI / 4) }),
      );
      left.appendChild(turnRow);
    }
  } catch {
    left.appendChild(svgIcon('wardrobe', 64)); // no WebGL — the shop still works
  }
  const tryingLine = h('p', 'la-quiet-line');
  left.appendChild(tryingLine);
  left.appendChild(walletChip);

  // Payment lands at the TOP of the scrolling column, beside the character.
  const payArea = h('div', 'la-stack la-shop-pay');
  const list = h('div', 'la-fitlist');
  right.appendChild(payArea);
  let destroyed = false;
  const visitor = !deps.arrange && deps.onCountChange ? button({
    key: 'derive.shop', kind: 'secondary', audio: deps.audio,
    onPress: () => {
      if (!destroyed) deps.onCountChange?.();
    },
  }) : null;
  if (visitor) right.append(visitor);
  right.appendChild(list);

  let tryingItemId: string | null = null;
  function tryOn(item: ShopItemDef): void {
    if (!item.costumeSlot) return;
    tryingItemId = tryingItemId === item.itemId ? null : item.itemId;
    tryingLine.textContent = tryingItemId ? t('shop.tryOn') : '';
    preview?.setOutfit(
      tryingItemId
        ? { ...(deps.outfit ?? {}), [item.costumeSlot]: item.itemId }
        : { ...(deps.outfit ?? {}) },
    );
    renderCatalogue();
  }

  function renderCatalogue(): void {
    clear(list);
    for (const item of deps.items) {
      // A costume row IS the try-on (tap again to take it off); other rows
      // hold their actions only. Inner buttons guard against the row press,
      // the wardrobe's existing pattern.
      const row = item.costumeSlot
        ? (h('button', 'la-fitrow') as HTMLButtonElement)
        : h('div', 'la-fitrow');
      if (row instanceof HTMLButtonElement) {
        row.type = 'button';
        row.addEventListener('click', (e) => {
          if (e.target instanceof HTMLElement && e.target.closest('.la-btn')) return;
          tryOn(item);
        });
      }
      if (tryingItemId === item.itemId) row.classList.add('la-fitrow--trying');

      // The item itself, next to its name — rendered from the real model,
      // with the icon as the no-WebGL fallback.
      const thumb = h('div', 'la-fitrow__thumb');
      const url = itemThumbnail(item);
      if (url) {
        const img = document.createElement('img');
        img.src = url;
        img.alt = '';
        thumb.appendChild(img);
      } else {
        thumb.appendChild(svgIcon(item.iconId ?? 'shop', 32));
      }
      row.appendChild(thumb);

      const name = h('div', 'la-fitrow__name');
      name.appendChild(h('span', undefined, t(item.nameKey)));
      const price = h('span', 'la-price-chip');
      price.appendChild(svgIcon('coin', 16));
      price.appendChild(h('span', undefined, currency.format(item.priceMinor)));
      if (item.detailKey) {
        row.classList.add('la-fitrow--detail');
        name.appendChild(h('small', undefined, t(item.detailKey)));
      }
      name.appendChild(price);
      row.appendChild(name);
      deps.audio.attachHoldToHear(row, item.nameKey);

      const actions = h('div', 'la-fitrow__actions');
      const copies = owned.filter(id => id === item.itemId).length;
      const out = deps.placedItemIds?.filter(id => id === item.itemId).length ?? 0;
      if (copies) {
        actions.appendChild(iconLabel({ key: 'shop.owned', audio: deps.audio, className: 'la-card__done' }));
        if (copies <= out && deps.onMove && deps.movableIds?.includes(item.itemId)) {
          actions.appendChild(button({key:'shell.place.move',audio:deps.audio,onPress:() => deps.onMove?.(item)}));
        }
        // An owned decoration that is put away can be set out again from here
        // — owning a bench that exists nowhere is the failure mode.
        if (
          item.category !== 'costume' &&
          deps.onPlaceOwned &&
          copies > out
        ) {
          actions.appendChild(
            button({
              key: 'shell.place.setOut',
              kind: 'secondary',
              audio: deps.audio,
              onPress: () => deps.onPlaceOwned?.(item),
            }),
          );
        }
      }
      if (!unlocked(item)) {
        actions.appendChild(iconLabel({ key: 'shop.unlockStars', slots: { stars: item.unlockStars! }, audio: deps.audio }));
      } else if (canBuy(item)) {
        actions.appendChild(
          button({
            key: copies ? 'shop.buyAnother' : 'shop.buy',
            kind: 'secondary',
            audio: deps.audio,
            onPress: () => startPurchase(item),
          }),
        );
      }
      row.appendChild(actions);
      list.appendChild(row);
    }
  }

  function startPurchase(item: ShopItemDef): void {
    if (destroyed || !canBuy(item)) return; // already sold — never twice
    clear(payArea);
    // The payment sits at the top of the scrolling column — bring it into view.
    right.scrollTop = 0;
    // A payment already being put together has its own change step. Do
    // not allow the visitor's exercise to interrupt that transaction.
    if (visitor) visitor.disabled = item.priceMinor <= walletMinor;
    if (item.priceMinor > walletMinor) {
      // Calm fact, no shame, no urging (style guide §3).
      payArea.appendChild(
        iconLabel({
          key: 'shop.notEnough',
          slots: { price: currency.format(item.priceMinor), balance: currency.format(walletMinor) },
          audio: deps.audio,
          tag: 'p',
        }),
      );
      return;
    }
    const priceMinor = item.priceMinor;
    const question: PurchaseQuestion = { kind: 'shop', priceMinor };
    const task = deps.requestPurchaseTask(question);

    payArea.appendChild(
      iconLabel({
        key: purchasePrompts.shop,
        slots: { price: currency.format(priceMinor) },
        audio: deps.audio,
        tag: 'p',
      }),
    );

    const paidLine = h('p', 'la-quiet-line');
    const payTray = createCoinTray({
      mode: 'build',
      denominationsMinor: currency.denominationsMinor,
      format: (m) => currency.format(m),
      audio: deps.audio,
      tapToPlace: deps.tapToPlace,
      nowMs: () => deps.clock.monotonicMs(),
      onChange: (state) => {
        paidLine.textContent = t('shop.pay.paid', { paid: currency.format(state.totalMinor) });
        commitBtn.disabled = false;
      },
    });
    const answer = createPaymentAnswer(question, currency, payTray, deps.audio, deps.clock);
    payArea.append(answer.el, payTray.el);
    payArea.appendChild(paidLine);

    const commitBtn = button({
      key: 'shop.pay.commit',
      kind: 'primary',
      audio: deps.audio,
      onPress: () => {
        const paid = payTray.state().totalMinor;
        if (paid < priceMinor || paid > walletMinor) { answer.check(paid); return; }
        if (paid === priceMinor) {
          finish(item, task, answer.result(task));
        } else {
          mountChangeStep(item, paid);
        }
      },
    });
    commitBtn.disabled = true;
    payArea.appendChild(commitBtn);
    // Step swap: keep keyboard focus on a sensible control in the new step.
    focusFirstIn(payArea);
  }

  function mountChangeStep(item: ShopItemDef, paidMinor: Minor): void {
    clear(payArea);
    const question: PurchaseQuestion = { kind: 'change', priceMinor: item.priceMinor, paidMinor };
    const task = deps.requestPurchaseTask(question);

    payArea.appendChild(
      iconLabel({
        key: purchasePrompts.change,
        slots: { paid: currency.format(paidMinor), price: currency.format(item.priceMinor) },
        audio: deps.audio,
        tag: 'p',
      }),
    );

    const changeTray = createCoinTray({
      mode: 'build',
      denominationsMinor: currency.denominationsMinor,
      format: (m) => currency.format(m),
      audio: deps.audio,
      tapToPlace: deps.tapToPlace,
      nowMs: () => deps.clock.monotonicMs(),
      onChange: (state) => {
        takeBtn.disabled = state.totalMinor === 0;
      },
    });
    const answer = createPaymentAnswer(question, currency, changeTray, deps.audio, deps.clock);
    payArea.append(answer.el, changeTray.el);

    const takeBtn = button({
      key: 'shop.change.commit',
      kind: 'primary',
      audio: deps.audio,
      onPress: () => {
        if (answer.check(changeTray.state().totalMinor)) finish(item, task, answer.result(task));
      },
    });
    takeBtn.disabled = true;
    payArea.appendChild(takeBtn);
    // Step swap: keep keyboard focus on a sensible control in the new step.
    focusFirstIn(payArea);
  }

  function finish(item: ShopItemDef, task: ValidatedTaskInstance | null, result: ActivityResult): void {
    if (destroyed || !canBuy(item)) return;
    paid.add(item.itemId);
    owned.push(item.itemId);
    clear(payArea);
    renderCatalogue();
    if (!focusFirstIn(list)) focusFirstIn(parts.root);
    deps.onPurchase(item, result, task);
  }

  renderCatalogue();

  return {
    el: parts.root,
    setWallet(minor) {
      walletMinor = minor;
      if (visitor && !payArea.querySelector('form')) visitor.disabled = false;
      renderWallet();
    },
    destroy() {
      destroyed = true;
      preview?.destroy();
      parts.root.remove();
    },
  };
}
