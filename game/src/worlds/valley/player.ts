import { h } from '@ui/overlays/dom';
import type { JourneySession } from '../../app/adventures/session';
import { type Action, type ProjectPlace, type PlaceGame, newPlaces, projectNames } from './contract';
import { disposeScene, openStage } from './stage';
import './player.css';

export function playPlace(
  root: HTMLElement,
  id: ProjectPlace,
  game: PlaceGame,
  session: JourneySession,
  look: unknown,
  reduced: boolean,
  back: () => void,
) {
  root.classList.add('place-game');
  root.dataset.place = id;
  const header = h('header'),
    land = h('div', 'place-scene'),
    footer = h('footer');
  const label = h('h1', '', projectNames[id]);
  const prompt = h('p', 'place-message');
  prompt.setAttribute('role', 'status');
  const commands = h('div', 'place-tools'),
    error = h('div', 'place-error');
  error.setAttribute('role', 'alert');
  const menu = h('dialog', 'place-list');
  const options = h('div', 'place-options');
  const equivalent = h('div', 'place-fallback');
  const btn = (name: string, fn: () => void) => {
    const b = h('button', '', name);
    b.type = 'button';
    b.onclick = fn;
    return b;
  };
  const close = btn('Back to play', () => menu.close());
  const show = btn('Actions', () => menu.showModal());
  show.setAttribute('aria-haspopup', 'dialog');
  menu.setAttribute('aria-label', 'Places and things to do');
  menu.append(close, options);
  let leaving = false;
  const out = btn('Zoom out', async () => {
    if (leaving || disposed) return;
    leaving = true;
    out.disabled = true;
    root.setAttribute('aria-busy', 'true');
    try {
      // The map is a safe restart point. Do not expose it while a burst
      // of keyboard edits is still being written to this keeper's store.
      await session.flush();
      if (disposed) return;
      const retry = error.querySelector('button');
      if (retry) {
        retry.focus();
        return;
      }
      back();
    } finally {
      leaving = false;
      out.disabled = false;
      root.removeAttribute('aria-busy');
    }
  });
  header.append(out, label, show);
  footer.append(error, prompt, commands);
  root.append(land, header, footer, menu);
  let data = session.project(id),
    version = 0,
    disposed = false;
  let stage: ReturnType<typeof openStage> | undefined;
  try {
    stage = openStage(land, look, reduced, run);
  } catch {
    land.replaceChildren(equivalent);
    root.classList.add('no-scene');
    show.hidden = true;
  }
  const render = game({
    saved: data.data,
    challenge: session.challenge,
    // The fallback has no animation loop to finish journeys.
    reduced: reduced || !stage,
    gifts: Object.fromEntries(newPlaces.map((p) => [p, session.project(p).gifts])),
    change(next, outcome) {
      if (disposed) return;
      data = {
        data: next,
        gifts: data.gifts + (outcome?.gifts ?? 0),
        jobs: data.jobs + (outcome?.jobs ?? 0),
      };
      const seq = ++version;
      const snapshot = structuredClone(data);
      function save() {
        void session.saveProject(id, snapshot, outcome?.skill, outcome?.result, outcome?.check).then(
          () => {
            if (seq === version) error.replaceChildren();
          },
          () => {
            if (seq === version)
              error.replaceChildren(
                btn('Could not save. Try again', save),
                btn('Leave without saving this change', back),
              );
          },
        );
      }
      save();
      redraw();
    },
    redraw,
  });
  function run(a: Action) {
    if (disposed || leaving || a.disabled) return;
    if (menu.open) menu.close();
    a.run();
  }
  function control(a: Action, approach = false) {
    const b = btn(a.label, () => {
      if (approach && stage && !a.instant) {
        if (disposed || leaving || a.disabled) return;
        if (menu.open) menu.close();
        stage.choose(a);
      } else run(a);
    });
    b.dataset.action = a.id;
    b.disabled = !!a.disabled;
    if (a.selected !== undefined) b.setAttribute('aria-pressed', String(a.selected));
    return b;
  }
  function redraw() {
    if (disposed) return;
    const active = document.activeElement as HTMLElement | null;
    const key = active?.dataset.action;
    const keyboard = active?.matches(':focus-visible');
    const next = render();
    label.textContent = next.job || projectNames[id];
    prompt.textContent = next.message;
    if (next.job) root.dataset.activity = next.job;
    else delete root.dataset.activity;
    commands.replaceChildren(...(next.tools ?? []).map(a => control(a)));
    if (stage) {
      options.replaceChildren(...next.actions.map(a => control(a, !!next.vehicle && !reduced)));
      stage.show(next);
    } else {
      equivalent.replaceChildren(...next.actions.map(a => control(a)));
      disposeScene(next.scene);
    }
    if (key && keyboard) {
      const b = [...root.querySelectorAll<HTMLButtonElement>('[data-action]')].find(
        (b) => b.dataset.action === key && !b.disabled && !b.closest('dialog'),
      );
      (b ?? (stage ? show : out)).focus({ preventScroll: true });
    }
  }
  redraw();
  label.tabIndex = -1;
  label.focus({ preventScroll: true });
  return () => {
    disposed = true;
    stage?.destroy();
    menu.remove();
  };
}
