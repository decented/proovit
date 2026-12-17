/**
 * A counting job stays inside the skill it practises: "count to 5" never
 * shows 8 droppings or 12 eggs; "count to 10" and "make 10" never go past 10.
 * Checked on freshly sampled jobs and on the curated fallbacks (the path
 * taken when sampling is rejected), in every chore, on a new two-pen farm
 * and on a grown one.
 */

import { describe, expect, it } from 'vitest';
import type { TaskIntent } from '@core/types';
import type { WorldSnapshot } from '@core/ports';
import { createRng } from '@core/rng';
import { countingCap, DeterministicTaskGenerator, type GeneratorOptions } from '@core/generator/generator';
import { atoms } from '@content/atoms';
import { animalRegistry } from '@content/animals';
import { templates } from '@content/templates';
import { currencies } from '@content/currencies';
import { wholesalerItems } from '@content/wholesaler';
import { catalogue } from '@content/strings';

const gen = (options: GeneratorOptions = {}) => new DeterministicTaskGenerator(
  {
    templates, animals: animalRegistry, wholesaler: wholesalerItems,
    currencies: Object.fromEntries(currencies.map((c) => [c.code, c])),
    resolveString: (key: string) => catalogue[key]?.text ?? key,
  },
  'counting-range',
  options,
);

const herd = (...pens: [string, number][]) => pens.flatMap(([speciesId, n]) =>
  Array.from({ length: n }, (_, i) => ({ speciesId, name: `${speciesId}-${i}` })));
const worlds: [string, WorldSnapshot['animals']][] = [
  ['new farm', herd(['goat', 1], ['chicken', 1])],
  ['grown farm', herd(['goat', 3], ['chicken', 6], ['rabbit', 4], ['guinea-pig', 4], ['sheep', 3], ['donkey', 2])],
];
const chores: [string, string][] = [
  ['feeding', 'goat-pen'], ['water', 'goat-pen'], ['mucking-out', 'chicken-coop'], ['egg-collection', 'chicken-coop'],
];
const intent = (atomId: string): TaskIntent => ({
  cueItemId: `${atomId}#story`, atomId, familyId: `fam.${atomId}`, promptForm: 'story',
  targetRepresentation: 'pictorial', stage: 'M1', purpose: 'choreRequired', schedulerReason: 'test',
  selectionReasonCodes: ['choreRequired'], predictedRecall: null, previousIntervalSeconds: null,
  contextNovelty: 'practised', isBridgeItem: false, isDelayedCheck: false,
});

const countingAtoms = atoms.filter((a) => countingCap(a.id) != null).map((a) => a.id);

describe('counting jobs stay inside their range', () => {
  it('reads the top number from the skill', () => {
    expect(countingCap('counting.cardinality.to5')).toBe(5);
    expect(countingCap('counting.cardinality.to10')).toBe(10);
    expect(countingCap('counting.compose.within10')).toBe(10);
    expect(countingCap('bonds.to10.3plus7')).toBeNull();
    expect(countingCap('mult.fact.2x10')).toBeNull();
    expect(countingAtoms).toEqual(expect.arrayContaining(['counting.cardinality.to5', 'counting.subitise.to5']));
  });

  for (const [label, options] of [['sampled', {}], ['curated fallback', { forceRejectGenerated: true }]] as const) {
    it(`never goes past the skill's top number (${label})`, () => {
      const g = gen(options);
      const over: string[] = [];
      let checked = 0;
      for (const atomId of countingAtoms) {
        const cap = countingCap(atomId)!;
        for (const [worldName, animals] of worlds) {
          for (const [scenario, locationId] of chores) {
            for (let i = 0; i < 8; i++) {
              const world: WorldSnapshot = {
                animals, unlockedSpecies: [...new Set(animals.map((a) => a.speciesId))], supplies: {},
                currencyCode: 'GBP', locationId,
              };
              const task = g.generate({
                profileId: `p-${i}`, intent: intent(atomId), scaffold: 0 as never, world,
                recentContextFamilies: [], rng: createRng(`${atomId}-${scenario}-${i}`), scenarioTag: scenario,
              });
              checked++;
              const values = [task.canonicalAnswer, ...Object.values(task.variables)];
              if (values.some((v) => v > cap)) {
                over.push(`${atomId} ${worldName} ${scenario}: ${task.templateId} ${JSON.stringify(task.variables)}`);
              }
            }
          }
        }
      }
      expect(checked).toBeGreaterThan(300);
      expect(over).toEqual([]);
    });
  }
});
