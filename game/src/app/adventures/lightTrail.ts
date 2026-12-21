import { t } from '@content/strings';
import { h } from '@ui/overlays/dom';
import {
  blankTrail,
  challenges,
  extendTrail,
  tiles,
  trailResult,
  type LightTrail,
} from '@core/session/lightTrail';
import type { drive } from '../../worlds/robot-factory/drive';
import type { frame } from './scenePlay';
import './lightTrail.css';

export function lightTrail(
  el: HTMLElement,
  ui: Pick<ReturnType<typeof frame>, 'button'>,
  view: Pick<ReturnType<typeof drive>, 'preview' | 'floorSize' | 'follow'>,
  saved: LightTrail | undefined,
  save: (v: LightTrail) => void,
  exit: () => void,
) {
  let trail = saved ?? blankTrail(),
    running = false;
  const panel = h('section', 'light-trail');
  const top = h('div', 'lt-top'),
    bottom = h('div', 'lt-bottom'),
    goal = h('strong'),
    hint = h('div', 'lt-hint'),
    count = h('strong');
  hint.setAttribute('role', 'status');
  panel.setAttribute('aria-label', t('lights.open'));
  top.append(goal, count, hint);
  panel.append(top, bottom);
  el.classList.add('on-trail');
  el.append(panel);
  const buttons = tiles.map((id) => {
    const b = h('button', 'lt-cell');
    b.type = 'button';
    b.dataset.tile = String(id);
    b.onclick = () => {
      if (running) return;
      const route = extendTrail(trail.route, id);
      const last = route.at(-1);
      if (route === trail.route && id === last && route.length > (trail.free ? 0 : 1)) {
        redraw({ ...trail, route: route.slice(0, -1) });
        return;
      }
      if (route === trail.route) {
        hint.textContent = t(
          last !== undefined && last % 5 !== id % 5 && Math.floor(last / 5) !== Math.floor(id / 5)
            ? 'lights.turn'
            : 'lights.cross',
        );
        return;
      }
      redraw({ ...trail, route });
    };
    panel.append(b);
    return b;
  });
  const action = (key: string, fn: () => void) => ui.button(bottom, 'lights.' + key, fn);
  const undo = action('undo', () => redraw({ ...trail, route: trail.route.slice(0, -1) }));
  const reset = action('reset', () => start(trail.stage, trail.free));
  const run = action('run', drivePath);
  const free = action('draw', () => start(trail.stage, true));
  const challenge = action('challenge', () => start(trail.stage, false));
  const next = action('next', () => start((trail.stage + 1) % challenges.length, false));
  const clear = action('clear', () => redraw({ ...trail, lit: [] }));
  const back = action('yard', () => close());
  const stop = action('cancel', () => redraw(trail));
  function start(stage: number, free: boolean) {
    redraw({ ...blankTrail(stage, free), lit: trail.lit });
  }
  function resize() {
    view.floorSize(top.offsetHeight + 16, bottom.offsetHeight + 16).forEach(({ x, y, size }, i) => {
      Object.assign(buttons[i]!.style, {
        left: x + 'px',
        top: y + 'px',
        width: size * 0.93 + 'px',
        height: size * 0.84 + 'px',
      });
    });
  }
  function controls(success = false) {
    for (const b of buttons) b.disabled = running;
    [undo, reset, run, back].forEach((b) => (b.hidden = running));
    undo.disabled = trail.route.length <= (trail.free ? 0 : 1);
    next.hidden = running || !success;
    free.hidden = running || trail.free;
    challenge.hidden = running || !trail.free;
    stop.hidden = !running;
    clear.hidden = running || !trail.free || !!trail.route.length || !trail.lit.length;
  }
  function redraw(value: LightTrail) {
    running = false;
    trail = value;
    save(trail);
    view.preview(trail.route);
    const plan = challenges[trail.stage]!;
    goal.textContent = trail.free ? t('lights.free') : t('lights.goal', { n: plan.steps });
    count.textContent = t(trail.free ? 'lights.used' : 'lights.remaining', {
      used: Math.max(0, trail.route.length - 1),
      n: plan.steps,
    });
    hint.textContent = trail.free ? '' : t('lights.hint');
    buttons.forEach((button, id) => {
      const index = trail.route.indexOf(id);
      const symbol = trail.free ? '' : plan.stars.includes(id) ? '★' : plan.end === id ? '⚑' : '';
      const mark = symbol ? t(symbol === '★' ? 'lights.star' : 'lights.flag') : '';
      const step = index < 0 ? '' : index === 0 ? t('lights.begin') : t('lights.step', { n: index });
      button.replaceChildren();
      const prev = trail.route[index - 1];
      if (prev !== undefined) {
        const link = h('span', 'lt-link');
        link.style.transform =
          'rotate(' + ({ 1: 0, 5: 90, [-1]: 180, [-5]: 270 } as Record<number, number>)[id - prev] + 'deg)';
        button.append(link);
      }
      const glyph = h('span', 'lt-number');
      button.append(glyph);
      glyph.textContent = symbol + (index > 0 ? String(index) : index === 0 ? '●' : '');
      button.setAttribute(
        'aria-label',
        t('lights.tile', { row: Math.floor(id / 5) + 1, col: (id % 5) + 1, mark: mark + ' ' + step }),
      );
      button.setAttribute('aria-pressed', String(index >= 0));
      button.classList.toggle('lt-last', index === trail.route.length - 1 && index >= 0);
      button.classList.toggle('lt-target', !!symbol && index < 0);
    });
    const completed = trailResult(trail) === 'success' && trail.route.join() === trail.lit.join();
    controls(completed);
    resize();
  }
  function drivePath() {
    const result = trailResult(trail);
    if (result === 'start') {
      hint.textContent = t('lights.start');
      return;
    }
    running = true;
    controls();
    stop.focus();
    view.follow(trail.route, (i) => {
      hint.textContent = t('lights.drive', { used: i });
      if (i !== trail.route.length - 1) return;
      running = false;
      if (result === 'success' || result === 'painted') {
        trail = { ...trail, lit: [...trail.route] };
        save(trail);
      }
      hint.textContent = t('lights.' + result, { used: i, n: Math.abs(challenges[trail.stage]!.steps - i) });
      controls(result === 'success');
      (result === 'success' ? next : run).focus();
    });
  }
  const observe = new ResizeObserver(resize);
  observe.observe(top);
  observe.observe(bottom);
  observe.observe(panel);
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    const id = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (id < 0) return;
    const to = (
      {
        ArrowLeft: id % 5 ? id - 1 : id,
        ArrowRight: id % 5 !== 4 ? id + 1 : id,
        ArrowUp: id - 5,
        ArrowDown: id + 5,
      } as Record<string, number>
    )[e.key];
    if (to !== undefined) {
      e.preventDefault();
      buttons[to]?.focus();
    }
  };
  window.addEventListener('keydown', key);
  function close(cleanup = false) {
    observe.disconnect();
    window.removeEventListener('keydown', key);
    panel.remove();
    el.classList.remove('on-trail');
    view.preview(undefined);
    if (!cleanup) exit();
  }
  redraw(trail);
  buttons[trail.route.at(-1) ?? 0]!.focus();
  return () => close(true);
}
