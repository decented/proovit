import { DeterministicTaskGenerator } from '@core/generator/generator';
import { mintValidated } from '@core/generator/validator';
import { gardenTemplate } from '@content/templates-ext/garden';
import type { FarmProjectDeps } from '../farmProject';
import { multAtomId } from '@content/atoms';

export function gardenTask(baskets: number, deps: FarmProjectDeps, reviewGap?: number | null) {
  const index = gardenTemplate.curatedFallbacks.findIndex(f => f.baskets === baskets);
  if (index < 0) return null;
  const atom = multAtomId(baskets, 4);
  const intent = deps.makeIntent(atom);
  if (intent.atomId !== atom) return null;
  const generator = new DeterministicTaskGenerator({
    templates: [gardenTemplate], animals: [], currencies: deps.currencies, resolveString: deps.resolveString,
  }, deps.generatorBuild);
  const world = { ...deps.world, locationId: 'garden' };
  const instance = generator.buildFromFallback(gardenTemplate, index, {
    ...intent, previousIntervalSeconds: reviewGap === undefined ? intent.previousIntervalSeconds : reviewGap,
    schedulerReason: 'Keeper chose to pack a market order',
    selectionReasonCodes: [...intent.selectionReasonCodes, 'FARM_GARDEN'],
  }, world);
  if (!instance || instance.canonicalAnswer !== baskets * 4) return null;
  const check = generator.validate(instance, world);
  return check.ok ? mintValidated(instance, check) : null;
}
