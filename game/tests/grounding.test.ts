/**
 * Husbandry grounding (decision N-17): a task that CLAIMS something about the
 * real farm — trough sizes, nest yields, herd needs, feed rates — must not
 * contradict the registry the farm actually runs on. The maths emerges from
 * the animals, or the story is a lie.
 *
 * Property sweep: each flagged template is generated many times against the
 * REAL registries and the real starter world; every claim is checked against
 * the same care data the world simulates with.
 */

import { describe, expect, it } from 'vitest';
import type { TaskIntent, TaskPurpose, ValidatedTaskInstance } from '@core/types';
import type { WorldSnapshot } from '@core/ports';
import { createRng } from '@core/rng';
import { DeterministicTaskGenerator } from '@core/generator/generator';
import type { AuthoredTemplate } from '@core/generator/authoring';
import { templates } from '@content/templates';
import { catalogue } from '@content/strings';
import { tasks as taskStrings } from '@content/strings/en-GB/tasks';
import { animalRegistry, starterSpecies } from '@content/animals';
import { currencies as realCurrencies } from '@content/currencies';
import { wholesalerItems } from '@content/wholesaler';

const mergedStrings: Record<string, { text: string }> = { ...catalogue, ...taskStrings };
const resolveString = (key: string): string =>
  mergedStrings[key]?.text ?? (key.split('.').pop() ?? key).replace(/-/g, ' ');

function realWorld(): WorldSnapshot {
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
    purpose: 'due' as TaskPurpose,
    schedulerReason: 'grounding-test',
    selectionReasonCodes: [],
    predictedRecall: null,
    previousIntervalSeconds: null,
    contextNovelty: 'practised',
    isBridgeItem: false,
    isDelayedCheck: false,
  };
}

function byId(templateId: string): AuthoredTemplate {
  const t = templates.find((x) => x.templateId === templateId);
  expect(t, templateId).toBeDefined();
  return t!;
}

function atomFor(t: AuthoredTemplate): string {
  const sel = t.atomSelectors[0]!;
  return sel.endsWith('*') ? `${sel.slice(0, -1)}t1` : sel;
}

const speciesOf = (id: string) => animalRegistry.find((d) => d.speciesId === id)!;

/** Generate `n` instances of one template with the real registries. */
function sample(templateId: string, n = 20): ValidatedTaskInstance[] {
  const t = byId(templateId);
  const out: ValidatedTaskInstance[] = [];
  for (let i = 0; i < n; i++) {
    const gen = new DeterministicTaskGenerator(
      {
        templates: [t],
        animals: animalRegistry,
        currencies: Object.fromEntries(realCurrencies.map((c) => [c.code, c])),
        wholesaler: wholesalerItems,
        resolveString,
      },
      'test-build',
    );
    out.push(
      gen.generate({
        profileId: `p${i}`,
        intent: makeIntent(atomFor(t)),
        scaffold: 'B',
        world: realWorld(),
        recentContextFamilies: [],
        rng: createRng(i + 1, 'ground'),
      }),
    );
  }
  return out;
}

function boundSpecies(inst: ValidatedTaskInstance) {
  const id = inst.scenarioBinding.animalSpecies;
  expect(id, `${inst.templateId} must bind a species`).toBeDefined();
  return speciesOf(id!);
}

describe('the trough never lies', () => {
  it('water-count-scoops fills within the real trough', () => {
    for (const inst of sample('water-count-scoops')) {
      const cap = boundSpecies(inst).care.troughCapacity;
      expect(inst.variables.total, inst.instanceId).toBeLessThanOrEqual(cap);
    }
  });

  // water-drunk-left moved its fiction to the rain barrel (farm stock, not a
  // registry entity) so subtraction facts past the trough's size stay honest
  // — the trough claim itself now lives only in templates that respect it.
});

describe('the nests never lie', () => {
  it('egg-add-nests keeps each shelf within the whole flock\'s real yield', () => {
    const hen = speciesOf('chicken');
    const flockMax = hen.count * hen.care.eggsPerNestRange![1];
    for (const inst of sample('egg-add-nests')) {
      expect(inst.variables.a, inst.instanceId).toBeLessThanOrEqual(flockMax);
      expect(inst.variables.b, inst.instanceId).toBeLessThanOrEqual(flockMax);
    }
  });

  it('egg-collect-remaining never claims more eggs than the whole flock can lay', () => {
    const hen = speciesOf('chicken');
    const flockMax = hen.count * hen.care.eggsPerNestRange![1];
    for (const inst of sample('egg-collect-remaining')) {
      expect(inst.variables.capacity, inst.instanceId).toBeLessThanOrEqual(flockMax);
    }
  });

  it('count-eggs stays within the flock yield', () => {
    const hen = speciesOf('chicken');
    const flockMax = hen.count * hen.care.eggsPerNestRange![1];
    for (const inst of sample('count-eggs')) {
      expect(inst.variables.total, inst.instanceId).toBeLessThanOrEqual(flockMax);
    }
  });
});

describe('the wholesaler asks about the real herd', () => {
  it('wholesale-rate-days uses the herd\'s actual bags-per-day', () => {
    for (const inst of sample('wholesale-rate-days')) {
      const s = boundSpecies(inst);
      const herdRate = Math.max(1, Math.round(s.count * s.care.bagsPerDayPerAnimal));
      expect(inst.variables.bagsPerDay, `${inst.instanceId} (${s.speciesId})`).toBe(herdRate);
    }
  });

  it('wholesale-days-left uses the herd\'s actual bags-per-day', () => {
    for (const inst of sample('wholesale-days-left')) {
      const s = boundSpecies(inst);
      const herdRate = Math.max(1, Math.round(s.count * s.care.bagsPerDayPerAnimal));
      expect(inst.variables.perDay, `${inst.instanceId} (${s.speciesId})`).toBe(herdRate);
    }
  });
});

describe('feed and bedding follow the herd', () => {
  it('muck-straw-order has one stall per animal actually in the pen', () => {
    for (const inst of sample('muck-straw-order')) {
      const s = boundSpecies(inst);
      expect(inst.variables.stalls, inst.instanceId).toBe(s.count);
    }
  });

  // Bowls, bins, barrels and barrows are EQUIPMENT, not registry entities —
  // they come in whatever size the fact needs, so those templates carry the
  // curriculum's full range honestly. Registry claims (trough, nests, pen,
  // rations, herd rates) are the ones pinned above and below.

  it('muck-clear-remaining keeps the pen\'s bedding within what the herd uses', () => {
    for (const inst of sample('muck-clear-remaining')) {
      const s = boundSpecies(inst);
      const bedding = s.care.beddingPerAnimalRange ?? [1, 3];
      expect(inst.variables.capacity, inst.instanceId).toBeLessThanOrEqual(s.count * bedding[1]);
    }
  });

  it('muck-share-bedding shares a real bedding ration per animal', () => {
    for (const inst of sample('muck-share-bedding')) {
      const s = boundSpecies(inst);
      const range = s.care.beddingPerAnimalRange;
      expect(range, `${s.speciesId} needs a bedding rate in the registry`).toBeDefined();
      expect(inst.variables.amountEach, inst.instanceId).toBeGreaterThanOrEqual(range![0]);
      expect(inst.variables.amountEach, inst.instanceId).toBeLessThanOrEqual(range![1]);
    }
  });
});
