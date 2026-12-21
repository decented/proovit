/**
 * Per-chore container art (G-15 tail, part 2).
 *
 * The prompts already name their vessels — the bowl, the trough, the barrow,
 * the basket — but the views drew one container for every chore: a fixed
 * trough with water-blue fill for every fill task, one wooden bin for every
 * count, one woven basket for every planning chore. Decision N-10's rule is
 * the mandate: the noun changes with the art, not before — so now the art
 * exists, keyed by an authored `containerKind` on the template that flows
 * through `ScenarioBinding` to every view.
 *
 * @vitest-environment jsdom
 */

import { describe, expect, it } from 'vitest';
import type { Representation, TaskIntent, ValidatedTaskInstance } from '@core/types';
import type { WorldSnapshot } from '@core/ports';
import type { MinigameHost } from '@ui/minigames/contract';
import {
  containerKindFor,
  containerWord,
  propStyleForContainer,
  sourceVesselFor,
} from '@ui/minigames/shared/view-common';
import { countingBenchMinigame } from '@ui/minigames/views/counting-bench';
import { basketPlannerMinigame } from '@ui/minigames/views/basket-planner';
import { waterSceneMinigame } from '@ui/minigames/views/water-scene';
import { templates } from '@content/templates';
import { t, catalogue } from '@content/strings/index';
import { tasks as taskStrings } from '@content/strings/en-GB/tasks';
import { animalRegistry, starterSpecies } from '@content/animals';
import { currencies as realCurrencies } from '@content/currencies';
import { wholesalerItems } from '@content/wholesaler';
import { DeterministicTaskGenerator } from '@core/generator/generator';

// ---------------------------------------------------------------------------
// Content: the authored container follows the prompt's own noun
// ---------------------------------------------------------------------------

// Every template whose prompt names a vessel carries that vessel, authored.
const AUTHORED_CONTAINERS: Record<string, string> = {
  // fill-to-capacity — the vessel with the line is the fiction's own
  'feed-bowl-bonds': 'bowl',
  'feed-topup-bowl': 'bin',
  'water-fill-bonds': 'trough',
  'water-refill-missing': 'trough',
  'muck-barrow-bonds': 'barrow',
  'muck-clear-remaining': 'pen',
  'egg-basket-bonds': 'basket',
  'egg-collect-remaining': 'basket',
  // counting — what the pieces are counted into
  'water-count-scoops': 'trough',
  'muck-count-bales': 'barrow',
  // group-making — the stage packs into what the prompt says
  'feed-group-making': 'crate',
  'water-bucket-groups': 'bucket',
  'muck-bedding-groups': 'crate',
  'egg-box-groups': 'box',
  // basket-planner — each chore plans its own equipment now (N-10)
  // N-81: each is a sharing half and a grouping half.
  'basket-eggs-share': 'basket',
  'basket-eggs-group': 'basket',
  'basket-feed-scoops-share': 'bucket',
  'basket-feed-scoops-group': 'bucket',
  'basket-water-scoops-share': 'pail',
  'basket-water-scoops-group': 'pail',
  'basket-straw-bundles-share': 'barrow',
  'basket-straw-bundles-group': 'barrow',
};

describe('authored container kinds', () => {
  it('every template whose prompt names a vessel carries it', () => {
    const byId = new Map(templates.map((tpl) => [tpl.templateId, tpl]));
    for (const [templateId, container] of Object.entries(AUTHORED_CONTAINERS)) {
      const tpl = byId.get(templateId);
      expect(tpl, templateId).toBeDefined();
      expect(tpl?.containerKind, templateId).toBe(container);
    }
  });
});

describe('the generator carries the container to the binding', () => {
  const mergedStrings: Record<string, { text: string }> = { ...catalogue, ...taskStrings };
  const resolveString = (key: string): string =>
    mergedStrings[key]?.text ?? (key.split('.').pop() ?? key).replace(/-/g, ' ');

  function realStarterWorld(): WorldSnapshot {
    const animals = animalRegistry
      .filter((d) => starterSpecies.includes(d.speciesId))
      .flatMap((def) =>
        def.defaultNames.slice(0, def.count).map((name) => ({ speciesId: def.speciesId, name })),
      );
    return {
      animals,
      unlockedSpecies: [...starterSpecies],
      supplies: {},
      currencyCode: 'GBP',
      locationId: null,
    };
  }

  function makeIntent(atomId: string): TaskIntent {
    return {
      cueItemId: `${atomId}#story`,
      atomId,
      familyId: `fam.${atomId}`,
      promptForm: 'story',
      targetRepresentation: 'neutral-manipulative',
      stage: 'M1',
      purpose: 'due',
      schedulerReason: 'test',
      selectionReasonCodes: [],
      predictedRecall: null,
      previousIntervalSeconds: null,
      contextNovelty: 'practised',
      isBridgeItem: false,
      isDelayedCheck: false,
    } as TaskIntent;
  }

  it('a fill task built from feed-bowl-bonds binds containerKind "bowl"', () => {
    const gen = new DeterministicTaskGenerator(
      {
        templates,
        animals: animalRegistry,
        currencies: Object.fromEntries(realCurrencies.map((c) => [c.code, c])),
        wholesaler: wholesalerItems,
        resolveString,
      },
      'test-build',
    );
    const tpl = templates.find((x) => x.templateId === 'feed-bowl-bonds')!;
    const inst = gen.buildFromFallback(tpl, 0, makeIntent('bonds.to10.6plus4'), realStarterWorld());
    expect(inst?.scenarioBinding.containerKind).toBe('bowl');
  });
});

// ---------------------------------------------------------------------------
// The helper: authored container wins; the item implies one otherwise
// ---------------------------------------------------------------------------

function bindingTask(shape: {
  itemKind?: string;
  containerKind?: string;
  representation?: Representation;
  minigameId?: string;
  variables?: Record<string, number>;
  unknownSlot?: string;
  countVisible?: boolean;
  answer?: number;
}): ValidatedTaskInstance {
  const answer = shape.answer ?? 5;
  return {
    instanceId: 'container-test:1.0.0:1',
    templateId: 'container-test',
    templateVersion: '1.0.0',
    generatorBuild: 'test',
    seed: 1,
    intent: {
      cueItemId: 'count.5#story',
      atomId: 'count.5',
      familyId: 'fam.count',
      promptForm: 'story',
      targetRepresentation: shape.representation ?? 'pictorial',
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
    variables: shape.variables ?? { total: 5 },
    canonicalExpression: String(answer),
    canonicalAnswer: answer,
    acceptedEquivalents: [String(answer)],
    representation: shape.representation ?? 'pictorial',
    symbolicAlongside: false,
    unknownSlot: shape.unknownSlot ?? 'total',
    countVisible: shape.countVisible ?? false,
    promptTextKey: undefined,
    promptSlots: {},
    scenarioBinding: {
      itemKind: shape.itemKind,
      containerKind: shape.containerKind,
      onScreenCounts: {},
    },
    minigameId: shape.minigameId ?? 'numeric',
    demands: { load: 1 },
    interactionDemand: 'tap',
    difficultyBand: 1,
    predictedDifficulty: { value: 0.3, se: 1, provisional: true },
    contextFamily: 'container-test',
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

describe('containerKindFor', () => {
  it('prefers the authored container', () => {
    expect(containerKindFor(bindingTask({ itemKind: 'egg', containerKind: 'pail' }))).toBe('pail');
  });

  it('falls back to what the item implies', () => {
    expect(containerKindFor(bindingTask({ itemKind: 'egg' }))).toBe('basket');
    expect(containerKindFor(bindingTask({ itemKind: 'water-scoop' }))).toBe('trough');
    expect(containerKindFor(bindingTask({ itemKind: 'straw-bundle' }))).toBe('barrow');
    expect(containerKindFor(bindingTask({ itemKind: 'scoop' }))).toBe('bucket');
  });

  it('has a word for every container it can name', () => {
    const host = makeHost();
    for (const kind of ['basket', 'bucket', 'pail', 'barrow', 'bowl', 'bin', 'trough', 'pen']) {
      const word = containerWord(host, bindingTask({ containerKind: kind }));
      expect(word, kind).not.toContain('??');
      expect(word.length, kind).toBeGreaterThan(2);
    }
  });
});

describe('item words exist for every item a template can show', () => {
  // Browser pass, 6 Aug 2026: a pail-planning prompt read "12
  // tasks.item.water-scoop.plural of water" — the generator's {items} slot
  // resolves `tasks.item.<kind>[.plural]`, and nothing pinned that every
  // authored itemKind has both entries. Now this does.
  it('every authored itemKind resolves to a word and a plural', () => {
    const merged = { ...catalogue, ...taskStrings } as Record<string, { text: string }>;
    for (const tpl of templates) {
      if (!tpl.itemKind) continue;
      expect(merged[`tasks.item.${tpl.itemKind}`], tpl.templateId).toBeDefined();
      expect(merged[`tasks.item.${tpl.itemKind}.plural`], tpl.templateId).toBeDefined();
    }
  });

  // N-17: water is not feed. The browser pass caught water fill templates
  // leaking the species feed item into a water trough — labelled and
  // coloured as feed. Stones and posts are honest water-chore props
  // (stepping the pond); feed kinds never are.
  it('no water-scenario template shows a feed item', () => {
    const FEED_KINDS = ['scoop', 'carrot-piece', 'grain-handful'];
    for (const tpl of templates) {
      if (!tpl.scenarioTags.includes('water')) continue;
      if (!tpl.itemKind) continue;
      expect(
        FEED_KINDS.includes(tpl.itemKind),
        `${tpl.templateId} shows ${tpl.itemKind} (a feed item) in a water fiction`,
      ).toBe(false);
    }
  });

  it('water fill templates author their item explicitly — the feed default must not leak', () => {
    for (const id of ['water-fill-bonds', 'water-refill-missing', 'water-count-scoops']) {
      const tpl = templates.find((x) => x.templateId === id);
      expect(tpl?.itemKind, id).toBe('water-scoop');
    }
  });
});

describe('the 3D stage speaks the same language', () => {
  it('containers translate to a stage prop style', () => {
    expect(propStyleForContainer('crate')).toBe('crates');
    expect(propStyleForContainer('box')).toBe('crates');
    expect(propStyleForContainer('bucket')).toBe('buckets');
    expect(propStyleForContainer('pail')).toBe('buckets');
    expect(propStyleForContainer('tray')).toBe('trays');
  });

  it('the source vessel follows the item being drawn from it', () => {
    expect(sourceVesselFor('scoop')).toBe('bin');
    expect(sourceVesselFor('grain-handful')).toBe('bin');
    expect(sourceVesselFor('water-scoop')).toBe('barrel');
    expect(sourceVesselFor('straw-bundle')).toBe('barrow');
    expect(sourceVesselFor('dropping')).toBe('barrow');
    expect(sourceVesselFor('egg')).toBe('basket');
  });
});

// ---------------------------------------------------------------------------
// Views: the drawn container follows the binding
// ---------------------------------------------------------------------------

describe('water scene vessels', () => {
  const fillTask = (itemKind: string, containerKind: string) =>
    bindingTask({
      itemKind,
      containerKind,
      minigameId: 'fill-to-capacity',
      variables: { capacity: 10, have: 6, missing: 4 },
      unknownSlot: 'missing',
      answer: 4,
    });

  it('draws the barrow for a mucking fill, straw-filled, not a water-blue trough', () => {
    const host = makeHost();
    waterSceneMinigame.mount(fillTask('straw-bundle', 'barrow'), host, cb);
    const vessel = host.root.querySelector<HTMLElement>('.water-trough');
    expect(vessel).not.toBeNull();
    expect(vessel?.dataset.container).toBe('barrow');
    const fill = host.root.querySelector<HTMLElement>('.water-fill');
    expect(fill?.classList.contains('water-fill--straw')).toBe(true);
    expect(fill?.classList.contains('water-fill--water')).toBe(false);
  });

  it('keeps the trough and the water for a water fill', () => {
    const host = makeHost();
    waterSceneMinigame.mount(fillTask('water-scoop', 'trough'), host, cb);
    expect(host.root.querySelector<HTMLElement>('.water-trough')?.dataset.container).toBe('trough');
    expect(
      host.root.querySelector<HTMLElement>('.water-fill')?.classList.contains('water-fill--water'),
    ).toBe(true);
  });

  it('counts on from the current feed and clears the hint as soon as the child adds a scoop', () => {
    const host = makeHost();
    waterSceneMinigame.mount(fillTask('scoop', 'bowl'), host, cb);
    const buttons = host.root.querySelectorAll<HTMLButtonElement>('.water-btn');
    buttons[1]!.click();
    buttons[2]!.click();
    expect(host.root.querySelector('[data-mg-caption]')?.textContent).toContain('You have 7. Count on to 10');
    buttons[1]!.click();
    expect(host.root.querySelector('[data-mg-caption]')).toBeNull();
  });

  it('draws the bowl for a feeding fill, filled with feed', () => {
    const host = makeHost();
    waterSceneMinigame.mount(fillTask('scoop', 'bowl'), host, cb);
    expect(host.root.querySelector<HTMLElement>('.water-trough')?.dataset.container).toBe('bowl');
    expect(
      host.root.querySelector<HTMLElement>('.water-fill')?.classList.contains('water-fill--feed'),
    ).toBe(true);
  });
});

describe('counting bench container', () => {
  const countTask = (itemKind: string, containerKind: string) =>
    bindingTask({
      itemKind,
      containerKind,
      minigameId: 'numeric',
      countVisible: true,
      variables: { total: 5 },
      answer: 5,
    });

  it('counts bales into a barrow, not the one wooden bin', () => {
    const host = makeHost();
    countingBenchMinigame.mount(countTask('bedding-bale', 'barrow'), host, cb);
    const container = host.root.querySelector<HTMLElement>('.cb-basket');
    expect(container).not.toBeNull();
    expect(container?.dataset.container).toBe('barrow');
  });

  it('counts scoops of water into the trough', () => {
    const host = makeHost();
    countingBenchMinigame.mount(countTask('water-scoop', 'trough'), host, cb);
    expect(host.root.querySelector<HTMLElement>('.cb-basket')?.dataset.container).toBe('trough');
  });
});

describe('basket planner — the noun changes with the art (N-10)', () => {
  // perGroup unknown: the baskets are given, so they stand on the shelf
  // from the first frame — the groups-unknown variant starts with none.
  const planTask = (itemKind: string, containerKind: string) =>
    bindingTask({
      itemKind,
      containerKind,
      minigameId: 'basket-planner',
      variables: { total: 6, groups: 2, perGroup: 3 },
      unknownSlot: 'perGroup',
      answer: 3,
    });

  it('plans barrows for a mucking chore — art and words together', () => {
    const host = makeHost();
    basketPlannerMinigame.mount(planTask('straw-bundle', 'barrow'), host, cb);

    const containers = [...host.root.querySelectorAll<HTMLElement>('.bp-basket')];
    expect(containers.length).toBeGreaterThan(0);
    for (const el of containers) {
      expect(el.dataset.container).toBe('barrow');
      expect(el.getAttribute('aria-label') ?? '').toContain('Barrow');
    }
    // The chrome speaks barrow too — never a basket over barrow art.
    const text = host.root.textContent ?? '';
    expect(text).not.toContain('basket');
  });

  it('still plans baskets for eggs', () => {
    const host = makeHost();
    basketPlannerMinigame.mount(planTask('egg', 'basket'), host, cb);
    const containers = [...host.root.querySelectorAll<HTMLElement>('.bp-basket')];
    expect(containers.length).toBeGreaterThan(0);
    for (const el of containers) {
      expect(el.dataset.container).toBe('basket');
      expect(el.getAttribute('aria-label') ?? '').toContain('Basket');
    }
  });
});
