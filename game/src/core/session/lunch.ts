import type { Garden, Produce } from './garden';

/** A plan belongs to one harvest. Everything except the plates and the
 * keeper's place in the activity can be recovered from the delivery. */
export interface Lunch {
  plates: number[];
  open: boolean;
  served: boolean;
}

export const guestCounts = [2, 4, 6] as const;
export const beansPerRoll = 2;
export type LunchAction = 'open' | 'back' | 'serve' | { guests: number } | { plate: number };

function tableFits(count: number) {
  return guestCounts.some(n => n === count);
}

export function readyForLunch(lunch: Lunch) {
  return lunch.plates.every(n => n === beansPerRoll);
}

export function validLunch(value: unknown): value is Lunch {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const lunch = value as Lunch;
  return typeof lunch.open === 'boolean' && typeof lunch.served === 'boolean' &&
    Array.isArray(lunch.plates) && tableFits(lunch.plates.length) &&
    [...lunch.plates].every(n => Number.isInteger(n) && n >= 0 && n <= beansPerRoll) &&
    (!lunch.served || readyForLunch(lunch));
}

export function changeLunch(g: Garden, action: LunchAction): Garden {
  if (g.stage !== 'done' || g.changeCoins !== undefined) return g;
  const lunch = g.lunch;
  if (action === 'open') {
    if (lunch?.open) return g;
    return { ...g, lunch: lunch ? { ...lunch, open: true } : { plates: [0, 0, 0, 0], open: true, served: false } };
  }
  if (!lunch?.open) return g;
  if (action === 'back') return { ...g, lunch: { ...lunch, open: false } };
  if (lunch.served) return g;
  if (action === 'serve') return readyForLunch(lunch) ? { ...g, lunch: { ...lunch, served: true } } : g;
  if ('guests' in action) {
    if (!tableFits(action.guests) || action.guests === lunch.plates.length) return g;
    const plates = Array.from({ length: action.guests }, (_, i) => lunch.plates[i] ?? 0);
    return { ...g, lunch: { ...lunch, plates } };
  }
  const { plate } = action;
  if (!Number.isInteger(plate) || plate < 0 || plate >= lunch.plates.length) return g;
  const plates = [...lunch.plates];
  plates[plate] = (plates[plate]! + 1) % (beansPerRoll + 1);
  return { ...g, lunch: { ...lunch, plates } };
}

/** Only this order's receipts count. In a split the two homes bring their
 * shares together. The keeper's seeds were already set aside before delivery.
 * The cottage sets aside its own seeds before anyone makes the rolls. */
export function lunchIngredients(g: Garden) {
  if (g.stage !== 'done' || !g.destination || !g.lunch) return null;
  const first = g.deliveries[g.destination]!;
  const second = g.oddTo ? g.deliveries.pantry : undefined;
  const delivered: Produce = {
    beans: first.beans + (second?.beans ?? 0),
    lettuce: first.lettuce + (second?.lettuce ?? 0),
    flowers: first.flowers + (second?.flowers ?? 0),
  };
  const cottage = g.destination === 'neighbour';
  const seed: Produce = {
    beans: Number(cottage && first.beans > 0), lettuce: 0, flowers: Number(cottage && first.flowers > 0),
  };
  const guests = g.lunch.plates.length;
  const beans = guests * beansPerRoll;
  const lettuce = guests / 2;
  const used: Produce = {
    beans: Math.min(delivered.beans - seed.beans, beans),
    lettuce: Math.min(delivered.lettuce, lettuce),
    // One flower per pair of guests, where there are flowers to spare.
    flowers: Math.min(delivered.flowers - seed.flowers, guests / 2),
  };
  const village: Produce = { beans: beans - used.beans, lettuce: lettuce - used.lettuce, flowers: 0 };
  const later: Produce = {
    beans: delivered.beans - seed.beans - used.beans,
    lettuce: delivered.lettuce - used.lettuce,
    flowers: delivered.flowers - seed.flowers - used.flowers,
  };
  return { delivered, seed, used, village, later };
}

/** Unserved plates belong in the planner. The jug on the grass only holds
 * flowers from this meal, after both homes have put their seed aside. */
export function servedTable(garden?: Garden) {
  if (!garden?.lunch?.served) return
  const meal = lunchIngredients(garden)
  if (meal) return { guests: garden.lunch.plates.length, flowers: meal.used.flowers }
}
