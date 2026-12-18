import type { Mission } from '../contract'

/** Positions are stable save ids for orders and station landmarks.
 * West fork serves the quay and clifftop. The bridge and signal box are east. */
export const stations = ['cliff', 'harbour', 'viaduct', 'signal'] as const
export type Station = typeof stations[number]

export const missions = [
  {
    id: 'harbour', nameKey: 'railway.harbour.name', summaryKey: 'railway.harbour.summary',
    successKey: 'railway.harbour.success', iconId: 'box', itemKind: 'parcel', containerKind: 'van',
    actions: { count: 'mark-each', 'missing-part': 'fill-spaces', addition: 'fill-spaces' },
    prompts: { count: 'railway.harbour.count', 'missing-part': 'railway.harbour.part', addition: 'railway.harbour.add' },
    hints: { count: 'railway.count.hint', 'missing-part': 'railway.harbour.hint', addition: 'railway.add.hint' },
  },
  {
    id: 'cliff', nameKey: 'railway.cliff.name', summaryKey: 'railway.cliff.summary',
    successKey: 'railway.cliff.success', iconId: 'walk', itemKind: 'passenger', containerKind: 'carriage',
    actions: { count: 'mark-each', 'equal-sharing': 'one-to-each', subtraction: 'remove-each' },
    prompts: { count: 'railway.cliff.count', 'equal-sharing': 'railway.cliff.share', subtraction: 'railway.cliff.take' },
    hints: { count: 'railway.count.hint', 'equal-sharing': 'railway.cliff.hint', subtraction: 'railway.take.hint' },
  },
  {
    id: 'viaduct', nameKey: 'railway.viaduct.name', summaryKey: 'railway.viaduct.summary',
    successKey: 'railway.viaduct.success', iconId: 'gear', itemKind: 'girder', containerKind: 'wagon',
    actions: { count: 'mark-each', grouping: 'route-full-loads', addition: 'fill-spaces' },
    prompts: { count: 'railway.viaduct.count', grouping: 'railway.viaduct.group', addition: 'railway.viaduct.add' },
    hints: { count: 'railway.count.hint', grouping: 'railway.viaduct.hint', addition: 'railway.add.hint' },
  },
  {
    id: 'signal', nameKey: 'railway.signal.name', summaryKey: 'railway.signal.summary',
    successKey: 'railway.signal.success', iconId: 'lantern', itemKind: 'lamp', containerKind: 'signal-bank',
    actions: { count: 'mark-each', 'equal-groups': 'connect-banks', subtraction: 'remove-each' },
    prompts: { count: 'railway.signal.count', 'equal-groups': 'railway.signal.product', subtraction: 'railway.signal.take' },
    hints: { count: 'railway.count.hint', 'equal-groups': 'railway.signal.hint', subtraction: 'railway.take.hint' },
  },
] as const satisfies readonly Mission[]
