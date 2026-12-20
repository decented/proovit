/** @vitest-environment jsdom */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { iconSvg as minigameIcon } from '@ui/minigames/shared/icons';
import { iconSvg as accessibleIcon } from '@app/accessibility/icons';
import { svgIcon } from '@ui/overlays/dom';
import { createGarden } from '@app/garden';
import { lunchArt, rollArt } from '@app/garden/lunchArt';
import { beanPath } from '@app/garden/art';
import { gardenTask } from '@app/garden/task';
import { catalogue, t } from '@content/strings';
import { currencies } from '@content/currencies';
import { fixedClock } from '@core/clock';
import { newGarden, compareBeds, forecast, deliverPair, pairedShares, cropStory, toggleChange, harvest, chooseBaskets, marketOrder, deliver, reserveFlower, reserveSeed, surplus, validGarden, crops, destinations, startPacking, checkOrder, plant, type Garden } from '@core/session/garden';
import type { FarmProjectDeps } from '@app/farmProject';
import { gardenModel } from '@world/garden';
import { changeLunch, guestCounts, lunchIngredients } from '@core/session/lunch';
import type { ActivityResult, ValidatedTaskInstance } from '@core/types';
import { observedOutcome, observedQuestion } from '@app/shell/parent/weeklyNote';
import { assembleEvidence } from '@core/evidence/assemble';

const clock = fixedClock(1_800_000_000_000);
const deps: FarmProjectDeps = {
  currencies: Object.fromEntries(currencies.map((c) => [c.code, c])),
  world: { animals: [], supplies: {}, unlockedSpecies: [], currencyCode: 'GBP', locationId: null },
  resolveString: (key) => catalogue[key]?.text ?? key,
  generatorBuild: 'test',
  makeIntent: (atomId) => ({
    atomId, cueItemId: atomId + '#story', familyId: 'fam.' + atomId, promptForm: 'story',
    targetRepresentation: 'pictorial', stage: 'M1', purpose: 'choreRequired', schedulerReason: 'garden',
    selectionReasonCodes: ['choreRequired'], predictedRecall: null, previousIntervalSeconds: null,
    contextNovelty: 'practised', isBridgeItem: false, isDelayedCheck: false,
  }),
};

const sample = (): Garden => ({ ...newGarden(), bed: ['flowers', 'beans', 'flowers', 'lettuce', 'lettuce', null] });

describe('one harvest', () => {
  it('balances every possible bed, including empty patches and monocrops', () => {
    const choices = [...crops, null];
    const orders = new Set<number>();
    for (let code = 0; code < 4096; code++) {
      const bed = Array.from({ length: 6 }, (_, i) => choices[(code >> (2 * i)) & 3]!);
      const { baskets, flights, stock, left } = harvest(bed);
      if (baskets === 0) {
        expect(crops.every(c => bed.includes(c))).toBe(false);
        continue;
      }
      if (!flights.length) continue;
      orders.add(baskets);
      expect(stock).toEqual({ beans: left.beans + baskets * 4, lettuce: left.lettuce + baskets, flowers: left.flowers + baskets * 2 });
      expect(crops.every(c => left[c] >= 0)).toBe(true);
      expect(crops.some(c => left[c] > 0)).toBe(true);
    }
    expect([...orders].sort()).toEqual([2, 3, 4]);
  });
  it('counts only shared edges and can replace a crop without disturbing other patches', () => {
    expect(harvest([null,null,'beans','flowers',null,null]).flights).toEqual([]);
    const g = sample();
    expect(harvest(g.bed)).toMatchObject({ baskets: 3, stock: { beans: 12, flowers: 8, lettuce: 4 } });
    const other = plant(g, 2, 'beans');
    expect(harvest(other.bed).baskets).toBe(2);
    expect(plant(other, 2, 'beans').bed[2]).toBeNull();
    expect(plant(other, -1, 'flowers')).toBe(other);
    expect(g.bed[2]).toBe('flowers');
  });
  it('binds each order to the right shared fact, wording and total', () => {
    for (const n of [2,3,4]) {
      const task = gardenTask(n, deps)!;
      expect(task?.canonicalAnswer).toBe(n * 4);
      expect(task.intent.atomId).toBe('mult.fact.' + n + 'x4');
      expect(t(task.promptTextKey, task.promptSlots)).toContain(n + ' baskets with 4 beans');
    }
    expect(gardenTask(5, deps)).toBeNull();
  });
  it('keeps one delivery per destination without spending the same surplus twice', () => {
    const packed = startPacking({ ...sample(), stage: 'harvest' });
    expect(deliver(packed, 'neighbour')).toBe(packed);
    for (const input of ['-1', '2.5', 'a', '']) {
      const invalid = { ...packed, draft: { ...packed.draft!, input } };
      expect(checkOrder(invalid, 1)).toBe(invalid);
    }
    const share = checkOrder({ ...packed, draft: { ...packed.draft!, input: '12' } }, 1);
    for (const d of destinations) {
      const sent = deliver(share, d);
      expect(newGarden(sent).deliveries[d]).toEqual({ beans: 0, lettuce: 1, flowers: 2 });
      expect(deliver(sent, 'pantry')).toBe(sent);
    }
  });
  it('keeps the farm model inside the project footprint across growth stages', () => {
    for (const g of [sample(), { ...sample(), stage: 'harvest' as const }]) {
      const model = gardenModel(g);
      model.geometry.computeBoundingBox();
      const bounds = model.geometry.boundingBox!;
      expect(bounds.min.y).toBeCloseTo(0);
      expect(bounds.max.y).toBeGreaterThan(1);
      expect(Math.hypot(bounds.max.x, bounds.max.z)).toBeLessThan(1.52);
      expect(model.geometry.getAttribute('color').count).toBe(model.geometry.getAttribute('position').count);
      model.geometry.dispose();
    }
  });
});
type Outcome = (task: ValidatedTaskInstance, result: ActivityResult, next: Garden) => Promise<void>;
let view: ReturnType<typeof createGarden> | undefined;
function mount(garden?: Garden, onOutcome = vi.fn<Outcome>().mockResolvedValue(undefined), seed?: 'beans'|'flowers') {
  const onSave = vi.fn(async (_next: Garden) => undefined);
  const audio = { speak: vi.fn(async () => undefined), speakText: vi.fn(async () => undefined),
    attachHoldToHear: vi.fn(), cancel: vi.fn() };
  const onBack = vi.fn();
  view = createGarden({ ...deps, garden, seed, clock, audio, reducedMotion: true, onSave, onOutcome, onBack });
  document.body.append(view.el);
  return { onOutcome, onSave, onBack, audio };
}
afterEach(() => { view?.destroy(); });
const button = (name: string) => [...document.querySelectorAll('button')].find(b =>
  (b.getAttribute('aria-label') ?? b.textContent?.trim()) === name)!;
const type = (text: string) => {
  const input = document.querySelector('input')!;
  input.value = text;
  input.dispatchEvent(new Event('input'));
  return input;
};
function evidence([instance, result]: Parameters<Outcome>) {
  return assembleEvidence({
    instance, result, intent: instance.intent, diagnosis: null, stateBefore: [], stateAfter: [],
    adaptation: { presentationModesOffered: ['text'], presentationModesUsed: ['text'], inputMode: 'keyboard',
      adaptationReasonsActive: [], accessDiscountApplied: 0, childRelativeLatencyZ: null },
    session: { profileId: 'p', sessionId: 's', seq: 1, gameDay: 1, dayPhase: 'morning', appVersion: '1', contentVersion: '1' },
    clock, scaffoldLevel: 'A', scaffolds: null, scored: true,
  });
}


describe('walking to the lunch table', () => {
  const served = () => changeLunch(changeLunch(changeLunch(changeLunch(changeLunch(changeLunch(
    deliver({ ...sample(), stage: 'share' }, 'pantry'), 'open'), { guests: 2 }), { plate: 0 }), { plate: 0 }), { plate: 1 }), { plate: 1 });
  function mountServed(options: { table?: boolean } = {}) {
    const onSave = vi.fn(async (_next: Garden) => undefined);
    const audio = { speak: vi.fn(async () => undefined), speakText: vi.fn(async () => undefined),
      attachHoldToHear: vi.fn(), cancel: vi.fn() };
    const onBack = vi.fn();
    const walkToTable = vi.fn();
    const garden = changeLunch(served(), 'serve');
    view = createGarden({ ...deps, garden: { ...garden, lunch: { ...garden.lunch!, open: true } }, clock, audio,
      reducedMotion: true, onSave, onOutcome: vi.fn(), onBack, walkToTable, hasTable: () => options.table ?? true });
    document.body.append(view.el);
    return { onSave, onBack, walkToTable };
  }
  it('offers the walk only when the table stands on the grass', () => {
    mountServed({ table: false });
    expect(button('Walk to our table')).toBeUndefined();
    view!.destroy();
    mountServed();
    expect(button('Walk to our table')).toBeDefined();
  });
  it('offers the walk after serving, once the saved meal has put the table on the grass', async () => {
    const onSave = vi.fn(async (_next: Garden) => undefined);
    const audio = { speak: vi.fn(async () => undefined), speakText: vi.fn(async () => undefined),
      attachHoldToHear: vi.fn(), cancel: vi.fn() };
    let table = false;
    let finish!: () => void;
    onSave.mockImplementationOnce(() => new Promise<undefined>(resolve => { finish = () => { table = true; resolve(undefined); }; }));
    const unserved = changeLunch(changeLunch(changeLunch(changeLunch(changeLunch(changeLunch(
      deliver({ ...sample(), stage: 'share' }, 'pantry'), 'open'), { guests: 2 }), { plate: 0 }), { plate: 0 }), { plate: 1 }), { plate: 1 });
    view = createGarden({ ...deps, garden: unserved, clock, audio, reducedMotion: true, onSave, onOutcome: vi.fn(),
      onBack: vi.fn(), walkToTable: vi.fn(), hasTable: () => table });
    document.body.append(view.el);
    button('Serve lunch').click();
    expect(document.body.textContent).toContain('In the jug');
    expect(button('Walk to our table')).toBeUndefined();
    await vi.waitFor(() => expect(onSave).toHaveBeenCalled());
    finish();
    await vi.waitFor(() => expect(button('Walk to our table')).toBeDefined());
    expect(document.querySelectorAll('.garden-walk-table')).toHaveLength(1);
  });
  it('does not offer the walk when the serving save failed', async () => {
    const onSave = vi.fn(async (_next: Garden) => undefined);
    const audio = { speak: vi.fn(async () => undefined), speakText: vi.fn(async () => undefined),
      attachHoldToHear: vi.fn(), cancel: vi.fn() };
    onSave.mockRejectedValueOnce(new Error('write failed'));
    const unserved = changeLunch(changeLunch(changeLunch(changeLunch(changeLunch(changeLunch(
      deliver({ ...sample(), stage: 'share' }, 'pantry'), 'open'), { guests: 2 }), { plate: 0 }), { plate: 0 }), { plate: 1 }), { plate: 1 });
    view = createGarden({ ...deps, garden: unserved, clock, audio, reducedMotion: true, onSave, onOutcome: vi.fn(),
      onBack: vi.fn(), walkToTable: vi.fn(), hasTable: () => true });
    document.body.append(view.el);
    button('Serve lunch').click();
    await vi.waitFor(() => expect(document.querySelector('.garden-warning')!.hasAttribute('hidden')).toBe(false));
    expect(button('Walk to our table')).toBeUndefined();
  });
  it('offers the walk only once the pending save has finished, then walks without reopening a menu', async () => {
    const { onSave, onBack, walkToTable } = mountServed();
    let finish!: () => void;
    onSave.mockImplementationOnce(() => new Promise<undefined>(resolve => { finish = () => resolve(undefined); }));
    button('Back to deliveries').click();
    button('See our lunch').click();
    expect(button('Walk to our table')).toBeUndefined();
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'));
    finish();
    await vi.waitFor(() => expect(button('Walk to our table')).toBeDefined());
    button('Walk to our table').click();
    await vi.waitFor(() => expect(walkToTable).toHaveBeenCalledOnce());
    expect(onBack).not.toHaveBeenCalled();
  });
  it('stays, with its retry, when the save failed', async () => {
    const { onSave, onBack, walkToTable } = mountServed();
    button('Back to deliveries').click();
    await vi.waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    onSave.mockRejectedValueOnce(new Error('write failed'));
    button('See our lunch').click();
    await vi.waitFor(() => expect(document.querySelector('.garden-warning')!.hasAttribute('hidden')).toBe(false));
    expect(button('Walk to our table')).toBeUndefined();
    expect(walkToTable).not.toHaveBeenCalled();
    button('Save garden').click();
    await vi.waitFor(() => expect(document.querySelector('.garden-warning')!.hasAttribute('hidden')).toBe(true));
    await vi.waitFor(() => expect(button('Walk to our table')).toBeDefined());
    button('Walk to our table').click();
    await vi.waitFor(() => expect(walkToTable).toHaveBeenCalledOnce());
    expect(onBack).not.toHaveBeenCalled();
  });
});

describe('market stall', () => {
  it('preserves help and the first response on return, including a failed save and retry', async () => {
    const { onSave } = mount(startPacking({ ...sample(), stage: 'harvest' }));
    type('3');
    button('Send baskets').click();
    button('Send baskets').click();
    await vi.waitFor(() => expect(onSave).toHaveBeenCalledTimes(3));
    const draft = structuredClone(onSave.mock.calls.at(-1)![0]);
    view!.destroy();
    const { onOutcome } = mount(draft);
    expect(document.body.textContent).toContain(t('garden.hint'));
    onOutcome.mockRejectedValueOnce(new Error('write failed'));
    type('12');
    button('Send baskets').click();
    await vi.waitFor(() => expect(document.querySelector('.garden-warning')!.hasAttribute('hidden')).toBe(false));
    button('Save garden').click();
    await vi.waitFor(() => expect(button('Take to the picnic')).toBeDefined());
    expect(onOutcome.mock.calls[1]).toEqual(onOutcome.mock.calls[0]);
    const [, result, next] = onOutcome.mock.calls[1]!;
    expect(result).toMatchObject({ firstResponse: 3, finalResponse: 12, assistLevel: 3, independentlyCorrect: false, latency: { interrupted: true } });
    expect(next.stage).toBe('share');
  });
  for (const handsOn of [true, false]) it('records ' + (handsOn ? 'baskets' : 'a total') + ' in the family example', async () => {
    const { onOutcome } = mount(startPacking({ ...sample(), stage: 'harvest' }));
    if (handsOn) document.querySelectorAll<HTMLButtonElement>('.garden-basket').forEach(b => b.click());
    else type('12');
    button('Send baskets').click();
    button('Send baskets').click();
    await vi.waitFor(() => expect(onOutcome).toHaveBeenCalledOnce());
    const record = evidence(onOutcome.mock.calls[0]!);
    expect(observedOutcome(record, 12)).toBe(handsOn ? 'pieces' : 'direct');
    expect(observedQuestion(record)?.text).toContain('3 baskets with 4 beans');
  });
});

it('rejects contradictory orders, protects the original review gap and keeps saved layouts independent', () => {
  const first = sample();
  const second = newGarden();
  const packing = startPacking({ ...first, stage: 'harvest' }, 70);
  expect(second.bed).toEqual(Array(6).fill(null));
  expect(validGarden(first)).toBe(true);
  expect(validGarden(packing)).toBe(true);
  expect(validGarden({ ...packing, bed: second.bed })).toBe(false);
  expect(validGarden({ ...packing, draft: { ...packing.draft, filled: [0, 0], usedBaskets: true, input: '8' } })).toBe(false);
  expect(validGarden({ ...packing, stage: 'share' })).toBe(false);
  const resumed = { ...deps, makeIntent: (id: string) => ({ ...deps.makeIntent(id), previousIntervalSeconds: 5000 }) };
  expect(gardenTask(3, resumed, packing.draft!.reviewGap)?.intent.previousIntervalSeconds).toBe(70);
});

it('reserves a seed exactly once, allows a change of mind and shows both plantings', () => {
  const share: Garden = { ...newGarden(), stage: 'share', bed: ['flowers','beans','lettuce',null,null,null] };
  expect(surplus(share).beans).toBe(2);
  const saved = reserveSeed(share);
  expect(surplus(saved).beans).toBe(1);
  expect(surplus(reserveSeed(saved))).toEqual(surplus(share));
  const sent = deliver(saved, 'neighbour');
  expect(validGarden(sent)).toBe(true);
  expect(sent.deliveries.neighbour?.beans).toBe(1);
  expect(validGarden({ ...sent, savedSeed: false })).toBe(false);
  expect(reserveSeed(sent)).toBe(sent);
  const next = newGarden(structuredClone(sent));
  expect(validGarden(next)).toBe(true);
  expect(next.bed).toEqual([null, 'beans', null, null, null, null]);
  expect(next.neighbourGrowing).toBe(true);
  expect(newGarden(next).bed.every(c => !c)).toBe(true);
  const noBeans: Garden = { ...sample(), stage: 'share' };
  expect(reserveSeed(noBeans)).toBe(noBeans);
  expect(validGarden({ ...noBeans, savedSeed: true })).toBe(false);
});

describe('bouquet orders', () => {
  it.each([2,3,4,5,6,7,8,9])('asks for %i pairs using a grouping fact', groups => {
    const task = gardenTask(groups, deps, null, true);
    expect(task?.intent.atomId).toBe('div.fact.' + groups * 2 + 'by2');
    expect(task?.canonicalAnswer).toBe(groups);
    expect(task?.unknownSlot).toBe('bunches');
  });

  it('accounts for every flower and vegetable across a retry and replanting', () => {
    const g = startPacking({ ...sample(), stage: 'harvest' }, null, true);
    const draft = { ...g.draft!, input: '1', filled: [2], usedBaskets: true };
    const retry = checkOrder({ ...g, draft }, 10);
    expect(validGarden(retry)).toBe(true);
    expect(validGarden({ ...retry, bouquets: false })).toBe(false);
    const ready = checkOrder({ ...retry, draft: { ...retry.draft!, input: '4', filled: [] } }, 20);
    const done = deliver(reserveSeed(ready), 'picnic');
    expect(done.deliveries.picnic).toEqual({ beans: 11, lettuce: 4, flowers: 0 });
    expect(validGarden(done)).toBe(true);
    expect(validGarden({ ...done, bouquets: false })).toBe(false);
    expect(newGarden(done).bouquets).toBeUndefined();
    expect(validGarden({ ...newGarden(done), bouquets: true })).toBe(false);
  });
});

describe('seed saving across two gardens', () => {
  it('starts companions side by side while keeping the gift separate', () => {
    const g: Garden = { ...sample(), stage: 'share', bed: ['beans', 'flowers', 'beans', 'lettuce', null, 'flowers'] };
    const saved = reserveFlower(reserveSeed(g));
    expect(reserveFlower(saved)).toMatchObject({ savedFlower: false, savedSeed: true });
    expect(surplus(saved)).toEqual({ beans: 13, lettuce: 0, flowers: 3 });
    const done = deliver(saved, 'neighbour');
    const next = newGarden(done);
    for (const state of [saved, done, next]) expect(validGarden(state)).toBe(true);
    expect(next.bed).toEqual(['flowers', 'beans', null, null, null, null]);
    expect(next.neighbourFlowers && next.neighbourGrowing).toBe(true);
    expect(next.deliveries.neighbour).toEqual(surplus(saved));
    expect(validGarden({ ...next, savedFlower: true })).toBe(false);
    expect(validGarden({ ...next, deliveries: {} })).toBe(false);
    expect(validGarden({ ...done, neighbourFlowers: true })).toBe(false);
  });

  it('never reserves a flower that was tied into a bouquet', () => {
    const g: Garden = { ...sample(), stage: 'share', bouquets: true };
    expect(reserveFlower(g)).toBe(g);
    expect(validGarden({ ...g, savedFlower: true })).toBe(false);
    const next = newGarden(deliver(g, 'neighbour'));
    expect(next.neighbourFlowers).toBe(false);
    expect(next.neighbourGrowing).toBe(true);
  });
});

it('balances both kinds of order, saved seeds and gifts on every playable bed', () => {
  const choices = [...crops, null];
  for (let code = 0; code < 4096; code++) {
    const bed = Array.from({ length: 6 }, (_, i) => choices[(code >> (2 * i)) & 3]!);
    for (const cut of [false, true]) {
      const border = cut ? { source: 'leaves' as const, caught: true, litres: [1, 2, 3] as [number, number, number], cut } : undefined;
      const { stock, baskets, flights } = harvest(bed, border);
      if (!baskets || !flights.length) continue;
      // Zero represents the flower stall. Compare it with every available basket order.
      for (const n of [0, 2, 3, 4]) {
        if (n > baskets) continue;
        const bouquets = n === 0;
        const g = reserveFlower(reserveSeed({ ...newGarden(), bed, stage: 'share', border,
          bouquets, requestedBaskets: bouquets ? undefined : n }));
        const pair = pairedShares(g);
        if (pair) {
          for (const oddTo of ['pantry', 'neighbour'] as const) {
            if (!pair.hasOdd && oddTo === 'neighbour') continue;
            const divided = deliverPair({ ...g, oddTo });
            const { pantry, neighbour } = divided.deliveries;
            const available = surplus(g);
            if (!validGarden(divided) || !pantry || !neighbour || !crops.every(c =>
              pantry[c] + neighbour[c] === available[c] && Math.abs(pantry[c] - neighbour[c]) <= 1)) {
              throw new Error('Split mismatch on bed ' + code);
            }
          }
        }
        const done = deliver(g, 'neighbour');
        const gift = done.deliveries.neighbour!;
        for (const crop of crops) {
          const story = cropStory(done, crop);
          const grown = story.sources.reduce((sum, s) => sum + s.amount, story.border);
          if (grown !== stock[crop] || story.remaining !== gift[crop] ||
              story.packed + story.saved + story.remaining !== grown) {
            throw new Error('Crop story mismatch for ' + crop + ' on bed ' + code);
          }
        }
        expect([validGarden(g), validGarden(done), validGarden(newGarden(done))]).toEqual([true, true, true]);
        expect({
          beans: gift.beans + Number(!!g.savedSeed) + n * 4,
          flowers: gift.flowers + Number(!!g.savedFlower) + (bouquets ? stock.flowers : n * 2),
          lettuce: gift.lettuce + n,
        }).toEqual(stock);
      }
    }
  }
});

describe('choosing how much to keep', () => {
  const g: Garden = { ...sample(), stage: 'harvest' };
  it('keeps the chosen order across packing, sharing and delivery', () => {
    expect(marketOrder(g).groups).toBe(3);
    const chosen = chooseBaskets(g, 2);
    const pack = startPacking(chosen);
    expect(chooseBaskets(pack, 3)).toBe(pack);
    const share = checkOrder({ ...pack, draft: { ...pack.draft!, input: '8' } }, 1);
    const done = deliver(share, 'pantry');
    for (const state of [chosen, pack, share, done]) {
      expect(validGarden(state)).toBe(true);
      expect(marketOrder(state)).toEqual({ groups: 2, answer: 8, left: { beans: 4, flowers: 4, lettuce: 2 } });
    }
    expect(newGarden(done).requestedBaskets).toBeUndefined();
    expect(validGarden({ ...done, requestedBaskets: 3 })).toBe(false);
    expect(startPacking(chosen, null, true).requestedBaskets).toBeUndefined();
  });

  it('rejects unavailable quantities and stale choices', () => {
    for (const n of [0, 1, 2.5, 4, NaN]) {
      expect(chooseBaskets(g, n)).toBe(g);
      expect(validGarden({ ...g, requestedBaskets: n })).toBe(false);
    }
    expect(validGarden({ ...startPacking(g, null, true), requestedBaskets: 2 })).toBe(false);
    expect(validGarden({ ...g, stage: 'plant', requestedBaskets: 2 })).toBe(false);
  });
});

describe('pretend change', () => {
  const done = deliver({ ...sample(), stage: 'share' }, 'pantry');
  it('restores only distinct real tray positions and forgets them next time', () => {
    const open = { ...done, changeCoins: [] };
    const two = toggleChange(toggleChange(open, 0), 4);
    expect(validGarden(two)).toBe(true);
    expect(toggleChange(two, 4).changeCoins).toEqual([0]);
    expect(toggleChange(two, 5)).toBe(two);
    expect(newGarden(two).changeCoins).toBeUndefined();
    for (const changeCoins of [[1,1], [-1], [5], [0.5], ['2'], null]) {
      expect(validGarden({ ...done, changeCoins })).toBe(false);
    }
    expect(validGarden({ ...sample(), changeCoins: [] })).toBe(false);
    const flowers = deliver({ ...sample(), stage: 'share', bouquets: true }, 'picnic');
    expect(validGarden({ ...flowers, changeCoins: [] })).toBe(false);
  });
});

it.each([2, 3, 4])('counts change up to £5 on a £%i order', price => {
  const sale = deliver({ ...newGarden(), stage: 'share', requestedBaskets: price,
    bed: ['beans', 'flowers', 'beans', 'lettuce', 'lettuce', 'flowers'] }, 'picnic');
  const { onOutcome } = mount(sale);
  button('Practise change').click();
  const coins = document.querySelectorAll<HTMLButtonElement>('.garden-till button');
  expect(coins).toHaveLength(5);
  for (let i = 0; i < 5 - price; i++) {
    expect(coins[i]!.getAttribute('aria-label')).toContain('£1');
    coins[i]!.click();
  }
  expect(document.body.textContent).toContain('Give the customer £' + (5 - price) + ' back');
  expect(onOutcome).not.toHaveBeenCalled();
});

it('can explain where a bouquet came from, including the border', () => {
  const g = deliver(reserveSeed({ ...sample(), stage: 'share', bouquets: true,
    border: { source: 'leaves', caught: true, litres: [1,2,3], cut: true } }), 'picnic');
  expect(cropStory(g, 'flowers')).toEqual({
    sources: [{ patch: 1, amount: 4 }, { patch: 3, amount: 4 }],
    total: 10, extra: 0, border: 2, packed: 10, saved: 0, remaining: 0,
  });
  expect(cropStory(g, 'beans')).toMatchObject({ extra: 4, remaining: 11, total: 12, saved: 1, packed: 0 });
});

it('saves the two-home preview and rejects inconsistent receipts', () => {
  const preview: Garden = { ...sample(), stage: 'share', oddTo: 'pantry' };
  expect(validGarden(preview)).toBe(true);
  expect(deliver(preview, 'picnic')).toBe(preview);
  const done = deliverPair(preview);
  expect(validGarden(done)).toBe(true);
  expect(deliverPair(done)).toBe(done);
  expect(done.deliveries.neighbour).toEqual({ beans: 0, lettuce: 0, flowers: 1 });
  expect(done.deliveries.pantry).toEqual({ beans: 0, lettuce: 1, flowers: 1 });
  expect(validGarden({ ...done, oddTo: 'neighbour' })).toBe(false);
  expect(validGarden({ ...done, destination: 'picnic' })).toBe(false);
  expect(validGarden({ ...done, deliveries: { neighbour: done.deliveries.neighbour } })).toBe(false);
  expect(validGarden({ ...newGarden(), oddTo: 'pantry' })).toBe(false);
  expect(reserveFlower(preview)).toBe(preview);
  const small = reserveFlower({ ...preview, oddTo: undefined });
  expect(pairedShares(small)).toBeNull();
  expect(validGarden({ ...small, oddTo: 'pantry' })).toBe(false);
});

it('compares plans without turning the second bed into an extra harvest', () => {
  const first = sample();
  const second = plant(compareBeds(first, 'remember'), 2, 'beans');
  expect(validGarden(second)).toBe(true);
  expect(forecast(second.bed)).toMatchObject({ baskets: 2, visits: 1, beans: 18 });
  const swapped = compareBeds(second, 'swap');
  expect(swapped.bed).toEqual(first.bed);
  expect(swapped.comparison).toEqual(second.bed);
  expect(compareBeds(swapped, 'forget').comparison).toBeUndefined();
  expect(validGarden({ ...second, comparison: [null] })).toBe(false);
  expect(validGarden({ ...second, stage: 'bloom' })).toBe(false);
  const border = { source: 'leaves' as const, caught: true, litres: [1,2,3] as [number, number, number], cut: true };
  expect(forecast(second.bed, border).baskets).toBe(3);
  expect(forecast(['beans', null, 'flowers', 'lettuce', null, null], border).baskets).toBe(0);
});

it('renders the same pair of arrows in all three swap controls', () => {
  const doc = new DOMParser();
  for (const svg of [minigameIcon('swap'), accessibleIcon('swap'), svgIcon('swap').outerHTML]) {
    const path = doc.parseFromString(svg, 'text/html').querySelector('svg path');
    expect(path?.getAttribute('d')).toBe('M3 7h17l-4-4m4 4-4 4M21 17H4l4-4m-4 4 4 4');
  }
});

describe('village lunch', () => {
  it('matches the printed basket and answer strip to the family order with both sets of seeds saved', () => {
    const source = readFileSync('../site/home-education/village-lunch/index.html', 'utf8');
    const paper = new DOMParser().parseFromString(source, 'text/html');
    const order: Garden = { ...sample(), bed: ['flowers', 'beans', 'flowers', 'lettuce', 'lettuce', 'beans'],
      stage: 'share', requestedBaskets: 2 };
    const split = deliverPair({ ...reserveFlower(reserveSeed(order)), oddTo: 'neighbour' });
    const table = changeLunch(split, 'open');
    const { delivered, seed } = lunchIngredients(table)!;
    const numbers = (el: Element) => el.textContent.match(/\d+/g)?.map(Number);
    expect(numbers(paper.querySelector('.basket')!)).toEqual(crops.map(c => delivered[c] - seed[c]));
    const answers = [...paper.querySelectorAll('aside p:not(.fold)')].map(numbers);
    expect(answers).toEqual(guestCounts.map(guests => {
      const { used, village, later } = lunchIngredients(changeLunch(table, { guests }))!;
      return [guests, ...crops.map(c => used[c] + village[c]),
        ...crops.map(c => village[c]).filter(Boolean), ...crops.map(c => later[c]).filter(Boolean)];
    }));
  });

  it('shows the actual number of beans, plates and flowers at every table size', () => {
    const beans = (art: SVGSVGElement) => art.querySelectorAll(`path[d="${beanPath}"]:not([stroke-dasharray])`);
    for (const n of [0, 1, 2]) {
      const roll = rollArt(n);
      expect(beans(roll)).toHaveLength(n);
      expect(roll.querySelectorAll('[stroke-dasharray]')).toHaveLength(2 - n);
    }
    for (const guests of [2, 4, 6]) for (let flowers = 0; flowers <= guests / 2; flowers++) {
      const art = lunchArt(guests, flowers);
      expect(art.querySelectorAll('.lunch-plate')).toHaveLength(guests);
      expect(beans(art)).toHaveLength(2 * guests);
      expect(art.querySelectorAll('.lunch-flower')).toHaveLength(flowers);
      expect(art.outerHTML).not.toMatch(/NaN|undefined/);
    }
  });

  it('keeps a partly filled roll, explains a shortfall and lets a keeper revisit lunch without another order', async () => {
    const receipt = deliver({ ...sample(), stage: 'share' }, 'pantry');
    const { onSave, onOutcome, audio } = mount(receipt);
    button('Village lunch').click();
    button('2 guests').click();
    const rolls = () => [...document.querySelectorAll<HTMLButtonElement>('.lunch-roll')];
    const first = rolls()[0]!;
    first.focus();
    first.click();
    expect(document.activeElement).toBe(first);
    expect(first.getAttribute('aria-label')).toBe('Roll 1. 1 bean. Add a bean.');
    expect(audio.attachHoldToHear).toHaveBeenCalledWith(first, 'lunch.roll', { n: 1, count: 1, action: 'Add a bean.' });
    expect(button('Serve lunch').disabled).toBe(true);
    button('Back to deliveries').click();
    expect(document.activeElement).toBe(button('Finish making lunch'));
    button('Finish making lunch').click();
    expect(rolls()[0]!.getAttribute('aria-label')).toBe('Roll 1. 1 bean. Add a bean.');
    rolls()[0]!.click();
    rolls()[1]!.click();
    rolls()[1]!.click();
    expect(button('Serve lunch').disabled).toBe(false);
    button('Serve lunch').click();
    expect(document.body.textContent).toContain('Pip cut 1 lettuce into 2 halves.');
    const rows = [...document.querySelectorAll<HTMLTableRowElement>('.lunch-sources tbody tr')];
    expect(rows.map(row => [...row.cells].map(cell => cell.textContent))).toEqual([
      ['Your pantry', '0', '1'], ['Village garden', '4', '0'], ['For 2 rolls', '4', '1'],
    ]);
    expect(document.body.textContent).toContain('In the jug · 1 flower');
    expect(document.body.textContent).toContain('Left for later · 0 beans · 0 lettuces · 1 flower');
    button('Back to deliveries').click();
    button('See our lunch').click();
    expect(rolls()).toHaveLength(0);
    expect(button('Serve lunch')).toBeUndefined();
    await vi.waitFor(() => expect(onSave.mock.calls.at(-1)?.[0]).toMatchObject({
      lunch: { served: true, open: true, plates: [2, 2] }, deliveries: receipt.deliveries,
    }));
    expect(onOutcome).not.toHaveBeenCalled();
  });
});

it('puts co-op seed in the next open patch and supports undo without scoring', async () => {
  const {onSave,onOutcome}=mount(undefined,undefined,'flowers');
  button('Plant co-op seeds').click();
  await vi.waitFor(()=>expect(onSave).toHaveBeenCalledTimes(1));
  expect(onSave.mock.calls[0]![0].bed[0]).toBe('flowers');
  button(t('garden.undo')).click();
  await vi.waitFor(()=>expect(onSave).toHaveBeenCalledTimes(2));
  expect(onSave.mock.calls[1]![0].bed[0]).toBeNull();
  expect(onOutcome).not.toHaveBeenCalled();
});
