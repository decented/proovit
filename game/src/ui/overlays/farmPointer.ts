import type { FarmEditView } from '@world/index';
import type { Pt } from '@world/layout';
import type { Vec2 } from '@world/contract';

interface FarmGestures {
  tap(at: Pt): void;
  hover(at: Pt | null): void;
  /** Return true when the drag picked something up, false to pan. */
  grab(at: Pt): boolean;
  grabTile(id: string): void;
  drop(at: Pt | null): void;
  cancelDrag(): void;
  cameraChanged(): void;
}

const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const centre = (a: Vec2, b: Vec2) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Mouse, pen and touch all use the same release-to-place gesture. A pinch
 * cancels a pending drag and cannot accidentally drop anything on release. */
export function bindFarmPointer(map: HTMLElement, tiles: HTMLElement, view: FarmEditView, gestures: FarmGestures) {
  const held = new Map<number, Vec2>();
  let press: { pos: Vec2; at: Pt; slack: number } | null = null;
  let mode: 'tap' | 'drag' | 'pan' | 'pinch' = 'tap';
  let frame = 0;
  function hover(pos: Vec2) {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      frame = 0;
      gestures.hover(view.ground(pos.x, pos.y));
    });
  }
  function stopHover() { cancelAnimationFrame(frame); frame = 0; }
  function enter(modeName: typeof mode) {
    mode = modeName;
    map.dataset.gesture = modeName;
  }
  const client = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY });
  // Let the shelf handle taps, scrolling and hold-to-hear as usual. Only
  // transfer the gesture if a picture is actually dragged onto the map.
  let tile: { pointer: number; id: string; from: Vec2; horizontal: boolean } | undefined;
  tiles.addEventListener('pointerdown', e => {
    const card = (e.target as Element).closest<HTMLElement>('.fe-tile');
    if (!card?.dataset.id || held.size || e.button !== 0 || !e.isPrimary) return;
    tile = { pointer: e.pointerId, id: card.dataset.id, from: client(e),
      horizontal: getComputedStyle(card).touchAction === 'pan-x' };
    card.setPointerCapture(e.pointerId);
  });
  // A quick cross-shelf swipe can trigger a native fling that consumes
  // the next tap (even Undo). Keep scrolling along the shelf native.
  tiles.addEventListener('touchmove', e => {
    if (!e.cancelable || e.touches.length !== 1) return;
    if (mode === 'drag') { e.preventDefault(); return; }
    if (!tile) return;
    const finger = e.touches[0]!;
    const dx = Math.abs(finger.clientX - tile.from.x), dy = Math.abs(finger.clientY - tile.from.y);
    if (tile.horizontal ? dy > dx : dx > dy) e.preventDefault();
  }, { passive: false });
  tiles.addEventListener('lostpointercapture', e => {
    if (tile?.pointer === e.pointerId) tile = undefined;
  });
  tiles.addEventListener('pointermove', e => {
    if (tile?.pointer !== e.pointerId || held.size || !(e.buttons & 1)) return;
    if (!view.ground(e.clientX, e.clientY)) return;
    const { id } = tile;
    tile = undefined;
    map.setPointerCapture(e.pointerId);
    held.set(e.pointerId, client(e));
    gestures.grabTile(id);
    enter('drag');
    hover(client(e));
  });
  map.addEventListener('pointerdown', e => {
    if (e.button !== 0 && e.button !== 1) return;
    const at = view.ground(e.clientX, e.clientY);
    if (!at) return;
    e.preventDefault();
    map.focus({ preventScroll: true });
    stopHover();
    const pos = client(e);
    map.setPointerCapture(e.pointerId);
    held.set(e.pointerId, pos);
    if (held.size >= 2) {
      if (mode === 'drag') gestures.cancelDrag();
      enter('pinch');
      gestures.hover(null);
    } else {
      press = { pos, at, slack: e.pointerType === 'touch' ? 10 : 5 };
      enter(e.button === 1 || e.altKey ? 'pan' : 'tap');
    }
  });
  map.addEventListener('pointermove', e => {
    const pos = client(e);
    const last = held.get(e.pointerId);
    if (!last) {
      if (!held.size && e.pointerType !== 'touch') hover(pos);
      return;
    }
    held.set(e.pointerId, pos);
    if (mode === 'pinch') {
      if (held.size !== 2) return;
      const other = [...held.values()].find(v => v !== pos)!;
      const a = centre(last, other), b = centre(pos, other);
      const prev = distance(last, other);
      if (prev > 4) view.zoom(distance(pos, other) / prev, a);
      view.pan(b.x - a.x, b.y - a.y);
      gestures.cameraChanged();
      return;
    }
    let start = last;
    if (mode === 'tap' && press) {
      if (distance(pos, press.pos) < press.slack) return;
      start = press.pos;
      enter(gestures.grab(press.at) ? 'drag' : 'pan');
    }
    if (mode === 'drag') hover(pos);
    if (mode === 'pan') {
      view.pan(pos.x - start.x, pos.y - start.y);
      gestures.cameraChanged();
    }
  });
  function release(e: PointerEvent) {
    if (!held.delete(e.pointerId)) return;
    stopHover();
    const at = view.ground(e.clientX, e.clientY);
    if (e.type !== 'pointerup') {
      if (mode === 'drag') gestures.cancelDrag();
    } else if (mode === 'tap' && at) {
      gestures.tap(at);
    } else if (mode === 'drag') {
      gestures.drop(at);
    }
    if (!held.size) { press = null; enter('tap'); }
  }
  map.addEventListener('pointerup', release);
  map.addEventListener('pointercancel', release);
  map.addEventListener('lostpointercapture', release);
  map.addEventListener('pointerleave', e => {
    // Touch emits pointerleave after every lift. Retain a blocked preview
    // and its reason until the child taps again.
    if (held.size || e.pointerType === 'touch') return;
    stopHover();
    gestures.hover(null);
  });
  map.addEventListener('wheel', e => {
    e.preventDefault();
    if (held.size) return;
    const rate = e.deltaMode === 0 ? .002 : .07;
    view.zoom(Math.exp(-Math.max(-.5, Math.min(.5, e.deltaY * rate))), { x: e.clientX, y: e.clientY });
    gestures.cameraChanged();
    hover({ x: e.clientX, y: e.clientY });
  }, { passive: false });
  return stopHover;
}
