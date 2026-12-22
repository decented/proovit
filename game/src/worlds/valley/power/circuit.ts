import { fairWheel, park } from './plant';
import * as T from 'three';
import type { Level } from '@core/session/practicalSkills';
import { box, cylinder } from '../../countryside/scenery';
import type { Action, Outcome, PlaceContext, PlaceFrame } from '../contract';

// Cable sockets follow the board clockwise: up, right, down, left.
const directions = ['up', 'right', 'down', 'left'] as const;
const steps = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;
const routes = {
  1: {
    columns: 3,
    rows: 2,
    paths: [
      [0, 1, 4, 5],
      [3, 4, 1, 2],
      [0, 3, 4, 1, 2],
    ],
  },
  2: {
    columns: 4,
    rows: 3,
    paths: [
      [0, 1, 5, 9, 10, 6, 7],
      [4, 5, 1, 2, 6, 10, 11],
      [8, 4, 5, 1, 2, 6, 7],
    ],
  },
  3: {
    columns: 4,
    rows: 4,
    paths: [
      [0, 1, 5, 4, 8, 9, 10, 6, 7, 11, 15],
      [12, 8, 9, 13, 14, 10, 6, 5, 1, 2, 3],
      [4, 0, 1, 5, 9, 8, 12, 13, 14, 10, 11],
    ],
  },
};
const colours = ['#ffcf51', '#fd7369', '#73e8db', '#93b2ff', '#e49cfc'];
const names = ['gold', 'coral', 'mint', 'blue', 'lilac'];
const initialColours = [0, 1, 2, 3];
const steel = '#36536b',
  cream = '#fff1c9',
  copper = '#c98558',
  mint = '#3a8d82';
const lit = '#fce566';

interface Layout {
  columns: number;
  rows: number;
  path: number[];
  masks: number[];
}
interface SavedCircuit {
  round: number;
  level: Level;
  turns: number[];
  complete: boolean;
  colours: number[];
  chase: boolean;
  tested: boolean;
  clue: number;
  guided?: true;
}
function rotate(mask: number, turns: number): number {
  return ((mask << turns) | (mask >> (4 - turns))) & 15;
}
function layout(level: Level, round: number): Layout {
  const { columns, rows, paths } = routes[level];
  const path = paths[round % paths.length]!;
  const masks = path.map((cell, i) => {
    const direction = (other: number) =>
      steps.findIndex(
        ([x, z]) =>
          other % columns === (cell % columns) + x &&
          Math.floor(other / columns) === Math.floor(cell / columns) + z,
      );
    const input = i === 0 ? 3 : direction(path[i - 1]!);
    const output = i === path.length - 1 ? 1 : direction(path[i + 1]!);
    return (1 << input) | (1 << output);
  });
  return { columns, rows, path, masks };
}
function natural(value: unknown, max: number, fallback = 0): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= max
    ? value
    : fallback;
}
function createRound(level: Level, round: number, earned: number[] = [], chase = false): SavedCircuit {
  const board = layout(level, round);
  const turns = board.path.map((_cell, i) => {
    if (level === 1) return i === 1 || i === board.path.length - 1 ? (round % 2 ? 3 : 1) : 0;
    // At higher levels every few pieces already match, and the remaining turns vary.
    return i % (level === 2 ? 3 : 5) === 0 ? 0 : ((round + i) % 3) + 1;
  });
  return { round, level, turns, complete: false, colours: earned, chase, tested: false, clue: -1 };
}
function state(value: unknown, level: Level): SavedCircuit {
  const raw = (value ?? {}) as Partial<SavedCircuit>;
  const round = natural(raw.round, 1e6);
  const savedLevel = natural(raw.level, 3, level) || level;
  const earned =
    Array.isArray(raw.colours) && raw.colours.length === 4
      ? raw.colours.map((i) => natural(i, colours.length - 1))
      : [];
  const fresh = createRound(savedLevel as Level, round, earned, raw.chase === true);
  if (!Array.isArray(raw.turns) || raw.turns.length !== fresh.turns.length) return fresh;
  const turns = raw.turns.map((n, i) => natural(n, 3, fresh.turns[i]!));
  const candidate = {
    ...fresh,
    turns,
    clue: natural(raw.clue, turns.length - 1, -1),
    tested: raw.tested === true,
    ...(raw.guided === true || (typeof raw.clue === 'number' && raw.clue >= 0) || (raw.tested && !raw.complete)
      ? { guided: true as const } : {}),
  };
  return {
    ...candidate,
    complete:
      raw.complete === true && earned.length === 4 && power(candidate, layout(candidate.level, round)).ready,
  };
}
function power(s: SavedCircuit, board: Layout) {
  const masks = board.masks.map((mask, i) => rotate(mask, s.turns[i]!));
  const reached = new Set<number>();
  const pending = masks[0]! & 8 ? [0] : [];
  while (pending.length) {
    const i = pending.pop()!;
    if (reached.has(i)) continue;
    reached.add(i);
    const cell = board.path[i]!;
    for (const [d, [dx, dz]] of steps.entries()) {
      if (!(masks[i]! & (1 << d))) continue;
      const x = (cell % board.columns) + dx,
        z = Math.floor(cell / board.columns) + dz;
      if (x < 0 || x >= board.columns || z < 0 || z >= board.rows) continue;
      const j = board.path.indexOf(z * board.columns + x);
      if (j >= 0 && masks[j]! & (1 << ((d + 2) % 4))) pending.push(j);
    }
  }
  const last = masks.length - 1;
  const lamp = reached.has(last) && Boolean(masks[last]! & 2);
  return { masks, reached, lamp, ready: lamp && reached.size === masks.length };
}

/** The fairground retains the child's finished light design while another cable job is underway. */
export function parkLights(value: unknown): string[] {
  return state(value, 1).colours.map((i) => colours[i]!);
}
function group(parent: T.Group, x: number, y: number, z: number) {
  const node = new T.Group();
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}
function bulb(parent: T.Group, x: number, y: number, z: number, colour: string, on: boolean, radius = 0.16) {
  const m = new T.Mesh(
    new T.SphereGeometry(radius, 14, 10),
    new T.MeshStandardMaterial({
      color: on ? colour : '#8a999b',
      emissive: on ? colour : '#000000',
      emissiveIntensity: on ? 0.8 : 0,
    }),
  );
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
function cable(parent: T.Group, d: number, on: boolean, length: number) {
  const strand = group(parent, 0, 0, 0);
  strand.rotation.y = (-Math.PI * d) / 2;
  box(strand, steel, 0, 0.1, -length / 2, 0.29, 0.19, length + 0.05);
  const wire = box(strand, on ? lit : copper, 0, 0.21, -length / 2, 0.16, 0.1, length + 0.04);
  wire.material.emissive.set(on ? lit : '#000000');
  wire.material.emissiveIntensity = 0.65;
  box(strand, on ? cream : '#b5c6c7', 0, 0.19, -length + 0.015, 0.3, 0.18, 0.11);
}

export function circuit(
  value: unknown,
  ctx: Pick<PlaceContext, 'challenge' | 'reduced'>,
  change: (data: unknown, outcome?: Outcome) => void,
  back: () => void,
): PlaceFrame {
  const challenge = ctx.challenge('direction');
  const s = state(value, challenge.level),
    board = layout(s.level, s.round),
    current = power(s, board);
  const scene = new T.Group();
  const actions: Action[] = [],
    tools: Action[] = [];
  const tile = 1.46,
    width = board.columns * tile,
    depth = board.rows * tile;
  const boardX = -0.15,
    boardZ = 0.1;
  const px = (cell: number) => boardX + ((cell % board.columns) - (board.columns - 1) / 2) * tile;
  const pz = (cell: number) => boardZ + (Math.floor(cell / board.columns) - (board.rows - 1) / 2) * tile;
  const address = (cell: number) =>
    'row ' + (Math.floor(cell / board.columns) + 1) + ', column ' + ((cell % board.columns) + 1);
  const clueIndex = board.masks.findIndex((m, i) => current.masks[i] !== m);
  const clueTurns =
    clueIndex < 0
      ? 0
      : [1, 2, 3].find((n) => rotate(current.masks[clueIndex]!, n) === board.masks[clueIndex])!;
  const clueText =
    clueIndex < 0
      ? 'Every cable joins. Test the light.'
      : 'Try ' +
        clueTurns +
        ' quarter ' +
        (clueTurns === 1 ? 'turn' : 'turns') +
        ' on ' +
        address(board.path[clueIndex]!) +
        '.';
  box(scene, '#94bd70', 0, -0.22, 0, 96, 0.4, 96);
  box(scene, '#dcbe82', 0, -0.002, 0, 11.6, 0.05, Math.max(5, depth + 2.25));
  const landscape = group(scene, 0, 0, 0);
  landscape.scale.setScalar(0.82);
  park(landscape);
  const fair = group(scene, boardX, 0, -depth / 2 - 1.65);
  fair.scale.setScalar(0.68);
  const spin = fairWheel(fair, parkLights(s), s.complete);
  // Raised work bench and terracotta square bays hold loose cable connectors.
  box(scene, steel, boardX, 0.17, boardZ, width + 0.25, 0.33, depth + 0.25);
  box(scene, mint, boardX, 0.39, boardZ, width + 0.13, 0.12, depth + 0.13);
  for (let cell = 0; cell < board.columns * board.rows; cell++) {
    const g = group(scene, px(cell), 0.47, pz(cell));
    const i = board.path.indexOf(cell);
    box(g, '#acb9ac', 0, 0, 0, tile - 0.035, 0.07, tile - 0.035);
    if (i < 0) continue;
    const powered = current.reached.has(i);
    box(g, '#6a9291', 0, 0.1, 0, tile - 0.11, 0.13, tile - 0.11);
    box(g, s.clue === i ? '#fff1a3' : '#d8e0c8', 0, 0.19, 0, tile - 0.15, 0.08, tile - 0.15);
    const connector = group(g, 0, 0.23, 0);
    for (let d = 0; d < 4; d++)
      if (current.masks[i]! & (1 << d)) cable(connector, d, powered, tile / 2 - 0.025);
    cylinder(connector, steel, 0, 0.13, 0, 0.22, 0.24, 0.18, 12);
    bulb(connector, 0, 0.26, 0, lit, powered, 0.145);
    if (s.clue === i)
      for (const x of [-0.52, 0.52])
        for (const z of [-0.52, 0.52]) bulb(g, x, 0.35, z, '#ffb235', true, 0.085);
    const sockets = directions.filter((_d, d) => current.masks[i]! & (1 << d)).join(' and ');
    if (!s.complete)
      actions.push({
        id: 'circuit-tile-' + cell,
        label: 'Turn ' + address(cell) + ': ' + sockets + ', ' + (powered ? 'powered' : 'unpowered'),
        object: g,
        instant: true,
        run: () => {
          const next = s.turns.map((n, at) => (at === i ? (n + 1) % 4 : n));
          const stillNeedsTurn = s.clue === i && rotate(board.masks[i]!, next[i]!) !== board.masks[i];
          change({ ...s, turns: next, tested: false, clue: stillNeedsTurn ? i : -1 });
        },
      });
  }
  // The source and lamp are fixed to the bench edges at the ends of the route.
  const generator = group(scene, boardX - width / 2 - 0.9, 0, pz(board.path[0]!));
  box(generator, steel, 0, 0.14, 0, 1.45, 0.28, 1.4);
  box(generator, mint, 0, 0.59, 0, 1.18, 0.75, 1.15);
  cylinder(generator, cream, 0, 0.99, 0, 0.46, 0.46, 0.13);
  cylinder(generator, copper, 0, 1.14, 0, 0.22, 0.33, 0.2);
  bulb(generator, 0, 1.32, 0, '#8cfff2', true, 0.22);
  box(generator, lit, 0.59, 0.76, 0, 0.68, 0.13, 0.15);
  const lamp = group(scene, boardX + width / 2 + 0.95, 0, pz(board.path.at(-1)!));
  box(lamp, steel, 0, 0.14, 0, 1.66, 0.28, 1.65);
  box(lamp, current.lamp ? lit : steel, -0.65, 0.80, 0, 0.67, 0.14, 0.15);
  cylinder(lamp, steel, 0, 0.92, 0, 0.12, 0.22, 1.55);
  cylinder(lamp, cream, 0, 1.71, 0, 0.47, 0.49, 0.19);
  bulb(lamp, 0, 2.08, 0, lit, current.lamp, 0.4);
  cylinder(lamp, '#bf6644', 0, 2.43, 0, 0.11, 0.53, 0.22);
  const test = () => {
    if (!current.ready) {
      change(
        { ...s, tested: true, clue: challenge.help ? clueIndex : -1, guided: true },
        { skill: 'direction', result: 'miss' },
      );
    } else if (!s.complete) {
      change(
        {
          ...s,
          complete: true,
          tested: true,
          clue: -1,
          colours: s.colours.length ? s.colours : [...initialColours],
        },
        { skill: 'direction', result: s.guided ? 'supported' : 'success', jobs: 1, gifts: 1 },
      );
    }
  };
  if (!s.complete) {
    actions.push({
      id: 'circuit-generator',
      label: 'Generator: always on',
      object: generator,
      instant: true,
      pin: true,
      run: () => change({ ...s, tested: false }),
    });
    actions.push({
      id: 'circuit-lamp',
      label: current.lamp ? 'Test glowing lamp' : 'Test dark lamp',
      object: lamp,
      instant: true,
      pin: true,
      run: test,
    });
    tools.push({ id: 'circuit-test', label: 'Test light', run: test });
    tools.push({
      id: 'circuit-clue',
      label: 'A clue',
      run: () => change({ ...s, clue: clueIndex, guided: true }, { skill: 'direction', result: 'hint' }),
    });
  }
  // Four working, tappable fairground lanterns. Their colour pattern is used on the main wheel too.
  const lamps: T.Mesh<T.SphereGeometry, T.MeshStandardMaterial>[] = [];
  if (s.complete) {
    const row = group(scene, 0, 0, depth / 2 + 1.2);
    box(row, steel, 0, 0.15, 0, 6.2, 0.3, 0.65);
    for (let i = 0; i < 4; i++) {
      const lantern = group(row, (i - 1.5) * 1.48, 0, 0);
      const colour = colours[s.colours[i]!]!;
      cylinder(lantern, mint, 0, 0.51, 0, 0.36, 0.39, 0.45);
      lamps.push(bulb(lantern, 0, 0.97, 0, colour, true, 0.39));
      cylinder(lantern, cream, 0, 1.38, 0, 0.13, 0.39, 0.14);
      actions.push({
        id: 'circuit-colour-' + i,
        label: 'Lamp ' + (i + 1) + ': ' + names[s.colours[i]!] + '. Change colour',
        object: lantern,
        instant: true,
        run: () =>
          change({ ...s, colours: s.colours.map((n, at) => (at === i ? (n + 1) % colours.length : n)) }),
      });
    }
    tools.push({
      id: 'circuit-chase',
      label: s.chase ? 'Steady lights' : 'Run light sequence',
      selected: s.chase,
      run: () => change({ ...s, chase: !s.chase }),
    });
    tools.push({
      id: 'circuit-next',
      label: 'Next cable job',
      run: () => change(createRound(challenge.level, s.round + 1, s.colours, s.chase)),
    });
  }
  tools.push({ id: 'circuit-back', label: 'Back to park', run: back });
  const count = current.reached.size + ' of ' + board.path.length + ' cables glowing.';
  const message = s.complete
    ? 'The park is lit! Tap lanterns to choose the wheel’s colours. ' +
      s.colours.map((i) => names[i]).join(', ') +
      '.'
    : s.clue >= 0
      ? count + ' ' + clueText
      : current.ready
        ? count + ' Every socket joins. Test the light.'
        : s.tested
          ? count + ' The path is still broken. Turn a wire where the glow stops.'
          : 'Tap a square cable to turn it clockwise a quarter turn (90°). Join the generator to the lamp. ' +
            count;
  return {
    scene,
    actions,
    tools,
    job: 'Fairground cables',
    message,
    focus: [boardX, s.complete ? -0.65 : -1.4, width + 5, depth + (s.complete ? 6.5 : 4.6)],
    animate(seconds) {
      if (!ctx.reduced) spin(seconds);
      if (!s.complete || !s.chase || ctx.reduced) return;
      lamps.forEach((m, i) => {
        m.material.emissiveIntensity = 0.55 + (Math.floor(seconds * 2) % 4 === i ? 0.95 : 0);
      });
    },
  };
}
