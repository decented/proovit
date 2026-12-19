/**
 * Where the contextual button sits. It follows a world anchor (the button's
 * bottom-centre sits on the anchor), but it must stay wholly inside the safe
 * part of the screen and clear of the fixed HUD controls, however far off to
 * the side the thing it points at is.
 */

export interface Box { left: number; top: number; right: number; bottom: number }
export interface Insets { top: number; right: number; bottom: number; left: number }

const overlaps = (a: Box, b: Box): boolean =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top

/** How much further (px) the chip may stay from its ideal spot before it moves to a nearer free one. */
const STICK = 24

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))

/**
 * Top-left corner for a `width` × `height` chip whose bottom-centre should sit
 * on `anchor`. Clamped into the viewport (less `margin` and the safe-area
 * `insets`); when that lands on a fixed control the nearest free spot beside,
 * above or below that control is used instead. If the screen is too crowded
 * for any clear spot the clamped position is kept. Passing the `previous`
 * spot keeps the chip there while it is still clear and nearly as close as
 * the best alternative, so it does not flip between two sides frame to frame.
 */
export function placeChip(
  anchor: { x: number; y: number },
  size: { width: number; height: number },
  viewport: { width: number; height: number },
  insets: Insets,
  avoid: readonly Box[],
  margin = 8,
  gap = 8,
  previous?: { left: number; top: number },
): { left: number; top: number } {
  const { width, height } = size
  const minX = insets.left + margin
  const minY = insets.top + margin
  const maxX = Math.max(minX, viewport.width - insets.right - margin - width)
  const maxY = Math.max(minY, viewport.height - insets.bottom - margin - height)
  const fit = (left: number, top: number) => ({ left: clamp(left, minX, maxX), top: clamp(top, minY, maxY) })
  const boxAt = (p: { left: number; top: number }): Box => ({ left: p.left, top: p.top, right: p.left + width, bottom: p.top + height })
  const free = (p: { left: number; top: number }): boolean => !avoid.some(b => overlaps(boxAt(p), b))

  const want = fit(anchor.x - width / 2, anchor.y - height)
  if (free(want)) return want

  const candidates: { left: number; top: number }[] = []
  for (const b of avoid) {
    if (!overlaps(boxAt(want), b)) continue
    candidates.push(
      fit(b.left - gap - width, want.top),
      fit(b.right + gap, want.top),
      fit(want.left, b.top - gap - height),
      fit(want.left, b.bottom + gap),
    )
  }
  let best: { left: number; top: number } | null = null
  let bestD = Infinity
  for (const c of candidates) {
    if (!free(c)) continue
    const d = Math.hypot(c.left - want.left, c.top - want.top)
    if (d < bestD) { bestD = d; best = c }
  }
  if (previous) {
    const kept = fit(previous.left, previous.top)
    if (free(kept) && Math.hypot(kept.left - want.left, kept.top - want.top) <= bestD + STICK) return kept
  }
  return best ?? want
}
