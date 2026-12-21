import { describe, it, expect } from 'vitest';
import { newDrive, act, suggested, initialPosition, location, start, looseGear } from '@core/session/drive';
import { freshYard, swapStations, collect, parts } from '@core/session/factoryYard';

describe('jobs on the workshop floor', () => {
  it('starts with one missing drive gear and repairs it only after collecting it', () => {
    const y = newDrive();
    expect(initialPosition(y)).toEqual(start);
    expect(suggested(y)).toBe('loose');
    expect(act(y, 'mill').installed).toEqual(y.installed);
    const loaded = act(y, 'loose');
    expect(loaded.cargo).toBe('cog');
    expect(suggested(loaded)).toBe('mill');
    const repaired = act(newDrive(structuredClone(loaded)), 'mill');
    expect(repaired.cargo).toBeUndefined();
    expect(repaired.installed.mill).toHaveLength(3);
    expect(looseGear(repaired)).toBe(false);
    expect(act(repaired, 'loose')).toBe(repaired);
  });
  it('carries out two seed journeys with a fresh save between every action', () => {
    let yard = newDrive();
    const sequence = [];
    for (let i = 0; i < 28 && !yard.border?.[1]; i++) {
      const target = suggested(yard);
      sequence.push(target);
      yard = newDrive(JSON.parse(JSON.stringify(act(yard, target))));
    }
    expect(sequence.slice(0, 5)).toEqual(['loose', 'mill', 'mill', 'bolt', 'train']);
    expect(yard.installed.train).toEqual(parts);
    expect(yard.installed.garden).toEqual(parts);
    expect(yard.border).toEqual({ 0: 'flowers', 1: 'blossom' });
  });
  it('retains old incomplete jobs, held objects and saved locations across layout changes', () => {
    const yard = swapStations(freshYard(), 'mill', 'train');
    const saved = { ...collect(yard, 'bolt'), position: { x: 4, z: 1 } };
    expect(newDrive(saved)).toEqual(saved);
    expect(initialPosition(saved)).toEqual(saved.position);
    expect(location(saved, 'mill').x).toBe(0);
    expect(act(saved, 'mill').installed.mill).toEqual(['bolt']);
    expect(initialPosition({ ...saved, position: { x: NaN, z: NaN } })).toEqual(location(saved, 'bolt'));
  });
});
