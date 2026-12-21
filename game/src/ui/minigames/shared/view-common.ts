/**
 * Small helpers shared by the five views: prompt-key resolution (prefer the
 * generator's promptTextKey when it exists in the catalogue), scenario word
 * slots, and ghost-slot rendering.
 */

import type { StringKey, ValidatedTaskInstance } from '@core/types';
import { catalogue } from '@content/strings/index';
import type { MinigameHost } from '../contract';

/** Prefer the task's own prompt key when the catalogue knows it. */
export function resolvePromptKey(
  task: ValidatedTaskInstance,
  fallbackKey: StringKey,
): StringKey {
  return task.promptTextKey && catalogue[task.promptTextKey] ? task.promptTextKey : fallbackKey;
}

const KNOWN_PIECES = new Set([
  'scoop',
  // N-17: water is not feed — its scooped and jugged forms are their own
  // kinds, so no water task can ever be labelled "scoop of feed" again.
  'water-scoop',
  'jug',
  'carrot-piece',
  'grain-handful',
  'egg',
  'straw-bundle',
  'bedding-bale',
  'dropping',
]);
const KNOWN_ANIMALS = new Set(['goat', 'rabbit', 'chicken', 'duck', 'sheep', 'donkey', 'guinea-pig']);

/**
 * Whether to lay the countable objects out on screen.
 *
 * Only for authored counting work (`countVisible`) where the answer IS what is
 * in front of the child: a concrete representation, the total as the unknown,
 * and few enough to count without losing track.
 */
export function showsCountableScene(task: ValidatedTaskInstance): boolean {
  return (
    task.countVisible &&
    task.unknownSlot === 'total' &&
    (task.representation === 'animal-manipulative' ||
      task.representation === 'neutral-manipulative' ||
      task.representation === 'pictorial') &&
    typeof task.variables.total === 'number' &&
    task.variables.total <= 20
  );
}

/** Quantity label (plural by default) for the task's item kind ("scoops of feed"). */
export function piecesWord(host: MinigameHost, task: ValidatedTaskInstance, count?: number): string {
  const kind = task.scenarioBinding.itemKind ?? 'item';
  if (count === 1) return host.t(pieceLabelKey(task)).toLowerCase();
  const key = KNOWN_PIECES.has(kind) ? `minigame.piece.${kind}.plural` : 'minigame.piece.item.plural';
  return host.t(key);
}

/**
 * The neutral rung of the fading ladder (manipulatives brief D2). When a task
 * is stamped `neutral-manipulative`, the pieces the child moves are plain
 * counters — and the view must say what they stand for (the bridge line), so
 * the record and the screen agree about what was practised.
 */
export function isNeutralRung(task: ValidatedTaskInstance): boolean {
  return task.representation === 'neutral-manipulative';
}

/**
 * Piece art class for the task — materials look like themselves at the
 * themed rungs, and become the plain counter at the neutral rung. Derived
 * from the task's own representation so no view can render one rung while
 * the evidence records another.
 */
export function pieceClassFor(
  task: ValidatedTaskInstance,
): 'feed' | 'neutral' | 'egg' | 'scoop' | 'straw' {
  if (isNeutralRung(task)) return 'neutral';
  const kind = task.scenarioBinding.itemKind ?? '';
  if (kind === 'egg') return 'egg';
  // Water's own kinds are kept apart from feed here too — the LABEL must
  // never say feed for them (N-17), and the art (pieceKindFor) is their own.
  if (kind === 'scoop' || kind === 'water-scoop' || kind === 'jug') return 'scoop';
  if (kind === 'straw-bundle' || kind === 'bedding-bale') return 'straw';
  return 'feed';
}

/**
 * The item kind a 2D piece is drawn as: the task's own kind at the themed
 * rungs, `'neutral'` (the plain counter) at the neutral-manipulative rung.
 * Routing by kind keeps a carrot, a water scoop, a jug and a straw bundle
 * each their own picture (N-10), while the fading ladder (N-20) still swaps
 * every one of them for the same counter.
 */
export function pieceKindFor(task: ValidatedTaskInstance): string {
  if (isNeutralRung(task)) return 'neutral';
  return task.scenarioBinding.itemKind ?? '';
}

const KNOWN_CONTAINERS = new Set([
  'basket',
  'bucket',
  'pail',
  'barrow',
  'bowl',
  'bin',
  'trough',
  'pen',
  'crate',
  'tray',
  'box',
]);

/** The stage prop style a container translates to (3D group-making). */
export function propStyleForContainer(kind: string): 'crates' | 'bowls' | 'buckets' | 'trays' {
  if (kind === 'bucket' || kind === 'pail') return 'buckets';
  if (kind === 'tray') return 'trays';
  if (kind === 'bowl') return 'bowls';
  return 'crates';
}

/** The vessel the stage's source pile is drawn from, by what is in it. */
export function sourceVesselFor(itemKind: string | undefined): string {
  const kind = itemKind ?? '';
  if (kind === 'scoop' || kind === 'carrot-piece' || kind === 'grain-handful') return 'bin';
  if (kind === 'water-scoop' || kind === 'jug') return 'barrel';
  if (kind === 'straw-bundle' || kind === 'bedding-bale' || kind === 'dropping') return 'barrow';
  return 'basket';
}

/**
 * The vessel a view should draw: the template's authored container (the one
 * its prompt names — N-10, the props follow the words), else the vessel the
 * item kind implies.
 */
export function containerKindFor(task: ValidatedTaskInstance): string {
  const authored = task.scenarioBinding.containerKind;
  if (authored) return authored;
  const kind = task.scenarioBinding.itemKind ?? '';
  if (kind === 'egg') return 'basket';
  if (kind === 'water-scoop' || kind === 'jug') return 'trough';
  if (kind === 'straw-bundle' || kind === 'bedding-bale' || kind === 'dropping') return 'barrow';
  if (kind === 'scoop' || kind === 'carrot-piece' || kind === 'grain-handful') return 'bucket';
  return 'basket';
}

/** The container's word ("barrow"), from the catalogue. */
export function containerWord(host: MinigameHost, task: ValidatedTaskInstance): string {
  const kind = containerKindFor(task);
  const key = KNOWN_CONTAINERS.has(kind)
    ? `minigame.container.${kind}`
    : 'minigame.container.basket';
  return host.t(key);
}

/** Plural container word ("barrows"). */
export function containersWord(host: MinigameHost, task: ValidatedTaskInstance): string {
  const kind = containerKindFor(task);
  const key = KNOWN_CONTAINERS.has(kind)
    ? `minigame.container.${kind}.plural`
    : 'minigame.container.basket.plural';
  return host.t(key);
}

/**
 * What the 3D grid should build in a filled cell: the task's own item kind
 * at the themed rungs, the plain token at the neutral rung. The stage layer
 * never sees a representation — only a prop kind (stage boundary rule).
 */
export function stageKindFor(task: ValidatedTaskInstance): string | undefined {
  return isNeutralRung(task) ? 'token' : task.scenarioBinding.itemKind;
}

/** Singular label key for the task's item kind. */
export function pieceLabelKey(task: ValidatedTaskInstance): StringKey {
  const kind = task.scenarioBinding.itemKind ?? 'item';
  return KNOWN_PIECES.has(kind) ? `minigame.piece.${kind}` : 'minigame.piece.item';
}

/** Plural word for the task's animal species ("goats"). */
export function animalsWord(host: MinigameHost, task: ValidatedTaskInstance): string {
  const species = task.scenarioBinding.animalSpecies ?? 'goat';
  const key = KNOWN_ANIMALS.has(species)
    ? `minigame.animal.${species}.plural`
    : 'minigame.animal.goat.plural';
  return host.t(key);
}

/** Animal display names for recipients (world data; falls back to numerals). */
export function animalNames(task: ValidatedTaskInstance, count: number): string[] {
  const names = [...(task.scenarioBinding.animalNames ?? [])];
  while (names.length < count) names.push(String(names.length + 1));
  return names.slice(0, count);
}

/** Render `n` ghost slots into a zone (CSS shows/hides them per scaffold). */
export function appendGhostSlots(zone: HTMLElement, n: number): void {
  for (let i = 0; i < n; i++) {
    const ghost = document.createElement('span');
    ghost.className = 'mg-ghost-slot';
    ghost.setAttribute('aria-hidden', 'true');
    zone.appendChild(ghost);
  }
}
