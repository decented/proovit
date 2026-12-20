import type { AudioPromptService } from '@core/ports';
import { t } from '@content/strings';
import { courses, paints, trace, runTrip, maxSteps, type Design, type Workshop } from '@core/session/factory';
import { feel } from '@tuning/index';
import { h } from '@ui/overlays/dom';
import type { JourneySession } from './session';
import './workshop.css';

export const designName = (d: Design) => ({
  colour: t('factory.paint' + d.paint),
  kind: t(d.tank ? 'factory.water' : 'factory.sweep'),
});

export function workshop(
  el: HTMLElement,
  session: JourneySession,
  reduced: boolean,
  completed: number,
  audio: AudioPromptService,
) {
  const board = h('div', 'rf-board');
  const fallback = h('div', 'rf-grid');
  fallback.setAttribute('aria-hidden', 'true');
  board.append(fallback);
  const controls = h('div', 'rf-panel');
  const status = h('div', 'rf-status');
  status.setAttribute('role', 'status');
  const error = h('div');
  error.setAttribute('role', 'alert');
  const caption = h('div', 'rf-caption');
  const side = h('div', 'rf-side');
  side.append(board, caption, status, error);
  el.append(side, controls);
  let w = session.workshop(),
    step = 0,
    message = '',
    timer = 0,
    disposed = false;
  let view: ReturnType<typeof import('../../worlds/robot-factory/stage').stage> | undefined;
  let revision = 0;
  function save(next: Workshop) {
    w = next;
    const rev = ++revision;
    void session.saveWorkshop(w).then(
      () => {
        if (rev === revision) error.replaceChildren();
      },
      () => {
        if (disposed || rev !== revision) return;
        const retry = h('button', '', t('worlds.retry'));
        retry.onclick = () => save(w);
        error.replaceChildren(t('worlds.failed'), retry);
      },
    );
  }
  function stop() {
    window.clearTimeout(timer);
    timer = 0;
  }
  function change(patch: Partial<Workshop>, reset = true) {
    stop();
    if (reset) {
      step = 0;
      message = '';
    }
    save({ ...w, ...patch });
    draw();
  }
  function advance(auto: boolean) {
    stop();
    if (board.getBoundingClientRect().bottom < 0) board.scrollIntoView({ block: 'start' });
    if (step === w.commands.length || trace(w, step).blocked) step = 0;
    step = auto && reduced ? w.commands.length : step + 1;
    const p = trace(w, step);
    message = '';
    if (p.blocked) message = t('factory.stop', { n: p.blocked });
    else if (step === w.commands.length && p.arrived) {
      save(runTrip(w));
      message = t(!w.tank ? 'factory.swept' : w.litres === 6 ? 'factory.watered' : 'factory.trip', {
        n: w.litres,
      });
    } else if (auto && step < w.commands.length)
      timer = window.setTimeout(() => advance(true), feel.factoryStepMs);
    draw(!reduced);
  }
  function draw(animate = false) {
    const focus = controls.contains(document.activeElement)
      ? (document.activeElement as HTMLElement).dataset.key
      : undefined;
    const p = trace(w, step),
      course = courses[w.course]!;
    view?.show(w, step, animate);
    fallback.replaceChildren();
    for (let i = 0; i < 16; i++) {
      const cell = h(
        'span',
        '',
        i === p.cell
          ? ['↑', '→', '↓', '←'][p.direction]
          : course.crates.includes(i)
            ? '▣'
            : i === course.target
              ? w.tank
                ? '🌱'
                : '📄'
              : '',
      );
      if (i === p.cell) cell.style.background = paints[w.paint]!;
      fallback.append(cell);
    }
    caption.textContent = t(w.tank ? 'factory.tank' : 'factory.route');
    board.setAttribute('role', 'img');
    board.setAttribute(
      'aria-label',
      t('factory.map', { target: course.target + 1, crates: course.crates.map((i) => i + 1).join(', ') }),
    );
    status.textContent =
      message ||
      t('factory.location', {
        x: (p.cell % 4) + 1,
        y: 1 + Math.floor(p.cell / 4),
        way: t('factory.dir' + p.direction),
      });
    controls.replaceChildren();
    const row = () => {
      const r = h('div', 'rf-row');
      controls.append(r);
      return r;
    };
    function btn(
      parent: HTMLElement,
      key: string,
      press: () => void,
      selected?: boolean,
      disabled = false,
      slots?: Record<string, number>,
    ) {
      const b = h('button', '', t(key, slots));
      b.type = 'button';
      audio.attachHoldToHear(b, key, slots);
      b.dataset.key = key + (slots?.n ?? '');
      b.onclick = press;
      b.disabled = disabled;
      if (selected !== undefined) b.setAttribute('aria-pressed', String(selected));
      parent.append(b);
      return b;
    }
    const modes = row();
    for (const tank of [false, true])
      btn(modes, tank ? 'factory.water' : 'factory.sweep', () => change({ tank }), w.tank === tank);
    if (w.tank) {
      const loads = row();
      for (const capacity of [2, 3] as const)
        btn(
          loads,
          'factory.load',
          () => change({ capacity, litres: 0 }),
          capacity === w.capacity,
          capacity === w.capacity,
          { n: capacity },
        );
      loads.append(h('span', '', t('factory.delivered', { n: w.litres })));
    }
    const colours = row();
    paints.forEach((colour, paint) => {
      const b = btn(colours, 'factory.paint' + paint, () => change({ paint }), paint === w.paint);
      const chip = h('i');
      chip.style.background = colour;
      b.prepend(chip);
    });
    btn(colours, 'factory.stripe', () => change({ stripe: !w.stripe }), w.stripe);
    const assembly = row();
    assembly.append(h('strong', '', t('factory.wheels', { n: w.wheels })));
    if (w.wheels < 4) {
      btn(assembly, 'factory.fit', () => change({ wheels: w.wheels + 2 }));
      btn(assembly, 'factory.ready', () => change({ wheels: 4 }));
    }
    btn(assembly, 'factory.course', () => change({ course: 1 - w.course, commands: [], litres: 0 }));
    const list = h('div', 'rf-path');
    list.textContent = w.commands.length ? '' : t('robot.empty');
    w.commands.forEach((c, i) => {
      const item = h('span', i === p.step - 1 ? 'active' : '', { forward: '↑', left: '↶', right: '↷' }[c]);
      item.setAttribute('aria-label', t('robot.' + c));
      list.append(item);
    });
    controls.append(list);
    if (w.commands.length === maxSteps) controls.append(h('small', '', t('factory.limit')));
    const commands = row();
    for (const cmd of ['forward', 'left', 'right'] as const)
      btn(
        commands,
        'robot.' + cmd,
        () => change({ commands: [...w.commands, cmd] }),
        undefined,
        w.commands.length >= maxSteps,
      );
    btn(
      commands,
      'robot.undo',
      () => change({ commands: w.commands.slice(0, -1) }),
      undefined,
      !w.commands.length,
    );
    btn(commands, 'factory.clear', () => change({ commands: [] }), undefined, !w.commands.length);
    controls.append(h('small', '', t('factory.tip')));
    const play = row();
    const disabled = w.wheels !== 4 || !w.commands.length;
    btn(
      play,
      timer ? 'factory.pause' : 'factory.run',
      () => {
        if (timer) {
          stop();
          draw();
        } else advance(true);
      },
      undefined,
      disabled,
    ).className = 'primary';
    btn(play, 'factory.step', () => advance(false), undefined, disabled);
    if (w.tested) {
      const tested = row();
      tested.append(h('span', '', t('factory.tested', designName(w.tested))));
      btn(tested, 'factory.send', () => change({ farm: w.tested }, false));
    }
    if (w.farm) {
      const farm = row();
      farm.append(h('strong', '', t('factory.farm', designName(w.farm))));
      btn(farm, 'factory.recall', () => change({ farm: undefined }, false));
      controls.append(h('small', '', t(w.farm.tank ? 'factory.waterHelp' : 'factory.sweepHelp')));
    }
    if (focus)
      controls.querySelector<HTMLElement>('[data-key="' + focus + '"]')?.focus({ preventScroll: true });
  }
  draw();
  const gl = document.createElement('canvas').getContext('webgl2');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  if (gl)
    void import('../../worlds/robot-factory/stage')
      .then(({ stage }) => {
        if (disposed) return;
        view = stage(board, completed);
        fallback.hidden = true;
        view.show(w, step);
      })
      .catch(() => {
        fallback.hidden = false;
      });
  return () => {
    disposed = true;
    stop();
    view?.destroy();
  };
}
