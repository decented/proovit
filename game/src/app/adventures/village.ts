import { newPlaces, projectNames } from '../../worlds/valley/contract';
import type { Skill, PracticeResult } from '@core/session/practicalSkills';
import { allocateVillage, arrange, arrangeVillageProject, completeVillageOrder, nextVillageOrder, startVillageOrder, showVillageOrderCue, sites,
  supplies, unallocated, villageOrder, villageProject, villageProjectFeedback, villagePattern, villageView,
  festivalState, festivalPattern, festivalLine, villageBunting, festivalMismatch, flagColours,
  finishFestival, nextFestival, placeFestivalFlag, type Flag, type Site, type Village } from '@core/session/village';
import type { AudioPromptService } from '@core/ports';
import type { LandView, Project, Stop } from '../../worlds/countryside/land';
import { t } from '@content/strings';
import { button, h } from '@ui/overlays/dom';
import type { JourneySession } from './session';
import './village.css';

const tokens: Record<Site, string> = {
  seeds: '<path d="M12 22C3 18 4 8 16 2c7 10 5 18-4 20Z" fill="#b58050" stroke="#69492f" stroke-width="1.3"/><path d="M16 5c-6 5-8 10-5 14" stroke="#e7c18b" stroke-width="2" fill="none"/>',
  parts: '<g transform="rotate(33 12 12)" stroke="#456575" stroke-width="1.2"><path d="M10 7h5v16l-3 1-2-2Z" fill="#92acb8"/><path d="m10 11 5-2m-5 6 5-2m-5 6 5-2"/><path d="m6 3 3-2h7l3 2v6l-3 2H9L6 9Z" fill="#c1d2d6"/><path d="M6 3h13L16 6H9Z" fill="#e6eee8"/></g>',
  produce: '<path d="M12 7C5 2 1 9 3 15c1 5 5 8 9 6 6 2 10-5 10-11-1-4-5-6-10-3Z" fill="#d86b51" stroke="#9d4039" stroke-width="1.2"/><path d="M12 7c0-4 1-5 3-6" stroke="#77503b" stroke-width="1.7" fill="none"/><path d="M13 5c2-5 7-4 9-2-2 3-6 4-9 2Z" fill="#639653"/><path d="M6 11c0-2 2-3 3-3" stroke="#f3b797" stroke-width="2" stroke-linecap="round"/>',
};
function token(site: Site): HTMLElement {
  const element = h('span', 'vs-token');
  element.setAttribute('aria-hidden', 'true');
  element.innerHTML = `<svg viewBox="0 0 24 24" focusable="false" aria-hidden="true">${tokens[site]}</svg>`;
  return element;
}
function projectName(site: Site, i: number): string {
  return site === 'produce' ? t('village.order.produce.target.' + i) : t('village.order.' + site + '.target', { n: i + 1 });
}

export function square(
  host: HTMLElement,
  session: JourneySession,
  audio: AudioPromptService,
  reduced: boolean,
  travel: (stop: Stop) => void,
  save: (v: Village, skill?: Skill, result?: PracticeResult, check?: import('@core/session/practicalEvidence').PracticalCheck) => void,
  onFallback?: () => void,
) {
  const railway = session.railway();
  const gifts = Object.fromEntries(newPlaces.map(id=>[id,session.project?.(id).gifts ?? 0]));
  const contributions = [...newPlaces,...(['farm','factory','depot','village'] as const)]
    .filter(id=>session.project?.(id).gifts).map(id=>projectNames[id]+' × '+session.project(id).gifts);
  let village = session.village();
  let site: Site | undefined;
  let festival = false, freeFlags = false;
  let selectedFlag = festivalPattern(festivalState(village).round).fixed;
  let correction = -1;
  let disposed = false, orderOpen = false;
  let orderFeedback = '';
  let land: ReturnType<typeof import('../../worlds/countryside/land').openLand> | undefined;
  const sources = supplies(session.farm, session.workshop(), railway.delivered, session.group?.shelf);
  const scene = h('div', 'vs-land');
  scene.setAttribute('role', 'group');
  scene.setAttribute('aria-label', t('village.name'));
  const board = h('div', 'vs-board');
  const actions = h('div', 'vs-actions');
  const info = h('div', 'vs-info');
  const exits = h('nav', 'vs-actions');
  exits.setAttribute('aria-label', t('village.travelMenu'));
  const status = h('p', 'vs-status');
  status.setAttribute('role', 'status');
  const make = (key: string, onPress: () => void, primary = false) => {
    const el = button({ key, kind: primary ? 'primary' : 'quiet', audio, onPress });
    el.dataset.key = key;
    return el;
  };
  const travelDialog = h('dialog', 'potter-dialog vs-travel');
  travelDialog.setAttribute('aria-label', t('village.travelMenu'));
  const travelMenu = make('village.travelMenu', () => travelDialog.showModal());
  travelMenu.setAttribute('aria-haspopup', 'dialog');
  for (const id of ['farm', 'depot', 'factory'] as const)
    exits.append(make('village.' + (id === 'depot' ? 'rail' : id), () => {
      travelDialog.close();
      travel(id);
    }));
  travelDialog.append(h('h2', '', t('village.travelMenu')), exits, make('play.close', () => travelDialog.close()));
  host.querySelector('header')?.append(travelMenu);
  function inspect(next?: Project) {
    const prior: Project = festival ? 'festival' : site ?? 'seeds';
    festival = next === 'festival';
    site = next === 'festival' ? undefined : next;
    correction = -1;
    if (festival) selectedFlag = freeFlags ? 0 : festivalPattern(festivalState(village).round).fixed;
    orderOpen = false;
    orderFeedback = '';
    paint();
    if (next) (festival ? flagPanel.querySelector<HTMLButtonElement>('button') : projectToggle)?.focus({ preventScroll: true });
    else if (land) requestAnimationFrame(() => scene.querySelector<HTMLButtonElement>(`[data-land-target="${prior}"]`)?.focus({ preventScroll: true }));
    else (prior === 'festival' ? festivalTab : tabs[sites.indexOf(prior)])?.focus({ preventScroll: true });
  }
  const home = make('village.square', () => inspect());
  home.classList.add('vs-square-back');
  const tabs = sites.map((s) => make('village.' + s, () => inspect(s)));
  const festivalTab = make('village.festival', () => inspect('festival'));
  // The fallback presents the same places only if the rendered countryside is unavailable.
  const fallbackKeys = [...tabs, festivalTab].map(el => el.dataset.key);
  [...tabs, festivalTab].forEach(el => delete el.dataset.key);
  actions.classList.add('vs-fallback-actions');
  actions.append(...tabs, festivalTab);
  actions.hidden = true;
  const intro = h('p', 'valley-hint vs-intro', t('village.intro'));
  const tools = h('div', 'vs-actions');
  const plus = sites.map((s) => make('village.' + s + '.add', () => resize(s, 1), true));
  const minus = make('village.remove', () => {
    if (site) resize(site, -1);
  });
  tools.append(...plus, minus);
  const ledger = h('details', 'vs-ledger');
  const origin = h('div');
  ledger.append(h('summary', '', t('village.ledger')), origin);
  const project = h('div', 'vs-project');
  const projectBody = h('div', 'vs-project-body');
  const feedback = h('p', 'vs-project-feedback');
  feedback.setAttribute('role', 'status');
  function toggleOrder() {
    orderOpen = !orderOpen;
    orderFeedback = '';
    paint();
  }
  let projectToggle = make('village.order.open', toggleOrder);
  projectToggle.classList.add('vs-order-toggle');
  const arrangeNote = h('p', 'vs-arrange-note', t('village.order.arrange'));
  const automatic = make('village.order.automatic', () => {
    if (!site) return;
    village = arrangeVillageProject(village, site);
    save(village);
    paint();
  });
  project.append(projectToggle, projectBody, feedback);
  const flagPanel = h('section', 'vs-festival');
  const flagAnnouncement = h('p', 'vs-festival-announcement');
  flagAnnouncement.setAttribute('role', 'status');
  flagAnnouncement.setAttribute('aria-atomic', 'true');
  const display = h('div', 'vs-display');
  display.append(tools, arrangeNote, automatic, ledger);
  info.append(status, flagPanel, flagAnnouncement, project, display);
  board.append(scene, info);
  host.append(actions, board, intro, home, travelDialog);
  function state(): LandView {
    return {
      at: railway.at, heading: railway.heading,
      focus: 'village', gifts,
      project: festival ? 'festival' : site,
      delivered: villageView(village, sources),
      pattern: villagePattern(village),
      bunting: festival && !freeFlags ? festivalLine(village) : villageBunting(village),
      selectedFlag: festival && (freeFlags || !festivalState(village).done) ? selectedFlag : undefined,
      allocation: site && orderOpen && !villageProject(village, site).done ? villageProject(village, site).allocation : undefined,
      green: railway.green,
      colour: railway.colour,
      cargo: railway.cargo?.kind,
    };
  }
  function resize(s: Site, step: number) {
    const prepared = village.projects?.[s]?.prepared;
    village = prepared ? arrangeVillageProject(village, s, state().delivered[s] + step)
      : arrange(village, s, village.displays[s] + step);
    save(village);
    paint();
    if (plus[sites.indexOf(s)]?.disabled && step > 0) minus.focus({ preventScroll: true });
    if (minus.disabled && step < 0) plus[sites.indexOf(s)]?.focus({ preventScroll: true });
  }
  function selectFlag(slot: number) {
    const f = festivalState(village);
    if (!freeFlags && (f.done || slot < festivalPattern(f.round).fixed)) return;
    selectedFlag = slot;
    correction = -1;
    paint();
  }
  function addToOrder(target: number) {
    if (!site || !orderOpen) return;
    const next = allocateVillage(village, site, target, 1);
    if (next === village) return;
    orderFeedback = '';
    village = next;
    save(village);
    paint();
  }
  function paintFestival() {
    const f = festivalState(village);
    const { fixed, unit } = festivalPattern(f.round);
    const line = freeFlags ? villageBunting(village) : festivalLine(village);
    let announcement = t('village.festival.hook', {
      n: selectedFlag + 1, colour: t('village.festival.' + (line[selectedFlag] ?? 'empty')),
    });
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.festivalAction : undefined;
    flagPanel.replaceChildren();
    const control = (key: string, id: string, press: () => void, primary = false) => {
      const el = make('village.festival.' + key, press, primary);
      el.dataset.festivalAction = id;
      return el;
    };
    function mode(free: boolean) {
      freeFlags = free;
      selectedFlag = free ? 0 : fixed;
      correction = -1;
      paint();
    }
    function change(next: Village, result?: PracticeResult) {
      if (next !== village) {
        village = next;
        save(village, result ? 'pattern' : undefined, result);
      }
      paint();
    }
    function setFlag(flag: Flag | null) {
      const next = placeFestivalFlag(village, selectedFlag, flag, freeFlags);
      if (flag) {
        const nextLine = freeFlags ? villageBunting(next) : festivalLine(next);
        const following = nextLine.findIndex((piece, index) => index > selectedFlag && piece === null);
        if (following !== -1) selectedFlag = following;
      }
      correction = -1;
      change(next);
    }
    const modes = h('div', 'vs-festival-modes');
    const patternMode = control('pattern', 'pattern', () => mode(false));
    const designMode = control('design', 'design', () => mode(true));
    patternMode.setAttribute('aria-pressed', String(!freeFlags));
    designMode.setAttribute('aria-pressed', String(freeFlags));
    modes.append(patternMode, designMode);
    flagPanel.append(modes, h('p', 'vs-order-prompt', t(freeFlags ? 'village.festival.free' : 'village.festival.task')));
    function pennant(flag: Flag | null) {
      const piece = h('span', 'vs-pennant' + (flag ? ' vs-pennant-' + flag : ' vs-pennant-empty'));
      piece.setAttribute('aria-hidden', 'true');
      return piece;
    }
    if (!freeFlags) {
      const sample = h('div', 'vs-festival-sample');
      sample.append(h('strong', '', t('village.festival.unit')));
      const pieces = h('div', 'vs-festival-unit');
      for (const flag of unit) pieces.append(pennant(flag));
      pieces.setAttribute('role', 'img');
      pieces.setAttribute('aria-label', unit.map(flag => t('village.festival.' + flag)).join(', '));
      sample.append(pieces);
      flagPanel.append(sample);
    }
    const hooks = h('div', 'vs-festival-hooks');
    const editable = freeFlags || !f.done;
    line.forEach((flag, slot) => {
      const name = t('village.festival.hook', { n: slot + 1, colour: t('village.festival.' + (flag ?? 'empty')) });
      const locked = !freeFlags && (slot < fixed || f.done);
      const hook = h(locked ? 'span' : 'button', 'vs-festival-hook');
      if (hook instanceof HTMLButtonElement) {
        hook.type = 'button';
        hook.dataset.festivalAction = 'hook-' + slot;
        hook.setAttribute('aria-pressed', String(slot === selectedFlag));
        hook.addEventListener('click', () => selectFlag(slot));
      } else hook.setAttribute('role', 'img');
      hook.setAttribute('aria-label', name);
      hook.classList.toggle('vs-hook-example', !freeFlags && slot < fixed);
      hook.classList.toggle('vs-hook-correct', correction !== -1 && (slot === correction || slot === correction % unit.length));
      hook.append(pennant(flag), h('span', 'vs-hook-number', String(slot + 1)));
      hooks.append(hook);
    });
    flagPanel.append(hooks);
    const end = h('div', 'vs-festival-end');
    if (editable) {
      const colours = h('div', 'vs-festival-colours');
      for (const flag of flagColours) {
        const choice = control(flag, 'colour-' + flag, () => setFlag(flag));
        choice.prepend(pennant(flag));
        colours.append(choice);
      }
      flagPanel.append(colours, end);
      end.append(control('remove', 'remove', () => setFlag(null)));
    }
    if (!freeFlags && f.done) {
      const recap = h('p', 'vs-project-ready', t('village.festival.done'));
      announcement = recap.textContent!;
      flagPanel.append(recap, control('view', 'view', () => inspect()), control('next', 'next', () => {
        const next = nextFestival(village, session.challenge?.('pattern').level);
        selectedFlag = festivalPattern(festivalState(next).round).fixed;
        correction = -1;
        change(next);
      }, true));
    } else if (!freeFlags) {
      end.append(control('check', 'check', () => {
        correction = festivalMismatch(village);
        if (correction === -1) change(finishFestival(village), 'success');
        else {
          selectedFlag = correction;
          save(village, 'pattern', 'miss');
          paint();
          flagPanel.querySelector('.vs-project-feedback')?.scrollIntoView?.({ block: 'nearest' });
        }
      }, true));
      if (correction !== -1) {
        const hint = h('p', 'vs-project-feedback', t(line[correction] === null ? 'village.festival.missing' : 'village.festival.mismatch', {
          n: correction + 1, example: correction % unit.length + 1,
        }));
        announcement = hint.textContent!;
        flagPanel.append(hint);
      }
    }
    if (flagAnnouncement.textContent !== announcement) flagAnnouncement.textContent = announcement;
    if (focused) {
      const controls = [...flagPanel.querySelectorAll<HTMLButtonElement>('button')];
      (controls.find(el => el.dataset.festivalAction === focused) ??
        controls.find(el => el.dataset.festivalAction === (f.done ? 'view' : 'hook-' + selectedFlag)))?.focus({ preventScroll: true });
    }
  }
  function paintProject(s: Site) {
    const skill = s === 'parts' ? 'groups' : 'sharing';
    const difficulty = session.challenge?.(skill);
    const p = villageProject(village, s);
    const order = villageOrder(s, p);
    const toggleKey = orderOpen ? 'village.order.close' : p.allocation.some(n => n > 0) && !p.done ? 'village.order.reopen' : 'village.order.open';
    if (projectToggle.dataset.key !== toggleKey) {
      const focused = document.activeElement === projectToggle;
      const next = make(toggleKey, toggleOrder);
      next.classList.add('vs-order-toggle');
      projectToggle.replaceWith(next);
      projectToggle = next;
      if (focused) next.focus({ preventScroll: true });
    }
    projectToggle.setAttribute('aria-expanded', String(orderOpen));
    projectBody.hidden = !orderOpen;
    feedback.textContent = orderFeedback;
    feedback.hidden = !orderOpen || !orderFeedback;
    if (!orderOpen) return;
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.projectAction : undefined;
    projectBody.replaceChildren(h('p', 'vs-order-prompt', t('village.order.' + s, { total: order.total, groups: order.groups, each: order.each })));
    if (land && !p.done) projectBody.append(h('p', 'vs-place-hint', t('village.order.tap')));
    if (p.cueShown && !p.done) projectBody.append(h('p','vs-place-hint', order.sharing
      ? 'Try one in each place, then another in each. Keep the rows even.'
      : 'Fill one box with '+order.each+' parts before starting another.'));
    function change(next: Village, result?: PracticeResult) {
      if (next === village && !result) return;
      village = next;
      save(village, result ? skill : undefined, result, result ? {
        context: 'village.' + s, primary:skill, subskill:order.sharing?'equal distribution':'fixed group size', version:1, level:p.level ?? 1, problem: (p.serial ?? 0) + '-' + p.round,
        decisions: { [skill]: [order.total, ...[...p.allocation].sort((a, b) => a - b)] },
        method: 'objects', tools: ['containers'], automatic: p.cueShown === true,
        requested: false, response: [...p.allocation], results: { [skill]: result === 'success' },
      } : undefined);
      paint();
    }
    const remaining = unallocated(s, p);
    const stock = h('div', 'vs-stock');
    const loose = h('div', 'vs-stock-pieces');
    for (let i = 0; i < order.total; i++) {
      if (i < remaining) loose.append(token(s));
      else loose.append(h('span', 'vs-stock-space'));
    }
    stock.append(h('strong', '', t('village.order.stock', { n: remaining })), loose);
    projectBody.append(stock);
    const targets = h('div', 'vs-targets ' + 'vs-targets-' + s);
    for (let i = 0; i < order.targets; i++) {
      const name = projectName(s, i);
      const count = p.allocation[i]!;
      const receptacle = h('div', 'vs-receptacle');
      const add = h('button', 'vs-target');
      add.type = 'button';
      add.dataset.projectAction = 'give-' + i;
      const slots = { name, n: count };
      const labelKey = p.done ? 'village.order.group' : 'village.order.add';
      add.setAttribute('aria-label', t(labelKey, slots));
      audio.attachHoldToHear(add, labelKey, slots);
      add.setAttribute('aria-disabled', String(p.done || !remaining));
      add.addEventListener('click', () => {
        if (add.getAttribute('aria-disabled') === 'true') return;
        addToOrder(i);
      });
      const contents = h('span', 'vs-allocation');
      for (let j = 0; j < count; j++) contents.append(token(s));
      add.append(h('strong', 'vs-target-label', name), contents);
      if (!p.done) add.append(h('span', 'vs-target-plus', '+'));
      const remove = make('village.order.return', () => {
        if (remove.getAttribute('aria-disabled') === 'true') return;
        orderFeedback = '';
        change(allocateVillage(village, s, i, -1));
      });
      remove.dataset.projectAction = 'take-' + i;
      remove.setAttribute('aria-label', t('village.order.take', { name }));
      remove.setAttribute('aria-disabled', String(p.done || !count));
      remove.hidden = p.done;
      receptacle.append(add, remove);
      targets.append(receptacle);
    }
    projectBody.append(targets);
    if (p.done) {
      const recap = h('p', 'vs-project-ready', t('village.order.' + s + '.ready'));
      const see = make('village.order.view', () => {
        orderOpen = false;
        paint();
        if (!scene.hidden) scene.scrollIntoView({ block: 'nearest' });
        projectToggle.focus({ preventScroll: true });
      });
      see.dataset.projectAction = 'view';
      const next = make('village.order.next', () => {
        orderFeedback = '';
        change(nextVillageOrder(village, s, difficulty?.level));
      }, true);
      next.dataset.projectAction = 'next';
      projectBody.append(recap, see, next);
    } else {
      const submit = make('village.order.check', () => {
        const result = villageProjectFeedback(s, villageProject(village, s));
        if (result.kind === 'ready') {
          orderFeedback = '';
          change(completeVillageOrder(village, s), 'success');
        } else {
          orderFeedback = t('village.order.' + result.kind, {
            name: projectName(s, result.target ?? 0), other: projectName(s, result.other ?? 0),
          });
          change(village, 'miss');
          feedback.scrollIntoView?.({ block: 'nearest' });
        }
      }, true);
      submit.dataset.projectAction = 'submit';
      projectBody.append(submit);
    }
    if (focused) {
      const buttons = [...projectBody.querySelectorAll<HTMLButtonElement>('button')];
      (buttons.find(button => !button.hidden && button.dataset.projectAction === focused)
        ?? buttons.find(button => button.dataset.projectAction === (p.done ? 'view' : 'give-0')))?.focus({ preventScroll: true });
    }
  }
  function paint() {
    if (site && orderOpen) {
      const difficulty = session.challenge?.(site === 'parts' ? 'groups' : 'sharing');
      let next = startVillageOrder(village, site, difficulty?.level);
      if (difficulty?.help) next = showVillageOrderCue(next, site);
      if (next !== village) {
        village = next;
        save(village);
      }
    }
    const shown = state();
    const active = !!site || festival;
    board.classList.toggle('vs-inspecting', active);
    board.classList.toggle('vs-order-open', !!site && orderOpen);
    board.classList.toggle('vs-festival-open', festival);
    home.hidden = !active;
    intro.hidden = active;
    const request = (['seeds', 'produce', 'parts'] as const).find(s => !shown.delivered[s]);
    intro.textContent = t('village.call.' + (request ?? (festivalState(village).done ? 'all' : 'festival')));
    info.hidden = !active;
    festivalTab.setAttribute('aria-pressed', String(festival));
    sites.forEach((s, i) => {
      tabs[i]!.setAttribute('aria-pressed', String(site === s));
      plus[i]!.hidden = s !== site;
      plus[i]!.disabled = shown.delivered[s] >= 3;
    });
    project.hidden = !site;
    display.hidden = !site || orderOpen;
    flagPanel.hidden = !festival;
    flagAnnouncement.hidden = !festival;
    const prepared = site ? village.projects?.[site]?.prepared ?? 0 : 0;
    arrangeNote.hidden = automatic.hidden = !prepared;
    automatic.disabled = site ? village.projects?.[site]?.display === undefined : true;
    if (site) {
      status.textContent = t('village.' + site + '.' + shown.delivered[site]);
      minus.disabled = prepared ? !shown.delivered[site] : !village.displays[site];
      origin.replaceChildren(
        ...(
          [
            ['source', sources.local],
            ['train', sources.freight],
            ['shared', sources.shared],
            ['stock', village.displays],
          ] as const
        ).map(([key, items]) => h('p', '', t('village.' + key, { n: items[site!] }))),
      );
      if (contributions.length) origin.append(h('p', '', 'Village gifts · '+contributions.join(' · ')));
      if (prepared) origin.append(h('p', '', t('village.order.prepared', { n: prepared })));
      paintProject(site);
    } else if (festival) {
      status.textContent = t('village.festival');
      paintFestival();
    } else status.textContent = intro.textContent;
    land?.show(shown);
  }
  paint();
  void import('../../worlds/countryside/land')
    .then(({ openLand }) => {
      if (disposed) return;
      land = openLand(
        scene,
        state(),
        reduced,
        (stop) => (stop === 'village' ? inspect() : travel(stop)),
        () => {},
        inspect,
        selectFlag,
        addToOrder,
        undefined,
        (target) => {
          if (orderOpen || !site) return;
          if (!villageProject(village, site).done) {
            toggleOrder();
            return;
          }
          // The display fills in order. A tap on the next empty space adds
          // one item. The last occupied space returns one to the store.
          const count = state().delivered[site];
          if (target === count && count < 3) resize(site, 1);
          else if (target === count - 1 && !minus.disabled) resize(site, -1);
        },
      );
    })
    .catch(() => {
      scene.hidden = true;
      actions.hidden = false;
      [...tabs, festivalTab].forEach((el, index) => { el.dataset.key = fallbackKeys[index]; });
      host.classList.add('vs-simple');
      if (!disposed) onFallback?.();
    });
  return () => {
    disposed = true;
    land?.destroy();
  };
}
