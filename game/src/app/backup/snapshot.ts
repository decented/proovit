import type { EvidenceRecord, ItemState, LearnerState, PlaytimeSetting, Profile, WorldSave } from '@core/types';
import { isPracticeSet, type PracticeSet } from '@core/scheduler/tablePractice';
import { isJourneyLog, type JourneyLog } from '../adventures/state';
import { EVERYDAY_ID } from '../everyday/state';
import { newId } from '../ids';
import { defaultPreferences } from '../accessibility/prefs';
import {
  type Envelope, type MetaEntry, isValidLearnerState, isValidWorldSave, journeyKey, profileKeyRange,
  requestToPromise, SAVE_SCHEMA_VERSION, STORES, tablePracticeKey, transactionDone,
} from '../persistence/db';
import { playtimeKey } from '../persistence/practiceRegister';
import type { IdbSaveStore } from '../persistence/saveStore';

/** Deliberately enumerate the one keeper's data. No whole-database dump,
 * group membership, household settings, audio cache, PIN or provider data. */
export interface KeeperSnapshot {
  version: 1;
  madeAt: number;
  keeper: Profile;
  farm: WorldSave | null;
  learner: LearnerState | null;
  journeys: JourneyLog | null;
  practice: PracticeSet | null;
  playtime: PlaytimeSetting | null;
  items: readonly ItemState[];
  evidence: readonly EvidenceRecord[];
}

export type BackupStore = Pick<IdbSaveStore, 'database' | 'isReadOnly'>;
const stores = [STORES.profiles, STORES.worlds, STORES.learners, STORES.items, STORES.evidence, STORES.meta];
const record = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);
const count = (v: number) => Number.isSafeInteger(v) && v >= 0;
const text = (v: unknown, max = 256) => typeof v === 'string' && !!v.trim() && v.length <= max;
const strings = (v: readonly string[]) => Array.isArray(v) && v.every(k => text(k));
const same = (v: { profileId: string }, id: string) => record(v) && v.profileId === id;

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('Invalid keeper backup');
}

/** The encrypted file is still input from outside this installation.
 * Permit JSON data only, including opaque minigame state. */
function checkTree(value: unknown, depth = 0) {
  check(depth <= 48);
  if (value == null || typeof value === 'boolean') return;
  if (typeof value === 'number') { check(Number.isFinite(value)); return; }
  if (typeof value === 'string') { check(value.length <= 8192); return; }
  if (Array.isArray(value)) {
    check(value.length <= 100_000);
    for (const item of value) checkTree(item, depth + 1);
    return;
  }
  check(value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype);
  for (const [key, data] of Object.entries(value)) {
    check(key.length <= 512 && key !== '__proto__' && key !== 'constructor' && key !== 'prototype');
    checkTree(data, depth + 1);
  }
}

function verify(s: KeeperSnapshot) {
  checkTree(s);
  check(s.version === 1 && count(s.madeAt) && s.madeAt < 8.64e15);
  const { keeper, farm, learner, journeys, practice, playtime } = s;
  const id = keeper.profileId;
  check(text(id, 120) && id !== EVERYDAY_ID && text(keeper.displayName, 24) && text(keeper.farmName, 32));
  check(Number.isSafeInteger(keeper.avatarSeed) && count(keeper.createdAtUtc));
  const prefs = keeper.settings;
  check(record(prefs) && prefs.schemaVersion === 1 && [1, 1.25, 1.5].includes(prefs.textScale)
    && ['auto', 'touch', 'keyboardMouse'].includes(prefs.inputMode) && ['auto', 'full', 'simple'].includes(prefs.visualQuality)
    && [prefs.musicVolume, prefs.effectsVolume, prefs.speechVolume].every(n => Number.isFinite(n) && n >= 0 && n <= 1));
  for (const [key, initial] of Object.entries(defaultPreferences())) {
    check(typeof prefs[key as keyof typeof prefs] === typeof initial);
  }
  if (keeper.keeperLook) check(record(keeper.keeperLook) && Object.values(keeper.keeperLook).every(v => v == null || text(v, 64)));
  check(practice === null || isPracticeSet(practice));
  check(playtime === null || (record(playtime) && (playtime.minutes === null || count(playtime.minutes))));
  check(journeys === null || (same(journeys, id) && isJourneyLog(journeys)));
  if (farm !== null) {
    check(isValidWorldSave(farm) && same(farm, id) && farm.schemaVersion === 1);
    const { dayState: day, wallet, inventory } = farm;
    check(count(day.dayNumber) && ['morning','gatesOpen','settlement','spendSave','dayComplete'].includes(day.phase));
    check(Array.isArray(day.chores) && day.chores.every(c => text(c.choreId) && text(c.habitat)
      && ['available','inProgress','done'].includes(c.status)));
    check(Array.isArray(day.pendingConsequences) && strings(day.deferredCues));
    check(!day.settlement || (Array.isArray(day.settlement.groups) && Array.isArray(day.settlement.payments)));
    check(wallet.currencyCode === 'GBP' && Number.isSafeInteger(wallet.balanceMinor) && Array.isArray(wallet.discrepancies));
    check(record(inventory.supplies) && strings(inventory.owned) && record(inventory.placedDecorations)
      && Array.isArray(inventory.pendingDeliveries) && (!inventory.placedItems || inventory.placedItems.every(item =>
        text(item.itemId) && [item.x, item.z, item.rot].every(Number.isFinite))));
    check(strings(farm.unlockedSpecies) && farm.animals.length <= 1024 && farm.animals.every(a =>
      text(a.speciesId) && text(a.animalId) && text(a.name, 128)));
    check(!farm.playHistory || Array.isArray(farm.playHistory));
    check(!farm.purchaseLog || Array.isArray(farm.purchaseLog));
  }
  if (learner !== null) {
    check(isValidLearnerState(learner) && same(learner, id) && learner.schemaVersion === 1);
    for (const atom of Object.values(learner.atoms)) {
      check(record(atom.channels) && record(atom.support) && record(atom.misconceptions) &&
        strings(atom.recentContextFamilies) && (!atom.stageTrials || Array.isArray(atom.stageTrials)));
    }
    check(!learner.firstTryFamilies || strings(learner.firstTryFamilies));
    const day = learner.practiceDay;
    if (day !== undefined) {
      // Dates order the daily offer and review schedule even for a keeper
      // who has never started a farm. Reject impossible calendar dates.
      check(record(day) && typeof day.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day.date)
        && Number.isFinite(Date.parse(day.date)) && new Date(day.date).toISOString().slice(0, 10) === day.date);
      check(day.ordinal === undefined || (count(day.ordinal) && day.ordinal > 0 && day.ordinal < Number.MAX_SAFE_INTEGER));
      check(day.groupOffered === undefined || typeof day.groupOffered === 'boolean');
      check(day.rested === undefined || (Array.isArray(day.rested)
        && day.rested.every(focus => focus === 'ten' || focus === 'groups' || isPracticeSet(focus))));
    }
  }
  const cues = new Set<string>();
  check(Array.isArray(s.items) && Array.isArray(s.evidence));
  for (const item of s.items) {
    check(same(item, id) && text(item.atomId) && text(item.familyId) && text(item.cueItemId)
      && Number.isFinite(item.stabilityDays) && Number.isFinite(item.difficulty) && count(item.reviewCount)
      && Array.isArray(item.unhintedSuccessDates) && Array.isArray(item.recentOutcomes)
      && item.recentOutcomes.every((o: ItemState["recentOutcomes"][number]) => count(o.atUtc) && typeof o.scored === 'boolean')
      && !cues.has(item.cueItemId));
    cues.add(item.cueItemId);
  }
  let lastSeq = -1;
  for (const event of s.evidence) {
    check(same(event, id) && event.schemaVersion === 1 && text(event.sessionId) && count(event.timestamp)
      && count(event.seq) && event.seq > lastSeq && event.seq < Number.MAX_SAFE_INTEGER
      && event.dayPhase !== 'everyday' && event.task.worldId !== 'everyday' && strings(event.task.atomIds)
      && strings(event.selection.reasonCodes) && record(event.response) && Array.isArray(event.support.hints)
      && record(event.interaction) && (!event.task.question || (text(event.task.question.key)
        && record(event.task.question.slots) && text(event.task.question.expression))));
    lastSeq = event.seq;
  }
}

export function parseSnapshot(json: string): KeeperSnapshot {
  const snapshot = JSON.parse(json) as KeeperSnapshot;
  verify(snapshot);
  return snapshot;
}

function current<T>(row: Envelope<T> | undefined, valid: (v: unknown) => v is T): T | null {
  if (row === undefined) return null;
  check(row.schemaVersion <= SAVE_SCHEMA_VERSION);
  if (valid(row.current)) return row.current;
  check(valid(row.previous));
  return row.previous;
}

/** Take one consistent snapshot, including a suspended job. Reading only the
 * three named metadata rows keeps unrelated household and class data out. */
export async function snapshot(store: BackupStore, id: string, madeAt: number): Promise<KeeperSnapshot> {
  check(id !== EVERYDAY_ID && text(id));
  const tx = store.database.transaction(stores, 'readonly');
  const meta = tx.objectStore(STORES.meta);
  const [profile, world, state, journeys, practice, playtime, items, evidence] = await Promise.all([
    requestToPromise<Profile>(tx.objectStore(STORES.profiles).get(id)),
    requestToPromise<Envelope<WorldSave>>(tx.objectStore(STORES.worlds).get(id)),
    requestToPromise<Envelope<LearnerState>>(tx.objectStore(STORES.learners).get(id)),
    requestToPromise<Envelope<JourneyLog>>(meta.get(journeyKey(id))),
    requestToPromise<MetaEntry<PracticeSet>>(meta.get(tablePracticeKey(id))),
    requestToPromise<MetaEntry<PlaytimeSetting>>(meta.get(playtimeKey(id))),
    requestToPromise<ItemState[]>(tx.objectStore(STORES.items).getAll(profileKeyRange(id))),
    requestToPromise<EvidenceRecord[]>(tx.objectStore(STORES.evidence).getAll(profileKeyRange(id))),
    transactionDone(tx),
  ]);
  check(same(profile, id));
  const { displayName, farmName, settings, createdAtUtc, avatarSeed, keeperLook, radioStation } = profile;
  const copy: KeeperSnapshot = {
    version: 1, madeAt, keeper: { profileId: id, displayName, farmName, createdAtUtc, avatarSeed, keeperLook,
      radioStation, settings: { ...defaultPreferences(), ...settings } },
    farm: current(world, isValidWorldSave), learner: current(state, isValidLearnerState),
    journeys: current(journeys, isJourneyLog), practice: practice?.value ?? null, playtime: playtime?.value ?? null,
    items, evidence,
  };
  verify(copy);
  return copy;
}

/** Only an explicitly selected new keeper may receive this file. Every
 * write uses add, including the envelopes, so even an id collision aborts
 * the complete import. Keep historical seq numbers for cross-world links. */
export async function restoreCopy(store: BackupStore, source: KeeperSnapshot, name: string): Promise<Profile> {
  check(!store.isReadOnly && text(name.trim(), 24));
  verify(source);
  const id = newId();
  const keeper = { ...source.keeper, profileId: id, displayName: name.trim() };
  const tx = store.database.transaction(stores, 'readwrite');
  const done = transactionDone(tx);
  const copy = <T extends { profileId: string }>(value: T) => ({ ...value, profileId: id });
  const world = (value: WorldSave | LearnerState | JourneyLog) =>
    ({ schemaVersion: SAVE_SCHEMA_VERSION, current: copy(value), previous: null });
  try {
    tx.objectStore(STORES.profiles).add(keeper);
    if (source.farm) tx.objectStore(STORES.worlds).add({ profileId: id, ...world(source.farm) });
    if (source.learner) tx.objectStore(STORES.learners).add({ profileId: id, ...world(source.learner) });
    const meta = tx.objectStore(STORES.meta);
    if (source.journeys) meta.add({ key: journeyKey(id), ...world(source.journeys) });
    if (source.practice) meta.add({ key: tablePracticeKey(id), value: source.practice });
    if (source.playtime) meta.add({ key: playtimeKey(id), value: source.playtime });
    for (const item of source.items) tx.objectStore(STORES.items).add(copy(item));
    for (const record of source.evidence) tx.objectStore(STORES.evidence).add(copy(record));
  } catch (error) {
    tx.abort();
    await done.catch(() => {});
    throw error;
  }
  await done;
  return keeper;
}
