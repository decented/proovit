import { describe, expect, it } from 'vitest';
import { DAY_MS } from '@core/clock';
import { createHash } from 'node:crypto';
import { Mesh, Color } from 'three';
import type { JourneySession } from '@app/adventures/session';
import { createBay } from '../src/worlds/valley/bay';
import { restoreBay } from '../src/worlds/valley/bay/save';
import { learningVisits, otherProfile, play, profile } from './fixtures/learningVisits';

type Yard = ReturnType<typeof play>;

async function openJob(yard: Yard, id: string) {
  if (!yard.actions().includes(id)) {
    await yard.tap('today-yard');
    for (let page = 0; page < 4 && !yard.actions().includes(id); page++) {
      await yard.tap('swap-yard');
    }
  }
  expect(yard.actions()).toContain(id);
  await yard.tap(id);
}
async function taps(yard: Yard, sequence: readonly string[]) {
  for (const id of sequence) await yard.tap(id);
}
const repeat = (id: string, count: number) => Array.from({ length: count }, () => id);
const state = (yard: Yard) => restoreBay(yard.data()).works!;

// Read the actual scene's visible mesh poses and colours, in the same render
// call as the normal action list. IDs and Three resource UUIDs are transient.
function trackedPlay(session: JourneySession) {
  let capture = false;
  let appearance = '';
  const yard = play(session, 'builders-yard', (ctx) => {
    const render = createBay(ctx);
    return () => {
      const frame = render();
      if (capture) {
        const hash = createHash('sha256');
        frame.scene.updateMatrixWorld(true);
        frame.scene.traverseVisible((obj) => {
          if (!(obj instanceof Mesh)) return;
          const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of materials) {
            if ('color' in mat && mat.color instanceof Color) hash.update(mat.color.getHexString());
          }
          hash.update(obj.geometry.type);
          hash.update(obj.matrixWorld.elements.map((n) => n.toFixed(3)).join(','));
        });
        appearance = hash.digest('hex');
      }
      return frame;
    };
  });
  return {
    ...yard,
    appearance() {
      capture = true;
      try {
        yard.actions();
        return appearance;
      } finally {
        capture = false;
      }
    },
  };
}

// Each row follows a concrete visible action sequence in the real yard. The
// fixture starts with secure multiplication facts, so the hinge brief begins
// at level 3 (23 hinges in sleeves of five); all other primary skills start at 1.
const jobs = [
  {
    id: 'BU01',
    skill: 'length',
    wrong: ['BU01-cut-3'],
    repair: ['works-mode', 'BU01-cut-2'],
    plan: { cut: 2 },
    free: ['BU01-cross', 'BU01-deliver'],
  },
  {
    id: 'BU02',
    skill: 'length',
    wrong: ['BU02-east-3', 'BU02-northA-1'],
    repair: ['BU02-east-1', 'BU02-turn', 'BU02-northA-2'],
    plan: { east: 1, northA: 1, northB: 2, turn: 1 },
    free: ['BU02-water-beds', 'BU02-water-wheel'],
  },
  {
    id: 'BU03',
    skill: 'length',
    wrong: ['BU03-route-1'],
    repair: ['BU03-route-2'],
    plan: { route: 2, first: 2, second: 4, planter: 0 },
    free: ['BU03-wheel-seedlings', 'BU03-move-door'],
  },
  {
    id: 'BU04',
    skill: 'mass',
    wrong: ['bu04-add-5', 'bu04-add-1'],
    repair: ['bu04-remove-1-0', 'bu04-add-2'],
    plan: { w1: 0, w2: 1, w5: 1, adjustable: 0 },
    free: ['bu04-deliver', 'bu04-stack'],
  },
  {
    id: 'BU05',
    skill: 'mass',
    wrong: ['bu05-stone-0', 'bu05-stone-1', ...repeat('bu05-stone-2', 2), ...repeat('bu05-stone-3', 2)],
    repair: ['bu05-stone-1', ...repeat('bu05-stone-2', 2)],
    plan: { s0: 1, s1: 2, s2: 1, s3: 2 },
    free: ['bu05-pull', 'bu05-path'],
  },
  {
    id: 'BU06',
    skill: 'mass',
    wrong: ['bu06-float-0', 'bu06-float-1', 'bu06-float-2', ...repeat('bu06-add-roll', 10)],
    repair: repeat('bu06-return-roll', 2),
    plan: { f0: 1, f1: 1, f2: 1, f3: 0, rolls: 8 },
    free: ['bu06-steer', 'bu06-rig-sail'],
  },
  {
    id: 'BU07',
    skill: 'area',
    wrong: ['BU07-rows-2', 'BU07-columns-6'],
    repair: ['BU07-rows-3', 'BU07-columns-4'],
    plan: { rows: 3, columns: 4, corner: 0 },
    free: ['BU07-drive', 'BU07-mosaic'],
  },
  {
    id: 'BU08',
    skill: 'groups',
    wrong: ['works-mode', ...repeat('BU08-sleeves-more', 5)],
    repair: [
      'works-mode',
      'BU08-unpack-4',
      'BU08-spare',
      'BU08-unpack-4',
      'BU08-spare',
      'BU08-unpack-4',
      'BU08-spare',
    ],
    plan: { s0: 5, s1: 5, s2: 5, s3: 5, s4: 0, loose: 3 },
    free: ['BU08-open', 'BU08-sign'],
  },
  {
    id: 'BU09',
    skill: 'sharing',
    wrong: [...repeat('BU09-add-0', 5), ...repeat('BU09-add-1', 4), ...repeat('BU09-add-2', 3)],
    repair: ['BU09-remove-0', 'BU09-add-2', 'BU09-layout'],
    plan: { f0: 4, f1: 4, f2: 4, layout: 1 },
    free: ['BU09-light', 'BU09-colour'],
  },
  {
    id: 'BU10',
    skill: 'length',
    wrong: [...repeat('deep1', 2), 'edge-0', ...repeat('rails1', 14)],
    repair: ['wide1', ...repeat('deep-1', 2), 'rails-1'],
    plan: { wide: 3, deep: 4, gate: 0, rails: 13 },
    free: ['use-1', 'use-2'],
  },
  {
    id: 'BU11',
    skill: 'time',
    wrong: ['slide-later'],
    repair: ['slide-later'],
    plan: { first: 0, later: 20, short: 0 },
    free: ['use-1', 'use-2'],
  },
  {
    id: 'BU12',
    skill: 'length',
    wrong: ['swap-rail'],
    repair: ['cut-1-0'],
    plan: { rail: 0, braces: 1 },
    free: ['use-1', 'use-2'],
  },
] as const;

describe('Glasshouse jobs on a saved keeper journey', () => {
  it.each(jobs)(
    '$id keeps the failed draft, repairs it and restores both uses of the build',
    async (job) => {
      const { store, visit, facts, farm } = await learningVisits();
      try {
        let session = await visit();
        let yard = trackedPlay(session);
        await openJob(yard, job.id);
        expect(state(yard).drafts[job.id]?.level).toBe(job.id === 'BU08' ? 3 : 1);
        await taps(yard, job.wrong);
        expect((await store.loadJourneys(profile.profileId))?.attempts ?? []).toHaveLength(0);
        await yard.tap('works-test');
        const failed = structuredClone(state(yard).drafts[job.id]!);
        expect(failed).toMatchObject({ tested: true, missed: true });
        expect(state(yard).finished[job.id]).toBeUndefined();
        expect(session.project('builders-yard')).toMatchObject({ jobs: 0, gifts: 0 });
        const first = (await store.loadJourneys(profile.profileId))?.attempts;
        expect(first).toHaveLength(1);
        expect(first?.[0]).toMatchObject({
          context: job.id,
          intentional: true,
          first: true,
          correction: false,
          independent: true,
        });
        expect(Object.values(first![0]!.results)).toContain(false);
        // A second visit uses the saved draft and its now-visible automatic clue.
        await yard.tap('works-back');
        session = await visit(profile, DAY_MS);
        yard = trackedPlay(session);
        await openJob(yard, job.id);
        expect(state(yard).drafts[job.id]).toEqual(failed);
        await taps(yard, job.repair);
        expect(state(yard).drafts[job.id]?.plan).toEqual(job.plan);
        await yard.tap('works-test');
        expect(state(yard).drafts[job.id]).toBeUndefined();
        expect(state(yard).finished[job.id]).toMatchObject({ plan: job.plan, plays: 0, use: 0 });
        expect(session.project('builders-yard')).toMatchObject({ jobs: 1, gifts: 1 });
        const attempts = (await store.loadJourneys(profile.profileId))?.attempts;
        expect(attempts).toHaveLength(2);
        expect(attempts?.[1]).toMatchObject({
          context: job.id,
          intentional: true,
          first: false,
          correction: true,
          independent: false,
          automatic: true,
        });
        expect(attempts?.[1]?.results[job.skill]).toBe(true);
        expect(attempts?.[0]?.visit).not.toBe(attempts?.[1]?.visit);
        expect(attempts?.[0]?.day).not.toBe(attempts?.[1]?.day);
        let baseline = yard.appearance();
        for (const [i, use] of job.free.entries()) {
          await yard.tap(use);
          expect(state(yard).finished[job.id]).toMatchObject({ use: i + 1, plays: i + 1, plan: job.plan });
          const next = yard.appearance();
          expect(next, `${job.id} ${use} changes the visible model`).not.toBe(baseline);
          baseline = next;
        }
        await yard.tap('works-back');
        session = await visit(profile, 2 * DAY_MS);
        yard = trackedPlay(session);
        await openJob(yard, job.id);
        expect(state(yard).finished[job.id]).toMatchObject({ use: 2, plays: 2, plan: job.plan });
        expect(yard.appearance()).toBe(baseline);
        await yard.tap(job.free[0]);
        expect(state(yard).finished[job.id]).toMatchObject({ use: 1, plays: 3, plan: job.plan });
        expect(session.project('builders-yard')).toMatchObject({ jobs: 1, gifts: 1 });
        expect((await store.loadJourneys(profile.profileId))?.attempts).toEqual(attempts);
        expect(await store.loadWorld(profile.profileId)).toEqual(farm);
        expect(await store.loadItemStates(profile.profileId)).toEqual(facts);
      } finally {
        store.close();
      }
    },
    30000,
  );

  it('keeps partial and finished builds together, undoes a cut, preserves methods, revises a copy and isolates another keeper', async () => {
    const { store, visit } = await learningVisits();
    try {
      let session = await visit();
      let yard = play(session, 'builders-yard', createBay);
      await openJob(yard, 'BU01');
      await taps(yard, ['BU01-cut-1', 'BU01-cut-3', 'works-undo']);
      expect(state(yard).drafts.BU01?.plan).toEqual({ cut: 1 });
      await yard.tap('works-mode');
      expect(state(yard).drafts.BU01).toMatchObject({ plan: { cut: 1 }, direct: true });
      await yard.tap('BU01-cut-2');
      await yard.tap('works-test');
      expect((await store.loadJourneys(profile.profileId))?.attempts?.[0]).toMatchObject({
        method: 'mixed',
        independent: true,
      });
      await yard.tap('BU01-cross');
      await yard.tap('works-back');
      await openJob(yard, 'BU02');
      await taps(yard, ['BU02-east-1', 'BU02-turn']);
      const pausedPipe = structuredClone(state(yard).drafts.BU02);
      await yard.tap('works-back');
      await openJob(yard, 'BU07');
      await taps(yard, ['BU07-rows-3', 'BU07-columns-4', 'works-test', 'BU07-mosaic']);
      const oldApron = structuredClone(state(yard).finished.BU07);
      await yard.tap('works-revise');
      await yard.tap('BU07-corner');
      expect(state(yard).finished.BU07).toEqual(oldApron);
      expect(state(yard).drafts.BU07?.plan.corner).toBe(1);
      await yard.tap('works-use');
      await yard.tap('BU07-drive');
      expect(state(yard).drafts.BU07?.plan.corner).toBe(1);
      await yard.tap('works-resume');
      await yard.tap('works-test');
      expect(state(yard).finished.BU07?.plan.corner).toBe(1);
      expect(state(yard).previous.BU07?.plan.corner).toBe(0);
      await yard.tap('works-swap');
      expect(state(yard).finished.BU07?.plan.corner).toBe(0);
      expect(session.project('builders-yard')).toMatchObject({ jobs: 2, gifts: 2 });
      await yard.tap('works-back');
      session = await visit(profile, DAY_MS);
      yard = play(session, 'builders-yard', createBay);
      await openJob(yard, 'BU02');
      expect(state(yard).drafts.BU02).toEqual(pausedPipe);
      expect(state(yard).finished.BU01).toMatchObject({ plan: { cut: 2 }, plays: 1 });
      expect(state(yard).finished.BU07).toMatchObject({ plan: { rows: 3, columns: 4, corner: 0 }, plays: 2 });
      const other = await visit(otherProfile);
      const siblingYard = play(other, 'builders-yard', createBay);
      expect(other.project('builders-yard').jobs).toBe(0);
      expect(other.challenge('groups').level).toBe(1);
      expect(session.challenge('groups').level).toBe(3);
      await openJob(siblingYard, 'BU01');
      expect(state(siblingYard).finished.BU01).toBeUndefined();
      expect(state(siblingYard).drafts.BU01?.plan).toEqual({ cut: 0 });
      expect(state(yard).finished.BU01?.plan).toEqual({ cut: 2 });
    } finally {
      store.close();
    }
  }, 30000);

  it('changes both the reading and the required cut after a supported bridge and recovery', async () => {
    const { store, visit } = await learningVisits();
    try {
      for (const [i, cut] of [2, 4, 3, 2, 4].entries()) {
        const session = await visit(profile, i * DAY_MS);
        const yard = play(session, 'builders-yard', createBay);
        await openJob(yard, 'BU01');
        if (i) await yard.tap('works-new');
        if (!i) await taps(yard, ['BU01-cut-3', 'works-test', 'works-hint']);
        await taps(yard, ['BU01-cut-' + cut, 'works-test']);
        expect(state(yard).finished.BU01).toMatchObject({ level: i === 4 ? 2 : 1, plan: { cut } });
      }
    } finally {
      store.close();
    }
  }, 30000);
});
