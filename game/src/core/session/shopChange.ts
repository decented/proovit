import type { GameDayState, ResumePoint, SessionPlan, TaskIntent, WorldSave } from '@core/types'

export const countUp = 'strategy.change.count-up'

/** A visitor may leave the counter for a while. Their tray never contains
 * a shop item or a purchase callback, and cannot replace a paused pen job. */
export type ShopChange =
  | { day: number; status: 'done' }
  | { day: number; status: 'paused'; currencyCode: string; point: ResumePoint }

/** Both completing and declining retire the turn. The caller writes
 * that marker in the same transaction as the corresponding observation. */
export function withVisitorTurn(save: WorldSave, day: GameDayState, progress?: ResumePoint): WorldSave {
  const shopChange: ShopChange = progress
    ? { day: day.dayNumber, status: 'paused', currencyCode: save.wallet.currencyCode, point: { ...progress, kind: 'shop' } }
    : { day: day.dayNumber, status: 'done' }
  return { ...save, dayState: day, shopChange }
}

export function visitorTurn(
  plan: Pick<SessionPlan, 'slots'>,
  day: Pick<GameDayState, 'dayNumber' | 'deferredCues'>,
  saved: ShopChange | undefined,
  currencyCode: string,
): { intent: TaskIntent; resumePoint?: ResumePoint } | null {
  if (saved?.day === day.dayNumber) {
    if (saved.status === 'done') return null
    // After restart the new scheduler plan may differ. Resume the original
    // question and cue, never an unrelated payment, even in an old save.
    const point = saved.point
    const task = point?.taskInstance
    if (saved.currencyCode === currencyCode && point?.kind === 'shop' &&
        task?.templateId === 'derive-count-up' && task.minigameId === 'derivation' &&
        task.intent?.atomId === countUp && task.intent.purpose !== 'purchase') {
      return { intent: task.intent, resumePoint: point }
    }
  }
  const slot = plan.slots.find(({ intent }) =>
    intent.atomId === countUp && !day.deferredCues.includes(intent.cueItemId))
  return slot ? { intent: slot.intent } : null
}
