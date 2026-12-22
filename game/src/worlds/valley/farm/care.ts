import type { Brief } from '../bay/glasshouse/types';
import { feedCare } from './care-feed';
import { waterCare } from './care-water';
export const care: Record<string, Brief> = { ...feedCare, ...waterCare };
