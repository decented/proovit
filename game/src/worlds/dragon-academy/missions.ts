import type { Mission } from '../contract'

export const missions = [
  {
    id: 'hatchery', nameKey: 'dragon.hatchery.name', summaryKey: 'dragon.hatchery.summary',
    successKey: 'dragon.hatchery.success', iconId: 'sun', itemKind: 'ember', containerKind: 'nest',
    actions: { count: 'mark-each', 'missing-part': 'fill-spaces' },
    prompts: { count: 'dragon.hatchery.count', 'missing-part': 'dragon.hatchery.part' },
    hints: { count: 'dragon.count.hint', 'missing-part': 'dragon.hatchery.hint' },
  },
  {
    id: 'alchemy', nameKey: 'dragon.alchemy.name', summaryKey: 'dragon.alchemy.summary',
    successKey: 'dragon.alchemy.success', iconId: 'water-drop', itemKind: 'drop', containerKind: 'flask',
    actions: { count: 'pour-one', addition: 'combine-drops', subtraction: 'remove-each' },
    prompts: { count: 'dragon.alchemy.count', addition: 'dragon.alchemy.add', subtraction: 'dragon.alchemy.take' },
    hints: { count: 'dragon.count.hint', addition: 'dragon.alchemy.mixHint', subtraction: 'dragon.alchemy.takeHint' },
  },
  {
    id: 'roost', nameKey: 'dragon.roost.name', summaryKey: 'dragon.roost.summary',
    successKey: 'dragon.roost.success', iconId: 'basket', itemKind: 'plum', containerKind: 'basket',
    actions: { count: 'mark-each', 'equal-sharing': 'one-to-each' },
    prompts: { count: 'dragon.roost.count', 'equal-sharing': 'dragon.roost.share' },
    hints: { count: 'dragon.count.hint', 'equal-sharing': 'dragon.roost.hint' },
  },
  {
    id: 'grove', nameKey: 'dragon.grove.name', summaryKey: 'dragon.grove.summary',
    successKey: 'dragon.grove.success', iconId: 'star', itemKind: 'petal', containerKind: 'flower',
    actions: { count: 'mark-each', 'equal-groups': 'connect-banks', grouping: 'compose-and-seal' },
    prompts: { count: 'dragon.grove.count', 'equal-groups': 'dragon.grove.grow', grouping: 'dragon.grove.gather' },
    hints: { count: 'dragon.count.hint', 'equal-groups': 'dragon.grove.growHint', grouping: 'dragon.grove.gatherHint' },
  },
] as const satisfies readonly Mission[]

export type Place = typeof missions[number]['id']
export const stageKeys = ['dragon.egg', 'dragon.hatched', 'dragon.wings', 'dragon.flight'] as const

export function stage(visits: number): number {
  return Number.isSafeInteger(visits) && visits >= 0 ? Math.min(3, visits) : 0
}
