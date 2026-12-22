import type { ChoreId, ChoreState, StringKey } from '@core/types';
import type { AudioPromptService } from '@core/ports';
import { h, svgIcon, iconLabel, button, overlay } from './dom';
import { t, catalogue } from '@content/strings/index';

/** The usual columns; a pen's own job (counting the chicks) adds its column only when some pen has it. */
const baseColumns: readonly ChoreId[] = ['feeding', 'water', 'mucking-out', 'egg-collection'];
const ownColumns: readonly ChoreId[] = ['headcount'];

interface CareBoardDeps {
  audio: AudioPromptService;
  firstMorning?: boolean;
  helper?: {colour:string; kind:string};
  hutch?: { ready: boolean; open(): void };
  packing?: { key: StringKey; open(): void }[];
  sweep?: { done: boolean; open(): void };
  onAnimalHomes?: () => void;
  onChoose(choreId: ChoreId, habitat: string): void;
  onProjects?: () => void;
  onGarden?: () => void;
  picnic?: { key: StringKey; open: () => void };
  project?: { key: StringKey; open: () => void };
  gate?: { remind: boolean; leave(walk: boolean, hide: boolean): void };
  onFinishVisit(): Promise<void>;
  onClose(): void;
}

function jobsTable(chores: readonly ChoreState[], deps: CareBoardDeps): HTMLTableElement {
  const table = h('table', 'la-jobs-table');
  table.setAttribute('aria-label', t('care.board.title'));
  const head = table.createTHead().insertRow();
  const header = (row: HTMLTableRowElement, scope: 'row' | 'col', text: string) => {
    const th = h('th', undefined, text);
    th.scope = scope;
    row.append(th);
    return th;
  };
  const columns = [...baseColumns, ...ownColumns.filter((id) => chores.some((c) => c.choreId === id))];
  header(head, 'col', t('care.board.animals'));
  for (const id of columns) header(head, 'col', t('care.column.' + id));
  const body = table.createTBody();
  for (const habitat of new Set(chores.map(c => c.habitat))) {
    const row = body.insertRow();
    const key = catalogue['habitat.' + habitat] ? 'habitat.' + habitat : 'habitat.any';
    const habitatName = t(key);
    const rowHead = header(row, 'row', '');
    const icon = catalogue[key]?.iconId;
    if (icon) rowHead.append(svgIcon(icon, 24));
    rowHead.append(h('span', 'la-jobs-pen', habitatName));
    for (const id of columns) {
      const cell = row.insertCell();
      const job = chores.find(c => c.habitat === habitat && c.choreId === id);
      if (!job) {
        const empty = h('span', 'la-jobs-empty', '—');
        empty.setAttribute('role', 'img');
        empty.setAttribute('aria-label', t('care.board.noJob'));
        cell.append(empty);
        continue;
      }
      const slots = { job: t('care.chore.' + id), habitat: habitatName };
      if (job.status === 'done') {
        const done = h('span', 'la-jobs-done');
        done.setAttribute('role', 'img');
        done.setAttribute('aria-label', t('care.board.finishedJob', slots));
        done.append(svgIcon('check', 28));
        cell.append(done);
      } else {
        const start = h('button', 'la-job-start');
        start.type = 'button';
        const label = t('care.board.job', slots);
        start.setAttribute('aria-label', label);
        start.title = label;
        start.append(svgIcon(catalogue['care.chore.' + id]!.iconId!, 24));
        start.addEventListener('click', () => deps.onChoose(id, habitat));
        deps.audio.attachHoldToHear(start, 'care.board.job', slots);
        cell.append(start);
      }
    }
  }
  return table;
}

export function createCareBoard(deps: CareBoardDeps) {
  const hide = h('input');
  hide.type = 'checkbox';
  const { root, body } = overlay({
    titleKey: 'care.board.title', audio: deps.audio,
    onExit: () => deps.gate ? deps.gate.leave(false, hide.checked) : deps.onClose(),
    exitKey: deps.gate?.remind ? 'gates.reminder.later' : 'care.board.later',
  });
  root.classList.add('la-jobs-board');
  const progress = h('span', 'la-jobs-progress');
  root.querySelector('header')!.append(progress);
  const invite = h('p');
  const wrap = h('div', 'la-jobs-scroll');
  const actions = h('div', 'la-jobs-actions');
  const saveStatus = h('p', 'la-quiet-line');
  saveStatus.setAttribute('role', 'status');
  const finish = button({
    key: 'care.board.finishVisit', audio: deps.audio,
    onPress: async () => {
      if (root.inert) return;
      root.inert = true;
      try { await deps.onFinishVisit(); }
      catch {
        root.inert = false;
        saveStatus.textContent = t('care.board.saveFailed');
        finish.focus();
      }
    },
  });
  body.append(invite);
  if (deps.helper) body.append(iconLabel({key:'factory.farm', slots:deps.helper, audio:deps.audio, tag:'p'}));
  if (deps.sweep) body.append(deps.sweep.done
    ? iconLabel({ key: 'sweep.done', audio: deps.audio, tag: 'p' })
    : button({ key: 'session.optional.tidy', kind: 'primary', audio: deps.audio, onPress: deps.sweep.open }));
  if (deps.hutch) {
    if (deps.hutch.ready) body.append(button({ key: 'hutch.visit', audio: deps.audio, onPress: deps.hutch.open }));
    else body.append(iconLabel({ key: 'hutch.promise', audio: deps.audio, tag: 'p' }));
  }
  body.append(wrap, actions, saveStatus);
  if (deps.onAnimalHomes) actions.append(button({key:'homes.title',audio:deps.audio,onPress:deps.onAnimalHomes}));
  if (deps.gate) {
    const gate = deps.gate;
    actions.append(button({ key: 'gates.reminder.walk', kind: 'primary', audio: deps.audio,
      onPress: () => gate.leave(true, hide.checked) }));
    if (gate.remind) {
      const label = h('label', 'la-row');
      label.append(hide, iconLabel({key:'common.reminder.hide', audio:deps.audio}));
      actions.append(label);
      void deps.audio.speak('gates.reminder.body');
    }
  }
  for (const job of deps.packing ?? []) actions.append(button({key: job.key, audio: deps.audio, onPress: job.open}));
  if (deps.project) actions.append(button({key:deps.project.key, audio:deps.audio, onPress:deps.project.open}));
  if (deps.onProjects) actions.append(button({key:'station.farm',audio:deps.audio,onPress:deps.onProjects}));
  if (deps.onGarden) actions.append(button({ key: 'garden.title', audio: deps.audio, onPress: deps.onGarden }));
  if (deps.picnic) actions.append(button({ key: deps.picnic.key, audio: deps.audio, onPress: deps.picnic.open }));
  actions.append(finish);
  return {
    el: root,
    update(chores: readonly ChoreState[]) {
      const done = chores.filter(c => c.status === 'done').length + (deps.sweep?.done ? 1 : 0);
      progress.textContent = t('care.board.progress', { done, total: chores.length + (deps.sweep ? 1 : 0) });
      const message = deps.sweep && !deps.sweep.done ? 'sweep.morning' : deps.gate ? 'chore.board.alldone' : deps.firstMorning ? 'care.board.firstMorning' : 'care.board.chooseCell';
      invite.replaceChildren(iconLabel({ key: message, audio: deps.audio }));
      wrap.replaceChildren(jobsTable(chores, deps));
    },
    destroy() { root.remove(); },
  };
}
