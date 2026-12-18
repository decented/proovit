import type { AudioPromptService } from '@core/ports';
import { t } from '@content/strings/index';
import { button, h, iconLabel, overlay } from './dom';
import './robotProgram.css';

type Move = 'left' | 'forward' | 'right';
const arrows = { left: '↶', forward: '↑', right: '↷' };
const moves: Move[] = ['forward', 'left', 'right'];
const maps = [
  ['##..#', '...X.', '.##..', '..#..'],
  ['#...X', '..#..', '.##.#', '....#'],
  ['...#X', '.#.#.', '.#...', '...#.'],
  ['#...X', '##.#.', '...#.', '.#...'],
];
const width = 5;
const start = { cell: 15, facing: 0 };
type Pose = typeof start;
const offsets = [-width, 1, width, -1];

function step(grid: string, pose: Pose, move: Move): Pose | null {
  const { cell, facing } = pose;
  if (move !== 'forward') return { cell, facing: (facing + (move === 'left' ? 3 : 1)) % 4 };
  const next = cell + offsets[facing]!;
  if (!grid[next] || grid[next] === '#' || Math.abs(cell % width - next % width) > 1) return null;
  return { cell: next, facing };
}

// Give one useful step from the keeper's own route, even after a detour.
function hint(grid: string, pose: Pose): Move | undefined {
  const queue: { pose: Pose; first?: Move }[] = [{ pose }];
  const visited = new Set<number>();
  for (const entry of queue) {
    const id = entry.pose.cell * 4 + entry.pose.facing;
    if (visited.has(id)) continue;
    visited.add(id);
    if (grid[entry.pose.cell] === 'X') return entry.first;
    for (const move of moves) {
      const next = step(grid, entry.pose, move);
      if (next) queue.push({ pose: next, first: entry.first ?? move });
    }
  }
}

const bush = '<svg viewBox="0 0 60 60"><ellipse cx="31" cy="45" rx="25" ry="9" fill="#709151"/><path d="M15 48C0 47 0 25 13 24C12 5 40 0 43 21C60 17 65 48 45 48Z" fill="#46834d" stroke="#306d41" stroke-width="3"/><path d="M17 23Q24 7 35 17M42 26Q50 24 52 32M10 34Q14 27 20 32" stroke="#a3ce61" stroke-width="5" fill="none" stroke-linecap="round"/></svg>';
const cup = '<svg viewBox="0 0 60 60"><g transform="rotate(16 30 30)" stroke="#75351d" stroke-width="2.5"><path d="M14 16H46L41 51H19Z" fill="#d74832"/><path d="M16 27H44L43 36H17Z" fill="#fff7df" stroke="none"/><rect x="11" y="11" width="38" height="8" rx="3" fill="#fff7df"/></g></svg>';
const robot = '<svg viewBox="0 0 60 60"><rect x="4" y="29" width="52" height="20" rx="6" fill="#243a48"/><rect x="10" y="19" width="40" height="34" rx="10" fill="#ffc340" stroke="#77491d" stroke-width="3"/><rect x="15" y="25" width="30" height="17" rx="8" fill="#20384b"/><g fill="#96fbff"><circle cx="24" cy="33" r="3"/><circle cx="36" cy="33" r="3"/></g><path d="M30 2L17 14H43Z" fill="#153b49" stroke="white" stroke-width="2"/></svg>';

export function createRobotProgram(deps: {
  audio: AudioPromptService; reducedMotion: boolean; seed: number;
  onProgrammed(): void; onExit(): void;
}) {
  const { audio } = deps;
  const rows = maps[(deps.seed >>> 0) % maps.length]!;
  const grid = rows.join('');
  const { root, body } = overlay({ titleKey: 'robot.title', audio, onExit: deps.onExit, wide: true });
  root.classList.add('la-program');
  const map = h('div', 'rp-map');
  map.setAttribute('role', 'img');
  map.setAttribute('aria-label', t('robot.map', { rows: rows.map(row => [...row].map(char =>
    t(char === '#' ? 'robot.bush' : char === 'X' ? 'robot.cup' : 'robot.grass')).join(', ')).join('. ') }));
  const tiles = [...grid].map(char => {
    const tile = h('div', char === '#' ? 'rp-bush' : char === 'X' ? 'rp-cup' : '');
    tile.innerHTML = char === '#' ? bush : char === 'X' ? cup : '';
    map.append(tile);
    return tile;
  });
  const bot = h('div', 'rp-bot');
  bot.innerHTML = robot;
  const panel = h('div', 'rp-panel');
  const list = h('ol', 'rp-list');
  list.setAttribute('aria-label', t('robot.plan'));
  const status = h('div', 'rp-status');
  status.setAttribute('role', 'status');
  const plan: Move[] = [];
  let running = false, solved = false, started = false;
  let timer: number | undefined;
  const controls = h('div', 'rp-controls');
  const say = (key: string, slots?: Record<string, string | number>) => {
    status.replaceChildren(iconLabel({ key: 'robot.' + key, slots, audio }));
  };
  const draw = ({ cell, facing }: Pose) => {
    tiles[cell]!.append(bot);
    bot.style.transform = 'rotate(' + facing * 90 + 'deg)';
  };
  function reset() {
    tiles.forEach(tile => tile.classList.remove('rp-trace'));
    draw(start);
    list.replaceChildren(...plan.map(move => {
      const item = h('li', '', arrows[move]);
      item.setAttribute('aria-label', t('robot.' + move));
      return item;
    }));
    if (!plan.length) list.append(h('li', 'rp-empty', t('robot.empty')));
    list.scrollTop = list.scrollHeight;
    undo.disabled = clear.disabled = run.disabled = !plan.length;
    say('ready');
  }
  function showHint() {
    let pose = start;
    for (const [index, move] of plan.entries()) {
      const next = step(grid, pose, move);
      if (!next) return say('blocked', { n: index + 1 });
      if (grid[next.cell] === 'X') return say('test');
      pose = next;
    }
    const move = hint(grid, pose);
    if (move) say('next', { n: plan.length + 1, move: t('robot.' + move) });
  }
  function play() {
    if (solved) {
      if (!started) { started = true; deps.onProgrammed(); }
      return;
    }
    if (running || !plan.length) return;
    reset();
    list.scrollTop = 0;
    running = true;
    controls.querySelectorAll('button').forEach(b => b.disabled = true);
    run.disabled = true;
    say('running');
    let pose = start, index = 0;
    function advance() {
      while (index < plan.length) {
        const marker = list.children[index] as HTMLElement;
        marker.classList.add('rp-used');
        list.scrollTop = marker.offsetTop + marker.offsetHeight - list.clientHeight;
        const next = step(grid, pose, plan[index++]!);
        if (!next) {
          marker.classList.add('rp-stop');
          say('blocked', { n: index });
          break;
        }
        tiles[pose.cell]!.classList.add('rp-trace');
        draw(next);
        pose = next;
        if (grid[pose.cell] === 'X') {
          solved = true;
          say('done');
          break;
        }
        if (!deps.reducedMotion) {
          timer = window.setTimeout(advance, 420);
          return;
        }
      }
      running = false;
      if (solved) {
        controls.hidden = run.hidden = true;
        finish.hidden = false;
        finish.focus();
      } else {
        if (!list.querySelector('.rp-stop')) say('more');
        controls.querySelectorAll('button').forEach(b => b.disabled = false);
        run.disabled = false;
        run.focus();
      }
    }
    if (deps.reducedMotion) advance();
    else timer = window.setTimeout(advance, 320);
  }
  const action = (key: string, onPress: () => void, primary = false) =>
    button({ key: 'robot.' + key, audio, onPress, kind: primary ? 'primary' : 'secondary' });
  const undo = action('undo', () => { plan.pop(); reset(); });
  const clear = action('clear', () => { plan.length = 0; reset(); });
  const run = action('run', play, true);
  const finish = action('start', play, true);
  finish.hidden = true;
  for (const move of ['left', 'forward', 'right'] as const) {
    const control = action(move, () => { plan.push(move); reset(); });
    const arrow = h('span', 'rp-arrow', arrows[move]);
    arrow.setAttribute('aria-hidden', 'true');
    control.prepend(arrow);
    controls.append(control);
  }
  controls.append(undo, clear, action('hint', showHint));
  panel.append(iconLabel({ key: 'robot.goal', audio }), list, controls, status, run, finish);
  body.append(map, panel);
  reset();
  return { el: root, destroy() { window.clearTimeout(timer); root.remove(); } };
}
