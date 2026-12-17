/**
 * Physical mucking, view side: when the host offers
 * the farm (`host.farm`), the muck-clearing scoop/left families play in the
 * live world — world scoops drive the same MuckScoopModel a DOM tap did,
 * the keypad shortcut stays for the left family, and the painted pen never
 * mounts. Without the farm, the DOM scene mounts exactly as before.
 *
 * @vitest-environment jsdom
 */

import { describe, expect, it, vi } from 'vitest';
import type { ActivityResult, ValidatedTaskInstance } from '@core/types';
import type { FarmMuckAccess, MinigameHost } from '@ui/minigames/contract';
import type { MuckSceneApi } from '@world/muckScene';
import { muckClearingMinigame } from '@ui/minigames/views/muck-clearing';

function muckTask(over: Partial<Record<string, unknown>> = {}): ValidatedTaskInstance {
  return {
    instanceId: 'muck-clear-count:1.0.0:5',
    templateId: 'muck-clear-count',
    templateVersion: '1.0.0',
    generatorBuild: 'test',
    seed: 5,
    intent: {
      cueItemId: 'counting.to12#story',
      atomId: 'counting.to12',
      familyId: 'fam.counting',
      promptForm: 'story',
      targetRepresentation: 'themed-manipulative',
      stage: 'M0',
      purpose: 'due',
      schedulerReason: 'test',
      selectionReasonCodes: [],
      predictedRecall: null,
      previousIntervalSeconds: null,
      contextNovelty: 'practised',
      isBridgeItem: false,
      isDelayedCheck: false,
    },
    locale: 'en-GB',
    variables: { total: 4 },
    canonicalExpression: '4',
    canonicalAnswer: 4,
    acceptedEquivalents: ['4'],
    representation: 'themed-manipulative',
    symbolicAlongside: false,
    unknownSlot: 'total',
    promptTextKey: 'tasks.mucking.poos.count',
    promptSlots: {},
    scenarioBinding: { itemKind: 'dropping', onScreenCounts: {} },
    minigameId: 'muck-clearing',
    demands: { motor: 1 },
    interactionDemand: 'tap',
    difficultyBand: 1,
    predictedDifficulty: { value: 0.3, se: 1, provisional: true },
    contextFamily: 'muck-clearing',
    contentHash: 'muck',
    ...over,
  } as unknown as ValidatedTaskInstance;
}

interface FakeFarm {
  access: FarmMuckAccess;
  api: MuckSceneApi & { scoopedVisually: number[]; restored: number[]; endedTimes: number };
  beganWith: { count: number }[];
  fire(index: number): void;
}

function fakeFarm(): FakeFarm {
  const beganWith: { count: number }[] = [];
  let events: { onShovelTaken?(): void; onPileScooped?(i: number): void } | undefined;
  const gone = new Set<number>();
  const api = {
    count: 0,
    shovelHeld: () => true,
    gone: () => [...gone],
    remaining: () => api.count - gone.size,
    scoopVisual: (i: number) => {
      gone.add(i);
      api.scoopedVisually.push(i);
    },
    restore: (i: number) => {
      gone.delete(i);
      api.restored.push(i);
    },
    end: () => {
      api.endedTimes += 1;
    },
    scoopedVisually: [] as number[],
    restored: [] as number[],
    endedTimes: 0,
  };
  return {
    beganWith,
    api: api as FakeFarm['api'],
    access: {
      begin: (o) => {
        beganWith.push({ count: o.count });
        ;(api as { count: number }).count = o.count;
        events = o.events;
        return api as MuckSceneApi;
      },
    },
    fire: (i: number) => {
      gone.add(i);
      events?.onPileScooped?.(i);
    },
  };
}

function makeHost(farm?: FarmMuckAccess): MinigameHost {
  const root = document.createElement('div');
  document.body.appendChild(root);
  const noop = () => undefined;
  return {
    root,
    ...(farm ? { farm } : {}),
    audio: {
      speak: () => Promise.resolve(),
      speakText: () => Promise.resolve(),
      cancel: noop,
      attachHoldToHear: noop,
    },
    cues: new Proxy({}, { get: () => () => undefined }) as MinigameHost['cues'],
    t: (key: string, slots?: Record<string, string | number>) =>
      slots ? `${key}:${JSON.stringify(slots)}` : key,
    reducedMotion: true,
    tapToPlace: false,
  } as unknown as MinigameHost;
}

function mountWith(
  task: ValidatedTaskInstance,
  farm: FarmMuckAccess | undefined,
  onCommit: (r: ActivityResult) => void = () => undefined,
) {
  const host = makeHost(farm);
  const handle = muckClearingMinigame.mount(task, host, {
    onCommit,
    onErrorClassified: () => undefined,
    onHintRequested: () => undefined,
    onExit: () => undefined,
    onDecline: () => undefined,
  });
  return { host, handle };
}

function commitButton(host: MinigameHost): HTMLButtonElement {
  const btn = [...host.root.querySelectorAll('button')].find((b) =>
    (b.textContent ?? '').includes('minigame.muckClearing.world.done'),
  );
  expect(btn).toBeDefined();
  return btn!;
}

describe('muck-clearing in the farm (scoop family)', () => {
  it('declares usesFarm', () => {
    expect(muckClearingMinigame.usesFarm).toBe(true);
  });

  it('asks the farm for exactly the answer count and paints no pen', () => {
    const farm = fakeFarm();
    const { host } = mountWith(muckTask(), farm.access);
    expect(farm.beganWith).toEqual([{ count: 4 }]);
    expect(host.root.querySelector('.mc-scene')).toBeNull();
    expect(host.root.querySelector('.mc-floor')).toBeNull();
    expect(host.root.querySelector('.mc-farm')).not.toBeNull();
  });

  it('world scoops drive the model to a correct commit', async () => {
    const farm = fakeFarm();
    const onCommit = vi.fn();
    const { host } = mountWith(muckTask(), farm.access, onCommit);
    for (let i = 0; i < 4; i++) farm.fire(i);
    commitButton(host).click();
    await vi.waitFor(() => expect(onCommit).toHaveBeenCalledOnce(), { timeout: 3000 });
    const result = onCommit.mock.calls[0]![0] as ActivityResult;
    expect(result.mathematicallyCorrect).toBe(true);
    expect(result.finalResponse).toBe(4);
  });

  it('an under-scooped commit classifies as an error, not a crash', () => {
    const farm = fakeFarm();
    const onError = vi.fn();
    const host = makeHost(farm.access);
    muckClearingMinigame.mount(muckTask(), host, {
      onCommit: () => undefined,
      onErrorClassified: onError,
      onHintRequested: () => undefined,
      onExit: () => undefined,
      onDecline: () => undefined,
    });
    farm.fire(0);
    commitButton(host).click();
    expect(onError).toHaveBeenCalled();
  });

  it('keeps the keypad shortcut for the left family', async () => {
    const farm = fakeFarm();
    const onCommit = vi.fn();
    const task = muckTask({
      templateId: 'muck-clear-left',
      variables: { total: 9, scooped: 4 },
      canonicalAnswer: 5,
      unknownSlot: 'left',
      promptTextKey: 'tasks.mucking.poos.left',
    });
    const { host } = mountWith(task, farm.access, onCommit);
    expect(farm.beganWith).toEqual([{ count: 5 }]);
    const key5 = [...host.root.querySelectorAll('button')].find((b) => b.textContent === '5');
    expect(key5).toBeDefined();
    key5!.click();
    commitButton(host).click();
    expect(farm.api.scoopedVisually).toEqual([0]);
    await vi.waitFor(() => expect(farm.api.scoopedVisually).toEqual([0, 1, 2, 3, 4]), { timeout: 2500 });
    await vi.waitFor(() => expect(onCommit).toHaveBeenCalledOnce(), { timeout: 3200 });
    const result = onCommit.mock.calls[0]![0] as ActivityResult;
    expect(result.mathematicallyCorrect).toBe(true);
    expect(result.finalResponse).toBe(5);
  });

  it('demonstrateStep scoops a pile in the world and the model together', async () => {
    const farm = fakeFarm();
    const { handle } = mountWith(muckTask(), farm.access);
    await handle.feedback.demonstrateStep();
    expect(farm.api.scoopedVisually).toEqual([0]);
  });

  it('restoreState puts every pile back', async () => {
    const farm = fakeFarm();
    const { handle } = mountWith(muckTask(), farm.access);
    farm.fire(0);
    farm.fire(1);
    handle.feedback.restoreState();
    expect(farm.api.restored.length).toBeGreaterThanOrEqual(2);
  });

  it('destroy ends the farm scene', () => {
    const farm = fakeFarm();
    const { handle } = mountWith(muckTask(), farm.access);
    handle.destroy();
    expect(farm.api.endedTimes).toBe(1);
  });
});

describe('muck-clearing without the farm (fallback)', () => {
  it('mounts the painted pen exactly as before', () => {
    const { host } = mountWith(muckTask(), undefined);
    expect(host.root.querySelector('.mc-scene')).not.toBeNull();
    expect(host.root.querySelectorAll('.mc-poo').length).toBe(4);
  });
});
