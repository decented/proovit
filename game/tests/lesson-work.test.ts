import { expect, it } from 'vitest';
import { Group } from 'three';
import type { Outcome, PlaceContext, PlaceFrame } from '../src/worlds/valley/contract';
import type { Works } from '../src/worlds/valley/bay/glasshouse/workshop';
import { moonProjects } from '../src/worlds/valley/moon/projects';
import { disposeScene } from '../src/worlds/valley/stage';

// One keeper: only public moonProjects and the callbacks it renders.
function keeper(prior?: unknown, levels: Record<string, number> = {}) {
  let works = prior as Works | undefined;
  const outcomes: Outcome[] = [];
  const ctx: PlaceContext = {
    saved: prior,
    gifts: {},
    challenge: (_skill, id) => ({ level: (levels[id ?? ''] ?? 1) as 1 | 2 | 3, help: false }),
    change() {},
    redraw() {},
    reduced: true,
  };
  const moon = moonProjects(ctx, prior, (next, outcome) => {
    works = next;
    if (outcome?.check) outcomes.push(outcome);
  });
  function frame() {
    const f = moon.render();
    if (!f) throw new Error('No job is open');
    return f;
  }
  function run(id: string) {
    press(frame(), id);
  }
  function press(f: PlaceFrame, id: string) {
    const action = [...f.actions, ...(f.tools ?? [])].find((a) => a.id === id);
    disposeScene(f.scene);
    if (!action || action.disabled) throw new Error('Unavailable action ' + id);
    action.run();
  }
  function open(id: string) {
    // Render once: the frame that shows a job is the one that leaves it.
    const current = moon.render();
    if (current) press(current, 'works-back');
    for (let turn = 0; turn < 12; turn++) {
      const f: PlaceFrame = { scene: new Group(), actions: [], tools: [], message: '' };
      moon.decorate(f);
      const job = f.actions.find((a) => a.id === id);
      const next = f.tools!.find((a) => a.id === 'swap') ?? f.tools!.find((a) => a.id === 'today');
      disposeScene(f.scene);
      if (job) return job.run();
      next!.run();
    }
    throw new Error('No landmark for ' + id);
  }
  return {
    open,
    run,
    outcomes,
    message() {
      const f = frame();
      disposeScene(f.scene);
      return f.message;
    },
    plan: (id: string) => works?.drafts[id]?.plan,
    draft: (id: string) => works?.drafts[id],
    finished: (id: string) => works?.finished[id],
    saved: (): unknown => JSON.parse(JSON.stringify(works ?? null)),
  };
}
type Keeper = ReturnType<typeof keeper>;
function survey(k: Keeper, site: number) {
  k.open('MO09');
  k.run('MO09-read-' + site);
  k.run('MO09-site-' + site);
  k.run('works-test');
}
const loan = { panels: 0, bank: 0, cardSite: 0, yield1: 1, yield2: 2 };
const real = { panels: 0, bank: 0, cardSite: 3, yield1: 2, yield2: 2 };

it.each([false, true])('a completed survey supplies the new energy job (restored: %s)', (restored) => {
  let k = keeper(undefined, { MO09: 2 });
  survey(k, 3);
  expect(k.finished('MO09')).toMatchObject({ round: 0, level: 2 });
  if (restored) k = keeper(k.saved());
  k.open('MO12');
  expect(k.plan('MO12')).toEqual(real);
  // One panel is enough on the surveyed card, but not on the loan card.
  k.run('MO12-panel-1');
  k.run('MO12-bank');
  k.run('works-test');
  expect(k.outcomes.at(-1)?.check).toMatchObject({ context: 'MO12', completed: true });
  expect(k.finished('MO12')?.plan).toEqual({ ...real, panels: 1, bank: 1 });
});

it('keeps a second keeper independent, on the loan card, with direct entry', () => {
  const first = keeper(undefined, { MO09: 2 });
  survey(first, 3);
  expect(first.finished('MO09')).toBeDefined();
  const before = first.saved();
  const other = keeper();
  other.open('MO12');
  expect(other.plan('MO12')).toEqual(loan);
  other.run('works-mode');
  other.run('MO12-supply-2');
  other.run('MO12-bank');
  other.run('works-test');
  expect(other.outcomes.at(-1)?.check).toMatchObject({ completed: true, method: 'direct' });
  expect(other.finished('MO09')).toBeUndefined();
  expect(first.saved()).toEqual(before);
});

it('transfers nothing from a failed site, before or after restoring', () => {
  const k = keeper();
  survey(k, 1);
  expect(k.outcomes.at(-1)?.check).toMatchObject({ context: 'MO09', completed: false });
  expect(k.finished('MO09')).toBeUndefined();
  const next = keeper(k.saved());
  next.open('MO12');
  expect(next.plan('MO12')).toEqual(loan);
});

it('leaves a resumed energy draft on the readings it started with', () => {
  const k = keeper(undefined, { MO09: 2 });
  k.open('MO12');
  k.run('MO12-panel-1');
  survey(k, 3);
  expect(k.finished('MO09')).toBeDefined();
  const next = keeper(k.saved());
  next.open('MO12');
  expect(next.plan('MO12')).toEqual({ ...loan, panels: 1 });
});

const earth = { panels: 0, bank: 0, cardSite: 4, yield1: 2, yield2: 2 };
function power(k: Keeper, panels: number) {
  k.run('MO12-panel-' + panels);
  k.run('MO12-bank');
  k.run('works-test');
  expect(k.outcomes.at(-1)?.check).toMatchObject({ context: 'MO12', completed: true });
}
function another(k: Keeper) {
  k.open('MO12');
  k.run('works-new');
}

it.each([false, true])('a later survey reaches the next energy job (restored: %s)', (restored) => {
  let k = keeper(undefined, { MO09: 2 });
  k.open('MO12');
  power(k, 2);
  survey(k, 3);
  if (restored) k = keeper(k.saved());
  another(k);
  expect(k.draft('MO12')?.round).toBe(1);
  expect(k.plan('MO12')).toEqual(real);
});

it.each([false, true])('alternates a used survey with a contrasting card (restored: %s)', (restored) => {
  let k = keeper(undefined, { MO09: 2 });
  const reload = () => {
    if (restored) k = keeper(k.saved());
  };
  survey(k, 3);
  k.open('MO12');
  power(k, 1);
  reload();
  another(k);
  expect(k.plan('MO12')).toEqual(loan);
  power(k, 2);
  reload();
  another(k);
  expect(k.plan('MO12')).toEqual(real);
});

it('contrasts with the Earth card when the survey reads the same as the loan card', () => {
  const k = keeper();
  survey(k, 2);
  k.open('MO12');
  expect(k.plan('MO12')).toEqual({ ...loan, cardSite: 2 });
  power(k, 2);
  another(k);
  expect(k.plan('MO12')).toEqual(earth);
});

it('keeps the standalone sequence without a survey', () => {
  const k = keeper();
  k.open('MO12');
  expect(k.plan('MO12')).toEqual(loan);
  power(k, 2);
  another(k);
  expect(k.plan('MO12')).toEqual(earth);
  power(k, 1);
  another(k);
  expect(k.plan('MO12')).toEqual(loan);
});

it('a later survey leaves a repeat draft and a revised copy alone', () => {
  const k = keeper(undefined, { MO09: 2 });
  k.open('MO12');
  power(k, 2);
  const built = k.finished('MO12')!.plan;
  another(k);
  k.run('MO12-panel-1');
  survey(k, 3);
  const next = keeper(k.saved());
  next.open('MO12');
  expect(next.plan('MO12')).toEqual({ ...earth, panels: 1 });

  const other = keeper(undefined, { MO09: 2 });
  other.open('MO12');
  power(other, 2);
  survey(other, 3);
  other.open('MO12');
  other.run('works-revise');
  expect(other.plan('MO12')).toEqual(built);
});

it.each([
  { plan: null, round: 0, level: 2 },
  { plan: { site: 3, observed: 7 }, round: 'x', level: 2 },
  { plan: { site: 3, observed: 7 }, round: 0, level: 9 },
  null,
])('restores past a damaged survey %#', (damaged) => {
  const k = keeper();
  k.open('MO12');
  power(k, 2);
  const data = k.saved() as { finished: Record<string, unknown> };
  data.finished.MO09 = damaged;
  const next = keeper(data);
  another(next);
  expect(next.plan('MO12')).toEqual(earth);
  // The first save after restoring has dropped the damaged entry.
  expect(next.finished('MO09')).toBeUndefined();
});

it('gives an open clue after a miss, a different one on request, and records both', () => {
  const k = keeper();
  survey(k, 2);
  expect(k.outcomes.at(-1)?.check).toMatchObject({ context: 'MO09', completed: true });
  expect(k.message()).toContain('crater field card is saved');
  k.open('MO12');
  expect(k.plan('MO12')).toEqual({ ...loan, cardSite: 2 });
  k.run('MO12-panel-1');
  k.run('MO12-bank');
  k.run('works-test');
  expect(k.outcomes.at(-1)?.check).toMatchObject({
    completed: false,
    automatic: false,
    requested: false,
  });
  const open = k.message();
  expect(open).toContain('What could change earlier?');
  expect(k.draft('MO12')).toMatchObject({ automatic: true, requested: false });
  k.run('works-hint');
  const asked = k.message();
  expect(asked).toContain('How could you save more?');
  expect(asked).not.toContain('What could change earlier?');

  const next = keeper(k.saved());
  next.open('MO12');
  expect(next.draft('MO12')).toMatchObject({ automatic: true, requested: true, tested: true });
  expect(next.message()).toContain('How could you save more?');
  next.run('MO12-panel-2');
  next.run('works-test');
  expect(next.outcomes.at(-1)?.check).toMatchObject({
    completed: true,
    automatic: true,
    requested: true,
  });
});
