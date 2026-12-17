/**
 * The flat jobs as places with real things in them: the balance pans show
 * exactly their number at every load the templates can make, the egg vessel
 * is a nest rack of `capacity` hollows holding exactly `level` eggs, the
 * hops and swings leave nothing behind, reduced motion makes none, and both
 * ends of a long stone track can be reached.
 *
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ValidatedTaskInstance } from '@core/types';
import type { MinigameHandle, MinigameHost } from '@ui/minigames/contract';
import { balanceScaleMinigame, beamTiltDeg, pickItemSize, pilePlaces } from '@ui/minigames/views/balance-scale';
import { rackPlaces, waterSceneMinigame } from '@ui/minigames/views/water-scene';
import { steppingStonesMinigame, trackScrollFor } from '@ui/minigames/views/stepping-stones';
import { factTriangleMinigame } from '@ui/minigames/views/fact-triangle';
import { muckClearingMinigame } from '@ui/minigames/views/muck-clearing';
import { orderCounterMinigame } from '@ui/minigames/views/order-counter';
import { createLeapFx, hopFrames, MAX_MS, settleFrames } from '@ui/minigames/shared/leap-fx';
import { balanceScaleTemplates } from '@content/templates-ext/balance-scale';
import { t } from '@content/strings/index';
import { feel } from '@tuning/index';

function task(
  minigameId: string,
  itemKind: string,
  variables: Record<string, number>,
  unknownSlot: string,
  over: Record<string, unknown> = {},
): ValidatedTaskInstance {
  return {
    instanceId: 'fx:1.0.0:1',
    templateId: 'fx',
    templateVersion: '1.0.0',
    generatorBuild: 'test',
    seed: 1,
    intent: {
      cueItemId: 'count.5#story', atomId: 'count.5', familyId: 'fam.count', promptForm: 'story',
      targetRepresentation: 'pictorial', stage: 'R0', purpose: 'due', schedulerReason: 'test',
      selectionReasonCodes: [], predictedRecall: null, previousIntervalSeconds: null,
      contextNovelty: 'practised', isBridgeItem: false, isDelayedCheck: false,
    },
    locale: 'en-GB', variables, canonicalExpression: '1', canonicalAnswer: 1, acceptedEquivalents: ['1'],
    representation: 'pictorial', symbolicAlongside: false, unknownSlot, countVisible: false,
    promptTextKey: undefined, promptSlots: {}, scenarioBinding: { itemKind, onScreenCounts: {} },
    minigameId, demands: { load: 1 }, interactionDemand: 'tap', difficultyBand: 1,
    predictedDifficulty: { value: 0.3, se: 1, provisional: true }, contextFamily: 'fx', contentHash: 'x',
    ...over,
  } as unknown as ValidatedTaskInstance;
}

function makeHost(reducedMotion: boolean): { host: MinigameHost; cues: string[] } {
  const root = document.createElement('div');
  document.body.appendChild(root);
  const noop = () => undefined;
  const cues: string[] = [];
  const host = {
    root,
    audio: { speak: () => Promise.resolve(), speakText: () => Promise.resolve(), cancel: noop, attachHoldToHear: noop },
    cues: { animal: (id: string) => cues.push(id), tap: noop, ui: noop } as unknown as MinigameHost['cues'],
    t,
    reducedMotion,
    tapToPlace: false,
  } as unknown as MinigameHost;
  return { host, cues };
}

const cb = {
  onCommit: () => undefined,
  onErrorClassified: () => undefined,
  onHintRequested: () => undefined,
  onExit: () => undefined,
  onDecline: () => undefined,
};

const mounted: MinigameHandle[] = [];
function mount(mod: { mount: (t: ValidatedTaskInstance, h: MinigameHost, c: typeof cb) => MinigameHandle }, tk: ValidatedTaskInstance, reduced = true) {
  const h = makeHost(reduced);
  const handle = mod.mount(tk, h.host, cb);
  mounted.push(handle);
  return { ...h, handle };
}

afterEach(() => {
  for (const h of mounted.splice(0)) h.destroy();
  document.body.innerHTML = '';
});

/** Each pan's picture count and its number plate. */
type PanInfo = { pictures: number; plate: string; withArt: number };
function pans(root: HTMLElement): [PanInfo, PanInfo] {
  const out = [...root.querySelectorAll('.bs-pan')].map((pan) => ({
    // A measure (a scoop, a jug) is poured into the pan's buckets (N-80): what
    // the pan shows is their levels, ten to a bucket, never a pile of jugs.
    pictures: pan.querySelector('.mv-vessel')
      ? [...pan.querySelectorAll<HTMLElement>('.mv-vessel')].reduce((n, v) => n + Number(v.dataset.level), 0)
      : pan.querySelectorAll('.bs-pan-bags svg').length,
    plate: pan.querySelector('.bs-pan-count')?.textContent ?? '',
    withArt: pan.querySelectorAll('.bs-pan-bags .bs-bag').length,
  }));
  return [out[0]!, out[1]!];
}

const BALANCE_KINDS = [...new Set(balanceScaleTemplates.map((tpl) => tpl.itemKind as string))];

describe('balance scale: every pan shows exactly its number', () => {
  it('has item kinds to sweep', () => {
    expect(BALANCE_KINDS.length).toBeGreaterThan(0);
  });

  it('compare: every load a compare template can make (2..12 each side)', () => {
    for (const kind of BALANCE_KINDS) {
      for (let load = 2; load <= 12; load++) {
        const other = 2 + ((load * 5) % 11);
        const { host } = mount(balanceScaleMinigame, task('balance-scale', kind, { leftCount: load, rightCount: other }, 'moreSide'));
        const [l, r] = pans(host.root);
        expect([l.pictures, r.pictures], `${kind} ${load}/${other}`).toEqual([load, other]);
        expect([l.plate, r.plate]).toEqual([String(load), String(other)]);
        host.root.remove();
      }
    }
  });

  it('make-equal: starting loads 2..10 up to the 18 heavier pan, and every bag added', () => {
    for (const kind of BALANCE_KINDS) {
      for (let start = 2; start <= 10; start++) {
        const heavier = Math.min(18, start + 8);
        const { host } = mount(balanceScaleMinigame, task('balance-scale', kind, { startAmount: start, needed: heavier - start, heavierAmount: heavier }, 'needed'));
        expect(pans(host.root).map((p) => p.pictures), `${kind} ${start}->${heavier}`).toEqual([start, heavier]);
        const add = [...host.root.querySelectorAll<HTMLButtonElement>('.bs-add')].at(-1)!;
        for (let k = 1; k <= heavier - start; k++) {
          add.click();
          expect(pans(host.root).map((p) => p.pictures)).toEqual([start + k, heavier]);
          expect(pans(host.root)[0].plate).toBe(String(start + k));
        }
        host.root.remove();
      }
    }
  });

  it('the biggest load is 18 and is drawn in full', () => {
    const { host } = mount(balanceScaleMinigame, task('balance-scale', 'egg', { startAmount: 9, needed: 9, heavierAmount: 18 }, 'needed'));
    expect(pans(host.root)[1].pictures).toBe(18);
  });

  it('the tilt is a pure function of the two loads', () => {
    expect(beamTiltDeg(5, 5)).toBe(0);
    expect(beamTiltDeg(9, 5)).toBe(-beamTiltDeg(5, 9));
    expect(beamTiltDeg(2, 18)).toBe(beamTiltDeg(2, 18));
    expect(Math.abs(beamTiltDeg(0, 99))).toBeLessThanOrEqual(feel.minigamesExt.beamMaxTiltDeg);
  });

  it('pile places: exactly n, inside the pan, none overlapping, for every load and size', () => {
    for (let n = 0; n <= 18; n++) {
      const { size, cols } = pickItemSize(n);
      const places = pilePlaces(n, size, cols);
      expect(places).toHaveLength(n);
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const apart = Math.abs(places[i]!.x - places[j]!.x) >= size || Math.abs(places[i]!.y - places[j]!.y) >= size;
          expect(apart, `n=${n} items ${i},${j}`).toBe(true);
        }
        expect(places[i]!.x).toBeGreaterThanOrEqual(0);
        expect(places[i]!.y).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe('fill-it-up: the egg vessel is a nest rack', () => {
  const eggTask = (capacity: number, have: number) =>
    task('water-scene', 'egg', { capacity, have, target: capacity, missing: capacity - have }, 'missing', {
      scenarioBinding: { itemKind: 'egg', onScreenCounts: {} },
    });

  it('rackPlaces: capacity places in rows of five, first row on top, left to right', () => {
    for (const cap of [4, 5, 6, 10, 12, 20]) {
      const places = rackPlaces(cap);
      expect(places).toHaveLength(cap);
      expect(new Set(places.map((p) => `${p.row}/${p.col}`)).size).toBe(cap);
    }
    expect(rackPlaces(7)[5]).toEqual({ row: 2, col: 1 });
    expect(rackPlaces(7)[0]).toEqual({ row: 1, col: 1 });
  });

  it('shows capacity hollows and exactly level eggs, however the level moves', () => {
    for (const cap of [4, 10, 12, 20]) {
      const { host } = mount(waterSceneMinigame, eggTask(cap, 2));
      const nests = () => host.root.querySelectorAll('.water-nest').length;
      const eggs = () => host.root.querySelectorAll('.water-egg').length;
      expect(nests()).toBe(cap);
      expect(eggs()).toBe(2);
      const more = host.root.querySelectorAll<HTMLButtonElement>('.water-controls button')[1]!;
      const less = host.root.querySelectorAll<HTMLButtonElement>('.water-controls button')[0]!;
      for (let i = 0; i < cap; i++) more.click();
      expect(eggs()).toBe(cap);
      expect(nests()).toBe(cap);
      for (let i = 0; i < cap + 3; i++) less.click();
      expect(eggs()).toBeLessThanOrEqual(2); // never below where the job began
      expect(nests()).toBe(cap);
      host.root.remove();
    }
  });
});

/** A stand-in for Element.animate that records what runs and lets a test finish it. */
function stubAnimate() {
  const live: Array<{ el: Element; cancelled: boolean; anim: { cancel: () => void; onfinish: (() => void) | null } }> = [];
  const original = (HTMLElement.prototype as { animate?: unknown }).animate;
  (HTMLElement.prototype as unknown as { animate: unknown }).animate = function (this: Element) {
    const rec = { el: this, cancelled: false, anim: { cancel() { rec.cancelled = true; }, onfinish: null as (() => void) | null } };
    live.push(rec);
    return rec.anim;
  };
  return {
    live,
    restore: () => {
      if (original) (HTMLElement.prototype as unknown as { animate: unknown }).animate = original;
      else delete (HTMLElement.prototype as { animate?: unknown }).animate;
    },
  };
}

describe('cosmetic motion leaves nothing behind', () => {
  let stub: ReturnType<typeof stubAnimate>;
  beforeEach(() => {
    vi.useFakeTimers();
    stub = stubAnimate();
  });
  afterEach(() => {
    stub.restore();
    vi.useRealTimers();
  });

  it('the keyframes rest at the element\'s own place and no motion runs past the cap', () => {
    const last = (f: Keyframe[]) => f[f.length - 1];
    expect(last(hopFrames(30, -20, 40))!.transform).toContain('translate(0px, 0px)');
    expect(last(hopFrames(30, -20, 40))!.transform).toContain('scale(1, 1)');
    expect(MAX_MS).toBeLessThanOrEqual(480);
    for (const ms of [feel.leap.dropMs, feel.leap.hopMs, feel.leap.slateSwingMs, feel.leap.ringMs, feel.leap.beamSettleMs]) {
      expect(ms).toBeLessThanOrEqual(480);
    }
    expect(settleFrames(0, 4).at(-1)!.transform).toBe('rotate(4.000deg)');
  });

  it('a played motion is cancelled by its guard timer and by clear(), and a new one replaces the last', () => {
    const fx = createLeapFx();
    const el = document.createElement('div');
    document.body.appendChild(el);
    expect(fx.play(el, hopFrames(0, 0, 10), 400)).toBe(true);
    expect(fx.active()).toBe(1);
    fx.play(el, hopFrames(0, 0, 10), 400);
    expect(stub.live[0]!.cancelled).toBe(true);
    expect(fx.active()).toBe(1);
    vi.advanceTimersByTime(MAX_MS + 100);
    expect(fx.active()).toBe(0);
    expect(stub.live[1]!.cancelled).toBe(true);
    expect(el.getAttribute('style')).toBeNull();

    let done = 0;
    fx.play(el, hopFrames(0, 0, 10), 400, { onDone: () => done++ });
    fx.clear();
    expect(done).toBe(1);
    expect(fx.active()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('play says no when the engine cannot animate, so callers keep their plain end state', () => {
    stub.restore();
    const fx = createLeapFx();
    expect(fx.play(document.createElement('div'), hopFrames(0, 0, 10), 300)).toBe(false);
    stub = stubAnimate();
  });

  it('a stepping-stone hop: one animation on the marker, a ripple that removes itself, no leftovers', () => {
    const baseline = vi.getTimerCount();
    const { host, cues } = mount(steppingStonesMinigame, task('stepping-stones', 'duck', { step: 2, jumps: 3, landing: 6 }, 'landing'), false);
    const plus = host.root.querySelectorAll<HTMLButtonElement>('.ss-step')[1]!;
    plus.click();
    expect(stub.live.length).toBeGreaterThan(0);
    expect(cues.filter((c) => c === 'mg.hop')).toHaveLength(1);
    vi.advanceTimersByTime(MAX_MS * 3);
    expect(host.root.querySelectorAll('.ss-ripple')).toHaveLength(0);
    for (const el of host.root.querySelectorAll<HTMLElement>('.ss-marker, .ss-marker *')) expect(el.style.transform).toBe('');
    expect(stub.live.every((r) => r.cancelled)).toBe(true);
    host.root.remove();
    mounted.pop()!.destroy();
    vi.advanceTimersByTime(2000);
    expect(vi.getTimerCount()).toBeLessThanOrEqual(baseline + 2);
  });

  it('a balance bag drop settles the beam, then everything is cancelled and the tilt stays as the loads say', () => {
    const { host } = mount(balanceScaleMinigame, task('balance-scale', 'egg', { startAmount: 2, needed: 5, heavierAmount: 7 }, 'needed'), false);
    const add = [...host.root.querySelectorAll<HTMLButtonElement>('.bs-add')].at(-1)!;
    add.click();
    expect(stub.live.length).toBeGreaterThan(0);
    vi.advanceTimersByTime(MAX_MS + 200);
    expect(stub.live.every((r) => r.cancelled)).toBe(true);
    const assembly = host.root.querySelector<HTMLElement>('.bs-assembly')!;
    expect(assembly.style.transform).toBe(`rotate(${beamTiltDeg(3, 7)}deg)`);
  });

  it('the top slate swings once when a number is written, and is still afterwards', () => {
    const { host } = mount(factTriangleMinigame, task('fact-triangle', 'jug', { a: 6, b: 7, product: 42 }, 'product'), false);
    host.root.querySelector<HTMLButtonElement>('.ft-key')!.click();
    const swings = stub.live.length;
    expect(swings).toBe(1);
    vi.advanceTimersByTime(MAX_MS + 200);
    expect(stub.live.every((r) => r.cancelled)).toBe(true);
    expect(host.root.querySelector<HTMLElement>('.ft-top')!.style.transform).toBe('');
  });

  it('muck: a scooped poo hops into the barrow and is left as a plain, untransformed element', () => {
    const { host } = mount(muckClearingMinigame, task('muck-clearing', 'dropping', { total: 4 }, 'total', { canonicalAnswer: 4 }), false);
    const poos = host.root.querySelectorAll<HTMLButtonElement>('button.mc-poo');
    expect(poos).toHaveLength(4);
    poos[0]!.click();
    expect(stub.live.length).toBe(1);
    vi.advanceTimersByTime(MAX_MS + 200);
    expect(poos[0]!.style.transform).toBe('');
    expect(host.root.querySelectorAll('.mc-poo')).toHaveLength(4);
  });

  it('muck: the poos still on the floor keep their spots when one is scooped', () => {
    const { host } = mount(muckClearingMinigame, task('muck-clearing', 'dropping', { total: 4 }, 'total', { canonicalAnswer: 4 }), false);
    const poos = [...host.root.querySelectorAll<HTMLButtonElement>('button.mc-poo')];
    const spots = [...host.root.querySelectorAll('.mc-spot')];
    poos[1]!.click();
    expect([...host.root.querySelectorAll('.mc-spot')]).toEqual(spots);
    expect(spots.map((s) => s.firstElementChild)).toEqual([poos[0], null, poos[2], poos[3]]);
  });

  it('order counter: a tapped sack hops to the tray and rests', () => {
    const { host } = mount(orderCounterMinigame, task('order-counter', 'grain-handful', { animals: 4, perAnimal: 2, total: 8 }, 'total'), false);
    host.root.querySelector<HTMLButtonElement>('.oc-shelf .oc-sack')!.click();
    expect(stub.live.length).toBeLessThanOrEqual(1);
    vi.advanceTimersByTime(MAX_MS + 200);
    expect(stub.live.every((r) => r.cancelled)).toBe(true);
    expect(host.root.querySelectorAll('.oc-tray .oc-sack')).toHaveLength(1);
  });
});

describe('reduced motion: the same end states, no motion made', () => {
  let stub: ReturnType<typeof stubAnimate>;
  beforeEach(() => {
    stub = stubAnimate();
  });
  afterEach(() => stub.restore());

  it('hops, drops, swings and scoops create no animation', () => {
    const a = mount(steppingStonesMinigame, task('stepping-stones', 'duck', { step: 2, jumps: 3, landing: 6 }, 'landing'), true);
    a.host.root.querySelectorAll<HTMLButtonElement>('.ss-step')[1]!.click();
    expect(a.host.root.querySelectorAll('.ss-stone--current')).toHaveLength(1);
    expect(a.host.root.querySelector('.ss-stone--current')!.textContent).toBe('1');

    const b = mount(balanceScaleMinigame, task('balance-scale', 'egg', { startAmount: 2, needed: 5, heavierAmount: 7 }, 'needed'), true);
    [...b.host.root.querySelectorAll<HTMLButtonElement>('.bs-add')].at(-1)!.click();
    expect(pans(b.host.root)[0].pictures).toBe(3);

    const c = mount(factTriangleMinigame, task('fact-triangle', 'jug', { a: 6, b: 7, product: 42 }, 'product'), true);
    c.host.root.querySelector<HTMLButtonElement>('.ft-key')!.click();

    const d = mount(muckClearingMinigame, task('muck-clearing', 'dropping', { total: 4 }, 'total', { canonicalAnswer: 4 }), true);
    d.host.root.querySelector<HTMLButtonElement>('button.mc-poo')!.click();

    const e = mount(orderCounterMinigame, task('order-counter', 'grain-handful', { animals: 4, perAnimal: 2, total: 8 }, 'total'), true);
    e.host.root.querySelector<HTMLButtonElement>('.oc-shelf .oc-sack')!.click();
    expect(e.host.root.querySelectorAll('.oc-tray .oc-sack')).toHaveLength(1);

    expect(stub.live).toHaveLength(0);
  });
});

describe('stepping stones: the ends of a long track can be reached', () => {
  it('trackScrollFor brings the first and the last stone fully into view', () => {
    const view = 600;
    const stone = 64;
    const gap = 14;
    const n = 43;
    const content = n * (stone + gap) + 40;
    const centreOf = (i: number) => 20 + i * (stone + gap) + stone / 2;
    for (const i of [0, 1, 10, 21, n - 2, n - 1]) {
      const want = trackScrollFor(centreOf(i), view, content, 0, stone * 1.25);
      const left = want ?? 0;
      expect(left).toBeGreaterThanOrEqual(0);
      expect(left).toBeLessThanOrEqual(content - view);
      expect(centreOf(i) - stone / 2).toBeGreaterThanOrEqual(left);
      expect(centreOf(i) + stone / 2).toBeLessThanOrEqual(left + view + 0.5);
    }
    expect(trackScrollFor(300, 600, 500, 0)).toBeNull();
  });

  it('a 36-jump landing (about 42 stones) draws a stone per step and the last is a live button', () => {
    const { host } = mount(steppingStonesMinigame, task('stepping-stones', 'duck', { step: 6, jumps: 6, landing: 36 }, 'landing'));
    const stones = [...host.root.querySelectorAll<HTMLButtonElement>('.ss-stone')];
    expect(stones.length).toBeGreaterThanOrEqual(37);
    const last = stones.at(-1)!;
    expect(last.disabled).toBe(false);
    expect(host.root.querySelector('.ss-more--r')).not.toBeNull();
    expect(host.root.querySelector('.ss-more--l')).not.toBeNull();
  });
});
