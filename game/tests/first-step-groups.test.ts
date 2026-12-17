/**
 * N-63: a new keeper's equal-groups and sharing jobs stay small.
 *
 * A fresh farm's first morning served equal groups as 6 × 6 = 36 and 18 ÷ 6.
 * The concept templates sample their whole range (rows and columns 2 to 6,
 * groups up to 8, wholes up to 36), and nothing narrowed a concept job for a
 * child who has not yet shown the tens. Until the tens are shown, a
 * multiplication or division concept job keeps one of its numbers a group of
 * 2, 5 or 10 and its whole at most 20. Facts the scheduler asks for and the
 * "have a go?" probes are not touched.
 */

import { describe, expect, it } from 'vitest';
import type { TaskIntent, ValidatedTaskInstance } from '@core/types';
import { createRng } from '@core/rng';
import { DeterministicTaskGenerator, fitsSmallGroups } from '@core/generator/generator';
import { buildChores } from '@core/session/director';
import { animalRegistry } from '@content/animals';
import { atoms } from '@content/atoms';
import { templates } from '@content/templates';
import { currencies } from '@content/currencies';
import { wholesalerItems } from '@content/wholesaler';
import { catalogue } from '@content/strings';
import { newWorldSave } from '@app/game';

const CONCEPTS = ['mult.concept.equal-groups', 'mult.concept.repeated-addition', 'mult.concept.array', 'mult.concept.notation', 'div.concept.sharing', 'div.concept.grouping'];
const SEEDS = 60;

const save = newWorldSave('p-first');
const unlocked = animalRegistry.filter((d) => save.unlockedSpecies.includes(d.speciesId));
const chores = buildChores(1, unlocked.map((d) => d.habitat), unlocked.filter((d) => d.care.producesEggs).map((d) => d.habitat));

function intentFor(atomId: string, i: number): TaskIntent {
  return {
    cueItemId: `${atomId}#story`, atomId, familyId: atoms.find((a) => a.id === atomId)!.factFamilyId ?? `fam.${atomId}`,
    promptForm: 'story', targetRepresentation: i % 2 ? 'pictorial' : 'animal-manipulative', stage: 'M1',
    purpose: 'new', schedulerReason: 'test', selectionReasonCodes: ['NEW_ITEM'], predictedRecall: null,
    previousIntervalSeconds: null, contextNovelty: 'new-values', isBridgeItem: false, isDelayedCheck: false,
  };
}

function firstMorningJobs(atomIds: readonly string[], smallGroups: boolean): ValidatedTaskInstance[] {
  const out: ValidatedTaskInstance[] = [];
  for (const atomId of atomIds) {
    for (const chore of chores) {
      for (let i = 0; i < SEEDS; i++) {
        const gen = new DeterministicTaskGenerator({
          templates, animals: animalRegistry, currencies: Object.fromEntries(currencies.map((c) => [c.code, c])),
          wholesaler: wholesalerItems, resolveString: (k: string) => catalogue[k]?.text ?? k,
        }, 'test');
        out.push(gen.generate({
          profileId: 'p-first', intent: intentFor(atomId, i), scaffold: 'A', recentContextFamilies: [],
          world: { animals: save.animals.map((a) => ({ speciesId: a.speciesId, name: a.name })), unlockedSpecies: save.unlockedSpecies,
            supplies: {}, currencyCode: 'GBP', locationId: chore.habitat ?? null },
          rng: createRng(`first-${atomId}-${chore.choreId}-${chore.habitat}-${i}`), scenarioTag: chore.choreId,
          // With and without an answer memory, as the game runs either.
          ...(i % 3 ? { recentAnswers: [i % 9 + 1, 5, 10] } : {}),
          smallGroups,
        }));
      }
    }
  }
  return out;
}

describe('a new keeper’s equal groups and sharing stay small (N-63)', () => {
  it('without the rule, first-morning concept jobs reach 6 × 6 and 18 ÷ 6', () => {
    const jobs = firstMorningJobs(CONCEPTS, false);
    expect(jobs.filter((j) => !fitsSmallGroups(j)).length).toBeGreaterThan(jobs.length / 5);
    expect(jobs.some((j) => j.canonicalAnswer > 20 || /^(\d+) \/ /.test(j.canonicalExpression) && Number(j.canonicalExpression.split(' ')[0]) > 20)).toBe(true);
  });

  it('with it, every equal-groups, array and sharing job is a group of 2, 5 or 10 within 20, over many seeds', () => {
    const jobs = firstMorningJobs(CONCEPTS, true);
    expect(jobs.length).toBe(CONCEPTS.length * chores.length * SEEDS);
    for (const j of jobs) expect(fitsSmallGroups(j), `${j.intent.atomId} ${j.templateId}: ${j.canonicalExpression}`).toBe(true);
    // Still a spread of jobs, not one sum.
    expect(new Set(jobs.map((j) => j.canonicalExpression)).size).toBeGreaterThan(10);
  });

  it('leaves facts the scheduler asks for, and the "have a go?" probe, as they are', () => {
    const [probe] = firstMorningJobs(['mult.fact.2x10'], true);
    expect(probe!.canonicalAnswer).toBe(20);
    const facts = firstMorningJobs(['mult.fact.6x6'], true);
    expect(facts.some((j) => j.canonicalAnswer === 36)).toBe(true);
  });

  it('judges a job by its own sum', () => {
    expect(fitsSmallGroups({ canonicalExpression: '6 * 6', canonicalAnswer: 36 })).toBe(false);
    expect(fitsSmallGroups({ canonicalExpression: '18 / 6', canonicalAnswer: 3 })).toBe(false);
    expect(fitsSmallGroups({ canonicalExpression: '3 * 4', canonicalAnswer: 12 })).toBe(false);
    expect(fitsSmallGroups({ canonicalExpression: '4 * 5', canonicalAnswer: 20 })).toBe(true);
    expect(fitsSmallGroups({ canonicalExpression: '10 / 2', canonicalAnswer: 5 })).toBe(true);
    expect(fitsSmallGroups({ canonicalExpression: '12 / 3', canonicalAnswer: 4 })).toBe(false);
    expect(fitsSmallGroups({ canonicalExpression: '10 * 3', canonicalAnswer: 30 })).toBe(false);
  });
});
