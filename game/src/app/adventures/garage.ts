import { t } from '@content/strings';
import type { AudioPromptService } from '@core/ports';
import { currentCourse, courses, paints, trace, type RobotBuild, type Workshop } from '@core/session/factory';
import { h } from '@ui/overlays/dom';
import './garage.css';

const arrows = { forward: '↑', left: '↶', right: '↷' } as const;

function preview(robot: RobotBuild) {
  const bay = h('div', 'rf-garage-preview');
  const model = h('div', 'rf-garage-model');
  model.setAttribute('aria-hidden', 'true');
  model.style.setProperty('--robot-paint', paints[robot.paint]!);
  for (let i = 0; i < robot.wheels; i++) model.append(h('span', 'rf-garage-wheel wheel-' + i));
  const body = h('span', 'rf-garage-body');
  if (robot.stripe) body.classList.add('striped');
  body.append(h('span', 'rf-garage-lights'));
  model.append(body, h('span', robot.tank ? 'rf-garage-tank' : 'rf-garage-brush'));
  bay.append(model);

  const course = currentCourse(robot);
  const route = h('div', 'rf-garage-map');
  route.setAttribute('role', 'img');
  route.setAttribute(
    'aria-label',
    t('factory.map', {
      target: course.target + 1,
      crates: course.crates.map((i) => i + 1).join(', ') || t('factory.none'),
    }),
  );
  const visited = new Set(robot.commands.map((_, i) => trace(robot, i + 1).cell));
  for (let i = 0; i < 16; i++) {
    const tile = h(
      'span',
      '',
      i === 12 ? '↑' : i === course.target ? '★' : course.crates.includes(i) ? '▣' : '',
    );
    if (visited.has(i)) tile.classList.add('travelled');
    route.append(tile);
  }
  bay.append(route);
  return bay;
}

function describe(robot: RobotBuild) {
  return t(robot.stripe ? 'factory.striped' : 'factory.robot', {
    colour: t('factory.paint' + robot.paint),
    kind: t(robot.tank ? 'factory.water' : 'factory.sweep'),
  });
}

interface GarageActions {
  keep(): void;
  open(index: number): void;
  remove(index: number): void;
}

export function renderGarage(
  host: HTMLElement,
  w: Workshop,
  audio: AudioPromptService,
  actions: GarageActions,
) {
  function button(key: string, press: () => void) {
    const element = h('button', '', t(key));
    element.type = 'button';
    element.dataset.key = key;
    element.onclick = press;
    audio.attachHoldToHear(element, key);
    return element;
  }
  function card(robot: RobotBuild, label: string) {
    const card = h('article', 'rf-garage-card');
    const course =
      robot.course === courses.length - 1 ? t('factory.custom') : t('factory.track', { n: robot.course + 1 });
    const path = h('p', 'rf-garage-commands', robot.commands.map((command) => arrows[command]).join(' '));
    path.setAttribute('role', 'img');
    path.setAttribute('aria-label', robot.commands.map((command) => t('robot.' + command)).join(', '));
    path.hidden = !robot.commands.length;
    card.append(
      h('h3', '', label),
      preview(robot),
      h('strong', '', describe(robot)),
      h('small', '', t('factory.garageRoute', { course, n: robot.commands.length })),
      path,
      h('small', '', t('factory.wheels', { n: robot.wheels })),
    );
    if (robot.tank) card.append(h('small', '', t('factory.load', { n: robot.capacity })));
    return card;
  }
  const current = card(w, t('factory.garageCurrent'));
  current.classList.add('rf-garage-current');
  const keep = button('factory.keepBuild', actions.keep);
  keep.classList.add('primary');
  current.append(keep);
  const shelf = h('div', 'rf-garage-shelf');
  for (const [index, robot] of (w.garage ?? []).entries()) {
    const name = t('factory.garageName', { n: index + 1 });
    const saved = card(robot, name);
    const row = h('div', 'rf-row rf-garage-actions');
    const open = button('factory.openBuild', () => actions.open(index));
    open.setAttribute('aria-label', t('factory.openNamed', { name }));
    const remove = button('factory.removeBuild', () => {
      const confirmText = h('span', '', t('factory.confirmRemove', { name }));
      const confirm = button('factory.removeBuild', () => actions.remove(index));
      const cancel = button('factory.cancelRemove', () => {
        row.replaceChildren(open, remove);
        remove.focus();
      });
      row.replaceChildren(confirmText, confirm, cancel);
      confirm.focus();
    });
    remove.setAttribute('aria-label', t('factory.removeNamed', { name }));
    row.append(open, remove);
    saved.dataset.build = String(index);
    saved.append(row);
    shelf.append(saved);
  }
  if (!shelf.children.length) shelf.append(h('p', '', t('factory.garageEmpty')));
  host.replaceChildren(h('p', '', t('factory.garageHelp')), current, shelf);
  return keep;
}
