/**
 * Wardrobe — the keeper's collection, organised by slot (hats, wellies,
 * scarves, outfits), with the child's own character on a turntable trying
 * things on. Slots compose: a hat AND wellies AND a scarf, together.
 *
 * The first section, "How I look", is the keeper's own looks (skin, hair,
 * eyes, jumper, trousers, glasses): free, always, saved as you tap, and the
 * turntable shows each choice at once (N-79). Costumes sit over them.
 *
 * Tap a card = try it on (the preview dresses instantly, owned or not).
 * "Wear it" = keep it (owned things only). Costumes not yet owned show their
 * price and an "in the shop" marker — buying happens in the shop, with its
 * payment maths, never here.
 */

import type { CostumeSlot, KeeperLook, Minor, ShopItemDef, StringKey } from '@core/types';
import type { AudioPromptService } from '@core/ports';
import { t } from '@content/strings/index';
import { h, clear, svgIcon, iconLabel, button, overlay } from '@ui/overlays/dom';
import { injectUiStyles } from '@ui/overlays/styles';
import type { KeeperPreviewApi } from '@world/keeperPreview';
import type { itemThumbnail, ThumbableItem } from '@world/itemThumbnails';
import { feel } from '@tuning/index';
import { createLookPicker } from './lookPicker';

const SLOT_ORDER: readonly CostumeSlot[] = ['hat', 'boots', 'neck', 'outfit'];

const SLOT_KEYS: Record<CostumeSlot, StringKey> = {
  hat: 'shell.wardrobe.slot.hat',
  boots: 'shell.wardrobe.slot.boots',
  neck: 'shell.wardrobe.slot.neck',
  outfit: 'shell.wardrobe.slot.outfit',
};

export type WornOutfit = Partial<Record<CostumeSlot, string | null>>;

export interface WardrobeDeps {
  costumes: readonly ShopItemDef[];
  ownedIds: readonly string[];
  /** What the keeper is wearing now, per slot. */
  outfit: WornOutfit;
  audio: AudioPromptService;
  reducedMotion: boolean;
  formatMoney: (minor: Minor) => string;
  /** How the child chose the keeper to look (undefined = the usual keeper). */
  look?: KeeperLook | undefined;
  /** Persist a change of look; called after every tap. */
  onLook?: (look: KeeperLook | undefined) => void;
  /** Persist a slot change (itemId null = back to everyday for that slot). */
  onEquip: (slot: CostumeSlot, costumeId: string | null) => void;
  onBack: () => void;
}

export interface WardrobeApi {
  el: HTMLElement;
  destroy(): void;
}

const STYLE_ID = 'wardrobe-styles';

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  // Layout comes from the shared fitting-room block (`.la-fit*`, styles.ts);
  // only the rack headings are wardrobe-local.
  style.textContent = `
.la-keeper-preview { border-radius: 16px; }
.la-wardrobe-rack h3 { margin: 0 0 8px; }
`;
  document.head.appendChild(style);
}

export function createWardrobe(deps: WardrobeDeps): WardrobeApi {
  injectUiStyles();
  ensureStyles();
  const parts = overlay({
    titleKey: 'shell.wardrobe.title',
    audio: deps.audio,
    onExit: () => {
      picker.destroy();
      deps.onBack();
    },
    wide: true,
  });
  // The fitting room: character fixed on the left,
  // only the racks scroll.
  parts.root.querySelector('.la-overlay__panel')?.classList.add('la-overlay__panel--fit');

  // What the keeper is WEARING (persisted) vs what they are TRYING (preview).
  const worn: WornOutfit = { ...deps.outfit };
  let trying: { slot: CostumeSlot; itemId: string } | null = null;

  const layout = h('div', 'la-fit');
  const previewPane = h('div', 'la-fit__left');
  let preview: KeeperPreviewApi | null = null;
  let thumbnail: typeof itemThumbnail | undefined;
  const pending = new Map<HTMLElement, ThumbableItem>();
  const tryingLine = h('p', 'la-quiet-line');
  previewPane.appendChild(tryingLine);

  const racks = h('div', 'la-fit__right');
  layout.appendChild(previewPane);
  layout.appendChild(racks);
  parts.body.appendChild(layout);

  // The first rack: how the keeper looks. Built once, so a tap never costs the keyboard its place.
  const lookRack = h('div', 'la-wardrobe-rack la-wardrobe-rack--look');
  lookRack.appendChild(iconLabel({ key: 'shell.look.title', audio: deps.audio, tag: 'h3' }));
  const picker = createLookPicker({
    look: deps.look,
    audio: deps.audio,
    onChange: (look) => deps.onLook?.(look),
    preview: {
      host: previewPane,
      reducedMotion: deps.reducedMotion,
      sizePx: feel.preview.fitSizePx,
      onReady(api, picture) {
        preview = api;
        preview.setOutfit(previewOutfit());
        thumbnail = picture;
        // Upgrade pictures in place, preserving the focused row and scroll.
        for (const [thumb, item] of pending) paintThumb(thumb, item);
        pending.clear();
      },
    },
  });
  lookRack.appendChild(picker.el);

  function paintThumb(thumb: HTMLElement, item: ThumbableItem): void {
    if (!thumbnail) {
      pending.set(thumb, item);
      return;
    }
    const url = thumbnail(item);
    if (!url) return;
    const img = document.createElement('img');
    img.src = url;
    img.alt = '';
    thumb.replaceChildren(img);
  }

  function previewOutfit(): WornOutfit {
    return trying ? { ...worn, [trying.slot]: trying.itemId } : worn;
  }

  function refreshPreview(): void {
    preview?.setOutfit(previewOutfit());
    tryingLine.textContent = '';
    if (trying) {
      const item = deps.costumes.find((c) => c.itemId === trying?.itemId);
      if (item) {
        tryingLine.appendChild(iconLabel({ key: 'shell.wardrobe.trying', audio: deps.audio }));
      }
    }
  }

  /** A listing row: picture, name, then whatever actions the caller adds. */
  function fitRow(opts: {
    thumbItem: { itemId: string; category: string; costumeSlot: CostumeSlot };
    iconId: string;
    nameKey: StringKey;
    tryOn?: () => void;
    trying?: boolean;
  }): { row: HTMLElement; actions: HTMLElement } {
    const row = opts.tryOn ? (h('button', 'la-fitrow') as HTMLButtonElement) : h('div', 'la-fitrow');
    if (row instanceof HTMLButtonElement) {
      row.type = 'button';
      row.addEventListener('click', (e) => {
        if (e.target instanceof HTMLElement && e.target.closest('.la-btn')) return;
        opts.tryOn?.();
      });
    }
    if (opts.trying) row.classList.add('la-fitrow--trying');
    const thumb = h('div', 'la-fitrow__thumb');
    paintThumb(thumb, opts.thumbItem);
    if (!thumb.firstChild) thumb.appendChild(svgIcon(opts.iconId, 32));
    row.appendChild(thumb);
    const name = h('div', 'la-fitrow__name');
    name.appendChild(h('span', undefined, t(opts.nameKey)));
    row.appendChild(name);
    deps.audio.attachHoldToHear(row, opts.nameKey);
    const actions = h('div', 'la-fitrow__actions');
    row.appendChild(actions);
    return { row, actions };
  }

  function render(): void {
    pending.clear();
    clear(racks);
    racks.appendChild(lookRack);
    for (const slot of SLOT_ORDER) {
      const rack = h('div', 'la-wardrobe-rack');
      rack.appendChild(iconLabel({ key: SLOT_KEYS[slot], audio: deps.audio, tag: 'h3' }));
      const list = h('div', 'la-fitlist');

      // "Everyday" row — takes the slot back to the keeper's own clothes.
      // Its picture is the undressed slot: the same close-up, nothing on.
      const plain = fitRow({
        thumbItem: { itemId: `plain-${slot}`, category: 'costume', costumeSlot: slot },
        iconId: 'wardrobe',
        nameKey: 'shell.wardrobe.plainClothes',
      });
      if (!worn[slot]) {
        plain.actions.appendChild(
          iconLabel({ key: 'shell.wardrobe.wearing', audio: deps.audio, className: 'la-card__done' }),
        );
      } else {
        plain.actions.appendChild(
          button({
            key: 'shell.wardrobe.takeOff',
            kind: 'secondary',
            audio: deps.audio,
            onPress: () => {
              worn[slot] = null;
              if (trying?.slot === slot) trying = null;
              deps.onEquip(slot, null);
              render();
            },
          }),
        );
      }
      list.appendChild(plain.row);

      for (const costume of deps.costumes.filter((c) => c.costumeSlot === slot)) {
        const owned = deps.ownedIds.includes(costume.itemId);
        // Tapping the row tries it on — owned or not, the preview dresses.
        const { row, actions } = fitRow({
          thumbItem: { itemId: costume.itemId, category: 'costume', costumeSlot: slot },
          iconId: costume.iconId ?? 'wardrobe',
          nameKey: costume.nameKey,
          tryOn: () => {
            trying = trying?.itemId === costume.itemId ? null : { slot, itemId: costume.itemId };
            render();
          },
          trying: trying?.itemId === costume.itemId,
        });
        if (owned && worn[slot] === costume.itemId) {
          actions.appendChild(
            iconLabel({ key: 'shell.wardrobe.wearing', audio: deps.audio, className: 'la-card__done' }),
          );
        } else if (owned) {
          actions.appendChild(
            button({
              key: 'shell.wardrobe.equip',
              kind: 'secondary',
              audio: deps.audio,
              onPress: () => {
                worn[slot] = costume.itemId;
                trying = null;
                deps.onEquip(slot, costume.itemId);
                render();
              },
            }),
          );
        } else {
          const price = h('span', 'la-price-chip');
          price.appendChild(svgIcon('coin', 16));
          price.appendChild(h('span', undefined, deps.formatMoney(costume.priceMinor)));
          actions.appendChild(price);
          actions.appendChild(
            iconLabel({ key: 'shell.wardrobe.inShop', audio: deps.audio, className: 'la-quiet-line' }),
          );
        }
        list.appendChild(row);
      }
      rack.appendChild(list);
      racks.appendChild(rack);
    }
    refreshPreview();
  }

  render();

  return {
    el: parts.root,
    destroy() {
      picker.destroy();
      parts.root.remove();
    },
  };
}
