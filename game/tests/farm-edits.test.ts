import { describe, expect, it, vi } from 'vitest';
import { newWorldSave } from '@app/game';
import { isValidWorldSave } from '@app/persistence/db';
import { MAX_FARM_PATHS } from '@core/farmLayout';
import type { PlacedItem } from '@core/types';
import { farmEdits, nearestPath, pathJoin, pickHome } from '@ui/overlays/farmEdits';
import { planFarm, starterLayout, type Pt } from '@world/layout';

const starters = ['goat', 'chicken'];
const sign: PlacedItem = { itemId: 'farm-sign', instanceId: 's', x: -18, z: 4, rot: 0 };
const path = { from: { x: -10, z: 11 }, to: { x: 5, z: 11 } };
const starterFarm = () => planFarm(starters, {}, starterLayout());

describe('the whole-farm editor', () => {
  it('starts the two homes facing each other and retains old farms until a keeper moves them', () => {
    const fresh = newWorldSave('p');
    expect(fresh.animals.map(a => a.speciesId).sort()).toEqual(['chicken', 'goat']);
    const plan = planFarm(starters, fresh.homeSites, fresh.farmLayout);
    const goat = plan.bySpecies.get('goat')!, hen = plan.bySpecies.get('chicken')!;
    expect(hen.gate.x - goat.gate.x).toBeLessThanOrEqual(6);
    expect(Math.abs(hen.gate.z - goat.gate.z)).toBeLessThanOrEqual(2);
    const old = planFarm([...starters, 'chick', 'rabbit'], { chick: 'far', rabbit: 'green' });
    expect(old.bySpecies.get('chicken')!.center).toEqual({ x: 10, z: -12 });
    expect(pickHome(old, old.brooder.center)).toBe('chicken');
    const draft = farmEdits(old, [], vi.fn());
    expect(draft.apply({ kind: 'path', ...path })).toBeNull();
    for (const h of old.byId.values()) expect(draft.current().byId.get(h.habitatId)!.center).toEqual(h.center);
    expect(draft.current().sites).toEqual(old.sites);
    draft.undo();
    expect(draft.current()).toBe(old);
    expect(draft.current().layout).toBeUndefined();
  });

  it('lets a keeper try moves, undo and branch, without ever changing the original', () => {
    const initial = starterFarm();
    const snapshot = structuredClone(initial.layout);
    const paint = vi.fn();
    const draft = farmEdits(initial, [], paint);
    expect(draft.apply({ kind: 'pen', species: 'goat', at: { x: -4, z: -17 } })).toBeTruthy();
    expect(paint).not.toHaveBeenCalled();
    expect(draft.canUndo()).toBe(false);
    const at = { x: -15, z: 4 };
    expect(draft.apply({ kind: 'pen', species: 'goat', at })).toBeNull();
    expect(paint).toHaveBeenLastCalledWith(draft.current(), true);
    expect(draft.current().layout!.homes.goat).toEqual(at);
    expect(draft.apply({ kind: 'item', item: sign })).toBe('layout.blocked.pen');
    draft.undo();
    expect(draft.canRedo()).toBe(true);
    draft.redo();
    expect(draft.current().bySpecies.get('goat')!.center).toEqual(at);
    draft.undo();
    expect(draft.apply({ kind: 'item', item: sign })).toBeNull();
    expect(draft.canRedo()).toBe(false);
    expect(paint).toHaveBeenLastCalledWith(draft.current(), false);
    expect(initial.layout).toEqual(snapshot);
    expect(initial.items).toHaveLength(0);
  });

  it('groups an established farm in one reversible step and preserves the shed and paths', () => {
    const initial = planFarm(starters, {}, { version: 1, homes: {}, paths: [path] }, [{ ...sign, x: 20 }]);
    const paint = vi.fn();
    const draft = farmEdits(initial, [], paint);
    expect(draft.group()).toBeNull();
    expect(draft.current().layout!.homes).toEqual(starterLayout().homes);
    expect(draft.current().layout!.paths).toEqual([path]);
    expect(draft.current().items).toEqual(initial.items);
    expect(draft.group()).toBeNull();
    expect(paint).toHaveBeenCalledTimes(1);
    draft.undo();
    expect(draft.current()).toBe(initial);
    draft.redo();
    expect(draft.current().layout!.homes).toEqual(starterLayout().homes);
  });

  it('offers the two free decorations and owned items, keeps identity on move and stores without duplicates', () => {
    const draft = farmEdits(starterFarm(), ['dec-bench', 'costume-bee-suit'], vi.fn());
    expect(draft.catalogue.map(i => i.itemId).sort()).toEqual(['dec-bench', 'farm-planter', 'farm-sign']);
    const add = (item: PlacedItem) => draft.apply({ kind: 'item', item });
    expect(add({ ...sign, itemId: 'dec-windmill' })).toBeTruthy();
    expect(add(sign)).toBeNull();
    expect(add({ ...sign, instanceId: 'another', x: 21 })).toBeTruthy();
    const moved = { ...sign, rot: Math.PI / 4, z: 3 };
    expect(add(moved)).toBeNull();
    expect(draft.current().items).toEqual([moved]);
    expect(draft.apply({ kind: 'store', instanceId: 's' })).toBeNull();
    expect(draft.current().items).toHaveLength(0);
    draft.undo();
    expect(draft.current().items).toEqual([moved]);
  });

  it.each(['dec-bin', 'dec-sweeper'])('saves, moves and stores %s copies up to the number bought', itemId => {
    const owned = [itemId, itemId];
    const draft = farmEdits(starterFarm(), owned, vi.fn());
    const first = { ...sign, itemId, instanceId: 'copy-1' };
    const second = { ...first, x: 21, instanceId: 'copy-2' };
    expect(draft.apply({ kind: 'item', item: first })).toBeNull();
    expect(draft.inShed(itemId)).toBe(1);
    expect(draft.apply({ kind: 'item', item: second })).toBeNull();
    expect(draft.apply({ kind: 'item', item: { ...first, instanceId: 'copy-3', z: 9 } })).toBe('layout.blocked.item');
    const fresh = newWorldSave('p');
    const save = JSON.parse(JSON.stringify({ ...fresh, dayState: {},
      inventory: { ...fresh.inventory, owned, placedItems: draft.current().items } }));
    expect(isValidWorldSave(save)).toBe(true);
    const restored = farmEdits(planFarm(starters, {}, fresh.farmLayout, save.inventory.placedItems), save.inventory.owned, vi.fn());
    const moved = { ...second, z: 3 };
    expect(restored.apply({ kind: 'item', item: moved })).toBeNull();
    expect(restored.current().items).toEqual([first, moved]);
    expect(restored.apply({ kind: 'store', instanceId: first.instanceId })).toBeNull();
    expect(restored.inShed(itemId)).toBe(1);
    expect(restored.current().items).toEqual([moved]);
    restored.undo();
    expect(restored.inShed(itemId)).toBe(0);
  });

  it('joins existing gravel and moves or removes only the chosen drawn section', () => {
    const draft = farmEdits(starterFarm(), [], vi.fn());
    const add = (from: Pt, to: Pt) => draft.apply({ kind: 'path', from, to });
    expect(pathJoin(draft.current(), { x: .53, z: 13 })).toEqual({ x: 0, z: 13 });
    expect(add(path.from, path.to)).toBeNull();
    expect(pathJoin(draft.current(), { x: -9.5, z: 11.25 })).toEqual(path.from);
    expect(add(path.to, path.from)).toBe('layout.blocked.same');
    expect(nearestPath(draft.paths(), { x: -6, z: 11.5 }, 1)).toBe(0);
    expect(nearestPath(draft.paths(), { x: 0, z: 16 }, 1)).toBe(-1);
    expect(draft.apply({ kind: 'path', index: 0, from: path.from, to: { x: 3, z: 11 } })).toBeNull();
    expect(draft.paths()).toHaveLength(1);
    expect(draft.paths()[0]!.to.x).toBe(3);
    expect(draft.apply({ kind: 'erase', index: 0 })).toBeNull();
    expect(draft.paths()).toHaveLength(0);
    draft.undo();
    draft.undo();
    expect(draft.paths()).toEqual([path]);
  });

  it('rejects corrupt new geometry and still loads a farm from before the layout editor', () => {
    const good = { ...newWorldSave('p'), dayState: {} };
    const valid = (farmLayout: unknown) => isValidWorldSave({ ...good, farmLayout });
    expect(valid(undefined)).toBe(true);
    expect(valid(good.farmLayout)).toBe(true);
    expect(valid({ ...starterLayout(), paths: [path] })).toBe(true);
    for (const invalid of [
      null, {}, { ...starterLayout(), version: 2 }, { ...starterLayout(), homes: { chick: sign } },
      { ...starterLayout(), homes: { goat: { x: NaN, z: 0 } } },
      { ...starterLayout(), paths: [{ from: path.from, to: { x: 12, z: Infinity } }] },
      { ...starterLayout(), paths: [null] }, { ...starterLayout(), paths: Array(MAX_FARM_PATHS + 1).fill(path) },
    ]) expect(valid(invalid)).toBe(false);
  });
});
