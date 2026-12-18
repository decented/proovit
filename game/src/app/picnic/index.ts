import type { ActivityResult, Clock, GameDayState, ValidatedTaskInstance } from '@core/types';
import type { AudioPromptService } from '@core/ports';
import {
  assessPicnic, canHostPicnic, nextDish, picnicDish, picnicDishes, picnicHelp, selectPlate, startPicnic,
  type PicnicDraft, type PicnicProject,
} from '@core/session/picnic';
import { t } from '@content/strings';
import { button, h, iconLabel, overlay, svgIcon } from '@ui/overlays/dom';
import { LatencyRecorder } from '@ui/minigames/shared/latency';
import { fruitArt } from './art';
import { picnicStyles } from './styles';
import { picnicResult, picnicTask, type PicnicTaskDeps } from './task';

interface PicnicDeps extends PicnicTaskDeps {
  project?: PicnicProject;
  audio: AudioPromptService;
  clock: Clock;
  reducedMotion: boolean;
  onSave: (next: PicnicProject) => Promise<void>;
  onOutcome: (task: ValidatedTaskInstance, result: ActivityResult, next: PicnicProject) => Promise<unknown>;
  onBack: () => void;
}

export function picnicAction(project: PicnicProject | undefined, day: GameDayState, open: () => void) {
  if (!project && !canHostPicnic(day)) return undefined;
  const key = !project ? 'picnic.offer' : project.served === picnicDishes.length ? 'picnic.visit' : 'picnic.continue';
  return { key, open };
}

export function createPicnic(deps: PicnicDeps) {
  const { audio, clock } = deps;
  const now = () => clock.monotonicMs();
  let project = deps.project;
  let busy = false;
  let destroyed = false;
  let latency: LatencyRecorder | undefined;
  let saved = Promise.resolve();
  let retryOutcome: (() => Promise<void>) | undefined;
  const { root, body } = overlay({ titleKey: 'picnic.title', audio, onExit: leave });
  root.classList.add('la-picnic');
  if (deps.reducedMotion) root.classList.add('picnic-still');
  root.append(h('style', undefined, picnicStyles));
  const warning = h('div', 'picnic-save');
  warning.hidden = true;
  warning.setAttribute('role', 'alert');
  warning.append(
    iconLabel({ key: 'picnic.saveError', audio, tag: 'p' }),
    button({ key: 'picnic.save', audio, onPress: () => {
      if (busy) return;
      if (retryOutcome) void retryOutcome();
      else if (project) checkpoint(project);
    } }),
  );
  body.after(warning);

  // Keep the plate buttons responsive, even if writing to this device is slow.
  // Finish the queue before leaving or recording a dish with its evidence.
  function checkpoint(next: PicnicProject) {
    project = next;
    retryOutcome = undefined;
    saved = saved.then(() => deps.onSave(next))
      .then(() => { warning.hidden = true; })
      .catch(() => { warning.hidden = false; });
  }

  async function leave() {
    if (busy) return;
    busy = true;
    const alreadyWarned = !warning.hidden;
    await saved;
    if (!alreadyWarned && !warning.hidden) {
      busy = false;
      warning.querySelector('button')!.focus();
      return;
    }
    if (!destroyed) deps.onBack();
  }

  const visibilityChange = () => document.hidden ? latency?.onHidden() : latency?.onVisible();
  document.addEventListener('visibilitychange', visibilityChange);

  function show(start: boolean, ...children: HTMLElement[]) {
    body.replaceChildren(...children);
    body.parentElement!.scrollTop = 0;
    if (!start) {
      children[0]!.tabIndex = -1;
      children[0]!.focus();
    }
  }

  function invitation(start: boolean) {
    const options = h('div', 'picnic-choices');
    for (const cloth of ['blue', 'yellow'] as const) {
      const choice = button({
        key: 'picnic.' + cloth, audio, onPress: () => {
          if (busy) return;
          checkpoint(startPicnic(cloth, project));
          basket(false);
        },
      });
      const sample = h('span', 'picnic-sample picnic-mat picnic-' + cloth);
      for (const dish of picnicDishes) sample.append(fruitArt(dish.fruit));
      choice.prepend(sample);
      options.append(choice);
    }
    show(start,
      iconLabel({ key: 'picnic.invitation', tag: 'p', audio, className: 'picnic-invite' }),
      iconLabel({ key: 'picnic.choose', tag: 'h3', audio }), options,
    );
  }

  function spread(start: boolean) {
    latency = undefined;
    const { served, round, cloth } = project!;
    const last = picnicDish(round, served - 1);
    const complete = served === picnicDishes.length;
    const table = h('table', 'picnic-spread picnic-mat picnic-' + cloth);
    table.setAttribute('aria-label', t('picnic.spread'));
    const head = table.createTHead().insertRow();
    for (const key of ['picnic.fruit', 'picnic.plateForOak', 'picnic.plateForWillow']) {
      const column = h('th', undefined, t(key));
      column.scope = 'col';
      head.append(column);
    }
    const rows = table.createTBody();
    for (let i = 0; i < served; i++) {
      const dish = picnicDish(round, i);
      const row = rows.insertRow();
      const heading = h('th', undefined, t('picnic.' + dish.fruit));
      heading.scope = 'row';
      heading.prepend(fruitArt(dish.fruit));
      row.append(heading);
      row.insertCell().textContent = String(dish.portion);
      row.insertCell().textContent = String(dish.left);
    }
    const summary = iconLabel({
      key: 'picnic.shared.' + last.fraction, audio, tag: 'p', className: 'picnic-prompt',
      slots: { quantity: last.quantity, portion: last.portion },
    });
    const actions = h('div', 'picnic-row');
    if (complete) {
      actions.append(
        button({ key: 'common.action.done', kind: 'primary', audio, onPress: leave }),
        button({ key: 'picnic.again', audio, onPress: () => invitation(false) }),
      );
      show(start, iconLabel({ key: 'picnic.done', tag: 'h3', iconId: 'sparkle', audio }),
        summary, table, iconLabel({ key: 'picnic.look', tag: 'p', audio }), actions);
    } else {
      actions.append(button({
        key: 'picnic.next', kind: 'primary', audio, onPress: () => {
          if (busy) return;
          checkpoint(nextDish(project!));
          basket(false);
        },
      }));
      show(start, summary, table, actions);
    }
  }

  function basket(resumed: boolean) {
    const task = picnicTask(project!, deps);
    if (!task) {
      show(resumed, iconLabel({ key: 'picnic.unavailable', audio, tag: 'p' }));
      return;
    }
    const { round, served, cloth } = project!;
    const dish = picnicDish(round, served);
    const timer = new LatencyRecorder(now, task.interactionDemand);
    latency = timer;
    let draft = project!.draft!;
    const step = iconLabel({
      key: 'picnic.basket', slots: { number: served + 1, count: picnicDishes.length },
      audio, className: 'picnic-step', tag: 'p',
    });
    const prompt = iconLabel({
      key: task.promptTextKey, slots: task.promptSlots, tag: 'h3', className: 'picnic-prompt', audio,
    });
    const promptRow = h('div');
    promptRow.append(prompt);
    if (task.symbolicAlongside) {
      const sum = task.canonicalExpression.replaceAll('/', '÷').replaceAll('*', '×');
      promptRow.append(h('div', 'picnic-prompt', sum + ' = ?'));
    }
    const plates = h('div', 'picnic-plates picnic-mat picnic-' + cloth);
    plates.style.setProperty('--plates', String(dish.denominator));
    const field = h('label', 'picnic-total', t('picnic.total'));
    const amount = h('input');
    amount.inputMode = 'numeric';
    amount.autocomplete = 'off';
    amount.maxLength = 2;
    amount.value = draft.input;
    field.append(amount);
    const status = h('div', 'picnic-sr');
    status.setAttribute('role', 'status');
    const feedback = h('div', 'picnic-feedback');
    feedback.setAttribute('role', 'status');
    const submit = button({
      key: 'picnic.serve', kind: 'primary', audio,
      onPress: () => void serve(),
    });
    const hear = button({
      key: 'common.action.hear', audio, onPress: async () => {
        if (busy) return;
        update({ ...draft, replays: draft.replays + 1 });
        const before = now();
        await audio.speak(task.promptTextKey, task.promptSlots);
        timer.addExcluded(now() - before);
      },
    });
    const help = button({
      key: 'common.action.hint', audio, onPress: () => {
        if (busy) return;
        update(picnicHelp(draft, now(), true));
        explain();
      },
    });
    const buttons: HTMLButtonElement[] = [];
    const refresh = () => {
      buttons.forEach((plate, i) => {
        const selected = draft.plates.includes(i);
        plate.setAttribute('aria-pressed', String(selected));
        const label = h('strong', undefined, t(selected ? 'picnic.plateForOak'
          : draft.plates.length ? 'picnic.plateForWillow' : 'picnic.plateEmpty'));
        if (selected) label.prepend(svgIcon('check', 18));
        plate.lastElementChild!.replaceWith(label);
      });
      submit.disabled = !draft.input;
    };
    function update(next: PicnicDraft) {
      draft = next;
      checkpoint({ ...project!, draft });
      refresh();
    }
    function explain(key?: string) {
      if (draft.hints.length && key !== 'picnic.entry') key = (draft.hints.length === 1 ? 'picnic.hint.' : 'picnic.worked.') + dish.fraction;
      feedback.hidden = !key;
      const slots = { size: dish.perPlate, twice: dish.perPlate * 2, quantity: dish.quantity, portion: dish.portion };
      feedback.replaceChildren(...(key ? [iconLabel({ key, slots, audio })] : []));
      const hadFocus = document.activeElement === help;
      help.hidden = draft.hints.length >= 2;
      if (help.hidden && hadFocus) buttons[0]!.focus();
    }
    for (let i = 0; i < dish.denominator; i++) {
      const plate = h('button', 'picnic-plate');
      plate.type = 'button';
      const one = dish.perPlate === 1;
      const slots = { number: i + 1, count: dish.denominator, size: dish.perPlate,
        fruit: t('tasks.item.' + dish.item + (one ? '' : '.plural')) };
      const key = one ? 'picnic.plateOne' : 'picnic.plate';
      plate.setAttribute('aria-label', t(key, slots));
      audio.attachHoldToHear(plate, key, slots);
      plate.append(fruitArt(dish.fruit, dish.perPlate), h('strong'));
      plate.addEventListener('click', (event) => {
        if (busy) return;
        timer.markFirstAction();
        update({ ...selectPlate(project!, i),
          keyboard: draft.keyboard || event.detail === 0, tapped: draft.tapped || event.detail !== 0 });
        amount.value = draft.input;
        status.textContent = draft.input ? t('picnic.live', { amount: draft.input }) : t('picnic.clear');
        if (!draft.hints.length) explain();
      });
      buttons.push(plate);
      plates.append(plate);
    }
    amount.addEventListener('input', () => {
      if (busy) return;
      timer.markFirstAction();
      const valid = /^\d{0,2}$/.test(amount.value);
      update({ ...draft, plates: [], input: valid ? amount.value : '', keyboard: true });
      explain(valid ? undefined : 'picnic.entry');
    });
    amount.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') { event.preventDefault(); void serve(); }
    });

    async function serve() {
      if (busy || !task) return;
      const result = assessPicnic(project!, now());
      if (!result) { explain('picnic.entry'); return; }
      if (!result.ready) {
        update(result.next.draft!);
        explain('picnic.retry');
        if (document.activeElement === amount) amount.select();
        return;
      }
      busy = true;
      body.inert = true;
      timer.markCommitted();
      const timing = timer.build();
      const outcome = picnicResult(task, draft, { ...timing, interrupted: timing.interrupted || resumed });
      try {
        await saved;
        await deps.onOutcome(task, outcome, result.next);
        project = result.next;
        retryOutcome = undefined;
        body.inert = false;
        warning.hidden = true;
        if (!destroyed) spread(false);
      } catch {
        retryOutcome = serve;
        warning.hidden = false;
        warning.querySelector('button')!.focus();
      } finally {
        busy = false;
        body.inert = false;
      }
    }

    const actions = h('div', 'picnic-row');
    actions.append(field, submit);
    const tools = h('div', 'picnic-row');
    tools.append(hear, help);
    refresh();
    explain();
    show(resumed, step, promptRow, iconLabel({ key: 'picnic.plates', tag: 'p', audio }),
      plates, actions, feedback, tools, status);
    timer.markRenderReady();
  }

  if (!project) invitation(true);
  else if (project.draft) basket(true);
  else spread(true);

  return {
    el: root,
    destroy() {
      destroyed = true;
      document.removeEventListener('visibilitychange', visibilityChange);
      audio.cancel();
      root.remove();
    },
  };
}
