/** Mathematical identities are independent of story, renderer and vocabulary. */
import { createRng } from '@core/rng'
import type { TaskInstance } from '@core/types'
import { learning } from '@tuning/index'
import { comparison, counting, equalGroups, fractionOfQuantity, missingPart, parts, remainder, subtraction, tens } from './algebra'
import { parseFactOperands } from './authoring'
import { conceptDivision, divisionKind, matchesRequestedFact } from './deliveredFact'
import { evalNumber, substitute } from './expression'

// Compute from the role values directly. The validator independently
// evaluates the authored expression and checks it against this answer.
function model(
  solutions: Record<string, string>, unknownSlot: string, compute: (v: Record<string, number>) => number,
) {
  return { unknownSlot, solution: solutions[unknownSlot]!, compute }
}

const groupModel = equalGroups()
const place = tens()
const missingFactor = model(groupModel, 'groups', v => v.total! / v.perGroup!)
const models = {
  'equal-groups': model(groupModel, 'total', v => v.groups! * v.perGroup!),
  'equal-sharing': model(groupModel, 'perGroup', v => v.total! / v.groups!),
  grouping: missingFactor,
  'missing-factor': missingFactor,
  'missing-part': model(missingPart, 'missing', v => v.capacity! - v.have!),
  addition: model(parts(), 'total', v => v.a! + v.b!),
  subtraction: model(subtraction, 'left', v => v.start! - v.taken!),
  count: model(counting, 'total', v => v.total!),
  comparison: model(comparison, 'moreSide', v => v.leftCount! - v.rightCount!),
  remainder: model(remainder, 'remainder', v => v.total! % v.groupSize!),
  'compose-tens': model(place, 'total', v => v.tens! * 10 + v.ones!),
  'find-tens': model(place, 'tens', v => (v.total! - v.ones!) / 10),
  'find-ones': model(place, 'ones', v => v.total! - v.tens! * 10),
  'fraction-of-quantity': model(fractionOfQuantity, 'portion', v => v.quantity! / v.denominator! * v.numerator!),
}

type NumericRelation = keyof typeof models
export type ConstructId = NumericRelation | 'money'
type Division = 'sharing' | 'grouping'

export interface MathsConstruct {
  constructId: ConstructId
  equivalenceKey: string
  variables: Record<string, number>
  unknownSlot: string
  canonicalExpression: string
  canonicalAnswer: number
  divisionSemantics?: Division
}

export interface ConstructOptions {
  division?: Division
  smallGroups?: boolean
  /** The givens, or a complete previous binding. Inconsistent pins fail closed. */
  variables?: Readonly<Record<string, number>>
}

/** Expression in canonical roles, before substituting operands. */
export function solutionModel(id: NumericRelation): string {
  return models[id].solution
}

function realise(constructId: NumericRelation, givens: Record<string, number>): MathsConstruct | null {
  if (Object.values(givens).some(n => !Number.isSafeInteger(n) || n < 0)) return null
  const { unknownSlot, solution, compute } = models[constructId]
  const canonicalExpression = substitute(solution, givens)
  const canonicalAnswer = compute(givens)
  if (!Number.isSafeInteger(canonicalAnswer) || (canonicalAnswer < 0 && constructId !== 'comparison')) return null
  const variables = { ...givens, [unknownSlot]: canonicalAnswer }

  // Only products and sums commute. Asking for each share, asking for the
  // number of groups and completing a fact triangle are different demands.
  let fact = canonicalExpression.replace(/\s/g, '')
  if (constructId === 'equal-groups' || constructId === 'addition') {
    const [a, b] = constructId === 'equal-groups' ? [variables.groups!, variables.perGroup!] : [variables.a!, variables.b!]
    fact = Math.min(a, b) + (constructId === 'equal-groups' ? '*' : '+') + Math.max(a, b)
  }
  return {
    constructId, equivalenceKey: `${constructId}:${fact}`, variables, unknownSlot,
    canonicalExpression, canonicalAnswer,
    ...(constructId === 'equal-sharing' ? { divisionSemantics: 'sharing' as const } : {}),
    ...(constructId === 'grouping' ? { divisionSemantics: 'grouping' as const } : {}),
  }
}

const productAtoms = new Set([
  'mult.concept.equal-groups', 'mult.concept.repeated-addition', 'mult.concept.array',
  'mult.concept.commutativity', 'mult.concept.notation', 'strategy.skip-count', 'strategy.mult.distribute',
])

/**
 * Select numbers without a world snapshot. Exact facts never fall back to a
 * different fact. A concept can replay a previous question by pinning its
 * known roles, including both inverse division directions.
 */
export function constructForAtom(atomId: string, seed: number, options: ConstructOptions = {}): MathsConstruct | null {
  if (!Number.isSafeInteger(seed)) return null
  const pins = options.variables ?? {}
  if (Object.values(pins).some(n => !Number.isSafeInteger(n))) return null
  const rng = createRng(seed, atomId)
  const fact = parseFactOperands(atomId)
  const division = conceptDivision(atomId)
  if (division && options.division && options.division !== division) return null

  let result: MathsConstruct | null
  const multiply = productAtoms.has(atomId) || (fact && atomId.startsWith('mult.fact.'))
  const divide = division || (fact && atomId.startsWith('div.fact.'))
  if (multiply || divide || atomId === 'mult.concept.missing-factor') {
    const sharing = (division ?? options.division) === 'sharing'
    const kind = multiply ? 'equal-groups' : !divide ? 'missing-factor' : sharing ? 'equal-sharing' : 'grouping'
    const { firstStepGroupSizes, firstStepMaxTotal } = learning.tables
    const small = options.smallGroups === true
    // Select factors first, so division is always exact. The known divisor
    // counts recipients in sharing and items per group in grouping.
    const x = (kind === 'grouping' || kind === 'missing-factor' ? pins.perGroup : pins.groups)
      ?? (fact ? (multiply ? fact.a : fact.b) : small ? rng.pick(firstStepGroupSizes) : rng.int(2, 6))
    const y = (kind === 'grouping' || kind === 'missing-factor' ? pins.groups : pins.perGroup)
      ?? (pins.total !== undefined ? pins.total / x
        : fact ? (multiply ? fact.b : fact.result) : rng.int(2, small ? Math.max(2, Math.floor(firstStepMaxTotal / x)) : 6))
    if (![x, y].every(n => Number.isSafeInteger(n) && n >= 2 && n <= 12)) return null
    if (small && (x * y > firstStepMaxTotal || ![x, y].some(n => firstStepGroupSizes.includes(n)))) return null
    result = realise(kind, multiply ? { groups: x, perGroup: y }
      : sharing && divide ? { total: x * y, groups: x } : { total: x * y, perGroup: x })
  } else if ((fact && atomId.startsWith('bonds.')) || atomId === 'bonds.partwhole' ||
      atomId === 'counting.compose.within10' || atomId === 'strategy.bonds.derive-tens') {
    const capacity = pins.capacity ?? fact?.result ?? (atomId === 'strategy.bonds.derive-tens' ? 100 : 10)
    if (capacity < 1 || capacity > (atomId === 'counting.compose.within10' ? 10 : 100)) return null
    const tens = atomId === 'strategy.bonds.derive-tens'
    const have = pins.have ?? (pins.missing !== undefined ? capacity - pins.missing
      : fact?.a ?? (tens ? 10 * rng.int(1, 9) : rng.int(0, capacity - 1)))
    if (tens && (capacity !== 100 || have % 10 !== 0)) return null
    result = realise('missing-part', { capacity, have })
  } else if (fact && atomId.startsWith('add.fact.')) {
    if (fact.result > 100) return null
    result = realise('addition', { a: pins.a ?? fact.a, b: pins.b ?? fact.b })
  } else if (fact && atomId.startsWith('sub.fact.')) {
    if (fact.a > 100) return null
    result = realise('subtraction', { start: fact.a, taken: fact.b })
  } else if (atomId === 'place.tens.compose' || atomId === 'place.value.teens' || atomId === 'place.value.2digit') {
    const tens = pins.tens ?? (atomId === 'place.value.teens' ? 1 : rng.int(1, 9))
    const ones = pins.ones ?? rng.int(0, 9)
    if (tens < 1 || tens > 9 || ones < 0 || ones > 9 || (atomId === 'place.value.teens' && tens !== 1)) return null
    result = realise('compose-tens', { tens, ones })
  } else if (atomId === 'place.tens.decompose' || atomId === 'place.partition.2digit') {
    const total = pins.total ?? rng.int(10, 99)
    if (total < 10 || total > 99) return null
    result = atomId === 'place.tens.decompose'
      ? realise('find-tens', { total, ones: total % 10 })
      : realise('find-ones', { total, tens: Math.floor(total / 10) })
  } else if (/^counting\.(?:subitise\.to5|cardinality\.to(?:5|10)|numeral\.to10)$/.test(atomId)) {
    const max = atomId.endsWith('to5') ? 5 : 10
    const total = pins.total ?? rng.int(1, max)
    if (total < 1 || total > max) return null
    result = realise('count', { total })
  } else if (atomId === 'counting.compare.to10') {
    const leftCount = pins.leftCount ?? rng.int(1, 10)
    const rightCount = pins.rightCount ?? (leftCount + rng.int(0, 8)) % 10 + 1
    if (leftCount === rightCount || Math.min(leftCount, rightCount) < 1 || Math.max(leftCount, rightCount) > 10) return null
    result = realise('comparison', { leftCount, rightCount })
  } else if (atomId === 'div.concept.remainder') {
    const groupSize = pins.groupSize ?? rng.int(2, 6)
    if (groupSize < 2 || groupSize > 12) return null
    const total = pins.total ?? groupSize * rng.int(2, 5) + rng.int(1, groupSize - 1)
    if (total < groupSize || total > 144) return null
    result = realise('remainder', { total, groupSize })
  } else if (/^fractions\.of\.(half|quarter|three-quarters)$/.test(atomId)) {
    const denominator = atomId.endsWith('.half') ? 2 : 4
    const numerator = atomId.endsWith('.three-quarters') ? 3 : 1
    const quantity = pins.quantity ?? denominator * rng.int(2, 5)
    if (quantity <= 0 || quantity % denominator !== 0) return null
    result = realise('fraction-of-quantity', { quantity, denominator, numerator })
  } else {
    return null
  }
  if (!result || !matchesRequestedFact(result, atomId)) return null
  return Object.entries(pins).every(([name, value]) => result.variables[name] === value) ? result : null
}

type Question = Pick<TaskInstance, 'canonicalExpression' | 'canonicalAnswer' | 'unknownSlot'> &
  Partial<Pick<TaskInstance, 'divisionSemantics' | 'variables' | 'answerLabel' | 'equivalenceKey'>> & { intent?: { atomId: string } }

/**
 * Recover the actual question, including from pre-platform records. Never
 * infer that a selected fact was delivered from the requested atom alone.
 */
export function constructForTask(task: Question, currencyCode?: string): MathsConstruct | null {
  const { canonicalAnswer: answer, unknownSlot, variables = {} } = task
  const expression = task.canonicalExpression.replace(/\s/g, '')
  if (!Number.isSafeInteger(answer)) return null
  if (currencyCode || task.answerLabel || task.intent?.atomId.startsWith('money.')) {
    try {
      if (evalNumber(task.canonicalExpression) !== answer) return null
    } catch {
      return null
    }
    const unit = currencyCode ?? /^money:([A-Za-z]+):/.exec(task.equivalenceKey ?? '')?.[1]
    // Currency units are part of the question. An old record without a
    // currency cannot be evidence for an amount in a known currency.
    return {
      constructId: 'money', equivalenceKey: `money:${unit ?? 'unknown'}:${unknownSlot}:${expression}`,
      variables: { ...variables }, unknownSlot, canonicalExpression: task.canonicalExpression,
      canonicalAnswer: answer,
    }
  }
  const checked = (id: NumericRelation, givens: Record<string, number>) => {
    const value = realise(id, givens)
    return value?.canonicalAnswer === answer ? value : null
  }
  if (/^\d+$/.test(expression)) return checked('count', { total: Number(expression) })
  const binary = /^(\d+)([+*/%\-])(\d+)$/.exec(expression)
  if (binary) {
    const a = Number(binary[1]), b = Number(binary[3])
    switch (binary[2]) {
      case '*': {
        // The order of terms in a repeated-addition caption can be the
        // reverse of the count × rate roles used by the scene.
        const reversed = variables.groupCount !== undefined || variables.jumps !== undefined || variables.days !== undefined
        return checked('equal-groups', reversed ? { groups: b, perGroup: a } : { groups: a, perGroup: b })
      }
      case '/': {
        if (b === 0 || a % b !== 0) return null
        const semantics = task.intent?.atomId === 'mult.concept.missing-factor' ? null : divisionKind(task)
        return semantics === 'sharing'
          ? checked('equal-sharing', { total: a, groups: b })
          : checked(semantics === 'grouping' ? 'grouping' : 'missing-factor', { total: a, perGroup: b })
      }
      case '%': return b > 0 ? checked('remainder', { total: a, groupSize: b }) : null
      case '+': return checked('addition', { a, b })
      case '-':
        if (unknownSlot === 'moreSide') return checked('comparison', { leftCount: a, rightCount: b })
        if (unknownSlot === 'needed' || (unknownSlot === 'missing' && variables.start === undefined && !task.intent?.atomId.startsWith('sub.'))) {
          return checked('missing-part', { capacity: a, have: b })
        }
        return checked('subtraction', { start: a, taken: b })
    }
  }
  const portion = /^\((\d+)\/(\d+)\)\*(\d+)$/.exec(expression)
  if (portion && Number(portion[2]) > 0 && Number(portion[1]) % Number(portion[2]) === 0) {
    return checked('fraction-of-quantity', {
      quantity: Number(portion[1]), denominator: Number(portion[2]), numerator: Number(portion[3]),
    })
  }
  const compose = /^(\d+)\*10\+(\d+)$/.exec(expression)
  if (compose) return checked('compose-tens', { tens: Number(compose[1]), ones: Number(compose[2]) })
  const findTens = /^\((\d+)-(\d+)\)\/10$/.exec(expression)
  if (findTens) return checked('find-tens', { total: Number(findTens[1]), ones: Number(findTens[2]) })
  const findOnes = /^(\d+)-(\d+)\*10$/.exec(expression)
  if (findOnes) return checked('find-ones', { total: Number(findOnes[1]), tens: Number(findOnes[2]) })
  return null
}
