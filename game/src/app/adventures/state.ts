import type { Railway } from '@core/session/railway';
import type { Village } from '@core/session/village';
import type { Workshop } from '@core/session/factory';
import type { PlayDays } from './visits';
import type { ActivityResult, HintEvent, ProbeSource, ProfileId, TaskIntent } from '@core/types';
import type { AdventureProgress, Relation, WorldId } from '../../worlds/contract';

/** Only semantic pieces survive leaving a world. The scene, slots, wording
 * and answer are reconstructed and validated on every resume. */
export interface MissionDraft {
  missionId: string;
  seed: number;
  intent: TaskIntent;
  relation: Relation;
  variables: Record<string, number>;
  equivalenceKey: string;
  source?: ProbeSource;
  /** A saved group question uses up one offer on its original date. */
  offeredOn?: string;
  pieces?: readonly number[];
  draft?: string;
  demonstrated?: boolean;
  firstResponse?: number | null;
  misses: number;
  hints: readonly HintEvent[];
  modes: ActivityResult['inputModesUsed'];
  undoCount: number;
  replays: number;
  usedManipulative: boolean;
}

export interface Region extends AdventureProgress {
  active?: MissionDraft;
  orders?: Record<string, MissionDraft>;
  playDays?: PlayDays;
  /** Prevent an already accepted or dismissed invitation from nagging. */
  lastProbeSeq?: number;
}

export interface JourneyLog {
  activityCards?: readonly import('./activityCards').ActivityCardId[];
  attempts?: import('@core/session/practicalEvidence').PracticalAttempt[];
  practical?: import('@core/session/practicalSkills').SkillRecord;
  valley?: import('../../worlds/valley/contract').ValleySave;
  workshop?: Workshop;
  railway?: Railway;
  village?: Village;
  schemaVersion: 1;
  profileId: ProfileId;
  worlds: Partial<Record<WorldId, Region>>;
  favourite?: WorldId | 'little-acres' | import('../../worlds/valley/contract').Place;
}

export function emptyJourney(profileId: ProfileId): JourneyLog {
  return { schemaVersion: 1, profileId, worlds: {} };
}

export function regionOf(log: JourneyLog, id: WorldId): Region {
  return log.worlds[id] ?? { completed: 0, visits: {} };
}

export function pendingGroupFocus(log: JourneyLog | null, date: string, focus: TaskIntent['practiceFocus']) {
  return !!log && Object.values(log.worlds).some(({ active, orders }) =>
    [active, ...Object.values(orders ?? {})].some(job => job?.offeredOn === date &&
      job.intent.practiceFocus === focus && job.intent.selectionReasonCodes.includes('GROUP_FOCUS')));
}

export function withRegion(log: JourneyLog, id: WorldId, region: Region): JourneyLog {
  return { ...log, worlds: { ...log.worlds, [id]: region } };
}

export function completedRegion(region: Region, missionId: string): Region {
  const { active: _, ...rest } = region;
  return {
    ...rest, completed: region.completed + 1, lastMission: missionId,
    visits: { ...region.visits, [missionId]: (region.visits[missionId] ?? 0) + 1 },
  };
}

const object = (v: unknown): v is Record<string, unknown> =>
  v != null && typeof v === 'object' && !Array.isArray(v);
const count = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

function validDraft(v: unknown): boolean {
  if (!object(v) || !object(v.intent) || !object(v.variables)) return false;
  const t = v.intent;
  return typeof v.missionId === 'string' && typeof v.equivalenceKey === 'string'
    && typeof v.relation === 'string' && Number.isSafeInteger(v.seed)
    && (v.offeredOn === undefined || (typeof v.offeredOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.offeredOn)))
    && typeof t.atomId === 'string' && typeof t.cueItemId === 'string' && typeof t.familyId === 'string'
    && typeof t.stage === 'string' && Array.isArray(t.selectionReasonCodes)
    && Object.values(v.variables).every(count)
    && count(v.misses) && count(v.replays) && count(v.undoCount) && typeof v.usedManipulative === 'boolean'
    && (v.pieces === undefined || (Array.isArray(v.pieces) && v.pieces.every(Number.isSafeInteger)))
    && (v.draft === undefined || (typeof v.draft === 'string' && /^\d{0,4}$/.test(v.draft)))
    && (v.firstResponse == null || count(v.firstResponse))
    && Array.isArray(v.hints) && v.hints.every(h => object(h) && count(h.stage))
    && Array.isArray(v.modes) && v.modes.every(m => ['tapToPlace', 'drag', 'keyboard'].includes(m))
    && (v.source === undefined || (object(v.source) && count(v.source.seq)
      && typeof v.source.worldId === 'string' && typeof v.source.mechanicId === 'string'
      && v.source.equivalenceKey === v.equivalenceKey));
}

export function isJourneyLog(value: unknown): value is JourneyLog {
  if (!object(value) || value.schemaVersion !== 1 || typeof value.profileId !== 'string'
    || (value.favourite !== undefined && typeof value.favourite !== 'string')
    || !object(value.worlds)) return false;
  return Object.values(value.worlds).every(world => {
    if (!object(world) || !object(world.visits) || !count(world.completed)) return false;
    const visits = Object.values(world.visits);
    return visits.every(count) && (visits as number[]).reduce((sum, n) => sum + n, 0) === world.completed
      && (world.lastMission === undefined || typeof world.lastMission === 'string')
      && (world.lastProbeSeq === undefined || count(world.lastProbeSeq))
      && (world.network === undefined || (object(world.network) && Object.values(world.network).every(Number.isFinite)))
      && (world.playDays === undefined || (object(world.playDays)
        && Object.entries(world.playDays).every(([day, ms]) => /^\d{4}-\d{2}-\d{2}$/.test(day) && count(ms))))
      && (world.orders === undefined || (object(world.orders) &&
        Object.entries(world.orders).every(([id, job]) => validDraft(job) && (job as MissionDraft).missionId === id)))
      && (world.active === undefined || validDraft(world.active));
  });
}
