import type { Adventure, AdventureProgress, BenchContext } from '../contract'
import { stations, type Station } from './missions'
import { operate, prepare, type Connection } from './operations'

/** Opposite corners send each other post, passengers, steel and lamps.
 * Either neighbouring station can transfer the order. This is a service
 * the player can follow alongside the four local jobs, never a menu gate. */
export const destination: Record<Station, Station> = {
  harbour: 'viaduct', viaduct: 'harbour', signal: 'cliff', cliff: 'signal',
}
export const links: readonly (readonly [Station, Station])[] = [
  ['cliff', 'viaduct'], ['viaduct', 'signal'], ['signal', 'harbour'], ['harbour', 'cliff'],
]
export const capacity: Record<Station, number> = { cliff: 6, harbour: 4, viaduct: 6, signal: 4 }

export function exchanges(from: Station): Record<'ridge' | 'shore', Station> {
  return from === 'cliff' || from === 'signal'
    ? { ridge: 'viaduct', shore: 'harbour' }
    : { ridge: 'cliff', shore: 'signal' }
}

export type Order = {
  from: Station
  via: Station
  quantity: number
  /** First collected, then at the exchange, then delivered. */
  stage: 0 | 1 | 2
}

export type Network = {
  order?: Order
  /** Four coastal links and four permanent landmarks. */
  rails: number
  landmarks: number
}

export const stationBit = (station: Station) => 1 << stations.indexOf(station)

export function linkBit(a: Station, b: Station) {
  const index = links.findIndex(([x, y]) => x === a && y === b || x === b && y === a)
  return index < 0 ? 0 : 1 << index
}

export const stops = (order: Order) => [order.from, order.via, destination[order.from]] as const
export const nextStop = (order: Order) => stops(order)[order.stage + 1]

/** A final partly filled train counts as a whole departure. */
export function timetable(quantity: number, via: Station) {
  const places = capacity[via]
  const trains = Math.ceil(quantity / places)
  const spare = trains * places - quantity
  return { places, trains, spare, final: places - spare }
}

function bestFit(from: Station, quantity: number): Station {
  const { ridge, shore } = exchanges(from)
  const high = timetable(quantity, ridge)
  const low = timetable(quantity, shore)
  return high.spare < low.spare || (high.spare === low.spare && high.trains < low.trains) ? ridge : shore
}

export function networkOf(progress: Pick<AdventureProgress, 'network'>): Network {
  const data = progress.network
  const mask = (n = 0) => Number.isInteger(n) && n >= 0 && n < 16 ? n : 0
  if (data?.version !== 1) return { rails: 0, landmarks: 0 }
  const base = { rails: mask(data.rails), landmarks: mask(data.landmarks) }
  const from = stations[data.origin ?? -1]
  const via = stations[data.via ?? -1]
  const { quantity, stage } = data
  if (!from || !via || !Object.values(exchanges(from)).includes(via) ||
    !quantity || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 144 ||
    (stage !== 0 && stage !== 1 && stage !== 2)) return base
  return { ...base, order: { from, via, quantity, stage } }
}

type Job = Pick<BenchContext, 'mission' | 'relation' | 'values'>

/** Use the real load. The answer can be a missing part, trips, or people
 * in one carriage. The onward freight is the whole train or the people
 * still on the platform. An empty platform creates no imaginary passengers. */
function consignment({ relation, values: v }: Job): number {
  if (relation === 'missing-part') return v.capacity!
  if (relation === 'addition') return v.a! + v.b!
  if (relation === 'subtraction') return v.start! - v.taken!
  return v.total!
}

export type Duty = 'collect' | 'transfer' | 'deliver' | 'alternate' | 'local'

export function duty(order: Order | undefined, station: Station): Duty {
  if (!order || order.stage === 2) return 'collect'
  if (station === nextStop(order)) return order.stage === 0 ? 'transfer' : 'deliver'
  if (order.stage === 0 && Object.values(exchanges(order.from)).includes(station)) return 'alternate'
  return 'local'
}

/** Previewing the cab outcome and committing the journey use one transition.
 * An unrelated job does not consume, replace or duplicate a waiting load. */
export function dispatch(network: Network, job: Job, choice?: Connection): Network {
  const station = job.mission.id as Station
  const { order, rails, landmarks } = network
  if (!order || order.stage === 2) {
    const quantity = consignment(job)
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 144) return { rails, landmarks }
    const via = choice === 'ridge' || choice === 'shore' ? exchanges(station)[choice] : bestFit(station, quantity)
    return { rails, landmarks, order: { from: station, via, quantity, stage: 0 } }
  }
  const role = duty(order, station)
  if (role === 'transfer' || (role === 'alternate' && choice === 'here')) {
    return {
      rails: rails | linkBit(order.from, station), landmarks,
      order: { ...order, via: station, stage: 1 },
    }
  }
  if (role === 'deliver') {
    return {
      rails: rails | linkBit(order.via, station), landmarks: landmarks | stationBit(station),
      order: { ...order, stage: 2 },
    }
  }
  return network
}

export const advance: NonNullable<Adventure['advance']> = ctx => {
  const train = (ctx.saved ?? []).reduce(operate, prepare(ctx.mission.id as Station, ctx.relation, ctx.values))
  const { rails, landmarks, order } = dispatch(networkOf(ctx.progress), ctx, train.connection)
  const data: Record<string, number> = { version: 1, rails, landmarks }
  if (order) Object.assign(data, {
    origin: stations.indexOf(order.from), via: stations.indexOf(order.via),
    quantity: order.quantity, stage: order.stage,
  })
  return data
}
