/** A new farm has one goat, one rabbit and one hen. Every prompt about a herd says how many there are, and agrees with it. */
import { describe, expect, it } from 'vitest'
import { audioTextFor, catalogue, t } from '@content/strings/index'

const herd = Object.keys(catalogue).filter(
  (k) => k.startsWith('tasks.') && !k.endsWith('.one') && /\{animal(Count|s)\}/.test(catalogue[k]!.text),
)
const slots = { items: 'carrots', amountEach: 3, perAnimal: 3, total: 3, a: 2, b: 3, start: 9, taken: 4, bagsPerDay: 2, days: 3, bagsLeft: 6, perDay: 2 }
const one = { ...slots, animals: 'goat', animalCount: 1, herdSize: 1, herd: 'one' }
const four = { ...slots, animals: 'goats', animalCount: 4, herdSize: 4 }

/**
 * Prompts that do not say how many animals there are, because the number of
 * animals is not part of the sum ("9 went out to the goats today"). They
 * still name the animal, and in a farm of one it is just "the goat".
 */
const NAMES_NO_COUNT = ['tasks.feeding.eaten.left', 'tasks.water.drunk.left', 'tasks.adding.order.total']
/** Prompts whose count is of something other than animals: a nest or a stall for each. */
const COUNTS_OTHER: Record<string, string> = {
  'tasks.eggs.share.total': 'nest',
  'tasks.mucking.share.each': 'stall',
}

describe('a herd of one', () => {
  it('finds the prompts about the herd', () => expect(herd.length).toBeGreaterThanOrEqual(12))

  it.each(herd)('%s says there is 1 goat, and agrees with it', (key) => {
    for (const said of [t(key, one), audioTextFor(key, one)]) {
      if (NAMES_NO_COUNT.includes(key)) {
        expect(said).toMatch(/\b(the goat|1 goat)\b/)
        expect(said).not.toMatch(/\b1 goats|goats|\{/i)
      } else if (COUNTS_OTHER[key]) {
        expect(said).not.toMatch(/\b1 (nests|stalls)|each of|everyone|goats|\{/i)
      } else {
        expect(said).toMatch(/\b(1 goat|The goat (needs|gets|uses))\b/)
        expect(said).not.toMatch(/\b1 goats|each of|everyone|goats|\{|(?<!does )the goat (need|get|use|lay)\b/i)
      }
    }
  })

  it.each(herd)('%s says how many in a bigger herd', (key) => {
    const said = t(key, four)
    const other = COUNTS_OTHER[key]
    if (other) expect(said).toContain(`4 ${other}s`)
    else if (/\{(animalCount|herdSize)\}/.test(catalogue[key]!.text)) expect(said).toContain('4 goats')
    expect(said).not.toContain('{')
  })

  it('every herd prompt names the size of the herd, unless the sum does not need it', () => {
    for (const key of herd) {
      if (NAMES_NO_COUNT.includes(key)) {
        expect(catalogue[key]!.text, key).not.toMatch(/\{(animalCount|herdSize)\}/)
        continue
      }
      expect(catalogue[key]!.text, key).toMatch(/\{(animalCount|herdSize)\}/)
    }
  })

  it('a question saved before the herd slot keeps its own sentence', () => {
    expect(t('tasks.feeding.order.total', { ...slots, animalCount: 1, animals: 'goats' })).not.toContain('goats needs')
  })

  it('says one scoop, not one scoops, but leaves prices alone', () => {
    expect(t('tasks.water.share.total.one', { animals: 'goat', herdSize: 1, amountEach: 1 })).toContain('1 scoop ')
  })
})
