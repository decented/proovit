/** @vitest-environment jsdom */
import 'fake-indexeddb/auto';
import { webcrypto } from 'node:crypto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { createJourneySession } from '@app/adventures/session';
import { missionResult } from '@app/adventures/result';
import { keeperFiles } from '@app/backup';
import { seal } from '@app/backup/file';
import { keeperReport } from '@app/backup/report';
import { parseSnapshot, snapshot } from '@app/backup/snapshot';
import { newWorldSave } from '@app/game';
import { putMeta, tablePracticeKey } from '@app/persistence/db';
import { IdbEvidenceStore } from '@app/persistence/evidenceStore';
import { IdbSaveStore } from '@app/persistence/saveStore';
import { createKeeperProfile } from '@app/shell/defaults';
import { t } from '@content/strings';
import { backup } from '@content/strings/en-GB/backup';
import { fixedClock, localDateIso } from '@core/clock';
import { createSessionDirector } from '@core/session/director';
import { lintCatalogue } from '@core/session/stringLint';
import { LatencyRecorder } from '@ui/minigames/shared/latency';
import { starbase } from '../src/worlds/starbase';

const madeAt = new Date(2022, 5, 11, 12).getTime();
const minute = 60_000;
const clock = fixedClock(madeAt);
const keeper = createKeeperProfile('Maple', 'Glade', madeAt);
const id = keeper.profileId;
let store: IdbSaveStore;

beforeEach(async () => {
  vi.stubGlobal('crypto', webcrypto);
  store = await IdbSaveStore.open({ factory: new IDBFactory(), tabGuard: {
    isReadOnly: false, subscribe: () => () => {}, dispose() {},
  } });
  await store.putProfile(keeper);
});
afterEach(() => {
  store.close();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function played() {
  const farm = newWorldSave(id);
  farm.dayState = createSessionDirector({ lastDayNumber: () => 4 }).startDay(id, clock.localDate());
  farm.wallet.balanceMinor = 508;
  farm.totalsHistory = [{ day: 4, totalMinor: 319 }];
  farm.playHistory = [
    { dayNumber: 4, startedUtc: madeAt - minute * 22, endedUtc: madeAt + minute * 60 },
    { dayNumber: 5, startedUtc: madeAt + minute, endedUtc: madeAt + minute * 42 },
  ];
  farm.purchaseLog = [101, 102, 103, 104, 105].map((priceMinor, index) => ({
    dayNumber: 4, itemId: 'costume-red-cap', kind: 'shop', priceMinor, atUtc: madeAt + index - 3,
  }));
  await store.saveWorld(farm);
  await putMeta(store.database, tablePracticeKey(id), 'bonds-10');
  const session = await createJourneySession({ profile: keeper, saveStore: store,
    evidenceStore: new IdbEvidenceStore(store.database), worlds: [starbase], clock,
    appVersion: 'test', contentVersion: 'test' });
  const job = session.create(starbase, starbase.missions[0]!)!;
  await session.draft(starbase, job.draft);
  const timing = new LatencyRecorder(clock.monotonicMs, job.task.interactionDemand);
  timing.markRenderReady();
  await session.finish(starbase, job, missionResult(job.task, job.draft, 'worked', timing.build(), false));
  const file = await snapshot(store, id, madeAt);
  file.journeys!.worlds.starbase!.playDays = {
    [localDateIso(madeAt)]: 14 * minute,
    [localDateIso(madeAt + 86_400_000)]: 35 * minute,
  };
  return parseSnapshot(JSON.stringify(file));
}

describe('view progress inside a checked keeper file', () => {
  it('uses reviewed catalogue wording', () => {
    expect(lintCatalogue(backup)).toEqual([]);
  });

  it('anchors examples, visits and farm money to the file, never the receiving device', async () => {
    const file = await played();
    const before = JSON.stringify(file);
    const report = await keeperReport(file, vi.fn());
    const text = report.textContent!;
    expect(text).toContain('Progress for Maple');
    expect(text).toContain('5 Jun 2022 – 11 Jun 2022');
    expect(text).toContain('Little Acres · about 20 minutes');
    expect(text).toContain('Starbase · about 15 minutes');
    const question = file.evidence[0]!.task.question!;
    expect(text).toContain(t(question.key, question.slots));
    expect(text.split(t(question.key, question.slots))).toHaveLength(2);
    expect(text).toContain('Practised this activity.');
    expect(text).not.toMatch(/first try|Feels secure/);
    expect(text).toContain('number pairs that make 10');
    expect(text).toContain('£5.08');
    expect(text).toContain('farm day 4');
    expect(text).toContain('£3.19');
    expect(text).not.toContain('£1.05');
    expect(text.indexOf('£1.04')).toBeLessThan(text.indexOf('£1.03'));
    expect(report.querySelector('details li')?.textContent).toContain('Red cap£1.01');
    expect(report.querySelector('input, textarea, a, [contenteditable]')).toBeNull();
    expect(report.querySelectorAll('button')).toHaveLength(1);
    expect(JSON.stringify(file)).toBe(before);
  });

  it('dates the most recent matching practice separately when it predates this week', async () => {
    const file = await played();
    const report = await keeperReport({ ...file, madeAt: madeAt + 10 * 86_400_000 }, vi.fn());
    expect(report.textContent).toContain(t('parent.note.empty'));
    expect(report.textContent).toContain(t('parent.files.recent'));
    const question = file.evidence[0]!.task.question!;
    expect(report.textContent).toContain('11 Jun 2022 · Starbase · ' + t(question.key, question.slots));
    expect(report.textContent).not.toContain('Starbase · about 15 minutes');
  });

  it('shows an empty file without a wallet, household or invented topics', async () => {
    const file = await snapshot(store, id, madeAt);
    const report = await keeperReport(file, vi.fn());
    expect(report.textContent).toContain(t('parent.note.empty'));
    expect(report.textContent).toContain(t('parent.files.noFocus'));
    expect(report.textContent).toContain(t('parent.progress.empty'));
    expect(report.textContent).not.toMatch(/bought|wallet|PIN|group|£|Everyday maths|Glade/i);
  });

  it('omits unsupported question keys, future activity and malformed optional logs', async () => {
    const file = await played();
    const entry = file.evidence[0]!;
    const original = entry.task.question!;
    const old = { ...entry, timestamp: madeAt - 9 * 86_400_000 };
    const unknown = { ...entry, seq: entry.seq + 1,
      task: { ...entry.task, question: { ...original, key: 'unknown.topic' } } };
    const future = { ...entry, seq: entry.seq + 2, timestamp: madeAt + 1 };
    const data = parseSnapshot(JSON.stringify({ ...file, practice: 7, evidence: [old, unknown, future],
      farm: { ...file.farm, playHistory: [null], purchaseLog: [{ itemId: 'raw-id' }], totalsHistory: [] } }));
    const report = await keeperReport(data, vi.fn());
    expect(report.textContent).toContain(t('parent.note.empty'));
    expect(report.textContent).toContain('7 times table');
    expect(report.textContent).not.toMatch(/raw-id|unknown.topic|⟦|NaN|undefined/);
  });

  it('requires a verified preview, never reads the store to view, and restores only on explicit request', async () => {
    const file = await seal(JSON.stringify(await played()));
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const opened = vi.fn();
    const audio = { speak: vi.fn(), speakText: vi.fn(), attachHoldToHear: vi.fn(), cancel: vi.fn() };
    const page = keeperFiles({ selected: null, profiles: [keeper],
      store: { isReadOnly: false, get database() { opened(); return store.database; } },
      nowUtc: () => madeAt + 86_400_000, close: vi.fn(), audio });
    document.body.append(page);
    const action = (key: string) => [...page.querySelectorAll('button')]
      .find(btn => btn.textContent === t('parent.files.' + key));
    const password = page.querySelector<HTMLInputElement>('input[type=password]')!;
    Object.defineProperty(page.querySelector('input[type=file]')!, 'files', {
      value: [{ size: file.data.length, arrayBuffer: async () => file.data.buffer }],
    });
    password.value = 'invalid';
    action('preview')!.click();
    await vi.waitFor(() => expect(page.textContent).toContain(t('parent.files.cannotOpen')));
    expect(action('view')).toBeUndefined();
    password.value = file.code;
    action('preview')!.click();
    await vi.waitFor(() => expect(action('view')).toBeTruthy());
    expect(password.value).toBe('');
    const alias = page.querySelector('input')!;
    alias.value = 'Oak';
    const detachedRestore = action('copy')!;
    action('view')!.click();
    await vi.waitFor(() => expect(page.querySelector('.keeper-report')).toBeTruthy());
    expect(document.activeElement).toBe(page.querySelector('h2'));
    expect(page.querySelector('input, textarea')).toBeNull();
    expect(page.outerHTML).not.toContain(file.code);
    expect(action('copy')).toBeUndefined();
    detachedRestore.click();
    expect(opened).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    expect(audio.speakText).not.toHaveBeenCalled();
    expect(await store.listProfiles()).toHaveLength(1);
    action('backPreview')!.click();
    expect(document.activeElement).toBe(action('view'));
    expect(page.querySelector('input')!.value).toBe('Oak');
    expect(opened).not.toHaveBeenCalled();
    action('copy')!.click();
    await vi.waitFor(() => expect(page.textContent).toContain('Oak is ready'));
    expect(await store.listProfiles()).toHaveLength(2);
  });
});
