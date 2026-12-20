import { t } from '@content/strings';
import {
  decodeRegister, filterMembers, registerNameKey, validRegister,
  type NamedPracticeGroup, type PracticeRegister,
} from '@core/scheduler/groupFocus';
import type { Profile } from '@core/types';
import { EVERYDAY_ID } from '../everyday/state';
import { getMeta, requestToPromise, STORES, transactionDone } from './db';
import type { IdbSaveStore } from './saveStore';

const key = 'practiceGroup';
export const playtimeKey = (id: string) => 'playtimeAfterChores:' + id;
const decode = (value: unknown) => decodeRegister(value, t('parent.register.default', {number: 1}));

/** Migration is lazy. An ordinary visit, including a read-only tab, never rewrites metadata. */
export async function readPracticeRegister(db: IDBDatabase): Promise<PracticeRegister> {
  const tx = db.transaction([STORES.meta, STORES.profiles], 'readonly');
  const [entry, keys] = await Promise.all([
    requestToPromise(tx.objectStore(STORES.meta).get(key)),
    requestToPromise(tx.objectStore(STORES.profiles).getAllKeys()),
  ]);
  const register = decode(entry?.value);
  if (!register) throw new Error('Unsupported practice register');
  // The former single group could retain ids of deleted keepers.
  const present = new Set(keys);
  return {...register, groups: register.groups.map(g => filterMembers(g, id => present.has(id) && id !== EVERYDAY_ID))};
}

export async function readPracticeGroup(db: IDBDatabase, keeperId: string): Promise<NamedPracticeGroup | null> {
  if (keeperId === EVERYDAY_ID) return null;
  const register = decode(await getMeta(db, key));
  return register?.groups.find(group => group.keeperIds.includes(keeperId)) ?? null;
}

/** New aliases and every affected membership change commit together. A stale screen
 * must reload instead of undoing another edit or reintroducing a deleted keeper. */
export async function writePracticeRegister(
  store: Pick<IdbSaveStore, 'database' | 'isReadOnly'>, next: PracticeRegister, keepers: readonly Profile[],
): Promise<void> {
  if (store.isReadOnly || !validRegister(next)) throw new Error('Practice register cannot be saved');
  const tx = store.database.transaction([STORES.meta, STORES.profiles], 'readwrite');
  const done = transactionDone(tx);
  const profiles = tx.objectStore(STORES.profiles);
  const meta = tx.objectStore(STORES.meta);
  try {
    const [entry, existing] = await Promise.all([
      requestToPromise(meta.get(key)), requestToPromise<Profile[]>(profiles.getAll()),
    ]);
    const current = decode(entry?.value);
    if (!current || next.revision !== current.revision + 1) throw new Error('Practice register changed');
    const members = new Set(next.groups.flatMap(group => group.keeperIds));
    const ids = new Set(existing.map(profile => profile.profileId));
    const aliases = new Set(existing.map(profile => registerNameKey(profile.displayName)));
    for (const keeper of keepers) {
      const alias = registerNameKey(keeper.displayName);
      if (!alias || keeper.displayName.length > 24 || aliases.has(alias) || !members.has(keeper.profileId)
        || ids.has(keeper.profileId)) throw new Error('Invalid new keeper');
      ids.add(keeper.profileId);
      aliases.add(alias);
    }
    for (const id of members) {
      if (id === EVERYDAY_ID || !ids.has(id)) throw new Error('Unknown keeper');
    }
    for (const keeper of keepers) profiles.add(keeper);
    meta.put({key, value: next});
  } catch (error) {
    try { tx.abort(); } catch { /* The transaction can already have failed. */ }
    await done.catch(() => {});
    throw error;
  }
  await done;
}

/** Runs in the same transaction as the existing profile and evidence deletion. */
export function removeKeeperSettings(tx: IDBTransaction, id: string): void {
  const meta = tx.objectStore(STORES.meta);
  meta.delete(playtimeKey(id));
  if (id === EVERYDAY_ID) return;
  const read = meta.get(key);
  read.onsuccess = () => {
    const current = decode(read.result?.value);
    if (!current || !current.groups.some(g => g.keeperIds.includes(id))) return;
    const groups = current.groups.map(group => filterMembers(group, keeperId => keeperId !== id));
    meta.put({key, value: {...current, revision: current.revision + 1, groups}});
  };
}

/** An anonymous set of reusable copies. Concurrent offers of one design
 * converge. A stale picker cannot publish into a different group. */
export async function shareCopy(store: Pick<IdbSaveStore,'database'|'isReadOnly'>,
  keeper: string, groupId: string, gift: import('@core/scheduler/groupFocus').Gift) {
  if (store.isReadOnly) throw new Error('Read-only session');
  const tx = store.database.transaction(STORES.meta, 'readwrite');
  const done = transactionDone(tx);
  const meta = tx.objectStore(STORES.meta);
  const entry = await requestToPromise(meta.get(key));
  const register = decode(entry?.value);
  const group = register?.groups.find(g => g.id === groupId && g.keeperIds.includes(keeper));
  if (!register || !group?.shelf) {
    await done;
    throw new Error('Sharing unavailable');
  }
  if (!group.shelf.some(item => JSON.stringify(item) === JSON.stringify(gift))) {
    group.shelf.push(gift);
    register.revision++;
    if (!validRegister(register)) throw new Error('Invalid design');
    meta.put({key, value: register});
  }
  await done;
  return group.shelf;
}
