import { DeterministicTaskGenerator } from '@core/generator/generator';
import { mintValidated } from '@core/generator/validator';
import { bouquetTemplate, gardenTemplate } from '@content/templates-ext/garden';
import type { FarmProjectDeps } from '../farmProject';
import { multAtomId } from '@content/atoms';

export function marketAtom(groups: number, bouquets = false) {
  return bouquets ? 'div.fact.' + groups * 2 + 'by2' : multAtomId(groups, 4);
}

export function gardenTask(groups: number, deps: FarmProjectDeps, reviewGap?: number | null, bouquets = false) {
  const template = bouquets ? bouquetTemplate : gardenTemplate;
  const index = template.curatedFallbacks.findIndex(f => (bouquets ? f.bunches : f.baskets) === groups);
  if (index < 0) return null;
  const atom = marketAtom(groups, bouquets);
  const intent = deps.makeIntent(atom);
  if (intent.atomId !== atom) return null;
  const generator = new DeterministicTaskGenerator({
    templates: [template], animals: [], currencies: deps.currencies, resolveString: deps.resolveString,
  }, deps.generatorBuild);
  const world = { ...deps.world, locationId: 'garden' };
  const instance = generator.buildFromFallback(template, index, {
    ...intent, previousIntervalSeconds: reviewGap === undefined ? intent.previousIntervalSeconds : reviewGap,
    schedulerReason: 'Keeper chose to pack a market order',
    selectionReasonCodes: [...intent.selectionReasonCodes, 'FARM_GARDEN'],
  }, world);
  if (!instance || instance.canonicalAnswer !== groups * (bouquets ? 1 : 4)) return null;
  const check = generator.validate(instance, world);
  return check.ok ? mintValidated(instance, check) : null;
}
