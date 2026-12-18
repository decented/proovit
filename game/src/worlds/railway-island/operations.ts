import type { Relation } from '../contract'
import type { Station } from './missions'

/** Saved moves are positions in the rack (0..19) or one of these cab controls.
 * Replaying moves also restores undo, including partially filled wagons. */
export const controls = {
  upper: 20, lower: 21, each: 22, load: 23, fill: 24, trip: 25,
  ridge: 26, shore: 27, here: 28, auto: 29,
} as const
export type Connection = 'ridge' | 'shore' | 'here'
export type Points = 'upper' | 'lower'
export function linesFor(station: Station): Record<Points, Station> {
  return station === 'cliff' || station === 'harbour'
    ? { upper: 'cliff', lower: 'harbour' }
    : { upper: 'viaduct', lower: 'signal' }
}

export type Rack = {
  kind: 'rack'
  relation: 'count' | 'missing-part' | 'addition' | 'subtraction'
  fixed: number
  size: number
  marks: readonly number[]
}
export type Carriages = { kind: 'carriages'; waiting: number; seats: readonly number[] }
export type Lamps = { kind: 'lamps'; perRow: number; rows: number; lit: readonly number[] }
export type Wagon = { kind: 'wagon'; yard: number; aboard: number; capacity: number; trips: number }
export type Load = Rack | Carriages | Lamps | Wagon
export interface Train {
  station: Station
  line?: Station
  connection?: Connection
  load: Load
}

function emptyLoad(relation: Relation, v: Record<string, number>): Load {
  switch (relation) {
    case 'equal-sharing':
      return { kind: 'carriages', waiting: v.total!, seats: Array(v.groups!).fill(0) }
    case 'equal-groups':
      return { kind: 'lamps', perRow: v.perGroup!, rows: v.groups!, lit: [] }
    case 'grouping':
      return { kind: 'wagon', yard: v.total!, capacity: v.perGroup!, aboard: 0, trips: 0 }
    case 'missing-part':
      return { kind: 'rack', relation, size: v.capacity!, fixed: v.have!, marks: [] }
    case 'addition':
      return { kind: 'rack', relation, size: v.a! + v.b!, fixed: v.a!, marks: [] }
    case 'subtraction':
      return { kind: 'rack', relation, size: v.start!, fixed: 0, marks: [] }
    case 'count':
      return { kind: 'rack', relation, size: v.total!, fixed: 0, marks: [] }
  }
}

export function prepare(station: Station, relation: Relation, values: Record<string, number>): Train {
  return { station, load: emptyLoad(relation, values) }
}

/** Only the mathematical amount the player has made. The host compares it to
 * the validated solution. Unequal or unfinished shares have no common size. */
export function amount(load: Load): number | null {
  switch (load.kind) {
    case 'carriages':
      return load.waiting === 0 && load.seats.every(n => n === load.seats[0]) ? load.seats[0]! : null
    case 'lamps': return load.lit.length * load.perRow
    case 'wagon': return load.trips
    case 'rack':
      if (load.relation === 'subtraction') return load.size - load.marks.length
      return load.marks.length + (load.relation === 'addition' ? load.fixed : 0)
  }
}

function move(load: Load, action: number, onRoute: boolean): Load {
  switch (load.kind) {
    case 'rack':
      if (action < load.fixed || action >= load.size || load.marks.includes(action)) return load
      return { ...load, marks: [...load.marks, action] }
    case 'carriages': {
      if (action === controls.each) {
        if (load.waiting < load.seats.length || load.seats.includes(12)) return load
        return { ...load, seats: load.seats.map(n => n + 1), waiting: load.waiting - load.seats.length }
      }
      if (load.waiting === 0 || action >= load.seats.length || load.seats[action]! >= 12) return load
      return { ...load, seats: load.seats.map((n, i) => i === action ? n + 1 : n), waiting: load.waiting - 1 }
    }
    case 'lamps':
      if (action >= load.rows || load.lit.includes(action)) return load
      return { ...load, lit: [...load.lit, action] }
    case 'wagon': {
      if (action === controls.trip && onRoute && load.aboard === load.capacity) {
        return { ...load, aboard: 0, trips: load.trips + 1 }
      }
      if ((action !== controls.fill && action !== controls.load) || !load.yard || load.aboard >= load.capacity) return load
      const cargo = action === controls.fill ? Math.min(load.capacity - load.aboard, load.yard) : 1
      return { ...load, aboard: load.aboard + cargo, yard: load.yard - cargo }
    }
  }
}

export function operate(train: Train, action: number): Train {
  if (!Number.isSafeInteger(action) || action < 0) return train
  if (action === controls.upper || action === controls.lower) {
    const line = linesFor(train.station)[action === controls.upper ? 'upper' : 'lower']
    return train.line === line ? train : { ...train, line }
  }
  if (action >= controls.ridge && action <= controls.auto) {
    const connection = action === controls.ridge ? 'ridge' : action === controls.shore ? 'shore'
      : action === controls.here ? 'here' : undefined
    return train.connection === connection ? train : { ...train, connection }
  }
  const load = move(train.load, action, train.line === train.station)
  return load === train.load ? train : { ...train, load }
}

/** A typed or demonstrated solution runs the same train without emitting
 * any simulated player actions. */
export function complete(train: Train, values: Record<string, number>): Train {
  const load = train.load
  const routed = { ...train, line: train.station }
  switch (load.kind) {
    case 'carriages':
      return { ...routed, load: { ...load, seats: load.seats.map(() => values.perGroup!), waiting: 0 } }
    case 'wagon':
      return { ...routed, load: { ...load, trips: values.groups!, yard: 0, aboard: 0 } }
    case 'lamps':
      return { ...routed, load: { ...load, lit: Array.from({ length: load.rows }, (_, i) => i) } }
    case 'rack': {
      const length = load.relation === 'subtraction' ? values.taken! : load.size - load.fixed
      const marks = load.marks.length === length ? load.marks : Array.from({ length }, (_, i) => i + load.fixed)
      return { ...routed, load: { ...load, marks } }
    }
  }
}
