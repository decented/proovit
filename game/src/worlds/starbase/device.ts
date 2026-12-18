import type { BenchContext } from '../contract'

/** Local work only. No scoring here: a station describes what the player
 * actually made. The shared host judges that quantity against the task. */
interface Rack {
  kind: 'rack'
  operation: 'count' | 'missing-part' | 'addition' | 'subtraction'
  capacity: number
  start: number
  slots: number[]
  taken?: number
}
interface ArraySwitches {
  kind: 'banks'
  panels: number[]
  active: boolean[]
}
interface AirSupply {
  kind: 'domes'
  reserve: number
  bottles: number[]
}
interface Cargo {
  kind: 'cargo'
  depot: number
  capacity: number
  aboard: number
  trips: number
}
export type Device = Rack | ArraySwitches | AirSupply | Cargo

export function createDevice({ relation, mission, values }: Pick<BenchContext, 'relation' | 'mission' | 'values'>): Device {
  const { groups, perGroup, total, have, capacity, a, b, start, taken } = values
  switch (relation) {
    case 'equal-sharing':
      return { kind: 'domes', reserve: total!, bottles: Array(groups!).fill(0) }
    case 'grouping':
      return { kind: 'cargo', depot: total!, capacity: perGroup!, aboard: 0, trips: 0 }
    case 'equal-groups':
      return { kind: 'banks', panels: Array(groups!).fill(perGroup!), active: Array(groups!).fill(false) }
    case 'addition':
      if (mission.id === 'array') return { kind: 'banks', panels: [a!, b!], active: [false, false] }
      return { kind: 'rack', operation: relation, capacity: a! + b!, start: a!, slots: [] }
    case 'subtraction':
      return { kind: 'rack', operation: relation, capacity: start!, start: start!, slots: [], taken }
    case 'missing-part':
      return { kind: 'rack', operation: relation, capacity: capacity!, start: have!, slots: [] }
    case 'count':
      return { kind: 'rack', operation: relation, capacity: total!, start: 0, slots: [] }
  }
}

/** Position matters: counting the same rock twice should still count it once. */
export function available(state: Rack, slot: number): boolean {
  return slot >= (state.operation === 'subtraction' ? 0 : state.start)
    && slot < state.capacity && !state.slots.includes(slot)
}

export function nextSlot(state: Rack): number {
  for (let i = 0; i < state.capacity; i++) if (available(state, i)) return i
  return -1
}

/** Each entry in a checkpoint is one physical move. A valve or switch
 * uses its zero-based position. A complete round distributes one bottle
 * to every dome. Loading and driving are separate reversible actions. */
export const control = { one: 0, fill: 1, drive: 2, round: 12 } as const

export function move(state: Device, action: number): Device {
  if (!Number.isSafeInteger(action)) return state
  switch (state.kind) {
    case 'rack':
      return available(state, action) ? { ...state, slots: [...state.slots, action] } : state
    case 'banks':
      if (state.active[action] !== false) return state
      return { ...state, active: state.active.map((on, i) => on || i === action) }
    case 'domes': {
      const all = action === control.round
      const amount = all ? state.bottles.length : 1
      if (state.reserve < amount || (!all && state.bottles[action] === undefined)) return state
      return {
        ...state, reserve: state.reserve - amount,
        bottles: state.bottles.map((n, i) => all || i === action ? n + 1 : n),
      }
    }
    case 'cargo': {
      if (action === control.drive) {
        if (state.aboard !== state.capacity || state.capacity === 0) return state
        return { ...state, aboard: 0, trips: state.trips + 1 }
      }
      if (action !== control.one && action !== control.fill) return state
      const amount = Math.min(state.depot, state.capacity - state.aboard, action === control.fill ? state.capacity : 1)
      return amount > 0 ? { ...state, depot: state.depot - amount, aboard: state.aboard + amount } : state
    }
  }
}

export function measured(state: Device): number | null {
  switch (state.kind) {
    case 'rack':
      if (state.operation === 'subtraction') return state.start - state.slots.length
      if (state.operation === 'addition') return state.start + state.slots.length
      return state.slots.length
    case 'banks':
      return state.panels.reduce((n, size, i) => n + (state.active[i] ? size : 0), 0)
    case 'cargo':
      return state.trips
    case 'domes':
      // Unequal shares have no single amount per dome.
      return state.bottles.every(n => n === state.bottles[0]) ? state.bottles[0]! : null
  }
}

/** Move to the physical result after either a typed or hands-on success.
 * No synthetic actions are recorded for this display-only step. */
export function finish(state: Device): Device {
  switch (state.kind) {
    case 'rack': {
      const count = state.taken ?? state.capacity - state.start
      const slots = state.slots.slice(0, count)
      for (let i = 0; slots.length < count && i < state.capacity; i++) {
        if (available(state, i)) slots.push(i)
      }
      return { ...state, slots }
    }
    case 'banks':
      return { ...state, active: state.active.map(() => true) }
    case 'domes': {
      const total = state.bottles.reduce((n, value) => n + value, state.reserve)
      return { ...state, reserve: 0, bottles: state.bottles.map(() => total / state.bottles.length) }
    }
    case 'cargo':
      return { ...state, depot: 0, aboard: 0, trips: state.trips + (state.depot + state.aboard) / state.capacity }
  }
}
