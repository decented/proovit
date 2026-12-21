import { lightTrail } from './lightTrail';
import { trailState, nearPlace, needed } from '@core/session/helperTrail';
import { helperTrail } from './helperTrail';
import { factoryProjects } from './factoryProjects';
import type { BandInstrument } from '@core/session/factoryProjects';
import {
  plant,
  plants,
  beds,
  produce,
  collect,
  fit,
  machines,
  parts,
  toggleMachine,
  yardState,
  yardStations,
  swapStations,
  type Station,
  type Yard,
} from '@core/session/factoryYard';
import type { Workshop } from '@core/session/factory';
import type { AudioPromptService } from '@core/ports';
import { t } from '@content/strings';
import { h } from '@ui/overlays/dom';

export interface YardOptions {
  railwayParts?: boolean;
  pending?: string;
  blocked: boolean;
  sound: (instrument: BandInstrument) => void;
}

export function factoryYard(
  host: HTMLElement,
  w: Workshop,
  save: (yard: Yard) => void,
  choose: (id: string) => void,
  reduced: boolean,
  audio: AudioPromptService,
  options: YardOptions,
  tabs: HTMLElement,
) {
  let yard = yardState(w.yard),
    disposed = false;
  let view: ReturnType<typeof import('../../worlds/robot-factory/yard').openYard> | undefined;
  const board = h('div', 'rf-yard-view');
  board.setAttribute('aria-hidden', 'true');
  const projects = h('div', 'rf-docks');
  const stores = h('div', 'rf-docks');
  const status = h('div', 'rf-status');
  status.setAttribute('role', 'status');
  const actions = h('div', 'rf-row');
  const nav = new Map<Station, HTMLButtonElement>();
  const details = h('div', 'rf-yard-details');
  const order = h('div', 'rf-row');
  const camera = h('div', 'rf-row');
  const guide = h('div', 'rf-yard-guide rf-row');
  const links = h('div', 'rf-row rf-links');
  details.append(status, guide, actions, order, links, camera);
  host.append(projects, board, stores, details);
  function button(parent: HTMLElement, key: string, press: () => void, slots?: Record<string, string>) {
    const el = h('button', '', t(key, slots));
    el.type = 'button';
    el.onclick = press;
    el.dataset.key = key;
    audio.attachHoldToHear(el, key, slots);
    parent.append(el);
    return el;
  }
  // Use the identical challenges and saved drawing in the keyboard-only workshop.
  let closeLights: (() => void) | undefined;
  const lights = button(camera, 'lights.open', () => {
    const modal = h('dialog', 'potter lt-basic');
    modal.setAttribute('aria-label', t('lights.open'));
    host.append(modal);
    modal.showModal();
    view?.suspend(true);
    const finish = () => {
      closeLights = undefined;
      modal.close();
      modal.remove();
      view?.suspend(false);
      lights.focus();
    };
    const dispose = lightTrail(modal, { button }, {
      floorSize(top, bottom) {
        const width = modal.clientWidth;
        const room = modal.clientHeight - top - bottom;
        const size = Math.min((width - 12) / 5, room / 3, 150);
        return Array.from({ length: 15 }, (_, i) => ({
          x: width / 2 + (i % 5 - 2) * size,
          y: top + room / 2 + (Math.floor(i / 5) - 1) * size,
          size,
        }));
      },
      preview() {},
      follow(route, progress) { progress(route.length - 1); },
    }, yard.lights, lights => change({ ...yard, lights }), finish);
    closeLights = () => { dispose(); finish(); };
    modal.oncancel = e => { e.preventDefault(); closeLights?.(); };
  });
  let close = false;
  const zoom = button(camera, 'yard.zoom', () => {
    close = !close;
    view?.zoom(close);
    zoom.setAttribute('aria-pressed', String(close));
  });
  zoom.hidden = true;
  const dusk = button(camera, 'yard.dusk', () => change({ ...yard, dusk: !yard.dusk }));
  dusk.hidden = true;
  let draft: Yard | undefined;
  let selected: Station | undefined;
  const editor = h('div', 'rf-row');
  details.append(editor);
  const arrange = button(camera, 'yard.arrange', () => {
    if (close) zoom.click();
    draft = yard;
    previewLayout();
    nav.get(yard.at)?.focus({ preventScroll: true });
  });
  function endLayout(keep: boolean) {
    const result = keep ? draft : undefined;
    draft = undefined;
    selected = undefined;
    if (result && result !== yard) change(result);
    else {
      view?.show(yard);
      draw();
    }
    arrange.focus({ preventScroll: true });
  }
  button(editor, 'yard.keep', () => endLayout(true)).className = 'primary';
  button(editor, 'yard.restore', () => {
    if (draft) draft = { ...draft, layout: undefined };
    selected = undefined;
    previewLayout();
  });
  button(editor, 'yard.cancel', () => endLayout(false));
  const label = (s: Station) => 'yard.' + s;
  const dialog = h('dialog', 'rf-yard-dialog');
  const heading = h('h2');
  const dismiss = h('div', 'rf-row');
  const panel = h('div', 'rf-panel-content');
  dismiss.append(heading);
  button(dismiss, 'yard.back', () => dialog.close());
  dialog.append(dismiss, panel);
  host.append(dialog);
  let disposeProject: (() => void) | undefined;
  const tidy = () => {
    disposeProject?.();
    disposeProject = undefined;
    panel.replaceChildren();
  };
  dialog.onclose = () => {
    if (!dialog.open) {
      tidy();
      if (!disposed) view?.suspend(false);
    }
  };
  function open(title: string) {
    tidy();
    heading.textContent = t(title);
    dialog.setAttribute('aria-label', t(title));
    view?.suspend(true);
    if (!dialog.open) dialog.showModal();
  }
  function community() {
    open('yard.projects');
    function paintProjects() {
      tidy();
      disposeProject = factoryProjects(
        panel,
        yard,
        (data) => {
          change({ ...yard, projects: data });
          paintProjects();
        },
        (at) => {
          dialog.close();
          visit(at);
          nav.get(at)?.focus({ preventScroll: true });
        },
        reduced,
        audio,
        options.sound,
      );
    }
    paintProjects();
  }
  function jobs() {
    open('yard.jobs');
    panel.append(h('p', '', t('yard.jobIntro')));
    for (const machine of machines) {
      const row = h('div', 'rf-row rf-job-line');
      const missing = parts.filter((p) => !yard.installed[machine].includes(p));
      const name = t(label(machine));
      const info = h('div');
      info.append(
        h('strong', '', name),
        h(
          'p',
          '',
          missing.length
            ? t('yard.needs', { list: missing.map((p) => t(label(p))).join(', ') })
            : t(yard.paused.includes(machine) ? 'yard.still' : 'yard.running'),
        ),
      );
      row.append(info);
      const target = yard.cargo && missing.includes(yard.cargo) ? machine : (missing[0] ?? machine);
      button(
        row,
        'yard.go',
        () => {
          dialog.close();
          change({ ...yard, at: target, guide: missing.length ? machine : undefined });
          nav.get(target)?.focus({ preventScroll: true });
        },
        { name },
      );
      panel.append(row);
    }
    button(panel, 'yard.free', () => {
      dialog.close();
      change({ ...yard, guide: undefined });
    });
  }
  const trailDialog = h('dialog', 'rt-trip');
  trailDialog.setAttribute('aria-label', t('trail.name'));
  host.append(trailDialog);
  let endRide: (() => void) | undefined;
  function closeTrip() {
    endRide?.();
    endRide = undefined;
    trailDialog.replaceChildren();
    trailDialog.classList.remove('rt-simple');
    if (trailDialog.open) trailDialog.close();
    if (!disposed) view?.suspend(false);
  }
  trailDialog.addEventListener('cancel', closeTrip);
  const ride = button(tabs, 'trail.name', () => {
    trailDialog.showModal();
    view?.suspend(true);
    trailDialog.querySelector('button')?.focus();
    endRide = helperTrail(
      trailDialog,
      w,
      yard,
      change,
      (p) => {
        closeTrip();
        visit(p);
        nav.get(p)?.focus({ preventScroll: true });
      },
      reduced,
      audio,
      closeTrip,
    );
  });
  button(links, 'yard.jobs', jobs);
  button(links, 'yard.projects', community);
  function showGuide() {
    guide.replaceChildren();
    const trail = trailState(yard.trail);
    const recipient = nearPlace(trail);
    if (recipient && !trail.helped.includes(recipient) && yard.cargo === needed(trail, recipient)) {
      button(guide, 'trail.return', () => ride.click(), { name: t('trail.' + recipient) }).className =
        'primary';
      return;
    }
    const m = yard.guide;
    if (!m) {
      if (machines.every((id) => !yard.installed[id].length)) {
        guide.append(h('p', '', t(yard.cargo ? 'yard.drive' : 'yard.spare')));
        button(guide, 'yard.help', jobs);
      }
      return;
    }
    const missing = parts.filter((p) => !yard.installed[m].includes(p));
    const next = yard.cargo && missing.includes(yard.cargo) ? m : missing[0];
    const name = t(label(m));
    if (!next) guide.append(h('p', '', t('yard.guideDone', { name })));
    else {
      guide.append(h('strong', '', t('yard.guiding', { name })));
      if (next !== yard.at)
        button(guide, 'yard.go', () => visit(next), { name: t(label(next)) }).className = 'primary';
      else guide.append(h('p', '', t(next === m ? 'yard.put' : 'yard.get', { name })));
    }
    button(guide, 'yard.free', () => change({ ...yard, guide: undefined }));
  }
  function change(next: Yard) {
    yard = next;
    save(yard);
    view?.show(yard);
    draw();
  }
  function positionButtons(state: Yard) {
    const positions = yardStations(state);
    positions.forEach((id, i) => {
      const row = i < 3 ? projects : stores;
      const el = nav.get(id)!;
      if (row.children[i % 3] !== el) row.insertBefore(el, row.children[i % 3] ?? null);
      el.setAttribute('aria-pressed', String(id === (draft ? selected : yard.at)));
    });
    editor.hidden = !draft;
    ride.disabled = !!draft;
    guide.hidden = links.hidden = actions.hidden = order.hidden = camera.hidden = !!draft;
    host.classList.toggle('rf-arranging', !!draft);
  }
  function previewLayout(message?: string) {
    if (!draft) return;
    positionButtons(draft);
    status.textContent =
      message ?? (selected ? t('yard.with', { name: t(label(selected)) }) : t('yard.swap'));
    view?.show(draft);
  }
  function visit(at: Station) {
    if (draft) {
      if (!selected || selected === at) {
        selected = selected === at ? undefined : at;
        previewLayout();
      } else {
        const next = swapStations(draft, selected, at);
        if (next === draft) {
          selected = at;
          previewLayout();
        } else {
          const message = t('yard.swapped', { a: t(label(selected)), b: t(label(at)) });
          selected = undefined;
          draft = next;
          previewLayout(message);
        }
      }
      nav.get(at)?.focus({ preventScroll: true });
      return;
    }
    if (yard.at !== at) change({ ...yard, position: undefined, at });
    else view?.show(yard);
  }
  for (const at of [...machines, ...parts]) {
    const el = button(machines.some((m) => m === at) ? projects : stores, label(at), () => visit(at));
    el.onkeydown = (event) => {
      if (event.key === 'Escape' && draft) {
        endLayout(false);
        return;
      }
      const positions = yardStations(draft ?? yard);
      const idx = positions.indexOf(at);
      const next = {
        ArrowUp: idx % 3,
        ArrowDown: (idx % 3) + 3,
        ArrowLeft: Math.max(idx - (idx % 3), idx - 1),
        ArrowRight: Math.min(idx - (idx % 3) + 2, idx + 1),
      }[event.key];
      const station = next === undefined ? undefined : positions[next];
      if (station) {
        event.preventDefault();
        if (!draft) visit(station);
        nav.get(station)?.focus({ preventScroll: true });
      }
    };
    nav.set(at, el);
  }
  function draw() {
    lights.hidden = yard.installed.mill.length !== parts.length;
    const focus = actions.contains(document.activeElement)
      ? (document.activeElement as HTMLElement).dataset.key
      : undefined;
    dusk.setAttribute('aria-pressed', String(!!yard.dusk));
    positionButtons(yard);
    showGuide();
    const machine = machines.find((m) => m === yard.at);
    const part = parts.find((p) => p === yard.at);
    const text = [
      t(label(yard.at)),
      yard.cargo ? t('yard.carry', { part: t(label(yard.cargo)) }) : t('yard.empty'),
    ];
    actions.replaceChildren();
    if (part) {
      button(actions, options.railwayParts ? 'village.get' : 'yard.pick', () =>
        change(collect(yard, part)),
      ).disabled = yard.cargo === part;
      if (options.pending)
        button(actions, 'yard.continue', () => choose(part), { place: t(options.pending) });
      else if (!options.blocked) button(actions, 'yard.sort', () => choose(part));
      if (yard.cargo) text.push(t('yard.drive'));
    }
    if (machine) {
      const missing = parts.filter((p) => !yard.installed[machine].includes(p));
      if (missing.length) {
        text.push(t('yard.needs', { list: missing.map((p) => t(label(p))).join(', ') }));
        if (yard.cargo && missing.includes(yard.cargo)) {
          button(actions, 'yard.fit', () => change(fit(yard, machine))).className = 'primary';
        }
        for (const p of missing) if (p !== yard.cargo) button(actions, 'yard.fetch.' + p, () => visit(p));
      } else {
        const stopped = yard.paused.includes(machine);
        text.push(t(stopped ? 'yard.still' : 'yard.running'));
        button(actions, stopped ? 'yard.start' : 'yard.stop', () => change(toggleMachine(yard, machine)));
      }
      button(actions, 'yard.paint', () =>
        change({ ...yard, colours: { ...yard.colours, [machine]: (yard.colours[machine] + 1) % 4 } }),
      );
    }
    order.replaceChildren();
    if (yard.order === 'grown') {
      const choice = h('select');
      choice.setAttribute('aria-label', t('yard.bed'));
      for (let i = 0; i < beds; i++) {
        const plantName = yard.border?.[i];
        choice.append(
          new Option(
            t('yard.plot', { n: i + 1, kind: t(plantName ? 'yard.' + plantName : 'yard.open') }),
            String(i),
          ),
        );
      }
      choice.value = String(Array.from({ length: beds }, (_, i) => i).find((i) => !yard.border?.[i]) ?? 0);
      order.append(choice);
      for (const kind of plants)
        button(order, 'yard.' + kind, () => change(plant(yard, Number(choice.value), kind)));
    } else if (yard.order || (machine && yard.installed[machine].length === 3)) {
      const destination = yard.order === 'packed' ? 'train' : yard.order === 'delivered' ? 'garden' : 'mill';
      order.append(h('p', '', t('yard.hint.' + destination)));
      if (machine !== destination) button(order, 'yard.next', () => visit(destination));
      else if (produce(yard) !== yard)
        button(order, 'yard.make.' + destination, () => change(produce(yard))).className = 'primary';
    }
    status.textContent = text.join(' · ');
    if (focus)
      (
        actions.querySelector<HTMLElement>('[data-key="' + focus + '"]:enabled') ??
        actions.querySelector<HTMLElement>('button:enabled') ??
        nav.get(yard.at)
      )?.focus({ preventScroll: true });
  }
  draw();
  void import('../../worlds/robot-factory/yard')
    .then(({ openYard }) => {
      if (!disposed) {
        view = openYard(board, w, draft ?? yard, reduced, visit);
        zoom.hidden = dusk.hidden = false;
        view.suspend(dialog.open || trailDialog.open);
      }
    })
    .catch(() => {
      board.hidden = true;
    });
  return () => {
    disposed = true;
    closeLights?.();
    ride.remove();
    closeTrip();
    tidy();
    if (dialog.open) dialog.close();
    view?.destroy();
  };
}
