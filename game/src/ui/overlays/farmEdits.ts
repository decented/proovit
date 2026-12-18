import type { FarmLayout, PlacedItem } from '@core/types';
import { availableFarmItems } from '@content/farmItems';
import { projectToSegment } from '@world/layoutGeometry';
import {
  groupPens, insideHabitat, itemProblem, landmarks, moveHomeProblem, pathProblem, planFarm,
  type FarmPlan, type Pt,
} from '@world/layout';

export type PathSection = FarmLayout['paths'][number];
export type FarmEdit =
  | { kind: 'pen'; species: string; at: Pt }
  | { kind: 'item'; item: PlacedItem }
  | { kind: 'store'; instanceId: string }
  | { kind: 'path'; from: Pt; to: Pt; index?: number }
  | { kind: 'erase'; index: number };

const empty: FarmLayout = { version: 1, homes: {}, paths: [] };

export function distance(a: Pt, b: Pt) { return Math.hypot(a.x - b.x, a.z - b.z); }

export function distanceToPath(at: Pt, { from, to }: PathSection) {
  return distance(at, projectToSegment(at, from, to));
}

/** A tap on the edge of a gravel strip still joins its centre line. Prefer
 * a nearby junction over creating a tiny second branch beside it. */
export function pathJoin(plan: FarmPlan, at: Pt): Pt | undefined {
  let nearest: Pt | undefined, best = .85;
  for (const line of plan.paths) {
    for (const node of line) {
      const d = distance(node, at);
      if (d <= best) { best = d; nearest = { x: node.x, z: node.z }; }
    }
  }
  if (nearest) return nearest;
  for (const line of plan.paths) {
    for (let i = 1; i < line.length; i++) {
      const point = projectToSegment(at, line[i - 1]!, line[i]!);
      const d = distance(point, at);
      if (d <= best) { best = d; nearest = point; }
    }
  }
  return nearest;
}

/** Even lifting a decoration can free a shorter path to a gate. */
export function groundChanged(a: FarmPlan, b: FarmPlan): boolean {
  if (a.layout !== b.layout || a.homePaths.size !== b.homePaths.size) return true;
  for (const [key, line] of a.homePaths) {
    const other = b.homePaths.get(key);
    if (line.length !== other?.length || line.some((p, i) => distance(p, other[i]!) > .001)) return true;
  }
  return false;
}

export function nearestPath(paths: PathSection[], at: Pt, radius: number) {
  let best = -1;
  paths.forEach((section, i) => {
    const d = distanceToPath(at, section);
    if (d <= radius) { radius = d; best = i; }
  });
  return best;
}

export function pickHome(plan: FarmPlan, at: Pt) {
  for (const h of plan.byId.values()) {
    if (h === plan.pond ? distance(at, h.center) <= landmarks.expansionPlotRadius : insideHabitat(h, at, -.15)) {
      return h.speciesId === 'chick' ? 'chicken' : h.speciesId;
    }
  }
  return undefined;
}

/** One edit session. All snapshots are immutable so tab suspension, a day
 * save, Cancel or a failed placement can never persist half an edit. */
export function farmEdits(initial: FarmPlan, owned: readonly string[], paint: (next: FarmPlan, groundChanged: boolean) => void) {
  const catalogue = availableFarmItems(owned, initial.items);
  const copies = new Map(catalogue.map(item => [item.itemId, 'repeatable' in item && item.repeatable
    ? Math.max(owned.filter(id => id === item.itemId).length, initial.items.filter(p => p.itemId === item.itemId).length)
    : 1]));
  const history: FarmPlan[] = [initial];
  let position = 0;
  const current = () => history[position]!;
  const paths = () => current().layout?.paths ?? [];
  const plan = (layout: FarmLayout | undefined, items: readonly PlacedItem[]) =>
    planFarm([...initial.bySpecies.keys()], initial.sites, layout, items);

  const inShed = (id: string) => (copies.get(id) ?? 0) - current().items.filter(p => p.itemId === id).length;

  // Picking a path up frees one slot even when the farm is at its limit.
  // Compute the underlying geometry once, never on each pointer movement.
  let lifted: { source: FarmPlan; index: number; base: FarmPlan } | undefined;
  function without(index: number) {
    const source = current();
    if (lifted?.source === source && lifted.index === index) return lifted.base;
    const base = plan({ ...(source.layout ?? empty), paths: paths().filter((_, i) => i !== index) }, source.items);
    lifted = { source, index, base };
    return base;
  }

  function problem(change: FarmEdit) {
    const farm = current();
    switch (change.kind) {
      case 'pen':
        return moveHomeProblem(farm, change.species, change.at);
      case 'item': {
        const id = change.item.itemId;
        const existing = farm.items.find(p => p.instanceId === change.item.instanceId);
        if (existing ? existing.itemId !== id : inShed(id) <= 0) return 'layout.blocked.item';
        return itemProblem(farm, change.item);
      }
      case 'path': {
        if (change.index != null && !paths()[change.index]) return 'layout.pathMiss';
        const base = change.index == null ? farm : without(change.index);
        return pathProblem(base, change.from, change.to);
      }
      case 'erase':
        return paths()[change.index] ? null : 'layout.pathMiss';
      case 'store':
        return farm.items.some(p => p.instanceId === change.instanceId) ? null : 'layout.blocked.item';
    }
  }

  function next(change: FarmEdit) {
    const farm = current();
    const layout = farm.layout ?? empty;
    const items = farm.items;
    switch (change.kind) {
      case 'pen': {
        if (distance(farm.bySpecies.get(change.species)!.center, change.at) < .001) return farm;
        return plan({ ...layout, homes: { ...layout.homes, [change.species]: change.at } }, items);
      }
      case 'item': {
        const item = change.item;
        const placed = items.find(p => p.instanceId === item.instanceId);
        if (placed && distance(placed, item) < .001 && placed.rot === item.rot) return farm;
        return plan(farm.layout, placed ? items.map(p => p === placed ? item : p) : [...items, item]);
      }
      case 'store':
        return plan(farm.layout, items.filter(p => p.instanceId !== change.instanceId));
      case 'path': {
        const { from, to, index } = change;
        const sections = [...layout.paths];
        sections[index ?? sections.length] = { from, to };
        return plan({ ...layout, paths: sections }, items);
      }
      case 'erase':
        return without(change.index);
    }
  }

  function jump(to: number) {
    const before = current();
    if (to < 0 || to >= history.length || to === position) return;
    position = to;
    paint(current(), groundChanged(current(), before));
  }

  function remember(after: FarmPlan) {
    if (after === current()) return;
    history.splice(position + 1, history.length, after);
    jump(position + 1);
  }

  return {
    current, paths, catalogue, inShed, problem,
    canUndo: () => position > 0,
    canRedo: () => position < history.length - 1,
    undo: () => jump(position - 1),
    redo: () => jump(position + 1),
    group() {
      const layout = groupPens(current());
      if (!layout) return 'layout.blocked.group';
      if (layout !== current().layout) remember(plan(layout, current().items));
      return null;
    },
    apply(change: FarmEdit) {
      const error = problem(change);
      if (error) return error;
      remember(next(change));
      return null;
    },
  };
}
