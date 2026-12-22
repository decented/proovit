import { it, expect } from 'vitest';
import { stationBriefs } from '../src/app/adventures/stationBriefs';
import { visitStation } from '../src/worlds/valley/visiting';
import type { Works } from '../src/worlds/valley/bay/glasshouse/workshop';
import { learningVisits, play, profile, otherProfile } from './fixtures/learningVisits';
import { DAY_MS } from '@core/clock';

it('continues interrupted robot work, records help, and lets a sibling start afresh', async () => {
  const { store, visit } = await learningVisits();
  try {
    const briefs = await stationBriefs('factory');
    expect(Object.keys(briefs)).toHaveLength(12);
    const factory = visitStation('factory', briefs, () => {});
    const first = play(await visit(), 'factory', factory);
    await first.tap('RO01-predict-2');
    await first.tap('works-test');
    await first.tap('works-hint');
    const second = play(await visit(profile, DAY_MS), 'factory', factory);
    const works = () => (second.data() as { works: Works }).works;
    expect(works().drafts.RO01).toMatchObject({ tested: true, requested: true });
    await second.tap('RO01-idler');
    await second.tap('RO01-predict-1');
    await second.tap('works-test');
    await second.tap('RO01-grind');
    await second.tap('RO01-flag-wheel');
    expect(works().finished.RO01?.plays).toBe(2);
    await second.tap('works-new');
    expect(works().drafts.RO01).toMatchObject({ round: 1, requested: false });
    await second.tap('works-use');
    await second.tap('RO01-grind');
    expect(works().finished.RO01?.plays).toBe(3);
    const rows = (await store.loadJourneys(profile.profileId))!.attempts!;
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatchObject({ correction: true, requested: true, independent: false });
    expect((await visit(otherProfile)).project('factory').data).toBeUndefined();
  } finally {
    store.close();
  }
});
