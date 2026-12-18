// @vitest-environment jsdom
import { MessageChannel } from 'node:worker_threads';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DeviceCheck } from '@app/deviceCheck';
import { deviceCheckPanel } from '@app/shell/parent/deviceCheckPanel';
import { checkOfflineFiles } from '@app/pwa/swRegistration';
import { feel } from '@tuning/index';
import type { StorageHealth } from '@core/ports';
import { lintCatalogue } from '@core/session/stringLint';
import { appServicesStrings } from '@content/strings/en-GB/appServices';

const audio = { speak: vi.fn(), speakText: vi.fn(), cancel: vi.fn(), attachHoldToHear: vi.fn() };

describe('local save storage in the grown-up device panel', () => {
  const available: StorageHealth = {
    local: 'available', persistent: false, canRequest: true, estimateBytes: 1, quotaBytes: 10_000,
  };
  afterEach(() => {
    document.body.replaceChildren();
    vi.clearAllMocks();
  });

  function mount(health = available) {
    const store = {
      storageHealth: vi.fn(async () => health),
      requestPersistence: vi.fn(async () => true),
    };
    const pane = deviceCheckPanel(new DeviceCheck(), audio, store);
    document.body.append(pane);
    const button = (text: string) => [...pane.querySelectorAll('button')].find(b => b.textContent === text);
    return {
      store, pane, ask: () => button('Ask for persistent storage'), retry: () => button('Check storage again')!,
      open: async () => {
        pane.querySelector('summary')!.click();
        await vi.waitFor(() => expect(store.storageHealth).toHaveBeenCalledTimes(1));
      },
    };
  }

  it('only reads when opened, requires an explicit request and guards a double tap', async () => {
    const { pane, store, ask, retry, open } = mount();
    expect(store.storageHealth).not.toHaveBeenCalled();
    await open();
    expect(store.requestPersistence).not.toHaveBeenCalled();
    expect(pane.textContent).toContain('may remove saves');
    expect(pane.textContent).toContain('Less than 1%');
    expect(pane.textContent).toContain('Keepers and backups');
    const action = ask()!;
    action.focus();
    action.click();
    expect(store.requestPersistence).toHaveBeenCalledTimes(1);
    expect(action.getAttribute('aria-disabled')).toBe('true');
    action.click();
    retry().click();
    expect(store.requestPersistence).toHaveBeenCalledTimes(1);
    expect(store.storageHealth).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(pane.textContent).toContain('granted persistent storage'));
    expect(ask()).toBeUndefined();
    expect(document.activeElement).toBe(retry());
    expect(pane.textContent).toContain('Clearing site data');
  });

  it('handles a refusal calmly and leaves the next check to the adult', async () => {
    const { pane, store, ask, retry, open } = mount({ ...available, estimateBytes: 9_500 });
    store.requestPersistence.mockResolvedValue(false);
    await open();
    expect(pane.textContent).toContain('About 95%');
    expect(audio.attachHoldToHear.mock.calls.some(([, key]) => key === 'app.storage.usage')).toBe(false);
    expect(pane.textContent).toContain('close to its storage limit');
    ask()!.click();
    await vi.waitFor(() => expect(pane.textContent).toContain('didn’t confirm the request'));
    expect(ask()).toBeUndefined();
    expect(pane.textContent).toContain('may remove saves');
    store.storageHealth.mockResolvedValue({ ...available, persistent: true, quotaBytes: 0 });
    retry().click();
    await vi.waitFor(() => expect(pane.textContent).toContain('no space left'));
    expect(pane.textContent).toContain('granted persistent storage');
    expect(pane.textContent).not.toContain('95%');
    expect(store.requestPersistence).toHaveBeenCalledTimes(1);
    expect(ask()).toBeUndefined();
  });

  it.each([
    ['unavailable', 'couldn’t reach local storage'],
    ['readOnly', 'only read saves'],
    ['available', 'couldn’t confirm whether'],
  ] as const)('does not invent a persistence answer or private mode for %s', async (local, label) => {
    const { pane, ask, open } = mount({ ...available, local, persistent: null, canRequest: false, quotaBytes: null });
    await open();
    expect(pane.textContent).toContain(label);
    if (local === 'available') expect(pane.textContent).toContain('can’t request persistent storage');
    expect(pane.textContent).not.toMatch(/may remove saves|granted persistent storage|storage limit|no space left|in private mode/);
    expect(ask()).toBeUndefined();
  });

  it('keeps an explicit request available when only the status query is missing', async () => {
    const { pane, ask, open } = mount({ ...available, persistent: null });
    await open();
    expect(pane.textContent).toContain('couldn’t confirm whether');
    ask()!.click();
    await vi.waitFor(() => expect(pane.textContent).toContain('granted persistent storage'));
    expect(ask()).toBeUndefined();
  });

  it('offers a fresh check when a lookup fails and uses the family-facing catalogue', async () => {
    const { pane, ask, retry, store, open } = mount();
    store.storageHealth.mockRejectedValueOnce(new Error('unavailable'));
    await open();
    expect(pane.textContent).toContain('couldn’t reach local storage');
    expect(ask()).toBeUndefined();
    retry().click();
    await vi.waitFor(() => expect(ask()).toBeDefined());
    expect(lintCatalogue(appServicesStrings)).toEqual([]);
  });
});

describe('checking the offline copy without a network request', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function useWorker(postMessage: (key: string, ports: MessagePort[]) => void) {
    vi.stubGlobal('MessageChannel', MessageChannel);
    vi.stubGlobal('navigator', {serviceWorker:{controller:{postMessage}}});
  }

  it('accepts only a complete copy of the loaded build', async () => {
    expect(await checkOfflineFiles('current')).toBe('unknown');
    let reply = { build: 'next', complete: true };
    useWorker((key, ports) => {
      if (key === 'little-acres:offline-files') ports[0]!.postMessage(reply);
    });
    expect(await checkOfflineFiles('current')).toBe('unknown');
    reply = { build: 'current', complete: false };
    expect(await checkOfflineFiles('current')).toBe('incomplete');
    reply.complete = true;
    expect(await checkOfflineFiles('current')).toBe('complete');
  });

  it('allows a retry after a silent worker or a restricted browser', async () => {
    vi.useFakeTimers();
    useWorker(() => {});
    const silent = checkOfflineFiles('current');
    await vi.advanceTimersByTimeAsync(feel.shell.offlineCheckTimeoutMs);
    expect(await silent).toBe('unknown');
    useWorker(() => { throw new Error('Restricted'); });
    expect(await checkOfflineFiles('current')).toBe('unknown');
    expect(vi.getTimerCount()).toBe(0);
  });
});

it('only keeps bounded, anonymous frame totals for the single requested visit', () => {
  const check = new DeviceCheck();
  expect(check.beginVisit()).toBeUndefined();
  check.arm();
  const count = check.beginVisit()!;
  expect(check.pending).toBe(false);
  const gap = feel.quality.longFrameMs;
  count('farm', 'high', gap - 1);
  count('farm', 'high', gap);
  for (let i = 0; i < 10000; i++) count('farm', 'low', 10);
  count('visitors', 'low', 55);
  count('room', 'low', 17);
  expect(check.results).toEqual([
    {scene:'farm', tier:'high', count:2, totalMs:gap * 2 - 1, longestMs:gap, longGaps:1},
    {scene:'farm', tier:'low', count:10000, totalMs:100000, longestMs:10, longGaps:0},
    {scene:'visitors', tier:'low', count:1, totalMs:55, longestMs:55, longGaps:0},
    {scene:'room', tier:'low', count:1, totalMs:17, longestMs:17, longGaps:0},
  ]);
  expect(check.beginVisit()).toBeUndefined();
  expect(check.results).toHaveLength(4);
  check.clear();
  expect(check.results).toBeUndefined();
});

it('allows cancelling, reading the loaded build and actual tiers, replacing and clearing', () => {
  const check = new DeviceCheck();
  const tag = document.createElement('meta');
  tag.name = 'little-acres-build';
  tag.content = '01234abcde56';
  document.head.append(tag);
  let panel = deviceCheckPanel(check, audio);
  function click(label: string) {
    Array.from(panel.querySelectorAll('button')).find(b => b.textContent === label)!.click();
  }
  try {
    expect(panel.hasAttribute('open')).toBe(false);
    expect(panel.textContent).toContain(tag.content);
    click('Check the next visit');
    click('Cancel check');
    expect(check.beginVisit()).toBeUndefined();
    click('Check the next visit');
    const record = check.beginVisit()!;
    record('farm', 'high', 16);
    record('visitors', 'low', 20);
    record('visitors', 'low', 300);
    panel = deviceCheckPanel(check, audio);
    expect(panel.hasAttribute('open')).toBe(true);
    expect(panel.textContent).toContain('Farm · Full');
    expect(panel.textContent).toContain('Farm with visitors · Simple');
    expect(panel.textContent).toContain('Average 160.0 ms. Longest 300 ms.');
    expect(audio.attachHoldToHear.mock.calls.some(([, key]) => key === 'parent.device.result')).toBe(false);
    click('Replace with a new check');
    expect(panel.textContent).not.toContain('300 ms');
    check.beginVisit();
    panel = deviceCheckPanel(check, audio);
    expect(panel.textContent).toContain('No moving frames');
    click('Clear results');
    expect(check.results).toBeUndefined();
  } finally {
    tag.remove();
  }
});
