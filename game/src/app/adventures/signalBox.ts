import type { AudioPromptService } from '@core/ports';
import type { Stop } from '@core/session/railway';
import {
  fitSignal,
  signalPieces,
  signalPlan,
  signalUnit,
  wiredMinutes,
  type SignalPiece,
} from '@core/session/signalBox';
import { t } from '@content/strings';
import { h } from '@ui/overlays/dom';
import './signalBox.css';

export function openSignalBox(
  host: HTMLElement,
  from: Stop,
  to: Stop,
  audio: AudioPromptService,
  complete: () => void,
): void {
  const plan = signalPlan(from, to);
  if (!plan.minutes || host.querySelector('.signal-box')) return;
  const name = (stop: Stop) => t('rail.play.stop.' + stop);
  const former = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
  const dialog = h('dialog', 'signal-box');
  dialog.setAttribute('aria-label', t('signalBox.title'));
  const heading = h('h2', '', t('signalBox.title'));
  const summarySlots = { from: name(from), to: name(to), minutes: plan.minutes };
  const summary = h('p', 'signal-route-title', t('signalBox.route', summarySlots));
  const help = h('p', 'signal-help', t('signalBox.help'));
  audio.attachHoldToHear(heading, 'signalBox.title');
  audio.attachHoldToHear(summary, 'signalBox.route', summarySlots);
  audio.attachHoldToHear(help, 'signalBox.help');

  const board = h('div', 'signal-panel');
  const waypoints = h('ol', 'signal-waypoints');
  plan.stops.forEach((stop) => waypoints.append(h('li', '', name(stop))));
  board.append(waypoints);
  const line = h('div', 'signal-line');
  line.style.setProperty('--signal-count', String(plan.minutes / signalUnit));
  line.setAttribute('aria-hidden', 'true');
  const track = h('div', 'signal-track');
  const sectionLabels = h('div', 'signal-sections');
  let lamps = 0;
  for (const minutes of plan.sections) {
    const units = minutes / signalUnit;
    const label = h('span', '', t('signalBox.section', { minutes }));
    label.style.gridColumn = 'span ' + units;
    sectionLabels.append(label);
    for (let i = 0; i < units; i++) {
      const socket = h('span', 'signal-socket');
      socket.style.gridColumn = String(++lamps);
      if (i === units - 1) socket.classList.add('signal-section-end');
      track.append(socket);
    }
  }
  const strips = h('div', 'signal-installed');
  line.append(sectionLabels, track, strips);
  const indicator = h('span', 'signal-indicator');
  indicator.setAttribute('aria-hidden', 'true');
  board.append(line, indicator);
  const status = h('p', 'signal-status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.setAttribute('aria-atomic', 'true');
  board.append(status);

  const trayTitle = h('h3', '', t('signalBox.tray'));
  const tray = h('div', 'signal-tray');
  tray.setAttribute('role', 'group');
  tray.setAttribute('aria-label', trayTitle.textContent!);
  const actions = h('div', 'signal-actions');
  dialog.append(heading, summary, help, board, trayTitle, tray, actions);
  let pieces: readonly SignalPiece[] = [];

  function lights(minutes: SignalPiece) {
    const strip = h('span', 'signal-strip');
    strip.dataset.length = String(minutes);
    strip.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < minutes / signalUnit; i++) strip.append(h('i', 'signal-light'));
    return strip;
  }
  function announce(key: string, slots: Record<string, number>) {
    status.replaceChildren();
    const words = h('span', '', t(key, slots));
    audio.attachHoldToHear(words, key, slots);
    status.append(words);
  }
  function render() {
    strips.replaceChildren();
    let start = 1;
    for (const minutes of pieces) {
      const strip = lights(minutes);
      const length = minutes / signalUnit;
      strip.style.gridColumn = start + ' / span ' + length;
      strips.append(strip);
      start += length;
    }
    const wired = wiredMinutes(pieces);
    const remaining = plan.minutes - wired;
    dialog.classList.toggle('signal-ready', remaining === 0);
    undo.disabled = pieces.length === 0;
    finish.disabled = remaining !== 0;
    buttons.forEach((button) => {
      button.disabled = remaining === 0;
    });
    if (remaining === 0) {
      announce('signalBox.ready', { total: plan.minutes });
      finish.focus();
    } else {
      announce('signalBox.remaining', { wired, total: plan.minutes, remaining });
    }
  }

  const buttons = signalPieces.map((minutes) => {
    const button = h('button', 'signal-spare');
    button.type = 'button';
    button.dataset.signalPiece = String(minutes);
    button.setAttribute('aria-label', t('signalBox.add', { minutes }));
    button.append(lights(minutes), h('span', '', t('signalBox.piece', { minutes })));
    audio.attachHoldToHear(button, 'signalBox.add', { minutes });
    button.onclick = () => {
      const next = fitSignal(plan, pieces, minutes);
      if (next === pieces) {
        announce('signalBox.overrun', { piece: minutes, remaining: plan.minutes - wiredMinutes(pieces) });
        return;
      }
      pieces = next;
      render();
    };
    tray.append(button);
    return button;
  });

  function action(key: string, id: string, run: () => void) {
    const button = h('button', 'signal-tool', t(key));
    button.type = 'button';
    button.dataset.signalAction = id;
    audio.attachHoldToHear(button, key);
    button.onclick = run;
    actions.append(button);
    return button;
  }
  let closed = false;
  function restoreFocus() {
    if (closed) return;
    closed = true;
    dialog.remove();
    if (former?.isConnected) former.focus({ preventScroll: true });
  }
  function close() {
    if (dialog.open) dialog.close();
    restoreFocus();
  }
  dialog.addEventListener('close', restoreFocus, { once: true });
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  action('signalBox.cancel', 'cancel', close);
  const undo = action('signalBox.undo', 'undo', () => {
    pieces = pieces.slice(0, -1);
    render();
    if (undo.disabled) buttons[0]?.focus();
  });
  const finish = action('signalBox.finish', 'finish', () => {
    if (closed || wiredMinutes(pieces) !== plan.minutes) return;
    close();
    complete();
  });
  host.append(dialog);
  dialog.showModal();
  render();
  buttons[0]?.focus();
}
