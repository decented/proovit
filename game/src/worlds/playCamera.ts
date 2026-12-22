import './playCamera.css';

const keepers = new WeakMap<HTMLElement, string>();
export function cameraKeeper(root: HTMLElement, id: string) {
  keepers.set(root, id);
}

// Positive wheel deltas move away. Keep the preference outside the learning log.
// Focused work has its own framing and always returns to the walking distance.
export function playCamera(
  host: HTMLElement,
  canvas: HTMLCanvasElement,
  place: string,
  reduced: boolean,
  draw: () => void,
) {
  const keeper = keepers.get(host.closest<HTMLElement>('.journey') ?? host);
  const key = keeper ? 'play-view.1.' + keeper + '.' + place : '';
  let target = 1,
    raf = 0,
    last = 0,
    enabled = true;
  try {
    const saved = key ? Number(localStorage.getItem(key)) : 0;
    if (saved >= 0.62 && saved <= 1.8) target = saved;
  } catch {}
  let distance = target;
  let walkingDistance = target, work = '';
  const controls = document.createElement('div');
  controls.style.top = (host.parentElement?.querySelector('header')?.offsetHeight || 70) + 'px';
  controls.className = 'play-zoom';
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', 'Camera distance');
  const abort = new AbortController(),
    signal = abort.signal;
  function paint(now: number) {
    raf = 0;
    const alpha = reduced ? 1 : 1 - Math.exp(-Math.min(75, now - last || 16) / 85);
    distance += (target - distance) * alpha;
    last = now;
    if (Math.abs(distance - target) < 0.002) distance = target;
    else raf = requestAnimationFrame(paint);
    draw();
  }
  function zoom(n: number) {
    if (!enabled) return;
    target = Math.max(0.62, Math.min(1.8, n));
    try {
      if (key && !work) localStorage.setItem(key, String(target));
    } catch {}
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(paint);
    }
  }
  for (const [label, mark, factor] of [
    ['Move camera closer', '+', 0.84],
    ['Move camera further away', '−', 1.19],
    ['Reset camera', '⌂', 0],
  ] as const) {
    const b = document.createElement('button');
    b.type = 'button';
    b.title = label;
    b.setAttribute('aria-label', label);
    b.textContent = mark;
    b.onclick = () => zoom(factor ? target * factor : 1);
    controls.append(b);
  }
  host.append(controls);
  host.addEventListener(
    'wheel',
    (e) => {
      if (!enabled || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      const ticks = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 320 : 1);
      zoom(target * Math.exp(Math.max(-0.24, Math.min(0.24, ticks * (e.ctrlKey ? 0.008 : 0.0013)))));
    },
    { signal, passive: false },
  );
  window.addEventListener(
    'keydown',
    (e) => {
      if (
        !enabled ||
        !host.isConnected ||
        !host.getClientRects().length ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        document.querySelector('dialog[open]') ||
        (e.target instanceof HTMLElement && e.target.closest('input,select,textarea,[contenteditable]'))
      )
        return;
      if (!['+', '=', '-', '0'].includes(e.key)) return;
      e.preventDefault();
      zoom(e.key === '0' ? 1 : target * (e.key === '-' ? 1.14 : 0.88));
    },
    { signal },
  );
  const points = new Map<number, PointerEvent>();
  let gap = 0,
    block = false;
  canvas.style.touchAction = 'none';
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!enabled || e.pointerType !== 'touch') return;
      if (!points.size) block = false;
      points.set(e.pointerId, e);
      if (points.size === 2) {
        block = true;
        gap = span();
      }
    },
    { signal },
  );
  function span() {
    const [a, b] = [...points.values()];
    return Math.hypot(a!.clientX - b!.clientX, a!.clientY - b!.clientY);
  }
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (!points.has(e.pointerId)) return;
      points.set(e.pointerId, e);
      if (points.size !== 2) return;
      const next = span();
      if (gap > 8 && next > 8) zoom((target * gap) / next);
      gap = next;
    },
    { signal },
  );
  for (const event of ['pointerup', 'pointercancel'] as const)
    canvas.addEventListener(event, (e) => points.delete(e.pointerId), { signal });
  canvas.addEventListener(
    'click',
    (e) => {
      if (block) {
        e.stopImmediatePropagation();
        block = false;
      }
    },
    { capture: true, signal },
  );
  return {
    get distance() {
      return distance;
    },
    // Each new task starts with the whole apparatus in view. Preserve the
    // player's walking preference even if they zoom in to read a ruler.
    focus(id:string){
      if(id===work)return;
      if(!work)walkingDistance=target;
      work=id;
      cancelAnimationFrame(raf);
      raf=0;
      distance=target=work?1:walkingDistance;
    },
    enable(value: boolean) {
      enabled = value;
      controls.hidden = !value;
    },
    destroy() {
      cancelAnimationFrame(raf);
      abort.abort();
      controls.remove();
    },
  };
}
