import { Vector3, type Camera } from 'three';
import type { Action } from './contract';

// A single tab stop for manipulating objects with the keyboard. Keep a
// spatial cursor while a plan is redrawn, even for actions without name pins.
export function objectFocus(host: HTMLElement, camera: () => Camera, activate: (a: Action) => void) {
  const cursor = document.createElement('button');
  cursor.type = 'button';
  cursor.className = 'place-cursor';
  cursor.hidden = true;
  cursor.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown ArrowLeft ArrowRight Enter');
  const live = document.createElement('span');
  live.setAttribute('role', 'status');
  cursor.append(live);
  host.append(cursor);
  let targets: Action[] = [],
    picked: Action | undefined;
  const point = (a: Action) => {
    const p = a.object!.getWorldPosition(new Vector3()).project(camera());
    return { x: ((p.x + 1) * host.clientWidth) / 2, y: ((1 - p.y) * host.clientHeight) / 2 };
  };
  function align() {
    if (!picked || cursor.hidden) return;
    const { x, y } = point(picked);
    const head = host.parentElement!.querySelector('header')!.offsetHeight;
    const foot = host.parentElement!.querySelector('footer')!.offsetHeight;
    cursor.style.left = Math.max(25, Math.min(host.clientWidth - 25, x)) + 'px';
    cursor.style.top = Math.max(head + 24, Math.min(host.clientHeight - foot - 24, y)) + 'px';
    live.style.left =
      Math.max(8, Math.min(host.clientWidth - live.offsetWidth - 8, x - live.offsetWidth / 2)) -
      cursor.offsetLeft +
      24 +
      'px';
  }
  function select(a: Action | undefined) {
    picked = a;
    cursor.hidden = !a;
    live.textContent = a?.label ?? '';
    cursor.setAttribute('aria-label', (a?.label ?? '') + '. Arrow keys move. Enter uses the object.');
    align();
  }
  cursor.onclick = () => {
    if (picked) activate(picked);
  };
  function move(key: string) {
    if (!picked || cursor.hidden) return false;
    const dx = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : 0;
    const dy = key === 'ArrowUp' ? -1 : key === 'ArrowDown' ? 1 : 0;
    if (!(dx || dy)) return false;
    if (document.activeElement !== cursor) {
      cursor.focus({ preventScroll: true });
      align();
      return true;
    }
    const start = point(picked);
    let best: Action | undefined,
      minimum = Infinity;
    for (const a of targets) {
      if (a === picked) continue;
      const p = point(a),
        x = p.x - start.x,
        y = p.y - start.y;
      const forward = dx * x + dy * y,
        side = Math.abs(dx * y - dy * x);
      if (forward < 1) continue;
      const cost = forward + side * 2.4 + (side * side) / forward;
      if (cost < minimum) {
        best = a;
        minimum = cost;
      }
    }
    if (best) select(best);
    return true;
  }
  cursor.onfocus = align;
  return {
    move,
    align,
    show(actions: Action[], reset: boolean) {
      targets = actions.filter((a) => a.object && !a.disabled);
      select((!reset && targets.find((a) => a.id === picked?.id)) || targets[0]);
    },
    destroy() {
      cursor.remove();
    },
  };
}
