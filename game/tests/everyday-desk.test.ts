import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import { defaultPreferences } from '@app/accessibility/prefs';
import { answerFor, openDesk, type Example } from '@app/everyday/session';
import { draftDigits, emptyLog, EVERYDAY_ID as id, isEverydayLog } from '@app/everyday/state';
import { IdbSaveStore } from '@app/persistence/saveStore';
import { everydayTopics } from '@content/everyday';
import { gbp } from '@content/currencies';
import { fixedClock, DAY_MS } from '@core/clock';
import { isIndependentSuccess } from '@core/evidence/independence';
import { createEmptyLearnerState } from '@core/learner/learnerModel';
import { LatencyRecorder } from '@ui/minigames/shared/latency';
import { learning } from '@tuning/index';

let saveStore: IdbSaveStore;
let clock: ReturnType<typeof fixedClock>;
const desk = () => openDesk({ clock, saveStore, appVersion: 'test', contentVersion: 'draft' });
function timing() {
  const watch = new LatencyRecorder(clock.monotonicMs, 'number-entry');
  watch.markRenderReady();
  clock.advance(3500);
  watch.markFirstAction();
  clock.advance(2300);
  return watch.build();
}
function fill(example: Example): Example {
  const answer = example.question.task.canonicalAnswer;
  const entry = example.question.entry === 'gbp' ? gbp.format(answer).slice(1) : String(answer);
  return { ...example, draft: { ...example.draft, entry } };
}

beforeEach(async () => {
  clock = fixedClock(Date.UTC(2026, 11, 16, 12));
  saveStore = await IdbSaveStore.open({ factory: new IDBFactory(), tabGuard: {
    isReadOnly: false, subscribe: () => () => {}, dispose() {},
  } });
});
afterEach(() => saveStore.close());

describe('Everyday maths', () => {
  it('accepts the displayed units exactly and never saves pasted free text', async () => {
    const session = await desk();
    const bill = session.open('everyday.bill').question;
    const recipe = session.open('everyday.proportion').question;
    for (const [raw, n] of [['£12.30', 1230], ['.5', 50], ['0,99', 99], ['12', 1200]] as const)
      expect(answerFor(bill, raw)).toBe(n);
    for (const raw of ['1.339', 'x', '1e1', '1,232.12', '−1', '-15', '55555555555555']) {
      expect(answerFor(bill, raw)).toBeNull();
      expect(draftDigits(raw)).toBe('');
    }
    expect(answerFor(recipe, '234')).toBe(234);
    for (const raw of ['2.30', '£200', '10g', '2,0']) expect(answerFor(recipe, raw)).toBeNull();
  });

  it('schedules and records each of the six topics without a keeper or farm', async () => {
    const session = await desk();
    const seen = new Set<string>();
    for (let i = 0; i < everydayTopics.length; i++) {
      const idNext = session.suggestion();
      const example = fill(session.open(idNext));
      await session.save(example);
      const record = await session.finish(example, false, timing());
      seen.add(idNext);
      expect(record).toMatchObject({ profileId: id, dayPhase: 'everyday', gameDay: 1, seq: i,
        task: { worldId: 'everyday', atomIds: [idNext], interactionDemand: 'number-entry', transferDistance: 'none' } });
      expect(isIndependentSuccess(record)).toBe(true);
      expect(session.log().drafts).toEqual({});
    }
    expect(seen.size).toBe(6);
    expect(await saveStore.listProfiles()).toEqual([]);
    expect(await saveStore.loadWorld(id)).toBeNull();
    expect(await saveStore.loadJourneys(id)).toBeNull();
    expect((await saveStore.loadItemStates(id)).length).toBe(6);
    expect(Object.keys((await saveStore.loadLearner(id))!.atoms).sort()).toEqual([...seen].sort());
    clock.advance(3 * DAY_MS);
    const nextDay = await desk();
    const example = fill(nextDay.open(nextDay.suggestion()));
    await nextDay.save(example);
    const review = await nextDay.finish(example, false, timing());
    expect(review.gameDay).toBe(2);
    expect(review.seq).toBe(6);
    expect(review.selection.previousIntervalSeconds).toBeGreaterThanOrEqual(3 * 86400);
  });

  it('restores two documents independently and remembers a first attempt, hint and interruption', async () => {
    const first = await desk();
    const initial = first.open('everyday.bill');
    const changed = { ...initial, draft: { ...initial.draft, entry: '0.09', first: 9, misses: 1, hintAt: 3, replays: 2 } };
    const recipe = first.open('everyday.proportion');
    await Promise.all([first.save(initial), first.save(recipe), first.save(changed)]);
    await first.display('contrast');
    const next = await desk();
    expect(next.suggestion()).toBe('everyday.bill');
    expect(next.log().contrast).toBe(true);
    const resumed = next.open(initial.topic);
    expect(resumed.resumed).toBe(true);
    expect(resumed.question.rows).toEqual(initial.question.rows);
    expect(resumed.draft).toEqual(changed.draft);
    const solved = fill(resumed);
    await next.save(solved);
    const record = await next.finish(solved, false, timing());
    expect(record.response.firstResponse).toBe(9);
    expect(record.support.hints).toHaveLength(1);
    expect(record.interaction.latency.interrupted).toBe(true);
    expect(isIndependentSuccess(record)).toBe(false);
    expect(next.suggestion()).toBe(recipe.topic);
    expect((await saveStore.loadEveryday())?.drafts).toEqual({ [recipe.topic]: recipe.draft });
  });

  it('does not turn time spent away from an open document into a delayed review', async () => {
    const first = await desk();
    const bill = fill(first.open('everyday.bill'));
    await first.save(bill);
    await first.finish(bill, false, timing());
    // No rounding across a threshold, even when another visit completes it.
    const cutoff = learning.evidence.delayedRecallMinIntervalS;
    clock.advance(cutoff * 1000 - 200);
    const unfinished = first.open(bill.topic);
    await first.save(unfinished);
    expect(unfinished.question.task.intent.previousIntervalSeconds).toBeCloseTo(cutoff - .2);
    clock.advance(9 * DAY_MS);
    const reopened = await desk();
    const restored = fill(reopened.open(bill.topic));
    expect(restored.resumed).toBe(true);
    expect(restored.question.task.intent).toEqual(unfinished.question.task.intent);
    await reopened.save(restored);
    const record = await reopened.finish(restored, false, timing());
    expect(record.selection.previousIntervalSeconds).toBeCloseTo(cutoff - .2);
    expect(record.selection.delayedRecallOpportunity).toBe(false);
    expect(record.selection.longDelay).toBe(false);
    expect(record.interaction.latency.interrupted).toBe(true);
    expect((await saveStore.loadItemStates(id))[0]!.unhintedSuccessDates).toEqual([]);
  });

  it('keeps legacy drafts usable without guessing their original review date', async () => {
    const earlier = await desk();
    const rate = fill(earlier.open('everyday.rate'));
    await earlier.save(rate);
    await earlier.finish(rate, false, timing());
    const old = earlier.open(rate.topic);
    delete old.draft.openedAt;
    delete old.draft.planCode;
    await earlier.save(old);
    clock.advance(3 * DAY_MS);
    const latest = await desk();
    const continued = fill(latest.open(rate.topic));
    expect(continued.resumed).toBe(true);
    await latest.save(continued);
    const record = await latest.finish(continued, false, timing());
    expect(record.selection).toMatchObject({ predictedRecall: null, previousIntervalSeconds: 0,
      delayedRecallOpportunity: false, lowEvidentialWeight: true });
  });

  it('leaves other topics on the plan, serves each slot once, and rolls over an open tab', async () => {
    const session = await desk();
    const suggested = session.suggestion();
    const other = everydayTopics.find(topic => topic.id !== suggested)!;
    const separate = fill(session.open(other.id));
    await session.save(separate);
    await session.finish(separate, false, timing());
    expect(session.suggestion()).toBe(suggested);
    const chosen = session.open(suggested);
    expect(chosen.draft.planCode).toBe('NEW_ITEM');
    await session.save(chosen);
    const continued = fill(session.open(suggested));
    expect(continued.question.task.intent).toEqual(chosen.question.task.intent);
    await session.save(continued);
    const solved = await session.finish(continued, false, timing());
    expect(solved.selection.reasonCodes).toEqual(['EVERYDAY', 'NEW_ITEM']);
    const another = fill(session.open(suggested));
    expect(another.question.task.intent.selectionReasonCodes).toEqual(['EVERYDAY', 'EVERYDAY_CHOICE']);
    await session.save(another);
    clock.advance(2 * DAY_MS);
    const later = await session.finish(another, false, timing());
    expect(later.gameDay).toBe(2);
    expect(later.interaction.latency.interrupted).toBe(true);
    expect(later.selection.delayedRecallOpportunity).toBe(false);
    clock.advance(2 * DAY_MS);
    const reviewed = fill(session.open(suggested));
    await session.save(reviewed);
    const real = await session.finish(reviewed, false, timing());
    expect(real.gameDay).toBe(3);
    expect(real.selection.delayedRecallOpportunity).toBe(true);
  });

  it('keeps strategic support across a fresh monotonic clock and refuses a stale unhinted save', async () => {
    const session = await desk();
    const bill = session.open('everyday.bill');
    clock.advance(913_000);
    const supported = { ...bill, draft: { ...bill.draft, hintAt: clock.monotonicMs() } };
    await session.save(supported);
    await expect(session.save(bill)).rejects.toThrow('Inactive');
    clock = fixedClock(clock.nowUtcMs() + DAY_MS, 31);
    const next = await desk();
    const restored = fill(next.open(bill.topic));
    await next.save(restored);
    const record = await next.finish(restored, false, timing());
    expect(record.support.hints).toEqual([{ stage: 4, kind: 'method', requested: true, atMs: 31 }]);
    expect(record.support.assistLevel).toBe(4);
    expect(record.response.evidenceCredit).toBe(learning.learner.weightAfterSpecificHint);
    expect(isIndependentSuccess(record)).toBe(false);
    expect((await saveStore.loadLearner(id))!.atoms[bill.topic]!.support.independentSuccesses).toBe(0);
  });

  it('does not turn a worked example into a scored review, even after a miss', async () => {
    const session = await desk();
    const ex = session.open('everyday.payslip');
    ex.draft = { ...ex.draft, entry: '1.03', first: 103, misses: 1 };
    await session.save(ex);
    await expect(session.finish(ex, false, timing())).rejects.toThrow();
    const record = await session.finish(ex, true, timing());
    expect(record.support.workedSolutionShown).toBe(true);
    expect(record.response).toMatchObject({ scored: false, firstResponse: 103, finalResponse: null });
    expect(isIndependentSuccess(record)).toBe(false);
    expect((await saveStore.loadItemStates(id))[0]!.lastScoredReviewAt).toBeNull();
    expect(session.open(ex.topic).draft.seed).not.toBe(ex.draft.seed);
    await expect(session.finish(ex, true, timing())).rejects.toThrow();
    expect(await saveStore.maxEvidenceSeq(id)).toBe(0);
  });

  it('never restores changed printed figures or propagates malformed drafts', async () => {
    const session = await desk();
    const ex = session.open('everyday.rate');
    const changed = { ...ex.draft, hash: 'ffffeeee', first: 16, entry: '0.16', misses: 1 };
    await saveStore.saveEveryday({ ...emptyLog(clock.localDate()), drafts: { [ex.topic]: changed } });
    clock.advance(100);
    const next = await desk();
    const fresh = next.open(ex.topic);
    expect(fresh.resumed).toBe(false);
    expect(fresh.draft.misses).toBe(0);
    await next.save(fresh);
    expect(isEverydayLog({ ...next.log(), drafts: { [ex.topic]: { ...fresh.draft, entry: 'notes' } } })).toBe(false);
    for (const fields of [{ openedAt: -1 }, { planCode: 'unknown' }, { lastMiss: 4 }]) {
      expect(isEverydayLog({ ...next.log(), drafts: { [ex.topic]: { ...fresh.draft, ...fields } } })).toBe(false);
    }
    expect(isEverydayLog({ ...next.log(), explored: { bad: 2 } })).toBe(false);
  });

  it('keeps a rejected save retryable and clears only the nameless practice space', async () => {
    const session = await desk();
    const child = { profileId: 'keeper', displayName: 'Sam', farmName: 'Hill', avatarSeed: 1,
      createdAtUtc: clock.nowUtcMs(), settings: defaultPreferences() };
    await saveStore.putProfile(child);
    const prior = createEmptyLearnerState(child.profileId);
    await saveStore.saveLearner(prior);
    await expect(saveStore.putProfile({ ...child, profileId: id })).rejects.toThrow();
    const ex = fill(session.open('everyday.discount'));
    await session.save(ex);
    const writable = saveStore.commitOutcome.bind(saveStore);
    saveStore.commitOutcome = async () => { throw new Error('Out of space'); };
    await expect(session.finish(ex, false, timing())).rejects.toThrow('Out of space');
    expect((await saveStore.loadEveryday())?.drafts[ex.topic]).toEqual(ex.draft);
    expect(await saveStore.maxEvidenceSeq(id)).toBe(-1);
    saveStore.commitOutcome = writable;
    await session.finish(ex, false, timing());
    expect((await saveStore.loadLearner(id))?.profileId).toBe(id);
    await session.clear();
    expect(await saveStore.loadLearner(id)).toBeNull();
    expect(await saveStore.loadEveryday()).toBeNull();
    expect(await saveStore.maxEvidenceSeq(id)).toBe(-1);
    expect(await saveStore.loadItemStates(id)).toHaveLength(0);
    expect(await saveStore.listProfiles()).toEqual([child]);
    expect(await saveStore.loadLearner(child.profileId)).toEqual(prior);
  });
});
