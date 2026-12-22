import { projectOf, newPlaces } from '../../worlds/valley/contract';
import { railwayState } from '@core/session/railway';
import { villageState } from '@core/session/village';
import { workshopState } from '@core/session/factory';
import { yardState } from '@core/session/factoryYard';
import type { WorldSave } from '@core/types';
import type { JourneyLog } from './state';

export const activityPlaces = [
  { id: 'farm', name: 'common.game.title', colour: '#466332', icon: 'barn' },
  { id: 'factory', name: 'factory.name', colour: '#345e78', icon: 'gear' },
  { id: 'railway', name: 'railway.name', colour: '#8d4e35', icon: 'signpost' },
  { id: 'village', name: 'village.name', colour: '#895b32', icon: 'flower' },
  { id: 'builders', name: 'play.builders-yard', colour: '#95542d', icon: 'plan' },
  { id: 'wildwood', name: 'play.wildwood', colour: '#316037', icon: 'water-drop' },
  { id: 'power', name: 'play.power-planet', colour: '#366089', icon: 'sun' },
  { id: 'moon', name: 'play.moon-base', colour: '#5a5181', icon: 'moon' },
] as const;
type ActivityPlace = (typeof activityPlaces)[number];
export type ActivityCardId = ActivityPlace['id'] | `${ActivityPlace['id']}2`;
export interface ActivityCard {
  id: ActivityCardId;
  place: ActivityPlace;
  key: string;
  href: string;
}
export const activityCards: readonly ActivityCard[] = activityPlaces.flatMap(place =>
  ([place.id, `${place.id}2`] as const).map(id => ({
    id, place, key: `activities.${id}`, href: `../activities/${id}.pdf`,
  })));

/** Older saves have no collection. A malformed optional field must never
 * make an otherwise recoverable keeper's journey unreadable. */
export function cleanActivityCards(value: unknown): ActivityCardId[] {
  return Array.isArray(value) ? activityCards.filter(card => value.includes(card.id)).map(card => card.id) : [];
}

/** Collectible gifts from things this keeper has actually done. No clock,
 * learner scores, group shelf, open drafts or mere destination visits. These
 * are opportunistic surprises, so a child can also discover any card directly. */
export function activityMilestones(log: JourneyLog, farm?: WorldSave | null): ActivityCardId[] {
  const ownFarm = farm?.profileId === log.profileId ? farm : undefined;
  const result: ActivityCardId[] = [];
  if (ownFarm && (ownFarm.careMornings?.count || ownFarm.animals.some(a => a.careDays) ||
      ownFarm.dayState.chores.some(chore => chore.status === 'done') || ownFarm.picnic?.served)) result.push('farm');
  if (ownFarm && (Object.values(ownFarm.garden?.deliveries ?? {}).some(p => p.beans > 0) ||
      ownFarm.eggStall?.ordersCollected || (ownFarm.eggStall?.stage === 'collected'))) result.push('farm2');

  const workshop = workshopState(log.workshop);
  const yard = yardState(workshop.yard);
  const fittings = Object.values(yard.installed).reduce((sum, parts) => sum + parts.length, 0);
  if (fittings || workshop.tested || yard.trail?.trip) result.push('factory');
  if (fittings >= 3 || log.worlds['robot-factory']?.completed) result.push('factory2');

  const train = railwayState(log.railway);
  if (train.trips > 0) result.push('railway');
  if (Object.values(train.delivered).some(count => count > 0)) result.push('railway2');

  const village = villageState(log.village);
  if (Object.values(village.projects ?? {}).some(project => project.prepared > 0)) result.push('village');
  if (village.festival?.done || village.festival?.design.every(flag => flag !== null)) result.push('village2');

  newPlaces.forEach((id, index) => {
    const place = activityPlaces[index + 4]!;
    const jobs = projectOf(log.valley, id).jobs;
    if (jobs >= 1) result.push(place.id);
    if (jobs >= 2) result.push(`${place.id}2`);
  });
  return result;
}
