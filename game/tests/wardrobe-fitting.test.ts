/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createWardrobe, type WardrobeDeps } from '@app/shell/wardrobe';
import type { AudioPromptService } from '@core/ports';
import { shopItems } from '@content/shop';
import { t } from '@content/strings/index';

const graphics = vi.hoisted(() => ({
  create: vi.fn(), destroy: vi.fn(), setOutfit: vi.fn(), setLook: vi.fn(),
}));
vi.mock('@world/keeperPreview', () => ({ createKeeperPreview: graphics.create }));
vi.mock('@world/itemThumbnails', () => ({
  hairThumbnail: () => 'hair.png', itemThumbnail: () => 'clothes.png',
}));

const straw = 'costume-straw-hat';
const redCap = 'costume-red-cap';
const yellowWellies = 'costume-yellow-wellies';
const scarf = 'costume-red-scarf';

beforeEach(() => {
  vi.clearAllMocks();
  graphics.create.mockImplementation(() => ({
    el: document.createElement('canvas'),
    destroy: graphics.destroy,
    setOutfit: graphics.setOutfit,
    setLook: graphics.setLook,
    turnBy: vi.fn(),
  }));
});

afterEach(async () => {
  document.body.replaceChildren();
  await vi.dynamicImportSettled();
});

function open(overrides: Partial<WardrobeDeps> = {}) {
  const onEquip = vi.fn();
  const onLook = vi.fn();
  const api = createWardrobe({
    costumes: shopItems.filter(item => [straw, redCap, yellowWellies, scarf].includes(item.itemId)),
    ownedIds: [straw, redCap],
    outfit: { hat: redCap },
    audio: { attachHoldToHear: vi.fn() } as unknown as AudioPromptService,
    reducedMotion: true,
    formatMoney: String,
    onLook, onEquip, onBack: vi.fn(),
    ...overrides,
  });
  document.body.appendChild(api.el);
  const row = (id: string) => api.el.querySelector<HTMLElement>(`[data-item-id="${id}"]`)!;
  const action = (id: string, name: 'try' | 'equip' | 'takeOff') =>
    row(id).querySelector<HTMLButtonElement>(`[data-wardrobe-action="${name}"]`)!;
  const tryOn = (id: string) => action(id, 'try').click();
  const status = () => api.el.querySelector('.la-fit__left [role="status"]')!.textContent;
  const reset = () => [...api.el.querySelectorAll<HTMLButtonElement>('.la-fit__left button')]
    .find(btn => btn.textContent === t('shop.resetPreview'))!;
  return { ...api, onEquip, onLook, row, action, tryOn, status, reset };
}

describe('wardrobe fitting and saved outfit', () => {
  it('combines independent slots and only replaces or undoes the selected slot', async () => {
    const wardrobe = open();
    wardrobe.tryOn(straw);
    wardrobe.tryOn(yellowWellies);
    wardrobe.tryOn(scarf);
    await vi.dynamicImportSettled();
    expect(graphics.setOutfit).toHaveBeenLastCalledWith({ hat: straw, boots: yellowWellies, neck: scarf });
    expect(wardrobe.el.querySelectorAll('.la-fitrow--trying')).toHaveLength(3);
    expect(wardrobe.status()).toBe(`${t('shop.previewLabel')} Straw hat, Yellow wellies, Red scarf`);

    wardrobe.tryOn(redCap);
    expect(wardrobe.action(redCap, 'try')).toBeNull();
    expect(wardrobe.status()).not.toContain('Red cap');
    expect(graphics.setOutfit).toHaveBeenLastCalledWith({ hat: redCap, boots: yellowWellies, neck: scarf });
    expect(wardrobe.row(straw).classList.contains('la-fitrow--trying')).toBe(false);
    wardrobe.tryOn(yellowWellies);
    expect(graphics.setOutfit).toHaveBeenLastCalledWith({ hat: redCap, neck: scarf });
    expect(wardrobe.onEquip).not.toHaveBeenCalled();
    wardrobe.destroy();
  });

  it('wearing and taking off persist only the chosen slot, keeping the remaining previews', async () => {
    const outfit = { hat: redCap };
    const wardrobe = open({ outfit });
    await vi.dynamicImportSettled();
    wardrobe.tryOn(straw);
    wardrobe.tryOn(yellowWellies);
    wardrobe.action(straw, 'equip').click();
    expect(wardrobe.onEquip.mock.calls).toEqual([['hat', straw]]);
    expect(wardrobe.row(straw).classList.contains('la-fitrow--trying')).toBe(false);
    expect(graphics.setOutfit).toHaveBeenLastCalledWith({ hat: straw, boots: yellowWellies });
    expect(wardrobe.status()).toBe(`${t('shop.previewLabel')} Yellow wellies`);
    expect(wardrobe.action(yellowWellies, 'equip')).toBeNull();

    wardrobe.tryOn(redCap);
    wardrobe.action('plain-hat', 'takeOff').click();
    expect(wardrobe.onEquip.mock.calls).toEqual([['hat', straw], ['hat', null]]);
    expect(graphics.setOutfit).toHaveBeenLastCalledWith({ hat: null, boots: yellowWellies });
    expect(outfit).toEqual({ hat: redCap });
    wardrobe.destroy();
  });

  it('resets all previews without changing the free keeper look or the saved outfit', async () => {
    const wardrobe = open({ look: { hairStyle: 'afro' } });
    await vi.dynamicImportSettled();
    expect(wardrobe.reset().disabled).toBe(true);
    wardrobe.tryOn(straw);
    wardrobe.tryOn(scarf);
    wardrobe.el.querySelector<HTMLButtonElement>(`button[aria-label="${t('shell.look.jumper.yellow')}"]`)!.click();
    expect(wardrobe.onLook).toHaveBeenCalledWith({ hairStyle: 'afro', jumper: 'yellow' });
    expect(graphics.setLook).toHaveBeenLastCalledWith({ hairStyle: 'afro', jumper: 'yellow' });
    wardrobe.reset().click();
    expect(graphics.setOutfit).toHaveBeenLastCalledWith({ hat: redCap });
    expect(wardrobe.status()).toBe('');
    expect(wardrobe.reset().disabled).toBe(true);
    expect(wardrobe.onEquip).not.toHaveBeenCalled();
    expect(wardrobe.el.querySelectorAll('.la-fitrow--trying')).toHaveLength(0);
    expect(wardrobe.el.querySelector('button[aria-label="Afro"]')?.getAttribute('aria-pressed')).toBe('true');
    wardrobe.destroy();
  });

  it('uses distinct named controls and retains keyboard focus when the action changes', () => {
    const wardrobe = open();
    expect(wardrobe.el.querySelector('button button')).toBeNull();
    expect(wardrobe.action(straw, 'try').getAttribute('aria-label')).toBe(`${t('shop.tryOnAction')} Straw hat`);
    expect(wardrobe.action(straw, 'equip').getAttribute('aria-label')).toBe(`${t('shell.wardrobe.equip')} Straw hat`);
    wardrobe.action(straw, 'try').focus();
    wardrobe.tryOn(straw);
    expect(document.activeElement).toBe(wardrobe.action(straw, 'try'));
    expect(wardrobe.action(straw, 'try').getAttribute('aria-label')).toBe(`${t('shop.undoTry')} Straw hat`);
    wardrobe.reset().focus();
    wardrobe.reset().click();
    expect(document.activeElement).toBe(wardrobe.action(straw, 'try'));
    wardrobe.destroy();
  });
});
