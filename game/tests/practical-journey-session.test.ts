import { expect, it } from 'vitest';
import { DAY_MS } from '@core/clock';
import { learningVisits, profile, otherProfile, play } from './fixtures/learningVisits';
import { skills } from '@core/session/practicalSkills';
import { createBay } from '../src/worlds/valley/bay';
import { craneWeight, restoreBay } from '../src/worlds/valley/bay/save';
import { createMoon } from '../src/worlds/valley/moon';
import { requiredPulses, restoreMoon } from '../src/worlds/valley/moon/model';
import { createPower } from '../src/worlds/valley/power';
import { gridState } from '../src/worlds/valley/power/grid';
import { createWood } from '../src/worlds/valley/wood';
import { restoreWood } from '../src/worlds/valley/wood/model';

it('preserves fluent farm groups while an unfamiliar crane skill scaffolds, recovers and survives a reload', async () => {
  const { store, visit, facts, farm } = await learningVisits();
  try {
    let session = await visit();
    for (const skill of skills) {
      expect(session.challenge(skill)).toEqual({ level: skill === 'groups' ? 3 : 1, help: false });
    }
    let yard = play(session, 'builders-yard', createBay);
    const saved = () => restoreBay(yard.data());
    async function balance() {
      let job = saved().crane!;
      while (craneWeight(job) < job.load) {
        const step = Math.min(job.load <= 4 ? 3 : 4, job.load - craneWeight(job));
        await yard.tap('bay-weight-' + step);
        job = saved().crane!;
      }
      await yard.tap('bay-crane-test');
    }
    await yard.tap('bay-crane');
    expect(saved().crane?.load).toBe(2);
    await balance();
    await yard.tap('bay-new-crane');
    await balance();
    expect(session.challenge('balance')).toEqual({ level: 2, help: false });
    await yard.tap('bay-hoist-yard');
    await yard.tap('bay-new-crane');
    expect(saved().crane?.load).toBe(8);
    await yard.tap('bay-crane-test');
    expect(session.challenge('balance')).toEqual({ level: 2, help: true });
    await yard.tap('bay-crane-help');
    await yard.tap('bay-crane-test');
    expect(session.challenge('balance')).toEqual({ level: 1, help: true });
    await balance(); // Assisted completion must not promote the learner.
    await yard.tap('bay-new-crane');
    expect(saved().crane?.load).toBe(2);

    session = await visit();
    yard = play(session, 'builders-yard', createBay);
    await yard.tap('bay-crane');
    expect(saved().crane?.load).toBe(2);
    expect(session.challenge('balance')).toEqual({ level: 1, help: true });
    await balance();
    expect(session.challenge('balance')).toEqual({ level: 1, help: false });
    await yard.tap('bay-new-crane');
    await balance();
    await yard.tap('bay-new-crane');
    await balance();
    expect(session.challenge('balance')).toEqual({ level: 2, help: false });
    expect(saved().loads[1]).toMatchObject({ site: 'yard', moves: 1 });
    expect(session.project('builders-yard')).toMatchObject({ jobs: 6, gifts: 6 });
    expect((await visit()).challenge('balance')).toEqual({ level: 2, help: false });
    expect(session.challenge('groups')).toEqual({ level: 3, help: false });
    expect(await store.loadWorld(profile.profileId)).toEqual(farm);
    expect(await store.loadItemStates(profile.profileId)).toEqual(facts);
    const other = await visit(otherProfile);
    expect(other.challenge('groups')).toEqual({ level: 1, help: false });
    expect(other.challenge('balance')).toEqual({ level: 1, help: false });
    expect(other.project('builders-yard').jobs).toBe(0);
  } finally {
    store.close();
  }
});

it('carries direction practice from woodland paths into a harder fair circuit and retains unrelated beginner skills', async () => {
  const { store, visit } = await learningVisits();
  try {
    const session = await visit();
    const wood = play(session, 'wildwood', createWood);
    await wood.tap('wood-nest');
    expect(restoreWood(wood.data()).nestDraft?.capacity).toBe(3); // matching farm groups transfer
    await wood.tap('wood-back');
    await wood.tap('wood-trail');
    for (let visitNumber = 0; visitNumber < 2; visitNumber++) {
      let draft = restoreWood(wood.data()).trailDraft;
      expect(draft?.legs.length).toBe(2);
      while (draft) {
        await wood.tap('wood-dir-' + draft.legs[draft.leg]!.direction);
        draft = restoreWood(wood.data()).trailDraft;
      }
      if (visitNumber === 0) await wood.tap('wood-trail-repeat');
    }
    expect(session.challenge('direction')).toEqual({ level: 2, help: false });
    const restored = await visit();
    const power = play(restored, 'power-planet', createPower);
    await power.tap('cables');
    expect(power.actions().filter((id) => id.startsWith('circuit-tile-'))).toHaveLength(7);
    await power.tap('circuit-test');
    expect(restored.challenge('direction')).toEqual({ level: 2, help: true });
    await power.tap('circuit-clue');
    await power.tap('circuit-test');
    expect(restored.challenge('direction')).toEqual({ level: 1, help: true });
    // The in-progress circuit is kept intact while the next round can ease back.
    expect(power.actions().filter((id) => id.startsWith('circuit-tile-'))).toHaveLength(7);
    const returningWood = play(await visit(), 'wildwood', createWood);
    await returningWood.tap('wood-pool');
    expect(restoreWood(returningWood.data()).poolDraft).toMatchObject({ target: 4, larger: 2 });
    const another = play(await visit(otherProfile), 'power-planet', createPower);
    await another.tap('cables');
    expect(another.actions().filter((id) => id.startsWith('circuit-tile-'))).toHaveLength(4);
  } finally {
    store.close();
  }
});

it('records battery storage and lunar orbit progress independently for returning keepers', async () => {
  const { store, visit } = await learningVisits();
  try {
    const session = await visit();
    const power = play(session, 'power-planet', createPower);
    const town = () => gridState((power.data() as { town: unknown }).town);
    for (const id of ['solar', 'solar', 'send', 'next', 'wind', 'wind', 'wind', 'send']) await power.tap(id);
    expect(town().stored).toBe(0);
    expect(session.challenge('storage')).toEqual({ level: 2, help: false });
    await power.tap('next');
    expect(town().level).toBe(1); // generation alone is a separate skill
    await power.tap('fusion');
    await power.tap('send');
    await power.tap('next');
    expect(town().level).toBe(2); // harder storage shift

    const returning = await visit();
    const moon = play(returning, 'moon-base', createMoon);
    for (const id of ['launch', 'land-moon', 'orbit']) await moon.tap(id);
    expect(restoreMoon(moon.data()).orbit?.sectors).toBe(4);
    await moon.tap('fire');
    await moon.tap('orbit-hint');
    async function dock() {
      const plan = restoreMoon(moon.data()).orbit!;
      await moon.tap('pulse-' + requiredPulses(plan));
      await moon.tap('fire');
    }
    await dock();
    expect(returning.challenge('orbits')).toEqual({ level: 1, help: true });
    for (let round = 0; round < 3; round++) {
      await moon.tap('new-orbit');
      await dock();
    }
    expect(returning.challenge('orbits')).toEqual({ level: 2, help: false });
    await moon.tap('new-orbit');
    expect(restoreMoon(moon.data()).orbit?.sectors).toBe(6);
    const loaded = await visit();
    expect(loaded.challenge('orbits')).toEqual({ level: 2, help: false });
    expect(loaded.challenge('storage')).toEqual({ level: 2, help: false });
    expect(loaded.challenge('groups')).toEqual({ level: 3, help: false });
    expect(loaded.challenge('area')).toEqual({ level: 1, help: false });
    const other = await visit(otherProfile);
    expect(other.challenge('orbits')).toEqual({ level: 1, help: false });
    expect(other.challenge('storage')).toEqual({ level: 1, help: false });
    expect(other.project('moon-base').jobs).toBe(0);
    expect(other.project('power-planet').jobs).toBe(0);
  } finally {
    store.close();
  }
});

it('keeps an unfinished counterweight choice through a sibling visit and a week away', async () => {
  const { store, visit, farm, facts } = await learningVisits();
  try {
    const start = await visit();
    const yard = play(start, 'builders-yard', createBay);
    await yard.tap('bay-crane');
    await yard.tap('bay-weight-1');
    const pending = restoreBay(yard.data()).crane!;
    expect(craneWeight(pending)).toBe(1);
    const sibling = await visit(otherProfile, DAY_MS);
    expect(restoreBay(sibling.project('builders-yard').data).crane).toBeFalsy();
    expect(sibling.challenge('groups').level).toBe(1);
    const next = await visit(profile, 7 * DAY_MS);
    expect(restoreBay(next.project('builders-yard').data).crane).toEqual(pending);
    expect(next.challenge('groups').level).toBe(3);
    expect(next.challenge('length')).toEqual({ level: 1, help: false });
    expect(next.project('builders-yard').jobs).toBe(0);
    expect(await store.loadWorld(profile.profileId)).toEqual(farm);
    expect(await store.loadItemStates(profile.profileId)).toEqual(facts);
  } finally {
    store.close();
  }
});
