/**
 * HUD — deliberately sparse (style guide §6, farm-park-game-design.md §8.2):
 * wallet chip (top-left), day-phase indicator (top-centre), stars (top-right),
 * dismissible objective hint (bottom-centre), pause (bottom-right) with the
 * music and sounds buttons just left of it,
 * one contextual interaction button anchored from WorldApi.getAnchorFor,
 * a quiet "return to fullscreen" chip, and an optional virtual joystick.
 * No timers of any kind, ever.
 */

import type { DayPhase, Minor, StringKey } from '@core/types';
import type { AudioPromptService } from '@core/ports';
import type { Vec2 } from '@world/contract';
import { t, catalogue } from '@content/strings/index';
import { feel } from '@tuning/index';
import { h, clear, svgIcon, iconLabel, button } from '@ui/overlays/dom';
import { placeChip, type Box, type Insets } from '@ui/chipPlacement';
import { injectUiStyles } from '@ui/overlays/styles';

const PHASE_META: Record<DayPhase, { key: StringKey; iconId: string }> = {
  morning: { key: 'hud.phase.morning', iconId: 'sunrise' },
  gatesOpen: { key: 'hud.phase.gatesOpen', iconId: 'sun' },
  settlement: { key: 'hud.phase.settlement', iconId: 'sunset' },
  spendSave: { key: 'hud.phase.spendSave', iconId: 'moon' },
  dayComplete: { key: 'hud.phase.dayComplete', iconId: 'moon' },
};

export interface HudDeps {
  audio: AudioPromptService;
  formatMoney: (minor: Minor) => string;
  onPause: () => void;
  /** Return to the countryside overview through the shell's save-and-leave path. */
  onZoomOut?: () => void;
  onArrange?: () => void;
  /**
   * The wallet is the way to the shop. Money you cannot spend is a score, and
   * this farm's money is meant to be a choice — so the amount itself opens the
   * place the choice gets made, from wherever the child is standing.
   */
  onWalletPress?: () => void;
  /**
   * The care board's second door: today's jobs from anywhere in the world,
   * beside the day-phase chip, because walking to the barn just to see the
   * list is a chore that isn't on it. The shell shows/hides it per phase
   * (setChoresVisible) under the same gate as the barn door.
   */
  onChoresPress?: () => void;
  /** Fed to the world layer's keeper movement (wiring by the orchestrator). */
  onJoystickVector?: (v: { x: number; y: number }) => void;
  /**
   * Two small buttons beside the Farm menu: music and sounds, each its own
   * switch. Rendered only when this is given. The ui layer never reaches the
   * preferences itself; the orchestrator owns the state and calls
   * `setSoundState` when it changes.
   */
  sound?: HudSoundDeps;
}

export interface HudSoundDeps {
  musicMuted: boolean;
  effectsMuted: boolean;
  onToggleMusic: () => void;
  onToggleEffects: () => void;
}

export interface HudInteraction {
  labelKey: StringKey;
  slots?: Record<string, string | number>;
  iconId: string;
  onPress: () => void;
}

/**
 * A single quiet offer from the SessionDirector (optional task, free play,
 * or a closure offer). Pressing the label accepts; the dismiss control
 * declines — every offer is declinable (motivation D5), and declining has
 * no consequence beyond hiding the chip.
 */
export interface HudOffer {
  labelKey: StringKey;
  iconId: string;
  onPress: () => void;
  onDecline: () => void;
}

export interface HudApi {
  el: HTMLElement;
  setWallet(minor: Minor): void;
  setDayPhase(phase: DayPhase, gateOpen?: boolean): void;
  /**
   * The evening after the jobs (N-78). While the sun is setting, and at
   * night, the phase pill says "Evening" whatever the day phase is. A label,
   * never a timer: no numbers.
   */
  setEvening(phase: 'day' | 'sunset' | 'night'): void;
  setStars(stars: number): void;
  setObjectiveHint(key: StringKey | null, slots?: Record<string, string | number>): void;
  /** Today's-jobs button beside the phase chip (no-op without onChoresPress). */
  setChoresVisible(on: boolean, finishing?: boolean): void;
  /** One director offer at a time (null hides the chip). Sparse by design. */
  setOffer(offer: HudOffer | null): void;
  /** Contextual interaction button (single, large, icon + label, hold-to-hear). */
  setInteraction(interaction: HudInteraction | null): void;
  /** Screen-space anchor from WorldApi.getAnchorFor (null hides the button). */
  setInteractionAnchor(pos: Vec2 | null): void;
  setJoystickEnabled(on: boolean): void;
  /**
   * An in-world chore is up. The room is the whole screen and the chore owns
   * the bottom bar, so everything that would sit on top of the working surface
   * or under the chore's own controls stands down: the contextual button, the
   * objective hint, the director's offer, the joystick. Pause survives — it is
   * the way out — and moves clear of the chore's own bottom-right control.
   */
  setChoreMode(on: boolean): void;
  /**
   * A farm-scene task is up (physical mucking): the world stays the play
   * surface, so the contextual button and joystick MUST stay — they are the
   * input method — while the chips stand down for the task's own chrome.
   */
  setFarmTaskMode(on: boolean): void;
  /** Keep the music and sounds buttons in step with the preferences (no-op without `sound`). */
  setSoundState(state: { musicMuted: boolean; effectsMuted: boolean }): void;
  destroy(): void;
}

/** Fixed controls the contextual button must never cover. */
const AVOID_SELECTOR = '.la-hud__chip, .la-hud__sound, .la-hud__pause, .la-hud__zoom-out, .la-hud__arrange, .la-hud__joystick';

function readInsets(probe: HTMLElement): Insets {
  const c = getComputedStyle(probe);
  return {
    top: parseFloat(c.paddingTop) || 0,
    right: parseFloat(c.paddingRight) || 0,
    bottom: parseFloat(c.paddingBottom) || 0,
    left: parseFloat(c.paddingLeft) || 0,
  };
}

export function createHud(deps: HudDeps): HudApi {
  injectUiStyles();
  const el = h('div', 'la-hud la-ui');
  if (deps.onArrange) {
    const arrange = button({
      key: 'layout.open', audio: deps.audio, className: 'la-hud__arrange', onPress: deps.onArrange,
    });
    arrange.title = t('layout.title');
    el.append(arrange);
  }

  // ——— Wallet chip (also the door to the shop) ———
  const wallet = deps.onWalletPress
    ? h('button', 'la-hud__chip la-hud__wallet la-hud__wallet--open')
    : h('div', 'la-hud__chip la-hud__wallet');
  if (deps.onWalletPress) {
    (wallet as HTMLButtonElement).type = 'button';
    wallet.addEventListener('click', () => deps.onWalletPress?.());
  }
  wallet.appendChild(svgIcon('coin'));
  const walletAmount = h('span', undefined, deps.formatMoney(0));
  wallet.appendChild(walletAmount);
  deps.audio.attachHoldToHear(wallet, deps.onWalletPress ? 'hud.wallet.shop' : 'hud.wallet');
  el.appendChild(wallet);

  // ——— Top-centre cluster: day-phase indicator + today's-jobs button ———
  // One centred flex container so the pair stays centred as a unit whatever
  // the phase label's width ("Morning" vs "Closing time").
  const centre = h('div', 'la-hud__centre');
  const phaseChip = h('div', 'la-hud__chip la-hud__phase');
  centre.appendChild(phaseChip);
  function makeJobButton(key: string, icon: string): HTMLButtonElement {
    const btn = h('button', 'la-hud__chip la-hud__chores') as HTMLButtonElement;
    btn.type = 'button';
    btn.hidden = true;
    btn.append(svgIcon(icon), h('span', undefined, t(key)));
    btn.addEventListener('click', () => deps.onChoresPress?.());
    deps.audio.attachHoldToHear(btn, key);
    centre.appendChild(btn);
    return btn;
  }
  const choresBtn = deps.onChoresPress ? makeJobButton('hud.chores', 'book') : null;
  const finishBtn = deps.onChoresPress ? makeJobButton('day.complete.finish', 'moon') : null;
  el.appendChild(centre);

  // ——— Stars ———
  const starsChip = h('div', 'la-hud__chip la-hud__stars');
  deps.audio.attachHoldToHear(starsChip, 'hud.stars');
  el.appendChild(starsChip);

  // ——— Objective hint (dismissible) ———
  const hintChip = h('div', 'la-hud__chip la-hud__hint');
  hintChip.hidden = true;
  const hintText = h('span');
  hintChip.appendChild(hintText);
  const hintDismiss = button({
    key: 'hud.hint.dismiss',
    kind: 'quiet',
    audio: deps.audio,
    onPress: () => {
      hintChip.hidden = true;
    },
  });
  hintChip.appendChild(hintDismiss);
  el.appendChild(hintChip);

  // ——— Offer chip (SessionDirector offers: optional tasks, closure) ———
  // One at a time and always declinable — the selector offers, the child
  // selects (motivation D5). Styled like the hint chip; never a wall.
  const offerChip = h('div', 'la-hud__chip la-hud__offer');
  offerChip.hidden = true;
  el.appendChild(offerChip);

  // ——— Music and sounds buttons ———
  // Icon-only, so each carries its action as the accessible name, and the
  // muted state is shown by the slashed icon as well as aria-pressed. The
  // button is rebuilt when its state flips so hold-to-hear speaks the current
  // action (attachHoldToHear has no detach; re-attaching would stack keys).
  const soundCluster = h('div', 'la-hud__sounds');
  const soundState = {
    musicMuted: deps.sound?.musicMuted ?? false,
    effectsMuted: deps.sound?.effectsMuted ?? false,
  };
  function makeSoundButton(kind: 'music' | 'sounds', muted: boolean, onPress: () => void): HTMLButtonElement {
    const key: StringKey = `hud.${kind}.${muted ? 'turnOn' : 'turnOff'}`;
    const btn = h('button', `la-btn la-btn--secondary la-hud__sound la-hud__sound--${kind}`) as HTMLButtonElement;
    btn.type = 'button';
    btn.setAttribute('aria-pressed', String(muted));
    btn.setAttribute('aria-label', t(key));
    btn.appendChild(svgIcon(catalogue[key]?.iconId ?? 'sound', 30));
    btn.addEventListener('click', () => onPress());
    deps.audio.attachHoldToHear(btn, key);
    return btn;
  }
  function renderSoundButtons(): void {
    if (!deps.sound) return;
    const refocus = soundCluster.contains(document.activeElement)
      ? (document.activeElement as HTMLElement).classList.contains('la-hud__sound--music')
        ? 'music'
        : 'sounds'
      : null;
    soundCluster.replaceChildren(
      makeSoundButton('music', soundState.musicMuted, () => deps.sound?.onToggleMusic()),
      makeSoundButton('sounds', soundState.effectsMuted, () => deps.sound?.onToggleEffects()),
    );
    if (refocus) soundCluster.querySelector<HTMLElement>(`.la-hud__sound--${refocus}`)?.focus();
  }
  renderSoundButtons();

  // ——— Pause ———
  const pauseBtn = button({
    key: 'hud.pause',
    kind: 'secondary',
    audio: deps.audio,
    onPress: deps.onPause,
    className: 'la-hud__pause',
  });
  // The countryside overview is another way to leave the farm, beside its
  // menu. Group the two navigation buttons so they stay together on phones.
  const navigation = deps.onZoomOut ? h('div', 'la-hud__navigation') : null;
  if (navigation && deps.onZoomOut) {
    const zoomOut = button({
      key: 'hud.zoomOut',
      kind: 'secondary',
      audio: deps.audio,
      onPress: deps.onZoomOut,
      className: 'la-hud__zoom-out',
    });
    navigation.append(zoomOut, pauseBtn);
  }
  if (deps.sound || navigation) {
    const corner = h('div', 'la-hud__corner');
    if (deps.sound) corner.append(soundCluster);
    corner.append(navigation ?? pauseBtn);
    el.appendChild(corner);
  } else {
    el.appendChild(pauseBtn);
  }

  // ——— Return-to-fullscreen chip (farm-park-game-design.md §8.3: quiet, never a nag) ———
  const fsChip = h('button', 'la-hud__chip la-hud__fullscreen');
  fsChip.type = 'button';
  fsChip.hidden = true;
  fsChip.appendChild(svgIcon('expand'));
  fsChip.appendChild(h('span', undefined, t('common.fullscreen.return')));
  deps.audio.attachHoldToHear(fsChip, 'common.fullscreen.return');
  let wasFullscreen = false;
  fsChip.addEventListener('click', () => {
    void document.documentElement.requestFullscreen?.().catch(() => {
      /* browser said no — the chip simply stays available */
    });
  });
  const onFullscreenChange = () => {
    if (document.fullscreenElement) {
      wasFullscreen = true;
      fsChip.hidden = true;
    } else {
      fsChip.hidden = !wasFullscreen;
    }
  };
  document.addEventListener('fullscreenchange', onFullscreenChange);
  el.appendChild(fsChip);

  // ——— Contextual interaction button ———
  const interactBtn = h('button', 'la-hud__interact');
  interactBtn.type = 'button';
  interactBtn.hidden = true;
  let currentInteraction: HudInteraction | null = null;
  let lastChip: { left: number; top: number } | undefined;
  interactBtn.addEventListener('click', () => currentInteraction?.onPress());
  el.appendChild(interactBtn);
  const safeProbe = h('div', 'la-hud__safe');
  safeProbe.setAttribute('aria-hidden', 'true');
  el.appendChild(safeProbe);

  // ——— Virtual joystick (hidden unless enabled in settings) ———
  const joystick = h('div', 'la-hud__joystick');
  joystick.hidden = true;
  joystick.setAttribute('role', 'application');
  joystick.setAttribute('aria-label', t('hud.joystick.label'));
  const knob = h('div', 'la-hud__joystick-knob');
  joystick.appendChild(knob);
  el.appendChild(joystick);

  const deadZone = feel.movement.joystickDeadZone;
  let joyPointerId: number | null = null;
  function emitVector(clientX: number, clientY: number): void {
    const rect = joystick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const r = rect.width / 2;
    let x = (clientX - cx) / r;
    let y = (clientY - cy) / r;
    const mag = Math.hypot(x, y);
    if (mag > 1) {
      x /= mag;
      y /= mag;
    }
    if (mag < deadZone) {
      x = 0;
      y = 0;
    }
    knob.style.transform = `translate(calc(-50% + ${x * r * 0.5}px), calc(-50% + ${y * r * 0.5}px))`;
    deps.onJoystickVector?.({ x, y });
  }
  joystick.addEventListener('pointerdown', (ev) => {
    joyPointerId = ev.pointerId;
    joystick.setPointerCapture(ev.pointerId);
    emitVector(ev.clientX, ev.clientY);
  });
  joystick.addEventListener('pointermove', (ev) => {
    if (joyPointerId === ev.pointerId) emitVector(ev.clientX, ev.clientY);
  });
  const releaseJoy = (ev: PointerEvent) => {
    if (joyPointerId === ev.pointerId) {
      joyPointerId = null;
      knob.style.transform = 'translate(-50%, -50%)';
      deps.onJoystickVector?.({ x: 0, y: 0 });
    }
  };
  joystick.addEventListener('pointerup', releaseJoy);
  joystick.addEventListener('pointercancel', releaseJoy);

  // The pill shows the day phase, except that the evening (N-78) wins once the
  // sun starts to set: a re-sent day phase never takes "Evening" back.
  let shownPhase: { phase: DayPhase; gateOpen: boolean } | null = null;
  let eveningPhaseShown: 'day' | 'sunset' | 'night' = 'day';
  function drawPhase(): void {
    let meta: { key: StringKey; iconId: string };
    if (eveningPhaseShown === 'sunset') meta = { key: 'hud.phase.evening', iconId: 'sunset' };
    else if (eveningPhaseShown === 'night') meta = { key: 'hud.phase.night', iconId: 'moon' };
    else if (shownPhase) {
      meta = shownPhase.phase === 'gatesOpen' && !shownPhase.gateOpen
        ? { iconId: 'gate', key: 'hud.gate.closed' }
        : PHASE_META[shownPhase.phase];
    } else return;
    clear(phaseChip);
    phaseChip.appendChild(svgIcon(meta.iconId));
    phaseChip.appendChild(h('span', undefined, t(meta.key)));
    deps.audio.attachHoldToHear(phaseChip, meta.key);
  }

  // ——— API ———
  return {
    el,
    setWallet(minor) {
      walletAmount.textContent = deps.formatMoney(minor);
    },
    setDayPhase(phase, gateOpen = true) {
      shownPhase = { phase, gateOpen };
      drawPhase();
    },
    setEvening(phase) {
      if (phase === eveningPhaseShown) return;
      eveningPhaseShown = phase;
      drawPhase();
    },
    setStars(stars) {
      clear(starsChip);
      const count = Math.max(0, Math.min(5, Math.round(stars)));
      for (let i = 0; i < count; i++) {
        starsChip.appendChild(svgIcon('star', 20));
      }
      starsChip.setAttribute('aria-label', t('shell.lobby.stars', { stars: count }));
    },
    setChoresVisible(on, finishing = false) {
      if (choresBtn) choresBtn.hidden = !on || finishing;
      if (finishBtn) finishBtn.hidden = !on || !finishing;
    },
    setObjectiveHint(key, slots) {
      if (key === null) {
        hintChip.hidden = true;
        return;
      }
      hintText.textContent = t(key, slots);
      deps.audio.attachHoldToHear(hintChip, key, slots);
      hintChip.hidden = false;
    },
    setOffer(offer) {
      clear(offerChip);
      if (!offer) {
        offerChip.hidden = true;
        return;
      }
      const accept = h('button', 'la-btn la-btn--quiet la-hud__offer-accept');
      accept.type = 'button';
      accept.appendChild(svgIcon(offer.iconId));
      accept.appendChild(h('span', undefined, t(offer.labelKey)));
      accept.addEventListener('click', () => offer.onPress());
      deps.audio.attachHoldToHear(accept, offer.labelKey);
      offerChip.appendChild(accept);
      offerChip.appendChild(
        button({
          key: 'hud.hint.dismiss',
          kind: 'quiet',
          audio: deps.audio,
          onPress: () => {
            offerChip.hidden = true;
            offer.onDecline();
          },
        }),
      );
      offerChip.hidden = false;
    },
    setInteraction(interaction) {
      currentInteraction = interaction;
      if (!interaction) {
        interactBtn.hidden = true;
        return;
      }
      clear(interactBtn);
      interactBtn.appendChild(svgIcon(interaction.iconId));
      interactBtn.appendChild(h('span', undefined, t(interaction.labelKey, interaction.slots)));
      // Press-and-hold speaks the label (accessibility floor: every action can be heard).
      deps.audio.attachHoldToHear(interactBtn, interaction.labelKey, interaction.slots);
      interactBtn.hidden = false;
    },
    setInteractionAnchor(pos) {
      if (!pos || !currentInteraction) {
        lastChip = undefined;
        if (!currentInteraction) interactBtn.hidden = true;
        else interactBtn.style.visibility = 'hidden';
        return;
      }
      interactBtn.hidden = false;
      interactBtn.style.visibility = 'visible';
      // Measure, then keep the whole button on screen and off the fixed controls.
      const hudBox = el.getBoundingClientRect();
      const box = interactBtn.getBoundingClientRect();
      const avoid: Box[] = [];
      for (const c of el.querySelectorAll<HTMLElement>(AVOID_SELECTOR)) {
        if (c.hidden || c === interactBtn) continue;
        const r = c.getBoundingClientRect();
        if (r.width < 1 || r.height < 1 || getComputedStyle(c).visibility === 'hidden') continue;
        avoid.push({ left: r.left - hudBox.left, top: r.top - hudBox.top, right: r.right - hudBox.left, bottom: r.bottom - hudBox.top });
      }
      const at = placeChip(pos, { width: box.width, height: box.height }, { width: hudBox.width, height: hudBox.height }, readInsets(safeProbe), avoid, undefined, undefined, lastChip);
      lastChip = at;
      interactBtn.style.left = `${at.left}px`;
      interactBtn.style.top = `${at.top}px`;
    },
    setJoystickEnabled(on) {
      joystick.hidden = !on;
    },
    setChoreMode(on) {
      el.classList.toggle('la-hud--chore', on);
    },
    setFarmTaskMode(on) {
      el.classList.toggle('la-hud--farm', on);
    },
    setSoundState(state) {
      if (state.musicMuted === soundState.musicMuted && state.effectsMuted === soundState.effectsMuted) return;
      soundState.musicMuted = state.musicMuted;
      soundState.effectsMuted = state.effectsMuted;
      renderSoundButtons();
    },
    destroy() {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      el.remove();
    },
  };
}
