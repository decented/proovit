import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import { createJourneySession } from '@app/adventures/session';
import { missionResult } from '@app/adventures/result';
import { EVERYDAY_ID, emptyLog } from '@app/everyday/state';
import { newWorldSave } from '@app/game';
import { getMeta, putMeta, tablePracticeKey } from '@app/persistence/db';
import { IdbEvidenceStore } from '@app/persistence/evidenceStore';
import { shareCopy, playtimeKey, readPracticeGroup, readPracticeRegister, writePracticeRegister } from '@app/persistence/practiceRegister';
import { IdbSaveStore } from '@app/persistence/saveStore';
import { createKeeperProfile } from '@app/shell/defaults';
import { groupExample } from '@app/shell/parent/groupNote';
import { readMathsMap } from '@app/shell/parent/mathsMap';
import { t } from '@content/strings';
import { practiceGroups } from '@content/strings/en-GB/practiceGroups';
import { DAY_MS, fixedClock } from '@core/clock';
import { currentGroupTurn } from '@core/scheduler/practiceDay';
import {
  activeFocus, assignGroup, decodeRegister, removeGroup, validRegister,
  type GroupFocus, type NamedPracticeGroup, type PracticeRegister,
} from '@core/scheduler/groupFocus';
import { createSessionDirector } from '@core/session/director';
import { lintCatalogue } from '@core/session/stringLint';
import type { Profile } from '@core/types';
import { adventures } from '../src/worlds';
import { starbase } from '../src/worlds/starbase';

const now = Date.parse('2026-01-05T11:00:00Z');
const stores: IdbSaveStore[] = [];
afterEach(() => stores.splice(0).forEach(store => store.close()));

async function open() {
  const store = await IdbSaveStore.open({
    factory: new IDBFactory(), tabGuard: {isReadOnly: false, subscribe: () => () => {}, dispose: () => {}},
  });
  stores.push(store);
  return store;
}
const keeper = (alias: string) => createKeeperProfile(alias, alias, now);
const empty = (): PracticeRegister => ({version: 1, revision: 0, groups: []});
const group = (name: string, focus: GroupFocus, profiles: Profile[]): NamedPracticeGroup => ({
  name, id: name.toLowerCase(), focus, keeperIds: profiles.map(p => p.profileId), startedAt: now, until: now + 7 * DAY_MS,
});

async function visit(store: IdbSaveStore, profile: Profile, mission = 1) {
  const session = await createJourneySession({profile, worlds: adventures, clock: fixedClock(now + 1), saveStore: store,
    evidenceStore: new IdbEvidenceStore(store.database), contentVersion: 'test', appVersion: 'test'});
  const job = session.create(starbase, starbase.missions[mission]!)!;
  await session.draft(starbase, job.draft);
  return {session, job};
}

const timing = {
  decisionMs: 1500, executionMs: 500, excludedMs: 0, interactionDemand: 'tap' as const,
  renderReadyAt: 100, firstActionAt: 1600, submittedAt: 2100, interrupted: false, backgroundMs: 0,
};

describe('local teaching register', () => {
  it('keeps the old focus, deadline and IDs and drops only vanished keepers on a subsequent edit', async () => {
    const store = await open();
    const first = keeper('Oak');
    await store.putProfile(first);
    const old = {keeperIds: ['deleted', first.profileId], focus: 'groups', until: now + 7 * DAY_MS};
    await putMeta(store.database, 'practiceGroup', old);
    const saved = await readPracticeRegister(store.database);
    expect(saved).toEqual({version: 1, revision: 0, groups: [{
      ...old, keeperIds: [first.profileId], id: 'original', name: 'Group 1', startedAt: now,
    }]});
    expect(await getMeta(store.database, 'practiceGroup')).toEqual(old);
    expect(activeFocus(await readPracticeGroup(store.database, first.profileId), first.profileId, now)).toBe('groups');
    expect(activeFocus(saved.groups[0]!, first.profileId, old.until)).toBeNull();
    const fresh = keeper('Rook');
    const next = assignGroup(saved, group('Robins', 'bonds-20', [fresh]));
    await writePracticeRegister(store, next, [fresh]);
    expect(await readPracticeRegister(store.database)).toEqual(next);
    expect((await readPracticeGroup(store.database, first.profileId))?.until).toBe(old.until);
    expect((await readPracticeGroup(store.database, fresh.profileId))?.focus).toBe('bonds-20');
  });

  it('does not accept damaged data, ambiguous membership, duplicate names or newer formats', async () => {
    const store = await open();
    const ali = keeper('Ali');
    const one = group('Gold', 'ten', [ali]);
    const reg = assignGroup(empty(), one);
    expect(validRegister(reg)).toBe(true);
    for (const value of [
      {...reg, version: 2}, {...reg, revision: -1}, {...reg, groups: [one, group('Blue', 3, [ali])]},
      {...reg, groups: [one, {...group(' gold ', 5, []), id: 'blue'}]},
      ...[{id: ''}, {name: ' '}, {focus: 1}, {focus: 'bonds-15'}, {startedAt: one.until}, {until: NaN},
        {joinedAt: {other: now}}, {keeperIds: [ali.profileId, ali.profileId]}, {keeperIds: [null]}]
        .map(fields => ({...reg, groups: [{...one, ...fields}]})),
    ]) expect(decodeRegister(value, 'Group 1')).toBeNull();
    const future = {...reg, version: 2};
    await putMeta(store.database, 'practiceGroup', future);
    expect(await readPracticeGroup(store.database, ali.profileId)).toBeNull();
    await expect(readPracticeRegister(store.database)).rejects.toThrow();
    await expect(writePracticeRegister(store, reg, [ali])).rejects.toThrow();
    expect(await getMeta(store.database, 'practiceGroup')).toEqual(future);
    expect(await store.listProfiles()).toEqual([]);
  });

  it('rejects stale, partial, read-only and duplicate writes without leaking a keeper', async () => {
    const store = await open();
    const keeperA = keeper('Finch');
    const keeperB = keeper('Robin');
    const first = assignGroup(empty(), group('A', 3, [keeperA]));
    await writePracticeRegister(store, first, [keeperA]);
    const b = group('B', 'groups', [keeperB]);
    const second = assignGroup(first, b);
    await expect(writePracticeRegister(store, assignGroup(empty(), b), [keeperB])).rejects.toThrow();
    await expect(writePracticeRegister(store, second, [])).rejects.toThrow();
    await expect(writePracticeRegister({database: store.database, isReadOnly: true}, second, [keeperB])).rejects.toThrow();
    await expect(writePracticeRegister(store, second, [{...keeperB, displayName: 'FINCH'}])).rejects.toThrow();
    const reserved = {...keeperB, profileId: EVERYDAY_ID};
    await expect(writePracticeRegister(store, assignGroup(first, group('B', 4, [reserved])), [reserved])).rejects.toThrow();
    // A structured-clone failure after the first profile was queued must roll back both aliases.
    const broken = {...keeper('Wren'), invalid: () => null};
    await expect(writePracticeRegister(store, assignGroup(first, group('B', 5, [keeperB, broken])), [keeperB, broken])).rejects.toThrow();
    expect(await store.listProfiles()).toEqual([keeperA]);
    expect(await readPracticeRegister(store.database)).toEqual(first);
  });

  it('schedules the right group per keeper and preserves the whole journey through transfer and release', async () => {
    const store = await open();
    const oak = keeper('Oak'), fir = keeper('Fir'), ivy = keeper('Ivy');
    const up = group('Violet', 9, [oak]);
    const other = group('Indigo', 'ten', [fir]);
    const initial = assignGroup(empty(), up);
    await writePracticeRegister(store, initial, [oak]);
    const next = assignGroup(initial, other);
    await writePracticeRegister(store, next, [fir]);
    await store.putProfile(ivy);
    const {session, job} = await visit(store, oak);
    expect(job.task.intent.selectionReasonCodes).toContain('GROUP_FOCUS');
    expect(job.task.intent.atomId).toBe('mult.fact.9x10');
    expect((await visit(store, fir, 0)).job.task.intent.atomId).toBe('bonds.to10.2plus8');
    expect((await visit(store, ivy)).job.task.intent.selectionReasonCodes).not.toContain('GROUP_FOCUS');
    const record = await session.finish(starbase, job, missionResult(job.task, job.draft, 'number', timing, false));
    const before = await store.loadJourneys(oak.profileId);
    const learner = await store.loadLearner(oak.profileId);
    const transferred = assignGroup(next, {...other, keeperIds: [fir.profileId, oak.profileId], joinedAt: {[oak.profileId]: now + 10}});
    await writePracticeRegister(store, transferred, []);
    expect((await readPracticeGroup(store.database, oak.profileId))?.id).toBe(other.id);
    expect(transferred.groups[0]?.keeperIds).toEqual([]);
    const released = removeGroup(transferred, other.id);
    await writePracticeRegister(store, released, []);
    expect(await readPracticeGroup(store.database, oak.profileId)).toBeNull();
    expect(await store.loadJourneys(oak.profileId)).toEqual(before);
    expect(await store.loadLearner(oak.profileId)).toEqual(learner);
    expect((await store.listProfiles())).toHaveLength(3);
    expect(await store.maxEvidenceSeq(oak.profileId)).toBe(record.seq);
  });

  it.each(['number', 'declined'] as const)('keeps the new focus available after a %s response to an old assignment', async route => {
    const store = await open();
    const pupil = keeper('Finch');
    const initial = group('Willows', 11, [pupil]);
    const register = assignGroup(empty(), initial);
    await writePracticeRegister(store, register, [pupil]);
    const { job } = await visit(store, pupil);
    const date = job.draft.offeredOn!;
    const farm = { ...job.task.intent, selectionReasonCodes: ['choreRequired', 'GROUP_FOCUS'] };
    expect(currentGroupTurn(farm, 11, date, {date})).toBe(farm);
    await writePracticeRegister(store, assignGroup(register, {...initial, focus: 7}), []);
    const active = activeFocus(await readPracticeGroup(store.database, pupil.profileId), pupil.profileId, now);
    for (const turn of [currentGroupTurn(farm, active, date, {date}), currentGroupTurn(farm, null, date, {date}),
      currentGroupTurn(farm, 11, date, {date, groupOffered: true})]) {
      expect(turn.selectionReasonCodes).toEqual(['choreRequired']);
      expect(turn.practiceFocus).toBeUndefined();
      expect(turn.cueItemId).toBe(farm.cueItemId);
    }
    const session = await createJourneySession({profile: pupil, worlds: adventures, clock: fixedClock(now + 2),
      saveStore: store, evidenceStore: new IdbEvidenceStore(store.database), contentVersion: 'test', appVersion: 'test'});
    const saved = session.resume(starbase)!;
    expect(saved.task.canonicalAnswer).toBe(110);
    const record = await session.finish(starbase, saved, missionResult(saved.task, saved.draft, route, timing, true));
    expect(record.selection.reasonCodes).not.toContain('GROUP_FOCUS');
    expect((await store.loadLearner(pupil.profileId))?.practiceDay).toEqual({date, ordinal: 1});
    const next = session.create(starbase, saved.mission)!;
    expect(next.task.intent).toMatchObject({ practiceFocus: 7, selectionReasonCodes: ['GROUP_FOCUS'] });
  });

  it('prunes group and playtime metadata on profile deletion without touching a sibling or the adult desk', async () => {
    const store = await open();
    const a = keeper('Blue'), b = keeper('Green');
    const both = {...group('Birds', 4, [a, b]), joinedAt: {[a.profileId]: now + 1}};
    const before = assignGroup(empty(), both);
    await writePracticeRegister(store, before, [a, b]);
    for (const p of [a, b]) {
      await putMeta(store.database, tablePracticeKey(p.profileId), 11);
      await putMeta(store.database, playtimeKey(p.profileId), 'later');
      const farm = newWorldSave(p.profileId);
      farm.dayState = createSessionDirector({lastDayNumber: () => 0}).startDay(p.profileId);
      await store.saveWorld(farm);
      const {session, job} = await visit(store, p);
      await session.finish(starbase, job, missionResult(job.task, job.draft, 'number', timing, false));
    }
    const desk = emptyLog('2026-01-05');
    await store.saveEveryday(desk);
    await store.deleteProfile(a.profileId);
    expect((await readPracticeRegister(store.database)).groups[0]).toMatchObject({keeperIds: [b.profileId], joinedAt: {}});
    for (const key of [playtimeKey, tablePracticeKey]) {
      expect(await getMeta(store.database, key(a.profileId))).toBeNull();
      expect(await getMeta(store.database, key(b.profileId))).toBeTruthy();
    }
    expect(await store.loadJourneys(a.profileId)).toBeNull();
    expect(await store.loadJourneys(b.profileId)).toBeTruthy();
    expect(await store.loadWorld(a.profileId)).toBeNull();
    expect(await store.maxEvidenceSeq(a.profileId)).toBe(-1);
    expect(await store.loadWorld(b.profileId)).toBeTruthy();
    expect(await store.maxEvidenceSeq(b.profileId)).toBe(0);
    expect(await store.loadEveryday()).toEqual(desk);
    expect(await store.listProfiles()).toEqual([b]);
    await expect(writePracticeRegister(store, assignGroup(before, both), [])).rejects.toThrow();
  });

  it('uses actual delivered facts and outcomes for the current keeper and assignment window', async () => {
    const store = await open();
    const a = keeper('Bee');
    const practice = group('Hive', 9, [a]);
    await writePracticeRegister(store, assignGroup(empty(), practice), [a]);
    const {session, job} = await visit(store, a);
    const row = await session.finish(starbase, job, missionResult(job.task, job.draft, 'number', timing, false));
    const at = now + 10;
    const show = (record = row, selected = practice) => groupExample(selected, a.profileId, [record], at);
    expect(show()).toMatchObject({status: 'direct', world: 'Starbase'});
    const personal = await readMathsMap([row], a.profileId, at);
    expect(show()).toMatchObject({description: personal.get(job.task.intent.atomId)?.description});
    expect(show({...row, support: {...row.support, usedManipulative: true}}).status).toBe('pieces');
    expect(show({...row, support: {...row.support, assistLevel: 1}}).status).toBe('help');
    expect(show({...row, response: {...row.response, selfCorrected: true}}).status).toBe('retry');
    expect(show({...row, response: {...row.response, completionState: 'declined'}}).status).toBe('some');
    expect(show({...row, response: {...row.response, scored: false}}).status).toBe('practice');
    expect(show({...row, profileId: 'another'}).status).toBe('none');
    expect(show({...row, timestamp: at + 1}).status).toBe('none');
    expect(show(row, {...practice, joinedAt: {[a.profileId]: at}}).status).toBe('none');
    expect(show(row, {...practice, until: row.timestamp}).status).toBe('none');
    expect(show({...row, task: {...row.task, question: {...row.task.question!, expression: '5 * 4', answer: 20}}}).status).toBe('other');
    expect(show({...row, task: {...row.task, question: {...row.task.question!, expression: '18 / 2', answer: 9}}}).status).toBe('other');
    const two = {...row, response: {...row.response, firstResponse: 2, finalResponse: 2}};
    expect(show({...two, task: {...row.task, question: {...row.task.question!, expression: '18 / 9', answer: 2}}}).status).toBe('direct');
    expect(show({...two, task: {...row.task, question: {...row.task.question!, expression: '10 - 8', answer: 2}}},
      {...practice, focus: 'ten'}).status).toBe('direct');
  });

  it('registers and lints every label', () => {
    expect(lintCatalogue(practiceGroups)).toEqual([]);
    for (const key of Object.keys(practiceGroups)) expect(t(key)).not.toContain('⟦');
  });
});

it('shares anonymous copies only within an opted-in group, independently of its maths focus',async()=>{
  const store=await open();
  const keepers=[keeper('Wren'),keeper('Robin'),keeper('Rook')];
  const [a,b,c]=keepers.map(k=>k.profileId) as [string,string,string];
  const oak={...group('Oak',9,keepers.slice(0,2)),individualPlans:true,shelf:[]};
  await writePracticeRegister(store,assignGroup(empty(),oak),keepers.slice(0,2));
  expect(activeFocus(await readPracticeGroup(store.database,a),a,now)).toBeNull();
  await Promise.all([shareCopy(store,a,'oak','beans'),shareCopy(store,b,'oak','beans')]);
  const d={tank:true,paint:3,stripe:false};
  await shareCopy(store,a,'oak',d);
  expect((await readPracticeGroup(store.database,b))?.shelf).toEqual(['beans',d]);
  await expect(shareCopy(store,c,'oak','flowers')).rejects.toThrow();
  const updated=await readPracticeRegister(store.database);
  await writePracticeRegister(store,assignGroup(updated,group('Oak',9,keepers.slice(0,2))),[]);
  await expect(shareCopy(store,b,'oak','flowers')).rejects.toThrow();
  expect((await readPracticeGroup(store.database,a))?.shelf).toBeUndefined();
});
