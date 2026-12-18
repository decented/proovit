import type { Relation } from '../contract'
import type { Place } from './missions'

/** A checkpoint is a list of choices, in order. For a marked collection,
 * each choice is a position. Pouring, sharing and binding use source indices.
 * Only the givens define which moves are possible and what to measure. */
export interface Spell {
  moves: readonly number[]
  measure: (actions: readonly number[]) => number
  solution: readonly number[]
  ring?: { petals: number; flowers: number }
}

export const thread = { one: 1, three: 3, seal: -1 } as const

/** A seal closes one complete ring. Unfinished petals stay on the loom. */
export function onRing(actions: readonly number[]) {
  let count = 0
  for (let i = actions.length - 1; i >= 0 && actions[i] !== thread.seal; i--) count += actions[i]!
  return count
}

function fullRing(petals: number) {
  return [...Array<number>(Math.floor(petals / 3)).fill(thread.three),
    ...Array<number>(petals % 3).fill(thread.one), thread.seal]
}

export function range(n: number): number[] {
  return Array.from({ length: n }, (_, i) => i)
}

export function spell(place: Place, relation: Relation, v: Record<string, number>): Spell {
  const units = (n: number, from = 0) => Array<number>(n).fill(from)
  const count = (actions: readonly number[]) => actions.length
  switch (relation) {
    case 'count': {
      const moves = place === 'alchemy' ? units(v.total!) : range(v.total!)
      return { moves, solution: moves, measure: count }
    }
    case 'missing-part': {
      const moves = range(v.capacity!).slice(v.have!)
      return { moves, solution: moves, measure: count }
    }
    case 'addition': {
      const moves = [...units(v.a!), ...units(v.b!, 1)]
      return { moves, solution: moves, measure: count }
    }
    case 'subtraction':
      return { moves: units(v.start!), solution: units(v.taken!), measure: actions => v.start! - count(actions) }
    case 'equal-sharing': {
      const moves = units(v.total! / v.groups!)
      return { moves, solution: moves, measure: count }
    }
    case 'equal-groups': {
      const moves = range(v.groups!)
      return { moves, solution: moves, measure: actions => v.perGroup! * count(actions) }
    }
    case 'grouping': {
      const petals = v.perGroup!, flowers = v.total! / petals
      return {
        ring: { petals, flowers }, moves: Object.values(thread),
        solution: range(flowers).flatMap(() => fullRing(petals)),
        measure: actions => actions.filter(move => move === thread.seal).length,
      }
    }
  }
}

export function restore(rule: Spell, history: readonly number[] = []) {
  const actions: number[] = []
  if (rule.ring) {
    const { petals, flowers } = rule.ring
    let open = 0, finished = 0
    const allowed = (n: number) => n === thread.seal ? open === petals
      : (n === thread.one || n === thread.three) && open + n <= petals
    for (const n of history) {
      if (finished === flowers) break
      if (n === 0 && open === 0) {
        // A zero in an earlier checkpoint meant one complete flower.
        actions.push(...fullRing(petals))
        finished++
      } else if (allowed(n)) {
        actions.push(n)
        if (n === thread.seal) { open = 0; finished++ }
        else open += n
      }
    }
    return { actions, left: finished === flowers ? [] : rule.moves.filter(allowed) }
  }
  const left = [...rule.moves]
  for (const n of history) {
    const index = left.indexOf(n)
    if (index < 0) continue
    left.splice(index, 1)
    actions.push(n)
  }
  return { actions, left }
}
