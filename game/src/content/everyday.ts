/**
 * Adult practice documents. These activities have their own scheduler
 * catalogue. They never add a prerequisite or a question to a child's graph.
 */
import { gbp } from './currencies'
import { catalogue, t } from './strings'
import { createRng } from '@core/rng'
import { assembleTask, givenSlots } from '@core/generator/builder'
import { quantityContext } from '@core/generator/constraints'
import { mintValidated, validateTask } from '@core/generator/validator'
import type { AuthoredTemplate } from '@core/generator/authoring'
import type { AtomDef, Rng, StringKey, TaskIntent, ValidatedTaskInstance } from '@core/types'

import { everydayTopics, type EverydayTopic as Topic } from './everydayTopics'
export { everydayTopics } from './everydayTopics'

type Slots = Record<string, string | number>

export const everydayAtoms: readonly AtomDef[] = everydayTopics.map(({ id }) => ({
  id, kind: 'concept', domain: id === 'everyday.proportion' ? 'fractions' : 'money',
  cluster: 'everyday', prerequisites: [], representations: ['symbolic'],
  problemForms: ['story'], scenarioTags: ['everyday'], difficultyDefault: 0.5,
}))

export interface EverydayQuestion {
  task: ValidatedTaskInstance
  headingKey: StringKey
  documentKey: StringKey
  iconId: string
  rows: readonly { label: string; value: string }[]
  hintKey: StringKey
  workedKey: StringKey
  resultKey: StringKey
  /** Only the worked steps and consequence use these. All other text and
   * amounts come from knowns in task.promptSlots and the document rows. */
  solvedSlots: Slots
  /** The canonical answer for a GBP entry is integer pence. */
  entry: 'gbp' | 'whole'
  unitKey: StringKey
}

interface Document {
  heading: string
  givens: Record<string, number>
  labels?: Record<string, string>
  money: readonly string[]
  rows: readonly [label: string, field: string, format?: 'negative' | 'percent' | 'duration' | 'grams'][]
  expression: string
  answer: number
  steps: Slots
}

/** All amounts in a calculation are integer pence. Sampling in multiples
 * makes each division exact, including percentage savings and part hours. */
function draw(id: Topic, rng: Rng): Document {
  switch (id) {
    case 'everyday.bill': {
      const [heading, a, b, c] = rng.pick([
        ['internet', 'package', 'calls', 'router'],
        ['printing', 'posters', 'cards', 'packing'],
        ['room', 'hire', 'sound', 'cleaning'],
      ] as const)
      const first = rng.int(16, 62) * 100 + rng.pick([0, 49, 50, 95, 99])
      const second = rng.int(60, 280) * 5
      const third = rng.int(35, 160) * 5
      const credit = rng.int(6, 25) * 50
      const subtotal = first + second + third
      return {
        heading, givens: { first, second, third, credit }, money: ['first', 'second', 'third', 'credit'],
        rows: [[a, 'first'], [b, 'second'], [c, 'third'], ['credit', 'credit', 'negative']],
        expression: 'first + second + third - credit', answer: subtotal - credit,
        steps: { subtotal: gbp.format(subtotal) },
      }
    }
    case 'everyday.discount': {
      const price = rng.int(65, 490) * 20
      const percent = rng.pick([10, 15, 20, 25, 30, 35, 40, 50])
      const saving = price * percent / 100
      return {
        heading: rng.pick(['coat', 'chair', 'bag']),
        givens: { price, percent }, money: ['price'],
        rows: [['price', 'price'], ['percent', 'percent', 'percent']],
        expression: 'price * (100 - percent) / 100', answer: price - saving,
        steps: { saving: gbp.format(saving) },
      }
    }
    case 'everyday.proportion': {
      const [heading, ingredient, low, high] = rng.pick([
        ['oats', 'rolled', 7, 12], ['pasta', 'penne', 13, 20], ['rice', 'grain', 10, 17],
      ] as const)
      const portions = rng.pick([4, 6, 8, 10, 12])
      const target = rng.pick([2, 3, 5, 6, 8, 9, 12, 15].filter(n => n !== portions))
      const each = rng.int(low, high) * 5
      const weight = each * portions
      return {
        heading, givens: { portions, weight, target }, money: [],
        labels: { ingredient: t(id + '.' + ingredient).toLowerCase() },
        rows: [['portions', 'portions'], [ingredient, 'weight', 'grams'], ['target', 'target']],
        expression: 'weight * target / portions', answer: each * target, steps: { each },
      }
    }
    case 'everyday.rate': {
      const [heading, duration, unit] = rng.pick([
        ['bike', 'days', 'day'], ['studio', 'hours', 'hour'], ['locker', 'weeks', 'week'],
      ] as const)
      const units = rng.int(2, 9)
      const rate = rng.int(105, 485) * 5
      return {
        heading, givens: { units, cost: units * rate }, money: ['cost'],
        labels: { unit: t(id + '.' + unit) },
        rows: [[duration, 'units'], ['cost', 'cost']],
        expression: 'cost / units', answer: rate, steps: {},
      }
    }
    case 'everyday.pay-hours': {
      const hours = rng.int(3, 10)
      const minutes = rng.pick([15, 30, 45])
      const hourly = rng.int(325, 590) * 4
      const wholePay = hourly * hours
      const partPay = hourly * minutes / 60
      return {
        heading: rng.pick(['library', 'cafe', 'events']),
        givens: { hours, minutes, hourly }, money: ['hourly'],
        rows: [['time', 'hours', 'duration'], ['hourly', 'hourly']],
        expression: 'hourly * (hours * 60 + minutes) / 60', answer: wholePay + partPay,
        steps: { wholePay: gbp.format(wholePay), partPay: gbp.format(partPay) },
      }
    }
    case 'everyday.payslip': {
      // Fixed fictional line items only. No assumptions about tax or other
      // deductions, and no personal financial information is collected.
      const regular = rng.int(305, 755) * 100
      const extra = rng.int(120, 400) * 25
      const first = rng.int(125, 250) * 10
      const second = rng.int(12, 44) * 25
      const earnings = regular + extra
      const held = first + second
      return {
        heading: rng.pick(['venue', 'warehouse', 'office']),
        givens: { regular, extra, first, second }, money: ['regular', 'extra', 'first', 'second'],
        rows: [['regular', 'regular'], ['extra', 'extra'], [rng.pick(['travel', 'meals']), 'first', 'negative'],
          [rng.pick(['club', 'cycle']), 'second', 'negative']],
        expression: 'regular + extra - first - second', answer: earnings - held,
        steps: { earnings: gbp.format(earnings), held: gbp.format(held) },
      }
    }
  }
}

export function everydayQuestion(intent: TaskIntent, seed: number): EverydayQuestion | null {
  const topic = everydayTopics.find(item => item.id === intent.atomId)
  if (!topic || !Number.isSafeInteger(seed)) return null
  const { id, iconId } = topic
  const document = draw(id, createRng(seed, id))
  const { givens, money, answer, expression, steps } = document
  if (!Number.isSafeInteger(answer) || answer <= 0) return null
  const moneyEntry = id !== 'everyday.proportion'
  const currency = moneyEntry ? gbp : undefined
  const variables = { ...givens, result: answer }
  const template: AuthoredTemplate = {
    templateId: id + '.' + document.heading, templateVersion: '1.0.0',
    status: 'live', atomSelectors: [id], familyId: id, scenarioTags: ['everyday'],
    minigameId: 'numeric', interactionDemand: 'number-entry', representationModes: ['symbolic'],
    unknownSlots: ['result'], moneySlots: money,
    variables: Object.entries(variables).map(([name, n]) => ({
      name, min: n, max: n, kind: money.includes(name) || (moneyEntry && name === 'result') ? 'minor' : 'integer',
    })),
    constraints: ['result == ' + expression, 'result > 0'],
    solution: { result: expression },
    promptPatterns: { result: { textKey: id + '.prompt', iconId } },
    demands: { motor: 1, reading: 1, load: 2 },
    intrinsicIntegrationNote: 'Completes the missing figure in the sample document.',
    baseDifficultyBand: 1, difficultyFeatures: ['operand-magnitude'], curatedFallbacks: [variables],
  }
  const promptSlots = { ...givenSlots(template, variables, 'result'), ...document.labels }
  for (const name of money) promptSlots[name] = gbp.format(givens[name]!)
  const rows = document.rows.map(([label, field, format]) => {
    const amount = promptSlots[field]!
    const value = format ? t('everyday.row.' + format, { ...promptSlots, amount }) : String(amount)
    return { label: t(id + '.' + label), value }
  })
  const itemKind = 'line-item'
  const answerLabel = currency?.format(answer)
  const task = assembleTask(template, seed, intent, 'result', variables, 'everyday-v1', createRng(seed), {
    worldId: 'everyday', mechanicId: 'number-entry', hashContext: { document: document.heading },
    scenarioBinding: { itemKind, onScreenCounts: { [itemKind]: rows.length } },
    promptSlots, currency, answerInCurrency: moneyEntry, answerLabel,
  })
  if (!task) return null
  const result = validateTask(task, template, {
    context: quantityContext(template, {}, {}, currency),
    expectedCounts: { [itemKind]: document.rows.length },
    resolveString: key => catalogue[key]?.text ?? key,
  })
  if (!result.ok) return null
  return {
    task: mintValidated(task, result), headingKey: id + '.' + document.heading, documentKey: id + '.document',
    iconId, rows, hintKey: id + '.hint', workedKey: id + '.worked', resultKey: id + '.result',
    solvedSlots: { ...promptSlots, ...steps, result: answerLabel ?? answer },
    entry: currency ? 'gbp' : 'whole', unitKey: currency ? 'everyday.unit.gbp' : 'everyday.unit.grams',
  }
}
