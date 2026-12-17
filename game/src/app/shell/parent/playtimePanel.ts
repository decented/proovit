/**
 * Playtime after the jobs (N-78) — the grown-ups' choice of how long the
 * farm stays open once the day's pen jobs are done, per keeper. Only here,
 * behind the grown-ups' gate; never in the child's own settings. The child
 * never sees the figure: the farm only turns to sunset and then night.
 *
 * Presentation only: the selected keeper's setting comes in through `read`
 * and goes out through `write` (the orchestrator owns the save I/O).
 */

import type { PlaytimeSetting, Profile, ProfileId } from '@core/types';
import type { AudioPromptService } from '@core/ports';
import { clampPlaytimeMinutes, playtimeMinutes } from '@core/session/evening';
import { t } from '@content/strings';
import { feel } from '@tuning/index';
import { button, clear, h, iconLabel, panel } from '@ui/overlays/dom';

export interface PlaytimeSettingPort {
  read(profileId: ProfileId): Promise<PlaytimeSetting | undefined>;
  write(profileId: ProfileId, setting: PlaytimeSetting): Promise<void>;
}

export interface PlaytimePanelDeps extends PlaytimeSettingPort {
  audio: AudioPromptService;
}

export interface PlaytimePanelApi {
  el: HTMLElement;
  render(child: Profile | null): Promise<void>;
}

const UNLIMITED = 'unlimited';
const OTHER = 'other';

export function createPlaytimePanel(deps: PlaytimePanelDeps): PlaytimePanelApi {
  const el = panel('la-stack la-playtime');
  let version = 0;

  async function render(child: Profile | null): Promise<void> {
    const mine = ++version;
    clear(el);
    el.append(iconLabel({ key: 'parent.section.evening', tag: 'h3', audio: deps.audio }));
    el.append(iconLabel({ key: 'parent.evening.explain', tag: 'p', audio: deps.audio }));
    el.append(iconLabel({ key: 'parent.evening.note', tag: 'p', className: 'la-quiet-line', audio: deps.audio }));
    if (!child) {
      el.append(iconLabel({ key: 'parent.evening.noKeeper', tag: 'p', className: 'la-quiet-line', audio: deps.audio }));
      return;
    }
    let current: number | null;
    try {
      current = playtimeMinutes(await deps.read(child.profileId));
    } catch {
      current = playtimeMinutes(undefined);
    }
    if (mine !== version) return;

    const { presetMinutes, defaultMinutes, minMinutes, maxMinutes } = feel.evening;
    const field = h('label', 'la-stack');
    field.append(h('span', undefined, t('parent.evening.label')));
    const select = h('select', 'la-input');
    select.name = 'playtime-after-jobs';
    const options: [string, string][] = [
      [UNLIMITED, t('parent.evening.unlimited')],
      ...presetMinutes.map((m): [string, string] => [
        String(m),
        t(m === defaultMinutes ? 'parent.evening.usual' : 'parent.evening.minutes', { minutes: m }),
      ]),
      [OTHER, t('parent.evening.other')],
    ];
    for (const [value, label] of options) {
      const option = h('option', undefined, label);
      option.value = value;
      select.append(option);
    }
    const isPreset = current !== null && (presetMinutes as readonly number[]).includes(current);
    select.value = current === null ? UNLIMITED : isPreset ? String(current) : OTHER;
    field.append(select);

    const other = h('div', 'la-stack');
    const otherLabel = h('label', 'la-stack');
    otherLabel.append(h('span', undefined, t('parent.evening.otherLabel', { min: minMinutes, max: maxMinutes })));
    const input = h('input', 'la-input');
    input.type = 'number';
    input.name = 'playtime-other-minutes';
    input.min = String(minMinutes);
    input.max = String(maxMinutes);
    input.step = '1';
    input.inputMode = 'numeric';
    input.value = String(current ?? defaultMinutes);
    otherLabel.append(input);
    other.append(otherLabel);

    const status = h('p', 'la-quiet-line');
    status.setAttribute('role', 'status');

    const save = async (setting: PlaytimeSetting): Promise<void> => {
      try {
        await deps.write(child.profileId, setting);
        if (mine === version) status.textContent = t('parent.evening.saved', { name: child.displayName });
      } catch {
        if (mine === version) status.textContent = '';
      }
    };
    other.append(
      button({
        key: 'parent.evening.save',
        kind: 'secondary',
        audio: deps.audio,
        onPress: () => {
          const minutes = clampPlaytimeMinutes(Number(input.value));
          input.value = String(minutes);
          void save({ minutes });
        },
      }),
    );
    const showOther = (): void => {
      other.hidden = select.value !== OTHER;
    };
    showOther();
    select.addEventListener('change', () => {
      showOther();
      status.textContent = '';
      if (select.value === OTHER) return;
      void save({ minutes: select.value === UNLIMITED ? null : Number(select.value) });
    });

    el.append(field, other, status);
  }

  return { el, render };
}
