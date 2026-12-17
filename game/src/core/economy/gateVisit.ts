import type { GameDayState, ShopItemDef, WorldSave } from '@core/types'
import { feel } from '@tuning/index'
import { computeVisitorTurnout, expectedDailyTakingsMinor, husbandryScore } from './payments'

export type GateVisit = NonNullable<GameDayState['gateVisit']>

/** The morning's care sets this box once, before any optional visitor jobs. */
export function startGateVisit(day: GameDayState, save: WorldSave, items: readonly ShopItemDef[], now: number, grandfathered = false): GateVisit {
  return {
    turnout:computeVisitorTurnout(day,save,items),
    expectedMinor:expectedDailyTakingsMinor(day,save,items),
    careScore:husbandryScore(day,save,items),
    openMs:grandfathered ? feel.visitors.minimumOpenMs : 0,
    openedUtc:day.gateOpen === false ? null : now,
  }
}

export function visitTimeLeft(visit: GateVisit, now: number): number {
  const live = visit.openedUtc === null ? 0 : Math.max(0,now-visit.openedUtc)
  return Math.max(0,feel.visitors.minimumOpenMs - visit.openMs - live)
}

export function latchGateVisit(visit: GateVisit, open: boolean, now: number): GateVisit {
  if (open === (visit.openedUtc !== null)) return visit
  return {...visit, openMs:feel.visitors.minimumOpenMs - visitTimeLeft(visit,now), openedUtc:open ? now : null}
}
