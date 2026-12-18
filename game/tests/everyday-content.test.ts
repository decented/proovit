import { describe, expect, it } from 'vitest'
import { atoms } from '@content/atoms'
import { gbp, readCurrencyAmount } from '@content/currencies'
import { everydayAtoms, everydayQuestion, everydayTopics } from '@content/everyday'
import { t } from '@content/strings'
import { everyday } from '@content/strings/en-GB/everyday'
import { solve } from '@core/generator/solver'
import { lintCatalogue } from '@core/session/stringLint'
import type { TaskIntent } from '@core/types'

function intent(id: string): TaskIntent {
  return {
    atomId: id, cueItemId: id + '#story', familyId: id, promptForm: 'story',
    targetRepresentation: 'symbolic', stage: 'S0', purpose: 'new',
    schedulerReason: 'practice', selectionReasonCodes: [], predictedRecall: null,
    previousIntervalSeconds: null, contextNovelty: 'new-values', isBridgeItem: false, isDelayedCheck: false,
  }
}

function amount(value: string) {
  const debit = value.startsWith('−')
  const pence = readCurrencyAmount(debit ? value.slice(1) : value, gbp)
  if (pence === null) throw new Error('Expected a displayed amount: ' + value)
  return debit ? -pence : pence
}

/** Recalculate from the document the player actually sees. Do not read
 * internal variables, the solver or the generator's worked steps. */
function fromRows(id: string, values: string[]) {
  const [a, b, c] = values as [string, string, string]
  switch (id) {
    case 'everyday.bill':
    case 'everyday.payslip': return values.reduce((sum, value) => sum + amount(value), 0)
    case 'everyday.discount': return amount(a) - amount(a) * Number.parseInt(b) / 100
    case 'everyday.proportion': return Number.parseInt(b) / Number(a) * Number(c)
    case 'everyday.rate': return amount(b) / Number(a)
    case 'everyday.pay-hours': {
      const [hours, minutes] = a.match(/\d+/g)!.map(Number)
      return amount(b) * hours! + amount(b) * minutes! / 60
    }
    default: throw new Error('Unknown document')
  }
}

describe('Everyday practice documents', () => {
  it('keeps adult practice out of the child curriculum and rejects unrelated requests', () => {
    expect(lintCatalogue(everyday)).toEqual([])
    expect(everydayAtoms.map(a => a.id)).toEqual(everydayTopics.map(topic => topic.id))
    expect(new Set(everydayAtoms.map(a => a.id)).size).toBe(6)
    expect(everydayAtoms.every(a => a.id.startsWith('everyday.') && !a.prerequisites.length)).toBe(true)
    expect(atoms.some(a => a.id.startsWith('everyday.'))).toBe(false)
    for (const id of ['everyday.unknown', 'mult.fact.2x5', 'constructor']) {
      expect(everydayQuestion(intent(id), 4)).toBeNull()
    }
    for (const seed of [1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      expect(everydayQuestion(intent('everyday.bill'), seed)).toBeNull()
    }
  })

  for (const topic of everydayTopics) {
    it('replays ' + topic.id + ' and agrees with the displayed rows across changing amounts and contexts', () => {
      const request = intent(topic.id)
      expect(everydayQuestion(request, 376)).toEqual(everydayQuestion(request, 376))
      const variants = new Set<string>()
      const answers = new Set<number>()
      for (let seed = 0; seed < 128; seed++) {
        const q = everydayQuestion(request, seed)!
        expect(q, 'Seed ' + seed).toBeTruthy()
        const { task, solvedSlots, rows } = q
        expect(task.intent).toBe(request)
        expect(task.worldId).toBe('everyday')
        expect(task.interactionDemand).toBe('number-entry')
        expect(task.scenarioBinding.onScreenCounts['line-item']).toBe(rows.length)
        expect(task.canonicalAnswer).toBe(fromRows(topic.id, rows.map(row => row.value)))
        expect(Number.isSafeInteger(task.canonicalAnswer)).toBe(true)
        expect(task.canonicalAnswer).toBeGreaterThan(0)
        expect(solve(task.canonicalExpression)).toBe(task.canonicalAnswer)
        expect(task.promptSlots).not.toHaveProperty(task.unknownSlot)
        expect(t(task.promptTextKey)).not.toMatch(/\d|\{answer\}/)
        expect(t(q.hintKey)).not.toContain('{result}')
        expect(Object.keys(task.promptSlots).some(k => ['saving', 'subtotal', 'earnings', 'held', 'wholePay', 'partPay', 'each'].includes(k))).toBe(false)
        for (const key of [topic.nameKey, q.headingKey, q.documentKey, task.promptTextKey, q.unitKey, q.hintKey]) {
          expect(t(key, task.promptSlots)).not.toMatch(/\{|⟦|undefined/)
        }
        for (const { label, value } of rows) expect(label + value).not.toMatch(/⟦|\{|undefined/)
        for (const key of [q.workedKey, q.resultKey]) {
          expect(t(key, solvedSlots)).not.toMatch(/⟦|\{|undefined/)
          expect(t(key, solvedSlots)).toContain(String(solvedSlots.result))
        }
        if (q.entry === 'gbp') {
          expect(task.answerInCurrency).toBe(true)
          expect(task.answerLabel).toBe(gbp.format(task.canonicalAnswer))
          expect(amount(String(solvedSlots.result))).toBe(task.canonicalAnswer)
        } else {
          expect(topic.id).toBe('everyday.proportion')
          expect(task.answerInCurrency).toBeUndefined()
          expect(solvedSlots.result).toBe(task.canonicalAnswer)
        }
        variants.add(q.headingKey)
        answers.add(task.canonicalAnswer)
      }
      expect(variants.size).toBe(3)
      expect(answers.size).toBeGreaterThan(30)
    })
  }
})
