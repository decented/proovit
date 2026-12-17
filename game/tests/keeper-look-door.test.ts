/**
 * The new-keeper step on the front door (N-79): an optional "Make your keeper
 * look like you" that can be skipped, and that never gets in the way of Begin.
 *
 * @vitest-environment jsdom
 */

import { afterEach, describe, expect, it } from 'vitest';
import type { AudioPromptService, SaveStore } from '@core/ports';
import type { Profile } from '@core/types';
import { createLobby } from '@app/shell/lobby';

const audio = {
  speak: () => Promise.resolve(),
  speakText: () => Promise.resolve(),
  cancel: () => undefined,
  attachHoldToHear: () => undefined,
} as unknown as AudioPromptService;

const tick = (): Promise<void> => new Promise((done) => setTimeout(done, 0));

function mount() {
  const made: Profile[] = [];
  const played: Profile[] = [];
  const saveStore = {
    listProfiles: () => Promise.resolve([] as Profile[]),
    putProfile: (p: Profile) => {
      made.push(p);
      return Promise.resolve();
    },
    loadWorld: () => Promise.resolve(null),
  } as unknown as SaveStore;
  const lobby = createLobby({
    saveStore, audio, clock: { nowUtcMs: () => 1000 }, formatMoney: (m) => String(m),
    onPlay: (p) => played.push(p), onWardrobe: () => undefined, onSettings: () => undefined, onParentArea: () => undefined,
  });
  document.body.appendChild(lobby.el);
  return { lobby, made, played };
}

const byLabel = (root: HTMLElement, label: string): HTMLButtonElement =>
  [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === label) as HTMLButtonElement;

afterEach(async () => {
  document.body.replaceChildren();
  await tick();
});

describe('the new-keeper look step', () => {
  it('Begin still works without ever opening it, and the keeper has no look saved', async () => {
    const { lobby, made, played } = mount();
    await lobby.refresh();
    byLabel(lobby.el, 'Off to the farm').click();
    await tick();
    expect(made).toHaveLength(1);
    expect(made[0]!.keeperLook).toBeUndefined();
    expect(played).toHaveLength(1);
  });

  it('"Not now" leaves the form as it was and saves no look', async () => {
    const { lobby, made } = mount();
    await lobby.refresh();
    (lobby.el.querySelector('input') as HTMLInputElement).value = 'Kit';
    (lobby.el.querySelector('input') as HTMLInputElement).dispatchEvent(new Event('input'));
    byLabel(lobby.el, 'Make your keeper look like you').click();
    expect(lobby.el.querySelector('.la-look')).not.toBeNull();
    lobby.el.querySelector<HTMLButtonElement>('button[aria-label="Deep brown"]')!.click();
    byLabel(lobby.el, 'Not now').click();
    expect(lobby.el.querySelector('.la-look')).toBeNull();
    expect((lobby.el.querySelector('input') as HTMLInputElement).value).toBe('Kit');
    byLabel(lobby.el, 'Off to the farm').click();
    await tick();
    expect(made[0]!.displayName).toBe('Kit');
    expect(made[0]!.keeperLook).toBeUndefined();
  });

  it('"That\'s me" keeps the choices on the new keeper\'s profile', async () => {
    const { lobby, made } = mount();
    await lobby.refresh();
    byLabel(lobby.el, 'Make your keeper look like you').click();
    lobby.el.querySelector<HTMLButtonElement>('button[aria-label="Deep brown"]')!.click();
    lobby.el.querySelector<HTMLButtonElement>('button[aria-label="Afro"]')!.click();
    lobby.el.querySelector<HTMLButtonElement>('button[aria-label="Yellow"]')!.click();
    byLabel(lobby.el, 'That’s me').click();
    byLabel(lobby.el, 'Off to the farm').click();
    await tick();
    expect(made[0]!.keeperLook).toEqual({ skin: 'deep', hairStyle: 'afro', jumper: 'yellow' });
  });
});
