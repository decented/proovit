import { newPlaces } from '../worlds/valley/contract';

// Only the explicit local workshop may open archived illustrated worlds.
export const previewWorlds = import.meta.env.DEV && import.meta.env.MODE === 'workshop';
export const countryside = !previewWorlds;
const released = new Set(['little-acres', 'robot-factory', 'railway-island', 'village', ...newPlaces]);
export function playableWorld(id: string): boolean {
  return released.has(id) || previewWorlds;
}
