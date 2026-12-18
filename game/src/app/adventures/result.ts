import type { ActivityResult, LatencyComponents, ValidatedTaskInstance } from '@core/types';
import type { MissionDraft } from './state';

export type AnswerRoute = 'physical' | 'number' | 'worked' | 'declined';

/** A successful typed answer may animate the solution. That animation is
 * never evidence that the keeper built the arrangement themselves. */
export function missionResult(task: ValidatedTaskInstance, draft: MissionDraft, route: AnswerRoute,
  timing: LatencyComponents, resumed: boolean): ActivityResult {
  const worked = route === 'worked';
  const declined = route === 'declined';
  const assistLevel = worked ? 6 : draft.hints.reduce((n, hint) => Math.max(n, hint.stage), 0);
  const completed = !declined;
  const final = completed ? task.canonicalAnswer : null;
  const handsOn = route === 'physical' && draft.usedManipulative;
  return {
    taskInstanceId: task.instanceId, minigameId: task.minigameId,
    firstResponse: draft.misses ? draft.firstResponse ?? null : worked ? null : final,
    finalResponse: final, mathematicallyCorrect: completed,
    selfCorrected: completed && !!draft.misses && !assistLevel,
    independentlyCorrect: completed && !draft.misses && !assistLevel,
    assistLevel, hints: draft.hints, errorCodes: draft.misses ? ['TOTAL_MISMATCH'] : [],
    misconceptionCode: null, repaired: completed && !!draft.misses && !worked,
    workedSolutionShown: worked, randomSearch: false, representationRevealCount: 0,
    latency: { ...timing, interrupted: resumed || timing.interrupted,
      interactionDemand: route === 'number' ? 'number-entry' : task.interactionDemand },
    misdropCount: 0, undoCount: draft.undoCount, instructionReplays: draft.replays,
    dragCancellations: 0, nearMissCount: 0, inputModesUsed: draft.modes,
    strategyObservations: handsOn ? [`arrange-${draft.relation}`] : [],
    usedManipulative: handsOn,
    stateSnapshots: [
      ...(draft.misses ? [{ amount: draft.firstResponse, misses: draft.misses }] : []),
      { amount: final, pieces: draft.pieces, route },
    ],
    completionState: declined ? 'declined' : 'completed',
  };
}
