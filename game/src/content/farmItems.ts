import { shopItems } from './shop';

/** The shed's two ordinary tools do not enter the price or appeal tables. */
export const farmItems = [
  { itemId: 'farm-planter', nameKey: 'layout.farm-planter', category: 'shed' },
  { itemId: 'farm-sign', nameKey: 'layout.farm-sign', category: 'shed' },
  ...shopItems.filter(item => item.category !== 'costume'),
];

export function availableFarmItems(owned: readonly string[], placed: readonly { itemId: string }[]) {
  return farmItems.filter(item => item.category === 'shed' || owned.includes(item.itemId)
    || placed.some(p => p.itemId === item.itemId));
}
