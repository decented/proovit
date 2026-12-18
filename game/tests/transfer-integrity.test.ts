import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import { defaultPreferences } from '@app/accessibility/prefs';
import { buildQuestion, canPose, restoreQuestion, type Question } from '@app/adventures/questions';
import { missionResult, type AnswerRoute } from '@app/adventures/result';
import { createJourneySession, type JourneySession } from '@app/adventures/session';
import { putMeta, tablePracticeKey } from '@app/persistence/db';
import { IdbEvidenceStore } from '@app/persistence/evidenceStore';
import { IdbSaveStore } from '@app/persistence/saveStore';
import { worldPractice } from '@app/shell/parent/worldPractice';
import { DAY_MS, fixedClock } from '@core/clock';
import { independentSource, physicalAction } from '@core/evidence/transfer';
import { computeMasteryState } from '@core/scheduler/stability';
import type { EvidenceRecord } from '@core/types';
import { adventures } from '../src/worlds';
import type { Adventure } from '../src/worlds/contract';
import { dinosaurExpedition } from '../src/worlds/dinosaur-expedition';
import { dragonAcademy } from '../src/worlds/dragon-academy';
import { monsterHotel } from '../src/worlds/monster-hotel';
import { railwayIsland } from '../src/worlds/railway-island';
import { starbase } from '../src/worlds/starbase';

const profileId = 'transfer-tests';
const start = 1_780_000_000_000;
const timing = {
  decisionMs: 1000, executionMs: 1200, excludedMs: 0, interactionDemand: 'tap' as const,
  renderReadyAt: 0, firstActionAt: 1000, submittedAt: 2200, interrupted: false, backgroundMs: 0,
};
const stores: IdbSaveStore[] = [];
afterEach(() => stores.splice(0).forEach(s => s.close()));

async function project(subject: 'product' | 'count' = 'product') {
  const saveStore = await IdbSaveStore.open({
    factory: new IDBFactory(), tabGuard: { isReadOnly: false, subscribe: () => () => {}, dispose: () => {} },
  });
  stores.push(saveStore);
  const clock = fixedClock(start);
  const profile = { profileId, displayName: 'Ari', farmName: 'Oak', avatarSeed: 2,
    createdAtUtc: start, settings: defaultPreferences() };
  await saveStore.putProfile(profile);
  if (subject === 'product') await putMeta(saveStore.database, tablePracticeKey(profileId), 9);
  const evidenceStore = new IdbEvidenceStore(saveStore.database);
  const open = () => createJourneySession({ profile, saveStore, evidenceStore, clock,
    worlds: adventures, appVersion: 'tests', contentVersion: 'tests' });
  const session = await open();
  const station = starbase.missions.find(m => m.id === (subject === 'product' ? 'array' : 'launch'))!;
  const first = subject === 'product' ? session.create(starbase, station)!
    : buildQuestion(starbase, station, {
      atomId: 'counting.cardinality.to5', cueItemId: 'counting.cardinality.to5#count',
      familyId: 'fam.counting.cardinality.to5', promptForm: 'count', targetRepresentation: 'pictorial',
      stage: 'M0', purpose: 'new', contextNovelty: 'new-values', selectionReasonCodes: ['NEW_ITEM'],
      isBridgeItem: false, isDelayedCheck: false, predictedRecall: null, previousIntervalSeconds: null,
      schedulerReason: 'introductory count',
    }, 32, [])!;
  const source = await finish(session, starbase, first, 'number');
  expect(source.task.constructId).toBe(subject === 'product' ? 'equal-groups' : 'count');
  return { open, session, source, saveStore, clock };
}

async function finish(session: JourneySession, world: Adventure, q: Question, route: AnswerRoute,
  resumed = false) {
  const draft = route === 'number' ? { ...q.draft, modes: ['keyboard' as const], draft: String(q.task.canonicalAnswer) }
    : { ...q.draft, usedManipulative: true, modes: ['tapToPlace' as const] };
  await session.draft(world, draft);
  return session.finish(world, q, missionResult(q.task, draft, route, timing, resumed));
}

function report(source: EvidenceRecord, row: EvidenceRecord) {
  return worldPractice([source, row], profileId, start, row.timestamp).applications;
}

describe('integrity of cross-world evidence', () => {
  it('keeps a first encounter on the base channel, then looks past a change of theme', async () => {
    const { source, saveStore, session } = await project('count');
    expect(source.task.transferDistance).toBe('none');
    const learner = (await saveStore.loadLearner(profileId))!;
    const channels = learner.atoms[source.task.atomIds[0]!]!.channels;
    expect(channels.transferNear).toBeUndefined();
    expect(channels.conceptVisual?.effectiveEvidence).toBeGreaterThan(0);
    // Brushing each fossil has the same action as marking each fuel cell.
    // Measuring the length of a trackway requires a genuinely different action.
    expect(session.invitation(dinosaurExpedition)?.mission.id).toBe('trail');
  });

  it('recognises identical physical operations even when older action ids use different words', () => {
    for (const [relation, a, b] of [
      ['count', 'brush-each', 'mark-each'], ['count', 'flip-one', 'pour-one'],
      ['addition', 'brush-each', 'fill-spaces'], ['grouping', 'bind-cluster', 'arrange-tables'],
      ['grouping', 'fill-trays', 'bind-cluster'], ['equal-sharing', 'equal-sharing', 'one-to-each'],
    ] as const) expect(physicalAction(a, relation)).toBe(physicalAction(b, relation));
  });

  it('keeps typed practice on the same fact without counting a new action or a tap latency', async () => {
    const { source, saveStore, session } = await project();
    const next = session.invitation(monsterHotel)!;
    const row = await finish(session, monsterHotel, next, 'number');
    expect(row.task).toMatchObject({ equivalenceKey: source.task.equivalenceKey, cueItemId: source.task.cueItemId,
      transferDistance: 'none', contextChange: 'surface-variant' });
    expect(row.support.usedManipulative).toBe(false);
    expect(report(source, row)).toMatchObject([{ kind: 'practice' }]);
    const learner = (await saveStore.loadLearner(profileId))!;
    expect(learner.atoms[next.task.intent.atomId]?.channels.transferNovel).toBeUndefined();
    expect(row.task.interactionDemand).toBe('number-entry');
    expect(learner.latencyBaselines['number-entry']?.n).toBe(2);
    expect(learner.latencyBaselines.tap).toBeUndefined();
  });

  it('requires a different action and never chains probes or claims mastery after a short interval', async () => {
    const { source, session, saveStore } = await project();
    expect(session.invitation(dragonAcademy)).toBeNull();
    expect(session.invitation(railwayIsland)).toBeNull();
    const q = session.invitation(monsterHotel)!;
    const row = await finish(session, monsterHotel, q, 'physical');
    expect(row.task).toMatchObject({ transferDistance: 'cross-context', contextChange: 'changed-action' });
    expect(independentSource(row)).toBeNull();
    expect(report(source, row)).toMatchObject([{ kind: 'immediate' }]);
    expect(await saveStore.loadItemStates(profileId)).toMatchObject([
      { cueItemId: source.task.cueItemId, masteryState: 'learning', unhintedSuccessDates: [] },
    ]);
  });

  it('rechecks the review interval after a saved probe and an intervening answer in another world', async () => {
    const { source, open, session, saveStore, clock } = await project();
    clock.advance(3 * DAY_MS);
    const saved = session.invitation(monsterHotel)!;
    await session.draft(monsterHotel, { ...saved.draft, pieces: [0], usedManipulative: true });
    const other = session.invitation(dinosaurExpedition)!;
    const later = await finish(session, dinosaurExpedition, other, 'physical');
    expect(report(source, later)).toMatchObject([{ kind: 'later' }]);
    const again = await open();
    const resumed = again.resume(monsterHotel)!;
    expect(resumed.draft.pieces).toEqual([0]);
    const repeat = await finish(again, monsterHotel, resumed, 'physical', true);
    expect(repeat.selection).toMatchObject({ previousIntervalSeconds: 0,
      lowEvidentialWeight: true, delayedRecallOpportunity: false, longDelay: false });
    expect(report(source, repeat)).toMatchObject([{ kind: 'immediate' }]);
    const progress = (await saveStore.loadLearner(profileId))!.atoms[saved.task.intent.atomId]!;
    expect(progress.channels.transferNovel?.effectiveEvidence).toBeCloseTo(1.25);
  });

  it.each([false, true])('treats the same fact just shown in a worked example as immediate practice (paused: %s)', async paused => {
    const { source, open, saveStore, clock } = await project();
    clock.advance(3 * DAY_MS);
    const visit = await open();
    const example = visit.invitation(dinosaurExpedition)!;
    const worked = await finish(visit, dinosaurExpedition, {
      ...example, draft: { ...example.draft, hints: [
        { stage: 3, atMs: clock.monotonicMs(), requested: true, kind: 'concept' },
      ] },
    }, 'worked');
    expect(worked.response.scored).toBe(false);
    expect(worked.support.workedSolutionShown).toBe(true);
    expect(await saveStore.loadItemStates(profileId)).toMatchObject([
      { reviewCount: 1, lastScoredReviewAt: source.timestamp, lastTeachingAt: worked.timestamp },
    ]);
    clock.advance(5_000);
    const next = await open();
    const probe = next.invitation(monsterHotel)!;
    expect(probe.task.equivalenceKey).toBe(worked.task.equivalenceKey);
    if (paused) {
      await next.draft(monsterHotel, probe.draft);
      clock.advance(3 * DAY_MS);
    }
    const session = paused ? await open() : next;
    const row = await finish(session, monsterHotel, paused ? session.resume(monsterHotel)! : probe, 'physical', paused);
    expect(row.selection).toMatchObject({ previousIntervalSeconds: 5, lowEvidentialWeight: true,
      delayedRecallOpportunity: false, longDelay: false });
    expect(report(source, row)).toMatchObject([{ kind: 'immediate' }]);
    const [item] = await saveStore.loadItemStates(profileId);
    expect(item!.unhintedSuccessDates).toEqual([]);
    expect(item!.recentOutcomes.at(-1)?.recallGapMs).toBe(5_000);
  });

  it('keeps a genuine delay when the intervening invitation was declined', async () => {
    const { source, session, clock } = await project();
    clock.advance(3 * DAY_MS);
    await finish(session, dinosaurExpedition, session.invitation(dinosaurExpedition)!, 'declined');
    clock.advance(5_000);
    const row = await finish(session, monsterHotel, session.invitation(monsterHotel)!, 'physical');
    expect(row.selection.previousIntervalSeconds).toBe(3 * DAY_MS / 1000 + 5);
    expect(report(source, row)).toMatchObject([{ kind: 'later' }]);
  });

  it('does not earn a delayed mastery date by leaving an immediate question open', async () => {
    const { session, open, saveStore, clock } = await project();
    const saved = session.invitation(monsterHotel)!;
    await session.draft(monsterHotel, saved.draft);
    clock.advance(16 * DAY_MS);
    const again = await open();
    const row = await finish(again, monsterHotel, again.resume(monsterHotel)!, 'physical', true);
    expect(row.selection).toMatchObject({ lowEvidentialWeight: true, delayedRecallOpportunity: false });
    const [item] = await saveStore.loadItemStates(profileId);
    expect(item!.unhintedSuccessDates).toEqual([]);
    // Two genuine delayed answers and this saved one cannot provide the
    // three delayed successes required to reach consolidating.
    const previous = [0, 1, 2].map(days => ({
      atUtc: start + days * DAY_MS, scored: true, hinted: false, independent: true, correct: true,
    }));
    expect(computeMasteryState({ ...item!, stabilityDays: 8,
      recentOutcomes: [...previous, item!.recentOutcomes.at(-1)!] })).toBe('learning');
  });

  it('rejects an otherwise valid draft which would overwrite a different cue', async () => {
    const { session } = await project();
    const { draft } = session.invitation(monsterHotel)!;
    expect(restoreQuestion(monsterHotel, { ...draft,
      intent: { ...draft.intent, cueItemId: 'counting.cardinality.to5#story' } })).toBeNull();
  });

  it('drops an obsolete reference without losing pieces or seeding another invitation', async () => {
    const { session, open } = await project();
    const q = session.invitation(monsterHotel)!;
    await session.draft(monsterHotel, { ...q.draft, pieces: [0],
      source: { ...q.draft.source!, mechanicId: 'obsolete-action' } });
    const again = await open();
    const resumed = again.resume(monsterHotel)!;
    expect(resumed.task.probeSource).toBeUndefined();
    expect(resumed.draft.pieces).toEqual([0]);
    const row = await finish(again, monsterHotel, resumed, 'physical', true);
    expect(row.task.transferDistance).toBe('none');
    expect(independentSource(row)).toBeNull();
  });

  it('does not treat an inconsistent saved claim as independent transfer in a family note', async () => {
    const { session, source } = await project();
    const row = await finish(session, monsterHotel, session.invitation(monsterHotel)!, 'physical');
    const { task } = row;
    for (const bad of [
      { ...row, support: { ...row.support, usedManipulative: false } },
      { ...row, task: { ...task, mechanicId: source.task.mechanicId } },
      { ...row, task: { ...task, question: { ...task.question!, expression: '1 * 1' } } },
      { ...row, task: { ...task, familyId: 'different-family' } },
    ]) {
      expect(report(source, bad).every(a => a.kind === 'practice')).toBe(true);
    }
  });

  it('requires an actual derivation to practise a strategy', () => {
    for (const strategy of ['strategy.skip-count', 'strategy.mult.distribute', 'strategy.bonds.derive-tens']) {
      expect(adventures.flatMap(w => w.missions).filter(m => canPose(m, strategy))).toEqual([]);
    }
  });
});
