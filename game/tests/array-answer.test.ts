/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { animalRegistry } from '@content/animals';
import { currencies } from '@content/currencies';
import { templates } from '@content/templates';
import { catalogue, t } from '@content/strings';
import { fixedClock } from '@core/clock';
import { assembleEvidence } from '@core/evidence/assemble';
import { DeterministicTaskGenerator } from '@core/generator/generator';
import { mintValidated } from '@core/generator/validator';
import type { ActivityResult, TaskIntent, ValidatedTaskInstance } from '@core/types';
import { weeklyObservations } from '@app/shell/parent/weeklyNote';
import { readMathsMap } from '@app/shell/parent/mathsMap';
import { createGridStage } from '@world/stage/gridStage';
import { createChoreRoom } from '@world/stage/roomScene';
import type { MinigameHost } from '@ui/minigames/contract';
import { ArrayBuilderModel, type SerializedArrayBuilder } from '@ui/minigames/models/array-builder-model';
import { retryClue } from '@ui/minigames/shared/retry-clue';
import { eggRoomMinigame } from '@ui/minigames/views/egg-room';

const generator = new DeterministicTaskGenerator({
  templates, animals: animalRegistry, currencies: Object.fromEntries(currencies.map(c => [c.code, c])),
  resolveString: key => catalogue[key]?.text ?? key,
}, 'test');
const world = {
  animals: [{ speciesId: 'chicken', name: 'Hen' }], unlockedSpecies: ['chicken'],
  supplies: {}, currencyCode: 'GBP', locationId: 'chicken-coop',
};
const intent: TaskIntent = {
  atomId: 'mult.concept.array', cueItemId: 'mult.concept.array#story', familyId: 'array',
  promptForm: 'story', targetRepresentation: 'neutral-manipulative', stage: 'M1',
  purpose: 'due', schedulerReason: 'test', selectionReasonCodes: [], predictedRecall: null,
  previousIntervalSeconds: null, contextNovelty: 'practised', isBridgeItem: false, isDelayedCheck: false,
};

function arrayTask(unknownSlot: string) {
  const template = templates.find(x => x.templateId === 'egg-array')!;
  const task = generator.buildFromFallback({ ...template, unknownSlots: [unknownSlot] }, 0, intent, world)!;
  return mintValidated(task, generator.validate(task, world));
}

const cleanup: (() => void)[] = [];
afterEach(() => {
  for (const dispose of cleanup.splice(0)) dispose();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function mount(task: ValidatedTaskInstance, saved?: SerializedArrayBuilder) {
  vi.useFakeTimers();
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  const room = createChoreRoom('coop');
  room.resize(1024, 768);
  const grid = createGridStage({ room, canvas: document.createElement('canvas'), reducedMotion: true });
  // The themed egg tray plays its closing scene on the game clock.
  const clock = setInterval(() => grid.tick(0.05), 50);
  cleanup.push(() => clearInterval(clock));
  const root = document.createElement('div');
  document.body.append(root);
  const noop = () => {};
  const speak = vi.fn(async () => {});
  const host: MinigameHost = {
    root, grid, t, reducedMotion: true, tapToPlace: true,
    audio: { speak, speakText: async () => {}, cancel: noop, attachHoldToHear: noop },
    cues: { correct: noop, gentleRetry: noop, purchase: noop, animal: noop, ui: noop },
  };
  const onCommit = vi.fn<(result: ActivityResult) => void>();
  const handle = eggRoomMinigame.mount(task, host, {
    onCommit, onExit: noop, onErrorClassified: noop, onHintRequested: noop, onDecline: noop,
  }, saved);
  cleanup.push(() => { handle.destroy(); room.dispose(); root.remove(); });
  const keyboard = (id: string) => root.querySelector(`[data-grid-id="${id}"]`)!
    .dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
  return { root, grid, handle, onCommit, speak, keyboard };
}

const cases = [
  { slot: 'rows', expression: '12 / 3', value: 4, speech: 'divGrouping', clue: 'group', fact: 'div.fact.12by3' },
  { slot: 'cols', expression: '12 / 4', value: 3, speech: 'div', clue: 'share', fact: 'div.fact.12by4' },
  { slot: 'total', expression: '4 * 3', value: 12, speech: 'mult', clue: 'multiply', fact: 'mult.fact.3x4' },
];

describe.each(cases)('four rows of three, asked for $slot', ({ slot, expression, value, speech, clue, fact }) => {
  it.each(['pieces', 'direct'])('keeps the asked quantity from %s to the equation and family note', async route => {
    const task = arrayTask(slot);
    expect(task.canonicalExpression).toBe(expression);
    expect(task.canonicalAnswer).toBe(value);
    expect(retryClue(task)?.key).toBe('minigame.clue.' + clue);
    const { root, grid, keyboard, speak, onCommit } = mount(task);
    if (route === 'pieces') {
      for (let row = 0; row < 4; row++) for (let col = 0; col < 3; col++) keyboard(`r${row}c${col}`);
      keyboard('lid');
      grid.toggleAt(0, 0, 'pointer'); // a stray canvas tap during the hold
    } else {
      const form = root.querySelector('form')!;
      form.querySelector('input')!.value = String(value);
      form.requestSubmit();
    }
    await vi.advanceTimersByTimeAsync(8000);
    expect(onCommit).toHaveBeenCalledOnce();
    const result = onCommit.mock.calls[0]![0];
    expect(result).toMatchObject({ firstResponse: value, finalResponse: value, mathematicallyCorrect: true });
    expect(root.querySelector('.mg-bridge-caption')?.textContent).toBe('4 rows of 3');
    expect(root.querySelector('.mg-bridge-equation')?.textContent).toBe(
      expression.replace('/', '÷').replace('*', '×') + ' = ' + value,
    );
    const [a, , b] = expression.split(' ');
    expect(speak).toHaveBeenCalledWith('minigame.bridge.' + speech, { a: Number(a), b: Number(b), c: value });

    const now = 1_800_000_000_000;
    const record = assembleEvidence({
      instance: task, result, intent, diagnosis: null, stateBefore: [], stateAfter: [],
      adaptation: {
        presentationModesOffered: ['text'], presentationModesUsed: ['text'], inputMode: 'keyboard',
        adaptationReasonsActive: [], accessDiscountApplied: 0, childRelativeLatencyZ: null,
      },
      session: { profileId: 'p', sessionId: 's', seq: 1, gameDay: 1, dayPhase: 'morning', appVersion: '1', contentVersion: '1' },
      clock: fixedClock(now), scaffoldLevel: 'A', scaffolds: null, scored: true,
    });
    const question = t(task.promptTextKey, task.promptSlots);
    const example = weeklyObservations([record], 'p', now).examples[0];
    expect(example).toMatchObject({ question, outcome: route, answer: value });
    const map = await readMathsMap([record], 'p', now);
    expect(map.get(fact)).toMatchObject({ question, description: example!.description });
    for (const other of cases) if (other.fact !== fact) expect(map.has(other.fact)).toBe(false);
  });
});

it('a tray saved before the question was in the model still records the rows built, including a turned first try', async () => {
  const old = new ArrayBuilderModel({ targetTotal: 12, targetRows: 4, targetCols: 3, gridRows: 5, gridCols: 5 });
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) old.setCell(r, c, true);
  const { root, grid, onCommit } = mount(arrayTask('rows'), old.serialize());
  grid.pullLid('pointer');
  expect(root.querySelector('.mg-caption-chip')?.textContent).toBe('Put 3 in each row.');
  await vi.advanceTimersByTimeAsync(650);
  for (let r = 0; r < 3; r++) grid.toggleAt(r, 3, 'pointer');
  for (let c = 0; c < 3; c++) grid.toggleAt(3, c, 'pointer');
  grid.pullLid('pointer');
  await vi.advanceTimersByTimeAsync(8000);
  expect(onCommit).toHaveBeenCalledOnce();
  expect(onCommit.mock.calls[0]![0]).toMatchObject({
    firstResponse: 3, finalResponse: 4, selfCorrected: true, errorCodes: ['GROUP_SIZE_WRONG'],
    stateSnapshots: [
      { total: 12, rectangle: { rows: 3, cols: 4 } },
      { total: 12, rectangle: { rows: 4, cols: 3 } },
    ],
  });
});

it('a ragged row states no group size, and a worked tray leaves just the last place to fill', async () => {
  const { grid, handle, onCommit } = mount(arrayTask('cols'));
  grid.toggleAt(3, 2, 'pointer');
  grid.toggleAt(4, 4, 'pointer');
  grid.pullLid('pointer');
  await vi.advanceTimersByTimeAsync(650);
  await handle.feedback.demonstrateAll();
  const tray = ArrayBuilderModel.restore(handle.serialize() as SerializedArrayBuilder);
  expect(tray.totalCount()).toBe(11);
  expect(tray.isFilled(4, 4)).toBe(false);
  expect(tray.isFilled(3, 2)).toBe(false);
  grid.toggleAt(3, 2, 'pointer');
  grid.pullLid('pointer');
  await vi.advanceTimersByTimeAsync(8000);
  expect(onCommit.mock.calls[0]![0]).toMatchObject({
    firstResponse: null, finalResponse: 3, selfCorrected: true, workedSolutionShown: true,
    independentlyCorrect: false, errorCodes: ['GAP_OVERLAP'],
  });
});
