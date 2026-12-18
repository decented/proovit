/** @vitest-environment jsdom */
import { it, expect, vi } from 'vitest';
import { choreMinigames, choreOwnsTemplate, newWorldSave } from '@app/game';
import { readMathsMap } from '@app/shell/parent/mathsMap';
import { observedQuestion } from '@app/shell/parent/weeklyNote';
import { animalRegistry } from '@content/animals';
import { atoms } from '@content/atoms';
import { currencies } from '@content/currencies';
import { catalogue, t } from '@content/strings';
import { templates } from '@content/templates';
import { wholesalerItems } from '@content/wholesaler';
import { fixedClock } from '@core/clock';
import { assembleEvidence } from '@core/evidence/assemble';
import { isIndependentSuccess } from '@core/evidence/independence';
import { deliveredFact } from '@core/generator/deliveredFact';
import { DeterministicTaskGenerator } from '@core/generator/generator';
import { solve } from '@core/generator/solver';
import { createEmptyLearnerState, createLearnerModel } from '@core/learner/learnerModel';
import { createRng } from '@core/rng';
import { practiceFacts, practiceTableOrder, type PracticeSet } from '@core/scheduler/tablePractice';
import { choresForResidents } from '@core/session/director';
import type { ActivityResult, TaskIntent } from '@core/types';
import { minigameRegistry } from '@ui/minigames';
import type { MinigameHost } from '@ui/minigames/contract';

/**
 * A fresh farm has one of each animal. Exercise the actual focus requests
 * in both pens, including the small-groups guard, the direct entry form,
 * the single result and the example a grown-up can read. The generator
 * tests separately cover a grown herd. Piece placement has its own tests.
 */
const save = newWorldSave('keeper');
const jobs = choresForResidents(1, animalRegistry.filter(a => save.unlockedSpecies.includes(a.speciesId)));
const sets: PracticeSet[] = [...practiceTableOrder, 'bonds-5', 'bonds-10', 'bonds-20'];
const facts = [...new Set(sets.flatMap(practiceFacts))];
const learner = createEmptyLearnerState(save.profileId);
const model = createLearnerModel({ atoms, schedulerState: () => null });
const generator = new DeterministicTaskGenerator({
  templates, animals: animalRegistry, currencies: Object.fromEntries(currencies.map(c => [c.code, c])),
  wholesaler: wholesalerItems, resolveString: key => catalogue[key]?.text ?? key,
}, 'test');

function questionFor({ choreId, habitat }: typeof jobs[number], atomId: string) {
  const intent: TaskIntent = {
    atomId, cueItemId: atomId + '#story', familyId: atoms.find(a => a.id === atomId)?.factFamilyId ?? 'fam.' + atomId,
    promptForm: 'story', targetRepresentation: 'pictorial', stage: 'M1', purpose: 'choreRequired',
    schedulerReason: 'test', selectionReasonCodes: ['choreRequired', atomId.startsWith('bonds.') ? 'BOND_PRACTICE' : 'TABLE_PRACTICE'],
    predictedRecall: null, previousIntervalSeconds: null, contextNovelty: 'practised', isBridgeItem: false, isDelayedCheck: false,
  };
  const scaffold = model.scaffoldFor(atomId, learner);
  const instance = generator.generate({
    profileId: save.profileId, intent, scaffold, recentContextFamilies: [], rng: createRng(7, atomId),
    scenarioTag: choreId, smallGroups: true, world: {
      animals: save.animals, unlockedSpecies: save.unlockedSpecies, supplies: save.inventory.supplies,
      currencyCode: save.wallet.currencyCode, locationId: habitat ?? null,
    },
  });
  return { intent, scaffold, instance };
}

it('covers all seven cards and each selectable fact', () => {
  expect(jobs).toHaveLength(7);
  expect(facts.filter(id => id.startsWith('mult.'))).toHaveLength(66);
  expect(facts.filter(id => id.startsWith('div.'))).toHaveLength(121);
  expect(facts.filter(id => id.startsWith('bonds.'))).toHaveLength(19);
});

it.each(jobs)('first-day focus at $habitat for $choreId', async job => {
  vi.useFakeTimers();
  const noop = () => undefined;
  const host: MinigameHost = {
    root: document.createElement('div'), t, reducedMotion: true, tapToPlace: false,
    audio: { speak: async () => {}, speakText: async () => {}, cancel: noop, attachHoldToHear: noop },
    cues: { correct: noop, gentleRetry: noop, purchase: noop, animal: noop, ui: noop },
  };
  document.body.append(host.root);
  try {
    for (const atomId of facts) {
      const { instance, intent, scaffold } = questionFor(job, atomId);
      const label = atomId + ' with ' + instance.templateId;
      expect(deliveredFact(instance, atomId), label).toBe(atomId);
      expect(choreMinigames(job.choreId), label).toContain(instance.minigameId);
      expect(choreOwnsTemplate(instance.templateId, job.choreId), label).toBe(true);
      const results: ActivityResult[] = [];
      const handle = minigameRegistry.get(instance.minigameId)!.mount(instance, host, {
        onCommit: r => results.push(r), onErrorClassified: noop, onHintRequested: noop, onExit: noop, onDecline: noop,
      });
      try {
        const prompt = host.root.querySelector('.mg-prompt')!.firstElementChild!.textContent;
        expect(prompt, label).not.toMatch(/\{\w+\}/);
        const answer = solve(instance.canonicalExpression);
        const form = host.root.querySelector<HTMLFormElement>('form.mg-answer')!;
        form.querySelector('input')!.value = String(answer);
        form.requestSubmit();
        await vi.advanceTimersByTimeAsync(30_000);
        expect(results, label).toHaveLength(1);
        const record = assembleEvidence({
          instance, result: results[0]!, intent, diagnosis: null, stateBefore: [], stateAfter: [], scored: true,
          adaptation: { presentationModesOffered: ['text'], presentationModesUsed: ['text'], inputMode: 'keyboard',
            adaptationReasonsActive: [], accessDiscountApplied: 0, childRelativeLatencyZ: null },
          session: { profileId: save.profileId, sessionId: 'visit', seq: 1, gameDay: 1, dayPhase: 'morning',
            appVersion: 'test', contentVersion: 'test' },
          clock: fixedClock(1000), scaffoldLevel: scaffold, scaffolds: null,
        });
        const question = observedQuestion(record);
        expect(question?.text, label).toBe(prompt);
        expect(question?.answer, label).toBe(answer);
        expect(record.response.firstResponse, label).toBe(answer);
        expect(record.response.finalResponse, label).toBe(answer);
        expect(isIndependentSuccess(record), label).toBe(true);
        const map = await readMathsMap([record], save.profileId, record.timestamp);
        expect(map.get(atomId)?.question, label).toBe(prompt);
      } finally {
        handle.destroy();
      }
    }
  } finally {
    host.root.remove();
    vi.useRealTimers();
  }
}, 60_000);
