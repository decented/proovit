import type { Brief } from '../bay/glasshouse/types';
import { launchMissions } from './mission-launch';
import { gardenMissions } from './mission-garden';

export const missions: Record<string, Brief> = { ...launchMissions, ...gardenMissions };
