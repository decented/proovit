import type { Mission } from '../contract'

/** World-specific bindings. Unknowns and values always come from the shared engine. */
export const missions = [
  {
    actions: { 'missing-part': 'fill-spaces', addition: 'fill-spaces', subtraction: 'remove-each', count: 'mark-each' },
    id: 'launch', nameKey: 'starbase.launch.name', summaryKey: 'starbase.launch.summary',
    successKey: 'starbase.launch.success', iconId: 'star', itemKind: 'fuel-cell', containerKind: 'rocket',
    prompts: {
      'missing-part': 'starbase.launch.part', addition: 'starbase.launch.add',
      subtraction: 'starbase.launch.take', count: 'starbase.launch.count',
    },
    hints: {
      'missing-part': 'starbase.launch.hint', addition: 'starbase.add.hint',
      subtraction: 'starbase.take.hint', count: 'starbase.count.hint',
    },
  },
  {
    actions: { 'equal-groups': 'connect-banks', addition: 'connect-banks', count: 'mark-each' },
    id: 'array', nameKey: 'starbase.array.name', summaryKey: 'starbase.array.summary',
    successKey: 'starbase.array.success', iconId: 'sun', itemKind: 'solar-panel', containerKind: 'panel-bank',
    prompts: { 'equal-groups': 'starbase.array.product', addition: 'starbase.array.add', count: 'starbase.array.count' },
    hints: { 'equal-groups': 'starbase.array.hint', addition: 'starbase.add.hint', count: 'starbase.count.hint' },
  },
  {
    actions: { 'equal-sharing': 'one-to-each', 'missing-part': 'fill-spaces', count: 'mark-each' },
    id: 'habitat', nameKey: 'starbase.habitat.name', summaryKey: 'starbase.habitat.summary',
    successKey: 'starbase.habitat.success', iconId: 'home', itemKind: 'oxygen-bottle', containerKind: 'garden-dome',
    prompts: { 'equal-sharing': 'starbase.habitat.share', 'missing-part': 'starbase.habitat.part', count: 'starbase.habitat.count' },
    hints: { 'equal-sharing': 'starbase.habitat.hint', 'missing-part': 'starbase.launch.hint', count: 'starbase.count.hint' },
  },
  {
    actions: { grouping: 'route-full-loads', subtraction: 'remove-each', count: 'mark-each' },
    id: 'rover', nameKey: 'starbase.rover.name', summaryKey: 'starbase.rover.summary',
    successKey: 'starbase.rover.success', iconId: 'box', itemKind: 'moon-rock', containerKind: 'rover',
    prompts: { grouping: 'starbase.rover.group', count: 'starbase.rover.count', subtraction: 'starbase.rover.take' },
    hints: { grouping: 'starbase.rover.hint', count: 'starbase.count.hint', subtraction: 'starbase.take.hint' },
  },
] as const satisfies readonly Mission[]
