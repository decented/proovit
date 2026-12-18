/**
 * Solution models in terms of mathematical roles. A binding can rename each
 * role and choose which unknowns it can actually pose. Slot order matters:
 * it is part of seeded selection and the first slot is the curated fallback.
 */
export function equalGroups(groups = 'groups', perGroup = 'perGroup', total = 'total') {
  return {
    [total]: `${groups} * ${perGroup}`,
    [groups]: `${total} / ${perGroup}`,
    [perGroup]: `${total} / ${groups}`,
  }
}

/** Older captions often state the rate before the count ("two each, five
 * jumps"). Keep the exact expression order while retaining its inverse roles. */
export function rate(perGroup: string, groups: string, total = 'total') {
  return { ...equalGroups(groups, perGroup, total), [total]: `${perGroup} * ${groups}` }
}

export function parts(a = 'a', b = 'b', total = 'total') {
  return {
    [total]: `${a} + ${b}`,
    [a]: `${total} - ${b}`,
    [b]: `${total} - ${a}`,
  }
}

export function tens(tens = 'tens', ones = 'ones', total = 'total') {
  return {
    [tens]: `(${total} - ${ones}) / 10`,
    [ones]: `${total} - ${tens} * 10`,
    [total]: `${tens} * 10 + ${ones}`,
  }
}

/** Several piles of a single denomination each, in minor units. */
export function groupedTotal(...piles: readonly [count: string, price: string][]) {
  return { total: piles.map(([n, price]) => `${n} * ${price}`).join(' + ') }
}

export const counting = { total: 'total' }
export const missingPart = parts('have', 'missing', 'capacity')
export const subtraction = parts('taken', 'left', 'start')
export const comparison = parts('rightCount', 'moreSide', 'leftCount')
export const remainder = { remainder: 'total % groupSize' }
export const fractionOfQuantity = { portion: '(quantity / denominator) * numerator' }

export function ask(model: Readonly<Record<string, string>>, ...unknownSlots: string[]) {
  const solution: Record<string, string> = {}
  for (const slot of unknownSlots) {
    const expression = model[slot]
    if (!expression) throw new Error(`No solution for ${slot}`)
    solution[slot] = expression
  }
  return { unknownSlots, solution }
}
