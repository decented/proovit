/** @vitest-environment jsdom */
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readPracticeRegister, writePracticeRegister } from '@app/persistence/practiceRegister';
import { IdbSaveStore } from '@app/persistence/saveStore';
import { createKeeperProfile } from '@app/shell/defaults';
import { createParentArea, type ParentAreaDeps } from '@app/shell/parentArea';
import { createPracticeGroup } from '@app/shell/parent/practiceGroup';
import { assignGroup, type NamedPracticeGroup, type PracticeRegister } from '@core/scheduler/groupFocus';
import { currencies } from '@content/currencies';
import { normalisePledge } from '@core/economy/valueForValue';

const now = Date.parse('2026-05-12T09:45:00Z');
const empty: PracticeRegister = {version: 1, revision: 0, groups: []};
const stores: IdbSaveStore[] = [];
afterEach(() => {
  document.body.replaceChildren();
  stores.splice(0).forEach(store => store.close());
});
async function setup() {
  const store = await IdbSaveStore.open({
    factory: new IDBFactory(), tabGuard: {isReadOnly: false, subscribe: () => () => {}, dispose: () => {}},
  });
  stores.push(store);
  const read = vi.fn(() => readPracticeRegister(store.database));
  const noop = async () => {};
  const get = async () => null;
  const deps: ParentAreaDeps = {
    gate: {prove: vi.fn(async () => true), identity: () => null},
    saveStore: store,
    group: {read, write: (next, profiles) => writePracticeRegister(store, next, profiles)},
    openGroup: true, weeklyRecords: async () => [], mathsRecords: async function* () {},
    audio: {speak: noop, speakText: noop, cancel: noop, attachHoldToHear: () => {}},
    meta: {getParentPinHash: get, setParentPinHash: noop, getDisplayCurrency: get, setDisplayCurrency: noop,
      getValuePledge: get, setValuePledge: noop, getLearnedQualityTier: get, setLearnedQualityTier: noop,
      getAiConfig: get, setAiConfig: noop, getAiCapabilities: get, setAiCapabilities: noop},
    currencies, formatMoney: n => String(n), getPledge: () => normalisePledge(null, now), setPledge: noop,
    summariseProgress: get, nowUtc: () => now, onBack: vi.fn(), onOpenAiSettings: noop, onCreateProfile: noop,
  };
  return {store, read, deps};
}

function button(root: ParentNode, text: string) {
  const match = [...root.querySelectorAll('button')].find(el => !el.disabled && el.textContent === text);
  if (!match) throw new Error('Missing button ' + text);
  return match;
}

function check(root: HTMLElement, alias: string) {
  const label = [...root.querySelectorAll('label')].find(label => label.textContent?.startsWith(alias));
  label!.querySelector('input')!.click();
}

describe('teacher view inside the adult area', () => {
  it('reads no roster before adult approval, including the first visit', async () => {
    const {deps, read} = await setup();
    deps.gate.prove = vi.fn(async () => false);
    const api = createParentArea(deps);
    document.body.append(api.el);
    await vi.waitFor(() => expect(deps.onBack).toHaveBeenCalled());
    expect(deps.gate.prove).toHaveBeenCalledWith('data');
    expect(api.el.textContent).toBe('');
    expect(read).not.toHaveBeenCalled();
    api.destroy();
  });

  it('creates pupils without a starter profile, confirms a move, opens only the chosen note and releases a group safely', async () => {
    const {store, read, deps} = await setup();
    const api = createParentArea(deps);
    document.body.append(api.el);
    await vi.waitFor(() => expect(api.el.querySelector('header + nav[hidden] + details[open] textarea')).toBeTruthy());
    const section = api.el.querySelector<HTMLDetailsElement>('details.la-register')!;
    const sections = button(api.el, 'Sections');
    const menu = api.el.querySelector('nav')!;
    sections.click();
    expect(sections.getAttribute('aria-expanded')).toBe('true');
    expect(menu.contains(document.activeElement)).toBe(true);
    menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.activeElement).toBe(sections);
    expect(menu.hidden).toBe(true);
    sections.click();
    button(menu, 'Groups').click();
    expect(sections.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(section.querySelector('summary'));
    expect(await store.listProfiles()).toEqual([]);
    const field = () => section.querySelector<HTMLInputElement>('input[type="text"]')!;
    const aliases = () => section.querySelector('textarea')!;
    field().value = 'Willow';
    aliases().value = 'Finch\nfinch';
    button(section, 'Save group and focus').click();
    expect(section.textContent).toContain('distinct alias');
    expect(await store.listProfiles()).toEqual([]);
    aliases().value = 'Finch\nWren';
    section.querySelector('select')!.value = '11';
    button(section, 'Save group and focus').click();
    await vi.waitFor(() => expect(section.querySelectorAll('tbody tr')).toHaveLength(2));
    const original = (await read()).groups[0]!;
    expect(original).toMatchObject({name: 'Willow', focus: 11});
    expect(section.textContent).toContain('No activity recorded');
    expect(section.querySelector('a')!.href).toContain('gov.uk');
    expect(await store.listProfiles()).toHaveLength(2);
    const wren = (await store.listProfiles()).find(p => p.displayName === 'Wren')!;
    button(section, 'New group').click();
    field().value = 'willow';
    check(section, 'Wren');
    button(section, 'Save group and focus').click();
    expect(section.textContent).toContain('a name of its own');
    field().value = 'Oak';
    button(section, 'Save group and focus').click();
    expect(section.textContent).toContain('Wren · Willow → Oak');
    expect((await read()).groups).toEqual([original]);
    button(section, 'Cancel').click();
    expect((await read()).groups).toEqual([original]);
    button(section, 'Save group and focus').click();
    button(section, 'Move keepers and save').click();
    await vi.waitFor(() => expect(section.querySelectorAll('tbody tr')).toHaveLength(1));
    const after = (await read()).groups;
    expect(after.map(g => g.keeperIds.length)).toEqual([1, 1]);
    expect(after[1]?.keeperIds).toEqual([wren.profileId]);
    expect(section.querySelector('article')?.textContent).not.toContain('Finch');
    button(section, 'Wren').click();
    await vi.waitFor(() => expect(document.activeElement?.textContent).toContain('Wren'));
    expect(api.el.querySelector('.la-maths-map')).toBeTruthy();
    button(section, 'Edit group and focus').click();
    button(section, 'Remove group').click();
    button(section, 'Remove group and keep everyone').click();
    await vi.waitFor(() => expect(section.querySelector('tbody')?.textContent).toContain('Finch'));
    expect(await store.listProfiles()).toHaveLength(2);
    expect((await read()).groups).toHaveLength(1);
    api.destroy();
  });

  it('refreshes an open group on a profile rename or deletion and never revives the deleted record', async () => {
    const {store, read, deps} = await setup();
    const ben = createKeeperProfile('Bee', 'Orchard', now);
    const group: NamedPracticeGroup = {id: 'g', name: 'Hill', keeperIds: [ben.profileId], focus: 4,
      startedAt: now, until: now + 60_000};
    await writePracticeRegister(store, assignGroup(empty, group), [ben]);
    const api = createParentArea(deps);
    document.body.append(api.el);
    await vi.waitFor(() => expect(api.el.querySelector('.la-register tbody')?.textContent).toContain('Bee'));
    button(api.el, 'Rename').click();
    api.el.querySelector<HTMLInputElement>('.la-setting-row input')!.value = 'Dove';
    button(api.el, 'Save name').click();
    await vi.waitFor(() => expect(api.el.querySelector('.la-register tbody')?.textContent).toContain('Dove'));
    button(api.el, 'Delete profile').click();
    button(api.el, 'Yes, delete it').click();
    await vi.waitFor(() => expect(api.el.querySelector('.la-register')?.textContent).toContain('No keepers'));
    expect((await read()).groups[0]?.keeperIds).toEqual([]);
    expect(await store.listProfiles()).toHaveLength(0);
    api.destroy();
  });

  it('discards a late report after a switch and distinguishes unreadable data from an empty week', async () => {
    const {store, deps} = await setup();
    const pupils = ['Robin', 'Jay'].map(name => createKeeperProfile(name, name, now));
    const register = pupils.reduce((last, p) => assignGroup(last, {
      id: p.displayName, name: p.farmName, keeperIds: [p.profileId], focus: 'ten', startedAt: now, until: now + 1,
    }), empty);
    let resolve!: () => void;
    const view = createPracticeGroup({
      ...deps.group!, read: async () => register, profiles: async () => pupils, now: () => now,
      selectedKeeper: () => undefined, openKeeper: vi.fn(),
      async records(id) {
        if (id === pupils[1]!.profileId) throw new Error('Unavailable');
        await new Promise<void>(r => { resolve = r; });
        return [];
      },
    });
    document.body.append(view.el);
    view.el.open = true;
    await vi.waitFor(() => expect(resolve).toBeDefined());
    const select = view.el.querySelector('select')!;
    select.value = 'Jay';
    select.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(view.el.querySelector('tbody')?.textContent).toContain('Could not read'));
    resolve();
    await new Promise(r => setTimeout(r, 10));
    expect(view.el.querySelector('tbody')?.textContent).not.toContain('Robin');
    expect((await store.listProfiles())).toEqual([]);
    view.destroy();
  });
});
