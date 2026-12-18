/** @vitest-environment jsdom */
import { describe, expect, it, vi } from 'vitest';
import { observedOutcome, observedQuestion } from '@app/shell/parent/weeklyNote';
import { fixedClock } from '@core/clock';
import { assembleEvidence } from '@core/evidence/assemble';
import type { ActivityResult, ValidatedTaskInstance } from '@core/types';
import type { MinigameHost } from '@ui/minigames/contract';
import { retryClue } from '@ui/minigames/shared/retry-clue';
import { minigameRegistry } from '@ui/minigames';
import { templates } from '@content/templates';
import { t } from '@content/strings';

const task = {
  instanceId: 'water-fill:1.0.0:7',
  templateId: 'water-fill',
  templateVersion: '1.0.0',
  generatorBuild: 'test',
  seed: 7,
  intent: {
    cueItemId: 'bonds.to10.7plus3#story',
    atomId: 'bonds.to10.7plus3',
    familyId: 'fam.bonds.to10',
    promptForm: 'story',
    targetRepresentation: 'neutral-manipulative',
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
  variables: { capacity: 10, have: 7 },
  canonicalExpression: '10 - 7',
  canonicalAnswer: 3,
  acceptedEquivalents: ['3'],
  representation: 'neutral-manipulative',
  symbolicAlongside: false,
  unknownSlot: 'missing',
  promptTextKey: 'minigame.fill.prompt.missing',
  promptSlots: {},
  scenarioBinding: { itemKind: 'scoop', onScreenCounts: {} },
  minigameId: 'fill-to-capacity',
  demands: { motor: 1 },
  interactionDemand: 'tap',
  difficultyBand: 1,
  predictedDifficulty: { value: 0.3, se: 1, provisional: true },
  contextFamily: 'water-fill',
  contentHash: 'xyz',
} as unknown as ValidatedTaskInstance;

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
    t: (key: string) => key,
    reducedMotion: true,
    tapToPlace: false,
  } as unknown as MinigameHost;
}


describe('question-first activities', () => {
  for (const [id, module] of minigameRegistry) {
    it(`${id} offers a direct answer, retries, demonstrates and finishes exactly once`, async () => {
      vi.useFakeTimers();
      const host = makeHost();
      const template = templates.find(t => t.minigameId === id && t.status === 'live')!;
      const vars = template.curatedFallbacks[0]!;
      const slot = template.unknownSlots[0]!;
      const value = vars[slot]!;
      expect(Number.isInteger(value)).toBe(true);
      const instance = { ...task, templateId: template.templateId, minigameId: id,
        variables: vars, unknownSlot: slot, canonicalAnswer: value,
        intent: { ...task.intent, stage: 'S1' as const },
      } as ValidatedTaskInstance;
      const onCommit = vi.fn<(result: ActivityResult) => void>();
      const help = vi.fn(() => { void handle.feedback.demonstrateStep(); });
      const handle = module.mount(instance, host, {
        onCommit, onRetryHelp: help, onErrorClassified: vi.fn(), onHintRequested: vi.fn(),
        onExit: vi.fn(), onDecline: vi.fn(),
      });
      try {
        const form = host.root.querySelector<HTMLFormElement>('form.mg-answer')!;
        expect(form.nextElementSibling).toBeTruthy();
        const input = form.querySelector('input')!;
        const submit = (right: boolean) => {
          if (slot === 'moreSide') {
            const choice = value > 0 ? 0 : value === 0 ? 1 : 2;
            form.querySelectorAll('button')[right ? choice : (choice + 1) % 3]!.click();
          } else {
            input.value = String(right ? value : value + 1);
            form.requestSubmit();
          }
        };
        submit(false);
        expect(form.dataset.result).toBe('retry');
        expect(help).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(650);
        submit(false);
        expect(help).toHaveBeenCalledOnce();
        expect(onCommit).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(650);
        submit(true);
        expect(form.dataset.result).toBe('correct');
        submit(true);
        await vi.advanceTimersByTimeAsync(12000);
        expect(onCommit).toHaveBeenCalledTimes(1);
        expect(onCommit.mock.calls[0]![0]).toMatchObject({
          mathematicallyCorrect: true, selfCorrected: true, independentlyCorrect: false,
          strategyObservations: expect.arrayContaining(['direct-answer']),
        });
      } finally {
        handle.destroy();
        host.root.remove();
        vi.useRealTimers();
      }
    });
  }
});

it('fills the requested egg rectangle after a partial tray and a row-count answer', async () => {
  vi.useFakeTimers();
  const host = makeHost();
  const { ArrayBuilderModel } = await import('@ui/minigames/models/array-builder-model');
  const partial = new ArrayBuilderModel({
    targetTotal: 6, targetRows: 2, targetCols: 3, gridRows: 5, gridCols: 5,
  });
  partial.setCell(0, 0, true);
  partial.setCell(3, 3, true);
  const result = vi.fn();
  const module = minigameRegistry.get('array-builder')!;
  const handle = module.mount({
    ...task, minigameId: 'array-builder', canonicalAnswer: 2, unknownSlot: 'rows',
    variables: { total: 6, rows: 2, cols: 3 },
  }, host, {
    onCommit: result, onErrorClassified: vi.fn(), onHintRequested: vi.fn(),
    onExit: vi.fn(), onDecline: vi.fn(),
  }, partial.serialize());
  try {
    const form = host.root.querySelector('form')!;
    form.querySelector('input')!.value = '2';
    form.requestSubmit();
    await vi.advanceTimersByTimeAsync(3000);
    const completed = ArrayBuilderModel.restore(handle.serialize() as ReturnType<typeof partial.serialize>);
    expect(completed.totalCount()).toBe(6);
    expect(completed.isFilled(3, 3)).toBe(false);
    expect(completed.rectangle()).toMatchObject({ rows: 2, cols: 3 });
    await vi.advanceTimersByTimeAsync(8000);
    expect(result).toHaveBeenCalledOnce();
    expect(result.mock.calls[0]![0]).toMatchObject({ firstResponse: 2, finalResponse: 2, usedManipulative: false });
  } finally {
    handle.destroy();
    host.root.remove();
    vi.useRealTimers();
  }
});

it('restores the typed number and gives a step on the next miss after a saved first miss', () => {
  const host = makeHost();
  host.answerProgress = { draft: '4', misses: 1, firstResponse: 4, directUsed: true, hints: [], errors: ['TOTAL_MISMATCH'] };
  const help = vi.fn();
  const handle = minigameRegistry.get('fill-to-capacity')!.mount(task, host, {
    onCommit: vi.fn(), onErrorClassified: vi.fn(), onHintRequested: vi.fn(),
    onExit: vi.fn(), onDecline: vi.fn(), onRetryHelp: help,
  });
  try {
    const form = host.root.querySelector('form')!;
    expect(form.querySelector('input')!.value).toBe('4');
    expect(form.dataset.result).toBe('retry');
    form.requestSubmit();
    expect(help).toHaveBeenCalledOnce();
    expect(host.answerProgress.misses).toBe(2);
  } finally {
    handle.destroy();
    host.root.remove();
  }
});

it.each(['typed', 'resumed', 'unequal bowls'] as const)(
  'keeps a first miss (%s) separate from the unaided repair', async route => {
    vi.useFakeTimers();
    const host = makeHost();
    const first = route === 'unequal bowls' ? null : 4;
    host.answerProgress = { draft: '', misses: 0, firstResponse: null, directUsed: false, hints: [], errors: [] };
    const onCommit = vi.fn<(result: ActivityResult) => void>();
    const callbacks = { onCommit, onErrorClassified: vi.fn(), onHintRequested: vi.fn(),
      onExit: vi.fn(), onDecline: vi.fn() };
    if (first === null) {
      // A previous sharing attempt need not have produced a number.
      Object.assign(host.answerProgress, { misses: 1, errors: ['UNEQUAL_SHARE'] });
    }
    const example = first === null
      ? { ...task, minigameId: 'equal-sharing' as const, unknownSlot: 'amountEach',
        variables: { total: 6, animalCount: 2, amountEach: 3 } }
      : task;
    const module = minigameRegistry.get(example.minigameId)!;
    let handle = module.mount(example, host, callbacks);
    const submit = (value: number) => {
      const form = host.root.querySelector('form')!;
      form.querySelector('input')!.value = String(value);
      form.requestSubmit();
    };
    try {
      if (first !== null) submit(first);
      expect(host.answerProgress).toMatchObject({ misses: 1, firstResponse: first });
      if (route === 'resumed') {
        const state = handle.serialize();
        handle.destroy();
        host.answerProgress = structuredClone(host.answerProgress);
        handle = module.mount(example, host, callbacks, state);
      }
      await vi.advanceTimersByTimeAsync(650);
      submit(3);
      await vi.advanceTimersByTimeAsync(12000);
      expect(onCommit).toHaveBeenCalledOnce();
      expect(onCommit.mock.calls[0]![0]).toMatchObject({
        firstResponse: first, finalResponse: 3, mathematicallyCorrect: true, selfCorrected: true,
        repaired: true, independentlyCorrect: false, assistLevel: 0, hints: [], usedManipulative: false,
        latency: { interactionDemand: 'number-entry' },
      });
    } finally {
      handle.destroy();
      host.root.remove();
      vi.useRealTimers();
    }
  },
);

it.each(['fact-triangle', 'balance-scale'] as const)(
  'reports the %s pieces used before a reload when the keeper finishes with a direct answer', async id => {
    vi.useFakeTimers();
    const host = makeHost();
    host.answerProgress = { draft: '', misses: 0, firstResponse: null, directUsed: false, hints: [], errors: [] };
    const onCommit = vi.fn<(result: ActivityResult) => void>();
    const callbacks = { onCommit, onErrorClassified: vi.fn(), onHintRequested: vi.fn(), onExit: vi.fn(), onDecline: vi.fn() };
    const compare = id === 'balance-scale';
    const instance: ValidatedTaskInstance = compare ? {
      ...task, minigameId: id, templateId: 'balance-compare-eggs', unknownSlot: 'moreSide',
      variables: { leftCount: 2, rightCount: 5, moreSide: -3 }, representation: 'animal-manipulative',
      scenarioBinding: { itemKind: 'egg', onScreenCounts: { egg: 7 } }, canonicalAnswer: -3,
    } : {
      ...task, minigameId: id, unknownSlot: 'a', variables: { a: 3, b: 4, product: 12 },
      canonicalAnswer: 3, canonicalExpression: '12 / 4',
    };
    const game = minigameRegistry.get(id)!;
    let handle = game.mount(instance, host, callbacks);
    try {
      const piece = host.root.querySelector<HTMLButtonElement>(compare ? '.bs-add' : '.mg-working button')!;
      for (let i = 0; i < (compare ? 2 : 3); i++) piece.dispatchEvent(new MouseEvent('click', { detail: 1 }));
      const state = handle.serialize();
      handle.destroy();
      host.answerProgress = structuredClone(host.answerProgress);
      handle = game.mount(instance, host, callbacks, state);
      const form = host.root.querySelector('form')!;
      if (compare) form.querySelectorAll('button')[2]!.click();
      else {
        form.querySelector('input')!.value = '3';
        form.requestSubmit();
      }
      await vi.advanceTimersByTimeAsync(12000);
      expect(onCommit).toHaveBeenCalledOnce();
      const result = onCommit.mock.calls[0]![0];
      expect(result.inputModesUsed).toEqual(expect.arrayContaining(['tapToPlace', 'keyboard']));
      expect(result.latency.interactionDemand).toBe(instance.interactionDemand);
      const record = assembleEvidence({
        instance, result, intent: instance.intent, diagnosis: null, stateBefore: [], stateAfter: [],
        adaptation: { presentationModesOffered: ['text'], presentationModesUsed: ['text'], inputMode: 'keyboard',
          adaptationReasonsActive: [], accessDiscountApplied: 0, childRelativeLatencyZ: null },
        session: { profileId: 'p', sessionId: 's', seq: 1, gameDay: 1, dayPhase: 'morning', appVersion: '1', contentVersion: '1' },
        clock: fixedClock(1_800_000_000_000), scaffoldLevel: 'A', scaffolds: null, scored: true,
      });
      expect(record.support.usedManipulative).toBe(true);
      expect(observedOutcome(record, observedQuestion(record)!.answer)).toBe('pieces');
    } finally {
      handle.destroy();
      host.root.remove();
      vi.useRealTimers();
    }
  },
);

it('keeps help given just before a reload, even before the next move', async () => {
  vi.useFakeTimers();
  const host = makeHost();
  host.answerProgress = { draft: '', misses: 0, firstResponse: null, directUsed: false, hints: [], errors: [] };
  const onCommit = vi.fn<(result: ActivityResult) => void>();
  const callbacks = { onCommit, onErrorClassified: vi.fn(), onHintRequested: vi.fn(),
    onExit: vi.fn(), onDecline: vi.fn() };
  const module = minigameRegistry.get('fill-to-capacity')!;
  let handle = module.mount(task, host, callbacks);
  try {
    const hint = [...host.root.querySelectorAll('button')].find(b => b.textContent === 'minigame.shared.hint')!;
    hint.click();
    await handle.feedback.demonstrateAll();
    const state = handle.serialize();
    handle.destroy();
    host.answerProgress = structuredClone(host.answerProgress);
    handle = module.mount(task, host, callbacks, state);
    const form = host.root.querySelector('form')!;
    form.querySelector('input')!.value = '3';
    form.requestSubmit();
    await vi.advanceTimersByTimeAsync(12000);
    expect(onCommit.mock.calls[0]![0]).toMatchObject({
      firstResponse: 3, finalResponse: 3, mathematicallyCorrect: true, selfCorrected: false,
      workedSolutionShown: true, independentlyCorrect: false, hints: [{ requested: true }],
    });
  } finally {
    handle.destroy();
    host.root.remove();
    vi.useRealTimers();
  }
});

it('lets a keeper find a missing factor by counting groups and undoing one', () => {
  const host = makeHost();
  const module = minigameRegistry.get('fact-triangle')!;
  const handle = module.mount({
    ...task, minigameId: 'fact-triangle', canonicalAnswer: 3, unknownSlot: 'a',
    variables: { a: 3, b: 4, product: 12 },
  }, host, {
    onCommit: vi.fn(), onErrorClassified: vi.fn(), onHintRequested: vi.fn(),
    onExit: vi.fn(), onDecline: vi.fn(),
  });
  try {
    const group = host.root.querySelector<HTMLDetailsElement>('.mg-working')!;
    group.open = true;
    const [addFour, addOne, undo] = group.querySelectorAll('button');
    addFour!.click();
    addFour!.click();
    addOne!.click();
    undo!.click();
    addFour!.click();
    expect([...group.querySelectorAll('.mg-working-groups span')].map(el => el.textContent))
      .toEqual(['4', '4', '4']);
    expect(host.root.querySelector<HTMLInputElement>('.mg-answer input')!.value).toBe('');
  } finally {
    handle.destroy();
    host.root.remove();
  }
});

it('uses the delivered operation, group meaning and actual numbers for the second-miss clue', () => {
  const hint = (expr: string, answer: number, slot: string, division?: 'grouping' | 'sharing') =>
    retryClue({canonicalExpression:expr,canonicalAnswer:answer,unknownSlot:slot,divisionSemantics:division});
  expect(hint('27 / 9',3,'groupCount','grouping')).toEqual({key:'minigame.clue.group', slots:{a:27,b:9}});
  expect(hint('27 / 9',3,'each','sharing')?.key).toBe('minigame.clue.share');
  expect(hint('7 + 6',13,'total')).toEqual({key:'minigame.clue.bridgeTen', slots:{start:7,step:3,ten:10}});
  expect(hint('10 - 9',1,'missing')?.key).toBe('minigame.clue.countUp');
  expect(hint('9 * 3',26,'total')).toBeNull();
  expect(hint('9 - 3',6,'moreSide')?.key).toBe('minigame.clue.compare');
});

describe('clues for submitted answers', () => {
  const cartons = {canonicalExpression:'4 * 6', canonicalAnswer:24, unknownSlot:'total',
    variables:{groupCount:6, groupSize:4}};
  it.each([[6,'countedGroups'],[4,'oneGroup'],[10,'addedFactors']] as const)(
    'shows one carton of four for an answer of %i', (submitted, key) => {
      expect(retryClue(cartons, submitted)).toEqual({key:'minigame.clue.' + key,
        slots:{groups:6,each:4}, exampleGroupSize:4});
    },
  );
  it('keeps other answers and older saves on the general clue', () => {
    for (const submitted of [undefined, 23, 24]) {
      expect(retryClue(cartons, submitted)).toEqual({key:'minigame.clue.multiply',slots:{a:6,b:4}});
    }
  });
  it('distinguishes the whole from a missing part, a share or a count of groups', () => {
    // An unknown that names neither reading takes the declared meaning…
    const divide = {canonicalExpression:'24 / 4', canonicalAnswer:6, unknownSlot:'quotient'};
    expect(retryClue({...divide, divisionSemantics:'sharing'},24)?.key).toBe('minigame.clue.shareWhole');
    expect(retryClue({...divide, divisionSemantics:'grouping'},24)?.key).toBe('minigame.clue.groupWhole');
    // …and how many groups is always grouping, how many in each always sharing (N-81).
    expect(retryClue({...divide, unknownSlot:'groupCount', divisionSemantics:'sharing'},24)?.key).toBe('minigame.clue.groupWhole');
    expect(retryClue({...divide, unknownSlot:'perGroup'},24)?.key).toBe('minigame.clue.shareWhole');
    expect(retryClue({canonicalExpression:'10 - 8',canonicalAnswer:2,unknownSlot:'missing'},10)?.key).toBe('minigame.clue.missingWhole');
    expect(retryClue({canonicalExpression:'1 + 9',canonicalAnswer:10,unknownSlot:'total'},9))
      .toEqual({key:'minigame.clue.onePart',slots:{part:9,other:1}});
  });
  it('reads the restored clue with its actual quantities without submitting another answer', () => {
    const host = makeHost();
    const speak = vi.fn(async () => {});
    host.audio.speak = speak;
    host.answerProgress = {misses:2, draft:'7', retryClueAnswer:10, firstResponse:4, directUsed:true, hints:[], errors:[]};
    const handle = minigameRegistry.get('array-builder')!.mount({...task, ...cartons,
      variables:{rows:6,cols:4,total:24}, minigameId:'array-builder'},host,{
      onCommit:vi.fn(),onErrorClassified:vi.fn(),onRetryHelp:vi.fn(),onExit:vi.fn(),onDecline:vi.fn(),onHintRequested:vi.fn(),
    });
    try {
      const clue = host.root.querySelector<HTMLElement>('.mg-retry-clue')!;
      expect(clue.hidden).toBe(false);
      expect(clue.querySelectorAll('i')).toHaveLength(4);
      clue.querySelector('button')!.click();
      expect(speak).toHaveBeenCalledWith('minigame.clue.addedFactors',{groups:6,each:4});
      expect(host.answerProgress).toMatchObject({misses:2, draft:'7',retryClueAnswer:10});
    } finally {
      handle.destroy();
      host.root.remove();
    }
  });
});

it('packs every egg in a 12 by 12 order promptly with ordinary motion enabled', async () => {
  vi.useFakeTimers();
  const host = {...makeHost(), reducedMotion:false};
  const onCommit = vi.fn();
  const instance: ValidatedTaskInstance = {...task,templateId:'egg-box-groups',minigameId:'group-making',unknownSlot:'groupCount',
    canonicalExpression:'144 / 12', canonicalAnswer:12,variables:{total:144,groupSize:12,groupCount:12},
    intent:{...task.intent,stage:'S1' as const}};
  const handle = minigameRegistry.get('group-making')!.mount(instance,host,{
    onCommit,onErrorClassified:vi.fn(),onHintRequested:vi.fn(),onExit:vi.fn(),onDecline:vi.fn(),
  });
  try {
    const form = host.root.querySelector('form')!;
    form.querySelector('input')!.value = '12';
    form.requestSubmit();
    expect(form.dataset.result).toBe('correct');
    await vi.advanceTimersByTimeAsync(2300);
    expect(onCommit).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(8000);
    const saved = handle.serialize() as {state:{crates:number[][]}};
    expect(saved.state.crates.filter(crate => crate.length === 12)).toHaveLength(12);
    expect(onCommit).toHaveBeenCalledTimes(1);
  } finally {
    handle.destroy();
    host.root.remove();
    vi.useRealTimers();
  }
});

it.each(['equal-sharing','group-making'] as const)('restores the visible %s pieces on undo and reload', async id => {
  const {createChoreRoom} = await import('@world/stage/roomScene');
  const {createChoreStage} = await import('@world/stage');
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  const host = makeHost();
  const room = createChoreRoom('pen');
  room.resize(390,844);
  const canvas = document.createElement('canvas');
  const stage = createChoreStage({room,canvas,reducedMotion:true});
  host.stage = stage;
  const game = minigameRegistry.get(id)!;
  const example = {...task, minigameId:id, variables:{animalCount:3, amountEach:2,total:6,groupSize:2,groupCount:3},
    unknownSlot: id === 'equal-sharing' ? 'amountEach' : 'groupCount', canonicalAnswer:id === 'equal-sharing' ? 2 : 3};
  const callbacks = {onCommit:vi.fn(),onErrorClassified:vi.fn(),onHintRequested:vi.fn(),onExit:vi.fn(),onDecline:vi.fn()};
  let handle = game.mount(example,host,callbacks);
  try {
    for (const piece of ['u0','u1']) {
      stage.apply({kind:'grab',unitId:piece});
      stage.apply({kind:'drop',unitId:piece,targetId:'c0'});
    }
    const undo = [...host.root.querySelectorAll('button')].find(b=>b.textContent === 'minigame.shared.undo')!;
    undo.click();
    expect(stage.snapshot().contents.c0).toEqual(['u0']);
    expect(stage.snapshot().source).toContain('u1');
    const saved = handle.serialize();
    handle.destroy();
    const next = createChoreStage({room,canvas,reducedMotion:true});
    host.stage = next;
    const placed = vi.fn();
    next.on('placed',placed);
    handle = game.mount(example,host,callbacks,saved);
    expect(next.snapshot().contents.c0).toEqual(['u0']);
    expect(next.snapshot().source).toContain('u1');
    expect(placed).not.toHaveBeenCalled();
  } finally {
    handle.destroy();
    room.dispose();
    host.root.remove();
    vi.unstubAllGlobals();
  }
});

it.each(['lever', 'typed'])('keeps the two leftover eggs through resume, %s completion and the equation bridge', async route => {
  const {createChoreRoom} = await import('@world/stage/roomScene');
  const {createChoreStage} = await import('@world/stage');
  vi.useFakeTimers();
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  const host: MinigameHost = { ...makeHost(), t };
  const room = createChoreRoom('pen');
  room.resize(390, 844);
  const canvas = document.createElement('canvas');
  const makeStage = () => createChoreStage({room, canvas, reducedMotion:true});
  let stage = makeStage();
  host.stage = stage;
  const game = minigameRegistry.get('group-making')!;
  const example: ValidatedTaskInstance = {
    ...task, templateId:'egg-remainder', minigameId:'group-making', unknownSlot:'remainder',
    variables:{ total:14, groupSize:3, quotient:4, remainder:2 },
    canonicalExpression:'14 % 3', canonicalAnswer:2, acceptedEquivalents:['2'],
    intent:{ ...task.intent, atomId:'div.concept.remainder' },
    promptTextKey:'tasks.eggs.groups.remainder', promptSlots:{total:14,groupSize:3},
    scenarioBinding:{ itemKind:'egg', containerKind:'box', onScreenCounts:{egg:14} },
  };
  const callbacks = {onCommit:vi.fn(),onErrorClassified:vi.fn(),onHintRequested:vi.fn(),onExit:vi.fn(),onDecline:vi.fn()};
  let handle = game.mount(example,host,callbacks);
  const pack = (i: number) => {
    stage.apply({ kind:'grab', unitId:'u' + i });
    stage.apply({ kind:'drop', unitId:'u' + i, targetId:'c' + (3 - Math.floor(i / 3)) });
  };
  try {
    pack(0);
    const saved = handle.serialize();
    handle.destroy();
    stage = makeStage();
    host.stage = stage;
    handle = game.mount(example, host, callbacks, saved);
    expect(stage.snapshot().contents.c3).toEqual(['u0']);
    expect(host.root.querySelector('[data-stage-id="c3"]')?.getAttribute('aria-label')).toBe('box 4, holds 3, has 1');
    if (route === 'lever') {
      for (let i = 1; i < 12; i++) pack(i);
      await handle.feedback.demonstrateStep();
      expect(stage.snapshot().source).toEqual(['u12', 'u13']);
      stage.apply({ kind:'pullLever' });
    } else {
      const form = host.root.querySelector('form')!;
      form.querySelector('input')!.value = '2';
      form.requestSubmit();
    }
    await vi.advanceTimersByTimeAsync(20000);
    expect(stage.snapshot().source).toEqual(['u12', 'u13']);
    expect(Object.values(stage.snapshot().contents).filter(group => group.length === 3)).toHaveLength(4);
    expect(host.root.querySelectorAll('.mg-bridge-dot')).toHaveLength(14);
    expect(host.root.querySelector('.mg-bridge-equation')?.textContent).toBe('14 ÷ 3 = 4 remainder 2');
    expect(callbacks.onCommit).toHaveBeenCalledTimes(1);
    expect(callbacks.onCommit.mock.calls[0]![0]).toMatchObject({
      firstResponse:2, finalResponse:2, mathematicallyCorrect:true,
    });
  } finally {
    handle.destroy();
    room.dispose();
    host.root.remove();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});

it('matches one piece from each pan on a hands-on comparison and restores the reduced loads', () => {
  const host: MinigameHost = { ...makeHost(), t };
  const game = minigameRegistry.get('balance-scale')!;
  const example: ValidatedTaskInstance = {
    ...task, templateId:'balance-compare-eggs', minigameId:'balance-scale', unknownSlot:'moreSide',
    variables:{leftCount:2, rightCount:5, moreSide:-3}, representation:'animal-manipulative',
    scenarioBinding:{itemKind:'egg', onScreenCounts:{egg:7}}, canonicalAnswer:-3,
  };
  const callbacks = {onCommit:vi.fn(),onErrorClassified:vi.fn(),onHintRequested:vi.fn(),onExit:vi.fn(),onDecline:vi.fn()};
  let handle = game.mount(example,host,callbacks);
  const loads = () => [...host.root.querySelectorAll('.bs-pan')].map(pan => pan.querySelectorAll('.bs-bag').length);
  try {
    const pair = host.root.querySelector<HTMLButtonElement>('.bs-add')!;
    pair.click();
    expect(loads()).toEqual([1,4]);
    pair.click();
    expect(pair.disabled).toBe(true);
    expect(loads()).toEqual([0,3]);
    const saved = handle.serialize();
    handle.destroy();
    handle = game.mount(example,host,callbacks,saved);
    expect(loads()).toEqual([0,3]);
    expect(host.root.querySelector<HTMLButtonElement>('.bs-add')!.disabled).toBe(true);
    handle.destroy();
    handle = game.mount({ ...example, representation:'pictorial' },host,callbacks);
    expect(host.root.querySelector('.bs-add')).toBeNull();
    expect(loads()).toEqual([2,5]);
  } finally {
    handle.destroy();
    host.root.remove();
  }
});

it.each(['landing', 'jumps'] as const)('shows every landing and holds the result for a %s answer', async slot => {
  vi.useFakeTimers();
  const host = {...makeHost(), reducedMotion: slot === 'jumps'};
  const answer = slot === 'landing' ? 24 : 6;
  const handleResult = vi.fn();
  const handle = minigameRegistry.get('stepping-stones')!.mount({
    ...task, unknownSlot: slot, canonicalAnswer: answer, minigameId: 'stepping-stones',
    variables: {start: 0, step: 4, jumps: 6, landing: 24, target: 24},
  }, host, {onCommit: handleResult, onErrorClassified: vi.fn(), onHintRequested: vi.fn(), onExit: vi.fn(), onDecline: vi.fn()});
  try {
    const form = host.root.querySelector('form')!;
    form.querySelector('input')!.value = String(answer);
    form.requestSubmit();
    for (let hop = 0; hop <= 6; hop++) {
      expect(host.root.querySelector('.ss-stone--current')!.textContent).toBe(String(hop * 4));
      expect(host.root.querySelectorAll('.ss-stone--visited')).toHaveLength(hop + 1);
      expect(handleResult).not.toHaveBeenCalled();
      if (hop < 6) await vi.advanceTimersByTimeAsync(900);
    }
    await vi.advanceTimersByTimeAsync(2399);
    expect(handleResult).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(handleResult).toHaveBeenCalledOnce();
  } finally {
    handle.destroy();
    host.root.remove();
    vi.useRealTimers();
  }
});

it('reads value-box totals and differences in pounds on both the answer field and slate', async () => {
  vi.useFakeTimers();
  const { gbp } = await import('@content/currencies');
  const host = { ...makeHost(), answerCurrency: gbp };
  const onCommit = vi.fn();
  const handle = minigameRegistry.get('numeric')!.mount({
    ...task, minigameId:'settlement', canonicalAnswer: 250, unknownSlot:'difference',
    variables:{today:825,yesterday:575,difference:250}, canonicalExpression:'825 - 575',
  }, host, {onCommit,onErrorClassified:vi.fn(),onHintRequested:vi.fn(),onExit:vi.fn(),onDecline:vi.fn()});
  try {
    const form = host.root.querySelector('form')!;
    const input = form.querySelector('input')!;
    expect(input.inputMode).toBe('decimal');
    expect(form.querySelector('label')!.textContent).toContain('£');
    const keys = host.root.querySelector('.cb-keys')!;
    for (const key of ['2','.','5','0']) {
      [...keys.querySelectorAll('button')].find(b => b.textContent === key)!.click();
    }
    expect(host.root.querySelector('.cb-slate')!.textContent).toBe('£2.50');
    expect(handle.serialize()).toMatchObject({value:250});
    input.value = '250'; form.requestSubmit();
    expect(form.dataset.result).toBe('retry');
    await vi.advanceTimersByTimeAsync(650);
    input.value = '2.50'; form.requestSubmit();
    expect(form.dataset.result).toBe('correct');
    await vi.advanceTimersByTimeAsync(5000);
    expect(onCommit).toHaveBeenCalledOnce();
    expect(onCommit.mock.calls[0]![0]).toMatchObject({firstResponse:25000, finalResponse:250});
  } finally {
    handle.destroy(); host.root.remove(); vi.useRealTimers();
  }
});
