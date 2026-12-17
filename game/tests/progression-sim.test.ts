/**
 * Progression slice 1 — simulated children, headless, on the repo's own
 * scheduler, curriculum graph, learner model, generator and arrival engine.
 *
 * Each simulated morning runs the same pipeline the game's chore launcher
 * runs: opening bonds while a new keeper is being placed, otherwise the
 * scheduler's next intent (or the chore's own fallback); the generator with
 * the live herd; the big-herd guard; the one-animal → counting rule; then the
 * evidence is assembled and applied exactly as recordActivity does.
 *
 *  - A child who answers everything right meets the tables in the project's
 *    order (10 → 5/2 → 4 → 8 → 3 → 6/9 → 7 → 12/11) and never sees a 1× fact.
 *  - A child who answers only number bonds still gets every arrival, on the
 *    same mornings.
 *  - Steady and struggling children climb the ladder on every replayed seed
 *    (N-63), with the generator's answer memory exactly as the game runs it.
 */

import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type {
  ActivityResult, ChoreId, GameDayState, ItemState, LearnerState, TaskIntent, ValidatedTaskInstance, WorldSave,
} from '@core/types';
import type { WorldSnapshot } from '@core/ports';
import { DAY_MS, fixedClock } from '@core/clock';
import { createRng } from '@core/rng';
import { createCurriculumGraph } from '@core/curriculum/graph';
import { decideStage, previousStage } from '@core/curriculum/stageEngine';
import { createScheduler } from '@core/scheduler/scheduler';
import { initItemState } from '@core/scheduler/stability';
import { choosePracticeFact, nextPracticeFact } from '@core/scheduler/tablePractice';
import { createLearnerModel, createEmptyLearnerState } from '@core/learner/learnerModel';
import { assembleEvidence } from '@core/evidence/assemble';
import { DeterministicTaskGenerator } from '@core/generator/generator';
import { deliveredFact, matchesRequestedFact } from '@core/generator/deliveredFact';
import { herdForcedAboveLevel } from '@core/generator/herdGuard';
import { rememberAnswer, sanitiseRecentAnswers } from '@core/generator/answerVariety';
import { fitsSmallGroups, smallGroupsApply } from '@core/generator/generator';
import { countingAtomForOneTimes, familyStates, isOneTimesFact, noteFirstTry, tablesOf } from '@core/curriculum/tableLadder';
import { noteCareMorning, welcomeArrivals } from '@core/economy/arrivals';
import { buildChores } from '@core/session/director';
import { atoms, clusterOrder, probeAnchorAtomIds, tableSteps } from '@content/atoms';
import { animalRegistry } from '@content/animals';
import { arrivalQueue, companionCycle } from '@content/arrivals';
import { templates } from '@content/templates';
import { currencies } from '@content/currencies';
import { wholesalerItems } from '@content/wholesaler';
import { catalogue } from '@content/strings';
import { choreCanPose, choreMinigames, choreOwnsTemplate, newWorldSave, placeConceptAtom, placeHasOwnJobs, placeSpareAtom, spareBondFact } from '@app/game';
import { templateServesAtom } from '@core/generator/authoring';
import { learning } from '@tuning/index';

const P = 'p-sim';
const WATCH = ['mult.concept.equal-groups', 'mult.concept.array', 'mult.concept.notation', 'div.concept.sharing', 'div.concept.grouping'];
const T0 = Date.UTC(2026, 0, 5, 8, 0, 0);
const ARRIVALS = { queue: arrivalQueue, companions: companionCycle };
const SESSION_MINUTES = 22;

/** Right, wrong, right after a nudge, or "Not today" (recorded unscored, as the game does). */
type Child = (atomId: string, codes: readonly string[]) => boolean | 'helped' | 'decline';

interface SimResult {
  /** First day each table was open for new facts. */
  tableOpenedDay: Map<number, number>;
  /** First day each table counted as shown (secured or known for now). */
  tableShownDay: Map<number, number>;
  /** First day a fact of each table reached the child. */
  tableMetDay: Map<number, number>;
  /** First day each watched concept was ConceptSecure or beyond. */
  secureDay: Map<string, number>;
  /** First day a tens fact arrived as an ordinary new item (not a probe). */
  firstNewTensDay?: number;
  /** Scored answers right / scored answers. */
  rightRate: number;
  /** Every fact atom that reached the child, in order. */
  delivered: string[];
  /** Day → species present. */
  herdByDay: Map<number, Record<string, number>>;
  oneTimesSeen: string[];
  forcedAboveLevel: string[];
  /** Every job's answer: day, atom, template, answer, and its sum. */
  answers: { day: number; atomId: string; templateId: string; answer: number; why: string; expression: string; firstStep: boolean }[];
  /** For the report: notation's evidence by representation on day 40 (accuracy/evidence). */
  notationDay40?: string;
}

function simulate(child: Child, days: number): SimResult {
  const clock = fixedClock(T0);
  const curriculum = createCurriculumGraph({ atoms, clusterOrder, probeAnchorAtomIds, clock });
  const items = new Map<string, ItemState>();
  let learner: LearnerState = createEmptyLearnerState(P);
  const learnerModel = createLearnerModel({
    atoms,
    schedulerState: (atomId) => [...items.values()].find((s) => s.atomId === atomId)?.masteryState ?? null,
  });
  const scheduler = createScheduler({
    clock, rng: createRng('sim'), curriculum, tableSteps,
    data: { itemStates: () => [...items.values()], learnerState: () => learner },
    // As the game: new items only from what today's chores can pose (N-63).
    canPoseNew: (atomId) => choreCanPose(atomId, todaysChores.map((c) => c.choreId)),
  });
  let todaysChores: GameDayState['chores'] = [];
  const gen = new DeterministicTaskGenerator(
    {
      templates, animals: animalRegistry,
      currencies: Object.fromEntries(currencies.map((c) => [c.code, c])),
      wholesaler: wholesalerItems,
      resolveString: (key: string) => catalogue[key]?.text ?? key,
    },
    'sim',
  );
  let save: WorldSave = newWorldSave(P);
  const out: SimResult = {
    tableOpenedDay: new Map(), tableShownDay: new Map(), tableMetDay: new Map(), secureDay: new Map(), rightRate: 0, delivered: [], herdByDay: new Map(), oneTimesSeen: [], forcedAboveLevel: [], answers: [],
  };
  let seq = 0;
  let scoredN = 0, rightN = 0;

  const adhoc = (atomId: string, codes: string[] = []): TaskIntent => ({
    cueItemId: `${atomId}#story`, atomId,
    familyId: atoms.find((a) => a.id === atomId)?.factFamilyId ?? `fam.${atomId}`,
    promptForm: 'story', targetRepresentation: 'pictorial', stage: learner.atoms[atomId]?.stage ?? 'M1',
    purpose: 'choreRequired', schedulerReason: 'sim', selectionReasonCodes: ['choreRequired', ...codes],
    predictedRecall: null, previousIntervalSeconds: null, contextNovelty: 'practised',
    isBridgeItem: false, isDelayedCheck: false,
  });

  for (let d = 1; d <= days; d++) {
    clock.advance(T0 + (d - 1) * DAY_MS - clock.nowUtcMs());
    save = welcomeArrivals(save, animalRegistry, ARRIVALS);
    const herd: Record<string, number> = {};
    for (const a of save.animals) herd[a.speciesId] = (herd[a.speciesId] ?? 0) + 1;
    out.herdByDay.set(d, herd);
    const unlocked = animalRegistry.filter((def) => save.unlockedSpecies.includes(def.speciesId));
    let day: GameDayState = {
      dayNumber: d, phase: 'morning',
      chores: buildChores(d, unlocked.map((def) => def.habitat), unlocked.filter((def) => def.care.producesEggs).map((def) => def.habitat),
        Object.fromEntries(unlocked.flatMap((def) => def.care.jobs ? [[def.habitat, def.care.jobs]] : []))),
      deferredCues: [], tableFacts: [],
    } as unknown as GameDayState;
    todaysChores = day.chores;
    const plan = scheduler.buildSessionPlan(P, SESSION_MINUTES, clock.nowUtcMs());
    learner = { ...learner, overloadedSessions: plan.overloadedSessions };
    const ladder = scheduler.tableStatusFor(learner, [...items.values()])!;
    for (const t of ladder.open) if (!out.tableOpenedDay.has(t)) out.tableOpenedDay.set(t, d);
    for (const t of [...ladder.secured, ...ladder.known]) if (!out.tableShownDay.has(t)) out.tableShownDay.set(t, d);

    for (const chore of day.chores) {
      const now = clock.nowUtcMs();
      const choreId = chore.choreId;
      const world: WorldSnapshot = {
        animals: save.animals.map((a) => ({ speciesId: a.speciesId, name: a.name })),
        unlockedSpecies: save.unlockedSpecies, supplies: {}, currencyCode: 'GBP', locationId: chore.habitat ?? null,
      };
      // The game's own generator request (generateFor in game.ts): the answer
      // memory (N-57) and small groups while only the tens are open (N-63).
      const firstStep = (scheduler.tableStatusFor(learner, [...items.values()])?.openSteps ?? 2) <= 1;
      const generate = (intent: TaskIntent): ValidatedTaskInstance => gen.generate({
        profileId: P, intent, scaffold: learnerModel.scaffoldFor(intent.atomId, learner), world,
        recentContextFamilies: [], rng: createRng(`sim-${seq}-${intent.atomId}`), scenarioTag: choreId,
        recentAnswers: sanitiseRecentAnswers(learner.recentAnswers), smallGroups: firstStep,
      });
      // The game's own spare-job rule (N-57/N-61), with its answer memory.
      const spareCtx = () => ({
        placed: learner.discoveryComplete, items, nowMs: now,
        usedToday: day.tableFacts ?? [], recentAnswers: learner.recentAnswers,
      });
      const spare = () => placeSpareAtom(chore.habitat, choreId, spareCtx());
      // The game's guard at a place with jobs of its own (the brooder).
      const servesAsked = (task: ValidatedTaskInstance, asked: TaskIntent) => {
        if (!placeHasOwnJobs(chore.habitat)) return true;
        const tpl = templates.find((x) => x.templateId === task.templateId);
        return !!tpl && templateServesAtom(tpl, asked.atomId) && matchesRequestedFact(task, asked.atomId);
      };
      const openingBonds = !learner.discoveryComplete;
      const practice = nextPracticeFact(openingBonds ? 'bonds-10' : null, day, items, now);
      const opening = openingBonds && (day.tableFacts?.length ?? 0) < 3 ? choosePracticeFact('bonds-10', items, now, day.tableFacts ?? []) : null;
      let intent = placeHasOwnJobs(chore.habitat) ? (opening ? adhoc(opening, ['OPENING_BONDS']) : adhoc(spare()))
        : practice ? adhoc(practice, ['OPENING_BONDS'])
        : scheduler.nextTaskIntent(plan, day) ?? adhoc(spare());
      let inst: ValidatedTaskInstance;
      try {
        inst = generate(intent);
      } catch {
        intent = adhoc(spare());
        inst = generate(intent);
      }
      if (!choreMinigames(choreId).includes(String(inst.minigameId)) || !choreOwnsTemplate(inst.templateId, choreId) || !servesAsked(inst, intent)) {
        const s = spare();
        intent = adhoc(intent.atomId === s ? placeConceptAtom(chore.habitat, choreId) : s);
        inst = generate(intent);
      }
      const states = () => [...items.values()];
      const forced = (task: ValidatedTaskInstance, asked: TaskIntent) => {
        const tpl = templates.find((x) => x.templateId === task.templateId);
        return !!tpl && herdForcedAboveLevel(task, tpl, asked.atomId, scheduler.tableStatusFor(learner, states()), states());
      };
      if (forced(inst, intent)) {
        for (const atomId of new Set([spare(), spareBondFact({ ...spareCtx(), usedToday: [] })])) {
          const other = adhoc(atomId);
          const task = generate(other);
          if (forced(task, other) || !choreOwnsTemplate(task.templateId, choreId) || !servesAsked(task, other)) continue;
          intent = other; inst = task; break;
        }
        if (forced(inst, intent)) out.forcedAboveLevel.push(`${d}:${inst.canonicalExpression}\n`);
      }

      // recordActivity's attribution: one animal → counting; else the delivered fact.
      const delivered = deliveredFact(inst, intent.atomId);
      let credited = true;
      if (delivered && isOneTimesFact(delivered) && /^(mult|div)\./.test(intent.atomId)) {
        const counting = countingAtomForOneTimes(delivered);
        if (counting) intent = adhoc(counting, ['ONE_ANIMAL_COUNTING']); else credited = false;
      } else if (!matchesRequestedFact(inst, intent.atomId)) {
        if (delivered && atoms.some((a) => a.id === delivered)) intent = adhoc(delivered, ['DELIVERED_FACT']);
        else credited = false;
      }
      if (/^(mult|div)\.fact\./.test(intent.atomId)) {
        out.delivered.push(intent.atomId);
        for (const t of tablesOf(intent.atomId)) if (!out.tableMetDay.has(t)) out.tableMetDay.set(t, d);
        if (intent.selectionReasonCodes.includes('NEW_ITEM') && !out.firstNewTensDay && tablesOf(intent.atomId).includes(10)) out.firstNewTensDay = d;
        if (isOneTimesFact(intent.atomId)) out.oneTimesSeen.push(`${d}:${intent.atomId}`);
      }
      out.answers.push({ day: d, atomId: intent.atomId, templateId: inst.templateId, answer: inst.canonicalAnswer, why: intent.selectionReasonCodes.filter((c) => c !== 'choreRequired').join('+') || intent.purpose, expression: inst.canonicalExpression, firstStep });
      const answer = child(intent.atomId, intent.selectionReasonCodes);
      // recordActivity: the answer joins the variety memory (N-57).
      learner = { ...learner, recentAnswers: rememberAnswer(learner.recentAnswers, inst.canonicalAnswer) };
      const declined = answer === 'decline';
      const helped = answer === 'helped';
      const correct = answer === true;
      const result: ActivityResult = {
        taskInstanceId: inst.instanceId, minigameId: inst.minigameId,
        firstResponse: correct ? inst.canonicalAnswer : -1, finalResponse: correct || helped ? inst.canonicalAnswer : -1,
        mathematicallyCorrect: correct || helped, selfCorrected: false, independentlyCorrect: correct, assistLevel: helped ? 1 : 0, hints: [],
        errorCodes: [], misconceptionCode: null, repaired: false, workedSolutionShown: false, randomSearch: false,
        representationRevealCount: 0,
        latency: { decisionMs: 2600, executionMs: 900, excludedMs: 0, interactionDemand: inst.interactionDemand,
          renderReadyAt: 0, firstActionAt: 2600, submittedAt: 3500, interrupted: false, backgroundMs: 0 },
        misdropCount: 0, undoCount: 0, instructionReplays: 0, dragCancellations: 0, nearMissCount: 0,
        inputModesUsed: ['tapToPlace'], strategyObservations: [], stateSnapshots: [],
        usedManipulative: correct && /manipulative/.test(String((inst as unknown as { representation?: string }).representation)),
        completionState: declined ? 'declined' : 'completed',
      };
      if (credited) {
        const scored = !declined && !intent.selectionReasonCodes.includes('TEACHING_MODE');
        if (scored) { scoredN++; if (correct) rightN++; }
        const prev = items.get(intent.cueItemId) ?? initItemState({
          profileId: P, cueItemId: intent.cueItemId, familyId: intent.familyId, atomId: intent.atomId,
          difficultyDefault: atoms.find((a) => a.id === intent.atomId)?.difficultyDefault ?? 0.3,
        });
        const record = assembleEvidence({
          instance: { ...inst, intent }, result, intent, diagnosis: null, stateBefore: [], stateAfter: [],
          adaptation: { presentationModesOffered: ['text'], presentationModesUsed: [], inputMode: 'tapToPlace',
            adaptationReasonsActive: [], accessDiscountApplied: 0, childRelativeLatencyZ: null },
          session: { profileId: P, sessionId: `s-${d}`, seq: seq++, gameDay: d, dayPhase: 'morning', appVersion: 'sim', contentVersion: 'sim' },
          clock, scaffoldLevel: learnerModel.scaffoldFor(intent.atomId, learner), scaffolds: null, scored,
        });
        const familyBefore = familyStates(intent.atomId, states());
        const next = scheduler.applyOutcome(prev, record);
        // The stage engine, as recordActivity runs it: concreteness fading.
        const stageBefore = learner.atoms[intent.atomId]?.stage ?? intent.stage;
        let stageAfter = stageBefore;
        let stageTrials = learner.atoms[intent.atomId]?.stageTrials ?? [];
        if (record.response.scored && !declined) {
          stageTrials = [...stageTrials, {
            stage: stageBefore, correct: correct || helped, assistLevel: helped ? 1 : 0, workedSolutionShown: false, randomSearch: false,
            misconceptionCode: null, activeResponseMs: 3500,
            isBridgeItem: intent.isBridgeItem || (result.usedManipulative && ['M0', 'M1', 'R0'].includes(stageBefore)),
            contextFamily: inst.contextFamily, transferDistance: record.task.transferDistance, sessionId: `s-${d}`,
          }].slice(-learning.manipulatives.stageTrialHistoryCap);
          const decision = decideStage(stageBefore, stageTrials, learner.latencyBaselines[inst.interactionDemand]?.ewmaMs ?? null);
          if (decision.kind === 'advance') {
            stageAfter = decision.to; stageTrials = [];
            scheduler.requestFollowUp({ kind: 'delayedTransfer', atomId: intent.atomId });
          } else if (decision.kind === 'restore' && decision.supports.includes('stageRegression')) {
            const back = previousStage(stageBefore);
            if (back) { stageAfter = back; stageTrials = []; }
          }
        }
        items.set(intent.cueItemId, next);
        learner = learnerModel.processEvidence({ ...record, stateAfter: [{
          atomId: intent.atomId, cueItemId: intent.cueItemId, stabilityDays: next.stabilityDays, difficulty: next.difficulty,
          masteryState: next.masteryState, channelMeans: {}, stage: stageAfter, supportLevel: 0 }] }, learner);
        const la = learner.atoms[intent.atomId];
        if (la) learner = { ...learner, atoms: { ...learner.atoms, [intent.atomId]: { ...la, stage: stageAfter, stageTrials } } };
        learner = noteFirstTry(learner, intent.atomId, familyBefore, scored && correct);
      }
      day = {
        ...day,
        ...(intent.selectionReasonCodes.includes('OPENING_BONDS') ? { tableFacts: [...(day.tableFacts ?? []), intent.atomId] } : {}),
        chores: day.chores.map((c) => (c === chore ? { ...c, status: 'done' } : c)),
      };
      clock.advance(90_000);
    }
    // Every pen job done: a morning of care (N-63). The value box is not
    // modelled, so nothing is settled; arrivals must not need it.
    save = noteCareMorning(save, day, `sim-day-${d}`);
    out.rightRate = scoredN ? rightN / scoredN : 0;
    if (d === 40) {
      const ch = learner.atoms['mult.concept.notation']?.channels ?? {};
      out.notationDay40 = (['conceptInteractive', 'conceptVisual', 'conceptSymbolic'] as const)
        .map((c) => { const b = ch[c]; return b ? `${c.slice(7)} ${(b.alpha / (b.alpha + b.beta)).toFixed(2)}/${b.effectiveEvidence.toFixed(1)}` : `${c.slice(7)} -`; }).join(', ');
      out.notationDay40 += `; notation jobs by day 40: ${out.answers.filter((a) => a.atomId === 'mult.concept.notation').length} jobs`;
    }
    for (const id of WATCH) {
      if (!out.secureDay.has(id) && ['ConceptSecure', 'Acquiring', 'Fluent', 'Durable'].includes(curriculum.deriveAtomState(id, learner, [...items.values()]))) out.secureDay.set(id, d);
    }
  }
  return out;
}

/** Right about `share` of the time (deterministic); says "Not today" to every "have a go?". */
function sometimesRight(share: number, seed: string): Child {
  const rng = createRng(seed);
  return (_atomId, codes) => (isProbe(codes) ? 'decline' : rng.next() < share);
}
/** Right first time about `share` of the time; otherwise gets there with a nudge. Declines probes. */
function rightOrHelped(share: number, seed: string): Child {
  const rng = createRng(seed);
  return (_atomId, codes) => (isProbe(codes) ? 'decline' : rng.next() < share ? true : 'helped');
}
/** Starts near `start` on anything new and improves with each go at it, to `top`. */
function improving(start: number, step: number, top: number, seed: string): Child {
  const rng = createRng(seed);
  const goes = new Map<string, number>();
  return (atomId, codes) => {
    if (isProbe(codes)) return 'decline';
    const n = goes.get(atomId) ?? 0;
    goes.set(atomId, n + 1);
    return rng.next() < Math.min(top, start + step * n);
  };
}
const isProbe = (codes: readonly string[]) => codes.includes('TABLE_PROBE') || codes.includes('STRETCH_PROBE');
const fmt = (m: Map<number, number>) => [...m.entries()].sort((a, b) => a[1] - b[1] || a[0] - b[0]).map(([t, d]) => `${t}×@${d}`).join(' ');

const STEP_OF = new Map(tableSteps.flatMap((step, i) => step.map((t) => [t, i] as const)));

/** Day each ladder step opened (a step opens when its first table does). */
const stepDays = (r: SimResult) => tableSteps.map((step) => Math.min(...step.map((t) => r.tableOpenedDay.get(t) ?? Infinity)));

/**
 * Replayed seeds per kind of child (N-63, N-70: pace is judged across seeds,
 * not on one). The suite replays 8 of each; `npm run test:pace` replays 16
 * under the same rules (110 to 160 s, too slow for every run). `SIM_SEEDS` runs
 * any number; `SIM_REPORT` writes the pace table to a file.
 */
const SEEDS = Number(process.env.SIM_SEEDS ?? 8);
const seedName = (kind: string, i: number) => (i === 0 ? kind : `${kind}-${i}`);

describe('progression slice 1 — simulated children', () => {
  const perfect = simulate(() => true, 70);
  const bondsOnly = simulate((atomId) => /^(bonds|counting)\./.test(atomId), 70);
  const steadyRuns = Array.from({ length: SEEDS }, (_, i) => seedName('steady', i))
    .map((seed) => ({ seed, r: simulate(sometimesRight(0.9, seed), 120) }));
  const strugglingRuns = Array.from({ length: SEEDS }, (_, i) => seedName('struggling', i))
    .map((seed) => ({ seed, r: simulate(rightOrHelped(0.6, seed), 120) }));

  const report = (name: string, r: SimResult) =>
    console.log(`[sim] ${name}: right first time ${Math.round(r.rightRate * 100)}%; tables opened ${fmt(r.tableOpenedDay)}; shown ${fmt(r.tableShownDay)}; concepts secure ${[...r.secureDay.entries()].map(([k, v]) => k.split('.').pop() + '@' + v).join(' ')}`);
  if (process.env.SIM_REPORT) {
    const rows = [...steadyRuns.map((x) => ({ kind: 'steady', ...x })), ...strugglingRuns.map((x) => ({ kind: 'struggling', ...x }))]
      .map(({ kind, seed, r }) => {
        const d = stepDays(r);
        return `${kind}\t${seed}\t${Math.round(r.rightRate * 100)}%\tsteps ${d.join(',')}\tgaps ${d.slice(1).map((x, i) => x - d[i]!).join(',')}`
          + `\tsecure ${[...r.secureDay.entries()].map(([k, v]) => k.split('.').pop() + '@' + v).join(' ')}\tnotation d40: ${r.notationDay40 ?? "-"}\tfirst new tens ${r.firstNewTensDay}\tshown10 ${r.tableShownDay.get(10)}`;
      });
    writeFileSync(process.env.SIM_REPORT, rows.join('\n') + '\n');
  }

  /**
   * Pace is judged across the seeds, not on any one of them (N-70). A replayed
   * child's right and wrong answers are drawn in sequence, so any change of
   * route reshuffles them and a single seed's slowest step measures that luck,
   * not the pacing. For each kind of child: every ladder step has a median of
   * at most 21 days and a 90th percentile of at most 40; no step on any seed
   * takes more than 60 (never stuck); the first ordinary new tens fact arrives
   * by a median of day 12, 90th percentile day 16.
   */
  // tensP90 is 18, not 16, and the tens-shown day is judged across seeds, not
  // per seed: the brooder adds two bonds-to-10 jobs every morning by design
  // (the chicks are the bonds animal, N-64..N-69), which moves a steady
  // child's first new tens fact a day or two later (N-69).
  const PACE = { stepMedian: 21, stepP90: 40, stepNever: 60, tensMedian: 12, tensP90: 18,
    shownMedian: 21, shownP90: 30, shownNever: 45 };
  const median = (xs: readonly number[]) => {
    const v = [...xs].sort((x, y) => x - y);
    const m = v.length >> 1;
    return v.length % 2 ? v[m]! : (v[m - 1]! + v[m]!) / 2;
  };
  /** Nearest-rank percentile: the smallest value with at least `q` of the seeds at or below it. */
  const percentile = (xs: readonly number[], q: number) => [...xs].sort((x, y) => x - y)[Math.ceil(q * xs.length) - 1]!;
  const STEP_NAMES = ['10 → 5/2', '5/2 → 4', '4 → 8', '8 → 3', '3 → 6/9', '6/9 → 7', '7 → 12/11'];

  function expectPace(kind: string, runs: readonly { seed: string; r: SimResult }[]): void {
    const days = runs.map(({ seed, r }) => {
      const d = stepDays(r); // 10; 5/2; 4; 8; 3; 6/9; 7; 12/11 — every step opens, in order
      for (const x of d) expect(x, seed).toBeLessThan(Infinity);
      for (let i = 1; i < d.length; i++) expect(d[i]!, seed).toBeGreaterThanOrEqual(d[i - 1]!);
      return d;
    });
    STEP_NAMES.forEach((name, i) => {
      const gaps = days.map((d) => d[i + 1]! - d[i]!);
      const where = `${kind}, step ${name}: ${gaps.join(',')}`;
      expect(median(gaps), where).toBeLessThanOrEqual(PACE.stepMedian);
      expect(percentile(gaps, 0.9), where).toBeLessThanOrEqual(PACE.stepP90);
      expect(Math.max(...gaps), where).toBeLessThanOrEqual(PACE.stepNever);
    });
    const tens = runs.map(({ r }) => r.firstNewTensDay ?? Infinity);
    expect(median(tens), `${kind}, first new tens: ${tens.join(',')}`).toBeLessThanOrEqual(PACE.tensMedian);
    expect(percentile(tens, 0.9), `${kind}, first new tens: ${tens.join(',')}`).toBeLessThanOrEqual(PACE.tensP90);
    const shown = runs.map(({ r }) => r.tableShownDay.get(10) ?? Infinity);
    const at = `${kind}, tens shown: ${shown.join(',')}`;
    expect(median(shown), at).toBeLessThanOrEqual(PACE.shownMedian);
    expect(percentile(shown, 0.9), at).toBeLessThanOrEqual(PACE.shownP90);
    expect(Math.max(...shown), at).toBeLessThanOrEqual(PACE.shownNever);
  }

  it('a steady child who never takes a "have a go?" opens the tens early and climbs the ladder at pace, across the seeds', () => {
    for (const { seed, r } of steadyRuns) {
      report(`steady ${seed} (90% right, misses unhelped, declines every probe)`, r);
      expect(r.rightRate, seed).toBeGreaterThan(0.85);
    }
    expectPace('steady', steadyRuns);
  });

  it('a child who struggles (right first time about 60%, the rest with a nudge) climbs at the same pace and is never stuck, across the seeds', () => {
    for (const { seed, r } of strugglingRuns) {
      report(`struggling ${seed} (60% right first time, otherwise helped; declines every probe)`, r);
      expect(r.rightRate, seed).toBeGreaterThan(0.5);
      expect(r.rightRate, seed).toBeLessThan(0.7);
    }
    expectPace('struggling', strugglingRuns);
  });

  it('keeps equal groups and sharing small until the tens are shown (N-63)', () => {
    const all = [perfect, bondsOnly, ...steadyRuns.map((x) => x.r), ...strugglingRuns.map((x) => x.r)];
    let checked = 0;
    for (const r of all) {
      for (const a of r.answers) {
        if (!a.firstStep || !smallGroupsApply(a.atomId) || a.why.includes('ONE_ANIMAL')) continue;
        checked++;
        expect(fitsSmallGroups({ canonicalExpression: a.expression, canonicalAnswer: a.answer }), `day ${a.day} ${a.atomId} ${a.templateId}: ${a.expression}`).toBe(true);
      }
    }
    expect(checked).toBeGreaterThan(50);
  });

  it('a child who answers everything right opens the tables in the agreed order, step by step', () => {
    const opened = [...perfect.tableOpenedDay.entries()].sort((a, b) => a[1] - b[1] || STEP_OF.get(a[0])! - STEP_OF.get(b[0])!);
    // For the report: the order and the day each table opened.
    console.log('[sim] perfect child, table opened on day:', opened.map(([t, d]) => `${t}×@${d}`).join(' '));
    // Every table opens within the run…
    for (const step of tableSteps) for (const t of step) expect(perfect.tableOpenedDay.has(t), `${t}× opened`).toBe(true);
    // …and never ahead of an earlier step's.
    for (const [t, d] of perfect.tableOpenedDay) {
      for (const [u, e] of perfect.tableOpenedDay) {
        if (STEP_OF.get(u)! < STEP_OF.get(t)!) expect(e, `${u}× before ${t}×`).toBeLessThanOrEqual(d);
      }
    }
    // Tables in one step open together.
    for (const step of tableSteps) {
      const days = step.map((t) => perfect.tableOpenedDay.get(t));
      expect(new Set(days).size).toBe(1);
    }
  });

  it('spreads the answers: bonds across 1 to 9, and fixed rations never fix the answer', () => {
    for (const r of [perfect, bondsOnly]) {
      const early = r.answers.filter((a) => a.day <= 14);
      // Bonds to 10: the missing part ranges over 1–9 and no value dominates
      // (a new farm heard "5" every morning when water fell back to 5 + 5).
      const bonds = early.filter((a) => /^bonds\.to10\./.test(a.atomId) && a.answer >= 1 && a.answer <= 9).map((a) => a.answer);
      expect(new Set(bonds).size).toBeGreaterThanOrEqual(6);
      for (const v of new Set(bonds)) expect(bonds.filter((x) => x === v).length / bonds.length, `bond answer ${v}`).toBeLessThan(0.4);
      // The stories built on a fixed daily ration still vary their answer.
      const ration = r.answers.filter((a) => a.day <= 30 && /^(feed-share-equal|feed-total-order|feed-group-making)$/.test(a.templateId));
      for (const v of new Set(ration.map((a) => a.answer))) {
        expect(ration.filter((a) => a.answer === v).length / ration.length, `ration answer ${v}`).toBeLessThanOrEqual(0.5);
      }
      // Overall, a job rarely repeats either of the two answers before it.
      let repeats = 0, jobs = 0;
      for (let d = 1; d <= 30; d++) {
        const xs = r.answers.filter((a) => a.day === d).map((a) => a.answer);
        for (let i = 1; i < xs.length; i++, jobs++) if (xs.slice(Math.max(0, i - 2), i).includes(xs[i]!)) repeats++;
      }
      expect(repeats / jobs).toBeLessThan(0.2);
    }
  });

  it('never offers, practises or credits a 1× fact', () => {
    expect(perfect.oneTimesSeen).toEqual([]);
    expect(bondsOnly.oneTimesSeen).toEqual([]);
  });

  it('a big herd never forces a fact above the child’s level', () => {
    expect(perfect.forcedAboveLevel).toEqual([]);
    expect(bondsOnly.forcedAboveLevel).toEqual([]);
  });

  it('a child who answers only bonds still gets every arrival, on the same mornings', () => {
    console.log('[sim] arrivals (perfect):', [...perfect.herdByDay.entries()].filter(([d]) => d <= 16)
      .map(([d, h]) => `d${d}:${Object.entries(h).map(([s, n]) => s + n).join(',')}`).join(' '));
    expect(bondsOnly.herdByDay).toEqual(perfect.herdByDay);
    expect(bondsOnly.tableOpenedDay.get(10)).toBe(1);
    // The bonds-only child is never moved past the tens…
    expect(bondsOnly.tableOpenedDay.has(5)).toBe(false);
    // …and their farm grows anyway: the ten chicks on morning 3 (slice 2),
    // the rabbit two mornings later, then one arrival at a time.
    expect(bondsOnly.herdByDay.get(2)).toEqual({ goat: 1, chicken: 1 });
    expect(bondsOnly.herdByDay.get(3)).toEqual({ goat: 1, chicken: 1, chick: 10 });
    expect(bondsOnly.herdByDay.get(5)).toEqual({ goat: 1, chicken: 1, chick: 10, rabbit: 1 });
    const total = (d: number) => Object.values(bondsOnly.herdByDay.get(d)!).reduce((a, b) => a + b, 0);
    for (let d = 2; d <= 70; d++) {
      const grew = total(d) - total(d - 1);
      const newSpecies = Object.keys(bondsOnly.herdByDay.get(d)!).length - Object.keys(bondsOnly.herdByDay.get(d - 1)!).length;
      // One arrival a morning at most: one companion, or one new pen's herd.
      if (grew > 1) expect(newSpecies).toBe(1);
      expect(grew).toBeGreaterThanOrEqual(0);
    }
    expect(Object.keys(bondsOnly.herdByDay.get(20)!).sort()).toEqual(['chick', 'chicken', 'cockerel', 'donkey', 'goat', 'guinea-pig', 'rabbit', 'sheep']);
    expect(bondsOnly.herdByDay.get(20)!.cockerel).toBe(1);
  });
});
