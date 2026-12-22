import { describe, it, expect } from 'vitest';
import { strokeStatus } from '../src/worlds/valley/power/strokeStatus';

describe('strokeStatus', () => {
  const schedule: readonly boolean[] = [true, false, true, true, false, true];

  it('returns Off for unscheduled holes', () => {
    expect(strokeStatus(schedule, -1, 1)).toBe('Off');
    expect(strokeStatus(schedule, -1, 4)).toBe('Off');
    expect(strokeStatus(schedule, 2, 1)).toBe('Off');
    expect(strokeStatus(schedule, 2, 4)).toBe('Off');
  });

  it('returns Pump for all scheduled slots when no failure', () => {
    expect(strokeStatus(schedule, -1, 0)).toBe('Pump');
    expect(strokeStatus(schedule, -1, 2)).toBe('Pump');
    expect(strokeStatus(schedule, -1, 3)).toBe('Pump');
    expect(strokeStatus(schedule, -1, 5)).toBe('Pump');
  });

  it('handles failure on the first stroke', () => {
    expect(strokeStatus(schedule, 0, 0)).toBe('Stop');
    expect(strokeStatus(schedule, 0, 2)).toBe('Skip');
    expect(strokeStatus(schedule, 0, 3)).toBe('Skip');
    expect(strokeStatus(schedule, 0, 5)).toBe('Skip');
    expect(strokeStatus(schedule, 0, 1)).toBe('Off');
  });

  it('handles failure mid schedule', () => {
    expect(strokeStatus(schedule, 3, 0)).toBe('Pump');
    expect(strokeStatus(schedule, 3, 2)).toBe('Pump');
    expect(strokeStatus(schedule, 3, 3)).toBe('Stop');
    expect(strokeStatus(schedule, 3, 5)).toBe('Skip');
  });

  it('returns Off for indexes outside range or non-integer', () => {
    expect(strokeStatus(schedule, -1, -1)).toBe('Off');
    expect(strokeStatus(schedule, -1, 6)).toBe('Off');
    expect(strokeStatus(schedule, 2, 100)).toBe('Off');
    expect(strokeStatus(schedule, -1, 1.5)).toBe('Off');
    expect(strokeStatus(schedule, -1, Number.NaN)).toBe('Off');
    expect(strokeStatus([], -1, 0)).toBe('Off');
  });

  it('does not mutate the schedule', () => {
    const copy = [...schedule];
    strokeStatus(schedule, 2, 3);
    expect(schedule).toEqual(copy);
  });
});
