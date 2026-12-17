/**
 * Lobby — the welcome sign at the farm gate (frontDoor.ts, N-75): keepers
 * as name tags (name + procedural avatar chip),
 * create-profile flow (name + farm name ONLY — no age question, ever),
 * farm status card (day, wallet, stars, animals), Play primary, and
 * Wardrobe / Settings / Parent Area as a quiet secondary row.
 *
 * First launch: no profiles → straight into creating and playing within
 * seconds. No walls, no sign-in (farm-park-game-design.md §8.1).
 */

import type { KeeperLook, Minor, Profile, WorldSave } from '@core/types';
import type { AudioPromptService, SaveStore } from '@core/ports';
import { farmDayForVisit } from '@app/farmDay';
import { stockedStallNote } from '@content/eggStall';
import { t } from '@content/strings/index';
import { h, clear, iconLabel, button, panel, svgIcon } from '@ui/overlays/dom';
import { injectUiStyles } from '@ui/overlays/styles';
import { avatarChip } from './avatar';
import { createKeeperProfile } from './defaults';
import { doorFrame, prefersStillness } from './frontDoor';
import { createLookPicker } from './lookPicker';
import { createKeeperPreview, type KeeperPreviewApi } from '@world/keeperPreview';
import { feel } from '@tuning/index';

export interface LobbyDeps {
  saveStore: SaveStore;
  audio: AudioPromptService;
  clock: { nowUtcMs(): number };
  formatMoney: (minor: Minor) => string;
  onPlay: (profile: Profile, destination?: 'egg-stall') => void;
  onWardrobe: (profile: Profile) => void;
  onSettings: (profile: Profile) => void;
  initialProfileId?: string;
  onParentArea: (profileId?: string, openPractice?: boolean) => void;
  /**
   * Quiet PWA install offer (`app.install.offer`) — appears under the farm
   * status card only when the orchestrator says it is available for a farm
   * with this many completed game-days (progress + captured browser prompt +
   * not declined this session). Fully declinable, never a wall.
   */
  installOffer?: {
    available(completedGameDays: number): boolean;
    accept(): void;
    decline(): void;
  };
  /**
   * Value for value: when the household's period is up, one quiet adult line
   * in the child's lobby pointing at the grown-ups' area. Never a wall, never
   * a badge on the Play button, and nothing about it stops anyone playing.
   */
  settleNotice?: {
    due(): boolean;
    open(): void;
  };
}

export interface LobbyApi {
  el: HTMLElement;
  /** Reload profiles and re-render (call on every return to the lobby). */
  refresh(): Promise<void>;
  destroy(): void;
}

export function createLobby(deps: LobbyDeps): LobbyApi {
  injectUiStyles();
  const el = h('div', 'la-screen la-ui');
  // One gate picture and one sign for the lobby's life: each screen only
  // rewrites the sign's paper, so the picture never reloads or jumps.
  const door = doorFrame(deps.audio);
  el.appendChild(door.el);
  let selected: Profile | null = null;
  // A double-tapped Play must hand over exactly ONE session launch; the flag
  // resets when the lobby re-renders (i.e. on every return to it).
  let launching = false;
  let pickerVersion = 0;
  // A new keeper being made: what has been typed and chosen so far survives a
  // visit to the look step and back.
  let draft: { name: string; farm: string; look: KeeperLook | undefined } | null = null;
  let lookPreview: KeeperPreviewApi | null = null;
  const dropLookPreview = (): void => {
    lookPreview?.destroy();
    lookPreview = null;
  };

  function launch(profile: Profile, destination?: 'egg-stall'): void {
    if (launching || selected?.profileId !== profile.profileId) return;
    launching = true;
    deps.onPlay(profile, destination);
  }

  async function refresh(): Promise<void> {
    launching = false;
    const profiles = await deps.saveStore.listProfiles();
    if (profiles.length === 0) {
      draft = null;
      renderCreateFlow(true);
      return;
    }
    if (selected) {
      selected = profiles.find((p) => p.profileId === selected?.profileId) ?? profiles[0] ?? null;
    } else {
      selected = profiles.find(p => p.profileId === deps.initialProfileId) ?? profiles[0] ?? null;
    }
    await renderPicker(profiles);
  }

  // ——— Profile picker + status card ———
  async function renderPicker(profiles: readonly Profile[]): Promise<void> {
    const version = ++pickerVersion;
    dropLookPreview();
    // The keepers' name tags hang on the welcome sign at the farm gate.
    const sign = door.paper;
    clear(sign);
    door.el.classList.add('la-door--picker');
    // The chosen keeper's own reduced-motion setting holds here too.
    door.el.classList.toggle('la-door--still', selected?.settings.reducedMotion === true);
    sign.appendChild(iconLabel({ key: 'shell.lobby.whoIsPlaying', tag: 'h2', audio: deps.audio }));

    const grid = h('div', 'la-door__tags');
    for (const profile of profiles) {
      const card = h('button', 'la-tag');
      card.type = 'button';
      card.setAttribute('aria-pressed', String(profile.profileId === selected?.profileId));
      const tick = h('span', 'la-tag__tick');
      tick.appendChild(svgIcon('tick-circle', 20));
      card.appendChild(tick);
      card.appendChild(avatarChip(profile.avatarSeed, undefined, profile.keeperLook));
      card.appendChild(h('span', 'la-tag__name', profile.displayName));
      card.appendChild(h('span', 'la-tag__farm', profile.farmName));
      card.addEventListener('click', () => {
        selected = profile;
        void renderPicker(profiles);
      });
      grid.appendChild(card);
    }
    const newCard = h('button', 'la-tag la-tag--new');
    newCard.type = 'button';
    newCard.appendChild(iconLabel({ key: 'shell.lobby.newKeeper', audio: deps.audio }));
    newCard.addEventListener('click', () => {
      draft = null;
      renderCreateFlow(false);
    });
    deps.audio.attachHoldToHear(newCard, 'shell.lobby.newKeeper');
    grid.appendChild(newCard);
    sign.appendChild(grid);

    if (selected) {
      const profile = selected;
      const status = await statusCard(profile);
      if (version !== pickerVersion) return;
      sign.appendChild(status);

      const play = button({
        key: 'shell.lobby.play',
        kind: 'primary',
        audio: deps.audio,
        onPress: () => launch(profile),
      });
      sign.appendChild(play);

      const secondary = h('div', 'la-door__quiet');
      secondary.appendChild(
        button({
          key: 'shell.lobby.wardrobe',
          kind: 'quiet',
          audio: deps.audio,
          onPress: () => {
            if (selected) deps.onWardrobe(selected);
          },
        }),
      );
      secondary.appendChild(
        button({
          key: 'shell.lobby.settings',
          kind: 'quiet',
          audio: deps.audio,
          onPress: () => {
            if (selected) deps.onSettings(selected);
          },
        }),
      );
      secondary.appendChild(
        button({
          key: 'shell.lobby.parentArea',
          kind: 'quiet',
          audio: deps.audio,
          onPress: () => deps.onParentArea(profile.profileId),
        }),
      );
      sign.appendChild(secondary);

      if (deps.settleNotice?.due()) {
        const notice = deps.settleNotice;
        const row = h('div', 'la-row la-quiet-line');
        row.appendChild(iconLabel({ key: 'shell.lobby.settleDue', audio: deps.audio }));
        row.appendChild(
          button({
            key: 'shell.lobby.settleOpen',
            kind: 'quiet',
            audio: deps.audio,
            onPress: () => notice.open(),
          }),
        );
        sign.appendChild(row);
      }
    }
  }

  async function statusCard(profile: Profile): Promise<HTMLElement> {
    const card = panel('la-stack');
    let world: WorldSave | null = null;
    try {
      world = await deps.saveStore.loadWorld(profile.profileId);
    } catch {
      world = null; // a fresh farm renders below; recovery is persistence's job
    }
    card.appendChild(h('h3', undefined, profile.farmName));
    const row = h('div', 'la-row');
    if (world) {
      row.appendChild(
        iconLabel({ key: 'shell.lobby.day', slots: { day: farmDayForVisit(world, deps.clock.nowUtcMs()) }, audio: deps.audio }),
      );
      const walletChip = h('span', 'la-price-chip', deps.formatMoney(world.wallet.balanceMinor));
      deps.audio.attachHoldToHear(walletChip, 'hud.wallet');
      row.appendChild(walletChip);
      row.appendChild(
        iconLabel({
          key: 'shell.lobby.stars',
          slots: { stars: world.reputationStars },
          audio: deps.audio,
        }),
      );
      row.appendChild(
        iconLabel({
          key: 'shell.lobby.animals',
          slots: { count: world.animals.length },
          audio: deps.audio,
        }),
      );
    } else {
      row.appendChild(iconLabel({ key: 'shell.lobby.newFarm', audio: deps.audio }));
    }
    card.appendChild(row);
    const stall = world?.eggStall;
    if (stall && (stall.stage === 'signed' || stall.stage === 'packed') &&
        (world?.dayState.resumePoint?.kind !== 'minigame' || world.dayState.resumePoint.project === 'egg-stall')) {
      const project = h('div', 'la-row');
      project.append(iconLabel({key: 'project.' + stall.sign, audio: deps.audio}),
        button({key: 'project.' + stall.stage, kind: 'secondary', audio: deps.audio,
          onPress: () => launch(profile, 'egg-stall')}));
      card.append(project);
    } else if (world && stall && (stall.stage === 'stocked' || stall.stage === 'collected')) {
      const project = h('div', 'la-stack');
      project.append(
        iconLabel({key: 'project.' + stall.sign, audio: deps.audio, tag:'h3'}),
        iconLabel({key: stall.stage === 'collected' ? 'project.thanks' : stockedStallNote(world.dayState), audio: deps.audio, tag:'p'}),
      );
      if (stall.stage === 'collected' && world.dayState.resumePoint?.kind !== 'minigame') {
        project.append(button({key:'project.stocked', kind:'secondary', audio:deps.audio, onPress:() => launch(profile, 'egg-stall')}));
      }
      card.append(project);
    }

    // Quiet install offer — only with real progress behind it (≥ the tuned
    // number of completed game-days) and a captured browser prompt.
    const completedDays = world?.daysCompleted ?? world?.totalsHistory.length ?? 0;
    if (world && deps.installOffer?.available(completedDays)) {
      const offer = deps.installOffer;
      const offerRow = h('div', 'la-row la-install-offer');
      offerRow.appendChild(
        button({
          key: 'app.install.offer',
          kind: 'quiet',
          audio: deps.audio,
          onPress: () => {
            offer.accept();
            offerRow.remove();
          },
        }),
      );
      offerRow.appendChild(
        button({
          key: 'app.install.notNow',
          kind: 'quiet',
          audio: deps.audio,
          onPress: () => {
            offer.decline();
            offerRow.remove();
          },
        }),
      );
      card.appendChild(offerRow);
    }
    return card;
  }

  // ——— Create-profile flow: name + farm name only ———
  function renderCreateFlow(firstLaunch: boolean): void {
    pickerVersion++;
    dropLookPreview();
    const mine = (draft ??= { name: '', farm: t('shell.create.farmDefault'), look: undefined });
    // The welcome sign at the farm gate, with room on it for a new keeper.
    const form = door.paper;
    clear(form);
    door.el.classList.remove('la-door--picker');
    form.appendChild(iconLabel({ key: 'shell.create.title', tag: 'h2', audio: deps.audio }));

    const nameLabel = h('label', 'la-field');
    nameLabel.appendChild(iconLabel({ key: 'shell.create.nameAsk', audio: deps.audio }));
    const nameInput = h('input', 'la-input');
    nameInput.type = 'text';
    nameInput.maxLength = 24;
    nameInput.placeholder = t('shell.create.namePlaceholder');
    nameInput.autocomplete = 'off';
    nameInput.value = mine.name;
    nameInput.addEventListener('input', () => { mine.name = nameInput.value; });
    nameLabel.appendChild(nameInput);
    form.appendChild(nameLabel);

    const farmLabel = h('label', 'la-field');
    farmLabel.appendChild(iconLabel({ key: 'shell.create.farmAsk', audio: deps.audio }));
    const farmInput = h('input', 'la-input');
    farmInput.type = 'text';
    farmInput.maxLength = 32;
    farmInput.value = mine.farm;
    farmInput.addEventListener('input', () => { mine.farm = farmInput.value; });
    farmInput.autocomplete = 'off';
    farmLabel.appendChild(farmInput);
    form.appendChild(farmLabel);

    // Optional, free, and never in the way: Begin works as it always did.
    const lookRow = h('div', 'la-row la-door__look');
    if (mine.look) lookRow.appendChild(avatarChip(0, 40, mine.look));
    lookRow.appendChild(
      button({ key: 'shell.create.look', kind: 'secondary', audio: deps.audio, onPress: () => renderLookStep(firstLaunch) }),
    );
    form.appendChild(lookRow);

    const begin = button({
      key: 'shell.create.begin',
      kind: 'primary',
      audio: deps.audio,
      onPress: () => void create(),
    });
    const quiet = h('div', 'la-door__quiet');
    form.append(begin, quiet);
    quiet.append(button({
      key:'shell.create.practice', kind:'quiet', audio:deps.audio,
      onPress:() => void create(true),
    }));

    if (!firstLaunch) {
      quiet.appendChild(
        button({ key: 'common.action.back', kind: 'quiet', audio: deps.audio, onPress: () => void refresh() }),
      );
    }
    nameInput.focus({ preventScroll: true });

    async function create(openPractice = false): Promise<void> {
      if (launching) return; // double-tapped Begin must not create/launch twice
      launching = true;
      try {
        const displayName = nameInput.value.trim() || t('shell.create.namePlaceholder');
        const farmName = farmInput.value.trim() || t('shell.create.farmDefault');
        const made = createKeeperProfile(displayName, farmName, deps.clock.nowUtcMs());
        const profile = mine.look ? { ...made, keeperLook: mine.look } : made;
        draft = null;
        await deps.saveStore.putProfile(profile);
        if (openPractice) deps.onParentArea(profile.profileId, true);
        else deps.onPlay(profile);
      } catch (err) {
        launching = false;
        throw err;
      }
    }
  }

  // ——— The optional look step: make the new keeper look like you ———
  function renderLookStep(firstLaunch: boolean): void {
    pickerVersion++;
    dropLookPreview();
    const mine = (draft ??= { name: '', farm: t('shell.create.farmDefault'), look: undefined });
    const before = mine.look;
    let choice = before;
    const form = door.paper;
    clear(form);
    door.el.classList.remove('la-door--picker');
    form.appendChild(iconLabel({ key: 'shell.create.look', tag: 'h2', audio: deps.audio }));
    form.appendChild(iconLabel({ key: 'shell.look.note', tag: 'p', audio: deps.audio }));

    const stage = h('div', 'la-door__lookstage');
    const left = h('div', 'la-stack la-door__lookview');
    try {
      lookPreview = createKeeperPreview({
        reducedMotion: prefersStillness(),
        sizePx: feel.keeperLook.stepPreviewPx,
        look: before,
      });
      left.appendChild(lookPreview.el);
    } catch {
      // No WebGL: the choices still work, and the little face below shows them.
    }
    if (lookPreview && prefersStillness()) {
      const turn = h('div', 'la-row');
      turn.append(
        button({ key: 'shell.wardrobe.turnLeft', kind: 'quiet', audio: deps.audio, onPress: () => lookPreview?.turnBy(Math.PI / 4) }),
        button({ key: 'shell.wardrobe.turnRight', kind: 'quiet', audio: deps.audio, onPress: () => lookPreview?.turnBy(-Math.PI / 4) }),
      );
      left.appendChild(turn);
    }
    const face = h('div', 'la-door__lookface');
    const drawFace = (): void => {
      clear(face);
      face.appendChild(avatarChip(0, 48, choice));
    };
    if (!lookPreview) drawFace();
    left.appendChild(face);
    stage.append(
      left,
      createLookPicker({
        look: before,
        audio: deps.audio,
        onChange: (look) => {
          choice = look;
          lookPreview?.setLook(look);
          if (!lookPreview) drawFace();
        },
      }).el,
    );
    form.appendChild(stage);
    form.appendChild(iconLabel({ key: 'shell.create.lookNote', tag: 'p', audio: deps.audio, className: 'la-quiet-line' }));

    const back = (): void => {
      dropLookPreview();
      renderCreateFlow(firstLaunch);
    };
    const done = button({
      key: 'shell.create.lookDone',
      kind: 'primary',
      audio: deps.audio,
      onPress: () => {
        mine.look = choice;
        back();
      },
    });
    const quiet = h('div', 'la-door__quiet');
    quiet.appendChild(button({ key: 'shell.create.lookSkip', kind: 'quiet', audio: deps.audio, onPress: back }));
    form.append(done, quiet);
  }

  return {
    el,
    refresh,
    destroy() {
      dropLookPreview();
      el.remove();
    },
  };
}
