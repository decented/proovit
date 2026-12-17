/**
 * "Fill it up" as a real pour (water-scene view).
 *
 * The motion is dressing. What these pin is the contract around it: the tap is
 * one unit and registers at once; the level settles flat at its true height
 * within the bound; nothing moves at rest; reduced motion keeps today's stepped
 * level; the target is never a special state; each material pours as itself.
 *
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ValidatedTaskInstance } from '@core/types';
import type { MinigameHandle, MinigameHost } from '@ui/minigames/contract';
import { rackPlaces, waterSceneMinigame } from '@ui/minigames/views/water-scene';
import { itemArt } from '@ui/minigames/shared/item-art';
import { createCueGate } from '@ui/minigames/shared/pour-fx';
import { PATCHES } from '@app/audio/cues';
import { shell as shellStrings } from '@content/strings/en-GB/shell';
import { t } from '@content/strings/index';
import { feel } from '@tuning/index';

const CAP = 12;
const START = 3;
const TARGET = 9;

function makeTask(itemKind: string, containerKind = 'trough', have = START): ValidatedTaskInstance {
  return {
    instanceId: 'pour:1.0.0:1',
    templateId: 'water-fill-bonds',
    templateVersion: '1.0.0',
    generatorBuild: 'test',
    seed: 1,
    intent: {
      cueItemId: 'bonds.to10.7plus3#story',
      atomId: 'bonds.to10.7plus3',
      familyId: 'fam.bonds.to10',
      promptForm: 'story',
      targetRepresentation: 'pictorial',
      stage: 'S1',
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
    variables: { capacity: CAP, have, target: TARGET, missing: TARGET - have },
    canonicalExpression: `${TARGET} - ${have}`,
    canonicalAnswer: TARGET - have,
    acceptedEquivalents: [String(TARGET - have)],
    representation: 'pictorial',
    symbolicAlongside: false,
    unknownSlot: 'missing',
    promptTextKey: 'minigame.fill.prompt.missing',
    promptSlots: {},
    scenarioBinding: { itemKind, containerKind, onScreenCounts: {} },
    minigameId: 'fill-to-capacity',
    demands: { motor: 1 },
    interactionDemand: 'tap',
    difficultyBand: 1,
    predictedDifficulty: { value: 0.3, se: 1, provisional: true },
    contextFamily: 'water-fill',
    contentHash: 'xyz',
  } as unknown as ValidatedTaskInstance;
}

interface Rig {
  host: MinigameHost;
  handle: MinigameHandle;
  cues: string[];
  root: HTMLElement;
  more(): void;
  less(): void;
  enough(): void;
  fill(): HTMLElement;
  mass(): HTMLElement;
  count(): string;
  buttons(): HTMLButtonElement[];
  layer(): HTMLElement | null;
}

function rig(itemKind: string, opts: { reduced: boolean; container?: string; task?: ValidatedTaskInstance }): Rig {
  const root = document.createElement('div');
  document.body.appendChild(root);
  const cues: string[] = [];
  const noop = () => undefined;
  const host = {
    root,
    audio: { speak: () => Promise.resolve(), speakText: () => Promise.resolve(), cancel: noop, attachHoldToHear: noop },
    cues: { animal: (id: string) => cues.push(id), correct: noop, gentleRetry: noop, purchase: noop, ui: noop },
    t,
    reducedMotion: opts.reduced,
    tapToPlace: false,
  } as unknown as MinigameHost;
  const handle = waterSceneMinigame.mount(opts.task ?? makeTask(itemKind, opts.container), host, {
    onCommit: vi.fn(),
    onErrorClassified: vi.fn(),
    onHintRequested: vi.fn(),
    onExit: vi.fn(),
    onDecline: vi.fn(),
  } as never);
  const buttons = () => [...root.querySelectorAll<HTMLButtonElement>('.water-controls button')];
  return {
    host, handle, cues, root,
    more: () => buttons()[1]!.click(),
    less: () => buttons()[0]!.click(),
    enough: () => buttons()[2]!.click(),
    fill: () => root.querySelector<HTMLElement>('.water-fill')!,
    mass: () => root.querySelector<HTMLElement>('.water-mass')!,
    count: () => root.querySelector('.water-count')!.textContent ?? '',
    buttons,
    layer: () => root.querySelector<HTMLElement>('.pour-layer'),
  };
}

/** Everything a child (or a screen reader, or the evidence) reads from the level. */
function readLevel(r: Rig): unknown {
  return {
    height: r.fill().style.height,
    count: r.count(),
    disabled: r.buttons().map((b) => b.disabled),
    state: JSON.stringify(r.handle.serialize()),
    ticks: [...r.root.querySelectorAll<HTMLElement>('.water-tick')].map((x) => x.style.bottom),
  };
}

const POUR_SELECTOR = '.pour-layer, .pour-actor, .pour-stream, .pour-bit, .pour-clip, .water-egg--in';

let rigs: Rig[] = [];
function track(r: Rig): Rig {
  rigs.push(r);
  return r;
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  for (const r of rigs) {
    r.handle.destroy();
    r.root.remove();
  }
  rigs = [];
  vi.useRealTimers();
  document.getElementById('water-scene-styles')?.remove();
});

describe('one tap is one unit, at once', () => {
  it('level, count, disabled states, serialised state and ticks match the reduced-motion view after every tap', () => {
    const motion = track(rig('water-scoop', { reduced: false }));
    const plain = track(rig('water-scoop', { reduced: true }));
    expect(readLevel(motion)).toEqual(readLevel(plain));
    // Mixed taps, including 10 rapid ones with no time passing between them.
    const taps = ['m', 'm', 'l', 'm', 'm', 'm', 'l', 'l', 'm', 'm', 'm', 'm', 'm', 'm', 'm', 'l', 'l', 'l', 'l', 'l', 'm', 'l', 'm'];
    for (const tap of taps) {
      for (const r of [motion, plain]) (tap === 'm' ? r.more : r.less)();
      expect(readLevel(motion)).toEqual(readLevel(plain));
    }
  });

  it('the fill height is the logical level the instant the tap lands', () => {
    const r = track(rig('jug', { reduced: false }));
    r.more();
    expect(r.fill().style.height).toBe(`${((START + 1) / CAP) * 100}%`);
    r.more();
    r.more();
    r.less();
    expect(r.fill().style.height).toBe(`${((START + 2) / CAP) * 100}%`);
  });
});

describe('settling', () => {
  const TAPS = ['m', 'm', 'm', 'l', 'm', 'm', 'm', 'm', 'm', 'm', 'm', 'm', 'm', 'l'];
  /** Run the taps on a fresh rig, let it settle, and report what is left over. */
  async function runAndSettle(kind: string, reduced: boolean): Promise<number> {
    const r = rig(kind, { reduced });
    for (const tap of TAPS) {
      (tap === 'm' ? r.more : r.less)();
      await vi.advanceTimersByTimeAsync(7);
    }
    await vi.advanceTimersByTimeAsync(feel.pour.settleMs + 20);
    const settledTimers = vi.getTimerCount();
    await vi.advanceTimersByTimeAsync(2000);
    // Nothing may appear after settling: the count only falls or holds.
    expect(vi.getTimerCount()).toBeLessThanOrEqual(settledTimers);
    const timers = vi.getTimerCount();
    r.handle.destroy();
    r.root.remove();
    return timers;
  }

  for (const kind of ['water-scoop', 'jug', 'scoop', 'grain-handful', 'straw-bundle', 'egg']) {
    it(`${kind}: lies flat at the true height within the bound, leaving nothing running`, async () => {
      expect(feel.pour.settleMs).toBeLessThan(600);
      const motion = track(rig(kind, { reduced: false }));
      for (const tap of TAPS) {
        (tap === 'm' ? motion.more : motion.less)();
        await vi.advanceTimersByTimeAsync(7);
      }
      // Something is in flight right after a tap...
      expect(motion.layer() ?? motion.root.querySelector('.water-egg--in')).not.toBeNull();
      const level = readLevel(motion) as { height: string };
      await vi.advanceTimersByTimeAsync(feel.pour.settleMs + 20);
      // ...and nothing is, once it has settled: flat, at exactly the logical height.
      expect(motion.fill().style.height).toBe(level.height);
      expect(motion.mass().style.transform).toBe('');
      expect(motion.root.querySelector(POUR_SELECTOR)).toBeNull();
      motion.handle.destroy();
      motion.root.remove();
      // No timer or frame of ours is pending: the same taps with reduced motion leave the same count.
      const without = await runAndSettle(kind, true);
      const withMotion = await runAndSettle(kind, false);
      expect(withMotion).toBe(without);
    });
  }

  it('does not move a thing at rest', async () => {
    const r = track(rig('water-scoop', { reduced: false }));
    const before = vi.getTimerCount();
    await vi.advanceTimersByTimeAsync(3000);
    expect(r.root.querySelector(POUR_SELECTOR)).toBeNull();
    expect(r.mass().style.transform).toBe('');
    // No frame loop and no settle timer ticking over an idle scene: nothing is added.
    expect(vi.getTimerCount()).toBeLessThanOrEqual(Math.max(before, 1));
  });

  it('the level can slosh but never leaves a tilt once the level is empty', async () => {
    const r = track(rig('water-scoop', { reduced: false, task: makeTask('water-scoop', 'trough', 0) }));
    r.more();
    await vi.advanceTimersByTimeAsync(feel.pour.sloshDelayMs + 60);
    expect(r.mass().style.transform).not.toBe('');
    r.less();
    expect(r.mass().style.transform).toBe('');
    await vi.advanceTimersByTimeAsync(40);
    expect(r.mass().style.transform).toBe('');
  });
});

describe('reduced motion', () => {
  it('never creates a pour, stream, bit or slosh', async () => {
    for (const kind of ['water-scoop', 'scoop', 'straw-bundle', 'egg']) {
      const r = track(rig(kind, { reduced: true }));
      for (const tap of ['m', 'm', 'l', 'm', 'l']) {
        (tap === 'm' ? r.more : r.less)();
        expect(r.root.querySelector(POUR_SELECTOR)).toBeNull();
        expect(r.mass().style.transform).toBe('');
        await vi.advanceTimersByTimeAsync(50);
        expect(r.root.querySelector(POUR_SELECTOR)).toBeNull();
      }
      expect(r.fill().style.getPropertyValue('--lvl-ms')).toBe('');
    }
  });

  it('honours the shell class too, not only the mount-time flag', () => {
    const r = track(rig('water-scoop', { reduced: false }));
    r.root.classList.add('mg-reduced-motion');
    r.more();
    expect(r.root.querySelector(POUR_SELECTOR)).toBeNull();
  });

  it('still plays the sounds', () => {
    const r = track(rig('water-scoop', { reduced: true }));
    r.more();
    expect(r.cues).toEqual(['mg.pour']);
  });
});

describe('no auto-solve, no signal', () => {
  it('has exactly less, more and enough: no control fills to the target', () => {
    const r = track(rig('water-scoop', { reduced: false }));
    expect(r.buttons()).toHaveLength(3);
    r.enough();
    expect(r.fill().style.height).toBe(`${(START / CAP) * 100}%`);
  });

  it('reaching the target adds no class or attribute that another level does not get', async () => {
    const r = track(rig('water-scoop', { reduced: false }));
    const shape = () => ({
      fill: r.fill().className,
      fillAttrs: r.fill().getAttributeNames().sort(),
      mass: r.mass().className,
      trough: r.root.querySelector('.water-trough')!.className,
      surface: r.root.querySelector('.water-surface')!.className,
      target: r.root.querySelector('.water-target')!.className,
      scene: r.root.querySelector('.water-scene')!.className,
      buttons: r.buttons().map((b) => b.className),
    });
    const seen: unknown[] = [];
    for (let level = START; level <= TARGET + 1; level++) {
      if (level > START) r.more();
      await vi.advanceTimersByTimeAsync(feel.pour.settleMs + 20);
      seen.push(shape());
    }
    for (const s of seen) expect(s).toEqual(seen[0]);
  });
});

describe('each material pours as itself', () => {
  const cases: Array<[string, string, string, boolean, boolean]> = [
    // kind, material, motion, stream, bits
    ['jug', 'water', 'tip', true, false],
    ['water-scoop', 'water', 'tip', true, false],
    ['scoop', 'feed', 'tip', false, true],
    ['grain-handful', 'feed', 'tip', false, true],
    ['carrot-piece', 'feed', 'tip', false, true],
    ['straw-bundle', 'straw', 'drop', false, false],
    ['bedding-bale', 'straw', 'drop', false, false],
  ];
  for (const [kind, material, motion, stream, bits] of cases) {
    it(`${kind} (${material}): ${motion}${stream ? ' with a stream' : ''}${bits ? ' with falling bits' : ''}`, () => {
      const r = track(rig(kind, { reduced: false }));
      r.more();
      const layer = r.layer()!;
      expect(layer.dataset.material).toBe(material);
      expect(!!layer.querySelector('.pour-stream')).toBe(stream);
      expect(layer.querySelectorAll('.pour-bit').length > 0).toBe(bits);
      const actor = layer.querySelector<HTMLElement>('.pour-actor')!;
      expect(actor.dataset.motion).toBe(motion);
      // The picture that tips in is the task's own item.
      expect(actor.dataset.itemKind).toBe(kind);
      const px = feel.pour.itemPx;
      const expected = document.createElement('div');
      expected.innerHTML = itemArt(kind, { size: px });
      expect(actor.querySelector('.pour-art')!.innerHTML).toBe(expected.innerHTML);
    });
  }

  it('an egg is set in as the new egg itself, never as a second picture', () => {
    const r = track(rig('egg', { reduced: false }));
    r.more();
    const eggs = r.root.querySelectorAll('.water-trough .water-egg');
    expect(eggs).toHaveLength(START + 1);
    expect(eggs[eggs.length - 1]!.classList.contains('water-egg--in')).toBe(true);
    expect(r.layer()).toBeNull();
    expect(r.root.querySelectorAll('svg')).toHaveLength(START + 1 + r.root.querySelectorAll('svg:not(.water-egg svg)').length);
  });

  it('grain falls as kernels, pellets as pellets', () => {
    const grain = track(rig('grain-handful', { reduced: false }));
    grain.more();
    expect(grain.layer()!.querySelector('.pour-bit--kernel')).not.toBeNull();
    expect(grain.layer()!.querySelector('.pour-bit--pellet')).toBeNull();
    const pellets = track(rig('scoop', { reduced: false }));
    pellets.more();
    expect(pellets.layer()!.querySelector('.pour-bit--pellet')).not.toBeNull();
  });

  it('taking one out of water dips the dipper; a heap is lifted from', () => {
    const water = track(rig('jug', { reduced: false }));
    water.more();
    water.less();
    const dip = water.layer()!.querySelector<HTMLElement>('.pour-actor')!;
    expect(dip.dataset.motion).toBe('dip');
    expect(dip.dataset.itemKind).toBe('water-scoop');
    expect(water.layer()!.querySelector('.pour-bit, .pour-stream')).toBeNull();
    const feed = track(rig('scoop', { reduced: false }));
    feed.more();
    feed.less();
    expect(feed.layer()!.querySelector<HTMLElement>('.pour-actor')!.dataset.motion).toBe('lift');
    expect(feed.layer()!.querySelector('.pour-bit, .pour-stream')).toBeNull();
  });

  it('the vessel keeps its named kind and the fill its group', () => {
    const r = track(rig('straw-bundle', { reduced: false, container: 'barrow' }));
    expect(r.root.querySelector<HTMLElement>('.water-trough')!.dataset.container).toBe('barrow');
    expect(r.fill().classList.contains('water-fill--straw')).toBe(true);
  });

  it('the neutral rung keeps the plain stepped level, with sounds', () => {
    const task = makeTask('water-scoop');
    (task as unknown as { representation: string }).representation = 'neutral-manipulative';
    (task.intent as unknown as { targetRepresentation: string }).targetRepresentation = 'neutral-manipulative';
    const r = track(rig('water-scoop', { reduced: false, task }));
    r.more();
    expect(r.root.querySelector(POUR_SELECTOR)).toBeNull();
    expect(r.cues).toEqual(['mg.pour']);
  });
});

describe('completion through the stated-answer route', () => {
  it('pours the remaining units in, then settles flat at the target', async () => {
    const r = track(rig('water-scoop', { reduced: false }));
    const form = r.root.querySelector<HTMLFormElement>('form.mg-answer')!;
    form.querySelector('input')!.value = String(TARGET - START);
    form.requestSubmit();
    await vi.advanceTimersByTimeAsync(feel.minigamesExt.completionStepMs * 2);
    // Mid-completion the gesture is live...
    expect(r.layer()).not.toBeNull();
    await vi.advanceTimersByTimeAsync(20000);
    expect(r.fill().style.height).toBe(`${(TARGET / CAP) * 100}%`);
    expect(r.root.querySelector(POUR_SELECTOR)).toBeNull();
    expect(r.mass().style.transform).toBe('');
  });
});

describe('sound', () => {
  it('every new cue has a patch and a caption', () => {
    for (const id of ['mg.pour', 'mg.dip']) {
      expect(PATCHES[id], id).toBeDefined();
      expect(PATCHES[id]!.length, id).toBeGreaterThan(0);
      expect(shellStrings[`caption.cue.animal.${id}`], id).toBeDefined();
    }
    expect(shellStrings['caption.cue.animal.mg.pour']!.text).toBe('(water pours)');
    expect(shellStrings['caption.cue.animal.mg.dip']!.text).toBe('(a dipper dips)');
  });

  it('the pour cue is short', () => {
    const notes = PATCHES['mg.pour']!;
    const end = Math.max(...notes.map((n) => n.at + n.dur));
    expect(end).toBeLessThan(0.4);
    expect(notes.length).toBeGreaterThanOrEqual(3);
  });

  it('ten rapid taps give one pour cue, and another once the gap has passed', async () => {
    const r = track(rig('water-scoop', { reduced: false }));
    for (let i = 0; i < 6; i++) r.more();
    for (let i = 0; i < 4; i++) r.less();
    expect(r.cues.filter((c) => c === 'mg.pour')).toHaveLength(1);
    expect(r.cues).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(feel.pour.cueMinGapMs + 5);
    r.more();
    expect(r.cues.filter((c) => c === 'mg.pour')).toHaveLength(2);
  });

  it('uses the nearest existing cue for the other materials', async () => {
    const expected: Record<string, string> = {
      scoop: 'stage.place.metal',
      'grain-handful': 'stage.place.soft',
      'straw-bundle': 'stage.place.soft',
      egg: 'stage.place.shell',
    };
    for (const [kind, cue] of Object.entries(expected)) {
      const r = track(rig(kind, { reduced: false }));
      r.more();
      expect(r.cues, kind).toEqual([cue]);
      expect(PATCHES[cue], cue).toBeDefined();
    }
  });

  it('the gate lets one through per gap', async () => {
    const gate = createCueGate(120);
    expect([gate(), gate(), gate()]).toEqual([true, false, false]);
    await vi.advanceTimersByTimeAsync(121);
    expect(gate()).toBe(true);
  });
});

describe('countable pictures show exactly the stated number', () => {
  const eggsIn = (r: Rig): number => r.root.querySelectorAll('.water-trough .water-egg').length;
  /** Every picture inside the vessel: eggs are the only ones, so this must equal the level. */
  const picturesIn = (r: Rig): number => r.root.querySelectorAll('.water-trough svg, .water-trough img').length;
  const levelOf = (r: Rig): number => Number(/\d+/.exec(r.count())![0]);

  for (const reduced of [false, true]) {
    it(`egg basket holds exactly one egg per unit at every level 0..capacity (reduced motion: ${reduced})`, async () => {
      const r = track(rig('egg', { reduced, container: 'basket', task: makeTask('egg', 'basket', 0) }));
      const check = (expected: number) => {
        expect(eggsIn(r)).toBe(expected);
        expect(picturesIn(r)).toBe(expected);
        expect(levelOf(r)).toBe(expected);
      };
      check(0);
      for (let level = 1; level <= CAP; level++) {
        r.more();
        check(level); // immediately after the tap
        await vi.advanceTimersByTimeAsync(feel.pour.settleMs + 20);
        check(level); // and once settled
      }
      for (let level = CAP - 1; level >= 0; level--) {
        r.less();
        check(level);
        await vi.advanceTimersByTimeAsync(feel.pour.settleMs + 20);
        check(level);
      }
      // Rapid taps, no time between them.
      for (let i = 0; i < 7; i++) { r.more(); check(i + 1); }
      for (let i = 0; i < 4; i++) { r.less(); check(6 - i); }
    });
  }

  it('egg i sits in nest hollow i, rows of five from the top left, with no texture', () => {
    const r = track(rig('egg', { reduced: true, task: makeTask('egg', 'basket', 0) }));
    for (let i = 0; i < 6; i++) r.more();
    const eggs = [...r.root.querySelectorAll<HTMLElement>('.water-egg')];
    expect(eggs).toHaveLength(6);
    const places = rackPlaces(CAP);
    expect(eggs.map((e) => [e.style.getPropertyValue('--nr'), e.style.getPropertyValue('--nc')])).toEqual(
      [0, 1, 2, 3, 4, 5].map((i) => [String(places[i]!.row), String(places[i]!.col)]),
    );
    expect(document.getElementById('water-scene-styles')!.textContent).not.toContain('--egg-tile');
  });

  it('the other groups draw no countable item pictures inside the vessel', () => {
    for (const kind of ['water-scoop', 'jug', 'scoop', 'grain-handful', 'carrot-piece', 'straw-bundle']) {
      const r = track(rig(kind, { reduced: false }));
      r.more();
      r.more();
      expect(r.root.querySelectorAll('.water-trough svg, .water-trough img, .water-egg'), kind).toHaveLength(0);
      // Falling crumbs are plain shapes, never copies of the item.
      expect(r.root.querySelectorAll('.pour-bit svg'), kind).toHaveLength(0);
    }
  });
});
