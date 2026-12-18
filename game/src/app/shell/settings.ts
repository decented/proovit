/**
 * Child-reachable settings with live previews (accessibility brief D17):
 * text size (sample sentence), easier reading, reduced motion (sample
 * animation), captions, speech, volumes, Control Mode, virtual joystick,
 * tap-to-place, mute, fullscreen, low-stress mode. Everything writes
 * AccessibilityPreferences through the injected PrefsStore — applying the
 * preferences globally is the accessibility subsystem's job.
 * Settings are concrete and reversible; explicit choices outrank inference
 * (brief D5) — that policy lives in the store, this screen only writes.
 */

import type { AccessibilityPreferences } from '@core/types';
import type { AudioPromptService } from '@core/ports';
import { learning } from '@tuning/index';
import { t } from '@content/strings/index';
import { h, iconLabel, button, toggleRow, overlay, svgIcon } from '@ui/overlays/dom';
import { injectUiStyles } from '@ui/overlays/styles';
import type { PrefsStore } from './ports';

export interface SettingsDeps {
  prefs: PrefsStore;
  audio: AudioPromptService;
  onBack: () => void;
  /**
   * Whether the AI "better voice" capability is on AND a key is configured
   * (`providerStore.isConfigured() && providerStore.capabilities()
   * .betterVoice`, never `capabilities()` alone — decisions.md B-1, a
   * capability can read true with no key behind it). Read-only here: a
   * grown-up switches this in their own AI settings screen
   * (`@app/shell/aiSettings`); the child sees the state but has no control
   * to change it — no key, no provider, nothing reachable from this screen.
   */
  aiVoiceOn: () => boolean;
}

export interface SettingsApi {
  el: HTMLElement;
  destroy(): void;
}

export function createSettings(deps: SettingsDeps): SettingsApi {
  injectUiStyles();
  const a = learning.accessibility;
  const parts = overlay({ titleKey: 'settings.title', audio: deps.audio, onExit: deps.onBack });
  const body = parts.body;
  const prefs = () => deps.prefs.get();

  // ——— Text size (live sample) ———
  const textRow = h('div', 'la-stack');
  textRow.appendChild(iconLabel({ key: 'settings.textSize', audio: deps.audio, tag: 'h3' }));
  const sample = h('p', undefined, t('settings.textSize.sample'));
  deps.audio.attachHoldToHear(sample, 'settings.textSize.sample');
  const applySample = () => {
    const p = prefs();
    sample.style.fontSize = `${a.textBasePx * p.textScale}px`;
    sample.style.lineHeight = p.easierReading ? String(a.easierReadingLineHeight) : '1.5';
    sample.style.letterSpacing = p.easierReading ? `${a.easierReadingLetterSpacingEm}em` : 'normal';
    sample.style.wordSpacing = p.easierReading ? `${a.easierReadingWordSpacingEm}em` : 'normal';
  };
  const sizeSegment = h('div', 'la-segment');
  for (const scale of a.textScaleSteps) {
    const btn = h('button', 'la-btn la-btn--secondary');
    btn.type = 'button';
    btn.style.fontSize = `${a.textBasePx * scale}px`;
    btn.textContent = t('settings.textSize.glyph');
    btn.setAttribute('aria-label', `${t('settings.textSize')} ${scale}`);
    btn.setAttribute('aria-pressed', String(prefs().textScale === scale));
    btn.addEventListener('click', () => {
      deps.prefs.set({ textScale: scale });
      for (const sibling of Array.from(sizeSegment.children)) {
        sibling.setAttribute('aria-pressed', 'false');
      }
      btn.setAttribute('aria-pressed', 'true');
      applySample();
    });
    sizeSegment.appendChild(btn);
  }
  textRow.appendChild(sizeSegment);
  textRow.appendChild(sample);
  applySample();
  body.appendChild(textRow);

  // ——— Visuals (G-4: effects degrade before gameplay) ———
  // Three concrete, reversible choices: decide-for-me (the fps probe, which
  // only ever drops), full, or simple. Simple suits older tablets — it never
  // shrinks a target or a number.
  const visualsRow = h('div', 'la-stack');
  visualsRow.appendChild(iconLabel({ key: 'settings.visuals', audio: deps.audio, tag: 'h3' }));
  const visualsSegment = h('div', 'la-segment');
  const visualChoices = ['auto', 'full', 'simple'] as const;
  for (const choice of visualChoices) {
    const btn = h('button', 'la-btn la-btn--secondary', t(`settings.visuals.${choice}`));
    btn.type = 'button';
    btn.dataset.visualQuality = choice;
    btn.setAttribute('aria-pressed', String(prefs().visualQuality === choice));
    deps.audio.attachHoldToHear(btn, `settings.visuals.${choice}`);
    btn.addEventListener('click', () => {
      deps.prefs.set({ visualQuality: choice });
      for (const sibling of Array.from(visualsSegment.children)) {
        sibling.setAttribute('aria-pressed', 'false');
      }
      btn.setAttribute('aria-pressed', 'true');
    });
    visualsSegment.appendChild(btn);
  }
  visualsRow.appendChild(visualsSegment);
  const visualsNote = h('p', 'la-note', t('settings.visuals.note'));
  deps.audio.attachHoldToHear(visualsNote, 'settings.visuals.note');
  visualsRow.appendChild(visualsNote);
  body.appendChild(visualsRow);

  // ——— Easier reading (live on the same sample) ———
  body.appendChild(
    toggleRow({
      key: 'settings.easierReading',
      value: prefs().easierReading,
      audio: deps.audio,
      onChange: (v) => {
        deps.prefs.set({ easierReading: v });
        applySample();
      },
    }),
  );

  // ——— Reduced motion (live sample animation) ———
  const motionRow = h('div', 'la-stack');
  motionRow.appendChild(
    toggleRow({
      key: 'settings.reducedMotion',
      value: prefs().reducedMotion,
      audio: deps.audio,
      onChange: (v) => {
        deps.prefs.set({ reducedMotion: v });
        motionSample.classList.toggle('la-motion-sample--still', v);
      },
    }),
  );
  const motionPreview = h('div', 'la-row');
  const motionSample = h('div', 'la-motion-sample');
  motionSample.classList.toggle('la-motion-sample--still', prefs().reducedMotion);
  motionPreview.appendChild(motionSample);
  motionPreview.appendChild(
    iconLabel({ key: 'settings.reducedMotion.sample', audio: deps.audio, className: 'la-quiet-line' }),
  );
  motionRow.appendChild(motionPreview);
  body.appendChild(motionRow);

  // ——— Simple toggles ———
  body.appendChild(
    toggleRow({
      key: 'settings.captions',
      value: prefs().captions,
      audio: deps.audio,
      onChange: (v) => deps.prefs.set({ captions: v }),
    }),
  );
  body.appendChild(
    toggleRow({
      key: 'settings.speech',
      value: prefs().instructionSpeech,
      audio: deps.audio,
      onChange: (v) => deps.prefs.set({ instructionSpeech: v }),
    }),
  );
  body.appendChild(
    toggleRow({
      key: 'settings.highContrast',
      value: prefs().highContrast,
      audio: deps.audio,
      onChange: (v) => deps.prefs.set({ highContrast: v }),
    }),
  );

  // ——— AI voice status (read-only — a grown-up switches this in their own
  // AI settings screen; the child sees the state, never a control here) ———
  const aiVoiceRow = h('div', 'la-setting-row');
  aiVoiceRow.appendChild(
    iconLabel({
      key: deps.aiVoiceOn() ? 'settings.aiVoice.on' : 'settings.aiVoice.off',
      audio: deps.audio,
    }),
  );
  body.appendChild(aiVoiceRow);

  // ——— Music and sounds on or off (the sliders below keep their levels) ———
  body.appendChild(
    toggleRow({
      key: 'settings.playMusic',
      value: !(prefs().musicMuted ?? false),
      audio: deps.audio,
      onChange: (v) => deps.prefs.set({ musicMuted: !v }),
    }),
  );
  body.appendChild(
    toggleRow({
      key: 'settings.playSounds',
      value: !(prefs().effectsMuted ?? false),
      audio: deps.audio,
      onChange: (v) => deps.prefs.set({ effectsMuted: !v }),
    }),
  );

  // ——— Volumes ———
  const volumes: readonly {
    key: 'settings.volume.music' | 'settings.volume.effects' | 'settings.volume.speech';
    field: 'musicVolume' | 'effectsVolume' | 'speechVolume';
  }[] = [
    { key: 'settings.volume.music', field: 'musicVolume' },
    { key: 'settings.volume.effects', field: 'effectsVolume' },
    { key: 'settings.volume.speech', field: 'speechVolume' },
  ];
  for (const volume of volumes) {
    const row = h('div', 'la-setting-row');
    row.appendChild(iconLabel({ key: volume.key, audio: deps.audio }));
    const range = h('input', 'la-range');
    range.type = 'range';
    range.min = '0';
    range.max = '1';
    range.step = '0.05';
    range.value = String(prefs()[volume.field]);
    range.setAttribute('aria-label', t(volume.key));
    range.addEventListener('input', () => {
      deps.prefs.set({ [volume.field]: Number(range.value) } as Partial<AccessibilityPreferences>);
    });
    row.appendChild(range);
    body.appendChild(row);
  }

  // ——— Control mode ———
  // What each mode changes (wired by the orchestrator via InputAdapter /
  // chooseAccessRoute — accessibility brief D12):
  //  - Auto: follows the most recent pointer/keyboard evidence;
  //  - Touch: touch affordances — the virtual joystick is ON by default
  //    (tap-to-walk always stays available);
  //  - Keyboard & mouse: the joystick stays hidden unless the explicit
  //    joystick toggle below turns it on, and minigames' access route
  //    prefers keyboard input (recorded in evidence adaptation data).
  // A manual mode always beats auto-detection, so a wrong guess (e.g. a
  // touchscreen laptop) is one setting away from rescued.
  const controlRow = h('div', 'la-stack');
  controlRow.appendChild(iconLabel({ key: 'settings.controlMode', audio: deps.audio, tag: 'h3' }));
  const modes: readonly {
    key: 'settings.controlMode.auto' | 'settings.controlMode.touch' | 'settings.controlMode.keyboardMouse';
    value: AccessibilityPreferences['inputMode'];
  }[] = [
    { key: 'settings.controlMode.auto', value: 'auto' },
    { key: 'settings.controlMode.touch', value: 'touch' },
    { key: 'settings.controlMode.keyboardMouse', value: 'keyboardMouse' },
  ];
  const modeSegment = h('div', 'la-segment');
  for (const mode of modes) {
    const btn = button({
      key: mode.key,
      kind: 'secondary',
      audio: deps.audio,
      onPress: () => {
        deps.prefs.set({ inputMode: mode.value });
        for (const sibling of Array.from(modeSegment.children)) {
          sibling.setAttribute('aria-pressed', 'false');
        }
        btn.setAttribute('aria-pressed', 'true');
      },
    });
    btn.setAttribute('aria-pressed', String(prefs().inputMode === mode.value));
    modeSegment.appendChild(btn);
  }
  controlRow.appendChild(modeSegment);
  body.appendChild(controlRow);

  body.appendChild(
    toggleRow({
      key: 'settings.virtualJoystick',
      value: prefs().virtualJoystick,
      audio: deps.audio,
      onChange: (v) => deps.prefs.set({ virtualJoystick: v }),
    }),
  );
  body.appendChild(
    toggleRow({
      key: 'settings.tapToPlace',
      value: prefs().tapToPlace,
      audio: deps.audio,
      onChange: (v) => deps.prefs.set({ tapToPlace: v }),
    }),
  );
  body.appendChild(
    toggleRow({
      key: 'settings.mute',
      value: prefs().muteAll,
      audio: deps.audio,
      onChange: (v) => deps.prefs.set({ muteAll: v }),
    }),
  );
  body.appendChild(
    toggleRow({
      key: 'settings.lowStress',
      value: prefs().lowStressMode,
      audio: deps.audio,
      onChange: (v) => deps.prefs.set({ lowStressMode: v }),
    }),
  );

  // ——— Fullscreen (direct action, not a stored preference) ———
  const fsRow = h('div', 'la-setting-row');
  fsRow.appendChild(iconLabel({ key: 'settings.fullscreen', audio: deps.audio }));
  const fsBtn = h('button', 'la-toggle');
  fsBtn.type = 'button';
  fsBtn.setAttribute('aria-label', t('settings.fullscreen'));
  const renderFs = () => {
    const on = Boolean(document.fullscreenElement);
    fsBtn.setAttribute('aria-pressed', String(on));
    fsBtn.classList.toggle('la-toggle--on', on);
    fsBtn.replaceChildren(
      svgIcon(on ? 'check' : 'expand', 18),
      h('span', 'la-toggle__word', t(on ? 'settings.on' : 'settings.off')),
    );
  };
  fsBtn.addEventListener('click', () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void document.documentElement.requestFullscreen?.().catch(() => undefined);
  });
  document.addEventListener('fullscreenchange', renderFs);
  renderFs();
  fsRow.appendChild(fsBtn);
  body.appendChild(fsRow);

  return {
    el: parts.root,
    destroy() {
      document.removeEventListener('fullscreenchange', renderFs);
      parts.root.remove();
    },
  };
}
