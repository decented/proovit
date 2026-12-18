/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest'
import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { IdbSaveStore } from '@app/persistence/saveStore'
import { createSessionDirector } from '@core/session/director'
import { visitorTurn, withVisitorTurn } from '@core/session/shopChange'
import { moneyAnswerCurrency, newWorldSave } from '@app/game'
import { readMathsMap } from '@app/shell/parent/mathsMap'
import { weeklyObservations } from '@app/shell/parent/weeklyNote'
import { animalRegistry } from '@content/animals'
import { atoms } from '@content/atoms'
import { currencies, gbp } from '@content/currencies'
import { catalogue, t } from '@content/strings'
import { templates } from '@content/templates'
import { derivationTemplates } from '@content/templates-ext/derivation'
import { fixedClock } from '@core/clock'
import { assembleEvidence } from '@core/evidence/assemble'
import { templateServesAtom, type AuthoredTemplate } from '@core/generator/authoring'
import { DeterministicTaskGenerator, fitsSmallGroups } from '@core/generator/generator'
import { mintValidated } from '@core/generator/validator'
import { createEmptyLearnerState, createLearnerModel } from '@core/learner/learnerModel'
import { createRng } from '@core/rng'
import type { ActivityResult, CurrencyDef, TaskIntent, ValidatedTaskInstance } from '@core/types'
import type { MinigameHost } from '@ui/minigames/contract'
import { minigameRegistry } from '@ui/minigames'
import { DerivationModel } from '@ui/minigames/models/derivation'

const deps = {
  templates, animals: animalRegistry, currencies: Object.fromEntries(currencies.map(c => [c.code, c])),
  resolveString: (key: string) => catalogue[key]?.text ?? key,
}
const generator = new DeterministicTaskGenerator(deps, 'test')
const world = { animals: [], unlockedSpecies: [], supplies: {}, currencyCode: 'GBP', locationId: null }
function intent(template: AuthoredTemplate): TaskIntent {
  const atomId = template.atomSelectors[0]!
  return {
    atomId, cueItemId: atomId + '#story', familyId: 'fam.' + atomId, promptForm: 'story',
    targetRepresentation: 'pictorial', stage: 'M1', purpose: 'new', schedulerReason: 'test',
    selectionReasonCodes: ['new'], predictedRecall: null, previousIntervalSeconds: null,
    contextNovelty: 'practised', isBridgeItem: false, isDelayedCheck: false,
  }
}
function fallback(template: AuthoredTemplate, index = 0, currency = gbp) {
  const snapshot = { ...world, currencyCode: currency.code }
  const task = generator.buildFromFallback(template, index, intent(template), snapshot)!
  return mintValidated(task, generator.validate(task, snapshot))
}
function mount(task: ValidatedTaskInstance, currency?: CurrencyDef, saved?: unknown, prior?: MinigameHost['answerProgress']) {
  const noop = () => undefined
  const host: MinigameHost = {
    root: document.createElement('div'), t, reducedMotion: true, tapToPlace: true,
    audio: { speak: async () => {}, speakText: async () => {}, cancel: noop, attachHoldToHear: noop },
    cues: { correct: noop, gentleRetry: noop, purchase: noop, animal: noop, ui: noop },
    answerCurrency: currency,
    answerProgress: prior ?? { draft: '', misses: 0, firstResponse: null, directUsed: false, hints: [], errors: [] },
  }
  document.body.append(host.root)
  const results: ActivityResult[] = []
  const handle = minigameRegistry.get('derivation')!.mount(task, host, {
    onCommit: result => results.push(result), onErrorClassified: noop, onHintRequested: noop,
    onExit: noop, onDecline: noop, onRetryHelp: () => { void handle.feedback.demonstrateStep() },
  }, saved)
  const form = host.root.querySelector<HTMLFormElement>('form.mg-answer')!
  const type = (input: string) => {
    form.querySelector('input')!.value = input
    form.requestSubmit()
  }
  return {
    host, handle, results, type,
    actions: [...host.root.querySelectorAll<HTMLButtonElement>('.derive-actions button')],
    commit: host.root.querySelector<HTMLButtonElement>('.mg-bottom .mg-btn--primary')!,
  }
}

function evidenceFor(task: ValidatedTaskInstance, result: ActivityResult) {
  return assembleEvidence({
    instance: task, result, intent: task.intent, diagnosis: null, stateBefore: [], stateAfter: [], scored: true,
    adaptation: { presentationModesOffered: ['text'], presentationModesUsed: ['text'], inputMode: 'keyboard',
      adaptationReasonsActive: [], accessDiscountApplied: 0, childRelativeLatencyZ: null },
    session: { profileId: 'keeper', sessionId: 'visit', seq: 1, gameDay: 1, dayPhase: 'morning',
      appVersion: 'test', contentVersion: 'test' },
    clock: fixedClock(1000), scaffoldLevel: 'A', scaffolds: null,
  })
}

const learner = createLearnerModel({ atoms, schedulerState: () => null })
function assertObservedStrategy(task: ValidatedTaskInstance, result: ActivityResult, observed: boolean) {
  const record = evidenceFor(task, result)
  const id = task.intent.atomId
  expect(record.task.atomIds).toEqual([id])
  const state = learner.processEvidence(record, createEmptyLearnerState('keeper'))
  expect(Boolean(state.strategies[id])).toBe(observed)
  expect(Object.keys(state.atoms).filter(key => key.includes('.fact.') || key.startsWith('bonds.to'))).toEqual([])
}

afterEach(() => { document.body.replaceChildren(); vi.useRealTimers() })

describe('deriving a quantity from known work', () => {
  it('gives every strategy its own task and retains the earlier minigames for saved tasks', () => {
    const strategies = atoms.filter(a => a.kind === 'strategy').map(a => a.id)
    expect(derivationTemplates.map(t => t.atomSelectors[0]).sort()).toEqual(strategies.sort())
    for (const atom of strategies) {
      const matching = templates.filter(t => templateServesAtom(t, atom))
      expect(matching.map(t => t.minigameId)).toEqual(['derivation'])
    }
    for (const id of ['tens-frame', 'stepping-stones', 'fact-triangle']) expect(minigameRegistry.has(id)).toBe(true)
  })

  it.each(derivationTemplates)('$templateId validates, replays and demonstrates a legal path', template => {
    for (const currency of template.scenarioTags.includes('shop') ? currencies : [gbp]) {
      const snapshot = { ...world, currencyCode: currency.code }
      for (let seed = 1; seed <= 32; seed++) {
        const raw = generator.buildFromSeed(template, seed, intent(template), snapshot)!
        const validated = mintValidated(raw, generator.validate(raw, snapshot))
        const prompt = t(raw.promptTextKey, raw.promptSlots)
        expect(prompt).not.toMatch(/\{\w+\}/)
        expect(raw.promptSlots[raw.unknownSlot]).toBeUndefined()
        if (raw.unknownSlot === 'change') {
          expect(prompt).toContain(currency.format(raw.variables.price!))
          expect(Boolean(raw.answerInCurrency)).toBe(currency.decimalDisplay)
        }
        const model = new DerivationModel(validated, currency.denominationsMinor)
        expect(model.classifyCommit().correct).toBe(false)
        expect(model.move(500)).toBe(false)
        for (let i = 0; i < 15 && model.step(); i++) {
          for (const row of model.rows()) expect(row.added + row.fixed).toBeLessThanOrEqual(row.columns)
        }
        expect(model.classifyCommit().correct).toBe(true)
        expect(model.usedStrategy).toBe(false)
        const saved = model.serialize()
        const restored = new DerivationModel(validated, currency.denominationsMinor, structuredClone(saved))
        expect(restored.serialize()).toEqual(saved)
        expect(restored.undo()).toBe(true)
        expect(restored.classifyCommit().correct).toBe(false)
        restored.demonstrate()
        expect(restored.classifyCommit().correct).toBe(false)
        expect(restored.step()).toBe(true)
        expect(restored.classifyCommit().correct).toBe(true)
      }
    }
  })

  it('keeps early group derivations within the first ladder step even in fallback mode', () => {
    for (const template of derivationTemplates.filter(t => t.variables.some(v => v.name === 'groups'))) {
      for (const forceRejectGenerated of [false, true]) {
        const gen = new DeterministicTaskGenerator(deps, 'test', { forceRejectGenerated })
        const task = gen.generate({
          profileId: 'keeper', intent: intent(template), world, scenarioTag: 'feeding', scaffold: 'A',
          smallGroups: true, recentContextFamilies: [], rng: createRng('group-derivation'),
        })
        expect(task.templateId).toBe(template.templateId)
        expect(fitsSmallGroups(task)).toBe(true)
      }
    }
  })

  it.each(derivationTemplates)('$templateId accepts direct and physical answers with distinct observations', async template => {
    vi.useFakeTimers()
    for (let i = 0; i < template.curatedFallbacks.length; i++) {
      const task = fallback(template, i)
      const currency = task.answerInCurrency ? gbp : undefined
      const hand = mount(task, currency)
      const plan = new DerivationModel(task, gbp.denominationsMinor)
      while (plan.step()) {
        const action = plan.actions.indexOf(plan.serialize().moves.at(-1)!)
        hand.actions[action]!.click()
      }
      hand.commit.click()
      await vi.advanceTimersByTimeAsync(8_000)
      expect(hand.results).toHaveLength(1)
      expect(hand.results[0]).toMatchObject({
        mathematicallyCorrect: true, usedManipulative: true, strategyObservations: [task.intent.atomId],
      })
      assertObservedStrategy(task, hand.results[0]!, true)
      hand.handle.destroy()
      const direct = mount(task, currency)
      direct.type(currency ? currency.format(task.canonicalAnswer) : String(task.canonicalAnswer))
      await vi.advanceTimersByTimeAsync(8_000)
      expect(direct.results).toHaveLength(1)
      expect(direct.results[0]).toMatchObject({
        mathematicallyCorrect: true, usedManipulative: false, strategyObservations: ['direct-answer'],
      })
      assertObservedStrategy(task, direct.results[0]!, false)
      direct.handle.destroy()
    }
  })

  it.each(derivationTemplates)('$templateId restores the matching strategy clue after two misses', async template => {
    vi.useFakeTimers()
    const task = fallback(template)
    const currency = moneyAnswerCurrency(task, gbp)
    const first = mount(task, currency)
    first.type('0')
    await vi.advanceTimersByTimeAsync(650)
    first.type('0')
    const prior = structuredClone(first.host.answerProgress)
    const saved = first.handle.serialize()
    first.handle.destroy()
    const again = mount(task, currency, saved, prior)
    const expected = t(task.promptTextKey.replace(/\.prompt$/, '.clue'))
    expect(expected).not.toContain('derive.')
    expect(again.host.root.querySelector('.mg-retry-clue')?.textContent).toContain(expected)
    expect(again.handle.serialize()).toEqual(saved)
    again.handle.destroy()
  })

  it.each(currencies)('uses real $code coins and minor-unit evidence for change', async currency => {
    vi.useFakeTimers()
    const task = fallback(derivationTemplates.find(t => t.templateId === 'derive-count-up')!, 0, currency)
    const play = mount(task, moneyAnswerCurrency(task, currency))
    expect(play.actions).toHaveLength(currency.denominationsMinor.includes(5) ? 3 : 2)
    if (currency.code === 'SATS') expect(play.actions[0]!.textContent).toBe('Add 1 sat')
    play.type(currency.decimalDisplay ? '0.35' : '35')
    await vi.advanceTimersByTimeAsync(8_000)
    expect(play.results[0]).toMatchObject({ firstResponse: 35, finalResponse: 35, strategyObservations: ['direct-answer'] })
    play.handle.destroy()
  })

  it('allows switching routes without calling a partly worked chart an observed strategy', async () => {
    vi.useFakeTimers()
    const task = fallback(derivationTemplates.find(t => t.templateId === 'derive-count-on')!)
    const partial = mount(task)
    partial.actions[0]!.click()
    partial.type('8')
    await vi.advanceTimersByTimeAsync(8_000)
    expect(partial.results[0]).toMatchObject({ usedManipulative: true, strategyObservations: ['direct-answer'] })
    assertObservedStrategy(task, partial.results[0]!, false)
    partial.handle.destroy()
    const corrected = mount(task)
    corrected.type('7')
    await vi.advanceTimersByTimeAsync(650)
    corrected.actions[0]!.click()
    corrected.actions[0]!.click()
    corrected.commit.click()
    await vi.advanceTimersByTimeAsync(8_000)
    expect(corrected.results[0]).toMatchObject({
      firstResponse: 7, finalResponse: 8, independentlyCorrect: false, usedManipulative: true,
      strategyObservations: ['strategy.count-on', 'direct-answer'],
    })
    assertObservedStrategy(task, corrected.results[0]!, true)
    corrected.handle.destroy()
  })

  it('restores the partial bridge, keeps the first miss, and distinguishes a worked step from independent work', async () => {
    vi.useFakeTimers()
    const task = fallback(derivationTemplates.find(t => t.templateId === 'derive-bridge-ten')!, 1)
    const first = mount(task)
    first.actions[0]!.click()
    first.commit.click()
    const saved = first.handle.serialize()
    const prior = structuredClone(first.host.answerProgress)
    first.handle.destroy()
    const resumed = mount(task, undefined, saved, prior)
    expect(resumed.handle.serialize()).toEqual(saved)
    resumed.actions[0]!.click()
    resumed.commit.click()
    await vi.advanceTimersByTimeAsync(650)
    expect(resumed.handle.serialize()).toMatchObject({ moves: [1, 1, 1], assisted: true })
    resumed.actions[0]!.click()
    resumed.commit.click()
    await vi.advanceTimersByTimeAsync(8_000)
    expect(resumed.results[0]).toMatchObject({
      firstResponse: 7, finalResponse: 4, mathematicallyCorrect: true, independentlyCorrect: false,
      strategyObservations: [],
    })
    assertObservedStrategy(task, resumed.results[0]!, false)
    resumed.handle.destroy()
  })

  it('keeps double-five strategy evidence off fact and number-bond reports', async () => {
    vi.useFakeTimers()
    const template = derivationTemplates.find(t => t.templateId === 'derive-double')!
    const raw = Array.from({ length: 80 }, (_, i) => generator.buildFromSeed(template, i + 1, intent(template), world))
      .find(raw => raw?.canonicalAnswer === 10)!
    const task = mintValidated(raw, generator.validate(raw, world))
    const play = mount(task)
    play.type('10')
    await vi.advanceTimersByTimeAsync(8_000)
    const record = evidenceFor(task, play.results[0]!)
    expect([...await readMathsMap([record], 'keeper', record.timestamp)].map(([id]) => id)).toEqual(['strategy.double'])
    expect(weeklyObservations([record], 'keeper', record.timestamp).focusExamples.has('ten')).toBe(false)
    play.handle.destroy()
  })
})

describe('a visitor at the farm shop', () => {
  const change = fallback(derivationTemplates.find(t => t.templateId === 'derive-count-up')!)
  const care = fallback(derivationTemplates.find(t => t.templateId === 'derive-double')!)
  const day = {
    ...createSessionDirector().startDay('keeper'),
    resumePoint: { kind: 'minigame' as const, taskInstance: care, intent: care.intent, minigameState: { moves: [1] } },
  }
  const save = { ...newWorldSave('keeper'), dayState: day }
  const scheduled = { slots: [{ share: 'new' as const, intent: change.intent }] }

  it('resumes a visitor after restart and keeps a parked care task and the entire wallet unchanged', async () => {
    const factory = new IDBFactory()
    const open = () => IdbSaveStore.open({
      factory, tabGuard: { isReadOnly: false, subscribe: () => () => {}, dispose: () => {} },
    })
    const first = mount(change, gbp)
    first.actions[1]!.click()
    first.type('0.01')
    const draft = withVisitorTurn(save, day, {
      kind: 'minigame', taskInstance: change, intent: change.intent, answerProgress: first.host.answerProgress,
      minigameState: first.handle.serialize(),
    })
    first.handle.destroy()
    const store = await open()
    await store.saveWorld(draft)
    store.close()

    const resumed = await open()
    const loaded = (await resumed.loadWorld('keeper'))!
    expect(loaded.dayState.resumePoint).toEqual(day.resumePoint)
    // The plan has changed since the keeper opened this visitor's tray.
    const turn = visitorTurn({ slots: [] }, loaded.dayState, loaded.shopChange, 'GBP')!
    expect(turn.intent).toEqual(change.intent)
    expect(turn.resumePoint?.taskInstance).toEqual(change)
    vi.useFakeTimers()
    const play = mount(change, gbp, turn.resumePoint?.minigameState, turn.resumePoint?.answerProgress)
    expect(play.handle.serialize()).toMatchObject({ moves: [5] })
    for (let i = 0; i < 3; i++) play.actions[2]!.click()
    play.commit.click()
    await vi.advanceTimersByTimeAsync(8000)
    expect(play.results[0]).toMatchObject({ firstResponse: 1, finalResponse: 35, independentlyCorrect: false })
    const record = evidenceFor(change, play.results[0]!)
    play.handle.destroy()
    vi.useRealTimers()
    const complete = withVisitorTurn(loaded, loaded.dayState)
    await resumed.commitOutcome(record, null, { world: complete, learner: createEmptyLearnerState('keeper') })
    // A stale second submission cannot roll the completed world back to a
    // payable checkout, nor can it leave a second evidence entry.
    await expect(resumed.commitOutcome(record, null, { world: draft, learner: createEmptyLearnerState('keeper') })).rejects.toThrow()
    resumed.close()

    const reopened = await open()
    const after = (await reopened.loadWorld('keeper'))!
    expect(await reopened.maxEvidenceSeq('keeper')).toBe(1)
    expect(after.dayState.resumePoint).toEqual(day.resumePoint)
    expect(after.shopChange).toEqual({ day: day.dayNumber, status: 'done' })
    expect(after.wallet).toEqual(save.wallet)
    expect(after.inventory).toEqual(save.inventory)
    expect(after.purchaseLog).toEqual(save.purchaseLog)
    expect(visitorTurn(scheduled, day, after.shopChange, 'GBP')).toBeNull()
    reopened.close()
  })

  it('starts on an eligible slot only, never from an old day, a different wallet or a payment', () => {
    expect(visitorTurn(scheduled, day, undefined, 'GBP')?.intent).toEqual(change.intent)
    expect(visitorTurn(scheduled, { ...day, deferredCues: [change.intent.cueItemId] }, undefined, 'GBP')).toBeNull()
    const paused = withVisitorTurn(save, day, { kind: 'minigame', taskInstance: change }).shopChange
    expect(visitorTurn({ slots: [] }, { ...day, dayNumber: day.dayNumber + 1 }, paused, 'GBP')).toBeNull()
    expect(visitorTurn({ slots: [] }, day, paused, 'USD')).toBeNull()
    const payment = withVisitorTurn(save, day, {
      kind: 'minigame', taskInstance: { ...change, intent: { ...change.intent, purpose: 'purchase' } },
    })
    expect(visitorTurn({ slots: [] }, day, payment.shopChange, 'GBP')).toBeNull()
  })
})
