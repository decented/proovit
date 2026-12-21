// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { freightBench } from '../src/app/adventures/freight';
import type { BenchContext } from '../src/worlds/contract';
import { freightDraft, freightSnapshot, freightMove, freightLimit } from '../src/core/session/freight';
import {
  freshRailway,
  packFreight,
  railwayState,
  unloadGoods,
  arrive,
  depart,
  setSignal,
} from '../src/core/session/railway';

describe('packing the goods wagon', () => {
  it('keeps each legal way of making four through saving and arrival', () => {
    for (const loads of [[4], [3, 1], [2, 2], [1, 1, 1, 1]]) {
      const packed = packFreight(freshRailway(), 'parts', 4, loads);
      const restored = railwayState(JSON.parse(JSON.stringify(packed)));
      const arrived = arrive(depart(setSignal(restored, true)));
      expect(arrived.cargo?.loads).toEqual(loads);
      expect(unloadGoods(arrived).delivered.parts).toBe(loads.length);
    }
  });
  it('rejects invalid loads and handles an empty consignment', () => {
    const rail = freshRailway();
    for (const loads of [[5], [-1, 5], [1, 0, 3], [1.5, 2.5], [1, 1, 1, 1, 1]])
      expect(packFreight(rail, 'parts', 4, loads)).toBe(rail);
    expect(packFreight(rail, 'parts', 0, []).cargo).toBeUndefined();
    const legacy = packFreight(rail, 'parts', 5);
    expect(railwayState(legacy).cargo).toEqual(legacy.cargo);
    expect(railwayState({ ...legacy, cargo: { ...legacy.cargo!, loads: [4] } }).cargo).toEqual(legacy.cargo);
  });
  it('isolates tray moves and out-of-range checkpoints from saved crates', () => {
    for (const pieces of [[1, 2, 3, 4, 5], freightSnapshot([1, 2, 3, 7]), freightSnapshot([1, 2, 3, -1])])
      expect(freightDraft(pieces, 6)).toEqual([0, 0, 0, 0]);
    expect(freightLimit('equal-groups', { groups: 12, perGroup: 12 })).toBe(36);
    const full = [36, 36, 36, 36];
    expect(freightMove(full, 0, 1, 36)).toBe(full);
  });
  it('submits only what the player put in crates, allowing correction and undo', () => {
    const change = vi.fn(),
      answer = vi.fn();
    const { el } = freightBench({
      relation: 'equal-groups',
      values: { groups: 2, perGroup: 2 },
      change,
      answer,
      audio: { attachHoldToHear: vi.fn() },
    } as unknown as BenchContext);
    const click = (selector: string) => el.querySelector<HTMLButtonElement>(selector)!.click();
    expect(el.querySelector('input')).toBeNull();
    click('[data-lift="2"]');
    click('[data-bay="2"]');
    click('[data-key="freight.check"]');
    expect(answer).toHaveBeenLastCalledWith(2);
    click('[data-bay="1"]');
    click('[data-remove="2"]');
    click('[data-key="freight.undo"]');
    expect(freightDraft(change.mock.calls.at(-1)![0], 6)).toEqual([0, 2, 2, 0]);
    click('[data-key="freight.check"]');
    expect(answer).toHaveBeenLastCalledWith(4);
  });
});
