import type { Brief } from '../bay/glasshouse/types';
import { trackBriefs } from './field-tracks';
import { watchBriefs } from './field-watch';
export const field: Record<string, Brief> = { ...trackBriefs, ...watchBriefs };
