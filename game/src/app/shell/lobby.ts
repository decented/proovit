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
import { createLookPicker, type LookPickerApi } from './lookPicker';
import { feel } from '@tuning/index';

export interface LobbyDeps {
  saveStore: SaveStore;
  audio: AudioPromptService;
  clock: { nowUtcMs(): number };
  formatMoney: (minor: Minor) => string;
  startAt?: { id: string; name: string };
  countryside?: boolean;
  onWorlds?: (profile: Profile, destination?: string) => void;
  onEveryday?: () => void;
  onGroup?: () => void;
  onRestore?: () => void;
  groups?: () => Promise<readonly { id: string; name: string; keeperIds: readonly string[] }[]>;
  onPlay: (profile: Profile, destination?: 'egg-stall') => void;
  onWardrobe: (profile: Profile) => void;
  onSettings: (profile: Profile) => void;
  initialProfileId?: string;
  /** Visible on the picker after the browser failed to start the farm. */
  graphicsUnavailable?: boolean;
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
  const door = doorFrame(deps.audio, '', deps.startAt?.id);
  el.appendChild(door.el);
  let selected: Profile | null = null;
  function everydayLink(row: HTMLElement) {
    if (!deps.onEveryday) return;
    row.append(button({ key: 'desk.title', kind: 'quiet', audio: deps.audio, onPress: () => {
      if (launching) return;
      launching = true;
      deps.onEveryday?.();
    } }));
  }
  // A double-tapped Play must hand over exactly ONE session launch; the flag
  // resets when the lobby re-renders (i.e. on every return to it).
  let launching = false;
  const startLabel = deps.startAt ? { key: 'worlds.open', slots: { world: deps.startAt.name } } : { key: deps.countryside ? 'play.straight' : 'worlds.choose' };
  function enterWorlds(profile: Profile, destination?: string) {
    if (launching || selected?.profileId !== profile.profileId) return;
    launching = true;
    deps.onWorlds?.(profile, destination);
  }
  let pickerVersion = 0;
  let groups: Awaited<ReturnType<NonNullable<LobbyDeps['groups']>>> = [];
  let selectedGroup = '';
  // A new keeper being made: what has been typed and chosen so far survives a
  // visit to the look step and back.
  let draft: { name: string; farm: string; look: KeeperLook | undefined } | null = null;
  let lookPicker: LookPickerApi | null = null;
  const dropLookPicker = (): void => {
    lookPicker?.destroy();
    lookPicker = null;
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
    // Only names and membership are offered on a shared device. A damaged
    // or newer register must never lock anybody out of the game.
    groups = deps.groups ? (await deps.groups().catch(() => [])).filter(group => group.keeperIds.length) : [];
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
    dropLookPicker();
    // The keepers' name tags hang on the welcome sign at the farm gate.
    const sign = door.paper;
    clear(sign);
    door.el.classList.add('la-door--picker');
    // The chosen keeper's own reduced-motion setting holds here too.
    door.el.classList.toggle('la-door--still', selected?.settings.reducedMotion === true);
    sign.appendChild(iconLabel({ key: 'shell.lobby.whoIsPlaying', tag: 'h2', audio: deps.audio }));
    if (deps.graphicsUnavailable) {
      const warning = iconLabel({ key: 'shell.lobby.graphicsUnavailable', tag: 'p', audio: deps.audio });
      warning.setAttribute('role', 'alert');
      sign.appendChild(warning);
    }

    if (groups.length > 1 || (groups.length === 1 && groups[0]!.keeperIds.length < profiles.length)) {
      if (!groups.some(group => group.id === selectedGroup && group.keeperIds.includes(selected?.profileId ?? ''))) {
        selectedGroup = '';
      }
      const choose = h('select', 'la-input la-door__groups');
      choose.setAttribute('aria-label', t('shell.lobby.group'));
      const all = h('option', '', t('shell.lobby.all'));
      all.value = '';
      choose.append(all);
      for (const group of groups) {
        const option = h('option', '', group.name);
        option.value = group.id;
        choose.append(option);
      }
      choose.value = selectedGroup;
      choose.addEventListener('change', () => {
        selectedGroup = choose.value;
        const group = groups.find(g => g.id === selectedGroup);
        if (group && !group.keeperIds.includes(selected?.profileId ?? '')) {
          selected = profiles.find(p => group.keeperIds.includes(p.profileId)) ?? null;
        }
        void renderPicker(profiles);
        sign.querySelector<HTMLSelectElement>('.la-door__groups')?.focus({ preventScroll: true });
      });
      sign.append(choose);
    } else selectedGroup = '';

    const current = groups.find(group => group.id === selectedGroup);
    const grid = h('div', 'la-door__tags');
    for (const profile of profiles) {
      if (current && !current.keeperIds.includes(profile.profileId)) continue;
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
      if (!deps.startAt || deps.startAt.id === 'little-acres') {
        const status = await statusCard(profile);
        if (version !== pickerVersion) return;
        sign.appendChild(status);
      }

      const play = button({
        key: deps.startAt || deps.countryside ? 'worlds.choose' : 'shell.lobby.play',
        kind: deps.onWorlds ? 'secondary' : 'primary',
        audio: deps.audio,
        onPress: () => deps.countryside ? enterWorlds(profile,'catalogue') : deps.startAt ? enterWorlds(profile) : launch(profile),
      });
      if (deps.onWorlds) {
        const actions = h('div', 'la-door__destinations');
        actions.append(button({ ...startLabel, audio: deps.audio, kind: 'primary',
          onPress: () => enterWorlds(profile, deps.startAt?.id) }), play);
        sign.appendChild(actions);
      } else sign.appendChild(play);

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
      everydayLink(secondary);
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
    dropLookPicker();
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
    if (!deps.startAt || deps.startAt.id === 'little-acres') form.appendChild(farmLabel);

    // Optional, free, and never in the way: Begin works as it always did.
    const lookRow = h('div', 'la-row la-door__look');
    if (mine.look) lookRow.appendChild(avatarChip(0, 40, mine.look));
    lookRow.appendChild(
      button({ key: 'shell.create.look', kind: 'secondary', audio: deps.audio, onPress: () => renderLookStep(firstLaunch) }),
    );
    form.appendChild(lookRow);

    const begin = button({
      key: deps.startAt || deps.countryside ? 'worlds.choose' : 'shell.create.begin',
      kind: deps.onWorlds ? 'secondary' : 'primary',
      audio: deps.audio,
      onPress: () => void create(),
    });
    const quiet = h('div', 'la-door__quiet');
    if (deps.onWorlds) {
      const actions = h('div', 'la-door__destinations');
      actions.append(button({ ...startLabel, kind: 'primary', audio: deps.audio, onPress: () => void create(false, true) }), begin);
      form.append(actions, quiet);
    } else form.append(begin, quiet);
    quiet.append(button({
      key:'shell.create.practice', kind:'quiet', audio:deps.audio,
      onPress:() => void create(true),
    }));

    if (firstLaunch && deps.onGroup) {
      quiet.append(button({ key: 'shell.create.group', kind: 'quiet', audio: deps.audio, onPress: () => {
        if (launching) return;
        launching = true;
        deps.onGroup?.();
      } }));
    }
    if (firstLaunch && deps.onRestore) {
      quiet.append(button({ key: 'parent.files.first', kind: 'quiet', audio: deps.audio, onPress: () => {
        if (launching) return;
        launching = true;
        deps.onRestore?.();
      } }));
    }
    everydayLink(quiet);
    if (!firstLaunch) {
      quiet.appendChild(
        button({ key: 'common.action.back', kind: 'quiet', audio: deps.audio, onPress: () => void refresh() }),
      );
    }
    nameInput.focus({ preventScroll: true });

    async function create(openPractice = false, chooseWorld = false): Promise<void> {
      if (launching) return; // double-tapped Begin must not create/launch twice
      launching = true;
      try {
        const displayName = nameInput.value.trim() || t('shell.create.nameDefault');
        const farmName = farmInput.value.trim() || t('shell.create.farmDefault');
        const made = createKeeperProfile(displayName, farmName, deps.clock.nowUtcMs());
        const profile = mine.look ? { ...made, keeperLook: mine.look } : made;
        draft = null;
        await deps.saveStore.putProfile(profile);
        if (openPractice) deps.onParentArea(profile.profileId, true);
        else if ((chooseWorld || deps.startAt || deps.countryside) && deps.onWorlds) deps.onWorlds(profile, chooseWorld ? deps.startAt?.id : deps.countryside ? 'catalogue' : undefined);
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
    dropLookPicker();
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
    lookPicker = createLookPicker({
      look: before,
      audio: deps.audio,
      preview: { host: left, reducedMotion: prefersStillness(), sizePx: feel.keeperLook.stepPreviewPx },
      onChange: (look) => { choice = look; },
    });
    stage.append(left, lookPicker.el);
    form.appendChild(stage);
    form.appendChild(iconLabel({ key: 'shell.create.lookNote', tag: 'p', audio: deps.audio, className: 'la-quiet-line' }));

    const back = (): void => {
      dropLookPicker();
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
      dropLookPicker();
      el.remove();
    },
  };
}
