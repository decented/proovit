import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { expect, it } from 'vitest';
import { defaultPreferences } from '@app/accessibility/prefs';
import { createJourneySession, type JourneySession } from '@app/adventures/session';
import { newWorldSave } from '@app/game';
import { STORES, transactionDone } from '@app/persistence/db';
import { IdbEvidenceStore } from '@app/persistence/evidenceStore';
import { IdbSaveStore } from '@app/persistence/saveStore';
import { fixedClock } from '@core/clock';
import { initItemState } from '@core/scheduler/stability';
import { createSessionDirector } from '@core/session/director';
import { skills } from '@core/session/practicalSkills';
import type { Profile } from '@core/types';
import { adventures } from '../src/worlds';
import { createBay } from '../src/worlds/valley/bay';
import { craneWeight, restoreBay } from '../src/worlds/valley/bay/save';
import { createMoon } from '../src/worlds/valley/moon';
import { requiredPulses, restoreMoon } from '../src/worlds/valley/moon/model';
import { createPower } from '../src/worlds/valley/power';
import { gridState } from '../src/worlds/valley/power/grid';
import { createWood } from '../src/worlds/valley/wood';
import { restoreWood } from '../src/worlds/valley/wood/model';
import type { Place, PlaceGame } from '../src/worlds/valley/contract';
import { disposeScene } from '../src/worlds/valley/stage';

const at = Date.UTC(2026, 11, 20, 12);
const profile: Profile = {
  profileId: 'farm-keeper',
  displayName: 'Kit',
  farmName: 'Orchard',
  createdAtUtc: at,
  avatarSeed: 3,
  settings: defaultPreferences(),
};
const otherProfile = { ...profile, profileId: 'other-keeper' };

async function setup() {
  const store = await IdbSaveStore.open({
    factory: new IDBFactory(),
    tabGuard: { isReadOnly: false, subscribe: () => () => {}, dispose() {} },
  });
  await store.putProfile(profile);
  await store.putProfile(otherProfile);
  const farm = newWorldSave(profile.profileId);
  farm.dayState = createSessionDirector({ lastDayNumber: () => 5 }).startDay(
    profile.profileId,
    fixedClock(at).localDate(),
  );
  await store.saveWorld(farm);
  // Model an existing farm save with multiplication facts already secure.
  // The practical session must read the normal item store, never a blanket level.
  const tx = store.database.transaction(STORES.items, 'readwrite');
  for (const atomId of ['mult.fact.2x5', 'mult.fact.3x5', 'mult.fact.4x5']) {
    const item = initItemState({
      profileId: profile.profileId,
      cueItemId: atomId + '#numeric',
      familyId: 'fam.' + atomId,
      atomId,
      difficultyDefault: 0.4,
    });
    tx.objectStore(STORES.items).put({ ...item, masteryState: 'secure', reviewCount: 6 });
  }
  await transactionDone(tx);
  const facts = await store.loadItemStates(profile.profileId);
  const visit = (keeper = profile) =>
    createJourneySession({
      profile: keeper,
      clock: fixedClock(at),
      saveStore: store,
      evidenceStore: new IdbEvidenceStore(store.database),
      appVersion: 'test',
      contentVersion: 'test',
      worlds: adventures,
    });
  return { store, visit, facts, farm };
}

// Exercise the same PlaceGame action and outcome contract used by the live player,
// including the real session's queued IndexedDB saves. Recreate the game to revisit.
function play(session: JourneySession, place: Place, game: PlaceGame) {
  let write = Promise.resolve();
  const render = game({
    saved: session.project(place).data,
    gifts: {},
    reduced: true,
    challenge: session.challenge,
    redraw() {},
    change(data, outcome) {
      const previous = session.project(place);
      write = session.saveProject(
        place,
        {
          data: structuredClone(data),
          jobs: previous.jobs + (outcome?.jobs ?? 0),
          gifts: previous.gifts + (outcome?.gifts ?? 0),
        },
        outcome?.skill,
        outcome?.result,
      );
    },
  });
  async function tap(id: string) {
    const frame = render();
    try {
      const target = [...frame.actions, ...(frame.tools ?? [])].find((action) => action.id === id);
      expect(target, id).toBeDefined();
      expect(target!.disabled, id).not.toBe(true);
      target!.run();
      await write;
    } finally {
      disposeScene(frame.scene);
    }
  }
  function actions() {
    const frame = render();
    try {
      return frame.actions.map((action) => action.id);
    } finally {
      disposeScene(frame.scene);
    }
  }
  return { tap, actions, data: () => session.project(place).data };
}

it('preserves fluent farm groups while an unfamiliar crane skill scaffolds, recovers and survives a reload', async () => {
  const { store, visit, facts, farm } = await setup();
  try {
    let session = await visit();
    for (const skill of skills) {
      expect(session.challenge(skill)).toEqual({ level: skill === 'groups' ? 3 : 1, help: false });
    }
    let yard = play(session, 'builders-yard', createBay);
    const saved = () => restoreBay(yard.data());
    async function balance() {
      let job = saved().crane!;
      while (craneWeight(job) < job.load) {
        const step = Math.min(job.load <= 4 ? 3 : 4, job.load - craneWeight(job));
        await yard.tap('bay-weight-' + step);
        job = saved().crane!;
      }
      await yard.tap('bay-crane-test');
    }
    await yard.tap('bay-crane');
    expect(saved().crane?.load).toBe(2);
    await balance();
    await yard.tap('bay-new-crane');
    await balance();
    expect(session.challenge('balance')).toEqual({ level: 2, help: false });
    await yard.tap('bay-hoist-yard');
    await yard.tap('bay-new-crane');
    expect(saved().crane?.load).toBe(8);
    await yard.tap('bay-crane-test');
    expect(session.challenge('balance')).toEqual({ level: 2, help: true });
    await yard.tap('bay-crane-help');
    await yard.tap('bay-crane-test');
    expect(session.challenge('balance')).toEqual({ level: 1, help: true });
    await balance(); // Assisted completion must not promote the learner.
    await yard.tap('bay-new-crane');
    expect(saved().crane?.load).toBe(2);

    session = await visit();
    yard = play(session, 'builders-yard', createBay);
    await yard.tap('bay-crane');
    expect(saved().crane?.load).toBe(2);
    expect(session.challenge('balance')).toEqual({ level: 1, help: true });
    await balance();
    await yard.tap('bay-new-crane');
    await balance();
    expect(session.challenge('balance')).toEqual({ level: 2, help: false });
    expect(saved().loads[1]).toMatchObject({ site: 'yard', moves: 1 });
    expect(session.project('builders-yard')).toMatchObject({ jobs: 5, gifts: 5 });
    expect((await visit()).challenge('balance')).toEqual({ level: 2, help: false });
    expect(session.challenge('groups')).toEqual({ level: 3, help: false });
    expect(await store.loadWorld(profile.profileId)).toEqual(farm);
    expect(await store.loadItemStates(profile.profileId)).toEqual(facts);
    const other = await visit(otherProfile);
    expect(other.challenge('groups')).toEqual({ level: 1, help: false });
    expect(other.challenge('balance')).toEqual({ level: 1, help: false });
    expect(other.project('builders-yard').jobs).toBe(0);
  } finally {
    store.close();
  }
});

it('carries direction practice from woodland paths into a harder fair circuit and retains unrelated beginner skills', async () => {
  const { store, visit } = await setup();
  try {
    const session = await visit();
    const wood = play(session, 'wildwood', createWood);
    await wood.tap('wood-nest');
    expect(restoreWood(wood.data()).nestDraft?.capacity).toBe(3); // matching farm groups transfer
    await wood.tap('wood-back');
    await wood.tap('wood-trail');
    for (let visitNumber = 0; visitNumber < 2; visitNumber++) {
      let draft = restoreWood(wood.data()).trailDraft;
      expect(draft?.legs.length).toBe(2);
      while (draft) {
        await wood.tap('wood-dir-' + draft.legs[draft.leg]!.direction);
        draft = restoreWood(wood.data()).trailDraft;
      }
      if (visitNumber === 0) await wood.tap('wood-trail-repeat');
    }
    expect(session.challenge('direction')).toEqual({ level: 2, help: false });
    const restored = await visit();
    const power = play(restored, 'power-planet', createPower);
    await power.tap('cables');
    expect(power.actions().filter((id) => id.startsWith('circuit-tile-'))).toHaveLength(7);
    await power.tap('circuit-test');
    expect(restored.challenge('direction')).toEqual({ level: 2, help: true });
    await power.tap('circuit-clue');
    await power.tap('circuit-test');
    expect(restored.challenge('direction')).toEqual({ level: 1, help: true });
    // The in-progress circuit is kept intact while the next round can ease back.
    expect(power.actions().filter((id) => id.startsWith('circuit-tile-'))).toHaveLength(7);
    const returningWood = play(await visit(), 'wildwood', createWood);
    await returningWood.tap('wood-pool');
    expect(restoreWood(returningWood.data()).poolDraft).toMatchObject({ target: 4, larger: 2 });
    const another = play(await visit(otherProfile), 'power-planet', createPower);
    await another.tap('cables');
    expect(another.actions().filter((id) => id.startsWith('circuit-tile-'))).toHaveLength(4);
  } finally {
    store.close();
  }
});

it('records battery storage and lunar orbit progress independently for returning keepers', async () => {
  const { store, visit } = await setup();
  try {
    const session = await visit();
    const power = play(session, 'power-planet', createPower);
    const town = () => gridState((power.data() as { town: unknown }).town);
    for (const id of ['solar', 'solar', 'send', 'next', 'wind', 'wind', 'wind', 'send']) await power.tap(id);
    expect(town().stored).toBe(0);
    expect(session.challenge('storage')).toEqual({ level: 2, help: false });
    await power.tap('next');
    expect(town().level).toBe(1); // generation alone is a separate skill
    await power.tap('fusion');
    await power.tap('send');
    await power.tap('next');
    expect(town().level).toBe(2); // harder storage shift

    const returning = await visit();
    const moon = play(returning, 'moon-base', createMoon);
    for (const id of ['launch', 'land-moon', 'orbit']) await moon.tap(id);
    expect(restoreMoon(moon.data()).orbit?.sectors).toBe(4);
    await moon.tap('fire');
    await moon.tap('orbit-hint');
    async function dock() {
      const plan = restoreMoon(moon.data()).orbit!;
      await moon.tap('pulse-' + requiredPulses(plan));
      await moon.tap('fire');
    }
    await dock();
    expect(returning.challenge('orbits')).toEqual({ level: 1, help: true });
    for (let round = 0; round < 2; round++) {
      await moon.tap('new-orbit');
      await dock();
    }
    expect(returning.challenge('orbits')).toEqual({ level: 2, help: false });
    await moon.tap('new-orbit');
    expect(restoreMoon(moon.data()).orbit?.sectors).toBe(6);
    const loaded = await visit();
    expect(loaded.challenge('orbits')).toEqual({ level: 2, help: false });
    expect(loaded.challenge('storage')).toEqual({ level: 2, help: false });
    expect(loaded.challenge('groups')).toEqual({ level: 3, help: false });
    expect(loaded.challenge('area')).toEqual({ level: 1, help: false });
    const other = await visit(otherProfile);
    expect(other.challenge('orbits')).toEqual({ level: 1, help: false });
    expect(other.challenge('storage')).toEqual({ level: 1, help: false });
    expect(other.project('moon-base').jobs).toBe(0);
    expect(other.project('power-planet').jobs).toBe(0);
  } finally {
    store.close();
  }
});
