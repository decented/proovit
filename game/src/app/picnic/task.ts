import type { WorldSnapshot } from '@core/ports';
import type {
  ActivityResult, CurrencyDef, LatencyComponents, TaskIntent, ValidatedTaskInstance,
} from '@core/types';
import { DeterministicTaskGenerator } from '@core/generator/generator';
import { mintValidated } from '@core/generator/validator';
import { picnicDish, type PicnicDraft, type PicnicProject } from '@core/session/picnic';
import { picnicTemplates } from '@content/templates-ext/picnic';

export interface PicnicTaskDeps {
  world: WorldSnapshot;
  currencies: Record<string, CurrencyDef>;
  resolveString: (key: string) => string;
  generatorBuild: string;
  makeIntent: (atomId: string) => TaskIntent;
}

/** The keeper can leave for another day. Rehydrate the same prompt from the
 * round and basket without resampling, then run the usual validation gate. */
export function picnicTask(project: PicnicProject, deps: PicnicTaskDeps): ValidatedTaskInstance | null {
  const template = picnicTemplates[project.served];
  if (!template || !project.draft) return null;
  const dish = picnicDish(project.round, project.served);
  const atom = template.atomSelectors[0]!;
  const intent = deps.makeIntent(atom);
  if (intent.atomId !== atom) return null;
  const world = { ...deps.world, locationId: 'picnic' };
  const generator = new DeterministicTaskGenerator({
    templates: [template], animals: [], currencies: deps.currencies, resolveString: deps.resolveString,
  }, deps.generatorBuild);
  const index = template.curatedFallbacks.findIndex((f) => f.quantity === dish.quantity);
  const instance = generator.buildFromFallback(template, index, {
    ...intent, schedulerReason: 'Keeper chose to share fruit at the picnic',
    selectionReasonCodes: [...intent.selectionReasonCodes, 'FARM_PICNIC'],
  }, world);
  if (!instance || instance.canonicalAnswer !== dish.portion) return null;
  const check = generator.validate(instance, world);
  return check.ok ? mintValidated(instance, check) : null;
}

export function picnicResult(
  task: ValidatedTaskInstance, draft: PicnicDraft, latency: LatencyComponents,
): ActivityResult {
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
    latency: { ...latency, interactionDemand: draft.plates.length ? 'tap' : 'number-entry' },
    misdropCount: 0, undoCount: draft.undos, instructionReplays: draft.replays,
    dragCancellations: 0, nearMissCount: 0, inputModesUsed,
    strategyObservations: draft.usedPlates ? ['select-equal-parts'] : [],
    usedManipulative: draft.usedPlates,
    stateSnapshots: [
      ...(retried ? [{ amount: draft.firstWrong, misses: draft.misses }] : []),
      { amount: finalResponse, plates: draft.plates },
    ],
    completionState: 'completed',
  };
}
