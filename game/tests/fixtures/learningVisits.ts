import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { expect } from 'vitest';
import { defaultPreferences } from '@app/accessibility/prefs';
import { createJourneySession, type JourneySession } from '@app/adventures/session';
import { newWorldSave } from '@app/game';
import { STORES, transactionDone } from '@app/persistence/db';
import { IdbEvidenceStore } from '@app/persistence/evidenceStore';
import { IdbSaveStore } from '@app/persistence/saveStore';
import { fixedClock } from '@core/clock';
import { initItemState } from '@core/scheduler/stability';
import { createSessionDirector } from '@core/session/director';
import type { Profile } from '@core/types';
import { adventures } from '../../src/worlds';
import type { ProjectPlace, PlaceGame } from '../../src/worlds/valley/contract';
import { disposeScene } from '../../src/worlds/valley/stage';

const at = Date.UTC(2026, 11, 20, 12);
export const profile: Profile = {
  profileId: 'farm-keeper',
  displayName: 'Kit',
  farmName: 'Orchard',
  createdAtUtc: at,
  avatarSeed: 3,
  settings: defaultPreferences(),
};
export const otherProfile = { ...profile, profileId: 'other-keeper' };

export async function learningVisits() {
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
  const visit = (keeper = profile, elapsedMs = 0) =>
    createJourneySession({
      profile: keeper,
      clock: fixedClock(at + elapsedMs),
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
export function play(session: JourneySession, place: ProjectPlace, game: PlaceGame) {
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
        outcome?.check,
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
