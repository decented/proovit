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
import type { CurrencyDef, ShopItemDef } from '@core/types';
import type { AudioPromptService } from '@core/ports';
import { createShopOverlay, type ShopApi } from '@ui/overlays/shop';
import { createWardrobe } from '@app/shell/wardrobe';

function fakeAudio(): AudioPromptService {
  return {
    speak: () => Promise.resolve(),
    speakText: () => Promise.resolve(),
    cancel: () => undefined,
    attachHoldToHear: () => undefined,
  } as unknown as AudioPromptService;
}

const currency: CurrencyDef = {
  currencyId: 'gbp',
  denominationsMinor: [1, 2, 5, 10, 20, 50, 100, 200],
  format: (m: number) => `£${(m / 100).toFixed(2)}`,
} as unknown as CurrencyDef;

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
    currency,
    audio: fakeAudio(),
    clock: { nowUtcMs: () => 0, monotonicMs: () => 0 } as Parameters<typeof createShopOverlay>[0]['clock'],
    tapToPlace: false,
    requestPurchaseTask: () => Promise.resolve(null),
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
      [...shop.el.querySelectorAll<HTMLElement>('button.la-fitrow')].find((r) =>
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
    // The row itself is a button (tap = try on); the equip action is the
    // inner .la-btn — find that, not the row.
    const equip = [...api.el.querySelectorAll<HTMLButtonElement>('button.la-btn')].find((b) =>
      b.textContent?.includes('Wear it'),
    )!;
    equip.click();
    expect(onEquip).toHaveBeenCalledWith('hat', 'costume-straw-hat');
    api.destroy();
  });
});
