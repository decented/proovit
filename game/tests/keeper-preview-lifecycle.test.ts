/** @vitest-environment jsdom */

import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createWardrobe } from '@app/shell/wardrobe';
import { shopItems } from '@content/shop';
import type { AudioPromptService } from '@core/ports';

const graphics = vi.hoisted(() => ({
  create: vi.fn(), destroy: vi.fn(), setOutfit: vi.fn(), turnBy: vi.fn(),
  hair: vi.fn(() => 'hair.png'), item: vi.fn(() => 'coat.png'),
}));
vi.mock('@world/keeperPreview', () => ({ createKeeperPreview: graphics.create }));
vi.mock('@world/itemThumbnails', () => ({ hairThumbnail: graphics.hair, itemThumbnail: graphics.item }));

beforeEach(() => {
  vi.clearAllMocks();
  graphics.create.mockImplementation(() => ({
    el: document.createElement('canvas'), destroy: graphics.destroy,
    setOutfit: graphics.setOutfit, setLook: vi.fn(), turnBy: graphics.turnBy,
  }));
});

afterEach(async () => {
  document.body.replaceChildren();
  await vi.dynamicImportSettled();
});

function open() {
  const saved = vi.fn();
  const wardrobe = createWardrobe({
    costumes: shopItems.filter(item => item.itemId === 'costume-straw-hat'),
    ownedIds: [], outfit: {}, reducedMotion: true, formatMoney: String,
    audio: { attachHoldToHear: vi.fn() } as unknown as AudioPromptService,
    onEquip: vi.fn(), onLook: saved, onBack: vi.fn(),
  });
  document.body.append(wardrobe.el);
  const button = (selector: string) => wardrobe.el.querySelector<HTMLButtonElement>(selector)!;
  return { ...wardrobe, saved, button };
}

it('keeps the latest choices and upgrades pictures without replacing the selected row', async () => {
  const { el, button, saved, destroy } = open();
  button('[aria-label="Deep brown"]').click();
  button('[data-wardrobe-action="try"]').click();
  const row = button('.la-fitrow--trying');
  expect(saved).toHaveBeenCalledWith({ skin: 'deep' });
  expect(row.querySelector('.la-fitrow__thumb svg')).not.toBeNull();
  expect(graphics.create).not.toHaveBeenCalled();

  await vi.dynamicImportSettled();
  expect(graphics.create).toHaveBeenCalledWith(expect.objectContaining({
    look: expect.objectContaining({ skin: 'deep' }),
  }));
  expect(graphics.setOutfit).toHaveBeenCalledWith({ hat: 'costume-straw-hat' });
  expect(button('.la-fitrow--trying')).toBe(row);
  expect(row.querySelector('.la-fitrow__thumb img')).not.toBeNull();
  button('.la-fit__left .la-row button').click();
  expect(graphics.turnBy).toHaveBeenCalledWith(Math.PI / 4);
  el.remove();
  await Promise.resolve();
  expect(graphics.destroy).toHaveBeenCalledOnce();
  destroy();
  expect(graphics.destroy).toHaveBeenCalledOnce();
});

it('does not start either renderer if Back wins the race against the imports', async () => {
  const { button } = open();
  button('.la-overlay__exit').click();
  await vi.dynamicImportSettled();
  expect(graphics.create).not.toHaveBeenCalled();
  expect(graphics.item).not.toHaveBeenCalled();
  expect(graphics.hair).not.toHaveBeenCalled();
});

it('keeps SVG choices usable when graphics fail and retries on the next visit', async () => {
  graphics.create.mockImplementationOnce(() => { throw new Error('WebGL unavailable'); });
  const first = open();
  await vi.dynamicImportSettled();
  const avatar = () => first.el.querySelector('.la-keeper-preview svg')?.outerHTML;
  const before = avatar();
  first.button('[aria-label="Deep brown"]').click();
  expect(avatar()).toBeTruthy();
  expect(avatar()).not.toBe(before);
  expect(first.saved).toHaveBeenCalledWith({ skin: 'deep' });
  first.destroy();
  const second = open();
  await vi.dynamicImportSettled();
  expect(second.el.querySelector('.la-fit__left canvas')).not.toBeNull();
  second.button('.la-overlay__exit').click();
  expect(graphics.destroy).toHaveBeenCalledOnce();
});
