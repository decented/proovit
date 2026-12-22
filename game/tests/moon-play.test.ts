import { Box3 } from 'three';
import { scoutCycleSeconds } from '../src/worlds/valley/moon/scout';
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
    refresh,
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
  function checkRelayBoard(p: ReturnType<typeof play>, count: number) {
    const { scene } = p.frame();
    scene.updateMatrixWorld(true);
    const bounds = (name: string) => {
      const object = scene.getObjectByName(name);
      expect(object, name).toBeDefined();
      return new Box3().setFromObject(object!, true);
    };
    const craft = bounds('relay-probe');
    expect(craft.min.x).toBeGreaterThanOrEqual(-4);
    expect(craft.max.x).toBeLessThanOrEqual(4);
    for (let i = 1; i <= count; i++) {
      const number = bounds(`station-number-${i}`);
      expect(number.min.x).toBeGreaterThanOrEqual(-4);
      expect(number.max.x).toBeLessThanOrEqual(4);
      expect(number.intersectsBox(craft)).toBe(false);
    }
    expect(scene.getObjectByName(`station-number-${count + 1}`)).toBeUndefined();
    const dish = bounds('relay-dish');
    expect(dish.min.x).toBeGreaterThanOrEqual(-4.6);
    expect(dish.max.x).toBeLessThanOrEqual(4.6);
    expect(dish.min.z).toBeGreaterThanOrEqual(-4.4);
    expect(bounds('console-antenna').min.y).toBeCloseTo(0.455, 3);
  }
  it.each([4, 6, 8])('numbers the relay stations and frames the board (%i requested)', (sectors) => {
    const first = play();
    first.land();
    first.tap('orbit');
    const saved = first.save();
    const p = play({ ...saved, relaySectors: sectors, orbit: { ...saved.orbit!, sectors, start: 0, target: 2, pulses: 0, fired: null } });
    p.land();
    p.tap('orbit');
    expect(p.save().orbit!.sectors).toBe(sectors);
    checkRelayBoard(p, sectors);
  });
  it('keeps numbered stations tappable after returning to free steering', () => {
    const p = play();
    p.land();
    p.tap('orbit');
    const count = p.save().orbit!.sectors;
    p.tap(`pulse-${requiredPulses(p.save().orbit!)}`);
    p.tap('fire');
    p.tap('moon-base');
    p.tap('orbit');
    for (let i = 1; i <= count; i++) {
      p.tap(`relay-${i}`);
      expect(p.save().relay).toBe(i - 1);
      const station = p.frame().actions.find((a) => a.id === `relay-${i}`)!.object!;
      expect(station.getObjectByName(`station-number-${i}`)).toBeDefined();
      checkRelayBoard(p, count);
    }
  });
  it('keeps Scout clear of the planter, beacon and arriving keeper through both inspection runs', () => {
    const p = play(undefined, {}, false);
    p.land();
    const { scene, animate, keeperAt } = p.frame();
    const bot = scene.getObjectByName('Scout lunar helper')!;
    const pad = scene.getObjectByName('Scout apron')!;
    const floor = new Box3().setFromObject(pad).max.y;
    const obstacles = ['Planting bench', 'Survey beacon'].map(name => new Box3().setFromObject(scene.getObjectByName(name)!));
    const bounds = new Box3();
    for (let t = 0; t < scoutCycleSeconds; t += .05) {
      animate!(t);
      bot.updateWorldMatrix(true, true);
      bounds.setFromObject(bot, true);
      expect(bounds.min.x - keeperAt![0]).toBeGreaterThan(.54);
      expect(bounds.min.y).toBeCloseTo(floor, 5);
      for (const block of obstacles) expect(bounds.intersectsBox(block)).toBe(false);
      bot.traverse(o => {
        if (o.name !== 'tread') return;
        const e = o.matrixWorld.elements;
        expect(Math.hypot(e[12]! - pad.position.x, e[14]! - pad.position.z) + .11).toBeLessThan(1.52);
      });
    }
  });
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
  type Played = ReturnType<typeof play>;
  const action = (p: Played, id: string) => p.frame().actions.find((a) => a.id === id)!;
  const tool = (p: Played, id: string) => p.frame().tools!.find((a) => a.id === id)!;
  function toMoon(p: Played) {
    p.tap('launch');
    p.frame().animate!(2);
    p.tap('land-moon');
  }
  function routeMap() {
    const p = play(undefined, {}, false);
    toMoon(p);
    p.tap('rover');
    p.tap('wheel');
    expect(p.frame().vehicle).toBeUndefined();
    return p;
  }
  it('keeps the previous site until the 1.6 s trip ends, refuses early collect and arrives once', () => {
    const p = routeMap();
    p.tap('site-ice');
    expect(p.frame().message).toMatch(/too far/);
    expect(action(p, 'site-ridge').disabled).not.toBe(true);
    p.tap('site-ridge');
    const driving = p.frame();
    expect(p.save().rover).toBe('base');
    expect(driving.message).toMatch(/Driving to Basalt ridge/);
    for (const id of ['site-base', 'site-ridge', 'site-crater', 'site-ice']) expect(action(p, id).disabled, id).toBe(true);
    expect(tool(p, 'collect-sample').disabled).toBe(true);
    expect(tool(p, 'wheel').disabled).toBe(true);
    expect(tool(p, 'moon-base').disabled).not.toBe(true);
    action(p, 'site-ridge').run();
    action(p, 'site-crater').run();
    tool(p, 'collect-sample').run();
    tool(p, 'wheel').run();
    p.refresh();
    expect(p.save().rover).toBe('base');
    expect(p.save().samples).toEqual([]);
    expect(p.rewards()).toEqual({ jobs: 0, gifts: 0 });
    expect(p.frame().vehicle).toBeUndefined();
    expect(tool(p, 'collect-sample').disabled).toBe(true);
    driving.animate!(0.8);
    driving.animate!(1.59);
    expect(p.save().rover).toBe('base');
    driving.animate!(1.6);
    expect(p.save().rover).toBe('ridge');
    p.refresh();
    expect(p.frame().message).toMatch(/Arrived at Basalt ridge/);
    expect(tool(p, 'collect-sample').disabled).not.toBe(true);
    expect(action(p, 'site-crater').disabled).not.toBe(true);
    driving.tools!.find(a => a.id === 'collect-sample')!.run();
    driving.actions.find(a => a.id === 'site-crater')!.run();
    driving.animate!(3);
    p.frame().animate!(9);
    expect(p.save().rover).toBe('ridge');
    expect(p.save().samples).toEqual([]);
    expect(p.rewards().gifts).toBe(0);
    p.tap('collect-sample');
    expect(p.save().samples).toEqual(['ridge']);
    expect(p.rewards().gifts).toBe(1);
    expect(tool(p, 'sample-collected').disabled).toBe(true);
    expect(p.frame().tools!.map(a => a.id)).toEqual(['wheel', 'sample-collected', 'moon-base']);
  });
  it('ignores stale trip frames and stale collect actions after rerouting', () => {
    const p = routeMap();
    p.tap('site-ridge');
    const first = p.frame();
    first.animate!(1.6);
    p.refresh();
    const staleCollect = tool(p, 'collect-sample').run;
    p.tap('site-crater');
    const second = p.frame();
    expect(second.message).toMatch(/Driving to Silver crater/);
    staleCollect();
    first.animate!(2);
    expect(p.save().rover).toBe('ridge');
    expect(p.save().samples).toEqual([]);
    second.animate!(1.6);
    expect(p.save().rover).toBe('crater');
    staleCollect();
    first.animate!(2);
    second.animate!(4);
    expect(p.save().samples).toEqual([]);
    expect(p.rewards()).toEqual({ jobs: 0, gifts: 0 });
    p.refresh();
    p.tap('collect-sample');
    expect(p.save().samples).toEqual(['crater']);
    staleCollect();
    expect(p.save().samples).toEqual(['crater']);
    expect(p.rewards().gifts).toBe(1);
  });
  it('lets the keeper leave mid-trip without credit and restores the previous site after reload', () => {
    const p = routeMap();
    p.tap('site-ridge');
    p.frame().animate!(1.6);
    p.refresh();
    p.tap('collect-sample');
    p.tap('site-crater');
    const driving = p.frame();
    driving.animate!(0.7);
    p.tap('moon-base');
    driving.animate!(5);
    expect(p.save().rover).toBe('ridge');
    expect(p.save().samples).toEqual(['ridge']);
    expect(p.rewards().gifts).toBe(1);
    p.tap('rover');
    p.tap('wheel');
    expect(action(p, 'site-ridge').label).toBe('At Basalt ridge');
    expect(action(p, 'site-crater').disabled).not.toBe(true);
    p.tap('site-crater');
    expect(p.save().rover).toBe('ridge');
    const reloaded = play(JSON.parse(JSON.stringify(p.save())), {}, false);
    toMoon(reloaded);
    reloaded.tap('rover');
    reloaded.tap('wheel');
    expect(reloaded.save().rover).toBe('ridge');
    expect(action(reloaded, 'site-ridge').label).toBe('At Basalt ridge');
    expect(action(reloaded, 'site-crater').disabled).not.toBe(true);
    expect(reloaded.frame().message).not.toMatch(/Driving/);
  });
  it('arrives immediately with reduced motion and allows collecting only after parking', () => {
    const p = play();
    p.land();
    p.tap('rover');
    p.tap('wheel');
    p.tap('site-ridge');
    expect(p.save().rover).toBe('ridge');
    expect(p.frame().message).toMatch(/Arrived at Basalt ridge/);
    expect(p.save().samples).toEqual([]);
    expect(tool(p, 'collect-sample').disabled).not.toBe(true);
    expect(action(p, 'site-crater').disabled).not.toBe(true);
    p.tap('site-crater');
    expect(p.save().rover).toBe('crater');
    p.tap('site-base');
    expect(p.save().rover).toBe('base');
    expect(p.frame().tools!.find((t) => t.id === 'collect-sample')).toBeUndefined();
    expect(p.rewards()).toEqual({ jobs: 0, gifts: 0 });
  });
  it('refuses manual collect once the vehicle has driven away from the parked marker', () => {
    const p = play(undefined, {}, false);
    toMoon(p);
    p.tap('rover');
    p.tap('site-ridge');
    expect(p.save().rover).toBe('ridge');
    const [rx, rz] = roverPoints.ridge;
    const [cx, cz] = roverPoints.crater;
    p.frame().vehicle!.position.set(cx, 0, cz);
    p.tap('collect-sample');
    expect(p.save().samples).toEqual([]);
    expect(p.frame().message).toMatch(/back to the golden marker/);
    expect(p.frame().vehicle!.position.toArray()).toEqual([cx, 0, cz]);
    p.frame().vehicle!.position.set(cx, 0, cz);
    action(p, 'site-ridge').run();
    p.refresh();
    expect(p.save().samples).toEqual([]);
    expect(p.rewards().gifts).toBe(0);
    p.frame().vehicle!.position.set(rx, 0, rz + 0.65);
    p.tap('collect-sample');
    expect(p.save().samples).toEqual(['ridge']);
    expect(p.rewards().gifts).toBe(1);
  });
  it('keeps the heading of the last trip when parked instead of snapping', () => {
    const p = routeMap();
    p.tap('site-ridge');
    p.frame().animate!(1.6);
    p.refresh();
    p.tap('wheel');
    const [bx, bz] = roverPoints.base;
    const [rx, rz] = roverPoints.ridge;
    expect(p.frame().vehicle!.rotation.y).toBeCloseTo(Math.atan2(rx - bx, rz - bz));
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
  const inverse = (rows = 3, cols = 4) => {
    const p = play({ planting: { rows, cols, cells: [] } });
    p.land();
    p.tap('garden');
    return p;
  };
  const sow = (p: ReturnType<typeof play>, cells: string[]) => {
    for (const cell of cells) p.tap(`cell-${cell[0]}-${cell[1]}`);
    p.tap('check-garden');
  };
  it('asks for a rectangle on inverse prompts without giving away the missing factor', () => {
    expect(inverse().frame().message).toBe(
      'Make a rectangle of 12 crops in 3 equal rows. Start anywhere. How many fit across? Planted: 0.',
    );
    expect(inverse(3, 5).frame().message).toBe(
      'Make a rectangle of 15 crops in 3 equal rows. Start anywhere. How many fit across? Planted: 0.',
    );
  });
  it('acknowledges a staggered correct count and accepts the one-plant repair', () => {
    const p = inverse();
    sow(p, ['11', '12', '13', '14', '22', '23', '24', '25', '31', '32', '33', '34']);
    expect(p.frame().message).toBe(
      '12 is right. Line up the rows into a rectangle. Move 1 plant to the empty square. Planted: 12.',
    );
    expect(p.outcomes.at(-1)).toMatchObject({ skill: 'area', result: 'miss' });
    expect(p.save().plants.filter(Boolean)).toHaveLength(0);
    p.tap('cell-2-5');
    sow(p, ['21']);
    expect(p.save().planting).toBeNull();
    expect(p.save().plants.filter(Boolean)).toHaveLength(12);
  });
  it('keeps the closest rectangle away from the origin', () => {
    const p = inverse();
    sow(p, ['22', '23', '24', '25', '31', '32', '33', '34', '42', '43', '44', '45']);
    expect(p.frame().message).toMatch(/^12 is right.*Move 1 plant to the empty square\./);
    p.tap('cell-3-1');
    sow(p, ['35']);
    expect(p.save().planting).toBeNull();
    expect(p.save().plants[0]).toBeFalsy();
    expect(p.save().plants[19]).toBeTruthy();
    expect(p.outcomes.at(-1)?.result).not.toBe('miss');
  });
  it('counts every move when several plants or gaps are out of place', () => {
    const p = inverse();
    sow(p, ['11', '12', '13', '15', '21', '22', '23', '24', '32', '33', '34', '35']);
    expect(p.frame().message).toBe(
      '12 is right. Line up the rows into a rectangle. Move 2 plants to the empty squares. Planted: 12.',
    );
  });
  it('names the requested rows for a turned rectangle without naming the missing factor', () => {
    const p = inverse();
    sow(p, ['11', '12', '13', '21', '22', '23', '31', '32', '33', '41', '42', '43']);
    expect(p.frame().message).toBe('12 is right, but this needs 3 rows. Turn your rectangle. Planted: 12.');
    expect(p.outcomes.at(-1)).toMatchObject({ skill: 'area', result: 'miss' });
  });
  it('keeps the missing and extra hints when the total is wrong', () => {
    const p = inverse();
    sow(p, ['11', '12', '13', '14', '21', '22', '23', '24', '31', '32', '33']);
    expect(p.frame().message).toBe('Fill 1 empty square in the rectangle. Planted: 11.');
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
  const said = (p: ReturnType<typeof play>) => p.frame().message;
  function deliver(p: ReturnType<typeof play>, rows: number[], cols: number[]) {
    for (const row of rows) for (const col of cols) p.tap(`cell-${row}-${col}`);
    p.tap('check-garden');
  }
  function revisit(saved: unknown) {
    const p = play(saved);
    p.land();
    p.tap('garden');
    p.tap('new-garden');
    return p;
  }
  function firstDelivery() {
    const p = play();
    p.land();
    p.tap('garden');
    deliver(p, [1, 2], [1, 2]);
    expect(said(p)).toContain('2 rows of 2 made 4 crops. The village has a packet of lunar seeds.');
    return p;
  }

  it('adds up a separate delivery, then explains why a fully overlapping one adds nothing', () => {
    const second = revisit(firstDelivery().save());
    deliver(second, [3, 4], [1, 2, 3]);
    expect(said(second)).toContain(
      '2 rows of 3 made 6 crops for the nursery. Village seeds sent! 4 planted + 6 new = 10 to harvest.',
    );
    const third = revisit(second.save());
    deliver(third, [1, 2], [1, 2]);
    expect(said(third)).toContain(
      '2 rows of 2 made 4 crops for the nursery. Village seeds sent! All 4 squares already planted. Still 10 to harvest.',
    );
    expect(third.save().plants).toEqual(second.save().plants);
    expect(third.rewards()).toEqual({ jobs: 1, gifts: 1 });
  });

  it.each([
    { cols: [1, 2, 3], home: '2 squares already planted, 4 new plants. 8 to harvest.', ready: 8 },
    { cols: [2, 3, 4], home: '1 square already planted, 5 new plants. 9 to harvest.', ready: 9 },
  ])('counts only new plants in the home bed: $home', ({ cols, home, ready }) => {
    const p = revisit(firstDelivery().save());
    deliver(p, [2, 3], cols);
    expect(said(p)).toContain(`made 6 crops for the nursery. Village seeds sent! ${home}`);
    expect(p.save().plants.filter(Boolean)).toHaveLength(ready);
  });

  it('says 1 new plant in a nearly full mixed bed and keeps established crops', () => {
    const plants = restoreMoon({}).plants.map((_, i) =>
      i === 0 ? null : i % 2 ? 'strawberry' : 'lettuce',
    );
    const p = revisit({ visits: { garden: 2 }, plants, crop: 'radish', harvest: 5 });
    deliver(p, [1, 2], [1, 2]);
    expect(said(p)).toContain(`3 squares already planted, 1 new plant. ${plants.length} to harvest.`);
    expect(p.save().plants).toEqual(['radish', ...plants.slice(1)]);
    expect(p.save().harvest).toBe(5);
  });

  it.each([
    { plants: ['lettuce'], home: '1 planted + 4 new = 5 to harvest.' },
    { plants: [], home: '4 new plants. 4 to harvest.' },
  ])('leaves harvested crops out of a later delivery: $home', ({ plants, home }) => {
    const p = revisit({ visits: { garden: 2 }, plants, harvest: 11 });
    deliver(p, [3, 4], [1, 2]);
    expect(said(p)).toContain(`Village seeds sent! ${home}`);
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
