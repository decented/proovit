import { freightSnapshot } from '@core/session/freight';
import { packFreight, loadGoods, depart, setSignal, arrive, unloadGoods } from '@core/session/railway';
import { arrange } from '@core/session/village';
import {freshYard, swapStations, yardStations,stations} from '@core/session/factoryYard';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultPreferences } from '@app/accessibility/prefs';
import { pictures, sharedIdeas } from '@app/adventures/scrapbook';
import { visibleMinutes } from '@app/adventures/visits';
import { learningDayFor, practiceToday } from '@core/scheduler/practiceDay';
import { createJourneySession } from '@app/adventures/session';
import { buildQuestion, probeFor, restoreQuestion } from '@app/adventures/questions';
import { missionResult } from '@app/adventures/result';
import { newWorldSave } from '@app/game';
import { IdbSaveStore } from '@app/persistence/saveStore';
import { IdbEvidenceStore } from '@app/persistence/evidenceStore';
import { putMeta, tablePracticeKey } from '@app/persistence/db';
import { animalRegistry } from '@content/animals';
import { catalogue, t } from '@content/strings';
import { currencies } from '@content/currencies';
import { templates } from '@content/templates';
import { wholesalerItems } from '@content/wholesaler';
import { createSessionDirector } from '@core/session/director';
import { DAY_MS, fixedClock } from '@core/clock';
import { assembleEvidence } from '@core/evidence/assemble';
import { isIndependentSuccess } from '@core/evidence/independence';
import { independentSource } from '@core/evidence/transfer';
import { DeterministicTaskGenerator } from '@core/generator/generator';
import { createEmptyLearnerState } from '@core/learner/learnerModel';
import { mintValidated } from '@core/generator/validator';
import { initItemState } from '@core/scheduler/stability';
import type { ActivityResult, EvidenceRecord, Profile, TaskIntent } from '@core/types';
import { adventures } from '../src/worlds';
import { starbase } from '../src/worlds/starbase';

const stores: IdbSaveStore[] = [];
afterEach(() => stores.splice(0).forEach(s => s.close()));
const id = 'keeper-1';
const at = 1_786_100_000_000;
const profile: Profile = { profileId: id, displayName: 'Jean', farmName: 'Hilltop', createdAtUtc: at,
  avatarSeed: 3, settings: defaultPreferences() };
const timing = {
  decisionMs: 1300, executionMs: 2100, excludedMs: 0, interactionDemand: 'tap' as const,
  renderReadyAt: 200, firstActionAt: 1500, submittedAt: 3600, interrupted: false, backgroundMs: 0,
};

async function setup() {
  const saveStore = await IdbSaveStore.open({
    factory: new IDBFactory(), tabGuard: { isReadOnly: false, subscribe: () => () => {}, dispose: () => {} },
  });
  stores.push(saveStore);
  const clock = fixedClock(at);
  const evidenceStore = new IdbEvidenceStore(saveStore.database);
  const visit = (keeper = profile) => createJourneySession({ profile: keeper, saveStore, evidenceStore,
    worlds: adventures, clock, appVersion: 'tests', contentVersion: 'tests' });
  await saveStore.putProfile(profile);
  return { visit, saveStore, evidenceStore, clock };
}

function intent(atomId: string): TaskIntent {
  return {
    atomId, cueItemId: atomId + '#story', familyId: 'fam.' + atomId, promptForm: 'story',
    targetRepresentation: 'neutral-manipulative', stage: 'M1', purpose: 'due', schedulerReason: 'test',
    selectionReasonCodes: [], predictedRecall: null, previousIntervalSeconds: null,
    contextNovelty: 'practised', isBridgeItem: false, isDelayedCheck: false,
  };
}

function earlier() {
  const gen = new DeterministicTaskGenerator({
    templates, animals: animalRegistry, currencies: Object.fromEntries(currencies.map(c => [c.code, c])),
    wholesaler: wholesalerItems, resolveString: key => catalogue[key]?.text ?? key,
  }, 'testing');
  const prior = intent('div.concept.grouping');
  const farm = {
    animals: animalRegistry.flatMap(d => d.defaultNames.slice(0, d.count).map(name => ({ speciesId: d.speciesId, name }))),
    unlockedSpecies: animalRegistry.map(d => d.speciesId), supplies: {}, currencyCode: 'GBP', locationId: null,
  };
  const raw = gen.buildFromSeed(templates.find(t => t.templateId === 'feed-tray-array')!, 1, prior, farm)!;
  const task = mintValidated(raw, gen.validate(raw, farm));
  const result: ActivityResult = {
    taskInstanceId: task.instanceId, minigameId: task.minigameId,
    firstResponse: task.canonicalAnswer, finalResponse: task.canonicalAnswer, mathematicallyCorrect: true,
    selfCorrected: false, independentlyCorrect: true, assistLevel: 0, hints: [], errorCodes: [],
    misconceptionCode: null, repaired: false, workedSolutionShown: false, randomSearch: false,
    representationRevealCount: 0, latency: timing, misdropCount: 0, undoCount: 0, instructionReplays: 0,
    dragCancellations: 0, nearMissCount: 0, inputModesUsed: ['tapToPlace'], strategyObservations: [],
    usedManipulative: true, stateSnapshots: [], completionState: 'completed',
  };
  return assembleEvidence({
    instance: task, result, intent: prior, diagnosis: null, stateBefore: [], stateAfter: [],
    adaptation: { presentationModesOffered: ['text'], presentationModesUsed: ['tapToPlace'], inputMode: 'tapToPlace',
      adaptationReasonsActive: [], accessDiscountApplied: 0, childRelativeLatencyZ: null },
    session: { profileId: id, sessionId: 'farm', seq: 0, gameDay: 3, dayPhase: 'morning', appVersion: 'test', contentVersion: 'test' },
    clock: fixedClock(at), scaffoldLevel: 'A', scaffolds: null, scored: true,
  });
}

describe('a shared keeper, independent destinations', () => {
  it('starts in space, resumes edits in order, and publishes one learning event without starting a farm', async () => {
    const { visit, saveStore } = await setup();
    const first = await visit();
    const job = first.create(starbase, starbase.missions[0]!)!;
    expect(job.task.intent.atomId).toBeTruthy();
    await Promise.all([first.draft(starbase, job.draft), first.draft(starbase, { ...job.draft, pieces: [0] }),
      first.draft(starbase, { ...job.draft, pieces: [0, 1], draft: '19', firstResponse: 19, misses: 1 })]);
    const again = await visit();
    const restored = again.resume(starbase)!;
    expect(restored.task).toEqual(job.task);
    expect(restored.draft).toMatchObject({ draft: '19', pieces: [0, 1], misses: 1 });
    const result = missionResult(restored.task, restored.draft, 'number', timing, true);
    const record = await again.finish(starbase, restored, result);
    expect(record).toMatchObject({ seq: 0, dayPhase: 'adventure', response: { firstResponse: 19, selfCorrected: true } });
    expect(record.interaction.latency.interrupted).toBe(true);
    await expect(again.finish(starbase, restored, result)).rejects.toThrow();
    expect(await saveStore.loadWorld(id)).toBeNull();
    expect((await saveStore.loadLearner(id))!.atoms[job.task.intent.atomId]).toBeTruthy();
    expect((await saveStore.loadItemStates(id))).toHaveLength(1);
    expect((await visit()).region(starbase)).toEqual({ completed: 1, visits: { launch: 1 }, lastMission: 'launch' });
    const other = await visit({ ...profile, profileId: 'someone-else' });
    expect(other.region(starbase)).toEqual({ completed: 0, visits: {} });
    expect(other.invitation(starbase)).toBeNull();
  });

  it('carries a genuine tray question into rover trips and back to the same cue without changing the farm', async () => {
    const { visit, saveStore, clock } = await setup();
    const original = earlier();
    const { cueItemId, familyId, atomIds: [atomId] } = original.task;
    expect(independentSource(original)?.constructId).toBe('grouping');
    const item = initItemState({ profileId: id, atomId: atomId!, cueItemId, familyId, difficultyDefault: 0.4 });
    const farm = newWorldSave(id);
    farm.dayState = createSessionDirector({ lastDayNumber: () => 2 }).startDay(id);
    const learner = createEmptyLearnerState(id);
    await saveStore.commitOutcome(original, { ...item, lastScoredReviewAt: at, reviewCount: 1 }, { learner, world: farm });
    clock.advance(3 * DAY_MS);
    const session = await visit();
    const probe = session.invitation(starbase)!;
    expect(probe.mission.id).toBe('rover');
    expect(probe.task.equivalenceKey).toBe(original.task.equivalenceKey);
    expect(probe.task.contextFamily).not.toBe(original.task.contextFamily);
    expect(probe.task.canonicalAnswer).toBe(original.task.question!.answer);
    const draft = { ...probe.draft, pieces: [1, 2], usedManipulative: true };
    await session.draft(starbase, draft);
    const reloaded = await visit();
    const resumed = reloaded.resume(starbase)!;
    const result = missionResult(resumed.task, resumed.draft, 'physical', timing, true);
    const record = await reloaded.finish(starbase, resumed, result);
    expect(record).toMatchObject({ seq: 1, gameDay: 3, task: { worldId: 'starbase', mechanicId: 'route-full-loads',
      probeSource: { seq: 0, worldId: 'little-acres' }, transferDistance: 'cross-context',
      contextChange: 'changed-representation', atomIds: [atomId], cueItemId, familyId },
      selection: { delayedRecallOpportunity: true, purpose: 'transfer' } });
    expect((await saveStore.loadLearner(id))?.atoms[atomId!]?.channels.transferNovel?.effectiveEvidence).toBeGreaterThan(0);
    expect(await saveStore.loadItemStates(id)).toMatchObject([{ cueItemId, reviewCount: 2, lastScoredReviewAt: clock.nowUtcMs() }]);
    expect(await saveStore.loadWorld(id)).toEqual(farm);
    expect((await visit()).invitation(starbase)).toBeNull();
    expect(sharedIdeas(reloaded.recent(), id)).toHaveLength(1);
    expect(sharedIdeas(reloaded.recent(), 'another')).toEqual([]);
    expect(sharedIdeas([record], id)).toEqual([]);
    expect(sharedIdeas([original, { ...record, task: { ...record.task, equivalenceKey: 'changed' } }], id)).toEqual([]);
    expect(pictures(reloaded).map(p => p.id)).toEqual(['little-acres', 'starbase']);
    await reloaded.favourite('starbase');
    expect((await visit()).cover()).toBe('starbase');
    expect((await visit({ ...profile, profileId: 'someone-else' })).cover()).toBeUndefined();
  });

  it('does not turn matching totals, another keeper, a repaired answer or a paint change into a probe', () => {
    const record = earlier();
    const probe = (r: EvidenceRecord) => probeFor(starbase, [r], id, -1, 2, () => intent('div.concept.grouping'));
    expect(probe(record)).not.toBeNull();
    expect(probe({ ...record, profileId: 'other' })).toBeNull();
    expect(probe({ ...record, response: { ...record.response, selfCorrected: true } })).toBeNull();
    expect(probe({ ...record, task: { ...record.task, equivalenceKey: 'equal-sharing:12/3' } })).toBeNull();
    expect(probe({ ...record, task: { ...record.task, mechanicId: 'route-full-loads' } })).toBeNull();
    expect(probe({ ...record, task: { ...record.task, worldId: 'starbase' } })).toBeNull();
  });

  it('honours focused practice, and records a voluntary decline without building the colony', async () => {
    const { visit, saveStore } = await setup();
    await putMeta(saveStore.database, tablePracticeKey(id), 9);
    const session = await visit();
    const mission = starbase.missions.find(m => m.id === 'array')!;
    const job = session.create(starbase, mission)!;
    expect(job.task.canonicalExpression).toMatch(/9/);
    expect(job.task.intent.selectionReasonCodes).toContain('FOCUSED_PRACTICE');
    await session.draft(starbase, job.draft);
    const row = await session.finish(starbase, job, missionResult(job.task, job.draft, 'declined', timing, false));
    expect(row.response).toMatchObject({ scored: false, completionState: 'declined' });
    expect(session.region(starbase).completed).toBe(0);
    expect(session.resume(starbase)).toBeNull();
  });

  it('cannot turn a changed saved quantity or a worked example into independent success', async () => {
    const { visit } = await setup();
    const session = await visit();
    const job = session.create(starbase, starbase.missions[0]!)!;
    const bad = { ...job.draft, variables: { ...job.draft.variables, [job.task.unknownSlot]: job.task.canonicalAnswer + 1 } };
    expect(restoreQuestion(starbase, bad)).toBeNull();
    await session.draft(starbase, job.draft);
    const row = await session.finish(starbase, job, missionResult(job.task, job.draft, 'worked', timing, false));
    expect(row.response.scored).toBe(false);
    expect(isIndependentSuccess(row)).toBe(false);
  });
});

const cases = ['mult.fact.12x12', 'div.fact.144by12', 'bonds.to20.7plus13', 'counting.cardinality.to5',
  'add.fact.3plus4', 'sub.fact.10minus4'];
for (const world of adventures) {
  it(world.id + ' offers a validated, resumable activity for every relation, including the first counting step', () => {
    const ids = new Set<string>();
    for (const mission of world.missions) {
      expect(buildQuestion(world, mission, intent('counting.cardinality.to5'), 31, [])).not.toBeNull();
      for (const atom of cases) {
        const question = buildQuestion(world, mission, intent(atom), 31, []);
        if (!question) continue;
        const { task, draft } = question;
        ids.add(draft.relation);
        expect(task.worldId).toBe(world.id);
        expect(task.mechanicId).toBe(mission.actions?.[draft.relation]);
        expect(restoreQuestion(world, draft)?.task).toEqual(task);
        expect(t(task.promptTextKey, task.promptSlots)).not.toMatch(/[⟦{}]/);
        expect(draft.variables[task.unknownSlot]).toBe(task.canonicalAnswer);
      }
    }
    expect([...ids].sort()).toEqual(['addition', 'count', 'equal-groups', 'equal-sharing', 'grouping', 'missing-part', 'subtraction']);
  });
}

describe('same-device visits across worlds', () => {
  it('advances a learner without a farm only on dates with a turn, even across midnight in an open tab', async () => {
    const { visit, saveStore, clock } = await setup();
    async function complete(session: Awaited<ReturnType<typeof visit>>) {
      const job = session.create(starbase, starbase.missions[0]!)!;
      await session.draft(starbase, job.draft);
      return session.finish(starbase, job, missionResult(job.task, job.draft, 'number', timing, false));
    }
    const first = await visit();
    expect((await complete(first)).gameDay).toBe(1);
    expect((await complete(await visit())).gameDay).toBe(1);
    clock.advance(8 * DAY_MS);
    const reloaded = await visit();
    expect((await complete(reloaded)).gameDay).toBe(2);
    clock.advance(DAY_MS);
    expect((await complete(reloaded)).gameDay).toBe(3);
    const learner = (await saveStore.loadLearner(id))!;
    expect(learningDayFor(learner, clock.localDate(), 1)).toBe(3);
    expect(learningDayFor(learner, clock.localDate(), 12)).toBe(12);
    clock.advance(-DAY_MS);
    expect((await complete(await visit())).gameDay).toBe(3);
    expect(await saveStore.loadWorld(id)).toBeNull();
  });

  it('parks a group turn once across worlds and keeps the pieces as personal work after midnight', async () => {
    const { visit, saveStore, clock } = await setup();
    const array = starbase.missions.find(m => m.id === 'array')!;
    const other = adventures.find(w => w.id === 'dragon-academy')!;
    const mission = other.missions.find(m => m.prompts['equal-groups'])!;
    await putMeta(saveStore.database, 'practiceGroup', { keeperIds: [id], focus: 9, until: at + 4 * DAY_MS });
    const session = await visit();
    const job = session.create(starbase, array)!;
    expect(job.draft.offeredOn).toEqual(clock.localDate());
    await session.draft(starbase, { ...job.draft, draft: '31' });
    const next = await visit();
    expect(next.create(other, mission)!.task.intent.selectionReasonCodes).not.toContain('GROUP_FOCUS');
    expect(next.resume(starbase)!.task.intent.selectionReasonCodes).toContain('GROUP_FOCUS');
    clock.advance(DAY_MS);
    const resumed = next.resume(starbase)!;
    expect(resumed.draft.draft).toBe('31');
    expect(resumed.task.intent.selectionReasonCodes).not.toContain('GROUP_FOCUS');
    const result = await next.finish(starbase, resumed, missionResult(resumed.task, resumed.draft, 'number', timing, true));
    expect(result.selection.reasonCodes).not.toContain('GROUP_FOCUS');
    expect(next.create(other, mission)!.task.intent.selectionReasonCodes).toContain('GROUP_FOCUS');
  });

  it.each(['declined', 'number'] as const)('remembers a %s group turn across reload and resets next date', async route => {
    const { visit, saveStore, clock } = await setup();
    const mission = starbase.missions.find(m => m.id === 'array')!;
    await putMeta(saveStore.database, 'practiceGroup', { keeperIds: [id], focus: 9, until: at + 4 * DAY_MS });
    const session = await visit();
    const job = session.create(starbase, mission)!;
    expect(job.task.intent.selectionReasonCodes).toContain('GROUP_FOCUS');
    expect(job.task.intent.practiceFocus).toBe(9);
    await session.draft(starbase, job.draft);
    await session.finish(starbase, job, missionResult(job.task, job.draft, route, timing, false));
    const learner = (await saveStore.loadLearner(id))!;
    const remembered = practiceToday(learner, clock.localDate());
    expect(remembered.groupOffered).toBe(true);
    expect(remembered.rested).toEqual(route === 'declined' ? [9] : undefined);
    const replay = (await visit()).create(starbase, mission)!;
    expect(replay.task.intent.selectionReasonCodes).not.toContain('GROUP_FOCUS');
    expect(await saveStore.loadWorld(id)).toBeNull();
    clock.advance(DAY_MS);
    expect(practiceToday(learner, clock.localDate()).groupOffered).toBeFalsy();
    expect((await visit()).create(starbase, mission)!.task.intent.selectionReasonCodes).toContain('GROUP_FOCUS');
  });

  it('respects a family decline through a reload without stopping ordinary activities', async () => {
    const { visit, saveStore } = await setup();
    await putMeta(saveStore.database, tablePracticeKey(id), 8);
    const mission = starbase.missions.find(m => m.id === 'array')!;
    const session = await visit();
    const job = session.create(starbase, mission)!;
    await session.draft(starbase, job.draft);
    await session.finish(starbase, job, missionResult(job.task, job.draft, 'declined', timing, false));
    expect((await visit()).create(starbase, mission)!.task.intent.selectionReasonCodes).not.toContain('FOCUSED_PRACTICE');
  });

  it('totals only visible time with no double count on a draft, and prunes old dates', async () => {
    const { visit, clock } = await setup();
    const session = await visit();
    session.visible(starbase);
    clock.advance(15_000);
    await session.draft(starbase, session.create(starbase, starbase.missions[0]!)!.draft);
    clock.advance(30_000);
    session.visible();
    clock.advance(5 * 60_000);
    session.visible(starbase);
    clock.advance(15_000);
    session.visible();
    await session.flush();
    const next = await visit();
    expect(visibleMinutes(next.region(starbase).playDays, clock.localDate())).toBe(1);
    clock.advance(8 * DAY_MS);
    expect(visibleMinutes(next.region(starbase).playDays, clock.localDate())).toBe(0);
    next.visible(starbase);
    clock.advance(3000);
    next.visible();
    await next.flush();
    expect(next.region(starbase).playDays).toEqual({ [clock.localDate()]: 3000 });
  });
});

describe('countryside saves', () => {
  it('resumes a train with a maths draft, delivers once and keeps siblings independent', async () => {
    const {visit,saveStore}=await setup();
    const railway=adventures.find(w=>w.id==='railway-island')!;
    const a=await visit();
    const job=a.create(railway,railway.missions[0]!)!;
    await a.draft(railway,{...job.draft,draft:'7'});
    const enRoute=depart(setSignal(loadGoods(a.railway(),'parts',2),true));
    await Promise.all([a.saveRailway(enRoute),a.saveVillage(arrange(a.village(),'seeds',2))]);
    const b=await visit({...profile,profileId:'sibling'});
    expect(b.railway().to).toBeUndefined();
    expect(b.village().displays.seeds).toBe(0);
    expect(b.resume(railway)).toBeNull();
    const again=await visit();
    expect(again.railway().to).toBe('factory');
    expect(again.village().displays.seeds).toBe(2);
    expect(again.resume(railway)?.draft.draft).toBe('7');
    await again.saveRailway(unloadGoods(arrive(again.railway())));
    expect((await saveStore.loadItemStates(id))).toHaveLength(0);
    const completed=await visit();
    expect(unloadGoods(completed.railway()).delivered.parts).toBe(2);
    const pending=completed.resume(railway)!;
    await completed.finish(railway,pending,missionResult(pending.task,pending.draft,'number',timing,false));
    const final=await visit();
    expect(final.railway().delivered.parts).toBe(2);
    expect(final.village().displays.seeds).toBe(2);
    expect(final.resume(railway)).toBeNull();
    expect(final.recent()).toHaveLength(1);
  });
});

describe('Robot Factory on a shared computer',()=>{
  const factory=adventures.find(w=>w.id==='robot-factory')!;
  it('recovers the last saved robot after consecutive write failures and accepts a retry', async () => {
    const { visit, saveStore } = await setup();
    const session = await visit();
    const original = { ...session.workshop(), paint: 1 };
    await session.saveWorkshop(original);
    const failure = new Error('Interrupted');
    vi.spyOn(saveStore, 'saveJourneys').mockRejectedValueOnce(failure).mockRejectedValueOnce(failure);
    const retry = { ...original, paint: 3, yard: freshYard() };
    const writes = await Promise.allSettled([
      session.saveWorkshop({ ...original, paint: 2 }), session.saveWorkshop(retry),
    ]);
    expect(writes.map(w => w.status)).toEqual(['rejected', 'rejected']);
    await session.flush();
    expect(session.workshop()).toEqual(original);
    await session.saveWorkshop(retry);
    expect((await visit()).workshop()).toEqual(retry);
  });

  it('carries a farm division question into the workshop and updates the same learner',async()=>{
    const {visit,saveStore,clock}=await setup();
    const prior=earlier();
    const {cueItemId,familyId,atomIds:[atomId]}=prior.task;
    const item=initItemState({profileId:id,atomId:atomId!,cueItemId,familyId,difficultyDefault:0.4});
    const farm=newWorldSave(id);
    farm.dayState=createSessionDirector({lastDayNumber:()=>2}).startDay(id);
    await saveStore.commitOutcome(prior,{...item,reviewCount:1,lastScoredReviewAt:at},{learner:createEmptyLearnerState(id),world:farm});
    clock.advance(3*DAY_MS);
    const session=await visit();
    const job=session.invitation(factory)!;
    expect(job.task.equivalenceKey).toBe(prior.task.equivalenceKey);
    await session.draft(factory,job.draft);
    await session.finish(factory,job,missionResult(job.task,job.draft,'number',timing,false));
    expect((await visit()).workshop().yard?.cargo).toBe(job.mission.id);
    expect((await visit({...profile,profileId:'other'})).workshop().yard).toBeUndefined();
    expect(await saveStore.loadItemStates(id)).toMatchObject([{cueItemId,reviewCount:2}]);
    expect(await saveStore.loadWorld(id)).toEqual(farm);
    expect((await saveStore.loadLearner(id))?.atoms[atomId!]).toBeDefined();
  });
  it('keeps a nine-times practice draft, hint and half-built robot away from another keeper with the same alias',async()=>{
    const {visit,saveStore}=await setup();
    await putMeta(saveStore.database,tablePracticeKey(id),9);
    const a=await visit();
    const job=a.create(factory,factory.missions[0]!)!;
    expect(job.task.intent.practiceFocus).toBe(9);
    await a.saveWorkshop({...a.workshop(),wheels:2,paint:3,yard:swapStations(freshYard(),"train","garden")});
    await a.draft(factory,{...job.draft,hints:[{stage:3,atMs:2,requested:true,kind:'concept'}]});
    const b=await visit({...profile,profileId:'other'});
    expect(b.workshop().wheels).toBe(0);
    expect(b.workshop().yard).toBeUndefined();
    expect(b.resume(factory)).toBeNull();
    expect(b.create(factory,factory.missions[0]!)!.task.intent.practiceFocus).toBeUndefined();
    const again=await visit();
    expect(again.workshop()).toMatchObject({wheels:2,paint:3});
    expect(yardStations(again.workshop().yard!)).toEqual(["mill","garden","train",...stations.slice(3)]);
    expect(again.resume(factory)?.draft.hints).toHaveLength(1);
    expect(again.resume(factory)?.task.canonicalAnswer).toBe(job.task.canonicalAnswer);
  });
});

import {jobMission} from '@app/adventures/workOrders';
describe('working in the scene',()=>{
  for(const [id,job] of [['robot-factory','mill'],['railway-island','tickets']] as const){
    const base=adventures.find(w=>w.id===id)!;
    const mission=jobMission(job);
    const work={...base,missions:[mission],orderId:mission.id,advance:undefined};
    it(id+' accepts the keeper’s open maths, from counting through division',()=>{
      const seen = new Set<string>();
      for (const atom of [...cases,'div.concept.grouping','div.concept.sharing']){
        const question=buildQuestion(work, mission, intent(atom), 31, []);
        expect(question,atom).toBeTruthy();
        const {task,draft}=question!;
        expect(t(task.promptTextKey,task.promptSlots)).not.toMatch(/[⟦{}]/);
        expect(restoreQuestion(work,draft)?.task).toEqual(task);
        seen.add(draft.relation);
      }
      expect(seen.size).toBe(7);
    });
    it(id+' keeps a paused tools task and commits the job with its learning record once',async()=>{
      const {visit,saveStore}=await setup();
      const a=await visit();
      const original=a.create(base,base.missions[0]!)!;
      await a.draft(base,original.draft);
      const order=a.create(work,mission)!;
      await a.draft(work,{...order.draft,draft:'13'});
      const b=await visit();
      const next=b.resume(work)!;
      expect(next.draft.draft).toBe('13');
      const result=missionResult(next.task,next.draft,'number',timing,true);
      const effect=id==='railway-island'?{railway:loadGoods(b.railway(),'parts',2)}:{workshop:{...b.workshop(),yard:{...freshYard(),order:'packed' as const}}};
      await b.finish(work,next,result,effect);
      await expect(b.finish(work,next,result,effect)).rejects.toThrow();
      const c=await visit();
      expect(c.resume(base)?.draft).toEqual(original.draft);
      expect(c.resume(work)).toBeNull();
      expect(c.region(base).visits[mission.id]).toBe(1);
      if(id==='railway-island')expect(c.railway().cargo?.count).toBe(2);
      else expect(c.workshop().yard?.order).toBe('packed');
      expect((await saveStore.loadLearner('keeper-1'))!.atoms[next.task.intent.atomId]).toBeTruthy();
    });
  }
});

describe('the depot loading order', () => {
  const base = adventures.find(w => w.id === 'railway-island')!;
  const mission = jobMission('parts');
  const work = { ...base, missions: [mission], orderId: mission.id, advance: undefined };

  it('offers a physical job for every maths relation', () => {
    const seen = new Set<string>();
    for (const atom of [...cases, 'div.concept.grouping', 'div.concept.sharing']) {
      const { task, draft } = buildQuestion(work, mission, intent(atom), 31, [])!;
      expect(task.promptTextKey).toBe('freight.' + draft.relation);
      expect(t(task.promptTextKey, task.promptSlots)).not.toMatch(/[⟦{}]/);
      expect(restoreQuestion(work, draft)?.task).toEqual(task);
      seen.add(draft.relation);
    }
    expect(seen.size).toBe(7);
  });

  it('keeps a short load and records assisted correction once with the actual packed crates', async () => {
    const { visit, saveStore } = await setup();
    const first = await visit();
    const order = first.create(work, mission)!;
    const total = order.task.canonicalAnswer;
    const partial = freightSnapshot([1, 0, 0, 0]);
    await first.draft(work, { ...order.draft, pieces: partial, misses: 1, firstResponse: 1,
      hints: [{ stage: 3, atMs: 1, requested: false, kind: 'concept' }], usedManipulative: true });
    const next = await visit();
    const resumed = next.resume(work)!;
    expect(resumed.draft.pieces).toEqual(partial);
    const loads = Array.from({ length: 4 }, (_, i) => Math.floor((total + i) / 4));
    const done = { ...resumed.draft, pieces: freightSnapshot(loads) };
    const result = missionResult(resumed.task, done, 'physical', timing, true);
    expect(result).toMatchObject({ firstResponse: 1, finalResponse: total, independentlyCorrect: false,
      usedManipulative: true, repaired: true, assistLevel: 3 });
    const effect = { railway: packFreight(next.railway(), 'parts', total, loads.filter(Boolean)) };
    await next.finish(work, resumed, result, effect);
    await expect(next.finish(work, resumed, result, effect)).rejects.toThrow();
    const again = await visit();
    expect(again.railway().cargo?.loads).toEqual(loads.filter(Boolean));
    expect(again.resume(work)).toBeNull();
    expect((await saveStore.loadLearner('keeper-1'))!.atoms[resumed.task.intent.atomId]).toBeTruthy();
  });
});

describe('shared practical work',()=>{
  it('shares grouping and energy only in their own tracks, saving skill changes with the project',async()=>{
    const {visit,saveStore}=await setup();
    const a=await visit();
    const project={data:{complete:true},jobs:1,gifts:1};
    await a.saveProject('builders-yard',project,'groups','success');
    await a.saveProject('wildwood',project,'groups','success');
    await a.saveProject('power-planet',project,'energy','success');
    await a.saveProject('moon-base',project,'energy','success');
    const b=await visit();
    expect(b.challenge('groups').level).toBe(2);
    expect(b.challenge('energy').level).toBe(2);
    expect(b.challenge('length').level).toBe(1);
    await b.saveVillage(b.village(),'groups','miss');
    expect(b.challenge('groups')).toEqual({level:2,help:true});
    await b.saveVillage(b.village(),'groups','miss');
    expect(b.challenge('groups').level).toBe(1);
    expect(b.challenge('energy').level).toBe(2);
    const other={...profile,profileId:'keeper-2'};
    await saveStore.putProfile(other);
    const c=await visit(other);
    expect(c.challenge('groups')).toEqual({level:1,help:false});
    expect(c.project('wildwood').jobs).toBe(0);
    expect((await visit()).project('wildwood')).toEqual(project);
  });
  it('reverts a failed write and accepts a single retry',async()=>{
    const {visit,saveStore}=await setup();
    const a=await visit(),project={data:{target:3},jobs:1,gifts:1};
    vi.spyOn(saveStore,'saveJourneys').mockRejectedValueOnce(new Error('quota'));
    await expect(a.saveProject('builders-yard',project,'length','success')).rejects.toThrow();
    expect(a.project('builders-yard').jobs).toBe(0);
    await a.saveProject('builders-yard',project,'length','success');
    expect((await visit()).challenge('length').level).toBe(1);
  });
});
