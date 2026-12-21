import { t } from '@content/strings';
import { h, svgIcon } from '@ui/overlays/dom';
import type { BenchContext, Workbench } from '../../worlds/contract';
import {
  available,
  control,
  createDevice,
  finish,
  measured,
  move,
  type Device,
} from '../../worlds/starbase/device';
import './orderPieces.css';

// Small illustrations of actual objects. Each instance is self-contained so
// groups can repeat them without duplicate gradient or clip-path identifiers.
const art: Record<string, string> = {
  bolt: `<ellipse cx="23" cy="31" rx="13" ry="3" fill="#635545" opacity=".22"/>
    <g transform="rotate(39 21 20)" stroke="#435967" stroke-linejoin="round"><path d="M16 8h10v22l-5 4-5-4Z" fill="#9cb3bc"/><path d="M19 12v20" stroke="#d5e7e7" stroke-width="2"/><path d="m16 16 10-3m-10 8 10-3m-10 8 10-3m-10 8 10-3" fill="none"/><path d="M12 4h18v8l-5 4H17l-5-4Z" fill="#7895a0"/><path d="m12 4 5-3h8l5 3-5 5h-8Z" fill="#d3e3df"/><path d="M17 9v7m8-7v7" fill="none"/></g>`,
  cog: `<ellipse cx="21" cy="34" rx="14" ry="3" fill="#635545" opacity=".22"/>
    <g stroke="#655345" stroke-width="1.25" stroke-linejoin="round"><path d="M17 3h8l1 5 4 2 5-2 5 7-4 4v4l4 4-5 7-5-2-4 2-1 4h-8l-1-4-4-2-5 2-5-7 4-4v-4l-4-4 5-7 5 2 4-2Z" fill="#a96337"/><path d="M17 1h8l1 5 4 2 5-2 4 6-4 4v4l4 4-4 6-5-2-4 2-1 5h-8l-1-5-4-2-5 2-4-6 4-4v-4l-4-4 4-6 5 2 4-2Z" fill="#e4ae58"/><circle cx="21" cy="18" r="11" fill="#f5d78b"/><circle cx="21" cy="18" r="5" fill="#735a44"/><path d="M13 12a10 10 0 0 1 15-1" fill="none" stroke="#fff2b7" stroke-width="1.7"/></g>`,
  lamp: `<ellipse cx="21" cy="34" rx="13" ry="3" fill="#635545" opacity=".22"/>
    <g stroke="#514c3c" stroke-width="1.25" stroke-linejoin="round"><path d="M15 23h12v9l-3 3h-6l-3-3Z" fill="#879899"/><path d="m15 27 12-2m-12 6 12-2" fill="none"/><path d="M13 24c0-5-6-7-6-13a14 12 0 0 1 28 0c0 6-6 8-6 13Z" fill="#f3b844"/><path d="M12 12c0-6 5-9 10-8" fill="none" stroke="#fff5ce" stroke-width="2.5" stroke-linecap="round"/><path d="m17 22-3-9 7 4 7-4-3 9" fill="none" stroke="#bf7331" stroke-width="1.5"/></g>`,
  ticket: `<ellipse cx="23" cy="31" rx="15" ry="3.5" fill="#635545" opacity=".19"/>
    <g transform="rotate(-13 21 20)" stroke="#76504d" stroke-width="1.2"><path d="M3 8h36v7q-7 5 0 10v7H3v-7q7-5 0-10Z" fill="#d08068"/><path d="M6 10h30v5q-6 5 0 10v4H6v-4q6-5 0-10Z" fill="#f4cf9e"/><path d="M28 10v19" stroke-dasharray="2 2"/><path d="M10 16h13m-13 3h13m-13 3h8"/><circle cx="32" cy="20" r="1.5" fill="#a34d4c"/></g>`,
  parcel: `<ellipse cx="22" cy="34" rx="16" ry="3" fill="#635545" opacity=".22"/>
    <g stroke="#79523d" stroke-width="1.25" stroke-linejoin="round"><path d="m4 12 18-8 16 8v18l-16 7-18-7Z" fill="#d9a36b"/><path d="m4 12 18 8 16-8-16-8Z" fill="#f2d09a"/><path d="M22 20v17l16-7V12Z" fill="#bb814e"/><path d="m13 8 19 8v16l-4 2V18L9 10Z" fill="#ebd8a5"/><path d="m8 19 10 4v8L8 27Z" fill="#fff2d7"/><path d="m10 22 6 2m-6 1 5 2" stroke="#ad9983"/></g>`,
  seed: `<ellipse cx="22" cy="35" rx="12" ry="3" fill="#635545" opacity=".2"/>
    <g transform="rotate(24 21 20)"><path d="M21 2C35 10 36 24 28 32 19 41 6 30 8 20 10 11 17 5 21 2Z" fill="#825535" stroke="#5f4b34" stroke-width="1.4"/>
    <path d="M19 6C10 15 10 30 19 33 23 35 26 31 27 28 16 24 18 13 22 5Z" fill="#d2a868"/><path d="M25 7c4 6 5 13 0 20" fill="none" stroke="#f1d4a0" stroke-width="2" stroke-linecap="round"/><path d="M13 22c2-4 5-5 7-5" fill="none" stroke="#9b7247" stroke-width="1.3"/></g>`,
  passenger: `<ellipse cx="21" cy="34" rx="12" ry="3" fill="#635545" opacity=".22"/>
    <g stroke="#584c47" stroke-width="1.25" stroke-linejoin="round"><path d="M13 33V20h16v13h-6l-2-9-2 9Z" fill="#496d77"/><path d="M10 23v-5a8 8 0 0 1 8-8h6a8 8 0 0 1 8 8v5h-5v-6H15v6Z" fill="#db9863"/><circle cx="21" cy="8" r="7" fill="#efc79c"/><path d="M14 7a7 7 0 0 1 14 0h-8l-2-2-2 2Z" fill="#806045"/><path d="M30 20h7v10h-7Z" fill="#9e5939"/></g>`,
  girder: `<ellipse cx="21" cy="31" rx="18" ry="3" fill="#635545" opacity=".22"/>
    <g transform="rotate(-21 21 20)" stroke="#405966" stroke-width="1.25" stroke-linejoin="round"><path d="M3 10h36v5H3Zm0 16h36v5H3Z" fill="#b9ccd0"/><path d="M7 15h28v11H7Z" fill="#708f9b"/><path d="m8 15 9 11 8-11 9 11" fill="none" stroke="#d8e6db" stroke-width="2"/></g>`,
};

export function orderPieces(ctx: BenchContext): Workbench {
  const el = h('div', 'order-pieces');
  if (ctx.prefs.highContrast) el.classList.add('order-pieces--contrast');
  const itemKind = Object.hasOwn(art, ctx.mission.itemKind) ? ctx.mission.itemKind : 'parcel';
  const item = t('orderPieces.' + itemKind);
  const artMarkup = `<svg viewBox="0 0 42 39" aria-hidden="true" focusable="false">${art[itemKind]}</svg>`;
  const piece = () => {
    const node = h('span', 'op-piece');
    node.setAttribute('aria-hidden', 'true');
    node.innerHTML = artMarkup;
    return node;
  };
  const board = h('div', 'op-board');
  const prefix = 'orderPieces.' + itemKind + '.';
  const grouped = ['equal-groups', 'equal-sharing', 'grouping'].includes(ctx.relation);
  const helpKey = (grouped ? prefix : 'orderPieces.') + ctx.relation + '.help';
  const help = h('p', 'op-help', t(helpKey));
  ctx.audio.attachHoldToHear(help, helpKey);
  board.setAttribute('role', 'group');
  board.setAttribute('aria-label', t(helpKey));
  const footer = h('div', 'op-footer');
  el.append(help, board, footer);

  let state = createDevice(ctx);
  const steps: number[] = [];
  const snapshots: Device[] = [];
  let solved = false;
  let destroyed = false;
  let paint = () => {};

  function record(action: number) {
    const next = move(state, action);
    if (next === state) return false;
    snapshots.push(state);
    steps.push(action);
    state = next;
    return true;
  }
  for (const action of ctx.saved ?? []) record(action);

  function key(
    key: string,
    press: (event: MouseEvent) => void,
    className: string,
    slots?: Record<string, string | number>,
    icon?: string,
  ) {
    const button = h('button', className);
    button.type = 'button';
    button.setAttribute('aria-label', t(key, slots));
    if (icon) button.append(svgIcon(icon, 17), h('span', '', t(key, slots)));
    ctx.audio.attachHoldToHear(button, key, slots);
    button.addEventListener('click', (event) => {
      if (!solved && !destroyed && button.getAttribute('aria-disabled') !== 'true') press(event);
    });
    return button;
  }
  function disable(button: HTMLButtonElement, inactive: boolean) {
    button.setAttribute('aria-disabled', String(solved || inactive));
  }
  function change(event: MouseEvent, action: number) {
    if (!record(action)) return;
    render();
    ctx.change([...steps], event.detail ? 'tapToPlace' : 'keyboard');
  }
  function render() {
    paint();
    disable(undo, !steps.length);
    disable(clear, !steps.length);
  }
  function action(label: string, value: number, className: string, icon?: string) {
    return key(label, (event) => change(event, value), className, undefined, icon);
  }
  const undo = key(
    'orderPieces.undo',
    () => {
      const previous = snapshots.pop();
      if (!previous) return;
      state = previous;
      steps.pop();
      render();
      ctx.change([...steps], 'undo');
    },
    'op-tool',
    undefined,
    'undo',
  );
  const clear = key(
    'orderPieces.clear',
    () => {
      state = createDevice(ctx);
      steps.length = snapshots.length = 0;
      render();
      ctx.change([], 'undo');
    },
    'op-tool',
    undefined,
    'replay',
  );
  const check = key('orderPieces.check', () => ctx.answer(measured(state)), 'op-check', undefined, 'check');
  footer.append(undo, clear);
  // Counting every available item is useful practice, but doesn't demonstrate a total.
  if (['equal-sharing', 'subtraction', 'grouping'].includes(ctx.relation)) footer.append(check);

  function miniPieces(parent: HTMLElement, amount: number) {
    parent.replaceChildren(...Array.from({ length: amount }, piece));
  }

  switch (state.kind) {
    case 'rack': {
      const operation = state.operation;
      const labelKey =
        operation === 'count'
          ? 'orderPieces.mark'
          : operation === 'subtraction'
            ? 'orderPieces.take'
            : 'orderPieces.add';
      const rack = h('div', 'op-rack');
      board.append(rack);
      const buttons = Array.from({ length: state.capacity }, (_, i) => {
        const slot = key(labelKey, (event) => change(event, i), 'op-slot', { item });
        const mark = h('span', 'op-mark');
        mark.append(svgIcon('check', 14));
        mark.setAttribute('aria-hidden', 'true');
        slot.append(piece(), mark);
        rack.append(slot);
        return slot;
      });
      paint = () => {
        if (state.kind !== 'rack') return;
        const rack = state;
        buttons.forEach((slot, i) => {
          const marked = rack.slots.includes(i);
          const canMove = available(rack, i);
          const empty = operation === 'subtraction' ? marked : operation !== 'count' && canMove;
          slot.classList.toggle('op-empty', empty);
          slot.classList.toggle('op-marked', marked);
          slot.setAttribute('aria-pressed', String(marked));
          slot.setAttribute(
            'aria-label',
            t(
              canMove || operation === 'count'
                ? labelKey
                : empty
                  ? 'orderPieces.absent'
                  : 'orderPieces.present',
              { item },
            ),
          );
          disable(slot, !canMove);
          slot.tabIndex = canMove && !solved ? 0 : -1;
        });
      };
      break;
    }
    case 'banks': {
      const trays = h('div', 'op-trays');
      const collected = h('p', 'op-count');
      collected.setAttribute('role', 'status');
      board.append(trays, collected);
      const groups = state.panels.map((amount, i) => {
        const tray = key(prefix + 'collect', (event) => change(event, i), 'op-tray', { n: i + 1, amount });
        const label = h('span', 'op-tray-label', t(prefix + 'tray', { n: i + 1 }));
        const contents = h('span', 'op-minis');
        miniPieces(contents, amount);
        const mark = svgIcon('check', 16);
        mark.classList.add('op-tray-check');
        tray.append(label, contents, mark);
        trays.append(tray);
        return tray;
      });
      paint = () => {
        if (state.kind !== 'banks') return;
        const n = state.active.filter(Boolean).length;
        collected.textContent =
          t(prefix + 'collected', { n, groups: state.panels.length }) +
          (n ? ' · ' + t('work.add', { sum: state.panels.slice(0, n).join(' + ') }) : '');
        state.active.forEach((collected, i) => {
          const tray = groups[i]!;
          tray.setAttribute('aria-pressed', String(collected));
          disable(tray, collected);
          tray.tabIndex = collected || solved ? -1 : 0;
          tray.classList.toggle('op-marked', collected);
        });
      };
      break;
    }
    case 'domes': {
      const supply = h('div', 'op-supply');
      const remaining = h('span', 'op-reserve');
      remaining.setAttribute('role', 'status');
      const round = action('orderPieces.round', control.round, 'op-inline', 'plus');
      supply.append(piece(), remaining, round);
      const trays = h('div', 'op-trays');
      board.append(supply, trays);
      const groups = state.bottles.map((_, i) => {
        const tray = key(prefix + 'give', (event) => change(event, i), 'op-tray op-sharing', { n: i + 1 });
        const label = h('span', 'op-tray-label', t(prefix + 'tray', { n: i + 1 }));
        const contents = h('span', 'op-minis');
        tray.append(label, contents, svgIcon('plus', 18));
        trays.append(tray);
        return { tray, contents };
      });
      paint = () => {
        if (state.kind !== 'domes') return;
        const { reserve, bottles } = state;
        remaining.textContent = t('orderPieces.loose', { n: reserve });
        disable(round, reserve < bottles.length);
        bottles.forEach((amount, i) => {
          const { tray, contents } = groups[i]!;
          miniPieces(contents, amount);
          tray.setAttribute('aria-label', t(prefix + 'share', { n: i + 1, amount }));
          disable(tray, reserve === 0);
        });
      };
      break;
    }
    case 'cargo': {
      const shelf = h('div', 'op-cargo');
      const source = h('div', 'op-cargo-source');
      const loose = h('span', 'op-tray-label');
      const sourcePieces = h('div', 'op-source-pieces');
      const loads = Array.from({ length: 2 }, () => {
        const button = key('orderPieces.add', (event) => change(event, control.one), 'op-slot', { item });
        button.append(piece());
        sourcePieces.append(button);
        return button;
      });
      const fill = action(prefix + 'fill', control.fill, 'op-inline', 'plus');
      source.append(loose, sourcePieces, fill);
      const destination = h('div', 'op-cargo-destination');
      const loaded = h('span', 'op-tray-label', t(prefix + 'loading'));
      const contents = h('div', 'op-minis op-cargo-tray');
      const spaces = Array.from({ length: state.capacity }, () => {
        const space = piece();
        contents.append(space);
        return space;
      });
      const pack = action(prefix + 'pack', control.drive, 'op-inline op-pack', 'box');
      destination.append(loaded, contents, pack);
      shelf.append(source, destination);
      const packed = h('div', 'op-packed');
      packed.append(h('span', 'op-tray-label', t(prefix + 'packed')));
      const packedTrays = h('div', 'op-packed-trays');
      packed.append(packedTrays);
      board.append(shelf, packed);
      paint = () => {
        if (state.kind !== 'cargo') return;
        const { depot, capacity, aboard, trips } = state;
        loose.textContent = t('orderPieces.loose', { n: depot });
        loads.forEach((button, i) => {
          button.classList.toggle('op-empty', i >= depot);
          disable(button, i >= depot || aboard === capacity);
        });
        disable(fill, !depot || aboard === capacity);
        disable(pack, aboard !== capacity);
        contents.setAttribute('aria-label', t(prefix + 'loaded', { amount: aboard, capacity }));
        contents.setAttribute('role', 'img');
        spaces.forEach((space, i) => space.classList.toggle('op-mini-empty', i >= aboard));
        packedTrays.replaceChildren(
          ...Array.from({ length: trips }, () => {
            const tray = h('span', 'op-sealed-tray');
            tray.setAttribute('role', 'img');
            tray.setAttribute('aria-label', t(prefix + 'full'));
            tray.append(svgIcon('box', 18));
            return tray;
          }),
        );
      };
      break;
    }
  }
  render();
  return {
    el,
    solve() {
      if (solved || destroyed) return;
      solved = true;
      state = finish(state);
      render();
      for (const button of el.querySelectorAll('button')) disable(button, true);
      el.classList.add('op-done');
    },
    destroy() {
      destroyed = true;
      el.replaceChildren();
    },
  };
}
