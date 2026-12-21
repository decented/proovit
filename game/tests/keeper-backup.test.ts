import { newWorkshop, keepBuild } from '@core/session/factory';
import { freshYard, swapStations } from '@core/session/factoryYard';
import { projectsState } from '@core/session/factoryProjects';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { seal, unseal } from '@app/backup/file';
import { parseSnapshot, restoreCopy, snapshot } from '@app/backup/snapshot';
import { createJourneySession } from '@app/adventures/session';
import { missionResult } from '@app/adventures/result';
import { EVERYDAY_ID, emptyLog } from '@app/everyday/state';
import { newWorldSave } from '@app/game';
import * as ids from '@app/ids';
import { getMeta, putMeta, tablePracticeKey } from '@app/persistence/db';
import { IdbEvidenceStore } from '@app/persistence/evidenceStore';
import { playtimeKey } from '@app/persistence/practiceRegister';
import { IdbSaveStore } from '@app/persistence/saveStore';
import { createKeeperProfile } from '@app/shell/defaults';
import { fixedClock } from '@core/clock';
import { createSessionDirector } from '@core/session/director';
import { LatencyRecorder } from '@ui/minigames/shared/latency';
import { starbase } from '../src/worlds/starbase';

const at = Date.UTC(2026, 11, 18, 12);
const clock = fixedClock(at);
let store: IdbSaveStore;
let target: IdbSaveStore;
const keeper = createKeeperProfile('Holly', 'Orchard', at);
const id = keeper.profileId;

async function open() {
  return IdbSaveStore.open({ factory: new IDBFactory(), tabGuard: {
    isReadOnly: false, subscribe: () => () => {}, dispose() {},
  } });
}

function visit(saveStore: IdbSaveStore, profile = keeper) {
  return createJourneySession({ profile, saveStore, evidenceStore: new IdbEvidenceStore(saveStore.database),
    appVersion: 'test', contentVersion: 'test', worlds: [starbase], clock });
}

async function play() {
  const farm = newWorldSave(id);
  farm.dayState = createSessionDirector({ lastDayNumber: () => 4 }).startDay(id, clock.localDate());
  farm.wallet.balanceMinor = 503;
  await store.saveWorld(farm);
  const session = await visit(store);
  const job = session.create(starbase, starbase.missions[0]!)!;
  await session.draft(starbase, job.draft);
  const timing = new LatencyRecorder(clock.monotonicMs, job.task.interactionDemand);
  timing.markRenderReady();
  await session.finish(starbase, job, missionResult(job.task, job.draft, 'number', timing.build(), false));
  const other = session.create(starbase, starbase.missions[1]!)!;
  await session.draft(starbase, { ...other.draft, draft: '2', pieces: [0], misses: 1, firstResponse: 2 });
  await session.favourite('starbase');
  await putMeta(store.database, tablePracticeKey(id), 11);
  await putMeta(store.database, playtimeKey(id), { minutes: 15 });
  return snapshot(store, id, at);
}

beforeEach(async () => {
  store = await open();
  target = await open();
  await store.putProfile(keeper);
});
afterEach(() => { target.close(); store.close(); vi.restoreAllMocks(); });

describe('one-keeper encrypted files', () => {
  it('restores a garage, a rearranged yard, a parade and a half-finished repair trip together', async () => {
    const projects = projectsState();
    projects.parade.installed = { ...projects.parade.draft, motion: 'pairs' };
    const session = await visit(store);
    await session.saveWorkshop({
      ...keepBuild({ ...newWorkshop(), paint: 3, wheels: 4, commands: ['left'] }),
      yard: {
        ...swapStations(freshYard(), 'garden', 'train'), order: 'packed', dusk: true, projects,
        trail: { trip: 2, x: 6, z: -5, helped: ['orchard'] },
      },
    });
    await session.saveVillage({site:'parts', displays:{seeds:2,parts:1,produce:3}});
    await session.saveRailway({...session.railway(), at:'village', route:'farm', to:'farm', green:true,
      cargo:{kind:'seeds',count:3}});
    const file = await seal(JSON.stringify(await snapshot(store, id, at)));
    const decoded = parseSnapshot(await unseal(file.data, file.code));
    const copy = await restoreCopy(target, decoded, 'Oak');
    const restored = await visit(target, copy);
    expect(restored.workshop()).toEqual(session.workshop());
    expect(restored.village()).toEqual(session.village());
    expect(restored.railway()).toEqual(session.railway());
    await restored.saveWorkshop(newWorkshop());
    expect((await visit(store)).workshop().garage).toHaveLength(1);
  });

  it('carries a moved pen, path and turned decoration into the restored farm', async () => {
    const farm = newWorldSave(id);
    farm.dayState = createSessionDirector({ lastDayNumber: () => 0 }).startDay(id, clock.localDate());
    farm.farmLayout!.homes.goat = { x: -15, z: 4 };
    farm.farmLayout!.paths.push({ from: { x: -10, z: 11 }, to: { x: 5, z: 11 } });
    farm.inventory.placedItems = [{ itemId: 'farm-sign', instanceId: 's', x: 21, z: 4, rot: Math.PI / 4 }];
    await store.saveWorld(farm);
    const file = await seal(JSON.stringify(await snapshot(store, id, at)));
    const decoded = parseSnapshot(await unseal(file.data, file.code));
    const copy = await restoreCopy(target, decoded, 'Cedar');
    const restored = await target.loadWorld(copy.profileId);
    expect(restored?.farmLayout).toEqual(farm.farmLayout);
    expect(restored?.inventory.placedItems).toEqual(farm.inventory.placedItems);
    decoded.farm!.farmLayout!.paths[0]!.to.x = 2000;
    expect(() => parseSnapshot(JSON.stringify(decoded))).toThrow();
  });

  it('uses a fresh code for every file and rejects wrong codes, changed bytes and incomplete files', async () => {
    const body = JSON.stringify(await snapshot(store, id, at));
    const a = await seal(body);
    const b = await seal(body);
    expect(a.code === b.code).toBe(false);
    expect(a.data).not.toEqual(b.data);
    expect(new TextDecoder().decode(a.data)).not.toContain('Orchard');
    expect(await unseal(a.data, a.code.toLowerCase().replaceAll('-', ' '))).toBe(body);
    await expect(unseal(a.data, b.code)).rejects.toThrow();
    await expect(unseal(a.data.slice(0, -1), a.code)).rejects.toThrow();
    await expect(unseal(a.data.slice(0, 3), a.code)).rejects.toThrow();
    for (const i of [0, 7, 8, 20, a.data.length - 1]) {
      const corrupted = a.data.slice();
      corrupted[i] = corrupted[i]! ^ 1;
      await expect(unseal(corrupted, a.code)).rejects.toThrow();
    }
  });

  it('remaps a farm, wallet, learning history, favourite and paused world to a fresh playable identity', async () => {
    const original = await play();
    const file = await seal(JSON.stringify(original));
    const decoded = parseSnapshot(await unseal(file.data, file.code));
    const copy = await restoreCopy(target, decoded, 'Oak');
    const next = copy.profileId;
    expect(next).not.toBe(id);
    expect(copy.displayName).toBe('Oak');
    expect((await target.loadWorld(next))?.wallet.balanceMinor).toBe(503);
    expect((await target.loadWorld(next))?.dayState.dayNumber).toBe(5);
    expect((await target.loadLearner(next))?.atoms).toEqual(original.learner!.atoms);
    expect(await target.loadItemStates(next)).toMatchObject([{ profileId: next }]);
    expect(await getMeta(target.database, tablePracticeKey(next))).toBe(11);
    expect(await getMeta(target.database, playtimeKey(next))).toEqual({ minutes: 15 });
    const resumed = await visit(target, copy);
    expect(resumed.cover()).toBe('starbase');
    const task = resumed.resume(starbase)!;
    expect(task.draft).toMatchObject({ draft: '2', firstResponse: 2, misses: 1 });
    expect(resumed.recent()).toMatchObject([{ profileId: next, seq: 0 }]);
    const timing = new LatencyRecorder(clock.monotonicMs, task.task.interactionDemand);
    timing.markRenderReady();
    const event = await resumed.finish(starbase, task, missionResult(task.task, task.draft, 'number', timing.build(), true));
    expect(event.seq).toBe(1);
    expect(event.profileId).toBe(next);
    expect(await store.maxEvidenceSeq(id)).toBe(0);
    expect(await store.listProfiles()).toEqual([keeper]);
  });

  it('leaves other keepers, the register, adult practice and all household metadata outside the file', async () => {
    const other = createKeeperProfile('Different keeper', 'Birch', at);
    await store.putProfile(other);
    await store.saveEveryday({ ...emptyLog(clock.localDate()), last: 'everyday.discount' });
    for (const key of ['practiceGroup', 'parentPinHash', 'aiConfig', 'valuePledge']) {
      await putMeta(store.database, key, { sentinel: 'private-household-value' });
    }
    const raw = JSON.stringify(await snapshot(store, id, at));
    expect(raw).not.toMatch(/Different keeper|Birch|private-household-value|everyday\.discount/);
    await expect(snapshot(store, EVERYDAY_ID, at)).rejects.toThrow();
    const saved = parseSnapshot(raw);
    await restoreCopy(target, saved, 'Oak');
    expect(await target.loadEveryday()).toBeNull();
    expect(await getMeta(target.database, 'practiceGroup')).toBeNull();
    expect(await getMeta(target.database, 'parentPinHash')).toBeNull();
  });

  it('rejects malformed content, non-keeper rows, future versions and duplicate sequences before writing', async () => {
    const s = await play();
    for (const invalid of [
      { ...s, version: 2 }, { ...s, evidence: [...s.evidence, ...s.evidence] },
      { ...s, keeper: { ...keeper, profileId: EVERYDAY_ID } },
      { ...s, learner: { ...s.learner, profileId: 'unrelated' } },
      ...[
        { date: '2026-02-30' }, { date: '2026-12-04', ordinal: -1 },
        { date: '2026-12-04', groupOffered: 'yes' }, { date: '2026-12-04', rested: ['not-a-focus'] },
      ].map(practiceDay => ({ ...s, learner: { ...s.learner, practiceDay } })),
      { ...s, journeys: { ...s.journeys, worlds: [] } },
      { ...s, farm: { ...s.farm, dayState: { chores: {} } } },
      { ...s, items: [{ ...s.items[0], profileId: 'unrelated' }] },
    ]) expect(() => parseSnapshot(JSON.stringify(invalid))).toThrow();
    expect(() => parseSnapshot('{"__proto__":{}}')).toThrow();
    await expect(restoreCopy({ database: target.database, isReadOnly: true }, s, 'Ash')).rejects.toThrow();
    expect(await target.listProfiles()).toEqual([]);
  });

  it('rolls back every store on a late collision, keeping the destination and original file intact', async () => {
    const s = await play();
    const conflict = 'new-keeper';
    vi.spyOn(ids, 'newId').mockReturnValue(conflict);
    await target.commitOutcome({ ...s.evidence[0]!, profileId: conflict, sessionId: 'earlier' }, null);
    await expect(restoreCopy(target, s, 'Ash')).rejects.toThrow();
    expect(await target.listProfiles()).toEqual([]);
    expect(await target.loadWorld(conflict)).toBeNull();
    expect(await target.loadJourneys(conflict)).toBeNull();
    expect(await target.loadLearner(conflict)).toBeNull();
    expect(await target.loadItemStates(conflict)).toHaveLength(0);
    expect(await getMeta(target.database, tablePracticeKey(conflict))).toBeNull();
    expect(await target.maxEvidenceSeq(conflict)).toBe(0);
    expect(await snapshot(store, id, at)).toEqual(s);
  });
});
