/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPicnic, picnicAction } from '@app/picnic';
import { picnicTask, type PicnicTaskDeps } from '@app/picnic/task';
import { observedOutcome, observedQuestion, weeklyObservations } from '@app/shell/parent/weeklyNote';
import { currencies } from '@content/currencies';
import { catalogue, t } from '@content/strings';
import { picnicTemplates } from '@content/templates-ext/picnic';
import { fixedClock } from '@core/clock';
import { assembleEvidence } from '@core/evidence/assemble';
import { isIndependentSuccess } from '@core/evidence/independence';
import { DeterministicTaskGenerator } from '@core/generator/generator';
import { createSessionDirector } from '@core/session/director';
import {
  assessPicnic, nextDish, picnicDish, picnicDishes, selectPlate, startPicnic, type PicnicProject,
} from '@core/session/picnic';
import type { ActivityResult, ValidatedTaskInstance } from '@core/types';

const clock = fixedClock(1_800_000_000_000);
const deps: PicnicTaskDeps = {
  currencies: Object.fromEntries(currencies.map((c) => [c.code, c])),
  world: { animals: [], supplies: {}, unlockedSpecies: [], currencyCode: 'GBP', locationId: null },
  resolveString: (key) => catalogue[key]?.text ?? key,
  generatorBuild: 'test',
  makeIntent: (atomId) => ({
    atomId, cueItemId: atomId + '#story', familyId: 'fam.' + atomId, promptForm: 'story',
    targetRepresentation: 'pictorial', stage: 'M1', purpose: 'choreRequired', schedulerReason: 'picnic',
    selectionReasonCodes: ['choreRequired'], predictedRecall: null, previousIntervalSeconds: null,
    contextNovelty: 'practised', isBridgeItem: false, isDelayedCheck: false,
  }),
};

describe('sharing the farm picnic', () => {
  it('leaves the first morning alone, offers a project after care and keeps existing projects available', () => {
    const day = createSessionDirector().startDay('keeper');
    const open = vi.fn();
    expect(picnicAction(undefined, day, open)).toBeUndefined();
    const offer = picnicAction(undefined, { ...day, dayNumber: 2 }, open);
    expect(offer?.key).toBe('picnic.offer');
    const first = startPicnic('yellow');
    expect(picnicAction(first, day, open)?.key).toBe('picnic.continue');
    expect(picnicAction({ ...first, draft: undefined, served: 3 }, day, open)?.key).toBe('picnic.visit');
    day.chores.forEach((job) => { job.status = 'done'; });
    picnicAction(undefined, day, open)?.open();
    expect(open).toHaveBeenCalledOnce();
  });

  it('validates every portion against the shared generator and conserves fruit across both tables', () => {
    for (const currency of currencies) for (let round = 1; round <= 4; round++) {
      const world = { ...deps.world, currencyCode: currency.code };
      let project: PicnicProject = { ...startPicnic('blue'), round };
      for (const [index, dish] of picnicDishes.entries()) {
        const task = picnicTask(project, { ...deps, world })!;
        const template = picnicTemplates[index]!;
        const { quantity, perPlate, portion, left } = picnicDish(round, index);
        expect(template.onlyAt).toEqual(['picnic']);
        expect(task.intent.atomId).toBe('fractions.of.' + dish.fraction);
        expect(task.constructId).toBe('fraction-of-quantity');
        expect(task.mechanicId).toBe('farm-picnic');
        expect(task.scenarioBinding.onScreenCounts).toEqual({ [dish.item]: quantity, plate: dish.denominator });
        expect(task.canonicalExpression).toBe('(' + quantity + ' / ' + dish.denominator + ') * ' + dish.numerator);
        expect(task.canonicalAnswer).toBe(portion);
        expect(task.promptSlots.portion).toBeUndefined();
        expect(t(task.promptTextKey, task.promptSlots)).toContain(String(quantity));
        expect(Number.isInteger(perPlate)).toBe(true);
        expect(portion + left).toBe(quantity);
        for (let i = 0; i < dish.numerator; i++) {
          project = { ...project, draft: selectPlate(project, i) };
        }
        expect(project.draft!.input).toBe(String(portion));
        expect(picnicTask(structuredClone(project), { ...deps, world })).toEqual(task);
        const result = assessPicnic(project, 100);
        expect(result!.ready).toBe(true);
        project = nextDish(result!.next);
      }
      expect(project).toEqual({ round, cloth: 'blue', served: 3 });
      expect(picnicTask(project, deps)).toBeNull();
      expect(assessPicnic(project, 120)).toBeNull();
      expect(startPicnic('yellow', project).round).toBe(round + 1);
    }
  });

  it('rejects a fractional plate and a different atom, keeping invalid typed entries unscored', () => {
    const project = startPicnic('blue');
    const task = picnicTask(project, deps)!;
    const gen = new DeterministicTaskGenerator({ ...deps, templates: picnicTemplates, animals: [] }, 'test');
    expect(gen.validate({ ...task, variables: { ...task.variables, quantity: 7 } }, deps.world).ok).toBe(false);
    expect(picnicTask(project, { ...deps, makeIntent: () => deps.makeIntent('div.concept.sharing') })).toBeNull();
    for (const input of ['', '-4', '4.5', '7a']) {
      expect(assessPicnic({ ...project, draft: { ...project.draft!, input } }, 2)).toBeNull();
    }
  });
});

type Outcome = (task: ValidatedTaskInstance, result: ActivityResult, next: PicnicProject) => Promise<void>;
let view: ReturnType<typeof createPicnic> | undefined;
function mount(project?: PicnicProject, onOutcome = vi.fn<Outcome>().mockResolvedValue(undefined)) {
  const onSave = vi.fn(async (_next: PicnicProject) => undefined);
  const audio = { speak: vi.fn(async () => undefined), speakText: vi.fn(async () => undefined),
    attachHoldToHear: vi.fn(), cancel: vi.fn() };
  const onBack = vi.fn();
  view = createPicnic({ ...deps, project, clock, audio, reducedMotion: true, onSave, onOutcome, onBack });
  document.body.append(view.el);
  return { onOutcome, onSave, onBack, audio };
}
afterEach(() => { view?.destroy(); });
const button = (name: string) => [...document.querySelectorAll('button')].find(b => b.textContent?.trim() === name)!;
const plates = () => [...document.querySelectorAll<HTMLButtonElement>('.picnic-plate')];
const type = (text: string) => {
  const input = document.querySelector('input')!;
  input.value = text;
  input.dispatchEvent(new Event('input'));
  return input;
};
function evidence([instance, result]: Parameters<Outcome>) {
  return assembleEvidence({
    instance, result, intent: instance.intent, diagnosis: null, stateBefore: [], stateAfter: [],
    adaptation: { presentationModesOffered: ['text'], presentationModesUsed: ['text'], inputMode: 'keyboard',
      adaptationReasonsActive: [], accessDiscountApplied: 0, childRelativeLatencyZ: null },
    session: { profileId: 'p', sessionId: 's', seq: 1, gameDay: 1, dayPhase: 'morning', appVersion: '1', contentVersion: '1' },
    clock, scaffoldLevel: 'A', scaffolds: null, scored: true,
  });
}

describe('the keeper’s two input routes', () => {
  it('checks the chosen plates and typed amounts, gives an accurate family example and repeats with fresh amounts', async () => {
    const { onOutcome, onSave, audio } = mount();
    button('Bluebell blue').click();
    expect(plates()).toHaveLength(2);
    expect(plates().map((p) => p.querySelectorAll('svg').length)).toEqual([4, 4]);
    button('Hear it').click();
    expect(audio.speak).toHaveBeenCalledWith('picnic.half', expect.objectContaining({ quantity: 8 }));
    plates()[1]!.dispatchEvent(new MouseEvent('click', { detail: 1 }));
    expect(plates()[1]!.getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelector('input')!.value).toBe('4');
    button('Serve').click();
    button('Serve').click();
    await vi.waitFor(() => expect(button('Next basket')).toBeDefined());
    expect(onOutcome).toHaveBeenCalledOnce();
    const first = evidence(onOutcome.mock.calls[0]!);
    expect(observedOutcome(first, 4)).toBe('pieces');
    expect(observedQuestion(first)?.text).toBe(t('picnic.half', { quantity: 8 }));
    expect(weeklyObservations([first], 'p', clock.nowUtcMs()).seen).toEqual(new Set(['fractions']));
    button('Next basket').click();
    type('3').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await vi.waitFor(() => expect(button('Next basket')).toBeDefined());
    expect(observedOutcome(evidence(onOutcome.mock.calls[1]!), 3)).toBe('direct');
    button('Next basket').click();
    expect(plates()).toHaveLength(4);
    for (const i of [0, 1, 1, 2, 3]) plates()[i]!.click();
    expect(document.querySelector('input')!.value).toBe('6');
    button('Serve').click();
    await vi.waitFor(() => expect(button('Plan another picnic')).toBeDefined());
    expect(onOutcome.mock.calls[2]![1].undoCount).toBe(1);
    expect(onOutcome.mock.calls[2]![2]).toEqual({ served: 3, round: 1, cloth: 'blue' });
    expect([...document.querySelectorAll('td')].map(c => c.textContent)).toEqual(['4', '4', '3', '9', '6', '2']);
    expect(onSave.mock.calls.every(([state]) => !!state.draft)).toBe(true);
    button('Plan another picnic').click();
    button('Buttercup yellow').click();
    expect(document.querySelector('.picnic-prompt')!.textContent).toContain('10 apples');
  });

  it('keeps the first error, mixed input, support and active plate across a reload', async () => {
    const original = mount(startPicnic('blue'));
    type('0');
    button('Serve').click();
    expect(document.body.textContent).toContain(t('picnic.retry'));
    type('2');
    button('Serve').click();
    expect(document.body.textContent).toContain(t('picnic.hint.half'));
    plates()[0]!.click();
    button('Back').click();
    await vi.waitFor(() => expect(original.onBack).toHaveBeenCalledOnce());
    expect(original.onOutcome).not.toHaveBeenCalled();
    const saved = structuredClone(original.onSave.mock.calls.at(-1)![0]);
    view!.destroy();
    const { onOutcome } = mount(saved);
    expect(plates()[0]!.getAttribute('aria-pressed')).toBe('true');
    expect(document.body.textContent).toContain(t('picnic.hint.half'));
    button('Help me').click();
    expect(document.body.textContent).toContain('That gives Oak 4.');
    button('Serve').click();
    await vi.waitFor(() => expect(onOutcome).toHaveBeenCalledOnce());
    const call = onOutcome.mock.calls[0]!;
    expect(call[1]).toMatchObject({ firstResponse: 0, finalResponse: 4, workedSolutionShown: true,
      usedManipulative: true, assistLevel: 6, independentlyCorrect: false, latency: { interrupted: true } });
    expect(call[1].hints.map(h => h.requested)).toEqual([false, true]);
    expect(isIndependentSuccess(evidence(call))).toBe(false);
  });

  it('keeps a retry distinct from straight-off success, even after a failed transaction', async () => {
    const save = vi.fn<Outcome>().mockRejectedValueOnce(new Error('device full')).mockResolvedValue(undefined);
    mount(startPicnic('yellow'), save);
    type('6');
    button('Serve').click();
    type('4');
    button('Serve').click();
    await vi.waitFor(() => expect(document.querySelector('[role=alert]')!.hasAttribute('hidden')).toBe(false));
    expect(button('Next basket')).toBeUndefined();
    button('Save picnic').click();
    await vi.waitFor(() => expect(button('Next basket')).toBeDefined());
    expect(save).toHaveBeenCalledTimes(2);
    const retry = evidence(save.mock.calls[1]!);
    expect(observedOutcome(retry, 4)).toBe('retry');
    expect(isIndependentSuccess(retry)).toBe(false);
  });
});
