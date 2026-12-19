import type { WorldSnapshot } from '@core/ports';
import type {
  ActivityResult, CurrencyDef, LatencyComponents, TaskIntent, ValidatedTaskInstance,
} from '@core/types';
import type { PicnicDraft } from '@core/session/picnic';
import type { GardenDraft } from '@core/session/garden';

export interface FarmProjectDeps {
  world: WorldSnapshot;
  currencies: Record<string, CurrencyDef>;
  resolveString: (key: string) => string;
  generatorBuild: string;
  makeIntent: (atomId: string) => TaskIntent;
}

export function projectResult(
  task: ValidatedTaskInstance, draft: PicnicDraft | GardenDraft, latency: LatencyComponents,
): ActivityResult {
  const garden = 'filled' in draft;
  const selection = garden ? draft.filled : draft.plates;
  const used = garden ? draft.usedBaskets : draft.usedPlates;
  const finalResponse = Number(draft.input);
  const assistLevel = draft.hints.at(-1)?.stage ?? 0;
  const retried = draft.misses > 0;
  const workedSolutionShown = assistLevel === 6;
  const inputModesUsed: Array<'tapToPlace' | 'keyboard'> = [];
  if (draft.tapped) inputModesUsed.push('tapToPlace');
  if (draft.keyboard) inputModesUsed.push('keyboard');
  return {
    taskInstanceId: task.instanceId,
    minigameId: task.minigameId,
    firstResponse: draft.firstWrong ?? finalResponse,
    finalResponse,
    mathematicallyCorrect: finalResponse === task.canonicalAnswer,
    selfCorrected: retried && assistLevel === 0,
    independentlyCorrect: !retried && !assistLevel && finalResponse === task.canonicalAnswer,
    assistLevel, hints: draft.hints,
    errorCodes: retried ? ['TOTAL_MISMATCH'] : [],
    misconceptionCode: null,
    repaired: retried && !workedSolutionShown,
    workedSolutionShown,
    randomSearch: false,
    representationRevealCount: 0,
    latency: { ...latency, interactionDemand: selection.length ? 'tap' : 'number-entry' },
    misdropCount: 0, undoCount: draft.undos, instructionReplays: draft.replays,
    dragCancellations: 0, nearMissCount: 0, inputModesUsed,
    strategyObservations: used ? [garden ? 'pack-equal-groups' : 'select-equal-parts'] : [],
    usedManipulative: used,
    stateSnapshots: [
      ...(retried ? [{ amount: draft.firstWrong, misses: draft.misses }] : []),
      { amount: finalResponse, [garden ? 'filled' : 'plates']: selection },
    ],
    completionState: 'completed',
  };
}
