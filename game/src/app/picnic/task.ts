import type { ValidatedTaskInstance } from '@core/types';
import type { FarmProjectDeps } from '../farmProject';
export type { FarmProjectDeps as PicnicTaskDeps } from '../farmProject';
export { projectResult as picnicResult } from '../farmProject';
import { DeterministicTaskGenerator } from '@core/generator/generator';
import { mintValidated } from '@core/generator/validator';
import { picnicDish, type PicnicProject } from '@core/session/picnic';
import { picnicTemplates } from '@content/templates-ext/picnic';

/** The keeper can leave for another day. Rehydrate the same prompt from the
 * round and basket without resampling, then run the usual validation gate. */
export function picnicTask(project: PicnicProject, deps: FarmProjectDeps): ValidatedTaskInstance | null {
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
