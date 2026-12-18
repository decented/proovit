import type { Adventure, BenchContext } from '../contract'
import type { Fossil } from './fossils'

// These indices are persisted as bits in a keeper's field guide. Append new
// specimens at the end to preserve older notes.
export const evidence = [
  ['tooth', 0], ['print', 1], ['trackway', 1], ['leaf', 0], ['burrow', 1], ['rib', 0],
] as const
export const evidenceKind = ['body', 'trace'] as const
export type Classification = { kind: 'lab'; size: number; sorted: number; offset: number }
export type Survey = { kind: 'survey'; origin: number; start: number; end: number; length: number }

export function identified(mask: number | undefined) {
  return mask && Number.isSafeInteger(mask) && mask > 0 && mask < 2 ** evidence.length ? mask : 0
}

/** An unfinished find goes to the front of the pile. The starting offset
 * comes from the last completed visit, so undo and reload keep the order. */
export function labIndex(work: Classification, index: number) {
  return ((work.offset + index - work.sorted) % evidence.length + evidence.length) % evidence.length
}

export function survey(span: number, shaded: number, visit = 0): Survey {
  const origin = 1 + (span + visit) % 3
  const end = origin + span
  return { kind: 'survey', origin, start: origin + shaded, end, length: Math.max(8, end + 1 + visit % 2) }
}

// Both jaws stay within 25 tiles, including the margins. One position
// pair is a reversible move, even after a long pointer sweep.
export const position = (left: number, right: number) => left * 32 + right
export function jaws(work: Survey, steps: readonly number[]) {
  const pair = steps.at(-1) ?? position(0, work.length)
  return { left: Math.floor(pair / 32), right: pair % 32 }
}

/** The geometry for a task comes from the givens. In particular, the number
 * of trays is visible in sharing, and built up by the player in grouping. */
export type Fieldwork =
  | Classification
  | Survey
  | { kind: 'dig'; size: number; clean: number; pack?: number }
  | { kind: 'trail'; start: number; end: number; length: number; more: boolean }
  | { kind: 'skeleton'; sets: number; bones: number; unknownSets: boolean }
  | { kind: 'sort'; size: number }
  | { kind: 'display'; trays: number; casts: number; sharing: boolean }

type Input = Pick<BenchContext, 'mission' | 'relation' | 'values'> & Partial<Pick<BenchContext, 'progress'>>

export function plan({ mission, relation, values: v, progress }: Input): Fieldwork {
  switch (mission.id) {
    case 'lab': {
      const found = identified(progress?.network?.identified)
      const next = evidence.findIndex((_, i) => !(found & (1 << i)))
      const offset = next >= 0 ? next : (progress?.visits.lab ?? 0) % evidence.length
      return { kind: 'lab', size: relation === 'count' ? v.total! : v.a! + v.b!, sorted: v.a ?? 0, offset }
    }
    case 'survey':
      return survey(v.capacity ?? v.total!, v.have ?? 0, progress?.visits.survey)
    case 'dig':
      if (relation === 'subtraction') return { kind: 'dig', size: v.start!, clean: 0, pack: v.taken! }
      return { kind: 'dig', size: relation === 'count' ? v.total! : v.a! + v.b!, clean: v.a ?? 0 }
    case 'trail': {
      const more = relation === 'missing-part'
      const end = more ? v.capacity! : relation === 'count' ? v.total! : v.a! + v.b!
      return { kind: 'trail', start: v.have ?? v.a ?? 0, end, length: end <= 10 ? 10 : 20, more }
    }
    case 'skeleton': {
      const unknownSets = relation === 'grouping'
      const sets = unknownSets ? v.total! / v.perGroup! : v.groups ?? v.total!
      return { kind: 'skeleton', sets, bones: v.perGroup ?? 1, unknownSets }
    }
    default:
      if (relation === 'count') return { kind: 'sort', size: v.total! }
      if (relation === 'grouping') return { kind: 'display', trays: v.total! / v.perGroup!, casts: v.perGroup!, sharing: false }
      return { kind: 'display', trays: v.groups!, casts: v.total! / v.groups!, sharing: true }
  }
}

export const boneShapes = ['neck', 'rib', 'cast'] as const
export const castShapes = ['cast', 'print'] as const
const pit = ['tooth', 'rib', 'bone', 'neck', 'skin'] as const
export const digShape = (index: number): Fossil => pit[index % pit.length]!

/** A deterministic sequence keeps the shape being matched stable on reload. */
export function shapeAt(work: Extract<Fieldwork, { kind: 'skeleton' | 'sort' }>, index: number) {
  const sequence = work.kind === 'sort' ? [0, 1, 1, 0, 1, 0, 0] : [1, 2, 0, 2, 1, 0]
  return sequence[index % sequence.length]!
}

export function accepts(work: Fieldwork, steps: readonly number[], choice: number): boolean {
  if (!Number.isSafeInteger(choice)) return false
  switch (work.kind) {
    case 'lab': {
      const index = work.sorted + steps.length
      return index < work.size && evidence[labIndex(work, index)]![1] === choice
    }
    case 'survey': {
      const prev = jaws(work, steps)
      const { left, right } = jaws(work, [choice])
      return left >= 0 && right >= left && right <= work.length &&
        (left !== prev.left) !== (right !== prev.right)
    }
    case 'dig':
      return choice >= work.clean && choice < work.size && !steps.includes(choice)
    case 'trail':
      return choice >= work.start && choice <= work.length && choice !== (steps.at(-1) ?? work.start)
    case 'skeleton':
    case 'sort':
      return steps.length < (work.kind === 'sort' ? work.size : work.sets) && choice === shapeAt(work, steps.length)
    case 'display':
      return choice === 0 && steps.length < (work.sharing ? work.casts : work.trays)
  }
}

export function read(work: Fieldwork, steps: readonly number[]): number {
  switch (work.kind) {
    case 'lab': return work.sorted + steps.length
    case 'survey': {
      const { left, right } = jaws(work, steps)
      return right - left
    }
    case 'dig': return work.pack !== undefined ? work.size - steps.length : work.clean + steps.length
    case 'trail': return (steps.at(-1) ?? work.start) - (work.more ? work.start : 0)
    case 'skeleton': return work.unknownSets ? steps.length : steps.length * work.bones
    case 'sort':
    case 'display': return steps.length
  }
}

/** Show the end result of a direct entry without submitting artificial moves. */
export function complete(work: Fieldwork, steps: readonly number[]): number[] {
  switch (work.kind) {
    case 'lab': return Array.from({ length: work.size - work.sorted }, (_, i) => evidence[labIndex(work, i + work.sorted)]![1])
    case 'survey': return [position(work.start, work.length), position(work.start, work.end)]
    case 'dig': {
      const goal = work.pack ?? work.size - work.clean
      const placed = steps.slice(0, goal)
      for (let i = work.clean; i < work.size && placed.length < goal; i++) {
        if (!placed.includes(i)) placed.push(i)
      }
      return placed
    }
    case 'trail': return [work.end]
    case 'skeleton':
    case 'sort': return Array.from({ length: work.kind === 'sort' ? work.size : work.sets }, (_, i) => shapeAt(work, i))
    case 'display': return Array(work.sharing ? work.casts : work.trays).fill(0)
  }
}

/** Only completed, self-placed observations become field notes. A typed
 * answer, worked reveal or half-moved ruler cannot create a guide entry. */
export const recordObservation: NonNullable<Adventure['advance']> = ctx => {
  const old = ctx.progress.network ?? {}
  if (!ctx.physical || !ctx.saved?.length) return old
  const work = plan(ctx)
  if (work.kind !== 'survey' && work.kind !== 'lab') return old
  const checked: number[] = []
  for (const move of ctx.saved) {
    if (!accepts(work, checked, move)) return old
    checked.push(move)
  }
  if (work.kind === 'lab') {
    if (read(work, checked) !== work.size) return old
    let mask = identified(old.identified)
    for (let i = work.sorted; i < work.size; i++) mask |= 1 << labIndex(work, i)
    return { ...old, identified: mask }
  }
  const { left, right } = jaws(work, checked)
  if (left !== work.start || right !== work.end) return old
  return { ...old, span: work.end - work.origin, shaded: work.start - work.origin }
}
