import type { Brief } from '../valley/bay/glasshouse/types';
import { programAutomation } from './automation-programs';
import { flowAutomation } from './automation-flow';
export const automation: Record<string, Brief> = { ...programAutomation, ...flowAutomation };
