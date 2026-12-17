/**
 * The one input pipeline every minigame uses (accessibility brief D12,
 * manipulatives D10): pointer drag, tap-select -> tap-place, and keyboard
 * (Tab/arrow focus, Enter/Space activate) all funnel into the same abstract
 * placement actions. The mathematical model never sees a pointer event.
 *
 * Motor forgiveness: a release within `motorSnapRadiusPx` of a clearly
 * intended target snaps in and is reported as motor accommodation
 * (MOTOR_MISDROP upstream) — never a maths error. Dropped drags return the
 * piece and count as cancellations, never penalties.
 *
 * Pieces are elements marked `data-mg-piece="<id>"`; targets are elements
 * marked `data-mg-target="<id>"`. Listeners are delegated on the tray so
 * views may re-render zones freely.
 */

import type { ScaffoldProfile } from '@core/types';

export type PlacementVia = 'drag' | 'tapToPlace' | 'keyboard';

export interface PlacementEvent {
  pieceId: string;
  targetId: string;
  via: PlacementVia;
  /** True when the release needed the motor-snap radius to land. */
  motorAssist: boolean;
}

export interface InteractionOptions {
  tray: HTMLElement;
  motorSnapRadiusPx: number;
  /** Place a piece — the view routes this to the model and re-renders. */
  onPlace(e: PlacementEvent): void;
  /** A target was activated with no piece selected (tap-a-crate style). */
  onTargetActivate?(targetId: string, via: PlacementVia): void;
  /** Any meaningful input — the shell pokes inactivity + first-action. */
  onActivity(): void;
  onDragStart(): void;
  onDragEnd(): void;
  /** A drag ended nowhere useful (returned piece; counted, never penalised). */
  onDragCancel(): void;
}

export interface InteractionController {
  setSnapMode(mode: ScaffoldProfile['snapMode']): void;
  modesUsed(): readonly PlacementVia[];
  /**
   * Record a route driven from outside this controller. In-world stage chores
   * handle their own input against 3D objects, so without this their evidence
   * would claim no input mode was used at all.
   */
  noteMode(via: PlacementVia): void;
  clearSelection(): void;
  selectedPieceId(): string | null;
  destroy(): void;
}

const DRAG_THRESHOLD_PX = 8;

interface DragState {
  pieceEl: HTMLElement;
  pieceId: string;
  startX: number;
  startY: number;
  pointerId: number;
  dragging: boolean;
  ghost: HTMLElement | null;
}

export function createInteraction(opts: InteractionOptions): InteractionController {
  const { tray } = opts;
  const used = new Set<PlacementVia>();
  let selected: string | null = null;
  let drag: DragState | null = null;
  // snapMode is visual (hard/soft/free rendering is the view's concern); the
  // controller keeps it so views can query a single source of truth.
  let snapMode: ScaffoldProfile['snapMode'] = 'hard';

  function pieceEl(id: string): HTMLElement | null {
    return tray.querySelector<HTMLElement>(`[data-mg-piece="${CSS.escape(id)}"]`);
  }

  function setSelected(id: string | null): void {
    if (selected) pieceEl(selected)?.setAttribute('aria-pressed', 'false');
    selected = id;
    if (id) pieceEl(id)?.setAttribute('aria-pressed', 'true');
  }

  function targetAt(x: number, y: number): { id: string; motorAssist: boolean } | null {
    for (const el of document.elementsFromPoint(x, y)) {
      const t = (el as HTMLElement).closest?.('[data-mg-target]') as HTMLElement | null;
      if (t && tray.contains(t)) return { id: t.dataset.mgTarget ?? '', motorAssist: false };
    }
    // Motor-snap forgiveness: nearest target within the radius.
    let best: { id: string; dist: number } | null = null;
    for (const t of tray.querySelectorAll<HTMLElement>('[data-mg-target]')) {
      const r = t.getBoundingClientRect();
      const dx = Math.max(r.left - x, 0, x - r.right);
      const dy = Math.max(r.top - y, 0, y - r.bottom);
      const dist = Math.hypot(dx, dy);
      if (dist <= opts.motorSnapRadiusPx && (!best || dist < best.dist)) {
        best = { id: t.dataset.mgTarget ?? '', dist };
      }
    }
    return best ? { id: best.id, motorAssist: true } : null;
  }

  function endDrag(cancelled: boolean): void {
    if (!drag) return;
    drag.ghost?.remove();
    drag.pieceEl.classList.remove('mg-piece--dragging');
    if (drag.dragging) opts.onDragEnd();
    if (cancelled && drag.dragging) opts.onDragCancel();
    drag = null;
  }

  function onPointerDown(ev: PointerEvent): void {
    const piece = (ev.target as HTMLElement).closest?.('[data-mg-piece]') as HTMLElement | null;
    if (!piece || !tray.contains(piece)) return;
    drag = {
      pieceEl: piece,
      pieceId: piece.dataset.mgPiece ?? '',
      startX: ev.clientX,
      startY: ev.clientY,
      pointerId: ev.pointerId,
      dragging: false,
      ghost: null,
    };
    piece.setPointerCapture?.(ev.pointerId);
  }

  function onPointerMove(ev: PointerEvent): void {
    if (!drag || ev.pointerId !== drag.pointerId) return;
    const moved = Math.hypot(ev.clientX - drag.startX, ev.clientY - drag.startY);
    if (!drag.dragging && moved >= DRAG_THRESHOLD_PX) {
      drag.dragging = true;
      opts.onActivity();
      opts.onDragStart();
      const ghost = drag.pieceEl.cloneNode(true) as HTMLElement;
      ghost.classList.add('mg-drag-ghost');
      ghost.removeAttribute('data-mg-piece');
      document.body.appendChild(ghost);
      drag.ghost = ghost;
      drag.pieceEl.classList.add('mg-piece--dragging');
    }
    if (drag.dragging && drag.ghost) {
      drag.ghost.style.left = `${ev.clientX - drag.ghost.offsetWidth / 2}px`;
      drag.ghost.style.top = `${ev.clientY - drag.ghost.offsetHeight / 2}px`;
    }
  }

  function onPointerUp(ev: PointerEvent): void {
    if (!drag || ev.pointerId !== drag.pointerId) return;
    const { pieceId, dragging } = drag;
    if (dragging) {
      const hit = targetAt(ev.clientX, ev.clientY);
      endDrag(!hit);
      if (hit) {
        used.add('drag');
        opts.onPlace({ pieceId, targetId: hit.id, via: 'drag', motorAssist: hit.motorAssist });
      }
      return;
    }
    // Tap (no movement): select the piece; a second tap on it deselects.
    endDrag(false);
    opts.onActivity();
    setSelected(selected === pieceId ? null : pieceId);
  }

  function onPointerCancel(): void {
    endDrag(true);
  }

  function onClick(ev: MouseEvent): void {
    const target = (ev.target as HTMLElement).closest?.('[data-mg-target]') as HTMLElement | null;
    if (!target || !tray.contains(target)) return;
    // Don't double-handle a click that is really the tail of a piece tap.
    if ((ev.target as HTMLElement).closest?.('[data-mg-piece]')) return;
    const targetId = target.dataset.mgTarget ?? '';
    opts.onActivity();
    if (selected) {
      const pieceId = selected;
      setSelected(null);
      used.add('tapToPlace');
      opts.onPlace({ pieceId, targetId, via: 'tapToPlace', motorAssist: false });
    } else {
      opts.onTargetActivate?.(targetId, 'tapToPlace');
    }
  }

  function focusables(): HTMLElement[] {
    return Array.from(
      tray.querySelectorAll<HTMLElement>('[data-mg-piece], [data-mg-target], button'),
    ).filter((el) => !el.hasAttribute('disabled'));
  }

  function onKeyDown(ev: KeyboardEvent): void {
    const el = ev.target as HTMLElement;
    if (!tray.contains(el)) return;
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown' || ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') {
      const list = focusables();
      const idx = list.indexOf(el);
      if (idx >= 0 && list.length > 1) {
        ev.preventDefault();
        const delta = ev.key === 'ArrowRight' || ev.key === 'ArrowDown' ? 1 : -1;
        const next = list[(idx + delta + list.length) % list.length];
        next?.focus();
        opts.onActivity();
      }
      return;
    }
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    const piece = el.closest?.('[data-mg-piece]') as HTMLElement | null;
    if (piece && tray.contains(piece)) {
      ev.preventDefault();
      opts.onActivity();
      const id = piece.dataset.mgPiece ?? '';
      setSelected(selected === id ? null : id);
      return;
    }
    const target = el.closest?.('[data-mg-target]') as HTMLElement | null;
    if (target && tray.contains(target)) {
      ev.preventDefault();
      opts.onActivity();
      const targetId = target.dataset.mgTarget ?? '';
      if (selected) {
        const pieceId = selected;
        setSelected(null);
        used.add('keyboard');
        opts.onPlace({ pieceId, targetId, via: 'keyboard', motorAssist: false });
      } else {
        opts.onTargetActivate?.(targetId, 'keyboard');
      }
    }
  }

  tray.addEventListener('pointerdown', onPointerDown);
  tray.addEventListener('pointermove', onPointerMove);
  tray.addEventListener('pointerup', onPointerUp);
  tray.addEventListener('pointercancel', onPointerCancel);
  tray.addEventListener('click', onClick);
  tray.addEventListener('keydown', onKeyDown);

  return {
    setSnapMode(mode) {
      snapMode = mode;
      tray.dataset.mgSnap = snapMode;
    },
    modesUsed() {
      return [...used];
    },
    noteMode(via) {
      used.add(via);
    },
    clearSelection() {
      setSelected(null);
    },
    selectedPieceId() {
      return selected;
    },
    destroy() {
      endDrag(false);
      tray.removeEventListener('pointerdown', onPointerDown);
      tray.removeEventListener('pointermove', onPointerMove);
      tray.removeEventListener('pointerup', onPointerUp);
      tray.removeEventListener('pointercancel', onPointerCancel);
      tray.removeEventListener('click', onClick);
      tray.removeEventListener('keydown', onKeyDown);
    },
  };
}
