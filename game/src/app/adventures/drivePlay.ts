import { lightTrail } from './lightTrail';
import { frame, pin, type PlayControls } from './scenePlay';
import {
  asMachine,
  asPart,
  act,
  firstMissing,
  looseGear,
  location,
  newDrive,
  suggested,
  workHere,
  type Target,
} from '@core/session/drive';
import { machines, parts, plant, plants, yardStations, beds, type Yard } from '@core/session/factoryYard';
import type { Point } from '@core/session/drivePaths';
import type { Workshop } from '@core/session/factory';
import { h } from '@ui/overlays/dom';
import { t } from '@content/strings';

export function drivePlay(
  el: HTMLElement,
  opts: PlayControls,
  w: Workshop,
  save: (workshop: Workshop) => void,
  sound: () => void,
) {
  let yard = newDrive(w.yard);
  const ui = frame(el, opts);
  let view: ReturnType<typeof import('../../worlds/robot-factory/drive').drive> | undefined;
  let disposed = false,
    selected: Target | undefined,
    key = '',
    slots: Record<string, string> = {},
    timer = 0;
  const stick = h('div', 'potter-stick');
  stick.setAttribute('aria-hidden', 'true');
  stick.title = t('play.joystick');
  const knob = h('span');
  stick.append(knob);
  ui.foot.append(stick);
  let finger: number | undefined;
  function steer(e: PointerEvent) {
    if (finger !== e.pointerId) return;
    const rect = stick.getBoundingClientRect();
    const x = e.clientX - rect.left - rect.width / 2,
      z = e.clientY - rect.top - rect.height / 2;
    const scale = Math.max(rect.width * 0.27, Math.hypot(x, z));
    knob.style.transform =
      'translate(' + (x / scale) * rect.width * 0.23 + 'px,' + (z / scale) * rect.height * 0.23 + 'px)';
    view?.steer(x / scale, z / scale);
  }
  stick.onpointerdown = (e) => {
    finger = e.pointerId;
    stick.setPointerCapture(finger);
    steer(e);
  };
  stick.onpointermove = steer;
  stick.onlostpointercapture = () => {
    finger = undefined;
    knob.style.transform = '';
    view?.steer(0, 0);
  };
  const go = (id: Target) => {
    view?.go(id);
  };
  let talk = h('button');
  el.append(talk);
  talk.className = 'potter-action';
  talk.hidden = true;
  const build = opts.projects && ui.button(ui.foot,'station.factory',()=>opts.projects!());
  let tray: (typeof parts)[number] | undefined;
  const sort = ui.button(ui.foot, 'play.sort', () => {
    if (tray) opts.choose(tray);
  });
  sort.hidden = true;
  for (const id of [...machines, ...parts])
    ui.button(ui.content, 'play.route', () => go(id), { place: t('yard.' + id) });
  const label = (id: string) => t('play.' + id);
  function prompt(id: Target) {
    if (id === 'loose') return 'play.gear';
    const m = asMachine(id);
    if (m) {
      const place = label(m);
      if (yard.cargo && !yard.installed[m].includes(yard.cargo)) {
        slots = { place, part: label(yard.cargo) };
        return m === 'mill' && yard.cargo === 'cog' ? 'play.fitMill' : 'play.repair';
      }
      const next = firstMissing(yard, m);
      if (next) {
        slots = { place, part: label(next) };
        return 'play.fetch';
      }
      if (workHere(yard, m))
        return yard.order === 'grown' ? 'play.plant' : m === 'mill' ? 'play.pack' : 'yard.make.' + m;
      return yard.paused.includes(m) ? 'yard.start' : 'yard.stop';
    }
    slots = { part: label(id) };
    return yard.cargo ? 'play.replace' : 'play.load';
  }
  function actOn(id: Target) {
    const m = asMachine(id);
    const missing = m && firstMissing(yard, m);
    if (m && missing && (!yard.cargo || yard.installed[m].includes(yard.cargo))) {
      yard = { ...yard, guide: m };
      view?.go(missing);
    } else go(id);
  }

  function focus(p: Point, busy: boolean) {
    if (busy) {
      talk.hidden = sort.hidden = true;
      return;
    }
    let id = suggested(yard);
    const nearby = [...parts, ...machines].find((s) => {
      const q = location(yard, s);
      return Math.hypot(q.x - p.x, q.z - p.z) < 1.55;
    });
    if (nearby && nearby !== yard.cargo && (!looseGear(yard) || nearby !== 'mill')) {
      const m = asMachine(nearby);
      if (
        !m ||
        workHere(yard, m) ||
        yard.paused.includes(m) ||
        (yard.cargo && !yard.installed[m].includes(yard.cargo)) ||
        (!yard.guide && firstMissing(yard, m))
      )
        id = nearby;
    }
    if (selected !== id || talk.hidden) {
      selected = id;
      slots = {};
      key = prompt(id);
      const wasFocused = talk === document.activeElement;
      talk.remove();
      talk = ui.button(el, key, () => actOn(id), slots);
      talk.className = 'potter-action';
      if (wasFocused) talk.focus({ preventScroll: true });
      talk.dataset.target = id;
    }
    tray = nearby && asPart(nearby);
    sort.hidden = !tray;
    if(build)build.hidden=!!tray;
    return id;
  }
  function notice() {
    if (looseGear(yard)) ui.notice('play.wind');
    else if (yard.cargo) {
      const goal = suggested(yard);
      ui.notice(goal === 'mill' && yard.cargo === 'cog' ? 'play.now' : 'play.transport', {
        place: label(goal),
        part: label(yard.cargo),
      });
    } else if (yard.guide && firstMissing(yard, yard.guide))
      ui.notice('play.need', { place: label(yard.guide), part: label(firstMissing(yard, yard.guide)!) });
    else if (yard.order)
      ui.notice('play.' + { packed: 'packed', delivered: 'sent', grown: 'grew' }[yard.order]);
    else ui.notice('play.walk');
  }
  let leaveTrail: (() => void) | undefined;
  const lights = ui.button(el.querySelector<HTMLElement>('.potter-head')!, 'lights.open', () => {
    if (!view || leaveTrail || el.querySelector('dialog[open]')) return;
    leaveTrail = lightTrail(
      el,
      ui,
      view,
      yard.lights,
      (lights) => {
        yard = { ...yard, lights, position: view!.position() };
        save({ ...w, yard });
      },
      () => {
        leaveTrail = undefined;
        yard = { ...yard, position: view!.position() };
        save({ ...w, yard });
        view!.show(yard);
        lights.focus();
      },
    );
  });
  ui.menu.before(lights);
  const plot = ui.button(ui.foot, 'work.beds', () => choosePlant());
  plot.hidden = true;
  function choosePlant() {
    const before = yard;
    const picker = h('dialog', 'potter-dialog seed-picker');
    picker.setAttribute('aria-label', t('work.beds'));
    const reserve = yard.order === 'packed' || yard.order === 'delivered' ? 1 : 0;
    const title = h('h2', '', t('work.sow', { n: (yard.seeds ?? 1) - reserve }));
    const choices = h('div', 'potter-list');
    picker.append(title, choices);
    el.append(picker);
    for (const kind of plants)
      ui.button(choices, 'yard.' + kind, () => {
        title.textContent = t('work.beds');
        choices.replaceChildren();
        for (let slot = 0; slot < beds; slot++) {
          const spot = yardStations(yard)[Math.floor(slot / 2)]!;
          const existing = yard.border?.[slot];
          const b = ui.button(
            choices,
            'work.place',
            () => {
              picker.close();
              const planted = plant({ ...yard, order: 'grown' }, slot, kind);
              const result = {
                ...planted,
                seeds: Math.max(0, (yard.seeds ?? 1) - 1),
                order: yard.order === 'grown' ? undefined : yard.order,
              };
              save({ ...w, yard: result });
              finish(before, result);
              view?.go(undefined, location(result, spot));
            },
            {
              machine: label(spot),
              side: t(slot % 2 ? 'work.right' : 'work.left'),
              plant: t(existing ? 'yard.' + existing : 'work.empty'),
            },
          );
          b.dataset.bed = String(slot);
          b.disabled = existing === kind;
        }
        ui.button(choices, 'work.change', () => {
          picker.close();
          choosePlant();
        });
        choices.querySelector<HTMLButtonElement>('button:enabled')?.focus();
      });
    ui.button(picker, 'work.finish', () => picker.close());
    picker.onclose = () => picker.remove();
    picker.showModal();
  }
  function arrive(p: Point, id?: Target) {
    const before = yard;
    if (id === 'garden' && yard.order === 'grown' && !yard.cargo) {
      yard = { ...yard, position: p };
      save({ ...w, yard });
      choosePlant();
      return;
    }
    const next = id ? act(yard, id) : yard;
    const result = { ...next, position: p };
    const machine = id && asMachine(id);
    const repair = machine && before.installed !== next.installed && !firstMissing(next, machine);
    const job = repair
      ? machine
      : before.order !== next.order && next.order === 'packed'
        ? 'pack'
        : undefined;
    if (job) {
      yard = { ...before, position: p };
      save({ ...w, yard });
      opts.order(
        job,
        (n) => ({
          workshop: { ...w, yard: job === 'pack' ? { ...result, seeds: (before.seeds ?? 0) + n } : result },
        }),
        (effect) => finish(before, effect.workshop!.yard!, id),
      );
      return;
    }
    save({ ...w, yard: result });
    finish(before, result, id);
  }
  function updatePlot() {
    lights.hidden = !!firstMissing(yard, 'mill');
    // Reserve one packet for the delivery, but let the driver sow the others immediately.
    const spare = (yard.seeds ?? 0) - (yard.order ? 1 : 0);
    plot.hidden = spare < 1;
    plot.textContent = t('work.plant', { n: spare });
  }
  updatePlot();
  function finish(before: Yard, result: Yard, id?: Target) {
    yard = result;
    updatePlot();
    selected = undefined;
    const m = id && asMachine(id);
    const repaired = m && before.installed !== yard.installed && !firstMissing(yard, m);
    const changed = before.order !== yard.order || before.installed !== yard.installed;
    if (changed) sound();
    view?.show(yard, changed);
    clearTimeout(timer);
    if (repaired || before.border !== yard.border) {
      ui.notice(repaired ? (m === 'mill' ? 'play.ready' : 'play.done') : 'play.planted', {
        place: m ? label(m) : '',
      });
      timer = window.setTimeout(notice, 4000);
    } else notice();
  }
  const interact = (e: KeyboardEvent) => {
    if (leaveTrail || el.querySelector('dialog[open]') || e.repeat || e.altKey || e.metaKey || e.ctrlKey)
      return;
    if (e.key.toLowerCase() === 'e' || (e.key === ' ' && !(e.target instanceof HTMLButtonElement))) {
      e.preventDefault();
      if (selected && !talk.hidden) actOn(selected);
    }
  };
  notice();
  window.addEventListener('keydown', interact);
  void import('../../worlds/robot-factory/drive')
    .then(({ drive }) => {
      if (disposed) return;
      view = drive(ui.land, w, yard, opts.reduced, arrive, focus, (x, y) => pin(el, talk, x, y));
    })
    .catch(() => {
      if (!disposed) opts.tools();
    });
  return () => {
    disposed = true;
    clearTimeout(timer);
    window.removeEventListener('keydown', interact);
    leaveTrail?.();
    view?.destroy();
  };
}
