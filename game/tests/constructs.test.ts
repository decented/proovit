import { describe, expect, it } from 'vitest'
import { animalRegistry } from '@content/animals'
import { atoms } from '@content/atoms'
import { currencies } from '@content/currencies'
import { catalogue } from '@content/strings'
import { templates } from '@content/templates'
import { wholesalerItems } from '@content/wholesaler'
import { isRetiredAtom } from '@core/curriculum/tableLadder'
import {
  constructForAtom, constructForTask, worldTask, type WorldBinding, type MathsConstruct,
} from '@core/generator/constructs'
import { DeterministicTaskGenerator, fitsSmallGroups } from '@core/generator/generator'
import { matchesRequestedFact } from '@core/generator/deliveredFact'
import { solve } from '@core/generator/solver'
import type { WorldSnapshot } from '@core/ports'
import type { TaskIntent } from '@core/types'

function intent(atomId: string): TaskIntent {
  return {
    cueItemId: atomId + '#story', atomId, familyId: 'fam.' + atomId, promptForm: 'story',
    targetRepresentation: 'neutral-manipulative', stage: 'M1', purpose: 'due', schedulerReason: 'test',
    selectionReasonCodes: [], predictedRecall: null, previousIntervalSeconds: null,
    contextNovelty: 'practised', isBridgeItem: false, isDelayedCheck: false,
  }
}

const farm: WorldSnapshot = {
  animals: animalRegistry.flatMap(d => d.defaultNames.slice(0, d.count).map(name => ({ speciesId: d.speciesId, name }))),
  unlockedSpecies: animalRegistry.map(d => d.speciesId), supplies: {}, currencyCode: 'GBP', locationId: null,
}
const generator = new DeterministicTaskGenerator({
  templates, animals: animalRegistry, currencies: Object.fromEntries(currencies.map(c => [c.code, c])),
  wholesaler: wholesalerItems, resolveString: key => catalogue[key]?.text ?? key,
}, 'test-build')

// A weaving loom has no species, farm location or currency.
const loom: WorldBinding = {
  worldId: 'weavers', mechanicId: 'thread-shuttle', templateId: 'weavers-braid',
  promptTextKey: 'weavers.braid.prompt', itemKind: 'thread', containerKind: 'braid', iconId: 'loom',
}
const weave = (atomId: string, construct: MathsConstruct, text?: string) => worldTask({
  intent: intent(atomId), seed: 17, construct, binding: loom, resolveString: text ? () => text : undefined,
})

describe('world-independent questions', () => {
  it('asks every live arithmetic fact, and declines every retired fact', () => {
    for (const { id } of atoms.filter(a => a.id.includes('.fact.') || a.id.startsWith('bonds.to'))) {
      const q = constructForAtom(id, 27)
      if (isRetiredAtom(id)) {
        expect(q, id).toBeNull()
        continue
      }
      expect(q, id).not.toBeNull()
      expect(matchesRequestedFact(q!, id), id).toBe(true)
      expect(solve(q!.canonicalExpression), id).toBe(q!.canonicalAnswer)
      const task = weave(id, q!)
      expect(task?.equivalenceKey, id).toBe(q!.equivalenceKey)
      expect(constructForTask(task!), id).toEqual(q)
    }
  })

  it('keeps the same product across operand order, with distinct identities for each inverse', () => {
    const vars = { groups: 3, perGroup: 7, total: 21 }
    const product = constructForAtom('mult.concept.array', 2, { variables: vars })!
    const swap = constructForAtom('mult.fact.3x7', 44, { variables: { groups: 7, perGroup: 3 } })!
    const share = constructForAtom('div.concept.sharing', 4, { variables: { total: 21, groups: 3 } })!
    const group = constructForAtom('div.concept.grouping', 6, { variables: { total: 21, perGroup: 7 } })!
    expect(product.equivalenceKey).toBe(swap.equivalenceKey)
    expect(share.variables).toEqual(vars)
    expect(group.variables).toEqual(vars)
    expect(share.unknownSlot).toBe('perGroup')
    expect(group.unknownSlot).toBe('groups')
    expect(share.equivalenceKey).not.toBe(constructForAtom('div.fact.21by3', 7)!.equivalenceKey)
    expect(weave('div.concept.sharing', share, 'Share {total} threads between {groups} braids.')?.promptSlots)
      .toEqual({ total: 21, groups: 3 })
    expect(weave('div.concept.grouping', group, 'Make braids of {perGroup} from {total} threads.')?.promptSlots)
      .toEqual({ total: 21, perGroup: 7 })
  })

  it('replays a real farm task in a different interaction, retaining its mathematical identity', () => {
    const atomId = 'div.concept.grouping'
    const original = generator.buildFromSeed(templates.find(t => t.templateId === 'feed-tray-array')!, 1, intent(atomId), farm)!
    const construct = constructForTask(original)!
    const next = weave(atomId, construct)!
    expect(next.worldId).toBe('weavers')
    expect(next.mechanicId).not.toBe(original.mechanicId)
    expect(next.contextFamily).not.toBe(original.contextFamily)
    expect(next.equivalenceKey).toBe(original.equivalenceKey)
    expect(next.scenarioBinding.animalSpecies).toBeUndefined()
    expect(next.scenarioBinding.onScreenCounts).toEqual({ thread: original.variables.total })
    const cosmetic = worldTask({
      construct, intent: intent(atomId), seed: 2, binding: { ...loom, itemKind: 'ribbon', iconId: 'ribbon' },
    })!
    expect(cosmetic.mechanicId).toBe(next.mechanicId)
    expect(cosmetic.contextFamily).toBe(next.contextFamily)
    expect(cosmetic.equivalenceKey).toBe(next.equivalenceKey)
  })

  it('observes the first-step size limit for both division directions and equal groups', () => {
    for (let seed = 0; seed < 40; seed++) {
      for (const id of ['mult.concept.equal-groups', 'div.concept.sharing', 'div.concept.grouping']) {
        const construct = constructForAtom(id, seed, { smallGroups: true })!
        expect(fitsSmallGroups(construct)).toBe(true)
        expect(constructForAtom(id, seed + 1, { variables: construct.variables })).toEqual(construct)
      }
    }
  })

  it.each([
    'counting.subitise.to5', 'counting.compare.to10', 'counting.compose.within10', 'bonds.partwhole',
    'place.tens.compose', 'place.tens.decompose', 'place.partition.2digit', 'mult.concept.missing-factor',
    'div.concept.remainder', 'fractions.of.half', 'fractions.of.quarter', 'fractions.of.three-quarters',
  ])('builds and validates %s without a farm snapshot', id => {
    const value = constructForAtom(id, 32)!
    const task = weave(id, value)!
    expect(task, id).not.toBeNull()
    expect(constructForTask(task)).toEqual(value)
    expect(task.promptSlots).not.toHaveProperty(value.unknownSlot)
  })

  it('rejects conflicting pins, invalid fact direction, tampering and leaked or unbound prompts', () => {
    const id = 'bonds.to10.3plus7'
    const q = constructForAtom(id, 1, { variables: { have: 7, capacity: 10 } })!
    expect(q.canonicalAnswer).toBe(3)
    expect(constructForAtom(id, 1, { variables: { have: 5 } })).toBeNull()
    expect(constructForAtom('div.concept.sharing', 2, { variables: { groups: 3, total: 11 } })).toBeNull()
    expect(constructForAtom('mult.fact.12x13', 1)).toBeNull()
    expect(constructForAtom('div.fact.18by5', 1)).toBeNull()
    expect(weave('bonds.to10.4plus6', q)).toBeNull()
    expect(weave(id, { ...q, canonicalAnswer: 4 })).toBeNull()
    expect(weave(id, { ...q, equivalenceKey: 'missing-part:9-6' })).toBeNull()
    expect(weave(id, q, 'Add {missing} threads.')).toBeNull()
    expect(weave(id, q, 'Add 3 threads.')).toBeNull()
    expect(weave(id, q, 'Finish the {mystery} braid.')).toBeNull()
    expect(worldTask({ construct: q, intent: intent(id), seed: 2, binding: { ...loom, interactionDemand: 'drag' } })).toBeNull()
  })
})

describe('Little Acres adapter', () => {
  it('gives every shipped fallback a validated identity and preserves existing surface families', () => {
    for (const template of templates.filter(t => t.status === 'live')) {
      const { templateId, familyId, minigameId } = template
      for (const [i] of template.curatedFallbacks.entries()) {
        const task = generator.buildFromFallback(template, i, intent(template.atomSelectors[0]!), farm)!
        expect(generator.validate(task, farm).ok, templateId).toBe(true)
        expect(task.worldId, templateId).toBe('little-acres')
        expect(task.mechanicId, templateId).toBe(template.mechanicId ?? minigameId)
        expect(task.contextFamily, templateId).toBe(familyId)
        const actual = constructForTask(task)
        expect(actual?.constructId, templateId).toBeTruthy()
        expect(task.equivalenceKey, templateId).toBe(actual?.equivalenceKey)
      }
    }
  })

  // Recorded from the previous farm generator against a grown farm.
  it.each([
    ['feed-share-equal', 'total', '5 * 3', 'a366c6a8'],
    ['feed-bowl-bonds', 'missing', '19 - 17', 'be92b876'],
    ['feed-tray-array', 'rows', '12 / 2', '28f0c70c'],
    ['water-add-buckets', 'total', '3 + 7', '476214d5'],
    ['money-tray-total', 'total', '100 * 10', 'f97e41a0'],
    ['basket-eggs-group', 'groups', '18 / 6', 'b433a886'],
    ['tray-tens-feed-pack', 'total', '8 * 10 + 1', '179e1f43'],
  ])('preserves provenance and resumes pre-platform %s', (id, slot, expression, hash) => {
    const template = templates.find(t => t.templateId === id)!
    const task = generator.buildFromSeed(template, 1, intent(template.atomSelectors[0]!), farm)!
    expect([task.unknownSlot, task.canonicalExpression, task.contentHash]).toEqual([slot, expression, hash])
    const { worldId, mechanicId, constructId, equivalenceKey, ...legacy } = task
    expect(generator.validate(legacy, farm).ok).toBe(true)
    expect(generator.validate({ ...task, equivalenceKey: 'unrelated' }, farm).ok).toBe(false)
    expect(generator.validate({ ...legacy, canonicalExpression: String(task.canonicalAnswer) }, farm).ok).toBe(false)
  })
})
