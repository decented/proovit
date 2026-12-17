/**
 * Route adapters — pointer and keyboard.
 *
 * Both emit the SAME StageIntent values. That is what stops the mathematics
 * differing between drag and tap-to-place: the two routes change the input
 * demand, never the construct being measured (design §6.3).
 *
 * Neither adapter touches the DOM or Three.js. The pointer route receives an
 * injected hit-test, so both test headlessly.
 */

import { feel } from '@tuning/index';
import type { StageIntent } from './types';

export type PointerEventIn =
  | { type: 'down'; x: number; y: number }
  | { type: 'move'; x: number; y: number }
  | { type: 'up'; x: number; y: number }
  | { type: 'cancel' };

export type KeyEventIn = { type: 'focus'; id: string } | { type: 'confirm' } | { type: 'cancel' };

export interface Route<E> {
  handle(event: E): StageIntent[];
  /**
   * How the last handled event was performed. Read after `handle`. This is
   * evidence only — it never changes the intents, so drag and tap and keyboard
   * stay indistinguishable to the model.
   */
  lastVia?(): 'drag' | 'tapToPlace';
}

interface CommonDeps {
  sourceId: string;
  leverId: string;
  /** Explicit list, so container identity never depends on an id-prefix convention. */
  containerIds: readonly string[];
}

export interface PointerRouteDeps extends CommonDeps {
  /**
   * Returns the id of the topmost stage object at these screen coordinates.
   * With `targetsOnly`, units are excluded so a carried unit can be dropped
   * into a container that already holds some.
   */
  hitTest(x: number, y: number, targetsOnly?: boolean): string | null;
}

export type KeyboardRouteDeps = CommonDeps & {
  /** Focusable ids in tab order. */
  order: readonly string[];
};

const dropTargets = (d: CommonDeps): ReadonlySet<string> =>
  new Set<string>([d.sourceId, ...d.containerIds]);

export function createPointerRoute(deps: PointerRouteDeps): Route<PointerEventIn> {
  const targets = dropTargets(deps);
  let pressedId: string | null = null;
  let origin: { x: number; y: number } | null = null;
  let held: string | null = null;
  /**
   * A unit picked up by tapping rather than dragging. Tap-to-place lives in
   * this route, alongside dragging, so the canvas can own all pointing and the
   * accessibility proxies never have to intercept a pointer event.
   */
  let selected: string | null = null;

  const reset = (): void => {
    pressedId = null;
    origin = null;
    held = null;
  };

  let via: 'drag' | 'tapToPlace' = 'drag';

  return {
    lastVia: () => via,
    handle(e: PointerEventIn): StageIntent[] {
      if (e.type === 'down') {
        // Press and release must agree about what is pickable, or a tap that
        // starts on a unit and ends on the crate holding it resolves to
        // nothing at all.
        pressedId = deps.hitTest(e.x, e.y, selected !== null);
        origin = { x: e.x, y: e.y };
        return [];
      }

      if (e.type === 'move') {
        if (held !== null || pressedId === null || origin === null) return [];
        // Only units are draggable. Containers, the source and the lever are
        // press targets, never carried.
        if (pressedId === deps.leverId || targets.has(pressedId)) return [];
        if (Math.hypot(e.x - origin.x, e.y - origin.y) < feel.interaction.dragSlopPx) return [];
        held = pressedId;
        via = 'drag';
        return [{ kind: 'grab', unitId: held }];
      }

      if (e.type === 'cancel') {
        const out: StageIntent[] = held === null ? [] : [{ kind: 'cancelGrab', unitId: held }];
        reset();
        return out;
      }

      // up
      const carrying = held !== null || selected !== null;
      const over = deps.hitTest(e.x, e.y, carrying);
      const out: StageIntent[] = [];
      if (held !== null) {
        out.push(
          over !== null && targets.has(over)
            ? { kind: 'drop', unitId: held, targetId: over }
            : { kind: 'cancelGrab', unitId: held },
        );
        selected = null;
      } else if (pressedId !== null && pressedId === over) {
        // A tap: began and ended on the same thing.
        if (over === deps.leverId) {
          // Releasing elsewhere is a change of mind, not a commitment.
          out.push({ kind: 'pullLever' });
        } else if (selected === null && !targets.has(over)) {
          // Tap-to-place, first half: pick a unit up without dragging it.
          selected = over;
          via = 'tapToPlace';
          out.push({ kind: 'grab', unitId: over });
        } else if (selected !== null && targets.has(over)) {
          // Second half: put the carried unit down.
          out.push({ kind: 'drop', unitId: selected, targetId: over });
          selected = null;
        } else if (selected !== null && over === selected) {
          // Tapping the carried unit again puts it back down.
          out.push({ kind: 'cancelGrab', unitId: selected });
          selected = null;
        }
      }
      reset();
      return out;
    },
  };
}

export function createKeyboardRoute(deps: KeyboardRouteDeps): Route<KeyEventIn> {
  const targets = dropTargets(deps);
  let focused: string | null = null;
  let held: string | null = null;

  return {
    handle(e: KeyEventIn): StageIntent[] {
      if (e.type === 'focus') {
        focused = e.id;
        return [];
      }

      if (e.type === 'cancel') {
        const out: StageIntent[] = held === null ? [] : [{ kind: 'cancelGrab', unitId: held }];
        held = null;
        return out;
      }

      // confirm
      if (focused === null) return [];

      if (focused === deps.leverId) {
        // Confirming the lever while carrying something is ambiguous, so it
        // does nothing rather than guessing at a commitment.
        return held === null ? [{ kind: 'pullLever' }] : [];
      }

      if (held === null) {
        if (targets.has(focused)) return []; // nothing to put down yet
        held = focused;
        return [{ kind: 'grab', unitId: held }];
      }

      if (!targets.has(focused)) return []; // confirming another unit is not a drop
      const out: StageIntent[] = [{ kind: 'drop', unitId: held, targetId: focused }];
      held = null;
      return out;
    },
  };
}
