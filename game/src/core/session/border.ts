/** A side project. The three pots share a six-litre rain barrel.
 * Unfinished work stays in the border as the main bed changes. */
export const potSizes = [1, 2, 3] as const;
export const barrelCapacity = potSizes.reduce((sum, n) => sum + n, 0);
export type Border = {
  source?: 'bedding' | 'leaves';
  caught: boolean;
  litres: [number, number, number];
  cut: boolean;
};

export function emptyBorder(): Border {
  return { caught: false, litres: [0, 0, 0], cut: false };
}

export function inBarrel(b: Border) {
  return (b.caught ? barrelCapacity : 0) - b.litres.reduce((sum, n) => sum + n, 0);
}

export function flowering(b: Border) {
  return b.caught && inBarrel(b) === 0;
}

export function validBorder(v: unknown): v is Border {
  if (!v || typeof v !== 'object') return false;
  const b = v as Border;
  return (b.source === undefined || b.source === 'bedding' || b.source === 'leaves') &&
    typeof b.caught === 'boolean' && typeof b.cut === 'boolean' &&
    Array.isArray(b.litres) && b.litres.length === 3 &&
    potSizes.every((cap, i) => {
      const n = b.litres[i]!;
      return Number.isInteger(n) && n >= 0 && n <= cap && (!n || (b.source !== undefined && b.caught));
    }) && (!b.cut || flowering(b));
}

export type BorderAction = 'exchange' | 'rain' | 'reset' | 'cut' | 'keep' |
  { pot: number; amount: number };

/** All actions are reversible until the main bed is watered, except the
 * compost exchange and catching the shower. Neither can happen twice. */
export function tendBorder(b: Border, action: BorderAction, bedding: number): Border {
  switch (action) {
    case 'exchange': return b.source ? b : { ...b, source: bedding > 0 ? 'bedding' : 'leaves' };
    case 'reset': return b.cut ? b : { ...b, litres: [0, 0, 0] };
    case 'rain': return b.caught ? b : { ...b, caught: true };
    case 'cut': return flowering(b) ? { ...b, cut: true } : b;
    case 'keep': return b.cut ? { ...b, cut: false } : b;
    default: {
      const { pot, amount } = action;
      const cap = potSizes[pot];
      if (!b.source || !b.caught || !cap || b.cut || !Number.isInteger(amount) || amount < 0 || amount > cap) return b;
      const litres: Border['litres'] = [...b.litres];
      litres[pot] = amount;
      return { ...b, litres };
    }
  }
}
