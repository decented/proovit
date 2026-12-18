/**
 * The flat views draw their items from the shared item-art source (N-10):
 * tens-frame cells, tray-tens cells, balance-scale pans and the egg stall show
 * the real thing, and the neutral rung still shows only the plain counter.
 *
 * @vitest-environment jsdom
 */

import { describe, expect, it } from 'vitest';
import type { ValidatedTaskInstance } from '@core/types';
import type { MinigameHost } from '@ui/minigames/contract';
import { tensFrameMinigame } from '@ui/minigames/views/tens-frame';
import { trayTensMinigame } from '@ui/minigames/views/tray-tens';
import { balanceScaleMinigame } from '@ui/minigames/views/balance-scale';
import { createFarmStall } from '@ui/overlays/farmStall';
import { t } from '@content/strings/index';
import { feel } from '@tuning/index';

function task(
  minigameId: string,
  itemKind: string,
  variables: Record<string, number>,
  unknownSlot: string,
  representation = 'pictorial',
): ValidatedTaskInstance {
  return {
    instanceId: 'art:1.0.0:1',
    templateId: 'art',
    templateVersion: '1.0.0',
    generatorBuild: 'test',
    seed: 1,
    intent: {
      cueItemId: 'count.5#story', atomId: 'count.5', familyId: 'fam.count', promptForm: 'story',
      targetRepresentation: representation, stage: 'R0', purpose: 'due', schedulerReason: 'test',
      selectionReasonCodes: [], predictedRecall: null, previousIntervalSeconds: null,
      contextNovelty: 'practised', isBridgeItem: false, isDelayedCheck: false,
    },
    locale: 'en-GB', variables, canonicalExpression: '1', canonicalAnswer: 1, acceptedEquivalents: ['1'],
    representation, symbolicAlongside: false, unknownSlot, countVisible: false,
    promptTextKey: undefined, promptSlots: {}, scenarioBinding: { itemKind, onScreenCounts: {} },
    minigameId, demands: { load: 1 }, interactionDemand: 'tap', difficultyBand: 1,
    predictedDifficulty: { value: 0.3, se: 1, provisional: true }, contextFamily: 'art', contentHash: 'x',
  } as unknown as ValidatedTaskInstance;
}

function makeHost(): MinigameHost {
  const root = document.createElement('div');
  document.body.appendChild(root);
  const noop = () => undefined;
  return {
    root,
    audio: { speak: () => Promise.resolve(), speakText: () => Promise.resolve(), cancel: noop, attachHoldToHear: noop },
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

describe('flat views draw items from the shared item art', () => {
  it('tens-frame cells show carrots as carrots, jugs as jugs', () => {
    for (const [kind, colour] of [['carrot-piece', feel.palette.carrot], ['jug', feel.palette.enamel]] as const) {
      const host = makeHost();
      tensFrameMinigame.mount(task('tens-frame', kind, { capacity: 10, have: 6, missing: 4 }, 'missing'), host, cb);
      const icons = [...host.root.querySelectorAll('.tf-cell-icon')];
      expect(icons.length).toBeGreaterThan(0);
      for (const icon of icons) expect(icon.innerHTML, kind).toContain(colour);
    }
  });

  it('tray-tens filled cells hold the item; empty cells stay empty cups', () => {
    const host = makeHost();
    trayTensMinigame.mount(task('tray-tens', 'carrot-piece', { trays: 1, loose: 3, total: 13 }, 'total'), host, cb);
    const filled = [...host.root.querySelectorAll('.tt-cell--filled')];
    const empty = [...host.root.querySelectorAll('.tt-cell:not(.tt-cell--filled)')];
    expect(filled).toHaveLength(13);
    expect(empty).toHaveLength(7);
    for (const cell of filled) expect(cell.innerHTML).toContain(feel.palette.carrot);
    for (const cell of empty) expect(cell.querySelector('svg')).toBeNull();
  });

  it('tray-tens shows the plain counter at the neutral rung', () => {
    const host = makeHost();
    trayTensMinigame.mount(
      task('tray-tens', 'carrot-piece', { trays: 1, loose: 3, total: 13 }, 'total', 'neutral-manipulative'),
      host,
      cb,
    );
    const filled = [...host.root.querySelectorAll('.tt-cell--filled')];
    expect(filled.length).toBeGreaterThan(0);
    for (const cell of filled) {
      expect(cell.innerHTML).toContain(`r="7"`);
      expect(cell.innerHTML).toContain(feel.palette.uiInk);
      expect(cell.innerHTML).not.toContain(feel.palette.carrot);
    }
  });

  it('balance-scale pans carry filled item art, not outline glyphs', () => {
    const host = makeHost();
    balanceScaleMinigame.mount(task('balance-scale', 'egg', { leftCount: 2, rightCount: 3 }, 'heavier'), host, cb);
    const bags = [...host.root.querySelectorAll('.bs-pan-bags svg')];
    expect(bags.length).toBe(5);
    for (const bag of bags) expect(bag.outerHTML).toContain(feel.palette.chickenWhite);
  });

  it.each([4, 6, 8, 12, 17, 24])('the stall offers only full boxes from %i eggs', count => {
    const sales: number[] = [];
    const noop = () => undefined;
    const stall = createFarmStall({
      eggs: count,
      pricePerEggMinor: 30,
      currency: { format: (n: number) => `${n}p` } as never,
      audio: { speak: () => Promise.resolve(), speakText: () => Promise.resolve(), cancel: noop, attachHoldToHear: noop } as never,
      onSell: size => sales.push(size),
      onExit: noop,
    });
    const eggs = stall.el.querySelectorAll('.la-stall-basket svg');
    expect(eggs).toHaveLength(count);
    expect(stall.el.querySelectorAll('.la-stall-carton')).toHaveLength(Math.floor(count / 6));
    expect(stall.el.querySelectorAll('.la-stall-loose svg')).toHaveLength(count % 6);
    for (const button of stall.el.querySelectorAll<HTMLButtonElement>('.la-row button')) button.click();
    expect(sales).toEqual([6, 12].filter(size => size <= count));
    for (const egg of eggs) expect(egg.outerHTML).toContain(feel.palette.chickenWhite);
    stall.destroy();
  });
});
