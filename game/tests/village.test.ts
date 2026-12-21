import { describe, expect, it } from 'vitest';
import { arrange, villageState, supplies, villageView } from '@core/session/village';
import { freshRailway, loadGoods, depart, setSignal, arrive, unloadGoods } from '@core/session/railway';
import { newWorkshop } from '@core/session/factory';
import { freshYard } from '@core/session/factoryYard';
import { newWorldSave } from '@app/game';

describe('the village', () => {
  it('lets a new keeper build and put back displays without another game', () => {
    const fresh = villageState();
    const own = arrange(fresh, 'produce', 2);
    const inputs = supplies(null, newWorkshop(), freshRailway().delivered);
    expect(villageView(own, inputs)).toEqual({ seeds: 0, parts: 0, produce: 2 });
    expect(arrange(own, 'produce', 4)).toBe(own);
    expect(villageView(arrange(own, 'produce', 0), inputs)).toEqual(fresh.displays);
    expect(villageState({ ...own, displays: { ...own.displays, parts: -1 } })).toEqual(own);
  });
  it('combines gifts, garden and workshop contributions without mutating any donor', () => {
    const farm = newWorldSave('one');
    const yard = freshYard();
    const robot = { ...newWorkshop(), tested: { paint: 2, stripe: true, tank: false }, yard };
    const before = structuredClone({ farm, robot });
    const gifts = ['flowers', 'tankKit'] as const;
    const own = arrange(villageState(), 'seeds', 1);
    const input = supplies(farm, robot, freshRailway().delivered, gifts);
    expect(input.shared).toEqual({ seeds: 1, parts: 1, produce: 0 });
    expect(villageView(own, input)).toMatchObject({ seeds: 2, parts: 2 });
    expect({ farm, robot }).toEqual(before);
  });
  it('counts a delivered wagon once, never an unfinished journey, and keeps surplus available', () => {
    const train = depart(setSignal(loadGoods(freshRailway(), 'parts', 4), true));
    const keeper = villageState();
    const shown = (r: typeof train) => villageView(keeper, supplies(null, newWorkshop(), r.delivered));
    expect(shown(train).parts).toBe(0);
    const delivered = unloadGoods(arrive(train));
    expect(shown(delivered).parts).toBe(3);
    expect(unloadGoods(delivered).delivered.parts).toBe(4);
  });
});
