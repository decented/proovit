import { validDesign, type Design } from '../session/factory';
import { isPracticeSet, type PracticeSet } from './tablePractice';

export type GroupFocus = 'ten' | 'groups' | PracticeSet;

/** Also the shape saved by the original single-group setup. */
export interface PracticeGroup {
  individualPlans?: boolean;
  keeperIds: string[];
  focus: GroupFocus;
  until: number;
}

export const spareParts = ['wheelKit','tankKit','stripeKit'] as const;
export type Gift = 'beans' | 'flowers' | typeof spareParts[number] | Design;
export interface NamedPracticeGroup extends PracticeGroup {
  /** Only anonymous, reusable varieties and blueprints. Absent when sharing is off. */
  shelf?: Gift[];
  id: string;
  name: string;
  startedAt: number;
  /** Later arrivals only. Previous groups' work stays on the individual keeper. */
  joinedAt?: Record<string, number>;
}

export interface PracticeRegister {
  version: 1;
  revision: number;
  groups: NamedPracticeGroup[];
}

export function activeFocus(group: PracticeGroup | null, id: string, now: number): GroupFocus | null {
  return group && !group.individualPlans && group.until > now && group.keeperIds.includes(id) ? group.focus : null;
}

export const registerNameLimit = 40;
export const registerNameKey = (name: string) => name.trim().normalize('NFKC').toLocaleLowerCase('en-GB');

function validDate(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && Math.abs(value) <= 8.64e15;
}

function validGroup(value: unknown): value is PracticeGroup {
  const entry = value as Partial<PracticeGroup> | null;
  return !!entry && (entry.individualPlans === undefined || typeof entry.individualPlans === "boolean") && Array.isArray(entry.keeperIds)
    && entry.keeperIds.every(id => typeof id === 'string' && id.length > 0)
    && new Set(entry.keeperIds).size === entry.keeperIds.length
    && (entry.focus === 'groups' || entry.focus === 'ten' || isPracticeSet(entry.focus))
    && validDate(entry.until);
}

export function validRegister(value: unknown): value is PracticeRegister {
  const register = value as Partial<PracticeRegister> | null;
  if (register?.version !== 1 || !Number.isSafeInteger(register.revision)
    || register.revision! < 0 || !Array.isArray(register.groups)) return false;
  const ids = new Set<string>();
  const names = new Set<string>();
  const keepers = new Set<string>();
  for (const group of register.groups as NamedPracticeGroup[]) {
    if (!validGroup(group) || typeof group.id !== 'string' || !group.id
      || typeof group.name !== 'string' || !group.name.trim() || group.name.length > registerNameLimit
      || !validDate(group.startedAt) || group.startedAt >= group.until) return false;
    if (group.shelf !== undefined && (!Array.isArray(group.shelf) || group.shelf.length > 21 ||
      !group.shelf.every(g => g === 'beans' || g === 'flowers' || spareParts.some(item => item === g) || (typeof g === 'object' && validDesign(g) && Object.keys(g).length === 3)))) return false;
    const name = registerNameKey(group.name);
    if (ids.has(group.id) || names.has(name)) return false;
    ids.add(group.id);
    names.add(name);
    if (group.joinedAt !== undefined && (!group.joinedAt || typeof group.joinedAt !== 'object'
      || Array.isArray(group.joinedAt) || Object.entries(group.joinedAt).some(([id, date]) =>
        !group.keeperIds.includes(id) || !validDate(date)))) return false;
    for (const id of group.keeperIds) {
      if (keepers.has(id)) return false;
      keepers.add(id);
    }
  }
  return true;
}

/** Old groups ran for seven local days. Keep the same finish time, including across a clock change.
 * Never silently replace a damaged or newer register with an empty one. */
export function decodeRegister(value: unknown, legacyName: string): PracticeRegister | null {
  if (value == null) return {version: 1, revision: 0, groups: []};
  if (validRegister(value)) return value;
  if (!validGroup(value) || 'version' in value || 'groups' in value) return null;
  const start = new Date(value.until);
  start.setDate(start.getDate() - 7);
  if (!validDate(start.getTime())) return null;
  return {
    version: 1, revision: 0,
    groups: [{id: 'original', name: legacyName, keeperIds: value.keeperIds, focus: value.focus,
      startedAt: start.getTime(), until: value.until}],
  };
}

export function filterMembers(group: NamedPracticeGroup, keep: (id: string) => boolean): NamedPracticeGroup {
  const keeperIds = group.keeperIds.filter(keep);
  if (keeperIds.length === group.keeperIds.length) return group;
  const next = { ...group, keeperIds };
  if (group.joinedAt) next.joinedAt = Object.fromEntries(Object.entries(group.joinedAt).filter(([id]) => keep(id)));
  return next;
}

/** The caller confirms any moves first. Each keeper has exactly one applicable group focus at most. */
export function assignGroup(register: PracticeRegister, group: NamedPracticeGroup): PracticeRegister {
  const chosen = new Set(group.keeperIds);
  const groups = register.groups.map(old => old.id === group.id ? group : filterMembers(old, id => !chosen.has(id)));
  if (!groups.includes(group)) groups.push(group);
  return {version: 1, revision: register.revision + 1, groups};
}

export function removeGroup(register: PracticeRegister, groupId: string): PracticeRegister {
  return {version: 1, revision: register.revision + 1, groups: register.groups.filter(g => g.id !== groupId)};
}
