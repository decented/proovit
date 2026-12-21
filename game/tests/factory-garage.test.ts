import { describe, expect, it } from 'vitest';
import {
  courses,
  keepBuild,
  maxSteps,
  newWorkshop,
  openBuild,
  removeBuild,
  routeHint,
  switchCourse,
  trace,
  workshopState,
  type RobotBuild,
  type Workshop,
} from '@core/session/factory';
import { freshYard } from '@core/session/factoryYard';

describe('personal robot garage', () => {
  it('saves independent copies including custom crates, programs and water progress', () => {
    const robot: Workshop = {
      ...newWorkshop(),
      paint: 2,
      tank: true,
      stripe: false,
      wheels: 4,
      capacity: 2,
      litres: 4,
      course: 5,
      layout: { target: 3, crates: [10, 8] },
      commands: ['forward', 'left'],
      programs: { 0: ['right'] },
    };
    const saved = keepBuild(robot);
    expect(keepBuild(saved)).toBe(saved);
    robot.commands.push('left');
    robot.programs![0]!.push('forward');
    robot.layout!.crates.push(1);
    const entry = workshopState(structuredClone(saved)).garage![0]!;
    expect(entry).toMatchObject({
      paint: 2,
      tank: true,
      stripe: false,
      wheels: 4,
      capacity: 2,
      litres: 4,
      course: 5,
      commands: ['forward', 'left'],
      programs: { 0: ['right'] },
      layout: { target: 3, crates: [8, 10] },
    });
  });

  it('parks unsaved work when opening a saved copy, without changing other play state', () => {
    const first = keepBuild({ ...newWorkshop(), paint: 2, commands: ['forward'] });
    const current: Workshop = {
      ...first,
      paint: 3,
      commands: ['right', 'forward'],
      yard: freshYard(),
      tested: { paint: 1, stripe: false, tank: true },
      farm: { paint: 0, stripe: true, tank: false },
      seeds: 'beans',
    };
    const opened = openBuild(current, 0);
    expect(opened).toMatchObject({
      paint: 2,
      commands: ['forward'],
      yard: current.yard,
      tested: current.tested,
      farm: current.farm,
      seeds: current.seeds,
    });
    expect(opened.garage).toHaveLength(2);
    expect(opened.garage![0]).not.toHaveProperty('yard');
    expect(opened.garage![1]).not.toHaveProperty('farm');
    opened.commands.push('left');
    const back = openBuild(workshopState(structuredClone(opened)), 1);
    expect(back).toMatchObject({ paint: 3, commands: ['right', 'forward'] });
    expect(back.garage).toHaveLength(3);
    expect(back.garage![0]!.commands).toEqual(['forward']);
    expect(back.garage![2]!.commands).toEqual(['forward', 'left']);
    expect(newWorkshop().garage).toBeUndefined();
  });

  it('removes only the requested copy, leaves the workshop intact and recovers malformed entries', () => {
    const first = keepBuild(newWorkshop());
    const second = keepBuild({ ...first, paint: 1 });
    const removed = removeBuild(second, 0);
    expect(removed.garage).toHaveLength(1);
    expect(removed.paint).toBe(1);
    expect(removeBuild(removed, 8)).toBe(removed);
    expect(openBuild(removed, -1)).toBe(removed);
    expect(
      workshopState({ ...removed, garage: [null as unknown as RobotBuild, ...removed.garage!] }),
    ).toEqual(removed);
    expect(workshopState(newWorkshop())).toEqual(newWorkshop());
  });
});

describe('optional route hints', () => {
  it.each(courses.map((_, i) => i))(
    'offers directions that reach course %i with room in the program',
    (course) => {
      let robot = switchCourse(newWorkshop(), course);
      for (let i = 0; i < maxSteps; i++) {
        const hint = routeHint(robot);
        if (hint.kind !== 'move') break;
        const next: Workshop = { ...robot, commands: [...robot.commands, hint.command] };
        expect(trace(next).blocked).toBe(0);
        robot = next;
      }
      expect(routeHint(robot)).toEqual({ kind: 'arrived' });
      expect(trace(robot).arrived).toBe(true);
      expect(robot.tested).toBeUndefined();
    },
  );

  it('uses the existing facing and identifies the first blocked command', () => {
    const start: Workshop = { ...newWorkshop(), commands: ['left'] };
    expect(routeHint(start)).toMatchObject({ kind: 'move', command: 'right' });
    expect(routeHint({ ...start, commands: ['left', 'forward', 'right'] })).toEqual({
      kind: 'blocked',
      step: 2,
    });
    expect(start.commands).toEqual(['left']);
  });

  it('advises undoing a route that cannot reach the goal in the remaining steps', () => {
    expect(routeHint({ ...newWorkshop(), commands: Array(maxSteps).fill('left') })).toEqual({
      kind: 'budget',
    });
    const custom = { ...switchCourse(newWorkshop(), 5), layout: { target: 2, crates: [8] } };
    expect(routeHint(custom)).toEqual({ kind: 'move', command: 'right' });
  });
});
