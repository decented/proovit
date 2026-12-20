import { describe, expect, it } from 'vitest';
import { newWorkshop, runTrip, trace, workshopState, type Workshop } from '@core/session/factory';

const robot: Workshop = {
  ...newWorkshop(),
  wheels: 4,
  commands: ['forward', 'forward', 'forward', 'right', 'forward', 'forward'],
};
describe('workshop routes', () => {
  it('stops before a crate or an edge without wrapping into another row', () => {
    expect(trace({ ...robot, commands: ['forward', 'right', 'forward', 'forward'] })).toMatchObject({
      cell: 9,
      blocked: 4,
    });
    expect(trace({ ...robot, commands: ['left', 'forward'] })).toMatchObject({ cell: 12, blocked: 2 });
    expect(trace(robot, 2)).toMatchObject({ cell: 4, arrived: false });
    expect(
      trace({
        ...robot,
        course: 1,
        commands: ['right', 'forward', 'forward', 'forward', 'left', 'forward', 'forward', 'forward'],
      }),
    ).toMatchObject({ cell: 3, arrived: true });
  });
  it('requires wheels and a complete route and keeps an independent tested copy', () => {
    expect(runTrip({ ...robot, wheels: 2 }).tested).toBeUndefined();
    expect(runTrip({ ...robot, commands: ['forward'] }).tested).toBeUndefined();
    const done = runTrip(robot);
    expect(done.tested).toEqual({ paint: 0, stripe: true, tank: false });
    expect(workshopState({ ...done, paint: 3 }).tested?.paint).toBe(0);
    expect(workshopState({ ...done, paint: 20 })).toEqual(newWorkshop());
  });
  it.each([2, 3] as const)('saves partial trips of %i litres and caps water at six', (capacity) => {
    let w: Workshop = { ...robot, tank: true, capacity };
    for (let i = 0; i < 6; i += capacity) {
      expect(w.tested).toBeUndefined();
      w = workshopState(structuredClone(runTrip(w)));
      expect(w.litres).toBe(i + capacity);
    }
    expect(w.tested?.tank).toBe(true);
    expect(runTrip(w)).toEqual(w);
  });
});
