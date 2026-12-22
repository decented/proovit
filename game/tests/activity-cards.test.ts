import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { expect, it } from 'vitest';
import { activityCards, activityMilestones, cleanActivityCards } from '@app/adventures/activityCards';
import { emptyJourney, isJourneyLog } from '@app/adventures/state';
import { createJourneySession } from '@app/adventures/session';
import { defaultPreferences } from '@app/accessibility/prefs';
import { IdbSaveStore } from '@app/persistence/saveStore';
import { IdbEvidenceStore } from '@app/persistence/evidenceStore';
import { newWorldSave } from '@app/game';
import { fixedClock } from '@core/clock';
import { freshRailway, setRoute, depart, arrive } from '@core/session/railway';
import { adventures } from '../src/worlds';
import { t } from '@content/strings';

it('links the sixteen optional activities and ignores malformed optional collection data', () => {
  expect(activityCards.map(card => [card.href, t(card.key)])).toEqual([
    ['../activities/farm.pdf', 'Farm biscuit kitchen'],
    ['../activities/farm2.pdf', 'The bean stall'],
    ['../activities/factory.pdf', 'Robot route makers'],
    ['../activities/factory2.pdf', 'Bolt box puzzles'],
    ['../activities/railway.pdf', 'The picnic train'],
    ['../activities/railway2.pdf', 'Pack the wagons'],
    ['../activities/village.pdf', 'Village sharing garden'],
    ['../activities/village2.pdf', 'Flags for the square'],
    ['../activities/builders.pdf', 'Build a paper bridge'],
    ['../activities/builders2.pdf', 'The raft workshop'],
    ['../activities/wildwood.pdf', 'Wildwood pond keepers'],
    ['../activities/wildwood2.pdf', 'A trail of pawprints'],
    ['../activities/power.pdf', 'Save the fair lights'],
    ['../activities/power2.pdf', 'Bumble’s flower beds'],
    ['../activities/moon.pdf', 'Moon glider trials'],
    ['../activities/moon2.pdf', 'The Moon garden'],
  ]);
  expect(cleanActivityCards(['moon2', 'missing', 'farm', 'farm'])).toEqual(['farm', 'moon2']);
  expect(cleanActivityCards({ farm: true })).toEqual([]);
  expect(isJourneyLog({ ...emptyJourney('kit'), activityCards: 'old-data' })).toBe(true);
});

it('does not discover from visits, drafts, another keeper or shared gifts', () => {
  const farm = newWorldSave('other');
  farm.careMornings = { count: 1, lastDate: '2026-12-21' };
  const log = emptyJourney('kit');
  log.valley = { 'moon-base': { jobs: 0, gifts: 9, data: {} } };
  log.worlds['robot-factory'] = { completed: 0, visits: {}, playDays: { '2026-12-21': 10000 } };
  expect(activityMilestones(log, farm)).toEqual([]);
  expect(activityMilestones(log, { ...farm, profileId: 'kit' })).toEqual(['farm']);
  log.railway = arrive(depart({ ...setRoute(freshRailway(), 'factory'), green: true }));
  expect(activityMilestones(log)).toEqual(['railway']);
  log.valley['moon-base']!.jobs = 2;
  expect(activityMilestones(log)).toEqual(['railway', 'moon', 'moon2']);
});

it('preserves optional cards with each keeper’s actual journey and restores them on reload', async () => {
  const store = await IdbSaveStore.open({
    factory: new IDBFactory(),
    tabGuard: { isReadOnly: false, subscribe: () => () => {}, dispose() {} },
  });
  const clock = fixedClock(Date.UTC(2026, 11, 21));
  const profile = { profileId: 'kit', displayName: 'Kit', farmName: 'Orchard', avatarSeed: 3, createdAtUtc: clock.nowUtcMs(), settings: defaultPreferences() };
  const sibling = { ...profile, profileId: 'sam', displayName: 'Sam' };
  const visit = (keeper = profile) => createJourneySession({
    profile: keeper, clock, saveStore: store, evidenceStore: new IdbEvidenceStore(store.database),
    appVersion: 'test', contentVersion: 'test', worlds: adventures,
  });
  try {
    let session = await visit();
    expect(session.collectedActivities()).toEqual([]);
    expect(await store.listProfiles()).toEqual([]);
    expect(await store.loadJourneys(profile.profileId)).toBeNull();
    await store.putProfile(profile);
    await store.putProfile(sibling);
    await session.saveProject('builders-yard', { data: { bridge: 'kept' }, gifts: 1, jobs: 1 });
    expect(session.activityMilestones()).toEqual(['builders']);
    await session.collectActivities(session.activityMilestones());
    await session.collectActivities(['moon2']);
    await session.collectActivities(['moon2']);
    session = await visit();
    expect(session.collectedActivities()).toEqual(['builders', 'moon2']);
    expect(session.project('builders-yard')).toEqual({ data: { bridge: 'kept' }, gifts: 1, jobs: 1 });
    const other = await visit(sibling);
    expect(other.collectedActivities()).toEqual([]);
    expect(other.activityMilestones()).toEqual([]);
    expect(await store.loadJourneys(sibling.profileId)).toBeNull();
  } finally { store.close(); }
});
