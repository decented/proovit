import type { GameDayState } from '@core/types'

export const scraps = ['cup', 'wrapper', 'paper'] as const
export type ScrapId = typeof scraps[number]

/** Older trading days started with all three pieces already on the path. */
export function dropped(day: GameDayState): readonly ScrapId[] {
  return day.pathDrops ?? (day.phase === 'gatesOpen' && !day.pathTidied ? scraps : [])
}

export function unswept(day: GameDayState): ScrapId[] {
  if (day.pathTidied) return []
  return scraps.filter(id => dropped(day).includes(id) && !day.pathLitterInPan?.includes(id))
}

/** Each piece falls at most once, even after closing the gate or reloading. */
export function dropScrap(day: GameDayState, id: ScrapId): GameDayState {
  if (day.phase !== 'gatesOpen' || day.gateOpen === false || dropped(day).includes(id)) return day
  if (!day.pathDrops && day.pathTidied) return day
  return { ...day, pathDrops: [...dropped(day), id], pathTidied: false }
}

export function sweepScraps(day: GameDayState, ids: readonly ScrapId[]): GameDayState {
  const caught = unswept(day).filter(id => ids.includes(id))
  if (!caught.length) return day
  const next = { ...day, pathDrops: [...dropped(day)], pathLitterInPan: [...(day.pathLitterInPan ?? []), ...caught] }
  return { ...next, pathTidied: !unswept(next).length }
}

export function carryLitter(next: GameDayState, previous?: GameDayState | null): GameDayState {
  return { ...next, pathDrops: previous ? unswept(previous) : [], pathTidied: false, pathLitterInPan: [] }
}

export function readyForVisitors(day: GameDayState): boolean {
  return day.chores.every(c => c.status === 'done') && !unswept(day).length
}
