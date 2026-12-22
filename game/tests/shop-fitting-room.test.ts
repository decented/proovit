/**
 * The fitting room: the shop keeps the child's
 * character fixed on the left while the catalogue scrolls on the right;
 * every listing carries a picture (3D thumbnail, or the icon fallback when
 * WebGL is absent — as it is here in jsdom); tapping a costume row IS the
 * try-on; the payment flow lands at the top of the scrolling pane, beside
 * the character. The wardrobe shares the layout.
 *
 * @vitest-environment jsdom
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShopItemDef } from '@core/types';
import type { AudioPromptService } from '@core/ports';
import { createShopOverlay, type ShopApi } from '@ui/overlays/shop';
import { createWardrobe } from '@app/shell/wardrobe';
import { getShopItem } from '@content/shop';
import { currencies, gbp } from '@content/currencies';

function fakeAudio(): AudioPromptService {
  return {
    speak: () => Promise.resolve(),
    speakText: () => Promise.resolve(),
    cancel: () => undefined,
    attachHoldToHear: () => undefined,
  } as unknown as AudioPromptService;
}

const strawHat: ShopItemDef = {
  itemId: 'costume-straw-hat',
  category: 'costume',
  nameKey: 'shop.item.costume-straw-hat',
  iconId: 'wardrobe',
  priceMinor: 300,
  costumeSlot: 'hat',
} as unknown as ShopItemDef;

const bench: ShopItemDef = {
  itemId: 'dec-bench',
  category: 'decoration',
  nameKey: 'shop.item.dec-bench',
  iconId: 'sparkle',
  priceMinor: 500,
} as unknown as ShopItemDef;

function mountShop(over: Partial<Parameters<typeof createShopOverlay>[0]> = {}): ShopApi {
  const api = createShopOverlay({
    items: [strawHat, bench],
    ownedIds: [],
    walletMinor: 1000,
    currency: gbp,
    audio: fakeAudio(),
    clock: { nowUtcMs: () => 0, monotonicMs: () => 0 } as Parameters<typeof createShopOverlay>[0]['clock'],
    tapToPlace: false,
    requestPurchaseTask: () => null,
    onPurchase: () => undefined,
    onExit: () => undefined,
    reducedMotion: true,
    ...over,
  });
  document.body.appendChild(api.el);
  return api;
}

beforeEach(() => {
  document.body.replaceChildren();
});

describe('the shop fitting room', () => {
  it('offers a scheduled visitor turn independently of purchases and keeps it out of arrangement', () => {
    const onCountChange = vi.fn();
    const onPurchase = vi.fn();
    const requestPurchaseTask = vi.fn();
    const action = (api: ShopApi) => [...api.el.querySelectorAll('button')].find(
      button => button.textContent?.includes('Count up the change'));
    const shop = mountShop({ onCountChange, onPurchase, requestPurchaseTask, walletMinor: 0 });
    action(shop)!.click();
    expect(onCountChange).toHaveBeenCalledOnce();
    expect(onPurchase).not.toHaveBeenCalled();
    expect(requestPurchaseTask).not.toHaveBeenCalled();
    expect(action(mountShop({ onCountChange, arrange: true }))).toBeUndefined();
    expect(action(mountShop())).toBeUndefined();
  });

  it('splits into a fixed left pane and a scrolling right pane', () => {
    const shop = mountShop();
    const fit = shop.el.querySelector('.la-fit');
    expect(fit).not.toBeNull();
    expect(fit!.querySelector('.la-fit__left')).not.toBeNull();
    expect(fit!.querySelector('.la-fit__right')).not.toBeNull();
    expect(shop.el.querySelector('.la-overlay__panel--fit')).not.toBeNull();
  });

  it('lists items as rows, each with a picture (icon fallback here)', () => {
    const shop = mountShop();
    const rows = shop.el.querySelectorAll('.la-fitrow');
    expect(rows.length).toBe(2);
    for (const row of rows) {
      expect(row.querySelector('.la-fitrow__thumb')).not.toBeNull();
      // jsdom has no WebGL: the thumb holds the item's icon, never nothing.
      expect(row.querySelector('.la-fitrow__thumb svg, .la-fitrow__thumb img')).not.toBeNull();
    }
  });

  it('tapping a costume row toggles trying it on', () => {
    const shop = mountShop();
    // The list re-renders on every try-on (the wardrobe's own pattern), so
    // re-query the row after each tap.
    const strawRow = () =>
      [...shop.el.querySelectorAll<HTMLElement>('.la-fitrow')].find((r) =>
        r.textContent?.includes('Straw'),
      )!;
    strawRow().click();
    expect(strawRow().className).toContain('la-fitrow--trying');
    strawRow().click();
    expect(strawRow().className).not.toContain('la-fitrow--trying');
  });

  it('a decoration row is not a try-on', () => {
    const shop = mountShop();
    const row = [...shop.el.querySelectorAll<HTMLElement>('.la-fitrow')].find((r) =>
      r.textContent?.includes('dec-bench') || r.textContent?.includes('bench'),
    )!;
    row.click();
    expect(row.className).not.toContain('la-fitrow--trying');
  });

  it('starting a purchase puts the payment flow at the top of the right pane', async () => {
    const shop = mountShop();
    const buy = [...shop.el.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Buy') || b.textContent?.includes('shop.buy'),
    )!;
    buy.click();
    await Promise.resolve();
    await Promise.resolve();
    const right = shop.el.querySelector('.la-fit__right')!;
    const pay = shop.el.querySelector('.la-shop-pay')!;
    expect(pay).not.toBeNull();
    expect(right.firstElementChild).toBe(pay);
  });

  it('the wallet lives in the left pane, beside the character', () => {
    const shop = mountShop();
    expect(shop.el.querySelector('.la-fit__left .la-price-chip')).not.toBeNull();
  });
});

describe('purchase evidence', () => {
  function start(shop: ShopApi) {
    const buy = shop.el.querySelector<HTMLButtonElement>('.la-shop-buy')!;
    buy.click();
    return shop.el.querySelector<HTMLElement>('.la-shop-pay')!;
  }
  function enter(pay: HTMLElement, amount: string) {
    const form = pay.querySelector('form')!;
    form.querySelector('input')!.value = amount;
    form.requestSubmit();
  }
  function choose(pay: HTMLElement, value: string) {
    [...pay.querySelectorAll<HTMLButtonElement>('.la-cointray__bank button')]
      .find(b => b.textContent === value)!.click();
  }
  function handOver(pay: HTMLElement) {
    pay.querySelector<HTMLButtonElement>('button.la-btn--primary')!.click();
  }

  it.each([false, true])('waits for settlement before offering wear, success %s', async confirmed => {
    let finish!: (saved: boolean) => void;
    const receipt = new Promise<boolean>(resolve => { finish = resolve; });
    const shop = mountShop({ onPurchase: () => receipt, onEquip: () => true });
    const pay = start(shop);
    enter(pay, '3.00');
    handOver(pay);
    expect(shop.el.querySelector('.la-shop-buy')).toBeNull();
    expect(shop.el.querySelector('button[aria-label^="Wear this"]')).toBeNull();
    finish(confirmed);
    await receipt;
    expect(!!shop.el.querySelector('button[aria-label^="Wear this"]')).toBe(confirmed);
    expect(shop.el.querySelectorAll('.la-shop-buy')).toHaveLength(confirmed ? 1 : 2);
    shop.destroy();
  });

  it.each([[3, false, false], [4, false, true], [2, true, true]] as const)(
    'sweeping robot at %i stars, owned %s, available %s', (reputationStars, owned, open) => {
      const item = getShopItem('dec-sweeper')!;
      const shop = mountShop({ items: [item], ownedIds: owned ? [item.itemId] : [], reputationStars });
      expect(shop.el.textContent?.includes('Unlocks at 4 farm stars')).toBe(!open);
      expect(item.priceMinor).toBe(300);
      expect(item.visitorAppeal).toBe(0);
      const buy = shop.el.querySelector<HTMLButtonElement>('.la-fitrow__actions button');
      expect(!!buy).toBe(open);
      if (open) {
        expect(buy!.textContent).toContain(owned ? 'Buy another' : 'Buy it');
        expect(start(shop).textContent).toContain(gbp.format(item.priceMinor));
      }
    });

  it('sells a second bin once per checkout and offers the spare for placement', () => {
    const item = getShopItem('dec-bin')!;
    const onPurchase = vi.fn(), onPlaceOwned = vi.fn();
    const shop = mountShop({ items: [item], ownedIds: ['dec-bin'], placedItemIds: ['dec-bin'], onPurchase, onPlaceOwned });
    expect(item.visitorAppeal).toBe(0);
    expect(shop.el.textContent).toContain('Buy another');
    const pay = start(shop);
    enter(pay, gbp.format(item.priceMinor).replace('£', ''));
    const commit = pay.querySelector<HTMLButtonElement>('button.la-btn--primary')!;
    commit.click();
    commit.click();
    expect(onPurchase).toHaveBeenCalledOnce();
    expect(shop.el.textContent).not.toContain('Buy another');
    shop.el.querySelector<HTMLButtonElement>('.la-fitrow__actions button')!.click();
    expect(onPlaceOwned).toHaveBeenCalledWith(item);
  });

  it.each(currencies)('takes the displayed $code amount and leaves the decision to hand it over to the keeper', currency => {
    const onPurchase = vi.fn();
    const pay = start(mountShop({ currency, onPurchase }));
    expect(pay.textContent).toContain(currency.format(300));
    enter(pay, currency.decimalDisplay ? '3.00' : '300');
    expect(pay.querySelector('form')?.dataset.result).toBe('correct');
    expect(onPurchase).not.toHaveBeenCalled();
    handOver(pay);
    expect(onPurchase).toHaveBeenCalledOnce();
    expect(onPurchase.mock.calls[0]![0]).toBe(strawHat);
    // The game chose the coins when the child typed the displayed price.
    expect(onPurchase.mock.calls[0]![1]).toMatchObject({
      firstResponse: 300, finalResponse: 300, workedSolutionShown: true,
      independentlyCorrect: false, usedManipulative: false,
    });
  });

  it('keeps real payments separate from visitor change and ignores stale checkout taps', () => {
    const onPurchase = vi.fn();
    const onCountChange = vi.fn();
    const shop = mountShop({ onPurchase, onCountChange });
    const visitor = [...shop.el.querySelectorAll('button')].find(b => b.textContent?.includes('Count up the change'))!;
    const pay = start(shop);
    visitor.click();
    expect(onCountChange).not.toHaveBeenCalled();
    enter(pay, '3.00');
    const payButton = pay.querySelector<HTMLButtonElement>('button.la-btn--primary')!;
    payButton.click();
    payButton.click();
    expect(onPurchase).toHaveBeenCalledOnce();
    visitor.click();
    expect(onCountChange).not.toHaveBeenCalled();
    shop.setWallet(700);
    visitor.click();
    expect(onCountChange).toHaveBeenCalledOnce();
    shop.destroy();
    visitor.click();
    payButton.click();
    expect(onCountChange).toHaveBeenCalledOnce();
    expect(onPurchase).toHaveBeenCalledOnce();
  });

  it('keeps an underpayment as the first try when the keeper then makes the amount with coins', () => {
    const onPurchase = vi.fn();
    const pay = start(mountShop({ currency: gbp, onPurchase }));
    choose(pay, '£2.00');
    handOver(pay);
    expect(onPurchase).not.toHaveBeenCalled();
    choose(pay, '£1.00');
    handOver(pay);
    expect(onPurchase.mock.calls[0]![1]).toMatchObject({
      firstResponse: 200, finalResponse: 300, selfCorrected: true,
      independentlyCorrect: false, usedManipulative: true, hints: [],
    });
  });

  it.each(currencies)('keeps the first $code change amount and the coin clue after two misses', currency => {
    const onPurchase = vi.fn();
    const pay = start(mountShop({ currency, onPurchase }));
    choose(pay, currency.format(1000));
    handOver(pay);
    enter(pay, currency.decimalDisplay ? '6.99' : '699');
    enter(pay, currency.decimalDisplay ? '7.01' : '701');
    expect(onPurchase).not.toHaveBeenCalled();
    enter(pay, currency.decimalDisplay ? '7.00' : '700');
    handOver(pay);
    expect(onPurchase).toHaveBeenCalledOnce();
    expect(onPurchase.mock.calls[0]![1]).toMatchObject({
      firstResponse: 699, finalResponse: 700, selfCorrected: true,
      independentlyCorrect: false, assistLevel: 5, workedSolutionShown: false,
      hints: [{ stage: 5, requested: false, kind: 'coin-decomposition' }],
    });
  });

  it('records the change in pence and keeps its attempts separate from the earlier payment', () => {
    const onPurchase = vi.fn();
    const requestPurchaseTask = vi.fn(() => null);
    const pay = start(mountShop({ currency: gbp, onPurchase, requestPurchaseTask }));
    enter(pay, '1.50');
    enter(pay, '1.50');
    choose(pay, '£5.00');
    handOver(pay);
    expect(pay.textContent).toContain('It costs £3.00. You paid £5.00.');
    expect(requestPurchaseTask).toHaveBeenLastCalledWith({ kind: 'change', priceMinor: 300, paidMinor: 500 });
    enter(pay, '2.00');
    handOver(pay);
    expect(onPurchase).toHaveBeenCalledOnce();
    expect(onPurchase.mock.calls[0]![1]).toMatchObject({
      firstResponse: 200, finalResponse: 200, selfCorrected: false,
      independentlyCorrect: true, usedManipulative: false, hints: [],
    });
  });

  it('retains the original answer when the keeper edits the coins before taking change', () => {
    const onPurchase = vi.fn();
    const pay = start(mountShop({ onPurchase }));
    choose(pay, '£5.00');
    handOver(pay);
    enter(pay, '2.00');
    choose(pay, '£1.00');
    handOver(pay);
    expect(onPurchase).not.toHaveBeenCalled();
    pay.querySelector<HTMLButtonElement>('.la-cointray__tray button:last-child')!.click();
    handOver(pay);
    expect(onPurchase.mock.calls[0]![1]).toMatchObject({
      firstResponse: 200, finalResponse: 200, selfCorrected: true, independentlyCorrect: false,
    });
  });
});

describe('the wardrobe in the fitting room', () => {
  it('shares the layout and still equips', () => {
    const onEquip = vi.fn();
    const api = createWardrobe({
      costumes: [strawHat],
      ownedIds: ['costume-straw-hat'],
      outfit: {},
      audio: fakeAudio(),
      reducedMotion: true,
      formatMoney: (m) => `£${(m / 100).toFixed(2)}`,
      onEquip,
      onBack: () => undefined,
    });
    document.body.appendChild(api.el);
    expect(api.el.querySelector('.la-fit')).not.toBeNull();
    expect(api.el.querySelector('.la-fitrow__thumb')).not.toBeNull();
    // Trying and keeping clothes are separate actions.
    const equip = [...api.el.querySelectorAll<HTMLButtonElement>('button.la-btn')].find((b) =>
      b.textContent?.includes('Wear this'),
    )!;
    equip.click();
    expect(onEquip).toHaveBeenCalledWith('hat', 'costume-straw-hat');
    api.destroy();
  });
});
