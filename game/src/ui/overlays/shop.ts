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
  ) => void | Promise<boolean>;
  onExit: () => void;
  /** What the keeper is wearing now — the try-on preview dresses over it. */
  onEquip?: (item: ShopItemDef) => boolean;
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
  let settling = false;
  const paid = new Set<string>();
  const unlocked = (item: ShopItemDef) => owned.includes(item.itemId)
    || (deps.reputationStars ?? 0) >= (item.unlockStars ?? 0);
  const canBuy = (item: ShopItemDef) => !settling && unlocked(item) && !paid.has(item.itemId)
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
  const column = h('div', 'la-shop-column');
  column.append(right);
  fit.append(left, column);
  right.addEventListener('focusin', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement) || !target.matches(':focus-visible')) return;
    const bounds = right.getBoundingClientRect();
    const box = target.getBoundingClientRect();
    if (box.top < bounds.top + 5 || box.bottom > bounds.bottom - 5) {
      target.scrollIntoView?.({ block: 'nearest' });
    }
  });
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
  const worn = { ...deps.outfit };
  const trying = new Map<CostumeSlot, ShopItemDef>();
  const status = h('div', 'la-shop-mirror');
  const tryingLine = h('p', 'la-quiet-line');
  tryingLine.setAttribute('role', 'status');
  const reset = button({
    key: 'shop.resetPreview', kind: 'secondary', audio: deps.audio,
    onPress: () => {
      trying.clear();
      refreshMirror();
      renderCatalogue();
      if (sections.isConnected) sections.focus();
      else focusFirstIn(list);
    },
  });
  status.append(walletChip, tryingLine, reset);
  left.appendChild(status);

  function refreshMirror(): void {
    const outfit = { ...worn };
    for (const [slot, item] of trying) outfit[slot] = item.itemId;
    preview?.setOutfit(outfit);
    reset.hidden = reset.disabled = !trying.size;
    tryingLine.hidden = !!deps.arrange;
    tryingLine.textContent = trying.size
      ? t('shop.previewLabel') + ' · ' + [...trying.values()].map(i => t(i.nameKey)).join(', ')
      : t('shop.tryHint');
  }
  refreshMirror();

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

  const racks = [
    ['hat', 'shell.wardrobe.slot.hat'],
    ['outfit', 'shell.wardrobe.slot.outfit'],
    ['boots', 'shell.wardrobe.slot.boots'],
    ['neck', 'shell.wardrobe.slot.neck'],
    ['decoration', 'shop.decorations'],
    ['activity', 'shop.activities'],
  ] as const;
  const groups = racks.map(([id, key]) => ({
    id, key, items: deps.items.filter(item => (item.costumeSlot ?? item.category) === id),
  })).filter(group => group.items.length);
  const sections = h('select', 'la-shop-sections');
  sections.setAttribute('aria-label', t('shop.sections'));
  sections.add(new Option(t('shop.sections'), ''));
  for (const group of groups) sections.add(new Option(t(group.key), group.id));
  if (groups.length > 1) column.prepend(sections);
  sections.addEventListener('change', () => {
    const heading = list.querySelector<HTMLElement>(`[data-section="${sections.value}"]`);
    if (!heading) return;
    heading.focus({preventScroll:true});
    right.scrollTop += heading.getBoundingClientRect().top - right.getBoundingClientRect().top - 6;
    sections.value = '';
  });

  function updateItem(item: ShopItemDef): void {
    refreshMirror();
    renderCatalogue();
    const changed = findRow(item);
    if (changed) {
      (changed.querySelector('button') ?? changed).focus({preventScroll:true});
      changed.scrollIntoView?.({block:'nearest'});
    }
  }

  function tryOn(item: ShopItemDef): void {
    const slot = item.costumeSlot;
    if (!slot || destroyed) return;
    if (trying.get(slot) === item || worn[slot] === item.itemId) trying.delete(slot);
    else trying.set(slot, item);
    updateItem(item);
  }

  function findRow(item: ShopItemDef): HTMLElement | undefined {
    return Array.from(list.querySelectorAll<HTMLElement>('.la-fitrow'))
      .find(row => row.dataset.item === item.itemId);
  }

  function renderCatalogue(): void {
    const scroll = right.scrollTop;
    clear(list);
    for (const group of groups) {
      const title = h('h3', 'la-shop-heading', t(group.key));
      title.dataset.section = group.id;
      title.tabIndex = -1;
      list.append(title);
      for (const item of group.items) renderItem(item);
    }
    right.scrollTop = scroll;
  }

  function renderItem(item: ShopItemDef): void {
    const row = h('div', 'la-fitrow');
    row.dataset.item = item.itemId;
    const slot = item.costumeSlot;
    const selected = slot && trying.get(slot) === item;
    const wearing = slot && worn[slot] === item.itemId;
    if (slot) {
      row.tabIndex = -1;
      row.classList.add('la-shop-clothing');
      row.addEventListener('click', e => {
        if (e.target instanceof Element && !e.target.closest('button')) tryOn(item);
      });
    }
    if (selected) row.classList.add('la-fitrow--trying');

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
    if (!slot || !owned.includes(item.itemId)) name.appendChild(price);
    row.appendChild(name);
    deps.audio.attachHoldToHear(row, item.nameKey);

    const actions = h('div', 'la-fitrow__actions');
    const copies = owned.filter(id => id === item.itemId).length;
    const out = deps.placedItemIds?.filter(id => id === item.itemId).length ?? 0;
    if (slot && !wearing) {
      const tryButton = button({
        key: selected ? 'shop.undoTry' : 'shop.tryOnAction',
        kind: 'quiet', audio: deps.audio, className: 'la-shop-try',
        onPress: () => tryOn(item),
      });
      tryButton.setAttribute('aria-label', tryButton.textContent + ' · ' + t(item.nameKey));
      actions.append(tryButton);
    }
    if (slot && copies) {
      name.append(iconLabel({key: wearing ? 'shell.wardrobe.wearing' : 'shop.owned',
        audio: deps.audio, className: 'la-card__done'}));
      if (deps.onEquip && (!wearing || trying.has(slot))) {
        const wear = button({
          key: 'shell.wardrobe.equip', kind: 'primary', audio: deps.audio,
          onPress: () => {
            if (destroyed || !owned.includes(item.itemId) || !deps.onEquip?.(item)) return;
            worn[slot] = item.itemId;
            trying.delete(slot);
            updateItem(item);
          },
        });
        wear.setAttribute('aria-label', t('shell.wardrobe.equip') + ' · ' + t(item.nameKey));
        actions.append(wear);
      }
    } else if (copies) {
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
      const buy = button({
        key: copies ? 'shop.buyAnother' : 'shop.buy',
        className: 'la-shop-buy',
        kind: 'secondary',
        audio: deps.audio,
        onPress: () => startPurchase(item),
      });
      buy.setAttribute('aria-label', buy.textContent + ' · ' + t(item.nameKey));
      actions.append(buy);
    }
    row.appendChild(actions);
    list.appendChild(row);
  }

  function startPurchase(item: ShopItemDef): void {
    if (destroyed || !canBuy(item)) return; // already sold — never twice
    clear(payArea);
    // The payment sits at the top of the scrolling column — bring it into view.
    right.scrollTop = 0;
    payArea.appendChild(h('strong', undefined, t(item.nameKey)));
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
        let settling = false;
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
    settling = true;
    clear(payArea);
    payArea.setAttribute('role', 'status');
    payArea.textContent = t('shop.saving');
    renderCatalogue();
    const balanceBefore = walletMinor;
    const complete = (confirmed: boolean) => {
      settling = false;
      if (destroyed) return;
      clear(payArea);
      if (visitor && (!confirmed || walletMinor !== balanceBefore)) visitor.disabled = false;
      if (!confirmed) {
        payArea.textContent = t('shop.notSaved');
        renderCatalogue();
        focusFirstIn(list);
        return;
      }
      paid.add(item.itemId);
      owned.push(item.itemId);
      renderCatalogue();
      const bought = findRow(item);
      if (item.costumeSlot && bought) {
        bought.scrollIntoView?.({block:'nearest'});
        bought.querySelector('button')?.focus({preventScroll:true});
      } else if (!focusFirstIn(list)) focusFirstIn(parts.root);
    };
    const receipt = deps.onPurchase(item, result, task);
    if (receipt) void receipt.then(complete, () => complete(false));
    else complete(true);
  }

  renderCatalogue();

  return {
    el: parts.root,
    setWallet(minor) {
      walletMinor = minor;
      if (visitor && !settling && !payArea.querySelector('form')) visitor.disabled = false;
      renderWallet();
    },
    destroy() {
      destroyed = true;
      preview?.destroy();
      parts.root.remove();
    },
  };
}
