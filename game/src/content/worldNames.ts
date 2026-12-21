import { t } from './strings';

/** A small allow-list shared by inbound links and reports. No world
 * assets are needed until the keeper chooses a destination. */
const labels: Record<string, string> = {
  'builders-yard': 'play.builders-yard',
  'wildwood': 'play.wildwood',
  'power-planet': 'play.power-planet',
  'moon-base': 'play.moon-base',
  village: 'village.name',
  'little-acres': 'common.game.title',
  starbase: 'starbase.name',
  'dragon-academy': 'dragon.name',
  'railway-island': 'railway.name',
  'dinosaur-expedition': 'dino.name',
  'monster-hotel': 'hotel.name',
  'robot-factory': 'factory.name',
};

export function placeNameKey(id: string) {
  return Object.hasOwn(labels, id) ? labels[id] : undefined;
}

export function placeLabel(id: string) {
  const key = placeNameKey(id);
  return key ? t(key) : '';
}
