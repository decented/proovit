import { expect, it } from 'vitest';
import type { Skill } from '@core/session/practicalSkills';
import type { Outcome, PlaceGame } from '../src/worlds/valley/contract';
import { createBay } from '../src/worlds/valley/bay';
import { restoreBay } from '../src/worlds/valley/bay/save';
import { createMoon } from '../src/worlds/valley/moon';
import { requiredPulses, restoreMoon } from '../src/worlds/valley/moon/model';
import { createWood } from '../src/worlds/valley/wood';
import { restoreWood } from '../src/worlds/valley/wood/model';
import { createPower } from '../src/worlds/valley/power';
import { gridState } from '../src/worlds/valley/power/grid';
import { meadow } from '../src/worlds/valley/power/meadow';
import { visits } from '../src/worlds/valley/power/visits';
import { disposeScene } from '../src/worlds/valley/stage';

function play(game: PlaceGame) {
  let saved: unknown;
  let help: Skill | undefined;
  const outcomes: Outcome[] = [];
  function open() {
    return game({
      saved,
      gifts: {},
      reduced: true,
      redraw() {},
      challenge: (skill) => ({ level: 1, help: skill === help }),
      change(data, outcome) {
        saved = JSON.parse(JSON.stringify(data));
        if (outcome) outcomes.push(outcome);
      },
    });
  }
  let render = open();
  function tap(...ids: string[]) {
    for (const id of ids) {
      const frame = render();
      try {
        const target = [...frame.actions, ...(frame.tools ?? [])].find((a) => a.id === id);
        expect(target, id).toBeDefined();
        expect(target?.disabled, id).not.toBe(true);
        target!.run();
      } finally {
        disposeScene(frame.scene);
      }
    }
  }
  return {
    tap,
    data: () => saved,
    outcomes,
    help(skill?: Skill) {
      help = skill;
    },
    reload() {
      render = open();
    },
    last: () => outcomes.at(-1),
  };
}

it('remembers automatic crane cues after help elsewhere fades, while measuring with ordinary weights remains independent', () => {
  const p = play(createBay);
  p.help('balance');
  p.tap('bay-crane');
  expect(restoreBay(p.data()).crane?.guided).toBe(true);
  expect(p.outcomes).toEqual([]); // No hint was requested.
  p.help();
  p.reload();
  p.tap('bay-crane', 'bay-weight-2', 'bay-crane-test');
  expect(p.last()).toEqual({ skill: 'balance', result: 'supported', jobs: 1, gifts: 1 });
  p.tap('bay-new-crane', 'bay-weight-2', 'bay-weight-1', 'bay-crane-test');
  expect(p.last()).toEqual({ skill: 'balance', result: 'success', jobs: 1, gifts: 1 });
});

it('retains a shown lunar path through a new visit and allows independently placed garden beds', () => {
  const p = play(createMoon);
  p.help('orbits');
  p.tap('launch', 'land-moon', 'orbit');
  expect(restoreMoon(p.data()).orbit?.guided).toBe(true);
  p.help();
  p.reload();
  p.tap('launch', 'land-moon', 'orbit', 'pulse-2', 'fire');
  expect(p.last()).toMatchObject({ skill: 'orbits', result: 'supported' });
  p.tap('new-orbit');
  p.tap('pulse-' + requiredPulses(restoreMoon(p.data()).orbit!), 'fire');
  expect(p.last()).toMatchObject({ skill: 'orbits', result: 'success' });

  p.tap('moon-base', 'garden');
  expect(restoreMoon(p.data()).planting?.guided).toBeUndefined();
  p.tap('cell-1-1', 'cell-1-2', 'cell-2-1', 'cell-2-2', 'check-garden');
  expect(p.last()).toMatchObject({ skill: 'area', result: 'success' });
  p.help('area');
  p.tap('new-garden');
  p.help();
  p.reload();
  p.tap(
    'launch',
    'land-moon',
    'garden',
    'cell-1-1',
    'cell-1-2',
    'cell-1-3',
    'cell-2-1',
    'cell-2-2',
    'cell-2-3',
    'check-garden',
  );
  expect(p.last()).toMatchObject({ skill: 'area', result: 'supported' });
  p.tap('moon-base', 'energy', 'energy-hint');
  expect(restoreMoon(p.data()).energy?.guided).toBe(true);
  p.reload();
  p.tap('launch', 'land-moon', 'energy', 'panel-1', 'panel-2', 'panel-3', 'check-energy');
  expect(p.last()).toMatchObject({ skill: 'energy', result: 'supported' });
});

it('keeps a guided woodland trail marked even when the next visit no longer highlights the route', () => {
  const p = play(createWood);
  p.help('direction');
  p.tap('wood-trail');
  expect(restoreWood(p.data()).trailDraft?.guided).toBe(true);
  p.help();
  p.reload();
  p.tap('wood-trail');
  function finish() {
    let draft = restoreWood(p.data()).trailDraft;
    while (draft) {
      p.tap('wood-dir-' + draft.legs[draft.leg]!.direction);
      draft = restoreWood(p.data()).trailDraft;
    }
  }
  finish();
  expect(p.last()).toEqual({ skill: 'direction', result: 'supported', jobs: 1, gifts: 1 });
  p.tap('wood-trail-repeat');
  finish();
  expect(p.last()).toEqual({ skill: 'direction', result: 'success', jobs: 1, gifts: 1 });
});

it('isolates guidance on power shifts, customer orders and meadow work', () => {
  const p = play(createPower);
  const data = () => p.data() as { town: unknown; visits: unknown; meadow: unknown };
  p.tap('solar', 'solar', 'send');
  expect(p.last()).toMatchObject({ skill: 'storage', result: 'success' });
  p.help('storage');
  p.tap('next');
  expect(gridState(data().town).guided).toBe(true);
  p.help();
  p.reload();
  p.tap('wind', 'wind', 'wind', 'send');
  expect(p.last()).toMatchObject({ skill: 'storage', result: 'supported' });
  p.tap('next', 'fusion', 'send');
  expect(p.last()).toMatchObject({ skill: 'energy', result: 'success' });

  p.help('energy');
  p.tap('visit-fair');
  expect(visits(data().visits).jobs.fair?.grid.guided).toBe(true);
  p.help();
  p.reload();
  p.tap('solar', 'wind', 'send');
  expect(p.last()).toMatchObject({ skill: 'energy', result: 'supported' });
  p.tap('visit-back');

  p.help('sharing');
  p.tap('hive');
  expect(meadow(data().meadow).guided).toBe(true);
  p.help();
  p.reload();
  p.tap('hive', 'bed-0', 'bed-0', 'bed-1', 'bed-1', 'check-beds');
  expect(p.last()).toMatchObject({ skill: 'sharing', result: 'supported' });
});
