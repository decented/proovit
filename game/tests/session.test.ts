/**
 * Session tests — game-day state machine, quit-anywhere, stop-always-wins,
 * absence safety, closure caps, ethics guard, string lint.
 */

import { describe, expect, it } from 'vitest';

import type { DayPhase, EvidenceRecord, GameDayState } from '@core/types';
import { learning } from '@tuning/index';
import {
  attachSettlement,
  buildChores,
  completeChore,
  createMotivationState,
  createSessionDirector,
  deferCue,
  greetingKey,
  handworkChoreFor,
  healDayState,
  isHandworkChore,
  noteClosureOffered,
  noteOffersShown,
  phaseComplete,
  requestStop,
  setResumePoint,
  settleAfterHandwork,
  shouldDeferMaths,
  startChore,
  updateMotivation,
} from '@core/session/director';
import { createEthicsGuard, ETHICS_RULES } from '@core/session/ethicsGuard';
import { defaultLintConfig, lintCatalogue, lintEntry } from '@core/session/stringLint';
import { buildSettlement } from '@core/economy/settlement';
import { common } from '@content/strings/en-GB/common';
import { chores as choreStrings } from '@content/strings/en-GB/chores';
import { economy as economyStrings } from '@content/strings/en-GB/economy';
import { shell } from '@content/strings/en-GB/shell';
import { minigames } from '@content/strings/en-GB/minigames';
import { feedbackStrings } from '@content/strings/en-GB/feedback';
import { parent } from '@content/strings/en-GB/parent';
import { tasks } from '@content/strings/en-GB/tasks';
import { appServicesStrings } from '@content/strings/en-GB/appServices';
import { ai as aiStrings } from '@content/strings/en-GB/ai';

const DAY_MS = 86_400_000;

/** Minimal evidence-record stub — only the fields the director/motivation read. */
function makeRecord(over: {
  scored?: boolean;
  correct?: boolean;
  completionState?: 'completed' | 'exited' | 'interrupted' | 'declined';
  hints?: { requested: boolean }[];
}): EvidenceRecord {
  return {
    response: {
      scored: over.scored ?? true,
      correct: over.correct ?? true,
      completionState: over.completionState ?? 'completed',
    },
    support: { hints: over.hints ?? [] },
  } as unknown as EvidenceRecord;
}

describe('game-day state machine (fixed order, motivation D1)', () => {
  const director = createSessionDirector();

  it('starts a fresh day with the full chore set and a deterministic seed', () => {
    const day = director.startDay('p1');
    expect(day.phase).toBe('morning');
    expect(day.chores).toHaveLength(learning.session.choresPerDay);
    expect(day.chores.every((c) => c.status === 'available')).toBe(true);
    expect(director.startDay('p1').visitorSeed).toBe(day.visitorSeed);
    expect(director.startDay('p2').visitorSeed).not.toBe(day.visitorSeed);
    expect(day.chores.find((c) => c.choreId === 'egg-collection')?.habitat).toBe('chicken-coop');
  });

  it('chores carry REAL habitat ids (world interactables key on them), rotating daily', () => {
    const habitats = new Set(['goat-pen', 'rabbit-run', 'chicken-coop']);
    for (const dayNumber of [1, 2, 3, 4, 5]) {
      for (const chore of buildChores(dayNumber)) {
        expect(habitats.has(chore.habitat)).toBe(true);
      }
    }
    // The rotation actually rotates: feeding visits a different pen on day 2.
    const feedingDay1 = buildChores(1).find((c) => c.choreId === 'feeding')?.habitat;
    const feedingDay2 = buildChores(2).find((c) => c.choreId === 'feeding')?.habitat;
    expect(feedingDay1).not.toBe(feedingDay2);
  });

  it('advances phases only on completion, in fixed order, never past the end', () => {
    let day = director.startDay('p1');
    // Morning is not complete: advance must refuse.
    expect(director.advancePhase(day).phase).toBe('morning');
    for (const c of day.chores) day = completeChore(day, c.choreId);
    day = director.advancePhase(day);
    expect(day.phase).toBe('gatesOpen');
    day = director.advancePhase(day); // gatesOpen is child-driven
    expect(day.phase).toBe('settlement');
    // Settlement not totalled yet: advance must refuse.
    expect(director.advancePhase(day).phase).toBe('settlement');
    const settled = { ...buildSettlement([100, 100], 'counting', null), completed: true };
    day = director.advancePhase(attachSettlement(day, settled));
    expect(day.phase).toBe('spendSave');
    day = director.advancePhase(day);
    expect(day.phase).toBe('dayComplete');
    expect(director.advancePhase(day).phase).toBe('dayComplete'); // terminal
  });

  it('completes every chore even when every answer was wrong (no maths gate)', () => {
    let day = director.startDay('p1');
    for (const c of day.chores) {
      day = startChore(day, c.choreId);
      // Stub hint ladder: the chore resolves through support; the maths
      // outcome was wrong every time, and the chore still completes.
      day = director.onActivityResolved(
        day,
        makeRecord({ correct: false, hints: [{ requested: true }] }),
      );
      day = completeChore(day, c.choreId);
    }
    expect(phaseComplete(day)).toBe(true);
    expect(director.advancePhase(day).phase).toBe('gatesOpen');
  });

  it('counts scored maths decisions and supports frustration deferral', () => {
    const director2 = createSessionDirector();
    let day = director2.startDay('p1');
    day = director2.onActivityResolved(day, makeRecord({ scored: true }));
    day = director2.onActivityResolved(day, makeRecord({ scored: false }));
    expect(day.mathsDecisionsMade).toBe(1);

    let m = createMotivationState();
    m = updateMotivation(m, makeRecord({ correct: false, completionState: 'exited' }));
    expect(shouldDeferMaths(day, m)).toBe(false); // one event is not a pattern
    m = updateMotivation(m, makeRecord({ correct: false, completionState: 'exited' }));
    expect(m.frustrationProxy).toBe(1);
    expect(shouldDeferMaths(day, m)).toBe(true);
    day = deferCue(day, 'mult.fact.3x4#array');
    expect(day.deferredCues).toEqual(['mult.fact.3x4#array']);
  });

  it('designates one handwork card per day — pure doing, rotating across pens (G-16)', () => {
    const d1 = director.startDay('p1');
    const h1 = handworkChoreFor(d1);
    expect(h1).not.toBeNull();
    expect(h1!.choreId).toBe('mucking-out'); // v1 policy: the physical act exists
    // Deterministic and stable within the day, whatever the chores' status.
    const mid = completeChore(d1, 'mucking-out', h1!.habitat);
    expect(handworkChoreFor(mid)).toEqual(h1);
    // Rotates to another pen on another day.
    const d2 = { ...d1, dayNumber: d1.dayNumber + 1 };
    expect(handworkChoreFor(d2)!.habitat).not.toBe(h1!.habitat);
    // The predicate agrees with the designation, and only there.
    expect(isHandworkChore(d1, 'mucking-out', h1!.habitat)).toBe(true);
    expect(isHandworkChore(d1, 'feeding', h1!.habitat)).toBe(false);
    const other = d1.chores.find(
      (c) => c.choreId === 'mucking-out' && c.habitat !== h1!.habitat,
    );
    expect(isHandworkChore(d1, 'mucking-out', other!.habitat)).toBe(false);
  });

  it('a day with no mucking cards has no handwork card (defensive)', () => {
    const day = director.startDay('p1');
    const noMuck = { ...day, chores: day.chores.filter((c) => c.choreId !== 'mucking-out') };
    expect(handworkChoreFor(noMuck)).toBeNull();
    expect(isHandworkChore(noMuck, 'feeding', noMuck.chores[0]!.habitat)).toBe(false);
  });

  it('a hands-only chore settles the frustration run — deferral is breathing room, not a maths-free day', () => {
    let day = director.startDay('p1');
    let m = createMotivationState();
    m = updateMotivation(m, makeRecord({ correct: false, completionState: 'exited' }));
    m = updateMotivation(m, makeRecord({ correct: false, completionState: 'exited' }));
    expect(shouldDeferMaths(day, m)).toBe(true);
    // The child does the chore with their hands; the run is over.
    m = settleAfterHandwork(m);
    expect(shouldDeferMaths(day, m)).toBe(false);
    expect(m.frustrationProxy).toBe(0);
    // Struggle can re-open it — it takes a fresh PATTERN, not a memory.
    m = updateMotivation(m, makeRecord({ correct: false, completionState: 'exited' }));
    expect(shouldDeferMaths(day, m)).toBe(false);
    m = updateMotivation(m, makeRecord({ correct: false, completionState: 'exited' }));
    expect(shouldDeferMaths(day, m)).toBe(true);
    // The maths-saturation branch is untouched by settling.
    day = { ...day, mathsDecisionsMade: learning.session.mathsDecisionsPerDayMax };
    expect(shouldDeferMaths(day, settleAfterHandwork(m))).toBe(true);
  });

  it('a decline after struggle reads as frustration; a cold decline does not', () => {
    // Declined WITH support already delivered — the child was struggling and
    // put it down. That is the pattern the frustration proxy exists to see.
    let struggled = createMotivationState();
    struggled = updateMotivation(
      struggled,
      makeRecord({ correct: false, completionState: 'declined', hints: [{ requested: true }] }),
    );
    struggled = updateMotivation(
      struggled,
      makeRecord({ correct: false, completionState: 'declined', hints: [{ requested: true }] }),
    );
    expect(struggled.repeatedFailures).toBe(2);

    // Declined cold — no errors, no hints. Not-interested or not-confident is
    // for the learner model to work out; it is NOT frustration, and it must
    // not push the child toward a closure offer.
    let cold = createMotivationState();
    cold = updateMotivation(cold, makeRecord({ correct: false, completionState: 'declined' }));
    cold = updateMotivation(cold, makeRecord({ correct: false, completionState: 'declined' }));
    expect(cold.repeatedFailures).toBe(0);
    // But the decline is still visible in the day's pattern record.
    expect(cold.recentActivityKinds.every((k) => k === 'declined')).toBe(true);
  });
});

describe('choice offers (menu, not mandate — motivation D5)', () => {
  const director = createSessionDirector();

  it('always offers at least the structural minimum, all declinable', () => {
    let day = director.startDay('p1');
    const phases: DayPhase[] = ['morning', 'gatesOpen', 'settlement', 'spendSave', 'dayComplete'];
    for (const phase of phases) {
      const offers = director.currentOffers({ ...day, phase });
      expect(offers.length).toBeGreaterThanOrEqual(learning.session.choiceMenuMinCandidates);
      expect(offers.every((o) => o.declinable)).toBe(true);
    }
  });

  it('gatesOpen promotes the optional tasks until the cap, then free play (the HUD chip picks the top offer)', () => {
    const director2 = createSessionDirector();
    const day = { ...director2.startDay('p1'), phase: 'gatesOpen' as DayPhase };
    const pick = (d: GameDayState) => {
      const offers = director2
        .currentOffers(d)
        .filter((o) => o.kind === 'optionalTask' || o.kind === 'freePlay');
      return [...offers].sort((a, b) => b.utility - a.utility)[0];
    };
    // Fresh gatesOpen: an optional task leads the menu.
    expect(pick(day)?.kind).toBe('optionalTask');
    // Past the experience cap the tasks remain but stop being promoted —
    // free play outranks them, so grinding is structurally pointless.
    const capped = { ...day, optionalTasksDone: learning.session.optionalTaskExperienceCap };
    expect(pick(capped)?.kind).toBe('freePlay');
    expect(
      director2.currentOffers(capped).some((o) => o.kind === 'optionalTask'),
    ).toBe(true);
  });

  it('includes a stop offer in every phase (stop is always one tap away)', () => {
    const day = director.startDay('p1');
    const phases: DayPhase[] = ['morning', 'gatesOpen', 'settlement', 'spendSave', 'dayComplete'];
    for (const phase of phases) {
      expect(director.currentOffers({ ...day, phase }).some((o) => o.kind === 'stop')).toBe(true);
    }
  });

  it('stops re-offering a declined chore beyond the re-offer limit, chore stays available', () => {
    let day = director.startDay('p1');
    // Shown once, declined; shown once more (the one allowed re-offer)...
    day = noteOffersShown(day, director.currentOffers(day));
    day = noteOffersShown(day, director.currentOffers(day));
    // ...after which chore invitations disappear from the menu,
    const offers = director.currentOffers(day);
    expect(offers.some((o) => o.kind === 'chore')).toBe(false);
    // but the menu floor still stands and the chores are still available.
    expect(offers.length).toBeGreaterThanOrEqual(learning.session.choiceMenuMinCandidates);
    expect(day.chores.every((c) => c.status === 'available')).toBe(true);
  });

  it('weights stop and staying equally at day complete, with no next-day path (N-56)', () => {
    const day = { ...createSessionDirector().startDay('p1'), phase: 'dayComplete' as const };
    const offers = director.currentOffers(day);
    const stop = offers.find((o) => o.kind === 'stop');
    const stay = offers.find((o) => o.kind === 'freePlay');
    expect(stop?.utility).toBe(stay?.utility);
    expect(offers.some((o) => o.activityId === 'start-next-day')).toBe(false);
    expect(offers.length).toBeGreaterThanOrEqual(learning.session.choiceMenuMinCandidates);
  });
});

describe('settlement is never a one-way trap (advance on confirm only)', () => {
  const director = createSessionDirector();

  /** A day at gatesOpen, chores done — the state the value box opens from. */
  function gatesOpenDay(): GameDayState {
    let day = director.startDay('p1');
    for (const c of day.chores) day = completeChore(day, c.choreId);
    return director.advancePhase(day); // -> gatesOpen
  }

  it('leaving the value box before confirming keeps the day at gatesOpen, re-enterable', () => {
    let day = gatesOpenDay();
    // Orchestrator flow: opening the box attaches the settlement WITHOUT
    // advancing the phase (the fix); exiting changes nothing.
    day = attachSettlement(day, buildSettlement([100, 200], 'counting', null));
    expect(day.phase).toBe('gatesOpen');
    // Re-entry rebuilds and attaches again — still fine, still gatesOpen.
    day = attachSettlement(day, buildSettlement([100, 200], 'counting', null));
    expect(day.phase).toBe('gatesOpen');
    // Confirm: totalled box, then the two-step advance lands on spendSave.
    day = attachSettlement(day, { ...day.settlement!, completed: true });
    day = director.advancePhase(day); // gatesOpen -> settlement (totalled)
    day = director.advancePhase(day); // settlement -> spendSave
    expect(day.phase).toBe('spendSave');
  });

  it('an un-totalled settlement phase cannot advance (the old trap, structurally)', () => {
    let day = gatesOpenDay();
    day = attachSettlement(day, buildSettlement([100], 'counting', null));
    day = director.advancePhase(day); // -> settlement (what the old bug persisted)
    expect(day.phase).toBe('settlement');
    expect(director.advancePhase(day).phase).toBe('settlement'); // stuck without heal
  });

  it('healDayState returns a stranded mid-settlement save to gatesOpen', () => {
    let day = gatesOpenDay();
    day = attachSettlement(day, buildSettlement([100], 'counting', null));
    day = director.advancePhase(day); // -> settlement, not totalled (old-bug save)
    const healed = healDayState(JSON.parse(JSON.stringify(day)) as GameDayState);
    expect(healed.phase).toBe('gatesOpen');
    expect(healed.settlement).toBeNull(); // rebuilt deterministically on re-entry
    // ...and the healed day can complete normally.
    let resumed = attachSettlement(healed, {
      ...buildSettlement([100], 'counting', null),
      completed: true,
    });
    resumed = director.advancePhase(resumed);
    resumed = director.advancePhase(resumed);
    expect(resumed.phase).toBe('spendSave');
  });

  it('healDayState moves a totalled-but-stuck settlement forward, and leaves healthy days alone', () => {
    let day = gatesOpenDay();
    day = attachSettlement(day, { ...buildSettlement([100], 'counting', null), completed: true });
    day = director.advancePhase(day); // -> settlement, totalled
    expect(healDayState(day).phase).toBe('spendSave');
    // Healthy phases pass through untouched.
    const fresh = director.startDay('p1');
    expect(healDayState(fresh)).toEqual(fresh);
    const open = gatesOpenDay();
    expect(healDayState(open)).toEqual(open);
  });
});

describe('quit-anywhere and stop-always-wins (motivation D11)', () => {
  const director = createSessionDirector();

  it('serialises and resumes the exact day state, resume point included', () => {
    let day = director.startDay('p1');
    day = startChore(day, 'feeding');
    day = setResumePoint(day, { kind: 'chore', choreId: 'feeding' });
    const revived = JSON.parse(JSON.stringify(day)) as GameDayState;
    expect(revived).toEqual(day);
    expect(revived.resumePoint?.choreId).toBe('feeding');
  });

  it('a mid-minigame resume point round-trips with its task intent and saved state', () => {
    let day = director.startDay('p1');
    day = startChore(day, 'feeding');
    day = setResumePoint(day, {
      kind: 'minigame',
      choreId: 'feeding',
      // The intent must travel with the resume point so the SAME task can be
      // remounted (not regenerated) after a quit — orchestrator contract.
      intent: {
        cueItemId: 'div.concept.sharing#story',
        atomId: 'div.concept.sharing',
        familyId: 'fam.div.concept.sharing',
        promptForm: 'story',
        targetRepresentation: 'pictorial',
        stage: 'M0',
        purpose: 'choreRequired',
        schedulerReason: 'test',
        selectionReasonCodes: ['choreRequired'],
        predictedRecall: null,
        previousIntervalSeconds: null,
        contextNovelty: 'practised',
        isBridgeItem: false,
        isDelayedCheck: false,
      },
      minigameState: { placed: [3, 2], groups: 2 },
    });
    const revived = JSON.parse(JSON.stringify(day)) as GameDayState;
    expect(revived).toEqual(day);
    expect(revived.resumePoint?.intent?.atomId).toBe('div.concept.sharing');
    expect(revived.resumePoint?.minigameState).toEqual({ placed: [3, 2], groups: 2 });
    // Consuming the point clears it — nothing stale survives.
    expect(setResumePoint(revived, null).resumePoint).toBeNull();
  });

  it('stop succeeds instantly in every phase with no intervening state change', () => {
    const day = director.startDay('p1');
    const phases: DayPhase[] = ['morning', 'gatesOpen', 'settlement', 'spendSave', 'dayComplete'];
    for (const phase of phases) {
      const phaseDay = { ...day, phase };
      const result = requestStop(phaseDay);
      expect(result.ok).toBe(true);
      expect(result.day).toEqual(phaseDay);
    }
  });
});

describe('absence safety (ethics: nothing decays, no guilt)', () => {
  const director = createSessionDirector();

  it('greets identically after a day, a week, or a month', () => {
    const now = 1_800_000_000_000;
    const afterDay = greetingKey(now - DAY_MS, now);
    const afterWeek = greetingKey(now - 7 * DAY_MS, now);
    const afterMonth = greetingKey(now - 31 * DAY_MS, now);
    expect(afterWeek).toBe(afterDay);
    expect(afterMonth).toBe(afterDay);
    expect(afterDay).toBe('common.welcome.back');
    // The greeting text is warm-neutral: no absence duration, no guilt.
    const text = common[afterDay]!.text;
    expect(text).not.toMatch(/\d/);
    expect(text.toLowerCase()).not.toContain('miss');
  });

  it('builds an identical fresh day regardless of the gap — no care debt', () => {
    // startDay takes no clock at all: absence structurally cannot leak in.
    const day = director.startDay('p1');
    expect(day.chores).toEqual(buildChores(day.dayNumber));
    expect(day.pendingConsequences).toEqual([]);
    expect(day.deferredCues).toEqual([]);
  });
});

describe('closure offers and the ethics guard (motivation D8, D11)', () => {
  const director = createSessionDirector();
  const guard = createEthicsGuard({ ...common, ...choreStrings, ...economyStrings });

  it('offers closure only on a readiness pattern, capped per day', () => {
    const day = director.startDay('p1');
    const ready = { ...createMotivationState(), healthyStopReadiness: 0.9 };
    const notReady = createMotivationState();
    expect(director.shouldOfferClosure(day, ready)).toBe(true);
    expect(director.shouldOfferClosure(day, notReady)).toBe(false);
    let capped = noteClosureOffered(noteClosureOffered(day));
    expect(capped.closureOffersMade).toBe(learning.session.closureOffersPerDayMax);
    expect(director.shouldOfferClosure(capped, ready)).toBe(false);
  });

  it('vetoes a closure offer beyond the daily cap', () => {
    let day = director.startDay('p1');
    expect(guard.vetoClosureOffer(day)).toBe(false);
    day = noteClosureOffered(day);
    expect(guard.vetoClosureOffer(day)).toBe(false);
    day = noteClosureOffered(day);
    expect(guard.vetoClosureOffer(day)).toBe(true); // the third offer is blocked
  });

  it('rules are frozen and all prohibitions are structurally false', () => {
    expect(Object.isFrozen(guard.rules)).toBe(true);
    expect(Object.isFrozen(ETHICS_RULES)).toBe(true);
    expect(Object.values(guard.rules).every((v) => v === false)).toBe(true);
    expect(() => {
      (guard.rules as { visibleTimers: boolean }).visibleTimers = true;
    }).toThrow();
  });

  it('vetoes dialogue that fails the lint, and unknown keys', () => {
    const guarded = createEthicsGuard({
      'chore.bad.line': { text: 'Wrong! Hurry up, the goats are waiting for you!' },
      'chore.good.line': { text: "Three each — everyone's fed." },
    });
    expect(guarded.vetoDialogue('chore.bad.line')).toBe(true);
    expect(guarded.vetoDialogue('chore.good.line')).toBe(false);
    expect(guarded.vetoDialogue('never.reviewed.key')).toBe(true);
  });
});

describe('ethics guard — free text', () => {
  // Model output is unreviewed by definition, so it faces the same lint the
  // catalogue faces. This is a code gate, not a prompt request.
  const mergedCatalogue = { ...common, ...choreStrings, ...economyStrings };

  it('vetoes every banned lexeme in free text', () => {
    const guard = createEthicsGuard(mergedCatalogue);
    for (const banned of ['wrong', 'incorrect', 'try again', 'hurry', 'streak', 'oops']) {
      expect(guard.vetoText(`You got that ${banned}.`), banned).toBe(true);
    }
  });

  it('vetoes identity praise', () => {
    const guard = createEthicsGuard(mergedCatalogue);
    expect(guard.vetoText('You are so clever!')).toBe(true);
  });

  it('allows plain, kind, in-voice text', () => {
    const guard = createEthicsGuard(mergedCatalogue);
    expect(guard.vetoText('The goats have had their breakfast.')).toBe(false);
  });

  it('vetoes empty or whitespace-only text', () => {
    const guard = createEthicsGuard(mergedCatalogue);
    expect(guard.vetoText('')).toBe(true);
    expect(guard.vetoText('   ')).toBe(true);
  });

  it('is case-insensitive', () => {
    const guard = createEthicsGuard(mergedCatalogue);
    expect(guard.vetoText('HURRY UP')).toBe(true);
  });

  it('declares remote inference off until a grown-up turns it on', () => {
    expect(ETHICS_RULES.remoteInferenceOptIn).toBe(false);
  });

  it('exposes the EFFECTIVE remote-inference flag on the guard, separately from the frozen default', () => {
    const off = createEthicsGuard(mergedCatalogue);
    expect(off.remoteInferenceOptIn).toBe(false);
    // Orchestrator seam: a live capability flag can switch the guard's
    // effective value on WITHOUT touching the frozen rules object.
    const on = createEthicsGuard(mergedCatalogue, defaultLintConfig, true);
    expect(on.remoteInferenceOptIn).toBe(true);
    expect(on.rules.remoteInferenceOptIn).toBe(false); // policy default never moves
    expect(ETHICS_RULES.remoteInferenceOptIn).toBe(false); // stays false forever
  });
});

describe('string lint (motivation D9; style guide §3)', () => {
  it('catches seeded banned lexemes', () => {
    const issues = lintCatalogue({
      'chore.seed.a': { text: "Wrong! Try again quickly — don't go!" },
      'chore.seed.b': { text: 'The rabbits missed you. Your streak expires today. Clever!' },
    });
    const matches = issues.filter((i) => i.kind === 'banned-lexeme').map((i) => i.match);
    for (const lexeme of ['wrong', 'try again', 'quick', "don't go", 'missed you', 'streak', 'expires', 'clever']) {
      expect(matches).toContain(lexeme);
    }
  });

  it('catches school register in child-facing areas but not the parent area', () => {
    const childIssues = lintEntry('chore.seed.c', {
      text: 'That is the correct answer to the test question.',
    });
    expect(childIssues.filter((i) => i.kind === 'school-register').length).toBeGreaterThanOrEqual(3);
    const parentIssues = lintEntry('parent.summary.note', {
      text: 'Questions answered in practice are described, never scored.',
    });
    expect(parentIssues.filter((i) => i.kind === 'school-register')).toEqual([]);
  });

  it('catches the imposed-work register (chore, maths, number work) in child-facing areas only', () => {
    // The child does jobs on a farm; "chore", "maths", "number work" and
    // "homework" name the pedagogy on the surface (style guide §1: nothing
    // on the surface says maths). Adults may hear them (parent.* areas).
    const childIssues = lintEntry('shell.seed.d', {
      text: 'Finish your chores and keep up your number work — maths before homework.',
    });
    const matches = childIssues.filter((i) => i.kind === 'school-register').map((i) => i.match);
    for (const lexeme of ['chore', 'maths', 'number work', 'homework']) {
      expect(matches).toContain(lexeme);
    }
    const parentIssues = lintEntry('parent.summary.note2', {
      text: 'The chores are staying with friendlier numbers while the maths settles.',
    });
    expect(parentIssues.filter((i) => i.kind === 'school-register')).toEqual([]);
  });

  it('requires iconId on action strings', () => {
    expect(lintEntry('shop.action.buy', { text: 'Buy it' })).toContainEqual(
      expect.objectContaining({ kind: 'missing-icon' }),
    );
    expect(lintEntry('shop.action.buy', { text: 'Buy it', iconId: 'coin' })).toEqual([]);
  });

  it('passes on the real economy/session string catalogue', () => {
    const issues = lintCatalogue({ ...common, ...choreStrings, ...economyStrings });
    expect(issues).toEqual([]);
  });

  it('passes on the FULL merged string catalogue — every area the child can meet', () => {
    // shell/minigames/feedback/tasks were previously unlinted, which is how
    // a sign telling the child to "keep up your number work" shipped.
    const issues = lintCatalogue({
      ...common,
      ...shell,
      ...choreStrings,
      ...minigames,
      ...feedbackStrings,
      ...economyStrings,
      ...parent,
      ...tasks,
      ...appServicesStrings,
      ...aiStrings,
    });
    expect(issues, JSON.stringify(issues, null, 2)).toEqual([]);
  });

  // ai.pip.* is child-facing and held to the full lint; ai.settings.* is
  // registered as an adult area (defaultLintConfig.adultAreaPrefixes), same
  // as parent.* — this is the one catalogue slice that mixes both.
  it('passes on the real ai string catalogue', () => {
    const issues = lintCatalogue(aiStrings, defaultLintConfig);
    expect(issues, JSON.stringify(issues, null, 2)).toEqual([]);
  });

  it('no key is defined in two area files', () => {
    // The index merges the area files in order, so a duplicated key silently
    // takes the LAST file's wording — which is how the settlement's grouped
    // prompt once shipped showing a child raw {count} and {amount}.
    const areas: Record<string, Record<string, unknown>> = {
      common,
      shell,
      chores: choreStrings,
      minigames,
      feedback: feedbackStrings,
      economy: economyStrings,
      parent,
      tasks,
      appServices: appServicesStrings,
      ai: aiStrings,
    };
    const owners = new Map<string, string[]>();
    for (const [area, entries] of Object.entries(areas)) {
      for (const key of Object.keys(entries)) {
        owners.set(key, [...(owners.get(key) ?? []), area]);
      }
    }
    const duplicates = [...owners].filter(([, files]) => files.length > 1);
    expect(duplicates.map(([key, files]) => `${key} in ${files.join(' + ')}`)).toEqual([]);
  });
});
