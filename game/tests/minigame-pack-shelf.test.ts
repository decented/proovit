/**
 * Pack pictures (progression slice 3, N-70): every pack shows exactly the
 * question's numbers — n identical packs, each holding its size — for every
 * fact 1..12 × each pack size, through the real generator where the story is
 * the farm's, and directly for the 1 × facts no story asks.
 *
 * @vitest-environment jsdom
 */

import { describe, expect, it, vi } from 'vitest';
import type { ActivityResult, ValidatedTaskInstance } from '@core/types';
import type { MinigameHost } from '@ui/minigames/contract';
import { packShelfMinigame, packSetup } from '@ui/minigames/views/pack-shelf';
import { PackShelfModel } from '@ui/minigames/models/pack-shelf-model';
import { bridgeDotPx, packLayout } from '@ui/minigames/shared/pack-layout';
import { minigameRegistry } from '@ui/minigames';
import { PACKS, packGrid, type PackDef } from '@content/packs';
import { templates } from '@content/templates';
import { DeterministicTaskGenerator } from '@core/generator/generator';
import { matchesRequestedFact } from '@core/generator/deliveredFact';
import { animalRegistry } from '@content/animals';
import { currencies } from '@content/currencies';
import { wholesalerItems } from '@content/wholesaler';
import { catalogue } from '@content/strings';
import { createRng } from '@core/rng';
import { multAtomId } from '@content/atoms';
import { feel } from '@tuning/index';
import type { WorldSnapshot } from '@core/ports';

function makeHost(reducedMotion = true): MinigameHost {
  const root = document.createElement('div');
  document.body.appendChild(root);
  const noop = () => undefined;
  return {
    root,
    audio: { speak: () => Promise.resolve(), speakText: () => Promise.resolve(), cancel: noop, attachHoldToHear: noop },
    cues: new Proxy({}, { get: () => noop }) as MinigameHost['cues'],
    t: (key: string) => catalogue[key]?.text ?? key,
    reducedMotion,
    tapToPlace: false,
  } as unknown as MinigameHost;
}

const cb = () => ({
  onCommit: vi.fn<(r: ActivityResult) => void>(), onErrorClassified: vi.fn(), onHintRequested: vi.fn(),
  onExit: vi.fn(), onDecline: vi.fn(),
});

/** A validated-looking pack task, for drawing (the generator's own tasks are used below). */
function task(p: PackDef, packs: number, perPack: number, representation = 'pictorial'): ValidatedTaskInstance {
  return {
    instanceId: `${p.templateId}:1.0.0:1`, templateId: p.templateId, templateVersion: '1.0.0', generatorBuild: 'test', seed: 1,
    intent: {
      cueItemId: 'mult.fact.7x12#story', atomId: 'mult.fact.7x12', familyId: 'f', promptForm: 'story',
      targetRepresentation: representation, stage: 'R1', purpose: 'due', schedulerReason: 'test', selectionReasonCodes: [],
      predictedRecall: null, previousIntervalSeconds: null, contextNovelty: 'practised', isBridgeItem: false, isDelayedCheck: false,
    },
    locale: 'en-GB', variables: { packs, perPack, total: packs * perPack },
    canonicalExpression: `${packs} * ${perPack}`, canonicalAnswer: packs * perPack, acceptedEquivalents: [String(packs * perPack)],
    representation, symbolicAlongside: false, unknownSlot: 'total', countVisible: false,
    promptTextKey: `tasks.packs.${p.slug}.total`, promptSlots: { packs, perPack },
    scenarioBinding: { itemKind: p.itemKind ?? 'scoop', onScreenCounts: {} },
    minigameId: 'pack-shelf', demands: { load: 1 }, interactionDemand: 'tap', difficultyBand: 1,
    predictedDifficulty: { value: 0.3, se: 1, provisional: true }, contextFamily: p.templateId, contentHash: 'x',
  } as unknown as ValidatedTaskInstance;
}

interface Drawn {
  packs: HTMLElement[];
  rows: HTMLElement[];
  items: number[];
  scene: HTMLElement;
  host: MinigameHost;
  destroy(): void;
}

function draw(t: ValidatedTaskInstance, reduced = true): Drawn {
  const host = makeHost(reduced);
  const handle = packShelfMinigame.mount(t, host, cb());
  const scene = host.root.querySelector<HTMLElement>('.ps-scene')!;
  const packs = [...scene.querySelectorAll<HTMLElement>('.ps-pack')];
  return {
    packs, rows: [...scene.querySelectorAll<HTMLElement>('.ps-row')], scene, host,
    // What a pack holds: its item pictures, or for a ration of a measure (a
    // scoop, a handful) the level of its bowl, which was poured, not piled (N-80).
    items: packs.map((el) => {
      const bowl = el.querySelector<HTMLElement>('.ps-ration-bowl');
      if (bowl) expect(el.querySelectorAll('.ps-item')).toHaveLength(0);
      return bowl ? Number(bowl.dataset.level) : el.querySelectorAll('.ps-item').length;
    }),
    destroy: () => { handle.destroy(); host.root.remove(); },
  };
}

describe('the pack-shelf minigame is registered', () => {
  it('is in the registry, and every pack template mounts it', () => {
    expect(minigameRegistry.get('pack-shelf')).toBe(packShelfMinigame);
    for (const p of PACKS) expect(templates.find((t) => t.templateId === p.templateId)!.minigameId).toBe('pack-shelf');
  });
});

describe('every pack shows exactly the numbers in the question (1..12 packs × each size)', () => {
  for (const p of PACKS) {
    for (const size of p.sizes) {
      it(`${p.templateId}: n packs of ${size}, identical, in rows of five`, () => {
        for (let n = 1; n <= 12; n++) {
          const d = draw(task(p, n, size));
          try {
            expect(d.packs.length, `${p.templateId} ${n}`).toBe(n);
            expect(d.items.every((k) => k === size), `${p.templateId} ${n}: ${d.items.join(',')}`).toBe(true);
            // Identical pieces look identical: every pack is the same markup.
            const first = d.packs[0]!.outerHTML.replace(/data-pack="\d+"/, '');
            for (const el of d.packs) expect(el.outerHTML.replace(/data-pack="\d+"/, '')).toBe(first);
            // Rows of five: 5, 5, 2 for twelve.
            expect(d.rows.map((r) => r.children.length)).toEqual(
              Array.from({ length: Math.ceil(n / 5) }, (_, i) => Math.min(5, n - i * 5)),
            );
            // No total before the answer: the only number drawn is the pack's own size.
            for (const label of d.scene.querySelectorAll('.ps-count')) expect(label.textContent, `${p.templateId} ${n}`).toBe(String(size));
            const unprinted = d.scene.cloneNode(true) as HTMLElement;
            unprinted.querySelectorAll('.ps-count').forEach((el) => el.remove());
            expect(unprinted.textContent ?? '', `${p.templateId} ${n}`).not.toMatch(/\d/);
            const page = d.host.root.cloneNode(true) as HTMLElement;
            page.querySelectorAll('.ps-count').forEach((el) => el.remove());
            if (n > 1) expect(page.textContent ?? '').not.toContain(String(n * size));
          } finally {
            d.destroy();
          }
        }
      });
    }
  }
});

describe('packs handle like themselves, and reduced motion lands in the same place', () => {
  const byStyle = (s: string) => PACKS.find((p) => p.style === s)!;

  it('an egg box: open with its eggs showing; handled, the lid closes over its printed count', () => {
    const d = draw(task(byStyle('box'), 3, 12));
    try {
      const box = d.packs[0]!;
      expect(box.querySelector('.ps-lid .ps-count')!.textContent).toBe('12');
      expect(box.classList.contains('ps-pack--done')).toBe(false);
      box.click();
      expect(box.classList.contains('ps-pack--done')).toBe(true);
      expect(box.getAttribute('aria-pressed')).toBe('true');
      expect(box.querySelectorAll('.ps-item').length).toBe(12);
    } finally {
      d.destroy();
    }
  });

  it('a feed bag: its count printed on the front; handled, it opens to show every scoop', () => {
    const d = draw(task(PACKS.find((p) => p.templateId === 'packs-feed-bag-8')!, 9, 8));
    try {
      const bag = d.packs[4]!;
      expect(bag.querySelector('.ps-sack .ps-count')!.textContent).toBe('8');
      bag.click();
      expect(bag.classList.contains('ps-pack--done')).toBe(true);
      expect(bag.querySelectorAll('.ps-body .ps-item').length).toBe(8);
    } finally {
      d.destroy();
    }
  });

  it('a pack handled twice is still one pack, and undo puts it back', () => {
    const model = new PackShelfModel({ packs: 4, perPack: 6 });
    expect(model.handle(2).accepted).toBe(true);
    expect(model.handle(2).accepted).toBe(false);
    expect(model.handledCount()).toBe(1);
    expect(model.nextWaiting()).toBe(0);
    expect(model.undo()).toBe(true);
    expect(model.handledCount()).toBe(0);
    const again = PackShelfModel.restore(model.serialize());
    expect(again.config).toEqual({ packs: 4, perPack: 6 });
    expect(model.classifyCommit()).toMatchObject({ commitable: false, producedValue: null });
  });

  it('reduced motion and full motion reach the same end state for every style', () => {
    for (const p of PACKS) {
      const states = [true, false].map((reduced) => {
        const d = draw(task(p, 7, p.sizes[0]!), reduced);
        try {
          d.packs.forEach((el) => el.click());
          return d.packs.map((el) => el.className + el.getAttribute('aria-pressed'));
        } finally {
          d.destroy();
        }
      });
      expect(states[0], p.templateId).toEqual(states[1]);
    }
  });

  it('the neutral rung keeps the packs, fills them with plain counters, and says what they stand for', () => {
    const p = byStyle('tray');
    const d = draw(task(p, 12, 10, 'neutral-manipulative'));
    try {
      expect(d.packs.length).toBe(12);
      expect(d.scene.querySelectorAll('.ps-item svg circle[r="7"]').length).toBe(120);
      expect(d.host.root.textContent).toContain(catalogue['minigame.fading.standFor']!.text.split('{')[0]!.trim());
    } finally {
      d.destroy();
    }
  });
});

describe('a correct answer finishes the job and is recorded once', () => {
  it('states the answer, every pack is handled, one commit, direct', async () => {
    vi.useFakeTimers();
    const p = PACKS.find((x) => x.templateId === 'packs-egg-dozen')!;
    const host = makeHost(true);
    const calls = cb();
    const t = { ...task(p, 7, 12), intent: { ...task(p, 7, 12).intent, stage: 'S1' as const } } as ValidatedTaskInstance;
    const handle = packShelfMinigame.mount(t, host, calls);
    try {
      host.root.querySelector<HTMLElement>('.ps-pack')!.click();
      const form = host.root.querySelector<HTMLFormElement>('form.mg-answer')!;
      form.querySelector('input')!.value = '84';
      form.requestSubmit();
      await vi.advanceTimersByTimeAsync(15000);
      expect(calls.onCommit).toHaveBeenCalledTimes(1);
      expect(calls.onCommit.mock.calls[0]![0]).toMatchObject({ mathematicallyCorrect: true });
      expect(calls.onCommit.mock.calls[0]![0].strategyObservations).toEqual(expect.arrayContaining(['handled-some-packs', 'direct-answer']));
      expect([...host.root.querySelectorAll('.ps-pack')].every((el) => el.classList.contains('ps-pack--done'))).toBe(true);
    } finally {
      handle.destroy();
      host.root.remove();
      vi.useRealTimers();
    }
  });
});

describe('at the hands-on rung a right answer builds the bridge, then commits once', () => {
  it('M0: 12 trays of 10 — every tray handled, the bridge shows 12 groups of 10, one commit', async () => {
    vi.useFakeTimers();
    const p = PACKS.find((x) => x.templateId === 'packs-egg-tray')!;
    const host = makeHost(true);
    const calls = cb();
    const base = task(p, 12, 10, 'animal-manipulative');
    const t = { ...base, intent: { ...base.intent, stage: 'M0' as const } } as ValidatedTaskInstance;
    const handle = packShelfMinigame.mount(t, host, calls);
    try {
      const form = host.root.querySelector<HTMLFormElement>('form.mg-answer')!;
      form.querySelector('input')!.value = '120';
      form.requestSubmit();
      for (let i = 0; i < 60 && !host.root.querySelector('.mg-bridge-equation'); i++) await vi.advanceTimersByTimeAsync(250);
      expect(host.root.querySelectorAll('.mg-bridge-group').length).toBe(12);
      expect(host.root.querySelectorAll('.mg-bridge-dot').length).toBe(120);
      expect([...host.root.querySelectorAll('.ps-pack')].every((el) => el.classList.contains('ps-pack--done'))).toBe(true);
      for (let i = 0; i < 120 && calls.onCommit.mock.calls.length === 0; i++) {
        host.root.querySelector<HTMLElement>('.mg-bridge-layer--active button, .mg-bridge-layer button')?.click();
        await vi.advanceTimersByTimeAsync(250);
      }
      expect(calls.onCommit).toHaveBeenCalledTimes(1);
      expect(calls.onCommit.mock.calls[0]![0]).toMatchObject({ mathematicallyCorrect: true });
    } finally {
      handle.destroy();
      host.root.remove();
      vi.useRealTimers();
    }
  });
});

describe('the layout keeps twelve packs countable on a phone and a desk', () => {
  // Room left for the shelf under the prompt and answer box.
  const SCREENS = [
    { name: '390×844', w: 370, h: 470 },
    { name: '1024×640', w: 1000, h: 330 },
  ];
  for (const s of SCREENS) {
    it(`fits every pack and size, 1..12 packs, at ${s.name}`, () => {
      for (const p of PACKS) {
        for (const size of p.sizes) {
          const grid = packGrid(p.style, size);
          for (let n = 1; n <= 12; n++) {
            const lay = packLayout(p.style, grid, n, s.w, s.h);
            const where = `${p.templateId} ×${n} at ${s.name}`;
            expect(lay.perRow, where).toBe(Math.min(5, n));
            expect(lay.width, where).toBeLessThanOrEqual(s.w);
            expect(lay.height, where).toBeLessThanOrEqual(s.h);
            expect(lay.cell, where).toBeGreaterThanOrEqual(feel.packs.minCellPx);
            expect(lay.gridRows * lay.gridCols, where).toBe(p.style === 'trayAndOne' ? 10 : size);
          }
        }
      }
    });
  }
});

describe('the bridge after the answer shrinks to fit twelve groups of twelve', () => {
  it('phone and desk: never below the smallest dot, smaller only when needed', () => {
    for (const [w, h] of [[326, 776], [960, 300]] as const) {
      for (let groups = 1; groups <= 12; groups++) {
        for (let size = 2; size <= 12; size++) {
          const d = bridgeDotPx(groups, size, w, h);
          expect(d).toBeGreaterThanOrEqual(feel.packs.bridgeDotMinPx);
          expect(d).toBeLessThanOrEqual(feel.packs.bridgeDotMaxPx);
        }
      }
    }
    expect(bridgeDotPx(2, 3, 326, 776)).toBe(feel.packs.bridgeDotMaxPx);
    expect(bridgeDotPx(12, 12, 326, 776)).toBeLessThan(feel.packs.bridgeDotMaxPx);
    expect(bridgeDotPx(12, 12, 326, 776)).toBeGreaterThan(feel.packs.bridgeDotMinPx);
  });
});

describe('through the generator: the fact asked is the picture drawn', () => {
  const gen = new DeterministicTaskGenerator(
    {
      templates, animals: animalRegistry,
      currencies: Object.fromEntries(currencies.map((c) => [c.code, c])),
      wholesaler: wholesalerItems, resolveString: (k: string) => catalogue[k]?.text ?? k,
    },
    'test-build', {},
  );
  const world: WorldSnapshot = {
    animals: animalRegistry.flatMap((d) => d.defaultNames.slice(0, d.count).map((name) => ({ speciesId: d.speciesId, name }))),
    unlockedSpecies: animalRegistry.map((d) => d.speciesId), supplies: {}, currencyCode: 'GBP', locationId: null,
  };

  for (const p of PACKS) {
    it(`${p.templateId}: every fact 2..12 × ${p.sizes.join('/')} draws its packs`, () => {
      const template = templates.find((t) => t.templateId === p.templateId)!;
      for (const size of p.sizes) {
        for (let n = 2; n <= 12; n++) {
          const atomId = multAtomId(n, size);
          const intent = {
            cueItemId: `${atomId}#story`, atomId, familyId: `fam.${atomId}`, promptForm: 'story', targetRepresentation: 'pictorial',
            stage: 'R0', purpose: 'due', schedulerReason: 't', selectionReasonCodes: [], predictedRecall: null,
            previousIntervalSeconds: null, contextNovelty: 'practised', isBridgeItem: false, isDelayedCheck: false,
          } as const;
          let inst = null;
          for (let seed = 1; seed < 60 && !inst; seed++) {
            const built = gen.buildFromSeed(template, seed, intent, world);
            if (built && gen.validate(built, world).ok && matchesRequestedFact(built, atomId) && built.variables.perPack === size) inst = built;
          }
          expect(inst, `${p.templateId} ${atomId}`).not.toBeNull();
          const v = inst!.variables;
          expect(v.packs! * v.perPack!).toBe(n * size);
          const d = draw(inst as ValidatedTaskInstance);
          try {
            const setup = packSetup(inst as ValidatedTaskInstance);
            expect(setup.style).toBe(p.style);
            expect(d.packs.length, atomId).toBe(v.packs);
            expect(d.items.every((k) => k === v.perPack), atomId).toBe(true);
            // The question states both numbers and never the total.
            const prompt = catalogue[inst!.promptTextKey]!.text;
            expect(prompt).toContain('{packs}');
            expect(prompt).toContain('{perPack}');
            expect(inst!.promptSlots.total).toBeUndefined();
          } finally {
            d.destroy();
          }
        }
      }
    });
  }
});
