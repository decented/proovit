import type { Group } from 'three';
import type { Action, PlaceContext, PlaceFrame, Outcome } from '../contract';
import type { Works } from '../bay/glasshouse/workshop';
import { invitations } from '../invitations';
import { ball, box, group, cyl } from './art';
import { missions } from './mission';
import { lunar, lunarSurveyCard } from './lunar';

export function moonProjects(ctx: PlaceContext, prior: unknown, save: (work: Works, o?: Outcome) => void) {
  const sets = [
    ['MO01', 'MO04', 'MO07'],
    ['MO02', 'MO05', 'MO08'],
    ['MO03', 'MO06', 'MO09'],
    ['MO10', 'MO11', 'MO12'],
  ];
  const briefs = { ...missions, ...lunar };
  let latest: Works | undefined = prior as Works | undefined;
  const life = briefs.MO12!;
  // Restoring calls initial() before the save has been checked, so guard here.
  function surveyed() {
    const s = latest?.finished?.MO09;
    if (!s?.plan || !Number.isSafeInteger(s.round) || s.round < 0 || ![1, 2, 3].includes(s.level))
      return;
    return lunarSurveyCard(s.plan, s.round, s.level);
  }
  briefs.MO12 = {
    ...life,
    initial(round, level) {
      const standalone = life.initial(round, level);
      const card = surveyed();
      if (!card) return standalone;
      const last = latest?.finished?.MO12?.plan;
      if (!['cardSite', 'yield1', 'yield2'].every((k) => last?.[k] === card[k]))
        return { ...standalone, ...card };
      // The last job used this survey: offer a standalone card that reads differently.
      // The two standalone cards differ from each other, so one of them always does.
      const first = life.initial(0, 1);
      return first.yield1 !== card.yield1 || first.yield2 !== card.yield2
        ? first
        : life.initial(1, 1);
    },
  };
  const jobs = invitations(
    ctx,
    briefs,
    prior,
    (works, outcome) => {
      latest = works;
      save(works, outcome);
    },
    sets,
    'Back to Moon Base',
  );
  latest = jobs.state;
  function decorate(f: PlaceFrame) {
    const pad = group(f.scene, -3.66, 0, 1.66);
    const gantry = group(pad, 0, 0.66, 0);
    box(gantry, 0, 0, 0, 0.9, 1.31, 0.58, 0x465e7a);
    box(gantry, 0, 0.19, 0.33, 0.78, 0.48, 0.08, 0x8be7e4);
    for (let i = 0; i < 3; i++)
      box(gantry, (i - 1) * 0.22, -0.22, 0.31, 0.14, 0.13, 0.1, i === 0 ? 0xe67a52 : 0xf3cb58);
    const pots = group(f.scene, -1.8, 0, 0.15);
    pots.name = 'Planting bench';
    box(pots, 0, 0.24, 0, 1.67, 0.48, 0.86, 0xb7bad4);
    for (const x of [-0.5, 0, 0.5]) {
      cyl(pots, x, 0.54, 0, 0.22, 0.16, 0.28, 0xc37250);
      if (jobs.state.finished.MO04) {
        for (const j of [-1, 1])
          box(pots, x + j * 0.08, 0.81, 0, 0.13, 0.42, 0.23, 0x68ae57).rotation.z = -j * 0.44;
      }
    }
    const beacon = group(f.scene, 3.78, 0, 3.58);
    beacon.name = 'Survey beacon';
    cyl(beacon, 0, 0.31, 0, 0.34, 0.5, 0.62, 0x545877);
    cyl(beacon, 0, 1.04, 0, 0.05, 0.07, 0.86, 0xf8d996);
    box(beacon, 0.28, 1.46, 0, 0.66, 0.39, 0.055, jobs.state.finished.MO09 ? 0x67dece : 0xef905a);
    jobs.add(f.actions, (f.tools ??= []), (_, i) => [pad, pots, beacon][i]!);
  }
  // A second, physical way into MO12, standing in the Power workshop. Decoration only:
  // it has no cables and no part in the energy sum.
  // `leave` says no when the frame holding this handler is no longer on screen.
  function annex(scene: Group, leave: () => boolean): Action {
    const house = group(scene, 0, 0, 3.48);
    house.name = 'Light annex';
    const lit = !!jobs.state.finished.MO12,
      draft = !!jobs.state.drafts.MO12;
    box(house, 0, 0.06, 0, 1.75, 0.12, 0.9, 0x465e7a);
    for (const x of [-0.8, 0.8])
      for (const z of [-0.37, 0.37]) box(house, x, 0.52, z, 0.07, 0.8, 0.07, 0x67dece);
    // Open gabled frame, so the lamp and pots stay in view.
    for (const z of [-0.37, 0.37])
      for (const side of [-1, 1])
        box(house, side * 0.41, 1.11, z, 0.92, 0.07, 0.07, 0x67dece).rotation.z = -side * 0.43;
    box(house, 0, 1.31, 0, 0.09, 0.09, 0.81, 0x67dece);
    box(house, 0, 1.15, 0, 0.04, 0.3, 0.04, 0xb7bad4);
    ball(house, 0, 0.9, 0, 0.14, lit ? 0xffd36b : 0x545877, 12).name = 'Annex lamp';
    for (const x of [-0.48, 0, 0.48]) {
      const pot = group(house, x, 0, 0.16);
      pot.name = 'Annex pot';
      cyl(pot, 0, 0.25, 0, 0.17, 0.12, 0.26, 0xc37250);
      for (const side of [-1, 1])
        box(pot, side * 0.07, 0.49, 0, 0.1, 0.27, 0.14, 0x68ae57).rotation.z = -side * 0.5;
    }
    const job = jobs.landmark('MO12', house);
    return {
      ...job,
      // Below the building, so the pin and leader stay off the lamps.
      pinBelow: true,
      label: draft ? 'Resume annex lights' : lit ? 'Use annex lights' : 'Go to annex',
      run: () => {
        if (leave()) job.run();
      },
    };
  }
  return { decorate, annex, render: jobs.render };
}
