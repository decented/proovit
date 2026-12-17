/**
 * The flat jobs are places with real things in them: the bench, basket,
 * tens-frame and tray views show EXACTLY the logical number of item pictures
 * before, during and after every move (motion on and reduced), the hops leave
 * no transform or pending animation behind, themed pieces carry no tile while
 * the neutral rung keeps its plain one, and every vessel is its own picture.
 *
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Representation, ValidatedTaskInstance } from '@core/types';
import type { MinigameHost } from '@ui/minigames/contract';
import { countingBenchMinigame } from '@ui/minigames/views/counting-bench';
import { basketPlannerMinigame } from '@ui/minigames/views/basket-planner';
import { tensFrameMinigame } from '@ui/minigames/views/tens-frame';
import { trayTensMinigame } from '@ui/minigames/views/tray-tens';
import { createPiece } from '@ui/minigames/shared/piece-factory';
import { ensureMinigameStyles } from '@ui/minigames/shared/styles';
import {
  VESSEL_KINDS,
  buildVessel,
  vesselKindFor,
  vesselLayers,
  vesselSize,
} from '@ui/minigames/shared/vessel-art';
import { MAX_HOP_MS, cancelHop, cueForKind, createHopCues, hopFrom, isHopping } from '@ui/minigames/shared/hop-fx';
import { t, catalogue } from '@content/strings/index';

// ---------------------------------------------------------------------------
// Fakes: jsdom has no Web Animations and no layout, so both are stood in for.
// ---------------------------------------------------------------------------

class FakeAnimation {
  onfinish: (() => void) | null = null;
  oncancel: (() => void) | null = null;
  constructor(
    readonly frames: Keyframe[],
    readonly duration: number,
  ) {}
}
const live = new Set<FakeAnimation>();
const started: FakeAnimation[] = [];
function finishAll(): void {
  for (const a of [...live]) {
    live.delete(a);
    a.onfinish?.();
  }
}

const realAnimate = (Element.prototype as { animate?: unknown }).animate;
const realRect = Element.prototype.getBoundingClientRect;

beforeEach(() => {
  live.clear();
  started.length = 0;
  (Element.prototype as unknown as { animate: unknown }).animate = function (
    this: Element,
    frames: Keyframe[],
    opts: { duration: number },
  ) {
    const a = new FakeAnimation(frames, opts.duration);
    const cancel = a as unknown as { cancel: () => void };
    cancel.cancel = () => {
      if (live.delete(a)) a.oncancel?.();
    };
    live.add(a);
    started.push(a);
    return a as unknown as Animation;
  };
  // A box that depends on where the element stands, so a move changes it.
  Element.prototype.getBoundingClientRect = function (this: Element): DOMRect {
    const inVessel = this.closest('.vsl-load, .bp-basket') !== null;
    const index = this.parentElement ? [...this.parentElement.children].indexOf(this as Element) : 0;
    const left = (inVessel ? 600 : 40) + index * 70;
    const top = inVessel ? 380 : 120;
    return { left, top, width: 64, height: 64, right: left + 64, bottom: top + 64, x: left, y: top, toJSON: () => ({}) } as DOMRect;
  };
  document.body.innerHTML = '';
});
afterEach(() => {
  (Element.prototype as unknown as { animate: unknown }).animate = realAnimate;
  Element.prototype.getBoundingClientRect = realRect;
  vi.useRealTimers();
});

// ---------------------------------------------------------------------------
// Harness
// ---------------------------------------------------------------------------

function makeHost(reducedMotion: boolean): MinigameHost & { cueLog: string[] } {
  const root = document.createElement('div');
  document.body.appendChild(root);
  const noop = () => undefined;
  const cueLog: string[] = [];
  return {
    root,
    audio: { speak: () => Promise.resolve(), speakText: () => Promise.resolve(), cancel: noop, attachHoldToHear: noop },
    cues: new Proxy(
      { animal: (id: string) => cueLog.push(id) },
      { get: (target, key) => (key in target ? (target as Record<string | symbol, unknown>)[key] : noop) },
    ) as unknown as MinigameHost['cues'],
    t,
    reducedMotion,
    tapToPlace: false,
    cueLog,
  } as unknown as MinigameHost & { cueLog: string[] };
}

const cb = {
  onCommit: () => undefined,
  onErrorClassified: () => undefined,
  onHintRequested: () => undefined,
  onExit: () => undefined,
  onDecline: () => undefined,
};

function makeTask(shape: {
  itemKind: string;
  minigameId: string;
  variables: Record<string, number>;
  unknownSlot: string;
  answer: number;
  representation?: Representation;
  containerKind?: string;
  countVisible?: boolean;
}): ValidatedTaskInstance {
  const representation = shape.representation ?? 'pictorial';
  return {
    instanceId: 'flat:1.0.0:1',
    templateId: 'flat',
    templateVersion: '1.0.0',
    generatorBuild: 'test',
    seed: 1,
    intent: {
      cueItemId: 'count.5#story', atomId: 'count.5', familyId: 'fam.count', promptForm: 'story',
      targetRepresentation: representation, stage: 'R0', purpose: 'due', schedulerReason: 'test',
      selectionReasonCodes: [], predictedRecall: null, previousIntervalSeconds: null,
      contextNovelty: 'practised', isBridgeItem: false, isDelayedCheck: false,
    },
    locale: 'en-GB',
    variables: shape.variables,
    canonicalExpression: String(shape.answer),
    canonicalAnswer: shape.answer,
    acceptedEquivalents: [String(shape.answer)],
    representation,
    symbolicAlongside: false,
    unknownSlot: shape.unknownSlot,
    countVisible: shape.countVisible ?? false,
    promptTextKey: undefined,
    promptSlots: {},
    scenarioBinding: { itemKind: shape.itemKind, containerKind: shape.containerKind, onScreenCounts: {} },
    minigameId: shape.minigameId,
    demands: { load: 1 },
    interactionDemand: 'tap',
    difficultyBand: 1,
    predictedDifficulty: { value: 0.3, se: 1, provisional: true },
    contextFamily: 'flat',
    contentHash: 'x',
  } as unknown as ValidatedTaskInstance;
}

const countTask = (total: number, itemKind = 'carrot-piece', representation: Representation = 'pictorial', containerKind?: string) =>
  makeTask({
    itemKind, minigameId: 'numeric', variables: { total }, unknownSlot: 'total', answer: total,
    countVisible: true, representation, containerKind,
  });

/** Every item picture on screen: one svg inside each piece. */
const pictures = (root: HTMLElement): number =>
  [...root.querySelectorAll('.mg-piece')].filter((p) => p.querySelectorAll('svg').length === 1).length;
const pieces = (root: HTMLElement): number => root.querySelectorAll('.mg-piece').length;
const noResidue = (root: HTMLElement): void => {
  expect(live.size, 'pending animations').toBe(0);
  for (const el of root.querySelectorAll<HTMLElement>('*')) {
    expect(el.style.transform, el.className).toBe('');
    expect(isHopping(el)).toBe(false);
  }
};

// ---------------------------------------------------------------------------
// hop-fx
// ---------------------------------------------------------------------------

describe('hop-fx', () => {
  const box = (left: number, top: number): DOMRect =>
    ({ left, top, width: 64, height: 64, right: left + 64, bottom: top + 64, x: left, y: top, toJSON: () => ({}) }) as DOMRect;

  it('does nothing under reduced motion', () => {
    const el = document.createElement('button');
    document.body.appendChild(el);
    expect(hopFrom(el, box(500, 500), { reduced: true })).toBeNull();
    expect(started).toHaveLength(0);
  });

  it('runs one short arc with a landing squash and leaves nothing behind', () => {
    const el = document.createElement('button');
    document.body.appendChild(el);
    const anim = hopFrom(el, box(500, 500), { reduced: false, durationMs: 9999 });
    expect(anim).not.toBeNull();
    expect(started[0]!.duration).toBeLessThanOrEqual(MAX_HOP_MS);
    expect(started[0]!.frames.some((f) => String(f.transform).includes('scale(1.12, 0.86)'))).toBe(true);
    expect(isHopping(el)).toBe(true);
    finishAll();
    expect(isHopping(el)).toBe(false);
    expect(el.style.transform).toBe('');
  });

  it('a new hop takes over from an interrupted one', () => {
    const el = document.createElement('button');
    document.body.appendChild(el);
    hopFrom(el, box(500, 500), { reduced: false });
    hopFrom(el, box(300, 100), { reduced: false });
    expect(started).toHaveLength(2);
    expect(live.size).toBe(1);
    cancelHop(el);
    expect(live.size).toBe(0);
  });

  it('picks the landing sound by what the item is, at most one per 80 ms', () => {
    expect(cueForKind('egg')).toBe('stage.place.shell');
    expect(cueForKind('carrot-piece')).toBe('stage.place.root');
    expect(cueForKind('water-scoop')).toBe('stage.place.water');
    expect(cueForKind('scoop')).toBe('stage.place.metal');
    expect(cueForKind('straw-bundle')).toBe('stage.place.soft');
    const host = makeHost(false);
    const cues = createHopCues(host);
    cues.land('egg');
    cues.land('egg');
    cues.named('mg.deal');
    expect(host.cueLog).toEqual(['stage.place.shell']);
  });

  it('has captions for the new cues', () => {
    expect(catalogue['caption.cue.animal.mg.deal']?.text).toBe('(set down)');
    expect(catalogue['caption.cue.animal.mg.tray']?.text).toBe('(a tray fills)');
  });
});

// ---------------------------------------------------------------------------
// Pieces: no tile at the themed rungs
// ---------------------------------------------------------------------------

describe('pieces', () => {
  it('themed pieces have no tile; the neutral rung keeps its plain one', () => {
    const host = makeHost(true);
    ensureMinigameStyles();
    const themed = createPiece({ cls: 'egg', kind: 'egg', labelKey: 'minigame.piece.egg', host });
    const neutral = createPiece({ cls: 'neutral', kind: 'neutral', labelKey: 'minigame.piece.egg', host });
    expect(themed.classList.contains('mg-piece--item')).toBe(true);
    expect(neutral.classList.contains('mg-piece--item')).toBe(false);
    const css = document.getElementById('mg-styles')!.textContent!;
    const rule = (sel: string): string => new RegExp(`${sel.replace(/[.[\]]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
    expect(rule('.mg-piece--item')).toContain('background: none');
    expect(rule('.mg-piece--item')).toContain('border-color: transparent');
    expect(rule('.mg-piece')).toContain('background: #ffffff');
    expect(rule('.mg-piece')).toContain('border: 1px solid');
  });

  it('the views draw themed pieces untiled and neutral ones tiled', () => {
    const themedHost = makeHost(true);
    countingBenchMinigame.mount(countTask(4, 'egg'), themedHost, cb);
    for (const p of themedHost.root.querySelectorAll('.mg-piece')) expect(p.classList.contains('mg-piece--item')).toBe(true);
    const neutralHost = makeHost(true);
    countingBenchMinigame.mount(countTask(4, 'egg', 'neutral-manipulative'), neutralHost, cb);
    for (const p of neutralHost.root.querySelectorAll('.mg-piece')) expect(p.classList.contains('mg-piece--item')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Vessels
// ---------------------------------------------------------------------------

describe('vessel art', () => {
  it('every vessel kind renders two layers and differs from the others', () => {
    const seen = new Set<string>();
    for (const kind of VESSEL_KINDS) {
      const { root, load } = buildVessel(kind, 6, 64, 600);
      expect(root.dataset.vessel).toBe(kind);
      expect(root.querySelector('svg.vsl-back path, svg.vsl-back rect, svg.vsl-back ellipse'), kind).not.toBeNull();
      expect(root.querySelector('svg.vsl-front path, svg.vsl-front rect, svg.vsl-front circle'), kind).not.toBeNull();
      // The pieces' place sits between the two layers.
      const order = [...root.children].map((c) => c.getAttribute('class'));
      expect(order, kind).toEqual(['vsl-back', 'vsl-load', 'vsl-front']);
      expect(load.parentElement).toBe(root);
      seen.add(root.innerHTML);
      const layers = vesselLayers(kind, 300, 160);
      expect(layers.back.length).toBeGreaterThan(200);
      expect(layers.front.length).toBeGreaterThan(200);
    }
    expect(seen.size).toBe(VESSEL_KINDS.length);
  });

  it('a vessel is as big as its pieces need, never stretched', () => {
    for (const kind of VESSEL_KINDS) {
      const few = vesselSize(kind, 3, 64, 900);
      const many = vesselSize(kind, 18, 64, 900);
      expect(many.h, kind).toBeGreaterThan(few.h);
      expect(many.cols * many.rows, kind).toBeGreaterThanOrEqual(18);
    }
  });

  it('the vessel agrees with the noun', () => {
    expect(vesselKindFor('bowl')).toBe('bowl');
    expect(vesselKindFor('trough')).toBe('trough');
    expect(vesselKindFor('barrow')).toBe('barrow');
    expect(vesselKindFor('pail')).toBe('pail');
    expect(vesselKindFor('bucket')).toBe('bucket');
    expect(vesselKindFor('basket', 'scoop')).toBe('basket');
    expect(vesselKindFor('basket', 'egg', true)).toBe('nest');
  });

  it('draws the bowl a prompt names even where the template authors no vessel', () => {
    const host = makeHost(true);
    countingBenchMinigame.mount(
      { ...countTask(5), promptTextKey: 'tasks.counting.carrots.total' } as ValidatedTaskInstance,
      host,
      cb,
    );
    // (the prompt string lives in the task catalogue; without it the item implies a bucket)
    expect(host.root.querySelector('.cb-basket')).not.toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Counting bench
// ---------------------------------------------------------------------------

describe.each([[false], [true]])('counting bench (reduced motion: %s)', (reduced) => {
  it.each([[3], [5], [12]])('shows exactly %i pictures before, during and after moves', (total) => {
    const host = makeHost(reduced);
    const handle = countingBenchMinigame.mount(countTask(total, 'egg', 'pictorial', 'basket'), host, cb);
    const root = host.root;
    expect(pictures(root)).toBe(total);
    expect(pieces(root)).toBe(total);
    const bench = () => root.querySelectorAll('.cb-bench .cb-item').length;
    const vessel = () => root.querySelectorAll('.cb-basket .cb-item').length;
    expect(bench()).toBe(total);
    const take = Math.min(3, total);
    for (let i = 0; i < take; i++) {
      root.querySelector<HTMLButtonElement>('.cb-bench .cb-item')!.click();
      // During: the move is already logical and nothing was added or lost.
      expect(pictures(root)).toBe(total);
      expect(vessel()).toBe(i + 1);
      expect(bench()).toBe(total - i - 1);
      expect(root.querySelectorAll('.cb-bench .cb-slot').length).toBe(total);
    }
    expect(started.length).toBe(reduced ? 0 : take);
    expect((handle.serialize() as { value: number }).value).toBe(take);
    // Touching one that is already counted never undoes the count.
    root.querySelector<HTMLButtonElement>('.cb-basket .cb-item')!.click();
    expect(vessel()).toBe(take);
    expect(bench()).toBe(total - take);
    expect(pictures(root)).toBe(total);
    finishAll();
    expect(pictures(root)).toBe(total);
    noResidue(root);
    handle.destroy();
  });

  it('plays the item landing cue by kind', () => {
    const host = makeHost(reduced);
    countingBenchMinigame.mount(countTask(3, 'egg', 'pictorial', 'basket'), host, cb);
    host.root.querySelector<HTMLButtonElement>('.cb-bench .cb-item')!.click();
    expect(host.cueLog).toEqual(['stage.place.shell']);
  });
});

// ---------------------------------------------------------------------------
// Basket planner
// ---------------------------------------------------------------------------

describe.each([[false], [true]])('basket planner (reduced motion: %s)', (reduced) => {
  it.each([[12, 4, 3], [6, 2, 3], [18, 6, 3]])('%i items in %i baskets: every item visible, before, during and after the deal', async (total, groups, per) => {
    vi.useFakeTimers();
    const host = makeHost(reduced);
    const task = makeTask({
      itemKind: 'egg', minigameId: 'basket-planner', variables: { total, groups, perGroup: per },
      unknownSlot: 'groups', answer: groups, containerKind: 'basket',
    });
    const handle = basketPlannerMinigame.mount(task, host, cb);
    const root = host.root;
    expect(pictures(root)).toBe(total);
    expect(pieces(root)).toBe(total);
    // The empty shelf is a plank, not a stray dash.
    expect(root.querySelector('.bp-tier--empty')).not.toBeNull();
    const add = [...root.querySelectorAll('button')].find((b) => b.textContent?.includes('+ basket'))!;
    for (let i = 0; i < groups; i++) {
      add.click();
      expect(pictures(root)).toBe(total);
    }
    expect(root.querySelectorAll('.bp-basket')).toHaveLength(groups);
    for (const b of root.querySelectorAll<HTMLElement>('.bp-basket')) expect(b.dataset.vessel).toBe('basket');
    const share = [...root.querySelectorAll('button')].find((b) => b.textContent?.includes('Share them out'))!;
    share.click();
    for (let step = 0; step < total + 2; step++) {
      await vi.advanceTimersByTimeAsync(150);
      expect(pictures(root)).toBe(total);
      expect(pieces(root)).toBe(total);
    }
    await vi.advanceTimersByTimeAsync(1500);
    // After: all of them sit in a basket, three to each, none on the bench.
    expect(root.querySelectorAll('.bp-basket .mg-piece')).toHaveLength(total);
    expect(root.querySelectorAll('.bp-bench .mg-piece')).toHaveLength(0);
    for (const b of root.querySelectorAll('.bp-basket')) expect(b.querySelectorAll('.mg-piece')).toHaveLength(per);
    finishAll();
    expect(pictures(root)).toBe(total);
    noResidue(root);
    handle.destroy();
  });

  it('plays the deal cue, no more than one per 80 ms', async () => {
    vi.useFakeTimers();
    const host = makeHost(reduced);
    const task = makeTask({
      itemKind: 'egg', minigameId: 'basket-planner', variables: { total: 6, groups: 2, perGroup: 3 },
      unknownSlot: 'groups', answer: 2, containerKind: 'basket',
    });
    basketPlannerMinigame.mount(task, host, cb);
    const add = [...host.root.querySelectorAll('button')].find((b) => b.textContent?.includes('+ basket'))!;
    add.click();
    add.click();
    await vi.advanceTimersByTimeAsync(100);
    host.cueLog.length = 0;
    [...host.root.querySelectorAll('button')].find((b) => b.textContent?.includes('Share them out'))!.click();
    await vi.advanceTimersByTimeAsync(2000);
    expect(host.cueLog.length).toBeGreaterThan(0);
    expect(host.cueLog.every((c) => c === 'mg.deal')).toBe(true);
  });
});

describe('basket planner vessels', () => {
  it('draws the vessel the template names, and its noun agrees', () => {
    for (const [container, itemKind] of [['bucket', 'scoop'], ['pail', 'water-scoop'], ['barrow', 'straw-bundle'], ['basket', 'egg']] as const) {
      const host = makeHost(true);
      basketPlannerMinigame.mount(
        makeTask({
          itemKind, minigameId: 'basket-planner', variables: { total: 6, groups: 2, perGroup: 3 },
          unknownSlot: 'perGroup', answer: 3, containerKind: container,
        }),
        host,
        cb,
      );
      const baskets = [...host.root.querySelectorAll<HTMLElement>('.bp-basket')];
      expect(baskets.length).toBe(2);
      for (const b of baskets) {
        expect(b.dataset.container).toBe(container);
        expect(b.dataset.vessel).toBe(container);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Tens frame
// ---------------------------------------------------------------------------

describe.each([[false], [true]])('tens frame (reduced motion: %s)', (reduced) => {
  it.each([[10, 6], [10, 3], [20, 13], [12, 8]])('a frame of %i with %i in shows the right number of items', (capacity, have) => {
    const host = makeHost(reduced);
    const missing = capacity - have;
    const handle = tensFrameMinigame.mount(
      makeTask({
        itemKind: 'egg', minigameId: 'tens-frame', variables: { capacity, have, missing },
        unknownSlot: 'missing', answer: missing,
      }),
      host,
      cb,
    );
    const root = host.root;
    const shown = () => root.querySelectorAll('.tf-cell--have, .tf-cell--filled').length;
    const logical = () => (handle.serialize() as { state: { filled: number } }).state.filled + have;
    expect(root.querySelectorAll('.tf-cell')).toHaveLength(capacity);
    expect(shown()).toBe(have);
    const empty = [...root.querySelectorAll<HTMLButtonElement>('.tf-cell:not(.tf-cell--have)')];
    for (const n of [1, Math.ceil(missing / 2), missing]) {
      empty[n - 1]!.click();
      expect(shown()).toBe(logical());
      expect(shown()).toBe(have + n);
    }
    finishAll();
    expect(shown()).toBe(logical());
    noResidue(root);
    handle.destroy();
  });

  it('draws the kit for the job', () => {
    for (const [kind, style] of [['egg', 'nest'], ['scoop', 'tray'], ['jug', 'crate'], ['straw-bundle', 'rack']] as const) {
      const host = makeHost(reduced);
      tensFrameMinigame.mount(
        makeTask({ itemKind: kind, minigameId: 'tens-frame', variables: { capacity: 10, have: 6, missing: 4 }, unknownSlot: 'missing', answer: 4 }),
        host,
        cb,
      );
      expect(host.root.querySelector(`.tf-frame--${style}`), kind).not.toBeNull();
    }
  });

  it('the headcount sign and question say what its story says; other kinds keep the frame wording', () => {
    const words = (kind: string, have: number) => {
      const host = makeHost(reduced);
      const handle = tensFrameMinigame.mount(
        makeTask({ itemKind: kind, minigameId: 'tens-frame', variables: { capacity: 10, have, missing: 10 - have }, unknownSlot: 'missing', answer: 10 - have }),
        host,
        cb,
      );
      const sign = host.root.querySelector('.tf-sign')!.textContent;
      const question = host.root.querySelector('.mg-answer label span')!.textContent;
      const commit = [...host.root.querySelectorAll('button')].map((x) => x.textContent ?? '').find((x) => /fills it|under the lamp/.test(x)) ?? null;
      handle.destroy();
      return { sign, question, commit };
    };
    for (const have of [1, 6, 8, 9]) {
      const story = t('tasks.brooder.headcount.missing', { have });
      const chicks = words('chick', have);
      expect(chicks.sign).toBe(`${have} under the lamp`);
      expect(chicks.question).toBe('How many are still out?');
      expect(chicks.commit).toContain('All back under the lamp');
      expect(story).toContain(chicks.sign);
      expect(story).toContain(chicks.question);
    }
    for (const kind of ['egg', 'grain-handful', 'jug', 'straw-bundle']) {
      const other = words(kind, 8);
      expect({ sign: other.sign, question: other.question }, kind).toEqual({ sign: '8 already in', question: 'How many more are needed?' });
      expect(other.commit, kind).toContain('That fills it');
    }
  });
});

// ---------------------------------------------------------------------------
// Tray tens
// ---------------------------------------------------------------------------

describe.each([[false], [true]])('tray tens (reduced motion: %s)', (reduced) => {
  const itemsIn = (root: HTMLElement) => root.querySelectorAll('.tt-cell--filled svg').length;

  it.each([[34], [14], [70]])('packing %i: trays and loose items are exactly what the steppers say', (total) => {
    const host = makeHost(reduced);
    const handle = trayTensMinigame.mount(
      makeTask({
        itemKind: 'egg', minigameId: 'tray-tens', variables: { total },
        unknownSlot: 'trays', answer: Math.floor(total / 10),
      }),
      host,
      cb,
    );
    const root = host.root;
    // The supply is a van with a number on it, never a heap of pictures.
    expect(root.querySelector('.tt-van')).not.toBeNull();
    expect(root.querySelector('.tt-van .tt-given')!.textContent).toContain(String(total));
    expect(root.querySelectorAll('.tt-van .mg-piece, .tt-van .tt-cell')).toHaveLength(0);
    expect(itemsIn(root)).toBe(0);
    const [, traysPlus, , loosePlus] = [...root.querySelectorAll<HTMLButtonElement>('.tt-stepper-btn')];
    for (let i = 1; i <= 4; i++) {
      traysPlus!.click();
      expect(root.querySelectorAll('.tt-tray:not(.tt-tray--current)')).toHaveLength(i);
      expect(itemsIn(root)).toBe(i * 10);
    }
    for (let i = 1; i <= 4; i++) {
      loosePlus!.click();
      expect(itemsIn(root)).toBe(40 + i);
      // The loose ones sit in their own part-filled tray.
      expect(root.querySelectorAll('.tt-tray--current .tt-cell--filled')).toHaveLength(i);
    }
    // Every tray has ten wells, in two fives.
    for (const tray of root.querySelectorAll('.tt-tray')) expect(tray.children).toHaveLength(10);
    finishAll();
    expect(itemsIn(root)).toBe(44);
    noResidue(root);
    handle.destroy();
  });

  it('a given pack shows exactly its trays and loose items', () => {
    const host = makeHost(reduced);
    trayTensMinigame.mount(
      makeTask({
        itemKind: 'jug', minigameId: 'tray-tens', variables: { trays: 3, loose: 4, total: 34 },
        unknownSlot: 'total', answer: 34,
      }),
      host,
      cb,
    );
    expect(host.root.querySelectorAll('.tt-cell--filled svg')).toHaveLength(34);
    expect(host.root.querySelectorAll('.tt-tray--crate')).toHaveLength(4);
  });

  it('draws a cell at least 22px wide for four trays at 1024', () => {
    const host = makeHost(reduced);
    trayTensMinigame.mount(
      makeTask({
        itemKind: 'egg', minigameId: 'tray-tens', variables: { total: 34 }, unknownSlot: 'trays', answer: 3,
      }),
      host,
      cb,
    );
    const stage = host.root.querySelector<HTMLElement>('.tt-scene')!;
    const px = parseInt(stage.style.getPropertyValue('--tt-cell'), 10);
    expect(px).toBeGreaterThanOrEqual(22);
  });
});
