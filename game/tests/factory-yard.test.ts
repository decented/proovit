import { describe, expect, it } from 'vitest';
import {
  plant,
  produce,
  collect,
  fit,
  freshYard,
  machines,
  parts,
  toggleMachine,
  yardState,
  yardStations,swapStations,stations,
} from '@core/session/factoryYard';
import { newWorkshop, workshopState } from '@core/session/factory';

describe('factory yard', () => {
  it('keeps old robots and commands when opening the yard for the first time', () => {
    const robot = workshopState({ ...newWorkshop(), paint: 2, wheels: 4, commands: ['forward'] });
    expect(robot.paint).toEqual(2);
    expect(yardState(robot.yard)).toEqual(freshYard());
    expect(
      yardState({ ...freshYard(), installed: { ...freshYard().installed, train: ['cog', 'cog'] } }),
    ).toEqual(freshYard());
  });
  it('only fits a matching delivery once and keeps a spare for another machine', () => {
    const ready = collect(freshYard(), 'lamp');
    expect(fit(ready, 'garden')).toBe(ready);
    const garden = fit({ ...ready, at: 'garden' }, 'garden');
    expect(garden.cargo).toBeUndefined();
    expect(toggleMachine(garden, 'garden')).toBe(garden);
    const copy = fit({ ...collect(garden, 'lamp'), at: 'garden' }, 'garden');
    expect(copy.cargo).toBe('lamp');
    expect(fit({ ...copy, at: 'mill' }, 'mill').installed).toEqual({
      garden: ['lamp'],
      mill: ['lamp'],
      train: [],
    });
  });
  it('restores every machine in any order without changing a sibling’s yard', () => {
    const sibling = freshYard();
    let yard = sibling;
    for (const machine of machines) {
      for (const part of [...parts].reverse()) {
        const loaded = yardState(structuredClone(collect(yard, part)));
        yard = fit({ ...loaded, at: machine }, machine);
      }
      yard = toggleMachine(yard, machine);
    }
    expect(yardState(structuredClone(yard)).paused).toEqual(machines);
    expect(sibling).toEqual(freshYard());
  });
});

it('keeps orders across visits and only plants after the delivery reaches the garden', () => {
  let yard = freshYard();
  expect(produce(yard)).toBe(yard);
  for (const at of machines) for (const p of parts) yard = fit({ ...collect(yard, p), at }, at);
  expect(produce(yard)).toBe(yard);
  const packed = produce({ ...yard, at: 'mill' });
  expect(packed.order).toBe('packed');
  expect(plant(packed, 0, 'pine')).toBe(packed);
  const delivered = produce({ ...yardState(structuredClone(packed)), at: 'train' });
  expect(delivered.order).toBe('delivered');
  const grown = produce({ ...delivered, at: 'garden' });
  expect(plant(grown, 6, 'pine')).toBe(grown);
  expect(plant(grown, 0, 'pine')).toMatchObject({ border: { 0: 'pine' }, order: undefined });
});

it('changes both rows without moving machine state, orders or cargo between stations',()=>{
  const start=collect(freshYard(),'lamp');
  const yard=swapStations(swapStations(start,'mill','garden'),'bolt','cog');
  expect(yardStations(yard)).toEqual(['garden','train','mill','cog','bolt','lamp']);
  expect(yardStations(start)).toEqual(stations);
  expect(swapStations(yard,'mill','lamp')).toBe(yard);
  expect(yardState(structuredClone(yard)).cargo).toBe('lamp');
  expect(yardState({...yard,layout:['lamp','train','mill','cog','bolt','garden']})).toEqual(start);
  expect(yardState({...yard,layout:['mill','mill','garden','bolt','cog','lamp']})).toEqual(start);
});
