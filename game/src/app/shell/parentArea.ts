/**
 * Parent area — gated by an `AdultGate` (spec §6.1: the port that proves a
 * grown-up is present, PIN today, a verified-adult credential later). Entry itself is never this
 * module's business — it asks `deps.gate.prove('data')` and either renders
 * or backs out. Inside: profiles management, the value-for-value panels
 * (standing amount, currency, period, settling up — see ./valueForValue),
 * session-length guidance TEXT (advice), the one limit a grown-up may set —
 * how long the farm stays open after the day's jobs (N-78, ./parent/playtimePanel) —
 * audio/reading
 * support settings for the selected child, a plain-language ParentSummary
 * per child (spec §17 tone — secure/growing, no scores, no comparisons, no
 * ages, no speed), and data controls. Quiet adult styling (style guide §6):
 * same palette, denser text allowed, no game chrome.
 *
 * "Change PIN" (in the data pane) is the one place this module still calls
 * `renderPinGate` directly: it is not proving presence (the grown-up is
 * already inside the gate) but administering the PIN itself — forcing the
 * first-use "set a new PIN" path even though a hash already exists, which
 * `AdultGate.prove` has no vocabulary for. It reuses the same shared pad the
 * gate wraps, so there is still exactly one implementation of the pad.
 */

import type {
  CurrencyDef,
  EvidenceRecord,
  Minor,
  ParentSummary,
  Profile,
  ProfileId,
  ValuePledge,
} from '@core/types';
import type { AudioPromptService, SaveStore } from '@core/ports';
import { sessionsInLastDays } from '@core/session/playHistory';
import { feel } from '@tuning/index';
import { h, clear, iconLabel, button, toggleRow, panel } from '@ui/overlays/dom';
import { injectUiStyles } from '@ui/overlays/styles';
import { createValueForValue } from './valueForValue';
import { createPracticeGroup, type RegisterPort } from './parent/practiceGroup';
import { createMathsMap, type TablePracticeSetting } from './parent/mathsMap';
import { renderWeeklyNote } from './parent/weeklyNote';
import { deviceCheckPanel } from './parent/deviceCheckPanel';
import type { DeviceCheck } from '../deviceCheck';
import { t } from '@content/strings';
import { createTimePanel } from './parent/timePanel';
import { createPurchasesPanel } from './parent/purchasesPanel';
import { createProgressPanel } from './parent/progressPanel';
import { createPlaytimePanel, type PlaytimeSettingPort } from './parent/playtimePanel';
import { renderPinGate } from './pinPad';
import type { AdultGate, ShellMetaStore } from './ports';

export interface ParentAreaDeps {
  files?: import('../backup/snapshot').BackupStore;
  openFiles?: boolean;
  deviceCheck?: DeviceCheck;
  saveStore: SaveStore;
  meta: ShellMetaStore;
  audio: AudioPromptService;
  /**
   * Proves a grown-up is present before anything inside renders. The pad
   * itself (and first-run "no PIN yet" setup) lives entirely behind this —
   * parentArea never touches `renderPinGate` for entry, only for the
   * already-inside "change PIN" action (see module doc comment).
   */
  gate: AdultGate;
  currencies: readonly CurrencyDef[];
  /**
   * The shell's display-currency formatter (GBP minor in, formatted text
   * out — @app/shell/displayMoney). Feeds the purchases panel's price chips
   * and wallet total; no new money computation happens in parentArea.
   */
  formatMoney: (amountMinor: Minor) => string;
  group?: RegisterPort;
  openGroup?: boolean;
  tablePractice?: TablePracticeSetting;
  /** Each keeper's playtime after the jobs (N-78), on their own save. */
  playtime?: PlaytimeSettingPort;
  mathsRecords?: (profileId: ProfileId) => AsyncIterable<EvidenceRecord>;
  journeys?: (id: ProfileId) => Promise<import('../adventures/state').JourneyLog | null>;
  weeklyRecords?: (profileId: ProfileId) => Promise<EvidenceRecord[]>;
  /** From the learner model: LearnerModel.summariseProgress per child. */
  summariseProgress: (profileId: ProfileId) => Promise<ParentSummary | null>;
  /** The household's value-for-value note (orchestrator owns the live copy). */
  getPledge: () => ValuePledge;
  setPledge: (next: ValuePledge) => void | Promise<void>;
  nowUtc: () => number;
  /** Routes to the lobby's create-profile flow (name + farm name only). */
  onCreateProfile: () => void;
  initialProfileId?: ProfileId;
  openPractice?: boolean;
  onBack: (profileId?: ProfileId) => void;
  /**
   * Opens the AI settings screen. The caller (game.ts) is
   * responsible for proving presence again via `gate.prove('ai-settings')`
   * before this fires — parentArea's own `gate.prove('data')` at entry does
   * not carry over, only the navigation callback does.
   */
  onOpenAiSettings: () => void;
}

export interface ParentAreaApi {
  el: HTMLElement;
  destroy(): void;
}

export function createParentArea(deps: ParentAreaDeps): ParentAreaApi {
  injectUiStyles();
  const el = h('div', 'la-screen la-ui la-grownups');

  let register: ReturnType<typeof createPracticeGroup> | undefined;
  // ——— Entry, via the AdultGate (spec §6.1). Whatever proves presence —
  // today's PIN pad, tomorrow's credential — lives entirely behind `gate.prove`;
  // this module only ever reacts to true/false. A decline (wrong PIN,
  // cancelled) leaves the parent area the same way it always has: back out.
  void (async () => {
    const proven = await deps.gate.prove('data');
    if (proven) {
      void renderInside();
    } else {
      deps.onBack();
    }
  })();

  // ——— "Change PIN" (data pane, already inside the gate) — administers the
  // PIN itself rather than proving presence, so it calls the shared pad
  // (./pinPad) directly with a null hash to force the set-a-new-PIN path.
  function showChangePin(): void {
    register?.destroy();
    renderPinGate(
      el,
      null,
      {
        meta: deps.meta,
        audio: deps.audio,
        onSuccess: () => void renderInside(),
        onCancel: deps.onBack,
      },
      'parent.gate.setPin',
    );
  }

  // ——— Inside the gate ———
  let startWithFiles = !!deps.openFiles;
  async function renderInside(initial = deps.initialProfileId): Promise<void> {
    clear(el);
    const profiles = [...await deps.saveStore.listProfiles()];
    let selected: Profile | null = profiles.find(p => p.profileId === initial) ?? profiles[0] ?? null;
    // Assigned once the value panels exist, below — the profile list is
    // rendered before them and has to be able to poke them afterwards.
    let refreshValueForValue = (): void => {};

    const header = h('header', 'la-row');
    header.appendChild(iconLabel({ key: 'parent.gate.title', tag: 'h2', audio: deps.audio }));
    header.appendChild(
      button({ key: 'common.action.back', kind: 'quiet', audio: deps.audio, onPress: () => deps.onBack(selected?.profileId) }),
    );
    el.appendChild(header);

    // — Profiles —
    const profilesPane = panel('la-stack');
    profilesPane.appendChild(iconLabel({ key: 'parent.section.profiles', tag: 'h3', audio: deps.audio }));
    const profileList = h('div', 'la-stack');
    profilesPane.appendChild(profileList);

    const renderProfiles = (): void => {
      clear(profileList);
      for (const profile of profiles) {
        const row = h('div', 'la-setting-row');
        const name = h('button', 'la-btn la-btn--quiet', profile.displayName);
        name.type = 'button';
        if (profile.profileId === selected?.profileId) name.classList.add('la-card--selected');
        name.addEventListener('click', () => void showKeeper(profile));
        row.appendChild(name);

        const actions = h('div', 'la-row');
        actions.appendChild(
          button({
            key: 'parent.profiles.rename',
            kind: 'quiet',
            audio: deps.audio,
            onPress: () => renderRename(row, profile),
          }),
        );
        actions.appendChild(
          button({
            key: 'parent.profiles.delete',
            kind: 'quiet',
            audio: deps.audio,
            onPress: () => renderDeleteConfirm(row, profile),
          }),
        );
        row.appendChild(actions);
        profileList.appendChild(row);
      }
    };

    function renderRename(row: HTMLElement, profile: Profile): void {
      const editor = h('div', 'la-row');
      const input = h('input', 'la-input');
      input.type = 'text';
      input.maxLength = 24;
      input.value = profile.displayName;
      editor.appendChild(input);
      editor.appendChild(
        button({
          key: 'parent.profiles.renameSave',
          kind: 'secondary',
          audio: deps.audio,
          onPress: () => {
            void (async () => {
              const displayName = input.value.trim();
              if (displayName) {
                const updated: Profile = { ...profile, displayName };
                await deps.saveStore.putProfile(updated);
                const idx = profiles.findIndex((p) => p.profileId === profile.profileId);
                if (idx >= 0) profiles[idx] = updated;
                if (selected?.profileId === profile.profileId) void showKeeper(updated);
                register?.refresh();
              }
              renderProfiles();
            })();
          },
        }),
      );
      row.replaceChildren(editor);
      input.focus();
    }

    function renderDeleteConfirm(row: HTMLElement, profile: Profile): void {
      // Destructive action requires an explicit confirm (brief D11).
      const confirm = h('div', 'la-stack');
      confirm.appendChild(
        iconLabel({
          key: 'parent.profiles.deleteConfirm',
          slots: { name: profile.displayName },
          audio: deps.audio,
          tag: 'p',
        }),
      );
      confirm.appendChild(iconLabel({ key: 'parent.data.deleteNote', audio: deps.audio, tag: 'p', className: 'la-quiet-line' }));
      const buttons = h('div', 'la-row');
      buttons.appendChild(
        button({
          key: 'parent.profiles.deleteYes',
          kind: 'secondary',
          audio: deps.audio,
          onPress: () => {
            void (async () => {
              // Cascades: world save, learner state, item states, evidence.
              await deps.saveStore.deleteProfile(profile.profileId);
              const idx = profiles.findIndex((p) => p.profileId === profile.profileId);
              if (idx >= 0) profiles.splice(idx, 1);
              void showKeeper(selected?.profileId === profile.profileId ? profiles[0] ?? null : selected);
              register?.refresh();
            })();
          },
        }),
      );
      buttons.appendChild(
        button({
          key: 'parent.profiles.deleteNo',
          kind: 'secondary',
          audio: deps.audio,
          onPress: () => renderProfiles(),
        }),
      );
      confirm.appendChild(buttons);
      row.replaceChildren(confirm);
    }

    renderProfiles();
    profilesPane.appendChild(
      button({
        key: 'parent.profiles.create',
        kind: 'secondary',
        audio: deps.audio,
        onPress: deps.onCreateProfile,
      }),
    );
    el.appendChild(profilesPane);

    // — Pocket money, settling up, and (last) why this is free —
    // This subsumes the old standalone display-currency picker: the currency
    // you would HAND OVER in and the currency the farm SHOWS are one choice,
    // so there is exactly one control for it (inside the pocket-money panel).
    // "Why this is free" is appended further down, after the child's own
    // sections: our ask should be found, not pushed.
    const valueForValue = createValueForValue({
      audio: deps.audio,
      currencies: deps.currencies,
      getPledge: deps.getPledge,
      setPledge: deps.setPledge,
      onCurrencyChange: (code) => deps.meta.setDisplayCurrency(code),
      childName: () => selected?.displayName ?? null,
      nowUtc: deps.nowUtc,
    });
    refreshValueForValue = () => valueForValue.refresh();

    // — Session guidance (advice) —
    const sessionPane = panel('la-stack');
    sessionPane.appendChild(iconLabel({ key: 'parent.section.session', tag: 'h3', audio: deps.audio }));
    sessionPane.appendChild(iconLabel({ key: 'parent.session.guidance', tag: 'p', audio: deps.audio }));
    el.appendChild(sessionPane);

    // — Playtime after the jobs (N-78): the selected keeper's own setting —
    const playtimePanel = deps.playtime ? createPlaytimePanel({ ...deps.playtime, audio: deps.audio }) : null;
    if (playtimePanel) el.appendChild(playtimePanel.el);
    async function renderPlaytime(): Promise<void> {
      await playtimePanel?.render(selected);
    }
    await renderPlaytime();

    // — Audio & reading support (edits the selected child's preferences) —
    const supportPane = panel('la-stack');
    el.appendChild(supportPane);
    async function renderSupport(): Promise<void> {
      clear(supportPane);
      supportPane.appendChild(iconLabel({ key: 'parent.section.support', tag: 'h3', audio: deps.audio }));
      supportPane.appendChild(iconLabel({ key: 'parent.support.hint', tag: 'p', className: 'la-quiet-line', audio: deps.audio }));
      const child = selected;
      if (!child) return;
      supportPane.appendChild(
        iconLabel({ key: 'parent.progress.child', slots: { name: child.displayName }, tag: 'p', audio: deps.audio }),
      );
      const write = (patch: Partial<Profile['settings']>): void => {
        const updated: Profile = { ...child, settings: { ...child.settings, ...patch } };
        void deps.saveStore.putProfile(updated);
        const idx = profiles.findIndex((p) => p.profileId === child.profileId);
        if (idx >= 0) profiles[idx] = updated;
        selected = updated;
      };
      supportPane.appendChild(
        toggleRow({
          key: 'settings.speech',
          value: child.settings.instructionSpeech,
          audio: deps.audio,
          onChange: (v) => write({ instructionSpeech: v }),
        }),
      );
      supportPane.appendChild(
        toggleRow({
          key: 'settings.captions',
          value: child.settings.captions,
          audio: deps.audio,
          onChange: (v) => write({ captions: v }),
        }),
      );
      supportPane.appendChild(
        toggleRow({
          key: 'settings.easierReading',
          value: child.settings.easierReading,
          audio: deps.audio,
          onChange: (v) => write({ easierReading: v }),
        }),
      );
    }
    await renderSupport();

    // — Time, purchases and progress: the three "showing it" panels for the
    // selected child, each its own module under ./parent.
    // `renderChildDetail` is the one place that loads the child's WorldSave
    // (playHistory/purchaseLog live there — C1/C2) and the learner summary,
    // then hands plain data to each panel; the panels themselves do no I/O.
    const timePanel = createTimePanel({ audio: deps.audio });
    const purchasesPanel = createPurchasesPanel({ audio: deps.audio, formatMoney: deps.formatMoney });
    const progressPanel = createProgressPanel({ audio: deps.audio });

    const weeklyPane = panel('la-stack');
    const mathsPane = h('div');
    // Keep the selected keeper's examples close to their name, even on
    // devices where nobody has opened a farm or set up pocket money.
    profilesPane.after(weeklyPane, mathsPane, progressPanel.el, timePanel.el);
    el.append(purchasesPanel.el, valueForValue.pocketPane, valueForValue.settlePane);
    let detailVersion = 0;
    async function renderChildDetail(): Promise<void> {
      const version = ++detailVersion;
      weeklyPane.replaceChildren();
      progressPanel.render(null);
      const child = selected;
      mathsPane.replaceChildren();
      if (child && deps.mathsRecords) {
        const map = createMathsMap(child, deps.mathsRecords, deps.nowUtc, deps.tablePractice);
        mathsPane.append(map);
        if (version === 1 && deps.openPractice) {
          map.open = true;
          map.querySelector('summary')?.focus();
        }
      }
      const [save, journeys] = child
        ? await Promise.all([deps.saveStore.loadWorld(child.profileId), deps.journeys?.(child.profileId)])
        : [null, null];
      if (version !== detailVersion) return;
      timePanel.render(save?.playHistory, deps.nowUtc(), save?.playAggregates, journeys);
      purchasesPanel.render(save?.purchaseLog, save?.wallet.balanceMinor ?? 0);

      let summary: ParentSummary | null = null;
      if (child) {
        try {
          summary = await deps.summariseProgress(child.profileId);
        } catch {
          summary = null;
        }
      }
      if (summary) {
        // The learner model deliberately holds no session log — the visits
        // figure comes from the same playHistory the time panel reads.
        summary = {
          ...summary,
          sessionsThisWeek: sessionsInLastDays(
            save?.playHistory ?? [],
            feel.parentDetail.weekWindowDays,
            deps.nowUtc(),
          ),
        };
      }
      if (version !== detailVersion) return;
      progressPanel.render(summary);
      if (child && deps.weeklyRecords) {
        try {
          const rows = await deps.weeklyRecords(child.profileId);
          if (version === detailVersion) renderWeeklyNote(weeklyPane, child, rows, deps.nowUtc());
        } catch {
          if (version === detailVersion) weeklyPane.textContent = 'The weekly note could not be loaded. Open this keeper again to retry.';
        }
      }
    }
    async function showKeeper(keeper: Profile | null, focusNote = false): Promise<void> {
      selected = keeper;
      renderProfiles();
      refreshValueForValue();
      await Promise.all([renderSupport(), renderPlaytime(), renderChildDetail()]);
      if (focusNote && selected?.profileId === keeper?.profileId) {
        const heading = weeklyPane.querySelector('h3') ?? weeklyPane;
        heading.tabIndex = -1;
        heading.focus();
        heading.scrollIntoView?.({block: 'start'});
      }
    }
    if (deps.group && deps.weeklyRecords) {
      register = createPracticeGroup({
        ...deps.group,
        async write(group, keepers) {
          await deps.group!.write(group, keepers);
          profiles.push(...keepers);
          if (!selected && keepers[0]) void showKeeper(keepers[0]);
          else renderProfiles();
        },
        selectedKeeper: () => selected?.profileId,
        openKeeper(id) {
          const keeper = profiles.find(p => p.profileId === id);
          if (keeper) void showKeeper(keeper, true);
        },
        records: deps.weeklyRecords, profiles: () => deps.saveStore.listProfiles(), now: deps.nowUtc,
      });
      el.insertBefore(register.el, profilesPane);
      if (deps.openGroup || !profiles.length) {
        register.el.open = true;
        register.el.querySelector('summary')?.focus();
      }
    }
    await renderChildDetail();

    const guides = panel('la-stack');
    guides.append(iconLabel({ key: 'parent.sheets.title', tag: 'h3', audio: deps.audio }));
    for (const [path, title] of [
      ['first-visits.html', 'parent.sheets.first'],
      ['market-day.html', 'parent.sheets.market'],
      ['village-lunch.html', 'parent.sheets.lunch'],
      ['field-notes.html', 'parent.sheets.notes'],
    ] as const) {
      const link = h('a', undefined, t(title));
      link.href = './family/' + path;
      link.target = '_blank';
      link.rel = 'noopener';
      guides.append(link);
    }
    el.append(guides);
    const device = deps.deviceCheck && deviceCheckPanel(deps.deviceCheck, deps.audio, deps.saveStore);
    if (device) el.append(device);

    // — AI features (optional, off by default; screen itself is PIN/AdultGate
    // gated a second time — see onOpenAiSettings doc comment) —
    const aiPane = panel('la-stack');
    aiPane.appendChild(iconLabel({ key: 'parent.section.ai', tag: 'h3', audio: deps.audio }));
    aiPane.appendChild(
      iconLabel({ key: 'parent.ai.hint', tag: 'p', className: 'la-quiet-line', audio: deps.audio }),
    );
    aiPane.appendChild(
      button({
        key: 'parent.ai.open',
        kind: 'secondary',
        audio: deps.audio,
        onPress: deps.onOpenAiSettings,
      }),
    );
    el.appendChild(aiPane);

    // — Data —
    const dataPane = panel('la-stack');
    dataPane.appendChild(iconLabel({ key: 'parent.section.data', tag: 'h3', audio: deps.audio }));
    dataPane.appendChild(iconLabel({ key: 'parent.data.hint', tag: 'p', audio: deps.audio }));
    dataPane.appendChild(iconLabel({ key: 'parent.data.deleteNote', tag: 'p', className: 'la-quiet-line', audio: deps.audio }));
    // — Change PIN —
    dataPane.appendChild(
      button({
        key: 'parent.pin.change',
        kind: 'quiet',
        audio: deps.audio,
        onPress: () => showChangePin(),
      }),
    );
    el.appendChild(dataPane);

    // — Why this is free (last on purpose: found, not pushed) —
    el.appendChild(valueForValue.freePane);

    // Navigate within the proven area without a URL, a reload or a second
    // editor. Each target is the live panel for the currently chosen keeper.
    const sections = h('nav', 'la-sections');
    sections.id = 'grownup-sections';
    sections.setAttribute('aria-label', t('parent.jump.show'));
    const jump = button({ key: 'parent.jump.show', kind: 'quiet', audio: deps.audio,
      onPress: () => setOpen(!!sections.hidden) });
    jump.setAttribute('aria-controls', sections.id);
    function setOpen(open: boolean) {
      sections.hidden = !open;
      jump.setAttribute('aria-expanded', String(open));
      if (open) {
        for (const button of sections.querySelectorAll<HTMLButtonElement>('[data-needs-keeper]')) {
          button.disabled = !selected;
        }
        el.scrollTop = 0;
        sections.querySelector('button')?.focus({ preventScroll: true });
      }
    }
    setOpen(false);
    header.querySelector('button')?.before(jump);
    header.after(sections);
    function link(name: string, pane: HTMLElement) {
      const shortcut = button({ key: 'parent.jump.' + name, kind: 'quiet', audio: deps.audio, onPress: () => {
        setOpen(false);
        const details = pane.matches('details') ? pane : pane.querySelector('details');
        if (details instanceof HTMLDetailsElement) details.open = true;
        const heading = pane.querySelector<HTMLElement>('summary,h3,h2') ?? pane;
        if (heading.tagName !== 'SUMMARY') heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
        pane.scrollIntoView?.({ block: 'start' });
      } });
      if (pane === weeklyPane || pane === mathsPane) shortcut.dataset.needsKeeper = '';
      sections.append(shortcut);
    }
    link('keepers', profilesPane);
    if (register) link('group', register.el);
    if (deps.weeklyRecords) link('week', weeklyPane);
    if (deps.mathsRecords) link('maths', mathsPane);
    link('time', timePanel.el);
    link('support', supportPane);
    link('money', purchasesPanel.el);
    link('sheets', guides);
    if (device) link('device', device);
    link('data', dataPane);
    sections.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      jump.focus();
    });

    // No file action, including restoring to an empty browser, can run
    // until the same adult gate has been passed. The code is never spoken.
    if (deps.files) {
      const store = deps.files;
      const open = button({ key: 'parent.files.open', kind: 'secondary', audio: deps.audio,
        onPress: () => void showFiles() });
      profilesPane.append(open);
      async function showFiles() {
        if (open.disabled) return;
        open.disabled = true;
        try {
          const { keeperFiles } = await import('../backup');
          if (!open.isConnected) return;
          const files = keeperFiles({
            store, selected, profiles, nowUtc: deps.nowUtc, audio: deps.audio,
            close: id => { el.scrollTop = 0; void renderInside(id ?? selected?.profileId); },
          });
          register?.destroy();
          el.replaceChildren(files);
          el.scrollTop = 0;
          files.querySelector('h2')?.focus();
        } catch {
          open.disabled = false;
          profilesPane.append(h('p', '', t('parent.files.error')));
        }
      }
      if (startWithFiles) {
        startWithFiles = false;
        await showFiles();
      }
    }
  }

  return {
    el,
    destroy() {
      register?.destroy();
      el.remove();
    },
  };
}
