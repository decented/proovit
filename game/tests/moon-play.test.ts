import { describe, expect, it } from 'vitest';
import { challenge, observe, skillState, type Skill, type SkillRecord } from '@core/session/practicalSkills';
import type { Outcome, PlaceFrame } from '../src/worlds/valley/contract';
import { createMoon } from '../src/worlds/valley/moon';
import { roverPoints } from '../src/worlds/valley/moon/art';
import {
  assessGarden,
  fire,
  gardenCells,
  mayVisit,
  newEnergy,
  newGarden,
  newOrbit,
  requiredPulses,
  restoreMoon,
  setPulses,
  supplied,
  type MoonSave,
} from '../src/worlds/valley/moon/model';

function play(saved: unknown = undefined, skills: SkillRecord = {}, reduced = true, powerGifts = 0) {
  let snapshot = restoreMoon(saved),
    jobs = 0,
    gifts = 0;
  const outcomes: Outcome[] = [];
  const render = createMoon({
    saved,
    gifts: { 'power-planet': powerGifts },
    reduced,
    challenge: (skill) => challenge(skillState(skills, skill, 1)),
    redraw() {},
    change(next, outcome) {
      snapshot = restoreMoon(next);
      if (outcome) {
        outcomes.push(outcome);
        jobs += outcome.jobs ?? 0;
        gifts += outcome.gifts ?? 0;
        if (outcome.skill && outcome.result)
          skills[outcome.skill] = observe(skillState(skills, outcome.skill, 1), outcome.result);
      }
    },
  });
  let frame: PlaceFrame;
  function refresh() {
    frame?.scene.traverse((o) => {
      if ('geometry' in o) (o.geometry as { dispose(): void }).dispose();
      if ('material' in o)
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
    });
    frame = render();
  }
  refresh();
  function tap(id: string) {
    const target = [...frame.actions, ...(frame.tools ?? [])].find((a) => a.id === id);
    expect(target, `${id} offered by ${frame.job}`).toBeDefined();
    expect(target!.disabled, `${id} available`).not.toBe(true);
    target!.run();
    refresh();
  }
  return {
    tap,
    frame: () => frame,
    save: () => snapshot,
    skills,
    outcomes,
    rewards: () => ({ jobs, gifts }),
    land() {
      tap('launch');
      tap('land-moon');
    },
  };
}

describe('Moon Base practical work', () => {
  it('begins at the launchpad and goes to the Moon and home in rendered frames', () => {
    const p = play(undefined, {}, false);
    expect(p.frame().job).toBe('Launchpad');
    p.tap('launch');
    expect(p.frame().job).toBe('Flight to the Moon');
    expect(p.frame().animate).toBeTypeOf('function');
    p.frame().animate!(2);
    p.tap('land-moon');
    expect(p.frame().job).toBe('Moon Base');
    p.tap('return-earth');
    expect(p.frame().job).toBe('Flight to Earth');
    p.frame().animate!(4);
    p.tap('land-earth');
    expect(p.frame().job).toBe('Launchpad');
  });
  it('moves a probe, gives specific retry help, and leaves the orbital relay free to steer', () => {
    const p = play();
    p.land();
    p.tap('orbit');
    p.tap('pulse-1');
    p.tap('fire');
    expect(p.frame().message).toMatch(/Add 1 pulse/);
    expect(p.save().orbit?.fired).toBe(1);
    p.tap('orbit-hint');
    expect(p.outcomes.at(-1)?.result).toBe('hint');
    p.tap('pulse-2');
    p.tap('fire');
    expect(p.frame().job).toBe('Your lunar relay');
    expect(p.rewards()).toEqual({ jobs: 1, gifts: 1 });
    p.tap('relay-2');
    expect(p.save().relay).toBe(1);
    p.tap('moon-base');
    p.tap('orbit');
    p.tap('new-orbit');
    expect(p.save().orbit?.pulses).toBe(0);
  });
  it('accepts translated beds without wrapping across a row and keeps their position', () => {
    const plan = { rows: 2, cols: 2, cells: [4, 5, 9, 10] };
    expect(assessGarden(plan).missing).toBeGreaterThan(0);
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 4; c++) {
        const cells = [0, 1, 5, 6].map((i) => i + r * 5 + c);
        expect(assessGarden({ ...plan, cells })).toEqual({ missing: 0, extra: 0 });
      }
    const p = play();
    p.land();
    p.tap('garden');
    for (const id of ['cell-3-4', 'cell-3-5', 'cell-4-4', 'cell-4-5']) p.tap(id);
    p.tap('check-garden');
    const plants = play(p.save()).save().plants;
    expect(plants.flatMap((crop, i) => (crop ? [i] : []))).toEqual([13, 14, 18, 19]);
  });

  it('allows rectangular seed beds, corrects a missing or misplaced plant, then harvests free creations', () => {
    const p = play();
    p.land();
    p.tap('garden');
    p.tap('cell-1-1');
    p.tap('cell-4-5');
    p.tap('check-garden');
    expect(p.frame().message).toMatch(/Fill 3 empty squares.*Lift 1 plant/);
    p.tap('garden-hint');
    p.tap('cell-4-5');
    for (const id of ['cell-1-2', 'cell-2-1', 'cell-2-2']) p.tap(id);
    p.tap('check-garden');
    expect(p.frame().job).toBe('Your lunar garden');
    expect(p.save().plants.filter(Boolean)).toHaveLength(4);
    p.tap('harvest');
    expect(p.save().harvest).toBe(4);
    p.tap('change-crop');
    p.tap('cell-4-5');
    expect(p.save().plants[19]).toBe('radish');
    expect(p.rewards().gifts).toBe(1);
    const revisit = play(p.save(), p.skills);
    revisit.land();
    revisit.tap('garden');
    expect(revisit.frame().job).toBe('Your lunar garden');
    expect(revisit.save().plants[19]).toBe('radish');
  });
  it('balances actual energy sources, sees both shortage and surplus, and unlocks the distant rover sample', () => {
    const p = play();
    p.land();
    p.tap('rover');
    expect(p.frame().vehicle).toBeDefined();
    expect(p.frame().canMove?.(...roverPoints.ice)).toBe(false);
    expect(p.frame().canMove?.(...roverPoints.ridge)).toBe(true);
    p.tap('site-ice');
    expect(p.frame().message).toMatch(/too far/);
    p.tap('site-ridge');
    p.tap('collect-sample');
    expect(p.save().samples).toEqual(['ridge']);
    p.tap('moon-base');
    p.tap('energy');
    p.tap('panel-1');
    p.tap('check-energy');
    expect(p.frame().message).toMatch(/2 lamps still need/);
    p.tap('panel-2');
    p.tap('panel-3');
    p.tap('pack-1');
    p.tap('check-energy');
    expect(p.frame().message).toMatch(/1 spare unit/);
    p.tap('panel-3');
    p.tap('check-energy');
    expect(p.frame().job).toBe('Powered workshop');
    expect(p.save().light).toBe(true);
    p.tap('toggle-lamps');
    expect(p.save().light).toBe(false);
    p.tap('toggle-lamps');
    expect(p.save().light).toBe(true);
    p.tap('charged-rover');
    expect(p.frame().vehicle).toBeUndefined();
    p.tap('wheel');
    expect(p.frame().canMove?.(...roverPoints.ice)).toBe(true);
    p.tap('site-ice');
    p.tap('collect-sample');
    expect(p.save().samples).toEqual(['ridge', 'ice']);
    expect(mayVisit(p.save(), 'ice')).toBe(true);
    expect(p.rewards()).toEqual({ jobs: 1, gifts: 3 });
    p.tap('moon-base');
    p.tap('return-earth');
    p.tap('land-earth');
    p.land();
    p.tap('rover');
    expect(p.frame().actions.find((a) => a.id === 'site-ice')?.label).toBe('At Polar ice field');
  });
  it('scaffolds slips, levels each skill independently from repeated successful cycles, restores the draft and isolates keepers', () => {
    const p = play();
    p.land();
    p.tap('orbit');
    function finish() {
      const pulses = requiredPulses(p.save().orbit!);
      p.tap(`pulse-${pulses}`);
      p.tap('fire');
    }
    finish();
    p.tap('new-orbit');
    finish();
    expect(p.skills.orbits?.level).toBe(2);
    p.tap('new-orbit');
    expect(p.save().orbit?.sectors).toBe(6);
    p.tap('fire');
    p.tap('orbit-hint');
    expect(p.skills.orbits?.level).toBe(2);
    p.tap('pulse-1');
    p.tap('fire');
    expect(p.skills.orbits?.level).toBe(1);
    p.tap('moon-base');
    p.tap('garden');
    expect(p.save().planting?.rows).toBe(2);
    p.tap('cell-1-1');
    const save = JSON.parse(JSON.stringify(p.save())) as MoonSave;
    const restored = play(save, p.skills);
    restored.land();
    restored.tap('garden');
    expect(restored.save().planting?.cells).toEqual([0]);
    expect(restored.skills.orbits?.level).toBe(1);
    expect(restored.skills.area).toBeUndefined();
    restored.tap('moon-base');
    restored.tap('orbit');
    const recover = () => {
      restored.tap(`pulse-${requiredPulses(restored.save().orbit!)}`);
      restored.tap('fire');
    };
    recover();
    expect(restored.skills.orbits?.level).toBe(1);
    restored.tap('new-orbit');
    expect(restored.save().orbit?.sectors).toBe(4);
    recover();
    restored.tap('new-orbit');
    recover();
    expect(restored.skills.orbits?.level).toBe(2);
    expect(restored.skills.area).toBeUndefined();
    const other = play();
    other.land();
    other.tap('orbit');
    expect(other.save().orbit?.sectors).toBe(4);
    expect(other.skills.orbits).toBeUndefined();
  });
  it('offers a Power Planet battery experiment whenever the village has sent it, independent of the grid', () => {
    const ready = restoreMoon({
      visits: { energy: 1 },
      grid: { panelYield: 1, packYield: 1, demand: 3, panels: 7, packs: 0 },
      light: true,
    });
    const p = play(ready, {}, true, 1);
    p.land();
    p.tap('energy');
    p.tap('backup-cell');
    p.tap('toggle-lamps');
    expect(p.save().backup).toBe(true);
    expect(p.save().light).toBe(false);
    p.tap('backup-cell');
    expect(p.save().backup).toBe(false);
    expect(p.rewards()).toEqual({ jobs: 0, gifts: 0 });
    const independent = play(ready);
    independent.land();
    independent.tap('energy');
    expect(independent.frame().actions.some((a) => a.id === 'backup-cell')).toBe(false);
    expect(independent.frame().job).toBe('Powered workshop');
  });
  it('lets Scout potter, ask for distinct observations, and keep a repeatable survey log across visits', () => {
    const p = play(undefined, {}, false);
    p.land();
    const bot = p.frame().scene.getObjectByName('Scout lunar helper')!;
    expect(bot).toBeDefined();
    p.frame().animate!(1.8);
    expect(Math.abs(bot.position.x)).toBeGreaterThan(0.4);
    p.tap('scout');
    expect(p.frame().message).toMatch(/radio is quiet/);
    expect(p.save().scoutChecks).toBe(0);
    p.tap('orbit');
    p.tap('pulse-2');
    p.tap('fire');
    p.tap('relay-1');
    p.tap('moon-base');
    p.tap('scout');
    expect(p.frame().message).toMatch(/recorded it.*studying lettuce/);
    p.tap('garden');
    for (const id of ['cell-1-1', 'cell-1-2', 'cell-2-1', 'cell-2-2']) p.tap(id);
    p.tap('nursery-water');
    p.tap('irrigation');
    expect(p.frame().message).toMatch(/misting your plants/);
    p.tap('moon-base');
    p.tap('scout');
    expect(p.frame().message).toMatch(/photographed the lettuce.*needs a charge/);
    p.tap('energy');
    for (const id of ['panel-1', 'panel-2', 'pack-1']) p.tap(id);
    p.tap('check-grid-connection');
    p.tap('moon-base');
    p.tap('scout');
    expect(p.frame().message).toMatch(/charged and ready.*Basalt ridge/);
    p.tap('rover');
    p.tap('site-ridge');
    p.tap('moon-base');
    p.tap('scout');
    expect(p.save().scoutChecks).toBe(4);
    expect(p.frame().message).toMatch(/Survey round 1 complete/);
    expect(p.rewards()).toEqual({ jobs: 3, gifts: 3 });
    const returning = play(JSON.parse(JSON.stringify(p.save())), p.skills);
    returning.land();
    returning.tap('scout');
    expect(returning.frame().message).toMatch(/station 2/);
    returning.tap('orbit');
    returning.tap('relay-2');
    returning.tap('moon-base');
    returning.tap('scout');
    expect(returning.save().scoutChecks).toBe(5);
    expect(returning.frame().message).toMatch(/studying radishes/);
    expect(returning.save().plants.filter(Boolean)).toHaveLength(4);
    expect(returning.save().light).toBe(true);
    expect(returning.rewards()).toEqual({ jobs: 0, gifts: 0 });
    expect(play().save().scoutChecks).toBe(0);
  });
  it('keeps the living garden while another seed nursery delivery is drafted and completed', () => {
    const ready = restoreMoon({
      visits: { garden: 1 },
      plants: ['strawberry', 'lettuce'],
      crop: 'radish',
      harvest: 5,
    });
    const p = play(ready);
    p.land();
    p.tap('garden');
    p.tap('new-garden');
    for (const id of ['cell-1-1', 'cell-1-2', 'cell-1-3', 'cell-2-1', 'cell-2-2', 'cell-2-3']) p.tap(id);
    p.tap('check-garden');
    expect(p.save().plants.slice(0, 3)).toEqual(['strawberry', 'lettuce', 'radish']);
    expect(p.save().plants.filter(Boolean)).toHaveLength(6);
    expect(p.save().harvest).toBe(5);
    p.tap('harvest-basket');
    expect(p.save().harvest).toBe(11);
    expect(p.save().plants.every((crop) => !crop)).toBe(true);
  });
  it('generates solvable distinct jobs at every level, and handles damaged saved data', () => {
    for (const level of [1, 2, 3] as const)
      for (let visit = 0; visit < 15; visit++) {
        const orbit = newOrbit(level, visit);
        expect(fire(setPulses(orbit, requiredPulses(orbit))).fired).toBe(orbit.target);
        const garden = newGarden(level, visit);
        expect(assessGarden({ ...garden, cells: gardenCells(garden) })).toEqual({ missing: 0, extra: 0 });
        const energy = newEnergy(level, visit);
        let solved = false;
        for (let p = 0; p < 8; p++)
          for (let b = 0; b < 8; b++)
            if (supplied({ ...energy, panels: p, packs: b }) === energy.demand) solved = true;
        expect(solved).toBe(true);
      }
    const corrupted = restoreMoon({
      orbit: { sectors: 3 },
      planting: { rows: 100 },
      energy: { demand: 1 },
      plants: [null, 'weeds'],
      samples: ['ice', 'ice', 'base'],
    });
    expect(corrupted.orbit).toBeNull();
    expect(corrupted.planting).toBeNull();
    expect(corrupted.energy).toBeNull();
    expect(corrupted.plants.every((p) => !p)).toBe(true);
    expect(corrupted.samples).toEqual(['ice']);
  });
});
