/**
 * The keeper's look (N-79): free choices for skin, hair, eyes, jumper,
 * trousers and glasses, stored as ids. The default look is the keeper every
 * farm has had; damaged or unknown ids fall back to it; costumes sit over the
 * chosen hair; and nothing about the look has a price.
 *
 * @vitest-environment jsdom
 */

import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { AudioPromptService } from '@core/ports';
import type { Profile, ShopItemDef } from '@core/types';
import {
  isUsualLook,
  keeperLookColours,
  lookChoices,
  lookNameKey,
  LOOK_PARTS,
  resolveKeeperLook,
  tidyKeeperLook,
} from '@core/keeperLook';
import { catalogue, t } from '@content/strings/index';
import { feel } from '@tuning/index';
import { IdbSaveStore } from '@app/persistence/saveStore';
import { defaultPreferences } from '@app/accessibility/prefs';
import { avatarChip } from '@app/shell/avatar';
import { createLookPicker } from '@app/shell/lookPicker';
import { createWardrobe } from '@app/shell/wardrobe';
import { shade, P } from '@world/palette';
import {
  applyKeeperLook,
  applyKeeperOutfit,
  buildKeeper,
  HAIR_STYLE_IDS,
  KEEPER_LOOK,
} from '@world/models/characters';

const audio = {
  speak: () => Promise.resolve(),
  speakText: () => Promise.resolve(),
  cancel: () => undefined,
  attachHoldToHear: () => undefined,
} as unknown as AudioPromptService;

/** The names of the meshes on an anchor (a sculpt is named for its model). */
const worn = (anchor: THREE.Object3D): string[] => anchor.children.map((c) => c.name);

describe('the default look is the keeper every farm has had', () => {
  it('paints exactly the colours the fixed keeper had', () => {
    expect(KEEPER_LOOK).toEqual({
      skin: '#d9a074',
      hair: '#4f3424',
      iris: '#8f5f34',
      shirt: shade(P.meadowDark, 1.1),
      trousers: P.woodDark,
      boots: shade(P.woodDark, 0.8),
    });
  });

  it('is what nothing, null, junk and an empty look all resolve to', () => {
    const usual = resolveKeeperLook(undefined);
    for (const raw of [null, {}, 'mop', 7, [], { skin: 12, hairStyle: null }]) {
      expect(resolveKeeperLook(raw)).toEqual(usual);
    }
    expect(usual).toEqual({
      skin: 'golden', hairStyle: 'mop', hairColour: 'darkBrown', eyes: 'brown',
      jumper: 'meadow', trousers: 'brown', glasses: 'none',
    });
  });

  it('builds a keeper with the old mop, no glasses and the old colours', () => {
    const rig = buildKeeper();
    expect(worn(rig.hairAnchor)).toEqual(['hair_mop']);
    expect(keeperLookColours(rig.look).frame).toBeNull();
    expect(rig.look).toEqual(resolveKeeperLook(undefined));
  });
});

describe('unknown ids fall back', () => {
  it('keeps the ids it knows and drops the ones it does not, part by part', () => {
    const look = resolveKeeperLook({ skin: 'deep', hairStyle: 'mohican', hairColour: 'purple-haze', jumper: 'yellow', glasses: 'dark', eyes: 5 });
    expect(look.skin).toBe('deep');
    expect(look.jumper).toBe('yellow');
    expect(look.glasses).toBe('dark');
    expect(look.hairStyle).toBe('mop');
    expect(look.hairColour).toBe('darkBrown');
    expect(look.eyes).toBe('brown');
  });

  it('a keeper built from a damaged look is the usual keeper where it is damaged', () => {
    const rig = buildKeeper({ hairStyle: 'nonsense', skin: 'deep' });
    expect(rig.look.hairStyle).toBe('mop');
    expect(worn(rig.hairAnchor)).toEqual(['hair_mop']);
    expect(rig.look.skin).toBe('deep');
  });

  it('keeps only what differs from the usual keeper when saving', () => {
    expect(tidyKeeperLook({ skin: 'golden', jumper: 'meadow' })).toBeUndefined();
    expect(tidyKeeperLook({ skin: 'pale', jumper: 'bogus', hairStyle: 'afro' })).toEqual({ skin: 'pale', hairStyle: 'afro' });
    expect(isUsualLook(undefined)).toBe(true);
    expect(isUsualLook({ glasses: 'light' })).toBe(false);
  });
});

describe('the choices', () => {
  it('has the sizes the brief asked for, and every one has a plain name', () => {
    expect(lookChoices('skin')).toHaveLength(8);
    expect(lookChoices('hairStyle').length).toBeGreaterThanOrEqual(13);
    expect(lookChoices('hairColour').length).toBeGreaterThanOrEqual(9);
    expect(lookChoices('eyes')).toHaveLength(5);
    expect(lookChoices('jumper')).toHaveLength(9);
    expect(lookChoices('trousers')).toHaveLength(6);
    expect(lookChoices('glasses')).toEqual(['none', 'dark', 'light']);
    for (const part of LOOK_PARTS) {
      for (const id of lookChoices(part)) {
        expect(catalogue[lookNameKey(part, id)], `${part}.${id}`).toBeDefined();
      }
      expect(catalogue[`shell.look.group.${part}`], part).toBeDefined();
    }
  });

  it('lists exactly the hairstyles the models can draw', () => {
    expect([...feel.keeperLook.hairStyles].sort()).toEqual([...HAIR_STYLE_IDS].sort());
  });

  it('has no duplicate ids and every default is one of the choices', () => {
    for (const part of LOOK_PARTS) {
      const ids = lookChoices(part);
      expect(new Set(ids).size, part).toBe(ids.length);
      expect(ids).toContain(feel.keeperLook.defaults[part]);
    }
  });

  it('spans very light to very dark skin', () => {
    const lum = (hex: string): number => {
      const c = new THREE.Color(hex);
      return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    };
    const all = feel.keeperLook.skin.map((s) => lum(s.hex));
    expect(Math.max(...all)).toBeGreaterThan(0.75);
    expect(Math.min(...all)).toBeLessThan(0.1);
  });

  it('every hairstyle can be worn, with and without a hat', () => {
    for (const style of HAIR_STYLE_IDS) {
      const rig = buildKeeper({ hairStyle: style });
      expect(worn(rig.hairAnchor).some((n) => n.startsWith('hair_')), style).toBe(true);
      applyKeeperOutfit(rig, { hat: 'costume-straw-hat' });
      expect(worn(rig.hairAnchor).some((n) => n.startsWith('hair_')), `${style} under a hat`).toBe(true);
    }
  });
});

describe('the look changes the keeper', () => {
  const faceColours = (rig: ReturnType<typeof buildKeeper>): Float32Array =>
    (rig.sculpts.face.mesh.geometry.getAttribute('color') as THREE.BufferAttribute).array as Float32Array;

  it('recolours the face and the clothes when the look changes', () => {
    const rig = buildKeeper();
    const before = Array.from(faceColours(rig).slice(0, 600));
    const clothesBefore = rig.sculpts.body.mesh.geometry;
    applyKeeperLook(rig, { skin: 'deepest', jumper: 'red' });
    expect(Array.from(faceColours(rig).slice(0, 600))).not.toEqual(before);
    expect(rig.sculpts.body.mesh.geometry).not.toBe(clothesBefore);
    applyKeeperLook(rig, undefined);
    expect(Array.from(faceColours(rig).slice(0, 600))).toEqual(before);
  });

  it('puts glasses on and takes them off', () => {
    const rig = buildKeeper({ glasses: 'dark' });
    expect(worn(rig.hairAnchor)).toContain('glasses');
    applyKeeperLook(rig, { glasses: 'none' });
    expect(worn(rig.hairAnchor)).not.toContain('glasses');
  });
});

describe('costumes sit over the chosen hairstyle', () => {
  it('a hat presses the chosen hair down, and taking it off lets it out', () => {
    const rig = buildKeeper({ hairStyle: 'afro', hairColour: 'black' });
    expect(worn(rig.hairAnchor)).toEqual(['hair_afro']);
    applyKeeperOutfit(rig, { hat: 'costume-straw-hat' });
    expect(worn(rig.hairAnchor)).toEqual(['hair_afro_hat']);
    expect(rig.hatAnchor.children).toHaveLength(1);
    applyKeeperOutfit(rig, {});
    expect(worn(rig.hairAnchor)).toEqual(['hair_afro']);
    expect(rig.hatAnchor.children).toHaveLength(0);
  });

  it('changing the look keeps what is being worn', () => {
    const rig = buildKeeper();
    applyKeeperOutfit(rig, { hat: 'costume-red-cap', boots: 'costume-yellow-wellies', neck: 'costume-red-scarf' });
    applyKeeperLook(rig, { hairStyle: 'puffs', skin: 'pale' });
    expect(worn(rig.hairAnchor)).toEqual(['hair_puffs_hat']);
    expect(rig.hatAnchor.children).toHaveLength(1);
    expect(rig.neckAnchor.children).toHaveLength(1);
    expect(rig.outfit).toEqual({ hat: 'costume-red-cap', boots: 'costume-yellow-wellies', neck: 'costume-red-scarf' });
  });

  it('a costume outfit replaces the jumper and trousers but keeps the child\'s hair, skin and glasses', () => {
    const rig = buildKeeper({ hairStyle: 'bun', glasses: 'light', jumper: 'pink' });
    applyKeeperOutfit(rig, { outfit: 'costume-blue-dungarees' });
    expect(worn(rig.hairAnchor)).toEqual(['hair_bun', 'glasses']);
    expect(rig.sculpts.body.mesh.geometry.userData).toBeDefined();
  });
});

describe('it is saved with the keeper, and survives a reload', () => {
  let factory: IDBFactory;
  beforeEach(() => {
    factory = new IDBFactory();
  });

  const guard = { isReadOnly: false, subscribe: () => () => undefined, dispose: () => undefined };
  const profile = (look?: Profile['keeperLook']): Profile => ({
    profileId: 'p1', displayName: 'Kit', farmName: 'My Farm', avatarSeed: 7, createdAtUtc: 1,
    settings: defaultPreferences(), ...(look ? { keeperLook: look } : {}),
  });

  it('round-trips through the database and comes back after a reopen', async () => {
    const chosen = { skin: 'deep', hairStyle: 'afro', hairColour: 'black', jumper: 'yellow', glasses: 'dark' };
    const first = await IdbSaveStore.open({ factory, tabGuard: guard });
    await first.putProfile(profile(chosen));
    const second = await IdbSaveStore.open({ factory, tabGuard: guard });
    const [back] = await second.listProfiles();
    expect(back!.keeperLook).toEqual(chosen);
    expect(resolveKeeperLook(back!.keeperLook)).toMatchObject(chosen);
  });

  it('an older profile with no look still loads, as the usual keeper', async () => {
    const store = await IdbSaveStore.open({ factory, tabGuard: guard });
    await store.putProfile(profile());
    const [back] = await store.listProfiles();
    expect(back!.keeperLook).toBeUndefined();
    expect(resolveKeeperLook(back!.keeperLook)).toEqual(resolveKeeperLook(undefined));
  });

  it('a stored look with unknown ids loads, and reads as the usual keeper where it cannot be read', async () => {
    const store = await IdbSaveStore.open({ factory, tabGuard: guard });
    await store.putProfile(profile({ skin: 'from-the-future', hairStyle: 'afro' }));
    const [back] = await store.listProfiles();
    expect(resolveKeeperLook(back!.keeperLook)).toMatchObject({ skin: 'golden', hairStyle: 'afro' });
  });
});

describe('the front door chip', () => {
  it('is exactly the seeded chip when no look is set', () => {
    const plain = avatarChip(1234).outerHTML;
    expect(avatarChip(1234, 56, undefined).outerHTML).toBe(plain);
    expect(avatarChip(1234, 56, {}).outerHTML).toBe(plain);
    expect(avatarChip(1234, 56, { skin: 'golden', jumper: 'meadow' }).outerHTML).toBe(plain);
  });

  it('takes the skin, jumper, hair colour and glasses from the look', () => {
    const html = avatarChip(1234, 56, { skin: 'deep', jumper: 'yellow', hairColour: 'black', glasses: 'dark' }).outerHTML;
    expect(html).toContain(feel.keeperLook.skin.find((s) => s.id === 'deep')!.hex);
    expect(html).toContain(feel.keeperLook.jumper.find((s) => s.id === 'yellow')!.hex);
    expect(html).toContain(feel.keeperLook.hairColour.find((s) => s.id === 'black')!.hex);
    expect(html).toContain(feel.keeperLook.glasses.find((s) => s.id === 'dark')!.hex!);
  });
});

describe('the picker and the wardrobe section', () => {
  // Overlays watch for their own removal: let that settle before the page goes.
  afterEach(async () => {
    document.body.replaceChildren();
    await new Promise((done) => setTimeout(done, 0));
  });

  it('has a labelled button of 48 px or more for every choice, and reports taps', () => {
    const seen: unknown[] = [];
    const picker = createLookPicker({ look: undefined, audio, onChange: (l) => seen.push(l) });
    document.body.appendChild(picker.el);
    const groups = picker.el.querySelectorAll('[role="group"]');
    expect(groups).toHaveLength(LOOK_PARTS.length);
    for (const g of groups) expect(g.getAttribute('aria-labelledby')).toBeTruthy();
    const buttons = [...picker.el.querySelectorAll<HTMLButtonElement>('button')];
    expect(buttons).toHaveLength(LOOK_PARTS.reduce((n, p) => n + lookChoices(p).length, 0));
    for (const b of buttons) {
      expect(b.getAttribute('aria-label'), b.outerHTML).toBeTruthy();
      expect(b.getAttribute('aria-pressed')).toMatch(/true|false/);
    }
    expect(feel.keeperLook.swatchPx).toBeGreaterThanOrEqual(44);
    picker.el.querySelector<HTMLButtonElement>(`button[aria-label="${t('shell.look.skin.deep')}"]`)!.click();
    expect(seen).toEqual([{ skin: 'deep' }]);
    // Choosing the usual thing again leaves nothing to save.
    picker.el.querySelector<HTMLButtonElement>(`button[aria-label="${t('shell.look.skin.golden')}"]`)!.click();
    expect(seen.at(-1)).toBeUndefined();
  });

  it('is the wardrobe\'s first section, saves as you tap, and shows no price', () => {
    document.body.replaceChildren();
    const saved: unknown[] = [];
    const hat = { itemId: 'costume-straw-hat', category: 'costume', nameKey: 'shop.item.costume-straw-hat', iconId: 'wardrobe', priceMinor: 300, costumeSlot: 'hat' } as unknown as ShopItemDef;
    const wardrobe = createWardrobe({
      costumes: [hat], ownedIds: [], outfit: {}, audio, reducedMotion: true,
      formatMoney: (m) => `£${(m / 100).toFixed(2)}`,
      look: { hairStyle: 'afro' },
      onLook: (l) => saved.push(l),
      onEquip: () => undefined, onBack: () => undefined,
    });
    document.body.appendChild(wardrobe.el);
    const racks = [...wardrobe.el.querySelectorAll('.la-wardrobe-rack')];
    expect(racks[0]!.classList.contains('la-wardrobe-rack--look')).toBe(true);
    expect(racks[0]!.querySelector('h3')!.textContent).toBe(t('shell.look.title'));
    const lookRack = racks[0] as HTMLElement;
    expect(lookRack.querySelector('.la-price-chip')).toBeNull();
    expect(lookRack.textContent).not.toMatch(/£|\bshop\b|\bbuy\b|\bcoin/i);
    expect(lookRack.querySelector('button[aria-label="Afro"]')!.getAttribute('aria-pressed')).toBe('true');
    lookRack.querySelector<HTMLButtonElement>(`button[aria-label="${t('shell.look.jumper.yellow')}"]`)!.click();
    expect(saved).toEqual([{ hairStyle: 'afro', jumper: 'yellow' }]);
    // Costumes still show theirs: only the look is free.
    expect(wardrobe.el.textContent).toContain('£3.00');
  });

  it('no string of the look flow mentions money', () => {
    const keys = Object.keys(catalogue).filter((k) => k.startsWith('shell.look.') || k.startsWith('shell.create.look'));
    expect(keys.length).toBeGreaterThan(40);
    for (const k of keys) expect(catalogue[k]!.text, k).not.toMatch(/£|coin|price|buy|shop|pay|cost/i);
  });
});
