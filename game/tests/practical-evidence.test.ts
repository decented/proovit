import { expect, it } from 'vitest';
import { DAY_MS } from '@core/clock';
import { learningVisits, otherProfile, profile } from './fixtures/learningVisits';
import type { PracticalCheck } from '@core/session/practicalEvidence';

const measure: PracticalCheck = {
  context: 'BU01',
  problem: '0',
  method: 'objects',
  tools: ['ruler'],
  automatic: false,
  requested: false,
  response: [3],
  results: { length: false },
};
it('separates a chosen ruler, visible cues, retries and later unassisted work across two keepers', async () => {
  const { visit, store, facts } = await learningVisits();
  try {
    const first = await visit();
    const submit = (session: typeof first, check: PracticalCheck) =>
      session.saveProject('builders-yard', session.project('builders-yard'), undefined, undefined, check);
    await submit(first, measure);
    await submit(first, measure);
    const again = await visit(profile, DAY_MS);
    const repair = { ...measure, response: [2], results: { length: true }, automatic: true };
    await submit(again, repair);
    await submit(again, repair);
    await submit(again, { ...repair, problem: '1', requested: true, automatic: false });
    expect(again.challenge('length')).toEqual({ level: 1, help: false });
    const later = await visit(profile, DAY_MS * 7);
    await submit(later, { ...repair, problem: '2', automatic: false });
    await submit(later, {
      ...measure,
      context: 'BU02',
      response: [1, 3],
      results: { length: true, direction: false },
    });
    expect(later.challenge('length').level).toBe(2);
    expect(later.challenge('direction').help).toBe(true);
    const log = await store.loadJourneys(profile.profileId);
    expect(log?.attempts).toHaveLength(5);
    const [miss, fitted, hint, tool, bend] = log!.attempts!;
    expect(miss).toMatchObject({ intentional: true, first: true, response: [3], concept: { length: false } });
    expect(fitted).toMatchObject({ correction: true, first: false, automatic: true, independent: false });
    expect(hint).toMatchObject({ requested: true, automatic: false, independent: false });
    expect(tool).toMatchObject({ tools: ['ruler'], independent: true, strategy: 'objects' });
    expect(tool?.recall).toBeUndefined();
    expect(tool?.reasoning).toBeUndefined();
    expect(bend?.day).not.toBe(miss?.day);
    expect(bend?.visit).not.toBe(miss?.visit);
    expect((await visit(otherProfile)).challenge('length').level).toBe(1);
    expect((await store.loadJourneys(otherProfile.profileId))?.attempts).toBeUndefined();
    expect(await store.loadItemStates(profile.profileId)).toEqual(facts);
  } finally {
    store.close();
  }
});

it('distinguishes a same-day switch from a later unprompted use in a different context', async () => {
  const { store, visit } = await learningVisits();
  try {
    const today = await visit();
    const attempt = async (session: typeof today, context: string, problem: string, disclosed = false) => {
      const check: PracticalCheck = {
        ...measure,
        context,
        problem,
        method: 'direct',
        ...(context === 'BU10' ? { numericalUse: { length: true } } : {}),
        tools: [],
        disclosed,
        results: { length: true },
      };
      await session.saveProject(
        'builders-yard',
        session.project('builders-yard'),
        undefined,
        undefined,
        check,
      );
      return (await store.loadJourneys(profile.profileId))!.attempts!.at(-1)!;
    };
    expect((await attempt(today, 'BU01', '0')).numericalUse).toBeUndefined();
    expect((await attempt(today, 'BU02', '0')).changedContext).toEqual([]);
    const tomorrow = await visit(profile, DAY_MS);
    expect(await attempt(tomorrow, 'BU02', '1')).toMatchObject({ revisited: ['length'], changedContext: [] });
    const next = await visit(profile, 4 * DAY_MS);
    expect(await attempt(next, 'BU10', '0', true)).toMatchObject({ independent: false, changedContext: [] });
    expect(await attempt(next, 'BU10', '1')).toMatchObject({
      numericalUse: { length: true },
      changedContext: ['length'],
      place: 'builders-yard',
    });
  } finally {
    store.close();
  }
});

it('retains a correction after a correct fraction covers plants that need sunlight', async () => {
  const { visit, store } = await learningVisits();
  try {
    const first = await visit();
    const shade: PracticalCheck = {
      ...measure,
      context: 'MO05',
      results: { fraction: true },
      tools: ['cloth'],
      response: [0],
      completed: false,
    };
    const submit = (check: PracticalCheck) =>
      first.saveProject('moon-base', first.project('moon-base'), undefined, undefined, check);
    await submit(shade);
    await submit({ ...shade, completed: true, response: [1], automatic: true });
    const rows = (await store.loadJourneys(profile.profileId))!.attempts!;
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ completed: false, concept: { fraction: true } });
    expect(rows[1]).toMatchObject({ completed: true, correction: true, independent: false });
  } finally {
    store.close();
  }
});

it('keeps a new measuring relationship gentle until different decisions work without help', async () => {
  const { store, visit } = await learningVisits();
  try {
    const session = await visit();
    const send = (context: string, problem: number, n: number, automatic = false) =>
      session.saveProject('builders-yard', session.project('builders-yard'), undefined, undefined, {
        ...measure,
        context,
        primary: 'length',
        problem: String(problem),
        results: { length: true },
        completed: true,
        response: [n],
        automatic,
      });
    expect(session.challenge('groups', 'BU07').level).toBe(3);
    expect(session.challenge('length', 'BU01').level).toBe(1);
    await send('BU01', 0, 3);
    await send('BU01', 1, 3);
    expect(session.challenge('length', 'BU01').level).toBe(1);
    await send('BU01', 2, 6);
    expect(session.challenge('length', 'BU01').level).toBe(2);
    expect(session.challenge('length', 'BU02').level).toBe(1);
    await send('BU02', 0, 2, true);
    await send('BU02', 1, 4);
    expect(session.challenge('length', 'BU02').level).toBe(1);
    await send('BU02', 2, 5);
    const next = await visit(profile, DAY_MS);
    expect(next.challenge('length', 'BU02').level).toBe(2);
    expect(next.challenge('length', 'BU01').level).toBe(2);
    expect((await visit(otherProfile)).challenge('length', 'BU01').level).toBe(1);
  } finally {
    store.close();
  }
});

it('distinguishes a new load from a moved bed and a stretch from repeating an easier size', async () => {
  const { visit, store } = await learningVisits();
  try {
    const keeper = await visit();
    const submit = (
      context: string,
      problem: number,
      skill: 'area' | 'mass',
      response: number[],
      decision: number[],
      level = 1,
    ) =>
      keeper.saveProject('moon-base', keeper.project('moon-base'), undefined, undefined, {
        ...measure,
        context,
        primary: skill,
        problem: String(problem),
        results: { [skill]: true },
        response,
        completed: true,
        level,
        decisions: { [skill]: decision },
      });
    await submit('MO04', 0, 'area', [0, 0, 3, 2], [2, 3]);
    await submit('MO04', 1, 'area', [2, 0, 3, 2], [2, 3]);
    expect(keeper.challenge('area').level).toBe(1);
    await submit('MO02', 0, 'mass', [1, 0, 1, 1], [10, 4, 3, 3]);
    await submit('MO02', 1, 'mass', [1, 0, 1, 1], [11, 4, 4, 3]);
    expect(keeper.challenge('mass', 'MO02').level).toBe(2);
    await submit('MO02', 2, 'mass', [1, 0, 1, 1], [9, 3, 3, 3]);
    await submit('MO02', 3, 'mass', [1, 0, 1, 1], [10, 4, 3, 3]);
    expect(keeper.challenge('mass').level).toBe(2);
    expect(keeper.challenge('mass', 'MO02').level).toBe(2);
    await submit('MO02', 4, 'mass', [1, 1, 0, 1], [14, 5, 5, 4], 2);
    await submit('MO02', 5, 'mass', [1, 1, 0, 1], [13, 5, 5, 3], 2);
    expect(keeper.challenge('mass', 'MO02').level).toBe(3);
  } finally {
    store.close();
  }
});
