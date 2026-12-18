import type { EvidenceRecord, LearnerState, TaskIntent } from '../types';
import type { GroupFocus } from './groupFocus';
import { isPracticeSet } from './tablePractice';

/** A choice follows the learner across worlds even if a farm hasn't
 * started yet. No teacher, class or school name belongs on a task. */
export interface PracticeDay {
  date: string;
  /** Consecutive dates with evidence, even for a keeper without a farm. */
  ordinal?: number;
  groupOffered?: boolean;
  rested?: readonly GroupFocus[];
}

export function practiceToday(learner: LearnerState, date: string): PracticeDay {
  const prior = learner.practiceDay;
  return prior && prior.date >= date && (prior.rested === undefined || Array.isArray(prior.rested))
    ? prior : { date };
}

/** A saved question still belongs to its keeper if the class moved on.
 * Keep the work, but never spend (or decline) a different daily focus. */
export function currentGroupTurn(intent: TaskIntent, active: GroupFocus | null,
  offeredOn: string | null | undefined, today: PracticeDay): TaskIntent {
  if (!intent.selectionReasonCodes.includes('GROUP_FOCUS') ||
    (active != null && active === intent.practiceFocus && offeredOn === today.date && !today.groupOffered)) return intent;
  const reasons = intent.selectionReasonCodes.filter(code => code !== 'GROUP_FOCUS');
  return { ...intent, practiceFocus: undefined, selectionReasonCodes: reasons.length ? reasons : ['MISSION'] };
}

/** Count dates with a learning turn, not time away. Legacy farm saves
 * can start above one. Opening a world never advances the farm itself. */
export function learningDayFor(learner: LearnerState, date: string, farmDay: number): number {
  const prior = learner.practiceDay;
  if (!prior?.ordinal || !Number.isSafeInteger(prior.ordinal)) return Math.max(1, farmDay);
  return Math.max(1, farmDay, prior.ordinal + Number(date > prior.date));
}

export function notePracticeTurn(learner: LearnerState, intent: TaskIntent, record: EvidenceRecord, date: string): LearnerState {
  if (record.dayPhase === 'everyday') return learner;
  const group = intent.selectionReasonCodes.includes('GROUP_FOCUS');
  const declined = record.response.completionState === 'declined';
  const focus = intent.practiceFocus;
  const pause = declined && (isPracticeSet(focus) || focus === 'ten' || focus === 'groups');
  if (record.response.completionState !== 'completed' && !declined) return learner;
  const prior = practiceToday(learner, date);
  const practiceDay: PracticeDay = { ...prior, ordinal: record.gameDay };
  if (group) practiceDay.groupOffered = true;
  if (pause) practiceDay.rested = [...new Set([...(prior.rested ?? []), focus])];
  return { ...learner, practiceDay };
}
