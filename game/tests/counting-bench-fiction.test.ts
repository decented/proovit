/**
 * The counting bench must theme its pieces by the task's own item kind
 * (decision N-10: "the props follow the words"). A water-fill counting task
 * used to render every piece as the same plain straw disc — visually
 * indistinguishable from a feed count — and its chrome text discarded the
 * item word entirely ("On the bench" / "Counted into the basket", with no
 * basket drawn for a scoop-of-water fiction). This pins both fixes: the
 * shared piece factory supplies themed art, and the chrome speaks the
 * task's own item word instead of a mismatched scene noun.
 *
 * @vitest-environment jsdom
 */

import { describe, expect, it } from 'vitest';
import type { ValidatedTaskInstance } from '@core/types';
import type { MinigameHost } from '@ui/minigames/contract';
import { countingBenchMinigame } from '@ui/minigames/views/counting-bench';
import { t } from '@content/strings/index';
import { feel } from '@tuning/index';

function task(itemKind: string): ValidatedTaskInstance {
  return {
    instanceId: 'water-count:1.0.0:1',
    templateId: 'water-count',
    templateVersion: '1.0.0',
    generatorBuild: 'test',
    seed: 1,
    intent: {
      cueItemId: 'count.5#story',
      atomId: 'count.5',
      familyId: 'fam.count',
      // Themed rung on purpose: this file pins "props follow the words" at
      // the rungs that SHOW the fiction. The neutral rung (plain counters +
      // bridge line) is pinned by representation-fading.test.ts.
      promptForm: 'story',
      targetRepresentation: 'pictorial',
      stage: 'R0',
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
    variables: { total: 5 },
    canonicalExpression: '5',
    canonicalAnswer: 5,
    acceptedEquivalents: ['5'],
    representation: 'pictorial',
    symbolicAlongside: false,
    unknownSlot: 'total',
    countVisible: true,
    promptTextKey: undefined,
    promptSlots: {},
    scenarioBinding: { itemKind, onScreenCounts: {} },
    minigameId: 'numeric',
    demands: { load: 1 },
    interactionDemand: 'tap',
    difficultyBand: 1,
    predictedDifficulty: { value: 0.3, se: 1, provisional: true },
    contextFamily: 'water-count',
    contentHash: 'xyz',
  } as unknown as ValidatedTaskInstance;
}

function makeHost(): MinigameHost {
  const root = document.createElement('div');
  document.body.appendChild(root);
  const noop = () => undefined;
  return {
    root,
    audio: {
      speak: () => Promise.resolve(),
      speakText: () => Promise.resolve(),
      cancel: noop,
      attachHoldToHear: noop,
    },
    cues: new Proxy({}, { get: () => noop }) as MinigameHost['cues'],
    t,
    reducedMotion: true,
    tapToPlace: false,
  } as unknown as MinigameHost;
}

const cb = {
  onCommit: () => undefined,
  onErrorClassified: () => undefined,
  onHintRequested: () => undefined,
  onExit: () => undefined,
  onDecline: () => undefined,
};

describe('counting bench — fiction follows the item kind', () => {
  it('restores the chosen carrots and counts each only once', () => {
    const host = makeHost();
    const handle = countingBenchMinigame.mount(task('carrot-piece'), host, cb);
    host.root.querySelectorAll<HTMLButtonElement>('.cb-item')[3]!.click();
    const saved = handle.serialize();
    handle.destroy();
    const resumed = countingBenchMinigame.mount(task('carrot-piece'), host, cb, saved);
    const placed = host.root.querySelector<HTMLButtonElement>('.cb-basket .cb-item')!;
    expect(placed.getAttribute('aria-label')).toBe('Item 4');
    placed.click();
    expect(resumed.serialize()).toEqual({ value: 1, countedItems: [3] });
    resumed.destroy();
  });

  it('rebuilds the basket for a tally saved by an older version', () => {
    const host = makeHost();
    const handle = countingBenchMinigame.mount(task('carrot-piece'), host, cb, { value: 2 });
    expect(host.root.querySelectorAll('.cb-basket .cb-item')).toHaveLength(2);
    expect(host.root.querySelectorAll('.cb-bench .cb-item')).toHaveLength(3);
    expect(handle.serialize()).toEqual({ value: 2, countedItems: [0, 1] });
    handle.destroy();
  });

  // N-80: a scoop, dipper or jug is a measure. The tool is shown once and the
  // count is poured into the vessel; no pile of scoops is ever drawn.
  const level = (host: MinigameHost, sel: string): number =>
    Number(host.root.querySelector<HTMLElement>(sel)!.dataset.level);
  const pour = (host: MinigameHost): void => host.root.querySelector<HTMLButtonElement>('.cb-pour')!.click();

  it('a scoop task shows one scoop, a feed bin and a bowl, never a pile of scoops', () => {
    const host = makeHost();
    countingBenchMinigame.mount(task('scoop'), host, cb);
    expect(host.root.querySelectorAll('.mg-piece')).toHaveLength(0);
    const tools = [...host.root.querySelectorAll<HTMLElement>('.mv-tool')];
    expect(tools).toHaveLength(1);
    expect(tools[0]!.innerHTML).toContain('M5 8h14l-2 11H7L5 8z');
    expect(tools[0]!.innerHTML).toContain(feel.palette.feedPellet);
    // The bin holds all five, one graduation each; the bowl is empty.
    expect(level(host, '.cb-source-vessel')).toBe(5);
    expect(host.root.querySelectorAll('.cb-source-vessel .mv-marks line')).toHaveLength(5);
    expect(level(host, '.cb-basket .mv-vessel')).toBe(0);
  });

  it('each pour moves one unit from the bin to the bowl, and the tag says how many', () => {
    const host = makeHost();
    const handle = countingBenchMinigame.mount(task('scoop'), host, cb);
    pour(host);
    pour(host);
    expect(level(host, '.cb-source-vessel')).toBe(3);
    expect(level(host, '.cb-basket .mv-vessel')).toBe(2);
    expect(host.root.querySelector('.cb-basket .mv-tag')!.textContent).toBe('2');
    // A bowl is graduated to ten: one mark per unit, so the picture shows the number.
    expect(host.root.querySelectorAll('.cb-basket .mv-vessel:first-child .mv-marks line')).toHaveLength(10);
    expect(handle.serialize()).toEqual({ value: 2, countedItems: [0, 1] });
    for (let i = 0; i < 5; i++) pour(host);
    expect(handle.serialize()).toEqual({ value: 5, countedItems: [0, 1, 2, 3, 4] });
    expect(host.root.querySelector<HTMLButtonElement>('.cb-pour')!.disabled).toBe(true);
    handle.destroy();
  });

  it('restores poured scoops, including a tally saved by an older version', () => {
    const host = makeHost();
    const handle = countingBenchMinigame.mount(task('scoop'), host, cb, { value: 2 });
    expect(level(host, '.cb-basket .mv-vessel')).toBe(2);
    expect(level(host, '.cb-source-vessel')).toBe(3);
    pour(host);
    const saved = handle.serialize();
    expect(saved).toEqual({ value: 3, countedItems: [0, 1, 2] });
    handle.destroy();
    const resumed = countingBenchMinigame.mount(task('scoop'), host, cb, saved);
    expect(level(host, '.cb-basket .mv-vessel')).toBe(3);
    expect(resumed.serialize()).toEqual(saved);
    resumed.destroy();
  });

  it('draws water as a dipper and a barrel of water, feed as a scoop and a bin of feed', () => {
    const feedHost = makeHost();
    countingBenchMinigame.mount(task('scoop'), feedHost, cb);
    const waterHost = makeHost();
    countingBenchMinigame.mount(task('water-scoop'), waterHost, cb);
    const jugHost = makeHost();
    countingBenchMinigame.mount(task('jug'), jugHost, cb);

    const art = (host: MinigameHost) => host.root.querySelector<HTMLElement>('.mv-tool')!.innerHTML;
    expect(art(waterHost)).toContain(feel.palette.water);
    expect(art(waterHost)).not.toContain(feel.palette.feedPellet);
    expect(art(jugHost)).toContain(feel.palette.enamel);
    expect(art(feedHost)).not.toContain(feel.palette.water);
    expect(new Set([art(feedHost), art(waterHost), art(jugHost)]).size).toBe(3);
    expect(waterHost.root.querySelector('.mv-vessel--barrel.mv-vessel--water')).not.toBeNull();
    expect(feedHost.root.querySelector('.mv-vessel--bin.mv-vessel--feed')).not.toBeNull();
    expect(feedHost.root.querySelector('.mv-vessel--water')).toBeNull();
  });

  it('draws a carrot as a carrot, not the feed disc, and straw as a bundle, not the plain dot', () => {
    const carrotHost = makeHost();
    countingBenchMinigame.mount(task('carrot-piece'), carrotHost, cb);
    const strawHost = makeHost();
    countingBenchMinigame.mount(task('straw-bundle'), strawHost, cb);

    const carrot = carrotHost.root.querySelector<HTMLButtonElement>('.mg-piece')!.innerHTML;
    expect(carrot).toContain(feel.palette.carrot);
    expect(carrot).toContain(feel.palette.carrotLeaf);
    const straw = strawHost.root.querySelector<HTMLButtonElement>('.mg-piece')!.innerHTML;
    expect(straw).toContain(feel.palette.twine);
    expect(straw).not.toContain(`fill="${feel.palette.uiInk}"`);
  });

  it('renders egg-themed pieces for an egg-count task — different art from a scoop', () => {
    const host = makeHost();
    countingBenchMinigame.mount(task('egg'), host, cb);

    const pieces = [...host.root.querySelectorAll<HTMLButtonElement>('.mg-piece')];
    expect(pieces).toHaveLength(5);
    for (const piece of pieces) {
      expect(piece.innerHTML).not.toContain('M5 8h14l-2 11H7L5 8z');
      expect(piece.innerHTML).toContain('a6 6 0 0 1-12 0');
    }
  });

  it('speaks the pieces word in the chrome, and never says "basket" over a scene that draws none', () => {
    const host = makeHost();
    countingBenchMinigame.mount(task('carrot-piece'), host, cb);

    const labels = [...host.root.querySelectorAll('.cb-label')].map((el) => el.textContent ?? '');
    expect(labels.some((text) => text.includes('carrots'))).toBe(true);
    for (const text of labels) {
      expect(text.toLowerCase()).not.toContain('basket');
    }
  });

  it('a measure names its source and its tool, and still never says "basket"', () => {
    const host = makeHost();
    countingBenchMinigame.mount(task('scoop'), host, cb);
    const labels = [...host.root.querySelectorAll('.cb-label')].map((el) => el.textContent ?? '');
    expect(labels).toContain('The feed bin');
    expect(host.root.querySelector('.cb-pour')!.textContent).toBe('Tip a scoop in');
    for (const text of labels) expect(text.toLowerCase()).not.toContain('basket');
  });
});
