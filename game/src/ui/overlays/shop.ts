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
import type { CostumeSlot } from '@core/types';
import { t } from '@content/strings/index';
import { h, clear, svgIcon, iconLabel, button, overlay, focusFirstIn } from './dom';
import { createCoinAnswer } from './coinAnswer';
import { createCoinTray, decomposeMinor, type CoinTrayState } from './coinTray';
import { createKeeperPreview, type KeeperPreviewApi } from '@world/keeperPreview';
import { itemThumbnail } from '@world/itemThumbnails';
import { feel } from '@tuning/index';

export interface ShopDeps {
  items: readonly ShopItemDef[];
  ownedIds: readonly string[];
  walletMinor: Minor;
  currency: CurrencyDef;
  audio: AudioPromptService;
  clock: Clock;
  tapToPlace: boolean;
  /**
   * Orchestrator supplies the scheduler/generator-built 'purchase' task for
   * this item (or null when the generator has nothing — flow still runs).
   */
  requestPurchaseTask: (item: ShopItemDef) => Promise<ValidatedTaskInstance | null>;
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
  // Live ownership view: seeded from the save, updated the moment a purchase
  // flow completes so the catalogue can never offer the same item twice.
  const ownedIds = new Set(deps.ownedIds);
  const parts = overlay({
    titleKey: deps.arrange ? 'layout.title' : 'shop.title',
    audio: deps.audio,
    onExit: deps.onExit,
    exitKey: deps.arrange ? 'pause.resume' : 'shop.leave',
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
  right.append(payArea, list);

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
      name.appendChild(price);
      row.appendChild(name);
      deps.audio.attachHoldToHear(row, item.nameKey);

      const actions = h('div', 'la-fitrow__actions');
      if (ownedIds.has(item.itemId)) {
        actions.appendChild(iconLabel({ key: 'shop.owned', audio: deps.audio, className: 'la-card__done' }));
        if (deps.arrange && deps.movableIds?.includes(item.itemId)) {
          actions.appendChild(button({key:'shell.place.move',audio:deps.audio,onPress:() => deps.onMove?.(item)}));
        }
        // An owned decoration that is put away can be set out again from here
        // — owning a bench that exists nowhere is the failure mode.
        if (
          item.category !== 'costume' &&
          deps.onPlaceOwned &&
          !(deps.placedItemIds ?? []).includes(item.itemId)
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
      } else {
        actions.appendChild(
          button({
            key: 'shop.buy',
            kind: 'secondary',
            audio: deps.audio,
            onPress: () => void startPurchase(item),
          }),
        );
      }
      row.appendChild(actions);
      list.appendChild(row);
    }
  }

  async function startPurchase(item: ShopItemDef): Promise<void> {
    if (ownedIds.has(item.itemId)) return; // already sold — never twice
    clear(payArea);
    // The payment sits at the top of the scrolling column — bring it into view.
    right.scrollTop = 0;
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
    const task = await deps.requestPurchaseTask(item);
    mountPaymentFlow(item, task);
  }

  let firstMiss: number | null = null;
  let assisted = false;
  const directModes = new Set<'keyboard' | 'tapToPlace'>();
  const noteDirect = (via: 'keyboard' | 'tapToPlace') => { directModes.add(via); };
  function recordWrong(amount: number, attempts: number): void {
    firstMiss ??= amount;
    assisted ||= attempts >= 2;
  }

  function mountPaymentFlow(item: ShopItemDef, task: ValidatedTaskInstance | null): void {
    clear(payArea);
    const renderReadyAt = deps.clock.monotonicMs();
    directModes.clear();
    firstMiss = null;
    assisted = false;
    const priceMinor = item.priceMinor;
    let payState: CoinTrayState | null = null;

    payArea.appendChild(
      iconLabel({
        key: 'shop.pay.prompt',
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
        payState = state;
        paidLine.textContent = t('shop.pay.paid', { paid: currency.format(state.totalMinor) });
        commitBtn.disabled = false;
      },
    });
    const answer = createCoinAnswer(priceMinor, currency, payTray, deps.audio, { onWrong: recordWrong, onDirect: noteDirect });
    payArea.append(answer.el, payTray.el);
    payArea.appendChild(paidLine);

    const commitBtn = button({
      key: 'shop.pay.commit',
      kind: 'primary',
      audio: deps.audio,
      onPress: () => {
        const paid = payState?.totalMinor ?? 0;
        if (paid < priceMinor || paid > walletMinor) { answer.check(paid); return; }
        if (paid === priceMinor) {
          finish(item, task, {
            renderReadyAt,
            paidMinor: paid,
            changeDueMinor: 0,
            changeTakenMinor: 0,
            pay: payState,
            change: null,
          });
        } else {
          mountChangeStep(item, task, renderReadyAt, paid, payState);
        }
      },
    });
    commitBtn.disabled = true;
    payArea.appendChild(commitBtn);
    // Step swap: keep keyboard focus on a sensible control in the new step.
    focusFirstIn(payArea);
  }

  function mountChangeStep(
    item: ShopItemDef,
    task: ValidatedTaskInstance | null,
    renderReadyAt: number,
    paidMinor: Minor,
    pay: CoinTrayState | null,
  ): void {
    clear(payArea);
    const changeDue = paidMinor - item.priceMinor;
    let changeState: CoinTrayState | null = null;

    payArea.appendChild(
      iconLabel({
        key: 'shop.change.prompt',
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
        changeState = state;
        takeBtn.disabled = state.totalMinor === 0;
      },
    });
    const answer = createCoinAnswer(changeDue, currency, changeTray, deps.audio, { onWrong: recordWrong, onDirect: noteDirect });
    payArea.append(answer.el, changeTray.el);

    const takeBtn = button({
      key: 'shop.change.commit',
      kind: 'primary',
      audio: deps.audio,
      onPress: () => {
        const taken = changeState?.totalMinor ?? 0;
        const outcome: FlowOutcome = {
          renderReadyAt,
          paidMinor,
          changeDueMinor: changeDue,
          changeTakenMinor: taken,
          pay,
          change: changeState,
        };
        if (answer.check(taken)) finish(item, task, outcome);
      },
    });
    takeBtn.disabled = true;
    payArea.appendChild(takeBtn);
    // Step swap: keep keyboard focus on a sensible control in the new step.
    focusFirstIn(payArea);
  }

  interface FlowOutcome {
    renderReadyAt: number;
    paidMinor: Minor;
    changeDueMinor: Minor;
    changeTakenMinor: Minor;
    pay: CoinTrayState | null;
    change: CoinTrayState | null;
  }

  function finish(item: ShopItemDef, task: ValidatedTaskInstance | null, o: FlowOutcome): void {
    const submittedAt = deps.clock.monotonicMs();
    const firstActionAt = o.pay?.firstActionAtMs ?? null;
    const correct = o.changeTakenMinor === o.changeDueMinor;
    const undoCount = (o.pay?.undoCount ?? 0) + (o.change?.undoCount ?? 0);
    const dragCancellations = (o.pay?.dragCancellations ?? 0) + (o.change?.dragCancellations ?? 0);
    const modes = new Set([...(o.pay?.inputModesUsed ?? []), ...(o.change?.inputModesUsed ?? [])]);
    const result: ActivityResult = {
      taskInstanceId: task?.instanceId ?? `purchase:${item.itemId}`,
      minigameId: 'purchase',
      firstResponse: firstMiss ?? `${o.paidMinor}|${o.changeTakenMinor}`,
      finalResponse: `${o.paidMinor}|${o.changeTakenMinor}`,
      mathematicallyCorrect: correct,
      selfCorrected: firstMiss !== null && correct,
      independentlyCorrect: correct && !assisted,
      assistLevel: assisted ? 5 : 0,
      hints: assisted ? [{ stage: 5, atMs: submittedAt, requested: false, kind: 'coin-decomposition' }] : [],
      errorCodes: firstMiss === null && correct ? [] : ['TOTAL_MISMATCH'],
      misconceptionCode: null, // classified downstream by the feedback subsystem
      repaired: firstMiss !== null && correct,
      workedSolutionShown: false,
      randomSearch: false,
      representationRevealCount: 0,
      latency: {
        decisionMs: firstActionAt === null ? 0 : Math.max(0, firstActionAt - o.renderReadyAt),
        executionMs: firstActionAt === null ? 0 : Math.max(0, submittedAt - firstActionAt),
        excludedMs: 0,
        interactionDemand: 'drag',
        renderReadyAt: o.renderReadyAt,
        firstActionAt,
        submittedAt,
        interrupted: false,
        backgroundMs: 0,
      },
      misdropCount: 0,
      undoCount,
      instructionReplays: 0,
      dragCancellations,
      nearMissCount: 0,
      inputModesUsed: [...new Set([...modes, ...directModes])] as ActivityResult['inputModesUsed'],
      strategyObservations: directModes.size ? ['direct-answer'] : [],
      usedManipulative: modes.size > 0,
      stateSnapshots: [
        {
          paidMinor: o.paidMinor,
          changeDueMinor: o.changeDueMinor,
          changeTakenMinor: o.changeTakenMinor,
          payCoins: o.pay?.placedMinor ?? [],
          changeCoins: o.change?.placedMinor ?? [],
        },
      ],
      completionState: 'completed',
    };
    // Sold: record ownership and re-render the catalogue immediately so the
    // just-bought item shows Owned instead of a live Buy button — the same
    // item can never be sold twice, whatever the orchestrator does next.
    ownedIds.add(item.itemId);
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
      renderWallet();
    },
    destroy() {
      preview?.destroy();
      parts.root.remove();
    },
  };
}
