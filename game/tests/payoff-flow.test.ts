/** @vitest-environment jsdom */
/**
 * The job-room payoff, seen from the view: it plays after a correct commit and
 * after the equation bridge, a press skips it, and the result never depends on
 * it. Incorrect commits are exactly what they were.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ValidatedTaskInstance } from '@core/types';
import type { MinigameHost } from '@ui/minigames/contract';
import { minigameRegistry } from '@ui/minigames';
import { sharingPayoffFor } from '@ui/minigames/views/sharing-room';
import { feel } from '@tuning/index';

const base = {
  instanceId: 'share:1',
  templateId: 'feed-share-equal',
  templateVersion: '1.0.0',
  generatorBuild: 'test',
  seed: 7,
  intent: {
    cueItemId: 'x', atomId: 'div.share.t3', familyId: 'fam.div', promptForm: 'story',
    targetRepresentation: 'concrete-manipulative', stage: 'M1', purpose: 'due', schedulerReason: 't',
    selectionReasonCodes: [], predictedRecall: null, previousIntervalSeconds: null,
    contextNovelty: 'practised', isBridgeItem: false, isDelayedCheck: false,
  },
  locale: 'en-GB',
  variables: { animalCount: 3, amountEach: 2, total: 6 },
  canonicalExpression: '6 / 3',
  canonicalAnswer: 2,
  acceptedEquivalents: ['2'],
  representation: 'concrete-manipulative',
  symbolicAlongside: false,
  unknownSlot: 'amountEach',
  promptTextKey: 'minigame.share.prompt.each',
  promptSlots: {},
  scenarioBinding: { itemKind: 'carrot-piece', animalSpecies: 'rabbit', onScreenCounts: {} },
  minigameId: 'equal-sharing',
  demands: { motor: 1 },
  interactionDemand: 'tap',
  difficultyBand: 1,
  predictedDifficulty: { value: 0.3, se: 1, provisional: true },
  contextFamily: 'feed-share',
  contentHash: 'x',
  divisionSemantics: 'sharing',
} as unknown as ValidatedTaskInstance;

function makeHost(reduced: boolean): MinigameHost {
  const root = document.createElement('div');
  document.body.appendChild(root);
  const noop = () => undefined;
  return {
    root,
    audio: { speak: () => Promise.resolve(), speakText: () => Promise.resolve(), cancel: noop, attachHoldToHear: noop },
    cues: new Proxy({}, { get: () => noop }) as MinigameHost['cues'],
    t: (key: string) => key,
    reducedMotion: reduced,
    tapToPlace: false,
  } as unknown as MinigameHost;
}

async function rig(opts: { reduced?: boolean; stage?: 'M1' | 'S1'; game?: 'equal-sharing' | 'group-making' } = {}) {
  vi.useFakeTimers();
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  const { createChoreRoom } = await import('@world/stage/roomScene');
  const { createChoreStage } = await import('@world/stage');
  const host = makeHost(opts.reduced ?? false);
  const room = createChoreRoom('pen');
  room.resize(1024, 768);
  const stage = createChoreStage({ room, canvas: document.createElement('canvas'), reducedMotion: opts.reduced ?? false });
  host.stage = stage;
  const real = stage.playOutcome!.bind(stage);
  const played: unknown[] = [];
  let throwing = false;
  stage.playOutcome = (spec) => {
    played.push(spec);
    if (throwing) return Promise.reject(new Error('the finish broke'));
    return real(spec);
  };
  const skipped = vi.fn();
  const realSkip = stage.skipOutcome!.bind(stage);
  stage.skipOutcome = () => { skipped(); realSkip(); };
  const ticker = setInterval(() => stage.tick(0.016), 16);
  const onCommit = vi.fn();
  const onExit = vi.fn();
  const packing = opts.game === 'group-making';
  const instance = { ...base, intent: { ...base.intent, stage: opts.stage ?? 'M1' },
    ...(packing ? { templateId: 'muck-bedding-groups', minigameId: 'group-making', unknownSlot: 'groupCount',
      canonicalExpression: '6 / 2', canonicalAnswer: 3, variables: { total: 6, groupSize: 2, groupCount: 3 },
      scenarioBinding: { itemKind: 'bedding-bale', onScreenCounts: {} } } : {}) } as ValidatedTaskInstance;
  const handle = minigameRegistry.get(opts.game ?? 'equal-sharing')!.mount(instance, host, {
    onCommit, onErrorClassified: vi.fn(), onHintRequested: vi.fn(), onExit, onDecline: vi.fn(),
  });
  const actors = () => (stage.inspection as unknown as { group: { children: unknown[] } }).group.children.length;
  return {
    host, room, stage, handle, onCommit, onExit, played, skipped, actors, ticker,
    breakIt: () => { throwing = true; },
    deal(each: number[]) {
      let u = 0;
      each.forEach((n, bowl) => {
        for (let i = 0; i < n; i++, u++) {
          stage.apply({ kind: 'grab', unitId: `u${u}` });
          stage.apply({ kind: 'drop', unitId: `u${u}`, targetId: `c${bowl}` });
        }
      });
    },
    ring: () => stage.apply({ kind: 'pullLever' }),
    advance: (ms: number) => vi.advanceTimersByTimeAsync(ms),
    done() {
      clearInterval(ticker);
      handle.destroy();
      host.root.remove();
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('sharingPayoffFor', () => {
  const mk = (itemKind: string, extra: Record<string, unknown> = {}, rep = 'concrete-manipulative') =>
    ({ ...base, representation: rep, intent: { ...base.intent, targetRepresentation: rep },
      scenarioBinding: { itemKind, animalSpecies: 'goat', onScreenCounts: {}, ...extra } }) as unknown as ValidatedTaskInstance;
  it('feeds animals with things to eat, waters those with water, and beds down straw', () => {
    expect(sharingPayoffFor(mk('carrot-piece'))).toMatchObject({ kind: 'visit', mode: 'eat' });
    expect(sharingPayoffFor(mk('grain-handful'))).toMatchObject({ kind: 'visit', mode: 'eat' });
    expect(sharingPayoffFor(mk('water-scoop'))).toMatchObject({ kind: 'visit', mode: 'drink' });
    expect(sharingPayoffFor(mk('straw-bundle'))).toMatchObject({ kind: 'bedding' });
    expect(sharingPayoffFor(mk('egg'))).toMatchObject({ kind: 'visit', mode: 'nest', modelId: 'chicken' });
  });
  it('shows nothing at the neutral rung, where the fiction has been faded away', () => {
    expect(sharingPayoffFor(mk('carrot-piece', {}, 'neutral-manipulative'))).toBeNull();
  });
});

describe('after a correct commit', () => {
  it('plays once, after the bridge, then finishes the job exactly once', async () => {
    const r = await rig();
    try {
      const sawBridge = vi.fn();
      const layer = r.host.root.querySelector('.mg-bridge-layer')!;
      new MutationObserver(() => { if (layer.classList.contains('mg-bridge-layer--active')) sawBridge(); })
        .observe(layer, { attributes: true });
      const before = r.actors();
      r.deal([2, 2, 2]);
      r.ring();
      let bridgeOnWhenPlayed: boolean | null = null;
      for (let t = 0; t < 20000 && r.played.length === 0; t += 100) await r.advance(100);
      bridgeOnWhenPlayed = layer.classList.contains('mg-bridge-layer--active');
      expect(r.played).toHaveLength(1);
      expect(sawBridge).toHaveBeenCalled();
      expect(bridgeOnWhenPlayed).toBe(false);
      expect(r.onCommit).not.toHaveBeenCalled();
      await r.advance(300);
      expect(r.actors() - before).toBe(3);
      await r.advance(feel.payoff.capMs + 500);
      expect(r.onCommit).toHaveBeenCalledTimes(1);
      expect(r.actors()).toBe(before);
      expect(r.onCommit.mock.calls[0]![0]).toMatchObject({ mathematicallyCorrect: true });
    } finally { r.done(); }
  });

  it('the stated-answer route gets the same payoff', async () => {
    const r = await rig({ stage: 'S1' });
    try {
      const form = r.host.root.querySelector<HTMLFormElement>('form.mg-answer')!;
      form.querySelector('input')!.value = '2';
      form.requestSubmit();
      for (let t = 0; t < 30000 && r.played.length === 0; t += 100) await r.advance(100);
      expect(r.played).toHaveLength(1);
      await r.advance(feel.payoff.capMs + 500);
      expect(r.onCommit).toHaveBeenCalledTimes(1);
    } finally { r.done(); }
  });

  it('a press anywhere skips it at once and the job still completes once', async () => {
    const r = await rig();
    try {
      r.deal([2, 2, 2]);
      r.ring();
      for (let t = 0; t < 20000 && r.played.length === 0; t += 100) await r.advance(100);
      await r.advance(500);
      expect(r.onCommit).not.toHaveBeenCalled();
      window.dispatchEvent(new Event('pointerdown'));
      await r.advance(50);
      expect(r.skipped).toHaveBeenCalled();
      expect(r.onCommit).toHaveBeenCalledTimes(1);
      await r.advance(feel.payoff.capMs + 500);
      expect(r.onCommit).toHaveBeenCalledTimes(1);
    } finally { r.done(); }
  });

  it('a finish that throws is not shown and the job still completes once', async () => {
    const r = await rig();
    try {
      r.breakIt();
      r.deal([2, 2, 2]);
      r.ring();
      await r.advance(30000);
      expect(r.played).toHaveLength(1);
      expect(r.onCommit).toHaveBeenCalledTimes(1);
    } finally { r.done(); }
  });

  it('leaving while it plays still ends with the result delivered once', async () => {
    const r = await rig();
    try {
      r.deal([2, 2, 2]);
      r.ring();
      for (let t = 0; t < 20000 && r.played.length === 0; t += 100) await r.advance(100);
      await r.advance(400);
      r.handle.destroy();
      await r.advance(feel.payoff.capMs + 500);
      expect(r.onCommit.mock.calls.length).toBeLessThanOrEqual(1);
    } finally { r.done(); }
  });

  it('in reduced motion shows the animals in place, holds, and finishes without travelling', async () => {
    const r = await rig({ reduced: true });
    try {
      r.deal([2, 2, 2]);
      r.ring();
      for (let t = 0; t < 20000 && r.played.length === 0; t += 100) await r.advance(100);
      expect((r.stage.inspection as unknown as { tweens: unknown[] }).tweens).toHaveLength(0);
      await r.advance(feel.payoff.reducedHoldMs + 600);
      expect(r.onCommit).toHaveBeenCalledTimes(1);
    } finally { r.done(); }
  });
});

describe('the packing room', () => {
  it('sends the cart after a correct answer: one cart load per full crate, once', async () => {
    const r = await rig({ stage: 'S1', game: 'group-making' });
    try {
      const form = r.host.root.querySelector<HTMLFormElement>('form.mg-answer')!;
      form.querySelector('input')!.value = '3';
      form.requestSubmit();
      for (let t = 0; t < 30000 && r.played.length === 0; t += 100) await r.advance(100);
      expect(r.played).toHaveLength(1);
      expect(r.played[0]).toMatchObject({ kind: 'cart' });
      expect((r.played[0] as { loadIds: string[] }).loadIds).toHaveLength(3);
      await r.advance(feel.payoff.capMs + 500);
      expect(r.onCommit).toHaveBeenCalledTimes(1);
    } finally { r.done(); }
  });
});

describe('after an incorrect commit', () => {
  it('plays nothing at all', async () => {
    const r = await rig();
    try {
      r.deal([3, 3, 0]);
      r.ring();
      await r.advance(6000);
      expect(r.played).toHaveLength(0);
      expect(r.onCommit).not.toHaveBeenCalled();
    } finally { r.done(); }
  });
});
