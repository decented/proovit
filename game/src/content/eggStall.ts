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

export function stallOrderFact(project: EggStallProject, groups: boolean): string {
  const number = collectedOrders(project);
  if (groups) {
    const boxes = [6, 3, 5, 2, 4];
    return 'div.fact.' + 4 * boxes[number % boxes.length]! + 'by4';
  }
  const spaces = [2, 3, 4, 1, 5];
  const missing = spaces[number % spaces.length]!;
  return 'bonds.to10.' + missing + 'plus' + (10 - missing);
}
