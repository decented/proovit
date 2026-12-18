import type { Relation } from '../contract'
import type { Room } from './missions'

/** Physical actions, not points or answers, are checkpointed. The compact
 * codes are local to a station and replayed against its original quantities. */
export const checkIn = { quiet: -1, bouncy: -2 } as const
export const cook = { flip: 0, batch: 1, serve: 2 } as const
/** Positive moves pick a table by its one-based place number. */
export const seating = { open: -1, round: -2, reset: -3 } as const

type Service =
  | { kind: 'beds'; wing: 'quiet' | 'bouncy' | null; before: number; beds: number; marked: number[] }
  | { kind: 'pan'; tables: number; tray: number; pan: number; served: number }
  | { kind: 'rail'; size: number; moved: number; send: number | null }
  | { kind: 'tie'; balloons: number; marked: number[] }
  | { kind: 'pump'; tables: number; perTable: number; target: number }
  | { kind: 'arrange'; tables: readonly number[]; perTable: number; bag: number }

export function order(id: Room, relation: Relation, v: Record<string, number>): Service {
  switch (id) {
    case 'reception':
      return { kind: 'beds', wing: null, before: v.have ?? 0, beds: v.capacity ?? v.total!, marked: [] }
    case 'breakfast':
      return { kind: 'pan', tray: v.total!, tables: v.groups ?? 0, pan: 0, served: 0 }
    case 'laundry':
      return { kind: 'rail', size: relation === 'addition' ? v.a! + v.b! : v.start ?? v.total!, moved: 0, send: v.taken ?? null }
    case 'ballroom':
      if (relation === 'count') return { kind: 'tie', balloons: v.total!, marked: [] }
      if (relation === 'grouping') return { kind: 'arrange', tables: [], perTable: v.perGroup!, bag: v.total! }
      return { kind: 'pump', tables: v.groups!, perTable: 0, target: v.perGroup! }
  }
}

/** An unavailable action is a no-op, including malformed saved input. */
export function perform(s: Service, n: number): Service {
  if (!Number.isSafeInteger(n)) return s
  switch (s.kind) {
    case 'beds':
      if (!s.wing) {
        if (n !== checkIn.quiet && n !== checkIn.bouncy) return s
        return { ...s, wing: n === checkIn.quiet ? 'quiet' : 'bouncy' }
      }
      if (n < s.before || n >= s.beds || s.marked.includes(n)) return s
      return { ...s, marked: [...s.marked, n] }
    case 'pan': {
      if (n === cook.serve) {
        if (!s.tables || s.pan !== s.tables) return s
        return { ...s, pan: 0, served: s.served + 1 }
      }
      if (!s.tray || (s.tables && s.pan >= s.tables)) return s
      if (n !== cook.flip && (n !== cook.batch || !s.tables)) return s
      const batch = n === cook.flip ? 1 : Math.min(s.tray, s.tables - s.pan)
      return { ...s, pan: s.pan + batch, tray: s.tray - batch }
    }
    case 'rail':
      return n >= 0 && n <= s.size && n !== s.moved ? { ...s, moved: n } : s
    case 'tie':
      return n >= 0 && n < s.balloons && !s.marked.includes(n) ? { ...s, marked: [...s.marked, n] } : s
    case 'pump':
      return n === 0 && s.perTable < s.target ? { ...s, perTable: s.perTable + 1 } : s
    case 'arrange': {
      const { tables, perTable, bag } = s
      if (n === seating.reset) return tables.length ? { ...s, tables: [], bag: totalBalloons(s) } : s
      if (n === seating.open) return bag && tables.length < 12 ? { ...s, tables: [...tables, 0] } : s
      // Saved before the child could lay out and decorate tables separately.
      if (n === 0) return tables.length < 12 && bag >= perTable && tables.every(k => k === perTable)
        ? { ...s, tables: [...tables, perTable], bag: bag - perTable } : s
      const place = (amount: number, i: number) =>
        amount < perTable && (n === seating.round || i + 1 === n)
      const needed = tables.filter(place).length
      if (!needed || bag < needed) return s
      return { ...s, bag: bag - needed, tables: tables.map((k, i) => k + Number(place(k, i))) }
    }
  }
}

export function measured(s: Service) {
  switch (s.kind) {
    case 'beds':
    case 'tie': return s.marked.length
    case 'pan': return s.tables ? s.served : s.pan
    case 'rail': return s.send === null ? s.moved : s.size - s.moved
    case 'pump': return s.tables * s.perTable
    case 'arrange': return s.tables.every(k => k === s.perTable) ? s.tables.length : null
  }
}

function totalBalloons(s: Extract<Service, { kind: 'arrange' }>) {
  return s.tables.reduce((sum, n) => sum + n, s.bag)
}

/** Number entry and worked examples resolve the same service in the room
 * the player chose. No unplayed touch is appended to their response. */
export function finish(s: Service): Service {
  switch (s.kind) {
    case 'beds':
      return { ...s, wing: s.wing ?? 'quiet', marked: Array.from({ length: s.beds - s.before }, (_, i) => i + s.before) }
    case 'pan': {
      const left = s.tray + s.pan
      return { ...s, tray: 0, pan: s.tables ? 0 : left, served: s.tables ? s.served + left / s.tables : 0 }
    }
    case 'rail': return { ...s, moved: s.send ?? s.size }
    case 'tie': return { ...s, marked: Array.from({ length: s.balloons }, (_, i) => i) }
    case 'pump': return { ...s, perTable: s.target }
    case 'arrange': return { ...s, tables: Array<number>(totalBalloons(s) / s.perTable).fill(s.perTable), bag: 0 }
  }
}
