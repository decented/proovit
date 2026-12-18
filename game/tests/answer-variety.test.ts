/**
 * Answer variety (N-57).
 *
 * A brand-new farm asked for 5 again and again: the water chore fell
 * back to the single fact 5 + 5 (missing part: 5) whenever nothing was
 * scheduled for it, on every pen, every day, and that fact then came back as
 * a review. Here: the pure memory/penalty functions, the generator's use of
 * them, and a headless replay of a fresh farm's first three mornings through
 * the real scheduler, learner model, director and generator.
 */

import { describe, expect, it } from 'vitest';
import type {
  ActivityResult,
  AtomId,
  EvidenceRecord,
  ChoreId,
  GameDayState,
  ItemState,
  TaskIntent,
  ValidatedTaskInstance,
} from '@core/types';
import type { WorldSnapshot } from '@core/ports';
import { createRng, hash32 } from '@core/rng';
import { fixedClock } from '@core/clock';
import { createScheduler } from '@core/scheduler/scheduler';
import { createCurriculumGraph } from '@core/curriculum/graph';
import { countingAtomForOneTimes, isOneTimesFact } from '@core/curriculum/tableLadder';
import { initItemState } from '@core/scheduler/stability';
import { createEmptyLearnerState, createLearnerModel } from '@core/learner/learnerModel';
import { createDiagnosisEngine } from '@core/feedback/diagnosis';
import { createFeedbackPlanner } from '@core/feedback/planner';
import { assembleEvidence } from '@core/evidence/assemble';
import { createSessionDirector } from '@core/session/director';
import { DeterministicTaskGenerator } from '@core/generator/generator';
import { deliveredFact, matchesRequestedFact } from '@core/generator/deliveredFact';
import { parseFactOperands } from '@core/generator/authoring';
import { nextPracticeFact, practiceFacts } from '@core/scheduler/tablePractice';
import {
  ANSWER_REPEAT_LAST_PENALTY,
  ANSWER_REPEAT_RECENT_PENALTY,
  answerRepeatPenalty,
  rememberAnswer,
  sanitiseRecentAnswers,
} from '@core/generator/answerVariety';
import { learning } from '@tuning/index';
import { atoms, clusterOrder, probeAnchorAtomIds, tableSteps } from '@content/atoms';
import { templates } from '@content/templates';
import { misconceptionRules } from '@content/misconceptions';
import { animalRegistry, starterSpecies } from '@content/animals';
import { wholesalerItems } from '@content/wholesaler';
import { currencies } from '@content/currencies';
import { catalogue } from '@content/strings';
import { choreCanPose, choreMinigames, choreOwnsTemplate, fallbackAtomFor, placeCanPose } from '@app/game';

const WINDOW = learning.generator.recentAnswerWindow;

// ---------------------------------------------------------------------------
// The pure guard
// ---------------------------------------------------------------------------

describe('answer memory and repeat penalty', () => {
  it('is zero with no memory, or for an answer outside the window', () => {
    expect(answerRepeatPenalty(5, [])).toBe(0);
    expect(answerRepeatPenalty(5, [1, 2, 3])).toBe(0);
    const old = [5, ...Array.from({ length: WINDOW }, (_, i) => 20 + i)];
    expect(answerRepeatPenalty(5, old)).toBe(0);
  });

  it('weighs the answer just met far above one met earlier', () => {
    expect(answerRepeatPenalty(5, [5, 1, 2])).toBe(ANSWER_REPEAT_RECENT_PENALTY);
    expect(answerRepeatPenalty(5, [1, 2, 5])).toBe(
      ANSWER_REPEAT_LAST_PENALTY + ANSWER_REPEAT_RECENT_PENALTY,
    );
    expect(answerRepeatPenalty(5, [5, 5, 1])).toBe(2 * ANSWER_REPEAT_RECENT_PENALTY);
    expect(answerRepeatPenalty(5, [1, 2, 5])).toBeGreaterThan(answerRepeatPenalty(5, [5, 5, 1]));
  });

  it('remembers the newest answers only, oldest first', () => {
    let memory: number[] = [];
    for (let i = 1; i <= WINDOW + 3; i++) memory = rememberAnswer(memory, i);
    expect(memory).toHaveLength(WINDOW);
    expect(memory[memory.length - 1]).toBe(WINDOW + 3);
    expect(memory[0]).toBe(4);
  });

  it('reads an old or damaged save as an empty memory', () => {
    expect(sanitiseRecentAnswers(undefined)).toEqual([]);
    expect(sanitiseRecentAnswers('5,5')).toEqual([]);
    expect(sanitiseRecentAnswers([3, 'x', null, Number.NaN, 7])).toEqual([3, 7]);
    expect(rememberAnswer(undefined, 4)).toEqual([4]);
  });
});

// ---------------------------------------------------------------------------
// The generator
// ---------------------------------------------------------------------------

const currencyRegistry = Object.fromEntries(currencies.map((c) => [c.code, c]));
const newGenerator = (available = templates) =>
  new DeterministicTaskGenerator(
    {
      templates: available,
      animals: animalRegistry,
      currencies: currencyRegistry,
      wholesaler: wholesalerItems,
      resolveString: (k: string) => catalogue[k]?.text ?? k,
    },
    'test',
  );
const starterAnimals = animalRegistry
  .filter((d) => starterSpecies.includes(d.speciesId))
  .flatMap((d) => d.defaultNames.slice(0, d.count).map((name) => ({ speciesId: d.speciesId, name })));
const world = (locationId: string | null): WorldSnapshot => ({
  animals: starterAnimals,
  unlockedSpecies: [...starterSpecies],
  supplies: {},
  currencyCode: 'GBP',
  locationId,
});

function intentFor(atomId: AtomId): TaskIntent {
  return {
    cueItemId: `${atomId}#story`,
    atomId,
    familyId: atoms.find((a) => a.id === atomId)?.factFamilyId ?? `fam.${atomId}`,
    promptForm: 'story',
    targetRepresentation: 'pictorial',
    stage: 'M1',
    purpose: 'choreRequired',
    schedulerReason: 'test',
    selectionReasonCodes: ['choreRequired'],
    predictedRecall: null,
    previousIntervalSeconds: null,
    contextNovelty: 'practised',
    isBridgeItem: false,
    isDelayedCheck: false,
  } as TaskIntent;
}

function gen(
  g: DeterministicTaskGenerator,
  atomId: AtomId,
  seed: string,
  recentAnswers?: readonly number[],
  tag = 'water',
  loc = 'goat-pen',
): ValidatedTaskInstance {
  return g.generate({
    profileId: 'p',
    intent: intentFor(atomId),
    scaffold: 'C',
    world: world(loc),
    recentContextFamilies: [],
    rng: createRng(seed),
    scenarioTag: tag,
    ...(recentAnswers ? { recentAnswers } : {}),
  });
}

describe('generator answer variety', () => {
  const coop = {
    ...world('chicken-coop'),
    animals: [{ speciesId: 'chicken', name: 'Pepper' }],
    unlockedSpecies: ['chicken'],
  };
  const groups = 'mult.concept.equal-groups';

  it('can still review real equal groups at a one-hen water round', () => {
    for (const targetRepresentation of ['pictorial', 'animal-manipulative'] as const) {
      const generator = newGenerator();
      const jobs = Array.from({ length: 20 }, (_, i) => generator.generate({
        profileId: 'new-keeper', world: coop, scenarioTag: 'water', smallGroups: true,
        intent: { ...intentFor(groups), targetRepresentation, stage: 'M0' },
        scaffold: 'C', recentContextFamilies: [], rng: createRng(`water-${i}`),
      }));
      for (const job of jobs) {
        expect(choreOwnsTemplate(job.templateId, 'water')).toBe(true);
        const fact = deliveredFact(job, groups);
        expect(fact, job.canonicalExpression).not.toBeNull();
        expect(isOneTimesFact(fact!), job.canonicalExpression).toBe(false);
      }
      if (targetRepresentation === 'animal-manipulative') {
        expect(jobs.some(job => job.templateId === 'water-rack-array' && job.representation === 'neutral-manipulative')).toBe(true);
      }
    }
  });

  it('a lone animal can still get water if only counting is possible, without claiming a groups review', () => {
    const generator = newGenerator(templates.filter(t => t.templateId === 'water-round-order'));
    expect(generator.canPose(groups, () => true, coop)).toBe(false);
    expect(newGenerator().canPose(groups, t => t.scenarioTags.includes('water'), coop)).toBe(true);
    const job = generator.generate({
      profileId: 'new-keeper', world: coop, scenarioTag: 'water', smallGroups: true,
      intent: intentFor(groups), scaffold: 'C', recentContextFamilies: [], rng: createRng('one-hen'),
    });
    expect(job.templateId).toBe('water-round-order');
    expect(countingAtomForOneTimes(deliveredFact(job, groups)!)).toMatch(/^counting\./);
  });

  it('a fixed ration still leaves different early groups when the keeper needs another go', () => {
    // Each goat needs four scoops. While the tens are the only open step
    // the permitted totals are 8 and 20, so the group count can be 2 or 5.
    const available = templates.filter(t => t.templateId === 'feed-group-making');
    const intent = intentFor('div.concept.grouping');
    for (const last of [2, 5]) {
      const jobs = Array.from({ length: 32 }, (_, i) => newGenerator(available).generate({
        profileId: 'new-keeper', world: world('goat-pen'), scenarioTag: 'feeding', smallGroups: true,
        intent: { ...intent, purpose: 'relearn', selectionReasonCodes: ['TEACHING_MODE'] },
        scaffold: 'C', recentContextFamilies: [], rng: createRng(`ration-${i}`), recentAnswers: [last],
      }));
      for (const job of jobs) {
        expect(job.canonicalExpression).toMatch(/^(8|20) \/ 4$/);
        expect([2, 5]).toContain(job.canonicalAnswer);
      }
      const repeats = jobs.filter(job => job.canonicalAnswer === last).length;
      expect(repeats).toBeLessThan(jobs.length / 2);
    }
  });

  it('an empty or absent memory changes nothing', () => {
    for (const seed of ['a', 'b', 'c', 'd']) {
      const before = gen(newGenerator(), 'div.concept.sharing', seed, undefined, 'feeding');
      const after = gen(newGenerator(), 'div.concept.sharing', seed, [], 'feeding');
      expect(after.contentHash).toBe(before.contentHash);
    }
  });

  it('steers a free choice of numbers off the answer just met, deterministically', () => {
    let moved = 0;
    for (let i = 0; i < 20; i++) {
      const seed = `s${i}`;
      const free = gen(newGenerator(), 'bonds.partwhole', seed);
      const memory = [free.canonicalAnswer];
      const guarded = gen(newGenerator(), 'bonds.partwhole', seed, memory);
      const again = gen(newGenerator(), 'bonds.partwhole', seed, memory);
      expect(again.contentHash).toBe(guarded.contentHash);
      expect(guarded.canonicalAnswer).not.toBe(free.canonicalAnswer);
      if (guarded.contentHash !== free.contentHash) moved++;
    }
    expect(moved).toBe(20);
  });

  it('never bends a fact: a review of 5 + 5 keeps its answer, and its pictures match', () => {
    for (const seed of ['a', 'b', 'c']) {
      const inst = gen(newGenerator(), 'bonds.to10.5plus5', seed, [5, 5, 5, 5]);
      expect(matchesRequestedFact(inst, 'bonds.to10.5plus5')).toBe(true);
      expect([5, 10]).toContain(inst.canonicalAnswer);
    }
  });

  it('a memory full of the true answer never costs a requested fact its delivery', () => {
    const facts = [
      'bonds.to10.3plus7',
      'bonds.to10.5plus5',
      'bonds.to20.6plus14',
      'mult.fact.3x4',
      'mult.fact.5x2',
      'div.fact.12by3',
      'div.fact.20by5',
    ].filter((id) => atoms.some((a) => a.id === id));
    expect(facts.length).toBeGreaterThanOrEqual(5);
    const places: [string, string][] = [
      ['feeding', 'goat-pen'],
      ['water', 'rabbit-run'],
      ['mucking-out', 'chicken-coop'],
      ['egg-collection', 'chicken-coop'],
    ];
    let checked = 0;
    for (const fact of facts) {
      for (const [tag, loc] of places) {
        for (const seed of ['a', 'b', 'c']) {
          const free = gen(newGenerator(), fact, seed, undefined, tag, loc);
          if (!matchesRequestedFact(free, fact)) continue;
          const a = free.canonicalAnswer;
          const guarded = gen(newGenerator(), fact, seed, [a, a, a, a], tag, loc);
          expect(matchesRequestedFact(guarded, fact), `${fact} at ${tag}/${loc} seed ${seed}`).toBe(true);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(20);
  });
});

// ---------------------------------------------------------------------------
// A fresh farm's first mornings, replayed headlessly (mirrors game.ts's chore
// launch and recordActivity; the chore fallback is the app's own function)
// ---------------------------------------------------------------------------

interface Row {
  day: number;
  atom: string;
  template: string;
  answer: number;
}

function simulate(profileId: string, days: number, wrongEvery: number): Row[] {
  const clock = fixedClock(1_765_000_000_000);
  const itemStates = new Map<string, ItemState>();
  let learner = createEmptyLearnerState(profileId);
  const curriculum = createCurriculumGraph({ atoms, clusterOrder, probeAnchorAtomIds, clock });
  const rng = createRng(hash32(profileId) ^ 0x5eed, 'session');
  const scheduler = createScheduler({
    clock,
    rng,
    curriculum,
    tableSteps,
    data: { itemStates: () => [...itemStates.values()], learnerState: () => learner },
    canPoseNew: (atomId: AtomId) => choreCanPose(atomId, todaysChores),
  });
  let todaysChores: ChoreId[] = [];
  const learnerModel = createLearnerModel({
    atoms,
    schedulerState: (a: AtomId) => {
      for (const s of itemStates.values()) if (s.atomId === a) return s.masteryState;
      return null;
    },
  });
  const diagnosis = createDiagnosisEngine({ rules: misconceptionRules });
  const planner = createFeedbackPlanner({
    rules: misconceptionRules,
    strategyIdsForAtom: (id) => atoms.find((a) => a.id === id)?.strategyIds ?? [],
  });
  const generator = newGenerator();
  let seq = 1;
  let lastDay = 0;
  const director = createSessionDirector({ lastDayNumber: () => lastDay });
  const rows: Row[] = [];
  const adhoc = (atomId: AtomId): TaskIntent => ({
    ...intentFor(atomId),
    stage: learner.atoms[atomId]?.stage ?? 'M1',
  });
  const generate = (intent: TaskIntent, tag: string, loc: string) =>
    generator.generate({
      profileId,
      intent,
      scaffold: learnerModel.scaffoldFor(intent.atomId, learner),
      world: world(loc),
      recentContextFamilies: learner.atoms[intent.atomId]?.recentContextFamilies ?? [],
      rng: rng.fork(`gen-${seq}`),
      recentAnswers: sanitiseRecentAnswers(learner.recentAnswers),
      // As game.ts's generateFor: small groups while only the tens are open (N-63).
      smallGroups: (scheduler.tableStatusFor(learner, [...itemStates.values()])?.openSteps ?? 2) <= 1,
      scenarioTag: tag,
    });

  for (let d = 1; d <= days; d++) {
    let day: GameDayState = director.startDay(profileId);
    todaysChores = day.chores.map((c) => c.choreId);
    const plan = scheduler.buildSessionPlan(profileId, 12, clock.nowUtcMs());
    for (const chore of day.chores) {
      const choreId = chore.choreId;
      const now = clock.nowUtcMs();
      const spare = () => fallbackAtomFor(choreId, {
        placed: learner.discoveryComplete, items: itemStates, nowMs: now,
        usedToday: day.tableFacts ?? [], recentAnswers: learner.recentAnswers,
      });
      // The opening is built on ten (N-61): while the child is being placed,
      // every other job is a bond to 10, as the game's chore launcher does.
      const opening = !learner.discoveryComplete ? nextPracticeFact('bonds-10', day, itemStates, now) : null;
      let intent = opening ? adhoc(opening) : scheduler.nextTaskIntent(plan, day, (id) => placeCanPose(id, choreId)) ?? adhoc(spare());
      let instance: ValidatedTaskInstance;
      try {
        instance = generate(intent, choreId, chore.habitat);
      } catch {
        intent = adhoc(spare());
        instance = generate(intent, choreId, chore.habitat);
      }
      if (
        !choreMinigames(choreId).includes(String(instance.minigameId)) ||
        !choreOwnsTemplate(instance.templateId, choreId)
      ) {
        intent = adhoc(spare());
        instance = generate(intent, choreId, chore.habitat);
      }
      // The new water fallback must still land on a watering job.
      if (choreId === 'water') {
        expect(choreOwnsTemplate(instance.templateId, 'water'), instance.templateId).toBe(true);
      }
      rows.push({ day: d, atom: intent.atomId, template: instance.templateId, answer: instance.canonicalAnswer });
      // The job is done; an opening bond joins the day's practised facts.
      day = {
        ...day,
        ...(opening && intent.atomId === opening && matchesRequestedFact(instance, opening)
          ? { tableFacts: [...(day.tableFacts ?? []), opening] } : {}),
        chores: day.chores.map((c) => (c.choreId === choreId && c.habitat === chore.habitat ? { ...c, status: 'done' } : c)),
      };

      // ---- the child answers; recordActivity's learning pipeline ----
      const correct = wrongEvery <= 0 || rows.length % wrongEvery !== 0;
      const ans = instance.canonicalAnswer;
      const result: ActivityResult = {
        taskInstanceId: instance.instanceId,
        minigameId: instance.minigameId,
        firstResponse: correct ? ans : ans + 1,
        finalResponse: correct ? ans : ans + 1,
        mathematicallyCorrect: correct,
        selfCorrected: false,
        independentlyCorrect: correct,
        assistLevel: 0,
        hints: [],
        errorCodes: [],
        misconceptionCode: null,
        repaired: false,
        workedSolutionShown: false,
        randomSearch: false,
        representationRevealCount: 0,
        latency: {
          decisionMs: 3000,
          executionMs: 2000,
          excludedMs: 0,
          interactionDemand: instance.interactionDemand,
          renderReadyAt: 0,
          firstActionAt: 3000,
          submittedAt: 5000,
          interrupted: false,
          backgroundMs: 0,
        },
        misdropCount: 0,
        undoCount: 0,
        instructionReplays: 0,
        dragCancellations: 0,
        nearMissCount: 0,
        inputModesUsed: ['tapToPlace'],
        strategyObservations: [],
        usedManipulative: true,
        stateSnapshots: [],
        completionState: 'completed',
      };
      learner = { ...learner, recentAnswers: rememberAnswer(learner.recentAnswers, ans) };
      let noCredit = false;
      if (!matchesRequestedFact(instance, intent.atomId)) {
        const actual = deliveredFact(instance, intent.atomId);
        if (actual && atoms.some((a) => a.id === actual)) {
          intent = adhoc(actual);
          instance = { ...instance, intent };
        } else noCredit = true;
      }
      const dx = diagnosis.diagnose(result, instance, learner);
      const prev =
        itemStates.get(intent.cueItemId) ??
        initItemState({
          profileId,
          cueItemId: intent.cueItemId,
          familyId: intent.familyId,
          atomId: intent.atomId,
          difficultyDefault: atoms.find((a) => a.id === intent.atomId)?.difficultyDefault ?? 0.3,
        });
      const record: EvidenceRecord = assembleEvidence({
        instance,
        result,
        intent,
        diagnosis: dx,
        stateBefore: [],
        stateAfter: [],
        adaptation: {
          presentationModesOffered: [],
          presentationModesUsed: [],
          inputMode: 'tapToPlace',
          adaptationReasonsActive: [],
          accessDiscountApplied: 0,
          childRelativeLatencyZ: null,
        },
        session: {
          profileId,
          sessionId: `s-${d}`,
          seq,
          gameDay: day.dayNumber,
          dayPhase: 'morning',
          appVersion: 'test',
          contentVersion: 'test',
        },
        clock,
        scaffoldLevel: learnerModel.scaffoldFor(intent.atomId, learner),
        scaffolds: null,
        scored: true,
      });
      seq++;
      clock.advance(60_000);
      if (noCredit) continue;
      itemStates.set(intent.cueItemId, scheduler.applyOutcome(prev, record));
      learner = learnerModel.processEvidence(record, learner);
      const skill = atoms.find((a) => a.id === intent.atomId)?.skillTags?.[0] ?? 'general';
      const fb = planner.plan(result, dx, learnerModel.masteryTier(skill, learner), instance);
      if (dx.probeRequest) scheduler.requestProbe(dx.probeRequest);
      for (const f of fb.followUps) scheduler.requestFollowUp(f);
      day = director.onActivityResolved(day, record);
    }
    lastDay = d;
    clock.advance(86_400_000);
  }
  return rows;
}

/**
 * Thresholds (a morning is ten maths tasks on the starter farm):
 *  - no single answer on more than 3 of a day's tasks (30%; the 25% asked
 *    for is 2.5 tasks, and a day must be allowed its one fixed review);
 *  - no answer twice in a row unless the second task is a fact whose
 *    numbers are fixed (a spaced review keeps its true answer).
 */
const MAX_SAME_ANSWER_PER_DAY = 3;

describe('a fresh farm varies its answers', () => {
  const profiles = ['p-alpha', 'p-bravo', 'p-charlie', 'p-delta', 'p-echo', 'p-fox'];
  for (const wrongEvery of [0, 4]) {
    it(`first three mornings, ${wrongEvery ? 'one answer in four wrong' : 'all right'}`, () => {
      for (const pid of profiles) {
        const rows = simulate(pid, 3, wrongEvery);
        for (let d = 1; d <= 3; d++) {
          const today = rows.filter((r) => r.day === d);
          const counts = new Map<number, number>();
          for (const r of today) counts.set(r.answer, (counts.get(r.answer) ?? 0) + 1);
          const [topAnswer, topCount] = [...counts].sort((a, b) => b[1] - a[1])[0]!;
          expect(topCount, `${pid} day ${d}: ${topAnswer} on ${topCount}/${today.length}`).toBeLessThanOrEqual(
            MAX_SAME_ANSWER_PER_DAY,
          );
        }
        for (let i = 1; i < rows.length; i++) {
          if (rows[i]!.answer !== rows[i - 1]!.answer) continue;
          expect(
            parseFactOperands(rows[i]!.atom),
            `${pid} task ${i}: ${rows[i - 1]!.template} then ${rows[i]!.template}, both ${rows[i]!.answer}`,
          ).not.toBeNull();
        }
      }
    });
  }

  it('a spare water job is a bond to 10 that moves, never 5 + 5 every time', () => {
    const items = new Map<string, ItemState>();
    const base = { items, nowMs: 1_765_000_000_000 };
    const bonds = new Set(practiceFacts('bonds-10'));
    // Before and after placement alike, water's spare is a bond to 10.
    for (const placed of [false, true]) {
      const id = fallbackAtomFor('water', { ...base, placed });
      expect(bonds.has(id), id).toBe(true);
    }
    // The pair holding the answer just met is passed over while another is free.
    for (const last of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
      const f = parseFactOperands(fallbackAtomFor('water', { ...base, placed: true, recentAnswers: [last] }))!;
      expect(f.a !== last && f.b !== last, `last answer ${last}`).toBe(true);
    }
    // Pairs already practised today are passed over too, so the pair rotates.
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) seen.push(fallbackAtomFor('water', { ...base, placed: true, usedToday: seen }));
    expect(new Set(seen).size).toBe(4);
  });

  it('while placing, every spare job is a bond to 10; after, the other chores take their own concept', () => {
    const ctx = { items: new Map<string, ItemState>(), nowMs: 1_765_000_000_000 };
    const bonds = new Set(practiceFacts('bonds-10'));
    for (const c of ['feeding', 'water', 'mucking-out', 'egg-collection'] as const) {
      expect(bonds.has(fallbackAtomFor(c, { ...ctx, placed: false })), c).toBe(true);
    }
    for (const c of ['feeding', 'mucking-out', 'egg-collection'] as const) {
      expect(parseFactOperands(fallbackAtomFor(c, { ...ctx, placed: true })), c).toBeNull();
    }
  });
});
