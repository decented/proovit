/**
 * Parent area — entry now goes entirely through the `AdultGate` port
 * (spec §6.1) rather than parentArea owning its own PIN-pad rendering.
 * Covers: gated entry (fake gate), wrong PIN stays out and first-run setup
 * (both via the real PinAdultGate + shared pad), and that the panels render
 * once the gate is proven.
 *
 * @vitest-environment jsdom
 */

import { describe, expect, it, vi } from 'vitest';

import { createParentArea, type ParentAreaDeps } from '@app/shell/parentArea';
import { createPinAdultGate } from '@app/shell/pinAdultGate';
import { createKeeperProfile, defaultPreferences } from '@app/shell/defaults';
import { DeviceCheck } from '@app/deviceCheck';
import type { AdultGate, ShellMetaStore } from '@app/shell/ports';
import { normalisePledge } from '@core/economy/valueForValue';
import { currencies } from '@content/currencies';
import type { AudioPromptService, SaveStore } from '@core/ports';
import type { Profile } from '@core/types';

function fakeAudio(): AudioPromptService {
  return {
    speak: () => Promise.resolve(),
    speakText: () => Promise.resolve(),
    cancel: () => undefined,
    attachHoldToHear: (el, key) => el.setAttribute('data-hold-to-hear', key),
  };
}

function fakeSaveStore(profiles: readonly Profile[] = []): SaveStore {
  return {
    listProfiles: () => Promise.resolve(profiles),
    putProfile: () => Promise.resolve(),
    deleteProfile: () => Promise.resolve(),
    loadWorld: () => Promise.resolve(null),
    saveWorld: () => Promise.resolve(),
    loadLearner: () => Promise.resolve(null),
    saveLearner: () => Promise.resolve(),
    loadItemStates: () => Promise.resolve([]),
    commitOutcome: () => Promise.resolve(),
    storageHealth: async () => ({
      local: 'available', persistent: true, canRequest: true, estimateBytes: null, quotaBytes: null,
    }),
    requestPersistence: () => Promise.resolve(true),
  };
}

/** In-memory ShellMetaStore — enough for the PIN hash + display currency. */
function fakeMeta(initialPinHash: string | null = null): ShellMetaStore {
  let pinHash = initialPinHash;
  let currency: string | null = null;
  return {
    getParentPinHash: () => Promise.resolve(pinHash),
    setParentPinHash: (hash) => {
      pinHash = hash;
      return Promise.resolve();
    },
    getDisplayCurrency: () => Promise.resolve(currency),
    setDisplayCurrency: (code) => {
      currency = code;
      return Promise.resolve();
    },
    getValuePledge: () => Promise.resolve(null),
    setValuePledge: () => Promise.resolve(),
    getLearnedQualityTier: () => Promise.resolve(null),
    setLearnedQualityTier: () => Promise.resolve(),
    getAiConfig: () => Promise.resolve(null),
    setAiConfig: () => Promise.resolve(),
    getAiCapabilities: () => Promise.resolve(null),
    setAiCapabilities: () => Promise.resolve(),
  };
}

function baseDeps(overrides: Partial<ParentAreaDeps> & { gate: AdultGate }): ParentAreaDeps {
  const nowUtc = () => Date.parse('2026-08-06T12:00:00Z');
  return {
    saveStore: fakeSaveStore(),
    meta: fakeMeta(),
    audio: fakeAudio(),
    currencies,
    formatMoney: (m) => `£${(m / 100).toFixed(2)}`,
    summariseProgress: () => Promise.resolve(null),
    getPledge: () => normalisePledge(null, nowUtc()),
    setPledge: () => undefined,
    nowUtc,
    onCreateProfile: () => undefined,
    onBack: () => undefined,
    onOpenAiSettings: () => undefined,
    ...overrides,
  };
}

/**
 * `crypto.subtle.digest` (used to hash the PIN) resolves on a real event-loop
 * tick, not just a microtask — a plain `await Promise.resolve()` isn't
 * enough to observe its result.
 */
function tick(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** Digit buttons in the pad are plain buttons whose text is the digit. */
function pressDigits(root: ParentNode, digits: string): void {
  for (const digit of digits) {
    const btn = [...root.querySelectorAll('button')].find((b) => b.textContent === digit);
    if (!btn) throw new Error(`no pad button for digit ${digit}`);
    btn.dispatchEvent(new Event('click', { bubbles: true }));
  }
}

describe('parent area — gated entry via AdultGate', () => {
  it('checks storage without choosing a keeper or opening a farm', async () => {
    const saveStore = fakeSaveStore();
    const read = vi.spyOn(saveStore, 'storageHealth');
    const request = vi.spyOn(saveStore, 'requestPersistence');
    const gate: AdultGate = { prove: async () => true, identity: () => null };
    const { el } = createParentArea(baseDeps({ gate, deviceCheck: new DeviceCheck(), saveStore }));
    document.body.append(el);
    try {
      await tick();
      const button = (key: string) => el.querySelector<HTMLButtonElement>(`[data-hold-to-hear="${key}"]`)!;
      expect(read).not.toHaveBeenCalled();
      button('parent.jump.show').click();
      button('parent.jump.device').click();
      await vi.waitFor(() => expect(el.textContent).toContain('granted persistent storage'));
      expect(read).toHaveBeenCalledTimes(1);
      expect(request).not.toHaveBeenCalled();
    } finally {
      el.remove();
    }
  });

  it('does not render the profiles pane until the gate resolves', async () => {
    let resolveProve: ((ok: boolean) => void) | null = null;
    const gate: AdultGate = {
      prove: () => new Promise<boolean>((resolve) => (resolveProve = resolve)),
      identity: () => null,
    };
    const onBack = vi.fn();
    const api = createParentArea(baseDeps({ gate, onBack }));
    document.body.appendChild(api.el);

    // Still pending — nothing from renderInside (the profiles heading) exists.
    expect(api.el.textContent).not.toContain('Grown-ups');
    expect(resolveProve).not.toBeNull();

    resolveProve!(true);
    await Promise.resolve();
    await Promise.resolve();

    expect(api.el.querySelector('header')).not.toBeNull();
    expect(onBack).not.toHaveBeenCalled();
  });

  it('backs out without rendering panels when the gate declines', async () => {
    const gate: AdultGate = {
      prove: () => Promise.resolve(false),
      identity: () => null,
    };
    const onBack = vi.fn();
    const api = createParentArea(baseDeps({ gate, onBack }));
    document.body.appendChild(api.el);

    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(onBack).toHaveBeenCalledOnce();
    expect(api.el.querySelector('header')).toBeNull();
  });

  it('calls prove with reason "data"', async () => {
    const prove = vi.fn().mockResolvedValue(true);
    const gate: AdultGate = { prove, identity: () => null };
    const api = createParentArea(baseDeps({ gate }));
    document.body.appendChild(api.el);
    await Promise.resolve();
    await Promise.resolve();

    expect(prove).toHaveBeenCalledWith('data');
  });

  it('loads maths history on demand and discards a delayed sibling view', async () => {
    const robin = createKeeperProfile('Robin', 'Meadow', 0);
    const pip = createKeeperProfile('Pip', 'Orchard', 0);
    let finish!: () => void;
    const pending = new Promise<void>(resolve => { finish = resolve; });
    const records = vi.fn(async function* (id: string) {
      if (id === robin.profileId) await pending;
    });
    const gate: AdultGate = { prove: async () => true, identity: () => null };
    const api = createParentArea(baseDeps({gate, saveStore: fakeSaveStore([robin, pip]), mathsRecords: records}));
    document.body.append(api.el);
    try {
      const map = () => api.el.querySelector<HTMLDetailsElement>('.la-maths-map')!;
      await vi.waitFor(() => expect(map()).toBeTruthy());
      expect(records).not.toHaveBeenCalled();
      map().open = true;
      await vi.waitFor(() => expect(records).toHaveBeenCalledWith(robin.profileId));
      [...api.el.querySelectorAll('button')].find(b => b.textContent === 'Pip')!.click();
      expect(map().open).toBe(false);
      map().open = true;
      await vi.waitFor(() => expect(map().textContent).toContain('Pip’s maths map'));
      finish();
      await tick();
      expect(map().textContent).not.toContain('Robin');
      expect(map().querySelectorAll('tbody tr')).toHaveLength(11); // ×2 to ×12: no 1× row
    } finally {
      finish();
      api.destroy();
    }
  });

  it('renders the profiles pane and panels once the gate is proven', async () => {
    const profile: Profile = {
      profileId: 'p1',
      displayName: 'Robin',
      farmName: "Robin's Farm",
      avatarSeed: 1,
      createdAtUtc: 0,
      settings: defaultPreferences(),
    };
    const gate: AdultGate = { prove: () => Promise.resolve(true), identity: () => null };
    const api = createParentArea(baseDeps({ gate, saveStore: fakeSaveStore([profile]) }));
    document.body.appendChild(api.el);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(api.el.textContent).toContain('Robin');
  });
});

describe('parent area — real PinAdultGate wired through', () => {
  it('a wrong PIN stays out: the pad reprompts and the profiles pane never renders', async () => {
    const meta = fakeMeta('some-existing-hash-that-never-matches');
    const audio = fakeAudio();
    const mountRoot = document.createElement('div');
    document.body.appendChild(mountRoot);
    const gate = createPinAdultGate({
      meta,
      audio,
      mount: (el) => mountRoot.appendChild(el),
    });

    const api = createParentArea(baseDeps({ gate, meta, audio }));
    document.body.appendChild(api.el);
    await tick();

    // The pad mounted into mountRoot (the overlay), not into api.el.
    const pad = mountRoot.querySelector('.la-pinpad');
    expect(pad).not.toBeNull();

    pressDigits(mountRoot, '1234');
    await tick();

    // Wrong PIN: no navigation either way, still waiting inside the pad.
    expect(api.el.querySelector('header')).toBeNull();
    expect(mountRoot.querySelector('.la-pinpad')).not.toBeNull();

    // Tear down the still-open overlay so its focus-tracking MutationObserver
    // (dom.ts installOverlayFocus) disconnects here rather than firing after
    // this test's jsdom environment is gone.
    mountRoot.remove();
    await tick();
  });

  it('first-run PIN setup: entering and confirming a new PIN admits the grown-up', async () => {
    const meta = fakeMeta(null);
    const audio = fakeAudio();
    const mountRoot = document.createElement('div');
    document.body.appendChild(mountRoot);
    const gate = createPinAdultGate({
      meta,
      audio,
      mount: (el) => mountRoot.appendChild(el),
    });

    const api = createParentArea(baseDeps({ gate, meta, audio }));
    document.body.appendChild(api.el);
    await tick();

    // First-use prompt.
    expect(mountRoot.textContent).toContain('Choose a 4-digit PIN');

    pressDigits(mountRoot, '4321');
    await tick();
    expect(mountRoot.textContent).toContain('Enter the same PIN once more');

    pressDigits(mountRoot, '4321');
    // PIN hashing completes asynchronously, including under a loaded test runner.
    await vi.waitFor(() => expect(api.el.querySelector('header')).not.toBeNull());
    expect(await meta.getParentPinHash()).not.toBeNull();
    expect(mountRoot.querySelector('.la-pinpad')).toBeNull();
    expect(gate.identity()).toEqual({ kind: 'pin', id: null });
    const again = gate.prove('data');
    expect(gate.identity()).toBeNull();
    await tick();
    const back = [...mountRoot.querySelectorAll('button')].find(el => el.textContent?.trim() === 'Back');
    expect(back).toBeDefined();
    back!.click();
    expect(await again).toBe(false);
    expect(gate.identity()).toBeNull();
  });
});
