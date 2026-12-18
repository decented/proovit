import { everydayTopics, type EverydayTopic } from '@content/everydayTopics';

/** One nameless space per browser. There is deliberately no row in
 * profiles, so the desk never appears in a pupil list or a family note. */
export const EVERYDAY_ID = 'local-everyday-v1';
export const EVERYDAY_KEY = 'everyday:desk';

/** Only the plan decisions these symbolic documents can represent. */
export const planCodes = ['NEW_ITEM', 'WARMUP', 'DUE', 'ACQUIRING', 'FRAGILE'] as const;
export type PlanCode = (typeof planCodes)[number];

export interface ExampleDraft {
  seed: number;
  hash: string;
  /** First exposure in UTC ms. Earlier documents did not contain either field. */
  openedAt?: number;
  planCode?: PlanCode;
  entry: string;
  misses: number;
  first?: number;
  lastMiss?: number;
  hintAt?: number;
  replays: number;
}

export interface EverydayLog {
  profileId: typeof EVERYDAY_ID;
  schemaVersion: 1;
  date: string;
  day: number;
  large: boolean;
  contrast: boolean;
  drafts: Partial<Record<EverydayTopic, ExampleDraft>>;
  explored: Partial<Record<EverydayTopic, number>>;
  last?: EverydayTopic;
}

export function emptyLog(date: string): EverydayLog {
  return { profileId: EVERYDAY_ID, schemaVersion: 1, date, day: 1, large: false, contrast: false,
    drafts: {}, explored: {} };
}

const count = (n: unknown): n is number => Number.isSafeInteger(n) && Number(n) >= 0;
export const isTopic = (id: unknown): id is EverydayTopic => everydayTopics.some(t => t.id === id);

/** Only the displayed digits can be saved, never pasted free text. */
export function draftDigits(value: string): string {
  const digits = value.trim().replace(/^£\s*/, '').replace(',', '.');
  return /^\d{0,6}(?:\.\d{0,2})?$/.test(digits) ? digits : '';
}

function validDraft(v: unknown): v is ExampleDraft {
  if (!v || typeof v !== 'object') return false;
  const d = v as ExampleDraft;
  return count(d.seed) && typeof d.hash === 'string' && /^[a-f\d]{8}$/.test(d.hash)
    && (d.openedAt === undefined || count(d.openedAt))
    && (d.planCode === undefined || (d.openedAt !== undefined && planCodes.includes(d.planCode)))
    && typeof d.entry === 'string' && d.entry === draftDigits(d.entry)
    && count(d.misses) && (d.misses ? count(d.first) : d.first === undefined)
    && (d.lastMiss === undefined || (d.misses > 0 && count(d.lastMiss)))
    && (d.hintAt === undefined || (Number.isFinite(d.hintAt) && d.hintAt >= 0)) && count(d.replays);
}

export function isEverydayLog(v: unknown): v is EverydayLog {
  if (!v || typeof v !== 'object') return false;
  const log = v as EverydayLog;
  return log.profileId === EVERYDAY_ID && log.schemaVersion === 1
    && typeof log.date === 'string' && count(log.day) && log.day > 0
    && typeof log.large === 'boolean' && typeof log.contrast === 'boolean'
    && (log.last === undefined || isTopic(log.last))
    && !!log.drafts && typeof log.drafts === 'object' && !Array.isArray(log.drafts)
    && Object.entries(log.drafts).every(([key, d]) => isTopic(key) && validDraft(d))
    && !!log.explored && typeof log.explored === 'object' && !Array.isArray(log.explored)
    && Object.entries(log.explored).every(([key, n]) => isTopic(key) && count(n));
}
