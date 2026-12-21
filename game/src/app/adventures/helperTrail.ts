import {
  clearings,
  nearPlace,
  needed,
  nextTrip,
  places,
  repair,
  trailState,
  type Place,
} from '@core/session/helperTrail';
import type { Workshop } from '@core/session/factory';
import type { Part, Yard } from '@core/session/factoryYard';
import type { AudioPromptService } from '@core/ports';
import { h } from '@ui/overlays/dom';
import { t } from '@content/strings';
import './helperTrail.css';

export function helperTrail(
  host: HTMLElement,
  robot: Workshop,
  initial: Yard,
  save: (y: Yard) => void,
  make: (p: Part) => void,
  reduced: boolean,
  audio: AudioPromptService,
  exit: () => void,
) {
  let yard = initial,
    trail = trailState(yard.trail),
    disposed = false;
  let view: ReturnType<typeof import('../../worlds/robot-factory/trail').driveTrail> | undefined;
  const scene = h('div', 'rt-land');
  const head = h('div', 'rt-head');
  const title = h('strong');
  head.append(title);
  function button(parent: HTMLElement, key: string, action: () => void, slots?: Record<string, string>) {
    const b = h('button', '', t(key, slots));
    b.type = 'button';
    b.dataset.key = key;
    b.onclick = action;
    audio.attachHoldToHear(b, key, slots);
    parent.append(b);
    return b;
  }
  button(head, 'trail.exit', exit);
  const panel = h('div', 'rt-panel');
  const line = h('div', 'rt-line');
  line.setAttribute('role', 'status');
  const actions = h('div', 'rf-row');
  const destinations = h('div', 'rt-destinations');
  const instruction = h('p', 'rt-drive', t('trail.drive'));
  panel.append(line, actions, destinations);
  host.append(scene, head, instruction, panel);
  const nav = new Map<Place, HTMLButtonElement>();
  function arrive(x: number, z: number) {
    if (disposed) return;
    update({ ...yard, trail: { ...trail, x, z } });
  }
  function update(y: Yard) {
    yard = y;
    trail = trailState(yard.trail);
    save(yard);
    view?.show(yard, trail);
    paint();
  }
  for (const place of places) {
    nav.set(
      place,
      button(destinations, 'trail.' + place, () => {
        if (view) view.go(...clearings[place]);
        else arrive(...clearings[place]);
      }),
    );
  }
  function paint() {
    title.textContent = t('trail.rides', { n: trail.trip + 1 });
    const at = nearPlace(trail);
    const wasFocused = actions.contains(document.activeElement);
    actions.replaceChildren();
    for (const [id, el] of nav) {
      el.setAttribute('aria-pressed', String(at === id));
      const tick = trail.helped.includes(id);
      el.textContent = (tick ? '✓ ' : '') + t('trail.' + id);
      el.setAttribute('aria-label', t('trail.' + id));
      el.setAttribute(
        'aria-description',
        tick ? t('trail.' + id + '.help') : t('yard.needs', { list: t('yard.' + needed(trail, id)) }),
      );
    }
    if (trail.helped.length === places.length) {
      line.textContent = t('trail.done');
      button(actions, 'trail.again', () => update(nextTrip(yard)));
    } else if (!at) line.textContent = t('trail.find');
    else if (trail.helped.includes(at)) line.textContent = t('trail.' + at + '.help');
    else {
      const part = needed(trail, at);
      const name = t('trail.' + at);
      line.textContent = t('trail.need', { name, part: t('yard.' + part) });
      if (yard.cargo === part) button(actions, 'trail.fix', () => update(repair(yard))).className = 'primary';
      else {
        button(actions, 'trail.spare', () =>
          update({ ...repair({ ...yard, cargo: part }), cargo: yard.cargo }),
        );
        button(actions, 'trail.make', () => make(part), { part: t('yard.' + part) });
      }
    }
    if (wasFocused)
      (actions.querySelector('button') ?? nav.get(at ?? 'orchard'))?.focus({ preventScroll: true });
  }
  paint();
  head.querySelector('button')?.focus();
  void import('../../worlds/robot-factory/trail')
    .then(({ driveTrail }) => {
      if (disposed) return;
      view = driveTrail(scene, robot, trail, reduced, arrive);
      view.show(yard, trail);
    })
    .catch(() => {
      scene.hidden = instruction.hidden = true;
      host.classList.add('rt-simple');
    });
  return () => {
    view?.checkpoint();
    disposed = true;
    view?.destroy();
  };
}
