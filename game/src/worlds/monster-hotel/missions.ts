import { hotelStoryCount } from '@content/strings/en-GB/monster-hotel'
import type { Mission } from '../contract'

export const missions = [
  {
    id: 'reception', nameKey: 'hotel.reception.name', summaryKey: 'hotel.reception.summary',
    successKey: 'hotel.reception.success', iconId: 'home', itemKind: 'guest', containerKind: 'room',
    actions: { count: 'mark-each', 'missing-part': 'fill-spaces' },
    prompts: { count: 'hotel.reception.count', 'missing-part': 'hotel.reception.part' },
    hints: { count: 'hotel.countHint', 'missing-part': 'hotel.reception.hint' },
  },
  {
    id: 'breakfast', nameKey: 'hotel.breakfast.name', summaryKey: 'hotel.breakfast.summary',
    successKey: 'hotel.breakfast.success', iconId: 'sun', itemKind: 'pancake', containerKind: 'table',
    actions: { count: 'flip-one', 'equal-sharing': 'flip-and-serve' },
    prompts: { count: 'hotel.breakfast.count', 'equal-sharing': 'hotel.breakfast.share' },
    hints: { count: 'hotel.countHint', 'equal-sharing': 'hotel.breakfast.hint' },
  },
  {
    id: 'laundry', nameKey: 'hotel.laundry.name', summaryKey: 'hotel.laundry.summary',
    successKey: 'hotel.laundry.success', iconId: 'basket', itemKind: 'towel', containerKind: 'basket',
    actions: { count: 'slide-measure', addition: 'slide-measure', subtraction: 'slide-measure' },
    prompts: { count: 'hotel.laundry.count', addition: 'hotel.laundry.add', subtraction: 'hotel.laundry.take' },
    hints: { count: 'hotel.countHint', addition: 'hotel.laundry.hint', subtraction: 'hotel.laundry.takeHint' },
  },
  {
    id: 'ballroom', nameKey: 'hotel.ballroom.name', summaryKey: 'hotel.ballroom.summary',
    successKey: 'hotel.ballroom.success', iconId: 'music', itemKind: 'balloon', containerKind: 'table',
    actions: { count: 'mark-each', 'equal-groups': 'inflate-round', grouping: 'lay-out-and-distribute' },
    prompts: { count: 'hotel.ballroom.count', 'equal-groups': 'hotel.ballroom.product', grouping: 'hotel.ballroom.group' },
    hints: { count: 'hotel.countHint', 'equal-groups': 'hotel.ballroom.productHint', grouping: 'hotel.ballroom.groupHint' },
  },
] as const satisfies readonly Mission[]

export type Room = typeof missions[number]['id']

export function story(room: Room, part: 'request' | 'note', visit: number) {
  return `hotel.${room}.${part}.${visit % hotelStoryCount}`
}
