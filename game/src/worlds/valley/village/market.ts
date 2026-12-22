import type { Brief } from '../bay/glasshouse/types';
import { sharingMarket } from './market-sharing';
import { budgetMarket } from './market-budget';
export const market: Record<string, Brief> = { ...sharingMarket, ...budgetMarket };
