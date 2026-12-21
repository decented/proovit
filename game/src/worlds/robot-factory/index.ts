import { parts } from '@core/session/factoryYard';
import type { Adventure, BenchContext, Relation } from '../contract';
import { t } from '@content/strings';
import { h } from '@ui/overlays/dom';
import { available, control, createDevice, finish, measured, move, nextSlot } from '../starbase/device';

const relations: Relation[] = [
  'count',
  'addition',
  'subtraction',
  'missing-part',
  'equal-groups',
  'equal-sharing',
  'grouping',
];
export const factory: Adventure = {
  id: 'robot-factory',
  nameKey: 'factory.name',
  introKey: 'factory.intro',
  colour: '#184e55',
  background: '#e2f3ef',
  missions: ['bolt', 'cog', 'lamp'].map((id) => ({
    id,
    nameKey: 'factory.' + id + '.name',
    summaryKey: 'factory.' + id + '.summary',
    successKey: 'factory.success',
    itemKind: id,
    containerKind: 'tray',
    iconId: id === 'lamp' ? 'sun' : 'box',
    prompts: Object.fromEntries(
      relations
        .filter((r) => id !== 'cog' || r !== 'equal-sharing')
        .map((r) => [r, 'factory.' + id + '.' + r]),
    ),
    hints: Object.fromEntries(relations.map((r) => [r, 'factory.hint.' + r])),
    actions: {
      count: 'mark-each',
      addition: 'fill-spaces',
      subtraction: 'remove-each',
      'missing-part': 'fill-spaces',
      'equal-groups': 'connect-banks',
      'equal-sharing': 'one-to-each',
      grouping: 'route-full-loads',
    },
  })),
  scene: () => h('div', 'rf-scene'),
  postcard: (count = 0) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 310">
    <rect width="600" height="310" fill="#24696d"/><path d="M0 0H600V48H0M0 217H600V310H0" fill="#153e49"/>
    <path d="M0 41H600M0 235H600" stroke="#eda754" stroke-width="12"/>
    ${[20, 440].map((x) => `<g transform="translate(${x} 70)"><rect width="140" height="120" rx="15" fill="#afe0db"/><path d="M0 60H140M70 0V120" stroke="#316372" stroke-width="10"/></g>`).join('')}
    <ellipse cx="300" cy="278" rx="165" ry="16" fill="#092e3b"/>
    <g transform="rotate(-6 300 160)"><path d="M300 100V33" stroke="#103244" stroke-width="12"/><circle cx="300" cy="34" r="17" fill="#ff7961"/>
    <rect x="189" y="204" width="222" height="66" rx="28" fill="#102938"/><rect x="165" y="79" width="270" height="150" rx="60" fill="#cf6630"/>
    <rect x="165" y="65" width="270" height="150" rx="60" fill="#ffc34f"/><rect x="189" y="88" width="222" height="99" rx="46" fill="#103444"/>
    <g fill="#aeffef"><rect x="238" y="112" width="24" height="48" rx="12"/><rect x="338" y="112" width="24" height="48" rx="12"/></g>
    <path d="M275 146Q300 169 325 146" fill="none" stroke="#aeffef" stroke-width="7" stroke-linecap="round"/></g>
    ${Array.from({ length: Math.min(count, 3) }, (_, i) => `<rect x="${32 + i * 44}" y="226" width="40" height="40" rx="6" fill="#ffbe63"/>`).join('')}</svg>`,
  bench,
};

function bench(ctx: BenchContext) {
  const el = h('div', 'rf-bench');
  const surface = h('div', 'rf-parts-surface');
  let view: ReturnType<typeof import('./partsBench').partsBench> | undefined;
  let disposed = false;
  const steps: number[] = [];
  let solved = false;
  let keyboard = false;
  el.addEventListener(
    'click',
    (event) => {
      keyboard = event.detail === 0;
    },
    true,
  );
  const fresh = () => createDevice(ctx);
  let state = fresh();
  function record(i: number) {
    const next = move(state, i);
    if (next !== state) {
      steps.push(i);
      state = next;
    }
  }
  for (const i of ctx.saved ?? []) record(i);
  function paint(focus = -1) {
    el.replaceChildren(surface);
    view?.show(state);
    const d = state;
    const row = h('div', 'rf-row');
    el.append(row);
    function key(label: string, fn: () => void, disabled = false, slots?: Record<string, number>) {
      const b = h('button', '', t(label, slots));
      ctx.audio.attachHoldToHear(b, label, slots);
      b.type = 'button';
      b.disabled = solved || disabled;
      b.onclick = fn;
      row.append(b);
      return b;
    }
    function act(label: string, i: number, slots?: Record<string, number>) {
      const index = row.children.length;
      return key(
        label,
        () => {
          record(i);
          ctx.change([...steps], keyboard ? 'keyboard' : 'tapToPlace');
          paint(index);
        },
        move(d, i) === d,
        slots,
      );
    }
    function pieces(n: number) {
      const tray = h('span', 'rf-pieces ' + ctx.mission.id);
      tray.setAttribute('aria-hidden', 'true');
      for (let j = 0; j < n; j++) tray.append(h('i'));
      return tray;
    }
    if (d.kind === 'rack') {
      const line = h('div', 'rf-pieces ' + ctx.mission.id);
      for (let j = 0; j < d.capacity; j++) {
        const piece = h('i');
        if (d.operation === 'subtraction' ? d.slots.includes(j) : d.operation !== 'count' && available(d, j))
          piece.className = 'empty';
        else if (d.slots.includes(j)) piece.className = 'lit';
        line.append(piece);
      }
      el.prepend(line);
      act(d.operation === 'subtraction' ? 'factory.remove' : 'factory.add', nextSlot(d));
    } else if (d.kind === 'banks' || d.kind === 'domes') {
      const sizes = d.kind === 'banks' ? d.panels : d.bottles;
      sizes.forEach((amount, i) => act('factory.tray', i, { n: i + 1, amount }).append(pieces(amount)));
      if (d.kind === 'domes') {
        el.prepend(h('strong', '', t('factory.left', { n: d.reserve })));
        act('factory.round', control.round);
      }
    } else {
      el.prepend(h('strong', '', t('factory.left', { n: d.depot })), pieces(d.aboard));
      act('factory.add', control.one);
      act('factory.fill', control.fill);
      act('factory.pack', control.drive);
    }
    const n = measured(d);
    if (n !== null)
      el.append(
        h(
          'strong',
          '',
          t(
            d.kind === 'cargo'
              ? 'factory.packed'
              : d.kind === 'rack' && d.operation === 'subtraction'
                ? 'factory.left'
                : 'factory.placed',
            { n },
          ),
        ),
      );
    key(
      'robot.undo',
      () => {
        steps.pop();
        state = steps.reduce(move, fresh());
        ctx.change([...steps], 'undo');
        paint(row.children.length - 2);
      },
      !steps.length,
    );
    key('factory.compare', () => ctx.answer(n), false).className = 'rf-commit';
    if (focus >= 0)
      (row.querySelectorAll('button')[focus]?.disabled
        ? (row.querySelector('button:enabled') as HTMLElement)
        : row.querySelectorAll('button')[focus]
      )?.focus({ preventScroll: true });
  }
  paint();
  const kind = parts.find((p) => p === ctx.mission.id);
  if (kind && typeof WebGL2RenderingContext !== 'undefined') {
    void import('./partsBench')
      .then(({ partsBench }) => {
        if (disposed) return;
        view = partsBench(surface, kind, (i) => {
          if (solved || disposed || move(state, i) === state) return;
          record(i);
          ctx.change([...steps], 'tapToPlace');
          paint();
        });
        view.show(state);
        el.classList.add('rf-solid');
      })
      .catch(() => {
        view?.destroy();
        view = undefined;
        surface.hidden = true;
      });
  }
  return {
    el,
    solve() {
      solved = true;
      state = finish(state);
      paint();
    },
    destroy() {
      disposed = true;
      view?.destroy();
      el.replaceChildren();
    },
  };
}
