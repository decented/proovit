import type { EggBox } from '@core/economy/produce';
import type { AuthoredTemplate } from '@core/generator/authoring';
import { templates } from './templates';
import type { EggStallProject, GameDayState } from '@core/types';

/** What a keeper with eggs on the counter can do on this visit. */
export function stockedStallNote(day: Pick<GameDayState, 'phase' | 'chores' | 'gateOpen'>): string {
  if (day.phase === 'morning') {
    return day.chores.every(chore => chore.status === 'done') ? 'project.readyGate' : 'project.readyCare';
  }
  if (day.phase === 'gatesOpen') {
    return day.gateOpen === false ? 'project.readyReopen' : 'project.readyVisitor';
  }
  return 'project.readyTomorrow';
}

export function collectedOrders(project: EggStallProject): number {
  return project.ordersCollected ?? (project.stage === 'collected' ? 1 : 0);
}

/** Customer orders use retail boxes. Collection lessons keep their own sizes. */
export function stallOrder(project: EggStallProject, size: EggBox, groups: boolean): {
  fact: string;
  template: AuthoredTemplate;
} {
  const number = collectedOrders(project);
  const source = templates.find(t => t.templateId === (groups ? 'egg-box-groups' : 'tens-frame-egg-box'))!;
  const boxes = size === 12 ? 2 : 2 + number % 3;
  const missing = (size === 6 ? 1 : 2) + (number + 1) % 5;
  const fact = groups ? `div.fact.${size * boxes}by${size}` : `sub.fact.${size}minus${size - missing}`;
  const binding: Record<string, number> = groups
    ? { total: size * boxes, groupSize: size, groupCount: boxes }
    : { capacity: size, have: size - missing, missing };
  return {
    fact,
    template: {
      ...source,
      templateId: 'egg-stall-' + fact,
      atomSelectors: [fact],
      scenarioTags: ['eggs'],
      representationModes: ['animal-manipulative'],
      variables: source.variables.map(v => ({ ...v, min: binding[v.name]!, max: binding[v.name]! })),
      constraints: groups ? source.constraints : ['missing == capacity - have', 'have < capacity'],
      curatedFallbacks: [binding],
      fallbackSpecies: [],
      ...(!groups && {
        promptPatterns: { missing: { textKey: 'project.fillBox', iconId: 'egg' } },
        operandBinding: { a: 'capacity', b: 'have', result: 'missing' },
      }),
    },
  };
}
