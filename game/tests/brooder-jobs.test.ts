/**
 * Progression slice 2: the brooder's jobs, the chicks kept to the brooder,
 * and the cockerel kept out of the egg maths.
 *
 *  - Every brooder job is a bond to 10 on the chicks or the ten-hole feeder,
 *    and the frame shows exactly the numbers the words say.
 *  - Nothing about the chicks is posed anywhere else on the farm, in any
 *    pen, the farm-wide fallback or an embedded flow.
 *  - The cockerel lays nothing and is never counted as one of the hens.
 */

import { describe, expect, it } from 'vitest';
import type { ChoreId, TaskIntent, ValidatedTaskInstance, WorldSave } from '@core/types';
import type { WorldSnapshot } from '@core/ports';
import { createRng } from '@core/rng';
import { DeterministicTaskGenerator } from '@core/generator/generator';
import { templateServesAtom } from '@core/generator/authoring';
import { matchesRequestedFact } from '@core/generator/deliveredFact';
import { dailyBagsNeeded } from '@core/economy/consequences';
import { applyEggCollection } from '@core/economy/produce';
import { applyArrival } from '@core/economy/arrivals';
import { buildChores } from '@core/session/director';
import { animalRegistry, careSpecies, chickDef, cockerelDef, getAnimalDef, motherHenOf } from '@content/animals';
import { templates } from '@content/templates';
import { currencies } from '@content/currencies';
import { wholesalerItems } from '@content/wholesaler';
import { catalogue, t } from '@content/strings';
import { arrivalLineKey, choreMinigames, choreOwnsTemplate, newWorldSave, placeConceptAtom, placeHasOwnJobs, placeSpareAtom } from '@app/game';

const gen = new DeterministicTaskGenerator(
  {
    templates, animals: animalRegistry,
    currencies: Object.fromEntries(currencies.map((c) => [c.code, c])),
    wholesaler: wholesalerItems,
    resolveString: (key: string) => catalogue[key]?.text ?? key,
  },
  'brooder-test',
);

const intent = (atomId: string): TaskIntent => ({
  cueItemId: `${atomId}#story`, atomId, familyId: `fam.${atomId}`, promptForm: 'story',
  targetRepresentation: 'pictorial', stage: 'M1', purpose: 'choreRequired', schedulerReason: 'test',
  selectionReasonCodes: ['choreRequired'], predictedRecall: null, previousIntervalSeconds: null,
  contextNovelty: 'practised', isBridgeItem: false, isDelayedCheck: false,
} as TaskIntent);

/** A grown farm with every species in it, the brood and the cockerel included. */
const farm = animalRegistry.flatMap((def) =>
  def.defaultNames.slice(0, def.count).map((name) => ({ speciesId: def.speciesId, name })));
const world = (locationId: string | null): WorldSnapshot => ({
  animals: farm, unlockedSpecies: animalRegistry.map((d) => d.speciesId), supplies: {}, currencyCode: 'GBP', locationId,
});

let seq = 0;
const generate = (atomId: string, choreId: string, locationId: string | null): ValidatedTaskInstance =>
  gen.generate({
    profileId: 'p', intent: intent(atomId), scaffold: { level: 0 } as never, world: world(locationId),
    recentContextFamilies: [], rng: createRng(`brooder-${seq++}`), scenarioTag: choreId, recentAnswers: [],
  });

/** The game's own launch at a pen (runChore): the due atom, else the place's spare, else its concept. */
function launch(atomId: string, choreId: ChoreId, habitat: string): { atomId: string; task: ValidatedTaskInstance } {
  const ctx = { placed: true, items: new Map(), nowMs: 0 };
  const ok = (task: ValidatedTaskInstance, asked: string) => {
    const tpl = templates.find((x) => x.templateId === task.templateId)!;
    return choreMinigames(choreId).includes(String(task.minigameId)) && choreOwnsTemplate(task.templateId, choreId)
      && (!placeHasOwnJobs(habitat) || (templateServesAtom(tpl, asked) && matchesRequestedFact(task, asked)));
  };
  let asked = atomId;
  let task: ValidatedTaskInstance | null = null;
  try { task = generate(asked, choreId, habitat); } catch { task = null; }
  if (!task || !ok(task, asked)) {
    const spare = placeSpareAtom(habitat, choreId, ctx);
    asked = asked === spare ? placeConceptAtom(habitat, choreId) : spare;
    task = generate(asked, choreId, habitat);
  }
  return { atomId: asked, task };
}

const ASKED = [
  'bonds.to10.4plus6', 'bonds.to10.3plus7', 'bonds.to10.1plus9', 'bonds.to20.13plus7', 'bonds.partwhole',
  'mult.fact.10x3', 'mult.fact.2x5', 'div.fact.20by10', 'div.concept.sharing', 'mult.concept.array',
  'add.fact.4plus5', 'sub.fact.10minus4', 'counting.cardinality.7',
];

describe('the brooder poses its own jobs, always a bond to 10', () => {
  it('feeds and counts the chicks, and nothing else, every morning', () => {
    const chores = buildChores(4, ['goat-pen', 'chicken-coop', 'brooder', 'chicken-coop'], ['chicken-coop'], { brooder: chickDef.care.jobs! });
    expect(chores.filter((c) => c.habitat === 'brooder').map((c) => c.choreId)).toEqual(['feeding', 'headcount']);
    // The hens and the cockerel are one row of jobs, never two.
    expect(chores.filter((c) => c.habitat === 'chicken-coop' && c.choreId === 'feeding')).toHaveLength(1);
    expect(chores.some((c) => c.choreId === 'headcount' && c.habitat !== 'brooder')).toBe(false);
  });

  for (const choreId of ['feeding', 'headcount'] as const) {
    it(`a ${choreId} job at the brooder: the chicks or the feeder, ten in all, the frame matching the words`, () => {
      for (const asked of ASKED) {
        const { atomId, task } = launch(asked, choreId, 'brooder');
        expect(task.templateId, `${asked}`).toBe(choreId === 'feeding' ? 'brooder-feeder' : 'brooder-headcount');
        expect(task.variables.capacity, asked).toBe(10);
        expect(Number(task.variables.have) + Number(task.variables.missing), asked).toBe(10);
        expect(task.canonicalAnswer, asked).toBe(task.variables.missing);
        // What is recorded is a bond to 10, or the bond concept: never a times or sharing fact.
        expect(atomId, asked).toMatch(/^bonds\.(to10\.|partwhole$)/);
        // The words say the numbers the frame shows.
        const text = t(task.promptTextKey, task.promptSlots);
        expect(text, asked).toContain(String(task.variables.have));
        expect(text, asked).not.toMatch(/lots of|share|each/);
      }
    });
  }

  it('a bond to 10 that is due is posed as that very bond', () => {
    const { atomId, task } = launch('bonds.to10.3plus7', 'headcount', 'brooder');
    expect(atomId).toBe('bonds.to10.3plus7');
    expect([task.variables.have, task.variables.missing].map(Number).sort()).toEqual([3, 7]);
  });
});

describe('the chicks are never posed anywhere but the brooder', () => {
  const pens = [...new Set(animalRegistry.map((d) => d.habitat))].filter((h) => h !== 'brooder');
  const tags = ['feeding', 'water', 'mucking-out', 'egg-collection', 'counting', 'settlement', 'purchase', 'wholesaler'];

  it('no other pen, the farm-wide fallback or an embedded flow binds a chick or a brooder template', () => {
    let checked = 0;
    for (const loc of [...pens, null]) {
      for (const tag of tags) {
        for (const asked of ASKED) {
          let task: ValidatedTaskInstance;
          try { task = generate(asked, tag, loc); } catch { continue; }
          checked++;
          const tpl = templates.find((x) => x.templateId === task.templateId)!;
          expect(tpl.onlyAt, `${loc} ${tag} ${asked}`).toBeUndefined();
          expect(task.scenarioBinding.animalSpecies, `${loc} ${tag} ${asked}`).not.toBe('chick');
          expect(t(task.promptTextKey, task.promptSlots), `${loc} ${tag} ${asked}`).not.toMatch(/\bchicks?\b/i);
        }
      }
    }
    expect(checked).toBeGreaterThan(200);
  });

  it('keeps the chicks and the cockerel out of the shared pen stories and the feed bags', () => {
    expect(careSpecies).not.toContain('chick');
    expect(careSpecies).not.toContain('cockerel');
    for (const tpl of templates) {
      if (tpl.onlyAt) continue;
      expect(tpl.speciesPool ?? [], tpl.templateId).not.toContain('chick');
      expect(tpl.speciesPool ?? [], tpl.templateId).not.toContain('cockerel');
    }
    expect(dailyBagsNeeded(chickDef) || 0).toBe(0);
    expect(dailyBagsNeeded(cockerelDef) || 0).toBe(0);
    expect(wholesalerItems.some((w) => w.species === 'chick' || w.species === 'cockerel')).toBe(false);
  });
});

describe('the cockerel', () => {
  const withHens = (n: number, cockerel: boolean): WorldSave => {
    const save = newWorldSave('p-eggs');
    const hens = Array.from({ length: n }, (_, i) => ({ ...save.animals[1]!, animalId: `chicken-${i}`, name: `Hen ${i}`, trust: 0.8 }));
    const rusty = { ...save.animals[1]!, animalId: 'cockerel-0', speciesId: 'cockerel', name: 'Rusty', trust: 0.8 };
    return { ...save, animals: [save.animals[0]!, ...hens, ...(cockerel ? [rusty] : [])],
      unlockedSpecies: cockerel ? [...save.unlockedSpecies, 'cockerel'] : save.unlockedSpecies };
  };

  it('lays nothing: the egg basket fills the same with him as without him', () => {
    for (const n of [1, 3, 6]) {
      const eggs = (s: WorldSave) => applyEggCollection(s, 'chicken-coop', animalRegistry).inventory.supplies;
      expect(eggs(withHens(n, true)), `${n} hens`).toEqual(eggs(withHens(n, false)));
    }
    expect(getAnimalDef('cockerel')!.care.producesEggs).toBe(false);
  });

  it('is never one of the hens in a hen-house story', () => {
    for (const tag of ['feeding', 'egg-collection', 'mucking-out', 'water']) {
      for (const asked of ASKED) {
        let task: ValidatedTaskInstance;
        try { task = generate(asked, tag, 'chicken-coop'); } catch { continue; }
        expect(task.scenarioBinding.animalSpecies ?? 'chicken', `${tag} ${asked}`).not.toBe('cockerel');
        expect(task.scenarioBinding.animalNames ?? [], `${tag} ${asked}`).not.toContain('Rusty');
        // The hens counted are the hens: his presence never adds one.
        if (task.scenarioBinding.animalSpecies === 'chicken' && task.scenarioBinding.animalCount !== undefined) {
          expect(task.scenarioBinding.animalCount).toBeLessThanOrEqual(getAnimalDef('chicken')!.count);
        }
      }
    }
  });

  it('moves in without setting the hen house back', () => {
    const save = { ...withHens(2, false), habitatCleanliness: { 'goat-pen': 0.9, 'chicken-coop': 0.95 } };
    const after = applyArrival(save, { speciesId: 'cockerel', herd: 1 }, cockerelDef, 20, animalRegistry);
    expect(after.habitatCleanliness['chicken-coop']).toBe(0.95);
    expect(after.animals.filter((a) => a.speciesId === 'cockerel')).toHaveLength(1);
    // Petting him waits on the hens' eggs in his own words, never "has laid".
    expect(t('pet.wait.egg-collection.cockerel', { name: 'Rusty' })).not.toMatch(/laid/);
  });
});

describe('the mother hen and the arrival words', () => {
  it('is Marigold on a new farm, and named in the chicks’ arrival', () => {
    const save = newWorldSave('p-new');
    expect(motherHenOf(save.animals)!.name).toBe('Marigold');
    const line = t('growth.arrived.chick', { mother: 'Marigold' });
    expect(line).toContain('Ten chicks');
    expect(line).toContain('brooder');
    expect(line).toContain('Marigold');
    expect(t('homes.coming.chick')).toBe('Ten chicks are coming to the brooder. They move in after mornings of caring for the farm.');
  });

  it('greets the chicks without a mother sentence when there is no hen', () => {
    expect(arrivalLineKey('chick', false, 10, true)).toBe('growth.arrived.chick');
    const key = arrivalLineKey('chick', false, 10, false);
    expect(key).toBe('growth.arrived.chick.noMother');
    const line = t(key, { mother: '' });
    expect(line).toContain('Ten chicks');
    expect(line).not.toMatch(/hatch|\bgoes\b/);
    expect(line).not.toMatch(/^\s|\s{2}/);
    // Other species are unchanged by the mother.
    expect(arrivalLineKey('goat', false, 1, false)).toBe('growth.arrivedOne');
    expect(arrivalLineKey('chick', true, 10, false)).toBe('growth.companion');
  });

  it('has every brooder job word the care board and the HUD build from the job id', () => {
    for (const key of ['care.column.headcount', 'care.chore.headcount', 'chore.headcount.label', 'chore.headcount.invite',
      'chore.headcount.done', 'care.consequence.headcount', 'care.hands.headcount', 'pet.wait.headcount', 'habitat.brooder',
      'animal.species.chick', 'animal.species.chick.plural', 'animal.species.cockerel', 'animal.species.cockerel.plural',
      'caption.cue.animal.chick', 'caption.cue.animal.cockerel']) {
      expect(catalogue[key], key).toBeDefined();
    }
  });
});
