import type { AudioPromptService } from '@core/ports';
import { catalogue, t } from '@content/strings';
import type { FarmEditPreview, FarmEditView } from '@world/index';
import { itemThumbnail } from '@world/itemThumbnails';
import { pathProblem, type FarmPlan, type Pt } from '@world/layout';
import { button, h, iconLabel, installOverlayFocus, svgIcon } from './dom';
import { distance, distanceToPath, farmEdits, nearestPath, pathJoin, pickHome, type FarmEdit } from './farmEdits';
import { bindFarmPointer } from './farmPointer';
import './farmEditor.css';

interface FarmEditorOptions {
  audio: AudioPromptService;
  initial: FarmPlan;
  owned: readonly string[];
  itemId?: string;
  instanceId?: string;
  startTab?: 'items';
  newInstance(itemId: string): string;
  view: FarmEditView;
  canShop: boolean;
  onPreview(plan: FarmPlan, groundChanged: boolean): void;
  onExit(plan: FarmPlan | null, shop?: boolean): void;
}

type Tab = 'pens' | 'items' | 'paths';
type Tool = 'draw' | 'move' | 'erase';
type Selection =
  | { kind: 'pen'; species: string }
  | { kind: 'item'; itemId: string; instanceId: string; rot: number }
  | { kind: 'path'; index: number; anchor: Pt };
interface Message { key: string; name?: string }

const snap = (p: Pt): Pt => ({ x: Math.round(p.x * 2) / 2, z: Math.round(p.z * 2) / 2 });
const shift = (p: Pt, by: Pt): Pt => ({ x: p.x + by.x, z: p.z + by.z });
const offset = (to: Pt, from: Pt): Pt => ({ x: to.x - from.x, z: to.z - from.z });

/** The world owns the overhead camera and pictures. This overlay owns the
 * controls and a private draft. No save or purchase happens on pointerdown. */
export function createFarmEditor(opts: FarmEditorOptions) {
  const { audio, view } = opts;
  const draft = farmEdits(opts.initial, opts.owned, opts.onPreview);
  const farm = draft.current;
  const paths = draft.paths;
  let tab: Tab = opts.startTab ?? 'pens', tool: Tool = 'draw';
  let choice: Selection | undefined;
  let pathStart: Pt | undefined;
  let keyboardAt: Pt | undefined;
  let message: Message | undefined;
  let dragging: { from: Pt; previous?: Selection; previousStart?: Pt; tab: Tab } | undefined;
  let closed = false;

  const el = h('div', 'la-farm-editor la-ui');
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', t('layout.title'));
  const shelf = h('aside', 'fe-shelf');
  const heading = iconLabel({ key: 'layout.title', iconId: 'plan', tag: 'h2', audio });
  const tabs = h('div', 'fe-tabs');
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', t('layout.library'));
  const options = h('div', 'fe-options');
  const note = h('div', 'fe-note');
  const actions = h('div', 'fe-actions');
  const controls = h('div', 'fe-controls');
  const zoom = h('div', 'fe-zoom');
  const map = h('div', 'fe-map');
  map.tabIndex = 0;
  map.setAttribute('role', 'application');
  map.setAttribute('aria-label', t('layout.map'));
  const tip = h('div', 'fe-tip');
  const status = h('div', 'fe-status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-atomic', 'true');
  const position = h('span', 'fe-position');
  position.setAttribute('aria-live', 'polite');
  const action = (id: string, onPress: () => void, iconOnly = false) => {
    const key = 'layout.' + id;
    const control = button({ key, audio, onPress, className: 'fe-' + id + (iconOnly ? ' fe-icon' : '') });
    if (iconOnly) control.title = t(key);
    return control;
  };
  const categories: Tab[] = ['pens', 'items', 'paths'];
  const tabButtons = categories.map(id => action(id, () => { clearChoice(); tab = id; drawTools(); }));
  tabs.append(...tabButtons);
  const undo = action('undo', () => history(false), true);
  const redo = action('redo', () => history(true), true);
  const cancel = action('cancel', () => opts.onExit(null));
  const done = action('done', () => opts.onExit(farm()));
  const letGo = action('deselect', deselect, true);
  const turn = action('turn', rotate);
  const store = action('store', putAway);
  const restart = action('restart', deselect);
  const buy = action('shop', () => opts.onExit(farm(), true));
  const group = action('group', () => {
    clearChoice();
    const problem = draft.group();
    if (!problem) {
      view.fit();
      message = { key: 'layout.grouped' };
    }
    refresh();
    if (problem) prompt(problem);
  });
  controls.append(undo, redo, cancel, done);
  actions.append(group, turn, store, restart);
  shelf.append(heading, tabs, options, actions, note);
  zoom.append(action('zoomIn', () => changeZoom(1.35), true),
    action('zoomOut', () => changeZoom(1 / 1.35), true), action('fit', () => changeZoom(0), true));
  tip.append(status, letGo);
  el.append(shelf, controls, map, zoom, tip, position);
  installOverlayFocus(el);

  function clearChoice() {
    choice = undefined;
    pathStart = undefined;
    keyboardAt = undefined;
    message = undefined;
    position.textContent = '';
  }
  function deselect() {
    clearChoice();
    refresh();
    map.focus({ preventScroll: true });
  }
  function history(forward: boolean) {
    clearChoice();
    if (forward) draft.redo(); else draft.undo();
    if (!paths().length) tool = 'draw';
    refresh();
  }
  function changeZoom(factor: number) {
    if (factor) view.zoom(factor, keyboardAt ? view.screen(keyboardAt) ?? undefined : undefined);
    else view.fit();
    preview(keyboardAt ?? null);
    markItems();
  }
  function itemSelection(itemId: string, instanceId?: string): Selection {
    // Shelf picks prefer a spare. A world tap always selects that specific copy.
    const existing = instanceId ? farm().items.find(item => item.instanceId === instanceId)
      : draft.inShed(itemId) ? undefined : farm().items.find(item => item.itemId === itemId);
    return { kind: 'item', itemId, instanceId: existing?.instanceId ?? opts.newInstance(itemId), rot: existing?.rot ?? 0 };
  }
  function placed(selection: Selection | undefined) {
    return selection?.kind === 'item' ? farm().items.find(it => it.instanceId === selection.instanceId) : undefined;
  }
  function currentPoint(s: Selection | undefined): Pt | undefined {
    if (s?.kind === 'pen') return farm().bySpecies.get(s.species)?.center;
    if (s?.kind === 'item') return placed(s);
    if (s?.kind === 'path') return s.anchor;
    return pathStart;
  }
  function penKey(species: string) {
    return 'habitat.' + farm().bySpecies.get(species)!.habitatId;
  }
  function name(s: Selection) {
    if (s.kind === 'pen') return t(penKey(s.species));
    if (s.kind === 'item') return t(draft.catalogue.find(i => i.itemId === s.itemId)!.nameKey).toLowerCase();
    return '';
  }
  function select(s: Selection, reveal = true) {
    const oldTab = tab;
    clearChoice();
    choice = s;
    tab = s.kind === 'pen' ? 'pens' : s.kind === 'item' ? 'items' : 'paths';
    const at = currentPoint(s);
    if (reveal && at && !view.screen(at)) view.fit();
    if (oldTab !== tab) drawTools(); else refresh();
    map.focus({ preventScroll: true });
  }

  function tile(key: string, id: string, category: string, onPress: () => void) {
    const card = button({ key, onPress, audio, className: 'fe-tile' });
    card.dataset.id = id;
    const thumb = h('span', 'fe-portrait');
    const src = itemThumbnail({ itemId: id, category });
    if (src) {
      const img = h('img');
      img.alt = '';
      img.src = src;
      img.draggable = false;
      thumb.append(img);
    } else thumb.append(svgIcon(catalogue[key]?.iconId ?? 'box', 36));
    card.querySelector('svg')?.remove();
    card.prepend(thumb);
    if (category !== 'animal') card.append(h('small'));
    return card;
  }

  function drawTools() {
    el.dataset.tab = tab;
    tabButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(categories[i] === tab)));
    options.replaceChildren();
    if (tab === 'pens') {
      for (const { speciesId: species } of farm().byId.values()) {
        if (species === 'chick') continue;
        const key = species === 'chicken' && farm().chicks ? 'layout.coop' : penKey(species);
        options.append(tile(key, species, 'animal', () => {
          if (choice?.kind === 'pen' && choice.species === species) deselect();
          else select({ kind: 'pen', species });
        }));
      }
    } else if (tab === 'items') {
      for (const item of draft.catalogue) {
        options.append(tile(item.nameKey, item.itemId, item.category, () => {
          if (choice?.kind === 'item' && choice.itemId === item.itemId) deselect();
          else select(itemSelection(item.itemId));
        }));
      }
      if (opts.canShop) options.append(buy);
    } else {
      for (const id of ['draw', 'move', 'erase'] as const) {
        const cmd = action(id, () => { tool = id; deselect(); });
        cmd.dataset.id = id;
        options.append(cmd);
      }
    }
    options.scrollTop = options.scrollLeft = 0;
    const itemNote = opts.canShop ? 'layout.itemsShop' : 'layout.itemNote';
    note.replaceChildren(iconLabel({ key: tab === 'pens' ? 'layout.penNote' : tab === 'items' ? itemNote : 'layout.pathNote', audio }));
    refresh();
  }
  function refresh() {
    undo.disabled = !draft.canUndo();
    redo.disabled = !draft.canRedo();
    const id = tab === 'paths' ? tool : choice?.kind === 'item' ? choice.itemId : choice?.kind === 'pen' ? choice.species : undefined;
    for (const card of options.querySelectorAll<HTMLButtonElement>('button[data-id]')) {
      card.setAttribute('aria-pressed', String(card.dataset.id === id));
      const where = card.querySelector('small');
      if (where) {
        const out = farm().items.filter(it => it.itemId === card.dataset.id);
        const spare = draft.inShed(card.dataset.id!);
        const onFarm = spare ? undefined : out[0];
        where.textContent = spare + out.length > 1
          ? t(spare ? 'layout.shedCount' : 'layout.outCount', { count: spare || out.length })
          : t(onFarm ? 'layout.out' : 'layout.shed');
        showAngle(card, choice?.kind === 'item' && choice.itemId === card.dataset.id ? choice.rot : onFarm?.rot ?? 0);
      }
      if (tab === 'paths') card.disabled = card.dataset.id !== 'draw' && !paths().length;
    }
    letGo.hidden = !choice;
    group.hidden = tab !== 'pens' || options.childElementCount < 2;
    turn.hidden = choice?.kind !== 'item';
    store.hidden = !placed(choice);
    restart.hidden = !pathStart;
    actions.hidden = group.hidden && turn.hidden && restart.hidden;
    if (choice) options.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    map.dataset.picking = String(!!choice || tab === 'paths');
    preview(null);
    markItems();
  }
  function instruction(): Message {
    if (message) return message;
    if (tab === 'paths') {
      if (tool === 'draw') return { key: pathStart ? 'layout.pathEnd' : 'layout.pathStart' };
      if (tool === 'move') return { key: choice ? 'layout.pathMove' : 'layout.pathPick' };
      return { key: 'layout.pathRemove' };
    }
    if (choice?.kind === 'pen' && choice.species === 'chicken' && farm().chicks) return { key: 'layout.placeCoop' };
    if (choice?.kind === 'item') {
      const id = choice.itemId;
      const item = draft.catalogue.find(i => i.itemId === id);
      if (item && 'detailKey' in item && item.detailKey) return { key: item.detailKey };
    }
    if (choice) return { key: 'layout.place', name: name(choice) };
    return { key: tab === 'pens' ? 'layout.pickPen' : 'layout.pickItem' };
  }
  function prompt(error?: string | null) {
    const msg = error ? { key: error } : instruction();
    const desc = msg.key + (msg.name ?? '');
    if (status.dataset.desc === desc) return;
    status.dataset.desc = desc;
    tip.dataset.blocked = String(!!error);
    status.replaceChildren(iconLabel({ key: msg.key, slots: msg.name ? { name: msg.name } : undefined, audio,
      iconId: error ? 'cross-soft' : message ? 'check' : 'hand' }));
  }

  // At whole-farm scale a signpost may be only a few pixels wide. Its ring
  // and hit target stay useful as the camera moves. Tiles work at any zoom.
  const handles = h('div', 'fe-handles');
  handles.setAttribute('aria-hidden', 'true');
  map.append(handles);
  function mapScale() {
    const { left, top, width, height } = map.getBoundingClientRect();
    const x = left + width / 2, y = top + height / 2;
    const a = view.ground(x, y), b = view.ground(x + 1, y);
    return a && b ? Math.abs(a.x - b.x) : .1;
  }
  function markItems() {
    handles.replaceChildren();
    if (tab !== 'items') return;
    const rect = map.getBoundingClientRect();
    for (const item of farm().items) {
      if (choice?.kind === 'item' && item.instanceId === choice.instanceId) continue;
      const at = view.screen(item);
      if (!at) continue;
      const ring = h('span');
      ring.style.left = at.x - rect.left + 'px';
      ring.style.top = at.y - rect.top + 'px';
      handles.append(ring);
    }
  }
  function pick(at: Pt): Selection | undefined {
    const tolerance = mapScale() * 17;
    if (tab === 'paths') {
      if (tool === 'draw') return;
      const index = nearestPath(paths(), at, Math.max(1, tolerance));
      if (index >= 0) return { kind: 'path', index, anchor: at };
      return;
    }
    const species = pickHome(farm(), at);
    const item = [...farm().items].sort((a, b) => distance(a, at) - distance(b, at))[0];
    if (item && distance(item, at) <= Math.max(1, tolerance) && (!species || tab === 'items')) {
      return itemSelection(item.itemId, item.instanceId);
    }
    if (species) return { kind: 'pen', species };
    return;
  }
  function connect(at: Pt) {
    const grid = snap(at);
    const near = pathJoin(farm(), grid) ?? pathJoin(farm(), at);
    return near && (!pathStart || distance(near, pathStart) > .01) ? near : grid;
  }
  function target(raw: Pt): Pt {
    return snap(dragging ? shift(raw, dragging.from) : raw);
  }
  function changeAt(raw: Pt): FarmEdit | undefined {
    if (pathStart) return { kind: 'path', from: pathStart, to: connect(raw) };
    if (!choice) return;
    const at = target(raw);
    switch (choice.kind) {
      case 'pen': return { ...choice, at };
      case 'item': {
        const { itemId, instanceId, rot } = choice;
        return { kind: 'item', item: { itemId, instanceId, rot, ...at } };
      }
      case 'path': {
        const line = paths()[choice.index]!;
        const by = snap(offset(raw, choice.anchor));
        return { kind: 'path', from: shift(line.from, by), to: shift(line.to, by), index: choice.index };
      }
    }
  }
  function preview(raw: Pt | null) {
    if (closed) return;
    const state: FarmEditPreview = {};
    const selected = choice ?? (raw && pick(raw));
    if (selected?.kind === 'pen' || selected?.kind === 'item') state.selected = selected;
    if (selected?.kind === 'path') state.selected = { kind: 'path', ...paths()[selected.index]! };
    const edit = raw && changeAt(raw);
    let error: string | null = null;
    if (edit) {
      error = draft.problem(edit);
      const valid = !error;
      if (edit.kind === 'item') {
        const { itemId, rot } = edit.item;
        state.ghost = { kind: 'item', itemId, at: edit.item, rot, valid };
      } else if (edit.kind === 'pen' || edit.kind === 'path') state.ghost = { ...edit, valid };
    } else if (pathStart) state.cursor = pathStart;
    else if (raw && (keyboardAt || (tab === 'paths' && tool === 'draw'))) state.cursor = snap(raw);
    map.dataset.hot = String(!!selected);
    state.brooderBlocked = error === 'layout.blocked.chick';
    view.preview(state);
    prompt(error);
  }
  function tryEdit(edit: FarmEdit, success: Message) {
    const problem = draft.apply(edit);
    if (problem) { prompt(problem); return false; }
    if (edit.kind === 'path' || edit.kind === 'erase' || edit.kind === 'store') clearChoice();
    if (tab === 'paths' && !paths().length) tool = 'draw';
    message = success;
    refresh();
    return true;
  }
  function putAway() {
    if (choice?.kind === 'item') tryEdit({ kind: 'store', instanceId: choice.instanceId }, { key: 'layout.stored', name: name(choice) });
  }
  function showAngle(card: HTMLElement, rotation: number) {
    const item = draft.catalogue.find(i => i.itemId === card.dataset.id);
    const img = card.querySelector('img');
    if (!img || !item || Number(card.dataset.angle ?? 0) === rotation) return;
    card.dataset.angle = String(rotation);
    const src = itemThumbnail(item, rotation);
    if (src) img.src = src;
  }
  function rotate() {
    if (choice?.kind !== 'item') return;
    const rot = (choice.rot + Math.PI / 4) % (Math.PI * 2);
    const current = placed(choice);
    if (current && !tryEdit({ kind: 'item', item: { ...current, rot } }, { key: 'layout.placed', name: name(choice) })) return;
    choice.rot = rot;
    // Show a stored item's angle on the shelf without suggesting a position.
    const card = options.querySelector<HTMLElement>('[aria-pressed=true]');
    if (card) showAngle(card, rot);
    preview(keyboardAt ?? null);
  }
  function startPath(at: Pt) {
    const from = connect(at);
    const error = pathProblem(farm(), from);
    if (error) {
      view.preview({ cursor: from, brooderBlocked: error === 'layout.blocked.chick' });
      prompt(error);
      return false;
    }
    pathStart = from;
    message = undefined;
    refresh();
    return true;
  }
  function place(at: Pt) {
    const edit = changeAt(at);
    if (!edit) return;
    const ok = edit.kind === 'path'
      ? tryEdit(edit, { key: edit.index == null ? 'layout.pathDone' : 'layout.pathMoved' })
      : choice && tryEdit(edit, { key: 'layout.placed', name: name(choice) });
    if (!ok) preview(at);
  }
  function tap(at: Pt) {
    const found = pick(at);
    if (tab === 'paths') {
      if (pathStart || choice) return place(at);
      if (tool === 'draw') { startPath(at); return; }
      if (found?.kind === 'path') {
        if (tool === 'move') select(found);
        else tryEdit({ kind: 'erase', index: found.index }, { key: 'layout.pathRemoved' });
      } else {
        const fixed = farm().paths.some(line => line.slice(1).some((to, i) => distanceToPath(at, { from: line[i]!, to }) < 1.3));
        prompt(fixed ? 'layout.pathFixed' : 'layout.pathMiss');
      }
      return;
    }
    if (found && (!choice || (found.kind === 'pen' && choice.kind === 'pen' && found.species !== choice.species)
      || (found.kind === 'item' && choice.kind === 'item' && found.instanceId !== choice.instanceId))) {
      select(found);
      return;
    }
    if (choice) place(at);
  }
  function cancelDrag() {
    if (!dragging) return;
    choice = dragging.previous;
    pathStart = dragging.previousStart;
    tab = dragging.tab;
    dragging = undefined;
    drawTools();
  }
  const unbind = bindFarmPointer(map, options, view, {
    tap(at) { keyboardAt = undefined; tap(at); },
    hover(at) { keyboardAt = undefined; position.textContent = ''; preview(at); },
    grabTile(id) {
      dragging = { previous: choice, previousStart: pathStart, tab, from: { x: 0, z: 0 } };
      if (tab === 'pens') select({ kind: 'pen', species: id }, false);
      else select(choice?.kind === 'item' && choice.itemId === id ? choice : itemSelection(id), false);
    },
    grab(at) {
      const saved = { previous: choice, previousStart: pathStart, tab };
      keyboardAt = undefined;
      if (tab === 'paths' && tool === 'draw') {
        if (!pathStart && !startPath(at)) return false;
        dragging = { ...saved, from: { x: 0, z: 0 } };
        return true;
      }
      const found = pick(at);
      if (!found || (tab === 'paths' && tool !== 'move')) return false;
      select(found);
      dragging = { ...saved, from: offset(currentPoint(found)!, at) };
      return true;
    },
    drop(at) {
      if (at) { place(at); dragging = undefined; }
      else cancelDrag();
    },
    cancelDrag,
    cameraChanged() { keyboardAt = undefined; preview(null); markItems(); },
  });
  function keyMove(dx: number, dz: number) {
    const rect = map.getBoundingClientRect();
    const origin = keyboardAt ?? currentPoint(choice) ?? view.ground(rect.left + rect.width / 2, rect.top + rect.height / 2) ?? { x: 0, z: 0 };
    const limit = (n: number) => Math.max(-26, Math.min(n, 26));
    keyboardAt = snap({ x: limit(origin.x + dx), z: limit(origin.z + dz) });
    map.focus({ preventScroll: true });
    if (!view.screen(keyboardAt)) { view.fit(); markItems(); }
    position.textContent = t('layout.position', { x: keyboardAt.x + 26, z: keyboardAt.z + 26 });
    preview(keyboardAt);
  }
  el.addEventListener('keydown', e => {
    if (dragging || e.altKey) return;
    if (e.ctrlKey || e.metaKey) {
      if (e.key.toLowerCase() !== 'z' && e.key.toLowerCase() !== 'y') return;
      history(e.shiftKey || e.key.toLowerCase() === 'y');
    } else {
      const step = e.shiftKey ? 2 : .5;
      switch (e.key) {
        case 'ArrowUp': keyMove(0, -step); break;
        case 'ArrowDown': keyMove(0, step); break;
        case 'ArrowLeft': keyMove(-step, 0); break;
        case 'ArrowRight': keyMove(step, 0); break;
        case 'Enter': case ' ':
          if (e.target !== map) return;
          if (!keyboardAt) keyMove(0, 0);
          if (!e.repeat && keyboardAt) tap(keyboardAt);
          break;
        case 'Escape':
          if (choice || pathStart) deselect(); else opts.onExit(null);
          break;
        case 'r': case 'R': rotate(); break;
        case '+': case '=': changeZoom(1.35); break;
        case '-': changeZoom(1 / 1.35); break;
        case 'Home': changeZoom(0); break;
        default: return;
      }
    }
    e.preventDefault();
    e.stopPropagation();
  });

  if (opts.itemId && draft.catalogue.some(i => i.itemId === opts.itemId)) {
    tab = 'items';
    choice = itemSelection(opts.itemId, opts.instanceId);
  }
  drawTools();
  const resize = () => {
    if (closed) return;
    view.resize(map.getBoundingClientRect());
    markItems();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(map);
  window.addEventListener('resize', resize);
  requestAnimationFrame(() => {
    if (closed) return;
    resize();
    options.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  return {
    el,
    destroy() {
      closed = true;
      window.removeEventListener('resize', resize);
      observer.disconnect();
      unbind();
      view.close();
      el.remove();
    },
  };
}
